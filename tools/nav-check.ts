/** Checks each map: every spawn, zone and pickup is on the main walkable area, and prints a floor plan. */
import { loadMap, MAP_IDS } from '../src/sim/maps/index.ts';
const draw = process.argv.includes('--draw'), only = process.argv[2] && !process.argv[2].startsWith('--') ? [process.argv[2]] : MAP_IDS;
let bad = 0;
for (const id of only) {
  const t = performance.now(), m = loadMap(id), n = m.nav;
  let main = 0; for (const v of n.main) main += v;
  console.log(`${id}: ${m.solids.length} solids, ${m.prims.length} shapes, ${n.px.length} nodes, ${main} in main area, ${n.tn} tactical points, ${(performance.now() - t).toFixed(0)} ms`);
  const need = [...m.spawns.map((s, i) => ({ ...s, n: `spawn ${i}` })), ...m.zones.map((s, i) => ({ ...s, n: `zone ${i}` })), ...m.pickups.map((s, i) => ({ ...s, n: `pickup ${i}` }))];
  for (const p of need) {
    const a = n.nearest(p.x, p.y, p.z), d = a < 0 ? 99 : Math.hypot(n.px[a] - p.x, n.pz[a] - p.z) + Math.abs(n.py[a] - p.y);
    if (d > (p.n.startsWith('zone') ? 3.5 : 0.75) || (p.n.startsWith('spawn') && !m.geom.fits(p.x, p.z, p.y, 1.8))) { bad++; console.log(`  BAD ${p.n} at ${p.x}, ${p.y}, ${p.z} (nearest walkable ${d.toFixed(2)} m)`); }
  }
  // floor areas that a body fits on at ground level but cannot reach
  const lost = new Map<string, number>();
  for (let i = 0; i < n.px.length; i++) if (!n.main[i] && n.py[i] < 5) { const k = `${Math.round(n.px[i] / 4) * 4},${n.py[i].toFixed(1)},${Math.round(n.pz[i] / 4) * 4}`; lost.set(k, (lost.get(k) ?? 0) + 1); }
  const big = [...lost].filter(([, c]) => c > 8);
  if (big.length) console.log('  cut-off patches (x,y,z: cells): ' + big.map(([k, c]) => `${k}: ${c}`).join('  '));
  if (draw) {
    const rows: string[] = [];
    for (let z = m.bounds[1] + 0.25; z < m.bounds[3]; z += 1) { let r = ''; for (let x = m.bounds[0] + 0.25; x < m.bounds[2]; x += 0.5) { let c = '#'; for (let i = 0; i < 1; i++) { const a = n.at(x, 0, z, 0.3), h = n.at(x, 3.5, z, 0.8), mid = n.at(x, 1.6, z, 1.1); c = h >= 0 ? '^' : mid >= 0 ? '+' : a >= 0 ? '.' : '#'; } if (m.spawns.some((s) => Math.abs(s.x - x) < 0.26 && Math.abs(s.z - z) < 0.51)) c = 'S'; r += c; } rows.push(r); }
    console.log(rows.join('\n'));
  }
}
if (bad) { console.log(`${bad} problems`); process.exit(1); }
