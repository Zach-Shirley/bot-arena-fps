/**
 * The only way the test tools open a hidden browser. It is muted, and the mouse and keyboard capture are pretend: hidden Chrome's real
 * pointer lock can trap this PC's actual mouse. In a page, `__lock.refuse = true` refuses the mouse, `__lock.drop()` takes it away and `__lock.asked` counts requests.
 */
import os from 'node:os';
import { chromium, type Browser } from 'playwright-core';

const fake = () => {
  const k = (navigator as any).keyboard; if (k) { Object.getPrototypeOf(k).lock = () => Promise.resolve(); Object.getPrototypeOf(k).unlock = () => {}; }
  if ((window as any).__lock) return; // the helper below has already done the mouse
  let el: Element | null = null; const say = (n: string) => setTimeout(() => document.dispatchEvent(new Event(n)), 0);
  const L = ((window as any).__lock = { refuse: false, asked: 0, drop() { if (el) { el = null; say('pointerlockchange'); } } });
  Element.prototype.requestPointerLock = function (this: Element) { L.asked++; if (L.refuse) { say('pointerlockerror'); return Promise.reject(new DOMException('refused by the test', 'NotAllowedError')); } el = this; say('pointerlockchange'); return Promise.resolve(); };
  Document.prototype.exitPointerLock = () => L.drop(); Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => el });
  addEventListener('blur', () => L.drop()); addEventListener('keydown', (e) => { if (e.key === 'Escape') L.drop(); }, true);
};

export async function launch(): Promise<Browser> {
  // On the author's PC a helper beside the project keeps test browsers at the lowest priority and pretends the mouse capture. Elsewhere they run normally and `fake` does the mouse too.
  const helper = '../../quiet-chrome.mjs', calm = await import(helper).catch(() => null); if (calm) os.setPriority(19);
  const b = await chromium.launch({ channel: 'chrome', headless: true, timeout: 300000, args: [...(calm?.QUIET_ARGS ?? ['--mute-audio']), '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }); if (calm) await calm.quiet(b);
  const make = b.newContext.bind(b); b.newContext = async (o) => { const c = await make(o); await c.addInitScript(fake); return c; };
  b.newPage = async (o) => { const c = await b.newContext(o), p = await c.newPage(); p.on('close', () => void c.close().catch(() => {})); return p; };
  return b;
}
