/** Builds the drawable map: one mesh per surface material, lit by the baked light texture. */
import * as THREE from 'three';
import type { GameMap, V3 } from '../sim/maps/types.ts';
import { MATS, hexLin } from './mats.ts';
import { LM_RANGE, PROBE, layout, sample, toPatches, type Patch } from './patches.ts';
import { prepare, textureFor } from './textures.ts';

export interface Buf { pos: number[]; nor: number[]; uv: number[]; lm: number[]; col: number[]; edge: number[]; idx: number[]; }
export const newBuf = (): Buf => ({ pos: [], nor: [], uv: [], lm: [], col: [], edge: [], idx: [] });
export function emit(b: Buf, p: Patch, W: number, H: number, flip: boolean): void {
  const M = MATS[p.mat], t = M.tint && p.tint !== undefined ? hexLin(p.tint) : M.tint ? M.c.map((v) => v / 0.85) : [1, 1, 1], size = M.size;
  const L = (s: number, v: number): [number, number] => [(p.tx + 0.5 + s * (p.tw - 1)) / W, (p.ty + 0.5 + v * (p.th - 1)) / H];
  const first = b.pos.length / 3;
  const put = (x: V3, n: V3, u: number, v: number, l: [number, number], e: number[]) => { b.pos.push(x[0], x[1], x[2]); const f = flip ? -1 : 1; b.nor.push(n[0] * f, n[1] * f, n[2] * f); b.uv.push(u, v); b.lm.push(l[0], l[1]); b.col.push(t[0], t[1], t[2]); b.edge.push(...e); };
  const pos: V3 = [0, 0, 0], nor: V3 = [0, 0, 0];
  if (!p.tube) {
    const plain = !p.tris, T = p.tris ?? [0, 0, p.w, 0, p.w, p.h, 0, 0, p.w, p.h, 0, p.h], fit = M.pat === 'container' || M.pat === 'slats' || M.pat === 'screen';
    // line textures up with the world so neighbouring pieces match; containers and shutters fit each face
    const ou = fit ? 0 : p.o[0] * p.u[0] + p.o[1] * p.u[1] + p.o[2] * p.u[2], ov = fit ? 0 : p.o[0] * p.v[0] + p.o[1] * p.v[1] + p.o[2] * p.v[2];
    const su = fit ? Math.max(1, Math.round(p.w / size)) / p.w : 1 / size, sv = fit ? Math.max(1, Math.round(p.h / (M.pat === 'slats' ? 1.5 : size))) / p.h : 1 / size;
    const long = (M.pat === 'planks' && p.w > p.h * 1.1) || (M.pat === 'coil' && false);
    // a plain rectangle is four shared corners; cut shapes list every triangle
    const C = plain ? [0, 0, p.w, 0, p.w, p.h, 0, p.h] : T; if (plain) for (const i of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) b.idx.push(first + i); else for (let i = 0; i < T.length / 2; i += 3) b.idx.push(first + i, first + i + (flip ? 2 : 1), first + i + (flip ? 1 : 2));
    for (let k = 0; k < C.length; k += 2) {
      const a = C[k], c = C[k + 1]; sample(p, a / p.w, c / p.h, pos, nor);
      const u = (a + ou) * su, v = (c + ov) * sv;
      put(pos, nor, long ? v : u, long ? u : v, L(a / p.w, c / p.h), p.edge ? [a, p.w - a, c, p.h - c] : [9, 9, 9, 9]);
    }
    return;
  }
  const n = p.seg, rr = Math.max(p.r0, p.r1), girth = Math.max(1, Math.round((Math.abs(p.a1 - p.a0) * rr) / size)), A: V3 = [0, 0, 0], An: V3 = [0, 0, 0];
  const rings = M.pat === 'coil';
  for (let i = 0; i <= n; i++) {
    if (i < n) { const a = first + i * 2; for (const q of p.inside ? [0, 3, 2, 0, 1, 3] : [0, 2, 3, 0, 3, 1]) b.idx.push(a + q); }
    for (const v of [0, 1]) { const s = i / n; sample(p, s, v, A, An); const gu = s * girth, gv = (v * p.h) / size + p.o[1] / size; put(A, An, gu, rings ? gv : gv, L(s, v), [9, 9, 9, 9]); }
  }
}

