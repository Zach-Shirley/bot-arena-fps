/** Combat robots: rigid rounded parts posed every frame by simple two-bone reaching, and broken apart when destroyed. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Geom } from '../sim/geom.ts';
import type { Ent } from '../sim/player.ts';
import { wrap } from '../sim/rng.ts';
import type { HabitId } from '../sim/bot/habits.ts';
import type { WeaponId } from '../sim/weapons.ts';
import { coarse, gun, paint, weld } from './guns.ts';
import { probeMaterial, type Probes, flashInto } from './mapmesh.ts';

type RGB = [number, number, number];
const JOINT: RGB = [0.03, 0.03, 0.034], SHELL: RGB = [1, 1, 1], PALE: RGB = [0.42, 0.4, 0.38], STEEL: RGB = [0.16, 0.165, 0.175];
/** SHELL-coloured vertices take the team colour. */
const rb = (x: number, y: number, z: number, w: number, h: number, d: number, r: number, c: RGB, rx = 0) => { const g = new RoundedBoxGeometry(w, h, d, coarse.on ? 1 : 3, r); if (rx) g.rotateX(rx); g.translate(x, y, z); return paint(g, c); };
const cap = (y0: number, y1: number, r0: number, r1: number, c: RGB, x = 0, z = 0) => { const n = coarse.on ? 7 : 12, K = coarse.on ? 2 : 5, pts: THREE.Vector2[] = []; for (let i = 0; i <= K; i++) { const a = -Math.PI / 2 + (i / K) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * r0), y0 + r0 + Math.sin(a) * r0)); } for (let i = 0; i <= K; i++) { const a = (i / K) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * r1), y1 - r1 + Math.sin(a) * r1)); } const g = new THREE.LatheGeometry(pts, n); g.translate(x, 0, z); return paint(g, c); };
const ball = (x: number, y: number, z: number, r: number, c: RGB, sy = 1) => { const g = coarse.on ? new THREE.SphereGeometry(r, 7, 5) : new THREE.SphereGeometry(r, 14, 10); g.scale(1, sy, 1); g.translate(x, y, z); return paint(g, c); };
const drum = (x: number, y: number, z: number, r: number, w: number, c: RGB) => { const g = new THREE.CylinderGeometry(r, r, w, coarse.on ? 7 : 14); g.rotateZ(Math.PI / 2); g.translate(x, y, z); return paint(g, c); };
const J = weld;

