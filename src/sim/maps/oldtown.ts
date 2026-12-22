import { ALL, Builder, LIGHT, MOVE } from './builder.ts';
import type { MapDef, V3 } from './types.ts';

const LAMP: V3 = [1, 0.66, 0.34];
const PINK = 0xd99a7c, OCHRE = 0xe0b26a, CREAM = 0xeadcc0, ROSE = 0xc97f68, SAND = 0xd9c39a, BRICKY = 0xb9694e;
const GREEN = 0x4f7a63, BLUE = 0x4a6f8c, WINE = 0x7c3034, TEAL = 0x3f7f7f;

/** Local-to-world helper: along runs right along a wall, out points away from it. */
function at(x: number, z: number, yaw: number, along: number, out: number): [number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x + along * c + out * s, z - along * s + out * c];
}
function windowAt(b: Builder, x: number, y: number, z: number, yaw: number, shut: number, o: { w?: number; h?: number; lit?: boolean; balcony?: boolean; open?: number } = {}): void {
  const w = o.w ?? 0.95, h = o.h ?? 1.45, g = { ghost: true, yaw, lm: 0.8 };
  const put = (m: string, a: number, dy: number, out: number, sx: number, sy: number, sz: number, tint?: number) => { const [px, pz] = at(x, z, yaw, a, out); b.box(m, px, y + dy, pz, sx, sy, sz, { ...g, tint, edge: sy > 0.3 }); };
  put(o.lit ? 'litglass' : 'windowglass', 0, 0, 0.01, w, h, 0.03);
  put('trim', 0, h, 0.05, w + 0.3, 0.13, 0.12); put('trim', 0, -0.12, 0.08, w + 0.34, 0.11, 0.2);
  for (const s of [-1, 1]) {
    put('trim', s * (w / 2 + 0.06), 0, 0.04, 0.12, h, 0.09);
    put('shutter', s * (w / 2 + 0.12 + w / 4 + 0.02), 0.02, 0.06, w / 2, h - 0.04, 0.05, shut);
  }
  put('wood', 0, 0, 0.035, 0.05, h, 0.03); put('wood', 0, h * 0.55, 0.035, w, 0.05, 0.03);
  if (o.balcony) {
    put('trim', 0, -0.28, 0.4, w + 1, 0.16, 0.8);
    for (let i = -5; i <= 5; i++) { const [px, pz] = at(x, z, yaw, (i / 5) * (w / 2 + 0.44), 0.74); b.tube('iron', [px, y - 0.12, pz], [0, 1, 0], 0.85, 0.014, 0.014, { seg: 5, lm: 0.4 }); }
    put('iron', 0, 0.72, 0.74, w + 0.95, 0.04, 0.05);
    const [fx, fz] = at(x, z, yaw, w * 0.35, 0.62); b.extra('flowers', fx, y - 0.1, fz, yaw, 0.8);
  }
}
function doorAt(b: Builder, x: number, y: number, z: number, yaw: number, tint: number): void {
  const g = { ghost: true, yaw };
  const put = (m: string, a: number, dy: number, out: number, sx: number, sy: number, sz: number, t?: number) => { const [px, pz] = at(x, z, yaw, a, out); b.box(m, px, y + dy, pz, sx, sy, sz, { ...g, tint: t, edge: true }); };
  put('door', 0, 0, 0.02, 1.15, 2.25, 0.05, tint);
  for (const s of [-1, 1]) put('trim', s * 0.68, 0, 0.05, 0.2, 2.3, 0.12);
  put('trim', 0, 2.27, 0.06, 1.62, 0.22, 0.16); put('trim', 0, 0, 0.16, 1.5, 0.1, 0.34);
}
interface HouseOpts { sides?: string; shut?: number; roof?: 'x' | 'z' | 'none'; y?: number; lit?: number; doors?: string; balcony?: string; base?: boolean; }
/** A solid building: walls, plinth, cornice, windows in rows and a tiled roof. */
function house(b: Builder, x0: number, x1: number, z0: number, z1: number, h: number, tint: number, o: HouseOpts = {}): void {
  const y = o.y ?? 0, sides = o.sides ?? 'nsew', shut = o.shut ?? GREEN, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0;
  b.span('plaster', x0, x1, y, h, z0, z1, { tint, lm: 0.85 });
  if (y === 0 && o.base !== false) b.span('stone', x0 - 0.05, x1 + 0.05, 0, 0.7, z0 - 0.05, z1 + 0.05, { ghost: true, skip: '-y', edge: true });
  b.span('trim', x0 - 0.18, x1 + 0.18, h - 0.22, h, z0 - 0.18, z1 + 0.18, { ghost: true, edge: true, lm: 0.7 });
  let k = 0;
  const row = (cxw: number, czw: number, yaw: number, len: number, side: string) => {
    const n = Math.max(1, Math.floor((len - 0.6) / 2.7));
    for (let f = y > 0 ? y + 0.9 : 1.15, fl = 0; f + 1.9 < h; f += 3, fl++) for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * (len / n), [wx, wz] = at(cxw, czw, yaw, a, 0);
      k++;
      if (fl === 0 && y === 0 && o.doors?.includes(side) && i === Math.floor(n / 2)) { doorAt(b, wx, 0, wz, yaw, shut); continue; }
      windowAt(b, wx, f, wz, yaw, shut, { lit: (k * 7 + Math.round(x0 * 3)) % 9 < (o.lit ?? 2), balcony: fl === 1 && !!o.balcony?.includes(side) && i % 2 === 0 });
    }
  };
  if (sides.includes('n')) row(cx, z0, Math.PI, sx, 'n');
  if (sides.includes('s')) row(cx, z1, 0, sx, 's');
  if (sides.includes('w')) row(x0, cz, -Math.PI / 2, sz, 'w');
  if (sides.includes('e')) row(x1, cz, Math.PI / 2, sz, 'e');
  const roof = o.roof ?? (sx > sz ? 'x' : 'z');
  if (roof !== 'none') gable(b, x0, x1, z0, z1, h, roof, tint);
}
function gable(b: Builder, x0: number, x1: number, z0: number, z1: number, h: number, dir: 'x' | 'z', tint: number): void {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0, half = (dir === 'x' ? sz : sx) / 2, rise = half * 0.48, o = 0.4, l = { lm: 0.5 };
  if (dir === 'x') {
    b.ramp('plaster', cx, h, cz - half / 2, half, rise, sx - 0.02, { yaw: -Math.PI / 2, tint, lm: 0.5, blocks: LIGHT }).ramp('plaster', cx, h, cz + half / 2, half, rise, sx - 0.02, { yaw: Math.PI / 2, tint, lm: 0.5, blocks: LIGHT });
    b.quad('tiles', [x0 - o, h + 0.12 - o * 0.48, z1 + o], [sx + 2 * o, 0, 0], [0, rise + o * 0.48, -half - o], { ...l, both: true });
    b.quad('tiles', [x1 + o, h + 0.12 - o * 0.48, z0 - o], [-sx - 2 * o, 0, 0], [0, rise + o * 0.48, half + o], { ...l, both: true });
    b.tube('tiles', [x0 - o, h + rise + 0.1, cz], [1, 0, 0], sx + 2 * o, 0.13, 0.13, { seg: 8, lm: 0.4 });
  } else {
    b.ramp('plaster', cx - half / 2, h, cz, half, rise, sz - 0.02, { tint, lm: 0.5, blocks: LIGHT }).ramp('plaster', cx + half / 2, h, cz, half, rise, sz - 0.02, { yaw: Math.PI, tint, lm: 0.5, blocks: LIGHT });
    b.quad('tiles', [x0 - o, h + 0.12 - o * 0.48, z0 - o], [0, 0, sz + 2 * o], [half + o, rise + o * 0.48, 0], { ...l, both: true });
    b.quad('tiles', [x1 + o, h + 0.12 - o * 0.48, z1 + o], [0, 0, -sz - 2 * o], [-half - o, rise + o * 0.48, 0], { ...l, both: true });
    b.tube('tiles', [cx, h + rise + 0.1, z0 - o], [0, 0, 1], sz + 2 * o, 0.13, 0.13, { seg: 8, lm: 0.4 });
  }
}
function balustrade(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number): void {
  const alongX = x1 - x0 > z1 - z0, len = alongX ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  b.span('trim', x0, x1, y, y + 1, z0, z1, { hidden: true, blocks: ALL & ~LIGHT });
  b.span('trim', x0, x1, y, y + 0.14, z0, z1, { ghost: true, edge: true }).span('trim', x0 - 0.03, x1 + 0.03, y + 0.86, y + 1, z0 - 0.03, z1 + 0.03, { ghost: true, edge: true });
  const n = Math.max(2, Math.round(len / 0.3));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, px = alongX ? x0 + len * t : cx, pz = alongX ? cz : z0 + len * t;
    b.lathe('trim', px, y + 0.14, pz, [[0.06, 0], [0.1, 0.22], [0.05, 0.5], [0.075, 0.72]], { seg: 8, lm: 0.35 });
  }
  b.span('trim', cx - 0.05, cx + 0.05, y, y + 0.9, cz - 0.05, cz + 0.05, { ghost: true, lm: 0.2 });
}
function stall(b: Builder, x: number, z: number, yaw: number, tint: number, goods: number): void {
  b.box('wood', x, 0, z, 2.6, 1.0, 1.1, { yaw, edge: true });
  for (const s of [-1, 1]) for (const t of [-1, 1]) { const [px, pz] = at(x, z, yaw, s * 1.32, t * 0.62); b.tube('wood', [px, 0, pz], [0, 1, 0], t > 0 ? 2.25 : 2.7, 0.045, 0.045, { seg: 6, lm: 0.5 }); }
  const p = (a: number, o: number): [number, number] => at(x, z, yaw, a, o);
  const [ax, az] = p(-1.5, 0.95), [bx, bz] = p(1.5, 0.95), [cx, cz] = p(-1.5, -0.75);
  b.quad('awning', [ax, 2.15, az], [bx - ax, 0, bz - az], [cx - ax, 0.6, cz - az], { both: true, tint });
  b.quad('awning', [ax, 1.93, az], [bx - ax, 0, bz - az], [0, 0.22, 0], { both: true, tint });
  for (let i = 0; i < 4; i++) { const [gx, gz] = p(-0.95 + i * 0.63, 0.05); b.box('basket', gx, 1.0, gz, 0.52, 0.16, 0.78, { ghost: true, yaw, edge: true }); b.extra('fruit', gx, 1.14, gz, yaw, 1, [goods + i]); }
}
function barrel(b: Builder, x: number, z: number, y = 0): void {
  b.cyl('barrel', x, y, z, 0.38, 1.0, { hidden: true });
  b.lathe('barrel', x, y, z, [[0.31, 0], [0.38, 0.3], [0.39, 0.5], [0.38, 0.7], [0.31, 1.0], [0.29, 1.0], [0.29, 0.95]], { seg: 14, lm: 0.8 });
  b.tube('barrel', [x, y + 0.94, z], [0, 1, 0], 0.01, 0.3, 0.3, { seg: 14, caps: 2, lm: 0.6 });
  for (const h of [0.18, 0.72]) b.tube('iron', [x, y + h, z], [0, 1, 0], 0.06, 0.375, 0.385, { seg: 14, lm: 0.4 });
}
function pot(b: Builder, x: number, z: number, r: number, kind: string, y = 0, s = 1): void {
  b.cyl('terracotta', x, y, z, r, r * 1.5, { hidden: true });
  b.lathe('terracotta', x, y, z, [[r * 0.65, 0], [r * 0.95, r * 1.2], [r * 1.04, r * 1.22], [r * 1.04, r * 1.5], [r * 0.9, r * 1.5], [r * 0.88, r * 1.3]], { seg: 14, lm: 0.7 });
  b.tube('soil', [x, y + r * 1.3, z], [0, 1, 0], 0.01, r * 0.9, r * 0.9, { seg: 12, caps: 2, lm: 0.4 });
  b.extra(kind, x, y + r * 1.3, z, x * 3.1 + z, s);
}
function cart(b: Builder, x: number, z: number, yaw: number): void {
  b.box('wood', x, 0.55, z, 2.4, 0.75, 1.2, { yaw, edge: true, blocks: ALL }).box('wood', x, 0, z, 2.3, 0.55, 1.1, { yaw, hidden: true });
  for (const s of [-1, 1]) {
    const [wx, wz] = at(x, z, yaw, 0.3, s * 0.68), dx = Math.sin(yaw) * s, dz = Math.cos(yaw) * s;
    b.tube('wood', [wx, 0.5, wz], [dx, 0, dz], 0.08, 0.5, 0.5, { seg: 18, caps: 3, lm: 0.7 }); b.tube('iron', [wx, 0.5, wz], [dx, 0, dz], 0.1, 0.09, 0.09, { seg: 8, caps: 2, lm: 0.5 });
    const [ax, az] = at(x, z, yaw, -1.2, s * 0.4); b.tube('wood', [ax, 0.75, az], [-Math.cos(yaw) * 0.97, -0.24, Math.sin(yaw) * 0.97], 1.3, 0.04, 0.035, { seg: 6, lm: 0.5 });
  }
  for (let i = 0; i < 3; i++) { const [gx, gz] = at(x, z, yaw, -0.7 + i * 0.7, 0); b.extra('hay', gx, 1.25, gz, yaw + i, 0.75); }
}
function wallLamp(b: Builder, x: number, y: number, z: number, yaw: number): void {
  const [ox, oz] = at(x, z, yaw, 0, 0.45);
  b.tube('iron', [x, y, z], [Math.sin(yaw), 0, Math.cos(yaw)], 0.45, 0.02, 0.02, { seg: 5, lm: 0.4 });
  b.lathe('iron', ox, y - 0.42, oz, [[0.03, 0], [0.09, 0.03]], { seg: 6, lm: 0.4 }).lathe('lanternglow', ox, y - 0.39, oz, [[0.08, 0], [0.12, 0.27]], { seg: 6, lm: 0.3 }).lathe('iron', ox, y - 0.12, oz, [[0.15, 0], [0.03, 0.12]], { seg: 6, lm: 0.4 });
  b.lamp(ox, y - 0.25, oz, LAMP, 7, 0.12);
}

