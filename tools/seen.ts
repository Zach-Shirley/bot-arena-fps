/**
 * How well do enemies stand out? Draws a robot at many real sight lines, with and without it, and compares the colours.
 * Difference is CIE76 in Lab: under about 10 is hard to notice at a glance. Also checks that a robot behind cover draws nothing.
 * Usage: seen.ts [url] [map] [strengths]
 */
import { chromium } from 'playwright-core';
const [url = 'http://localhost:5187/', map = 'steelworks', ks = '0,1'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.addInitScript((s) => localStorage.setItem('bot-arena-fps:settings', JSON.stringify(s)), { map, quality: 'medium', muted: true });
  await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 });
  const out = await p.evaluate(({ ks }) => {
    const g = (window as any).game, st = g.stage, w = g.world, n = w.map.nav, c = st.camera, gl = st.gl.getContext(); g.state = 'pause'; c.clearViewOffset(); c.fov = 70; c.updateProjectionMatrix(); st.fx.group.visible = false;
    const R = 180, buf = () => { st.render(false); const a = new Uint8Array(R * R * 4); const cv = gl.canvas; gl.readPixels((cv.width - R) >> 1, (cv.height - R) >> 1, R, R, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    const lab = (a: Uint8Array, i: number) => { const f = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, r = f(a[i]), G = f(a[i + 1]), B = f(a[i + 2]), h = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), X = h((0.4124 * r + 0.3576 * G + 0.1805 * B) / 0.9505), Y = h(0.2126 * r + 0.7152 * G + 0.0722 * B), Z = h((0.0193 * r + 0.1192 * G + 0.9505 * B) / 1.089); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
    let s = 12345; const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647), T = n.tn, bot = st.robots[1], e = w.ents[1]; st.robots.forEach((r: any) => (r.root.visible = false)); const orig = { ...e }; e.alive = true; e.height = e.lh = 1.8;
    const res: Record<string, number[]> = {}; let leaks = 0, hidden = 0, poking = 0; const spots: string[] = [];
    for (const [lo, hi, N] of [[10, 16, 24], [16, 24, 24], [24, 34, 16]]) for (let k = 0, tries = 0; k < N && tries < 4000; tries++) {
      const a = Math.floor(rnd() * T), q = Math.floor(rnd() * T), d = Math.hypot(n.tx[a] - n.tx[q], n.tz[a] - n.tz[q]); if (d < lo || d > hi) continue; const ey = n.ty[a] + 1.64, clear = w.geom.clear(n.tx[a], ey, n.tz[a], n.tx[q], n.ty[q] + 1.1, n.tz[q]) && w.geom.clear(n.tx[a], ey, n.tz[a], n.tx[q], n.ty[q] + 0.4, n.tz[q]);
      if (!clear) { if (hidden > 25 || n.see[a * T + q]) continue; let any = false; for (const h of [0.2, 0.9, 1.4, 1.75]) for (const o of [-0.5, 0, 0.5]) { const ux = -(n.tz[q] - n.tz[a]) / d, uz = (n.tx[q] - n.tx[a]) / d; if (w.geom.clear(n.tx[a], ey, n.tz[a], n.tx[q] + ux * o, n.ty[q] + h, n.tz[q] + uz * o)) any = true; } if (any) continue; hidden++; } else k++;
      Object.assign(e, { x: n.tx[q], lx: n.tx[q], y: n.ty[q], ly: n.ty[q], z: n.tz[q], lz: n.tz[q], vx: 0, vz: 0, yaw: rnd() * 6.28 }); for (let i = 0; i < 20; i++) bot.update(e, 1, 0.05, w.time, st.probes, w.geom);
      c.position.set(n.tx[a], ey, n.tz[a]); c.rotation.set(Math.atan2(n.ty[q] + 0.95 - ey, d), Math.atan2(-(n.tx[q] - n.tx[a]), -(n.tz[q] - n.tz[a])), 0, 'YXZ'); c.updateMatrixWorld();
      bot.root.visible = false; const back = buf(); 
      let plain = 0; for (const kk of clear ? ks : [0, Math.max(...ks)]) { st.far.value = kk; bot.root.visible = true; const A = buf(); bot.root.visible = false; let x0 = R, x1 = 0, y0 = R, y1 = 0, m = 0; const mask = new Uint8Array(R * R), BL = [0, 0, 0], RL = [0, 0, 0]; for (let i = 0; i < R * R; i++) if (Math.abs(A[i * 4] - back[i * 4]) + Math.abs(A[i * 4 + 1] - back[i * 4 + 1]) + Math.abs(A[i * 4 + 2] - back[i * 4 + 2]) > 14) { mask[i] = 1; m++; const x = i % R, y = (i / R) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        if (!clear) { if (kk === 0) { plain = m; if (m > 12) poking++; } else if (m > 12) { spots.push(`${plain} pixels without the light, ${m} with`); if (plain < 4) leaks++; } continue; } if (m < 15) { (res[`${lo}-${hi} m, strength ${kk}`] ??= []).push(0); continue; } let bn = 0; for (let y = Math.max(0, y0 - 6); y < Math.min(R, y1 + 6); y++) for (let x = Math.max(0, x0 - 12); x < Math.min(R, x1 + 12); x++) { const i = y * R + x, L = lab(back, i * 4); for (let j = 0; j < 3; j++) BL[j] += L[j]; bn++; if (mask[i]) { const Q = lab(A, i * 4); for (let j = 0; j < 3; j++) RL[j] += Q[j]; } }
        (res[`${lo}-${hi} m, strength ${kk}`] ??= []).push(Math.hypot(...[0, 1, 2].map((j) => RL[j] / m - BL[j] / bn))); }
    }
    Object.assign(e, orig); return { hidden, leaks, poking, spots, rows: Object.entries(res).map(([k, v]) => { v.sort((x, y) => x - y); return `${k}: median ${v[v.length >> 1].toFixed(0)}, worst tenth ${v[Math.floor(v.length * 0.1)].toFixed(0)}, hard to see ${(100 * v.filter((x) => x < 10).length / v.length).toFixed(0)}% of ${v.length}`; }) };
  }, { ks: ks.split(',').map(Number) });
  console.log(map); out.rows.sort().forEach((r) => console.log('  ' + r)); console.log(`  mostly behind cover, ${out.hidden} spots: ${out.poking} had a gun or limb showing anyway; the light revealed ${out.leaks} more. ${out.spots.join('; ')}`); process.exitCode = out.leaks ? 1 : 0;
} finally { await b.close(); }
