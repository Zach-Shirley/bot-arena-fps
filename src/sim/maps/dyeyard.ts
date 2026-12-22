import { Builder, LIGHT, MOVE, SIGHT } from './builder.ts';
import type { MapDef, V3 } from './types.ts';

const INDIGO = 0x2f4d9c, SAFFRON = 0xe9b02c, TURQ = 0x2a9d9a, LEAF = 0x6f9a3c, PLUM = 0x6b3f7c, SKY = 0x6fa8d6, LIME = 0xeee4d0, CREAM = 0xe2d2b0, SAND = 0xd3b688, WOOD = 0xb08a5c, WHITE = 0xfaf6ea;
const NOON: V3 = [1, 0.82, 0.58], PI = Math.PI, H = PI / 2;
/** Colour of the half being built: indigo on one side, saffron on the other, so you always know where you are. */
let own = INDIGO, flip = false;

/** Open-air dye yard at midday. Half a turn gives the same layout, so neither side has an edge. */
export function dyeYard(): MapDef {
  const b = new Builder(), E = -H;
  b.span('flags', -21, 21, -1, 0, -14, 14, { skip: '-y' });
  b.twice((side) => {
    own = side ? SAFFRON : INDIGO; flip = side === 1;
    town(b, side); workshop(b); store(b); yard(b); middle(b);
    b.spawn(-19.6, -12.4, E).spawn(-19.6, -8.4, E).spawn(-19.6, -3.6, E).spawn(-19.6, 1, E).spawn(-19.6, 5.6, E).spawn(-19.6, 12, E).spawn(-17, -1.6, E).spawn(-12.8, 13.2, E).spawn(-14.4, -9.4, E).spawn(-18.2, 7, E);
    b.zone(0, -9.6, 3.6, 3); b.pickup(-9.4, 13, 0, 60); b.pickup(-11.6, -13.2, 0, 60);
  });
  tower(b);
  b.pickup(1.5, 1.5, 3.2, 60);
  b.zone(0, 0, 4, 3.6); b.zones.unshift(b.zones.pop()!);
  return b.done('dyeyard', 'Dye Yard', 'Open yard at midday. Vats of colour, hung cloth you can run through and rooftops either side.', false, [-27, -20, 27, 20], 11, {
    sun: { dir: [0.35, 0.8, 0.48], color: [5.4, 4.6, 3.4], soft: 0.02 }, skyTop: [0.1, 0.36, 1.0], skyHorizon: [0.62, 0.86, 1.12], ground: [0.4, 0.36, 0.3],
    fog: 0xb9d3e6, fogDensity: 0.0016, exposure: 0.5, bloom: 0.07, sky: 'day', sound: 'town', density: 7,
  });
}

