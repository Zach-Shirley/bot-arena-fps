/** Splits a medium-quality frame into geometry, pixels and passes. Rounds are interleaved so other load on the PC hits every case alike. Usage: cost.ts [url] [map] [rounds] */
import { chromium } from 'playwright-core';
const [url = 'http://localhost:5187/', map = 'steelworks', rounds = '8'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.addInitScript((s) => localStorage.setItem('bot-arena-fps:settings', JSON.stringify(s)), { map, quality: 'medium', muted: true });
  await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 });
  console.log(map, JSON.stringify(await p.evaluate((R) => {
    const g = (window as any).game, st = g.stage, gl = st.gl.getContext(), px = new Uint8Array(4); g.state = 'pause'; const c = st.camera, V: Record<string, number[]> = { steelworks: [-15, 1.65, 3.5, -1.35], oldtown: [9, 1.65, 7, 0.75], dyeyard: [-7, 1.65, 9, -0.75] }, v = V[g.world.map.id]; c.clearViewOffset(); c.fov = 70; c.position.set(v[0], v[1], v[2]); c.rotation.set(0.05, v[3], 0, 'YXZ'); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const frame = () => { const t = performance.now(); st.render(true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    const noop = () => {}, vis = (f: (o: any) => boolean) => { const L: any[] = []; st.scene.traverse((o: any) => { if (o.isMesh && o.visible && f(o)) L.push(o); }); return [() => L.forEach((o) => { o.visible = false; }), () => L.forEach((o) => { o.visible = true; })]; };
    const map_ = vis((o) => o.parent === st.view.group), depth = vis((o) => o.renderOrder === -20), extras = vis((o) => o.parent === st.extras.group), bots = vis((o) => { let q = o; while (q) { if (st.robots.some((r: any) => r.root === q)) return true; q = q.parent; } return false; });
    const cases: [string, () => void, () => void][] = [['medium', noop, noop], ['no map', map_[0], map_[1]], ['no depth pass', depth[0], depth[1]], ['no scenery or sky', extras[0], extras[1]], ['no robots', bots[0], bots[1]], ['no bloom', () => { st.bloom.enabled = false; }, () => { st.bloom.enabled = true; }], ['no gun', () => { st.vm.scene.visible = false; }, () => { st.vm.scene.visible = true; }], ['tenth of the pixels', () => { st.auto = 0.316; st.resize(); }, () => { st.auto = 1; st.resize(); }]];
    const T: Record<string, number[]> = {}; for (const k of cases) { k[1](); frame(); frame(); k[2](); } for (let r = 0; r < R; r++) for (const [n, on, off] of cases) { on(); frame(); for (let i = 0; i < 4; i++) (T[n] ??= []).push(frame()); off(); }
    const o: Record<string, number> = {}; for (const k in T) o[k] = +T[k].sort((x, y) => x - y)[T[k].length >> 2].toFixed(1); const i = st.gl.info; i.autoReset = false; i.reset(); st.render(true); return { ...o, calls: i.render.calls, tris: i.render.triangles };
  }, +rounds)));
} finally { await b.close(); }
