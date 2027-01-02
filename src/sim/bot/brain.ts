import { SHOT, SIGHT } from '../geom.ts';
import { DROP, JUMP, PAD, type Way } from '../nav.ts';
import { pressWarns } from '../movers.ts';
import { COPIES, RIVALS, bend, type HabitId } from './habits.ts';
import { HIST, HSTRIDE, type Ent } from '../player.ts';
import { Rng, clamp, wrap } from '../rng.ts';
import { FRAG, PRIMARIES, SHELL, type WeaponId } from '../weapons.ts';
import { DT, N_BOOM, N_SHOT, N_STEP, type Controller, type World } from '../world.ts';
import { skillAt, type Skill } from './skill.ts';

const DEG = Math.PI / 180;
/** What a bot thinks it knows about one enemy. Never filled from anything but sight, sound, pain or a teammate's call. */
interface Belief {
  id: number; x: number; y: number; z: number; vx: number; vz: number; h: number;
  /** When this was last true, and when the enemy was last actually seen. */
  t: number; seen: number;
  /** 0..1; reaches 1 when the bot has registered the enemy. */
  aware: number; los: boolean; noticed: boolean; since: number;
  headOnly: boolean; luck: number;
}
/** How strongly a flanking bot avoids open ground, against walking distance. */
const GO_ROUND = 7;
export type Plan = 'roam' | 'fight' | 'cover' | 'hold' | 'hunt' | 'zone' | 'item' | 'dodge' | 'close' | 'perch';

export interface Traits { bold: number; weapon: WeaponId | null; habit: HabitId | null; }

export class Brain implements Controller {
  s: Skill; rng: Rng; level: number;
  bold: number; favourite: WeaponId | null;
  beliefs = new Map<number, Belief>();
  target: Belief | null = null;
  plan: Plan = 'roam';
  // aim state
  private vyaw = 0; private vpitch = 0; private ox = 0; private oy = 0; private fx = 0; private fy = 0;
  private goHead = false; private headRoll = 0; private onSince = -1; private clickAt = 0; private burstEnd = 0; private pauseTill = 0;
  private lookYaw = 0; private lookPitch = 0; private glanceAt = 0; private sweep = 0; private lastTarget = -1;
  // movement state
  way: Way[] = []; private wi = 0; private goalTac = -1;
  private strafe = 0; private strafeTill = 0; private range = 0; private holdTill = 0; private coverTill = 0; private crouchTill = 0; private slideTill = 0; private hopAt = -1;
  private nearWi = -1; private nearD = 0; private nearT = 0; private replanT = 0; private nextThink = 0; private spotX = 0; private spotZ = 0; private spotT = 0; private jam = 0; private jumpNow = false; private wantMove = false; private peekFrom = -1;
  private fragPlan: { yaw: number; pitch: number; till: number } | null = null; private nextFrag = 0;
  private pain: { x: number; y: number; z: number; id: number; at: number } | null = null;
  /** Seconds spent wanting to get closer without being able to. */
  private held = 0; private lowTill = 0; private wantReload = false;
  // where the hunted enemy could have got to since it was last seen
  private prob: Float32Array | null = null; private tmp: Float32Array | null = null; private probFor = -1; private probT = 0;
  private danger: Float32Array | null = null;
  private visited: number[] = [];
  // the trade so far: damage landed on each enemy (from hit markers) and taken just now
  private landed = new Map<number, { dmg: number; t: number }>(); private took = 0; private tookT = -9;
  /** Where enemies have been met this match. Kept across lives, so a favourite spot stops being safe. */
  private haunts: Float32Array | null = null; private hauntT = 0;
  /** A named rival's habit, and for the Foreman the one being copied. */
  rival: HabitId | null; habit: HabitId | null; private plain: Skill; private copyAt = 0;
  /** Charge: when the horn ends and the run ends. Perch: shots fired from here. */
  windTill = 0; chargeTill = 0; private shotsHere = 0; private humAt = 0; private blastAt = 0;
  /** Test counters. */
  jams = 0; longestJam = 0; jamAt: number[][] = [];

  constructor(level: number | Skill, seed: number, traits?: Partial<Traits>) {
    this.level = typeof level === 'number' ? level : 0;
    this.s = typeof level === 'number' ? skillAt(level) : level;
    this.rng = new Rng(seed);
    this.bold = traits?.bold ?? this.rng.range(0.25, 0.85);
    this.favourite = traits?.weapon ?? null; this.plain = this.s;
    this.rival = this.habit = traits?.habit ?? null; if (this.rival) this.become(this.rival === 'foreman' ? COPIES[0] : this.rival);
  }
  private become(h: HabitId): void { this.habit = h; this.s = bend(this.plain, h); this.favourite = RIVALS[h].weapon; if (h === 'tusk' || h === 'magnet') this.bold = 1; }
  /** New skill at the same habits, for bots that adapt during a match. */
  retune(s: Skill): void { this.plain = s; this.s = this.habit ? bend(s, this.habit) : s; }

  onLanded(w: World, _e: Ent, id: number, dmg: number): void { const l = this.landed.get(id); if (l && w.time - l.t < 6) { l.dmg += dmg; l.t = w.time; } else this.landed.set(id, { dmg, t: w.time }); }
  /** Health the bot would guess an enemy has left, going only by the hits it has landed. */
  private guessHp(w: World, id: number): number { const l = this.landed.get(id); return l && w.time - l.t < 6 ? Math.max(5, 100 - l.dmg) : 100; }
  private noteHaunt(w: World, x: number, y: number, z: number, k: number): void { const n = w.map.nav, h = (this.haunts ??= new Float32Array(n.tn)); h[n.tacAt(x, y, z)] += k; }
  onSpawn(w: World, e: Ent): void {
    this.landed.clear(); this.took = 0;
    this.beliefs.clear(); this.target = null; this.way = []; this.plan = 'roam'; this.fragPlan = null; this.pain = null; this.prob = null; this.probFor = -1;
    this.vyaw = this.vpitch = this.fx = this.fy = 0; this.nextThink = 0; this.lookYaw = e.yaw; this.lookPitch = 0; this.jam = 0; this.spotT = w.time; this.spotX = e.x; this.spotZ = e.z;
    this.windTill = this.chargeTill = this.shotsHere = this.blastAt = 0; if (this.habit) e.gear = RIVALS[this.habit].gear; if (this.rival === 'foreman') w.ev('copy', e.id, e.x, e.y, e.z);
    this.nextFrag = w.time + this.rng.range(2, 5); this.coverTill = this.holdTill = this.lowTill = 0; this.peekFrom = -1;
  }
  onDeath(w: World, e: Ent): void {
    // remembers where it was killed from, if it ever saw or felt where that was
    const b = e.killer >= 0 && e.killer !== e.id ? this.beliefs.get(e.killer) : null; if (b && w.time - b.t < 3) this.noteHaunt(w, b.x, b.y, b.z, 3);
    if (this.rival === 'foreman') { this.copyAt = (this.copyAt + 1) % COPIES.length; this.become(COPIES[this.copyAt]); e.nextPrimary = this.favourite!; return; }
    if (this.rival) return;
    if (this.favourite === null || this.rng.chance(0.2)) e.nextPrimary = pickWeapon(this.rng);
  }
  onHurt(w: World, e: Ent, from: Ent | null, dmg: number): void {
    if (!from) return;
    // a shot stings from a direction, not from an exact place
    const d = Math.hypot(from.x - e.x, from.z - e.z), err = 0.06 + this.s.hearErr;
    const at = w.time + this.s.react * 0.75;
    if (!this.pain || this.pain.at < w.time - 0.3) this.pain = { x: from.x + this.rng.gauss() * d * err, y: from.y, z: from.z + this.rng.gauss() * d * err, id: from.id, at };
    this.took = w.time - this.tookT > 1.5 ? dmg : this.took + dmg; this.tookT = w.time;
  }

  private belief(id: number): Belief {
    let b = this.beliefs.get(id);
    if (!b) { b = { id, x: 0, y: 0, z: 0, vx: 0, vz: 0, h: 1.8, t: -99, seen: -99, aware: 0, los: false, noticed: false, since: 0, headOnly: false, luck: 1 }; this.beliefs.set(id, b); }
    return b;
  }

