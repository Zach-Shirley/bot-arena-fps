/** All surface textures are generated here from noise and simple patterns; there are no image files. Runs in workers. */
import { MATS } from './mats.ts';

const perm = new Uint8Array(65536); { let s = 12345; for (let i = 0; i < 65536; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; perm[i] = s >>> 23; } }
const lat = (x: number, y: number, p: number, k: number) => perm[(((x % p) + p) % p) * 197 + (((y % p) + p) % p) * 311 + k * 1031 & 65535] / 255;
/** Tiling value noise with p cells across the texture. */
function noise(x: number, y: number, p: number, k = 0): number {
  x *= p; y *= p; const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  const a = lat(i, j, p, k), b = lat(i + 1, j, p, k), c = lat(i, j + 1, p, k), d = lat(i + 1, j + 1, p, k); return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
}
function fbm(x: number, y: number, p: number, o: number, k = 0): number { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, p, k + i); t += a; a *= 0.5; p *= 2; } return s / t; }
/** Distance to the nearest and second nearest scattered point, and that point's id. */
const cel = { d1: 0, d2: 0, id: 0 };
function cells(x: number, y: number, p: number, k = 0): typeof cel {
  x *= p; y *= p; const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0;
  for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const cx = i + u + 0.15 + 0.7 * lat(i + u, j + v, p, k), cy = j + v + 0.15 + 0.7 * lat(i + u, j + v, p, k + 1), d = Math.hypot(cx - x, cy - y); if (d < a) { b = a; a = d; id = lat(i + u, j + v, p, k + 2); } else if (d < b) b = d; }
  cel.d1 = a; cel.d2 = b; cel.id = id; return cel;
}
const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const fr = (v: number) => v - Math.floor(v);
/** Pattern result: height, brightness, roughness change, optional colour override. */
const R = { h: 0, s: 1, r: 0, c: null as null | [number, number, number], g: 1 };
type Pat = (x: number, y: number) => void;
const set = (h: number, s: number, r = 0) => { R.h = h; R.s = s; R.r = r; R.c = null; R.g = 1; };
function brickLike(x: number, y: number, nx: number, ny: number, gap: number, vary: number, k: number, off = 0.5): void {
  const row = Math.floor(y * ny), bx = x * nx + (row % 2) * off, col = Math.floor(bx), u = fr(bx), v = fr(y * ny), id = lat(col, row, 512, k + (col % nx) * 0), wob = fbm(x, y, 16, 3, k) * 0.12;
  const id2 = lat(((col % nx) + nx) % nx, row, 64, k), ex = Math.min(u, 1 - u) / nx, ey = Math.min(v, 1 - v) / ny, d = Math.min(ex, ey) - gap * (0.7 + wob * 3), e = sm(0, gap * 1.4, d), n = fbm(x, y, 24, 4, k + 5);
  void id; set(e * (0.75 + 0.15 * id2) + n * 0.18, (0.45 + 0.55 * e) * (1 - vary / 2 + vary * id2) * (0.8 + 0.4 * n), e > 0.5 ? n * 0.15 - 0.05 : 0.1);
}
const P: Record<string, Pat> = {
  plain: (x, y) => set(0.5, 0.95 + 0.1 * fbm(x, y, 8, 3)),
  concrete: (x, y) => { const a = fbm(x, y, 3, 5), b = fbm(x, y, 40, 3, 9), pit = sm(0.74, 0.82, noise(x, y, 90, 4)), stain = sm(0.5, 0.75, fbm(x, y, 4, 4, 20)); const c = Math.abs(fbm(x, y, 5, 5, 31) - 0.5), crack = 1 - sm(0, 0.006, c) * 1; const jx = Math.min(fr(x * 2), 1 - fr(x * 2)) / 2, jy = Math.min(fr(y * 2), 1 - fr(y * 2)) / 2, j = sm(0.001, 0.004, Math.min(jx, jy)); set(0.5 + 0.2 * a + 0.12 * b - pit * 0.25 - crack * 0.15 - (1 - j) * 0.5, (0.72 + 0.5 * a) * (0.92 + 0.16 * b) * (1 - 0.3 * stain) * (1 - 0.35 * crack) * (0.55 + 0.45 * j), -stain * 0.3); },
  brick: (x, y) => brickLike(x, y, 8, 24, 0.004, 0.55, 3),
  corrugated: (x, y) => { const w = Math.sin(x * Math.PI * 2 * 12), n = fbm(x, y, 6, 5), rust = sm(0.56, 0.7, fbm(x * 1, y, 5, 5, 40)); set(0.5 + 0.4 * w, (0.75 + 0.2 * w) * (0.8 + 0.4 * n), rust * 0.3); if (rust > 0.02) R.c = [0.16 + (0.2 - 0.16) * rust, 0.17 - 0.09 * rust, 0.18 - 0.14 * rust]; },
  paint: (x, y) => { const n = fbm(x, y, 5, 5), chip = sm(0.66, 0.69, fbm(x, y, 14, 4, 7)), sc = noise(x, y * 0.02, 160, 2); set(0.6 - chip * 0.3, (0.8 + 0.35 * n) * (0.94 + 0.12 * sc) * (1 - chip * 0.55), chip * 0.25 + (n - 0.5) * 0.25); },
  // broken rock: ridges and hollows with flat chipped faces
  crag: (x, y) => { const q = fbm(x, y, 3, 4, 2), rid = 1 - Math.abs(2 * fbm(x, y, 4, 5, 31) - 1) * 2.2, lay = 0.5 + 0.5 * Math.sin((y * 9 + fbm(x, y, 3, 3, 12) * 3.2) * Math.PI * 2), chip = noise(x, y, 14, 6), n = fbm(x, y, 30, 3, 19), step = Math.floor((q * 0.7 + lay * 0.12 + chip * 0.18) * 7) / 7; set(0.1 + step * 0.62 + 0.14 * Math.max(0, rid) + 0.1 * n, (0.5 + 0.55 * step) * (0.78 + 0.44 * n) * (0.86 + 0.2 * lay), (chip - 0.5) * 0.14); },
  // newer paint for the open-air arenas: faint drips and a few small chips instead of big dark patches
  enamel: (x, y) => { const n = fbm(x, y, 4, 5), chip = sm(0.73, 0.76, fbm(x, y, 26, 4, 17)), run = sm(0.55, 0.85, noise(x, y * 0.06, 48, 5)) * 0.14; set(0.6 - chip * 0.2, (0.86 + 0.22 * n) * (1 - run) * (1 - chip * 0.4), chip * 0.25 + (n - 0.5) * 0.2); },
  freight: (x, y) => { const e = Math.min(x, 1 - x, y, 1 - y), frame = 1 - sm(0.05, 0.06, e), rib = sm(0.25, 0.75, 0.5 + 0.5 * Math.sin(x * Math.PI * 2 * 8)), n = fbm(x, y, 4, 5), chip = sm(0.72, 0.75, fbm(x, y, 22, 4, 27) + (e < 0.07 ? 0.05 : 0)), run = sm(0.5, 0.85, noise(x, y * 0.05, 40, 6)) * 0.18; set(frame > 0.5 ? 0.95 : 0.2 + 0.6 * rib, (0.84 + 0.26 * n) * (frame > 0.5 ? 1.06 : 0.74 + 0.26 * rib) * (1 - run) * (1 - 0.45 * chip) * (0.6 + 0.4 * sm(0, 0.02, Math.abs(e - 0.055))), chip * 0.3); },
  brushed: (x, y) => { const a = noise(x, y, 4, 1), n = fbm(x, y, 5, 4), l = lat(0, Math.floor(y * 256), 256, 3) * 0.5 + noise(x * 1, y, 128, 8) * 0.5, sp = sm(0.62, 0.8, fbm(x, y, 9, 4, 12)); set(0.5 + 0.1 * l, (0.8 + 0.25 * n) * (0.92 + 0.14 * l) * (1 - 0.35 * sp), (a - 0.5) * 0.25 + sp * 0.25); },
  hazard: (x, y) => { const s = sm(0.48, 0.5, Math.abs(fr((x + y) * 2) - 0.5) * 2), w = sm(0.6, 0.68, fbm(x, y, 12, 4, 6)), n = fbm(x, y, 6, 4); set(0.5, 1, w * 0.2); const k = (0.75 + 0.4 * n) * (1 - 0.5 * w); R.c = s > 0.5 ? [0.55 * k, 0.33 * k, 0.03 * k] : [0.025 * k, 0.025 * k, 0.027 * k]; },
  container: (x, y) => { const ex = Math.min(x, 1 - x), ey = Math.min(y, 1 - y), e = Math.min(ex, ey), frame = 1 - sm(0.07, 0.085, e), rib = 0.5 + 0.5 * Math.sin(x * Math.PI * 2 * 7), n = fbm(x, y, 5, 5), chip = sm(0.64, 0.68, fbm(x, y, 12, 4, 7)), bolt = Math.hypot(fr(x * 2 + 0.93) - 0.5 < 0 ? 0 : 0, 0); void bolt; set(frame ? 0.9 : 0.35 + 0.3 * sm(0.3, 0.7, rib), (0.7 + 0.45 * n) * (frame > 0.5 ? 1.1 : 0.72 + 0.28 * rib) * (1 - 0.5 * chip) * (0.5 + 0.5 * sm(0.0, 0.03, Math.abs(e - 0.078) + 0.012)), chip * 0.3); },
  panel: (x, y) => { const u = fr(x * 2), v = fr(y * 2), e = Math.min(Math.min(u, 1 - u), Math.min(v, 1 - v)), seam = sm(0.006, 0.018, e), rx = Math.min(Math.abs(u - 0.06), Math.abs(u - 0.94)), ry = Math.abs(fr(v * 4) - 0.5) / 4, riv = 1 - sm(0.012, 0.018, Math.hypot(rx, ry)), n = fbm(x, y, 4, 5), run = sm(0.55, 0.8, noise(x, y * 0.12, 40, 3)) * 0.25; set(seam * 0.6 + riv * 0.35, (0.45 + 0.55 * seam) * (0.78 + 0.4 * n) * (1 - run) * (1 + riv * 0.25), (n - 0.5) * 0.3); },
  grate: (x, y) => { const u = Math.abs(fr(x * 8) - 0.5) * 2, v = Math.abs(fr(y * 3) - 0.5) * 2, bar = Math.max(sm(0.55, 0.65, u), sm(0.86, 0.9, v)); set(bar, 0.12 + 1.1 * bar, 0); },
  tread: (x, y) => { const u = fr(x * 5), v = fr(y * 5), odd = (Math.floor(x * 5) + Math.floor(y * 5)) % 2, a = odd ? u - v : u + v - 1, b = odd ? u + v - 1 : u - v, d = sm(0.12, 0.07, Math.abs(a)) * sm(0.36, 0.3, Math.abs(b)), n = fbm(x, y, 5, 4); set(d * 0.7 + 0.1 * n, (0.75 + 0.4 * n) * (0.85 + 0.35 * d), -d * 0.15 + (n - 0.5) * 0.3); },
  rust: (x, y) => { const n = fbm(x, y, 4, 6), b = fbm(x, y, 22, 4, 13), r = sm(0.45, 0.66, n); set(0.4 + 0.3 * n + 0.3 * b, 0.65 + 0.7 * b, r * 0.25); const k = 0.6 + 0.8 * b; R.c = null; R.s = k; if (r > 0) { R.g = 1 - r * 0.35; } },
  coil: (x, y) => { const l = lat(0, Math.floor(y * 90), 90, 5), n = fbm(x, y, 4, 4); set(l, (0.72 + 0.4 * l) * (0.85 + 0.3 * n), (n - 0.5) * 0.3); },
  molten: (x, y) => { const c = cells(x + 0.03 * fbm(x, y, 8, 3), y, 7, 2), k = sm(0.02, 0.3, c.d2 - c.d1), n = fbm(x, y, 6, 5); const v = 1.25 - 0.95 * k * (0.5 + n); set(0.5, v); R.g = v; },
  screen: (x, y) => { const row = Math.floor(y * 9), on = noise(x, 0, 14, row) > 0.42 && fr(y * 9) > 0.35 && x < 0.3 + 0.65 * lat(row, 1, 64, 2) && x > 0.06 ? 1 : 0.06; set(0.5, on); R.g = on; },
  panes: (x, y) => { const e = Math.min(Math.min(fr(x), 1 - fr(x)), Math.min(fr(y), 1 - fr(y))), b = sm(0.03, 0.04, e), n = fbm(x, y, 5, 4); set(1 - b, b ? 0.7 + 0.5 * n : 0.1); R.g = b * (0.6 + 0.7 * n); },
  cobble: (x, y) => { const w = 0.012 * fbm(x, y, 12, 3, 5), row = Math.floor(y * 14), c = cells(x + w + (row % 2) * 0, y + w, 13, 6), e = sm(0.03, 0.26, c.d2 - c.d1), n = fbm(x, y, 30, 4, 2), id = c.id; set(e * (0.7 + 0.2 * id) + 0.12 * n, (0.34 + 0.66 * e) * (0.72 + 0.5 * id) * (0.82 + 0.36 * n), -e * 0.12 * id); },
  paving: (x, y) => { brickLike(x, y, 4, 6, 0.0035, 0.35, 11, 0.5); },
  blocks: (x, y) => brickLike(x, y, 4, 8, 0.0035, 0.32, 17, 0.42),
  stucco: (x, y) => { const a = fbm(x, y, 3, 5), b = fbm(x, y, 45, 3, 8), peel = sm(0.69, 0.71, fbm(x, y, 5, 5, 23)), str = noise(x, y * 0.1, 50, 5); set(0.55 + 0.12 * b - 0.35 * peel, (0.8 + 0.34 * a) * (0.95 + 0.1 * b) * (0.94 + 0.1 * str) * (1 - 0.22 * peel), 0); },
  limestone: (x, y) => { const a = fbm(x, y, 4, 5), b = fbm(x, y, 34, 3, 3), v = sm(0.02, 0, Math.abs(fbm(x, y, 3, 4, 14) - 0.5)); set(0.5 + 0.15 * b, (0.8 + 0.3 * a) * (0.94 + 0.12 * b) * (1 - v * 0.12), (a - 0.5) * 0.2); },
  rooftile: (x, y) => { const nx = 7, ny = 5, col = Math.floor(x * nx), row = Math.floor(y * ny), u = fr(x * nx), v = fr(y * ny), arc = Math.sin(u * Math.PI), id = lat(col, row, 64, 9), n = fbm(x, y, 14, 4); set(arc * 0.7 + (1 - v) * 0.3, (0.35 + 0.65 * Math.sqrt(arc)) * (0.72 + 0.28 * (1 - v)) * (0.65 + 0.6 * id) * (0.85 + 0.3 * n), 0); },
  slats: (x, y) => { const f = Math.min(Math.min(x, 1 - x) * 1, Math.min(y, 1 - y)), frame = 1 - sm(0.09, 0.1, f), v = fr(y * 13), n = fbm(x, y, 8, 4); set(frame ? 0.95 : 0.2 + 0.7 * v, (frame ? 1 : 0.42 + 0.6 * v) * (0.85 + 0.3 * n), 0); },
  planks: (x, y) => { const nx = 6, col = Math.floor(x * nx), u = fr(x * nx), id = lat(col, 3, 64, 4), gap = sm(0.02, 0.07, Math.min(u, 1 - u)), g = fbm(x * 4 + id, y * 0.5 + id, 8, 4, col % 5), gr = Math.abs(fr(g * 5) - 0.5) * 2, n = fbm(x, y, 5, 4); set(gap * 0.8 + gr * 0.12, (0.3 + 0.7 * gap) * (0.7 + 0.45 * id) * (0.78 + 0.3 * gr) * (0.85 + 0.3 * n), 0.05 - gr * 0.05); },
  dyedflags: (x, y) => {
    brickLike(x, y, 6, 7, 0.0035, 0.3, 11, 0.37); const e = R.s, n = fbm(x, y, 7, 4, 50); R.s = 0.5 + 0.5 * e; let r = 0.36 * R.s, g = 0.29 * R.s, b = 0.2 * R.s;
    // old splashes, soaked into the stone
    for (const [k, c] of [[60, [0.07, 0.12, 0.3]], [70, [0.42, 0.27, 0.05]], [80, [0.05, 0.22, 0.22]]] as [number, number[]][]) { const t = sm(0.62, 0.7, fbm(x, y, 3, 5, k)) * (0.3 + 0.35 * n); r += (c[0] * R.s - r) * t; g += (c[1] * R.s - g) * t; b += (c[2] * R.s - b) * t; }
    R.c = [r, g, b];
  },
  fabric: (x, y) => { const f = 0.5 + 0.5 * Math.sin(x * 25.13 + fbm(x, y * 0.3, 4, 3) * 3), w = (Math.sin(x * 760) + Math.sin(y * 760)) * 0.02, n = fbm(x, y * 0.5, 5, 4, 3); set(0.4 + 0.3 * f + w, (0.84 + 0.16 * f + w) * (0.82 + 0.34 * n)); },
  folded: (x, y) => { const u = fr(y * 12 + noise(x, y, 6, 2) * 0.4), g = sm(0, 0.25, Math.min(u, 1 - u)), n = fbm(x, y, 8, 4); set(g * 0.8, (0.5 + 0.5 * g) * (0.82 + 0.34 * n)); },
  powder: (x, y) => { const n = fbm(x, y, 18, 5), a = fbm(x, y, 4, 3, 9); set(n, (0.75 + 0.3 * n) * (0.88 + 0.24 * a)); },
  zellige: (x, y) => { const a = Math.floor(x * 6), b = Math.floor(y * 6), id = lat(a, b, 6, 13), u = fr(x * 6), v = fr(y * 6), e = sm(0.02, 0.07, Math.min(Math.min(u, 1 - u), Math.min(v, 1 - v))); set(e * (0.7 + 0.2 * id), (0.4 + 0.6 * e) * (0.6 + 0.6 * id), e > 0.5 ? (id - 0.5) * 0.12 : 0.5); if (e < 0.5) R.c = [0.5, 0.47, 0.4]; else if ((a + b * 2) % 3 === 0) R.c = [0.68 + 0.1 * id, 0.65 + 0.1 * id, 0.57 + 0.1 * id]; },
  stripes: (x, y) => { const s = fr(x * 2) < 0.5 ? 1 : 0, w = (Math.sin(x * 900) + Math.sin(y * 900)) * 0.03; set(0.5 + w, 1 + w); R.c = s ? null : [0.72, 0.66, 0.55]; },
  weave: (x, y) => { const a = Math.floor(x * 8), b = Math.floor(y * 8), o = (a + b) % 2, u = fr(x * 8), v = fr(y * 8), h = o ? Math.sin(u * Math.PI) : Math.sin(v * Math.PI); set(h, 0.4 + 0.7 * h); },
  bark: (x, y) => { const n = fbm(x, y * 0.25, 14, 5), r = Math.abs(n - 0.5) * 4; set(r, 0.5 + 0.8 * r); },
  staves: (x, y) => { const u = fr(x * 6), id = lat(Math.floor(x * 6), 1, 64, 2), gap = sm(0.02, 0.1, Math.min(u, 1 - u)), g = fbm(x * 3, y * 0.3, 16, 3); set(gap, (0.4 + 0.6 * gap) * (0.75 + 0.4 * id) * (0.8 + 0.4 * g)); },
  checker: (x, y) => { const a = Math.floor(x * 4), b = Math.floor(y * 4), o = (a + b) % 2, u = fr(x * 4), v = fr(y * 4), e = sm(0.01, 0.03, Math.min(Math.min(u, 1 - u), Math.min(v, 1 - v))), n = fbm(x, y, 6, 4); set(e * 0.7, (0.5 + 0.5 * e) * (o ? 1.1 : 0.55) * (0.8 + 0.35 * n), (n - 0.5) * 0.3); },
  grid: (x, y) => { const e = Math.min(Math.min(fr(x * 2), 1 - fr(x * 2)), Math.min(fr(y * 2), 1 - fr(y * 2))), l = sm(0.008, 0.016, e); set(0.5, l ? 0.9 + 0.12 * ((Math.floor(x * 2) + Math.floor(y * 2)) % 2) : 1.7); },
};
const toS = (v: number) => { v = Math.min(1, Math.max(0, v)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };

export interface Pixels { n: number; col: Uint8ClampedArray; orm: Uint8ClampedArray; glow: Uint8ClampedArray | null; normal: Uint8ClampedArray | null; }
export function paint(mat: string): Pixels {
  const M = MATS[mat], N = M.pat === 'plain' ? 64 : 512, f = P[M.pat], H = new Float32Array(N * N), S = new Float32Array(N * N), Q = new Float32Array(N * N), G = new Float32Array(N * N), C = new Float32Array(N * N * 3), col = new Uint8ClampedArray(N * N * 4), orm = new Uint8ClampedArray(N * N * 4), gl = M.glow ? new Uint8ClampedArray(N * N * 4) : null;
  const base: [number, number, number] = M.tint ? [0.85, 0.85, 0.85] : M.c; let mean = 0, own = false;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { f((i + 0.5) / N, 1 - (j + 0.5) / N); const o = j * N + i; H[o] = R.h; S[o] = R.s; Q[o] = R.r; G[o] = R.g; mean += R.s; if (R.c) { C.set(R.c, o * 3); own = true; } else C[o * 3] = -1; }
  mean /= N * N;
  for (let a = 0; a < N * N; a++) {
    const o = a * 4, mine = own && C[a * 3] >= 0, r = mine ? C[a * 3] : base[0], g0 = mine ? C[a * 3 + 1] : base[1], b = mine ? C[a * 3 + 2] : base[2], s = mine ? (M.pat === 'corrugated' || M.pat === 'stripes' ? S[a] : 1) : S[a] / mean, warm = M.pat === 'rust' ? 1 - G[a] : 0;
    col[o] = toS(r * s * (1 + warm * 1.6)); col[o + 1] = toS(g0 * s * (1 - warm * 0.1)); col[o + 2] = toS(b * s * (1 - warm * 1.2)); col[o + 3] = 255;
    orm[o] = 255; orm[o + 1] = 255 * Math.min(1, Math.max(0.04, M.rough + Q[a])); orm[o + 2] = 255 * M.metal * (Q[a] > 0.2 ? 0.5 : 1); orm[o + 3] = 255;
    if (gl) { const g = Math.max(0, G[a]); gl[o] = gl[o + 1] = gl[o + 2] = Math.min(255, 200 * g); if (M.pat === 'molten') { gl[o] = 230 * Math.min(1.1, g); gl[o + 1] = 230 * Math.pow(Math.min(1.1, g), 1.9); gl[o + 2] = 230 * Math.pow(Math.min(1.1, g), 3); } gl[o + 3] = 255; }
  }
  let normal: Uint8ClampedArray | null = null;
  if (M.bump > 0 && N > 64) {
    const n = normal = new Uint8ClampedArray(N * N * 4), k = M.bump * 3.2;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const l = H[j * N + ((i + N - 1) % N)], r = H[j * N + ((i + 1) % N)], u = H[((j + N - 1) % N) * N + i], d = H[((j + 1) % N) * N + i], x = (l - r) * k, y = (d - u) * k, q = 1 / Math.hypot(x, y, 1), o = (j * N + i) * 4; n[o] = 127.5 + 127.5 * x * q; n[o + 1] = 127.5 + 127.5 * y * q; n[o + 2] = 127.5 + 127.5 * q; n[o + 3] = 255; }
  }
  return { n: N, col, orm, glow: gl, normal };
}
