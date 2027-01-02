import { Geom, SHOT, SIGHT } from './geom.ts';
import { place, offset, pressClock, PRESS } from './movers.ts';
import { Rng, clamp } from './rng.ts';
import { Ent, HIST, HSTRIDE, addRecoil, newStats, separate, stepMove, STAND, type MoveSounds } from './player.ts';
import { CANNON, DASH, FRAG, GEAR, HOOK, MELEE, SHELL, SPRING, WEAPONS, type Weapon, type WeaponId } from './weapons.ts';
import type { GameMap } from './maps/types.ts';

export const TICK = 60, DT = 1 / TICK;
export type ModeId = 'ffa' | 'tdm' | 'koth' | 'duel' | 'lms' | 'ladder' | 'practice';
/** What destroyed someone. */
export type Cause = WeaponId | 'frag' | 'melee' | 'press' | 'fall' | 'cannon';
export interface Mode { id: ModeId; name: string; blurb: string; teams: boolean; limit: number; time: number; respawn: number; size: number;
  /** Last One Standing: lives each. */ lives?: number; /** Weapon Ladder: the guns in order, two kills each. */ ladder?: WeaponId[]; }
export const MODES: Record<ModeId, Mode> = {
  ffa: { id: 'ffa', name: 'Free-for-all', blurb: 'Everyone for themselves. First to 25 kills.', teams: false, limit: 25, time: 480, respawn: 2, size: 6 },
  tdm: { id: 'tdm', name: 'Team Deathmatch', blurb: 'Four against four. First team to 50 kills.', teams: true, limit: 50, time: 480, respawn: 3, size: 8 },
  koth: { id: 'koth', name: 'King of the Hill', blurb: 'Hold the moving zone. One point a second, first to 120.', teams: true, limit: 120, time: 540, respawn: 4, size: 8 },
  duel: { id: 'duel', name: 'Duel', blurb: 'You against one bot. First to 10 kills.', teams: false, limit: 10, time: 420, respawn: 1.6, size: 2 },
  lms: { id: 'lms', name: 'Last One Standing', blurb: 'Three lives each. Outlast everyone.', teams: false, limit: 1e9, time: 420, respawn: 2, size: 5, lives: 3 },
  ladder: { id: 'ladder', name: 'Weapon Ladder', blurb: 'Two kills move you to the next gun. A knife kill knocks someone back. First through all seven.', teams: false, limit: 14, time: 600, respawn: 1.6, size: 6, ladder: ['smg', 'rifle', 'shotgun', 'burst', 'pistol', 'sniper', 'launcher'] },
  practice: { id: 'practice', name: 'Target practice', blurb: 'Moving targets that never shoot. No clock.', teams: false, limit: 1e9, time: 1e9, respawn: 1.5, size: 7 },
};
export const ZONE_TIME = 45;

export interface Ev {
  type: 'shot' | 'impact' | 'hit' | 'kill' | 'step' | 'jump' | 'land' | 'slide' | 'reload' | 'swap' | 'melee' | 'throw' | 'bounce' | 'boom' | 'spawn' | 'pickup' | 'pickupReady' | 'dry' | 'zone' | 'end' | 'stab' | 'dash' | 'hook' | 'hookMiss' | 'gust' | 'spring' | 'bounceUp' | 'press' | 'rung' | 'out' | 'taunt' | 'fell' | 'hum' | 'copy';
  id: number; x: number; y: number; z: number;
  other?: number; tx?: number; ty?: number; tz?: number; nx?: number; ny?: number; nz?: number;
  amount?: number; head?: boolean; mat?: string; weapon?: Cause; first?: boolean;
}
/** Something that makes a sound bots can hear. radius is in metres in the open. */
export interface Noise { id: number; x: number; y: number; z: number; radius: number; kind: number; }
export const N_SHOT = 0, N_STEP = 1, N_ACT = 2, N_BOOM = 3;

export interface Shot { id: number; owner: number; team: number; kind: 'frag' | 'shell'; x: number; y: number; z: number; vx: number; vy: number; vz: number; lx: number; ly: number; lz: number; die: number; bounced: number; }

export interface Controller { think(w: World, e: Ent): void; onSpawn?(w: World, e: Ent): void; onHurt?(w: World, e: Ent, from: Ent | null, dmg: number): void; onDeath?(w: World, e: Ent): void; /** A hit this one landed, exactly what a hit marker tells a player. */ onLanded?(w: World, e: Ent, id: number, dmg: number): void; }

export class World implements MoveSounds {
  map: GameMap; geom: Geom; mode: Mode; rng: Rng;
  ents: Ent[] = [];
  brains: (Controller | null)[] = [];
  tick = 0; time = 0;
  events: Ev[] = []; noises: Noise[] = [];
  shots: Shot[] = []; private nextShot = 1;
  score: [number, number] = [0, 0];
  zone = 0; zoneSince = 0; zoneOwner = -1; zoneContested = false; private zoneAcc = 0;
  pickups: { ready: boolean; at: number }[];
  /** Springs players have put down. */
  springs: { x: number; y: number; z: number; owner: number; until: number }[] = [];
  over = false; winner = -1; startAt = 0;
  /** Test helper: where each spawn was used and how long its user lived. */
  spawnLog: { spawn: number; ent: number; t: number; life: number; side: number }[] | null = null;
  private lastSpawn: number[] = [];

