/** All sound is computed here sample by sample: layered noise bursts and thumps for guns, filtered scuffs for steps, a generated room echo per map. */
import type { WeaponId } from '../sim/weapons.ts';

type Name = string;
let SR = 44100;
class LP { y = 0; run(x: number, f: number): number { const k = 1 - Math.exp((-6.2832 * f) / SR); return (this.y += (x - this.y) * k); } }
const noise = () => Math.random() * 2 - 1, sat = (x: number, k: number) => Math.tanh(x * k) / Math.tanh(k);
const env = (t: number, a: number, d: number) => (t < a ? t / a : Math.exp(-(t - a) / d));
interface GunTone { len: number; crack: number; body: number; bodyF: number; bodyD: number; thump: number; f0: number; f1: number; thumpD: number; tail: number; drive: number; mech: number; }
const TONES: Record<WeaponId, GunTone> = {
  rifle: { len: 0.42, crack: 0.9, body: 1, bodyF: 3400, bodyD: 0.05, thump: 0.95, f0: 170, f1: 52, thumpD: 0.055, tail: 0.3, drive: 2.6, mech: 0.22 },
  smg: { len: 0.3, crack: 0.75, body: 0.9, bodyF: 4300, bodyD: 0.034, thump: 0.6, f0: 210, f1: 75, thumpD: 0.036, tail: 0.2, drive: 2.2, mech: 0.3 },
  shotgun: { len: 0.75, crack: 0.7, body: 1.25, bodyF: 2500, bodyD: 0.105, thump: 1.3, f0: 125, f1: 36, thumpD: 0.12, tail: 0.5, drive: 3.4, mech: 0.1 },
  burst: { len: 0.4, crack: 1, body: 0.9, bodyF: 4000, bodyD: 0.045, thump: 0.8, f0: 190, f1: 60, thumpD: 0.048, tail: 0.28, drive: 2.5, mech: 0.2 },
  sniper: { len: 1.1, crack: 1.4, body: 1.2, bodyF: 3600, bodyD: 0.11, thump: 1.25, f0: 140, f1: 34, thumpD: 0.13, tail: 0.75, drive: 3.6, mech: 0.05 },
  launcher: { len: 0.4, crack: 0.15, body: 0.5, bodyF: 900, bodyD: 0.06, thump: 1.3, f0: 230, f1: 62, thumpD: 0.09, tail: 0.15, drive: 2, mech: 0.35 },
  pistol: { len: 0.32, crack: 0.9, body: 0.85, bodyF: 3900, bodyD: 0.038, thump: 0.7, f0: 200, f1: 66, thumpD: 0.042, tail: 0.24, drive: 2.3, mech: 0.3 },
};
export interface Vol { master: number; effects: number; ambience: number; muted: boolean; }

