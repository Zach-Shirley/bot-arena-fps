/**
 * Static world geometry: vertical prisms (rotated boxes, cylinders, ramps) in a uniform grid.
 * One set of solids serves movement, bullets, sight, navigation and light baking.
 */
export const BOX = 0, CYL = 1, RAMP = 2;
/** What a solid blocks. */
export const MOVE = 1, SHOT = 2, SIGHT = 4, LIGHT = 8;
export const ALL = MOVE | SHOT | SIGHT | LIGHT;

export interface Solid {
  id: number;
  kind: number;
  cx: number; cz: number;
  hx: number; hz: number;
  cos: number; sin: number; yaw: number;
  y0: number; y1: number;
  /** Ramps only: top height at local -x. The top rises to y1 at local +x. */
  yl: number;
  blocks: number;
  mat: string;
  /** Moving solids only: how far it may travel from where it was built. */
  sweepX?: number; sweepZ?: number;
}

export interface Hit { t: number; solid: Solid | null; nx: number; ny: number; nz: number; }

export const RADIUS = 0.36;
export const STEP = 0.46;
const CELL = 2;

export class Geom {
  solids: Solid[] = [];
  minX: number; minZ: number; nx: number; nz: number;
  cells: Solid[][] = [];
  private stamp: Int32Array = new Int32Array(0);
  private tick = 0;
  hit: Hit = { t: 0, solid: null, nx: 0, ny: 0, nz: 0 };

  constructor(solids: Solid[], minX: number, minZ: number, maxX: number, maxZ: number) {
    this.solids = solids;
    this.minX = minX; this.minZ = minZ;
    this.nx = Math.ceil((maxX - minX) / CELL);
    this.nz = Math.ceil((maxZ - minZ) / CELL);
    for (let i = 0; i < this.nx * this.nz; i++) this.cells.push([]);
    this.stamp = new Int32Array(solids.length);
    solids.forEach((s, i) => {
      s.id = i;
      const ex = (s.kind === CYL ? s.hx : Math.abs(s.hx * s.cos) + Math.abs(s.hz * s.sin)) + (s.sweepX ?? 0);
      const ez = (s.kind === CYL ? s.hx : Math.abs(s.hx * s.sin) + Math.abs(s.hz * s.cos)) + (s.sweepZ ?? 0);
      const x0 = this.ci(s.cx - ex - 0.01), x1 = this.ci(s.cx + ex + 0.01);
      const z0 = this.cj(s.cz - ez - 0.01), z1 = this.cj(s.cz + ez + 0.01);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.cells[z * this.nx + x].push(s);
    });
  }

  private ci(x: number) { return Math.max(0, Math.min(this.nx - 1, Math.floor((x - this.minX) / CELL))); }
  private cj(z: number) { return Math.max(0, Math.min(this.nz - 1, Math.floor((z - this.minZ) / CELL))); }

