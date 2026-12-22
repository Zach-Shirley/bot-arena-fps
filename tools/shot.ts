/** Drives the real game in a muted browser and saves pictures. Usage: shot.ts <url> <out dir> <script.json|name> */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const [url = 'http://localhost:5186/', out = 'shots', map = 'steelworks', what = 'menu,view'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); const errs: string[] = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 400)); }); p.on('pageerror', (e) => errs.push('PAGE ' + e.message + (e.stack ?? '').slice(0, 300)));
  await p.addInitScript((m) => localStorage.setItem('bot-arena-fps:settings', JSON.stringify({ map: m, muted: true, quality: 'high', level: 4, mode: 'ffa' })), map);
  const t = Date.now(); await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 }); console.log('loaded in', Date.now() - t, 'ms');
  if (what.includes('menu')) { await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${map}-menu.png` }); }
  if (what.includes('view')) {
    const views: Record<string, number[][]> = { steelworks: [[-15, 1.65, 3.5, -1.35, 0.05], [-21, 1.65, -11, -1.57, 0], [-7, 5.1, -14, -2.6, -0.35], [6, 1.65, 9.5, 0.9, 0.12], [-12, 1.65, 8, -0.9, 0.1]], oldtown: [[9, 1.65, 7, 0.75, 0.12], [-28, 3.5, 2, -1.5, 0.02], [12.6, 5.5, 5, 1.2, -0.1], [-14, 1.65, -19, -1.5, 0.05], [-18, 3.5, 1.5, 1.7, 0.02], [23, 1.65, 10, 0.1, 0.08], [6, 1.65, 11.4, -0.4, 0.05]], dyeyard: [[-7, 1.65, 9, -0.75, 0.12], [-4.5, 4.85, -1.2, 0.35, -0.75], [-12.4, 1.65, 0.6, 0.35, 0], [-9, 1.65, 10.2, 2.1, 0], [16.5, 1.65, -7, 2.2, 0.06], [-9, 4.85, -9.5, 2.2, -0.2], [14, 1.65, 13.2, 1.2, 0.08], [-1.6, 1.65, -13, 1.2, 0.08], [-13, 4.85, 0.8, -1.2, -0.12], [-9.4, 1.65, -8.6, -1.9, 0.02], [-17.5, 1.65, 6.4, -1.45, 0.05], [7, 1.65, -9.4, 2.2, 0.15], [-12.5, 1.65, 10.4, -1.2, 0.02], [0.8, 4.85, 1.6, 0.9, 0.05], [-19, 1.65, 12, -0.7, 0.12]], yard: [[-16, 1.65, 12, -0.8, 0]], range: [[-23, 1.65, 4, -1.4, 0]] };
    for (const [i, v] of views[map].entries()) { await p.evaluate((q) => { const g = (window as any).game; g.state = 'pause'; document.getElementById('ui')!.style.display = 'none'; const c = g.stage.camera; c.clearViewOffset(); c.fov = 68; c.position.set(q[0], q[1], q[2]); c.rotation.set(q[4], q[3], 0, 'YXZ'); c.updateProjectionMatrix(); c.updateMatrixWorld(); g.stage.draw(g.world, 1, 0.016, -1, false, 0xffffff); g.stage.render(false); }, v); await p.screenshot({ path: `${out}/${map}-v${i}.png` }); }
    console.log('draw info', await p.evaluate(() => { const g = (window as any).game, i = g.stage.gl.info; i.autoReset = false; i.reset(); g.stage.render(false); return { calls: i.render.calls, tris: i.render.triangles, gpu: (() => { const c = g.stage.gl.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })() }; }));
  }
  if (errs.length) console.log('messages:\n' + [...new Set(errs)].slice(0, 12).join('\n')); 
} finally { await b.close(); }