  constructor(map: GameMap, mode: Mode, seed: number) {
    place(map, 0);
    this.map = map; this.geom = map.geom; this.mode = mode; this.rng = new Rng(seed);
    this.pickups = map.pickups.map(() => ({ ready: true, at: 0 }));
  }

  add(name: string, team: number, brain: Controller | null, skill = 0, primary: WeaponId = 'rifle'): Ent {
    const e = new Ent(this.ents.length, name, team, brain !== null, skill);
    e.primary = e.nextPrimary = primary;
    this.ents.push(e); this.brains.push(brain);
    return e;
  }
  /** Spawn everyone and start the clock after an optional countdown. */
  start(countdown = 0): void { this.startAt = this.time + countdown; for (const e of this.ents) { e.lives = this.mode.lives ?? 0; e.points = 0; } for (const e of this.ents) this.spawn(e); }
  get live(): boolean { return this.time >= this.startAt; }
  get timeLeft(): number { return Math.max(0, this.mode.time - Math.max(0, this.time - this.startAt)); }

  enemies(a: Ent, b: Ent): boolean { return a.team !== b.team; }
  ev(type: Ev['type'], id: number, x: number, y: number, z: number, extra?: Partial<Ev>): void {
    this.events.push(extra ? { type, id, x, y, z, ...extra } : { type, id, x, y, z });
  }
  noise(e: Ent, radius: number, kind: number): void { this.noises.push({ id: e.id, x: e.x, y: e.y + 1, z: e.z, radius, kind }); }

  // sounds from movement
  step(e: Ent, loud: number): void { this.ev('step', e.id, e.x, e.y, e.z, { amount: loud }); this.noise(e, 20 * loud, N_STEP); }
  jump(e: Ent): void { this.ev('jump', e.id, e.x, e.y, e.z); this.noise(e, 10, N_STEP); }
  land(e: Ent, v: number): void { this.ev('land', e.id, e.x, e.y, e.z, { amount: v }); this.noise(e, 8 + v, N_STEP); }
  slide(e: Ent): void { this.ev('slide', e.id, e.x, e.y, e.z); this.noise(e, 16, N_STEP); }

  private around: number[][] = [];
  /** Share of the floor within a few steps of a spawn that someone can see right now. */
  private overlooked(i: number, o: Ent): number {
    const n = this.map.nav, s = this.map.spawns[i];
    const near = (this.around[i] ??= Array.from({ length: n.tn }, (_, a) => a).filter((a) => Math.hypot(n.tx[a] - s.x, n.tz[a] - s.z) < 4.5 && Math.abs(n.ty[a] - s.y) < 1.2));
    if (!near.length) return 0;
    const at = n.tacAt(o.x, o.y, o.z) * n.tn; let c = 0; for (const a of near) c += n.see[at + a] ? 1 : 0; return c / near.length;
  }

