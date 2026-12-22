/** Side and spawn fairness between equal bots. Usage: fair.ts <map> <tdm|koth|ffa> [matches] [level] [seed] */
import { loadMap } from '../src/sim/maps/index.ts';
import { farm, pct, wilson, type Job } from './farm.ts';
const [map = 'steelworks', mode = 'tdm'] = process.argv.slice(2), n = Number(process.argv[4] ?? 40), level = Number(process.argv[5] ?? 4), seed = Number(process.argv[6] ?? 50);
const jobs: Job[] = Array.from({ length: n }, (_, i) => ({ map, mode: mode as 'tdm', seed: seed + i * 17, spawns: true, who: Array.from({ length: mode === 'ffa' ? 6 : 8 }, (_, k) => ({ level, team: k % 2 })) }));
const res = await farm(jobs), S = loadMap(map).spawns;
if (mode !== 'ffa') {
  let a = 0, d = 0, pa = 0, pb = 0; for (const r of res) { if (r.winner === 0) a++; else if (r.winner < 0) d++; pa += r.score[0]; pb += r.score[1]; }
  const [lo, hi] = wilson(a, n - d); console.log(`${map} ${mode} L${level}: side A won ${a} of ${n - d} (${pct(a / (n - d))}, 95% ${pct(lo)}-${pct(hi)}), points ${pct(pa / (pa + pb))} to A, mean length ${(res.reduce((s, r) => s + r.time, 0) / n).toFixed(0)}s`);
}
const life: number[][] = S.map(() => []); for (const r of res) for (const s of r.spawns!) if (s.life >= 0) life[s.spawn].push(s.life);
const all = life.flat().sort((x, y) => x - y), quick = all.filter((x) => x < 2.5).length / all.length;
console.log(`  ${all.length} lives, median ${all[all.length >> 1].toFixed(1)}s, dead within 2.5s of spawning ${pct(quick)}; jams ${res.reduce((s, r) => s + r.rows.reduce((q, x) => q + x.jams, 0), 0)}, longest pause ${Math.max(...res.flatMap((r) => r.rows.map((x) => x.longest))).toFixed(1)}s`);
const rows = life.map((l, i) => { l.sort((x, y) => x - y); return { i, n: l.length, med: l[l.length >> 1] ?? 0, q: l.filter((x) => x < 2.5).length / Math.max(1, l.length) }; });
for (const r of rows.filter((x) => x.n > 12 && (x.q > 0.14 || x.med < 5)).sort((a, b) => b.q - a.q)) console.log(`  weak spawn ${r.i} (${S[r.i].x}, ${S[r.i].z}): used ${r.n}, median life ${r.med.toFixed(1)}s, quick deaths ${pct(r.q)}`);
const un = rows.filter((x) => x.n === 0); if (un.length) console.log(`  never used: ${un.map((x) => x.i).join(', ')}`);
// weapon balance
const W = new Map<string, number[]>(); for (const r of res) for (const x of r.rows) { const v = W.get(x.weapon) ?? [0, 0]; v[0] += x.kills; v[1] += x.deaths; W.set(x.weapon, v); }
void W;
