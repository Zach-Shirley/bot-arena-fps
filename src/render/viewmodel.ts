/** The weapon and hands in front of the camera, drawn in their own pass so they never poke into walls. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Ent } from '../sim/player.ts';
import { MELEE, WEAPONS, type WeaponId } from '../sim/weapons.ts';
import { fragModel, gun, paint, weld } from './guns.ts';
import { probeMaterial, type Probes } from './mapmesh.ts';

const ease = (t: number) => t * t * (3 - 2 * t), cl = (v: number) => Math.min(1, Math.max(0, v));
/** A gloved mechanical hand with its forearm. Fingers curl round a grip at the origin; the arm runs back and down. */
function arm(left: boolean): THREE.BufferGeometry {
  const s = left ? -1 : 1, D: [number, number, number] = [0.03, 0.03, 0.034], S: [number, number, number] = [0.14, 0.145, 0.155], R: [number, number, number] = [0.3, 0.03, 0.022];
  const b = (x: number, y: number, z: number, w: number, h: number, d: number, r: number, c: [number, number, number], rx = 0, rz = 0) => { const g = new RoundedBoxGeometry(w, h, d, 3, r); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return paint(g, c); };
  const parts = [b(s * 0.02, -0.035, 0.03, 0.042, 0.08, 0.075, 0.017, S), b(s * 0.036, -0.03, 0.028, 0.02, 0.06, 0.06, 0.008, R)];
  for (let i = 0; i < 4; i++) { const y = -0.008 - i * 0.021; parts.push(b(s * 0.012, y, -0.022, 0.044, 0.018, 0.022, 0.008, D), b(s * -0.014, y, -0.006, 0.018, 0.018, 0.034, 0.008, S)); }
  parts.push(b(s * -0.012, 0.012, 0.03, 0.024, 0.02, 0.055, 0.009, D, 0.25));
  const cuff = new THREE.CylinderGeometry(0.03, 0.034, 0.05, 14); cuff.rotateX(Math.PI / 2 - 0.35); cuff.translate(s * 0.028, -0.065, 0.085); parts.push(paint(cuff, D));
  const f = new RoundedBoxGeometry(0.085, 0.085, 0.3, 4, 0.032); f.rotateX(0.35); f.translate(s * 0.045, -0.13, 0.25); parts.push(paint(f, S));
  const f2 = new RoundedBoxGeometry(0.05, 0.03, 0.2, 3, 0.012); f2.rotateX(0.35); f2.translate(s * 0.045, -0.078, 0.235); parts.push(paint(f2, R));
  return weld(parts);
}
export class ViewModel {
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(52, 1, 0.01, 5);
  private rig = new THREE.Group(); private hold = new THREE.Group(); private body: THREE.Mesh; private mag: THREE.Mesh; private slide: THREE.Mesh; private left: THREE.Mesh; private right: THREE.Mesh; private frag: THREE.Mesh; private knife: THREE.Mesh; private flash: THREE.Mesh; private dot: THREE.Mesh;
  private cube = { value: new Float32Array(18) }; private weapon: WeaponId | null = null; private bob = 0; private kick = 0; private kickR = 0; private swayX = 0; private swayY = 0; private run = 0; private airY = 0; private flashT = 0; private lastYaw = 0; private lastPitch = 0; private slideK = 0;
  private pin = new THREE.Vector3(); bobScale = 1; light = new THREE.PointLight(0xffb060, 0, 2, 2);
  constructor() {
    const m = probeMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.55 }, this.cube);
    this.body = new THREE.Mesh(undefined, m); this.mag = new THREE.Mesh(undefined, m); this.slide = new THREE.Mesh(undefined, m); this.left = new THREE.Mesh(arm(true), m); this.right = new THREE.Mesh(arm(false), m); this.frag = new THREE.Mesh(fragModel(), m);
    const bl = new THREE.Shape([[0, 0.012], [0.02, -0.012], [0.15, -0.014], [0.2, 0.012], [0.13, 0.02], [0, 0.02]].map(([x, y]) => new THREE.Vector2(x, y))), kg = new THREE.ExtrudeGeometry(bl, { depth: 0.003, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 }); kg.rotateY(Math.PI / 2); const hg = new RoundedBoxGeometry(0.02, 0.034, 0.11, 3, 0.008); hg.translate(0, 0.003, 0.05); this.knife = new THREE.Mesh(weld([paint(kg, [0.45, 0.46, 0.48]), paint(hg, [0.03, 0.03, 0.033])])!, m);
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.translate(64, 64); for (let i = 0; i < 9; i++) { g.rotate(6.283 / 9); const L = 34 + (i % 3) * 13, q = g.createLinearGradient(0, 0, L, 0); q.addColorStop(0, 'rgba(255,235,190,1)'); q.addColorStop(0.4, 'rgba(255,170,70,.8)'); q.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -9); g.quadraticCurveTo(L * 0.5, -6, L, 0); g.quadraticCurveTo(L * 0.5, 6, 0, 9); g.fill(); } const r = g.createRadialGradient(0, 0, 0, 0, 0, 26); r.addColorStop(0, 'rgba(255,250,235,1)'); r.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = r; g.fillRect(-64, -64, 128, 128);
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(1.7, 1.35, 1) })); this.flash.visible = false;
    const dc = document.createElement('canvas'); dc.width = dc.height = 64; const dg = dc.getContext('2d')!, dr = dg.createRadialGradient(32, 32, 0, 32, 32, 30); dr.addColorStop(0, '#fff'); dr.addColorStop(0.3, '#ff3020'); dr.addColorStop(0.45, 'rgba(255,30,15,.35)'); dr.addColorStop(1, 'rgba(255,0,0,0)'); dg.fillStyle = dr; dg.fillRect(0, 0, 64, 64);
    this.dot = new THREE.Mesh(new THREE.PlaneGeometry(0.0055, 0.0055), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dc), transparent: true, blending: THREE.AdditiveBlending, depthTest: false, color: new THREE.Color(3, 3, 3) }));
    this.hold.add(this.body, this.mag, this.slide, this.right, this.flash, this.dot); this.rig.add(this.hold, this.left, this.frag, this.knife); this.scene.add(this.rig, this.light);
    this.rig.traverse((o) => { o.frustumCulled = false; }); this.flash.renderOrder = 3; this.dot.renderOrder = 4;
  }
  setEnv(t: THREE.Texture | null): void { this.scene.environment = t; }
  shot(w: WeaponId): void { this.kick = Math.min(1.4, this.kick + (WEAPONS[w].kick > 1.5 ? 1.15 : 0.5)); this.kickR = (Math.random() - 0.5) * 0.7; if (w !== 'launcher') { this.flashT = 0.045; this.flash.rotation.z = Math.random() * 6; this.flash.scale.setScalar(w === 'shotgun' || w === 'sniper' ? 1.5 : 0.75 + Math.random() * 0.4); } }
  /** World position of the muzzle as seen by the main camera, for tracers. */
  muzzle(cam: THREE.PerspectiveCamera, out: THREE.Vector3): THREE.Vector3 { if (!this.weapon) return out.copy(cam.position); this.rig.updateMatrixWorld(true); this.hold.localToWorld(out.copy(gun(this.weapon).muzzle)); const v = out.clone().applyQuaternion(this.camera.quaternion.clone().invert()); const k = Math.tan(cam.fov * Math.PI / 360) / Math.tan(this.camera.fov * Math.PI / 360); v.x *= k; v.y *= k; return out.copy(v.applyQuaternion(cam.quaternion)).add(cam.position); }

  /** About where the left wrist is, for the near end of the hook's line. */
  leftHand(cam: THREE.PerspectiveCamera, out: THREE.Vector3): void { out.set(-0.22, -0.2, -0.55).applyQuaternion(cam.quaternion).add(cam.position); }
  update(e: Ent, eye: THREE.Vector3, q: THREE.Quaternion, dt: number, time: number, probes: Probes, aspect: number): boolean {
    const w = e.weapon, id = w.id; this.camera.quaternion.copy(q); this.rig.quaternion.copy(q); this.camera.aspect = aspect; this.camera.updateProjectionMatrix();
    this.cube.value.set(probes.at(eye.x, eye.y - 0.2, eye.z)); const c = this.cube.value; for (let i = 0; i < 18; i++) c[i] = c[i] * 0.9 + 0.035;
    if (id !== this.weapon) { this.weapon = id; const g = gun(id); this.body.geometry = g.body; this.mag.geometry = g.mag; this.slide.visible = !!g.slide; if (g.slide) this.slide.geometry = g.slide; this.flash.position.copy(g.muzzle).z -= 0.05; }
    const g = gun(id), D = (r: number) => 1 - Math.exp(-dt * r), ads = ease(e.ads), hip = 1 - ads, sp = Math.hypot(e.vx, e.vz);
    this.kick *= Math.exp(-dt * (w.auto ? 17 : 9)); this.flashT -= dt; this.flash.visible = this.flashT > 0 && !(w.scope && e.ads > 0.8); this.light.intensity = this.flashT > 0 ? 0.35 : 0; this.light.position.set(0.05, -0.05, -0.8).applyQuaternion(q);
    let dy = e.yaw - this.lastYaw; if (dy > 3) dy -= 6.283; if (dy < -3) dy += 6.283; const dp = e.pitch - this.lastPitch; this.lastYaw = e.yaw; this.lastPitch = e.pitch;
    this.swayX += (cl(Math.abs(dy) * 1.4) * Math.sign(dy) * 0.05 - this.swayX) * D(12); this.swayY += (cl(Math.abs(dp) * 1.4) * Math.sign(dp) * 0.05 - this.swayY) * D(12);
    this.run += ((e.sprinting && e.grounded ? 1 : 0) - this.run) * D(11); this.slideK += ((e.sliding ? 1 : 0) - this.slideK) * D(12); this.airY += (Math.max(-1, Math.min(1, -e.vy * 0.12)) - this.airY) * D(9);
    if (e.grounded && !e.sliding) this.bob += sp * dt * (e.sprinting ? 1.32 : 1.5); const amp = Math.min(1, sp / 5.5) * (1 - 0.88 * ads) * this.bobScale * (1 + this.run * 1.1), bx = Math.cos(this.bob) * 0.009 * amp, by = Math.abs(Math.sin(this.bob)) * 0.011 * amp, br = Math.sin(this.bob) * 0.012 * amp;
    const idle = Math.sin(time * 1.6) * 0.0014 * hip, H = this.hold;
    const pist = id === 'pistol'; const px = pist ? 0.105 : 0.115, py = pist ? -0.135 : -0.15, pz = pist ? -0.43 : id === 'sniper' ? -0.33 : -0.31;
    H.position.set(px * hip + bx - this.swayX * hip, (py + idle) * hip - g.sight.y * ads - by - this.airY * 0.03 * hip + this.swayY * hip * 0.6, pz * hip + (-(pist ? 0.4 : 0.2) - g.sight.z) * ads);
    H.rotation.set(this.swayY * 1.1 * hip + 0.012 * hip, this.swayX * 1.3 * hip + 0.03 * hip, br * 1.4 + this.swayX * 1.8 * hip, 'YXZ');
    // recoil
    const kk = this.kick * (1 - 0.55 * ads), big = w.kick > 1.5 ? 1.7 : 1; H.position.z += kk * 0.035 * big; H.position.y += kk * 0.004 * big; H.rotation.x += kk * 0.045 * big; H.rotation.z += this.kickR * kk * 0.05;
    // sprint and slide carry
    H.position.x += -0.03 * this.run; H.position.y -= 0.05 * this.run + this.slideK * 0.01 * hip; H.rotation.y += 0.62 * this.run; H.rotation.x -= 0.2 * this.run; H.rotation.z += 0.12 * this.run + this.slideK * 0.28 * hip; H.position.x += Math.cos(this.bob) * 0.012 * this.run * this.bobScale;
    // draw
    const dr = ease(cl((e.drawUntil - time) / w.draw)); H.position.y -= dr * 0.2; H.rotation.x -= dr * 0.9;
    // reload
    const L = new THREE.Vector3().copy(g.fore), re = e.reloadUntil > time ? 1 - (e.reloadUntil - time) / w.reload : -1; this.mag.position.set(0, 0, 0); this.mag.rotation.set(0, 0, 0); this.slide.position.z = 0; if (id === 'launcher') this.spin(0, g);
    if (re >= 0) {
      const tilt = ease(cl(re * 6)) * (1 - ease(cl((re - 0.84) * 6.2)));
      if (id === 'shotgun') { H.rotation.z -= 0.55 * tilt; H.rotation.x += 0.22 * tilt; H.position.y += 0.02 * tilt; const n = 5, u = cl((re - 0.12) / 0.72) * n, f = u % 1, inn = Math.sin(f * Math.PI); L.lerp(new THREE.Vector3(0, -0.02, -0.1), tilt); L.y -= (1 - inn) * 0.11 * tilt; L.z += (1 - inn) * 0.1 * tilt; if (re > 0.86) this.mag.position.z = Math.sin(cl((re - 0.86) / 0.13) * Math.PI) * 0.09; }
      else if (id === 'sniper') { H.rotation.z += 0.28 * tilt; H.rotation.x += 0.12 * tilt; this.magSwap(re, tilt, g, L); const bolt = cl((re - 0.74) / 0.2); this.slide.position.z = Math.sin(bolt * Math.PI) * 0.09; }
      else if (id === 'launcher') { H.rotation.z += 0.45 * tilt; H.rotation.x += 0.35 * tilt; this.spin(re * 9.42, g); L.lerp(new THREE.Vector3(-0.07, 0.0, -0.15), tilt); L.y -= Math.abs(Math.sin(re * 12)) * 0.07 * tilt; }
      else { H.rotation.z += 0.34 * tilt; H.rotation.x += 0.2 * tilt; H.position.y += 0.015 * tilt; this.magSwap(re, tilt, g, L); if (pist) this.slide.position.z = re < 0.8 ? 0.035 * tilt : 0.035 * (1 - cl((re - 0.8) * 14)); }
    } else if (id === 'shotgun') { const p = cl((time - e.lastShot - 0.2) / 0.38); if (p < 1 && e.lastShot > 0) { const s = Math.sin(p * Math.PI) * 0.1; this.mag.position.z = s; L.z += s; H.rotation.x += Math.sin(p * Math.PI) * 0.05; } }
    else if (id === 'sniper') { const p = cl((time - e.lastShot - 0.28) / 0.55); if (p < 1 && e.lastShot > 0) { this.slide.position.z = Math.sin(p * Math.PI) * 0.09; H.rotation.z -= Math.sin(p * Math.PI) * 0.16; H.position.y -= Math.sin(p * Math.PI) * 0.02; } }
    else if (pist) this.slide.position.z = Math.max(0, 1 - (time - e.lastShot) / 0.09) * 0.032;
    // while aiming, everything turns about the sight, so the dot always marks where shots go
    if (re < 0 && e.ads > 0.3) { H.updateMatrix(); const p = this.pin.copy(g.sight).applyMatrix4(H.matrix); H.position.x -= p.x * ads; H.position.y -= p.y * ads; }
    // left hand: knife or grenade when used, else on the gun
    H.updateMatrix(); this.left.visible = true; const me = (time - e.meleeAt) / MELEE.time, fr = (time - e.fragAt) / 0.5; this.knife.visible = me >= 0 && me < 1; this.frag.visible = fr >= 0 && fr < 0.45;
    if (this.knife.visible) { const k = ease(cl(me * 4.2)), b = ease(cl((me - 0.45) / 0.55)); H.position.y -= 0.12 * k * (1 - b); H.rotation.z -= 0.3 * k * (1 - b); const x = -0.3 + 0.44 * k - 0.35 * b, y = -0.1 - 0.05 * k - 0.35 * b, z = -0.4 - 0.12 * k * (1 - b); this.left.position.set(x, y, z); this.left.rotation.set(-0.1, -0.7 + 1.1 * k, 1.1, 'YXZ'); this.knife.position.set(x + 0.0, y - 0.0, z - 0.07); this.knife.rotation.set(0.1, -1.2 + 1.7 * k, 1.35, 'YXZ'); }
    else if (fr >= 0 && fr < 1) { const k = ease(cl(fr / 0.42)), b = ease(cl((fr - 0.55) / 0.45)); H.position.y -= 0.14 * Math.sin(cl(fr) * Math.PI); const x = -0.24 + 0.16 * k, y = -0.32 + 0.38 * Math.sin(k * 2.2) - 0.35 * b, z = -0.32 - 0.24 * k; this.left.position.set(x, y, z); this.left.rotation.set(0.5 - 1.2 * k, 0.2, 0.3, 'YXZ'); this.frag.position.set(x + 0.015, y + 0.03, z - 0.02); }
    else { L.x -= 0.012; L.applyMatrix4(H.matrix); this.left.position.copy(L); this.left.quaternion.copy(H.quaternion); this.left.rotateY(-0.42); this.left.rotateZ(pist ? 0.25 : 0.95); this.left.rotateX(0.1); }
    this.right.position.set(0.0, 0.0, 0.018); this.right.rotation.set(0.06, 0.08, 0.0);
    this.dot.visible = g.dot && e.ads > 0.5; if (this.dot.visible) this.dot.position.copy(g.sight);
    return !(w.scope && e.ads > 0.82);
  }
  private spin(a: number, g: { magAt: THREE.Vector3 }): void { void g; const cy = 0.055; this.mag.rotation.z = a; this.mag.position.set(Math.sin(a) * cy, cy - Math.cos(a) * cy, 0); }
  private magSwap(re: number, tilt: number, g: { magAt: THREE.Vector3 }, L: THREE.Vector3): void {
    const out = re < 0.42 ? ease(cl((re - 0.14) / 0.2)) : 1 - ease(cl((re - 0.48) / 0.2)); this.mag.position.set(-0.03 * out, -0.26 * out, 0.07 * out); this.mag.rotation.x = 0.5 * out;
    L.lerp(new THREE.Vector3().copy(g.magAt).add(this.mag.position), tilt);
  }
}
