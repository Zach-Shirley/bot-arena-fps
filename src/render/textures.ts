/** Turns generated pixels into textures. Several workers share the job so the first load is quick. */
import * as THREE from 'three';
import { paint, type Pixels } from './paint.ts';

export interface TexSet { map: THREE.Texture; normal: THREE.Texture | null; rough: THREE.Texture; glow: THREE.Texture | null; }
const done = new Map<string, TexSet>();
function finish(mat: string, p: Pixels, aniso: number): void {
  const mk = (d: Uint8ClampedArray, srgb: boolean) => { const c = document.createElement('canvas'); c.width = c.height = p.n; c.getContext('2d')!.putImageData(new ImageData(d as Uint8ClampedArray<ArrayBuffer>, p.n, p.n), 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  done.set(mat, { map: mk(p.col, true), normal: p.normal ? mk(p.normal, false) : null, rough: mk(p.orm, false), glow: p.glow ? mk(p.glow, true) : null });
}
/** Generates every texture in the list that does not exist yet. */
export async function prepare(mats: string[], aniso: number, step: (f: number) => Promise<void>): Promise<void> {
  const todo = mats.filter((m) => !done.has(m)), total = todo.length; if (!total) return;
  const work = async () => {
    let w: Worker | null = null; try { w = new Worker(new URL('./paint-worker.ts', import.meta.url), { type: 'module' }); } catch { /* generate here instead */ }
    for (let m = todo.shift(); m; m = todo.shift()) {
      const name = m, p = w ? await new Promise<Pixels | null>((ok) => { w!.onmessage = (e: MessageEvent<Pixels>) => ok(e.data); w!.onerror = () => ok(null); w!.postMessage(name); }) : null;
      if (!p) { w?.terminate(); w = null; } finish(name, p ?? paint(name), aniso); await step((total - todo.length) / total);
    }
    w?.terminate();
  };
  await Promise.all(Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 2), total) }, work));
}
export const textureFor = (mat: string): TexSet => done.get(mat)!;
