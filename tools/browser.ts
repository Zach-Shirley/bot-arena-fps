/** End-to-end checks in a real, muted browser. Usage: browser.ts [url] [part]   parts: flow, saves, faults, phone */
import { chromium, type Page } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5186/', part = process.argv[3] ?? 'all'; let bad = 0;
const check = (n: string, ok: boolean, d: unknown = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${d !== '' ? '  ' + JSON.stringify(d) : ''}`); };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const open = async (save: unknown, o: Record<string, unknown> = {}) => {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, ...o }), p = await c.newPage(), errs: string[] = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('requestfailed', (r) => errs.push('request ' + r.url()));
  if (save !== undefined) await p.addInitScript((s) => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('bot-arena-fps:settings', typeof s === 'string' ? s : JSON.stringify(s)); } }, save);
  await p.goto(url); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 }); return { p, errs, c };
};
const G = <T>(p: Page, f: string): Promise<T> => p.evaluate(`(()=>{const g=window.game,w=g.world,me=w.ents[0];return (${f})})()`) as Promise<T>;
const state = (p: Page, s: string, t = 15000) => p.waitForFunction((x) => (window as any).game.state === x, s, { timeout: t }).then(() => true, () => false);
const quiet = { map: 'range', mode: 'duel', level: 1, muted: true, quality: 'low' };
if (part === 'all' || part === 'flow') {
  const { p, errs } = await open(quiet);
  await p.click('.big'); check('play starts a match', await state(p, 'play')); check('mouse is captured', await G(p, 'g.ctl.locked'));
  await p.waitForFunction(() => (window as any).game.world.live, null, { timeout: 15000 });
  const a = await G<number[]>(p, '[me.x,me.z,me.yaw]'); await p.keyboard.down('KeyW'); await p.waitForTimeout(900); await p.mouse.move(700, 300); await p.mouse.move(820, 300, { steps: 12 }); await p.keyboard.up('KeyW');
  const c = await G<number[]>(p, '[me.x,me.z,me.yaw]'); check('W walks', Math.hypot(c[0] - a[0], c[1] - a[1]) > 1.5, +Math.hypot(c[0] - a[0], c[1] - a[1]).toFixed(1)); check('mouse turns the view', Math.abs(c[2] - a[2]) > 0.02, +(c[2] - a[2]).toFixed(3));
  const m0 = await G<number>(p, 'me.mags[0]'); await p.mouse.down(); await p.waitForTimeout(500); await p.mouse.up(); check('left button shoots', (await G<number>(p, 'me.mags[0]')) < m0);
  await p.mouse.down({ button: 'right' }); await p.waitForTimeout(500); check('right button aims', (await G<number>(p, 'me.ads')) > 0.8); await p.mouse.up({ button: 'right' });
  const aim = await p.evaluate(() => { const g = (window as any).game, w = g.world, me = w.ents[0], c = g.stage.camera; g.auto = true; const V = c.position.constructor; let worst = 0, n = 0, dot = 0; Object.assign(me.input, { ads: true, fire: false, fwd: 0, side: 0 }); for (let i = 0; i < 40; i++) g.tick(1 / 60, false); for (let i = 0; i < 90; i++) { me.input.fire = i % 25 === 0; me.hp = 100; g.tick(1 / 60, false); for (const e of w.events) if (e.type === 'shot' && e.id === 0) { const v = new V(e.tx, e.ty, e.tz).project(c); worst = Math.max(worst, Math.hypot(v.x * innerWidth / 2, v.y * innerHeight / 2)); n++; } const vm = g.stage.vm, q = vm.camera; vm.scene.updateMatrixWorld(true); q.updateMatrixWorld(true); const s = vm.dot.getWorldPosition(new V()).project(q); dot = Math.max(dot, Math.hypot(s.x * innerWidth / 2, s.y * innerHeight / 2)); } me.input.fire = me.input.ads = false; g.auto = false; return { shots: n, pixelsOff: Math.round(worst), dotOff: Math.round(dot) }; }); check('aimed shots land on the crosshair', aim.shots > 0 && aim.pixelsOff < 30 && aim.dotOff < 8, aim);
  await p.keyboard.press('KeyR'); await p.waitForTimeout(200); check('R reloads', await G(p, 'me.reloadUntil>0||me.mags[0]===me.weapon.mag'));
  await p.keyboard.press('KeyQ'); await p.waitForTimeout(400); check('Q swaps', (await G(p, 'me.slot')) === 1); await p.keyboard.press('Space'); await p.waitForTimeout(120); check('Space jumps', await G(p, '!me.grounded||me.vy>0'));
  await p.keyboard.press('KeyM'); check('M toggles sound and is saved', (await p.evaluate(() => JSON.parse(localStorage.getItem('bot-arena-fps:settings')!).muted)) === false); await p.keyboard.press('KeyM');
  await p.evaluate(() => document.exitPointerLock()); check('losing the mouse pauses', await state(p, 'pause', 4000)); const t0 = await G<number>(p, 'w.time'); await p.waitForTimeout(500); check('time stops while paused', (await G<number>(p, 'w.time')) === t0);
  await p.click('[data-a=s]'); await p.fill('#o-sens', '3.5'); await p.fill('#o-fov', '110'); await p.selectOption('#o-enemy', 'magenta'); await p.click('[data-a=done]'); await p.click('[data-a=r]'); check('resume continues', await state(p, 'play', 6000)); await p.waitForTimeout(300); check('field of view applied', Math.abs((await G<number>(p, 'g.stage.camera.fov')) - 2 * Math.atan(Math.tan(55 * Math.PI / 180) / (16 / 9)) * 180 / Math.PI) < 6);
  const end = await p.evaluate(() => { const g = (window as any).game; g.test = true; g.auto = true; const w = g.world, B = w.brains[1].constructor; w.brains[0] = new B(5, 3); for (let i = 0; i < 60 * 700 && !w.over; i++) g.tick(1 / 60, false); return { over: w.over, state: g.state, k: w.ents.map((e: any) => e.stats.kills), t: Math.round(w.time) }; });
  check('match reaches an end', end.over && end.state === 'end', end); check('results screen shows', await p.isVisible('text=Rematch')); await p.screenshot({ path: 'shots/results.png' });
  const t1 = Date.now(); await p.click('text=Rematch'); check('rematch starts at once', await state(p, 'play', 4000), `${Date.now() - t1} ms`); check('rematch is a fresh match', (await G<number>(p, 'w.time')) < 3 && (await G<number>(p, 'me.stats.kills')) === 0);
  await p.evaluate(() => (window as any).game.pause()); await p.click('[data-a=q]'); check('leave returns to the menu', await state(p, 'menu'));
  await p.reload(); await p.waitForFunction(() => (window as any).game?.state === 'menu', null, { timeout: 60000 }); check('settings survive a reload', await G(p, 'g.s.sens===3.5&&g.s.fov===110&&g.s.enemy==="magenta"')); check('no errors in play', errs.length === 0, errs.slice(0, 4));
}
if (part === 'all' || part === 'saves') {
  for (const [n, s] of [['broken save', '{oops'], ['old or foreign values', { map: 'gone', mode: 'nope', weapon: 'banana', level: 99, sens: 'x', fov: null, keys: { forward: 'KeyE' } }], ['no save', undefined]] as const) { const { p, errs, c } = await open(s); await p.evaluate(() => { (window as any).game.test = true; }); await p.click('.big'); check(`${n}: a match still starts`, (await state(p, 'play', 40000)) && errs.length === 0, errs.slice(0, 3)); await c.close(); }
}
if (part === 'all' || part === 'faults') {
  const { p, errs } = await open(quiet); await p.evaluate(() => { (window as any).game.test = true; }); await p.click('.big'); await state(p, 'play');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); check('hiding the tab pauses', (await G(p, 'g.state')) === 'pause'); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.click('[data-a=r]'); await state(p, 'play');
  await p.evaluate(() => { const g = (window as any).game; g.ext = g.stage.gl.getContext().getExtension('WEBGL_lose_context'); g.ext.loseContext(); }); await p.waitForTimeout(500); check('lost graphics pauses and explains', (await G(p, 'g.state')) === 'pause' && await p.isVisible('text=Graphics stopped'));
  await p.evaluate(() => (window as any).game.ext.restoreContext()); await p.waitForTimeout(1500); check('restored graphics offers to resume', await p.isVisible('text=Graphics are back')); await p.click('.sheet .big'); check('play continues after recovery', await state(p, 'play')); await p.waitForTimeout(1500); await p.screenshot({ path: 'shots/restored.png' }); check('no page errors', errs.filter((e) => !/context/i.test(e)).length === 0, errs.slice(0, 4));
}
if (part === 'all' || part === 'phone') {
  const { p, errs } = await open(undefined, { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); check('phone says touch is not supported', await p.isVisible('text=needs a mouse and keyboard')); check('phone offers watching, not playing', await p.isVisible('text=Watch the bots') && !(await p.isVisible('[data-a=play]')));
  check('nothing runs off the side', await p.evaluate(() => [...document.querySelectorAll('.menu *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1))); await p.screenshot({ path: 'shots/phone.png' }); await p.tap('text=Watch the bots'); await p.waitForTimeout(800); await p.screenshot({ path: 'shots/phone-watch.png' }); check('no errors on phone', errs.length === 0, errs.slice(0, 3));
}
await b.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