/** Hill town at sunset: a square with a fountain, a bell tower, a colonnade with a gallery above, and back streets. */
export function oldTown(): MapDef {
  const b = new Builder();
  const P = Math.PI, H = P / 2;
  b.span('cobble', -31, 29.5, -1, 0, -25, 25, { skip: '-y' });
  b.quad('paving', [-11, 0.012, 9], [22, 0, 0], [0, 0, -18]);

  // ---- fountain ----
  b.cyl('trim', 0, 0, 0, 2.4, 0.62, { hidden: true });
  b.lathe('trim', 0, 0, 0, [[2.5, 0], [2.5, 0.12], [2.32, 0.2], [2.32, 0.46], [2.46, 0.52], [2.46, 0.62], [2.05, 0.62], [2.05, 0.15]], { seg: 28 });
  b.tube('water', [0, 0.44, 0], [0, 1, 0], 0.01, 2.06, 2.06, { seg: 28, caps: 2 });
  b.cyl('trim', 0, 0, 0, 0.5, 2.9, { hidden: true });
  b.lathe('trim', 0, 0.3, 0, [[0.62, 0], [0.5, 0.25], [0.3, 0.4], [0.26, 1.2], [0.4, 1.3], [1.15, 1.5], [1.2, 1.6], [1.05, 1.58], [0.3, 1.45], [0.2, 2.1], [0.3, 2.15], [0.55, 2.3], [0.5, 2.36], [0.12, 2.3], [0.1, 2.6], [0.16, 2.7], [0.02, 2.95]], { seg: 20 });
  b.extra('fountain', 0, 0.44, 0);

  // ---- bell tower with a passage underneath ----
  b.arch('stone', 0, 0, -9.75, 6, 4.4, 0.5, 2.7, 2.3).arch('stone', 0, 0, -15.25, 6, 4.4, 0.5, 2.7, 2.3, { yaw: P });
  for (const s of [-1, 1]) b.span('stone', s * 1.35, s * 3, 0, 4.4, -15, -10);
  b.span('stone', -1.35, 1.35, 3.5, 4.4, -15, -10);
  b.span('stone', -3, 3, 4.4, 14, -15.5, -9.5, { tint: 0xf0dcc0 });
  for (const y of [4.3, 9.2, 13.8]) b.span('trim', -3.2, 3.2, y, y + 0.35, -15.7, -9.3, { ghost: true, edge: true });
  windowAt(b, 0, 6.2, -9.5, 0, WINE, { w: 0.8, h: 1.6 }); windowAt(b, -3, 10.8, -12.5, -H, WINE, { w: 0.8, h: 1.4 }); windowAt(b, 3, 10.8, -12.5, H, WINE, { w: 0.8, h: 1.4 });
  b.tube('trim', [0, 11.4, -9.5], [0, 0, 1], 0.14, 1.15, 1.15, { seg: 24, caps: 2 }); b.tube('clock', [0, 11.4, -9.36], [0, 0, 1], 0.03, 1.0, 1.0, { seg: 24, caps: 2 });
  for (const [a, l, w] of [[0.9, 0.5, 0.09], [-1.1, 0.78, 0.06]] as const) b.tube('iron', [0, 11.4, -9.31], [Math.sin(a), Math.cos(a), 0], l, w / 2, w / 4, { seg: 5, lm: 0.4 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('stone', sx * 2.45, 14.15, -12.5 + sz * 2.45, 1, 3.4, 1, { edge: true, tint: 0xf0dcc0 });
  b.span('trim', -3.2, 3.2, 17.5, 17.9, -15.7, -9.3, { edge: true });
  b.lathe('tiles', 0, 17.9, -12.5, [[4.1, 0], [0.12, 3.4]], { seg: 4 }).ball('brass', [0, 21.5, -12.5], 0.22);
  b.lathe('brass', 0, 15.1, -12.5, [[0.85, 0], [0.8, 0.12], [0.55, 0.6], [0.45, 1.05], [0.2, 1.25], [0.02, 1.3]], { seg: 20 }).span('wood', -2, 2, 16.5, 16.75, -12.65, -12.35, { ghost: true });
  b.lamp(0, 3.1, -12.5, LAMP, 8, 0.2).ball('lanternglow', [0, 3.2, -12.5], 0.12);

  // ---- north side ----
  house(b, -9, -3, -15.5, -9.5, 7.6, PINK, { sides: 'nsw', shut: GREEN, doors: 'n', balcony: 's', roof: 'x' });
  house(b, -17, -11.5, -15.5, -3.2, 6.4, OCHRE, { sides: 'nesw', shut: BLUE, doors: 'n', roof: 'z' });
  // cafe, open inside
  const cw = 'plaster', T = { tint: CREAM };
  b.span(cw, 3, 3.3, 0, 3.4, -15.5, -9.5, T).span(cw, 10.7, 11, 0, 3.4, -15.5, -9.5, T);
  b.span(cw, 3.3, 4.2, 0, 3.4, -9.8, -9.5, T).span(cw, 4.2, 6.8, 0, 1.0, -9.8, -9.5, T).span(cw, 4.2, 6.8, 2.4, 3.4, -9.8, -9.5, T).span(cw, 6.8, 8, 0, 3.4, -9.8, -9.5, T).span(cw, 8, 9.7, 2.5, 3.4, -9.8, -9.5, T).span(cw, 9.7, 10.7, 0, 3.4, -9.8, -9.5, T);
  b.span(cw, 3.3, 4.4, 0, 3.4, -15.5, -15.2, T).span(cw, 4.4, 6.1, 2.5, 3.4, -15.5, -15.2, T).span(cw, 6.1, 7.6, 0, 3.4, -15.5, -15.2, T).span(cw, 7.6, 9.6, 0, 1.0, -15.5, -15.2, T).span(cw, 7.6, 9.6, 2.4, 3.4, -15.5, -15.2, T).span(cw, 9.6, 10.7, 0, 3.4, -15.5, -15.2, T);
  for (const [x0, x1, z] of [[4.2, 6.8, -9.65], [7.6, 9.6, -15.35]]) b.span('wood', x0 - 0.05, x1 + 0.05, 0.97, 1.05, z - 0.22, z + 0.22, { ghost: true, edge: true }).span('wood', x0 - 0.05, x1 + 0.05, 2.36, 2.46, z - 0.19, z + 0.19, { ghost: true, edge: true });
  for (const [x0, x1, z] of [[8, 9.7, -9.65], [4.4, 6.1, -15.35]]) { for (const x of [x0, x1]) b.span('wood', x - 0.07, x + 0.07, 0, 2.5, z - 0.2, z + 0.2, { ghost: true, edge: true }); b.span('wood', x0 - 0.07, x1 + 0.07, 2.43, 2.56, z - 0.2, z + 0.2, { ghost: true, edge: true }); }
  b.quad('floortile', [3.3, 0.014, -9.5], [7.4, 0, 0], [0, 0, -6]);
  for (let x = 4.2; x < 10.5; x += 1.25) b.span('wood', x - 0.09, x + 0.09, 3.2, 3.4, -15.2, -9.8, { ghost: true, lm: 0.6 });
  b.box('wood', 9.2, 0, -12.6, 0.8, 1.1, 2.8, { edge: true }).span('trim', 8.75, 9.65, 1.1, 1.16, -14.05, -11.15, { ghost: true, edge: true });
  b.box('wood', 5.2, 0, -12.4, 1.2, 0.78, 1.2, { edge: true });
  b.span('wood', 10.4, 10.68, 0.6, 2.9, -14.2, -11, { ghost: true, edge: true });
  for (let i = 0; i < 9; i++) b.tube('bottle', [10.32, 1.6 + (i % 2) * 0.55, -13.9 + i * 0.32], [0, 1, 0], 0.3, 0.05, 0.03, { seg: 6, lm: 0.3, tint: [0x3b6b45, 0x7a2f2a, 0xb98a3a][i % 3] });
  b.lamp(6.5, 2.9, -12.5, LAMP, 12, 0.2).ball('lanternglow', [6.5, 2.95, -12.5], 0.13);
  house(b, 3, 11, -15.5, -9.5, 7.8, CREAM, { y: 3.4, sides: 'nse', shut: TEAL, balcony: 'sn', roof: 'x' });
  b.quad('awning', [3.9, 2.55, -8.1], [6.2, 0, 0], [0, 0.55, -1.4], { both: true, tint: WINE });

  // ---- colonnade on the east side, gallery on top ----
  for (let i = 0; i < 6; i++) b.arch('trim', 11.25, 0, -7.5 + i * 3, 3, 3.6, 0.5, 2.3, 1.95, { yaw: H, lm: 0.8 });
  b.span('wood', 11.5, 14.5, 3.42, 3.6, -9, 9, { ghost: true, lm: 0.7 }).span('stone', 11, 14.5, 3.6, 3.9, -9, 9);
  balustrade(b, 11.02, 11.24, -9, 9, 3.9);
  b.stairs('stone', 12.75, 0, -12.05, 6.1, 3.9, 3.5, { yaw: -H }); b.stairs('stone', 12.75, 0, 12.05, 6.1, 3.9, 3.5, { yaw: H });
  for (const z of [-5, 1.4, 6.5]) { b.lamp(12.9, 3.05, z, LAMP, 6, 0.15); b.lathe('lanternglow', 12.9, 2.95, z, [[0.09, 0], [0.12, 0.25]], { seg: 6, lm: 0.3 }); b.tube('iron', [12.9, 3.2, z], [0, 1, 0], 0.25, 0.015, 0.015, { seg: 5, lm: 0.3 }); }
  b.box('wood', 13.6, 0, -6.4, 1.3, 1.1, 1.3, { edge: true, yaw: 0.2 }); barrel(b, 14, 5.6); barrel(b, 13.3, 6.2);
  pot(b, 13.9, -3, 0.4, 'shrub', 3.9); pot(b, 13.9, 4.2, 0.4, 'shrub', 3.9); b.box('wood', 12.5, 3.9, 6.2, 1.1, 1.1, 1.1, { edge: true });
  // buildings behind it, split by a passage
  house(b, 14.5, 19, -15.5, -1.6, 8.2, ROSE, { sides: 'news', shut: CREAM, doors: 'e', balcony: 'e', roof: 'z' });
  house(b, 14.5, 19, 1.6, 15.5, 8.2, SAND, { sides: 'news', shut: WINE, doors: 'e', balcony: 'e', roof: 'z' });
  b.span('plaster', 14.5, 19, 3.6, 7.4, -1.6, 1.6, { tint: SAND }); b.quad('tiles', [14.3, 7.3, 1.6], [0, 0, -3.2], [2.45, 0.9, 0], { both: true, lm: 0.4 }).quad('tiles', [19.2, 7.3, -1.6], [0, 0, 3.2], [-2.45, 0.9, 0], { both: true, lm: 0.4 });
  b.arch('stone', 19, 0, 0, 3.2, 3.6, 0.4, 2.6, 2.0, { yaw: H, ghost: true });
  b.lamp(16.7, 3.1, 0, LAMP, 5, 0.15).ball('lanternglow', [16.7, 3.2, 0], 0.11);

  // ---- south side: open house, market lane, market hall ----
  const S = { tint: BRICKY }, hw = 'plaster';
  b.span(hw, -11.5, -11.2, 0, 3.4, 9.5, 15.5, S).span(hw, -4.3, -4, 0, 3.4, 9.5, 11.4, S).span(hw, -4.3, -4, 0, 3.4, 13.1, 15.5, S).span(hw, -4.3, -4, 2.5, 3.4, 11.4, 13.1, S);
  b.span(hw, -11.2, -9.8, 0, 3.4, 9.5, 9.8, S).span(hw, -9.8, -8.1, 2.5, 3.4, 9.5, 9.8, S).span(hw, -8.1, -7, 0, 3.4, 9.5, 9.8, S).span(hw, -7, -5, 0, 1.0, 9.5, 9.8, S).span(hw, -7, -5, 2.4, 3.4, 9.5, 9.8, S).span(hw, -5, -4.3, 0, 3.4, 9.5, 9.8, S);
  b.span(hw, -11.2, -10.4, 0, 3.4, 15.2, 15.5, S).span(hw, -10.4, -8.7, 2.5, 3.4, 15.2, 15.5, S).span(hw, -8.7, -4.3, 0, 3.4, 15.2, 15.5, S);
  for (const [x0, x1, z] of [[-9.8, -8.1, 9.65], [-10.4, -8.7, 15.35]]) { for (const x of [x0, x1]) b.span('wood', x - 0.07, x + 0.07, 0, 2.5, z - 0.2, z + 0.2, { ghost: true, edge: true }); b.span('wood', x0 - 0.07, x1 + 0.07, 2.43, 2.56, z - 0.2, z + 0.2, { ghost: true, edge: true }); }
  for (const z of [11.4, 13.1]) b.span('wood', -4.35, -3.95, 0, 2.5, z - 0.07, z + 0.07, { ghost: true, edge: true });
  b.span('wood', -7.05, -4.95, 0.97, 1.05, 9.43, 9.87, { ghost: true, edge: true });
  b.quad('floortile', [-11.2, 0.014, 15.5], [7.2, 0, 0], [0, 0, -6], { tint: 0xc98a68 });
  for (let x = -10.4; x < -4.5; x += 1.25) b.span('wood', x - 0.09, x + 0.09, 3.2, 3.4, 9.8, 15.2, { ghost: true, lm: 0.6 });
  b.box('wood', -7.4, 0, 12.9, 1.9, 0.8, 1, { edge: true }).box('wood', -5, 0, 14.6, 1.2, 1.9, 0.7, { edge: true }).box('wood', -10.7, 0, 12.4, 0.7, 1.1, 1.8, { edge: true });
  b.lamp(-7.6, 2.9, 12.4, LAMP, 12, 0.2).ball('lanternglow', [-7.6, 2.95, 12.4], 0.13);
  house(b, -11.5, -4, 9.5, 15.5, 7.2, BRICKY, { y: 3.4, sides: 'nse', shut: CREAM, balcony: 'n', roof: 'x' });
  house(b, -17, -11.5, 3.2, 15.5, 6.8, SAND, { sides: 'nesw', shut: GREEN, doors: 's', roof: 'z' });
  // market hall: arches front and back, posts inside
  for (let i = 0; i < 3; i++) { const x = 2.75 + i * 3.3; b.arch('stone', x, 0, 9.75, 3.3, 3.9, 0.5, 2.3, 2.05, { yaw: P }).arch('stone', x, 0, 15.25, 3.3, 3.9, 0.5, 2.3, 2.05); }
  b.span('stone', 1.1, 1.6, 0, 3.9, 10, 15).span('stone', 10.5, 11, 0, 3.9, 10, 15);
  b.span('wood', 1.1, 11, 3.7, 3.9, 10, 15, { lm: 0.7 });
  for (let x = 2.4; x < 10.5; x += 1.6) b.span('wood', x - 0.1, x + 0.1, 3.45, 3.7, 10, 15, { ghost: true, lm: 0.6 });
  b.box('wood', 4.4, 0, 12.5, 1.5, 1.2, 1.3, { edge: true }).box('wood', 4.4, 1.2, 12.5, 1.2, 1, 1.1, { edge: true, yaw: 0.25 }); barrel(b, 7.6, 11.9); barrel(b, 8.4, 12.3); barrel(b, 7.8, 12.8);
  b.box('wood', 9.9, 0, 14.2, 1, 1.1, 1, { edge: true, yaw: 0.1 });
  b.lamp(6, 3.2, 12.5, LAMP, 11, 0.2).ball('lanternglow', [6, 3.3, 12.5], 0.13);
  b.span('trim', 1, 11.1, 3.9, 4.15, 9.35, 15.65, { ghost: true, edge: true }); gable(b, 1.1, 11, 9.5, 15.5, 4.1, 'x', SAND);
  b.span('tiles', 1.1, 11, 3.9, 6.5, 9.5, 15.5, { hidden: true, blocks: ALL & ~LIGHT });
  // market lane
  stall(b, -2.6, 12.2, H, WINE, 0); stall(b, -0.1, 14.6, -H, OCHRE, 3);
  for (let i = 0; i < 3; i++) b.extra('laundry', -1.45, 5.2 + i * 0.35, 10.6 + i * 1.9, 0, 5, [i]);

  // ---- terrace over the sea on the west side ----
  b.span('stone', -30.5, -17, 0, 1.9, -8, 8, { skip: '-y' }); b.quad('paving', [-30.5, 1.912, 8], [13.5, 0, 0], [0, 0, -16]);
  b.stairs('trim', -14.75, 0, 0, 4.5, 1.9, 6.4, { yaw: P });
  b.stairs('stone', -27.5, 0, -10.4, 4.8, 1.9, 3.2, { yaw: -H }); b.stairs('stone', -21, 0, 10.4, 4.8, 1.9, 3.2, { yaw: H });
  balustrade(b, -30.5, -30.2, -8, 8, 1.9);
  balustrade(b, -25.9, -17, -8, -7.72, 1.9); balustrade(b, -30.2, -29.1, -8, -7.72, 1.9);
  balustrade(b, -30.2, -22.6, 7.72, 8, 1.9); balustrade(b, -19.4, -17, 7.72, 8, 1.9);
  b.cyl('trim', -23.6, 1.9, 0, 1.5, 0.62, { hidden: true });
  b.lathe('trim', -23.6, 1.9, 0, [[1.55, 0], [1.5, 0.5], [1.58, 0.52], [1.58, 0.62], [1.25, 0.62], [1.25, 0.5]], { seg: 22 }).tube('soil', [-23.6, 2.4, 0], [0, 1, 0], 0.01, 1.26, 1.26, { seg: 20, caps: 2, lm: 0.5 });
  b.cyl('bark', -23.6, 1.9, 0, 0.36, 3, { hidden: true }); b.extra('olive', -23.6, 2.4, 0, 0.5, 1.25);
  b.box('trim', -20, 1.9, -4.6, 0.55, 0.48, 2, { edge: true }).box('trim', -20, 1.9, 4.6, 0.55, 0.48, 2, { edge: true });
  b.box('stone', -26.6, 1.9, -4.4, 2.2, 1.1, 0.7, { edge: true }).box('stone', -26.6, 1.9, 4.4, 2.2, 1.1, 0.7, { edge: true });
  b.extra('flowers', -26.6, 2.95, -4.4, 0, 1.6).extra('flowers', -26.6, 2.95, 4.4, 0, 1.6);
  pot(b, -17.8, -4, 0.42, 'shrub', 1.9); pot(b, -17.8, 4, 0.42, 'shrub', 1.9);
  // sea walls north and south of the terrace
  for (const s of [-1, 1]) b.span('stone', -31, -30.2, 0, 1.25, s * 8, s * 22, { edge: true });
  b.clip(-31.5, -30.6, 1, 12, -25, 25);

  // ---- back streets ----
  for (const [x, z] of [[-20, -10.4], [-24.4, -13.6]] as const) { b.cyl('bark', x, 0, z, 0.24, 6, { hidden: true, blocks: ALL }); b.extra('cypress', x, 0, z, x, 1); }
  for (const [x, z] of [[-27.4, 12], [-24, 14.6]] as const) { b.cyl('bark', x, 0, z, 0.24, 6, { hidden: true, blocks: ALL }); b.extra('cypress', x, 0, z, x, 1.1); }
  cart(b, -20.6, -18.4, 0.35); b.box('wood', -14.6, 0, -20.4, 1.4, 1.2, 1.4, { edge: true, yaw: 0.2 }); barrel(b, -13.4, -20.9);
  b.box('stone', -6.4, 0, -18.4, 2.4, 1.15, 0.9, { edge: true }).extra('flowers', -6.4, 1.1, -18.4, 0, 1.7);
  stall(b, 1.6, -19.8, 0, TEAL, 5); barrel(b, 8.6, -17.4); barrel(b, 9.4, -17); b.box('wood', 10.4, 0, -20.6, 1.6, 1.2, 1.3, { edge: true, yaw: -0.2 });
  b.box('stone', 17.2, 0, -18.6, 0.9, 1.15, 2.4, { edge: true }).extra('flowers', 17.2, 1.1, -18.6, H, 1.7);
  cart(b, 22.8, -11.4, 1.3); b.box('wood', 20.2, 0, -5, 1.2, 1.2, 1.2, { edge: true }); b.box('wood', 24.6, 0, -3.4, 1.4, 1.2, 1.4, { edge: true, yaw: 0.3 }).box('wood', 24.7, 1.2, -3.5, 1, 1, 1, { edge: true, yaw: -0.2 });
  b.box('stone', 22.4, 0, 4.2, 2.4, 1.15, 0.9, { edge: true }).extra('flowers', 22.4, 1.1, 4.2, 0, 1.7); barrel(b, 20, 9.2); barrel(b, 24.8, 9.8); barrel(b, 25.3, 9.1);
  cart(b, 17.8, 18.8, 0.2); b.box('wood', 11.6, 0, 17.6, 1.4, 1.2, 1.4, { edge: true, yaw: 0.25 }).box('wood', 13, 0, 20.6, 1.3, 1.2, 1.3, { edge: true });
  stall(b, 4.6, 20.4, P, WINE, 1); b.box('stone', -4.6, 0, 18.8, 2.4, 1.15, 0.9, { edge: true }).extra('flowers', -4.6, 1.1, 18.8, 0, 1.7);
  b.box('wood', -12.6, 0, 17.6, 1.3, 1.2, 1.3, { edge: true, yaw: 0.3 }); barrel(b, -13, 20.6); cart(b, -19.6, 18, -0.4);
  // square furniture
  pot(b, -9.8, -8.2, 0.45, 'shrub'); pot(b, 2.4, -8.6, 0.42, 'shrub'); pot(b, -2.4, -8.6, 0.42, 'shrub'); pot(b, -10.4, 8.6, 0.45, 'shrub');
  b.box('trim', -6.6, 0, -4.2, 2, 1.12, 0.62, { edge: true, yaw: 0.6 }); b.box('trim', 6.6, 0, 4.4, 2, 1.12, 0.62, { edge: true, yaw: 0.6 });
  stall(b, 6.4, -5.2, 0.5, OCHRE, 2); stall(b, -6.4, 5.6, P + 0.5, TEAL, 4);
  for (const [x, y, z, r] of [[-9, 3.2, -9.5, 0.001], [11, 3.0, -9.5, 0.001], [-11.5, 3, 5.5, H], [-11.5, 3, -6, H], [1.1, 3, 12.5, -H], [-4, 3, 10.4, H], [19, 3, -8, H], [19, 3, 8, H], [-7.6, 3, -15.5, P], [15.8, 3, -15.5, P], [15.8, 3, 15.5, 0], [-15, 3, 15.5, 0], [-15, 3, -15.5, P]] as const) wallLamp(b, x + (z === -9.5 && x > 0 ? -0.6 : 0), y, z, r);

  // ---- houses round the edge ----
  const N = (x0: number, x1: number, h: number, t: number, s: number) => house(b, x0, x1, -25.5, -22, h, t, { sides: 's', shut: s, doors: 's', balcony: 's', roof: 'x' });
  N(-31, -21, 6.6, SAND, WINE); N(-21, -12, 9.2, ROSE, CREAM); N(-12, -4, 6.8, CREAM, GREEN); N(-4, 5, 9.6, OCHRE, WINE); N(5, 14, 7.2, PINK, TEAL); N(14, 29.5, 9.4, CREAM, BLUE);
  const M = (x0: number, x1: number, h: number, t: number, s: number) => house(b, x0, x1, 22, 25.5, h, t, { sides: 'n', shut: s, doors: 'n', balcony: 'n', roof: 'x' });
  M(-31, -20, 6.8, PINK, GREEN); M(-20, -10, 9, OCHRE, BLUE); M(-10, 1, 7, SAND, TEAL); M(1, 10, 9.4, ROSE, CREAM); M(10, 19, 7, CREAM, WINE); M(19, 29.5, 9.2, OCHRE, GREEN);
  const Q = (z0: number, z1: number, h: number, t: number, s: number) => house(b, 26, 29.5, z0, z1, h, t, { sides: 'w', shut: s, doors: 'w', balcony: 'w', roof: 'z' });
  Q(-22, -12, 7.2, SAND, GREEN); Q(-12, -2, 9.6, PINK, BLUE); Q(-2, 9, 7.4, CREAM, WINE); Q(9, 22, 9, BRICKY, CREAM);

  // ---- starts: side 0 north-west, side 1 south-east ----
  const E = -H, W = H, So = P, No = 0;
  b.spawn(-28, -18, E).spawn(-28, -20.4, E).spawn(-28, -15, E).spawn(-23.6, -20.5, E).spawn(-28.4, -3, E, 1.9).spawn(-28.4, 3, E, 1.9).spawn(-16.8, -17.2, E).spawn(-22, -12.4, E);
  b.spawn(24, 19.6, W, 0, 1).spawn(24, 16.6, No, 0, 1).spawn(20.6, 20.4, W, 0, 1).spawn(21, 13.4, No, 0, 1).spawn(24.4, 12.6, No, 0, 1).spawn(15.4, 20.4, W, 0, 1).spawn(20.8, 1.6, W, 0, 1).spawn(24.4, 6.4, W, 0, 1);
  b.spawn(-27.6, 18.6, E).spawn(-23, 20.2, E).spawn(-16, 19.4, E).spawn(-28.6, 10, So).spawn(24.4, -18, W, 0, 1).spawn(24.2, -14.6, So, 0, 1).spawn(20.6, -20, W, 0, 1).spawn(-6.2, 11, W).spawn(10, 11, W, 0, 1).spawn(4.6, -14, So).spawn(13.2, -7.8, So, 3.9, 1).spawn(13.4, 7.6, No, 3.9, 1).spawn(-10.4, 14, No).spawn(0.4, 20, No, 0, 1).spawn(-2, -20.2, So);
  b.zone(0, 0, 5, 4.6); b.zone(-0.5, -18.6, 4.4, 3); b.zone(6, 12.5, 4.4, 2.6); b.zone(-23.6, 0, 4.6, 4.6, 1.9); b.zone(22.5, 0, 3.4, 3.6);
  b.pickup(12.8, 0, 3.9, 40); b.pickup(-6.2, 12, 0, 40);
  return b.done('oldtown', 'Old Town', 'Hill town at sunset. A fountain square, a gallery above it and streets behind.', false, [-31.5, -25.5, 29.5, 25.5], 22, {
    sun: { dir: [-0.78, 0.42, 0.46], color: [5.6, 3.5, 1.9], soft: 0.02 },
    skyTop: [0.24, 0.34, 0.58], skyHorizon: [0.95, 0.62, 0.42], ground: [0.25, 0.18, 0.14],
    fog: 0xd49a78, fogDensity: 0.0045, exposure: 0.92, bloom: 0.3, sky: 'dusk', sound: 'town', density: 7,
  });
}
void MOVE;