export class Sound {
  ctx: AudioContext | null = null; private master!: GainNode; private fx!: GainNode; private amb!: GainNode; private wet!: GainNode; private conv!: ConvolverNode;
  private buf = new Map<Name, AudioBuffer[]>(); private live = 0; private ambNodes: AudioScheduledSourceNode[] = []; private vol: Vol = { master: 0.7, effects: 1, ambience: 0.6, muted: false }; private room = '';
  /** Browsers only allow sound after a click, so this runs on the first one. */
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    SR = this.ctx.sampleRate; const c = this.ctx, comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.12; this.master = c.createGain(); this.fx = c.createGain(); this.amb = c.createGain(); this.wet = c.createGain(); this.conv = c.createConvolver(); this.wet.gain.value = 0.3;
    this.fx.connect(comp); this.fx.connect(this.conv); this.conv.connect(this.wet); this.wet.connect(comp); this.amb.connect(comp); comp.connect(this.master); this.master.connect(c.destination);
    this.make(); this.setVolume(this.vol); if (this.room) { const r = this.room; this.room = ''; this.setRoom(r); }
  }
  setVolume(v: Vol): void { this.vol = { ...v }; if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(v.muted ? 0 : v.master * v.master, t, 0.02); this.fx.gain.setTargetAtTime(v.effects, t, 0.02); this.amb.gain.setTargetAtTime(v.ambience * 0.5, t, 0.05); }
  pause(p: boolean): void { if (this.ctx) void (p ? this.ctx.suspend() : this.ctx.resume()); }

  private add(name: Name, n: number, len: number, f: (v: number) => (t: number) => number): void { const out: AudioBuffer[] = []; for (let v = 0; v < n; v++) { const b = this.ctx!.createBuffer(1, Math.ceil(len * SR), SR), d = b.getChannelData(0), g = f(v); let m = 0; for (let i = 0; i < d.length; i++) { d[i] = g(i / SR); m = Math.max(m, Math.abs(d[i])); } const fade = Math.min(400, d.length); for (let i = 0; i < d.length; i++) d[i] = (d[i] / (m || 1)) * (i > d.length - fade ? (d.length - i) / fade : 1); out.push(b); } this.buf.set(name, out); }
  private make(): void {
    for (const k of Object.keys(TONES) as WeaponId[]) { const T = TONES[k]; this.add('gun-' + k, 3, T.len, () => { const a = new LP(), b = new LP(), c = new LP(), d = new LP(), j = 0.94 + Math.random() * 0.12; let ph = 0; return (t) => {
      const w = noise(), hi = w - a.run(w, 2600), crack = hi * env(t, 0.0004, 0.006) * T.crack * 1.6, body = b.run(noise(), T.bodyF * j * Math.exp(-t / (T.bodyD * 2.2)) + 260) * env(t, 0.001, T.bodyD) * T.body * 2.6;
      const f = (T.f1 + (T.f0 - T.f1) * Math.exp(-t / (T.thumpD * 0.45))) * j; ph += (6.2832 * f) / SR; const thump = Math.sin(ph) * env(t, 0.001, T.thumpD) * T.thump, tail = c.run(noise(), 700 + 900 * Math.exp(-t * 7)) * env(t, 0.015, T.len * 0.24) * T.tail * 1.5;
      const m = t > 0.035 && t < 0.06 ? (d.run(noise(), 5200) * Math.exp(-(t - 0.035) * 260)) * T.mech : 0; return sat(crack + body + thump + tail, T.drive) + m; }; }); }
    const click = (len: number, hits: [number, number, number, number][]) => () => { const f = hits.map(() => new LP()), g = hits.map(() => new LP()); return (t: number) => { let s = 0; hits.forEach(([at, fr, d, v], i) => { const q = t - at; if (q < 0) return; const n = noise(), l = f[i].run(n, fr); s += (l - g[i].run(l, fr * 0.35)) * Math.exp(-q / d) * v * 2 + Math.sin(6.2832 * fr * 0.62 * q) * Math.exp(-q / (d * 1.6)) * v * 0.12; }); void len; return s; }; };
    this.add('reload-out', 2, 0.22, click(0.22, [[0, 3200, 0.008, 0.7], [0.05, 1500, 0.02, 0.8], [0.09, 900, 0.03, 0.4]])); this.add('reload-in', 2, 0.25, click(0.25, [[0, 1100, 0.02, 0.9], [0.012, 3000, 0.008, 1]])); this.add('reload-end', 2, 0.28, click(0.28, [[0, 2600, 0.012, 0.8], [0.085, 3800, 0.01, 1], [0.092, 1300, 0.024, 0.7]]));
    this.add('swap', 2, 0.24, click(0.24, [[0, 900, 0.035, 0.5], [0.09, 2800, 0.009, 0.7]])); this.add('dry', 1, 0.08, click(0.08, [[0, 3800, 0.006, 1]])); this.add('pump', 2, 0.36, click(0.36, [[0, 1700, 0.03, 1], [0.15, 2100, 0.024, 1], [0.165, 900, 0.03, 0.7]]));
    this.add('hit', 2, 0.09, () => { const a = new LP(); return (t) => a.run(noise(), 5200) * env(t, 0.0005, 0.008) * 1.4 + Math.sin(6.2832 * 1750 * t) * env(t, 0.001, 0.014) * 0.35; }); this.add('head', 1, 0.2, () => { const a = new LP(); return (t) => a.run(noise(), 7000) * env(t, 0.0005, 0.007) + (Math.sin(6.2832 * 2350 * t) + 0.5 * Math.sin(6.2832 * 3710 * t)) * env(t, 0.001, 0.04) * 0.4; });
    this.add('kill', 1, 0.34, () => { const a = new LP(), b = new LP(); let p = 0; return (t) => { p += (6.2832 * (70 + 150 * Math.exp(-t * 30))) / SR; const q = t - 0.05; return Math.sin(p) * env(t, 0.001, 0.07) + a.run(noise(), 3000) * env(t, 0.0005, 0.02) * 0.9 + (q > 0 ? b.run(noise(), 5200) * Math.exp(-q / 0.012) * 0.8 : 0); }; });
    for (const [k, f, d, r] of [['stone', 900, 0.022, 0.1], ['metal', 1700, 0.026, 0.5], ['wood', 620, 0.03, 0.2]] as const) this.add('step-' + k, 4, 0.2, () => { const a = new LP(), b = new LP(), j = 0.85 + Math.random() * 0.3, rf = (k === 'metal' ? 410 : 170) * j; return (t) => a.run(noise(), f * j) * env(t, 0.002, d) * 1.8 + b.run(noise(), 2600 * j) * env(Math.max(0, t - 0.03), 0.006, 0.018) * 0.3 * (t > 0.03 ? 1 : 0) + Math.sin(6.2832 * rf * t) * env(t, 0.001, k === 'metal' ? 0.05 : 0.025) * r + Math.sin(6.2832 * 78 * j * t) * env(t, 0.002, 0.03) * 0.8; });
    this.add('land', 2, 0.26, () => { const a = new LP(); return (t) => a.run(noise(), 520) * env(t, 0.002, 0.05) * 2 + Math.sin(6.2832 * (55 + 50 * Math.exp(-t * 28)) * t) * env(t, 0.002, 0.06); }); this.add('slide', 2, 0.62, () => { const a = new LP(), b = new LP(); return (t) => { const n = a.run(noise(), 1900 - 1200 * t); return (n - b.run(n, 300)) * Math.min(1, t * 30) * Math.exp(-t * 4) * 2; }; }); this.add('jump', 2, 0.14, () => { const a = new LP(); return (t) => a.run(noise(), 800) * env(t, 0.006, 0.025); });
    this.add('impact', 4, 0.14, () => { const a = new LP(), j = 0.7 + Math.random() * 0.6; return (t) => a.run(noise(), 2600 * j) * env(t, 0.0005, 0.014) * 1.6 + Math.sin(6.2832 * 240 * j * t) * env(t, 0.001, 0.016) * 0.4; }); this.add('impact-metal', 4, 0.3, () => { const a = new LP(), j = 0.8 + Math.random() * 0.5; return (t) => a.run(noise(), 5000) * env(t, 0.0004, 0.006) + (Math.sin(6.2832 * 1430 * j * t) + 0.6 * Math.sin(6.2832 * 2790 * j * t) + 0.4 * Math.sin(6.2832 * 4310 * j * t)) * env(t, 0.0005, 0.045) * 0.3; });
    this.add('boom', 2, 1.6, () => { const a = new LP(), b = new LP(), c = new LP(); let p = 0; return (t) => { p += (6.2832 * (30 + 90 * Math.exp(-t * 14))) / SR; return sat(Math.sin(p) * env(t, 0.002, 0.24) * 1.4 + a.run(noise(), 4200 * Math.exp(-t * 11) + 260) * env(t, 0.001, 0.13) * 2.8 + b.run(noise(), 480) * env(t, 0.03, 0.42) * 1.7 + (c.run(noise(), 2200) * (Math.random() < 0.02 ? 1 : 0.08)) * Math.exp(-t * 3) * 0.5, 3); }; }); this.add('bounce', 2, 0.12, click(0.12, [[0, 1900, 0.012, 1]]));
    this.add('swing', 2, 0.22, () => { const a = new LP(), b = new LP(); return (t) => { const n = a.run(noise(), 700 + 2600 * Math.sin(Math.min(1, t / 0.18) * 3.14)); return (n - b.run(n, 400)) * Math.sin(Math.min(1, t / 0.2) * 3.14); }; }); this.add('stab', 2, 0.2, click(0.2, [[0, 2300, 0.018, 1], [0.004, 700, 0.035, 0.9]])); this.add('throw', 1, 0.2, click(0.2, [[0, 3400, 0.01, 0.6], [0.05, 1200, 0.05, 0.4]]));
    this.add('wreck', 3, 0.75, () => { const a = new LP(), hits = Array.from({ length: 7 }, () => [Math.random() * 0.45, 500 + Math.random() * 1800, Math.random()] as const); return (t) => { let s = a.run(noise(), 1500 * Math.exp(-t * 8) + 200) * env(t, 0.001, 0.07) * 1.8; for (const [at, f, v] of hits) { const q = t - at; if (q > 0) s += (Math.sin(6.2832 * f * q) + 0.5 * Math.sin(6.2832 * f * 2.7 * q)) * Math.exp(-q / 0.035) * 0.22 * v; } return s; }; });
    this.add('pickup', 1, 0.42, () => { const a = new LP(); return (t) => a.run(noise(), 900 + 3000 * t) * env(t, 0.05, 0.09) * 0.7 + (Math.sin(6.2832 * 196 * t) + 0.7 * Math.sin(6.2832 * 294 * t)) * env(t, 0.02, 0.12) * 0.5; }); this.add('horn', 1, 0.9, () => { const a = new LP(); let p = 0; return (t) => { p += 6.2832 * 147 / SR; let s = 0; for (let k = 1; k < 9; k++) s += Math.sin(p * k * 1.0) / k; return a.run(s, 900) * Math.min(1, t * 14) * Math.min(1, (0.9 - t) * 6); }; });
    this.add('tick', 1, 0.06, click(0.06, [[0, 2000, 0.008, 1]])); this.add('hurt', 2, 0.18, () => { const a = new LP(); return (t) => a.run(noise(), 1000) * env(t, 0.001, 0.03) * 1.5 + Math.sin(6.2832 * 110 * t) * env(t, 0.001, 0.04); });
  }
  setRoom(kind: string): void {
    if (kind === this.room) return; this.room = kind; const c = this.ctx; if (!c) return;
    const hall = kind === 'foundry', len = hall ? 1.9 : 1.1, b = c.createBuffer(2, len * SR, SR); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch), l = new LP(); for (let i = 0; i < d.length; i++) { const t = i / SR; d[i] = l.run(noise(), (hall ? 3800 : 2600) * Math.exp(-t * 2) + 300) * Math.exp(-t / (hall ? 0.36 : 0.17)); } for (let e = 0; e < (hall ? 9 : 5); e++) { const at = Math.floor((0.012 + Math.random() * (hall ? 0.09 : 0.13)) * SR); d[at] += (Math.random() - 0.5) * 0.9; } }
    this.conv.buffer = b; this.wet.gain.value = hall ? 0.34 : kind === 'plain' ? 0.12 : 0.2;
    for (const n of this.ambNodes) n.stop(); this.ambNodes = []; if (kind === 'plain') return;
    const loop = c.createBuffer(2, 8 * SR, SR); for (let ch = 0; ch < 2; ch++) { const d = loop.getChannelData(ch), a = new LP(), e = new LP(), q = new LP(); for (let i = 0; i < d.length; i++) { const t = i / SR, w = 0.55 + 0.25 * Math.sin((t / 8) * 6.2832) + 0.2 * Math.sin((t / 8) * 18.85 + ch), n = noise(); d[i] = hall ? a.run(n, 95) * 2.6 + (e.run(n, 900) - q.run(n, 350)) * 0.16 * w + Math.sin(6.2832 * 50 * t) * 0.025 : (a.run(n, 420) - q.run(n, 120)) * 0.5 * w + e.run(n, 2600) * 0.028 * w; } const F = 6000; for (let i = 0; i < F; i++) { const k = i / F; d[i] = d[i] * k + d[d.length - F + i] * (1 - k); } }
    const s = c.createBufferSource(); s.buffer = loop; s.loop = true; s.loopEnd = 8 - 6000 / SR; s.connect(this.amb); s.start(); this.ambNodes.push(s);
  }
  /** Listener pose, set once a frame. */
  private lx = 0; private lz = 0; private ly = 0; private rx = 1; private rz = 0;
  listen(x: number, y: number, z: number, yaw: number): void { this.lx = x; this.ly = y; this.lz = z; this.rx = Math.cos(yaw); this.rz = -Math.sin(yaw); }
  /** Play in the world: quieter with distance, panned, and muffled when something is in the way. */
  at(name: Name, x: number, y: number, z: number, vol: number, reach: number, blocked = false, rate = 1): void { const dx = x - this.lx, dy = y - this.ly, dz = z - this.lz, d = Math.hypot(dx, dy, dz); if (d > reach) return; const near = 1 / (1 + (d / (reach * 0.16)) ** 1.35) * (1 - d / reach); this.play(name, vol * near * (blocked ? 0.62 : 1), d < 0.5 ? 0 : ((dx * this.rx + dz * this.rz) / d) * Math.min(1, d / 2) * 0.85, blocked ? 850 : 16000 / (1 + d / 22), rate); }
  play(name: Name, vol = 1, pan = 0, cut = 0, rate = 1): void {
    const c = this.ctx, b = this.buf.get(name); if (!c || !b || this.vol.muted || vol < 0.004 || this.live > 48) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b[Math.floor(Math.random() * b.length)]; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06); g.gain.value = vol; let n: AudioNode = s;
    if (cut > 0 && cut < 15000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; n.connect(f); n = f; } if (pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n.connect(p); n = p; } n.connect(g); g.connect(this.fx); this.live++; s.onended = () => { this.live--; g.disconnect(); }; s.start();
  }
}
