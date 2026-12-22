/** Does each bot level beat the one below? Duels to 10, sides swapped by seed. Usage: ladder.ts [duels per pair per map] [maps] [first seed] */
import { farm, pct, wilson, type Job } from './farm.ts';
const n = Number(process.argv[2] ?? 30), maps = (process.argv[3] ?? 'steelworks,oldtown,dyeyard').split(','), seed0 = Number(process.argv[4] ?? 1000);
const jobs: Job[] = [];
for (let lo = 1; lo < 5; lo++) for (const map of maps) for (let i = 0; i < n; i++) {
  const who = [{ level: lo + 1 }, { level: lo }]; if (i % 2) who.reverse();
  jobs.push({ map, mode: 'duel', seed: seed0 + i * 13 + lo * 1009, who, tag: `${lo}`, over: { time: 300 } });
}
const t = performance.now(), res = await farm(jobs);
let ok = true;
for (let lo = 1; lo < 5; lo++) for (const map of [...maps, 'all']) {
  const rs = res.filter((r) => r.tag === `${lo}` && (map === 'all' || r.map === map)); let win = 0, draw = 0, k = 0, d = 0; const acc = [0, 0, 0, 0];
  for (const r of rs) { const hi = r.rows.findIndex((x) => x.level === lo + 1), H = r.rows[hi], L = r.rows[1 - hi]; if (r.winner === hi) win++; else if (r.winner < 0) draw++; k += H.kills; d += L.kills; acc[0] += H.hits; acc[1] += H.shots; acc[2] += L.hits; acc[3] += L.shots; }
  const [a, b] = wilson(win, rs.length);
  if (map === 'all' && a <= 0.5) ok = false;
  console.log(`L${lo + 1} beats L${lo} on ${map.padEnd(10)} ${pct(win / rs.length).padStart(4)} of ${rs.length} (95% ${pct(a)}-${pct(b)}), draws ${draw}, kills ${k}:${d} (${pct(k / (k + d))}), accuracy ${pct(acc[0] / acc[1])} vs ${pct(acc[2] / acc[3])}`);
}
console.log(`${jobs.length} duels in ${((performance.now() - t) / 1000).toFixed(0)}s. ${ok ? 'PASS' : 'FAIL'}: every level ${ok ? 'reliably beats' : 'does not reliably beat'} the one below.`);
process.exit(ok ? 0 : 1);