  spawn(e: Ent): void {
    const S = this.map.spawns;
    let best = -1, bs = -1e9;
    const first = this.time <= this.startAt;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      let score = this.rng.next() * 6, near = 1e9;
      for (const o of this.ents) {
        if (!o.alive || o === e) continue;
        const d = Math.hypot(o.x - s.x, o.z - s.z, (o.y - s.y) * 2);
        if (d < 1.6) score -= 200;
        if (this.enemies(e, o)) {
          near = Math.min(near, d); if (d < 34) score -= 26 * this.overlooked(i, o);
          if (d < 34 && this.geom.clear(o.x, o.eyeY, o.z, s.x, s.y + 1.3, s.z)) score -= d < 9 ? 60 : 34;
        } else if (this.mode.teams) score -= Math.min(d, 30) * 0.16;
      }
      if (first && this.mode.teams) score += s.side === e.team ? 300 : 0;
      else score += this.mode.id === 'duel' ? Math.min(near, 22) * 1.1 : Math.min(near, 26) * 1.5;
      if (near < 8) score -= 40;
      for (let k = 0; k < this.lastSpawn.length; k++) if (this.lastSpawn[k] === i) score -= 5;
      if (score > bs) { bs = score; best = i; }
    }
    const s = S[best];
    this.lastSpawn.push(best); if (this.lastSpawn.length > 3) this.lastSpawn.shift();
    e.x = e.lx = s.x; e.y = e.ly = s.y; e.z = e.lz = s.z; e.vx = e.vy = e.vz = 0;
    e.yaw = s.yaw; e.pitch = e.rYaw = e.rPitch = 0;
    e.height = e.lh = STAND; e.grounded = true; e.sliding = false; e.crouched = false; e.airTime = 0; e.slideCd = 0;
    e.hp = 100; e.shield = 0; e.alive = true; e.protectedUntil = this.time + 1.2; e.hurtBy.clear(); e.killer = -1; e.lastHurt = -99; e.spawnedAt = this.time;
    e.primary = this.mode.ladder ? this.gunFor(e) : e.nextPrimary; e.hook = null; e.dashT = 0; e.fly = 0; e.shovedBy = -1; e.gearReady = this.time; e.slot = 0; e.input.slot = 0;
    e.mags = [WEAPONS[e.primary].mag, WEAPONS.pistol.mag];
    e.nextFire = 0; e.reloadUntil = 0; e.drawUntil = this.time + 0.3; e.ads = 0; e.bloom = 0; e.burstLeft = 0; e.shotsInRow = 0;
    e.meleeDone = e.fragDone = true; e.frags = FRAG.carry;
    for (let i = 0; i < HIST; i++) this.record(e, i);
    this.spawnLog?.push({ spawn: best, ent: e.id, t: this.time, life: -1, side: s.side });
    this.ev('spawn', e.id, e.x, e.y, e.z);
    this.brains[e.id]?.onSpawn?.(this, e);
  }

  private record(e: Ent, slot: number): void {
    const o = slot * HSTRIDE, h = e.hist;
    h[o] = e.x; h[o + 1] = e.y; h[o + 2] = e.z; h[o + 3] = e.vx; h[o + 4] = e.vz; h[o + 5] = e.height;
  }

  update(): void {
    this.events.length = 0;
    const heard = this.noises; this.heard = heard; this.noises = [];
    this.tick++; this.time += DT; place(this.map, this.time);
    if (this.over) return;
    if (this.callouts.length > 60) this.callouts.splice(0, 30);
    const live = this.live;
    for (const e of this.ents) {
      if (!e.alive) {
        if (live && this.time >= e.respawnAt && !(this.mode.lives && e.lives <= 0)) this.spawn(e);
        continue;
      }
      const b = this.brains[e.id];
      if (b) b.think(this, e);
      if (!live) { e.lx = e.x; e.ly = e.y; e.lz = e.z; e.lh = e.height; Object.assign(e.prev, e.input); continue; }
      this.carry(e); stepMove(e, this.geom, DT, this); this.hazards(e); if (!e.alive) continue;
      this.combat(e);
      Object.assign(e.prev, e.input);
      if (this.time - e.lastHurt > 4.5 && e.hp < 100) e.hp = Math.min(100, e.hp + 32 * DT);
    }
    for (let i = 0; i < this.ents.length; i++) if (this.ents[i].alive)
      for (let j = i + 1; j < this.ents.length; j++) if (this.ents[j].alive) separate(this.ents[i], this.ents[j], this.geom);
    const slot = this.tick % HIST;
    for (const e of this.ents) this.record(e, slot);
    this.stepShots();
    this.stepPickups();
    if (live) this.stepMode();
  }
  /** Noises made during the previous step; bots read these. */
  heard: Noise[] = [];
  /** Enemy positions shouted between teammates; they arrive a moment later. */
  callouts: { team: number; from: number; id: number; x: number; y: number; z: number; at: number }[] = [];

  private litAt: number[] = []; private litV: number[] = [];
  /** How well someone can be seen, 0 to 1. Always 1 on maps that aren't dark. A muzzle flash gives anyone away. */
  lit(e: Ent): number {
    const L = this.map.nav.light; if (!L || this.time - e.lastShot < 0.35) return 1; if (!(this.tick - (this.litAt[e.id] ?? -99) < 8)) { this.litAt[e.id] = this.tick; this.litV[e.id] = L[this.map.nav.tacAt(e.x, e.y, e.z)]; } return this.litV[e.id];
  }
  /** The gun someone has reached on the ladder. */
  gunFor(e: Ent): WeaponId { const L = this.mode.ladder!; return L[Math.min(L.length - 1, Math.floor(e.points / 2))]; }
  private climb(e: Ent, by: number): void {
    const was = this.gunFor(e); e.points = Math.max(0, e.points + by); const now = this.gunFor(e); if (now === was || e.points >= this.mode.limit) return;
    if (e.alive) { e.primary = now; e.slot = 0; e.input.slot = 0; e.mags = [WEAPONS[now].mag, WEAPONS.pistol.mag]; e.reloadUntil = 0; e.burstLeft = 0; e.ads = 0; e.drawUntil = this.time + 0.35; } this.ev('rung', e.id, e.x, e.y, e.z, { weapon: now, amount: by });
  }
  /** Moving floors and carts take along whoever stands on them. */
  private carry(e: Ent): void {
    if (!e.grounded) return;
    for (const b of this.map.belts) if (Math.abs(e.y - b.y) < 0.15 && e.x > b.x0 && e.x < b.x1 && e.z > b.z0 && e.z < b.z1) { e.x += b.vx * DT; e.z += b.vz * DT; }
    for (const m of this.map.movers) { if (m.kind !== 'cart') continue; const s = this.map.solids[m.solid]; if (Math.abs(e.y - s.y1) > 0.06 || Math.abs(e.x - s.cx) > s.hx + 0.2 || Math.abs(e.z - s.cz) > s.hz + 0.2) continue; const d = offset(m, this.time) - offset(m, this.time - DT); if (m.axis === 'x') e.x += d; else e.z += d; }
  }
  /** Jump pads, presses and the drop off the edge. */
  private hazards(e: Ent): void {
    if (e.y < this.map.pit) { this.ev('fell', e.id, e.x, e.y, e.z); this.lose(e, 'fall'); return; }
    if (e.grounded) {
      for (const p of this.map.pads) if (Math.abs(e.y - p.y) < 0.3 && Math.hypot(e.x - p.x, e.z - p.z) < 0.85) { const t = p.t; e.vx = (p.to[0] - e.x) / t; e.vz = (p.to[2] - e.z) / t; e.vy = (p.to[1] - e.y) / t + 0.5 * 16.5 * t; e.grounded = false; e.sliding = false; e.dashT = 0; e.coyote = 0; e.fly = t; this.ev('bounceUp', e.id, e.x, e.y, e.z); this.noise(e, 22, N_ACT); break; }
      for (const p of this.springs) if (e.grounded && Math.abs(e.y - p.y) < 0.4 && Math.hypot(e.x - p.x, e.z - p.z) < 0.8 && this.geom.ceiling(e.x, e.z, e.y) > e.y + e.height + 0.5) { e.vy = SPRING.up; e.grounded = false; e.sliding = false; e.coyote = 0; this.ev('bounceUp', e.id, e.x, e.y, e.z); this.noise(e, 18, N_ACT); if (p.owner !== e.id && this.ents[p.owner].team !== e.team) { e.shovedBy = p.owner; e.shovedAt = this.time; } }
    }
    for (const m of this.map.movers) {
      if (m.kind !== 'press') continue; const s = this.map.solids[m.solid]; if (Math.abs(e.x - s.cx) > s.hx + 0.2 || Math.abs(e.z - s.cz) > s.hz + 0.2 || e.y > s.y1 - 0.3) continue;
      const t = pressClock(m, this.time), f = t - (m.period - PRESS.fall - PRESS.down - PRESS.rise); if (f >= 0 && f < PRESS.fall + 0.06 && s.y0 < e.y + e.height) { this.lose(e, 'press'); return; }
    }
  }
  /** Lost to the arena itself. Whoever hurt or shoved them just before gets the credit. */
  private lose(e: Ent, why: 'press' | 'fall'): void {
    let from = e, t = this.time - 5; for (const [id, r] of e.hurtBy) if (r.t > t) { t = r.t; from = this.ents[id]; } if (e.shovedBy >= 0 && e.shovedAt > t) from = this.ents[e.shovedBy];
    e.protectedUntil = 0; e.shield = 0; this.hurt(e, from, 999, false, why, e.x, e.y + 1, e.z);
  }

  private gear(e: Ent): void {
    const g = e.gear, t = this.time; if (!g || t < e.gearReady || e.hook) return; const inp = e.input, yaw = e.yaw + e.rYaw, pitch = inp.gearPitch ?? e.pitch + e.rPitch, cp = Math.cos(pitch), fx = -Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = -Math.cos(yaw) * cp; e.gearAt = t; e.gearReady = t + GEAR[g].wait;
    if (g === 'dash') {
      let x = -Math.sin(e.yaw) * inp.fwd + Math.cos(e.yaw) * inp.side, z = -Math.cos(e.yaw) * inp.fwd - Math.sin(e.yaw) * inp.side; const l = Math.hypot(x, z); if (l < 0.2) { x = -Math.sin(e.yaw); z = -Math.cos(e.yaw); } else { x /= l; z /= l; }
      e.dashT = DASH.time; e.dashX = x; e.dashZ = z; e.sliding = false; this.ev('dash', e.id, e.x, e.y, e.z); this.noise(e, 20, N_ACT);
    } else if (g === 'hook') {
      const ox = e.x, oy = e.eyeY, oz = e.z, wall = this.geom.ray(ox, oy, oz, fx, fy, fz, HOOK.reach, SHOT); let d = this.geom.hit.t, who = -1;
      for (const o of this.ents) if (o.alive && o !== e && this.enemies(e, o)) { const q = hitBody(o, ox, oy, oz, fx, fy, fz, d); if (q.part >= 0) { d = q.t; who = o.id; } }
      const x = ox + fx * d, y = oy + fy * d, z = oz + fz * d; if (!wall && who < 0) { e.gearReady = t + 0.7; this.ev('hookMiss', e.id, ox, oy, oz, { tx: x, ty: y, tz: z }); return; }
      e.hook = { x, y, z, id: who, t: 0, d: 1e9, still: 0 }; e.sliding = false; this.ev('hook', e.id, ox, oy, oz, { tx: x, ty: y, tz: z, other: who }); this.noise(e, 26, N_ACT);
    } else if (g === 'cannon') {
      this.ev('gust', e.id, e.x, e.eyeY - 0.2, e.z, { nx: fx, ny: fy, nz: fz }); this.noise(e, 34, N_ACT);
      for (const o of this.ents) { if (!o.alive || o === e || !this.enemies(e, o)) continue; const dx = o.x - e.x, dy = o.y + o.height * 0.55 - e.eyeY, dz = o.z - e.z, d = Math.hypot(dx, dy, dz) || 1; if (d > CANNON.reach || ((dx * fx + dy * fy + dz * fz) / d < CANNON.cone && d > 1.3) || !this.geom.clear(e.x, e.eyeY, e.z, o.x, o.y + o.height * 0.55, o.z, SHOT)) continue; const k = 1 - (0.5 * d) / CANNON.reach, h = Math.hypot(fx, fz) || 1; o.vx += (fx / h) * CANNON.push * k; o.vz += (fz / h) * CANNON.push * k; o.vy = Math.max(o.vy, CANNON.lift * k + 1); o.grounded = false; o.sliding = false; o.hook = null; o.shovedBy = e.id; o.shovedAt = t; this.hurt(o, e, CANNON.damage, false, 'cannon', o.x, o.y + 1, o.z); }
      for (const s of this.shots) { const dx = s.x - e.x, dy = s.y - e.eyeY, dz = s.z - e.z, d = Math.hypot(dx, dy, dz) || 1; if (d < CANNON.reach && (dx * fx + dy * fy + dz * fz) / d > 0.6) { s.vx = fx * 20; s.vy = fy * 20 + 2; s.vz = fz * 20; } }
      e.vx -= fx * CANNON.self; e.vz -= fz * CANNON.self; const up = -fy * CANNON.self * 1.05; if (up > 1) { e.vy = Math.max(e.vy, 0) + up; e.grounded = false; } else if (!e.grounded) e.vy += up * 0.5; e.sliding = false;
    } else {
      // a step ahead, on whatever floor is there
      let x = e.x - Math.sin(e.yaw) * 1.3, z = e.z - Math.cos(e.yaw) * 1.3, y = this.geom.ground(x, z, e.y + 0.3); if (y < e.y - 3 || !this.geom.fits(x, z, y, 1)) { x = e.x; z = e.z; y = this.geom.ground(x, z, e.y); } if (y < e.y - 6) { e.gearReady = t + 0.3; return; }
      for (let i = this.springs.length - 1; i >= 0; i--) if (this.springs[i].owner === e.id) this.springs.splice(i, 1); this.springs.push({ x, y, z, owner: e.id, until: t + SPRING.last }); this.ev('spring', e.id, x, y, z); this.noise(e, 9, N_ACT);
    }
  }
  /** The hook's line is attached to a moving robot, or to a place. */
  hook(e: Ent): void { const h = e.hook; if (!h || h.id < 0) return; const o = this.ents[h.id]; if (!o.alive) { e.hook = null; return; } h.x = o.x; h.y = o.y + 1.1; h.z = o.z; }

  private combat(e: Ent): void {
    const inp = e.input, t = this.time;
    if (inp.gear && !e.prev.gear) this.gear(e);
    let w = e.weapon;
    // weapon swap
    if (inp.slot !== e.slot && t > e.meleeAt + MELEE.time) {
      e.slot = inp.slot; w = e.weapon; e.drawUntil = t + w.draw; e.reloadUntil = 0; e.burstLeft = 0; e.ads = 0; e.bloom = 0; e.shotsInRow = 0;
      this.ev('swap', e.id, e.x, e.eyeY, e.z);
    }
    const busy = t < e.drawUntil || t < e.meleeAt + MELEE.time || t < e.fragAt + 0.5;
    // reload completes
    if (e.reloadUntil > 0 && t >= e.reloadUntil) { e.mags[e.slot] = w.mag; e.reloadUntil = 0; }
    const reloading = e.reloadUntil > 0;
    if (!reloading && !busy && e.burstLeft === 0 && e.mags[e.slot] < w.mag && ((inp.reload && !e.prev.reload) || (e.mags[e.slot] === 0 && t > e.nextFire))) {
      e.reloadUntil = t + w.reload; this.ev('reload', e.id, e.x, e.eyeY, e.z); this.noise(e, 9, N_ACT);
    }
    // sights
    const wantAds = inp.ads && !reloading && !busy && !e.sprinting;
    e.ads = clamp(e.ads + (wantAds ? 1 : -1.3) * (DT / w.adsTime), 0, 1);
    // melee
    if (inp.melee && !e.prev.melee && !busy) {
      e.meleeAt = t; e.meleeDone = false; e.reloadUntil = 0; e.burstLeft = 0; this.ev('melee', e.id, e.x, e.eyeY, e.z); this.noise(e, 7, N_ACT);
    }
    if (!e.meleeDone && t >= e.meleeAt + MELEE.hitAt) { e.meleeDone = true; this.stab(e); }
    // frag
    if (inp.frag && !e.prev.frag && !busy && e.frags > 0) { e.frags--; e.fragAt = t; e.fragDone = false; e.reloadUntil = 0; e.burstLeft = 0; }
    if (!e.fragDone && t >= e.fragAt + 0.22) { e.fragDone = true; this.launch(e, 'frag'); }

    // firing
    const canFire = !busy && e.reloadUntil === 0 && t >= e.nextFire;
    if (e.burstLeft > 0 && canFire) { this.fire(e, w); e.burstLeft--; e.nextFire = t + (e.burstLeft > 0 ? w.burstDelay : w.delay); }
    else if (canFire && inp.fire && (w.auto || !e.prev.fire)) {
      if (e.mags[e.slot] > 0) {
        this.fire(e, w);
        if (w.burst > 1) { e.burstLeft = w.burst - 1; e.nextFire = t + w.burstDelay; }
        else e.nextFire = Math.max(e.nextFire + w.delay, t + w.delay - DT);
      } else if (!e.prev.fire) this.ev('dry', e.id, e.x, e.eyeY, e.z);
    }
    if (t - e.lastShot > w.delay * 1.6 + 0.06) {
      e.shotsInRow = 0;
      const k = Math.exp(-w.recover * DT); e.rPitch *= k; e.rYaw *= k;
    } else { const k = Math.exp(-1.6 * DT); e.rPitch *= k; e.rYaw *= k; }
    e.bloom = Math.max(0, e.bloom - 5.5 * DT);
  }

  /** Current shot spread half-angle in degrees. */
  spread(e: Ent): number {
    const w = e.weapon, k = e.ads * e.ads;
    const move = clamp(e.speed / 6, 0, 1.3) * w.moveSpread + (e.grounded ? 0 : 1.1);
    const hip = w.hip * (e.crouched || e.sliding ? 0.8 : 1) + move;
    const ads = w.ads + move * (w.scope ? 0.9 : 0.22);
    return hip + (ads - hip) * k + e.bloom * (1 - 0.6 * k);
  }

  private fire(e: Ent, w: Weapon): void {
    e.mags[e.slot]--; e.lastShot = this.time; e.stats.shots++; e.protectedUntil = 0;
    if (w.projectile) this.launch(e, 'shell');
    else {
      const spread = (this.spread(e) * Math.PI) / 180;
      const hurt = new Map<number, { dmg: number; head: boolean; x: number; y: number; z: number }>();
      for (let p = 0; p < w.pellets; p++) this.trace(e, w, spread, p, hurt);
      if (hurt.size) e.stats.hits++;
      for (const [id, h] of hurt) this.hurt(this.ents[id], e, h.dmg, h.head, w.id, h.x, h.y, h.z);
    }
    e.shotsInRow++;
    addRecoil(e, w, this.rng);
    e.bloom = Math.min(w.bloomMax, e.bloom + w.bloom);
    this.noise(e, 62 * w.loud, N_SHOT);
  }

  private trace(e: Ent, w: Weapon, spread: number, p: number, hurt: Map<number, { dmg: number; head: boolean; x: number; y: number; z: number }>): void {
    const r = spread * Math.sqrt(this.rng.next()), a = this.rng.next() * Math.PI * 2;
    const yaw = e.yaw + e.rYaw + r * Math.cos(a) / Math.max(0.3, Math.cos(e.pitch)), pitch = e.pitch + e.rPitch + r * Math.sin(a);
    const cp = Math.cos(pitch), dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp;
    const ox = e.x, oy = e.eyeY, oz = e.z;
    const wall = this.geom.ray(ox, oy, oz, dx, dy, dz, 150, SHOT);
    const h = this.geom.hit, wt = h.t, mat = h.solid?.mat, nx = h.nx, ny = h.ny, nz = h.nz;
    let bt = wt, who: Ent | null = null, part = 0;
    for (const o of this.ents) {
      if (!o.alive || o === e || !this.enemies(e, o)) continue;
      const q = hitBody(o, ox, oy, oz, dx, dy, dz, bt);
      if (q.part >= 0) { bt = q.t; who = o; part = q.part; }
    }
    const tx = ox + dx * bt, ty = oy + dy * bt, tz = oz + dz * bt;
    this.ev('shot', e.id, ox, oy, oz, { tx, ty, tz, weapon: w.id, first: p === 0 });
    if (who) {
      const f = clamp((bt - w.near) / (w.far - w.near), 0, 1);
      const dmg = (w.damage + (w.minDamage - w.damage) * f) * (part === 2 ? w.head : part === 0 ? w.legs : 1);
      const c = hurt.get(who.id);
      if (c) { c.dmg += dmg; c.head ||= part === 2; } else hurt.set(who.id, { dmg, head: part === 2, x: tx, y: ty, z: tz });
    } else if (wall) this.ev('impact', e.id, tx, ty, tz, { nx, ny, nz, mat, weapon: w.id });
  }

  private stab(e: Ent): void {
    let best: Ent | null = null, bd = MELEE.range;
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
    for (const o of this.ents) {
      if (!o.alive || !this.enemies(e, o)) continue;
      const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
      if (d < bd && Math.abs(o.y - e.y) < 1.5 && (dx * fx + dz * fz) / (d || 1) > 0.6 && this.geom.clear(e.x, e.eyeY, e.z, o.x, o.y + 1, o.z, SHOT)) { bd = d; best = o; }
    }
    if (!best) return;
    const facing = -Math.sin(best.yaw) * fx - Math.cos(best.yaw) * fz;
    this.ev('stab', e.id, best.x, best.y + 1.2, best.z);
    this.hurt(best, e, facing > 0.4 ? MELEE.back : MELEE.damage, false, 'melee', best.x, best.y + 1.2, best.z);
  }

  private launch(e: Ent, kind: 'frag' | 'shell'): void {
    const K = kind === 'frag' ? FRAG : SHELL;
    const pitch = Math.min(1.5, e.pitch + e.rPitch + (kind === 'frag' ? 0.12 : 0.03)), yaw = e.yaw + e.rYaw, cp = Math.cos(pitch);
    const dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp;
    const x = e.x, y = e.eyeY - 0.06, z = e.z;
    this.shots.push({ id: this.nextShot++, owner: e.id, team: e.team, kind, x, y, z, lx: x, ly: y, lz: z,
      vx: dx * K.speed + e.vx * 0.3, vy: dy * K.speed, vz: dz * K.speed + e.vz * 0.3, die: this.time + K.fuse, bounced: 0 });
    e.protectedUntil = 0;
    this.ev('throw', e.id, x, y, z, { weapon: kind === 'frag' ? 'frag' : 'launcher' });
    if (kind === 'frag') this.noise(e, 8, N_ACT);
  }

  private stepShots(): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.lx = s.x; s.ly = s.y; s.lz = s.z;
      s.vy -= 14 * DT;
      let left = DT, boom = this.time >= s.die;
      for (let k = 0; k < 3 && left > 1e-5 && !boom; k++) {
        const v = Math.hypot(s.vx, s.vy, s.vz);
        if (v < 0.05) break;
        const dx = s.vx / v, dy = s.vy / v, dz = s.vz / v, d = v * left;
        if (s.kind === 'shell') for (const o of this.ents) {
          if (o.alive && o.team !== s.team && hitBody(o, s.x, s.y, s.z, dx, dy, dz, d + 0.12).part >= 0) { boom = true; break; }
        }
        if (boom) break;
        if (this.geom.ray(s.x, s.y, s.z, dx, dy, dz, d + 0.07, SHOT)) {
          const h = this.geom.hit, go = Math.max(0, h.t - 0.07);
          s.x += dx * go; s.y += dy * go; s.z += dz * go; left -= go / v;
          const vn = s.vx * h.nx + s.vy * h.ny + s.vz * h.nz;
          const e = s.kind === 'frag' ? 0.42 : 0.5, fr = 0.78;
          s.vx = (s.vx - vn * h.nx) * fr - vn * h.nx * e; s.vy = (s.vy - vn * h.ny) * fr - vn * h.ny * e; s.vz = (s.vz - vn * h.nz) * fr - vn * h.nz * e;
          if (-vn > 2) this.ev('bounce', s.owner, s.x, s.y, s.z);
          s.bounced++;
          if (s.kind === 'shell' && s.bounced >= 3) boom = true;
        } else { s.x += dx * d; s.y += dy * d; s.z += dz * d; left = 0; }
      }
      if (boom) { this.shots.splice(i, 1); this.explode(s); }
    }
  }

  private explode(s: Shot): void {
    const K = s.kind === 'frag' ? FRAG : SHELL, owner = this.ents[s.owner];
    this.ev('boom', s.owner, s.x, s.y, s.z, { weapon: s.kind === 'frag' ? 'frag' : 'launcher' });
    this.noises.push({ id: s.owner, x: s.x, y: s.y, z: s.z, radius: 60, kind: N_BOOM });
    for (const o of this.ents) {
      if (!o.alive || (o.id !== s.owner && o.team === s.team)) continue;
      const cy = clamp(s.y, o.y + 0.2, o.y + o.height - 0.1), d = Math.hypot(o.x - s.x, cy - s.y, o.z - s.z);
      if (d > K.radius) continue;
      const seen = this.geom.clear(s.x, s.y + 0.08, s.z, o.x, o.y + o.height * 0.6, o.z, SHOT) || this.geom.clear(s.x, s.y + 0.08, s.z, o.x, o.y + o.height - 0.15, o.z, SHOT);
      if (!seen) continue;
      const f = 1 - Math.max(0, d - 0.8) / (K.radius - 0.8), dmg = K.damage * f * f * 0.45 + K.damage * f * 0.55;
      const nx = (o.x - s.x) / (d || 1), nz = (o.z - s.z) / (d || 1);
      o.vx += nx * 6 * f; o.vz += nz * 6 * f;
      if (o.grounded && f > 0.3) { o.vy = 3.4 * f; o.grounded = false; }
      if (o.id === s.owner) this.hurt(o, owner, dmg * 0.5, false, s.kind === 'frag' ? 'frag' : 'launcher', s.x, s.y, s.z);
      else { if (s.kind === 'shell') owner.stats.hits++; this.hurt(o, owner, dmg, false, s.kind === 'frag' ? 'frag' : 'launcher', s.x, s.y, s.z); }
    }
  }

  hurt(o: Ent, from: Ent, dmg: number, head: boolean, weapon: Cause, x: number, y: number, z: number): void {
    if (!o.alive || this.over || this.time < o.protectedUntil) return;
    const soak = Math.min(o.shield, dmg); o.shield -= soak;
    const real = Math.min(o.hp, dmg - soak); o.hp -= real; o.lastHurt = this.time;
    if (from !== o) {
      from.stats.damage += real + soak;
      if (head) from.stats.heads++;
      const r = o.hurtBy.get(from.id); if (r) { r.dmg += dmg; r.t = this.time; } else o.hurtBy.set(from.id, { dmg, t: this.time });
    }
    if (from !== o) this.brains[from.id]?.onLanded?.(this, from, o.id, dmg);
    const dead = o.hp <= 0.01;
    this.ev('hit', from.id, x, y, z, { other: o.id, amount: dmg, head, weapon });
    if (!dead) { this.brains[o.id]?.onHurt?.(this, o, from === o ? null : from, dmg); return; }
    o.hook = null; o.hp = 0; o.alive = false; o.diedAt = this.time; o.respawnAt = this.time + this.mode.respawn; o.killer = from.id;
    o.stats.deaths++; o.stats.streak = 0; if (this.mode.lives) { o.lives--; if (o.lives <= 0) { o.outAt = this.time; this.ev('out', o.id, o.x, o.y, o.z); } }
    if (this.spawnLog) for (let i = this.spawnLog.length - 1; i >= 0; i--) if (this.spawnLog[i].ent === o.id) { this.spawnLog[i].life = this.time - this.spawnLog[i].t; break; }
    if (from !== o) {
      from.stats.kills++; from.stats.streak++; from.stats.best = Math.max(from.stats.best, from.stats.streak);
      for (const [id, r] of o.hurtBy) if (id !== from.id && r.dmg >= 25 && this.time - r.t < 8 && this.ents[id].team !== o.team) this.ents[id].stats.assists++;
      if (this.mode.id === 'tdm') this.score[from.team]++;
      if (this.mode.ladder) { this.climb(from, 1); if (weapon === 'melee') this.climb(o, -2); }
    } else if (weapon === 'frag' || weapon === 'launcher') o.stats.kills = Math.max(0, o.stats.kills - (this.mode.id === 'koth' ? 0 : 1));
    this.ev('kill', from.id, o.x, o.y, o.z, { other: o.id, head, weapon, nx: o.x - from.x, nz: o.z - from.z });
    this.brains[o.id]?.onDeath?.(this, o);
  }

  private stepPickups(): void {
    this.map.pickups.forEach((p, i) => {
      const s = this.pickups[i];
      if (!s.ready) { if (this.time >= s.at) { s.ready = true; this.ev('pickupReady', i, p.x, p.y, p.z); } return; }
      if (this.mode.id === 'practice') return;
      for (const e of this.ents) if (e.alive && e.shield < 50 && Math.abs(e.y - p.y) < 1.2 && Math.hypot(e.x - p.x, e.z - p.z) < 1) {
        e.shield = 50; s.ready = false; s.at = this.time + p.every;
        this.ev('pickup', e.id, p.x, p.y, p.z); this.noises.push({ id: e.id, x: p.x, y: p.y, z: p.z, radius: 22, kind: N_ACT });
        break;
      }
    });
  }

  get zoneContestedNow(): boolean { return this.zoneContested; }
  inZone(e: Ent): boolean {
    const z = this.map.zones[this.zone];
    return Math.abs(e.x - z.x) < z.hx && Math.abs(e.z - z.z) < z.hz && e.y > z.y - 0.6 && e.y < z.y + 2.6;
  }

  private stepMode(): void {
    const m = this.mode;
    if (m.id === 'koth') {
      if (this.time - Math.max(this.zoneSince, this.startAt) > ZONE_TIME) {
        this.zone = (this.zone + 1) % this.map.zones.length; this.zoneSince = this.time; this.zoneOwner = -1; this.zoneAcc = 0;
        const z = this.map.zones[this.zone]; this.ev('zone', this.zone, z.x, z.y, z.z);
      }
      let a = 0, b = 0;
      for (const e of this.ents) if (e.alive && this.inZone(e)) { if (e.team === 0) a++; else b++; }
      this.zoneContested = a > 0 && b > 0;
      if (!this.zoneContested && (a > 0 || b > 0)) {
        const own = a > 0 ? 0 : 1;
        if (own !== this.zoneOwner) { this.zoneOwner = own; this.zoneAcc = 0; }
        this.zoneAcc += DT;
        for (const e of this.ents) if (e.alive && this.inZone(e)) e.stats.zone += DT;
        if (this.zoneAcc >= 1) { this.zoneAcc -= 1; this.score[own]++; }
      } else if (!a && !b) this.zoneOwner = -1;
    }
    for (let i = this.springs.length - 1; i >= 0; i--) if (this.time > this.springs[i].until) this.springs.splice(i, 1);
    let done = this.timeLeft <= 0;
    if (m.teams) { if (Math.max(this.score[0], this.score[1]) >= m.limit) done = true; }
    else if (m.lives) { const left = this.ents.filter((e) => e.lives > 0); if (left.length < 2 || this.ents.some((e, i) => !this.brains[i] && e.lives <= 0)) done = true; }
    else for (const e of this.ents) if ((m.ladder ? e.points : e.stats.kills) >= m.limit) done = true;
    if (done) {
      this.over = true;
      if (m.teams) this.winner = this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1;
      else {
        const s = this.standings();
        this.winner = s.length > 1 && s[0].stats.kills === s[1].stats.kills && s[0].stats.deaths === s[1].stats.deaths && s[0].points === s[1].points && s[0].lives === s[1].lives ? -1 : s[0].id;
      }
      this.ev('end', this.winner, 0, 0, 0);
    }
  }

  standings(): Ent[] {
    return [...this.ents].sort((a, b) => b.lives - a.lives || b.outAt - a.outAt || b.points - a.points || b.stats.kills - a.stats.kills || a.stats.deaths - b.stats.deaths || b.stats.damage - a.stats.damage);
  }
  resetStats(): void { for (const e of this.ents) e.stats = newStats(); }
}

