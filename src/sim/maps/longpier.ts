import { Builder, MOVE } from './builder.ts';
import type { MapDef, V3 } from './types.ts';

const PI = Math.PI, H = PI / 2, LAMP: V3 = [1, 0.82, 0.58], BLUE = 0x24588c, OCHRE = 0xc98a22, GREEN = 0x3c7a52, WHITE = 0xcfd2cf, BRICK = 0x9c3f2c, WOOD = 0x9b8a72;

function box20(b: Builder, x: number, y: number, z: number, tint: number, len = 6): void {
  b.box('boxcar', x, y, z, len, 2.6, 2.4, { tint, edge: true }); const g = { ghost: true, tint, edge: true, lm: 0.5 };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('steel', x + sx * (len / 2 - 0.08), y, z + sz * 1.14, 0.2, 2.62, 0.2, g);
}
function rail(b: Builder, x0: number, x1: number, z: number): void {
  b.span('iron', x0, x1, 0, 1.05, z - 0.05, z + 0.05, { hidden: true, blocks: MOVE }); const n = Math.max(1, Math.round((x1 - x0) / 2.4)); for (const h of [0.5, 1]) b.tube('iron', [x0, h, z], [1, 0, 0], x1 - x0, 0.025, 0.025, { seg: 5, lm: 0.3 }); for (let i = 0; i <= n; i++) b.tube('iron', [x0 + ((x1 - x0) * i) / n, 0, z], [0, 1, 0], 1.05, 0.04, 0.04, { seg: 6, lm: 0.3 });
}

