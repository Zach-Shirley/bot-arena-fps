import { match, play } from './sim.ts';
import { Brain } from '../src/sim/bot/brain.ts';
const [map = 'steelworks', mode = 'ffa'] = process.argv.slice(2);
const t = performance.now();
const w = match(map, mode as 'ffa', 5, Array.from({ length: mode === 'duel' ? 2 : mode === 'ffa' ? 5 : 8 }, (_, i) => ({ level: mode === 'ffa' ? i + 1 : 4 + (i % 2 ? 0 : 0), team: i % 2 })));
const plans: Record<string, number> = {};
play(w, (x) => { for (const e of x.ents) if (e.alive) { const p = (x.brains[e.id] as Brain).plan; plans[p] = (plans[p] ?? 0) + 1; } });
const ms = performance.now() - t;
console.log(`${map} ${mode}: ${w.time.toFixed(0)}s simulated in ${ms.toFixed(0)} ms, score ${w.score}`);
for (const e of w.standings()) { const s = e.stats, b = w.brains[e.id] as Brain; console.log(e.name, 'L' + e.skill, e.primary, `K${s.kills} D${s.deaths} A${s.assists} acc ${(100 * s.hits / Math.max(1, s.shots)).toFixed(0)}% head ${s.heads} dmg ${s.damage.toFixed(0)} jams ${b.jams} longest ${b.longestJam.toFixed(1)}`); }
const sum = Object.values(plans).reduce((a, b) => a + b, 0); console.log(Object.entries(plans).map(([k, v]) => `${k} ${(100 * v / sum).toFixed(0)}%`).join(' '));