  // ------------------------------------------------------------------ senses
  private look(w: World, e: Ent): void {
    const dt = DT * 3, half = (this.s.fov * DEG) / 2, yaw = e.yaw + e.rYaw, g = w.geom, ey = e.eyeY;
    for (const o of w.ents) {
      if (!w.enemies(e, o)) continue;
      if (!o.alive) { const q = this.beliefs.get(o.id); if (q) this.beliefs.delete(o.id); continue; }
      const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz) || 0.01;
      const off = Math.abs(wrap(Math.atan2(-dx, -dz) - yaw));
      const pit = Math.abs(Math.atan2(o.eyeY - ey, d) - e.pitch);
      let part = 0, head = false;
      if ((off < half && pit < 0.75) || d < 1.6) {
        const top = o.y + o.height - 0.15, mid = o.y + o.height * 0.6;
        head = g.clear(e.x, ey, e.z, o.x, top, o.z, SIGHT);
        const body = g.clear(e.x, ey, e.z, o.x, mid, o.z, SIGHT);
        part = (head ? 0.45 : 0) + (body ? 0.55 : 0);
        if (!body) { // shoulders sticking out
          const px = (-dz / d) * 0.24, pz = (dx / d) * 0.24;
          if (g.clear(e.x, ey, e.z, o.x + px, mid + 0.15, o.z + pz, SIGHT) || g.clear(e.x, ey, e.z, o.x - px, mid + 0.15, o.z - pz, SIGHT)) part += 0.3;
        }
        if (part > 0) head = head && !body;
        // in the dark only the lamps, or being close, give someone away
        if (w.map.dark && d > 7 + 45 * w.lit(o)) part = 0;
      }
      if (part === 0) {
        const b = this.beliefs.get(o.id);
        if (b) { b.los = false; b.aware = Math.max(b.noticed ? 0.35 : 0, b.aware - dt * 0.9); if (w.time - b.seen > 0.7) b.noticed = false; }
        continue;
      }
      const b = this.belief(o.id);
      if (!b.los) { b.los = true; b.luck = clamp(1 + this.rng.gauss() * 0.22, 0.6, 1.7); }
      if (!b.noticed) {
        const side = off / half, near = w.time - b.t < 2.5 ? 0.72 : 1;
        const slow = this.s.react * b.luck * (1 + 0.9 * side * side) * (1 + Math.max(0, d - 18) / 55) * near * (o.crouched && o.speed < 1 ? 1.25 : 1) / (0.45 + 0.55 * Math.min(1, part * 1.2));
        b.aware += dt / slow;
        if (b.aware >= 1) {
          b.noticed = true; b.since = w.time; b.aware = 1;
          // the first swing toward a new target over- or undershoots
          const away = wrap(Math.atan2(-dx, -dz) - yaw);
          this.fx += this.rng.gauss() * this.s.flick * (Math.abs(away) + 0.05); this.fy += this.rng.gauss() * this.s.flick * 0.4 * (Math.abs(away) + 0.05);
          if (this.s.team > 0 && w.mode.teams && this.rng.chance(this.s.team)) w.callouts.push({ team: e.team, from: e.id, id: o.id, x: o.x + this.rng.gauss() * 1.2, y: o.y, z: o.z + this.rng.gauss() * 1.2, at: w.time + 0.5 });
          this.nextThink = Math.min(this.nextThink, w.time);
        }
      } else b.aware = 1;
      if (b.noticed) { b.headOnly = head; this.recall(w, o, b); }
    }
  }
  /** Copy what the enemy was doing a moment ago: eyes and hands always lag. */
  private recall(w: World, o: Ent, b: Belief): void {
    const back = Math.round(this.s.lag / DT), slot = ((w.tick - back) % HIST + HIST) % HIST, h = o.hist, i = slot * HSTRIDE;
    b.x = h[i]; b.y = h[i + 1]; b.z = h[i + 2]; b.vx = h[i + 3]; b.vz = h[i + 4]; b.h = h[i + 5]; b.t = b.seen = w.time;
    if (w.time > this.hauntT) { this.hauntT = w.time + 0.5; if (this.haunts) for (let a = 0; a < this.haunts.length; a++) this.haunts[a] *= 0.99; this.noteHaunt(w, b.x, b.y, b.z, 0.4); }
  }

  private listen(w: World, e: Ent): void {
    for (const n of w.heard) {
      if (n.id === e.id || !w.enemies(e, w.ents[n.id])) continue;
      const d = Math.hypot(n.x - e.x, n.z - e.z, n.y - e.y - 1);
      let r = n.radius * (n.kind === N_SHOT || n.kind === N_BOOM ? 0.5 + 0.5 * this.s.hear : this.s.hear);
      if (d > r) continue;
      if (n.kind !== N_SHOT && !w.geom.clear(e.x, e.eyeY, e.z, n.x, n.y, n.z, SIGHT)) r *= 0.62;
      if (d > r || !w.ents[n.id].alive) continue;
      const b = this.belief(n.id);
      if (b.noticed && w.time - b.seen < 0.8) continue;
      const err = d * this.s.hearErr * (n.kind === N_STEP ? 1.15 : 1), old = w.time - b.t;
      const nx = n.x + this.rng.gauss() * err, nz = n.z + this.rng.gauss() * err;
      const k = old < 1.2 ? 0.4 : 1;
      b.x = old > 50 ? nx : b.x + (nx - b.x) * k; b.z = old > 50 ? nz : b.z + (nz - b.z) * k; b.y = n.y - 1; b.vx = b.vz = 0; b.t = w.time;
      if (this.probFor === n.id) this.seedProb(w, b, 0.6);
    }
    for (const c of w.callouts) {
      if (c.team !== e.team || c.from === e.id || w.time < c.at || w.time > c.at + DT * 1.5 || !w.ents[c.id].alive) continue;
      const b = this.belief(c.id);
      if (b.noticed || w.time - b.t < 0.6 || !this.rng.chance(this.s.team)) continue;
      b.x = c.x; b.y = c.y; b.z = c.z; b.vx = b.vz = 0; b.t = w.time - 0.4;
    }
    if (this.pain && w.time >= this.pain.at) {
      const p = this.pain; this.pain = null;
      if (w.ents[p.id].alive) { const b = this.belief(p.id); if (!b.noticed) { b.x = p.x; b.y = p.y; b.z = p.z; b.vx = b.vz = 0; b.t = w.time; b.aware = Math.max(b.aware, 0.4); this.nextThink = w.time; } }
    }
  }

  // ------------------------------------------------------------------ search map
  private seedProb(w: World, b: Belief, blend = 1): void {
    const T = w.map.nav.tn;
    if (!this.prob) { this.prob = new Float32Array(T); this.tmp = new Float32Array(T); }
    const p = this.prob; for (let i = 0; i < T; i++) p[i] *= 1 - blend;
    p[w.map.nav.tacAt(b.x, b.y, b.z)] += blend;
    this.probFor = b.id; this.probT = w.time;
  }
  /** Let the guess spread along the floor at running pace, and rule out places in plain view. */
  private spreadProb(w: World, e: Ent): void {
    const dt = w.time - this.probT;
    if (!this.prob || !this.tmp || dt < 0.2) return;
    this.probT = w.time;
    const n = w.map.nav, T = n.tn, p = this.prob, q = this.tmp; q.fill(0);
    for (let a = 0; a < T; a++) {
      const v = p[a]; if (v < 1e-4) continue;
      const adj = n.tadj[a]; let out = 0;
      for (const l of adj) { const f = Math.min(0.2, (dt * 3.6) / Math.max(1, l.d) / Math.max(3, adj.length) * 1.7) * v; q[l.to] += f; out += f; }
      q[a] += v - out;
    }
    const me = n.tacAt(e.x, e.y, e.z), half = (this.s.fov * DEG) / 2; let sum = 0;
    for (let a = 0; a < T; a++) {
      if (q[a] < 1e-4) { q[a] = 0; continue; }
      if (n.see[me * T + a]) {
        const dx = n.tx[a] - e.x, dz = n.tz[a] - e.z, d = Math.hypot(dx, dz);
        if (d < 1.5 || (d < 32 && Math.abs(wrap(Math.atan2(-dx, -dz) - e.yaw)) < half * 0.85)) q[a] *= 0.25;
      }
      sum += q[a];
    }
    if (sum < 0.02) { const b = this.beliefs.get(this.probFor); if (b && w.time - b.seen > 1) b.t = -99; this.prob = null; this.probFor = -1; return; }
    for (let a = 0; a < T; a++) p[a] = q[a] / sum;
  }

  // ------------------------------------------------------------------ decisions
  private pickTarget(w: World, e: Ent): void {
    let best: Belief | null = null, bs = 1e9;
    for (const b of this.beliefs.values()) {
      const age = w.time - b.t, sees = b.noticed && w.time - b.seen < 0.25;
      if (age > this.s.memory) continue;
      const d = Math.hypot(b.x - e.x, b.z - e.z), off = Math.abs(wrap(Math.atan2(-(b.x - e.x), -(b.z - e.z)) - e.yaw));
      let sc = d + off * 5 + age * 5 + (sees ? 0 : 60);
      if (b === this.target) sc -= 6;
      if (w.mode.teams && !sees) for (const o of w.ents) { const k = w.brains[o.id]; if (o !== e && o.team === e.team && k instanceof Brain && k.target?.id === b.id) sc += 7 * this.s.team; }
      if (sc < bs) { bs = sc; best = b; }
    }
    this.target = best;
    const id = best ? best.id : -1;
    if (id !== this.lastTarget) { this.lastTarget = id; this.headRoll = 0; this.onSince = -1; }
  }

  private setDanger(w: World, from: number, amount: number): Float32Array {
    const n = w.map.nav, T = n.tn, d = (this.danger ??= new Float32Array(T));
    for (let a = 0; a < T; a++) d[a] = n.see[from * T + a] ? amount : 0;
    return d;
  }
  /** Costs for going round: stay out of the enemy's likely view, and prefer indoor and side routes to open ground. */
  private quiet(w: World, from: number, amount: number): Float32Array {
    const n = w.map.nav, d = from >= 0 ? this.setDanger(w, from, amount) : (this.danger ??= new Float32Array(n.tn)).fill(0);
    for (let a = 0; a < n.tn; a++) d[a] += n.open[a] * GO_ROUND;
    return d;
  }
  /** Armour that is ready, close, and out of the enemy's sight: a better place to recover than the nearest wall. */
  private refuge(w: World, e: Ent, from: number): number {
    const n = w.map.nav; let best = -1, bs = 22;
    w.pickups.forEach((q, i) => {
      if (!q.ready) return; const p = w.map.pickups[i], a = n.tacAt(p.x, p.y, p.z), d = Math.hypot(p.x - e.x, p.z - e.z) + Math.abs(p.y - e.y) * 2;
      if (!n.see[from * n.tn + a] && d < bs && Math.hypot(p.x - n.tx[from], p.z - n.tz[from]) > d * 0.8) { bs = d; best = i; }
    });
    return best;
  }
  private goTo(w: World, e: Ent, tac: number, danger: Float32Array | null): boolean {
    const n = w.map.nav;
    if (tac === this.goalTac && this.wi < this.way.length) return true;
    const p = n.path(e.x, e.y, e.z, n.tnode[tac], danger);
    if (!p || !p.length) { this.goalTac = -1; this.way = []; return false; }
    this.way = p; this.wi = 0; this.goalTac = tac;
    return true;
  }
  private get arrived(): boolean { return this.wi >= this.way.length; }

  /** Nearby spot the threat cannot see, reached without crossing its view where possible. */
  private findCover(w: World, e: Ent, from: number, reach: number): number {
    const n = w.map.nav, T = n.tn; let best = -1, bs = 1e9;
    const fx = n.tx[from], fz = n.tz[from];
    for (let a = 0; a < T; a++) {
      const d = Math.hypot(n.tx[a] - e.x, n.tz[a] - e.z) + Math.abs(n.ty[a] - e.y) * 2;
      if (d > reach || n.see[from * T + a]) continue;
      const df = Math.hypot(n.tx[a] - fx, n.tz[a] - fz);
      let sc = d * 1.1 + n.open[a] * 14 + (df < 5 ? 8 : 0);
      for (const b of this.beliefs.values()) if (b.id !== this.target?.id && w.time - b.t < 4 && n.see[n.tacAt(b.x, b.y, b.z) * T + a]) sc += 7;
      if (sc < bs) { bs = sc; best = a; }
    }
    return best;
  }
  /** Spot with a view of the enemy's likely position, preferably from a new angle and a comfortable range. */
  private findVantage(w: World, e: Ent, at: number): number {
    const n = w.map.nav, T = n.tn, best = e.weapon.best, tx = n.tx[at], tz = n.tz[at]; let pick = -1, bs = 1e9;
    const old = this.peekFrom >= 0 ? Math.atan2(n.tx[this.peekFrom] - tx, n.tz[this.peekFrom] - tz) : 99;
    for (let i = 0; i < 70; i++) {
      const a = this.rng.int(T);
      if (!n.see[at * T + a]) continue;
      const d = Math.hypot(n.tx[a] - tx, n.tz[a] - tz), me = Math.hypot(n.tx[a] - e.x, n.tz[a] - e.z);
      let sc = me * 0.8 + n.open[a] * 16 + (d < best[0] ? (best[0] - d) * 2 : d > best[1] ? (d - best[1]) * 1.2 : 0);
      if (old < 9) sc += (1 - Math.min(1, Math.abs(wrap(Math.atan2(n.tx[a] - tx, n.tz[a] - tz) - old)))) * 9 * this.s.flank;
      if (sc < bs) { bs = sc; pick = a; }
    }
    return pick;
  }

  /** Somewhere high or open with a long view, well away from whoever it has in mind. */
  private perch(w: World, e: Ent): void {
    const n = w.map.nav, b = this.target; let best = -1, bs = -1e9; for (let i = 0; i < 60; i++) { const a = this.rng.int(n.tn), d = b ? Math.hypot(n.tx[a] - b.x, n.tz[a] - b.z) : 20, me = Math.hypot(n.tx[a] - e.x, n.tz[a] - e.z); const sc = n.open[a] * 26 + Math.min(6, n.ty[a]) * 0.7 - Math.max(0, 15 - d) * 1.3 - me * 0.2 - (me < 6 ? 12 : 0) + this.rng.next() * 4; if (sc > bs) { bs = sc; best = a; } }
    this.shotsHere = 0; this.goalTac = -1; if (this.goTo(w, e, best, null)) this.plan = 'perch';
  }
  private decide(w: World, e: Ent): void {
    const n = w.map.nav, T = n.tn, s = this.s, t = w.time, r = this.rng, wp = e.weapon;
    this.nextThink = t + s.think * r.range(0.8, 1.25);
    this.pickTarget(w, e);
    const b = this.target, sees = !!b && b.noticed && t - b.seen < 0.3;
    const low = e.hp + e.shield < 38 + 12 * (1 - this.bold), empty = e.mags[e.slot] === 0 || e.reloadUntil > 0;

    // live grenade nearby
    if (s.think < 0.4) for (const g of w.shots) {
      if (g.kind !== 'frag' || Math.hypot(g.x - e.x, g.z - e.z) > FRAG.radius + 0.6 || Math.abs(g.y - e.y) > 3 || g.die - t > FRAG.fuse - s.react) continue;
      if (g.team === e.team && g.owner !== e.id) continue;
      const away = this.findCover(w, e, n.tacAt(g.x, g.y, g.z), 9);
      if (away >= 0 && this.plan !== 'dodge') { this.goalTac = -1; this.goTo(w, e, away, null); this.plan = 'dodge'; this.coverTill = g.die + 0.2; }
      return;
    }
    if (this.plan === 'dodge' && t < this.coverTill && !(sees && this.arrived)) return;

    const bt = b ? n.tacAt(b.x, b.y, b.z) : -1;
    if (this.habit === 'longshot') {
      if (this.plan === 'perch' && !this.arrived && !(sees && b && this.dist(e, b) < 9)) return;
      if (this.shotsHere >= 2 && e.burstLeft === 0) { this.perch(w, e); return; }
      if (!sees && (!b || t - b.t > 2.5) && this.plan !== 'item' && w.mode.id !== 'koth') { if (this.plan !== 'perch' && this.plan !== 'hold') this.perch(w, e); else if (this.plan === 'perch') { this.plan = 'hold'; this.holdTill = t + 7; this.way = []; this.goalTac = -1; } else if (t > this.holdTill) this.perch(w, e); return; }
    }
    // fall back to heal, but only once out of sight: leaving a fight in plain view loses far more of them than it saves
    if (b && low && sees) this.lowTill = t + 1;
    if (b && !sees && low && t - b.t < 6 && t > this.lowTill) {
      this.lowTill = t + 1.2;
      const winning = this.guessHp(w, b.id) < 40 && !empty; // finish the job
      if (r.chance(s.cover) && !(winning && r.chance(this.bold))) {
        const q = e.shield < 50 && r.chance(s.items) ? this.refuge(w, e, bt) : -1, p = w.map.pickups[q];
        if (q >= 0) { this.goalTac = -1; if (this.goTo(w, e, n.tacAt(p.x, p.y, p.z), this.setDanger(w, bt, 2.2))) { this.way.push({ x: p.x, y: p.y, z: p.z, link: 0 }); this.plan = 'cover'; this.coverTill = t + 8; this.peekFrom = n.tacAt(e.x, e.y, e.z); return; } }
        const c = this.findCover(w, e, bt, 15);
        if (c >= 0) { this.goalTac = -1; this.goTo(w, e, c, this.setDanger(w, bt, 2.2)); this.plan = 'cover'; this.coverTill = t + 5.5; this.peekFrom = n.tacAt(e.x, e.y, e.z); return; }
      }
    }
    if (this.plan === 'cover' && t < this.coverTill) {
      const hidden = !sees, healed = e.hp > 78 && !empty;
      if (sees && this.arrived) this.plan = 'fight'; // found: stand and shoot no longer works, so move and fight
      else if (!(healed && hidden)) { if (this.arrived && hidden && e.mags[0] < e.weapon.mag * 0.7) this.wantReload = true; return; }
    }

    if (sees && b) {
      // too far away and the straight way is blocked by a drop or a wall: take the route round instead of waiting
      if (this.plan === 'close' && !this.arrived && this.dist(e, b) > wp.best[1]) return;
      if (this.plan === 'fight' && this.held > 1 && this.dist(e, b) > wp.best[1]) { this.held = 0; this.goalTac = -1; if (this.goTo(w, e, bt, null)) { this.plan = 'close'; return; } }
      this.plan = 'fight'; this.way = []; this.goalTac = -1;
      this.pickStrafe(w, e, b);
      return;
    }
    // top up while nobody is around
    if ((!b || t - b.t > 1.2) && e.mags[e.slot] < wp.mag * (0.35 + 0.35 * s.cover)) this.wantReload = true;

    // objective
    if (w.mode.id === 'koth') {
      const z = w.map.zones[w.zone], inside = w.inZone(e), keen = 0.55 + 0.45 * s.team;
      const mates = w.ents.filter((o) => o !== e && o.alive && o.team === e.team && w.inZone(o)).length;
      if (inside && (mates < 2 || w.zoneContestedNow)) {
        if (b && t - b.t < 3 && this.dist(e, b) < 9 && r.chance(this.bold * 0.4)) { /* chase below */ }
        else {
          if (this.plan !== 'zone' || (this.arrived && r.chance(0.12))) { this.goTo(w, e, this.zoneSpot(w, z), null); }
          this.plan = 'zone'; return;
        }
      } else if (!inside && (mates < 3 || w.zoneContestedNow) && r.chance(keen)) {
        if (this.plan !== 'zone' || this.arrived) { this.goTo(w, e, this.zoneSpot(w, z), r.chance(s.flank) ? this.quiet(w, b ? bt : -1, 1.2) : null); }
        this.plan = 'zone'; return;
      }
    }

    // shield pickup
    if (e.shield < 25 && (!b || t - b.t > 2)) for (let i = 0; i < w.pickups.length; i++) {
      const p = w.map.pickups[i], pd = Math.hypot(p.x - e.x, p.z - e.z);
      if (this.plan === 'item' && !this.arrived) return;
      if (!w.pickups[i].ready || pd > 24 || !r.chance(s.items * 0.22)) continue;
      if (this.goTo(w, e, n.tacAt(p.x, p.y, p.z), null)) { this.way.push({ x: p.x, y: p.y, z: p.z, link: 0 }); this.plan = 'item'; return; }
    }

    if (b) {
      // out of sight: hold the angle, go round, or walk it down
      const age = t - b.t;
      if (this.probFor !== b.id || !this.prob) this.seedProb(w, b);
      if (this.plan === 'fight') {
        this.peekFrom = n.tacAt(e.x, e.y, e.z);
        const weak = this.guessHp(w, b.id) < 45 && e.hp > 40; // it ran off hurt: go after it before it heals
        if (!(weak && r.chance(s.cover)) && r.chance(0.55 * s.cover * (1.1 - this.bold)) && e.mags[0] > 0) { this.plan = 'hold'; this.holdTill = t + r.range(0.7, 2.4); this.way = []; this.goalTac = -1; if (r.chance(0.5 * s.agile)) this.crouchTill = this.holdTill; return; }
        this.plan = 'hunt'; this.goalTac = -1; this.way = [];
      }
      if (this.plan === 'hold' && t < this.holdTill) return;
      const guess = this.bestGuess(w, e, bt);
      if (this.plan !== 'hunt' || this.arrived || r.chance(0.05)) {
        this.plan = 'hunt';
        const sneaky = r.chance(s.flank), v = sneaky ? this.findVantage(w, e, guess) : -1;
        const goal = v >= 0 ? v : guess;
        this.goalTac = -1;
        if (this.arrived && Math.hypot(n.tx[goal] - e.x, n.tz[goal] - e.z) < 1.6) { // already there: nobody home
          if (s.search < 0.3 || age > s.memory * 0.7) b.t = -99;
        }
        this.goTo(w, e, goal, sneaky ? this.quiet(w, guess, 1.6) : null);
      }
      return;
    }

    if (this.plan !== 'roam' || this.arrived) {
      this.plan = 'roam';
      let best = -1, bs = -1e9;
      for (let i = 0; i < 14; i++) {
        const a = r.int(T), d = Math.hypot(n.tx[a] - e.x, n.tz[a] - e.z);
        let sc = r.next() * 10 - Math.abs(d - 16) * 0.5 + (n.ty[a] > 2.5 ? 2 : 0);
        if (this.haunts) sc += Math.min(7, this.haunts[a] * 1.6) * s.search;
        for (const v of this.visited) if (Math.hypot(n.tx[a] - n.tx[v], n.tz[a] - n.tz[v]) < 7) sc -= 5;
        if (w.mode.teams) for (const o of w.ents) if (o !== e && o.alive && o.team === e.team) { const m = Math.hypot(n.tx[a] - o.x, n.tz[a] - o.z); if (m < 6) sc -= 3; }
        if (sc > bs) { bs = sc; best = a; }
      }
      this.visited.push(best); if (this.visited.length > 5) this.visited.shift();
      this.goTo(w, e, best, r.chance(s.flank) ? this.quiet(w, -1, 0) : null);
    }
  }
  private dist(e: Ent, b: Belief): number { return Math.hypot(b.x - e.x, b.z - e.z, b.y - e.y); }
  private zoneSpot(w: World, z: { x: number; y: number; z: number; hx: number; hz: number }): number {
    const n = w.map.nav; let best = n.tacAt(z.x, z.y, z.z), bs = 1e9;
    for (let a = 0; a < n.tn; a++) if (Math.abs(n.tx[a] - z.x) < z.hx - 0.5 && Math.abs(n.tz[a] - z.z) < z.hz - 0.5 && Math.abs(n.ty[a] - z.y) < 1.4) {
      const sc = n.open[a] * 10 * this.s.cover + this.rng.next() * 4; if (sc < bs) { bs = sc; best = a; }
    }
    return best;
  }
  private bestGuess(w: World, e: Ent, last: number): number {
    if (!this.prob || !this.rng.chance(this.s.search)) return last;
    const n = w.map.nav, p = this.prob; let best = last, bs = -1;
    for (let a = 0; a < n.tn; a++) if (p[a] > 0.002) { const sc = p[a] / (6 + Math.hypot(n.tx[a] - e.x, n.tz[a] - e.z)); if (sc > bs) { bs = sc; best = a; } }
    return best;
  }

  private pickStrafe(w: World, e: Ent, b: Belief): void {
    const t = w.time, r = this.rng, s = this.s;
    if (t < this.strafeTill) return;
    this.strafeTill = t + r.range(0.22, 0.75) * (1.5 - 0.5 * s.strafe);
    const d = this.dist(e, b), best = e.weapon.best;
    if (!r.chance(s.strafe)) this.strafe = 0;
    else if (this.strafe === 0) this.strafe = r.chance(0.5) ? 1 : -1;
    else if (r.chance(0.72)) this.strafe = -this.strafe;
    // losing the trade: keep shooting, but sidestep towards whichever side has a corner to slip behind
    const losing = e.reloadUntil > 0 || (t - this.tookT < 1 && e.hp + e.shield < this.guessHp(w, b.id) - 15);
    if (losing && r.chance(s.cover)) {
      const n = w.map.nav, at = n.tacAt(b.x, b.y, b.z) * n.tn, fx = (b.x - e.x) / (d || 1), fz = (b.z - e.z) / (d || 1);
      const hid = (k: number) => { for (const q of [1.3, 2.4]) { const x = e.x - fz * k * q, z = e.z + fx * k * q; if (n.at(x, e.y, z, 0.75) < 0) return 0; if (!n.see[at + n.tacAt(x, e.y, z)]) return 3 - q; } return 0; };
      const l = hid(-1), q = hid(1); if (l || q) { this.strafe = q > l ? 1 : l > q ? -1 : this.strafe || 1; this.strafeTill = t + 0.45; }
    }
    this.range = d > best[1] ? 1 : d < best[0] ? -0.8 : r.chance(0.3 * this.bold) ? 0.6 : 0;
    if (d > best[1] && s.cover > 0.5 && e.weapon.id !== 'shotgun' && e.weapon.id !== 'smg') this.range = 0.5;
    if (r.chance(s.agile * 0.22) && d < 16) this.crouchTill = t + r.range(0.25, 0.6);
    else if (r.chance(s.agile * (e.weapon.id === 'smg' || e.weapon.id === 'shotgun' ? 0.3 : 0.1)) && d < 12) this.jumpNow = true;
  }

  // ------------------------------------------------------------------ main step
  think(w: World, e: Ent): void {
    const inp = e.input, t = w.time, s = this.s;
    inp.fire = inp.jump = inp.crouch = inp.reload = inp.melee = inp.frag = inp.ads = inp.sprint = false; inp.fwd = inp.side = 0;
    if ((w.tick + e.id) % 3 === 0) this.look(w, e);
    else { const b = this.target; if (b && b.noticed && b.los && w.ents[b.id].alive) this.recall(w, w.ents[b.id], b); }
    if (w.heard.length || w.callouts.length || this.pain) this.listen(w, e);
    if (this.target && (!this.beliefs.has(this.target.id))) { this.target = null; this.nextThink = Math.min(this.nextThink, t + s.react * 0.5); this.prob = null; this.probFor = -1; if (this.plan === 'fight' || this.plan === 'hunt') { this.way = []; this.goalTac = -1; } }
    if (!w.live) return;
    if (t >= this.nextThink) this.decide(w, e);
    if (s.search > 0 && (w.tick + e.id) % 12 === 0) this.spreadProb(w, e);
    const b = this.target, sees = !!b && b.noticed && t - b.seen < 0.3;

    this.weapons(w, e, b, sees);
    if (sees && b && !(this.plan === 'cover' && !this.arrived && s.cover > 0.4 && this.dist(e, b) > 4 && e.reloadUntil > 0)) this.aimAt(w, e, b);
    else this.glance(w, e, b);
    this.move(w, e, b, sees);
    if (this.habit) this.quirk(w, e, b, sees);
    if (w.map.movers.length) this.mind(w, e);
    if (w.map.pit > -30) this.edge(w, e);
  }

  /** The habit itself, on top of ordinary play. */
  private quirk(w: World, e: Ent, b: Belief | null, sees: boolean): void {
    const inp = e.input, t = w.time, d = b ? this.dist(e, b) : 99, ready = t >= e.gearReady, h = this.habit; inp.gear = false; inp.gearPitch = undefined;
    const toward = (k: number) => { const dx = b!.x - e.x, dz = b!.z - e.z, l = Math.hypot(dx, dz) || 1, sy = Math.sin(e.yaw), cy = Math.cos(e.yaw), x = (dx / l) * k, z = (dz / l) * k; inp.fwd = clamp(-(x * sy + z * cy), -1, 1); inp.side = clamp(x * cy - z * sy, -1, 1); };
    if (h === 'tusk') {
      if (t < this.windTill) { inp.fwd = inp.side = 0; inp.fire = false; if (!b) this.windTill = this.chargeTill = 0; }
      else if (t < this.chargeTill && b && sees) { const n = w.map.nav, dx = (b.x - e.x) / (d || 1), dz = (b.z - e.z) / (d || 1); if (n.at(e.x + dx * 1.6, e.y, e.z + dz * 1.6, 1.1) >= 0) { toward(1); inp.sprint = true; if (ready && d > 4) inp.gear = !e.prev.gear; } else this.chargeTill = 0; }
      else if (sees && b && ready && d > 4.5 && d < 19 && t > this.chargeTill + 2.2 && Math.abs(b.y - e.y) < 1.2) { this.windTill = t + 0.65; this.chargeTill = t + 2; w.ev('taunt', e.id, e.x, e.y + 1.4, e.z); w.noises.push({ id: e.id, x: e.x, y: e.y + 1.4, z: e.z, radius: 34, kind: 2 }); }
    } else if (h === 'magnet') {
      if (sees && b && ready && d > 7.5 && d < 27 && t - b.since > 0.25) { const off = Math.abs(wrap(Math.atan2(-(b.x - e.x), -(b.z - e.z)) - e.yaw)); if (off < 0.5 / d + 0.02) inp.gear = !e.prev.gear; }
    } else if (h === 'bellows') {
      if (sees && b && ready && e.grounded) {
        if (d < 5) { inp.gear = !e.prev.gear; } else if (d < 26 && t > this.blastAt && w.geom.ceiling(e.x, e.z, e.y) > e.y + 4.6) { inp.gear = !e.prev.gear; inp.gearPitch = -1.4; this.blastAt = t + this.rng.range(0.4, 1.6); }
      }
    } else if (h === 'hush') {
      const o = b ? w.ents[b.id] : null;
      if (!sees && b && t - b.t < 8 && d < 17) { inp.sprint = false; inp.crouch = true; inp.jump = inp.jump && this.jam > 0; }
      if (sees && b && o) { const facing = Math.abs(wrap(Math.atan2(-(e.x - o.x), -(e.z - o.z)) - o.yaw)); if (facing > 1.15 && t - this.tookT > 2 && d > 1.4 && Math.abs(b.y - e.y) < 1.4) { inp.fire = inp.ads = inp.jump = false; inp.crouch = d > 3.2; toward(1); } }
      if (t > this.humAt) { this.humAt = t + 1.5; w.ev('hum', e.id, e.x, e.y + 1.3, e.z); w.noises.push({ id: e.id, x: e.x, y: e.y + 1, z: e.z, radius: 9, kind: N_STEP }); }
    } else if (h === 'longshot' && t - e.lastShot < DT * 1.5 && e.slot === 0) this.shotsHere++;
  }
  /** A fatal drop ahead: pull back. In the air over nothing: steer for the nearest floor. */
  private edge(w: World, e: Ent): void {
    if (e.fly > 0 || e.hook) return; const g = w.geom, inp = e.input, sy = Math.sin(e.yaw), cy = Math.cos(e.yaw), wx = -sy * inp.fwd + cy * inp.side, wz = -cy * inp.fwd - sy * inp.side, k = e.grounded ? 0.2 : 0.3, gone = (x: number, z: number) => g.ground(x, z, e.y + 0.3, 0.12) < w.map.pit;
    let x = 0, z = 0; if (e.grounded) { const s = e.speed; if (!gone(e.x + e.vx * k + wx * 0.3, e.z + e.vz * k + wz * 0.3) && !(s > 4 && gone(e.x + e.vx * 0.32, e.z + e.vz * 0.32))) return; if (s > 0.8) { x = -e.vx / s; z = -e.vz / s; } else { const n = w.map.nav, a = n.nearest(e.x, e.y, e.z), q = this.way[this.wi]; x = -wx; z = -wz; if (a >= 0) { x = n.px[a] - e.x; z = n.pz[a] - e.z; if (q && Math.hypot(x, z) < 0.35) { /* safe here: slide along the edge instead */ const c = [[wz, -wx], [-wz, wx]].find(([p, r]) => !gone(e.x + p * 0.5, e.z + r * 0.5)); if (c) { x = c[0]; z = c[1]; } } const l = Math.hypot(x, z) || 1; x /= l; z /= l; } } }
    else { if (!gone(e.x, e.z) && !gone(e.x + e.vx * k, e.z + e.vz * k)) return; const n = w.map.nav, a = n.nearest(e.x, e.y, e.z, 8); if (a < 0) return; x = n.px[a] - e.x - e.vx * 0.25; z = n.pz[a] - e.z - e.vz * 0.25; const l = Math.hypot(x, z) || 1; x /= l; z /= l; }
    inp.fwd = clamp(-(x * sy + z * cy), -1, 1); inp.side = clamp(x * cy - z * sy, -1, 1); inp.sprint = inp.jump = false; if (e.sliding) inp.crouch = false;
  }
  private way0 = 0; private wayT = 0; private turnAt = 0;
  /** Presses: wait at the edge of one that is shaking, and get out from under it. */
  private mind(w: World, e: Ent): void {
    if (this.s.react > 0.6 && (e.id + Math.floor(w.time / 5)) % 3 === 0) return; // beginners forget now and then
    const inp = e.input, sy = Math.sin(e.yaw), cy = Math.cos(e.yaw), vx = -sy * inp.fwd + cy * inp.side, vz = -cy * inp.fwd - sy * inp.side;
    for (const m of w.map.movers) {
      if (m.kind === 'cart') {
        // something in the way that the map's routes don't know about: round the nearer end
        const s = w.geom.solids[m.solid], hx = s.hx + 0.42, hz = s.hz + 0.42, dx = e.x - s.cx, dz = e.z - s.cz; if ((!vx && !vz) || e.y > s.y1 - 0.2 || Math.abs(dx) > hx + 1.6 || Math.abs(dz) > hz + 1.6) continue;
        let hit = false; for (const q of [0.5, 1, 1.5]) if (Math.abs(dx + vx * q) < hx && Math.abs(dz + vz * q) < hz) hit = true; if (!hit) continue;
        const end = Math.abs(dz) / hz > Math.abs(dx) / hx, p = this.way[this.wi], tx = p ? p.x - s.cx : dx + vx * 6, tz = p ? p.z - s.cz : dz + vz * 6, n = w.map.nav;
        if (w.time > this.wayT) { const a = end ? [dx, hx, tx] : [dz, hz, tz], c = (k: number) => Math.abs(a[1] * k - a[0]) + Math.abs(a[1] * k - a[2]) + (end || n.at(e.x, e.y, s.cz + k * (hz + 0.5)) >= 0 ? 0 : 50); this.way0 = c(1) < c(-1) ? 1 : -1; this.turnAt = w.time + 2.2; } else if (w.time > this.turnAt) { this.way0 *= -1; this.turnAt = w.time + 3; } this.wayT = w.time + 0.5;
        let x = end ? this.way0 : Math.sign(dx) * (Math.abs(dx) < hx + 0.15 ? 0.5 : 0), z = end ? Math.sign(dz) * (Math.abs(dz) < hz + 0.15 ? 0.5 : 0) : this.way0; const l = Math.hypot(x, z) || 1; x /= l; z /= l; inp.fwd = clamp(-(x * sy + z * cy), -1, 1); inp.side = clamp(x * cy - z * sy, -1, 1); if (inp.fwd < 0.5) inp.sprint = false; continue;
      }
      if (m.kind !== 'press') continue; const s = w.geom.solids[m.solid], low = s.y0 < e.y + 1.95; if (!low && !pressWarns(m, w.time + 0.35)) continue; const hx = s.hx + 0.45, hz = s.hz + 0.45, dx = e.x - s.cx, dz = e.z - s.cz; if (e.y > s.y1 - 0.5 || e.y > s.y1 || e.y < s.y0 - 9) continue;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) { const ox = hx - Math.abs(dx), oz = hz - Math.abs(dz), x = ox < oz ? Math.sign(dx) || 1 : 0, z = ox < oz ? 0 : Math.sign(dz) || 1; inp.fwd = -(x * sy + z * cy); inp.side = x * cy - z * sy; inp.sprint = inp.fwd > 0.6; inp.crouch = false; return; }
      const nx = dx + vx * 1.5, nz = dz + vz * 1.5; if (Math.abs(nx) < hx && Math.abs(nz) < hz) { inp.fwd = inp.side = 0; inp.sprint = false; this.spotT = w.time; }
    }
  }

  private weapons(w: World, e: Ent, b: Belief | null, sees: boolean): void {
    const inp = e.input, t = w.time, s = this.s, d = b ? this.dist(e, b) : 99;
    inp.slot = e.slot;
    if (sees && e.slot === 0 && (e.mags[0] === 0 || e.reloadUntil > 0) && e.mags[1] > 0 && d < 18 && s.click < 0.3 && this.plan !== 'cover') inp.slot = 1;
    else if (sees && e.slot === 0 && e.weapon.id === 'sniper' && d < 6 && s.click < 0.2) inp.slot = 1;
    else if (e.slot === 1 && !sees && (!b || t - b.seen > 0.9)) inp.slot = 0;
    if (this.wantReload) { inp.reload = !e.prev.reload; if (e.reloadUntil > 0) this.wantReload = false; }
    if (sees && this.wantReload && e.mags[e.slot] > 0) this.wantReload = false;
    if (sees && d < 2 && s.click < 0.32) inp.melee = !e.prev.melee;

    // grenades at someone who has gone behind cover
    if (this.fragPlan) { if (t > this.fragPlan.till || (sees && d < 9)) this.fragPlan = null; }
    else if (b && !sees && e.frags > 0 && t > this.nextFrag && s.frag > 0) {
      this.nextFrag = t + this.rng.range(1.4, 3);
      if (t - b.t < 3.5 && d > 8 && d < 26 && this.rng.chance(s.frag * 0.6)) { const f = this.lob(w, e, b); if (f) this.fragPlan = { ...f, till: t + 1.1 }; }
    }
  }

  /** Try a few throw angles and keep the one that ends up near where the enemy is thought to be. */
  private lob(w: World, e: Ent, b: Belief): { yaw: number; pitch: number } | null {
    const yaw = Math.atan2(-(b.x - e.x), -(b.z - e.z)); let best: { yaw: number; pitch: number } | null = null, bd = 3.8;
    for (const p of [0.05, 0.2, 0.35, 0.5, 0.7, 0.95]) for (const oy of [0, -0.09, 0.09]) {
      const pit = p + 0.12, y = yaw + oy, c = Math.cos(pit), v = [-Math.sin(y) * c * FRAG.speed, Math.sin(pit) * FRAG.speed, -Math.cos(y) * c * FRAG.speed];
      let x = e.x, h = e.eyeY, z = e.z, T = 0;
      while (T < FRAG.fuse) {
        const dt = 0.05, l = Math.hypot(v[0], v[1], v[2]); v[1] -= FRAG.gravity * dt; T += dt;
        if (l < 0.3) break;
        if (w.geom.ray(x, h, z, v[0] / l, v[1] / l, v[2] / l, l * dt + 0.07, SHOT)) {
          const q = w.geom.hit, go = Math.max(0, q.t - 0.07); x += (v[0] / l) * go; h += (v[1] / l) * go; z += (v[2] / l) * go;
          const vn = v[0] * q.nx + v[1] * q.ny + v[2] * q.nz; const N = [q.nx, q.ny, q.nz];
          for (let i = 0; i < 3; i++) v[i] = (v[i] - vn * N[i]) * 0.78 - vn * N[i] * 0.42;
        } else { x += v[0] * dt; h += v[1] * dt; z += v[2] * dt; }
      }
      const d = Math.hypot(x - b.x, z - b.z, (h - b.y - 0.5) * 1.3);
      if (d < bd && Math.hypot(x - e.x, z - e.z) > 6.5) { bd = d; best = { yaw: y, pitch: p }; }
    }
    return best;
  }

  private steer(e: Ent, yaw: number, pitch: number, ffYaw: number, ffPitch: number, k: number, max: number): void {
    const c = this.s.recoil, acc = max * k * 0.9;
    const ey = wrap(yaw - (e.yaw + e.rYaw * c)), ep = pitch - (e.pitch + e.rPitch * c);
    const wy = clamp(ey * k + ffYaw, -max, max), wp = clamp(ep * k + ffPitch, -max * 0.7, max * 0.7);
    this.vyaw += clamp(wy - this.vyaw, -acc * DT, acc * DT); this.vpitch += clamp(wp - this.vpitch, -acc * DT, acc * DT);
    e.look(this.vyaw * DT, this.vpitch * DT);
  }

  private aimAt(w: World, e: Ent, b: Belief): void {
    const s = this.s, t = w.time, r = this.rng, inp = e.input, wp = e.weapon;
    if (t > this.headRoll) { this.headRoll = t + r.range(0.5, 1.1); this.goHead = r.chance(s.head * (wp.id === 'shotgun' || wp.id === 'sniper' ? 0.3 : 1)); }
    const ahead = s.lag * s.lead;
    let x = b.x + b.vx * ahead, z = b.z + b.vz * ahead, y = b.y + (b.headOnly || this.goHead ? b.h - 0.17 : b.h * 0.64);
    let dx = x - e.x, dz = z - e.z, dh = Math.hypot(dx, dz) || 0.1, dy = y - e.eyeY, lift = 0;
    if (wp.projectile) {
      const T = dh / (SHELL.speed * 0.98); x += b.vx * T * s.lead; z += b.vz * T * s.lead; dx = x - e.x; dz = z - e.z; dh = Math.hypot(dx, dz) || 0.1;
      dy = b.y + 0.3 - e.eyeY; lift = (0.5 * SHELL.gravity * T * T) / dh - 0.03;
    }
    const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, dh) + lift;
    // how fast the target crosses the view, from the bot's own late picture of it
    const rvx = b.vx - e.vx, rvz = b.vz - e.vz, ang = (-(rvx * dz - rvz * dx) / (dh * dh)) * -1;
    const cross = clamp(ang, -6, 6);
    // wobble: slow random drift, worse on fast crossers and while running
    const th = 5.5; this.ox += -this.ox * th * DT + r.gauss() * Math.sqrt(2 * th * DT); this.oy += -this.oy * th * DT + r.gauss() * Math.sqrt(2 * th * DT);
    const amp = (s.wobble * (1 - 0.35 * e.ads) + s.track * Math.abs(cross) / DEG) * DEG * (1 + 0.25 * Math.min(1, e.speed / 6));
    const k = Math.exp(-DT / s.settle); this.fx *= k; this.fy *= k;
    this.steer(e, yaw + this.ox * amp + this.fx, pitch + this.oy * amp * 0.7 + this.fy, cross * s.lead * 0.9, 0, s.grip, s.turn * DEG);

    // trigger: judged against where the bot believes the target is, not where it is
    const offY = Math.abs(wrap(yaw - (e.yaw + e.rYaw))) * Math.cos(pitch), offP = Math.abs(pitch - (e.pitch + e.rPitch));
    const size = Math.atan2(this.goHead || b.headOnly ? 0.2 : 0.3, dh), tol = size * s.trigger + (0.35 + (wp.id === 'shotgun' ? 1.6 : 0)) * DEG * s.trigger;
    const on = offY < tol && offP < tol * 1.7;
    if (on) { if (this.onSince < 0) this.onSince = t; } else this.onSince = -1;
    if (wp.scope || dh > (wp.id === 'smg' ? 11 : wp.id === 'shotgun' ? 9 : 7.5)) inp.ads = s.react < 0.6 || wp.scope || dh > 14;
    if (!on || this.fragPlan) return;
    if (wp.id === 'shotgun' && dh > 15) return;
    if (wp.scope && (e.ads < 0.95 || t - this.onSince < (this.habit === 'longshot' ? 0.45 + s.click * 1.6 : s.click * 0.9))) return;
    if (wp.projectile && dh < 4.5) return;
    if (wp.auto) {
      if (t < this.pauseTill) return;
      if (e.shotsInRow > 0 && dh > 17 && s.burst > 0 && t > this.burstEnd) {
        if (this.burstEnd > t - 1) { this.pauseTill = t + r.range(0.1, 0.22) * s.burst; this.burstEnd = 0; return; }
        this.burstEnd = t + r.range(0.35, 0.7);
      }
      inp.fire = true;
    } else if (t >= this.clickAt && !e.prev.fire && t >= e.nextFire) { inp.fire = true; this.clickAt = t + Math.max(0, s.click - (wp.delay > 0.3 ? 0.12 : 0)) * r.range(0.85, 1.3); }
  }

  /** Where to look when nobody is in view. */
  private glance(w: World, e: Ent, b: Belief | null): void {
    const s = this.s, t = w.time, r = this.rng, n = w.map.nav;
    if (this.fragPlan) {
      const f = this.fragPlan; this.steer(e, f.yaw, f.pitch, 0, 0, s.grip, s.turn * DEG);
      if (Math.abs(wrap(f.yaw - e.yaw)) < 0.05 && Math.abs(f.pitch - e.pitch) < 0.05) { e.input.frag = !e.prev.frag; if (e.input.frag) this.fragPlan = null; }
      return;
    }
    if (t > this.glanceAt) {
      this.glanceAt = t + r.range(0.25, 0.5) + (1 - s.preaim) * 0.5;
      const wp = this.way[Math.min(this.wi, this.way.length - 1)];
      let yaw = e.yaw, pitch = 0;
      if (wp && Math.hypot(wp.x - e.x, wp.z - e.z) > 0.4) yaw = Math.atan2(-(wp.x - e.x), -(wp.z - e.z));
      const age = b ? t - b.t : 99;
      if (b && age < Math.max(1.5, s.memory * 0.6) && (r.chance(s.preaim) || age < 0.8)) {
        // watch the visible spot nearest to where the enemy should be: usually the corner it will come round
        const T = n.tn, me = n.tacAt(e.x, e.y, e.z), direct = w.geom.clear(e.x, e.eyeY, e.z, b.x, b.y + 1.2, b.z, SIGHT);
        let tx = b.x, ty = b.y, tz = b.z;
        if (!direct && s.preaim > 0.4) {
          let gx = b.x, gz = b.z, gy = b.y; const g = this.probFor === b.id && age > 1 ? this.bestGuess(w, e, -1) : -1;
          if (g >= 0) { gx = n.tx[g]; gy = n.ty[g]; gz = n.tz[g]; }
          let bs = 1e9; for (let a = 0; a < T; a++) if (n.see[me * T + a]) {
            const md = Math.hypot(n.tx[a] - e.x, n.tz[a] - e.z); if (md < 2) continue;
            const sc = Math.hypot(n.tx[a] - gx, n.tz[a] - gz) + Math.abs(n.ty[a] - gy) * 1.5; if (sc < bs) { bs = sc; tx = n.tx[a]; ty = n.ty[a]; tz = n.tz[a]; }
          }
        }
        yaw = Math.atan2(-(tx - e.x), -(tz - e.z)); pitch = Math.atan2(ty + 1.4 - e.eyeY, Math.hypot(tx - e.x, tz - e.z) || 1);
      } else if (this.way.length && r.chance(0.3 * s.preaim)) {
        // check a side opening while passing
        const T = n.tn, me = n.tacAt(e.x, e.y, e.z);
        for (let i = 0; i < 8; i++) { const a = r.int(T), y = Math.atan2(-(n.tx[a] - e.x), -(n.tz[a] - e.z)); if (n.see[me * T + a] && Math.abs(wrap(y - yaw)) < 1.25 && Math.hypot(n.tx[a] - e.x, n.tz[a] - e.z) > 7) { yaw = y; pitch = Math.atan2(n.ty[a] + 1.4 - e.eyeY, 12); break; } }
      } else if (!this.way.length || this.arrived) { this.sweep = r.gauss() * 0.9; yaw = this.lookYaw + this.sweep; }
      this.lookYaw = yaw; this.lookPitch = clamp(pitch, -0.7, 0.7);
    }
    this.steer(e, this.lookYaw, this.lookPitch, 0, 0, Math.min(9, s.grip * 0.7), Math.min(7, s.turn * DEG * 0.7));
  }

  private move(w: World, e: Ent, b: Belief | null, sees: boolean): void {
    const inp = e.input, t = w.time, s = this.s, r = this.rng, n = w.map.nav;
    let mx = 0, mz = 0, run = false;
    if (this.plan === 'fight' && b) {
      const dx = b.x - e.x, dz = b.z - e.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d;
      mx = fx * this.range - fz * this.strafe; mz = fz * this.range + fx * this.strafe;
      const l = Math.hypot(mx, mz);
      if (l > 0.05) {
        mx /= l; mz /= l;
        // never strafe into a wall or off a ledge
        const free = (x: number, z: number) => n.at(e.x + x * 0.95, e.y, e.z + z * 0.95, 0.75) >= 0;
        if (!free(mx, mz) && e.grounded) {
          if (this.strafe !== 0 && free(fz * this.strafe, -fx * this.strafe)) { this.strafe = -this.strafe; mx = -fz * this.strafe; mz = fx * this.strafe; }
          else if (free(fx * 0.8, fz * 0.8) && this.range > 0) { mx = fx; mz = fz; } else mx = mz = 0;
        }
      }
      if (this.range > 0 && mx * fx + mz * fz < 0.2) this.held += DT; else this.held = 0;
      this.way = []; this.wi = 0;
    } else if (this.wi < this.way.length) {
      if (!e.grounded && e.fly > 0) { // thrown by a jump pad: it lands where it lands
        while (this.wi + 1 < this.way.length && this.way[this.wi].link !== PAD && this.way[this.wi + 1].link === PAD) this.wi++; this.spotT = t; return;
      }
      let p = this.way[this.wi], dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
      // fell off the route, or circling without getting closer: plan again from here
      const reach = d + Math.abs(p.y - e.y);
      if (this.wi !== this.nearWi || reach < this.nearD - 0.25) { this.nearWi = this.wi; this.nearD = reach; this.nearT = t; }
      const fell = e.grounded && t > this.nearT + 0.15 && ((p.link === JUMP && p.y > e.y + 1.4) || (p.link === PAD && t - this.nearT > 0.5 && d > 1) || (p.link === 0 && p.y > e.y + 0.65 && (d < (p.y - e.y) * 1.2 || t - this.nearT > 0.4)));
      if ((fell || (e.grounded && t - this.nearT > 2.2)) && this.goalTac >= 0 && t > this.replanT) {
        this.replanT = t + 0.8; this.nearWi = -1; const g = this.goalTac; this.goalTac = -1; this.goTo(w, e, g, null);
        if (this.wi >= this.way.length) return; p = this.way[this.wi]; dx = p.x - e.x; dz = p.z - e.z; d = Math.hypot(dx, dz);
      }
      const next = this.way[this.wi + 1], tight = next && next.link !== 0 ? 0.28 : 0.5;
      const lev = Math.abs(p.y - e.y) < 0.9, before = this.way[this.wi - 1];
      if (p.link === DROP && e.y > p.y + 0.4 && before && d < 1.2) {
        // step clear of the edge rather than stopping on it
        dx = p.x - before.x; dz = p.z - before.z; d = Math.hypot(dx, dz);
        if (d < 0.1) { dx = 1; d = 1; }
        mx = dx / d; mz = dz / d;
        // ran straight over a narrow gap: come back and step into it slowly
        const past = (e.x - p.x) * mx + (e.z - p.z) * mz;
        if (past > 0.4 || t - this.nearT > 0.35) { const k = past > 0.15 ? -0.42 : 0.42; mx *= k; mz *= k; }
      } else if (d < tight && lev && (p.link !== JUMP || (e.grounded && Math.abs(p.y - e.y) < 0.4))
        && (d < 0.2 || !next || next.link !== 0 || n.straight(e.x, e.y, e.z, next.x, next.y, next.z))) {
        this.wi++;
        if (this.wi < this.way.length) { p = this.way[this.wi]; dx = p.x - e.x; dz = p.z - e.z; d = Math.hypot(dx, dz); }
      }
      if (this.wi < this.way.length && !mx && !mz) {
        mx = dx / (d || 1); mz = dz / (d || 1);
        if (p.link === JUMP && d < 2.4) {
          // lose sideways speed before a climb and keep correcting for it in the air
          const ux = mx, uz = mz, on = e.vx * ux + e.vz * uz, lx = e.vx - on * ux, lz = e.vz - on * uz, side = Math.hypot(lx, lz);
          mx = ux - lx * 0.55; mz = uz - lz * 0.55; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
          if (e.grounded && p.y > e.y + 0.4 && d < 1.9 && side < 1.4) inp.jump = !e.prev.jump;
        }
        let rest = d; for (let i = this.wi; i + 1 < this.way.length && rest < 9; i++) rest += Math.hypot(this.way[i + 1].x - this.way[i].x, this.way[i + 1].z - this.way[i].z);
        run = p.link === 0 && rest > 2.5 && s.sprint > 0.6;
        if (this.plan === 'hunt' && b && t - b.t < 2.5 && rest < 5 && s.cover > 0.7) run = false; // arrive quietly, gun up
        // slides carry good bots across open ground
        if (run && e.sprinting && d > 5.5 && e.speed > 7 && e.slideCd <= 0 && r.chance(s.agile * 0.02)) { this.slideTill = t + 0.5; this.hopAt = r.chance(s.agile * 0.7) ? t + 0.34 : -1; }
      }
    }
    if (t < this.slideTill) { inp.crouch = true; if (this.hopAt > 0 && t > this.hopAt) { inp.jump = true; this.hopAt = -1; this.slideTill = 0; } }
    else if (t < this.crouchTill && (this.plan === 'fight' || this.plan === 'hold')) inp.crouch = true;
    if (this.jumpNow) { this.jumpNow = false; if (this.plan === 'fight') inp.jump = true; }

    if (mx || mz) {
      const sy = Math.sin(e.yaw), cy = Math.cos(e.yaw);
      inp.fwd = clamp(-(mx * sy + mz * cy), -1, 1); inp.side = clamp(mx * cy - mz * sy, -1, 1);
      if (run && !sees) {
        // sprinting needs the body pointed roughly where it is going
        if (inp.fwd > 0.5) inp.sprint = true;
        else if (!b || t - b.t > 1.2 || this.plan === 'cover' || this.plan === 'dodge') { this.lookYaw = Math.atan2(-mx, -mz); this.glanceAt = Math.max(this.glanceAt, t + 0.25); }
      }
    }

    // getting nowhere?
    this.wantMove = (mx !== 0 || mz !== 0) && this.plan !== 'fight';
    if (!this.wantMove || Math.hypot(e.x - this.spotX, e.z - this.spotZ) > 0.6) { this.spotX = e.x; this.spotZ = e.z; this.spotT = t; this.jam = 0; }
    else {
      const stuck = t - this.spotT; this.longestJam = Math.max(this.longestJam, stuck);
      if (stuck > 0.55 && this.jam === 0) { this.jam = 1; inp.jump = true; }
      else if (stuck > 1.0 && this.jam === 1 && e.grounded) { this.jam = 2; this.jams++; this.jamAt.push([e.x, e.y, e.z, this.way[this.wi]?.x ?? 0, this.way[this.wi]?.y ?? 0, this.way[this.wi]?.z ?? 0, this.way[this.wi]?.link ?? -1]); const g = this.goalTac; this.goalTac = -1; if (g >= 0) this.goTo(w, e, g, null); }
      else if (stuck > 1.6 && this.jam === 2) { this.jam = 3; this.way = []; this.goalTac = -1; this.plan = 'roam'; this.nextThink = t; }
      else if (stuck > 2.4) { this.spotT = t - 0.5; this.jam = 0; }
    }
  }
}