/** Shared by every baked surface: how much shader work to do, and muzzle flashes and explosions as cheap diffuse light. */
export const surface = { level: 2, pos: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, col: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] } };
/** Adds muzzle flashes and explosions to a six-way probe, so robots and the held gun catch them too. */
export function flashInto(c: Float32Array, x: number, y: number, z: number): void {
  for (let i = 0; i < 3; i++) { const p = surface.pos.value[i], k = surface.col.value[i]; if (k.x <= 0) continue; const dx = p.x - x, dy = p.y - y, dz = p.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 121) continue; const l = Math.sqrt(d2) || 1, g = (0.32 / (d2 + 0.6)) * (1 - d2 / 121), w = [dx, -dx, dy, -dy, dz, -dz]; for (let a = 0; a < 6; a++) { const f = g * Math.max(0.1, w[a] / l); c[a * 3] += k.x * f; c[a * 3 + 1] += k.y * f; c[a * 3 + 2] += k.z * f; } }
}
export interface MapView { group: THREE.Group; anim: THREE.MeshStandardMaterial[]; dispose(): void; lm: THREE.Texture;
  /** How carefully textures are read at a slant: colour, then relief. */
  sharp(colour: number, relief: number): void; }
export async function buildMapView(map: GameMap, aniso: number, step: (f: number) => Promise<void>): Promise<MapView> {
  const ps = toPatches(map), size = layout(ps, map.look.density), bufs = new Map<string, Buf>();
  for (const p of ps) { let b = bufs.get(p.mat); if (!b) { b = { pos: [], nor: [], uv: [], lm: [], col: [], edge: [], idx: [] }; bufs.set(p.mat, b); } emit(b, p, size.w, size.h, false); if (p.both) emit(b, p, size.w, size.h, true); }
  const lm = await new THREE.TextureLoader().loadAsync(`./baked/${map.id}.png`); lm.colorSpace = THREE.SRGBColorSpace; lm.flipY = false; lm.channel = 1; lm.generateMipmaps = false; lm.minFilter = THREE.LinearFilter;
  if (lm.image.width !== size.w || lm.image.height !== size.h) console.warn(`light texture for ${map.id} is out of date: run the baker`);
  await prepare([...new Set([...bufs.keys(), ...map.movers.flatMap((m) => m.prims.map((p) => p.mat))])], aniso, step); const group = new THREE.Group(), anim: THREE.MeshStandardMaterial[] = [];
  for (const [name, b] of bufs) {
    const g = new THREE.BufferGeometry(), M = MATS[name], t = textureFor(name);
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(b.lm, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(b.edge, 4)); g.setIndex(b.idx);
    const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughnessMap: t.rough, metalnessMap: t.rough, roughness: 1, metalness: 1, vertexColors: true, lightMap: lm, lightMapIntensity: Math.PI * LM_RANGE });
    if (M.glow) { m.emissive.setRGB(...M.glow); m.emissiveMap = t.glow; if (name === 'molten') anim.push(m); }
    if (M.glow && !M.tint) m.vertexColors = false;
    if (name === 'screen') { m.onBeforeCompile = patchSurface; }
    m.onBeforeCompile = patchSurface; m.customProgramCacheKey = () => 'surface' + surface.level; m.userData.surface = true; m.depthFunc = THREE.LessEqualDepth;
    const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.userData.mat = name; group.add(mesh);
  }
  // depth first, so the expensive surface shader runs once per pixel however many walls lie behind each other
  const all: number[] = [], tri: number[] = []; for (const b of bufs.values()) { const at = all.length / 3; for (const v of b.pos) all.push(v); for (const i of b.idx) tri.push(at + i); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(all, 3)); dg.setIndex(tri); const depth = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 2 })); depth.renderOrder = -20; depth.matrixAutoUpdate = false; group.add(depth);
  return { group, anim, lm, sharp(colour, relief) { const cap = Math.min(8, aniso); group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (!m?.userData.surface) return; for (const [t, k] of [[m.map, colour], [m.normalMap, relief], [m.roughnessMap, relief], [m.emissiveMap, colour]] as const) if (t && t.anisotropy !== Math.min(cap, k)) { t.anisotropy = Math.min(cap, k); t.needsUpdate = true; } }); }, dispose() { group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); lm.dispose(); } };
}

