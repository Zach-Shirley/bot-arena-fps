/**
 * Plays the campaign with scripted stand-ins for people, and checks that progress is kept and read safely.
 * Usage: campaign.ts [games per match] [grades, e.g. 1,2,3] [people] [match numbers]
 */
import { CHAPTERS, fresh, gears, nextUp, open, readProgress, record, table, won, type Grade } from '../src/campaign.ts';
import { Brain } from '../src/sim/bot/brain.ts';
import { RIVALS } from '../src/sim/bot/habits.ts';
import { loadMap } from '../src/sim/maps/index.ts';
import { TICK, World } from '../src/sim/world.ts';
import { PEOPLE } from './people.ts';
const n = Number(process.argv[2] ?? 12), grades = (process.argv[3] ?? '1').split(',').map(Number) as Grade[], who = (process.argv[4] ?? 'newcomer').split(','), only = process.argv[5]?.split(',').map(Number); let bad = 0; const fail = (s: string) => { bad++; console.log('BAD ' + s); };
{ // progress
  const p = fresh(); CHAPTERS.forEach((_, i) => { if (!open(p, i) || (i + 1 < CHAPTERS.length && open(p, i + 1))) fail(`match ${i + 1} opens out of turn`); record(p, i, 1, false); record(p, i, 2, true); }); if (nextUp(p) !== CHAPTERS.length || gears(p).length !== 4) fail('winning everything does not open everything');
  const q = readProgress(JSON.stringify(p)); if (JSON.stringify(q) !== JSON.stringify(p)) fail('progress changes when saved and read'); for (const s of [null, '', 'null', '[]', '7', '{"stars":5}', '{"stars":{"foundry":"x","pier":-1,"zzz":3},"gear":"hook","grade":9}', '{"stars":{"foundry":1e9}}']) { const r = readProgress(s); if (r.gear || r.grade !== 1 || (r.stars.foundry ?? 0) > 3) fail('bad save accepted: ' + s); }
}
for (const person of who) for (const g of grades) for (const [i, c] of CHAPTERS.entries()) {
  if (only && !only.includes(i + 1)) continue; let wins = 0, t = 0, k = 0, d = 0, least = 1e9, most = 0; const gear = gears({ ...fresh(), stars: Object.fromEntries(CHAPTERS.slice(0, i).map((x) => [x.id, 1])) });
  for (let s = 0; s < n; s++) {
    const { mode, seats, extra } = table(c, g), w = new World(loadMap(c.map), mode, 900 + s * 37 + i * 1009), me = w.add('You', mode.teams ? 0 : 10, new Brain(PEOPLE[person], 77 + s * 13), 0, (['rifle', 'smg', 'shotgun'] as const)[s % 3]); void gear;
    seats.forEach((q, j) => { const r = q.habit ? RIVALS[q.habit] : null; w.add(r?.name ?? `bot${j}`, q.team, new Brain(q.level, 31 + s * 71 + j * 977, { habit: q.habit }), q.level, r?.weapon ?? (['rifle', 'smg', 'burst', 'shotgun'] as const)[(s + j) % 4]); });
    w.start(3); me.lives += extra; for (let f = 0; f < (mode.time + 8) * TICK && !w.over; f++) { w.update(); if (mode.lives && me.lives <= 0) w.over = true; } if (won(w, 0)) wins++; t += w.time; k += me.stats.kills; d += me.stats.deaths; least = Math.min(least, w.time); most = Math.max(most, w.time);
  }
  console.log(`${person} grade ${g}  ${String(i + 1).padStart(2)} ${c.name.padEnd(16)} won ${String(wins).padStart(2)}/${n}  K/D ${(k / n).toFixed(1)}/${(d / n).toFixed(1)}  ${(t / n).toFixed(0)}s (${least.toFixed(0)}-${most.toFixed(0)})`); if (g === 1 && !wins) fail(`${c.name} was never won on Easy`);
}
console.log(bad ? `${bad} problems` : 'campaign ok'); process.exit(bad ? 1 : 0);
