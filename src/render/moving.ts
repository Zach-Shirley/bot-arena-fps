/** Things in an arena that move or glow: presses, carts, belts, jump pads, springs, hook lines, aiming lasers, sea and clouds. */
import * as THREE from 'three';
import { offset, PRESS, pressClock, pressWarns } from '../sim/movers.ts';
import type { GameMap } from '../sim/maps/types.ts';
import type { Ent } from '../sim/player.ts';
import { Brain } from '../sim/bot/brain.ts';
import type { World } from '../sim/world.ts';
import { MATS } from './mats.ts';
import { emit, newBuf, probeMaterial, type Buf, type Probes } from './mapmesh.ts';
import { toPatches } from './patches.ts';
import { textureFor } from './textures.ts';

interface Part { root: THREE.Group; cube: { value: Float32Array }; at: THREE.Vector3; lamp: THREE.MeshBasicMaterial | null; }
const glow = (r: number, g: number, b: number, o = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), transparent: o < 1, opacity: o, depthWrite: o === 1, side: THREE.DoubleSide });
/** A ring of arrows pointing up, on a low plate. */
function padModel(r: number, color: [number, number, number]): { root: THREE.Group; rings: THREE.Mesh[] } {
  const root = new THREE.Group(), base = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, 0.07, 28), new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.5, metalness: 0.5, emissive: 0x0a0d12 })); base.position.y = 0.035; root.add(base);
  const disc = new THREE.Mesh(new THREE.RingGeometry(r * 0.62, r * 0.86, 36), glow(...color)); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.076; root.add(disc);
  const a = new THREE.Shape(); a.moveTo(0, r * 0.45); a.lineTo(r * 0.36, r * 0.02); a.lineTo(r * 0.16, r * 0.02); a.lineTo(r * 0.16, -r * 0.4); a.lineTo(-r * 0.16, -r * 0.4); a.lineTo(-r * 0.16, r * 0.02); a.lineTo(-r * 0.36, r * 0.02); const arrow = new THREE.Mesh(new THREE.ShapeGeometry(a), glow(...color)); arrow.rotation.x = -Math.PI / 2; arrow.position.y = 0.078; root.add(arrow);
  const rings: THREE.Mesh[] = []; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.72, r * 0.8, 36), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; root.add(m); rings.push(m); }
  root.userData.arrow = arrow; return { root, rings };
}
const SKYBITS = 'float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}';

