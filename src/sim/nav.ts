import type { Lamp, Pad } from './maps/types.ts';
import { Geom, MOVE, RADIUS, LIGHT, SIGHT, SHOT, STEP } from './geom.ts';

const RES = 0.5, H = 1.82, R = RADIUS + 0.05;
export const WALK = 0, JUMP = 1, DROP = 2, PAD = 3;
const JUMP_UP = 1.26, DROP_MAX = 6;

/** One stop on a planned route. `link` says how to reach it from the stop before. */
export interface Way { x: number; y: number; z: number; link: number; }

/**
 * Navigation built from the collision geometry itself: a layered half-metre grid of places a body fits,
 * joined by walking, jumping and dropping. On top sits a sparse set of tactical points with a
 * precomputed table of which points can see which, used for cover, flanking and searching.
 */
export class Nav {
  geom: Geom;
  nx: number; nz: number; minX: number; minZ: number;
  /** Node positions. */
  px: number[] = []; py: number[] = []; pz: number[] = [];
  /** First node of each column and next node in the same column. */
  private col: Int32Array; private nextInCol: number[] = [];
  /** Links in compressed form. */
  start: Int32Array = new Int32Array(0); to: Int32Array = new Int32Array(0); cost: Float32Array = new Float32Array(0); kind: Uint8Array = new Uint8Array(0);
  /** Node belongs to the main area: reachable from every spawn and able to get back. */
  main: Uint8Array = new Uint8Array(0);
  /** How close each node is to walls, 0..1, used to keep routes off corners. */
  tight: Uint8Array = new Uint8Array(0);

  // tactical points
  tn = 0; tx: number[] = []; ty: number[] = []; tz: number[] = []; tnode: number[] = [];
  /** Nearest tactical point for every node. */
  tacOf: Int32Array = new Int32Array(0);
  /** see[a * tn + b] = 1 when someone standing at a can see someone standing at b. */
  see: Uint8Array = new Uint8Array(0);
  /** Neighbouring tactical points with walking distances. */
  tadj: { to: number; d: number }[][] = [];
  /** Share of all points each point can see: high means exposed. */
  open: Float32Array = new Float32Array(0);

  private g: Float32Array; private from: Int32Array; private fromKind: Uint8Array; private seen: Int32Array; private closed: Int32Array;
  private run = 0; private heap: Int32Array; private key: Float32Array; private hn = 0;

