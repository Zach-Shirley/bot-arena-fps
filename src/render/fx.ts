/** Short-lived effects: sparks, dust, smoke, tracers, bullet marks, contact shadows and two shared flash lights. */
import * as THREE from 'three';

const MAX = 1400;
const canvasTex = (n: number, f: (g: CanvasRenderingContext2D, n: number) => void) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d')!, n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
export class Fx {
  group = new THREE.Group();
  private n = 0; private pos = new Float32Array(MAX * 3); private col = new Float32Array(MAX * 4); private size = new Float32Array(MAX); private kind = new Float32Array(MAX);
  private v = new Float32Array(MAX * 3); private life = new Float32Array(MAX); private max = new Float32Array(MAX); private grow = new Float32Array(MAX); private grav = new Float32Array(MAX); private drag = new Float32Array(MAX); private a0 = new Float32Array(MAX); private floor = new Float32Array(MAX);
  private pts: THREE.Points; private mat: THREE.ShaderMaterial;
  private tracers: THREE.Mesh<THREE.InstancedBufferGeometry>; private ta = new Float32Array(144); private th = new Float32Array(144); private tc = new Float32Array(192); private tr: { a: THREE.Vector3; d: THREE.Vector3; len: number; t: number; c: THREE.Color; own: boolean }[] = [];
  private marks: THREE.InstancedMesh; private markN = 0; private scorch: THREE.InstancedMesh; private scorchN = 0; private blobs: THREE.InstancedMesh;
  lights: THREE.PointLight[] = []; private lt: number[] = [0, 0, 0]; private lp: number[] = [0, 0, 0]; private li = 0;
  private cs = Array.from({ length: 28 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), f: 0, t: 0, s: 1, a: 0, w: 0 })); private csN = 0; private brass = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0045, 0.005, 0.026, 7), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.24, 0.07) }), 28);
  scale = 1;
  constructor() {
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.pos, 3], ['color', this.col, 4], ['size', this.size, 1], ['kind', this.kind, 1]] as const) { const b = new THREE.BufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); }
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uH: { value: 800 } },
      vertexShader: 'attribute vec4 color; attribute float size, kind; varying vec4 vC; varying float vK; uniform float uH; void main(){ vC=color; vK=kind; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=clamp(size*uH*projectionMatrix[1][1]*.5/-p.z,1.,420.); }',
      // kind 0: glowing dot (additive), 1: soft smoke, 2: hard chip
      fragmentShader: 'varying vec4 vC; varying float vK; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; if(vK<.5){ float a=pow(1.-d,2.)*vC.a; gl_FragColor=vec4(vC.rgb*a,a*.15); } else if(vK<1.5){ float s=n(q*2.2+vC.a*3.)*.6+n(q*5.)*.4; float a=smoothstep(1.,.1,d+s*.55-.2)*vC.a; gl_FragColor=vec4(vC.rgb*(.75+.4*s)*a,a); } else { float a=vC.a; gl_FragColor=vec4(vC.rgb*a,a); }\n#include <colorspace_fragment>\n}' });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; this.group.add(this.pts);
    // Trails are ribbons that always face the screen. Their width is set in pixels at each end, so one passing your face stays a thin line.
    const tg = new THREE.InstancedBufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); tg.setIndex([0, 1, 2, 0, 2, 3]); for (const [k, a, n] of [['tail', this.ta, 3], ['head', this.th, 3], ['tint', this.tc, 4]] as const) tg.setAttribute(k, new THREE.InstancedBufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage)); tg.instanceCount = 0;
    this.tracers = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uH: this.mat.uniforms.uH },
      vertexShader: `attribute vec3 tail, head; attribute vec4 tint; varying vec3 vC; varying float vV, vR; uniform float uH;
        void main(){ vec3 a = (modelViewMatrix*vec4(tail,1.)).xyz, b = (modelViewMatrix*vec4(head,1.)).xyz; float near = -.12, s = position.x, u = s;
          if (a.z > near && b.z > near) { gl_Position = vec4(2.,2.,2.,1.); return; }
          if (a.z > near) { float k = (near-a.z)/(b.z-a.z); a = mix(a,b,k); u = mix(k,1.,s); } else if (b.z > near) { float k = (near-b.z)/(a.z-b.z); b = mix(b,a,k); u = mix(0.,1.-k,s); }
          vec4 pa = projectionMatrix*vec4(a,1.), pb = projectionMatrix*vec4(b,1.); vec2 half2 = vec2(uH*projectionMatrix[1][1]/projectionMatrix[0][0], uH)*.5, dir = (pb.xy/pb.w-pa.xy/pa.w)*half2; float l = length(dir); dir = l > .001 ? dir/l : vec2(1.,0.);
          vec3 c = s < .5 ? a : b; vec4 p = s < .5 ? pa : pb; float d = -c.z, w = (.007+min(.02,d*.0007))*uH*projectionMatrix[1][1]*.5/d; w = clamp(w, 1., max(1.3, uH*.0026)); vR = w*.5+.75; vV = position.y*vR;
          gl_Position = vec4(p.xy/p.w + vec2(-dir.y,dir.x)*vV/half2, p.z/p.w, 1.); vC = tint.rgb*mix(tint.a, 1., u); }`,
      fragmentShader: 'varying vec3 vC; varying float vV, vR; void main(){ gl_FragColor = vec4(vC*clamp(vR-abs(vV)+.25,0.,1.),1.);\n#include <colorspace_fragment>\n}' })); this.tracers.frustumCulled = false; this.group.add(this.tracers);
    const hole = canvasTex(64, (c, n) => { const r = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(4,4,4,1)'); r.addColorStop(0.28, 'rgba(10,9,8,.95)'); r.addColorStop(0.42, 'rgba(60,55,50,.6)'); r.addColorStop(0.7, 'rgba(30,28,26,.22)'); r.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = r; c.fillRect(0, 0, n, n); });
    const burn = canvasTex(128, (c, n) => { for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, d = Math.random() * n * 0.24, r = n * (0.1 + Math.random() * 0.16), x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d, q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(6,5,4,.22)'); q.addColorStop(1, 'rgba(6,5,4,0)'); c.fillStyle = q; c.fillRect(0, 0, n, n); } });
    const soft = canvasTex(64, (c, n) => { const r = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(0,0,0,.72)'); r.addColorStop(0.45, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = r; c.fillRect(0, 0, n, n); });
    const dec = (t: THREE.Texture, n: number) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n); m.frustumCulled = false; m.count = 0; m.renderOrder = 1; this.group.add(m); return m; };
    this.brass.frustumCulled = false; this.brass.count = 0; this.group.add(this.brass); this.marks = dec(hole, 160); this.scorch = dec(burn, 16); this.blobs = dec(soft, 16);
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffb060, 0, 11, 2); this.lights.push(l); }
  }
  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, g: number, b: number, a: number, size: number, life: number, kind: number, grow = 0, grav = 0, drag = 0, floor = -99): void {
    let i = this.n; if (i >= MAX) i = Math.floor(Math.random() * MAX); else this.n++;
    this.pos.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.col.set([r, g, b, a], i * 4); this.size[i] = size; this.life[i] = this.max[i] = life; this.kind[i] = kind; this.grow[i] = grow; this.grav[i] = grav; this.drag[i] = drag; this.a0[i] = a; this.floor[i] = floor;
  }
  flash(x: number, y: number, z: number, power: number, time: number, color = 0xffa850): void { const i = this.li = (this.li + 1) % this.lights.length, l = this.lights[i]; l.position.set(x, y, z); l.color.set(color); this.lt[i] = time; this.lp[i] = power; l.userData.t = time; }
  sparks(x: number, y: number, z: number, nx: number, ny: number, nz: number, n: number, sp: number, r = 1, g = 0.6, b = 0.2): void { n = Math.round(n * this.scale); for (let i = 0; i < n; i++) { const s = sp * (0.3 + Math.random()), k = 0.75; this.spawn(x, y, z, (nx + (Math.random() - 0.5) * 2 * k) * s, (ny + (Math.random() - 0.3) * k) * s, (nz + (Math.random() - 0.5) * 2 * k) * s, r * 5, g * 5, b * 5, 1, 0.022 + Math.random() * 0.03, 0.15 + Math.random() * 0.35, 0, 0, 11, 1); } }
  dust(x: number, y: number, z: number, nx: number, ny: number, nz: number, n: number, c: [number, number, number], size = 0.16): void { n = Math.ceil(n * this.scale); for (let i = 0; i < n; i++) this.spawn(x, y, z, nx * (0.5 + Math.random()) + (Math.random() - 0.5) * 0.7, ny * (0.5 + Math.random()) + Math.random() * 0.5, nz * (0.5 + Math.random()) + (Math.random() - 0.5) * 0.7, c[0], c[1], c[2], 0.34, size, 0.45 + Math.random() * 0.5, 1, 0.75, -0.3, 2.5); }
  chips(x: number, y: number, z: number, nx: number, ny: number, nz: number, n: number, c: [number, number, number]): void { n = Math.round(n * this.scale); for (let i = 0; i < n; i++) { const s = 1.2 + Math.random() * 2.6; this.spawn(x, y, z, (nx + Math.random() - 0.5) * s, (ny + Math.random() * 0.8) * s, (nz + Math.random() - 0.5) * s, c[0], c[1], c[2], 1, 0.012 + Math.random() * 0.02, 0.4 + Math.random() * 0.4, 2, 0, 12, 0.5); } }
  casing(x: number, y: number, z: number, vx: number, vy: number, vz: number, floor: number, big = false): void { const c = this.cs[this.csN++ % this.cs.length]; c.p.set(x, y, z); c.v.set(vx, vy, vz); c.f = floor; c.t = 1.6; c.s = big ? 1.9 : 1; c.a = Math.random() * 6; c.w = 12 + Math.random() * 22; }
  private shells(dt: number): void {
    let k = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0.6, 0.2, 0.77).normalize();
    for (const c of this.cs) { if (c.t <= 0) continue; c.t -= dt; c.v.y -= 11 * dt; c.p.addScaledVector(c.v, dt); c.a += c.w * dt; if (c.p.y < c.f + 0.008) { c.p.y = c.f + 0.008; c.v.y = Math.abs(c.v.y) > 0.6 ? c.v.y * -0.38 : 0; c.v.x *= 0.6; c.v.z *= 0.6; c.w *= 0.5; } const z = c.s * Math.min(1, c.t * 4); q.setFromAxisAngle(up, c.a); m.compose(c.p, q, s.set(z, z, z)); this.brass.setMatrixAt(k++, m); }
    this.brass.count = k; this.brass.instanceMatrix.needsUpdate = true;
  }
  /** Your own trails start a little ahead of the muzzle. Everyone else's start at it, so you can see where a shot came from. */
  tracer(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Color, own: boolean): void { const d = b.clone().sub(a), l = d.length(), skip = own ? 1.4 : 0; if (l < skip + 1.5) return; if (this.tr.length > 46) this.tr.shift(); d.divideScalar(l); this.tr.push({ a: a.clone().addScaledVector(d, skip), d, len: l - skip, t: -1, c, own }); }
  private plane(m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, s: number, spin: number): void { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(nx, ny, nz)); q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spin)); m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x + nx * 0.008, y + ny * 0.008, z + nz * 0.008), q, new THREE.Vector3(s, s, s))); m.instanceMatrix.needsUpdate = true; m.count = Math.max(m.count, i + 1); }
  mark(x: number, y: number, z: number, nx: number, ny: number, nz: number, s: number): void { this.plane(this.marks, this.markN++ % 160, x, y, z, nx, ny, nz, s, Math.random() * 6); }
  impact(x: number, y: number, z: number, nx: number, ny: number, nz: number, mat: string | undefined, heavy: boolean): void {
    const metal = /steel|plate|grate|panel|crate|drum|beam|coil|furnace|corrugated|rail|pipe|slab|iron|brass/.test(mat ?? ''), wood = /wood|barrel|door|bark/.test(mat ?? '');
    this.mark(x, y, z, nx, ny, nz, (metal ? 0.075 : 0.1) * (heavy ? 1.5 : 1));
    if (metal) this.sparks(x, y, z, nx, ny, nz, heavy ? 9 : 5, 4.5); else { const c: [number, number, number] = wood ? [0.3, 0.19, 0.1] : [0.5, 0.45, 0.4]; this.dust(x, y, z, nx, ny, nz, 2, c, 0.12); this.chips(x, y, z, nx, ny, nz, 3, c); if (Math.random() < 0.3) this.sparks(x, y, z, nx, ny, nz, 2, 3); }
  }
  boom(x: number, y: number, z: number, r: number, floor: number): void {
    this.flash(x, y + 0.5, z, 260, 0.28, 0xff9040); this.spawn(x, y + 0.2, z, 0, 0, 0, 9, 5, 2, 1, r * 0.75, 0.09, 0, 1.5);
    for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, s = 1 + Math.random() * 3.5; this.spawn(x, y + 0.2, z, Math.cos(a) * s, Math.random() * 3.2, Math.sin(a) * s, 4.5, 1.5, 0.35, 1, 0.5 + Math.random() * 0.6, 0.16 + Math.random() * 0.2, 0, 1.6, 0, 3); }
    for (let i = 0; i < 15 * this.scale; i++) { const a = Math.random() * 6.28, s = 0.8 + Math.random() * 3.4, g = 0.05 + Math.random() * 0.08; this.spawn(x, y + 0.25, z, Math.cos(a) * s, 0.7 + Math.random() * 1.7, Math.sin(a) * s, g * 1.1, g, g * 0.92, 0.6, 0.6 + Math.random() * 0.5, 0.8 + Math.random() * 1.1, 1, 1.1, -0.5, 2.4); }
    this.sparks(x, y + 0.1, z, 0, 0.7, 0, 34, 10); this.chips(x, y + 0.1, z, 0, 0.8, 0, 14, [0.16, 0.14, 0.13]);
    if (floor > y - 1) this.plane(this.scorch, this.scorchN++ % 16, x, floor, z, 0, 1, 0, 2.6, Math.random() * 6);
  }
  wreck(x: number, y: number, z: number, dx: number, dz: number): void { this.sparks(x, y + 1.1, z, dx * 0.4, 0.5, dz * 0.4, 26, 5.5); this.flash(x, y + 1.2, z, 46, 0.16, 0xffb070); this.spawn(x, y + 1.1, z, 0, 0, 0, 5, 2.6, 1.1, 0.9, 0.95, 0.09, 0, 2.5, 0, 0); for (let i = 0; i < 16 * this.scale; i++) { const a = Math.random() * 6.28, s = 3 + Math.random() * 5; this.spawn(x, y + 0.8 + Math.random() * 0.6, z, Math.cos(a) * s + dx * 2, 1.5 + Math.random() * 3.5, Math.sin(a) * s + dz * 2, 4, 1.5, 0.35, 0.95, 0.022 + Math.random() * 0.03, 0.45 + Math.random() * 0.5, 0, 0, 9, 0.4, y); } for (let i = 0; i < 5; i++) this.spawn(x, y + 0.9 + Math.random() * 0.5, z, (Math.random() - 0.5) * 1.6, Math.random(), (Math.random() - 0.5) * 1.6, 0.06, 0.055, 0.052, 0.5, 0.4, 0.7 + Math.random() * 0.4, 1, 0.9, -0.6, 2.5); }
  /** The air cannon: a cone of pushed air and dust. */
  gust(x: number, y: number, z: number, dx: number, dy: number, dz: number): void { for (let i = 0; i < 34 * this.scale; i++) { const s = 5 + Math.random() * 15, k = 0.34; this.spawn(x + dx * 0.7, y + dy * 0.7, z + dz * 0.7, (dx + (Math.random() - 0.5) * k * 2) * s, (dy + (Math.random() - 0.5) * k * 2) * s, (dz + (Math.random() - 0.5) * k * 2) * s, 0.72, 0.78, 0.84, 0.3, 0.14 + Math.random() * 0.2, 0.25 + Math.random() * 0.25, 1, 2.4, -0.2, 4); } this.flash(x + dx, y + dy, z + dz, 9, 0.09, 0xbfe0ff); }
  /** Short bright streaks left behind by a dash. */
  streak(x: number, y: number, z: number, vx: number, vz: number): void { const l = Math.hypot(vx, vz) || 1, d = new THREE.Vector3(-vx / l, 0, -vz / l), c = new THREE.Color(0.5, 0.9, 1.5); for (let i = 0; i < 6; i++) { const a = new THREE.Vector3(x + (Math.random() - 0.5) * 0.6, y + 0.3 + Math.random() * 1.2, z + (Math.random() - 0.5) * 0.6); this.tracer(a, a.clone().addScaledVector(d, 2.2 + Math.random() * 1.6), c, false); } this.dust(x, y + 0.05, z, d.x * 2, 0.3, d.z * 2, 6, [0.5, 0.48, 0.45], 0.2); }
  ember(x: number, y: number, z: number): void { this.spawn(x, y, z, (Math.random() - 0.5) * 0.7, 0.5 + Math.random() * 0.8, (Math.random() - 0.5) * 0.7, 4, 1.2, 0.25, 0.9, 0.018 + Math.random() * 0.016, 2.5 + Math.random() * 2.5, 0, 0, -0.12, 0.25); }
  drip(x: number, y: number, z: number, vx: number, vy: number, vz: number, floor: number): void { this.spawn(x, y, z, vx, vy, vz, 0.75, 0.72, 0.68, 0.5, 0.03, 1.1, 0, 0.0, 7, 0, floor); }
  shadows(list: { x: number; y: number; z: number; s: number }[]): void { let i = 0; for (const b of list) if (i < 16) this.plane(this.blobs, i++, b.x, b.y, b.z, 0, 1, 0, b.s, 0); this.blobs.count = i; }
  clear(): void { for (const c of this.cs) c.t = 0; this.n = 0; this.tr = []; this.markN = this.scorchN = 0; this.marks.count = this.scorch.count = 0; }

  update(dt: number, height: number, cam: THREE.Vector3): void {
    this.mat.uniforms.uH.value = height;
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { const l = --this.n; if (l !== i) { for (const [a, k] of [[this.pos, 3], [this.v, 3], [this.col, 4], [this.size, 1], [this.kind, 1], [this.life, 1], [this.max, 1], [this.grow, 1], [this.grav, 1], [this.drag, 1], [this.a0, 1], [this.floor, 1]] as const) for (let q = 0; q < k; q++) a[i * k + q] = a[l * k + q]; } i--; continue; }
      const o = i * 3, d = Math.exp(-this.drag[i] * dt); this.v[o] *= d; this.v[o + 2] *= d; this.v[o + 1] = this.v[o + 1] * d - this.grav[i] * dt;
      this.pos[o] += this.v[o] * dt; this.pos[o + 1] += this.v[o + 1] * dt; this.pos[o + 2] += this.v[o + 2] * dt;
      if (this.pos[o + 1] < this.floor[i]) { if (this.kind[i] === 0) { this.life[i] = 0.001; } this.pos[o + 1] = this.floor[i] + 0.005; this.v[o + 1] *= -0.4; this.v[o] *= 0.5; this.v[o + 2] *= 0.5; }
      this.size[i] += this.grow[i] * dt; const t = this.life[i] / this.max[i]; this.col[i * 4 + 3] = this.a0[i] * (this.kind[i] === 1 ? t : Math.min(1, t * 2.5));
    }
    const g = this.pts.geometry; g.setDrawRange(0, this.n); for (const k of ['position', 'color', 'size', 'kind']) (g.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
    // The first picture of a trail always shows it leaving the gun, however long the frame took; after that it runs on real time.
    let k = 0; const p = new THREE.Vector3();
    for (let i = this.tr.length - 1; i >= 0; i--) {
      const t = this.tr[i]; t.t = t.t < 0 ? Math.min(dt, 0.012) : t.t + dt; const wait = 0.045, head = Math.min(t.len, t.t * 260 + 3), tail = Math.max(0, (t.t - wait) * 260), fade = Math.min(1, (0.24 - t.t) / 0.12); if (tail >= t.len - 0.2 || fade <= 0) { this.tr.splice(i, 1); continue; }
      p.copy(t.a).addScaledVector(t.d, tail).toArray(this.ta, k * 3); p.copy(t.a).addScaledVector(t.d, head).toArray(this.th, k * 3); this.tc.set([t.c.r * fade, t.c.g * fade, t.c.b * fade, t.own ? 0.12 : 0.3], k * 4); k++;
    }
    const tg = this.tracers.geometry; tg.instanceCount = k; if (k) for (const n of ['tail', 'head', 'tint']) tg.attributes[n].needsUpdate = true;
    this.shells(dt);
    this.lights.forEach((l, i) => { this.lt[i] = Math.max(0, this.lt[i] - dt); l.intensity = this.lt[i] > 0 ? this.lp[i] * (this.lt[i] / l.userData.t) ** 1.5 : 0; });
  }
}
