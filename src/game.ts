/** Ties the simulation to the screen, the speakers and the player. */
import * as THREE from 'three';
import { Sound } from './audio/sound.ts';
import { CHAPTERS, loadProgress, nextUp, record, saveProgress, table, won, type Grade } from './campaign.ts';
import { Controls } from './input.ts';
import { Stage } from './render/stage.ts';
import { save, type Settings } from './settings.ts';
import { Brain, Dummy, pickWeapon } from './sim/bot/brain.ts';
import { RIVALS, type HabitId } from './sim/bot/habits.ts';
import { LEVEL_NAMES, skillAt } from './sim/bot/skill.ts';
import { loadMap } from './sim/maps/index.ts';
import { EYE_DROP, type Ent } from './sim/player.ts';
import { Rng, clamp, wrap } from './sim/rng.ts';
import { PRESS, pressClock } from './sim/movers.ts';
import { GEAR, PRIMARIES, WEAPONS, type WeaponId } from './sim/weapons.ts';
import { DT, MODES, World, type Ev, type Mode, type ModeId } from './sim/world.ts';
import { Touch } from './touch.ts';
import { Warmup } from './warmup.ts';
import { Hud } from './ui/hud.ts';
import { keyLabel, Screens } from './ui/screens.ts';

const NAMES = ['Rivet', 'Gasket', 'Piston', 'Flint', 'Cog', 'Diesel', 'Anvil', 'Dynamo', 'Copper', 'Magnet', 'Clutch', 'Toggle', 'Sprocket', 'Welder', 'Bearing', 'Solder', 'Camshaft', 'Fuse'];
const ENEMY: Record<Settings['enemy'], number[]> = { red: [0xb3261c, 0xc23a1e, 0xa31c30, 0xb84326, 0x9c2020, 0xc22a34], orange: [0xd0731a, 0xd8851e, 0xc4621a, 0xd99326, 0xc87020, 0xe07c14], magenta: [0xb81f7e, 0xc22c9a, 0xa31c6a, 0xc43a8c, 0x9e2590, 0xcc2a74], green: [0x4fa02a, 0x62ae2c, 0x3f8f2c, 0x72b030, 0x4a9a38, 0x58a820] };
const EYES: Record<Settings['enemy'], number> = { red: 0xffb060, orange: 0xfff0a0, magenta: 0xffa0e0, green: 0xe0ff90 };
const FRIEND = [0x1f7f96, 0x2a8aa0, 0x19708c, 0x2c93a0];
type State = 'load' | 'menu' | 'play' | 'pause' | 'end';

/** Asks for the lettering straight away. Left to itself, WebKit may only fetch it after the menu is up. */
const fonts = (): Promise<unknown> => Promise.race([Promise.all(['500 16px Barlow', '600 16px Barlow', ...[500, 600, 700].map((w) => `${w} 16px "Barlow Condensed"`)].map((f) => document.fonts.load(f).catch(() => new Promise((r) => setTimeout(r, 250)).then(() => document.fonts.load(f))))).catch(() => 0), new Promise((r) => setTimeout(r, 3000))]);