let fine: Record<string, THREE.BufferGeometry> | null = null, rough: Record<string, THREE.BufferGeometry>, visorGeo: THREE.BufferGeometry, coreGeo: THREE.BufferGeometry;
/** Close-up parts, plus a coarse set used beyond a few metres, where the difference is under a pixel. */
function build(): Record<string, THREE.BufferGeometry> {
  if (fine) return fine; coarse.on = true; rough = shapes(); coarse.on = false; fine = shapes();
  visorGeo = new RoundedBoxGeometry(0.135, 0.03, 0.02, 2, 0.009); visorGeo.translate(0, 0.08, -0.119);
  coreGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.02, 16); coreGeo.rotateX(Math.PI / 2 - 0.12); coreGeo.translate(0, 0.27, -0.137);
  return fine;
}
function shapes(): Record<string, THREE.BufferGeometry> {
  // limbs hang down -Y from their joint; torso and head sit above theirs; front is -Z
  const thigh = 0.44, shin = 0.46, up = 0.29, low = 0.27;
  return {
    hips: J([rb(0, 0, 0, 0.27, 0.15, 0.19, 0.05, STEEL), rb(0, 0.0, -0.075, 0.13, 0.14, 0.07, 0.03, SHELL), drum(0, -0.03, 0, 0.055, 0.31, JOINT), rb(0, 0.06, 0.08, 0.2, 0.07, 0.05, 0.02, JOINT)]),
    torso: J([cap(0.02, 0.2, 0.09, 0.1, JOINT), rb(0, 0.33, 0.0, 0.36, 0.27, 0.23, 0.075, SHELL), rb(0, 0.3, -0.095, 0.24, 0.2, 0.08, 0.035, SHELL, -0.12), rb(-0.105, 0.37, -0.11, 0.12, 0.13, 0.05, 0.022, PALE, -0.15), rb(0.105, 0.37, -0.11, 0.12, 0.13, 0.05, 0.022, PALE, -0.15), rb(0, 0.16, -0.05, 0.19, 0.09, 0.13, 0.035, STEEL), rb(0, 0.11, -0.045, 0.17, 0.045, 0.12, 0.02, JOINT),
      rb(0, 0.35, 0.135, 0.25, 0.25, 0.09, 0.035, STEEL), rb(-0.07, 0.37, 0.185, 0.07, 0.18, 0.04, 0.018, JOINT), rb(0.07, 0.37, 0.185, 0.07, 0.18, 0.04, 0.018, JOINT), cap(0.43, 0.55, 0.05, 0.045, JOINT), rb(0, 0.465, 0.01, 0.19, 0.06, 0.15, 0.028, SHELL), drum(0, 0.4, 0, 0.055, 0.44, JOINT)]),
    head: J([rb(0, 0.09, 0.0, 0.18, 0.2, 0.215, 0.075, SHELL), rb(0, 0.01, -0.05, 0.12, 0.08, 0.12, 0.03, STEEL), rb(0, 0.075, -0.098, 0.155, 0.072, 0.045, 0.02, JOINT), rb(0, 0.175, 0.005, 0.05, 0.045, 0.19, 0.02, PALE), drum(0, 0.08, 0.01, 0.042, 0.205, STEEL), rb(0.103, 0.15, 0.045, 0.012, 0.13, 0.018, 0.005, JOINT)]),
    armU: J([ball(0, 0.0, 0, 0.068, JOINT), rb(0, 0.012, 0, 0.135, 0.13, 0.155, 0.055, SHELL), rb(0, -0.03, 0, 0.12, 0.04, 0.14, 0.018, STEEL), cap(-up + 0.01, -0.05, 0.036, 0.042, JOINT), rb(0, -0.165, 0, 0.082, 0.13, 0.088, 0.03, STEEL)]),
    armL: J([ball(0, 0, 0, 0.047, JOINT), rb(0, -0.12, 0, 0.085, 0.19, 0.095, 0.034, SHELL), rb(0, -0.11, -0.04, 0.05, 0.14, 0.03, 0.012, PALE), cap(-low + 0.01, -0.18, 0.03, 0.033, JOINT)]),
    hand: J([rb(0, -0.035, 0, 0.055, 0.075, 0.075, 0.02, STEEL), rb(-0.012, -0.075, -0.03, 0.05, 0.05, 0.03, 0.012, JOINT), rb(0.0, -0.075, 0.0, 0.055, 0.05, 0.03, 0.012, JOINT), rb(0.028, -0.045, -0.035, 0.022, 0.055, 0.025, 0.01, JOINT)]),
    legU: J([ball(0, 0, 0, 0.078, JOINT), cap(-thigh + 0.02, -0.02, 0.048, 0.06, JOINT), rb(0, -0.17, -0.012, 0.135, 0.27, 0.15, 0.055, SHELL), rb(0, -0.33, 0, 0.1, 0.06, 0.11, 0.025, STEEL)]),
    legL: J([drum(0, 0, 0, 0.056, 0.115, JOINT), rb(0, 0.0, -0.05, 0.095, 0.115, 0.055, 0.026, PALE), cap(-shin + 0.02, -0.03, 0.036, 0.045, JOINT), rb(0, -0.2, -0.01, 0.112, 0.28, 0.125, 0.045, SHELL), rb(0, -0.19, 0.055, 0.07, 0.2, 0.05, 0.02, STEEL)]),
    foot: J([rb(0, -0.02, -0.045, 0.11, 0.075, 0.25, 0.03, STEEL), rb(0, 0.01, -0.09, 0.1, 0.06, 0.13, 0.026, SHELL), rb(0, -0.045, -0.045, 0.115, 0.03, 0.26, 0.012, JOINT), ball(0, 0.025, 0.02, 0.042, JOINT)]),
  };
}
const TH = 0.44, SH = 0.46, UP = 0.29, LO = 0.27;
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion();
/** Point a limb part (hanging along -Y, front -Z) from a toward b with the given forward hint. */
function aimLimb(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, fwd: THREE.Vector3): void {
  o.position.copy(a); C.subVectors(a, b).normalize(); D.crossVectors(C, E.copy(fwd).negate()).normalize(); if (D.lengthSq() < 0.5) D.set(1, 0, 0); E.crossVectors(D, C);
  M4.makeBasis(D, C, E); o.quaternion.setFromRotationMatrix(M4);
}
/** Bend point of a two-part limb. */
function bend(a: THREE.Vector3, b: THREE.Vector3, la: number, lb: number, pole: THREE.Vector3, out: THREE.Vector3): void {
  const d = Math.min(la + lb - 0.002, Math.max(0.05, a.distanceTo(b))), x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
  C.subVectors(b, a).normalize(); D.copy(pole).addScaledVector(C, -pole.dot(C)).normalize(); out.copy(a).addScaledVector(C, x).addScaledVector(D, h);
}
/** The same cloth seen from inside. */
function lining(g: THREE.BufferGeometry): THREE.BufferGeometry { const o = g.clone(), i = o.index!, n = o.attributes.normal; for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); } for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k)); return paint(o, [0.02, 0.022, 0.035]); }
/** Extra parts that make each rival easy to tell apart from far away. Built on the head and the back, so they break off with them. */
function outfit(id: HabitId): { head: THREE.BufferGeometry[]; torso: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] } {
  const head: THREE.BufferGeometry[] = [], torso: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], BONE: RGB = [0.75, 0.68, 0.52], BRASS: RGB = [0.5, 0.32, 0.08];
  const cone = (r0: number, r1: number, l: number, c: RGB, x: number, y: number, z: number, rx: number, rz = 0) => { const g = new THREE.CylinderGeometry(r1, r0, l, 10); g.translate(0, l / 2, 0); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return paint(g, c); };
  if (id === 'tusk') { for (const s of [-1, 1]) { head.push(cone(0.034, 0.02, 0.17, BONE, s * 0.075, 0.0, -0.1, -1.9, s * -0.3), cone(0.021, 0.002, 0.15, BONE, s * 0.118, 0.045, -0.255, -0.5, s * 0.1)); torso.push(rb(s * 0.25, 0.45, 0, 0.2, 0.16, 0.3, 0.06, SHELL), rb(s * 0.25, 0.54, 0, 0.12, 0.05, 0.22, 0.02, PALE)); } }
  else if (id === 'longshot') { head.push(cone(0.06, 0.04, 0.16, STEEL, 0.03, 0.09, -0.08, -Math.PI / 2), cone(0.01, 0.004, 0.42, STEEL, -0.09, 0.12, 0.06, 0.15), rb(0, 0.22, -0.02, 0.24, 0.03, 0.34, 0.014, SHELL)); torso.push(cone(0.05, 0.05, 0.62, STEEL, 0.13, 0.12, 0.23, 0, 0.5)); const e = new THREE.SphereGeometry(0.034, 10, 8); e.translate(0.03, 0.09, -0.235); glow.push(e); }
  else if (id === 'magnet') { const g = new THREE.TorusGeometry(0.2, 0.055, 8, 16, Math.PI); g.translate(0, 0.52, 0.26); torso.push(paint(g, SHELL)); for (const s of [-1, 1]) { torso.push(rb(s * 0.2, 0.46, 0.26, 0.11, 0.13, 0.11, 0.02, SHELL), rb(s * 0.2, 0.37, 0.26, 0.112, 0.08, 0.112, 0.01, [0.7, 0.7, 0.72])); } head.push(rb(0, 0.2, 0, 0.1, 0.06, 0.24, 0.02, SHELL)); }
  else if (id === 'bellows') { for (const s of [-1, 1]) { torso.push(cap(0.12, 0.6, 0.085, 0.085, SHELL, s * 0.11, 0.25), cone(0.05, 0.1, 0.13, BRASS, s * 0.11, 0.1, 0.26, 2.6)); for (let i = 0; i < 3; i++) torso.push(drum(s * 0.11, 0.25 + i * 0.1, 0.25, 0.04, 0.19, JOINT)); } head.push(cone(0.1, 0.13, 0.05, BRASS, 0, 0.17, 0, 0), ball(0, 0.215, 0, 0.075, BRASS, 0.6)); }
  else if (id === 'hush') { const h = new THREE.SphereGeometry(0.2, 14, 8, 0.7, Math.PI * 2 - 1.4, 0, 2.1); h.rotateY(-Math.PI / 2); h.scale(0.9, 1.25, 1.05); h.translate(0, 0.07, 0.02); head.push(paint(h, [0.045, 0.05, 0.075]), lining(h)); const c = new THREE.CylinderGeometry(0.2, 0.34, 0.62, 12, 1, true, -1.5, 3); c.translate(0, 0.2, 0.04); torso.push(paint(c, [0.045, 0.05, 0.075]), lining(c)); }
  else { head.push(cone(0.19, 0.17, 0.03, [0.9, 0.55, 0.06], 0, 0.15, -0.02, 0), ball(0, 0.17, 0, 0.135, [0.9, 0.55, 0.06], 0.85), rb(0, 0.27, 0, 0.04, 0.05, 0.2, 0.015, [0.9, 0.55, 0.06])); for (const s of [-1, 1]) torso.push(rb(s * 0.25, 0.47, 0, 0.17, 0.09, 0.27, 0.035, [0.9, 0.55, 0.06]), rb(s * 0.1, 0.33, -0.15, 0.05, 0.3, 0.03, 0.01, [0.9, 0.55, 0.06])); }
  return { head, torso, glow };
}
interface Piece { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; r: number; rest: boolean; }