export class Moving {
  group = new THREE.Group(); private parts: Part[] = []; private pads: { rings: THREE.Mesh[]; root: THREE.Group }[] = []; private springs: { rings: THREE.Mesh[]; root: THREE.Group }[] = []; private lines: THREE.Mesh[] = []; private lasers: THREE.Mesh[] = []; private dots: THREE.Mesh[] = []; private time = { value: 0 }; private map: GameMap; private probes: Probes; private belts: THREE.Texture[] = [];
  constructor(map: GameMap, probes: Probes) {
    this.map = map; this.probes = probes;
    for (const m of map.movers) {
      const root = new THREE.Group(), cube = { value: new Float32Array(18) }, s = map.geom.solids[m.solid], bufs = new Map<string, Buf>(); for (const p of toPatches({ ...map, prims: m.prims })) { let b = bufs.get(p.mat); if (!b) bufs.set(p.mat, (b = newBuf())); emit(b, p, 1, 1, false); }
      for (const [name, b] of bufs) { const g = new THREE.BufferGeometry(), t = textureFor(name), M = MATS[name]; g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); g.setIndex(b.idx); const mat = probeMaterial({ map: t.map, normalMap: t.normal, roughnessMap: t.rough, metalnessMap: t.rough, roughness: 1, metalness: 1, vertexColors: true }, cube); if (M.glow) { mat.emissive.setRGB(...M.glow); mat.emissiveMap = t.glow; } const o = new THREE.Mesh(g, mat); root.add(o); }
      const o0 = offset(m, 0); void o0; const hx = s.hx, hz = s.hz; let lamp: THREE.MeshBasicMaterial | null = null, at = new THREE.Vector3(s.cx, (s.y0 + s.y1) / 2, s.cz); if (m.axis === 'x') at.x -= offset(m, this.placed(map)); else if (m.axis === 'y') at.y -= offset(m, this.placed(map)); else at.z -= offset(m, this.placed(map));
      if (m.kind === 'press') { lamp = glow(0.5, 0.12, 0.02); const y = at.y - (s.y1 - s.y0) / 2 + 0.68; for (const [x, z, w, d] of [[0, hz + 0.02, hx * 1.5, 0.05], [0, -hz - 0.02, hx * 1.5, 0.05], [hx + 0.02, 0, 0.05, hz * 1.5], [-hx - 0.02, 0, 0.05, hz * 1.5]]) { const q = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), lamp); q.position.set(at.x + x, y + 0.05, at.z + z); root.add(q); } }
      this.parts.push({ root, cube, at, lamp }); this.group.add(root);
    }
    for (const p of map.pads) { const q = padModel(0.78, [0.25, 1.1, 2.6]); q.root.position.set(p.x, p.y, p.z); q.root.userData.arrow.rotation.z = Math.atan2(-(p.to[0] - p.x), -(p.to[2] - p.z)); this.pads.push(q); this.group.add(q.root); }
    if (map.belts.length) { const t = textureFor('belt'); for (const x of [t.map, t.normal, t.rough]) if (x) this.belts.push(x); }
    for (const e of map.extras) if (e.kind === 'sea' || e.kind === 'clouds') this.group.add(this.plane(e.kind, e.y));
  }
  /** The shared map may have been left at any moment by an earlier match. */
  private placed(map: GameMap): number { return (map as unknown as { clock?: number }).clock ?? 0; }
  private plane(kind: 'sea' | 'clouds', y: number): THREE.Mesh {
    const L = this.map.look, sun = L.sun ? new THREE.Vector3(...L.sun.dir).normalize() : new THREE.Vector3(0, 1, 0), g = new THREE.CircleGeometry(136, 48); g.rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({ depthWrite: kind === 'sea', transparent: kind === 'clouds', fog: false, uniforms: { uT: this.time, uSun: { value: sun }, uSC: { value: new THREE.Vector3(...(L.sun?.color ?? [1, 1, 1])) }, uHor: { value: new THREE.Vector3(...L.skyHorizon) }, uTop: { value: new THREE.Vector3(...L.skyTop) } }, vertexShader: 'varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
      fragmentShader: `varying vec3 vW; uniform vec3 uSun,uSC,uHor,uTop; uniform float uT; ${SKYBITS} float f4(vec2 p){ return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+9.)*.15+n(p*8.9)*.08; }
        void main(){ vec3 v=vW-cameraPosition; float d=length(v.xz), far=smoothstep(40.,130.,d); v=normalize(v);
        ${kind === 'sea' ? `float k=exp(-d*.02); vec2 p=vW.xz; vec2 e=vec2(.18,0.); float a=f4(p*.55+uT*.25)+.6*f4(p*1.5-uT*.33), bx=f4((p+e)*.55+uT*.25)+.6*f4((p+e)*1.5-uT*.33), bz=f4((p+e.yx)*.55+uT*.25)+.6*f4((p+e.yx)*1.5-uT*.33); vec3 N=normalize(vec3((a-bx)*1.5*k,.55,(a-bz)*1.5*k));
          float fr=pow(1.-max(dot(-v,N),0.),4.)*.85+.05; vec3 r=reflect(v,N); vec3 sky=mix(uHor,uTop,pow(max(r.y,0.),.5)); vec3 c=mix(vec3(.03,.11,.14)+vec3(.0,.05,.05)*a,sky,fr); c+=uSC*pow(max(dot(r,uSun),0.),220.)*1.6*k; c+=vec3(.35)*smoothstep(.93,1.1,a)*k; gl_FragColor=vec4(mix(c,uHor,far),1.);`
        : `float a=f4(vW.xz*.055+uT*.012), b=f4(vW.xz*.055+uT*.012+normalize(uSun.xz)*.09); float lit=clamp((a-b)*3.4+.55,0.,1.); vec3 c=mix(vec3(.34,.3,.42),uHor*.8+uSC*.1,lit); c=mix(c,uHor,far*.9); gl_FragColor=vec4(c,smoothstep(.16,.42,a)*.97+far*.1);`} }` });
    const o = new THREE.Mesh(g, m); o.position.y = y; o.frustumCulled = false; o.renderOrder = kind === 'clouds' ? 1 : 0; return o;
  }
  private pool(list: THREE.Mesh[], i: number, make: () => THREE.Mesh): THREE.Mesh { while (list.length <= i) { const m = make(); list.push(m); this.group.add(m); } list[i].visible = true; return list[i]; }
  private v = new THREE.Vector3(); private w = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);
  private rod(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, r: number): void { const d = this.w.copy(b).sub(a), l = d.length() || 0.001; m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(this.up, d.divideScalar(l)); m.scale.set(r, l, r); }
  /** `hand`: where a robot or the player holds things, for the near end of a line. */
  update(w: World, a: number, dt: number, hand: (e: Ent, out: THREE.Vector3) => void): void {
    this.time.value += dt; const t = w.time - (1 - a) / 60;
    this.map.movers.forEach((m, i) => { const p = this.parts[i], o = offset(m, t), shake = m.kind === 'press' && pressWarns(m, t) && pressClock(m, t) < m.period - PRESS.fall - PRESS.down - PRESS.rise; p.root.position.set(m.axis === 'x' ? o : shake ? (Math.random() - 0.5) * 0.03 : 0, m.axis === 'y' ? o : 0, m.axis === 'z' ? o : shake ? (Math.random() - 0.5) * 0.03 : 0); p.cube.value.set(this.probes.at(p.at.x + (m.axis === 'x' ? o : 0), Math.max(0.8, p.at.y + (m.axis === 'y' ? o : 0)), p.at.z + (m.axis === 'z' ? o : 0))); if (p.lamp) { if (shake) { const k = Math.sin(t * 34) > 0 ? 5 : 1.4; p.lamp.color.setRGB(k, k * 0.2, 0.05); } else p.lamp.color.setRGB(0.5, 0.12, 0.02); } });
    for (const x of this.belts) x.offset.x = -((w.time * 4.2) / 0.8) % 1;
    const pulse = (q: { rings: THREE.Mesh[] }, k: number) => q.rings.forEach((r, i) => { const f = (this.time.value * 0.8 + i / 3) % 1; r.position.y = 0.1 + f * k; r.scale.setScalar(1 - f * 0.35); (r.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.55; });
    for (const p of this.pads) pulse(p, 1.5); while (this.springs.length < w.springs.length) { const q = padModel(0.55, [2.4, 1.3, 0.2]); this.springs.push(q); this.group.add(q.root); } this.springs.forEach((q, i) => { const s = w.springs[i]; q.root.visible = !!s; if (s) { q.root.position.set(s.x, s.y, s.z); q.root.userData.arrow.rotation.z = this.time.value * 2; pulse(q, 1.1); } });
    let n = 0, l = 0; for (const e of w.ents) {
      if (!e.alive) continue; if (e.hook) { hand(e, this.v); this.rod(this.pool(this.lines, n++, () => new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6), glow(1.1, 1.0, 0.7))), this.v.clone(), new THREE.Vector3(e.hook.x, e.hook.y, e.hook.z), 0.018); }
      const b = w.brains[e.id]; if (b instanceof Brain && b.habit === 'longshot' && e.weapon.scope && e.ads > 0.35 && w.time - e.lastShot > 0.5) { const cp = Math.cos(e.pitch), x = -Math.sin(e.yaw) * cp, y = Math.sin(e.pitch), z = -Math.cos(e.yaw) * cp, far = w.geom.ray(e.x, e.eyeY, e.z, x, y, z, 70, 2) ? w.geom.hit.t : 70; hand(e, this.v); const end = new THREE.Vector3(e.x + x * far, e.eyeY + y * far, e.z + z * far), mat = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.25, 0.15), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }); this.rod(this.pool(this.lasers, l, () => new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 5), mat())), this.v.clone(), end, 0.011); this.pool(this.dots, l++, () => new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), glow(5, 0.5, 0.3))).position.copy(end); }
    }
    for (let i = n; i < this.lines.length; i++) this.lines[i].visible = false; for (let i = l; i < this.lasers.length; i++) this.lasers[i].visible = this.dots[i].visible = false;
  }
  dispose(): void { this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); }
}
