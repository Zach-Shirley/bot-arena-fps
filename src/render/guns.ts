/** Weapon models, each drawn from side outlines that are extruded and bevelled. Barrel points along -Z, origin at the grip. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WeaponId } from '../sim/weapons.ts';

export interface GunModel { body: THREE.BufferGeometry; mag: THREE.BufferGeometry; slide: THREE.BufferGeometry | null; muzzle: THREE.Vector3; sight: THREE.Vector3; fore: THREE.Vector3; magAt: THREE.Vector3; eject: THREE.Vector3; dot: boolean; }
type RGB = [number, number, number];
const METAL: RGB = [0.075, 0.078, 0.085], DARK: RGB = [0.028, 0.029, 0.032], POLY: RGB = [0.045, 0.047, 0.05], TAN: RGB = [0.3, 0.215, 0.13], RED: RGB = [0.38, 0.035, 0.025], STEEL: RGB = [0.26, 0.27, 0.29], WOOD: RGB = [0.24, 0.11, 0.045], GREEN: RGB = [0.09, 0.12, 0.07], BRASS: RGB = [0.55, 0.36, 0.12];

/** While set, shapes are built with few triangles, for models seen from far off. */
export const coarse = { on: false };
/** Joins parts and shares the corners they have in common, which is much less work for the graphics chip. */
export const weld = (a: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeVertices(mergeGeometries(a)!, 1e-5);
export function paint(g: THREE.BufferGeometry, c: RGB): THREE.BufferGeometry {
  if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
/** Outline as [forward, up] pairs, extruded sideways. */
function plate(pts: [number, number][], w: number, c: RGB, bevel = 0.004, x = 0): THREE.BufferGeometry {
  if (coarse.on) bevel = 0;
  const s = new THREE.Shape(pts.map(([f, y]) => new THREE.Vector2(f, y))), d = Math.max(0.001, w - bevel * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, bevelOffset: -bevel, curveSegments: coarse.on ? 2 : 6 });
  g.translate(0, 0, -d / 2); g.rotateY(Math.PI / 2); g.translate(x, 0, 0); return paint(g, c);
}
function rod(f0: number, f1: number, y: number, r: number, c: RGB, r1 = r, x = 0, seg = 14): THREE.BufferGeometry { const g = new THREE.CylinderGeometry(r1, r, f1 - f0, coarse.on ? 6 : seg); g.rotateX(-Math.PI / 2); g.translate(x, y, -(f0 + f1) / 2); return paint(g, c); }
function ring(f: number, y: number, r: number, t: number, len: number, c: RGB): THREE.BufferGeometry { const s = new THREE.Shape(); s.absarc(0, 0, r + t, 0, Math.PI * 2); const h = new THREE.Path(); h.absarc(0, 0, r, 0, Math.PI * 2, true); s.holes.push(h); const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: !coarse.on, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1, curveSegments: coarse.on ? 4 : 18 }); g.translate(0, y, -f - len / 2); return paint(g, c); }
const grip = (c: RGB, k = 1) => plate([[-0.035, 0.015], [0.022, 0.015], [0.012, -0.045 * k], [-0.012, -0.115 * k], [-0.058, -0.105 * k], [-0.044, -0.04 * k]], 0.034, c, 0.007);
const guard = (f = 0.055, y = 0.0) => [plate([[0.012, y], [0.018, y - 0.045], [f + 0.03, y - 0.045], [f + 0.045, y], [f + 0.038, y], [f + 0.025, y - 0.038], [0.024, y - 0.038], [0.02, y]], 0.012, DARK, 0.002), plate([[0.034, y], [0.04, y - 0.028], [0.046, y - 0.03], [0.043, y]], 0.008, STEEL, 0.001)];
const rail = (f0: number, f1: number, y: number) => { const a: THREE.BufferGeometry[] = [plate([[f0, y], [f1, y], [f1, y + 0.007], [f0, y + 0.007]], 0.022, DARK, 0.001)]; if (!coarse.on) for (let f = f0 + 0.006; f < f1 - 0.006; f += 0.016) a.push(plate([[f, y + 0.006], [f + 0.008, y + 0.006], [f + 0.008, y + 0.012], [f, y + 0.012]], 0.022, DARK, 0.0008)); return a; };
/** Open reflex sight; returns its pieces and leaves the window clear. */
const reflex = (f: number, y: number) => [plate([[f - 0.03, y], [f + 0.03, y], [f + 0.026, y + 0.012], [f - 0.03, y + 0.012]], 0.03, METAL, 0.002), ring(f + 0.012, y + 0.034, 0.0185, 0.0035, 0.016, METAL)];

