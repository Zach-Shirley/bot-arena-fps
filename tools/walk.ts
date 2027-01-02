/** Sends one bot to every tactical point on a map in random order and reports any trip it cannot finish. Usage: walk.ts <map> [seed] */
import { Brain } from '../src/sim/bot/brain.ts';
import { loadMap } from '../src/sim/maps/index.ts';
import { Rng } from '../src/sim/rng.ts';
import { MODES, TICK, World } from '../src/sim/world.ts';
const id = process.argv[2] ?? 'steelworks', seed = Number(process.argv[3] ?? 1);
const m = loadMap(id), n = m.nav, r = new Rng(seed), w = new World(m, { ...MODES.ffa, time: 1e9 }, seed), b = new Brain(4, seed), any = b as any;
const e = w.add('walker', 1, b); w.start();
const order = Array.from({ length: n.tn }, (_, i) => i).sort(() => r.next() - 0.5);
const seen = new Uint8Array(n.px.length); let fails = 0, late = 0, trips = 0, dist = 0; const bad: string[] = [];
for (const goal of order) {
  any.nextThink = 1e12; any.plan = 'hunt'; any.goalTac = -1; trips++;
  if (!any.goTo(w, e, goal, null)) { fails++; bad.push(`no route to ${n.tx[goal].toFixed(1)},${n.ty[goal].toFixed(1)},${n.tz[goal].toFixed(1)} from ${e.x.toFixed(1)},${e.y.toFixed(1)},${e.z.toFixed(1)}`); continue; }
  let len = 0, x = e.x, z = e.z; for (const p of b.way) { len += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; }
  const cap = (len / 4 + 5) * TICK; let i = 0, done = false; dist += len;
  for (; i < cap * 3; i++) { if (i > cap && i - 1 <= cap) late++;
    any.nextThink = 1e12; w.update();
    const q = n.at(e.x, e.y, e.z); if (q >= 0) seen[q] = 1;
    if (any.arrived) { done = Math.hypot(e.x - n.tx[goal], e.z - n.tz[goal]) < 1.2 && Math.abs(e.y - n.ty[goal]) < 1; break; }
  }
  if (!done) { fails++; bad.push(`trip to ${n.tx[goal].toFixed(1)},${n.ty[goal].toFixed(1)},${n.tz[goal].toFixed(1)} ended at ${e.x.toFixed(1)},${e.y.toFixed(1)},${e.z.toFixed(1)}`); }
}
let c = 0, tot = 0; for (let i = 0; i < seen.length; i++) if (n.main[i]) { tot++; c += seen[i]; }
console.log(`${id}: ${trips} trips to all ${n.tn} points, ${(dist / 1000).toFixed(1)} km, ${fails} failed, ${late} late (missed a jump or took the long way), repaths ${b.jams}, longest pause ${b.longestJam.toFixed(1)}s, stepped on ${(100 * c / tot).toFixed(0)}% of floor cells`);
for (const j of b.jamAt.slice(0, 12)) console.log('  pause at ' + j.slice(0, 3).map((v) => v.toFixed(1)) + ' heading for ' + j.slice(3, 6).map((v) => v.toFixed(1)) + ' link ' + j[6]);
bad.slice(0, 12).forEach((s) => console.log('  ' + s));
// a cart, a press or a missed landing from a jump pad can cut a trip short; the bot then gives up and picks a new way, which this test does not do for it
process.exit(fails > (m.movers.length || m.pads.length ? trips * 0.02 : 0) ? 1 : 0);
