/**
 * Offline light baker. Traces sun, lamps, sky and bounced light for every surface and writes
 * public/baked/<map>.png (light texture) and <map>.bin (light probes for moving things).
 * Usage: node tools/bake.ts <map> [quality 0.25..2]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { deflateSync, crc32 } from 'node:zlib';
import { MATS, albedo } from '../src/render/mats.ts';
import { LM_RANGE, PROBE, layout, sample, toPatches, type Patch } from '../src/render/patches.ts';
import { Geom, LIGHT, RAMP, CYL } from '../src/sim/geom.ts';
import { MAPS } from '../src/sim/maps/index.ts';
import type { V3 } from '../src/sim/maps/types.ts';
import { Rng } from '../src/sim/rng.ts';

const VOX = 0.5;
interface Shared { id: string; q: number; lm: SharedArrayBuffer; ok: SharedArrayBuffer; vox: SharedArrayBuffer; probes: SharedArrayBuffer; W: number; H: number; }

function setup(id: string) {
  const def = MAPS[id](), b = def.bounds, geom = new Geom(def.solids, b[0], b[1], b[2], b[3]), ps = toPatches(def), size = layout(ps, def.look.density);
  const gx = Math.ceil((b[2] - b[0]) / VOX) + 2, gz = Math.ceil((b[3] - b[1]) / VOX) + 2, gy = Math.ceil((def.top + 1) / VOX) + 2;
  const px = Math.ceil((b[2] - b[0]) / PROBE.step) + 1, pz = Math.ceil((b[3] - b[1]) / PROBE.step) + 1;
  return { def, geom, ps, size, gx, gy, gz, px, pz };
}
type Ctx = ReturnType<typeof setup>;
const axis = (x: number, y: number, z: number) => { const a = Math.abs(x), b = Math.abs(y), c = Math.abs(z); return b >= a && b >= c ? (y > 0 ? 2 : 3) : a >= c ? (x > 0 ? 0 : 1) : z > 0 ? 4 : 5; };
function voxel(c: Ctx, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  const i = Math.floor((x + nx * 0.12 - c.def.bounds[0]) / VOX) + 1, k = Math.floor((z + nz * 0.12 - c.def.bounds[1]) / VOX) + 1, j = Math.floor((y + ny * 0.12) / VOX) + 1;
  if (i < 0 || j < 0 || k < 0 || i >= c.gx || j >= c.gy || k >= c.gz) return -1;
  return ((j * c.gz + k) * c.gx + i) * 6 + axis(nx, ny, nz);
}
function inside(g: Geom, x: number, y: number, z: number): boolean {
  let hit = false;
  g.near(x, z, 0.01, (s) => {
    if (hit || !(s.blocks & LIGHT) || y < s.y0 + 0.004 || y > s.y1 - 0.004) return;
    const dx = x - s.cx, dz = z - s.cz;
    if (s.kind === CYL) { hit = Math.hypot(dx, dz) < s.hx - 0.004; return; }
    const lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos;
    if (Math.abs(lx) > s.hx - 0.004 || Math.abs(lz) > s.hz - 0.004) return;
    if (s.kind === RAMP && y > Geom.topAt(s, x, z) - 0.004) return;
    hit = true;
  });
  return hit;
}
function sky(c: Ctx, dx: number, dy: number, dz: number, out: V3): void {
  const L = c.def.look;
  if (dy < 0) { out[0] = L.ground[0]; out[1] = L.ground[1]; out[2] = L.ground[2]; return; }
  const t = Math.pow(dy, 0.55); let g = 0;
  if (L.sun) { const d = L.sun.dir, l = Math.hypot(...d), k = Math.max(0, (dx * d[0] + dy * d[1] + dz * d[2]) / l); g = Math.pow(k, 6) * 0.5; }
  for (let i = 0; i < 3; i++) out[i] = L.skyHorizon[i] + (L.skyTop[i] - L.skyHorizon[i]) * t + (L.sun ? L.sun.color[i] * 0.22 * g : 0);
}
function direct(c: Ctx, p: V3, n: V3, r: Rng, rays: number, out: V3): void {
  const g = c.geom, L = c.def.look;
  if (L.sun) {
    const d = L.sun.dir, l = Math.hypot(...d), dx = d[0] / l, dy = d[1] / l, dz = d[2] / l, co = dx * n[0] + dy * n[1] + dz * n[2];
    if (co > 0) {
      // a few rays first; many more only where they disagree, which is the soft edge of a shadow
      let v = 0, m = Math.max(4, rays);
      for (let i = 0; i < m; i++) { if (i === m - 1 && m < rays * 8 && v > 0 && v < m - 1) m = rays * 8; const jx = dx + r.gauss() * L.sun.soft, jy = dy + r.gauss() * L.sun.soft, jz = dz + r.gauss() * L.sun.soft, q = Math.hypot(jx, jy, jz); if (!g.ray(p[0], p[1], p[2], jx / q, jy / q, jz / q, 90, LIGHT)) v++; }
      const k = (co * v) / m; for (let i = 0; i < 3; i++) out[i] += L.sun.color[i] * k / Math.PI;
    }
  }
  for (const a of c.def.lamps) {
    const bx = a.x - p[0], by = a.y - p[1], bz = a.z - p[2], d2 = bx * bx + by * by + bz * bz;
    if (a.power / d2 < 0.012 || bx * n[0] + by * n[1] + bz * n[2] <= 0) continue;
    let v = 0, clear = 0, m = Math.max(4, rays);
    for (let i = 0; i < m; i++) {
      if (i === m - 1 && m < rays * 8 && clear > 0 && clear < m - 1) m = rays * 8;
      const jx = bx + r.gauss() * a.size, jy = by + r.gauss() * a.size * 0.5, jz = bz + r.gauss() * a.size, d = Math.hypot(jx, jy, jz), ux = jx / d, uy = jy / d, uz = jz / d;
      const co = ux * n[0] + uy * n[1] + uz * n[2]; if (co <= 0) continue;
      let k = 1; if (a.dir) { const q = -(ux * a.dir[0] + uy * a.dir[1] + uz * a.dir[2]); k = Math.min(1, Math.max(0, (q - Math.cos(a.cone! * 1.15)) / (Math.cos(a.cone! * 0.6) - Math.cos(a.cone! * 1.15)))); if (k <= 0) continue; }
      if (!g.ray(p[0], p[1], p[2], ux, uy, uz, d - 0.05, LIGHT)) { v += (co * k) / (d2 + 0.2); clear++; }
    }
    const k = (a.power * v) / m / Math.PI; for (let i = 0; i < 3; i++) out[i] += a.color[i] * k;
  }
}
/** Light arriving from all directions over the hemisphere (or sphere side) around n, read from the bounce cache. */
function gather(c: Ctx, vox: Float32Array, p: V3, n: V3, r: Rng, rays: number, out: V3): void {
  const g = c.geom, up: V3 = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let tx = up[1] * n[2] - up[2] * n[1], ty = up[2] * n[0] - up[0] * n[2], tz = up[0] * n[1] - up[1] * n[0]; const l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l;
  const bx = n[1] * tz - n[2] * ty, by = n[2] * tx - n[0] * tz, bz = n[0] * ty - n[1] * tx, m = Math.round(Math.sqrt(rays)), s: V3 = [0, 0, 0]; let R = 0, G = 0, B = 0;
  const top = c.def.top;
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
    const u = (i + r.next()) / m, a = ((j + r.next()) / m) * Math.PI * 2, q = Math.sqrt(u), x = Math.cos(a) * q, y = Math.sin(a) * q, z = Math.sqrt(1 - u);
    const dx = tx * x + bx * y + n[0] * z, dy = ty * x + by * y + n[1] * z, dz = tz * x + bz * y + n[2] * z;
    if (g.ray(p[0], p[1], p[2], dx, dy, dz, 70, LIGHT)) {
      const h = g.hit, k = voxel(c, p[0] + dx * h.t, p[1] + dy * h.t, p[2] + dz * h.t, h.nx, h.ny, h.nz);
      if (k >= 0) { R += vox[k * 3]; G += vox[k * 3 + 1]; B += vox[k * 3 + 2]; }
    } else { sky(c, dx, dy, dz, s); R += s[0]; G += s[1]; B += s[2]; }
  }
  void top; const k = 1 / (m * m); out[0] += R * k; out[1] += G * k; out[2] += B * k;
}

