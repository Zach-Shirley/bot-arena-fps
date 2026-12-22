import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.addInitScript(() => localStorage.setItem('bot-arena-fps:settings', JSON.stringify({ map: 'oldtown', muted: true })));
await p.goto('http://localhost:5186/'); await p.waitForFunction(() => (window as any).game?.stage?.probes, null, { timeout: 60000 });
console.log(await p.evaluate(() => { const g = (window as any).game.stage.gl; const f = () => g.info.programs.map((q: any) => `${q.name}|${q.type}|${q.usedTimes}|${q.cacheKey.length}`); return new Promise((r) => { const a = f(); const t = setInterval(() => { if ((window as any).game.state === 'menu') { clearInterval(t); setTimeout(() => r({ before: a, after: f(), ext: !!g.getContext().getExtension('KHR_parallel_shader_compile') }), 500); } }, 50); }); }));
await b.close();