export class Robot {
  root = new THREE.Group(); private p: Record<string, THREE.Mesh> = {}; private gunHold = new THREE.Group(); private body: THREE.Mesh; private mag: THREE.Mesh; private slide: THREE.Mesh; private weapon: WeaponId | null = null;
  mat: THREE.MeshStandardMaterial; private gunMat: THREE.MeshStandardMaterial; private glow: THREE.MeshBasicMaterial; private cube = { value: new Float32Array(18) };
  private tint = { value: new THREE.Color() }; private flash = { value: 0 };
  private hipYaw = 0; private phase = 0; private lean = 0; private wasAlive = false; private pieces: Piece[] = []; private deadFor = 0; private bobY = 0; private kick = 0; private airK = 0;
  /** Extra light a robot gives off with distance, so it can be picked out at range. Drawn on the robot itself, so nothing shows through cover. */
  static far = { value: 1 };
  constructor(color: number, eye: number) {
    const g = build();
    this.mat = probeMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35, envMapIntensity: 0.9 }, this.cube);
    const inner = this.mat.onBeforeCompile; this.tint.value.set(color);
    this.mat.onBeforeCompile = (s, r) => { inner.call(this.mat, s, r); s.uniforms.uTint = this.tint; s.uniforms.uFlash = this.flash; s.uniforms.uFar = Robot.far;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; uniform float uFlash; uniform float uFar;').replace('#include <color_fragment>', 'diffuseColor.rgb = min(vColor.r,min(vColor.g,vColor.b))>.9 ? uTint : vColor.rgb;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.,.45,.3)*uFlash + uTint*pow(1.-abs(dot(normalize(vViewPosition), normal)), 2.4)*.7;\n float away = smoothstep(4., 20., length(vViewPosition))*uFar; totalEmissiveRadiance += uTint*away*(.35 + 1.6*pow(1.-abs(dot(normalize(vViewPosition), normal)), 1.5));'); };
    this.mat.customProgramCacheKey = () => 'robot';
    this.gunMat = probeMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.6 }, this.cube); this.glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(eye).multiplyScalar(5) });
    const add = (n: string, k: string) => { const m = new THREE.Mesh(g[k], this.mat); this.p[n] = m; this.kind[n] = k; this.root.add(m); return m; };
    add('hips', 'hips'); add('torso', 'torso').add(new THREE.Mesh(coreGeo, this.glow)); add('head', 'head').add(new THREE.Mesh(visorGeo, this.glow));
    for (const s of ['L', 'R']) { add('armU' + s, 'armU'); add('armL' + s, 'armL'); add('hand' + s, 'hand'); add('legU' + s, 'legU'); add('legL' + s, 'legL'); add('foot' + s, 'foot'); }
    this.body = new THREE.Mesh(undefined, this.gunMat); this.mag = new THREE.Mesh(undefined, this.gunMat); this.slide = new THREE.Mesh(undefined, this.gunMat); this.gunHold.add(this.body, this.mag, this.slide); this.root.add(this.gunHold);
    this.root.traverse((o) => { o.frustumCulled = false; });
  }
  setColor(c: number, eye: number): void { this.tint.value.set(c); this.glow.color.set(eye).multiplyScalar(5); }
  private extra: THREE.Mesh[] = []; private rival: HabitId | null = null;
  setRival(id: HabitId | null): void {
    if (id === this.rival) return; this.rival = id; for (const m of this.extra) { m.removeFromParent(); m.geometry.dispose(); } this.extra = []; if (!id) return; const o = outfit(id), side = this.mat;
    for (const [on, parts, mat] of [['head', o.head, side], ['torso', o.torso, side], ['head', o.glow, this.glow]] as const) if (parts.length) { const g = mat === this.glow ? parts[0] : weld([...parts]), m = new THREE.Mesh(g, mat); m.frustumCulled = false; this.p[on].add(m); this.extra.push(m); }
  }
  private flinch = 0; private flinchY = 0;
  /** Flash and jerk back a little. Only looks: the body that can be hit does not move. */
  hurt(amount = 20): void { this.flash.value = 0.34; this.flinch = Math.min(0.34, this.flinch + 0.07 + amount * 0.0035); this.flinchY = (Math.random() - 0.5) * 2; }
  shot(): void { this.kick = 1; }
  private far = false; private kind: Record<string, string> = {};
  private setGun(id: WeaponId): void { if (id === this.weapon) return; this.weapon = id; this.dress(); }
  private dress(): void { if (!this.weapon) return; const g = gun(this.weapon, this.far); this.body.geometry = g.body; this.mag.geometry = g.mag; this.slide.visible = !!g.slide; if (g.slide) this.slide.geometry = g.slide; }
  /** Swap between the close-up and the coarse model. */
  detail(far: boolean): void { if (far === this.far) return; this.far = far; const g = far ? rough : fine!; for (const n in this.p) this.p[n].geometry = g[this.kind[n]]; this.dress(); }
  /** Room the robot takes up, for skipping it when it is off screen. Broken pieces fly further. */
  reach(s: THREE.Sphere): THREE.Sphere { s.center.addVectors(this.root.position, this.p.torso.position); s.radius = this.wasAlive ? 2 : 9; return s; }
  muzzle(out: THREE.Vector3): THREE.Vector3 { return this.weapon ? this.gunHold.localToWorld(out.copy(gun(this.weapon).muzzle)) : out.set(0, 0, 0); }

  update(e: Ent, a: number, dt: number, time: number, probes: Probes, geom: Geom): void {
    this.flash.value *= Math.exp(-dt * 12); this.flinch *= Math.exp(-dt * 10); this.kick *= Math.exp(-dt * 14);
    if (!e.alive) { if (this.wasAlive) this.shatter(e); this.wasAlive = false; this.tumble(dt, geom); return; }
    const x = e.lx + (e.x - e.lx) * a, y = e.ly + (e.y - e.ly) * a, z = e.lz + (e.z - e.lz) * a, h = e.lh + (e.height - e.lh) * a, sp = e.speed;
    if (!this.wasAlive) { this.wasAlive = true; this.pieces = []; for (const k in this.p) { this.p[k].visible = true; this.p[k].scale.setScalar(1); } this.gunHold.visible = true; this.gunHold.scale.setScalar(1); this.hipYaw = e.yaw; this.bobY = y; }
    this.cube.value.set(probes.at(x, y + 1, z)); flashInto(this.cube.value, x, y + 1.1, z); this.setGun(e.weapon.id);
    this.bobY += (y - this.bobY) * Math.min(1, dt * 22); if (Math.abs(y - this.bobY) > 0.6) this.bobY = y;
    this.root.position.set(x, this.bobY, z); this.root.rotation.set(0, 0, 0); this.root.quaternion.identity();
    const yaw = e.yaw, pitch = e.pitch, sy = Math.sin(yaw), cy = Math.cos(yaw), fwdV = -(e.vx * sy + e.vz * cy), back = fwdV < -0.5;
    // hips turn toward travel but never too far from where the gun points
    let want = yaw; if (sp > 0.8) { want = Math.atan2(-e.vx, -e.vz); if (back) want += Math.PI; want = yaw + Math.max(-1, Math.min(1, wrap(want - yaw))); }
    this.hipYaw += wrap(want - this.hipYaw) * Math.min(1, dt * 10); if (Math.abs(wrap(this.hipYaw - yaw)) > 1.1) this.hipYaw = yaw + Math.sign(wrap(this.hipYaw - yaw)) * 1.1;
    const hs = Math.sin(this.hipYaw), hc = Math.cos(this.hipYaw), F = A.set(-hs, 0, -hc).clone(), Rt = new THREE.Vector3(hc, 0, -hs), aimF = new THREE.Vector3(-sy, 0, -cy), aimR = new THREE.Vector3(cy, 0, -sy);
    const low = Math.min(1, (1.8 - h) / 0.6), slide = e.sliding ? 1 : 0; this.airK += ((e.grounded ? 0 : 1) - this.airK) * Math.min(1, dt * 12);
    const stride = e.sprinting ? 1.5 : 1.15; this.phase += (sp / stride) * Math.PI * dt * (back ? -1 : 1);
    const run = Math.min(1, sp / 5.5) * (1 - slide), hipY = 0.93 - low * 0.34 - slide * 0.2 + Math.abs(Math.sin(this.phase)) * 0.035 * run - 0.03 * run;
    this.lean += (((e.sprinting ? 0.32 : 0.1 * run) + low * 0.28 - slide * 0.75) - this.lean) * Math.min(1, dt * 12);
    const hip = new THREE.Vector3(0, hipY, 0).addScaledVector(F, slide * 0.1 - low * 0.08);
    const P = this.p; P.hips.position.copy(hip); P.hips.rotation.set(-slide * 0.5, this.hipYaw, 0, 'YXZ');
    // legs
    for (const s of [-1, 1]) {
      const k = s < 0 ? 'L' : 'R', ph = this.phase + (s < 0 ? 0 : Math.PI), root = B.copy(hip).addScaledVector(Rt, s * 0.1).clone(); root.y -= 0.03;
      const sw = Math.cos(ph), lift = Math.max(0, Math.sin(ph)); let ff = sw * 0.36 * run * (e.sprinting ? 1.3 : 1), fy = 0.07 + lift * 0.2 * run;
      if (low > 0 && !slide) { ff += s * 0.16 * low * (1 - run); } else if (run < 0.1) ff += s * 0.07;
      if (slide) { ff = s < 0 ? 0.72 : 0.42; fy = s < 0 ? 0.1 : 0.12; }
      if (this.airK > 0.02) { ff = ff * (1 - this.airK) + (s < 0 ? 0.2 : -0.16) * this.airK; fy += this.airK * (s < 0 ? 0.26 : 0.12); }
      const foot = new THREE.Vector3(0, fy, 0).addScaledVector(F, ff).addScaledVector(Rt, s * (0.12 + low * 0.05));
      const d = foot.distanceTo(root); if (d > TH + SH - 0.01) foot.lerpVectors(root, foot, (TH + SH - 0.01) / d);
      const knee = new THREE.Vector3(), pole = new THREE.Vector3().copy(F).addScaledVector(Rt, s * 0.18); bend(root, foot, TH, SH, pole, knee);
      aimLimb(P['legU' + k], root, knee, F); aimLimb(P['legL' + k], knee, foot, F);
      P['foot' + k].position.copy(foot); P['foot' + k].rotation.set(slide ? 0.7 : (-lift * 0.7 + Math.max(0, sw) * 0.25) * run - this.airK * 0.4, this.hipYaw, 0, 'YXZ');
    }
    // torso and head
    const tYaw = this.hipYaw + wrap(yaw - this.hipYaw) * 0.85, lean = this.lean - pitch * 0.3; P.torso.position.copy(hip).y += 0.05;
    P.torso.rotation.set(-lean + this.flinch, tYaw + this.flinchY * this.flinch * 0.7, Math.sin(this.phase) * 0.04 * run, 'YXZ'); P.torso.updateMatrix();
    const neck = new THREE.Vector3(0, 0.52, 0).applyMatrix4(P.torso.matrix); P.head.position.copy(neck); P.head.position.y = Math.min(P.head.position.y, h - 0.24) ; P.head.rotation.set(pitch * 0.8, yaw, 0, 'YXZ');
    // gun held from the right shoulder
    const id = e.weapon.id, g = gun(id), pist = id === 'pistol', shoulderY = P.head.position.y - 0.1;
    const busy = time < e.reloadUntil ? 1 : 0, rl = busy ? 1 - (e.reloadUntil - time) / e.weapon.reload : 0, down = e.sprinting ? 1 : 0, draw = Math.max(0, (e.drawUntil - time) / e.weapon.draw);
    const reach = (pist ? 0.46 : 0.3) - this.kick * 0.05 - down * 0.08; this.gunHold.rotation.set(pitch - down * 0.5 - draw * 0.8 + (busy ? Math.sin(rl * Math.PI) * 0.35 : 0) + this.kick * 0.07, yaw + down * 0.65, 0, 'YXZ');
    const cp = Math.cos(pitch), H = this.gunHold.position; H.set(0, shoulderY - 0.05 + Math.sin(pitch) * reach - down * 0.16 - draw * 0.2, 0).addScaledVector(aimF, reach * cp + P.torso.position.dot(aimF) * 0.4 + this.lean * 0.12).addScaledVector(aimR, (pist ? 0.05 : 0.11)); this.gunHold.updateMatrix();
    this.mag.position.set(0, 0, 0); if (busy && id !== 'shotgun' && id !== 'launcher') { const q = rl < 0.25 ? 0 : rl < 0.5 ? (rl - 0.25) * 4 : rl < 0.75 ? 1 - (rl - 0.5) * 4 : 0; this.mag.position.y = -q * 0.25; }
    if (id === 'launcher') { this.mag.position.copy(g.magAt); this.mag.position.set(0, 0, 0); }
    // knife and grenade swings use the left arm
    const swing = time - e.meleeAt < 0.45 ? Math.sin(((time - e.meleeAt) / 0.45) * Math.PI) : 0, lob = time - e.fragAt < 0.5 ? Math.sin(((time - e.fragAt) / 0.5) * Math.PI) : 0;
    for (const s of [-1, 1]) {
      const k = s < 0 ? 'L' : 'R', sh = new THREE.Vector3(s * 0.215, 0.4, 0).applyMatrix4(P.torso.matrix), t = new THREE.Vector3().copy(s > 0 ? new THREE.Vector3(0.0, -0.02, 0.02) : g.fore).applyMatrix4(this.gunHold.matrix);
      if (s < 0 && busy) t.y -= Math.sin(rl * Math.PI) * 0.22; if (s < 0 && (swing || lob)) t.lerp(new THREE.Vector3(0, shoulderY + lob * 0.35, 0).addScaledVector(aimF, 0.5 * swing + 0.25 * lob).addScaledVector(aimR, -0.1), Math.max(swing, lob));
      const wr = t.clone().addScaledVector(aimF, -0.06); if (wr.distanceTo(sh) > UP + LO - 0.01) wr.lerpVectors(sh, wr, (UP + LO - 0.01) / wr.distanceTo(sh));
      const el = new THREE.Vector3(), pole = new THREE.Vector3(0, -1, 0).addScaledVector(aimR, s * 0.55).addScaledVector(aimF, -0.2); bend(sh, wr, UP, LO, pole, el);
      aimLimb(P['armU' + k], sh, el, aimF); aimLimb(P['armL' + k], el, wr, aimF); const hd = P['hand' + k]; hd.position.copy(wr); hd.rotation.set(-1.35 + pitch, yaw, 0, 'YXZ');
    }
  }
  private shatter(e: Ent): void {
    this.pieces = []; this.deadFor = 0; const base = new THREE.Vector3().copy(this.root.position);
    const list: THREE.Object3D[] = [...Object.values(this.p), this.gunHold];
    for (const o of list) { o.position.add(base); const v = new THREE.Vector3(o.position.x - base.x, 0, o.position.z - base.z).multiplyScalar(4); this.pieces.push({ o, v: new THREE.Vector3(v.x + e.vx * 0.4 + (Math.random() - 0.5) * 3.4, 1.4 + Math.random() * 3.4, v.z + e.vz * 0.4 + (Math.random() - 0.5) * 3.4), w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(15), r: o === this.gunHold ? 0.05 : 0.07, rest: false }); }
    this.root.position.set(0, 0, 0);
  }
  private tumble(dt: number, geom: Geom): void {
    this.deadFor += dt; dt = Math.min(dt, 0.04);
    for (const q of this.pieces) {
      const o = q.o; if (this.deadFor > 1.6) { const s = Math.max(0, 1 - (this.deadFor - 1.6) * 1.6); o.scale.setScalar(s || 0.0001); if (!s) o.visible = false; }
      if (q.rest) continue; q.v.y -= 15 * dt; const l = q.v.length();
      if (l > 0.01 && geom.ray(o.position.x, o.position.y, o.position.z, q.v.x / l, q.v.y / l, q.v.z / l, l * dt + q.r, 2)) { const h = geom.hit, n = q.v.x * h.nx + q.v.y * h.ny + q.v.z * h.nz; q.v.set(q.v.x - n * h.nx * 1.35, q.v.y - n * h.ny * 1.35, q.v.z - n * h.nz * 1.35).multiplyScalar(0.62); q.w.multiplyScalar(0.55); if (q.v.length() < 0.6 && h.ny > 0.7) q.rest = true; } else o.position.addScaledVector(q.v, dt);
      const w = q.w.length(); if (w > 0.01) o.quaternion.premultiply(Q.setFromAxisAngle(C.copy(q.w).divideScalar(w), w * dt));
    }
  }
  dispose(): void { this.mat.dispose(); this.gunMat.dispose(); this.glow.dispose(); this.root.removeFromParent(); }
}
