/** Where and how often do fights happen? Usage: heat.ts <map> [tdm|ffa|duel|koth] [matches] [level] [seed] */
import { constants, setPriority } from 'node:os';
import { loadMap } from '../src/sim/maps/index.ts';
import type { ModeId } from '../src/sim/world.ts';
import { match, play } from './sim.ts';
setPriority(constants.priority.PRIORITY_LOW);
const [map = 'dyeyard', mode = 'tdm'] = process.argv.slice(2), n = +(process.argv[4] ?? 12), level = +(process.argv[5] ?? 4), seed = +(process.argv[6] ?? 300);
const m = loadMap(map), C = 3, nx = Math.ceil((m.bounds[2] - m.bounds[0]) / C), nz = Math.ceil((m.bounds[3] - m.bounds[1]) / C), grid = () => new Float64Array(nx * nz), stay = grid(), hit = grid(), die = grid(), cell = (x: number, z: number) => Math.min(nz - 1, Math.max(0, Math.floor((z - m.bounds[1]) / C))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((x - m.bounds[0]) / C)));
/** Named parts of the dye yard, folded so both halves count together. */
const area = (x: number, y: number, z: number): string => { if (y > 2.5) return 'roofs, bridge and deck'; if (x > 0) { x = -x; z = -z; } if (x < -15.5) return 'home side'; if (x > -8) return Math.abs(z) > 8 ? 'lanes past the middle' : 'middle, round the vats'; return z < -10.5 ? 'lane beside the workshop' : z < 2 ? 'inside the workshops' : z < 9.4 ? 'drying yards' : 'inside the stores'; };
const parts = new Map<string, [number, number]>(), part = (k: string, i: 0 | 1) => { const v = parts.get(k) ?? [0, 0]; v[i]++; parts.set(k, v); };
const far: number[] = [], gap: number[] = []; let time = 0, kills = 0, up = 0, high = 0, quiet = 0, alive = 0;
for (let i = 0; i < n; i++) {
  const teams = mode === 'tdm' || mode === 'koth', who = Array.from({ length: mode === 'duel' ? 2 : teams ? 8 : 6 }, (_, k) => ({ level, team: k % 2 })), last: number[] = who.map(() => 0);
  const w = play(match(map, mode as ModeId, seed + i * 17, who), (q) => {
    for (const e of q.ents) if (e.alive) { stay[cell(e.x, e.z)]++; part(area(e.x, e.y, e.z), 0); alive++; if (e.y > 2.5) high++; if (q.time - Math.max(last[e.id], e.spawnedAt) > 8) quiet++; } else last[e.id] = q.time;
    for (const v of q.events) {
      if (v.type === 'hit' && v.other !== undefined) { const a = q.ents[v.id], o = q.ents[v.other]; if (!a || !o || a === o) continue; hit[cell(a.x, a.z)]++; hit[cell(o.x, o.z)]++; part(area(a.x, a.y, a.z), 1); part(area(o.x, o.y, o.z), 1); for (const e of [a, o]) { const d = q.time - Math.max(last[e.id], e.spawnedAt); if (d > 1) gap.push(d); last[e.id] = q.time; } }
      if (v.type === 'kill' && v.other !== undefined) { const a = q.ents[v.id], o = q.ents[v.other]; if (a === o) continue; kills++; die[cell(o.x, o.z)]++; far.push(Math.hypot(a.x - o.x, a.z - o.z)); if (a.y > 2.5) up++; }
    }
  }); time += w.time;
}
far.sort((a, b) => a - b); gap.sort((a, b) => a - b); const q = (a: number[], f: number) => (a[Math.floor(a.length * f)] ?? 0).toFixed(1), sum = (g: Float64Array) => g.reduce((a, c) => a + c, 0);
console.log(`${map} ${mode} L${level}, ${n} matches: a kill every ${(time / kills).toFixed(1)}s; wait for the next exchange of shots ${q(gap, 0.5)}s median, ${q(gap, 0.9)}s for the slowest tenth; ${(100 * quiet / alive).toFixed(0)}% of living time with no hit for 8s; kills at ${q(far, 0.1)} / ${q(far, 0.5)} / ${q(far, 0.9)} m; upstairs: ${(100 * high / alive).toFixed(0)}% of time, ${(100 * up / kills).toFixed(0)}% of kills`);
for (const [name, g] of [['time spent', stay], ['hits given or taken', hit], ['deaths', die]] as const) { const s = sum(g); console.log(`${name}, % per ${C} m square`); for (let j = 0; j < nz; j++) console.log('  ' + Array.from({ length: nx }, (_, i) => { const v = 100 * g[j * nx + i] / s; return v < 0.05 ? '  .' : v < 9.95 ? v.toFixed(1) : v.toFixed(0).padStart(3); }).join(' ')); }
if (map === 'dyeyard') { const v = [...parts], t = v.reduce((a, c) => a + c[1][0], 0), h = v.reduce((a, c) => a + c[1][1], 0); console.log('by area: share of time, share of hits given or taken'); for (const [k, c] of v.sort((a, b) => b[1][1] - a[1][1])) console.log(`  ${k.padEnd(26)} ${(100 * c[0] / t).toFixed(0).padStart(3)}% ${(100 * c[1] / h).toFixed(0).padStart(3)}%`); }
