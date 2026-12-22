/** Turns map shapes into flat and curved patches. The baker lights each patch; the renderer draws it. */
import type { MapDef, Prim, V3 } from '../sim/maps/types.ts';

export interface Patch {
  mat: string; tint?: number; edge: boolean; both: boolean;
  tube: boolean;
  /** Flat: corner, unit axes, normal. Tube: base centre, two radial axes, and u = axis. */
  o: V3; u: V3; v: V3; n: V3; w: number; h: number;
  tris?: number[];
  r0: number; r1: number; a0: number; a1: number; seg: number; inside: boolean;
  /** Lightmap rectangle in texels. */
  tw: number; th: number; tx: number; ty: number; res: number;
}
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function flat(out: Patch[], p: Prim, o: V3, u: V3, v: V3, tris?: number[], both = false, edge = !!p.edge): void {
  const w = len(u), h = len(v); if (w < 1e-4 || h < 1e-4) return;
  const uu = unit(u), vv = unit(v), n = unit(cross(uu, vv));
  // keep v square to u so texture and light coordinates stay simple
  out.push({ mat: p.mat, tint: p.tint, edge, both, tube: false, o, u: uu, v: vv, n, w, h, tris, r0: 0, r1: 0, a0: 0, a1: 0, seg: 1, inside: false, tw: 0, th: 0, tx: 0, ty: 0, res: p.lm ?? 1 });
}
function disc(out: Patch[], p: Prim, c: V3, U: V3, V: V3, r: number, seg: number): void {
  const t: number[] = [];
  for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2; t.push(r, r, r + Math.cos(a) * r, r + Math.sin(a) * r, r + Math.cos(b) * r, r + Math.sin(b) * r); }
  flat(out, p, add(add(c, U, -r), V, -r), [U[0] * 2 * r, U[1] * 2 * r, U[2] * 2 * r], [V[0] * 2 * r, V[1] * 2 * r, V[2] * 2 * r], t, false, false);
}

export function toPatches(def: MapDef): Patch[] {
  const out: Patch[] = [];
  for (const p of def.prims) {
    const yaw = p.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw), X: V3 = [c, 0, -s], Z: V3 = [s, 0, c], Y: V3 = [0, 1, 0];
    if (p.k === 'box' || p.k === 'wedge') {
      const sx = p.k === 'box' ? p.sx : p.len, sy = p.k === 'box' ? p.sy : p.h, sz = p.k === 'box' ? p.sz : p.w, skip = p.skip ?? '';
      const at = (x: number, y: number, z: number): V3 => [p.x + X[0] * x * sx / 2 + Z[0] * z * sz / 2, p.y + y, p.z + X[2] * x * sx / 2 + Z[2] * z * sz / 2];
      const vx = (k: number): V3 => [X[0] * sx * k, 0, X[2] * sx * k], vz = (k: number): V3 => [Z[0] * sz * k, 0, Z[2] * sz * k], up: V3 = [0, sy, 0];
      if (p.k === 'box') {
        if (!skip.includes('+y')) flat(out, p, at(-1, sy, 1), vx(1), vz(-1));
        if (!skip.includes('-y') && p.y > 0.02) flat(out, p, at(-1, 0, -1), vx(1), vz(1));
        flat(out, p, at(-1, 0, 1), vx(1), up); flat(out, p, at(1, 0, -1), vx(-1), up);
        flat(out, p, at(1, 0, 1), vz(-1), up); flat(out, p, at(-1, 0, -1), vz(1), up);
      } else {
        const lo = p.low, slope: V3 = [X[0] * sx, sy - lo, X[2] * sx];
        flat(out, p, at(-1, lo, 1), slope, vz(-1));
        flat(out, p, at(1, 0, 1), vz(-1), up);
        if (lo > 0.01) flat(out, p, at(-1, 0, -1), vz(1), [0, lo, 0]);
        flat(out, p, at(-1, 0, 1), vx(1), up, lo > 0.01 ? [0, 0, sx, 0, sx, sy, 0, 0, sx, sy, 0, lo] : [0, 0, sx, 0, sx, sy]);
        flat(out, p, at(1, 0, -1), vx(-1), up, lo > 0.01 ? [0, 0, sx, 0, 0, sy, sx, 0, sx, lo, 0, sy] : [0, 0, sx, 0, 0, sy]);
      }
    } else if (p.k === 'quad') flat(out, p, p.o, p.u, p.v, undefined, !!p.both);
    else if (p.k === 'tube') {
      const d = unit(p.d), U = unit(cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d)), V = cross(d, U);
      if (p.len > 0.0004 && !(p.len < 0.02 && Math.abs(p.r0 - p.r1) < 1e-4)) out.push({ mat: p.mat, tint: p.tint, edge: false, both: false, tube: true, o: p.a, u: d, v: U, n: V, w: Math.abs(p.a1 - p.a0) * Math.max(p.r0, p.r1), h: Math.hypot(p.len, p.r0 - p.r1), r0: p.r0, r1: p.r1, a0: p.a0, a1: p.a1, seg: p.seg, inside: !!p.inside, tw: 0, th: 0, tx: 0, ty: 0, res: p.lm ?? 1 });
      if (p.caps & 1) disc(out, p, p.a, V, U, p.r0, p.seg);
      if (p.caps & 2) disc(out, p, add(p.a, d, p.len), U, V, p.r1, p.seg);
    } else {
      // round-topped opening: two faces, a curved underside and jambs
      const r = p.open / 2, hw = p.w / 2, N = 12, L = (x: number, y: number, z: number): V3 => [p.x + X[0] * x + Z[0] * z, p.y + y, p.z + X[2] * x + Z[2] * z];
      const face: number[] = [0, 0, hw - r, 0, hw - r, p.h, 0, 0, hw - r, p.h, 0, p.h, hw + r, 0, p.w, 0, p.w, p.h, hw + r, 0, p.w, p.h, hw + r, p.h];
      for (let i = 0; i < N; i++) {
        const a = Math.PI - (i / N) * Math.PI, b = Math.PI - ((i + 1) / N) * Math.PI, x0 = hw + Math.cos(a) * r, y0 = p.spring + Math.sin(a) * r, x1 = hw + Math.cos(b) * r, y1 = p.spring + Math.sin(b) * r;
        face.push(x0, y0, x1, y1, x1, p.h, x0, y0, x1, p.h, x0, p.h);
      }
      const wv: V3 = [X[0] * p.w, 0, X[2] * p.w], up: V3 = [0, p.h, 0], z = p.depth / 2;
      flat(out, p, L(-hw, 0, z), wv, up, face); flat(out, p, L(hw, 0, -z), [-wv[0], 0, -wv[2]], up, face);
      flat(out, p, L(-hw, p.h, z), wv, [-Z[0] * p.depth, 0, -Z[2] * p.depth]);
      flat(out, p, L(-r, 0, z), [-Z[0] * p.depth, 0, -Z[2] * p.depth], [0, p.spring, 0]); flat(out, p, L(r, 0, -z), [Z[0] * p.depth, 0, Z[2] * p.depth], [0, p.spring, 0]);
      flat(out, p, L(hw, 0, z), [-Z[0] * p.depth, 0, -Z[2] * p.depth], up); flat(out, p, L(-hw, 0, -z), [Z[0] * p.depth, 0, Z[2] * p.depth], up);
      out.push({ mat: p.mat, tint: p.tint, edge: false, both: false, tube: true, o: L(0, p.spring, -z), u: Z, v: X, n: Y, w: Math.PI * r, h: p.depth, r0: r, r1: r, a0: 0, a1: Math.PI, seg: N * 2, inside: true, tw: 0, th: 0, tx: 0, ty: 0, res: p.lm ?? 1 });
    }
  }
  return out;
}