const res = { t: 0, part: -1 };
/** Ray against a body made of a head sphere and two upright capsules. part: 2 head, 1 torso, 0 legs, -1 miss. */
export function hitBody(o: Ent, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number): { t: number; part: number } {
  res.t = maxT; res.part = -1;
  const mx = o.x - ox, mz = o.z - oz, my = o.y + o.height * 0.5 - oy;
  const along = mx * dx + my * dy + mz * dz;
  if (along < -1.2 || along > maxT + 1.2) return res;
  if (mx * mx + my * my + mz * mz - along * along > 1.4) return res;
  const h = o.height;
  seg(o.x, o.z, o.y + 0.18, o.y + h * 0.42, 0.2, 0, ox, oy, oz, dx, dy, dz);
  seg(o.x, o.z, o.y + h * 0.5, o.y + h * 0.74, 0.27, 1, ox, oy, oz, dx, dy, dz);
  seg(o.x, o.z, o.y + h - 0.17, o.y + h - 0.17, 0.17, 2, ox, oy, oz, dx, dy, dz);
  return res;
}
function seg(x: number, z: number, y0: number, y1: number, r: number, part: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): void {
  // closest approach between the ray and a vertical segment
  const wx = ox - x, wz = oz - z, a = dx * dx + dz * dz;
  let t = a > 1e-8 ? -(wx * dx + wz * dz) / a : 0;
  let y = clamp(oy + dy * t, y0, y1);
  t = -(wx * dx + (oy - y) * dy + wz * dz);
  y = clamp(oy + dy * t, y0, y1);
  t = -(wx * dx + (oy - y) * dy + wz * dz);
  if (t < 0) return;
  const px = wx + dx * t, py = oy + dy * t - y, pz = wz + dz * t, d2 = px * px + py * py + pz * pz;
  if (d2 > r * r) return;
  const hit = Math.max(0, t - Math.sqrt(r * r - d2));
  if (hit < res.t) { res.t = hit; res.part = part; }
}
export { SIGHT };
