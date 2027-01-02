import { Builder } from './builder.ts';
import type { MapDef, V3 } from './types.ts';
import { Rng } from '../rng.ts';

const PI = Math.PI, H = PI / 2, AMBER: V3 = [1, 0.6, 0.24], TEAL: V3 = [0.16, 0.9, 0.82], DAY: V3 = [0.62, 0.8, 1], C = 2.5, TOP = 4.3, TIMBER = 0x8a6238;
/** One letter per square: # rock, . floor, o a lantern hangs here, t teal crystals on the rock nearby, L low rubble. The other half is this one turned round. */
const HALF = [
  '####################',
  '#o...##..t...##...o#',
  '#.##.....##.....##.#',
  '#.##.##o#..#o##.##.#',
  '#....##......##....#',
  '##.#....#..#....#.##',
  '#t..L#....L...#...t#'];
const GRID = [...HALF, ...[...HALF].reverse().map((r) => [...r].reverse().join(''))], NX = 20, NZ = 14;
const X = (i: number) => (i - NX / 2) * C, Z = (j: number) => (j - NZ / 2) * C;

/** Old workings with long dark stretches between the lanterns. Bots see no better in the dark than you do. */
export function deepMine(): MapDef {
  const b = new Builder(), r = new Rng(4711); b.dark = true;
  b.span('gravel', X(0), X(NX), -1, 0, Z(0), Z(NZ), { skip: '-y' }); b.span('rock', X(0), X(NX), TOP, TOP + 1.4, Z(0), Z(NZ), { hidden: true });
  const rock = (i: number, j: number) => i < 0 || j < 0 || i >= NX || j >= NZ || GRID[j][i] === '#';
  // rock in long merged blocks so walls stay whole
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { if (!rock(i, j) || (i && rock(i - 1, j))) continue; let e = i; while (e < NX && rock(e, j)) e++; b.span('rock', X(i), X(e), 0, TOP, Z(j), Z(j + 1)); }
  // ceiling, left open over the middle where daylight falls in
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (!rock(i, j) && !(i >= 9 && i <= 10 && j >= 6 && j <= 7)) b.quad('rock', [X(i), TOP - 0.02 - r.next() * 0, Z(j)], [C, 0, 0], [0, 0, C], { lm: 0.6 });
  b.span('rock', X(9) - 0.5, X(9), TOP - 0.3, 9, Z(6), Z(8), { ghost: true, lm: 0.5 }); b.span('rock', X(11), X(11) + 0.5, TOP - 0.3, 9, Z(6), Z(8), { ghost: true, lm: 0.5 }); b.span('rock', X(9), X(11), TOP - 0.3, 9, Z(6) - 0.5, Z(6), { ghost: true, lm: 0.5 }); b.span('rock', X(9), X(11), TOP - 0.3, 9, Z(8), Z(8) + 0.5, { ghost: true, lm: 0.5 });
  b.lamp(0, 8.2, 0, DAY, 150, 0.8, [0, -1, 0], 0.42);
  b.twice(() => {
    for (let j = 0; j < NZ / 2; j++) for (let i = 0; i < NX; i++) {
      const c = GRID[j][i], x = X(i) + C / 2, z = Z(j) + C / 2; if (c === '#') continue;
      // boulders along the foot and head of the walls break up the straight edges
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rock(i + di, j + dj)) for (let k = 0; k < 2; k++) { const s = (r.next() - 0.5) * C * 0.9, w = 0.3 + r.next() * 0.45, y = k ? 2.4 + r.next() * 1.7 : -0.12, px = x + di * (C / 2 + 0.05) + (dj ? s : 0), pz = z + dj * (C / 2 + 0.05) + (di ? s : 0); b.box('rock', px, y, pz, w + 0.3, w * 0.8, w, { ghost: true, yaw: r.next() * 3, lm: 0.6, edge: true }); }
      if (c === 'o') { b.tube('iron', [x, TOP - 1.25, z], [0, 1, 0], 1.25, 0.015, 0.015, { seg: 4, lm: 0.3 }); b.cyl('iron', x, TOP - 1.3, z, 0.16, 0.05, { ghost: true }); b.cyl('lanternglow', x, TOP - 1.56, z, 0.09, 0.24, { ghost: true }); b.cyl('iron', x, TOP - 1.62, z, 0.14, 0.05, { ghost: true }); b.lamp(x, TOP - 1.5, z, AMBER, 17, 0.1); }
      if (c === 't') for (const [di, dj] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (rock(i + di, j + dj)) { const px = x + di * C * 0.46, pz = z + dj * C * 0.46; for (let k = 0; k < 7; k++) { const a = r.next() * 6.28, l = 0.25 + r.next() * 0.55; b.tube('crystal', [px + (dj ? (r.next() - 0.5) * 1.6 : 0), 0.2 + r.next() * 1.5, pz + (di ? (r.next() - 0.5) * 1.6 : 0)], [-di * 0.7 + Math.cos(a) * 0.5, 0.5 + r.next() * 0.5, -dj * 0.7 + Math.sin(a) * 0.5], l, 0.07, 0.01, { seg: 6, lm: 0.4 }); } b.lamp(px - di * 0.7, 1.3, pz - dj * 0.7, TEAL, 5, 0.35); break; }
      if (c === 'L') { b.box('rock', x, 0, z, 1.5, 1.1, 1.1, { edge: true, yaw: 0.4 }); b.box('rock', x + 0.5, 0, z + 0.55, 0.8, 0.6, 0.7, { edge: true, yaw: 1.1 }); }
    }
    // pit props
    for (const [i, j, across] of [[2, 1, 1], [1, 3, 0], [7, 4, 1], [4, 3, 0], [12, 4, 1], [18, 3, 0], [15, 2, 1], [6, 2, 1], [16, 4, 1], [2, 6, 1], [15, 6, 1]] as const) {
      const x = X(i) + C / 2, z = Z(j) + C / 2, o = C / 2 - 0.16, t = { tint: TIMBER, edge: true }; for (const s of [-1, 1]) { b.box('wood', across ? x : x + s * o, 0, across ? z + s * o : z, 0.26, TOP - 0.3, 0.26, t); b.tube('wood', [across ? x : x + s * o, 3.1, across ? z + s * o : z], across ? [0, 0.75, -s * 0.66] : [-s * 0.66, 0.75, 0], 0.95, 0.07, 0.07, { seg: 6, tint: TIMBER, lm: 0.5 }); } b.box('wood', x, TOP - 0.38, z, across ? 0.3 : C, 0.3, across ? C : 0.3, { ...t, ghost: true });
    }
    // ore tub on its rails, barrels and a tool box
    for (const z of [-1.9, -0.9]) b.span('steel', X(1), X(5), 0, 0.05, z - 0.04, z + 0.04, { ghost: true, lm: 0.3 }); b.box('furnace', X(3) + 0.3, 0.2, -1.4, 1.8, 0.95, 1.15, { edge: true }); b.box('gravel', X(3) + 0.3, 1.15, -1.4, 1.6, 0.14, 0.95, { ghost: true }); for (const s of [-0.6, 0.6]) for (const q of [-0.5, 0.5]) b.tube('iron', [X(3) + 0.3 + s, 0.2, -1.4 + q - 0.05], [0, 0, 1], 0.1, 0.19, 0.19, { seg: 10, caps: 3 });
    b.cyl('barrel', X(9) - 0.5, 0, Z(1) + 0.6, 0.36, 1.05).cyl('barrel', X(9) + 0.3, 0, Z(1) + 0.5, 0.36, 1.05); b.box('wood', X(8) + 0.1, 0, Z(5) - 0.7, 1.3, 1.15, 1, { tint: TIMBER, edge: true });
    for (const [x, z] of [[X(6) + 1.9, Z(4) + 0.6], [X(16) + 1, Z(1) + 1.1]]) b.box('wood', x, 0, z, 1.1, 1.1, 1, { tint: TIMBER, edge: true, yaw: 0.3 });
    const at = (i: number, j: number, yaw: number) => b.spawn(X(i) + C / 2, Z(j) + C / 2, yaw); at(1, 1, -H); at(1, 4, -H); at(3, 1, -H); at(1, 2, PI); at(2, 6, -H); at(4, 4, -H); at(6, 5, -H); at(8, 1, PI); at(18, 1, H); at(12, 1, PI);
    b.zone(X(9), Z(1) + C / 2, 2.4, 1.2); b.pickup(X(10), Z(3) + C / 2, 0, 45); b.pickup(X(17) + C / 2, Z(4) + C / 2, 0, 60);
  });
  b.zone(0, 0, 4, 2.4); b.zones.unshift(b.zones.pop()!);
  return b.done('deepmine', 'Deep Mine', 'Dark tunnels with a few lanterns. Stay out of the light and nobody can see you, until you shoot.', false, [-25, -17.5, 25, 17.5], 9, {
    skyTop: [0.3, 0.45, 0.7], skyHorizon: [0.3, 0.45, 0.7], ground: [0.01, 0.01, 0.01], fog: 0x0a0c10, fogDensity: 0.022, exposure: 1.25, bloom: 0.32, sky: 'night', sound: 'foundry', density: 5,
  });
}
