/** Owns the WebGL renderer, the loaded map and everything drawn in it. */
import * as THREE from 'three';
import { chooseHdr, HDR } from './hdr.ts';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GameMap } from '../sim/maps/types.ts';
import type { HabitId } from '../sim/bot/habits.ts';
import type { World } from '../sim/world.ts';
import { Extras } from './extras.ts';
import { Finish } from './finish.ts';
import { Fx } from './fx.ts';
import { fragModel } from './guns.ts';
import { Moving } from './moving.ts';
import { Probes, buildMapView, surface, type MapView } from './mapmesh.ts';
import { Robot } from './robot.ts';
import { ViewModel } from './viewmodel.ts';

type Quality = 'auto' | 'low' | 'medium' | 'high';
export class Stage {
  readonly far = Robot.far;
  gl: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(70, 1, 0.05, 140); vm = new ViewModel(); fx = new Fx();
  private composer: EffectComposer; private bloom: UnrealBloomPass; private finish: Finish; private vmPass: RenderPass; private view: MapView | null = null; private extras: Extras | null = null; private moving: Moving | null = null; probes!: Probes; map: GameMap | null = null; private env: THREE.WebGLRenderTarget | null = null; private blank: THREE.WebGLRenderTarget | null = null;
  robots: Robot[] = []; private nades: THREE.Mesh[] = []; private nadeGeo = fragModel(); private nadeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3, emissive: 0x500a04 }); private zone: THREE.Mesh; private zoneMat: THREE.ShaderMaterial; private pick: THREE.Group[] = [];
  private quality: 'low' | 'medium' | 'high' = 'high'; private auto = 1; private slow = 0; private frames = 0; w = 1; h = 1; time = 0;
  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); this.gl.toneMapping = THREE.ACESFilmicToneMapping; this.gl.info.autoReset = true; chooseHdr(this.gl); this.finish = new Finish();
    this.composer = new EffectComposer(this.gl, new THREE.WebGLRenderTarget(4, 4, { ...HDR, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera)); this.vmPass = new RenderPass(this.vm.scene, this.vm.camera); this.vmPass.clear = false; this.vmPass.clearDepth = true; this.composer.addPass(this.vmPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.4, 0.6, 1.0); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass()); this.scene.add(this.fx.group);
    this.zoneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(1, 1, 1) }, uT: { value: 0 } }, vertexShader: 'varying vec3 vP; varying vec2 vU; void main(){ vU=uv; vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }', fragmentShader: 'varying vec3 vP; varying vec2 vU; uniform vec3 uC; uniform float uT; void main(){ float l=.5+.5*sin((vP.x+vP.z+vP.y)*9.-uT*2.4); float a=pow(max(1.-vU.y,0.),2.2)*(.16+.2*smoothstep(.72,.85,l))+smoothstep(.04,.0,vU.y)*.7; gl_FragColor=vec4(uC*a,a); }' });
    this.zone = new THREE.Mesh(undefined, this.zoneMat); this.zone.visible = false; this.zone.renderOrder = 2; this.scene.add(this.zone);
  }
  /** Name of the graphics chip, for choosing a quality and for the settings page. */
  readonly gpu = (): string => { const c = this.gl.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'), n = String(e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER)); return (/ANGLE \([^,]+, ([^,(]+(?:\((?:R|TM)\)[^,(]*)*)/.exec(n)?.[1] ?? n).replace(/\((R|TM)\)/g, '').replace(/Direct3D.*/, '').trim(); };
  private wanted: Quality = 'auto';
  /** Phones have small, dense screens: light effects, but enough pixels to stay readable. */
  readonly phone = matchMedia('(pointer: coarse)').matches;
  setQuality(want: Quality): void { this.wanted = want; this.apply(want === 'auto' ? (this.phone ? 'low' : /Intel|UHD|Iris|Adreno|Mali|PowerVR|Radeon.*Graphics|Vega|SwiftShader|Basic Render|llvmpipe/i.test(this.gpu()) ? 'medium' : 'high') : want); }
  private apply(q: 'low' | 'medium' | 'high'): void { surface.level = { low: 0, medium: 1, high: 2 }[q]; this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m?.userData?.surface) m.needsUpdate = true; }); this.quality = q; this.auto = 1; this.view?.sharp(q === 'high' ? 8 : 2, q === 'high' ? 8 : 1); this.fx.scale = q === 'low' ? 0.5 : 1; const s = q === 'high' ? 4 : 0; this.composer.renderTarget1.samples = this.composer.renderTarget2.samples = s; this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); this.resize(); this.extras?.stillSky(this.gl, q !== 'high'); }
  resize(): void {
    this.w = innerWidth; this.h = innerHeight; const want = this.phone ? Math.min(devicePixelRatio, this.quality === 'high' ? 2 : this.quality === 'low' && this.wanted !== 'auto' ? 1 : 1.5) : this.quality === 'low' ? 0.75 : this.quality === 'medium' ? 1 : Math.min(devicePixelRatio, 1.5), cap = Math.sqrt((this.quality === 'high' ? 3.2e6 : 2.1e6) / (this.w * this.h)), r = Math.min(want, cap) * this.auto;
    this.gl.setPixelRatio(r); this.gl.setSize(this.w, this.h, false); this.composer.setPixelRatio(r); this.composer.setSize(this.w, this.h); this.finish.resize(Math.floor(this.w * r), Math.floor(this.h * r)); this.bloom.setSize(this.w * r * 0.5, this.h * r * 0.5); this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
  }
  /** Drop resolution a little when the graphics card cannot keep up. */
  pace(dt: number): void { this.frames++; if (dt > 1 / 50 && dt < 0.2) this.slow++; if (this.frames > 150) { if (this.slow > 80) { if (this.auto > 0.7) { this.auto *= 0.86; this.resize(); } else if (this.wanted === 'auto' && this.quality !== 'low') this.apply('low'); } this.frames = this.slow = 0; } }

  async load(map: GameMap, step: (f: number) => Promise<void>): Promise<void> {
    if (this.map === map) { this.fx.clear(); return; }
    this.view?.dispose(); if (this.view) this.scene.remove(this.view.group); if (this.moving) { this.scene.remove(this.moving.group); this.moving.dispose(); } if (this.extras) { this.scene.remove(this.extras.group); this.extras.dispose(); this.extras.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); } this.env?.dispose(); this.fx.clear(); for (const p of this.pick) this.scene.remove(p); this.pick = [];
    for (const r of this.robots) r.root.visible = false;
    const [view, probes] = await Promise.all([buildMapView(map, Math.min(8, this.gl.capabilities.getMaxAnisotropy()), step), Probes.load(map)]); this.view = view; this.probes = probes; this.map = map; this.scene.add(view.group); { const hi = this.quality === 'high'; view.sharp(hi ? 8 : 2, hi ? 8 : 1); } this.extras = new Extras(map, probes); this.extras.stillSky(this.gl, this.quality !== 'high'); this.scene.add(this.extras.group); this.moving = new Moving(map, probes); this.scene.add(this.moving.group); if (!this.robots.length) { this.cast(Array.from({ length: 8 }, () => [0xffffff, 0xffffff])); }
    const L = map.look; this.scene.fog = new THREE.FogExp2(L.fog, L.fogDensity); this.gl.toneMappingExposure = L.exposure; this.bloom.strength = L.bloom; this.bloom.threshold = 1.0;
    // a blank stand-in keeps the shaders identical before and after the reflection picture exists, so they compile once and off the main thread
    if (!this.blank) { const c = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), p = new THREE.PMREMGenerator(this.gl); this.blank = p.fromCubemap(c.texture); p.dispose(); c.dispose(); }
    this.scene.environment = this.blank.texture; this.gl.setRenderTarget(this.composer.renderTarget1); await this.gl.compileAsync(this.scene, this.camera); await this.gl.compileAsync(this.vm.scene, this.vm.camera); this.gl.setRenderTarget(null);
    // reflections come from one picture of the finished room
    const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.1, 100, rt); cc.position.set(...(({ steelworks: [-8, 3, 1], highrise: [-9.5, 2, 0], longpier: [-10, 3, 0], deepmine: [0, 1.6, 0], presshall: [-9, 3, 0] } as Record<string, [number, number, number]>)[map.id] ?? [-6, 3, 3])); cc.update(this.gl, this.scene);
    const pm = new THREE.PMREMGenerator(this.gl); this.env = pm.fromCubemap(rt.texture); pm.dispose(); rt.dispose(); this.scene.environment = this.env.texture; this.vm.setEnv(this.env.texture);
    for (const p of map.pickups) { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.7, 3) }), s = new THREE.Shape(); s.moveTo(0, -0.24); s.quadraticCurveTo(0.2, -0.1, 0.2, 0.16); s.quadraticCurveTo(0.08, 0.16, 0, 0.24); s.quadraticCurveTo(-0.08, 0.16, -0.2, 0.16); s.quadraticCurveTo(-0.2, -0.1, 0, -0.24); const e = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }); e.translate(0, 0, -0.025); g.add(new THREE.Mesh(e, m)); const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.8, 1.6), transparent: true, opacity: 0.6, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = -0.83; g.add(ring); g.position.set(p.x, p.y + 0.85, p.z); this.scene.add(g); this.pick.push(g); }
  }
  /** One robot per entity; colours say friend or enemy. */
  cast(colors: [number, number, (HabitId | null)?][]): void { while (this.robots.length < colors.length) { const r = new Robot(0xffffff, 0xffffff); this.robots.push(r); this.scene.add(r.root); } this.robots.forEach((r, i) => { r.root.visible = i < colors.length; if (i < colors.length) { r.setColor(colors[i][0], colors[i][1]); r.setRival(colors[i][2] ?? null); } }); }

  draw(world: World, a: number, dt: number, me: number, hideMe: boolean, zoneColor: number): void {
    this.time += dt; const list: { x: number; y: number; z: number; s: number }[] = [];
    world.ents.forEach((e, i) => { const r = this.robots[i]; if (!r) return; const hide = i === me && hideMe; r.root.visible = !hide; if (!hide) r.update(e, a, dt, world.time, this.probes, world.geom); if (e.alive && !hide) { const g = world.geom.ground(e.x, e.z, e.y + 0.2); list.push({ x: e.lx + (e.x - e.lx) * a, y: g, z: e.lz + (e.z - e.lz) * a, s: 1.25 - Math.min(0.6, (e.y - g) * 0.3) }); } });
    this.fx.shadows(list);
    while (this.nades.length < world.shots.length) { const m = new THREE.Mesh(this.nadeGeo, this.nadeMat); this.nades.push(m); this.scene.add(m); }
    this.nades.forEach((m, i) => { const s = world.shots[i]; m.visible = !!s; if (s) { m.position.set(s.lx + (s.x - s.lx) * a, s.ly + (s.y - s.ly) * a, s.lz + (s.z - s.lz) * a); m.rotation.set(world.time * 9, world.time * 5, 0); m.scale.setScalar(s.kind === 'frag' ? 1.5 : 1.2); } });
    this.pick.forEach((g, i) => { const on = world.pickups[i]?.ready && world.mode.id !== 'practice'; g.visible = !!on; g.children[0].rotation.y = this.time * 1.6; g.children[0].position.y = Math.sin(this.time * 2) * 0.05; });
    if (world.mode.id === 'koth') { const z = world.map.zones[world.zone]; if (this.zone.userData.k !== `${world.map.id}${world.zone}`) { this.zone.userData.k = `${world.map.id}${world.zone}`; this.zone.geometry?.dispose(); const g = new THREE.BufferGeometry(), x = z.hx, y = 1.5, q = z.hz, P: number[] = [], U: number[] = []; for (const [ax, az, bx, bz] of [[-x, -q, x, -q], [x, -q, x, q], [x, q, -x, q], [-x, q, -x, -q]]) { P.push(ax, 0, az, bx, 0, bz, bx, y, bz, ax, 0, az, bx, y, bz, ax, y, az); U.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); this.zone.geometry = g; this.zone.position.set(z.x, z.y + 0.03, z.z); } this.zone.visible = true; this.zoneMat.uniforms.uC.value.set(zoneColor).multiplyScalar(1.6); this.zoneMat.uniforms.uT.value = this.time; } else this.zone.visible = false;
    for (const m of this.view!.anim) { m.emissiveMap!.offset.set(this.time * 0.012, -this.time * 0.02); m.emissiveIntensity = 1 + 0.09 * Math.sin(this.time * 2.3) + 0.05 * Math.sin(this.time * 5.1); }
    this.moving!.update(world, a, dt, (e, out) => { if (e.id === me && hideMe) this.vm.leftHand(this.camera, out); else this.robots[e.id]?.muzzle(out); });
    this.extras!.update(dt, this.fx); this.fx.update(dt, this.gl.domElement.height, this.camera.position); this.fx.lights.forEach((l, i) => { surface.pos.value[i].copy(l.position); surface.col.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); });
  }
  private view3 = new THREE.Frustum(); private pv = new THREE.Matrix4(); private ball = new THREE.Sphere();
  render(showGun: boolean): void {
    this.vmPass.enabled = showGun;
    // robots off screen are skipped, and those a few metres off use a coarser model; zooming in counts as being closer
    const c = this.camera; c.updateMatrixWorld(); this.view3.setFromProjectionMatrix(this.pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); const zoom = Math.tan((c.fov * Math.PI) / 360) / 0.7, off: Robot[] = [];
    for (const r of this.robots) if (r.root.visible) { const s = r.reach(this.ball); if (!this.view3.intersectsSphere(s)) { r.root.visible = false; off.push(r); } else r.detail(s.center.distanceTo(c.position) * zoom > (this.quality === 'high' ? 11 : 7)); }
    if (this.quality === 'high') this.composer.render();
    else { const gl = this.gl, rt = this.composer.renderTarget1; gl.setRenderTarget(rt); gl.clear(); gl.render(this.scene, c); if (showGun) { gl.autoClear = false; gl.clearDepth(); gl.render(this.vm.scene, this.vm.camera); gl.autoClear = true; } this.finish.draw(gl, rt.texture, this.quality === 'low' ? 0 : this.bloom.strength, this.quality === 'medium'); }
    for (const r of off) r.root.visible = true;
  }
}
