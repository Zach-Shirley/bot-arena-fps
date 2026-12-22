/** Contact sheet of every weapon held, aimed, fired and reloaded. Usage: guns.ts [map] */
import { chromium } from 'playwright-core';
const map = process.argv[2] ?? 'oldtown', url = 'http://localhost:5186/';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.on('pageerror', (e) => console.log('PAGE', e.message));
  await p.addInitScript((s) => localStorage.setItem('bot-arena-fps:settings', JSON.stringify(s)), { map, mode: 'practice', weapon: 'rifle', muted: true, quality: 'high', level: 1 });
  await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 }); await p.evaluate(() => { (window as any).game.test = true; }); await p.click('.big'); await p.waitForFunction(() => (window as any).game.state === 'play');
  const src = await p.evaluate(() => {
    const g = (window as any).game, w = g.world, me = w.ents[0]; g.auto = true; g.state = 'pause'; const ids = ['rifle', 'smg', 'shotgun', 'burst', 'sniper', 'launcher', 'pistol'], c = document.createElement('canvas'); c.width = 4 * 480; c.height = ids.length * 270; const x = c.getContext('2d')!, tick = (n: number) => { g.state = 'play'; for (let i = 0; i < n; i++) g.tick(1 / 60, i === n - 1); g.state = 'pause'; };
    const [sx, sy, sz, yaw] = w.map.id === 'oldtown' ? [9, 0, 7, 0.75] : [-15, 0, 3.5, -1.35];
    ids.forEach((id, r) => { const i = me.input; Object.assign(me, { x: sx, y: sy, z: sz, yaw, pitch: 0, alive: true, hp: 100 }); i.slot = id === 'pistol' ? 1 : 0; me.slot = i.slot; if (id !== 'pistol') me.primary = id; me.ammo?.fill?.(20);
      tick(70); const shot = (k: number) => x.drawImage(g.stage.gl.domElement, k * 480, r * 270, 480, 270);
      shot(0); i.ads = true; tick(40); shot(1); i.fire = true; tick(2); i.fire = false; shot(2); i.ads = false; tick(50); i.reload = true; tick(Math.round(me.weapon.reload * 30)); i.reload = false; shot(3); tick(Math.round(me.weapon.reload * 40)); });
    return c.toDataURL('image/jpeg', 0.9);
  });
  const { writeFileSync } = await import('node:fs'); writeFileSync('shots/guns.jpg', Buffer.from(src.split(',')[1], 'base64'));
} finally { await b.close(); }
