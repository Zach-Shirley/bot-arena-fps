import { Builder, MOVE } from './builder.ts';
import type { MapDef, V3 } from './types.ts';

const PI = Math.PI, H = PI / 2, LAMP: V3 = [1, 0.78, 0.5], NAVY = 0x2b3d63, TEAL = 0x2c8c8a, WOOD = 0xb98a58, WHITE = 0xd8d2c8, RUST = 0xb5532e;

/** Poured floor with a steel frame under it. */
function deck(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number): void {
  b.span('concrete', x0, x1, y - 0.5, y, z0, z1, { edge: true });
  const g = { ghost: true, tint: NAVY, lm: 0.4 }; for (const x of [x0 + 0.15, x1 - 0.15]) b.span('girder', x - 0.14, x + 0.14, y - 0.95, y - 0.5, z0, z1, g); for (const z of [z0 + 0.15, z1 - 0.15]) b.span('girder', x0, x1, y - 0.95, y - 0.5, z - 0.14, z + 0.14, g);
}
/** Yellow guard rail: stops a body that walks into it, not bullets or sight. */
function rail(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number): void {
  b.span('handrail', x0 - 0.04, x1 + 0.04, y, y + 1.1, z0 - 0.04, z1 + 0.04, { hidden: true, blocks: MOVE }); const alongX = x1 - x0 > z1 - z0, L = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(L / 2));
  for (const h of [0.55, 1.05]) b.tube('handrail', [x0, y + h, z0], alongX ? [1, 0, 0] : [0, 0, 1], L, 0.03, 0.03, { seg: 6, lm: 0.4 });
  for (let i = 0; i <= n; i++) b.tube('handrail', [alongX ? x0 + (L * i) / n : x0, y, alongX ? z0 : z0 + (L * i) / n], [0, 1, 0], 1.06, 0.035, 0.035, { seg: 6, lm: 0.4 });
}
const post = (b: Builder, x: number, z: number, y0: number, y1: number) => { b.box('girder', x, y0, z, 0.42, y1 - y0, 0.42, { tint: NAVY, edge: true }); b.box('girder', x, y0, z, 0.62, 0.12, 0.62, { ghost: true, tint: NAVY, edge: true }); };
/** Concrete pipes lying side by side with one on top. */
function pipes(b: Builder, x: number, y: number, z: number, along: 'x' | 'z'): void {
  const L = 2.8, r = 0.4, sx = along === 'x' ? L : 1.66, sz = along === 'x' ? 1.66 : L; b.box('concrete', x, y, z, sx, 1.24, sz, { hidden: true });
  for (const [o, h] of [[-0.41, r], [0.41, r], [0, r + 0.7]]) { const a: V3 = along === 'x' ? [x - L / 2, y + h, z + o] : [x + o, y + h, z - L / 2]; b.tube('concrete', a, along === 'x' ? [1, 0, 0] : [0, 0, 1], L, r, r, { seg: 16, caps: 0 }); for (const e of [0, L]) { const c: V3 = along === 'x' ? [a[0] + e, a[1], a[2]] : [a[0], a[1], a[2] + e]; b.tube('dark', c, along === 'x' ? [e ? 1 : -1, 0, 0] : [0, 0, e ? 1 : -1], 0.001, r * 0.8, r * 0.8, { seg: 16, caps: 2, lm: 0.4 }); } }
}
function boards(b: Builder, x: number, y: number, z: number, n: number, yaw = 0): void { for (let i = 0; i < n; i++) b.box('wood', x + (i % 2) * 0.05, y + i * 0.24, z, 2.3, 0.2, 1.3, { ghost: true, yaw: yaw + (i % 3) * 0.03, edge: true, tint: WOOD }); b.box('wood', x, y, z, 2.3, n * 0.24, 1.3, { hidden: true, yaw }); }

