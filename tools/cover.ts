/** Does falling back to cover pay off? Follows every retreat of equal bots to its end. Usage: cover.ts [level] [matches per map] [seed] */
import { constants, setPriority } from 'node:os';
import { Brain } from '../src/sim/bot/brain.ts';
import { match, play } from './sim.ts';
setPriority(constants.priority.PRIORITY_LOW);
const L = +(process.argv[2] ?? 5), N = +(process.argv[3] ?? 10), S = +(process.argv[4] ?? 900);
const g: Record<string, number[]> = {}, put = (k: string, o: number) => { (g[k] ??= [0, 0, 0])[o]++; }; let deaths = 0, inCover = 0, moving = 0;
for (const map of ['steelworks', 'oldtown', 'dyeyard']) for (let i = 0; i < N; i++) {
  const ep: any[] = [null, null];
  play(match(map, 'duel', S + i * 7, [{ level: L }, { level: L }], { time: 200 }), (w) => {
    for (const e of w.ents) {
      const b = w.brains[e.id] as any, q = ep[e.id], foe = w.ents[1 - e.id];
      if (!e.alive || !foe.alive) { if (!e.alive && w.time - e.diedAt < 0.02) { deaths++; if (q && b.plan === 'cover') { inCover++; if (!q.there) moving++; } } if (q) { const o = !e.alive ? 0 : 1; for (const k of q.keys) put(k, o); if (!e.alive) put(q.there ? 'died after arriving' : 'died on the way', 0); ep[e.id] = null; } continue; }
      if (b.plan === 'cover' && !q) { let len = 0, x = e.x, z = e.z; for (const p of b.way) { len += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; } const sees = !!b.target?.noticed; ep[e.id] = { t: w.time, there: false, keys: ['all', (sees ? 'seen, ' : 'unseen, ') + (len < 3 ? 'under 3 m' : len < 6 ? '3-6 m' : len < 10 ? '6-10 m' : 'over 10 m'), sees ? (e.hp < 30 ? 'seen, under 30 health' : 'seen, 30+ health') : 'unseen', 'reason ' + (e.reloadUntil > 0 || e.mags[e.slot] === 0 ? 'reload' : 'hurt')] }; }
      else if (q) { if (b.wi >= b.way.length) q.there = true; if (w.time - q.t > 7) { for (const k of q.keys) put(k, 2); ep[e.id] = null; } }
    }
  });
}
console.log(`level ${L}: ${deaths} deaths, ${(100 * inCover / deaths).toFixed(0)}% in a retreat (${(100 * moving / deaths).toFixed(0)}% still on the way)\n${'retreat'.padEnd(28)}   n   died  won  got away`);
for (const k of Object.keys(g).sort()) { const [d, w, s] = g[k], n = d + w + s; console.log(`${k.padEnd(28)} ${String(n).padStart(4)}  ${(100 * d / n).toFixed(0).padStart(3)}%  ${(100 * w / n).toFixed(0).padStart(3)}%  ${(100 * s / n).toFixed(0).padStart(3)}%`); }
