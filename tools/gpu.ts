/** What each picture feature costs: draws one fixed view repeatedly and waits for the graphics card. Usage: gpu.ts [url] [map] */
import { chromium } from 'playwright-core';
const [url = 'http://localhost:5187/', map = 'steelworks'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.addInitScript((s) => localStorage.setItem('bot-arena-fps:settings', JSON.stringify(s)), { map, quality: 'high', muted: true });
await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 });
const r = await p.evaluate(() => {
  const g = (window as any).game, st = g.stage, gl = st.gl.getContext(), px = new Uint8Array(4); g.state = 'pause'; const c = st.camera; c.clearViewOffset(); c.fov = 70; c.position.set(-9.5, 1.65, 3); c.rotation.set(0.05, -1.3, 0, 'YXZ'); c.updateProjectionMatrix(); c.updateMatrixWorld();
  const time = (n = 12) => { st.render(false); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const a: number[] = []; for (let i = 0; i < n; i++) { const t = performance.now(); st.render(false); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - t); } return +a.sort((x, y) => x - y)[n >> 1].toFixed(1); };
  const o: Record<string, number> = {}; o.high = time(); st.bloom.enabled = false; o['high, no bloom'] = time(); st.bloom.enabled = true; st.setQuality('medium'); o.medium = time(); st.bloom.enabled = false; o['medium, no bloom'] = time(); st.bloom.enabled = true; st.fxaa.enabled = false; o['medium, no edge pass'] = time(); st.setQuality('low'); o.low = time(); st.scene.overrideMaterial = new st.robots[0].glow.constructor({ color: 0x888888 }); o['low, flat material'] = time(); return o;
});
console.log(map, r); await b.close();
