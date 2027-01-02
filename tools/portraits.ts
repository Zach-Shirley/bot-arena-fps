/** Pictures of the campaign rivals for the menus. Usage: portraits.ts [url] */
import { mkdirSync, writeFileSync } from 'node:fs';
import { RIVALS } from '../src/sim/bot/habits.ts';
import { launch } from './launch.ts';
const url = process.argv[2] ?? 'http://localhost:5187/', b = await launch(); mkdirSync('public/rivals', { recursive: true });
try {
  const p = await b.newPage({ viewport: { width: 900, height: 900 } }); await p.addInitScript(() => localStorage.setItem('bot-arena-fps:settings', JSON.stringify({ muted: true, quality: 'high', trained: true, map: 'oldtown' })));
  await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 });
  await p.evaluate(() => { const g = (window as any).game; g.ui.page = 'quick'; g.ui.onChange(); }); await p.waitForFunction(() => { const g = (window as any).game; return g.world.map.id === 'oldtown' && g.state === 'menu' && !g.busy; }, null, { timeout: 60000 });
  for (const r of Object.values(RIVALS)) {
    const pic = await p.evaluate((q) => {
      const g = (window as any).game; g.state = 'pause'; const w = g.world, s = g.stage, c = s.camera; s.cast(w.ents.map(() => [q.color, q.eye, q.id])); w.ents.forEach((e: any, i: number) => { e.alive = true; Object.assign(e, i ? { y: -40, py: -40 } : { x: 7.3, y: 0, z: 5.2, px: 7.3, py: 0, pz: 5.2, vx: 0, vy: 0, vz: 0, yaw: -1.95, pitch: 0.05, pyaw: -1.95, ppitch: 0.05, ads: 0 }); });
      c.clearViewOffset(); c.fov = 30; c.position.set(7.3 + 2.1 * Math.sin(0.75), 1.68, 5.2 + 2.1 * Math.cos(0.75)); c.rotation.set(-0.04, 0.75, 0, 'YXZ'); c.updateProjectionMatrix(); c.updateMatrixWorld(); s.fx.clear(); for (let i = 0; i < 30; i++) s.draw(w, 1, 0.03, -1, false, 0xffffff); s.render(false);
      const o = document.createElement('canvas'); o.width = o.height = 256; const d = s.gl.domElement, k = Math.min(d.width, d.height); o.getContext('2d')!.drawImage(d, (d.width - k) / 2, (d.height - k) / 2, k, k, 0, 0, 256, 256); return o.toDataURL('image/webp', 0.86);
    }, { color: r.color, eye: r.eye, id: r.id });
    writeFileSync(`public/rivals/${r.id}.webp`, Buffer.from(pic.split(',')[1], 'base64'));
  }
} finally { await b.close(); }
