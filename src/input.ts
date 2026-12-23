/** Mouse and keyboard. Quick taps are latched so a click shorter than one simulation step still counts. */
import type { Settings } from './settings.ts';
const CAPTURE = ['Escape', 'Space', 'Enter', 'Backspace', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Backquote', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Comma', 'Period', 'Slash', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => 'Key' + c), ...[...'0123456789'].map((c) => 'Digit' + c), ...Array.from({ length: 10 }, (_, i) => 'F' + (i + 1))];
export class Controls {
  down = new Set<string>(); mouse = [false, false, false]; private tap = new Set<string>(); locked = false; wheel = 0; adsOn = false;
  onLook: (dx: number, dy: number) => void = () => {}; onLock: (on: boolean) => void = () => {}; onKey: (code: string) => void = () => {}; private el: HTMLElement; private s: Settings; private skip = 0;
  constructor(el: HTMLElement, s: Settings) {
    this.el = el; this.s = s;
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.skip = 2; this.clear(); this.onLock(this.locked); });
    document.addEventListener('mousemove', (e) => { if (!this.locked) return; if (this.skip > 0) { this.skip--; return; } if (Math.abs(e.movementX) > 700 || Math.abs(e.movementY) > 700) return; this.onLook(e.movementX, e.movementY); });
    addEventListener('mousedown', (e) => { if (!this.locked) return; e.preventDefault(); this.mouse[e.button] = true; this.tap.add('m' + e.button); if (e.button === 2 && s.toggleAds) this.adsOn = !this.adsOn; });
    addEventListener('mouseup', (e) => { this.mouse[e.button] = false; }); addEventListener('contextmenu', (e) => { if (this.locked || e.target === el) e.preventDefault(); });
    addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('keydown', (e) => { if (this.locked && e.code !== 'F11' && e.code !== 'F12') e.preventDefault(); if (e.repeat) return; this.down.add(e.code); this.tap.add(e.code); this.onKey(e.code); }); addEventListener('keyup', (e) => { this.down.delete(e.code); }); addEventListener('blur', () => this.clear());
  }
  clear(): void { this.down.clear(); this.tap.clear(); this.mouse = [false, false, false]; this.wheel = 0; this.adsOn = false; }
  held(a: string): boolean { return this.down.has(this.s.keys[a]); }
  /** True once per press, or while held when `hold` is set. */
  hit(a: string): boolean { const k = a.startsWith('m') && a.length === 2 ? a : this.s.keys[a] ?? a; return this.tap.has(k); }
  endTick(): void { this.tap.clear(); this.wheel = 0; }
  private asking: Promise<boolean> | null = null;
  /** One request at a time: a late refusal of one would undo another that had been granted. */
  lock(): Promise<boolean> { return (this.asking ??= this.ask().finally(() => { this.asking = null; })); }
  private async ask(): Promise<boolean> {
    const el = this.el; if (document.pointerLockElement === el) return true;
    try { await (el.requestPointerLock as (o?: object) => Promise<void> | undefined).call(el, { unadjustedMovement: true }); } catch { try { await el.requestPointerLock(); } catch { return false; } }
    // Safari and older browsers answer with an event instead of a promise
    for (let i = 0; i < 20 && document.pointerLockElement !== el; i++) await new Promise((r) => setTimeout(r, 25)); return document.pointerLockElement === el;
  }
  release(): void { this.keys(false); if (document.pointerLockElement) document.exitPointerLock(); }
  /** The browser is handing every key to the game, Escape included. Only Chrome and Edge can, and only in full screen. */
  captured = false;
  /** Alt, Tab and the Windows key are left alone, so Alt+Tab still works. */
  async keys(on: boolean): Promise<void> {
    const k = (navigator as unknown as { keyboard?: { lock?: (c: string[]) => Promise<void>; unlock(): void } }).keyboard; if (!k?.lock) return;
    if (!on) { this.captured = false; k.unlock(); return; }
    try { await k.lock(CAPTURE); this.captured = !!document.fullscreenElement; } catch { this.captured = false; }
  }
}
