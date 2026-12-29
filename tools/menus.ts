/** Does the whole menu fit without scrolling at common window sizes? Saves pictures to shots/. Usage: menus.ts [url] */
import { launch } from './launch.ts';
const url = process.argv[2] ?? 'http://localhost:5187/', b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.addInitScript(() => localStorage.setItem('bot-arena-fps:settings', JSON.stringify({ muted: true, trained: true }))); /* a first visit gets a shorter menu */ await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 }); let bad = 0;
for (const [w, h] of [[1280, 585], [1280, 720], [1536, 730], [1600, 900], [1920, 950]]) {
  await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await p.screenshot({ path: `shots/menu-${w}x${h}.png` });
  const r = await p.evaluate(() => { const m = document.querySelector('.menu')!, go = document.querySelector('.go .big')!.getBoundingClientRect().top; return { hidden: [...m.querySelectorAll('.guns button')].filter((x) => x.getBoundingClientRect().bottom > go).length, scroll: m.scrollHeight - m.clientHeight }; });
  if (r.hidden) bad++; console.log(`${r.hidden ? 'FAIL' : 'ok  '} ${w}x${h}`, r);
}
await b.close(); process.exit(bad ? 1 : 0);