if (!isMainThread) {
  const d = workerData as Shared, c = setup(d.id), lm = new Float32Array(d.lm), ok = new Uint8Array(d.ok), vox = new Float32Array(d.vox), probes = new Float32Array(d.probes);
  parentPort!.on('message', (m: { pass: string; i: number; bounce: number }) => {
    if (m.pass === 'probe') {
      const r = new Rng(m.i + 5), x = c.def.bounds[0] + (m.i % c.px) * PROBE.step, z = c.def.bounds[1] + Math.floor(m.i / c.px) * PROBE.step;
      PROBE.levels.forEach((y, lv) => {
        const o = (lv * c.px * c.pz + m.i) * 18; if (inside(c.geom, x, y, z)) { probes[o] = -1; return; }
        [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach((n, a) => { const e: V3 = [0, 0, 0]; direct(c, [x, y, z], n as V3, r, 2, e); gather(c, vox, [x, y, z], n as V3, r, 100, e); for (let k = 0; k < 3; k++) probes[o + a * 3 + k] = e[k]; });
      });
      parentPort!.postMessage(0); return;
    }
    const p = c.ps[m.i], r = new Rng(m.i * 7919 + m.bounce), pos: V3 = [0, 0, 0], n: V3 = [0, 0, 0];
    for (let j = 0; j < p.th; j++) for (let i = 0; i < p.tw; i++) {
      const o = (p.ty + j) * d.W + p.tx + i, e: V3 = [0, 0, 0];
      if (m.pass !== 'direct' && ok[o] !== 1) continue;
      const ex = Math.min(0.02 / p.w, 0.2), ey = Math.min(0.02 / p.h, 0.2);
      sample(p, Math.min(1 - ex, Math.max(ex, i / (p.tw - 1))), Math.min(1 - ey, Math.max(ey, j / (p.th - 1))), pos, n);
      for (let k = 0; k < 3; k++) pos[k] += n[k] * 0.025;
      if (m.pass === 'direct') {
        if (pos[1] < -0.05 || inside(c.geom, pos[0], pos[1], pos[2])) { ok[o] = 2; continue; }
        ok[o] = 1; direct(c, pos, n, r, d.q < 0.6 ? 2 : 5, e);
        for (let k = 0; k < 3; k++) lm[o * 6 + k] = e[k];
      } else { gather(c, vox, pos, n, r, m.pass === 'final' ? 100 * d.q : 16, e); for (let k = 0; k < 3; k++) lm[o * 6 + 3 + k] = e[k]; }
    }
    parentPort!.postMessage(0);
  });
} else {
  const id = process.argv[2] ?? 'steelworks', q = Number(process.argv[3] ?? 1), t0 = performance.now(), c = setup(id), { w: W, h: H } = c.size;
  const S: Shared = { id, q, W, H, lm: new SharedArrayBuffer(W * H * 24), ok: new SharedArrayBuffer(W * H), vox: new SharedArrayBuffer(c.gx * c.gy * c.gz * 6 * 12), probes: new SharedArrayBuffer(c.px * c.pz * PROBE.levels.length * 72) };
  const lm = new Float32Array(S.lm), ok = new Uint8Array(S.ok), vox = new Float32Array(S.vox), probes = new Float32Array(S.probes);
  let texels = 0; for (const p of c.ps) texels += p.tw * p.th;
  console.log(`${id}: ${c.ps.length} patches, ${texels} texels in ${W}x${H}, ${c.def.lamps.length} lamps`);
  const ws = Array.from({ length: Number(process.env.WORKERS ?? 1) }, () => new Worker(fileURLToPath(import.meta.url), { workerData: S }));
  const order = c.ps.map((_, i) => i).sort((a, b) => c.ps[b].tw * c.ps[b].th - c.ps[a].tw * c.ps[a].th);
  const run = (pass: string, list: number[], bounce = 0) => new Promise<void>((done, fail) => {
    let next = 0, busy = 0; const give = (k: Worker) => { if (next < list.length) { busy++; k.postMessage({ pass, i: list[next++], bounce }); } else if (!busy) done(); };
    for (const k of ws) { k.removeAllListeners('message'); k.on('message', () => { busy--; give(k); }); k.on('error', fail); give(k); }
  });
  const cache = () => {
    vox.fill(0); const n = new Float32Array(vox.length / 3), pos: V3 = [0, 0, 0], nor: V3 = [0, 0, 0];
    for (const p of c.ps) {
      const a = albedo(p.mat, p.tint), g = MATS[p.mat].glow ?? [0, 0, 0], gk = p.mat === 'molten' ? 0.35 : p.mat === 'skyglass' ? 1 : 0.1;
      for (let j = 0; j < p.th; j++) for (let i = 0; i < p.tw; i++) {
        const o = (p.ty + j) * W + p.tx + i; if (ok[o] !== 1) continue;
        sample(p, i / (p.tw - 1), j / (p.th - 1), pos, nor); const k = voxel(c, pos[0], pos[1], pos[2], nor[0], nor[1], nor[2]); if (k < 0) continue;
        n[k]++; for (let b = 0; b < 3; b++) vox[k * 3 + b] += (lm[o * 6 + b] + lm[o * 6 + 3 + b]) * a[b] + g[b] * gk;
      }
    }
    for (let k = 0; k < n.length; k++) if (n[k]) for (let b = 0; b < 3; b++) vox[k * 3 + b] /= n[k];
  };
  await run('direct', order); cache(); console.log(`direct ${((performance.now() - t0) / 1000).toFixed(0)}s`);
  await run('bounce', order, 1); cache(); await run('bounce', order, 2); cache(); console.log(`bounces ${((performance.now() - t0) / 1000).toFixed(0)}s`);
  await run('final', order, 3); await run('probe', Array.from({ length: c.px * c.pz }, (_, i) => i)); console.log(`final ${((performance.now() - t0) / 1000).toFixed(0)}s`);
  for (const k of ws) void k.terminate();
  // smooth the gathered part inside each patch, fill covered texels from their neighbours, then encode
  const low = c.def.dark ? [0.05, 0.062, 0.09] : [0.014, 0.014, 0.014]; // never quite black, and a little cold where a map is meant to be dark
  const out = new Uint8Array(W * H * 3);
  for (const p of c.ps) {
    const w = p.tw, h = p.th, buf = new Float32Array(w * h * 3), good = new Uint8Array(w * h), ind = new Float32Array(w * h * 3), at = (i: number, j: number) => (p.ty + j) * W + p.tx + i;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (ok[at(i, j)] !== 1) continue; good[j * w + i] = 1; let s = 0;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const a = i + x, b = j + y; if (a < 0 || b < 0 || a >= w || b >= h || ok[at(a, b)] !== 1) continue; const g = 1 / (1 + x * x + y * y); s += g; for (let k = 0; k < 3; k++) ind[(j * w + i) * 3 + k] += lm[at(a, b) * 6 + 3 + k] * g; }
      for (let k = 0; k < 3; k++) buf[(j * w + i) * 3 + k] = lm[at(i, j) * 6 + k] + ind[(j * w + i) * 3 + k] / s;
    }
    for (let pass = 0; pass < 60; pass++) {
      const add: number[] = [];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (good[j * w + i]) continue; let s = 0; const v = [0, 0, 0]; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + x, b = j + y; if (a < 0 || b < 0 || a >= w || b >= h || !good[b * w + a]) continue; s++; for (let k = 0; k < 3; k++) v[k] += buf[(b * w + a) * 3 + k]; } if (s) { for (let k = 0; k < 3; k++) buf[(j * w + i) * 3 + k] = v[k] / s; add.push(j * w + i); } }
      if (!add.length) break; for (const a of add) good[a] = 1;
    }
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const a = Math.min(i, w - 1), b = Math.min(j, h - 1), o = ((p.ty + j) * W + p.tx + i) * 3; if (p.ty + j >= H || p.tx + i >= W) continue; for (let k = 0; k < 3; k++) { const v = Math.min(1, (buf[(b * w + a) * 3 + k] + low[k]) / LM_RANGE); out[o + k] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); } }
  }
  mkdirSync('public/baked', { recursive: true });
  const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) { const r = y * (W * 3 + 1); raw[r] = 2; for (let x = 0; x < W * 3; x++) raw[r + 1 + x] = (out[y * W * 3 + x] - (y ? out[(y - 1) * W * 3 + x] : 0)) & 255; }
  const chunk = (t: string, d: Buffer) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  writeFileSync(`public/baked/${id}.png`, png);
  // fill probes that sit inside walls from their neighbours
  const P = c.px * c.pz; for (let pass = 0; pass < 6; pass++) for (let lv = 0; lv < PROBE.levels.length; lv++) for (let i = 0; i < P; i++) { const o = (lv * P + i) * 18; if (probes[o] >= 0) continue; const v = new Float32Array(18); let s = 0; for (const d of [1, -1, c.px, -c.px]) { const a = i + d; if (a < 0 || a >= P) continue; const b = (lv * P + a) * 18; if (probes[b] >= 0) { s++; for (let k = 0; k < 18; k++) v[k] += probes[b + k]; } } if (s) for (let k = 0; k < 18; k++) probes[o + k] = v[k] / s; }
  const pb = new Uint8Array(probes.length); for (let i = 0; i < pb.length; i++) pb[i] = Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, probes[i]) / LM_RANGE)));
  writeFileSync(`public/baked/${id}.bin`, pb);
  console.log(`${id} done in ${((performance.now() - t0) / 1000).toFixed(0)}s, light texture ${(png.length / 1e6).toFixed(2)} MB`);
}
