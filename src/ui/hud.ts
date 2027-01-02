/** Everything drawn over the view while playing. Elements are made once and updated in place. */
import * as THREE from 'three';
import type { Ent } from '../sim/player.ts';
import { PRIMARIES, WEAPONS, type WeaponId } from '../sim/weapons.ts';
import { ZONE_TIME, type Cause, type Ev, type World } from '../sim/world.ts';
import type { Settings } from '../settings.ts';
import { STEPS, type Warmup } from '../warmup.ts';

const el = (c: string, p?: HTMLElement, html = '', tag = 'div') => { const e = document.createElement(tag); if (c) e.className = c; if (html) e.innerHTML = html; p?.append(e); return e; };
const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
const show = (e: HTMLElement, on: boolean) => { e.classList.toggle('hide', !on); };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const CAUSE: Partial<Record<Cause, string>> = { frag: 'Grenade', melee: 'Knife', press: 'Press', fall: 'Fall', cannon: 'Air Cannon' };
const cause = (c: Cause) => CAUSE[c] ?? WEAPONS[c as WeaponId].name;
interface Num { e: HTMLElement; p: THREE.Vector3; t: number; id: number; n: number; }

export class Hud {
  root: HTMLElement; private cross: HTMLElement; private lines: HTMLElement[]; private hitm: HTMLElement; private hp: HTMLElement; private hpn: Text; private shn: HTMLElement; private hpb: HTMLElement; private shb: HTMLElement; private ammo: HTMLElement; private an: Text; private am: HTMLElement; private wn: HTMLElement; private nades: HTMLElement[]; private nadeKey: HTMLElement; private tips: HTMLElement; private top: HTMLElement[]; private feed: HTMLElement; private say: HTMLElement; private dirs: HTMLElement; private vig: HTMLElement; private scope: HTMLElement; private radar: HTMLCanvasElement; private rc: CanvasRenderingContext2D; private base: HTMLCanvasElement | null = null; private baseFor = ''; private nums: HTMLElement; private pool: Num[] = []; private zone: HTMLElement; private dead: HTMLElement; private deadH: HTMLElement; private deadP: HTMLElement; private picks: HTMLElement[]; private count: HTMLElement; private board: HTMLElement; private fps: HTMLElement; private hitT = 0; private sayT = 0; private hurts: { e: HTMLElement; x: number; z: number; t: number }[] = []; private pulse = 0; private boardAt = 0; private fired = new Map<number, number>(); private v = new THREE.Vector3(); private fc = 0; private ft = 0;
  constructor(parent: HTMLElement) {
    const r = this.root = el('hud hide', parent); el('shade', r); this.vig = el('vig', r); this.scope = el('scope hide', r); this.nums = el('nums', r); this.dirs = el('dirs', r); this.cross = el('cross', r, '<i></i><i></i><i></i><i></i><i></i>'); this.lines = [...this.cross.children] as HTMLElement[]; this.hitm = el('hitm', r);
    const bl = el('bl', r); this.hp = el('hp', bl); this.hpn = document.createTextNode('100'); this.hp.append(this.hpn); this.shn = el('', this.hp, '', 'small'); this.hpb = el('', el('bar', bl), '', 'i'); this.shb = el('', el('bar sh', bl), '', 'i');
    const br = el('br', r); this.wn = el('wn', br); this.ammo = el('ammo', br); this.an = document.createTextNode(''); this.ammo.append(this.an); this.am = el('', this.ammo, '', 'small'); const n = el('nades', br); this.nadeKey = el('', n, '', 'b'); this.nades = [el('', n, '', 'i'), el('', n, '', 'i')];
    const t = el('top', r); this.top = [el('us', t), el('clock', t), el('them', t)]; this.feed = el('feed', r); this.say = el('say', r); this.zone = el('zone hide', r); this.radar = el('radar', r, '', 'canvas') as HTMLCanvasElement; this.radar.width = this.radar.height = 356; this.rc = this.radar.getContext('2d')!; this.fps = el('fps', r);
    this.tips = el('tips hide', r); this.task = el('task hide', r);
    this.dead = el('dead hide', r); this.deadH = el('', this.dead, '', 'h3'); this.deadP = el('', this.dead, '', 'p'); const pk = el('pick', this.dead); this.picks = PRIMARIES.map((p, i) => el('', pk, `<b>${i + 1}</b>${WEAPONS[p].name}`, 'span')); this.picks.forEach((p, i) => p.addEventListener('pointerdown', () => this.onPick(i))); this.count = el('count hide', r); this.board = el('board hide', r);
  }
  reset(): void { this.feed.replaceChildren(); this.dirs.replaceChildren(); this.hurts = []; this.nums.replaceChildren(); this.pool = []; this.sayT = 0; this.fired.clear(); this.pulse = 0; this.hitT = 0; }
  onPick: (i: number) => void = () => {};
  private task: HTMLElement; private taskNow = '';
  /** The warm-up's current step, as a picture of the control and a few words. */
  teach(t: Warmup | null, k: Record<string, string>, name: (c: string) => string, touch: boolean): void {
    show(this.task, !!t && !t.done); this.root.classList.toggle('warm', !!t); const id = t && !t.done && !t.ticked ? t.step.id : ''; if (!t || t.done) { this.taskNow = ''; return; }
    const now = [t.at, t.ticked, t.step.id === 'move' ? 0 : t.got, t.turn, touch].join(); if (now === this.taskNow) return; this.taskNow = now;
    const key = (...c: string[]) => c.map((x) => `<b>${esc(name(k[x]))}</b>`).join(''), mouse = (left: boolean) => `<svg viewBox="0 0 30 42" aria-hidden="true"><rect x="2" y="2" width="26" height="38" rx="13" class="body"/><path class="lit" d="${left ? 'M14 3.2V18H3.2V14A11 11 0 0 1 14 3.2Z' : 'M16 3.2V18H26.8V14A11 11 0 0 0 16 3.2Z'}"/></svg>`, f = (s: string) => `<b>${s}</b>`;
    const say: Record<string, [string, string]> = touch ? { move: [f('Left thumb'), 'Slide it to walk'], shoot: [f('Right thumb') + f('Fire'), 'Look at a robot and fire'], aim: [f('Aim') + f('Fire'), 'Aim first, then destroy one'], reload: [f('Reload'), 'Fill the gun up'], slide: [f('Left thumb') + f('Crouch'), 'Push all the way forward, then tap Crouch to slide'] }
      : { move: [key('forward', 'left', 'back', 'right'), 'Walk about'], shoot: [mouse(true), 'Look with the mouse, shoot with the left button'], aim: [mouse(false), 'Hold the right button to aim, then destroy one'], reload: [key('reload'), 'Reload'], slide: [key('forward') + key('slide'), 'Run forward and slide'] };
    const [icon, text] = say[t.step.id], n = t.step.id === 'shoot' ? `<em>${Math.min(t.got, t.step.need)} of ${t.step.need}</em>` : '';
    this.task.className = `task${t.ticked ? ' ok' : ''}`; this.task.innerHTML = `<div class="keys">${icon}</div><p>${t.ticked ? 'Good' : t.turn < 0 ? '&#9664; Robot on your left' : t.turn > 0 ? 'Robot on your right &#9654;' : text}${n}</p><div class="pips">${STEPS.map((_, i) => `<i class="${i < t.at || (i === t.at && t.ticked) ? 'on' : i === t.at ? 'now' : ''}"></i>`).join('')}</div>`;
    const lit: Record<string, string[]> = { shoot: ['fire'], aim: ['aim', 'fire'], reload: ['reload'], slide: ['crouch'] }; this.root.parentElement!.querySelectorAll<HTMLElement>('.tb').forEach((b) => b.classList.toggle('teach', !!lit[id]?.includes(b.dataset.b!)));
  }
  private tipsOn = false;
  /** Key names for the screen. The full list is shown only at the start of a first match. */
  keys(k: Record<string, string>, name: (c: string) => string, first: boolean, touch: boolean): void {
    this.root.parentElement!.classList.toggle('thumbs', touch);
    this.nadeKey.textContent = name(k.frag); this.tipsOn = first; const t = (c: string, l: string) => `<span><b>${esc(c)}</b>${l}</span>`;
    this.tips.innerHTML = t([k.forward, k.left, k.back, k.right].map(name).join(''), 'move') + t(name(k.jump), 'jump') + t(name(k.slide), 'slide') + t(name(k.reload), 'reload') + t(name(k.frag), 'grenade') + t(name(k.melee), 'knife') + t(name(k.scores), 'scores') + t('Esc', 'pause');
    if (touch) this.tips.innerHTML = t('Left thumb', 'moves') + t('Right thumb', 'looks') + t('Crouch', 'slides while running');
  }
  message(a: string, b = '', time = 1.6): void { this.say.replaceChildren(a); if (b) el('', this.say, '', 'small').textContent = b; this.sayT = time; }
  hit(kill: boolean, head: boolean): void { this.hitT = kill ? 0.32 : 0.16; this.hitm.style.color = kill ? '#ff5a40' : head ? '#ffc65c' : '#fff'; }
  damage(p: THREE.Vector3, n: number, head: boolean, id: number): void { const o = this.pool.find((q) => q.id === id && q.t > 0.55); if (o) { o.n += n; o.t = 0.8; o.p.copy(p); o.e.textContent = String(Math.round(o.n)); if (head) o.e.className = 'h'; return; } if (this.pool.length > 10) this.pool.shift()!.e.remove(); const e = el(head ? 'h' : '', this.nums, String(Math.round(n)), 'b'); this.pool.push({ e, p: p.clone(), t: 0.8, id, n }); }
  hurt(x: number, z: number, amount: number): void { this.pulse = Math.min(1, this.pulse + amount / 55); if (this.hurts.length > 5) this.hurts.shift()!.e.remove(); this.hurts.push({ e: el('', this.dirs, '', 'i'), x, z, t: 1.1 }); }
  private by = '';
  kill(w: World, ev: Ev, me: number): void {
    if (ev.other === me) { const k = w.ents[ev.id], wn = cause(ev.weapon!); this.by = `${wn}, ${k.alive ? `they had ${Math.ceil(k.hp)} health left` : 'also destroyed'}. `; }
    const a = w.ents[ev.id], b = w.ents[ev.other!], cls = (e: Ent) => (w.mode.teams ? (e.team === w.ents[me].team ? 'us' : 'them') : ''), wn = cause(ev.weapon!);
    const d = el(a.id === me || b.id === me ? 'mine' : '', this.feed, a === b ? `<span class="${cls(b)}">${esc(b.name)}</span><em>${ev.weapon === 'fall' ? 'fell' : ev.weapon === 'press' ? 'pressed flat' : 'own grenade'}</em>` : `<span class="${cls(a)}">${esc(a.name)}</span><em>${wn}${ev.head ? ', headshot' : ''}</em><span class="${cls(b)}">${esc(b.name)}</span>`); while (this.feed.children.length > 5) this.feed.firstChild!.remove(); setTimeout(() => d.remove(), 5000);
  }
  noteShot(id: number, t: number): void { this.fired.set(id, t); }
  scores(w: World, me: number, final = false): string {
    const head = `<tr><th>Player</th>${w.mode.id === 'koth' ? '<th>Zone</th>' : ''}<th>Kills</th><th>Deaths</th><th>Assists</th><th>Damage</th><th>Accuracy</th></tr>`; const rows = w.standings().sort((a, b) => (w.mode.teams ? (a.team === w.ents[me].team ? 0 : 1) - (b.team === w.ents[me].team ? 0 : 1) : 0)).map((e) => { const s = e.stats; return `<tr class="${e.id === me ? 'me ' : ''}${w.mode.teams ? 't' + (e.team === w.ents[me].team ? 0 : 1) : ''}${!final && !e.alive ? ' dead' : ''}"><td>${esc(e.name)}</td>${w.mode.id === 'koth' ? `<td>${Math.floor(s.zone)}s</td>` : ''}<td>${s.kills}</td><td>${s.deaths}</td><td>${s.assists}</td><td>${Math.round(s.damage)}</td><td>${s.shots ? Math.round((100 * s.hits) / s.shots) : 0}%</td></tr>`; }).join(''); return `<table>${head}${rows}</table>`;
  }
  private drawBase(w: World): void { const n = w.map.nav, b = w.map.bounds, k = 6, c = this.base = document.createElement('canvas'); c.width = (b[2] - b[0]) * k; c.height = (b[3] - b[1]) * k; const g = c.getContext('2d')!; const o = Array.from(n.px.keys()).filter((i) => n.main[i]).sort((p, q) => n.py[p] - n.py[q]); for (const i of o) { const y = n.py[i], v = y > 2.5 ? 235 : y > 0.9 ? 186 : 140; g.fillStyle = `rgb(${v},${v * 0.72},${v * 0.66})`; g.fillRect((n.px[i] - b[0]) * k - 2.2, (n.pz[i] - b[1]) * k - 2.2, 4.6, 4.6); } this.baseFor = w.map.id; }
  update(w: World, me: Ent, cam: THREE.PerspectiveCamera, s: Settings, dt: number, o: { spread: number; scoped: boolean; board: boolean; W: number; H: number; pos: THREE.Vector3; yaw: number }): void {
    const alive = me.alive, wp = me.weapon, busy = me.reloadUntil > 0;
    this.fc++; this.ft += dt; if (this.ft > 0.5) { set(this.fps, `${Math.round(this.fc / this.ft)} fps`); this.fc = this.ft = 0; }
    // crosshair opens with real spread
    const gap = Math.max(3, (Math.tan((o.spread * Math.PI) / 180) / Math.tan((cam.fov * Math.PI) / 360)) * o.H * 0.5), hide = !alive || me.ads > 0.55 || me.sprinting; this.cross.style.opacity = hide ? '0' : '1'; const L = this.lines; L[0].style.left = `${-gap - 9}px`; L[1].style.left = `${gap}px`; L[2].style.top = `${-gap - 9}px`; L[3].style.top = `${gap}px`;
    show(this.scope, o.scoped); this.hitT -= dt; this.hitm.style.opacity = this.hitT > 0 ? '1' : '0'; this.hitm.style.transform = `scale(${1 + Math.max(0, this.hitT) * 1.3})`;
    const hp = Math.ceil(me.hp); if (this.hpn.data !== String(hp)) this.hpn.data = String(hp); set(this.shn, me.shield > 0 ? `+${Math.ceil(me.shield)} shield` : ''); this.hpb.style.transform = `scaleX(${me.hp / 100})`; this.hpb.className = me.hp < 35 ? 'low' : ''; this.shb.style.transform = `scaleX(${me.shield / 50})`;
    const am = me.mags[me.slot], at = busy ? 'Reloading' : String(am); if (this.an.data !== at) this.an.data = at; set(this.am, busy ? '' : ` / ${wp.mag}`); this.ammo.style.fontSize = busy ? '34px' : ''; this.ammo.classList.toggle('low', !busy && am <= wp.mag * 0.25); set(this.wn, wp.name); this.nades.forEach((n, i) => { n.className = i < me.frags ? '' : 'off'; });
    // score line
    const m = w.mode; if (m.teams) { const t = me.team; this.lab(0, String(w.score[t]), 'Your team'); this.lab(2, String(w.score[1 - t]), 'Enemy'); } else { const st = w.standings(), lead = st[0] === me ? st[1] : st[0]; this.lab(0, String(me.stats.kills), m.id === 'practice' ? 'Kills' : 'You'); this.lab(2, m.id === 'practice' ? `${me.stats.shots ? Math.round((100 * me.stats.hits) / me.stats.shots) : 0}%` : String(lead?.stats.kills ?? 0), m.id === 'practice' ? 'Accuracy' : !lead ? '' : m.id === 'duel' ? lead.name : `${lead.stats.kills > me.stats.kills ? 'Leader' : 'Next best'}: ${lead.name}`); }
    this.lab(1, m.time > 1e6 ? 'Free' : clock(w.timeLeft), m.id === 'practice' ? '' : `to ${m.limit}`);
    this.sayT -= dt; this.say.style.opacity = this.sayT > 0 ? String(Math.min(1, this.sayT * 4)) : '0'; this.pulse *= Math.exp(-dt * 2.6); this.vig.style.opacity = String(Math.min(1, this.pulse * 0.8 + (alive && me.hp < 40 ? (40 - me.hp) / 62 : 0)));
    for (let i = this.hurts.length - 1; i >= 0; i--) { const h = this.hurts[i]; h.t -= dt; if (h.t <= 0) { h.e.remove(); this.hurts.splice(i, 1); continue; } const a = Math.atan2(-(h.x - o.pos.x), -(h.z - o.pos.z)) - o.yaw; h.e.style.transform = `rotate(${-a}rad)`; h.e.style.opacity = String(Math.min(1, h.t * 1.6)); }
    for (let i = this.pool.length - 1; i >= 0; i--) { const p = this.pool[i]; p.t -= dt; p.p.y += dt * 0.7; if (p.t <= 0) { p.e.remove(); this.pool.splice(i, 1); continue; } const v = this.v.copy(p.p).project(cam); p.e.style.left = `${(v.x * 0.5 + 0.5) * o.W + 26}px`; p.e.style.top = `${(-v.y * 0.5 + 0.5) * o.H - 16}px`; p.e.style.opacity = v.z < 1 ? String(Math.min(1, p.t * 3)) : '0'; }
    // zone marker stays on screen at the edge when the zone is behind
    show(this.zone, m.id === 'koth'); if (m.id === 'koth') { const z = w.map.zones[w.zone], v = this.v.set(z.x, z.y + 2.2, z.z), d = v.distanceTo(cam.position); v.applyMatrix4(cam.matrixWorldInverse); const behind = v.z > -0.1; v.applyMatrix4(cam.projectionMatrix); let x = v.x, y = v.y; if (behind) { x = -x; y = -1; } const k = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.72); if (k > 1 || behind) { x /= Math.max(k, 0.01); y /= Math.max(k, 0.01); if (behind) y = -0.6; } x = Math.max(-0.88, Math.min(0.88, x)); this.zone.style.left = `${(x * 0.5 + 0.5) * o.W}px`; this.zone.style.top = `${(-y * 0.5 + 0.5) * o.H}px`; const own = w.zoneOwner, st = w.zoneContestedNow ? 'Contested' : own < 0 ? 'Zone open' : own === me.team ? 'Yours' : 'Enemy zone', left = Math.max(0, Math.ceil(ZONE_TIME - (w.time - Math.max(w.zoneSince, w.startAt)))); const txt = `${st}<small>${w.inZone(me) && alive ? 'hold it' : Math.round(d) + ' m'}, moves in ${left}s</small>`; if (this.zone.dataset.t !== txt) { this.zone.dataset.t = txt; this.zone.innerHTML = txt; } this.zone.style.color = w.zoneContestedNow ? '#ffc65c' : own < 0 ? '' : own === me.team ? 'var(--us)' : 'var(--them)'; }
    // death card
    show(this.dead, !alive && !w.over && w.live); if (!alive && me.killer >= 0) { const k = w.ents[me.killer]; set(this.deadH, k === me ? 'Your own grenade got you' : `${k.name} got you`); set(this.deadP, `${k === me ? '' : this.by}Back in ${Math.max(0, me.respawnAt - w.time).toFixed(1)}s`); } this.picks.forEach((p, i) => { p.className = PRIMARIES[i] === me.nextPrimary ? 'on' : ''; });
    show(this.tips, this.tipsOn && alive && w.time < w.startAt + 9);
    const c = w.startAt - w.time; show(this.count, c > 0); if (c > 0) { const h = `${Math.ceil(c)}<small>${m.name}</small>`; if (this.count.dataset.t !== h) { this.count.dataset.t = h; this.count.innerHTML = h; } }
    show(this.board, o.board); if (o.board && performance.now() > this.boardAt) { this.boardAt = performance.now() + 250; this.board.innerHTML = this.scores(w, me.id); }
    show(this.fps, s.showFps); show(this.radar, s.radar); if (s.radar) this.drawRadar(w, me, o.pos, o.yaw);
  }
  private lab(i: number, a: string, b: string): void { const k = a + '|' + b, e = this.top[i]; if (e.dataset.t === k) return; e.dataset.t = k; e.replaceChildren(a); if (b) el('', e, '', 'small').textContent = b; }
  private drawRadar(w: World, me: Ent, p: THREE.Vector3, yaw: number): void {
    if (this.baseFor !== w.map.id) this.drawBase(w); const g = this.rc, R = 178, k = 6.6, b = w.map.bounds; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 356, 356); g.save(); g.beginPath(); g.arc(R, R, R - 3, 0, 7); g.clip(); g.translate(R, R); g.rotate(yaw); g.scale(k / 6, k / 6); g.globalAlpha = 0.75; g.drawImage(this.base!, (b[0] - p.x) * 6, (b[1] - p.z) * 6); g.globalAlpha = 1; g.scale(6 / k, 6 / k);
    if (w.mode.id === 'koth') { const z = w.map.zones[w.zone]; g.strokeStyle = w.zoneOwner < 0 ? '#fff' : w.zoneOwner === me.team ? '#5cc3d6' : '#f2604a'; g.lineWidth = 4; g.strokeRect((z.x - z.hx - p.x) * k, (z.z - z.hz - p.z) * k, z.hx * 2 * k, z.hz * 2 * k); }
    w.map.pickups.forEach((q, i) => { if (!w.pickups[i].ready || w.mode.id === 'practice') return; g.save(); g.translate((q.x - p.x) * k, (q.z - p.z) * k); g.rotate(-yaw); g.beginPath(); g.moveTo(-8, -8); g.lineTo(0, -11); g.lineTo(8, -8); g.lineTo(7, 3); g.lineTo(0, 11); g.lineTo(-7, 3); g.closePath(); g.fillStyle = '#eaf8ff'; g.strokeStyle = '#2b7fb0'; g.lineWidth = 3; g.fill(); g.stroke(); g.restore(); });
    for (const e of w.ents) { if (e === me || !e.alive) continue; const mate = !w.enemies(me, e), t = this.fired.get(e.id); if (!mate && !(t !== undefined && w.time - t < 1.4) && w.mode.id !== 'practice') continue; let x = (e.x - p.x) * k, y = (e.z - p.z) * k; const d = Math.hypot(x, y); if (d > R - 14) { if (!mate) continue; x *= (R - 14) / d; y *= (R - 14) / d; } g.fillStyle = mate ? '#5cc3d6' : '#ff5a40'; g.globalAlpha = mate ? 1 : Math.max(0.2, 1 - (w.time - (t ?? w.time)) / 1.4); g.save(); g.translate(x, y); g.rotate(-e.yaw); g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(-8, 8); g.fill(); g.restore(); g.globalAlpha = 1; }
    g.restore(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(R, R - 12); g.lineTo(R + 9, R + 9); g.lineTo(R, R + 4); g.lineTo(R - 9, R + 9); g.fill();
  }
}
