/** Plays the real game in a muted browser with a bot at the controls and saves first-person pictures. Usage: play.ts <map> <mode> <weapon> [seconds] [url] */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const [map = 'steelworks', mode = 'ffa', weapon = 'rifle', secs = '14', url = 'http://localhost:5186/'] = process.argv.slice(2);
mkdirSync('shots', { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }), errs: string[] = []; p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 300)); }); p.on('pageerror', (e) => errs.push('PAGE ' + e.message + (e.stack ?? '').slice(0, 400)));
  await p.addInitScript((s) => localStorage.setItem('bot-arena-fps:settings', JSON.stringify(s)), { map, mode, weapon, muted: true, quality: process.env.Q ?? 'high', level: 3 });
  await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 });
  await p.evaluate(() => { (window as any).game.test = true; }); await p.click('.big'); await p.waitForFunction(() => (window as any).game.state === 'play');
  await p.evaluate(() => { const g = (window as any).game, w = g.world, B = w.brains.find((x: any) => x)!.constructor; if (w.mode.id !== 'practice') { w.brains[0] = new B(5, 77); g.auto = true; } });
  await p.screenshot({ path: `shots/play-${map}-${weapon}-start.png` });
  // run ahead without drawing, then stop at telling moments
  const go = (what: string) => p.evaluate(([w, s]) => { const g = (window as any).game, me = g.world.ents[0]; for (let i = 0; i < 60 * Number(s); i++) { g.tick(1 / 60, false); const t = g.world.time; if (w === 'ads' ? me.ads > 0.95 && me.alive && t - me.lastShot < 0.1 : w === 'hip' ? me.alive && me.ads < 0.2 && t - me.lastShot < 0.04 : w === 'reload' ? me.alive && me.reloadUntil - t > 0.4 && me.reloadUntil - t < me.weapon.reload * 0.6 : w === 'dead' ? !me.alive && me.killer >= 0 : me.sprinting && i > 90) break; } g.tick(1 / 60); const st = g.state; g.state = 'pause'; g.was = st; }, [what, secs]);
  for (const k of ['hip', 'ads', 'reload', 'sprint', 'dead']) { await go(k); await p.screenshot({ path: `shots/play-${map}-${weapon}-${k}.png` }); await p.evaluate(() => { const g = (window as any).game; g.state = g.was; }); }
  if (errs.length) console.log([...new Set(errs)].slice(0, 10).join('\n')); console.log(map, weapon, 'done', await p.evaluate(() => { const g = (window as any).game; return { time: g.world.time.toFixed(1), k: g.world.ents[0].stats.kills, d: g.world.ents[0].stats.deaths, state: g.state }; }));
} finally { await b.close(); }