/** Round stone vat, brim-full of dye. Too tall to hop onto, low enough to shoot over. */
function vat(b: Builder, x: number, z: number, r: number, tint: number): void {
  b.cyl('trim', x, 0, z, r, 1.35, { hidden: true });
  b.lathe('plaster', x, 0, z, [[r, 0], [r - 0.02, 1.14]], { seg: 26, tint: LIME });
  b.lathe('trim', x, 0, z, [[r + 0.05, 0], [r + 0.03, 0.14], [r - 0.01, 0.16]], { seg: 26 }).lathe('trim', x, 1.14, z, [[r - 0.02, 0], [r + 0.05, 0.03], [r + 0.05, 0.19], [r - 0.18, 0.21], [r - 0.18, 0.06]], { seg: 26 });
  b.tube('dye', [x, 1.27, z], [0, 1, 0], 0.01, r - 0.17, r - 0.17, { seg: 26, caps: 2, tint });
  // glazed band under the brim in the colour of what is inside
  b.lathe('tilework', x, 0, z, [[r + 0.008, 0.86], [r + 0.004, 1.14]], { seg: 26, tint });
}
/** Hung cloth in real folds. Bodies and bullets pass; sight and sunlight do not. */
function cloth(b: Builder, x0: number, x1: number, z0: number, z1: number, tint: number, y0 = 0.35, y1 = 2.5, o: { posts?: boolean; sight?: boolean } = {}): void {
  b.span('clip', x0 - 0.02, x1 + 0.02, y0, y1, z0 - 0.02, z1 + 0.02, { hidden: true, blocks: o.sight === false ? LIGHT : SIGHT | LIGHT });
  const alongX = x1 - x0 > z1 - z0, len = alongX ? x1 - x0 : z1 - z0, n = Math.max(4, Math.round(len / 0.24)), off = (i: number) => (i % 2 ? 0.045 : -0.045) * (1 + 0.5 * Math.sin(i * 1.7));
  // faces are turned toward the sun, so light seems to glow through from behind
  const pt = (i: number): [number, number] => { const s = (len * i) / n; return alongX ? [x0 + s, z0 + off(i)] : [x0 + off(i), z1 - s]; };
  for (let i = 0; i < n; i++) { let p = pt(i), q = pt(i + 1); if (flip) [p, q] = [q, p]; b.quad('cloth', [p[0], y0, p[1]], [q[0] - p[0], 0, q[1] - p[1]], [0, y1 - y0, 0], { both: true, tint, lm: 0.7 }); }
  if (o.posts === false) return;
  const ends: [number, number][] = alongX ? [[x0 - 0.1, z0], [x1 + 0.1, z0]] : [[x0, z0 - 0.1], [x0, z1 + 0.1]];
  for (const [x, z] of ends) b.tube('wood', [x, 0, z], [0, 1, 0], y1 + 0.18, 0.045, 0.04, { seg: 7, lm: 0.5, tint: WOOD });
  b.tube('wood', [ends[0][0], y1 + 0.02, ends[0][1]], alongX ? [1, 0, 0] : [0, 0, 1], len + 0.2, 0.028, 0.028, { seg: 6, lm: 0.5, tint: WOOD });
}
/** Straight wall with openings: [from, to, 1 for a window or 0 for a door]. `out` is the side that faces the open air. */
function wall(b: Builder, along: 'x' | 'z', a0: number, a1: number, s0: number, s1: number, h: number, holes: number[][], dado = true): void {
  const span = (m: string, p: number, q: number, y0: number, y1: number, grow: number, o = {}) => { along === 'x' ? b.span(m, p, q, y0, y1, a0 - grow, a1 + grow, o) : b.span(m, a0 - grow, a1 + grow, y0, y1, p, q, o); };
  const put = (p: number, q: number, y0: number, y1: number) => { if (q - p < 0.01) return; span('plaster', p, q, y0, y1, 0, { tint: LIME }); if (dado && y0 === 0) span('plaster', p - 0.012, q + 0.012, 0, Math.min(y1, 0.78), 0.012, { ghost: true, tint: own, skip: '-y', edge: true }); };
  let at = s0;
  for (const [p, q, win] of holes) {
    put(at, p, 0, h); put(p, q, 2.4, h); if (win) put(p, q, 0, 1); at = q;
    const y = win ? 1 : 0, g = { ghost: true, tint: win ? own : WOOD, edge: true };
    for (const k of [p, q]) span('wood', k - 0.06, k + 0.06, y, 2.4, 0.05, g);
    span('wood', p - 0.1, q + 0.1, 2.34, 2.48, 0.06, g);
    if (win) span('trim', p - 0.1, q + 0.1, 0.94, 1.03, 0.1, { ghost: true, edge: true });
    else span('tilework', p - 0.28, q + 0.28, 2.5, 2.74, 0.02, { ghost: true, tint: own });
  }
  put(at, s1, 0, h);
}
function rail(b: Builder, p: number, q: number, at: number, y: number, along: 'x' | 'z'): void {
  const ax: V3 = along === 'x' ? [1, 0, 0] : [0, 0, 1], pos = (s: number, h: number): V3 => (along === 'x' ? [s, y + h, at] : [at, y + h, s]), n = Math.max(1, Math.round((q - p) / 1.2));
  if (along === 'x') b.span('wood', p, q, y, y + 1, at - 0.04, at + 0.04, { hidden: true, blocks: MOVE }); else b.span('wood', at - 0.04, at + 0.04, y, y + 1, p, q, { hidden: true, blocks: MOVE });
  for (const h of [0.5, 0.97]) b.tube('wood', pos(p, h), ax, q - p, 0.035, 0.035, { seg: 6, lm: 0.5, tint: WOOD });
  for (let i = 0; i <= n; i++) b.tube('wood', pos(p + ((q - p) * i) / n, 0), [0, 1, 0], 1, 0.04, 0.04, { seg: 6, lm: 0.5, tint: WOOD });
}
/** Solid block made to look like a stack of folded cloth. */
function bales(b: Builder, x0: number, x1: number, h: number, z0: number, z1: number, tints: number[]): void {
  b.span('wood', x0, x1, 0, h, z0, z1, { hidden: true });
  b.span('wood', x0, x1, 0, 0.12, z0, z1, { ghost: true, edge: true, tint: WOOD, skip: '-y' });
  const n = Math.round((h - 0.12) / 0.3), s = (h - 0.12) / n, L = Math.max(1, Math.round((x1 - x0) / 0.9)), D = Math.max(1, Math.round((z1 - z0) / 0.9));
  for (let i = 0; i < L; i++) for (let j = 0; j < D; j++) for (let k = 0; k < n; k++) {
    const w = (x1 - x0) / L, d = (z1 - z0) / D, q = ((i * 5 + j * 3 + k * 7) % 5) * 0.012;
    b.span('bale', x0 + i * w + 0.012 + q, x0 + (i + 1) * w - 0.012, 0.12 + k * s, 0.12 + (k + 1) * s - 0.012, z0 + j * d + 0.012, z0 + (j + 1) * d - 0.012 - q, { ghost: true, tint: tints[(i * 2 + j + k * 3) % tints.length], edge: true, lm: 0.8 });
  }
}
/** Work table with a solid front and things on top that stay under the height you can shoot over. */
function bench(b: Builder, x0: number, x1: number, h: number, z0: number, z1: number, heaps: number[]): void {
  b.span('wood', x0, x1, 0, h, z0, z1, { hidden: true });
  b.span('plaster', x0 + 0.05, x1 - 0.05, 0, h - 0.08, z0 + 0.05, z1 - 0.05, { ghost: true, tint: CREAM, skip: '-y' }).span('wood', x0, x1, h - 0.08, h, z0, z1, { ghost: true, edge: true, tint: WOOD });
  const alongX = x1 - x0 > z1 - z0, len = alongX ? x1 - x0 : z1 - z0;
  heaps.forEach((t, i) => { const s = (len * (i + 0.5)) / heaps.length; heap(b, alongX ? x0 + s : (x0 + x1) / 2, h, alongX ? (z0 + z1) / 2 : z0 + s, 0.2, t); });
}
/** Bowl of loose pigment. */
function heap(b: Builder, x: number, y: number, z: number, r: number, tint: number): void {
  b.lathe('terracotta', x, y, z, [[r * 0.6, 0], [r, r * 0.5], [r * 0.92, r * 0.52]], { seg: 12, lm: 0.6 }).lathe('pigment', x, y + r * 0.42, z, [[r * 0.93, 0], [r * 0.55, r * 0.5], [r * 0.18, r * 0.85], [0.005, r * 0.9]], { seg: 12, tint, lm: 0.6 });
}
function jar(b: Builder, x: number, y: number, z: number, s: number, tint: number): void {
  b.lathe('terracotta', x, y, z, [[0.09 * s, 0], [0.17 * s, 0.16 * s], [0.15 * s, 0.32 * s], [0.08 * s, 0.4 * s], [0.1 * s, 0.45 * s]], { seg: 10, lm: 0.5 }).tube('pigment', [x, y + 0.43 * s, z], [0, 1, 0], 0.01, 0.09 * s, 0.09 * s, { seg: 10, caps: 2, tint, lm: 0.4 });
}
function pot(b: Builder, x: number, z: number, y: number, r: number): void {
  b.cyl('terracotta', x, y, z, r, r * 1.5, { hidden: true }).lathe('terracotta', x, y, z, [[r * 0.65, 0], [r * 0.95, r * 1.2], [r * 1.04, r * 1.5], [r * 0.9, r * 1.5], [r * 0.88, r * 1.3]], { seg: 14, lm: 0.7 }).tube('soil', [x, y + r * 1.3, z], [0, 1, 0], 0.01, r * 0.9, r * 0.9, { seg: 12, caps: 2, lm: 0.4 }).extra('shrub', x, y + r * 1.3, z, x + z, 1);
}

