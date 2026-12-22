import { ALL, Builder, LIGHT, MOVE, SIGHT } from './builder.ts';
import type { MapDef } from './types.ts';

const SEE = MOVE; // rails: stop bodies, not bullets or sight
const W = 'gridwall', B = 'gridbox';

/** Open-air dye yard at midday. Half a turn gives the same layout, so neither side has an edge. */
export function dyeYard(): MapDef {
  const b = new Builder(), E = -Math.PI / 2;
  b.span('grid', -21, 21, -1, 0, -14, 14, { skip: '-y' });
  b.twice(() => {
    b.span(W, -21.5, 21.5, 0, 6, -14.5, -14).span(W, -21.5, -21, 0, 6, -14, 14);
    workshop(b); store(b); yard(b);
    // middle
    b.cyl(B, -5.2, 0, 5.2, 1.15, 1.35).cyl(B, -5.4, 0, -7, 1.15, 1.35).cyl(B, -3.1, 0, -8.6, 0.95, 1.35).cyl(B, -5.2, 0, 11.6, 1.15, 1.35);
    b.span(B, -1.7, 1.7, 0, 2.3, -10.9, -9.7, { edge: true });
    for (const z of [-2.2, 2.2]) b.span(W, -2.4, -2, 0, 3, z - 0.2, z + 0.2);
    // bridge from this roof to the tower deck
    b.span(B, -8, -2.4, 2.95, 3.2, -2, -0.4);
    rail(b, -8, -2.4, -2, 3.2, 'x'); rail(b, -8, -2.4, -0.4, 3.2, 'x');
    rail(b, -2.4, 2.4, -2.35, 3.2, 'x'); rail(b, -0.4, 2.4, -2.35, 3.2, 'z');
    b.spawn(-19.6, -12.4, E).spawn(-19.6, -8.4, E).spawn(-19.6, -3.6, E).spawn(-19.6, 1, E).spawn(-19.6, 5.6, E).spawn(-19.6, 12, E).spawn(-17, -1.6, E).spawn(-12.8, 13.2, E).spawn(-14.4, -9.4, E).spawn(-17, 8.6, E);
    b.zone(0, -9.6, 3.6, 3); b.pickup(0, -12.8, 0, 40);
  });
  b.span(B, -2.4, 2.4, 2.95, 3.2, -2.4, 2.4);
  b.cyl(B, 0, 0, 0, 1.6, 1.35).box(B, 0, 3.2, 0, 1, 1.2, 1);
  b.pickup(1.5, 1.5, 3.2, 60);
  b.zone(0, 0, 4, 3.6); b.zones.unshift(b.zones.pop()!);
  return b.done('dyeyard', 'Dye Yard', 'Open yard at midday. Vats of colour, hung cloth you can run through and rooftops either side.', false, [-21, -14, 21, 14], 9, {
    sun: { dir: [0.35, 0.8, 0.48], color: [5.2, 4.7, 3.9], soft: 0.02 }, skyTop: [0.13, 0.34, 0.78], skyHorizon: [0.62, 0.76, 0.92], ground: [0.4, 0.36, 0.3],
    fog: 0xb9d3e6, fogDensity: 0.0025, exposure: 0.8, bloom: 0.12, sky: 'plain', sound: 'town', density: 7,
  });
}
/** Two rooms below with windows and doors on every side, a roof you can fight from above. */
function workshop(b: Builder): void {
  const x0 = -15.5, x1 = -8, z0 = -10.5, z1 = 2, t = 0.3, h = 2.95;
  // east wall, facing the vats
  wall(b, 'z', x1 - t, x1, z0, z1, h, [[-9.7, -7.9, 1], [-7.2, -5.6, 0], [-3.6, -0.6, 1]]);
  wall(b, 'x', z1 - t, z1, x0, x1, h, [[-13.6, -12, 0], [-11, -9, 1]]);
  wall(b, 'x', z0, z0 + t, x0, x1, h, [[-14.7, -13.1, 0]]);
  wall(b, 'z', x0, x0 + t, z0, z1, h, [[-9, -7.4, 0]]);
  wall(b, 'x', -5.3, -5.05, x0 + t, x1 - t, h, [[-12.2, -10.4, 0]]);
  b.span(B, -10.6, -8.9, 0, 1.05, -10, -9.1).span(B, -11, -9.6, 0, 1.05, -2.7, -1.4);
  // roof with a stair well at the west side
  b.span(W, x0 + 1.9, x1, h, h + 0.25, z0, z1).span(W, x0, x0 + 1.9, h, h + 0.25, z0, -4.7).span(W, x0, x0 + 1.9, h, h + 0.25, -0.2, z1);
  b.stairs(B, x0 + t + 0.8, 0, -2.45, 4.5, 3.2, 1.6, { yaw: E90 });
  // parapets, open at the bridge and at the outside stair
  for (const [a, c] of [[z0, -2], [-0.4, z1]]) b.span(W, x1 - 0.22, x1 - 0.02, 3.2, 4.2, a, c);
  b.span(W, x0, x1, 3.2, 4.2, z1 - 0.22, z1 - 0.02).span(W, x0 + 0.02, x0 + 0.22, 3.2, 4.2, z0, z1);
  b.span(W, -12.5, x1, 3.2, 4.2, z0 + 0.02, z0 + 0.22).span(W, x0, -13.9, 3.2, 4.2, z0 + 0.02, z0 + 0.22);
  rail(b, -4.7, -0.2, x0 + 1.9, 3.2, 'z');
  b.span(B, -11.6, -10, 3.2, 4.3, -6.4, -5);
  // outside stair up from the lane, with a landing over the door
  b.stairs(B, -10.35, 0, -11.3, 4.3, 3.2, 1.5, { yaw: Math.PI });
  b.span(B, -14.9, -12.5, 2.95, 3.2, -12.05, z0); b.span(W, -14.9, -14.7, 0, 2.95, -12.05, -11.85);
  rail(b, -14.9, -12.5, -12.05, 3.2, 'x'); rail(b, -12.05, z0, -14.9, 3.2, 'z');
}
const E90 = -Math.PI / 2;
/** Small pigment store in the far corner of the drying yard. */
function store(b: Builder): void {
  const x0 = -14.5, x1 = -8.4, z0 = 9.4, t = 0.3, h = 3;
  wall(b, 'x', z0, z0 + t, x0, x1, h, [[-13.6, -11.8, 1], [-10.7, -9.1, 0]]);
  wall(b, 'z', x0, x0 + t, z0, 14, h, [[10.6, 12.2, 0]]);
  wall(b, 'z', x1 - t, x1, z0, 14, h, [[10.6, 12.2, 0]]);
  b.span(W, x0, x1, h, h + 0.2, z0, 14).span(B, -12, -10.4, 0, 1.05, 12.2, 13.1);
}
/** Lines of drying cloth: they hide you, but bodies and bullets go straight through. */
function yard(b: Builder): void {
  for (const [x0, x1, z0, z1] of [[-14.2, -14.2, 3, 6], [-11.6, -11.6, 4.6, 8.2], [-9, -9, 2.9, 5.2], [-13.4, -10, 7, 7]]) cloth(b, x0, x1, z0, z1);
  b.span(B, -16.6, -15.4, 0, 1.2, 7.2, 9.2).span(B, -8.9, -7.9, 0, 1.2, 6.6, 8.2);
  // spawn side
  b.span(W, -16.3, -16, 0, 4.6, -12.6, -10.5);
  b.span(B, -18.2, -17, 0, 1.2, -6, -4.4).span(B, -21, -19.8, 0, 1.2, 8.4, 10).span(B, -18, -16.8, 0, 1.2, 3, 4.4);
}
function cloth(b: Builder, x0: number, x1: number, z0: number, z1: number): void {
  b.span('gridbox', x0 - 0.02, x1 + 0.02, 0.35, 2.5, z0 - 0.02, z1 + 0.02, { blocks: SIGHT | LIGHT });
}
/** Straight wall with openings: [from, to, 1 for a window or 0 for a door]. */
function wall(b: Builder, along: 'x' | 'z', a0: number, a1: number, s0: number, s1: number, h: number, holes: number[][]): void {
  const put = (p: number, q: number, y0: number, y1: number) => { if (q - p > 0.01) along === 'x' ? b.span(W, p, q, y0, y1, a0, a1) : b.span(W, a0, a1, y0, y1, p, q); };
  let at = s0; for (const [p, q, win] of holes) { put(at, p, 0, h); put(p, q, 2.4, h); if (win) put(p, q, 0, 1); at = q; } put(at, s1, 0, h);
}
function rail(b: Builder, p: number, q: number, at: number, y: number, along: 'x' | 'z'): void {
  if (along === 'x') b.span('rail', p, q, y, y + 1, at - 0.04, at + 0.04, { blocks: SEE }); else b.span('rail', at - 0.04, at + 0.04, y, y + 1, p, q, { blocks: SEE });
}
void ALL;
