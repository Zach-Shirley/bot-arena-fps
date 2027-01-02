/** Do the front page, campaign and quick match fit at common window sizes, with the main button always on screen? Saves pictures to shots/. Usage: menus.ts [url] */
import { launch } from './launch.ts';
const url = process.argv[2] ?? 'http://localhost:5187/', b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.addInitScript(() => localStorage.setItem('bot-arena-fps:settings', JSON.stringify({ muted: true, trained: true }))); /* a first visit gets a shorter menu */ await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 }); let bad = 0;
for (const page of ['home', 'camp', 'quick']) {
  await p.evaluate(() => (document.querySelector('[data-a=home]') as HTMLElement | null)?.click()); if (page !== 'home') await p.click(`[data-a=${page}]`);
  for (const [w, h] of [[1280, 585], [1280, 720], [1536, 730], [1600, 900], [1920, 950], [390, 844], [844, 390]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await p.screenshot({ path: `shots/menu-${page}-${w}x${h}.png` });
    const r = await p.evaluate(() => { const m = document.querySelector('.menu')!, go = document.querySelector('.menu .big')!.getBoundingClientRect(); return { scroll: m.scrollHeight - m.clientHeight, wide: m.scrollWidth - m.clientWidth, button: go.top >= 0 && go.bottom <= innerHeight + 1 && go.right <= innerWidth + 1 }; });
    const fail = !r.button || r.wide > 1 || (w > 1000 && h > 700 && r.scroll > 1); if (fail) bad++; console.log(`${fail ? 'FAIL' : 'ok  '} ${page} ${w}x${h}`, r);
  }
}
await b.close(); process.exit(bad ? 1 : 0);
