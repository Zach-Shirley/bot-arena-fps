import { ALL, Builder, LIGHT, MOVE, SHOT } from './builder.ts';
import type { MapDef, V3 } from './types.ts';

const HOT: V3 = [1, 0.36, 0.09], WARM: V3 = [1, 0.72, 0.42], COOL: V3 = [0.45, 0.66, 1], RED: V3 = [1, 0.12, 0.06];
const SEE = MOVE | LIGHT; // rails: stop bodies, not bullets or sight

/** Compact foundry hall. Turning it half a circle gives the same map, so neither side has an edge. */
export function steelworks(): MapDef {
  const b = new Builder();
  b.span('concrete', -24, 24, -1, 0, -16, 16, { skip: '-y' });

  b.twice(() => {
    // ---- shell ----
    b.span('brick', -24, 24, 0, 5.2, -16, -15, { lm: 0.8 });
    b.span('corrugated', -24, 24, 5.2, 10, -16, -15.1, { lm: 0.5 });
    b.span('beam', -23, 23, 5.1, 5.35, -15.12, -14.88, { ghost: true, lm: 0.6 });
    b.span('brick', -24, -23, 0, 5.2, -15, 15, { lm: 0.8 });
    b.span('corrugated', -24, -23.1, 5.2, 10, -15, 15, { lm: 0.5 });
    // roof with a long skylight either side of the ridge
    b.span('corrugated', -24, 24, 10, 10.2, -16, -9.5, { lm: 0.4 });
    b.span('corrugated', -24, 24, 10, 10.2, -6.2, 0, { lm: 0.4 });
    for (let x = -21; x <= 21; x += 6) b.span('beam', x - 0.06, x + 0.06, 9.85, 10.1, -9.5, -6.2, { ghost: true, lm: 0.4 });
    b.quad('skyglass', [-24, 10.12, -6.2], [48, 0, 0], [0, 0, -3.3], { lm: 0.2 });
    // roof trusses
    for (const x of [-18, -9]) {
      b.span('beam', x - 0.12, x + 0.12, 8.3, 8.55, -15.1, 15.1, { lm: 0.5, blocks: LIGHT });
      b.span('beam', x - 0.12, x + 0.12, 9.6, 9.85, -15.1, 15.1, { lm: 0.4, ghost: true });
      for (let z = -13.5; z < 14; z += 3) for (const s of [-1, 1]) b.tube('beam', [x, 8.5, z], [0, 1.15 / 1.9, (s * 1.5) / 1.9], 1.9, 0.055, 0.055, { seg: 6, lm: 0.4 });
    }
    b.span('beam', -0.12, 0.12, 8.3, 8.55, -15.1, 0, { lm: 0.5, blocks: LIGHT });
    // columns against the walls
    for (const x of [-18, -9, 0]) {
      b.span('beam', x - 0.22, x + 0.22, 0, 8.3, -15, -14.72, { edge: true, lm: 0.7 });
      b.span('hazard', x - 0.24, x + 0.24, 0, 0.9, -15, -14.7, { ghost: true, lm: 0.7 });
    }

    // ---- home bay: a covered loading area behind a wall with three ways out ----
    const X0 = -16.75, X1 = -16.25;
    for (const [z0, z1] of [[-15, -12.6], [-9.6, -1.4], [2.0, 8.4], [11.4, 15]]) b.span('plaster', X0, X1, 0, 4.2, z0, z1);
    for (const [z0, z1] of [[-12.6, -9.6], [-1.4, 2.0], [8.4, 11.4]]) {
      b.span('plaster', X0, X1, 2.9, 4.2, z0, z1);
      b.span('hazard', X0 - 0.04, X1 + 0.04, 2.72, 2.9, z0, z1, { ghost: true });
      for (const z of [z0, z1]) b.span('beam', X0 - 0.05, X1 + 0.05, 0, 2.9, z - 0.09, z + 0.09, { ghost: true, edge: true });
    }
    b.span('concrete', -23, -16.1, 4.2, 4.5, -15, 15, { lm: 0.7 });
    b.span('hazard', -16.14, -16.06, 4.2, 4.5, -15, 15, { ghost: true, lm: 0.6 });
    for (const z of [-7.5, 5]) b.span('beam', -20.2, -19.8, 0, 4.2, z - 0.2, z + 0.2, { edge: true });
    b.box('crate', -21.9, 0, -13.8, 2, 1.2, 1.6, { edge: true }).box('crate', -21.8, 1.2, -13.9, 1.3, 1, 1.2, { edge: true, yaw: 0.2 });
    b.box('crate', -22, 0, 1.5, 1.4, 1.2, 2.4, { edge: true });
    b.box('crate', -19.3, 0, 13.9, 2.2, 1.2, 1.5, { edge: true, tint: 0x8a9aa8 });
    b.cyl('drum', -18, 0, -14.2, 0.34, 0.95).cyl('drum', -17.4, 0, -13.7, 0.34, 0.95).cyl('drum', -22.4, 0, 9.4, 0.34, 0.95);
    b.span('steel', -23, -22.3, 0, 2.1, -6.5, -3.2, { edge: true, tint: 0x7d2320 }); // lockers
    for (let z = -5.95; z < -3.4; z += 0.55) b.span('dark', -22.31, -22.28, 0.1, 2, z - 0.01, z + 0.01, { ghost: true, lm: 0.4 });
    for (const z of [-11, -2.2, 6.5]) this_lamp(b, -19.8, 4.12, z);

    // ---- control room in this side's far lane, with a walkway over it ----
    const c0 = -12.6, c1 = -7, d0 = -15, d1 = -10.2, h = 3.2;
    b.span('panel', c0, c0 + 0.25, 0, h, -11.6, d1).span('panel', c0, c0 + 0.25, 0, h, -13.4, -13.05).span('panel', c0, c0 + 0.25, 2.3, h, -13.05, -11.6);
    b.span('panel', c1 - 0.25, c1, 0, h, d0, -13.9).span('panel', c1 - 0.25, c1, 0, h, -12.3, d1).span('panel', c1 - 0.25, c1, 2.3, h, -13.9, -12.3);
    b.span('panel', c0 + 0.25, c1 - 0.25, 0, 1.05, d1 - 0.25, d1).span('panel', c0 + 0.25, c1 - 0.25, 2.35, h, d1 - 0.25, d1);
    for (const x of [c0 + 0.25, -9.8, c1 - 0.43]) b.span('beam', x, x + 0.18, 1.05, 2.35, d1 - 0.22, d1 - 0.03);
    b.span('steel', c0 + 0.2, c1 - 0.2, 1.02, 1.08, d1 - 0.4, d1 + 0.08, { ghost: true, edge: true });
    b.span('grate', c0, c1, h, h + 0.2, -13.4, d1).span('grate', c0, c1, h, h + 0.2, d0, -13.4);
    b.span('steel', -11.4, -8.4, 0, 0.95, -14.9, -14.1, { edge: true, tint: 0x59636b }); // control desk
    for (const x of [-11, -10.2, -9.4, -8.8]) b.span('screen', x - 0.28, x + 0.28, 1.05, 1.55, -14.9, -14.84, { ghost: true, tint: x < -10 ? 0xffa040 : 0x60c0ff });
    b.lamp(-9.9, 3.05, -12.6, WARM, 9, 0.3).span('lampglow', -10.5, -9.3, 3.14, 3.19, -12.75, -12.45, { ghost: true, lm: 0.3 });
    // stairs up beside it and a walkway along the wall that comes down on the far side
    b.stairs('grate', -14.55, 0, -14.2, 3.9, 3.4, 1.6);
    b.span('grate', -7, 3, 3.25, 3.4, -15, -13.4);
    for (const x of [-4, 0.5, 2.9]) b.span('beam', x - 0.1, x + 0.1, 0, 3.25, -13.55, -13.35, { edge: true });
    b.stairs('grate', 5.2, 0, -14.2, 4.4, 3.4, 1.6, { yaw: Math.PI });
    rail(b, -7, 3, -13.4, 3.4); rail(b, -12.6, -8.6, -10.25, 3.4);
    b.span('panel', -12.6, -12.45, 3.4, 4.3, -13.3, -10.2, { edge: true });

    // ---- the other lane: steel coils and slab stacks ----
    coil(b, -11.6, 9.6, 0, 1.15); coil(b, -11.6, 9.6, 1.3, 1.1); coil(b, -12.2, 13.4, 0, 1.15); coil(b, -9, 12.6, 0, 1.15);
    slabs(b, -5.2, 0, 9.2, 3.2, 1.6, 4, 0.06); slabs(b, -14.2, 0, 13.9, 1.4, 1.8, 6, 0);
    b.cyl('drum', -7.3, 0, 9.3, 0.34, 0.95).cyl('drum', -13.7, 0, 9.6, 0.34, 0.95, { tint: 0x9c2a20 });

    // work lights over the coils and by the stairs, so nobody hides in plain dark
    for (const [x, z] of [[-11.8, 14.7], [-5, 14.7], [-3, -14.7]]) { b.lamp(x, 3.9, z - Math.sign(z) * 0.5, WARM, 15, 0.25); b.span('lampglow', x - 0.5, x + 0.5, 3.9, 4.05, Math.min(z, z + Math.sign(z) * 0.12), Math.max(z, z + Math.sign(z) * 0.12), { ghost: true, lm: 0.3 }); }

    // ---- machines that split the lanes ----
    mill(b, -9.4, 6.1); press(b, -9, -6.6);
    b.box('crate', -12.4, 0, -0.1, 1.4, 1.2, 2.6, { edge: true }).box('crate', -12.4, 1.2, 0.5, 1.2, 1.1, 1.2, { edge: true, yaw: 0.15, tint: 0x9aa6b0 });
    // roof columns near the middle
    b.span('beam', -6, -5.3, 0, 8.3, 7, 7.7, { edge: true }).span('hazard', -6.03, -5.27, 0, 1, 6.97, 7.73, { ghost: true });

    // ---- casting platform ----
    b.ramp('plate', -7.1, 0, -2.3, 4.2, 1.1, 2.8);
    b.span('plaster', -5, -4.75, 1.1, 2.1, 0.1, 4, { edge: true });
    b.span('hazard', -5.03, -4.72, 2.1, 2.16, 0.1, 4, { ghost: true });
    b.box('crate', -2.9, 1.1, 3.3, 1.2, 1.1, 1.2, { edge: true, tint: 0x8a9aa8 });
    b.box('crate', -5.9, 0, 3.1, 1.2, 1.05, 1.5, { edge: true });

    // hot metal running under a grid across this lane, and a ladle hanging above it
    b.quad('molten', [-0.65, 0.012, -4], [1.3, 0, 0], [0, 0, -9.4]);
    for (let z = -4.2; z > -13.4; z -= 0.42) b.span('dark', -0.75, 0.75, 0.004, 0.034, z - 0.05, z + 0.05, { ghost: true, lm: 0.5 });
    for (const s of [-1, 1]) b.span('steel', s * 0.75 - 0.08, s * 0.75 + 0.08, 0, 0.05, -13.4, -4, { ghost: true, lm: 0.7 });
    for (const z of [-5.5, -8, -10.5, -12.8]) b.lamp(0, 0.35, z, HOT, 5, 0.5);
    ladle(b, 0, 5.1, -9.2);

    // lights
    for (const x of [-13.8, -4.6]) { b.lamp(x, 7.6, 0, WARM, 42, 0.35, [0, -1, 0], 1.0); shade(b, x, 7.75, 0); }
    for (const x of [-9.6, 9.4]) { b.lamp(x, 7.6, -8.8, x < 0 ? WARM : COOL, 34, 0.35, [0, -1, 0], 1.0); shade(b, x, 7.75, -8.8); }
    b.lamp(-16, 3.6, 0.3, RED, 5, 0.1); b.ball('redglow', [-16.12, 3.6, 0.3], 0.1, { lm: 0.2 });
    b.lamp(-16, 3.6, -11.1, RED, 5, 0.1); b.ball('redglow', [-16.12, 3.6, -11.1], 0.1, { lm: 0.2 });

    // pipes
    b.pipe('pipe', [[-23, 6.4, -14.5], [-3, 6.4, -14.5], [-3, 9.6, -14.5]], 0.22, { lm: 0.6 });
    b.pipe('pipe', [[-23, 5.8, -14.55], [6, 5.8, -14.55], [6, 9.9, -14.55]], 0.13, { lm: 0.6, tint: 0xa03a28 });
    b.pipe('pipe', [[-22.6, 4.6, 8], [-22.6, 7.4, 8], [-22.6, 7.4, -9], [-22.6, 9.9, -9]], 0.3, { lm: 0.5 });
    b.pipe('pipe', [[-22.75, 3.7, -14.8], [-22.75, 3.7, 14.8]], 0.12, { lm: 0.6, tint: 0xa03a28 });

    // ---- where people start ----
    const E = -Math.PI / 2;
    b.spawn(-21, -10.8, E).spawn(-21, -1, E).spawn(-21, 3.6, E).spawn(-21, 10.8, E);
    b.spawn(-18.4, 7.6, Math.PI).spawn(-18.4, -5, 0);
    b.spawn(-17.7, -8.2, E).spawn(-17.8, 13.6, E).spawn(-9.8, -12.4, E).spawn(-7.4, 14.2, E);
    b.pickup(0, -3.15, 1.1, 40);
  });

  // ---- the furnace itself ----
  b.span('plate', -5, 5, 0, 1.1, -4, 4, { edge: true, skip: '-y' });
  b.span('hazard', -5.02, 5.02, 0.98, 1.105, -4.02, 4.02, { ghost: true, skip: '+y-y' });
  b.cyl('dark', 0, 1.1, 0, 2.25, 8.9, { hidden: true });
  b.lathe('furnace', 0, 1.1, 0, [[2.45, 0], [2.45, 0.5], [2.2, 0.7], [2.2, 3.3], [2.4, 3.45], [2.4, 3.75], [2.2, 3.9], [1.7, 6.2], [1.7, 9]], { seg: 28 });
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * (Math.PI / 4), c = Math.cos(a), s = Math.sin(a);
    b.box('molten', c * 2.2, 2.35, s * 2.2, 0.08, 0.75, 0.5, { ghost: true, yaw: -a, lm: 0.3 });
    b.box('steel', c * 2.22, 3.1, s * 2.22, 0.16, 0.1, 0.72, { ghost: true, yaw: -a, lm: 0.5 }).box('steel', c * 2.22, 2.25, s * 2.22, 0.16, 0.1, 0.72, { ghost: true, yaw: -a, lm: 0.5 });
    b.lamp(c * 2.75, 2.7, s * 2.75, HOT, 6.5, 0.3);
    b.tube('steel', [Math.cos(a + 0.39) * 2.28, 1.6, Math.sin(a + 0.39) * 2.28], [0, 1, 0], 3, 0.07, 0.07, { seg: 6, lm: 0.5 });
  }
  b.tube('molten', [0, 5.35, 0], [0, 1, 0], 0.3, 2.0, 1.97, { seg: 28, lm: 0.3 });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; b.lamp(Math.cos(a) * 2.5, 5.7, Math.sin(a) * 2.5, HOT, 9, 0.4); }

  b.zone(0, 0, 5, 4, 1.1); b.zone(0, -10.4, 3.6, 3); b.zone(0, 10.4, 3.6, 3);
  b.extra('sparks', 0, 5.6, 0).extra('embers', 0, 1, 0);
  return b.done('steelworks', 'Steelworks', 'Small foundry hall. Tight lanes round a live furnace, the same from both sides.', false, [-24, -16, 24, 16], 10.5, {
    skyTop: [0.1, 0.17, 0.34], skyHorizon: [0.3, 0.36, 0.5], ground: [0.05, 0.05, 0.05],
    fog: 0x1d1512, fogDensity: 0.009, exposure: 1.55, bloom: 0.26, sky: 'hall', sound: 'foundry', density: 9,
  });
}