  /** Call fn once for every solid whose grid cells touch the square around (x, z). */
  near(x: number, z: number, r: number, fn: (s: Solid) => void): void {
    const t = ++this.tick;
    const x0 = this.ci(x - r), x1 = this.ci(x + r), z0 = this.cj(z - r), z1 = this.cj(z + r);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const c = this.cells[j * this.nx + i];
      for (let k = 0; k < c.length; k++) {
        const s = c[k];
        if (this.stamp[s.id] !== t) { this.stamp[s.id] = t; fn(s); }
      }
    }
  }

  /** Height of the solid's top surface above world point (x, z), clamped to its footprint. */
  static topAt(s: Solid, x: number, z: number): number {
    if (s.kind !== RAMP) return s.y1;
    const lx = (x - s.cx) * s.cos - (z - s.cz) * s.sin;
    const t = Math.max(0, Math.min(1, (lx + s.hx) / (2 * s.hx)));
    return s.yl + (s.y1 - s.yl) * t;
  }

  /** Push-out result of a circle against a footprint. Returns penetration depth (<=0 means apart). */
  private px = 0; private pz = 0;
  private penetrate(s: Solid, x: number, z: number, r: number): number {
    const dx = x - s.cx, dz = z - s.cz;
    if (s.kind === CYL) {
      const d = Math.hypot(dx, dz), p = s.hx + r - d;
      if (p <= 0) return 0;
      if (d < 1e-6) { this.px = 1; this.pz = 0; } else { this.px = dx / d; this.pz = dz / d; }
      return p;
    }
    const lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos;
    const qx = Math.max(-s.hx, Math.min(s.hx, lx)), qz = Math.max(-s.hz, Math.min(s.hz, lz));
    let ax = lx - qx, az = lz - qz, p: number;
    const d2 = ax * ax + az * az;
    if (d2 > 1e-10) {
      if (d2 >= r * r) return 0;
      const d = Math.sqrt(d2);
      p = r - d; ax /= d; az /= d;
    } else {
      const ox = s.hx - Math.abs(lx), oz = s.hz - Math.abs(lz);
      if (ox < oz) { p = ox + r; ax = lx < 0 ? -1 : 1; az = 0; } else { p = oz + r; ax = 0; az = lz < 0 ? -1 : 1; }
    }
    this.px = ax * s.cos + az * s.sin; this.pz = -ax * s.sin + az * s.cos;
    return p;
  }

  /** Highest surface a body at (x, z) with its feet at `feet` can stand on. */
  ground(x: number, z: number, feet: number, step = STEP, r = RADIUS * 0.8): number {
    let g = -50;
    this.near(x, z, r, (s) => {
      if (!(s.blocks & MOVE)) return;
      if (s.y0 > feet + step) return;
      const top = Geom.topAt(s, x, z);
      if (top <= g || top > feet + step) return;
      if (this.penetrate(s, x, z, r) > 0) g = top;
    });
    return g;
  }

  /** True when a body fits at (x, z) with its feet at `feet`. */
  fits(x: number, z: number, feet: number, height: number, r = RADIUS, step = STEP): boolean {
    let ok = true;
    this.near(x, z, r, (s) => {
      if (!ok || !(s.blocks & MOVE)) return;
      if (s.y0 >= feet + height) return;
      if (Geom.topAt(s, x, z) <= feet + step) return;
      if (this.penetrate(s, x, z, r) > 0.001) ok = false;
    });
    return ok;
  }

  /** Lowest ceiling above the body. */
  ceiling(x: number, z: number, feet: number, r = RADIUS * 0.9): number {
    let c = 1e9;
    this.near(x, z, r, (s) => {
      if (!(s.blocks & MOVE) || s.y0 < feet + 0.5 || s.y0 >= c) return;
      if (this.penetrate(s, x, z, r) > 0) c = s.y0;
    });
    return c;
  }

  /** Resolve walls for a moving body; adjusts position and removes velocity into the wall. */
  slideOut(p: { x: number; y: number; z: number; vx: number; vz: number }, height: number, step: number): boolean {
    let touched = false;
    for (let it = 0; it < 4; it++) {
      let best = 0.0005, bx = 0, bz = 0;
      this.near(p.x, p.z, RADIUS, (s) => {
        if (!(s.blocks & MOVE) || s.y0 >= p.y + height || s.y1 <= p.y + step) return;
        if (Geom.topAt(s, p.x, p.z) <= p.y + step) return;
        const d = this.penetrate(s, p.x, p.z, RADIUS);
        if (d > best) { best = d; bx = this.px; bz = this.pz; }
      });
      if (bx === 0 && bz === 0) break;
      touched = true;
      p.x += bx * best; p.z += bz * best;
      const vn = p.vx * bx + p.vz * bz;
      if (vn < 0) { p.vx -= vn * bx; p.vz -= vn * bz; }
    }
    return touched;
  }

  /** Nearest hit along a ray. Result is in this.hit; returns true when something was hit before maxT. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, mask: number): boolean {
    const h = this.hit;
    h.t = maxT; h.solid = null;
    const id = ++this.tick;
    let i = Math.floor((ox - this.minX) / CELL), j = Math.floor((oz - this.minZ) / CELL);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const ix = dx !== 0 ? 1 / dx : 1e30, iz = dz !== 0 ? 1 / dz : 1e30;
    let tx = dx !== 0 ? ((i + (dx > 0 ? 1 : 0)) * CELL + this.minX - ox) * ix : 1e30;
    let tz = dz !== 0 ? ((j + (dz > 0 ? 1 : 0)) * CELL + this.minZ - oz) * iz : 1e30;
    const ddx = Math.abs(CELL * ix), ddz = Math.abs(CELL * iz);
    let t = 0;
    for (;;) {
      if (i >= 0 && j >= 0 && i < this.nx && j < this.nz) {
        const c = this.cells[j * this.nx + i];
        for (let k = 0; k < c.length; k++) {
          const s = c[k];
          if (this.stamp[s.id] === id) continue;
          this.stamp[s.id] = id;
          if (s.blocks & mask) this.rayS(s, ox, oy, oz, dx, dy, dz);
        }
      } else if ((i < 0 && si < 0) || (j < 0 && sj < 0) || (i >= this.nx && si > 0) || (j >= this.nz && sj > 0)) break;
      t = tx < tz ? tx : tz;
      if (t >= h.t) break;
      if (tx < tz) { i += si; tx += ddx; } else { j += sj; tz += ddz; }
    }
    return h.solid !== null;
  }

  private rayS(s: Solid, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): void {
    const h = this.hit;
    let t0 = 0, t1 = h.t, nx = 0, ny = 0, nz = 0;
    // vertical slab
    if (dy !== 0) {
      const inv = 1 / dy;
      let a = (s.y0 - oy) * inv, b = (s.y1 - oy) * inv, n = -1;
      if (a > b) { const q = a; a = b; b = q; n = 1; }
      if (a > t0) { t0 = a; ny = n; }
      if (b < t1) t1 = b;
      if (t0 > t1) return;
    } else if (oy < s.y0 || oy > s.y1) return;
    const rx = ox - s.cx, rz = oz - s.cz;
    if (s.kind === CYL) {
      const a = dx * dx + dz * dz, b = rx * dx + rz * dz, c = rx * rx + rz * rz - s.hx * s.hx;
      if (a < 1e-12) { if (c > 0) return; }
      else {
        const q = b * b - a * c;
        if (q < 0) return;
        const r = Math.sqrt(q), e = (-b - r) / a, x = (-b + r) / a;
        if (e > t0) { t0 = e; ny = 0; nx = (rx + dx * e) / s.hx; nz = (rz + dz * e) / s.hx; }
        if (x < t1) t1 = x;
        if (t0 > t1) return;
      }
      if (t0 <= 0) return;
      h.t = t0; h.solid = s; h.nx = nx; h.ny = ny; h.nz = nz;
      return;
    }
    const lx = rx * s.cos - rz * s.sin, lz = rx * s.sin + rz * s.cos;
    const ex = dx * s.cos - dz * s.sin, ez = dx * s.sin + dz * s.cos;
    let lnx = 0, lnz = 0;
    if (ex !== 0) {
      const inv = 1 / ex;
      let a = (-s.hx - lx) * inv, b = (s.hx - lx) * inv, n = -1;
      if (a > b) { const q = a; a = b; b = q; n = 1; }
      if (a > t0) { t0 = a; lnx = n; lnz = 0; ny = 0; }
      if (b < t1) t1 = b;
      if (t0 > t1) return;
    } else if (lx < -s.hx || lx > s.hx) return;
    if (ez !== 0) {
      const inv = 1 / ez;
      let a = (-s.hz - lz) * inv, b = (s.hz - lz) * inv, n = -1;
      if (a > b) { const q = a; a = b; b = q; n = 1; }
      if (a > t0) { t0 = a; lnz = n; lnx = 0; ny = 0; }
      if (b < t1) t1 = b;
      if (t0 > t1) return;
    } else if (lz < -s.hz || lz > s.hz) return;
    if (s.kind === RAMP) {
      // half-space below the sloped top: y <= yl + k * (x + hx)
      const k = (s.y1 - s.yl) / (2 * s.hx);
      const f0 = oy - s.yl - k * (lx + s.hx), fd = dy - k * ex;
      if (fd === 0) { if (f0 > 0) return; }
      else {
        const t = -f0 / fd;
        if (fd < 0) {
          if (t > t0) { t0 = t; const m = Math.hypot(k, 1); lnx = -k / m; lnz = 0; ny = 1 / m; }
        } else if (t < t1) t1 = t;
        if (t0 > t1) return;
      }
    }
    if (t0 <= 0) return;
    h.t = t0; h.solid = s;
    h.nx = lnx * s.cos + lnz * s.sin; h.ny = ny; h.nz = -lnx * s.sin + lnz * s.cos;
  }

  /** True when nothing with the given mask lies between two points. */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number, mask = SIGHT): boolean {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 1e-4) return true;
    return !this.ray(ax, ay, az, dx / d, dy / d, dz / d, d - 0.01, mask);
  }
}
