/**
 * Scripted stand-ins for human players against each bot level. Estimates only: the numbers below are
 * assumptions about people (reaction, wobble, tracking), run through the same body and rules as everyone else.
 * Usage: player.ts [duels per level] [maps] [people] [first seed]
 */
import { farm, pct, type Job } from './farm.ts';
import { PEOPLE } from './people.ts';
const n = Number(process.argv[2] ?? 24), maps = (process.argv[3] ?? 'steelworks,oldtown,dyeyard').split(',');
const jobs: Job[] = [], seed0 = Number(process.argv[5] ?? 7000);
const only = (process.argv[4] ?? 'newcomer,casual,moderate,good,strong,expert').split(',');
for (const who of only) for (let l = 1; l <= 5; l++) for (let i = 0; i < n; i++) jobs.push({ map: maps[i % maps.length], mode: 'duel', seed: seed0 + i * 11 + l * 499, who: i % 4 < 2 ? [{ level: PEOPLE[who] }, { level: l }] : [{ level: l }, { level: PEOPLE[who] }], tag: `${who} ${l}` });
const res = await farm(jobs);
for (const who of only) {
  const cells: string[] = [];
  for (let l = 1; l <= 5; l++) { let win = 0, k = 0, d = 0, h = 0, s = 0; const rs = res.filter((r) => r.tag === `${who} ${l}`); for (const r of rs) { const i = r.rows.findIndex((x) => x.level === 0); if (r.winner === i) win++; k += r.rows[i].kills; d += r.rows[1 - i].kills; h += r.rows[i].hits; s += r.rows[i].shots; } cells.push(`L${l} ${pct(win / rs.length).padStart(4)} ${pct(k / Math.max(1, k + d)).padStart(4)} of kills`); }
  console.log(`${who.padEnd(9)} wins: ${cells.join('  ')}`);
}
