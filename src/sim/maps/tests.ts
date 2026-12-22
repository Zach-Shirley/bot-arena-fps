import { Builder } from './builder.ts';
import type { Look, MapDef } from './types.ts';

const plain: Look = { sun: { dir: [0.45, 0.8, 0.35], color: [2.2, 2.0, 1.8], soft: 0.03 }, skyTop: [0.32, 0.4, 0.55], skyHorizon: [0.7, 0.72, 0.78], ground: [0.3, 0.3, 0.32], fog: 0x9aa3b2, fogDensity: 0.004, exposure: 0.95, bloom: 0.15, sky: 'plain', sound: 'plain', density: 5 };

/** Test map 1: every movement case in one yard. */
export function movementYard(): MapDef {
  const b = new Builder();
  b.span('grid', -20, 20, -1, 0, -16, 16);
  for (const s of [-1, 1]) { b.span('gridwall', -20, 20, 0, 5, s * 16, s * 16.5); b.span('gridwall', s * 20, s * 20.5, 0, 5, -16.5, 16.5); }
  // step heights 0.2 to 1.4
  for (let i = 0; i < 6; i++) b.span('gridbox', -18 + i * 2.4, -16 + i * 2.4, 0, 0.2 + i * 0.22, -15, -12, { edge: true });
  // stairs and ramp up to a bridge
  b.stairs('gridbox', -9, 0, 0, 6, 3, 3, { yaw: 0 });
  b.span('gridbox', -6, 6, 2.7, 3, -1.5, 1.5, { edge: true });
  b.ramp('gridbox', 9, 0, 0, 6, 3, 3, { yaw: Math.PI });
  b.span('gridwall', -0.3, 0.3, 0, 2.7, -1.5, 1.5);
  // narrow gaps: 0.8, 1.0, 1.2, 1.5 m
  let x = 4; for (const g of [0.85, 1, 1.2, 1.5]) { b.span('gridwall', x, x + 1.6, 0, 3, 6, 6.4); x += 1.6 + g; }
  b.span('gridwall', x, x + 1.4, 0, 3, 6, 6.4);
  // turned boxes, posts and a crate pile to climb
  b.box('gridbox', -12, 0, 8, 3, 1.1, 2, { yaw: 0.5, edge: true }).box('gridbox', -7, 0, 10, 2, 2.4, 2, { yaw: -0.7, edge: true });
  for (let i = 0; i < 5; i++) b.cyl('gridwall', -2 + i * 1.7, 0, 11 + (i % 2) * 1.6, 0.3, 3);
  b.box('gridbox', 14, 0, -11, 2.4, 1.2, 2.4, { edge: true }).box('gridbox', 16.4, 0, -11, 2.4, 2.4, 2.4, { edge: true }).box('gridbox', 16.4, 0, -13.4, 2.4, 3.6, 2.4, { edge: true });
  b.ramp('gridbox', 3, 0, -10, 5, 1.6, 4, { yaw: Math.PI / 2 });
  for (const [sx, sz, y] of [[-17, 13, Math.PI], [17, 13, 0], [-17, -9, Math.PI], [17, -6, Math.PI / 2], [0, 6, 0], [0, -6, Math.PI], [-17, 3, -Math.PI / 2], [10, 13, 0]] as const) b.spawn(sx, sz, y, 0, sx < 0 ? 0 : 1);
  b.zone(0, 0, 3, 3, 0); b.zone(12, 10, 3, 3); b.zone(-12, 5, 3, 3); b.pickup(0, 0, 3);
  return b.done('yard', 'Movement Yard', 'Plain test map: steps, stairs, ramps, gaps and crates.', true, [-20.5, -16.5, 20.5, 16.5], 12, plain);
}

/** Test map 2: open lanes with cover at measured distances, the same from both ends. */
export function aimRange(): MapDef {
  const b = new Builder();
  b.span('grid', -26, 26, -1, 0, -11, 11);
  for (const s of [-1, 1]) { b.span('gridwall', -26, 26, 0, 5, s * 11, s * 11.5); b.span('gridwall', s * 26, s * 26.5, 0, 5, -11.5, 11.5); }
  b.twice(() => {
    b.span('gridwall', -16, -8, 0, 3, -4.2, -3.8).span('gridwall', -16, -8, 0, 3, 3.8, 4.2);
    b.box('gridbox', -20, 0, 0, 1, 1.2, 3, { edge: true }).box('gridbox', -5, 0, -1.4, 1.2, 1.2, 2.2, { edge: true });
    b.box('gridbox', -12, 0, -7.6, 1.2, 2.4, 1.2, { edge: true }).box('gridbox', -6, 0, 7, 2.4, 1.2, 1.2, { edge: true }).box('gridbox', -18, 0, 7.5, 1.2, 1.2, 1.2, { edge: true });
    b.spawn(-24, 0, -Math.PI / 2).spawn(-24, 7, -Math.PI / 2).spawn(-24, -7, -Math.PI / 2).spawn(-12, 9, -Math.PI / 2).spawn(-15, 0, -Math.PI / 2);
    b.zone(-8, 8, 2.5, 2.2);
  });
  b.zone(0, 0, 3.4, 3); b.zones.unshift(b.zones.pop()!);
  b.pickup(0, 0);
  return b.done('range', 'Aim Range', 'Plain test map: straight lanes and cover, the same from both ends.', true, [-26.5, -11.5, 26.5, 11.5], 12, plain);
}
