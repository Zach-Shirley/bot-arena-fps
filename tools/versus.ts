/** Compares two builds on this PC's graphics chip, taking turns so other load hits both alike. Usage: versus.ts <old url> <new url> [quality] [maps] [rounds] */
import { chromium, type Page } from 'playwright-core';
const [a, z, quality = 'medium', maps = 'steelworks,oldtown,dyeyard', rounds = '14'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const V: Record<string, number[][]> = { steelworks: [[-15, 1.65, 3.5, -1.35], [6, 1.65, 9.5, 0.9]], oldtown: [[9, 1.65, 7, 0.75], [-14, 1.65, -19, -1.5]], dyeyard: [[-7, 1.65, 9, -0.75], [14, 1.65, 13.2, 1.2]] };
try {
  for (const map of maps.split(',')) {
    const open = async (url: string): Promise<Page> => { const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); await p.addInitScript((s) => localStorage.setItem('bot-arena-fps:settings', JSON.stringify(s)), { map, quality, muted: true }); await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 90000 }); await p.evaluate(() => { const g = (window as any).game; g.state = 'pause'; g.tick = () => {}; }); return p; };
    const ps = [await open(a), await open(z)], T: number[][] = [[], []];
    for (let r = 0; r < +rounds; r++) for (const i of r % 2 ? [1, 0] : [0, 1]) T[i].push(...await ps[i].evaluate((q) => { const st = (window as any).game.stage, gl = st.gl.getContext(), px = new Uint8Array(4), c = st.camera, o: number[] = []; c.clearViewOffset(); c.fov = 70; c.position.set(q[0], q[1], q[2]); c.rotation.set(0.05, q[3], 0, 'YXZ'); c.updateProjectionMatrix(); c.updateMatrixWorld(); for (let i = 0; i < 8; i++) { const t = performance.now(); st.render(true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 1) o.push(performance.now() - t); } return o; }, V[map][r >> 1 & 1]));
    const q = (t: number[], f: number) => t.sort((x, y) => x - y)[Math.floor(t.length * f)]; console.log(`${map} ${quality}: old ${q(T[0], 0.5).toFixed(1)} ms, new ${q(T[1], 0.5).toFixed(1)} ms a frame (best quarter ${q(T[0], 0.25).toFixed(1)} -> ${q(T[1], 0.25).toFixed(1)})`);
    for (const p of ps) await p.context().close();
  }
} finally { await b.close(); }