/** Shader changes for baked surfaces: worn rounded edges, broad colour variation, and reflections dimmed where the bake is dark. */
function patchSurface(s: THREE.WebGLProgramParametersWithUniforms): void {
  s.uniforms.uFp = surface.pos; s.uniforms.uFc = surface.col; const lite = surface.level < 2;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 edge; varying vec4 vEdge; varying vec3 vWp;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge; vWp = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec4 vEdge; varying vec3 vWp; uniform vec3 uFp[3]; uniform vec3 uFc[3];
    float h3(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    ${lite ? 'float wide = n3(vWp*.8);' : 'float wide = n3(vWp*.55)*.6 + n3(vWp*1.7)*.4;'} diffuseColor.rgb *= .8 + .4*wide;
    float eDist = min(min(vEdge.x,vEdge.y),min(vEdge.z,vEdge.w));
    float wear = (1.-smoothstep(.0,.028,eDist))${lite ? '*.7' : ' * step(.35, n3(vWp*9.))'};
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.5+.035, wear*.65);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    if (eDist < .03) { vec3 dpx=dFdx(vViewPosition), dpy=dFdy(vViewPosition); vec2 a=vec2(dFdx(vEdge.x),dFdy(vEdge.x)), b=vec2(dFdx(vEdge.z),dFdy(vEdge.z)); float det=a.x*b.y-a.y*b.x;
      if (abs(det)>1e-12) { vec3 U=-(dpx*b.y-dpy*b.x)/det, V=-(dpy*a.x-dpx*a.y)/det; float k=.03; vec3 bend=U*(smoothstep(k,0.,vEdge.y)-smoothstep(k,0.,vEdge.x))+V*(smoothstep(k,0.,vEdge.w)-smoothstep(k,0.,vEdge.z)); normal=normalize(normal+bend*.8); } }`)
    .replace('#include <lights_fragment_maps>', surface.level === 0 ? `#ifdef USE_LIGHTMAP
      vec4 lightMapTexel = texture2D( lightMap, vLightMapUv ); irradiance += lightMapTexel.rgb * lightMapIntensity + vec3(.78, .5, .42) * max(0., 1. - dot(lightMapTexel.rgb * lightMapIntensity, vec3(1.2))); /* round shapes inside a hidden collision cylinder are baked unlit */ radiance += lightMapTexel.rgb * lightMapIntensity * .28 + vec3(.13, .1, .09); // shaded bare metal still catches a little of the room
    #endif` : THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', ''))
    .replace('#include <lights_fragment_end>', `#ifdef USE_LIGHTMAP
      ${surface.level === 0 ? '' : 'float lit = dot(lightMapTexel.rgb*lightMapIntensity, vec3(.33)); radiance *= clamp(lit*1.1, .04, 1.6);'}
    #endif
    for (int i=0;i<3;i++) if (uFc[i].x > 0.) { vec3 q = uFp[i]-vWp; float d2 = dot(q,q); if (d2 < 121.) irradiance += uFc[i] * max(.15, dot(normalize(q), inverseTransformDirection(normal, viewMatrix))) / (d2+.15) * (1.-d2/121.); }
    #include <lights_fragment_end>`);
}

/** Reads the baked light probes so moving things match the room they are in. */
export class Probes {
  private d: Uint8Array | null = null; private nx: number; private nz: number; private x0: number; private z0: number;
  out = new Float32Array(18);
  constructor(map: GameMap, d: Uint8Array | null) { this.d = d; const b = map.bounds; this.x0 = b[0]; this.z0 = b[1]; this.nx = Math.ceil((b[2] - b[0]) / PROBE.step) + 1; this.nz = Math.ceil((b[3] - b[1]) / PROBE.step) + 1; }
  static async load(map: GameMap): Promise<Probes> { const r = await fetch(`./baked/${map.id}.bin`); return new Probes(map, r.ok ? new Uint8Array(await r.arrayBuffer()) : null); }
  /** Six directions (+x -x +y -y +z -z) of light at a point, linear RGB. */
  at(x: number, y: number, z: number): Float32Array {
    const o = this.out, d = this.d; if (!d) { o.fill(0.3); return o; }
    const fx = Math.min(this.nx - 1.001, Math.max(0, (x - this.x0) / PROBE.step)), fz = Math.min(this.nz - 1.001, Math.max(0, (z - this.z0) / PROBE.step)), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
    const L = PROBE.levels; let k = 0; while (k < L.length - 2 && y > L[k + 1]) k++; const c = Math.min(1, Math.max(0, (y - L[k]) / (L[k + 1] - L[k])));
    o.fill(0); const P = this.nx * this.nz;
    for (let q = 0; q < 8; q++) { const u = q & 1, v = (q >> 1) & 1, w = q >> 2, g = (u ? a : 1 - a) * (v ? b : 1 - b) * (w ? c : 1 - c); if (g < 0.001) continue; const s = ((k + w) * P + (j + v) * this.nx + i + u) * 18; for (let n = 0; n < 18; n++) { const e = d[s + n] / 255; o[n] += e * e * LM_RANGE * g; } }
    return o;
  }
}
/** Material lit by a six-way probe instead of the scene's lights. */
export function probeMaterial(opts: THREE.MeshStandardMaterialParameters, cube: { value: Float32Array }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial(opts);
  m.onBeforeCompile = (s) => {
    s.uniforms.uCube = cube as THREE.IUniform;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCube[6];\nvec3 cubeLight(vec3 n){ vec3 q=n*n; return q.x*(n.x>0.?uCube[0]:uCube[1])+q.y*(n.y>0.?uCube[2]:uCube[3])+q.z*(n.z>0.?uCube[4]:uCube[5]); }')
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '') + '\n vec3 pl = cubeLight(inverseTransformDirection(geometryNormal, viewMatrix)); irradiance += pl*3.14159; radiance *= clamp(dot(pl,vec3(1.05)), .05, 1.8);');
  };
  m.customProgramCacheKey = () => 'probe';
  return m;
}