export function pickWeapon(r: Rng): WeaponId {
  const v = r.next();
  return v < 0.34 ? 'rifle' : v < 0.58 ? 'smg' : v < 0.74 ? 'burst' : v < 0.88 ? 'shotgun' : v < 0.95 ? 'sniper' : 'launcher';
}
void PRIMARIES;

/** Practice target: wanders and changes direction, never shoots. */
export class Dummy implements Controller {
  private dir = 1; private till = 0; private kind: number; private r: Rng; private hx = 0; private hz = 0;
  constructor(seed: number) { this.r = new Rng(seed); this.kind = seed % 3; }
  onSpawn(_w: World, e: Ent): void { this.hx = e.x; this.hz = e.z; }
  think(w: World, e: Ent): void {
    const i = e.input; i.fwd = 0; i.jump = false; i.crouch = false; i.sprint = false;
    if (w.time > this.till) { this.till = w.time + this.r.range(0.4, 1.6); this.dir = this.kind === 0 ? 0 : this.r.chance(0.5) ? 1 : -1; if (this.kind === 2 && this.r.chance(0.3)) i.jump = true; if (Math.hypot(e.x - this.hx, e.z - this.hz) > 5) e.yaw = Math.atan2(-(this.hx - e.x), -(this.hz - e.z)) - Math.PI / 2 * this.dir; }
    i.side = this.dir;
  }
}
