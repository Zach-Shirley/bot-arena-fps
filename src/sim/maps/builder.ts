import { ALL, BOX, CYL, LIGHT, MOVE, RAMP, SHOT, SIGHT, type Solid } from '../geom.ts';
import type { Belt, Extra, Lamp, Look, MapDef, Mover, Pad, Pickup, Prim, PrimOpts, Spawn, V3, Zone } from './types.ts';

export interface BoxOpts extends PrimOpts { blocks?: number; ghost?: boolean; hidden?: boolean; }

/** Collects collision solids and drawable shapes together so what you see is what you bump into. */
export class Builder {
  solids: Solid[] = []; prims: Prim[] = []; lamps: Lamp[] = []; extras: Extra[] = [];
  spawns: Spawn[] = []; zones: Zone[] = []; pickups: Pickup[] = [];
  pads: Pad[] = []; belts: Belt[] = []; movers: Mover[] = []; pit = -40; dark = false;
  /** 1 normally; -1 while building the half-turn copy. */
  private f = 1;
  private side = 0;

  /** Build something twice, the second time turned half a circle about the centre. */
  twice(fn: (side: number) => void): void { this.f = 1; this.side = 0; fn(0); this.f = -1; this.side = 1; fn(1); this.f = 1; this.side = 0; }
  private yw(y = 0) { return this.f === 1 ? y : y + Math.PI; }

  private solid(kind: number, mat: string, x: number, y0: number, z: number, hx: number, hz: number, y1: number, yaw: number, blocks: number, yl = 0): void {
    this.solids.push({ id: 0, kind, cx: x * this.f, cz: z * this.f, hx, hz, cos: Math.cos(this.yw(yaw)), sin: Math.sin(this.yw(yaw)), yaw: this.yw(yaw), y0, y1, yl, blocks, mat });
  }

