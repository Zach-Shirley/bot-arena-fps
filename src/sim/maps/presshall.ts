import { Builder, MOVE, LIGHT } from './builder.ts';
import type { MapDef, V3 } from './types.ts';

const PI = Math.PI, H = PI / 2, COOL: V3 = [0.72, 0.88, 1], WARN: V3 = [1, 0.5, 0.12], MINT = 0x6fae9a, CREAM = 0xd9d3c0, STEEL = 0x8b98a0, NAVY = 0x31465a;

/** A press that hangs from the roof and drops flat. */
function press(b: Builder, x: number, z: number, hx: number, hz: number, period: number, phase: number): void {
  const y = 3.1, top = 5.4;
  b.span('hazard', x - hx - 0.12, x + hx + 0.12, 0, 0.012, z - hz - 0.12, z + hz + 0.12, { ghost: true }); b.span('plate', x - hx + 0.12, x + hx - 0.12, 0, 0.02, z - hz + 0.12, z + hz - 0.12, { ghost: true });
  b.mover('press', 'y', -(y - 0.05), period, phase, 'steel', x - hx, x + hx, y, top, z - hz, z + hz, () => {
    b.span('steel', x - hx, x + hx, y + 0.35, y + 1.5, z - hz, z + hz, { tint: 0xc24a1c, edge: true }); b.span('dark', x - hx + 0.06, x + hx - 0.06, y, y + 0.35, z - hz + 0.06, z + hz - 0.06, { edge: true }); b.span('hazard', x - hx - 0.01, x + hx + 0.01, y + 0.35, y + 0.6, z - hz - 0.01, z + hz + 0.01);
    for (const sx of [-0.5, 0.5]) b.tube('steel', [x + sx * hx, y + 1.5, z], [0, 1, 0], 4.6, 0.2, 0.2, { seg: 12 }); b.span('steel', x - hx * 0.8, x + hx * 0.8, y + 1.5, top, z - hz * 0.7, z + hz * 0.7, { tint: STEEL, edge: true });
  });
}