/** Point and normal at patch coordinates; s along the width 0..1, t along the height 0..1. */
export function sample(p: Patch, s: number, t: number, pos: V3, nor: V3): void {
  if (!p.tube) {
    const a = s * p.w, b = t * p.h;
    for (let i = 0; i < 3; i++) { pos[i] = p.o[i] + p.u[i] * a + p.v[i] * b; nor[i] = p.n[i]; }
    return;
  }
  const a = p.a0 + (p.a1 - p.a0) * s, r = p.r0 + (p.r1 - p.r0) * t, c = Math.cos(a), n = Math.sin(a), run = p.h, L = Math.sqrt(Math.max(0, run * run - (p.r1 - p.r0) ** 2)), k = (p.r0 - p.r1) / (run || 1), q = L / (run || 1), f = p.inside ? -1 : 1;
  for (let i = 0; i < 3; i++) { const rad = p.v[i] * c + p.n[i] * n; pos[i] = p.o[i] + rad * r + p.u[i] * L * t; nor[i] = (rad * q + p.u[i] * k) * f; }
}

/** Give each patch a rectangle in one light texture. Returns the texture size. */
export function layout(ps: Patch[], density: number): { w: number; h: number } {
  let area = 0;
  for (const p of ps) {
    const d = density * p.res;
    p.tw = Math.max(2, Math.min(510, Math.ceil(p.w * d) + 1)); p.th = Math.max(2, Math.min(510, Math.ceil(p.h * d) + 1));
    area += (p.tw + 1) * (p.th + 1);
  }
  const W = area > 1.7e6 ? 2048 : area > 4.5e5 ? 1536 : 1024, order = ps.map((_, i) => i).sort((a, b) => ps[b].th - ps[a].th || ps[b].tw - ps[a].tw || a - b);
  let x = 0, y = 0, row = 0;
  for (const i of order) { const p = ps[i]; if (x + p.tw + 1 > W) { x = 0; y += row; row = 0; } p.tx = x; p.ty = y; x += p.tw + 1; row = Math.max(row, p.th + 1); }
  return { w: W, h: Math.ceil((y + row) / 4) * 4 };
}
export const LM_RANGE = 6;
/** Light probes for things that move: six-way ambient light on a coarse grid. */
export const PROBE = { step: 2, levels: [0.9, 2.6, 4.6] };
