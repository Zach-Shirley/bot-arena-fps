/** Finds different surfaces lying in the same place, which shimmer on screen. Usage: flicker.ts [maps] */
import { loadMap } from '../src/sim/maps/index.ts';
import { toPatches } from '../src/render/patches.ts';
for (const id of (process.argv[2] ?? 'steelworks,oldtown,dyeyard').split(',')) {
  const map = loadMap(id), found: string[] = [], F = toPatches(map).filter((p) => !p.tube && !p.tris).map((p) => {
    const a = p.n.findIndex((c) => Math.abs(c) > 0.9999); if (a < 0) return null; const q = [0, 1, 2].filter((i) => i !== a), e = [p.o, p.o.map((c, i) => c + p.u[i] * p.w + p.v[i] * p.h)];
    if (Math.max(...p.u.map(Math.abs)) < 0.9999) return null; return { p, a, s: Math.sign(p.n[a]), at: p.o[a], lo: q.map((i) => Math.min(e[0][i], e[1][i])), hi: q.map((i) => Math.max(e[0][i], e[1][i])) };
  }).filter((f) => f !== null);
  F.forEach((f, i) => { for (const g of F.slice(i + 1)) { if (f.a !== g.a || (f.s !== g.s && !f.p.both && !g.p.both) || Math.abs(f.at - g.at) > 0.0025 || (f.p.mat === g.p.mat && f.p.tint === g.p.tint)) continue; const w = [0, 1].map((k) => Math.min(f.hi[k], g.hi[k]) - Math.max(f.lo[k], g.lo[k])); if (w[0] < 0.015 || w[1] < 0.015 || w[0] * w[1] < 0.004) continue; const m = [0, 1].map((k) => ((Math.min(f.hi[k], g.hi[k]) + Math.max(f.lo[k], g.lo[k])) / 2).toFixed(2)); found.push(`${f.p.mat}/${g.p.mat} ${'xyz'[f.a]}=${f.at.toFixed(3)}${f.s > 0 ? '+' : '-'} at ${m.join(',')} size ${w.map((v) => v.toFixed(2)).join('x')}`); } });
  console.log(`${id}: ${found.length} shared surfaces`); for (const s of found) console.log('  ' + s);
}