function this_lamp(b: Builder, x: number, y: number, z: number): void {
  b.lamp(x, y - 0.12, z, WARM, 11, 0.4).span('lampglow', x - 0.09, x + 0.09, y - 0.06, y, z - 0.7, z + 0.7, { ghost: true, lm: 0.3 });
  b.span('steel', x - 0.16, x + 0.16, y - 0.02, y + 0.09, z - 0.8, z + 0.8, { ghost: true, lm: 0.4 });
}
function shade(b: Builder, x: number, y: number, z: number): void {
  b.lathe('steel', x, y, z, [[0.62, -0.05], [0.5, 0.2], [0.12, 0.42], [0.1, 0.8]], { seg: 14, lm: 0.4 });
  b.tube('lampglow', [x, y - 0.02, z], [0, -1, 0], 0.02, 0.5, 0.5, { seg: 14, caps: 2, lm: 0.3 });
  b.tube('dark', [x, y + 0.7, z], [0, 1, 0], 2, 0.02, 0.02, { seg: 5, lm: 0.2 });
}
function rail(b: Builder, x0: number, x1: number, z: number, y: number): void {
  b.span('rail', x0, x1, y, y + 1, z - 0.04, z + 0.04, { hidden: true, blocks: SEE & ~LIGHT });
  for (const h of [0.5, 1]) b.tube('rail', [x0, y + h, z], [1, 0, 0], x1 - x0, 0.03, 0.03, { seg: 6, lm: 0.5 });
  const n = Math.round((x1 - x0) / 1.3);
  for (let i = 0; i <= n; i++) b.tube('rail', [x0 + ((x1 - x0) * i) / n, y, z], [0, 1, 0], 1, 0.03, 0.03, { seg: 6, lm: 0.5 });
}
function coil(b: Builder, x: number, z: number, y: number, r: number): void {
  b.cyl('coil', x, y, z, r, 1.3, { hidden: true });
  b.lathe('coil', x, y, z, [[r - 0.03, 0], [r, 0.03], [r, 1.27], [r - 0.03, 1.3], [0.42, 1.3], [0.42, 1.1]], { seg: 24 });
  for (const h of [0.35, 0.95]) b.tube('dark', [x, y + h, z], [0, 1, 0], 0.07, r + 0.008, r + 0.008, { seg: 24, lm: 0.5 });
}
function slabs(b: Builder, x: number, y: number, z: number, sx: number, sz: number, n: number, twist: number): void {
  b.box('steel', x, y, z, sx, n * 0.3, sz, { hidden: true });
  for (let i = 0; i < n; i++) {
    b.box('slab', x, y + i * 0.3 + 0.06, z, sx, 0.24, sz, { ghost: true, edge: true, yaw: (i % 2 ? 1 : -1) * twist * 0.5, tint: i === n - 1 ? 0xb06a50 : 0x8b8480 });
    for (const s of [-1, 1]) b.box('wood', x + s * sx * 0.33, y + i * 0.3, z, 0.12, 0.06, sz * 0.96, { ghost: true, lm: 0.5 });
  }
}
/** Rolling mill: housings with rollers between. Blocks sight along the lane divide. */
function mill(b: Builder, x: number, z: number): void {
  b.box('steel', x, 0, z, 5, 0.7, 2.2, { edge: true, tint: 0x4c555c });
  for (const s of [-1.75, 1.75]) {
    b.box('panel', x + s, 0.7, z, 1.3, 2.5, 2.2, { edge: true });
    b.box('beam', x + s, 3.2, z, 1.5, 0.22, 2.4, { ghost: true, edge: true });
    b.tube('steel', [x + s, 3.4, z], [0, 1, 0], 0.7, 0.28, 0.24, { seg: 14, caps: 2, lm: 0.7 });
    b.box('hazard', x + s, 0.7, z, 1.32, 0.25, 2.22, { ghost: true });
  }
  for (const [y, r] of [[1.15, 0.42], [2.05, 0.42], [2.85, 0.3]] as const) b.tube('coil', [x - 1.1, y, z], [1, 0, 0], 2.2, r, r, { seg: 18 });
  b.box('steel', x, 0.7, z, 2.2, 2.5, 0.9, { hidden: true, blocks: ALL });
}
/** Stamping press with a hanging head. */
function press(b: Builder, x: number, z: number): void {
  b.box('steel', x, 0, z, 4.6, 1.05, 2, { edge: true, tint: 0x55606a });
  for (const s of [-1.9, 1.9]) b.box('panel', x + s, 1.05, z, 0.8, 2.5, 2, { edge: true });
  b.box('panel', x, 2.35, z, 3, 1.2, 1.7, { edge: true }).box('hazard', x, 2.3, z, 3.02, 0.18, 1.72, { ghost: true });
  b.box('beam', x, 3.55, z, 4.8, 0.3, 2.2, { edge: true });
  b.box('slab', x, 1.05, z, 2.4, 0.22, 1.2, { ghost: true, edge: true, tint: 0xc0603a });
  b.box('steel', x, 1.05, z + 0.85, 3, 1.3, 0.12, { edge: true, tint: 0x39424a }); // back plate stops sight through the gap
}
function ladle(b: Builder, x: number, y: number, z: number): void {
  b.lathe('furnace', x, y, z, [[0.75, 0], [1.05, 0.12], [1.3, 1.7], [1.42, 1.75], [1.42, 1.95], [1.26, 1.95], [1.2, 1.7]], { seg: 24, lm: 0.7 });
  b.tube('furnace', [x, y, z], [0, -1, 0], 0.01, 0.75, 0.75, { seg: 24, caps: 2, lm: 0.6 });
  b.tube('molten', [x, y + 1.7, z], [0, 1, 0], 0.01, 1.22, 1.22, { seg: 24, caps: 2, lm: 0.3 });
  for (const s of [-1, 1]) { b.span('steel', x + s * 1.5 - 0.09, x + s * 1.5 + 0.09, y + 0.9, y + 3.2, z - 0.16, z + 0.16, { ghost: true, edge: true, lm: 0.6 }); b.tube('steel', [x + s * 1.2, y + 1.1, z], [s, 0, 0], 0.5, 0.17, 0.17, { seg: 10, caps: 2, lm: 0.5 }); }
  b.span('beam', x - 1.7, x + 1.7, y + 3.1, y + 3.4, z - 0.2, z + 0.2, { ghost: true, edge: true, lm: 0.6 });
  b.lamp(x, y + 2.3, z, HOT, 12, 0.7); b.lamp(x, y - 0.4, z, HOT, 4, 0.5);
  b.shade(x - 1, x + 1, y + 0.1, y + 1.6, z - 1, z + 1);
}
export { SHOT };