/** The top of an unfinished tower, above the clouds. Three levels, open edges, and nothing below. */
export function highRise(): MapDef {
  const b = new Builder(); b.pit = -9;
  b.twice((side) => {
    const own = side ? RUST : TEAL;
    deck(b, -21, -7, -12, 12, 0);
    // upper floor: a wide end, a girder walk, and a smaller end
    deck(b, -21, -13, -12, -2.5, 3.6); deck(b, -21, -13.2, 7, 12, 3.6); b.span('plate', -14.8, -13.2, 3.35, 3.6, -2.5, 7, { edge: true }); b.span('girder', -14.5, -13.5, 2.95, 3.35, -2.5, 7, { ghost: true, tint: NAVY, lm: 0.5 });
    for (const [x, z] of [[-20.6, -11.6], [-13.4, -11.6], [-13.4, -2.9], [-20.6, 11.6], [-13.6, 11.6], [-13.6, 7.4]]) { post(b, x, z, 0, 3.1); post(b, x, z, 3.6, 4.5); }
    for (const z of [-11.6, 11.6]) b.span('girder', -20.6, -13.4, 2.75, 3.1, z - 0.12, z + 0.12, { ghost: true, tint: NAVY });
    b.stairs('plate', -19.5, 0, 1.2, 7.4, 3.6, 2, { yaw: H });
    rail(b, -21, -21, -12, 12, 0); rail(b, -21, -21, -12, -2.5, 3.6); rail(b, -21, -21, 7, 12, 3.6); rail(b, -21, -14, -12, -12, 3.6); rail(b, -21, -13, -12, -12, 0); rail(b, -21, -16, 12, 12, 0); rail(b, -21, -15.5, 12, 12, 3.6);
    rail(b, -18.4, -15, -2.5, -2.5, 3.6);
    // ways across: the core's own bridge, and planks at the side
    b.span('concrete', -7, -4.5, -0.5, 0, -1.6, 1.6, { edge: true });
    b.span('wood', -7, 7, -0.25, 0, -9.9, -7.7, { edge: true, tint: WOOD }); for (const z of [-9.6, -8]) b.span('girder', -7, 7, -0.7, -0.25, z - 0.12, z + 0.12, { ghost: true, tint: NAVY, lm: 0.4 });
    b.span('plate', -1.9, 1.9, -0.26, 0.01, -10.9, -6.7, { edge: true }); boards(b, 0.2, 0, -10, 5); rail(b, -6.6, -2.6, -9.95, -9.95, 0);
    // jump pads: up to the core's roof, and from the upper floor to the crane
    b.pad(-8.8, 0, 6.2, [-2.4, 3.6, 2.6], 1.2); b.pad(-14.4, 3.6, -4.2, [-8.6, 7.2, 0], 1.15);
    // crane arm
    b.span('plate', -11, -1.9, 7, 7.2, -0.85, 0.85, { edge: true }); for (const z of [-0.8, 0.8]) { b.tube('handrail', [-11, 6.6, z], [1, 0, 0], 9.2, 0.07, 0.07, { seg: 6, lm: 0.4 }); for (let x = -10.5; x < -2; x += 1.5) b.tube('handrail', [x, 6.6, z], [0.6, 0.8, 0], 0.55, 0.035, 0.035, { seg: 5, lm: 0.3 }); }
    b.tube('iron', [-10.4, 7.2, 0.7], [0.72, 0.66, -0.09], 13.6, 0.03, 0.03, { seg: 5, lm: 0.3 }); b.box('hazard', -10.8, 7.2, 0, 0.3, 1.5, 1.7, { edge: true });
    b.span('brick', -14.2, -13.8, 0, 2.3, -12, -10.8, { edge: true }); // a screen for whoever starts in the corner
    // things to hide behind
    pipes(b, -10.6, 0, -4.6, 'z'); boards(b, -16.3, 0, 3.6, 5, 0.3); pipes(b, -15.8, 0, 9.6, 'x');
    b.span('brick', -12.4, -12, 0, 2.5, -0.4, 3.4, { edge: true }); b.span('brick', -12.4, -12, 0, 1.15, 3.4, 5.2, { edge: true }); b.span('brick', -12.38, -12.02, 1.15, 1.55, 3.4, 4.1, { edge: true });
    b.box('boxcar', -17.2, 0, -8.6, 5.4, 2.5, 2.3, { tint: own, edge: true }); b.box('boxcar', -9.2, 0, 9.6, 2.3, 2.3, 2.3, { tint: own, edge: true }); b.box('boxcar', -9, 0, -10.6, 1.4, 1.2, 1.4, { tint: WHITE, edge: true, yaw: 0.2 });
    b.box('boxcar', -18, 3.6, -9, 1.3, 1.25, 2.4, { tint: own, edge: true }); boards(b, -15, 3.6, -7.4, 5, H); b.box('boxcar', -18, 3.6, 9.6, 2.2, 1.25, 1.3, { tint: WHITE, edge: true });
    for (const z of [-2.2, 1.9]) b.cyl('girder', -8, 0, z - 0.2, 0.42, 1.1, { tint: own });
    b.box('dark', -20.2, 0, 7.8, 0.9, 1.5, 1.8, { edge: true }); b.box('screen', -19.74, 0.9, 7.8, 0.02, 0.35, 0.8, { ghost: true, tint: 0x40c8b0 });
    b.lamp(-17, 2.9, -7, LAMP, 11, 0.2).box('lampglow', -17, 2.96, -7, 1.2, 0.08, 0.18, { ghost: true }); b.lamp(-17, 2.9, 10.6, LAMP, 8, 0.2).box('lampglow', -17, 2.96, 10.6, 1.2, 0.08, 0.18, { ghost: true });
    const E = -H; b.spawn(-20, -6.4, E).spawn(-19.8, -3.4, E).spawn(-17.4, -0.6, E).spawn(-17.2, 6.4, E).spawn(-19.6, 10.6, E).spawn(-12.4, -9.4, E).spawn(-12.2, 9.2, E).spawn(-19.4, -5, E, 3.6).spawn(-19, 8, E, 3.6).spawn(-19.9, -11, E, 3.6);
    b.zone(-10, 7, 2.6, 2.6); b.pickup(-14, 2.4, 3.6, 45); b.pickup(0, -7.5, 0, 45);
    // the city, far below and far off
    for (const [x, z, w, h, d] of [[-46, -30, 13, 2, 12], [-58, 6, 15, 7, 15], [-40, 36, 11, -3, 11], [-14, -52, 14, 5, 12], [6, 56, 12, 0, 12]]) { b.box('panel', x, -44, z, w, 44 + h, d, { ghost: true, lm: 0.06, tint: 0x54607c }); b.box('panel', x, h, z, w * 0.6, 2.4, d * 0.6, { ghost: true, lm: 0.1, tint: 0x54607c }); }
  });
  // the lift core: shelter round it, a roof to fight for, the crane's mast through the middle
  deck(b, -4.5, 4.5, -5, 5, 0); b.span('panel', -2, 2, 0, 3.1, -2, 2, { edge: true, tint: 0x8c97a8 }); deck(b, -4, 4, -4, 4, 3.6);
  for (const [x, z] of [[-3.7, -3.7], [3.7, -3.7], [-3.7, 3.7], [3.7, 3.7]]) post(b, x, z, 0, 3.1);
  b.twice(() => { b.span('dark', -2.03, -2, 0, 2.3, -0.9, 0.9, { ghost: true, edge: true }); b.span('hazard', -2.05, -2, 2.3, 2.5, -1.1, 1.1, { ghost: true }); b.box('boxcar', -3, 3.6, -2.6, 1.2, 1.2, 1.8, { tint: WHITE, edge: true }); b.span('boxcar', 2.9, 4.1, 0, 1.2, -4.8, -4.1, { tint: WHITE, edge: true }); b.lamp(-3, 2.9, 0, LAMP, 5, 0.2).box('lampglow', -3, 2.98, 0, 0.18, 0.07, 1, { ghost: true }); });
  b.cyl('girder', 0, 3.6, 0, 0.55, 9.2, { tint: 0xd8b020, seg: 12 }); b.span('plate', -1.9, 1.9, 7, 7.2, -1.9, 1.9, { edge: true }); b.pickup(-1.3, 1.3, 7.2, 60); b.box('hazard', 0, 12.8, 0, 1.5, 0.9, 1.5, { ghost: true, edge: true }); b.ball('redglow', [0, 13.9, 0], 0.18);
  b.extra('clouds', 0, -17, 0, 0, 1);
  b.zone(0, 0, 3.6, 3.6, 3.6); b.zones.unshift(b.zones.pop()!);
  return b.done('highrise', 'High Rise', 'The top of an unfinished tower. Three levels, jump pads, open edges and a long way down.', false, [-22, -13, 22, 13], 14, {
    sun: { dir: [0.5, 0.42, 0.62], color: [5.2, 3.3, 2.0], soft: 0.025 }, skyTop: [0.14, 0.26, 0.6], skyHorizon: [1.05, 0.66, 0.5], ground: [0.5, 0.4, 0.42], fog: 0xe0b2a0, fogDensity: 0.0035, exposure: 0.62, bloom: 0.14, sky: 'above', sound: 'harbour', density: 6,
  });
}