  /** Box by centre (x, z), base height y and full sizes. */
  box(mat: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, o: BoxOpts = {}): this {
    const b = o.blocks ?? ALL;
    if (!o.ghost) this.solid(BOX, mat, x, y, z, sx / 2, sz / 2, y + sy, o.yaw ?? 0, b);
    if (!o.hidden) { const { blocks, ghost, hidden, ...p } = o; this.prims.push({ k: 'box', mat, x: x * this.f, y, z: z * this.f, sx, sy, sz, ...p, yaw: this.yw(o.yaw) }); }
    return this;
  }
  /** Box by its corners. */
  span(mat: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, o: BoxOpts = {}): this {
    return this.box(mat, (x0 + x1) / 2, y0, (z0 + z1) / 2, Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0), o);
  }
  /** Invisible wall that only stops bodies. */
  clip(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): this { return this.span('clip', x0, x1, y0, y1, z0, z1, { hidden: true, blocks: MOVE }); }

  cyl(mat: string, x: number, y: number, z: number, r: number, h: number, o: BoxOpts & { r1?: number; seg?: number; caps?: number } = {}): this {
    if (!o.ghost) this.solid(CYL, mat, x, y, z, r, r, y + h, 0, o.blocks ?? ALL);
    if (!o.hidden) this.tube(mat, [x, y, z], [0, 1, 0], h, r, o.r1 ?? r, { ...o, caps: o.caps ?? 2 });
    return this;
  }
  /** Drawn-only tube. caps: 1 start, 2 end, 3 both. */
  tube(mat: string, a: V3, d: V3, len: number, r0: number, r1 = r0, o: PrimOpts & { seg?: number; caps?: number; a0?: number; a1?: number; inside?: boolean } = {}): this {
    const f = this.f;
    this.prims.push({ k: 'tube', mat, a: [a[0] * f, a[1], a[2] * f], d: [d[0] * f, d[1], d[2] * f], len, r0, r1, seg: o.seg ?? Math.max(8, Math.min(28, Math.round(10 + r0 * 9))), a0: o.a0 ?? 0, a1: o.a1 ?? Math.PI * 2, caps: o.caps ?? 0, inside: o.inside, tint: o.tint, lm: o.lm, uv: o.uv });
    return this;
  }
  /** Profile of [radius, height] pairs spun about the vertical axis. Drawn only. */
  lathe(mat: string, x: number, y: number, z: number, pts: [number, number][], o: PrimOpts & { seg?: number; inside?: boolean } = {}): this {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [r0, h0] = pts[i], [r1, h1] = pts[i + 1];
      if (h1 >= h0) this.tube(mat, [x, y + h0, z], [0, 1, 0], Math.max(0.0005, h1 - h0), r0, r1, o);
      else this.tube(mat, [x, y + h0, z], [0, -1, 0], h0 - h1, r0, r1, o);
    }
    return this;
  }
  /** Pipe through a list of points, with round joints. */
  pipe(mat: string, pts: V3[], r: number, o: PrimOpts & { seg?: number } = {}): this {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
      this.tube(mat, a, [d[0] / l, d[1] / l, d[2] / l], l, r, r, { seg: 10, ...o });
      if (i > 0) this.ball(mat, a, r * 1.12, { seg: 10, lm: 0.5 });
    }
    return this;
  }
  ball(mat: string, c: V3, r: number, o: PrimOpts & { seg?: number } = {}): this {
    const n = 5; const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (Math.PI * i) / n; pts.push([Math.max(0.001, Math.cos(a) * r), Math.sin(a) * r]); }
    return this.lathe(mat, c[0], c[1], c[2], pts, { seg: 12, ...o });
  }

  /** Slope rising along local +x. */
  ramp(mat: string, x: number, y: number, z: number, len: number, h: number, w: number, o: BoxOpts & { low?: number } = {}): this {
    const low = o.low ?? 0;
    this.solid(RAMP, mat, x, y, z, len / 2, w / 2, y + h, o.yaw ?? 0, o.blocks ?? ALL, y + low);
    if (!o.hidden) this.prims.push({ k: 'wedge', mat, x: x * this.f, y, z: z * this.f, len, h, w, low, yaw: this.yw(o.yaw), tint: o.tint, lm: o.lm, edge: o.edge });
    return this;
  }
  /** Stairs: a smooth slope to walk on, real steps to look at. */
  stairs(mat: string, x: number, y: number, z: number, len: number, h: number, w: number, o: BoxOpts & { solidUnder?: boolean } = {}): this {
    this.ramp(mat, x, y, z, len, h, w, { ...o, hidden: true });
    const n = Math.max(2, Math.round(h / 0.19)), yaw = o.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < n; i++) {
      const lx = -len / 2 + ((i + 0.5) * len) / n, top = ((i + 1) * h) / n - h / n / 2;
      this.box(mat, x + lx * c, y, z - lx * s, len / n, top, w, { ghost: true, yaw, tint: o.tint, edge: o.edge, skip: i ? '-y' : '-y' });
    }
    return this;
  }
  quad(mat: string, o: V3, u: V3, v: V3, op: PrimOpts & { both?: boolean } = {}): this {
    const f = this.f;
    this.prims.push({ k: 'quad', mat, o: [o[0] * f, o[1], o[2] * f], u: [u[0] * f, u[1], u[2] * f], v: [v[0] * f, v[1], v[2] * f], ...op });
    return this;
  }
  /** Arched opening in a wall of width w along local x. Collision: two piers and a lintel. */
  arch(mat: string, x: number, y: number, z: number, w: number, h: number, depth: number, open: number, spring: number, o: BoxOpts = {}): this {
    const yaw = o.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw), pier = (w - open) / 2;
    if (!o.ghost) {
      for (const k of [-1, 1]) { const lx = k * (open / 2 + pier / 2); this.solid(BOX, mat, x + lx * c, y, z - lx * s, pier / 2, depth / 2, y + h, yaw, o.blocks ?? ALL); }
      const top = spring + (open / 2) * 0.8;
      this.solid(BOX, mat, x, y + top, z, open / 2, depth / 2, y + h, yaw, o.blocks ?? ALL);
    }
    this.prims.push({ k: 'arch', mat, x: x * this.f, y, z: z * this.f, w, h, depth, open, spring, yaw: this.yw(yaw), tint: o.tint, lm: o.lm });
    return this;
  }
  /** Light-only blocker for the baker. */
  shade(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): this { return this.span('clip', x0, x1, y0, y1, z0, z1, { hidden: true, blocks: LIGHT }); }

  lamp(x: number, y: number, z: number, color: V3, power: number, size = 0.15, dir?: V3, cone?: number): this {
    this.lamps.push({ x: x * this.f, y, z: z * this.f, color, power, size, dir: dir && [dir[0] * this.f, dir[1], dir[2] * this.f], cone }); return this;
  }
  spawn(x: number, z: number, yaw: number, y = 0, side = 0): this {
    this.spawns.push({ x: x * this.f, y, z: z * this.f, yaw: this.yw(yaw), side: this.f === 1 ? side : 1 - side }); return this;
  }
  zone(x: number, z: number, hx: number, hz: number, y = 0): this { this.zones.push({ x: x * this.f, y, z: z * this.f, hx, hz }); return this; }
  pickup(x: number, z: number, y = 0, every = 40): this { this.pickups.push({ x: x * this.f, y, z: z * this.f, every }); return this; }
  extra(kind: string, x: number, y: number, z: number, yaw = 0, s = 1, data?: number[]): this { this.extras.push({ kind, x: x * this.f, y, z: z * this.f, yaw: this.yw(yaw), s, data }); return this; }

  pad(x: number, y: number, z: number, to: V3, t: number): this { const f = this.f; this.pads.push({ x: x * f, y, z: z * f, to: [to[0] * f, to[1], to[2] * f], t }); return this; }
  belt(x0: number, x1: number, z0: number, z1: number, y: number, vx: number, vz: number): this { const f = this.f; this.belts.push({ x0: Math.min(x0 * f, x1 * f), x1: Math.max(x0 * f, x1 * f), z0: Math.min(z0 * f, z1 * f), z1: Math.max(z0 * f, z1 * f), y, vx: vx * f, vz: vz * f }); return this; }
  /** One solid box that moves, with whatever `draw` adds drawn on it. Everything is placed where it stands at rest. */
  mover(kind: Mover['kind'], axis: Mover['axis'], travel: number, period: number, phase: number, mat: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, draw: () => void): this {
    const at = this.solids.length, n = this.prims.length; this.span(mat, x0, x1, y0, y1, z0, z1, { hidden: true, blocks: MOVE | SHOT | SIGHT }); const s = this.solids[at];
    if (axis === 'x') s.sweepX = Math.abs(travel); if (axis === 'z') s.sweepZ = Math.abs(travel); draw(); this.solids.length = at + 1;
    this.movers.push({ kind, solid: at, axis, travel: axis === 'y' ? travel : travel * this.f, period, phase, prims: this.prims.splice(n) }); return this;
  }

  done(id: string, name: string, blurb: string, test: boolean, bounds: [number, number, number, number], top: number, look: Look): MapDef {
    return { id, name, blurb, test, bounds, top, look, solids: this.solids, prims: this.prims, lamps: this.lamps, extras: this.extras, spawns: this.spawns, zones: this.zones, pickups: this.pickups, pads: this.pads, belts: this.belts, movers: this.movers, pit: this.pit, dark: this.dark };
  }
}
export { ALL, LIGHT, MOVE, SHOT, SIGHT };
