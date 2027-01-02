/** Scenery that is not made of plain surfaces: sky, sea, plants, fruit, washing lines, the fountain and furnace embers. */
import * as THREE from 'three';
import { HDR } from './hdr.ts';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameMap } from '../sim/maps/types.ts';
import type { Fx } from './fx.ts';
import { hexLin } from './mats.ts';
import type { Probes } from './mapmesh.ts';

function leafTexture(kind: number): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.translate(64, 64);
  const n = kind === 0 ? 22 : kind === 1 ? 46 : 16;
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, d = Math.random() * 40, L = kind === 1 ? 13 : 19, W = kind === 1 ? 2.4 : kind === 2 ? 8 : 4.6, v = 150 + Math.random() * 105; g.save(); g.rotate(a); g.translate(d, 0); g.rotate((Math.random() - 0.5) * 2); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -W, L, 0); g.quadraticCurveTo(0, W, -L, 0); g.fill(); g.strokeStyle = `rgba(0,0,0,.25)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const PI = Math.PI;
interface Leaf { x: number; y: number; z: number; s: number; r: number; g: number; b: number; }

export class Extras {
  group = new THREE.Group(); private time = { value: 0 }; private map: GameMap; private ember = 0; private drip = 0; private spots: { x: number; y: number; z: number; kind: string }[] = [];
  constructor(map: GameMap, probes: Probes) {
    this.map = map; this.sky(map);
    const sets: Leaf[][] = [[], [], []], sun = map.look.sun; const S = sun ? new THREE.Vector3(...sun.dir).normalize() : new THREE.Vector3(0, 1, 0);
    /** Leaf colour with the room's light and a cheap sun side already in it. */
    const leaf = (set: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, s: number, hex: number, ao: number) => { const l = probes.at(x, y, z), c = hexLin(hex), o = map.geom.clear(x, y, z, x + S.x * 30, y + S.y * 30, z + S.z * 30, 8) ? 1 : 0; const k = Math.max(0, nx * S.x + ny * S.y + nz * S.z) * 0.8 + 0.2, j = 0.75 + Math.random() * 0.5; const L = [0, 1, 2].map((i) => ((l[6 + i] * 0.6 + (l[i] + l[3 + i] + l[12 + i] + l[15 + i]) * 0.12) * ao + (sun ? (sun.color[i] / Math.PI) * k * o * 0.8 * ao : 0)) * j); sets[set].push({ x, y, z, s, r: c[0] * L[0] * 3.1, g: c[1] * L[1] * 3.1, b: c[2] * L[2] * 3.1 }); };
    const blob = (set: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, n: number, s: number, hex: number[]) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), nx = Math.cos(a) * q, nz = Math.sin(a) * q, d = 0.62 + 0.38 * Math.sqrt(Math.random()); leaf(set, cx + nx * rx * d, cy + u * ry * d, cz + nz * rz * d, nx, u, nz, s * (0.7 + Math.random() * 0.6), hex[Math.floor(Math.random() * hex.length)], 0.35 + 0.65 * (d - 0.62) / 0.38 * (0.6 + 0.4 * u)); } };
    const solid: THREE.BufferGeometry[] = [];
    const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, hex: number) => { g = g.index ? g.toNonIndexed() : g; const l = probes.at(x, Math.max(0.9, y), z), c = hexLin(hex), n = g.attributes.normal, a = new Float32Array(n.count * 3), sunny = map.geom.clear(x, y + 0.3, z, x + S.x * 30, y + 0.3 + S.y * 30, z + S.z * 30, 8) ? 1 : 0; for (let i = 0; i < n.count; i++) { const N = [n.getX(i), n.getY(i), n.getZ(i)], k = Math.max(0, N[0] * S.x + N[1] * S.y + N[2] * S.z) * sunny; for (let q = 0; q < 3; q++) { let e = 0; for (let d = 0; d < 3; d++) e += N[d] * N[d] * l[(d * 2 + (N[d] < 0 ? 1 : 0)) * 3 + q]; a[i * 3 + q] = c[q] * (e + (sun ? (sun.color[q] / Math.PI) * k * 0.7 : 0)); } } g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.translate(x, y, z); solid.push(g); };
    for (const e of map.extras) {
      const k = e.s;
      if (e.kind === 'olive') {
        for (const [a, l, r] of [[0.4, 1.7, 0.13], [2.6, 1.5, 0.12], [4.5, 1.8, 0.13]] as const) { const g = new THREE.CylinderGeometry(r * 0.5, r * 1.3, l, 8); g.translate(0, l / 2, 0); g.rotateZ(0.6); g.rotateY(a); add(g, e.x, e.y + 1.5, e.z, 0x5b4a3a); } { const g = new THREE.CylinderGeometry(0.22, 0.36, 1.9, 10); g.translate(0, 0.95, 0); add(g, e.x, e.y, e.z, 0x5b4a3a); }
        for (let i = 0; i < 13; i++) { const a = i * 2.4, d = i < 4 ? 0.4 : 1.5; blob(0, e.x + Math.cos(a) * d * k, e.y + (3.3 + (i % 3) * 0.42) * 1, e.z + Math.sin(a) * d * k, 0.95 * k, 0.6 * k, 0.95 * k, 60, 0.42, [0x7d8f62, 0x93a377, 0x66784d, 0xa8b389]); }
      } else if (e.kind === 'cypress') { for (let i = 0; i < 14; i++) { const t = i / 13, r = 0.72 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) * k; blob(1, e.x, e.y + 0.6 + t * 6.4 * k, e.z, r, 0.55, r, 58, 0.42, [0x33502f, 0x2a4428, 0x44623a]); } }
      else if (e.kind === 'palm') {
        const top = 6.5 * k, lean = 0.5; for (let i = 0; i < 7; i++) { const g = new THREE.CylinderGeometry(0.15 - i * 0.008, 0.19 - i * 0.008, top / 7 + 0.05, 8); g.translate(0, top / 14, 0); add(g, e.x + lean * (i / 7) ** 2 * Math.cos(e.yaw), e.y - 3 + (i * top) / 7, e.z + lean * (i / 7) ** 2 * Math.sin(e.yaw), 0x8a6f4e); }
        const X = e.x + lean * Math.cos(e.yaw), Y = e.y - 3 + top, Z = e.z + lean * Math.sin(e.yaw);
        for (let f = 0; f < 15; f++) { const a = f * 2.4, up = 0.9 - (f % 5) * 0.32, L = 2.7 * k; for (let i = 0; i < 26; i++) { const t = (i + 1) / 26, r = L * t, w = 0.36 * Math.sin(PI * Math.min(1, 0.12 + t * 0.85)), side = (i % 2 ? 1 : -1) * w * Math.random(), y = Y + up * r - 0.42 * r * r * 0.62; leaf(1, X + Math.cos(a) * r - Math.sin(a) * side, y - Math.abs(side) * 0.4, Z + Math.sin(a) * r + Math.cos(a) * side, Math.cos(a) * 0.3, 0.9, Math.sin(a) * 0.3, 0.62, [0x5f8a3a, 0x7aa348, 0x4c7431][i % 3], 0.95); } }
      } else if (e.kind === 'shrub') blob(2, e.x, e.y + 0.42 * k, e.z, 0.46 * k, 0.42 * k, 0.46 * k, 70, 0.26, [0x4d6e38, 0x5d8042, 0x3c5a2e]);
      else if (e.kind === 'flowers') { const c = Math.cos(e.yaw), s = Math.sin(e.yaw); for (let i = 0; i < 34 * k; i++) { const a = (Math.random() - 0.5) * 1.2 * k, b = (Math.random() - 0.5) * 0.35, x = e.x + a * c + b * s, z = e.z - a * s + b * c, y = e.y + 0.06 + Math.random() * 0.24; leaf(2, x, y, z, 0, 1, 0, 0.24, [0x4d6e38, 0x5d8042][i % 2], 0.7); if (i % 2) leaf(2, x, y + 0.09, z, 0, 1, 0, 0.12, [0xc83246, 0xd8587c, 0xe8c8d0, 0xb82438][i % 4], 1.3); } }
      else if (e.kind === 'hay') { for (let i = 0; i < 26; i++) { const g = new THREE.SphereGeometry(0.13 + Math.random() * 0.12, 7, 5); g.scale(1, 0.75, 1); add(g, e.x + (Math.random() - 0.5) * 0.8 * k, e.y + 0.08 + Math.random() * 0.16, e.z + (Math.random() - 0.5) * 0.8 * k, [0xc9a24d, 0xb98f3e, 0xd9b566][i % 3]); } }
      else if (e.kind === 'fruit') { const hex = [[0xd8452b, 0xc23a26], [0xe39a2c, 0xd98a20], [0x7da23a, 0x93b148], [0xe8cf4a, 0xd9bc34], [0x6a2c4a, 0x5a2440], [0xd86a2a, 0xc85a22]][e.data![0] % 6], c = Math.cos(e.yaw), s = Math.sin(e.yaw); for (let i = 0; i < 15; i++) { const a = -0.17 + (i % 3) * 0.17, b = -0.29 + Math.floor(i / 3) * 0.145, g = new THREE.SphereGeometry(0.07, 9, 7); add(g, e.x + a * c + b * s, e.y + 0.07 + (i % 2) * 0.02, e.z - a * s + b * c, hex[i % 2]); } }
      else if (e.kind === 'laundry') { const cols = [0xf1ece0, 0xb84a44, 0x5b7f9c, 0xe6d3a8, 0x6d8f6a, 0xf1ece0]; const L = e.s, line = new THREE.CylinderGeometry(0.008, 0.008, L, 4); line.rotateZ(Math.PI / 2); add(line, e.x, e.y, e.z, 0x333333); for (let i = 0; i < 6; i++) { const w = 0.45 + ((i * 7 + e.data![0] * 3) % 4) * 0.08, h = 0.6 + ((i * 5 + e.data![0]) % 3) * 0.16; const g = new THREE.PlaneGeometry(w, h, 5, 4), p = g.attributes.position; for (let q = 0; q < p.count; q++) p.setZ(q, Math.sin(p.getX(q) * 9 + i) * 0.04 * (0.5 - p.getY(q) / h)); g.computeVertexNormals(); const back = g.clone(); back.scale(1, 1, -1); const ix = back.index!.array; for (let q = 0; q < ix.length; q += 3) { const t = ix[q]; ix[q] = ix[q + 1]; ix[q + 1] = t; } back.computeVertexNormals(); const x = e.x - L / 2 + 0.5 + i * (L - 1) / 5; add(g, x, e.y - h / 2, e.z, cols[(i + e.data![0] * 2) % 6]); add(back, x, e.y - h / 2, e.z, cols[(i + e.data![0] * 2) % 6]); } }
      else if (e.kind === 'fountain') { this.spots.push({ ...e }); this.water(e.x, e.y, e.z); }
      else this.spots.push({ ...e });
    }
    sets.forEach((L, i) => {
      if (!L.length) return; const q = new THREE.PlaneGeometry(1, 1), q2 = q.clone(); q2.rotateY(Math.PI / 2); const q3 = q.clone(); q3.rotateX(-Math.PI / 2); const m = new THREE.MeshBasicMaterial({ map: leafTexture(i), alphaTest: 0.45, side: THREE.DoubleSide });
      m.onBeforeCompile = (s) => { s.uniforms.uT = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 wq=instanceMatrix[3].xyz; transformed.x+=sin(uT*1.3+wq.x*1.7+wq.y)*.07; transformed.y+=sin(uT*1.7+wq.z*2.1)*.05;'); };
      const im = new THREE.InstancedMesh(mergeGeometries([q, q2, q3])!, m, L.length), M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion();
      L.forEach((f, k) => { E.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); M.compose(new THREE.Vector3(f.x, f.y, f.z), Q.setFromEuler(E), new THREE.Vector3(f.s, f.s, f.s)); im.setMatrixAt(k, M); im.setColorAt(k, new THREE.Color(f.r, f.g, f.b)); }); im.computeBoundingSphere(); this.group.add(im);
    });
    if (solid.length) this.group.add(new THREE.Mesh(mergeVertices(mergeGeometries(solid)!, 1e-5), new THREE.MeshBasicMaterial({ vertexColors: true })));
  }
  private water(x: number, y: number, z: number): void {
    const jets: THREE.BufferGeometry[] = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, p: THREE.Vector3[] = []; for (let t = 0; t <= 1.001; t += 0.1) p.push(new THREE.Vector3(Math.cos(a) * (1.12 + t * 0.5), 1.42 * (1 - t * t) + 0.03, Math.sin(a) * (1.12 + t * 0.5))); jets.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 10, 0.02, 5)); }
    const m = new THREE.MeshBasicMaterial({ color: 0xbfd4d6, transparent: true, opacity: 0.4, depthWrite: false }); m.onBeforeCompile = (s) => { s.uniforms.uT = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=vec2(position.y,position.x+position.z);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; uniform float uT;').replace('#include <map_fragment>', 'diffuseColor.a*=.55+.45*sin(vQ.x*24.+uT*17.+vQ.y*5.);'); };
    const q = new THREE.Mesh(mergeGeometries(jets)!, m); q.position.set(x, y, z); q.renderOrder = 3; this.group.add(q);
  }
  private sky(map: GameMap): void {
    const L = map.look, sun = L.sun ? new THREE.Vector3(...L.sun.dir).normalize() : new THREE.Vector3(0, -1, 0), kind = { dusk: 0, plain: 1, hall: 2, night: 2, day: 3, sea: 4, above: 5 }[L.sky];
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: this.time, uSun: { value: sun }, uTop: { value: new THREE.Vector3(...L.skyTop) }, uHor: { value: new THREE.Vector3(...L.skyHorizon) }, uSC: { value: new THREE.Vector3(...(L.sun?.color ?? [0, 0, 0])) }, uK: { value: kind } },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uSun,uTop,uHor,uSC; uniform float uT; uniform int uK;
        float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
        void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); vec3 c=mix(uHor,uTop,pow(y,.55)); float s=max(dot(d,uSun),0.);
          if(uK==0){ c+=uSC*(pow(s,6.)*.11+pow(s,60.)*.25)+uSC*smoothstep(.9994,.9998,s)*4.;
            if(d.y>.015){ vec2 p=d.xz/(d.y+.12); float k=fbm(p*1.1+uT*.006), e=smoothstep(.48,.8,k)*smoothstep(.0,.22,d.y); vec3 cl=mix(uHor*.62+vec3(.05,.03,.09), uSC*.24+uHor*.55, smoothstep(.75,.45,k)+pow(s,4.)*.5); c=mix(c,cl,e*.8);
            }
            float a=atan(d.z,d.x); float hill=.045+.05*fbm(vec2(a*2.6,1.))+.012*n(vec2(a*22.,3.)); float land=smoothstep(-.5,.1,d.x+.25);
            if(d.y<hill*land && d.y>-.0) c=mix(vec3(.19,.15,.2),uHor*.7,.38+.2*fbm(vec2(a*9.,d.y*40.)));
            if(d.y<=0.){ vec3 sea=mix(vec3(.1,.17,.24),uHor*.75,exp(d.y*13.)); float w=n(vec2(a*260./(1.-d.y*9.),d.y*900./(1.+-d.y*22.)+uT*.7)); vec2 hz=normalize(d.xz), sz=normalize(uSun.xz); float gl=pow(max(dot(hz,sz),0.),160.); c=sea+uSC*gl*smoothstep(.45,.95,w)*.55; }
          } else if(uK>=3){ c+=uSC*(pow(s,40.)*.05+pow(s,400.)*.3)+uSC*smoothstep(.9995,.9998,s)*4.;
            if(d.y>.03){ vec2 p=d.xz/(d.y+.16); float k=fbm(p*1.25+uT*.008), k2=fbm((p+uSun.xz*.12)*1.25+uT*.008), e=smoothstep(.5,.68,k)*smoothstep(.03,.2,d.y); vec3 cl=uK==5?mix(uHor*.95+uSC*.06,vec3(.42,.38,.56),clamp((k2-.48)*3.2,0.,1.)):mix(vec3(1.05,1.04,1.02),vec3(.6,.68,.8),clamp((k2-.48)*3.2,0.,1.)); c=mix(c,cl,e*.9); }
            if(uK==5){ // the tops of other towers, standing out of the cloud
              float a5=atan(d.z,d.x); for(int l=0;l<3;l++){ float fl=float(l), N=150.-fl*42., u=(a5/6.2832+.5)*N+fl*.37, id=floor(u), f=fract(u), r=h(vec2(id,fl*7.+1.)), r2=h(vec2(id,fl*7.+2.)); if(r<.42+fl*.14) continue; float w=.22+.24*r2, t=(.018+.085*r2*r2)*(1.+fl*.55); float x=abs(f-.5); if(d.y>t*.8) w*=.62; if(d.y<t&&x<w){ vec3 q=mix(uHor*.82,vec3(.24,.24,.4),.3+.2*fl); q*=f<.5?1.12:.88; vec2 g=vec2(f*N*.06*22.,d.y*420.); q+=uSC*.1*step(.84,h(floor(g)+id))*step(.3,fract(g.y)); c=mix(mix(c,uHor,.5),q,smoothstep(0.,.035,d.y)*.9+.1); } } if(d.y<=0.) c=uHor;
            } else {
            float a=atan(d.z,d.x), far=.06+.1*fbm(vec2(a*2.2+4.,2.)), near=uK==4?-1.:.02+.055*fbm(vec2(a*4.3,7.)); if(uK==4) far=max(0.,far*.8-.035); if(d.y<far) c=mix(uHor*.72,vec3(.42,.5,.66),.55+.3*fbm(vec2(a*14.,d.y*50.))); if(d.y<near) c=mix(vec3(.5,.45,.36),uHor*.8,.35+.25*fbm(vec2(a*20.,d.y*70.))); }
          } else if(uK==2){ float k=fbm(d.xz/(y+.15)*1.4+uT*.004); c=mix(c,vec3(.16,.2,.3),smoothstep(.45,.8,k)*.6); }
          gl_FragColor=vec4(c,1.); }` });
    const s = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), m); s.frustumCulled = false; s.renderOrder = -10; this.group.add(s); this.dome = s; this.live = m;
  }
  private dome!: THREE.Mesh; private live!: THREE.ShaderMaterial; private still: THREE.ShaderMaterial | null = null; private shot: THREE.WebGLCubeRenderTarget | null = null;
  /** The sky is costly to work out for every pixel. Below high quality it is painted once onto a cube and simply looked up. */
  stillSky(gl: THREE.WebGLRenderer, on: boolean): void {
    if (on && !this.still) {
      this.shot = new THREE.WebGLCubeRenderTarget(1024, { ...HDR, depthBuffer: false }); const sc = new THREE.Scene(), d = new THREE.Mesh(this.dome.geometry, this.live); d.frustumCulled = false; sc.add(d); new THREE.CubeCamera(0.1, 100, this.shot).update(gl, sc);
      this.still = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSky: { value: this.shot.texture } }, vertexShader: this.live.vertexShader, fragmentShader: 'varying vec3 vD; uniform samplerCube uSky; void main(){ gl_FragColor=vec4(textureCube(uSky,vD).rgb,1.); }' });
    }
    this.dome.material = on ? this.still! : this.live;
  }
  dispose(): void { this.live.dispose(); this.still?.dispose(); this.shot?.dispose(); }
  update(dt: number, fx: Fx): void {
    this.time.value += dt;
    for (const s of this.spots) {
      if (s.kind === 'embers') { this.ember += dt * 26 * fx.scale; while (this.ember > 1) { this.ember--; const b = this.map.bounds; if (Math.random() < 0.5) { const a = Math.random() * 6.28; fx.ember(s.x + Math.cos(a) * 2.7, s.y + 1 + Math.random() * 3, s.z + Math.sin(a) * 2.7); } else fx.ember(b[0] + Math.random() * (b[2] - b[0]), 0.4 + Math.random() * 6, b[1] + Math.random() * (b[3] - b[1])); } }
      else if (s.kind === 'sparks') { if (Math.random() < dt * 0.7) { const a = Math.random() * 6.28; fx.sparks(s.x + Math.cos(a) * 2, s.y, s.z + Math.sin(a) * 2, Math.cos(a) * 0.6, 0.6, Math.sin(a) * 0.6, 26, 5, 1, 0.55, 0.15); } }
      else if (s.kind === 'fountain') { this.drip += dt * 34 * fx.scale; while (this.drip > 1) { this.drip--; const a = Math.random() * 6.28; fx.drip(s.x + Math.cos(a) * 1.6, s.y + 0.08, s.z + Math.sin(a) * 1.6, Math.cos(a) * 0.4, 0.7 + Math.random(), Math.sin(a) * 0.4, s.y); } }
    }
  }
}
