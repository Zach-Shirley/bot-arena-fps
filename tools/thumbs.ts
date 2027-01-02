/** Takes the menu pictures and the README picture from the running game. Usage: thumbs.ts [url] [maps] */
import { writeFileSync } from 'node:fs';
import { launch } from './launch.ts';
const url = process.argv[2] ?? 'http://localhost:5187/';
const views: Record<string, number[]> = { steelworks: [5.6, 1.8, 9.6, 0.86, 0.1, 68], oldtown: [12.6, 5.4, 7.5, 1.0, -0.08, 66], dyeyard: [-7, 1.7, 9, -0.75, 0.06, 74], highrise: [-13.5, 6.2, 12.5, -0.72, -0.12, 70], longpier: [-34, 7.4, 2.5, -1.5, -0.2, 62], deepmine: [-22.2, 1.7, -11.5, -1.3, 0.06, 74], presshall: [-12, 1.9, 3.4, -1.2, 0.07, 76] };
const b = await launch();
for (const [map, v] of Object.entries(views)) { if (process.argv[3] && !process.argv[3].includes(map)) continue;
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); await p.addInitScript((m) => localStorage.setItem('bot-arena-fps:settings', JSON.stringify({ map: m, muted: true, quality: 'high' })), map);
  await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 120000 });
  await p.evaluate(() => { const g = (window as any).game; g.ui.page = 'quick'; g.ui.onChange(); }); await p.waitForFunction((m) => { const g = (window as any).game; return g.world.map.id === m && g.state === 'menu' && !g.busy; }, map, { timeout: 120000 });
  const [small, big] = await p.evaluate((q) => {
    const g = (window as any).game; g.state = 'pause'; const c = g.stage.camera; c.clearViewOffset(); c.fov = q[5]; c.position.set(q[0], q[1], q[2]); c.rotation.set(q[4], q[3], 0, 'YXZ'); c.updateProjectionMatrix(); c.updateMatrixWorld(); g.stage.fx.clear(); g.stage.draw(g.world, 1, 0.016, -1, false, 0xffffff); g.stage.render(false);
    const cut = (w: number, h: number, k: number) => { const o = document.createElement('canvas'); o.width = w; o.height = h; const s = g.stage.gl.domElement, a = Math.min(s.width / w, s.height / h); o.getContext('2d')!.drawImage(s, (s.width - w * a) / 2, (s.height - h * a) / 2, w * a, h * a, 0, 0, w, h); return o.toDataURL('image/webp', k); }; return [cut(560, 280, 0.82), cut(1280, 720, 0.86)];
  }, v);
  writeFileSync(`public/maps/${map}.webp`, Buffer.from(small.split(',')[1], 'base64')); writeFileSync(`docs/${map}.webp`, Buffer.from(big.split(',')[1], 'base64'));
  await p.close();
} await b.close();