export class Game {
  s: Settings; stage: Stage; sound = new Sound(); ctl: Controls; touch: Touch; hud: Hud; ui: Screens; world!: World; state: State = 'load';
  /** Campaign progress, and the match being played if it is one of its ten. */
  prog = loadProgress(); chapter: number | null = null; private grade: Grade = 1;
  private acc = 0; private last = 0; private me = 0; private camAt = { x: 0, y: 3, z: 0, t: -1, yaw: 0, pitch: 0 }; private lookAt = new THREE.Vector3(); private eyeY = 0; private roll = 0; private dip = 0; private fovK = 0; private rng = new Rng((Math.random() * 1e9) | 0); private deadYaw = 0; private deadPitch = 0; private lastHit = 0; private streakT = -9; private streakN = 0; private lost = false; private busy = false; private holdFire = false;
  constructor(canvas: HTMLCanvasElement, root: HTMLElement, s: Settings) {
    this.s = s; this.stage = new Stage(canvas); this.ctl = new Controls(canvas, s); this.touch = new Touch(root); this.hud = new Hud(root); this.ui = new Screens(root, s); this.ui.prog = this.prog; this.ui.sel = Math.min(nextUp(this.prog), CHAPTERS.length - 1); this.ui.touch = this.touch.on;
    this.stage.setQuality(s.quality); this.ui.gpu = this.stage.gpu(); this.stage.vm.bobScale = s.bob; let q = s.quality; let look = s.enemy;
    this.ui.onChange = () => { this.volume(); if (s.quality !== q) { q = s.quality; this.stage.setQuality(q); } if (s.enemy !== look) { look = s.enemy; if (this.world) this.paint(); } this.stage.vm.bobScale = s.bob; this.still(); if (this.state === 'menu' && this.world && this.world.map.id !== s.map && !this.busy && this.ui.page === 'quick') void this.attract(); };
    this.ui.onPlay = () => { this.chapter = null; void this.play(); }; this.ui.onChapter = (i) => { this.chapter = i; void this.play(); }; this.ui.onWarm = () => void this.play(true); this.ui.onResume = () => void this.resume(); this.ui.onQuit = () => void this.toMenu();
    this.ctl.onLook = (dx, dy) => { const e = this.world?.ents[this.me]; if (this.state !== 'play' || !e || !e.alive) return; const k = s.sens * 0.022 * (Math.PI / 180) * (e.ads > 0.4 ? s.adsSens / (e.weapon.zoom ** 0.85) : 1); e.look(-dx * k, -dy * k * (s.invert ? -1 : 1)); };
    this.touch.onMode = () => { this.ui.touch = this.touch.on; };
    this.touch.onPause = () => this.pause(); this.hud.onPick = (i) => this.pick(`Digit${i + 1}`);
    this.touch.onLook = (dx, dy) => { const e = this.world?.ents[this.me]; if (this.state !== 'play' || !e || !e.alive) return; const k = s.touchSens * 0.34 * (Math.PI / 180) * this.touch.drag * (e.ads > 0.4 ? s.adsSens / (e.weapon.zoom ** 0.85) : 1); e.look(-dx * k, -dy * k * 0.8 * (s.invert ? -1 : 1)); };
    this.ctl.onLock = (on) => { if (!on && this.state === 'play') void this.dropped(); };
    addEventListener('blur', () => { if (this.state === 'play' && !this.touch.on && !this.test) void this.dropped(); });
    this.ctl.onKey = (c) => { if (c === s.keys.mute) { s.muted = !s.muted; save(s); this.volume(); this.hud.message(s.muted ? 'Sound off' : 'Sound on', '', 1); } if (this.state === 'play') { if (c === 'Escape') this.pause(); else this.pick(c); } };
    addEventListener('resize', () => { this.stage.resize(); this.still(); this.upright(); });
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { this.ctl.captured = false; if (this.state === 'play' && (this.touch.on || this.s.full)) this.pause(); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state === 'play') this.pause(true); this.sound.pause(true); } else { this.last = performance.now(); if (this.state !== 'pause') this.sound.pause(false); } });
    addEventListener('pointerdown', () => { this.sound.start(); this.volume(); }, { capture: true });
    // phones only allow sound once a finger is lifted
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') this.sound.start(); }, { capture: true });
    canvas.addEventListener('click', () => { if (this.state === 'play' && !this.touch.on && !this.ctl.locked) void this.ctl.lock(); });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; if (this.state === 'play') { this.state = 'pause'; this.ctl.release(); this.touch.show(false); } this.ui.message('Graphics stopped', 'The graphics card was reset, often because another program needed it. The match is paused.', 'Reload the game', () => location.reload()); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; if (this.world && this.state === 'pause') this.ui.message('Graphics are back', 'The match is where you left it.', 'Resume', () => void this.resume()); });
  }
  /** Redraw one frame while the match is paused or over, after a resize or a settings change. */
  private still(): void { if (this.world && !this.lost && (this.state === 'pause' || this.state === 'end')) requestAnimationFrame(() => { if (this.state === 'pause' || this.state === 'end') this.tick(0); }); }
  private volume(): void { this.sound.setVolume(this.s); }
  private step = async (f: number) => { this.ui.loading(0.15 + f * 0.8); await new Promise((r) => setTimeout(r)); };
  async boot(): Promise<void> { this.ui.loading(0.05); await new Promise((r) => setTimeout(r, 30)); await Promise.all([this.attract(), fonts()]); requestAnimationFrame(this.frame); }

  /** Bots fight behind the menu so there is something to watch. */
  private async attract(): Promise<void> {
    this.busy = true; try {
      const map = loadMap(this.ui.demo); if (this.stage.map !== map) { this.ui.loading(0.12); await this.stage.load(map, this.step); }
      const w = new World(map, { ...MODES.tdm, limit: 1e9, time: 1e9 }, this.rng.int(1e9)), names = this.names(8); for (let i = 0; i < 8; i++) w.add(names[i], i % 2, new Brain(5, this.rng.int(1e9)), 5, pickWeapon(this.rng)); w.start(); this.me = -1; this.world = w; this.paint(); this.camAt.t = -99; for (let i = 0; i < 240; i++) w.update();
      this.sound.setRoom(map.look.sound); this.state = 'menu'; this.hud.root.classList.add('hide'); this.ui.loading(null); this.ui.showMenu();
    } finally { this.busy = false; } if (this.ui.page === 'quick' && this.world.map.id !== this.s.map && MODES[this.s.mode as ModeId]) void this.attract();
  }
  private names(n: number): string[] { const a = [...NAMES], o: string[] = []; while (o.length < n) o.push(a.splice(this.rng.int(a.length), 1)[0]); return o; }
  private paint(): void { const w = this.world, mine = this.me < 0 ? 0 : w.ents[this.me].team, E = ENEMY[this.s.enemy], eye = EYES[this.s.enemy]; this.stage.cast(w.ents.map((e, i) => { const b = w.brains[i], r = b instanceof Brain && b.rival ? RIVALS[b.rival] : null; return r ? [r.color, r.eye, r.id] : e.team === mine ? [FRIEND[i % 4], 0x9ff0ff] : [E[i % 6], eye]; })); }

  /** The warm-up in progress, if this is one. */
  warm: Warmup | null = null;
  private endWarm(): void { this.state = 'end'; this.warm = null; this.ui.onSkip = null; this.hud.teach(null, this.s.keys, keyLabel, false); this.leaveScreen(); this.touch.show(false); this.hud.root.classList.add('hide'); this.ui.ready(); }
  private async play(warm = false): Promise<void> {
    if (this.busy) return; this.busy = true; this.sound.start(); this.volume(); const wide = this.enter(); try {
      const s = this.s, part = warm || this.chapter === null ? null : CHAPTERS[this.chapter], map = loadMap(part ? part.map : warm ? 'steelworks' : s.map); this.grade = this.prog.grade; if (this.stage.map !== map) { this.ui.loading(0.12); await this.stage.load(map, this.step); this.ui.loading(null); } else this.stage.fx.clear();
      await wide; this.refused = 0; const ok = await this.grab(); // before the clock starts, so nobody is shot while the browser makes up its mind
      const deal = part ? table(part, this.grade, this.prog.losses[part.id]) : null;
      const mode: Mode = warm ? { ...MODES.practice, name: 'Warm-up', blurb: 'These robots never shoot. No clock.', size: 4 } : deal ? deal.mode : MODES[s.mode as ModeId], w = new World(map, mode, this.rng.int(1e9)), names = this.names(mode.size - 1), lv = s.level || s.matched; this.me = 0;
      const me = w.add('You', mode.teams ? 0 : 10, null, 0, warm ? 'rifle' : (s.weapon as WeaponId)); me.isBot = false;
      me.gear = warm ? null : this.prog.gear;
      const guests: (HabitId | null)[] = []; if (!deal && s.rivals && !warm && mode.id !== 'practice') { const all = (Object.keys(RIVALS) as HabitId[]).filter((h) => h !== 'foreman'); for (let i = 1; i < mode.size; i++) guests[i] = (!mode.teams || i % 2) && guests.filter(Boolean).length < 2 ? all.splice(this.rng.int(all.length), 1)[0] : null; }
      for (let i = 1; i < mode.size; i++) { const seat = deal?.seats[i - 1], h = seat ? seat.habit : guests[i] ?? null, r = h ? RIVALS[h] : null; if (seat || r) { const l = seat?.level ?? lv; w.add(r?.name ?? names[i - 1], seat?.team ?? (mode.teams ? i % 2 : 10 + i), new Brain(l, this.rng.int(1e9), { habit: h }), l, r?.weapon ?? pickWeapon(this.rng)); continue; } w.add(names[i - 1], mode.teams ? i % 2 : mode.id === 'practice' ? 11 : 10 + i, mode.id === 'practice' ? new Dummy(this.rng.int(1e9)) : new Brain(lv, this.rng.int(1e9)), lv, pickWeapon(this.rng)); }
      w.start(mode.id === 'practice' ? 0 : part ? 4 : 3); me.lives += deal?.extra ?? 0; this.hud.foes(part ? part.rivals.map((h) => RIVALS[h]) : [], part?.goal); this.world = w; this.reloads = []; this.paint(); this.hud.reset(); this.hud.keys(s.keys, keyLabel, !s.shown && !warm, this.touch.on); this.warm = warm ? new Warmup(w, me) : null; if (this.warm) this.warm.onTick = () => this.sound.play('pickup', 0.4); this.ui.onSkip = warm ? () => this.endWarm() : null; this.hud.teach(this.warm, s.keys, keyLabel, this.touch.on); if (!s.shown && !warm) { s.shown = true; save(s); } this.sound.setRoom(map.look.sound); this.ui.hideAll(); this.hud.root.classList.remove('hide'); this.acc = 0; this.last = performance.now(); this.eyeY = me.eyeY; this.streakN = 0; this.holdFire = true; this.state = 'play'; this.touch.show(this.touch.on); this.sound.pause(false);
      if (part) this.hud.message(part.goal, me.gear ? `${GEAR[me.gear].name}: ${this.touch.on ? 'the button with its name' : keyLabel(s.keys.gear)}` : '', 6.5); else if (mode.id === 'lms') this.hud.message('Four lives each', 'Last one left wins', 3.5); else if (mode.id === 'ladder') this.hud.message('Two kills for the next gun', 'A knife kill knocks someone back one', 4); else if (mode.id === 'ffa') this.hud.message('Everyone is an enemy', '', 3.2); else if (mode.id === 'koth') this.hud.message('Hold the marked zone', 'It moves every 45 seconds', 3.5); else if (mode.teams) this.hud.message('Blue robots are on your side', '', 3.2);
      if (!ok) { this.pause(true); this.noMouse('Click to start', 'The browser needs one more click before the game can use the mouse.', 'Start'); }
    } finally { this.busy = false; } this.upright();
  }
  /** Phones: use the whole screen, sideways, where the browser allows it. iPhones do not. */
  private fill(): void { const d = document.documentElement; if (document.fullscreenElement || !d.requestFullscreen) return; d.requestFullscreen({ navigationUI: 'hide' }).then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => { /* carry on in the page */ }); }
  private turned = false;
  /** Called straight from a click, which browsers insist on. With a mouse it captures that and, unless switched off, fills the screen and takes the keyboard. */
  private async enter(): Promise<void> {
    if (this.touch.on) { this.fill(); return; } const d = document.documentElement; void this.ctl.lock();
    if (!this.s.full) { if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); return; }
    if (!document.fullscreenElement) { if (!d.requestFullscreen) return; try { await Promise.race([d.requestFullscreen({ navigationUI: 'hide' }), new Promise((r) => setTimeout(r, 2000))]); } catch { return; /* carry on in the page */ } }
    await this.ctl.keys(true);
  }
  private leaveScreen(): void { this.ctl.release(); if (!this.touch.on && document.fullscreenElement) void document.exitFullscreen().catch(() => {}); }
  private lastDrop = -1e9;
  /**
   * Something other than Escape took the mouse. Time stops at once. If the game still has the screen and the keyboard, it takes the mouse
   * back and carries on; otherwise the match waits for one click anywhere. Without keyboard capture Escape looks the same as this, so it always waits.
   */
  private async dropped(): Promise<void> {
    const again = performance.now() - this.lastDrop < 3000, mine = this.ctl.captured; this.lastDrop = performance.now(); this.state = 'pause'; this.sound.pause(true); this.ctl.clear();
    this.busy = true; await new Promise((r) => setTimeout(r, 80)); const here = document.hasFocus() && !document.hidden, still = mine && !!document.fullscreenElement;
    const ok = here && still && !again && (await this.ctl.lock()); this.busy = false; if (this.state !== 'pause') return;
    if (ok && document.hasFocus()) { this.go(); return; }
    const lost = !here || still; if (lost) this.ctl.release(); else this.leaveScreen(); this.touch.show(false); this.ui.pause(this.world, lost);
  }
  /** The buttons need a sideways screen, so an upright phone pauses the match. */
  private upright(): void {
    const up = this.touch.on && innerHeight > innerWidth && (this.state === 'play' || this.state === 'pause'); this.ui.turn(up); if (up) { if (this.state === 'play') { this.turned = !!this.warm || this.world.time < this.world.startAt; this.pause(); } }
    else if (this.turned) { this.turned = false; if (this.state === 'pause') void this.resume(); }
  }
  /** Set by the browser tests, which drive the game without a captured mouse. */
  test = false;
  /** `lost`: something interrupted the player, so stay in full screen and accept a click anywhere. */
  pause(lost = false): void { if (this.state !== 'play') return; this.state = 'pause'; if (lost) this.ctl.release(); else this.leaveScreen(); this.touch.show(false); this.sound.pause(true); this.ui.pause(this.world, lost && !this.touch.on); }
  /** Browsers refuse to recapture the mouse for about a second after Esc, so keep trying before the match moves again. */
  private async grab(): Promise<boolean> { for (let i = 0; i < 6 && this.state !== 'load'; i++) { if (this.touch.on || this.ctl.locked || this.test || (await this.ctl.lock())) return true; await new Promise((r) => setTimeout(r, 350)); } return false; }
  private async resume(): Promise<void> { if (this.busy) return; this.busy = true; await this.enter(); const ok = await this.grab(); this.busy = false; if (this.state !== 'pause') { this.leaveScreen(); return; } if (!ok) { this.noMouse('Click to continue', 'The browser did not hand over the mouse yet.', 'Continue'); return; } this.refused = 0; this.go(); }
  private refused = 0;
  /** The browser would not give the game the mouse. From the second time in a row, say what to try. */
  private noMouse(title: string, text: string, button: string): void { this.ui.message(title, ++this.refused < 2 ? text : `The browser still won't give the game the mouse. Click inside the page, then press ${button}. If that doesn't help, close any other app that may be holding the mouse, or leave the match and try again.`, button, () => void this.resume(), true); }
  private go(): void { this.ui.hideAll(); this.state = 'play'; this.touch.show(this.touch.on); this.upright(); this.last = performance.now(); this.acc = 0; this.holdFire = true; this.sound.pause(false); }
  private async toMenu(): Promise<void> { if (this.state === 'load') return; this.leaveScreen(); this.touch.show(false); this.turned = false; this.ui.turn(false); this.sound.pause(false); this.state = 'load'; this.warm = null; this.ui.onSkip = null; this.hud.teach(null, this.s.keys, keyLabel, false); while (this.busy) await new Promise((r) => setTimeout(r, 50)); /* a try for the mouse may still be running */ await this.attract(); }
  private pick(c: string): void { const e = this.world.ents[this.me], n = /^Digit([1-6])$/.exec(c); if (n && !e.alive) { e.nextPrimary = PRIMARIES[Number(n[1]) - 1]; this.s.weapon = e.nextPrimary; save(this.s); } }

  private drive(e: Ent): void {
    const c = this.ctl, i = e.input, s = this.s; i.fwd = (c.held('forward') ? 1 : 0) - (c.held('back') ? 1 : 0); i.side = (c.held('right') ? 1 : 0) - (c.held('left') ? 1 : 0); i.jump = c.held('jump') || c.hit('jump'); const sh = c.held('sprint');
    i.crouch = c.held('slide') || c.hit('slide') || (s.autoSprint && sh); if (this.holdFire && !c.mouse[0]) this.holdFire = false; i.fire = !this.holdFire && (c.mouse[0] || c.hit('m0')); i.ads = s.toggleAds ? c.adsOn : c.mouse[2]; i.sprint = (s.autoSprint || sh) && i.fwd > 0 && !i.crouch;
    i.reload = c.hit('reload'); i.melee = c.hit('melee'); i.frag = c.hit('frag'); i.gear = c.hit('gear'); if (e.alive) { if (c.hit('swap') || c.wheel !== 0) i.slot = 1 - e.slot; if (c.down.has('Digit1')) i.slot = 0; if (c.down.has('Digit2')) i.slot = 1; } if (!e.alive) c.adsOn = false; c.endTick(); if (this.touch.on) this.thumbs(e);
  }
  /** Adds what the thumbs are doing to this step's input. A keyboard joined to a tablet keeps working. */
  private thumbs(e: Ent): void {
    const t = this.touch; t.out(!e.alive); const i = e.input, now = this.world.time; if (!e.alive) { t.low = t.ads = false; t.slideTill = 0; } if (t.x || t.y) { i.fwd = t.y; i.side = t.x; }
    if (t.tap('jump')) { t.low = false; t.slideTill = 0; } else if (t.tap('crouch')) { if (Math.hypot(e.vx, e.vz) > 6 && e.grounded) { t.slideTill = now + 0.9; t.low = false; } else t.low = !t.low; }
    if (t.tap('aim')) t.ads = !t.ads; if (this.holdFire && !t.fire) this.holdFire = false;
    i.jump ||= t.jump || t.tap('jump'); i.crouch ||= t.low || now < t.slideTill; i.fire ||= t.fire && !this.holdFire; i.ads ||= t.ads; i.sprint = Math.hypot(t.x, t.y) > 0.95 && t.y > 0.5 && !i.crouch && !i.ads;
    i.reload ||= t.tap('reload'); i.frag ||= t.tap('frag'); i.melee ||= t.tap('melee'); i.gear ||= t.tap('gear'); t.gear(e.gear ? GEAR[e.gear].name : null, e.gear ? clamp(1 - (e.gearReady - now) / GEAR[e.gear].wait, 0, 1) : 0); if (e.alive && t.tap('swap')) i.slot = 1 - e.slot; t.endTick(); this.assist(e);
  }
  /** Gentle help for thumbs: looking slows near an enemy in plain view, and the view leans slightly toward it. Never through cover, never on its own. */
  private assist(e: Ent): void {
    const t = this.touch, w = this.world; t.drag = 1; if (!this.s.assist || !e.alive) return; let best = 0.1, yaw = 0, pitch = 0, edge = 0;
    for (const o of w.ents) {
      if (o === e || !o.alive || !w.enemies(e, o)) continue; const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz), y = o.y + o.height * 0.66; if (d > 32 || d < 1) continue;
      const a = wrap(Math.atan2(-dx, -dz) - e.yaw - e.rYaw), p = Math.atan2(y - e.eyeY, d) - e.pitch - e.rPitch, off = Math.hypot(a, p * 0.7); if (off < best && w.geom.clear(e.x, e.eyeY, e.z, o.x, y, o.z)) { best = off; yaw = a; pitch = p; edge = 0.2 / d; }
    }
    if (best >= 0.1) return; const near = 1 - best / 0.1; t.drag = 1 - 0.4 * near; if (!t.busy) return;
    const most = 0.26 * DT * near * (e.weapon.scope && e.ads > 0.5 ? 0.4 : 1), pull = (v: number) => (Math.abs(v) <= edge ? 0 : clamp((v - Math.sign(v) * edge) * 0.12, -most, most)); e.look(pull(yaw), pull(pitch) * 0.6);
  }

  private frame = (now: number): void => {
    requestAnimationFrame(this.frame); const cap = this.s.fps || 72; let dt = (now - this.last) / 1000; if (dt < 1 / cap - 0.0012 || document.hidden || this.lost) return; this.last = now; this.stage.pace(dt); dt = Math.min(dt, 0.1); if (this.state === 'load' || this.state === 'pause' || !this.world) return; this.tick(dt);
  };
  /** Advance by dt seconds and draw. Tests pass show = false to update everything without drawing. */
  tick(dt: number, show = true): void {
    const w = this.world, me = this.me >= 0 ? w.ents[this.me] : null; if (this.state === 'play' || this.state === 'menu') {
      this.acc += dt; let n = 0; while (this.acc >= DT && n++ < 7) { this.acc -= DT; if (me && !this.auto) this.drive(me); w.update(); this.warm?.update(DT); for (const e of w.events) this.event(e, me); this.reloadSounds(w, me); this.machines(w, me); if (this.warm?.done) { this.endWarm(); return; } if (w.over && this.state === 'play') { this.finish(); break; } } if (n >= 7) this.acc = 0;
    }
    const a = this.state === 'end' ? 1 : clamp(this.acc / DT, 0, 1), cam = this.stage.camera; let gun = false, W = this.stage.w, H = this.stage.h;
    if (me) gun = this.playerCam(me, a, dt, w); else this.showCam(w, dt);
    cam.updateMatrixWorld(); this.sound.listen(cam.position.x, cam.position.y, cam.position.z, this.camAt.yaw);
    this.stage.draw(w, a, dt, this.me, !!me && me.alive, w.zoneContestedNow ? 0xffb040 : w.zoneOwner < 0 ? 0xffffff : w.zoneOwner === (me?.team ?? 0) ? 0x40c0e0 : 0xf04030);
    if (me && gun) gun = this.stage.vm.update(me, cam.position, cam.quaternion, dt, w.time, this.stage.probes, W / H);
    if (me && this.state !== 'end') this.hud.update(w, me, cam, this.s, dt, { spread: w.spread(me), scoped: me.alive && me.weapon.scope && me.ads > 0.82, board: this.ctl.held('scores') || this.touch.board, W, H, pos: cam.position, yaw: this.camAt.yaw });
    if (this.warm) this.hud.teach(this.warm, this.s.keys, keyLabel, this.touch.on);
    if (show) this.stage.render(gun);
  }
  private playerCam(e: Ent, a: number, dt: number, w: World): boolean {
    const cam = this.stage.camera, base = 2 * Math.atan(Math.tan((this.s.fov * Math.PI) / 360) / (16 / 9)); let yaw = e.yaw + e.rYaw, pitch = clamp(e.pitch + e.rPitch, -1.55, 1.55);
    if (e.alive) {
      const x = e.lx + (e.x - e.lx) * a, z = e.lz + (e.z - e.lz) * a, y = e.ly + (e.y - e.ly) * a + e.lh + (e.height - e.lh) * a - EYE_DROP; this.eyeY = Math.abs(y - this.eyeY) > 0.9 ? y : this.eyeY + (y - this.eyeY) * (1 - Math.exp(-dt * (e.grounded ? 24 : 60)));
      this.dip *= Math.exp(-dt * 9); this.rush *= Math.exp(-dt * 6); const zoom = 1 + (e.weapon.zoom - 1) * e.ads * e.ads * (3 - 2 * e.ads); this.fovK += ((e.sprinting ? 0.045 : 0) + (e.sliding ? 0.07 : 0) + this.rush * 0.2 + (e.hook ? 0.12 : 0) - this.fovK) * (1 - Math.exp(-dt * 9)); cam.fov = ((2 * Math.atan((Math.tan(base / 2) * (1 + this.fovK)) / zoom)) * 180) / Math.PI;
      const side = (e.vx * Math.cos(e.yaw) - e.vz * Math.sin(e.yaw)) / 8; this.roll += ((e.sliding ? 0.045 : 0) - side * 0.012 - this.roll) * (1 - Math.exp(-dt * 10)); cam.position.set(x, this.eyeY - this.dip, z); this.deadYaw = yaw; this.deadPitch = pitch;
    } else {
      // look over the wreck at whoever did it
      const k = e.killer >= 0 && e.killer !== e.id ? w.ents[e.killer] : null; if (k) { const dy = wrap(Math.atan2(-(k.x - e.x), -(k.z - e.z)) - this.deadYaw), f = 1 - Math.exp(-dt * 5); this.deadYaw += dy * f; this.deadPitch += (Math.atan2(k.eyeY - e.y - 1.9, Math.hypot(k.x - e.x, k.z - e.z)) - this.deadPitch) * f; } yaw = this.deadYaw; pitch = this.deadPitch; const bx = Math.sin(yaw), bz = Math.cos(yaw); let d = 2.2; if (w.geom.ray(e.x, e.y + 1.6, e.z, bx * 0.97, 0.24, bz * 0.97, d + 0.3, 2)) d = Math.max(0.1, w.geom.hit.t - 0.3); const f = 1 - Math.exp(-dt * 6); cam.position.lerp(new THREE.Vector3(e.x + bx * d, e.y + 1.6 + d * 0.24, e.z + bz * d), f); this.roll *= 1 - f; cam.fov = (base * 180) / Math.PI; this.eyeY = e.y + 1.64;
    }
    this.shake *= Math.exp(-dt * 13); cam.rotation.set(pitch, yaw, this.roll + this.shake, 'YXZ'); this.camAt.yaw = yaw; if (cam.view?.enabled) cam.clearViewOffset(); cam.updateProjectionMatrix(); return e.alive && this.state !== 'end';
  }
  /** Slow camera for the menu: settle on a high, open spot and follow the nearest fight. */
  private showCam(w: World, dt: number): void {
    const c = this.camAt, cam = this.stage.camera, n = w.map.nav; if (w.time - c.t > 11 || c.t < 0) { let b = -1, bs = -1; for (let i = 0; i < 60; i++) { const a = this.rng.int(n.tn); let sc = n.open[a] * 3 + this.rng.next() * 0.5 + (n.ty[a] > 1 ? 0.3 : 0); for (const e of w.ents) if (e.alive && n.see[n.tacAt(e.x, e.y, e.z) * n.tn + a]) sc += 0.35; if (sc > bs) { bs = sc; b = a; } } c.x = n.tx[b]; c.z = n.tz[b]; c.y = Math.min(n.ty[b] + 2.7, w.geom.ceiling(c.x, c.z, n.ty[b]) - 0.4); c.t = w.time; this.lookAt.set(0, 1, 0); let near = 1e9; for (const e of w.ents) { const d = Math.hypot(e.x - c.x, e.z - c.z); if (e.alive && d > 4 && d < near) { near = d; this.lookAt.set(e.x, e.y + 1, e.z); } } }
    let sx = 0, sy = 0, sz = 0, s = 0; for (const e of w.ents) { if (!e.alive) continue; const d = Math.hypot(e.x - c.x, e.z - c.z), k = (w.time - e.lastShot < 1.5 ? 4 : 1) * Math.exp(-d / 9) * (w.geom.clear(c.x, c.y, c.z, e.x, e.y + 1.5, e.z) ? 6 : 1); sx += e.x * k; sy += (e.y + 1) * k; sz += e.z * k; s += k; } if (s > 0) this.lookAt.lerp(new THREE.Vector3(sx / s, sy / s, sz / s), 1 - Math.exp(-dt * 0.9));
    const t = (w.time - c.t) * 0.09; cam.position.set(c.x + Math.sin(t) * 0.5, c.y, c.z + Math.cos(t) * 0.5); cam.fov = 58; cam.up.set(0, 1, 0); cam.lookAt(this.lookAt); cam.setViewOffset(this.stage.w, this.stage.h, this.stage.w > 900 ? -this.stage.w * 0.16 : 0, 0, this.stage.w, this.stage.h); c.yaw = Math.atan2(-(this.lookAt.x - c.x), -(this.lookAt.z - c.z)); cam.updateProjectionMatrix();
  }
  private finish(): void { this.state = 'end'; this.ctl.release(); this.touch.show(false); this.sound.play('horn', 0.35); this.hud.root.classList.add('hide'); const s = this.s; if (this.chapter !== null) { const win = won(this.world, this.me), news = record(this.prog, this.chapter, this.grade, win); saveProgress(this.prog); this.ui.after(this.world, this.me, this.hud, this.chapter, this.grade, win, news); return; } if (s.level === 0) { const b = this.world.brains.find((x) => x instanceof Brain) as Brain | undefined; if (b) { s.matched = b.level; save(s); } } this.ui.results(this.world, this.me, this.hud, s.mode === 'practice' ? 'targets' : s.level ? `level ${s.level} bots (${LEVEL_NAMES[s.level - 1]})` : `bots matched to you, now at level ${s.matched.toFixed(1)}`); }
  /** "Match me": every kill makes the bots a little better, every death a little worse. */
  private adapt(up: boolean): void { if (this.chapter !== null || this.s.level !== 0 || this.s.mode === 'practice') return; for (const b of this.world.brains) if (b instanceof Brain) { b.level = clamp(b.level + (up ? 0.1 : -0.1), 1, 5); b.retune(skillAt(b.level)); this.s.matched = b.level; } save(this.s); }

  private vA = new THREE.Vector3(); private vB = new THREE.Vector3(); private hot = new THREE.Color(2.3, 1.1, 0.4); private cold = new THREE.Color(0.45, 1.1, 1.6);
  private event(v: Ev, me: Ent | null): void {
    const w = this.world, st = this.stage, fx = st.fx, so = this.sound, mine = !!me && v.id === me.id && !['pickupReady', 'zone', 'end'].includes(v.type), cam = st.camera.position, menu = !me ? 0.35 : 1, block = (x: number, y: number, z: number) => !w.geom.clear(cam.x, cam.y, cam.z, x, y, z);
    switch (v.type) {
      case 'shot': {
        const e = w.ents[v.id], wp = v.weapon as WeaponId; if (v.first) { if (mine) { st.vm.shot(wp); this.jolt(({ shotgun: 0.016, sniper: 0.018, launcher: 0.012, burst: 0.003 } as Record<string, number>)[wp] ?? 0.0022); so.play('gun-' + wp, 0.75); if (wp === 'shotgun') setTimeout(() => so.play('pump', 0.4), 260); if (wp === 'sniper') setTimeout(() => so.play('pump', 0.4), 340); } else { st.robots[v.id].shot(); so.at('gun-' + wp, v.x, v.y, v.z, 0.95 * menu, 85, block(v.x, v.y, v.z)); this.hud.noteShot(v.id, w.time); } }
        if (mine) st.vm.muzzle(st.camera, this.vA); else { st.robots[v.id].muzzle(this.vA); if (this.vA.distanceTo(this.vB.set(e.x, e.y + 1.3, e.z)) > 2) this.vA.set(v.x, v.y - 0.1, v.z); }
        if (v.first) {
          // right against a wall the flash would white out the screen
          let near = 1; if (mine) for (const k of [0, -0.6, 0.6, -1.2, 1.2]) if (w.geom.ray(e.x, e.eyeY, e.z, -Math.sin(e.yaw + k), k ? 0 : Math.sin(e.pitch), -Math.cos(e.yaw + k), 2.6, 2)) near = Math.min(near, Math.max(0.05, (w.geom.hit.t / 2.6) ** 2));
          fx.flash(this.vA.x, this.vA.y, this.vA.z, (wp === 'shotgun' || wp === 'sniper' ? 34 : 17) * near, 0.05); if (!mine) fx.sparks(this.vA.x, this.vA.y, this.vA.z, -Math.sin(e.yaw), 0, -Math.cos(e.yaw), 2, 5); { const r = Math.cos(e.yaw), q = -Math.sin(e.yaw), g = w.geom.ground(e.x, e.z, e.y + 0.1); fx.casing(this.vA.x + Math.sin(e.yaw) * 0.45 + r * 0.04, this.vA.y, this.vA.z + Math.cos(e.yaw) * 0.45 + q * 0.04, r * (1.4 + Math.random()) + e.vx, 1.6 + Math.random(), q * (1.4 + Math.random()) + e.vz, g, wp === 'shotgun'); } }
        fx.tracer(this.vA, this.vB.set(v.tx!, v.ty!, v.tz!), !me || w.enemies(me, e) ? this.hot : this.cold, mine); break;
      }
      case 'impact': fx.impact(v.x, v.y, v.z, v.nx!, v.ny!, v.nz!, v.mat, v.weapon === 'sniper'); if (this.rng.chance(0.6)) so.at(/steel|plate|grate|panel|crate|drum|beam|coil|furnace|iron|rail/.test(v.mat ?? '') ? 'impact-metal' : 'impact', v.x, v.y, v.z, 0.32 * menu, 26); break;
      case 'hit': {
        const o = w.ents[v.other!]; st.robots[v.other!].hurt(v.amount!); if (me && v.other === me.id) { const f = w.ents[v.id]; if (v.id !== me.id) this.hud.hurt(f.x, f.z, v.amount!); so.play('hurt', 0.5); this.dip = Math.min(0.05, this.dip + 0.02); this.jolt(0.012 + v.amount! * 0.0005); } else { const d = Math.hypot(v.x - cam.x, v.z - cam.z) || 1; fx.sparks(v.x, v.y, v.z, (cam.x - v.x) / d, 0.3, (cam.z - v.z) / d, v.head ? 12 : 6, 3.6, 1, 0.7, 0.35); }
        if (mine && v.other !== me!.id) { if (w.time !== this.lastHit) so.play(v.head ? 'head' : 'hit', v.head ? 0.5 : 0.42); this.lastHit = w.time; this.hud.hit(!o.alive, !!v.head); if (this.s.damage) this.hud.damage(this.vA.set(v.x, v.y + 0.25, v.z), v.amount!, !!v.head, o.id); } break;
      }
      case 'kill': {
        const o = w.ents[v.other!], l = Math.hypot(v.nx!, v.nz!) || 1; fx.wreck(v.x, v.y, v.z, v.nx! / l, v.nz! / l); so.at('wreck', v.x, v.y + 1, v.z, 0.7 * menu, 45); if (!me) break; this.hud.kill(w, v, me.id);
        if (mine && o !== me) { so.play('kill', 0.6, 0, 0, 1 + 0.09 * Math.min(4, w.time - this.streakT < 4 ? this.streakN : 0)); this.adapt(true); this.streakN = w.time - this.streakT < 4 ? this.streakN + 1 : 1; this.streakT = w.time; const many = ['', '', 'Double', 'Triple', 'Quad'][Math.min(4, this.streakN)]; this.hud.message(`${v.head ? 'Headshot on' : 'Destroyed'} ${o.name}`, [many ? `${many} kill` : '', me.stats.streak >= 5 && me.stats.streak % 5 === 0 ? `${me.stats.streak} in a row` : ''].filter(Boolean).join(', ')); } else if (v.other === me.id) { if (v.id !== me.id) this.adapt(false); this.streakN = 0; } break;
      }
      case 'step': { const m = this.floor(v.x, v.y, v.z); if (mine) so.play('step-' + m, 0.16 * v.amount!); else so.at('step-' + m, v.x, v.y, v.z, 0.75 * v.amount! * menu, 24, block(v.x, v.y + 0.3, v.z)); break; }
      case 'jump': if (mine) so.play('jump', 0.2); else so.at('jump', v.x, v.y, v.z, 0.3 * menu, 14); break;
      case 'land': if (mine) { so.play('land', Math.min(0.5, v.amount! * 0.06)); this.dip = Math.min(0.16, v.amount! * 0.014); } else so.at('land', v.x, v.y, v.z, 0.6 * menu, 20, block(v.x, v.y + 0.3, v.z)); break;
      case 'slide': if (mine) so.play('slide', 0.3); else so.at('slide', v.x, v.y, v.z, 0.6 * menu, 20, block(v.x, v.y + 0.3, v.z)); if (Math.hypot(v.x - cam.x, v.z - cam.z) < 25) fx.dust(v.x, v.y + 0.05, v.z, 0, 0.2, 0, 5, [0.42, 0.38, 0.34], 0.2); break;
      case 'reload': this.reloads = this.reloads.filter((r) => r.id !== v.id); { const e = w.ents[v.id], T = WEAPONS[e.weapon.id].reload; for (const [n, k, g] of [['reload-out', 0.16, 0.4], ['reload-in', 0.6, 0.45], ['reload-end', 0.86, 0.45]] as const) this.reloads.push({ id: v.id, n, at: w.time + T * k, g }); } break;
      case 'swap': if (mine) so.play('swap', 0.3); break; case 'dry': if (mine) so.play('dry', 0.35); break; case 'melee': if (mine) so.play('swing', 0.35); else so.at('swing', v.x, v.y, v.z, 0.4 * menu, 10); break; case 'stab': if (mine) so.play('stab', 0.6); else so.at('stab', v.x, v.y, v.z, 0.7 * menu, 18); break;
      case 'throw': if (v.weapon === 'launcher') { if (mine) { st.vm.shot('launcher'); so.play('gun-launcher', 0.7); } else { st.robots[v.id].shot(); so.at('gun-launcher', v.x, v.y, v.z, 0.9 * menu, 60, block(v.x, v.y, v.z)); this.hud.noteShot(v.id, w.time); } } else if (mine) so.play('throw', 0.35); break;
      case 'bounce': so.at('bounce', v.x, v.y, v.z, 0.6 * menu, 22); break; case 'boom': { fx.boom(v.x, v.y, v.z, 4, w.geom.ground(v.x, v.z, v.y + 0.3)); so.at('boom', v.x, v.y, v.z, 1.3 * menu, 90, block(v.x, v.y + 0.3, v.z)); const d = Math.hypot(v.x - cam.x, v.z - cam.z); if (me && d < 12) { this.dip = Math.max(this.dip, 0.09 * (1 - d / 12)); this.jolt(0.05 * (1 - d / 12)); } break; }
      case 'dash': if (mine) so.play('dash', 0.4); else so.at('dash', v.x, v.y + 1, v.z, 0.8 * menu, 30); { const e = w.ents[v.id]; if (!mine) fx.streak(v.x, v.y, v.z, e.dashX, e.dashZ); else this.rush = 1; } break;
      case 'hook': case 'hookMiss': if (mine) so.play('hook', v.type === 'hook' ? 0.5 : 0.2); else so.at('hook', v.x, v.y, v.z, 0.9 * menu, 34); if (v.type === 'hook') fx.sparks(v.tx!, v.ty!, v.tz!, 0, 0.4, 0, 8, 3, 1, 0.9, 0.6); if (me && v.other === me.id) this.hud.message(`${w.ents[v.id].name} has hooked you`, '', 1.2); break;
      case 'gust': if (mine) { so.play('gust', 0.6); this.dip = 0.06; } else so.at('gust', v.x, v.y, v.z, 1.1 * menu, 45, block(v.x, v.y, v.z)); fx.gust(v.x, v.y - (mine ? 0.15 : 0), v.z, v.nx!, v.ny!, v.nz!); break;
      case 'spring': so.at('bounce', v.x, v.y, v.z, 0.9 * menu, 20); break; case 'bounceUp': if (mine) { so.play('spring', 0.45); this.dip = 0.1; } else so.at('spring', v.x, v.y, v.z, 0.9 * menu, 26); fx.dust(v.x, v.y + 0.1, v.z, 0, 0.5, 0, 7, [0.45, 0.55, 0.65], 0.2); break;
      case 'fell': so.at('fell', v.x, v.y, v.z, 0.6 * menu, 60); break; case 'taunt': so.at('tusk', v.x, v.y, v.z, 1.25 * menu, 48, block(v.x, v.y, v.z)); if (!this.stage.robots[v.id].root.visible) break; fx.dust(v.x, v.y - 1.3, v.z, 0, 0.3, 0, 8, [0.5, 0.45, 0.4], 0.24); break;
      case 'hum': if (w.ents[v.id].alive) so.at('hum', v.x, v.y, v.z, 1.1 * menu, 15); break;
      case 'copy': if (me) { const b = w.brains[v.id] as Brain; this.hud.message(`The Foreman fights like ${RIVALS[b.habit!].name}`, RIVALS[b.habit!].answer, 2.6); } break;
      case 'rung': if (mine) { so.play('rung', v.amount! > 0 ? 0.5 : 0.25, 0, 0, v.amount! > 0 ? 1 : 0.7); this.hud.message(WEAPONS[v.weapon as WeaponId].name, v.amount! > 0 ? '' : 'Knocked back one gun', 1.5); } break;
      case 'out': if (me && v.id !== me.id) this.hud.message(`${w.ents[v.id].name} is out`, '', 2); break;
      case 'pickup': if (mine) { so.play('pickup', 0.45); this.hud.message('50 shield', '', 1.1); } else so.at('pickup', v.x, v.y, v.z, 0.6 * menu, 24, block(v.x, v.y + 0.5, v.z)); break; case 'zone': if (me) { so.play('horn', 0.22); this.hud.message('The zone has moved', '', 2); } break;
    }
  }
  /** Presses are heard shaking before they drop, and landing. */
  private machines(w: World, me: Ent | null): void {
    for (const m of w.map.movers) {
      if (m.kind !== 'press') continue; const s = w.geom.solids[m.solid], t = pressClock(m, w.time), b = t - DT, drop = m.period - PRESS.fall - PRESS.down - PRESS.rise, k = me ? 1 : 0.35; for (const q of [0, 0.3, 0.6]) if (b < drop - PRESS.warn + q && t >= drop - PRESS.warn + q) this.sound.at('warn', s.cx, 2.6, s.cz, 0.5 * k, 22);
      if (b < drop + PRESS.fall && t >= drop + PRESS.fall) { const cam = this.stage.camera.position, d = Math.hypot(s.cx - cam.x, s.cz - cam.z); this.sound.at('press', s.cx, 0.5, s.cz, 1.3 * k, 55, !w.geom.clear(cam.x, cam.y, cam.z, s.cx, 1.2 + s.y1, s.cz)); if (d < 26) for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.stage.fx.dust(s.cx + x * s.hx, 0.1, s.cz + z * s.hz, x * 2.5, 0.3, z * 2.5, 4, [0.5, 0.48, 0.44], 0.3); if (me && d < 9) this.dip = Math.max(this.dip, 0.07 * (1 - d / 9)); }
    }
  }
  private rush = 0; private shake = 0; private calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** A quick tilt of the view. It turns about the crosshair, so the aim never moves. */
  private jolt(k: number): void { if (!this.calm.matches) this.shake = clamp(this.shake + k * (Math.random() < 0.5 ? -1 : 1) * Math.min(1, 0.4 + this.s.bob * 0.6), -0.05, 0.05); }
  private reloads: { id: number; n: string; at: number; g: number }[] = [];
  private reloadSounds(w: World, me: Ent | null): void { if (!this.reloads.length) return; this.reloads = this.reloads.filter((r) => { const e = w.ents[r.id]; if (!e?.alive || e.reloadUntil <= 0 || w.over || r.at - w.time > 6) return false; if (w.time < r.at) return true; if (e === me) this.sound.play(r.n, r.g); else this.sound.at(r.n, e.x, e.y + 1.2, e.z, r.g * 0.9 * (me ? 1 : 0.35), 12); return false; }); }
  private floor(x: number, y: number, z: number): 'stone' | 'metal' | 'wood' { const g = this.world.geom; if (g.ray(x, y + 0.3, z, 0, -1, 0, 0.8, 1)) { const m = g.hit.solid!.mat; if (/grate|plate|steel|crate|drum|beam|slab|coil/.test(m)) return 'metal'; if (/wood|barrel/.test(m)) return 'wood'; } return 'stone'; }
  /** Test hook: when set, a script fills the player's input instead of the keyboard. */
  auto = false;
}
