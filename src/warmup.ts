/** The first minute: five things to try, one at a time, against robots that never shoot. */
import { wrap } from './sim/rng.ts';
import type { Ent } from './sim/player.ts';
import type { Ev, World } from './sim/world.ts';

export type StepId = 'move' | 'shoot' | 'aim' | 'reload' | 'slide';
export const STEPS: { id: StepId; need: number }[] = [{ id: 'move', need: 6 }, { id: 'shoot', need: 2 }, { id: 'aim', need: 1 }, { id: 'reload', need: 1 }, { id: 'slide', need: 1 }];
/** How long the tick stays up before the next thing appears. */
const REST = 0.9;

export class Warmup {
  /** Which step, how far through it, and whether everything is done. */
  at = 0; got = 0; done = false; private rest = 0; private lost = 0;
  /** Which way to turn to see a target: -1 left, 1 right, 0 when one is already in view or none is needed. */
  turn: -1 | 0 | 1 = 0; private x: number; private z: number; private w: World; private me: Ent;
  onTick: () => void = () => {};
  constructor(w: World, me: Ent) { this.w = w; this.me = me; this.stand(); this.x = me.x; this.z = me.z; for (const e of w.ents) if (e !== me) this.place(e); }
  get step(): { id: StepId; need: number } { return STEPS[this.at]; }
  /** The step has just been done and its tick is showing. */
  get ticked(): boolean { return this.rest > 0; }

  /** Once per simulation step, after the world has moved. */
  update(dt: number): void {
    const w = this.w, me = this.me; if (this.done) return;
    for (const v of w.events) {
      if (v.type === 'spawn' && v.id !== me.id) this.place(w.ents[v.id]);
      if (v.id === me.id && !this.ticked) this.saw(v);
    }
    if (this.step.id === 'move' && !this.ticked) { this.got += Math.min(0.5, Math.hypot(me.x - this.x, me.z - this.z)); this.check(); } this.x = me.x; this.z = me.z;
    if (this.step.id === 'reload' && !this.ticked && me.reloadUntil <= 0) me.mags[me.slot] = Math.min(me.mags[me.slot], Math.ceil(me.weapon.mag / 2)); // a full magazine can't be reloaded
    this.find(dt);
    if (this.rest > 0 && (this.rest -= dt) <= 0) { if (++this.at >= STEPS.length) { this.at = STEPS.length - 1; this.done = true; return; } this.got = 0; this.begin(); }
  }
  /** Walked up to a wall? Then nothing fits in front of the player, so a target goes to the nearest open side and the card says which way to turn. */
  private find(dt: number): void {
    const w = this.w, me = this.me, s = this.step.id; this.turn = 0; if (this.ticked || (s !== 'shoot' && s !== 'aim')) { this.lost = 0; return; }
    let best: number | null = null; for (const e of w.ents) if (e !== me && e.alive && Math.hypot(e.x - me.x, e.z - me.z) < 24 && w.geom.clear(me.x, me.eyeY, me.z, e.x, e.y + 1.3, e.z)) { const a = wrap(Math.atan2(-(e.x - me.x), -(e.z - me.z)) - me.yaw); if (best === null || Math.abs(a) < Math.abs(best)) best = a; }
    if (best === null) { this.lost += dt; if (this.lost > 0.6) { const e = w.ents.find((o) => o !== me && o.alive); if (e) { this.place(e, true); this.lost = 0; } } return; }
    this.lost = 0; if (Math.abs(best) > 0.6) this.turn = best > 0 ? -1 : 1;
  }
  private saw(v: Ev): void {
    const s = this.step.id; if (v.type === 'kill' && v.other !== this.me.id && (s === 'shoot' || (s === 'aim' && this.me.ads > 0.5))) this.got++;
    else if (v.type === s) this.got++; this.check();
  }
  private check(): void { if (this.got >= this.step.need) { this.rest = REST; this.onTick(); } }
  private begin(): void {
    const me = this.me, s = this.step.id; if (s === 'shoot' || s === 'aim') { for (const e of this.w.ents) if (e !== me && e.alive && !this.inView(e.x, e.y, e.z, 20)) this.place(e); }
  }
  private inView(x: number, y: number, z: number, far: number, yaw = this.me.yaw): boolean {
    const me = this.me, dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz); return d < far && Math.abs(y - me.y) < 1 && Math.abs(wrap(Math.atan2(-dx, -dz) - yaw)) < 0.5 && this.w.geom.clear(me.x, me.eyeY, me.z, x, y + 1.3, z) && this.w.geom.clear(me.x, me.eyeY, me.z, x, y + 0.5, z);
  }
  private spots(yaw?: number): number[] { const n = this.w.map.nav, me = this.me, o: number[] = []; for (let i = 0; i < n.tn; i++) if (Math.hypot(n.tx[i] - me.x, n.tz[i] - me.z) > 7 && (yaw === undefined ? this.inView(n.tx[i], n.ty[i], n.tz[i], 17) : this.inView(n.tx[i], n.ty[i], n.tz[i], 17, yaw))) o.push(i); return o; }
  /** Starts the player where the most targets fit in front of them. */
  private stand(): void {
    const me = this.me; let best = -1, at = this.w.map.spawns[0], yaw = at.yaw; for (const s of this.w.map.spawns) { me.x = s.x; me.y = s.y; me.z = s.z; for (let k = 0; k < 12; k++) { const a = wrap((k * Math.PI) / 6), n = this.spots(a).length; if (n > best) { best = n; at = s; yaw = a; } } }
    me.x = me.lx = at.x; me.y = me.ly = at.y; me.z = me.lz = at.z; me.yaw = yaw;
  }
  /** Every open spot around the player, those that need the least turning first. */
  private around(): number[] { const n = this.w.map.nav, me = this.me, o: [number, number][] = []; for (let i = 0; i < n.tn; i++) { const dx = n.tx[i] - me.x, dz = n.tz[i] - me.z, d = Math.hypot(dx, dz), a = Math.atan2(-dx, -dz); if (d > 4 && d < 20 && this.inView(n.tx[i], n.ty[i], n.tz[i], 20, a)) o.push([Math.abs(wrap(a - me.yaw)), i]); } return o.sort((p, q) => p[0] - q[0]).slice(0, 6).map((q) => q[1]); }
  /** Puts a target in front of the player, or leaves it where it is when nothing suitable is in view. With `any`, the open side nearest to where they look will do. */
  private place(e: Ent, any = false): void {
    const w = this.w, n = w.map.nav, ahead = this.spots(), free = (any && !ahead.length ? this.around() : ahead).filter((i) => w.ents.every((o) => o === e || !o.alive || Math.hypot(o.x - n.tx[i], o.z - n.tz[i]) > 2.5)); if (!free.length) return;
    const i = free[w.rng.int(free.length)]; e.x = e.lx = n.tx[i]; e.y = e.ly = n.ty[i]; e.z = e.lz = n.tz[i]; e.vx = e.vy = e.vz = 0; w.brains[e.id]?.onSpawn?.(w, e);
  }
}