/** A working stamping line. The short ways through are under presses that come down on a timetable; the floor belts carry you along. */
export function pressHall(): MapDef {
  const b = new Builder(); b.span('floortile', -22, 22, -1, 0, -13, 13, { skip: '-y', tint: 0x9aa39c });
  b.twice((side) => {
    const own = side ? 0xc98a2a : 0x2f7f9c;
    b.span('plaster', -22, 22, 0, 8, -13.5, -13, { tint: CREAM, lm: 0.7 }); b.span('plaster', -22.5, -22, 0, 8, -13.5, 13.5, { tint: CREAM, lm: 0.7 }); b.span('plaster', -22, 22, 0, 1.1, -13, -12.97, { ghost: true, tint: own, lm: 0.5 }); b.span('plaster', -22, -21.97, 0, 1.1, -13, 13, { ghost: true, tint: own, lm: 0.5 });
    b.span('panel', -22.5, 22.5, 8, 8.2, -13.5, 0, { tint: 0x7c888c, lm: 0.4 }); for (let x = -18; x <= 18; x += 6) { b.span('girder', x - 0.14, x + 0.14, 7.5, 8, -13, 0, { ghost: true, tint: NAVY, lm: 0.4 }); b.box('girder', x, 0, -12.8, 0.4, 7.5, 0.4, { tint: NAVY, edge: true, lm: 0.6 }); }
    for (const x of [-15, -3, 9]) { b.box('lampglow', x, 7.1, -10.4, 2.6, 0.08, 0.3, { ghost: true }); b.lamp(x, 6.9, -10.4, COOL, 42, 0.5); } for (const x of [-18, -6]) { b.box('lampglow', x, 7.1, -3.4, 2.6, 0.08, 0.3, { ghost: true }); b.lamp(x, 6.9, -3.4, COOL, 42, 0.5); }
    // belt lane along the wall
    b.span('dark', -16, 16, 0, 0.1, -11.9, -9.1, { edge: true }); b.quad('belt', [-16, 0.115, -9.3], [32, 0, 0], [0, 0, -2.4], { lm: 0.6 }); b.belt(-16, 16, -11.7, -9.3, 0.1, 4.2, 0); for (const z of [-11.9, -9.14]) b.span('hazard', -16, 16, 0, 0.14, z, z + 0.04, { ghost: true, lm: 0.5 });
    // wall between lane and hall, with a press in each side door and one plain door
    for (const [p, q] of [[-22, -18.4], [-13.4, -7.2], [-4.4, 4.4], [7.2, 13.4]]) b.span('panel', p, q, 0, 3.4, -7.5, -7, { tint: MINT, edge: true }); b.span('panel', -22, 22, 3.4, 5, -7.45, -7.05, { tint: MINT, edge: true }); b.span('panel', 16.2, 22, 0, 3.4, -7.5, -7, { tint: MINT, edge: true });
    press(b, -5.8, -7.25, 1.35, 1.1, 8, 0); press(b, 5.8, -7.25, 1.35, 1.1, 8, 4); for (const x of [-15.9, 14.8]) b.span('girder', x - 1.5, x + 1.5, 3.1, 3.4, -7.6, -6.9, { ghost: true, tint: own, edge: true });
    // gallery at the end
    b.span('grate', -22, -16.2, 3.25, 3.4, -5.4, 5.4, { edge: true }); for (const z of [-5, 0, 5]) b.box('girder', -16.5, 0, z, 0.3, 3.25, 0.3, { tint: NAVY, edge: true }); b.stairs('plate', -20.9, 0, 8.4, 6, 3.4, 2, { yaw: H });
    b.span('handrail', -16.26, -16.2, 3.4, 4.45, -5.4, 2, { hidden: true, blocks: MOVE }); for (const h of [3.95, 4.42]) b.tube('handrail', [-16.23, h, -5.4], [0, 0, 1], 7.4, 0.03, 0.03, { seg: 6, lm: 0.4 }); for (let z = -5.4; z <= 2.1; z += 1.85) b.tube('handrail', [-16.23, 3.4, z], [0, 1, 0], 1.02, 0.03, 0.03, { seg: 6, lm: 0.4 });
    b.box('boxcar', -19.4, 3.4, -2, 1.2, 1.2, 2, { tint: own, edge: true }); b.pad(-12.2, 0, 3.0, [-17.6, 3.4, 3.6], 1.1);
    // machines and stock
    b.box('steel', -12.6, 0, -3.4, 2.4, 2.3, 1.6, { tint: MINT, edge: true }); b.box('screen', -11.38, 1.3, -3.4, 0.02, 0.5, 0.9, { ghost: true, tint: 0x50c0a0 }); b.box('boxcar', -10.4, 0, 2.6, 1.3, 1.2, 2.6, { tint: own, edge: true }); b.box('slab', -14, 0, 4.8, 2.6, 0.9, 1.2, { tint: STEEL, edge: true }); b.box('slab', -14.1, 0.9, 4.8, 2.3, 0.3, 1.1, { ghost: true, tint: STEEL, edge: true });
    b.cyl('coil', -7.8, 0, -4, 0.75, 1.15, { seg: 22 }); b.box('boxcar', -3.2, 0, 4.9, 2.2, 1.2, 1.2, { tint: CREAM, edge: true }); b.box('steel', -20.6, 0, -2.6, 1.4, 2, 2.4, { tint: MINT, edge: true }); b.box('boxcar', -19, 0, -10.6, 1.3, 1.3, 1.3, { tint: own, edge: true }); b.box('boxcar', 18.4, 0, -11.7, 2.2, 2.2, 1.6, { tint: own, edge: true }); b.box('slab', 2.4, 0, -8.5, 1.8, 1, 0.9, { tint: STEEL, edge: true });
    for (const z of [-3.4, 3.4]) b.lamp(-6.4, 2.7, z * 0.4, WARN, 1.5, 0.1);
    const E = -H; b.spawn(-20.6, -11.6, E).spawn(-20.6, -8.8, E).spawn(-18.6, -4.6, E).spawn(-18.6, 1.6, E).spawn(-18.8, 5.8, E).spawn(-14.6, 11.4, E).spawn(-20.6, 12, E).spawn(-20.6, 0.6, E, 3.4).spawn(-14, 0, E);
    b.zone(-12.6, 0.4, 2.8, 2.2); b.pickup(0, -10.5, 0.1, 45); b.pickup(-19.6, 3.6, 3.4, 60);
  });
  // the two big presses in the middle, with the shield under them
  press(b, -3.2, 0, 1.9, 1.9, 7, 1.5); press(b, 3.2, 0, 1.9, 1.9, 7, 5); b.pickup(-3.2, 0, 0, 30); b.pickup(3.2, 0, 0, 30);
  b.twice(() => { for (const s of [-1, 1]) b.box('girder', -3.2 - 2.2, 0, s * 2.2, 0.42, 7.6, 0.42, { tint: NAVY, edge: true }); b.box('girder', -1, 0, -2.2, 0.42, 7.6, 0.42, { tint: NAVY, edge: true }); b.span('girder', -5.5, -0.9, 7, 7.5, -2.5, 2.5, { ghost: true, tint: NAVY, lm: 0.4 }); });
  void LIGHT; b.zone(0, 0, 4.6, 2.4); b.zones.unshift(b.zones.pop()!);
  return b.done('presshall', 'Press Hall', 'A stamping line that never stops. The quick ways through are under presses, and the floor belts carry you along.', false, [-22.5, -13.5, 22.5, 13.5], 8.2, {
    skyTop: [0.1, 0.14, 0.2], skyHorizon: [0.1, 0.14, 0.2], ground: [0.1, 0.1, 0.1], fog: 0x8fa3a8, fogDensity: 0.007, exposure: 0.95, bloom: 0.2, sky: 'hall', sound: 'foundry', density: 6,
  });
}