function make(id: WeaponId): GunModel {
  const V = (x: number, y: number, f: number) => new THREE.Vector3(x, y, -f), j = weld;
  switch (id) {
    case 'rifle': return {
      body: j([grip(POLY), ...guard(), plate([[-0.09, 0.012], [0.02, 0.005], [0.15, 0.005], [0.27, 0.02], [0.27, 0.085], [-0.05, 0.085], [-0.09, 0.07]], 0.044, METAL, 0.005),
        plate([[-0.36, -0.045], [-0.335, -0.05], [-0.2, 0.015], [-0.085, 0.022], [-0.085, 0.068], [-0.34, 0.072], [-0.36, 0.06]], 0.036, POLY, 0.007), plate([[-0.372, -0.05], [-0.352, -0.05], [-0.352, 0.066], [-0.372, 0.066]], 0.038, DARK, 0.004),
        plate([[0.27, 0.018], [0.52, 0.026], [0.53, 0.078], [0.27, 0.084]], 0.048, TAN, 0.009), ...[0.31, 0.36, 0.41, 0.46].map((f) => plate([[f, 0.045], [f + 0.028, 0.045], [f + 0.028, 0.058], [f, 0.058]], 0.0495, DARK, 0.001)),
        rod(0.52, 0.66, 0.052, 0.0095, STEEL), rod(0.62, 0.7, 0.052, 0.0155, DARK), rod(0.665, 0.675, 0.052, 0.017, METAL), ...rail(-0.04, 0.5, 0.085), ...reflex(0.06, 0.096),
        plate([[0.02, 0.05], [0.1, 0.05], [0.1, 0.068], [0.02, 0.068]], 0.0455, DARK, 0.001), plate([[0.1, 0.012], [0.165, 0.012], [0.16, -0.012], [0.105, -0.012]], 0.036, METAL, 0.003)]),
      mag: j([plate([[0.105, 0.0], [0.16, 0.0], [0.17, -0.07], [0.195, -0.15], [0.14, -0.165], [0.115, -0.08]], 0.026, DARK, 0.004), plate([[0.138, -0.16], [0.198, -0.146], [0.2, -0.158], [0.138, -0.174]], 0.03, POLY, 0.003)]), slide: null,
      muzzle: V(0, 0.052, 0.7), sight: V(0, 0.13, 0.06), fore: V(0, 0.01, 0.38), magAt: V(0, -0.02, 0.13), eject: V(0.025, 0.06, 0.06), dot: true };
    case 'smg': return {
      body: j([grip(POLY), ...guard(), plate([[-0.07, 0.01], [0.17, 0.004], [0.23, 0.02], [0.23, 0.078], [-0.055, 0.078], [-0.07, 0.062]], 0.042, METAL, 0.008),
        plate([[-0.24, -0.03], [-0.225, -0.034], [-0.225, 0.06], [-0.24, 0.06]], 0.034, DARK, 0.004), rod(-0.23, -0.06, 0.056, 0.006, STEEL, 0.006, 0.013), rod(-0.23, -0.06, 0.056, 0.006, STEEL, 0.006, -0.013),
        plate([[0.2, 0.012], [0.33, 0.02], [0.335, 0.07], [0.2, 0.076]], 0.046, POLY, 0.011), plate([[0.26, 0.016], [0.3, 0.018], [0.292, -0.065], [0.262, -0.065]], 0.028, POLY, 0.008), rod(0.33, 0.39, 0.046, 0.0085, STEEL), rod(0.36, 0.455, 0.046, 0.019, DARK), ...[0.375, 0.4, 0.425].map((f) => rod(f, f + 0.006, 0.046, 0.0205, METAL)),
        ...rail(-0.04, 0.2, 0.078), ...reflex(0.05, 0.089), plate([[0.03, 0.045], [0.1, 0.045], [0.1, 0.06], [0.03, 0.06]], 0.0435, RED, 0.001)]),
      mag: plate([[0.09, 0.005], [0.13, 0.005], [0.138, -0.2], [0.1, -0.205]], 0.022, DARK, 0.004), slide: null,
      muzzle: V(0, 0.046, 0.46), sight: V(0, 0.123, 0.05), fore: V(0, -0.03, 0.278), magAt: V(0, -0.06, 0.11), eject: V(0.024, 0.055, 0.07), dot: true };
    case 'shotgun': return {
      body: j([plate([[-0.38, -0.085], [-0.36, -0.09], [-0.2, -0.045], [-0.1, -0.05], [-0.05, -0.02], [0.0, 0.0], [0.0, 0.05], [-0.08, 0.052], [-0.2, 0.03], [-0.38, 0.02]], 0.036, WOOD, 0.011), plate([[-0.392, -0.088], [-0.374, -0.088], [-0.374, 0.022], [-0.392, 0.022]], 0.038, DARK, 0.004), ...guard(0.055, 0.004),
        plate([[-0.02, 0.0], [0.2, 0.0], [0.22, 0.02], [0.22, 0.078], [0.0, 0.078], [-0.04, 0.05]], 0.042, METAL, 0.007), rod(0.2, 0.66, 0.06, 0.0135, METAL), rod(0.2, 0.6, 0.026, 0.0125, METAL), rod(0.655, 0.67, 0.06, 0.016, DARK), rod(0.595, 0.62, 0.026, 0.0145, DARK), plate([[0.56, 0.018], [0.585, 0.018], [0.585, 0.07], [0.56, 0.07]], 0.024, DARK, 0.002),
        plate([[0.625, 0.073], [0.655, 0.073], [0.645, 0.107], [0.635, 0.107]], 0.0045, DARK, 0.001), plate([[0.632, 0.1], [0.634, 0.1], [0.634, 0.109], [0.632, 0.109]], 0.006, RED, 0.0005), plate([[0.02, 0.078], [0.05, 0.078], [0.05, 0.088], [0.02, 0.088]], 0.018, DARK, 0.001), plate([[0.05, 0.032], [0.13, 0.032], [0.13, 0.056], [0.05, 0.056]], 0.043, DARK, 0.001), ...[-0.02, 0.01, 0.04].map((f) => rod(f, f + 0.0001, 0, 0.0001, RED))]),
      mag: j([plate([[0.3, 0.0], [0.46, 0.002], [0.46, 0.05], [0.3, 0.05]], 0.044, WOOD, 0.012), ...[0.33, 0.36, 0.39, 0.42].map((f) => plate([[f, 0.004], [f + 0.01, 0.004], [f + 0.01, 0.046], [f, 0.046]], 0.0455, DARK, 0.001))]), slide: null,
      muzzle: V(0, 0.06, 0.68), sight: V(0, 0.113, 0.1), fore: V(0, 0.0, 0.38), magAt: V(0, 0.02, 0.38), eject: V(0.024, 0.045, 0.09), dot: false };
    case 'burst': return {
      body: j([grip(DARK), ...guard(), plate([[-0.3, -0.05], [-0.27, -0.055], [-0.12, -0.03], [-0.05, 0.006], [0.18, 0.006], [0.24, 0.02], [0.24, 0.1], [-0.18, 0.1], [-0.3, 0.075]], 0.048, GREEN, 0.01), plate([[-0.312, -0.052], [-0.294, -0.052], [-0.294, 0.076], [-0.312, 0.076]], 0.044, DARK, 0.004),
        plate([[0.22, 0.02], [0.42, 0.03], [0.42, 0.08], [0.22, 0.098]], 0.044, METAL, 0.01), rod(0.42, 0.6, 0.055, 0.009, STEEL), rod(0.55, 0.64, 0.055, 0.0135, DARK, 0.015), plate([[-0.1, 0.1], [0.2, 0.1], [0.19, 0.116], [-0.09, 0.116]], 0.02, METAL, 0.003),
        ring(0.08, 0.142, 0.0225, 0.003, 0.016, DARK), ring(0.0, 0.142, 0.0235, 0.0025, 0.008, METAL), plate([[-0.01, 0.112], [0.1, 0.112], [0.096, 0.121], [-0.006, 0.121]], 0.022, DARK, 0.002), plate([[0.0, 0.04], [0.12, 0.04], [0.12, 0.066], [0.0, 0.066]], 0.0495, DARK, 0.001), plate([[-0.25, 0.0], [-0.14, 0.02], [-0.14, 0.05], [-0.25, 0.05]], 0.0495, DARK, 0.001)]),
      mag: plate([[-0.18, -0.02], [-0.115, -0.01], [-0.095, -0.12], [-0.16, -0.135]], 0.026, DARK, 0.004), slide: null,
      muzzle: V(0, 0.055, 0.64), sight: V(0, 0.142, 0.05), fore: V(0, 0.012, 0.32), magAt: V(0, -0.07, -0.14), eject: V(0.026, 0.06, -0.05), dot: true };
    case 'sniper': return {
      body: j([plate([[-0.44, -0.075], [-0.41, -0.08], [-0.25, -0.05], [-0.13, -0.075], [-0.07, -0.115], [-0.03, -0.11], [-0.015, -0.03], [0.05, 0.0], [0.42, 0.01], [0.43, 0.042], [-0.1, 0.045], [-0.2, 0.035], [-0.24, 0.05], [-0.41, 0.05], [-0.44, 0.04]], 0.042, TAN, 0.011), plate([[-0.455, -0.078], [-0.434, -0.078], [-0.434, 0.044], [-0.455, 0.044]], 0.044, DARK, 0.004), ...guard(0.06, 0.004), plate([[-0.06, 0.03], [0.26, 0.03], [0.26, 0.075], [-0.06, 0.075]], 0.036, METAL, 0.007),
        rod(0.24, 0.86, 0.055, 0.0135, METAL, 0.0105), rod(0.83, 0.94, 0.055, 0.0185, DARK), ...[0.85, 0.875, 0.9].map((f) => rod(f, f + 0.008, 0.055, 0.0205, METAL)), rod(-0.02, 0.24, 0.123, 0.0165, DARK), rod(0.2, 0.32, 0.123, 0.0165, DARK, 0.027), rod(-0.09, -0.01, 0.123, 0.024, DARK, 0.019), rod(0.319, 0.321, 0.123, 0.025, [0.12, 0.09, 0.3]), rod(0.09, 0.12, 0.123, 0.023, METAL), rod(0.03, 0.045, 0.123, 0.021, METAL), rod(0.17, 0.185, 0.123, 0.021, METAL), plate([[0.03, 0.07], [0.045, 0.07], [0.045, 0.11], [0.03, 0.11]], 0.02, METAL, 0.002), plate([[0.17, 0.07], [0.185, 0.07], [0.185, 0.11], [0.17, 0.11]], 0.02, METAL, 0.002)]),
      mag: plate([[0.1, 0.01], [0.17, 0.01], [0.168, -0.06], [0.105, -0.066]], 0.03, DARK, 0.004), slide: j([rod(-0.05, 0.02, 0.055, 0.011, STEEL, 0.011, 0.018), (() => { const g = new THREE.CylinderGeometry(0.0055, 0.0055, 0.06, 8); g.rotateZ(-1.15); g.translate(0.046, 0.045, 0.03); return paint(g, STEEL); })(), (() => { const g = new THREE.SphereGeometry(0.0125, 10, 8); g.translate(0.074, 0.032, 0.03); return paint(g, DARK); })()]),
      muzzle: V(0, 0.055, 0.95), sight: V(0, 0.123, -0.02), fore: V(0, 0.0, 0.34), magAt: V(0, -0.03, 0.135), eject: V(0.022, 0.06, 0.08), dot: false };
    case 'launcher': return {
      body: j([grip(POLY), ...guard(), plate([[-0.32, -0.05], [-0.29, -0.055], [-0.14, 0.012], [-0.05, 0.015], [-0.05, 0.07], [-0.32, 0.06]], 0.036, POLY, 0.008), plate([[-0.332, -0.052], [-0.314, -0.052], [-0.314, 0.062], [-0.332, 0.062]], 0.04, DARK, 0.004), plate([[-0.06, 0.008], [0.06, 0.004], [0.06, 0.1], [-0.06, 0.09]], 0.05, METAL, 0.007), rod(0.245, 0.47, 0.062, 0.028, METAL, 0.027, 0, 20), rod(0.44, 0.475, 0.062, 0.032, DARK, 0.032, 0, 20), plate([[0.24, 0.0], [0.4, 0.008], [0.4, 0.04], [0.24, 0.035]], 0.044, RED, 0.008), plate([[0.29, 0.005], [0.33, 0.005], [0.322, -0.07], [0.294, -0.07]], 0.03, POLY, 0.008), plate([[-0.04, 0.09], [0.24, 0.115], [0.24, 0.125], [-0.04, 0.105]], 0.014, METAL, 0.002), plate([[0.2, 0.12], [0.215, 0.12], [0.21, 0.15], [0.205, 0.15]], 0.004, BRASS, 0.001), ring(-0.03, 0.143, 0.011, 0.004, 0.006, DARK), rod(0.4749, 0.4755, 0.062, 0.024, [0.004, 0.004, 0.004], 0.024, 0, 20)]),
      mag: j([rod(0.065, 0.24, 0.055, 0.062, DARK, 0.062, 0, 12), ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return rod(0.06, 0.2405, 0.055 + Math.sin(a) * 0.037, 0.0165, i % 2 ? BRASS : RED, 0.0165, Math.cos(a) * 0.037, 10); })]), slide: null,
      muzzle: V(0, 0.062, 0.48), sight: V(0, 0.144, 0.0), fore: V(0, -0.03, 0.31), magAt: V(0, 0.055, 0.15), eject: V(0.03, 0.06, 0.1), dot: false };
    default: return {
      body: j([plate([[-0.03, 0.02], [0.02, 0.02], [0.012, -0.04], [-0.01, -0.105], [-0.058, -0.098], [-0.042, -0.035]], 0.032, POLY, 0.007), ...guard(0.04, 0.012), plate([[-0.045, 0.014], [0.14, 0.014], [0.145, 0.034], [-0.045, 0.034]], 0.03, METAL, 0.004), plate([[0.06, 0.004], [0.135, 0.006], [0.135, 0.016], [0.06, 0.016]], 0.022, DARK, 0.002)]),
      mag: plate([[-0.058, -0.096], [-0.01, -0.104], [-0.008, -0.116], [-0.06, -0.108]], 0.03, DARK, 0.003),
      slide: j([plate([[-0.055, 0.034], [0.15, 0.034], [0.15, 0.062], [0.14, 0.068], [-0.05, 0.068], [-0.06, 0.058]], 0.028, STEEL, 0.004), ...[-0.045, -0.035, -0.025].map((f) => plate([[f, 0.04], [f + 0.004, 0.04], [f + 0.004, 0.062], [f, 0.062]], 0.0292, DARK, 0.0005)), rod(0.148, 0.156, 0.05, 0.0075, DARK), plate([[0.13, 0.067], [0.138, 0.067], [0.136, 0.077], [0.132, 0.077]], 0.004, BRASS, 0.0005), plate([[-0.05, 0.067], [-0.042, 0.067], [-0.042, 0.077], [-0.05, 0.077]], 0.005, DARK, 0.0005, 0.007), plate([[-0.05, 0.067], [-0.042, 0.067], [-0.042, 0.077], [-0.05, 0.077]], 0.005, DARK, 0.0005, -0.007)]),
      muzzle: V(0, 0.05, 0.16), sight: V(0, 0.0785, 0.0), fore: V(-0.012, -0.045, 0.004), magAt: V(0, -0.06, -0.03), eject: V(0.016, 0.06, 0.03), dot: false };
  }
}
const cache = new Map<string, GunModel>();
export function gun(id: WeaponId, far = false): GunModel { const k = id + far; let g = cache.get(k); if (!g) { coarse.on = far; g = make(id); coarse.on = false; cache.set(k, g); } return g; }
export function fragModel(): THREE.BufferGeometry { const s = new THREE.SphereGeometry(0.036, 14, 10); s.scale(1, 1.15, 1); const cap = new THREE.CylinderGeometry(0.014, 0.018, 0.024, 10); cap.translate(0, 0.045, 0); const band = new THREE.TorusGeometry(0.0365, 0.004, 6, 18); band.rotateX(Math.PI / 2); const lever = new THREE.BoxGeometry(0.01, 0.05, 0.006); lever.translate(0.03, 0.035, 0); return mergeGeometries([paint(s, GREEN), paint(cap, STEEL), paint(band, RED), paint(lever, STEEL)])!; }
