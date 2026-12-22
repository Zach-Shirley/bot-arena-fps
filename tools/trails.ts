/** How much of the screen bullet trails cover, frame by frame, at a fixed frame rate. Turns while firing, then stands beside an enemy's line of fire. Usage: trails.ts [url] [name] */
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5190/', name = process.argv[3] ?? 'now';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [size, w, h] of [['desktop', 1280, 720], ['phone', 844, 390]] as const) for (const map of ['steelworks', 'oldtown', 'dyeyard']) {
  const phone = size === 'phone', c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone, deviceScaleFactor: phone ? 3 : 1 }), p = await c.newPage(); p.on('pageerror', (e) => console.log('ERROR', e.message));
  await p.addInitScript((m) => localStorage.setItem('bot-arena-fps:settings', JSON.stringify({ muted: true, map: m, mode: 'duel', level: 1, shown: true, damage: false })), map);
  await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 }); if (phone) await p.tap('[data-a=play]'); else await p.click('[data-a=play]'); await p.waitForFunction(() => (window as any).game.state === 'play' && (window as any).game.world.live, null, { timeout: 20000 });
  for (const who of ['own', 'enemy']) for (const fps of [20, 60, 144]) {
    const r = await p.evaluate(([who, fps]) => {
      const g = (window as any).game, W = g.world, me = W.ents[0], o = W.ents[1], n = W.map.nav, fx = g.stage.fx, mesh = fx.tracers, cv = document.getElementById('view') as HTMLCanvasElement; g.auto = true; g.frame = () => {}; g.lost = true; for (const x of W.brains) if (x) x.think = () => {};
      // an open spot with a long view, enemy about 14 m ahead and a little to one side
      let k = 0; for (let i = 0; i < n.tn; i++) if (n.ty[i] < 0.3 && n.open[i] > n.open[k]) k = i; let e = -1, best = 1e9; for (let i = 0; i < n.tn; i++) { const d = Math.hypot(n.tx[i] - n.tx[k], n.tz[i] - n.tz[k]); if (n.see[k * n.tn + i] && n.ty[i] < 0.6 && Math.abs(d - 14) < best) { best = Math.abs(d - 14); e = i; } }
      const put = (q: any, i: number) => Object.assign(q, { x: n.tx[i], y: n.ty[i], z: n.tz[i], lx: n.tx[i], ly: n.ty[i], lz: n.tz[i], vx: 0, vz: 0, hp: 100, protectedUntil: 1e9, slot: 0, primary: 'rifle', reloadUntil: 0 }); put(me, k); put(o, e); const yaw = Math.atan2(-(o.x - me.x), -(o.z - me.z)); me.pitch = o.pitch = 0; me.yaw = yaw + (who === 'own' ? 0.6 : 0.12); o.yaw = yaw + Math.PI + 0.035; fx.clear();
      const s = document.createElement('canvas'); s.width = 422; s.height = Math.round((422 * innerHeight) / innerWidth); const x = s.getContext('2d', { willReadFrequently: true })!; const grab = () => { x.drawImage(cv, 0, 0, s.width, s.height); return x.getImageData(0, 0, s.width, s.height).data; };
      let worst = -1, sum = 0, seen = 0, most = 0, pic = '', frames = 0; const N = Math.round(fps * 1.2);
      for (let f = 0; f < N; f++) {
        for (const q of [me, o]) { q.mags[0] = 30; q.hp = 100; Object.assign(q.input, { fire: false, fwd: 0, side: 0 }); } const s2 = who === 'own' ? me : o; s2.input.fire = true; if (who === 'own') { me.look(-1.2 / fps, 0); me.input.side = 1; }
        g.tick(1 / fps); mesh.visible = true; g.stage.render(true); const A = grab(); const url = fps === 60 ? cv.toDataURL('image/jpeg', 0.85) : ','; mesh.visible = false; g.stage.render(true); const B = grab(); mesh.visible = true; let c = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 60) c++; c = (100 * c) / (A.length / 4); frames++; sum += c; if (c > 0.02) seen++; most = Math.max(most, fx.tr.length); if (c > worst) { worst = c; pic = url; }
      }
      me.input.fire = o.input.fire = false; for (let i = 0; i < 30; i++) g.tick(1 / 60, false); return { worst: +worst.toFixed(2), mean: +(sum / frames).toFixed(2), framesWithTrail: `${Math.round((100 * seen) / frames)}%`, most, pic };
    }, [who, fps] as const);
    const { pic, ...rest } = r; console.log(size, map, who, `${fps}fps`, JSON.stringify(rest)); if (fps === 60) (await import('node:fs')).writeFileSync(`shots/tr-${name}-${size}-${map}-${who}.jpg`, Buffer.from(pic.split(',')[1], 'base64'));
  } await c.close();
}
await b.close();
