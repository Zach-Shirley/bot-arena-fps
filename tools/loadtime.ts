/** How long the first load takes and what it spends time on. */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const c = await p.context().newCDPSession(p);
await p.addInitScript((m) => localStorage.setItem('bot-arena-fps:settings', JSON.stringify({ map: m, muted: true })), process.argv[2] ?? 'steelworks');
await c.send('Profiler.enable'); await c.send('Profiler.start'); const t = Date.now();
await p.goto(process.argv[3] ?? 'http://localhost:5186/'); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 }); console.log('ms', Date.now() - t);
const { profile } = await c.send('Profiler.stop') as any; const self = new Map<string, number>(), dt = profile.timeDeltas, by = new Map(profile.nodes.map((n: any) => [n.id, n]));
profile.samples.forEach((s: number, i: number) => { const n = by.get(s) as any, k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()?.split('?')[0]}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) ?? 0) + dt[i] / 1000); });
console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n')); await b.close();