/** Ground between the workshops: vats, a rinsing channel and a stack of finished cloth in each outer lane. */
function middle(b: Builder): void {
  const C = flip ? [SAFFRON, LEAF, WHITE, TURQ] : [INDIGO, TURQ, PLUM, SKY];
  vat(b, -5.2, 5.2, 1.15, C[0]); vat(b, -5.4, -7, 1.15, C[1]); vat(b, -3.1, -8.6, 0.95, C[2]); vat(b, -5.2, 11.6, 1.15, C[3]);
  bales(b, -1.7, 1.7, 2.3, -10.9, -9.7, [INDIGO, SAFFRON, WHITE, TURQ, SKY, LEAF]);
  // shallow channel that carries the rinse water off, flush with the floor
  b.quad('dye', [-7.6, 0.014, 3.05], [5.4, 0, 0], [0, 0, -0.42], { tint: C[0] });
  for (const z of [2.56, 3.12]) b.span('trim', -7.6, -2.2, 0, 0.035, z - 0.07, z + 0.07, { ghost: true, edge: true, skip: '-y' });
  b.quad('dye', [-3.95, 0.013, -3.2], [0.36, 0, 0], [0, 0, -4.6], { tint: C[1] });
  for (const x of [-4.02, -3.52]) b.span('trim', x - 0.06, x + 0.06, 0, 0.035, -7.7, -3.2, { ghost: true, edge: true, skip: '-y' });
  // bridge from this roof to the tower deck
  b.span('wood', -8, -2.4, 2.95, 3.2, -2, -0.4, { edge: true, tint: WOOD });
  for (const z of [-1.85, -0.55]) b.span('wood', -8, -2.4, 2.72, 2.95, z - 0.09, z + 0.09, { ghost: true, tint: WOOD, lm: 0.6 });
  rail(b, -8, -2.4, -2, 3.2, 'x'); rail(b, -8, -2.4, -0.4, 3.2, 'x');
  rail(b, -2.4, 2.4, -2.35, 3.2, 'x'); rail(b, -0.4, 2.4, -2.35, 3.2, 'z');
}
/** The landmark: an open timber drying tower with long cloths, standing over the largest vat. */
function tower(b: Builder): void {
  own = TURQ; flip = false;
  b.span('wood', -2.4, 2.4, 2.95, 3.2, -2.4, 2.4, { edge: true, tint: WOOD });
  vat(b, 0, 0, 1.6, TURQ);
  for (const x of [-2.2, 2.2]) for (const z of [-2.2, 2.2]) {
    b.span('wood', x - 0.2, x + 0.2, 0, 3, z - 0.2, z + 0.2, { edge: true, tint: WOOD }).span('trim', x - 0.3, x + 0.3, 0, 0.22, z - 0.3, z + 0.3, { ghost: true, edge: true });
    b.span('wood', x - 0.13, x + 0.13, 3.2, 9.4, z - 0.13, z + 0.13, { edge: true, tint: WOOD, ghost: true });
    for (const s of [0, 1]) b.tube('wood', [x, 2.0, z], s ? [-Math.sign(x) * 0.707, 0.707, 0] : [0, 0.707, -Math.sign(z) * 0.707], 1.3, 0.07, 0.07, { seg: 6, lm: 0.5, tint: WOOD });
  }
  for (const y of [6.1, 9.2]) for (const s of [-2.2, 2.2]) b.span('wood', -2.6, 2.6, y, y + 0.18, s - 0.09, s + 0.09, { ghost: true, edge: true, tint: WOOD }).span('wood', s - 0.09, s + 0.09, y, y + 0.18, -2.6, 2.6, { ghost: true, edge: true, tint: WOOD });
  const T = [INDIGO, SAFFRON, WHITE, TURQ, PLUM]; for (let i = 0; i < 5; i++) { const z = -1.8 + i * 0.9; b.tube('wood', [-2.2, 9.24, z], [1, 0, 0], 4.4, 0.04, 0.04, { seg: 6, lm: 0.4, tint: WOOD }); cloth(b, -1.7 + (i % 2) * 0.5, 1.2 + (i % 2) * 0.5, z, z, T[i], 5.7 + ((i * 2) % 3) * 0.25, 9.2, { posts: false, sight: false }); }
  // low hipped roof
for (const k of [-1, 1]) { const e = k * 3.1; b.quad('tiles', k > 0 ? [-3.1, 9.36, e] : [3.1, 9.36, e], [k * 6.2, 0, 0], [0, 1.5, -e], { both: true, lm: 0.7 }); for (const x of [-2.6, -0.9, 0.9, 2.6]) b.tube('wood', [x, 9.3, e], [0, 0.4356, -k * 0.9], 3.44, 0.06, 0.06, { seg: 6, tint: WOOD, lm: 0.4 }); }
  b.tube('wood', [-3.1, 10.84, 0], [1, 0, 0], 6.2, 0.09, 0.09, { seg: 8, tint: WOOD, lm: 0.5, caps: 3 });
  // winch: the one piece of cover on the deck
  b.box('wood', 0, 3.2, 0, 1, 1.2, 1, { hidden: true });
  b.box('wood', 0, 3.2, 0, 1, 0.5, 1, { ghost: true, edge: true, tint: WOOD });
  for (const s of [-1, 1]) b.box('wood', s * 0.42, 3.7, 0, 0.14, 0.7, 0.9, { ghost: true, edge: true, tint: WOOD });
  b.tube('cloth', [-0.35, 4.05, 0], [1, 0, 0], 0.7, 0.34, 0.34, { seg: 16, tint: SAFFRON });
}
/** Two rooms below with windows and doors on every side, a roof you can fight from above. */
function workshop(b: Builder): void {
  const x0 = -15.5, x1 = -8, z0 = -10.5, z1 = 2, t = 0.3, h = 2.95, mix = flip ? [SAFFRON, LEAF, WHITE] : [INDIGO, SKY, WHITE];
  wall(b, 'z', x1 - t, x1, z0, z1, h, [[-9.7, -7.9, 1], [-7.2, -5.6, 0], [-3.6, -0.6, 1]]);
  wall(b, 'x', z1 - t, z1, x0, x1, h, [[-13.6, -12, 0], [-11, -9, 1]]);
  wall(b, 'x', z0, z0 + t, x0, x1, h, [[-14.7, -13.1, 0]]);
  wall(b, 'z', x0, x0 + t, z0, z1, h, [[-9, -7.4, 0]]);
  wall(b, 'x', -5.3, -5.05, x0 + t, x1 - t, h, [[-12.2, -10.4, 0]]);
  b.quad('floortile', [x0 + t, 0.012, z1 - t], [x1 - x0 - 2 * t, 0, 0], [0, 0, z0 - z1 + 2 * t], { tint: flip ? 0xe6cf9a : 0xbcc9d6 });
  bench(b, -10.6, -8.9, 1.05, -10, -9.1, mix.concat(TURQ)); bench(b, -11, -9.6, 1.05, -2.7, -1.4, [mix[0], mix[1]]);
  // shelves of jars and rolls against the walls, out of the way
  for (const y of [1.3, 1.85]) { b.span('wood', -12.9, -11.4, y, y + 0.05, -10.2, -9.96, { ghost: true, edge: true, tint: WOOD }); for (let i = 0; i < 5; i++) jar(b, -12.72 + i * 0.29, y + 0.05, -10.07, 0.7, [INDIGO, SAFFRON, TURQ, LEAF, PLUM][(i + (y > 1.5 ? 2 : 0)) % 5]); }
  for (let i = 0; i < 6; i++) b.tube('cloth', [-15.12 + (i % 3) * 0.24, 0, -5.52 - Math.floor(i / 3) * 0.24], [0, 1, 0], 1.5 + (i % 2) * 0.2, 0.1, 0.1, { seg: 9, caps: 2, tint: [INDIGO, WHITE, SAFFRON, TURQ, LEAF, SKY][i], lm: 0.5 });
  for (let z = z0 + 1; z < z1 - 0.3; z += 1.3) b.span('wood', x0 + (z > -4.7 && z < -0.2 ? 1.95 : t), x1 - t, 2.78, 2.95, z - 0.08, z + 0.08, { ghost: true, lm: 0.5, tint: WOOD });
  for (const z of [-7.7, -2.4]) { b.lamp(-10.2, 2.55, z, NOON, 10, 0.25).lathe('lanternglow', -10.2, 2.4, z, [[0.09, 0], [0.13, 0.22]], { seg: 8, lm: 0.3 }).tube('iron', [-10.2, 2.62, z], [0, 1, 0], 0.3, 0.015, 0.015, { seg: 5, lm: 0.3 }); }
  // roof with a stair well at the west side
  const top = { tint: CREAM };
  b.span('plaster', x0 + 1.9, x1, h, h + 0.25, z0, z1, top).span('plaster', x0, x0 + 1.9, h, h + 0.25, z0, -4.7, top).span('plaster', x0, x0 + 1.9, h, h + 0.25, -0.2, z1, top);
  b.stairs('trim', x0 + t + 0.8, 0, -2.45, 4.5, 3.2, 1.6, { yaw: -H });
  // parapets, open at the bridge and at the outside stair
  const para = (a: number, c: number, p: number, q: number) => { b.span('plaster', a, c, 3.2, 4.2, p, q, { tint: LIME }).span('tilework', a - 0.03, c + 0.03, 4.12, 4.215, p - 0.03, q + 0.03, { ghost: true, tint: own, edge: true }); };
  for (const [a, c] of [[z0, -2], [-0.4, z1]]) para(x1 - 0.22, x1 - 0.02, a, c);
  para(x0, x1, z1 - 0.22, z1 - 0.02); para(x0 + 0.02, x0 + 0.22, z0, z1); para(-12.5, x1, z0 + 0.02, z0 + 0.22); para(x0, -13.9, z0 + 0.02, z0 + 0.22);
  b.span('plaster', x0 + 0.02, x0 + t, h, 4.2, -4.7, -0.2, { tint: LIME }); // no ledge above the stairs
  rail(b, -4.7, -0.2, x0 + 1.9, 3.2, 'z'); rail(b, x0 + t, x0 + 1.9, -4.7, 3.2, 'x');
  bales(b, -11.6, -10, 1.1, -6.4, -5, mix); lift(b, 3.2);
  // terracotta paving, a rug and a shade cloth up here
  b.quad('floortile', [x0 + 2, 3.212, z1 - 0.25], [x1 - x0 - 2.25, 0, 0], [0, 0, z0 - z1 + 0.5], { tint: 0xd59a6e });
  b.span('cloth', -12.6, -10.2, 3.2, 3.225, -3.9, -0.7, { ghost: true, tint: own }).span('cloth', -12.35, -10.45, 3.22, 3.232, -3.6, -1, { ghost: true, tint: WHITE });
  // shallow trays of pigment drying in the sun
  for (let i = 0; i < 3; i++) { const z = -9.4 + i * 1.05; b.span('wood', -11.9, -10.3, 3.2, 3.26, z - 0.42, z + 0.42, { ghost: true, edge: true, tint: WOOD }).span('pigment', -11.82, -10.38, 3.26, 3.28, z - 0.35, z + 0.35, { ghost: true, tint: [mix[0], TURQ, mix[1]][i] }); }
  // outside stair up from the lane, with a landing over the door
  b.stairs('trim', -10.35, 0, -11.3, 4.3, 3.2, 1.5, { yaw: PI });
  b.span('trim', -14.9, -12.5, 2.95, 3.2, -12.05, z0, { edge: true }); b.span('trim', -14.9, -14.7, 0, 2.95, -12.05, -11.85);
  rail(b, -14.9, -12.5, -12.05, 3.2, 'x'); rail(b, -12.05, z0, -14.9, 3.2, 'z');
  // awning over the windows that face the vats
  b.quad('awning', flip ? [x1 + 1.1, 2.62, -0.3] : [x1 + 1.1, 2.62, -0.3], [0, 0, -3.6], [-1.12, 0.3, 0], { both: true, tint: own });
}
/** The last bale stack was built at floor level: raise its pieces onto the roof. */
function lift(b: Builder, y: number): void {
  for (let i = b.solids.length - 1, first = true; first; i--) { b.solids[i].y0 += y; b.solids[i].y1 += y; first = false; }
  for (let i = b.prims.length - 1; i >= 0; i--) { const p = b.prims[i]; if (p.k !== 'box' || (p.mat !== 'bale' && !(p.mat === 'wood' && p.sy < 0.121 && p.y === 0))) break; p.y += y; if (p.mat === 'wood') break; }
}
/** Small pigment store in the far corner of the drying yard. */
function store(b: Builder): void {
  const x0 = -14.5, x1 = -8.4, z0 = 9.4, t = 0.3, h = 3;
  wall(b, 'x', z0, z0 + t, x0, x1, h, [[-13.6, -11.8, 1], [-10.7, -9.1, 0]]);
  wall(b, 'z', x0, x0 + t, z0, 14, h, [[10.6, 12.2, 0]]);
  wall(b, 'z', x1 - t, x1, z0, 14, h, [[10.6, 12.2, 0]]);
  b.span('plaster', x0, x1, h, h + 0.2, z0, 14, { tint: CREAM }).span('tilework', x0 - 0.06, x1 + 0.06, h + 0.1, h + 0.22, z0 - 0.06, z0 + 0.06, { ghost: true, tint: own });
  bench(b, -12, -10.4, 1.05, 12.2, 13.1, [SAFFRON, INDIGO, LEAF, TURQ]);
  b.quad('floortile', [x0 + t, 0.012, 14], [x1 - x0 - 2 * t, 0, 0], [0, 0, z0 + t - 14], { tint: flip ? 0xe6cf9a : 0xbcc9d6 });
  for (const y of [1.2, 1.7, 2.2]) { b.span('wood', -13.9, -9.1, y, y + 0.05, 13.74, 14, { ghost: true, edge: true, tint: WOOD }); for (let i = 0; i < 14; i++) if ((i * 5 + Math.round(y * 10)) % 7) jar(b, -13.7 + i * 0.34, y + 0.05, 13.87, 0.75 + ((i * 3) % 4) * 0.06, [INDIGO, SAFFRON, TURQ, LEAF, PLUM, WHITE, SKY][(i + Math.round(y * 4)) % 7]); }
  for (let x = x0 + 0.9; x < x1 - 0.3; x += 1.1) b.span('wood', x - 0.07, x + 0.07, 2.84, 3, z0 + t, 14, { ghost: true, lm: 0.5, tint: WOOD });
  b.lamp(-11.4, 2.6, 11.6, NOON, 9, 0.25).lathe('lanternglow', -11.4, 2.45, 11.6, [[0.09, 0], [0.13, 0.22]], { seg: 8, lm: 0.3 });
}
/** Lines of drying cloth between the workshop and the store, and what stands about on the home side. */
function yard(b: Builder): void {
  const C = flip ? [SAFFRON, WHITE, LEAF, SAFFRON] : [INDIGO, WHITE, SKY, TURQ];
  cloth(b, -14.2, -14.2, 3, 6, C[0]); cloth(b, -11.6, -11.6, 4.6, 8.2, C[1]); cloth(b, -9, -9, 2.9, 5.2, C[2]); cloth(b, -13.4, -10, 7, 7, C[3]);
  bales(b, -16.9, -15.7, 1.2, 7.4, 9.2, [C[0], C[1], TURQ]); bench(b, -8.9, -7.9, 1.2, 6.6, 8.2, [C[0], C[2]]);
  b.span('plaster', -16.3, -16, 0, 4.6, -12.6, -10.5, { tint: LIME }).span('plaster', -16.31, -15.99, 0, 0.78, -12.61, -10.5, { ghost: true, tint: own, skip: '-y' }).span('trim', -16.36, -15.94, 4.5, 4.62, -12.66, -10.5, { ghost: true, edge: true });
  b.box('wood', -17.6, 0, -5.2, 1.2, 1.2, 1.6, { edge: true, tint: WOOD }); b.box('wood', -20.4, 0, 9.2, 1.2, 1.2, 1.6, { edge: true, tint: WOOD }); bales(b, -18, -16.8, 1.2, 3, 4.4, [C[2], C[1], C[0]]);
  heap(b, -17.6, 1.2, -5.5, 0.26, C[0]); heap(b, -17.6, 1.2, -4.85, 0.24, TURQ); heap(b, -20.4, 1.2, 9, 0.28, SAFFRON);
}
/** Neighbouring houses close the yard in. They are the outer walls. */
function town(b: Builder, side: number): void {
  const T = side ? [CREAM, LIME, SAND, LIME, CREAM] : [LIME, SAND, LIME, CREAM, SAND], hs = side ? [6.6, 8.6, 6.2, 7.8, 6.8] : [7.4, 6.2, 9, 6.6, 8], xs = [-21.6, -13, -4.4, 4.2, 12.6, 21.6], shut = [TURQ, own, LEAF, INDIGO, own];
  for (let i = 0; i < 5; i++) front(b, xs[i], xs[i + 1], hs[i], -14.7, T[i], shut[i], i);
  const zs = [-14.7, -5.2, 4.6, 14.7]; for (let i = 0; i < 3; i++) {
    const h = [6.4, 8.2, 7][i], z0 = zs[i], z1 = zs[i + 1]; b.span('plaster', -24, -21, 0, h, z0, z1, { tint: T[i + 1] }).span('trim', -24.02, -20.9, h - 0.2, h + 0.02, z0 - 0.02, z1 + 0.02, { ghost: true, edge: true, lm: 0.6 }).span('plaster', -21, -20.985, 0, 0.9, z0, z1, { ghost: true, tint: own });
    for (let k = 0; k < 3; k++) opening(b, -21, 3.4, z0 + (z1 - z0) * (k + 0.5) / 3, H, shut[(i + k) % 5]);
  }
  arcade(b, -21, -9.9); arcade(b, -21, 0.3);
  // doors, striped awnings and drying lines on the long walls, all flat against them or overhead
  for (const [x, k] of [[-17.6, 0], [-6.2, 1], [6.6, 2], [17.4, 0]]) {
    b.span('tilework', x - 1, x + 1, 0, 2.75, -14, -13.97, { ghost: true, tint: [own, TURQ, INDIGO][k] }).span('door', x - 0.7, x + 0.7, 0, 2.35, -14, -13.94, { ghost: true, tint: [0x35507a, 0x8a5a24, 0x2f6d68][k], edge: true });
    b.quad('awning', [x - 1.4, 2.95, -12.95], [2.8, 0, 0], [0, 0.35, -1.04], { both: true, tint: [own, TURQ, SAFFRON][k] });
    for (const q of [-1.35, 1.35]) b.tube('iron', [x + q, 2.5, -13.98], [0, 0.4, 0.916], 1.12, 0.016, 0.016, { seg: 5, lm: 0.4 });
  }
  for (const [x, t] of [[-11.2, SKY], [1.6, SAFFRON]]) cloth(b, x - 1.1, x + 1.1, -13.86, -13.86, t, 1.5, 3.2, { posts: false, sight: false });
  for (const [x, z, k] of [[-20.6, -1.6, 1], [-20.55, -1.05, 0.8], [-13.6, 8.95, 1], [-15.9, 2.4, 0.9], [-7.6, 9.9, 1], [8.6, -13.6, 1], [9.2, -13.65, 0.8]]) { b.cyl('terracotta', x, 0, z, 0.27 * k, 0.8 * k, { hidden: true }); jar(b, x, 0, z, 1.75 * k, [own, SAFFRON, TURQ][Math.round(k * 10) % 3]); }
  b.extra('palm', -23, 6.4, -9, 0.4, 1).extra('palm', 9, 6.2, -17, 1.1, 1.15);
  pot(b, -20.5, -6.1, 0, 0.36); pot(b, -20.5, 3.2, 0, 0.36);
}
function front(b: Builder, x0: number, x1: number, h: number, z: number, tint: number, shut: number, i: number): void {
  b.span('plaster', x0, x1, 0, h, z - 3, -14, { tint }).span('trim', x0 - 0.02, x1 + 0.02, h - 0.2, h + 0.02, z - 3.02, -13.88, { ghost: true, edge: true, lm: 0.6 });
  b.span('plaster', x0, x1, 0, 0.9, -14, -13.985, { ghost: true, tint: i % 2 ? own : TURQ });
  const n = 3; for (let k = 0; k < n; k++) { opening(b, x0 + (x1 - x0) * (k + 0.5) / n, 3.5, -14, 0, shut); if (h > 7.6 && k !== 1) opening(b, x0 + (x1 - x0) * (k + 0.5) / n, 6, -14, 0, shut, 0.9); }
}
/** Shuttered window on an outer wall. */
function opening(b: Builder, x: number, y: number, z: number, yaw: number, shut: number, h = 1.35): void {
  const c = Math.cos(yaw), s = Math.sin(yaw), put = (m: string, a: number, dy: number, out: number, sx: number, sy: number, sz: number, tint?: number) => { b.box(m, x + a * c + out * s, y + dy, z - a * s + out * c, sx, sy, sz, { ghost: true, yaw, tint, lm: 0.7, edge: sy > 0.3 }); };
  put('windowglass', 0, 0, 0.01, 0.9, h, 0.03); put('trim', 0, h, 0.05, 1.2, 0.14, 0.14); put('trim', 0, -0.12, 0.08, 1.24, 0.12, 0.22);
  for (const k of [-1, 1]) put('shutter', k * 0.7, 0, 0.05, 0.46, h, 0.05, shut); put('wood', 0, 0, 0.035, 0.05, h, 0.03, WOOD);
}
/** Closed doorway in the home wall, framed with glazed tile. */
function arcade(b: Builder, x: number, z: number): void {
  b.span('tilework', x, x + 0.03, 0, 3, z - 1.05, z + 1.05, { ghost: true, tint: own }).span('door', x, x + 0.06, 0, 2.5, z - 0.75, z + 0.75, { ghost: true, tint: own === SAFFRON ? 0x8a5a24 : 0x35507a, edge: true });
}