/** A cargo pier eighty metres long. Towers look down the whole length; rail carts are the only cover that moves. */
export function longPier(): MapDef {
  const b = new Builder(); b.pit = -2.4;
  b.span('concrete', -40, 40, -1, 0, -10, 10, { skip: '-y' });
  b.twice((side) => {
    const own = side ? OCHRE : BLUE;
    b.span('stone', -40, 40, -1.3, 0.02, -10.3, -10, { ghost: true, edge: true, tint: 0x8c8a84, lm: 0.5 }); for (let x = -38; x <= 38; x += 6.33) b.tube('wood', [x, -5, -10.1], [0, 1, 0], 4.9, 0.26, 0.24, { seg: 9, tint: 0x5c5044, lm: 0.3 });
    // watch tower: a room below, a lookout above with a roof
    b.span('concrete', -39.6, -33.6, 3.75, 4.1, -3.2, 3.2, { edge: true }); b.span('brick', -39.6, -39.2, 0, 3.75, -3.2, 3.2); for (const [z0, z1] of [[-3.2, -1.1], [1.1, 3.2]]) b.span('brick', -34, -33.6, 0, 3.75, z0, z1, { edge: true });
    b.span('brick', -39.2, -37.4, 0, 3.75, -3.2, -2.8, { edge: true }); b.span('brick', -35.6, -34, 0, 3.75, -3.2, -2.8, { edge: true }); b.span('brick', -37.4, -35.6, 2.5, 3.75, -3.2, -2.8, { edge: true });
    b.span('brick', -39.2, -34, 0, 3.75, 2.8, 3.2, { edge: true }); b.span('girder', -34.02, -33.58, 2.5, 3.75, -1.1, 1.1, { tint: own, edge: true });
    for (const [z0, z1] of [[-3.2, -1.3], [-0.5, 0.5], [1.3, 3.2]]) b.span('plate', -33.9, -33.6, 4.1, 5.15, z0, z1, { edge: true, blocks: 15 }); b.span('plate', -39.6, -33.6, 4.1, 5.15, -3.2, -2.9, { edge: true });
    for (const [x, z] of [[-39.4, -3], [-33.8, -3], [-39.4, 3], [-33.8, 3]]) b.box('girder', x, 4.1, z, 0.22, 2.9, 0.22, { tint: own, edge: true }); b.span('corrugated', -40, -33.2, 7, 7.15, -3.6, 3.6, { edge: true }); b.span('girder', -40.05, -33.15, 6.82, 7, -3.62, -3.5, { ghost: true, tint: own });
    b.stairs('plate', -37.6, 0, 6.3, 6.6, 4.1, 2, { yaw: H }); b.span('plate', -38.6, -36.6, 3.9, 4.1, 2.8, 3.2, { ghost: true });
    b.lamp(-36.6, 3.4, 0, LAMP, 9, 0.2).box('lampglow', -36.6, 3.6, 0, 0.9, 0.08, 0.16, { ghost: true }); b.lamp(-36.6, 6.6, 0, LAMP, 6, 0.2).box('lampglow', -36.6, 6.8, 0, 0.9, 0.08, 0.16, { ghost: true });
    // two rows of containers make three lanes, with gaps to cross between them
    box20(b, -26.5, 0, -3.8, own); box20(b, -26, 2.62, -3.8, WHITE); box20(b, -17, 0, -3.8, GREEN); box20(b, -7.4, 0, -3.8, own); box20(b, -7.6, 2.62, -3.8, BRICK);
    box20(b, -22, 0, 3.8, BRICK); box20(b, -12.4, 0, 3.8, own); box20(b, -12.2, 2.62, 3.8, GREEN); box20(b, -2.6, 0, 3.8, WHITE, 4.2);
    // low cover in the long lanes
    b.box('wood', -29, 0, 0.9, 1.2, 1.15, 2, { edge: true, tint: WOOD }); b.box('wood', -22.6, 0, -0.9, 1.3, 1.2, 1.3, { edge: true, tint: WOOD, yaw: 0.2 }); b.box('wood', -22.5, 1.2, -0.9, 1, 0.9, 1, { edge: true, tint: WOOD, yaw: -0.2 });
    b.box('wood', -30.4, 0, -6.8, 1.3, 1.2, 2.2, { edge: true, tint: WOOD }); b.box('wood', -24, 0, -8.9, 2, 1.15, 1.2, { edge: true, tint: WOOD }); b.box('wood', -18.6, 0, -6.1, 1.2, 1.2, 1.2, { edge: true, tint: WOOD });
    b.box('wood', -29.6, 0, 7.6, 2, 2.1, 1.3, { edge: true, tint: WOOD }); b.box('bale', -23.6, 0, 7.2, 1.2, 1.1, 2, { edge: true, tint: 0xb5a684 }); b.box('bale', -17, 0, 8.6, 2.1, 1.1, 1.2, { edge: true, tint: 0xb5a684 }); b.box('wood', -11.4, 0, 6.6, 1.2, 1.2, 2, { edge: true, tint: WOOD });
    for (const [x, z] of [[-27, 9.2], [-14, 9.3], [-20.5, -9.3], [-9, -9.3]]) { b.cyl('iron', x, 0, z, 0.28, 0.7); b.cyl('iron', x, 0.62, z, 0.4, 0.16); }
    for (const [x, z] of [[-31.5, 4.4], [-31.9, 5.3], [-5.5, -6], [-4.7, -6.5]]) b.cyl('girder', x, 0, z, 0.42, 1.15, { tint: own });
    rail(b, -40, -31, -9.9); rail(b, -18, -11, -9.9); rail(b, -40, -34, 9.9); rail(b, -25, -18, 9.9); b.span('iron', -40, -39.9, 0, 1.05, -10, 10, { hidden: true, blocks: MOVE }); for (const h of [0.5, 1]) b.tube('iron', [-39.95, h, -10], [0, 0, 1], 20, 0.025, 0.025, { seg: 5, lm: 0.3 });
    for (const [x, z] of [[-30, -4.9], [-12, 9.5]] as const) { b.cyl('iron', x, 0, z, 0.09, 5.4, { seg: 8 }); b.tube('iron', [x, 5.35, z], [0, 0.05, z < 0 ? -1 : -1], 1.3, 0.05, 0.05, { seg: 6, lm: 0.3 }); b.box('lampglow', x, 5.3, z - 1.3, 0.3, 0.09, 0.5, { ghost: true }); b.lamp(x, 5.15, z - 1.3, LAMP, 22, 0.2); }
    // tall container cart on the side lane, built at its own end
    b.mover('cart', 'x', 27, 34, 0, 'boxcar', -16.6, -11.4, 0.1, 2.75, -8.7, -6.5, () => { b.span('boxcar', -16.6, -11.4, 0.45, 2.75, -8.7, -6.5, { tint: own, edge: true }); b.span('dark', -16.4, -11.6, 0.18, 0.45, -8.6, -6.6); for (const x of [-15.8, -12.2]) for (const z of [-8.55, -6.65]) b.tube('iron', [x, 0.22, z - 0.06], [0, 0, 1], 0.12, 0.2, 0.2, { seg: 12, caps: 3 }); b.span('hazard', -16.64, -16.58, 0.5, 0.8, -8.6, -6.6); b.span('hazard', -11.42, -11.36, 0.5, 0.8, -8.6, -6.6); });
    for (const z of [-8.5, -6.7]) b.span('steel', -17, 17, 0, 0.05, z - 0.05, z + 0.05, { ghost: true, lm: 0.3 });
    for (const [x, z, s] of [[-60, -38, 1], [-20, -46, 1.3], [34, -40, 0.9]]) { b.box('boxcar', x, -3, z, 26 * s, 5, 7 * s, { ghost: true, lm: 0.06, tint: 0x5b6b78 }); b.box('plaster', x + 9 * s, 2, z, 5 * s, 5, 5 * s, { ghost: true, lm: 0.08, tint: 0xb8bcbc }); for (let i = 0; i < 4; i++) b.box('boxcar', x - 9 * s + i * 4.4 * s, 2, z, 4 * s, 2.4 + (i % 2) * 2.4, 5 * s, { ghost: true, lm: 0.05, tint: [BRICK, BLUE, OCHRE, GREEN][i] }); }
    const E = -H; b.spawn(-38, -8, E).spawn(-38, -5, E).spawn(-35.6, 0, E).spawn(-34.6, 8.6, E).spawn(-31.4, 2.6, E).spawn(-32, -8.4, E).spawn(-31.4, -2.2, E).spawn(-38.4, 0, E, 4.1).spawn(-27, 6.2, E);
    b.zone(-20, 0, 3.4, 2.4); b.pickup(-14.4, 0, 0, 45); b.pickup(-36.6, 0, 0, 60);
  });
  // flat wagon down the middle: waist high, so it hides you crouched, and you can ride it
  for (const z of [-0.72, 0.72]) b.span('steel', -20, 20, 0, 0.05, z - 0.05, z + 0.05, { ghost: true, lm: 0.3 }); for (let x = -19.6; x < 20; x += 0.9) b.box('wood', x, 0, 0, 0.24, 0.03, 2, { ghost: true, tint: 0x6b5c4a, lm: 0.3 });
  b.mover('cart', 'x', 32, 26, 0, 'plate', -18.6, -13.4, 0.1, 1.15, -1.1, 1.1, () => { b.span('wood', -18.6, -13.4, 0.5, 1.15, -1.1, 1.1, { edge: true, tint: WOOD }); b.span('dark', -18.4, -13.6, 0.2, 0.5, -0.95, 0.95); for (const x of [-17.8, -14.2]) for (const z of [-0.8, 0.8]) b.tube('iron', [x, 0.25, z - 0.06], [0, 0, 1], 0.12, 0.22, 0.22, { seg: 12, caps: 3 }); b.span('hazard', -18.64, -18.58, 0.55, 0.85, -1, 1); b.span('hazard', -13.42, -13.36, 0.55, 0.85, -1, 1); });
  b.extra('sea', 0, -2.2, 0, 0, 1);
  b.zone(0, 0, 3.6, 2.4); b.zones.unshift(b.zones.pop()!);
  return b.done('longpier', 'Long Pier', 'Eighty metres of open pier. Watch towers see all of it; moving rail carts are the cover that travels.', false, [-41, -11, 41, 11], 9, {
    sun: { dir: [-0.5, 0.5, 0.45], color: [3.4, 3.0, 2.5], soft: 0.05 }, skyTop: [0.28, 0.42, 0.62], skyHorizon: [0.82, 0.88, 0.92], ground: [0.25, 0.32, 0.36], fog: 0xb9c6cc, fogDensity: 0.006, exposure: 0.66, bloom: 0.1, sky: 'day', sound: 'harbour', density: 5,
  });
}
