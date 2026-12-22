/** What were bots doing when they died? Points to mistakes worth fixing. Usage: deaths.ts [level] [mode] [matches] */
import { Brain } from '../src/sim/bot/brain.ts';
import type { ModeId } from '../src/sim/world.ts';
import { match, play } from './sim.ts';
const L = +(process.argv[2] ?? 5), mode = (process.argv[3] ?? 'duel') as ModeId, N = +(process.argv[4] ?? 12);
const c: Record<string, number> = {}, add = (k: string, v = 1) => (c[k] = (c[k] ?? 0) + v); let n = 0;
for (const map of ['steelworks', 'oldtown', 'dyeyard']) for (let i = 0; i < N; i++) {
  const teams = mode === 'tdm' || mode === 'koth', who = Array.from({ length: mode === 'duel' ? 2 : teams ? 8 : 6 }, (_, k) => ({ level: L, team: k % 2 })), snap: any[] = [];
  play(match(map, mode, 900 + i * 7, who, { time: 200 }), (w) => {
    for (const ev of w.events) if (ev.type === 'kill' && ev.id !== ev.other) { const s = snap[ev.other!], k = w.ents[ev.id]; if (!s) continue; n++; add('plan ' + s.plan); add('by ' + ev.weapon); if (!s.saw) add('never saw killer'); else add('saw killer'); if (s.reload) add('reloading'); if (!s.saw && s.sees) add('unseen killer while fighting another'); add('distance total', Math.hypot(k.x - w.ents[ev.other!].x, k.z - w.ents[ev.other!].z)); add('life left of killer', k.hp); if (w.time - w.ents[ev.other!].spawnedAt < 2.5) add('just spawned'); if (s.still) add('standing still'); if (s.weak) add('attacked while already hurt'); }
    for (const e of w.ents) { const b = w.brains[e.id] as Brain, a = b as any, hurt = [...e.hurtBy.values()].reduce((x, y) => Math.max(x, y.t), -9); if (w.time - hurt < 0.25 && snap[e.id]) continue; snap[e.id] = { plan: b.plan, saw: [...b.beliefs.values()].some((q) => q.noticed), sees: !!b.target?.noticed, reload: e.reloadUntil > 0, still: e.speed < 0.6, weak: e.hp < 60 }; }
  });
}
console.log(`level ${L} ${mode}: ${n} deaths`); for (const k of Object.keys(c).sort((a, b) => c[b] - c[a])) console.log(`  ${k.padEnd(38)} ${/total|left/.test(k) ? (c[k] / n).toFixed(1) + ' average' : (100 * c[k] / n).toFixed(0) + '%'}`);