  constructor(geom: Geom, bounds: [number, number, number, number], spawns: { x: number; y: number; z: number }[], pads: Pad[] = [], lamps: Lamp[] | null = null, deep = false) {
    this.geom = geom; this.pads = pads; this.deep = deep;
    [this.minX, this.minZ] = [bounds[0], bounds[1]];
    this.nx = Math.round((bounds[2] - bounds[0]) / RES); this.nz = Math.round((bounds[3] - bounds[1]) / RES);
    this.col = new Int32Array(this.nx * this.nz).fill(-1);
    this.makeNodes();
    this.makeLinks();
    const n = this.px.length;
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.fromKind = new Uint8Array(n); this.seen = new Int32Array(n); this.closed = new Int32Array(n);
    this.heap = new Int32Array(n * 9 + 16); this.key = new Float32Array(n * 9 + 16);
    this.findMain(spawns);
    this.makeTactics();
    if (lamps) this.makeLight(lamps);
  }
  private pads: Pad[];
  /** A fall is fatal here, so routes keep a step back from every edge. */
  private deep: boolean;
  private gone(x: number, y: number, z: number): boolean { return this.geom.ground(x, z, y + 0.3, 0.05) < y - 6; }
  private ledge(x: number, y: number, z: number, r: number): boolean { for (let k = 0; k < 8; k++) if (this.gone(x + Math.cos(k * 0.785) * r, y, z + Math.sin(k * 0.785) * r)) return true; return false; }
  /** Dark maps only: how well lit each tactical point is, 0 to 1. */
  light: Float32Array | null = null;
  private makeLight(lamps: Lamp[]): void {
    const L = (this.light = new Float32Array(this.tn));
    for (let a = 0; a < this.tn; a++) { let s = 0; const x = this.tx[a], y = this.ty[a] + 1.2, z = this.tz[a]; for (const l of lamps) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 220) continue; let k = 1; if (l.dir) { const d = Math.sqrt(d2), q = -(dx * l.dir[0] + dy * l.dir[1] + dz * l.dir[2]) / d; k = q > Math.cos(l.cone! * 1.1) ? 1 : 0; } if (k && this.geom.clear(x, y, z, l.x, l.y, l.z, LIGHT)) s += (l.power * Math.max(...l.color)) / (d2 + 0.5); } L[a] = Math.min(1, s / 1.1); }
  }

  private makeNodes(): void {
    const tops: number[] = [], pt = { d: 0 };
    void pt;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const x = this.minX + (i + 0.5) * RES, z = this.minZ + (j + 0.5) * RES;
      tops.length = 0;
      this.geom.near(x, z, 0.1, (s) => { if (s.blocks & MOVE) tops.push(Geom.topAt(s, x, z)); });
      tops.sort((a, b) => a - b);
      let last = -99;
      for (const t of tops) {
        if (t < last + 0.12) continue;
        const g = this.geom.ground(x, z, t, 0.05, 0.05);
        if (Math.abs(g - t) > 0.06) continue;
        const real = this.geom.ground(x, z, t);
        if (!this.geom.fits(x, z, real, H, R)) continue;
        if (real < last + 0.12) continue;
        // no balancing on thin walls: a drop on both sides rules a spot out
        let thin = false;
        for (const [ax, az] of [[0.3, 0], [0, 0.3]]) if (this.geom.ground(x + ax, z + az, real, 0.3, 0.05) < real - 0.6 && this.geom.ground(x - ax, z - az, real, 0.3, 0.05) < real - 0.6) thin = true;
        if (thin || (this.deep && this.ledge(x, real, z, 0.5))) continue;
        last = real;
        const id = this.px.length;
        this.px.push(x); this.py.push(real); this.pz.push(z);
        this.nextInCol.push(this.col[j * this.nx + i]); this.col[j * this.nx + i] = id;
      }
    }
  }

  private makeLinks(): void {
    const n = this.px.length, L: { to: number; c: number; k: number }[][] = [];
    const g = this.geom;
    this.tight = new Uint8Array(n);
    for (let a = 0; a < n; a++) {
      const x = this.px[a], y = this.py[a], z = this.pz[a], out: { to: number; c: number; k: number }[] = [];
      const i = Math.floor((x - this.minX) / RES), j = Math.floor((z - this.minZ) / RES);
      let sides = 0;
      for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
        if (!di && !dj) continue;
        const near = Math.abs(di) <= 1 && Math.abs(dj) <= 1;
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= this.nx || jj >= this.nz) { if (near) sides++; continue; }
        let walked = false;
        for (let b = this.col[jj * this.nx + ii]; b >= 0; b = this.nextInCol[b]) {
          const dy = this.py[b] - y, bx = this.px[b], bz = this.pz[b], d = Math.hypot(bx - x, bz - z);
          if (Math.abs(dy) <= STEP * (near ? 1 : 0)) {
            const mx = (x + bx) / 2, mz = (z + bz) / 2, my = Math.max(y, this.py[b]);
            const gy = g.ground(mx, mz, my);
            if (Math.abs(gy - (y + this.py[b]) / 2) < 0.42 && g.fits(mx, mz, gy, H, R - 0.03)) { out.push({ to: b, c: Math.hypot(d, dy) + (Math.abs(dy) > 0.36 && Math.abs(gy - (y + this.py[b]) / 2) > 0.09 ? 2.5 : 0), k: WALK }); walked = true; }
          } else if (dy > STEP && dy <= JUMP_UP && d <= 1.6) {
            // room to rise where we stand, and to move across at the new height
            if (g.ceiling(x, z, y) - y < H + dy + 0.15) continue;
            if (this.line(x, z, bx, bz, this.py[b] + 0.02, 0.3)) out.push({ to: b, c: d + 1.6 + dy, k: JUMP });
          } else if (dy < -STEP && dy > -DROP_MAX && d <= 1.6) {
            if (g.ceiling(bx, bz, this.py[b]) < y + H) continue;
            if (this.deep && this.gone(bx + ((bx - x) / d) * 1.7, this.py[b], bz + ((bz - z) / d) * 1.7)) continue;
            if (this.line(x, z, bx, bz, y, 0.1)) out.push({ to: b, c: d + 0.7 - dy * 0.12, k: DROP });
          }
        }
        if (near && !walked) sides++;
      }
      this.tight[a] = sides;
      for (const p of this.pads) if (Math.abs(p.y - y) < 0.5) { const q = Math.hypot(p.x - x, p.z - z); if (q < 1.8) for (const o of out) o.c *= 1 + (1.8 - q) * 3; } // keep wide of pads unless using them
      // whoever stands on a pad is thrown, so flying is the only way on from there
      const pad = this.pads.find((p) => Math.abs(p.y - y) < 0.4 && Math.hypot(p.x - x, p.z - z) < 0.9);
      if (pad) { let b = -1, bd = 1.2; for (let q = 0; q < n; q++) { const d = Math.hypot(this.px[q] - pad.to[0], this.pz[q] - pad.to[2], this.py[q] - pad.to[1]); if (d < bd) { bd = d; b = q; } } if (b < 0) throw new Error(`pad at ${pad.x}, ${pad.z} lands nowhere`); out.length = 0; out.push({ to: b, c: pad.t * 4.5, k: PAD }); }
      L.push(out);
    }
    let m = 0; for (const o of L) m += o.length;
    this.start = new Int32Array(n + 1); this.to = new Int32Array(m); this.cost = new Float32Array(m); this.kind = new Uint8Array(m);
    let p = 0;
    for (let a = 0; a < n; a++) { this.start[a] = p; for (const o of L[a]) { this.to[p] = o.to; this.cost[p] = o.c; this.kind[p] = o.k; p++; } }
    this.start[n] = p;
  }

  private line(ax: number, az: number, bx: number, bz: number, y: number, step: number): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
    for (let i = 0; i <= n; i++) if (!this.geom.fits(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, y, H, R - 0.03, step)) return false;
    return true;
  }

  private flood(roots: number[], back: boolean): Uint8Array {
    const n = this.px.length, seen = new Uint8Array(n), st = [...roots];
    let adj: number[][] | null = null;
    if (back) { adj = Array.from({ length: n }, () => []); for (let a = 0; a < n; a++) for (let e = this.start[a]; e < this.start[a + 1]; e++) adj[this.to[e]].push(a); }
    for (const r of roots) seen[r] = 1;
    while (st.length) {
      const a = st.pop()!;
      if (adj) { for (const b of adj[a]) if (!seen[b]) { seen[b] = 1; st.push(b); } }
      else for (let e = this.start[a]; e < this.start[a + 1]; e++) { const b = this.to[e]; if (!seen[b]) { seen[b] = 1; st.push(b); } }
    }
    return seen;
  }

  private findMain(spawns: { x: number; y: number; z: number }[]): void {
    this.main = new Uint8Array(this.px.length).fill(1);
    const root = this.nearest(spawns[0].x, spawns[0].y, spawns[0].z);
    const f = this.flood([root], false), b = this.flood([root], true);
    for (let i = 0; i < this.main.length; i++) this.main[i] = f[i] & b[i];
  }

  /** Closest usable node to a point, preferring the same floor. -1 when nothing is near. */
  nearest(x: number, y: number, z: number, reach = 6): number {
    const ci = Math.floor((x - this.minX) / RES), cj = Math.floor((z - this.minZ) / RES);
    let best = -1, bd = 1e9;
    for (let r = 0; r <= reach; r++) {
      if (best >= 0 && (r - 1) * RES > bd) break;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue;
        for (let a = this.col[j * this.nx + i]; a >= 0; a = this.nextInCol[a]) {
          if (!this.main[a]) continue;
          const dy = this.py[a] - y, d = Math.hypot(this.px[a] - x, this.pz[a] - z) + (dy > STEP ? dy * 3 : Math.abs(dy) * 1.2);
          if (d < bd) { bd = d; best = a; }
        }
      }
    }
    return best;
  }
  /** Node directly under a point, or -1. */
  at(x: number, y: number, z: number, tol = 0.6): number {
    const i = Math.floor((x - this.minX) / RES), j = Math.floor((z - this.minZ) / RES);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1;
    for (let a = this.col[j * this.nx + i]; a >= 0; a = this.nextInCol[a]) if (this.main[a] && Math.abs(this.py[a] - y) < tol) return a;
    return -1;
  }
  tacAt(x: number, y: number, z: number): number { const n = this.nearest(x, y, z); return n < 0 ? 0 : this.tacOf[n]; }

  /** True when a body can walk straight between two points on the same surface. */
  straight(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.3);
    // a jump pad in the way would throw whoever cuts across it
    for (const p of this.pads) if (Math.abs(p.y - ay) < 0.5 && Math.hypot(p.x - bx, p.z - bz) > 0.9) { const k = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / (d * d || 1))); if (Math.hypot(ax + (bx - ax) * k - p.x, az + (bz - az) * k - p.z) < 1.4) return false; }
    let y = ay;
    for (let i = 1; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
      const g = this.geom.ground(x, z, y);
      if (Math.abs(g - y) > 0.31 || !this.geom.fits(x, z, g, H, R - 0.02) || (this.deep && this.ledge(x, g, z, 0.45))) return false;
      y = g;
    }
    return Math.abs(y - by) < 0.5;
  }

  private push(n: number, k: number): void {
    let i = this.hn++;
    while (i > 0) { const p = (i - 1) >> 1; if (this.key[p] <= k) break; this.heap[i] = this.heap[p]; this.key[i] = this.key[p]; i = p; }
    this.heap[i] = n; this.key[i] = k;
  }
  private pop(): number {
    const top = this.heap[0], n = this.heap[--this.hn], k = this.key[this.hn];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= this.hn) break;
      if (c + 1 < this.hn && this.key[c + 1] < this.key[c]) c++;
      if (this.key[c] >= k) break;
      this.heap[i] = this.heap[c]; this.key[i] = this.key[c]; i = c;
    }
    this.heap[i] = n; this.key[i] = k;
    return top;
  }

  /**
   * Plan a route. `danger` adds cost per metre at each tactical point, so careful bots go round the back.
   * Returns null when there is no route.
   */
  path(ax: number, ay: number, az: number, goal: number, danger: Float32Array | null = null): Way[] | null {
    const s = this.nearest(ax, ay, az);
    if (s < 0 || goal < 0) return null;
    const run = ++this.run, gx = this.px[goal], gy = this.py[goal], gz = this.pz[goal];
    this.hn = 0; this.g[s] = 0; this.seen[s] = run; this.from[s] = -1; this.push(s, 0);
    let found = false;
    while (this.hn > 0) {
      const a = this.pop();
      if (this.closed[a] === run) continue;
      this.closed[a] = run;
      if (a === goal) { found = true; break; }
      const ga = this.g[a];
      for (let e = this.start[a]; e < this.start[a + 1]; e++) {
        const b = this.to[e];
        if (!this.main[b] || this.closed[b] === run) continue;
        let c = this.cost[e] * (1 + this.tight[b] * 0.07);
        if (danger) c += this.cost[e] * danger[this.tacOf[b]];
        const ng = ga + c;
        if (this.seen[b] !== run || ng < this.g[b]) {
          this.seen[b] = run; this.g[b] = ng; this.from[b] = a; this.fromKind[b] = this.kind[e];
          this.push(b, ng + 1.2 * Math.hypot(this.px[b] - gx, this.pz[b] - gz, this.py[b] - gy));
        }
      }
    }
    if (!found) return null;
    const ids: number[] = [];
    for (let a = goal; a >= 0; a = this.from[a]) ids.push(a);
    ids.reverse();
    // keep only corners: skip ahead while the straight walk stays clear and never crosses a jump
    const out: Way[] = [];
    let cx = ax, cy = ay, cz = az, i = 0;
    if (Math.hypot(ax - this.px[s], az - this.pz[s]) > 0.8) { out.push({ x: this.px[s], y: this.py[s], z: this.pz[s], link: WALK }); cx = this.px[s]; cy = this.py[s]; cz = this.pz[s]; }
    while (i < ids.length - 1) {
      const k = this.fromKind[ids[i + 1]];
      if (k !== WALK) {
        const a = ids[i], b = ids[i + 1];
        out.push({ x: this.px[a], y: this.py[a], z: this.pz[a], link: WALK });
        out.push({ x: this.px[b], y: this.py[b], z: this.pz[b], link: k });
        cx = this.px[b]; cy = this.py[b]; cz = this.pz[b]; i++;
        continue;
      }
      let j = i + 1;
      const flat = danger === null ? 34 : 14;
      for (let step = 1; step <= flat && i + step < ids.length; step++) {
        const q = ids[i + step];
        if (this.fromKind[q] !== WALK) break;
        if (step > 2 && step % 3 !== 0 && i + step !== ids.length - 1) continue;
        if (this.straight(cx, cy, cz, this.px[q], this.py[q], this.pz[q])) j = i + step; else if (step > 2) break;
      }
      const q = ids[j];
      out.push({ x: this.px[q], y: this.py[q], z: this.pz[q], link: WALK });
      cx = this.px[q]; cy = this.py[q]; cz = this.pz[q]; i = j;
    }
    return out;
  }

  private makeTactics(): void {
    const n = this.px.length, taken: number[] = [], SP = 1.7;
    // open spots first give an even spread that keeps off the walls
    const order: number[] = [];
    for (let a = 0; a < n; a++) if (this.main[a]) order.push(a);
    order.sort((a, b) => this.tight[a] - this.tight[b] || a - b);
    const bucket = new Map<number, number[]>();
    const key = (x: number, z: number) => Math.floor(x / SP) * 4096 + Math.floor(z / SP);
    for (const a of order) {
      const x = this.px[a], z = this.pz[a], y = this.py[a];
      let ok = !this.pads.some((p) => Math.abs(p.y - y) < 0.5 && Math.hypot(p.x - x, p.z - z) < 1.3);
      for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1 && ok; i++) for (const q of bucket.get(key(x + i * SP, z + j * SP)) ?? []) {
        if (Math.abs(this.py[q] - y) < 1 && Math.hypot(this.px[q] - x, this.pz[q] - z) < SP) { ok = false; break; }
      }
      if (!ok) continue;
      taken.push(a);
      const k = key(x, z); const l = bucket.get(k); if (l) l.push(a); else bucket.set(k, [a]);
    }
    this.tn = taken.length; this.tnode = taken;
    for (const a of taken) { this.tx.push(this.px[a]); this.ty.push(this.py[a]); this.tz.push(this.pz[a]); }
    // spread outward from every point at once so each node learns its nearest point by walking distance
    this.tacOf = new Int32Array(n).fill(-1);
    const dist = new Float32Array(n).fill(1e9);
    this.hn = 0;
    taken.forEach((a, i) => { this.tacOf[a] = i; dist[a] = 0; this.push(a, 0); });
    const run = ++this.run;
    while (this.hn > 0) {
      const a = this.pop();
      if (this.closed[a] === run) continue;
      this.closed[a] = run;
      for (let e = this.start[a]; e < this.start[a + 1]; e++) {
        const b = this.to[e], d = dist[a] + this.cost[e];
        if (this.main[b] && d < dist[b]) { dist[b] = d; this.tacOf[b] = this.tacOf[a]; this.push(b, d); }
      }
    }
    for (let a = 0; a < n; a++) if (this.tacOf[a] < 0) this.tacOf[a] = 0;
    this.tadj = Array.from({ length: this.tn }, () => []);
    for (let a = 0; a < n; a++) if (this.main[a]) for (let e = this.start[a]; e < this.start[a + 1]; e++) {
      const b = this.to[e], p = this.tacOf[a], q = this.tacOf[b];
      if (p === q || !this.main[b]) continue;
      const d = dist[a] + this.cost[e] + dist[b], l = this.tadj[p].find((o) => o.to === q);
      if (l) l.d = Math.min(l.d, d); else this.tadj[p].push({ to: q, d });
    }
    const T = this.tn; this.see = new Uint8Array(T * T); this.open = new Float32Array(T);
    for (let a = 0; a < T; a++) {
      this.see[a * T + a] = 1;
      for (let b = a + 1; b < T; b++) {
        const g = this.geom;
        const v = g.clear(this.tx[a], this.ty[a] + 1.55, this.tz[a], this.tx[b], this.ty[b] + 1.55, this.tz[b], SIGHT) ||
          g.clear(this.tx[a], this.ty[a] + 1.55, this.tz[a], this.tx[b], this.ty[b] + 1.0, this.tz[b], SIGHT) ? 1 : 0;
        this.see[a * T + b] = v; this.see[b * T + a] = v;
      }
    }
    for (let a = 0; a < T; a++) { let c = 0; for (let b = 0; b < T; b++) c += this.see[a * T + b]; this.open[a] = c / T; }
  }
}
export { SHOT };
