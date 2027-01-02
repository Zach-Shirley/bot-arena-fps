/**
 * Thumbs instead of mouse and keys: a stick wherever the left thumb lands, looking anywhere on the right, and buttons.
 * Nothing here runs unless a finger started the match, so mouse and keyboard play is untouched.
 */
export type Tap = 'jump' | 'crouch' | 'aim' | 'reload' | 'frag' | 'melee' | 'swap' | 'gear';
const REACH = 54, BUTTONS: [string, string][] = [['fire', 'Fire'], ['aim', 'Aim'], ['jump', 'Jump'], ['crouch', 'Crouch'], ['reload', 'Reload'], ['frag', 'Grenade'], ['melee', 'Knife'], ['swap', 'Swap'], ['gear', 'Gear']];

export class Touch {
  /** The last thing pressed was a finger. Starts true on devices whose main pointer is a finger. */
  on = matchMedia('(pointer: coarse)').matches;
  /** Stick, -1 to 1: right and forward. */
  x = 0; y = 0; fire = false; jump = false; low = false; ads = false; board = false; slideTill = 0; private taps = new Set<Tap>();
  /** Looking slows a little near an enemy when aim assist is on. */
  drag = 1;
  onLook: (dx: number, dy: number) => void = () => {}; onPause: () => void = () => {}; onMode: () => void = () => {};
  private el: HTMLElement; private stick: HTMLElement; private knob: HTMLElement; private b: Record<string, HTMLElement> = {}; private moveId = -1; private ox = 0; private oy = 0; private looks = new Map<number, [number, number]>();
  constructor(root: HTMLElement) {
    const add = (c: string, to: HTMLElement, text = '') => { const e = document.createElement('div'); e.className = c; e.textContent = text; to.append(e); return e; };
    this.el = add('touch hide', root); this.stick = add('stick', this.el); this.knob = add('knob', this.stick);
    for (const [k, label] of BUTTONS) this.b[k] = add(`tb t-${k}`, this.el, label); this.b.pause = add('tb t-pause', this.el, 'Pause'); this.b.board = add('tb t-board', this.el, 'Scores');
    for (const k in this.b) this.b[k].dataset.b = k;
    addEventListener('pointerdown', (e) => { const t = e.pointerType !== 'mouse'; if (t !== this.on && this.el.classList.contains('hide')) { this.on = t; this.onMode(); } }, { capture: true });
    // keeps the page from scrolling, zooming or sending made-up mouse clicks while playing
    this.el.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); this.el.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturestart', (e) => { if (!this.el.classList.contains('hide')) e.preventDefault(); });
    this.el.addEventListener('pointerdown', (e) => this.press(e)); this.el.addEventListener('pointermove', (e) => this.move(e)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.el.addEventListener(n, (e) => { if (n !== 'lostpointercapture' || e.target === this.el) this.lift(e as PointerEvent); });
  }
  show(v: boolean): void { this.el.classList.toggle('hide', !v); if (!v) this.clear(); }
  clear(): void { this.x = this.y = 0; this.fire = this.jump = this.low = this.ads = this.board = false; this.slideTill = 0; this.taps.clear(); this.moveId = -1; this.looks.clear(); this.held.clear(); this.stick.classList.remove('on'); for (const k in this.b) this.b[k].classList.remove('on'); }
  private held = new Map<number, string>();
  private press(e: PointerEvent): void {
    const k = (e.target as HTMLElement).dataset.b; try { this.el.setPointerCapture(e.pointerId); } catch { /* finger already lifted */ }
    if (k) {
      if (k === 'pause') { this.onPause(); return; } this.held.set(e.pointerId, k); this.b[k].classList.add('on');
      if (k === 'fire') this.fire = true; else if (k === 'board') this.board = true; else { this.taps.add(k as Tap); if (k === 'jump') this.jump = true; }
      this.looks.set(e.pointerId, [e.clientX, e.clientY]); return; // a thumb on a button can still steer the view
    }
    if (e.clientX < innerWidth * 0.42 && this.moveId < 0) { this.moveId = e.pointerId; this.ox = Math.max(REACH + 14, e.clientX); this.oy = Math.min(innerHeight - REACH - 8, Math.max(REACH + 8, e.clientY)); this.stick.style.left = `${this.ox}px`; this.stick.style.top = `${this.oy}px`; this.stick.classList.add('on'); this.push(e); }
    else this.looks.set(e.pointerId, [e.clientX, e.clientY]);
  }
  private push(e: PointerEvent): void { let dx = e.clientX - this.ox, dy = e.clientY - this.oy; const d = Math.hypot(dx, dy) || 1, c = Math.min(1, d / REACH), v = c < 0.14 ? 0 : c > 0.9 ? 1 : (c - 0.14) / 0.76; dx /= d; dy /= d; this.x = dx * v; this.y = -dy * v; this.knob.style.transform = `translate(${dx * c * REACH}px,${dy * c * REACH}px)`; }
  private move(e: PointerEvent): void {
    if (e.pointerId === this.moveId) { this.push(e); return; } const p = this.looks.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (this.held.get(e.pointerId) !== 'board') this.onLook(dx, dy);
  }
  private lift(e: PointerEvent): void {
    if (e.pointerId === this.moveId) { this.moveId = -1; this.x = this.y = 0; this.stick.classList.remove('on'); } this.looks.delete(e.pointerId); const k = this.held.get(e.pointerId); if (!k) return; this.held.delete(e.pointerId);
    if ([...this.held.values()].includes(k)) return; if (k === 'fire') this.fire = false; else if (k === 'jump') this.jump = false; else if (k === 'board') this.board = false; if (k !== 'aim' && k !== 'crouch') this.b[k].classList.remove('on');
  }
  /** The gear button carries the gear's own name, and is hidden without one. `k`: how far recharged. */
  gear(name: string | null, k: number): void { const b = this.b.gear, t = name ?? ''; if (b.textContent !== t) b.textContent = t; b.classList.toggle('none', !name); b.style.setProperty('--k', String(Math.round(k * 40) / 40)); }
  /** Waiting to respawn: only Pause and Scores make sense. */
  out(v: boolean): void { this.el.classList.toggle('out', v); }
  /** A thumb is steering or moving, so aim assist may help. */
  get busy(): boolean { return this.looks.size > 0 || this.moveId >= 0; }
  /** True once per press. */
  tap(k: Tap): boolean { return this.taps.has(k); }
  /** Call once per simulation step, after the presses have been read. */
  endTick(): void { this.taps.clear(); this.b.aim.classList.toggle('on', this.ads); this.b.crouch.classList.toggle('on', this.low); }
}
