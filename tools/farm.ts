/** Runs many headless matches on a few worker threads and returns plain results. */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { constants, setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Brain } from '../src/sim/bot/brain.ts';
import type { ModeId } from '../src/sim/world.ts';
import { match, play, type Who } from './sim.ts';

setPriority(constants.priority.PRIORITY_LOW); // this PC is shared

export interface Job { map: string; mode: ModeId; seed: number; who: Who[]; over?: Record<string, number>; tag?: string; spawns?: boolean; }
export interface Row { level: number; weapon: string; kills: number; deaths: number; shots: number; hits: number; heads: number; damage: number; team: number; jams: number; longest: number; }
export interface Result { tag: string; map: string; seed: number; time: number; winner: number; score: [number, number]; rows: Row[]; spawns?: { spawn: number; life: number; side: number }[]; }

export function runJob(j: Job): Result {
  const w = match(j.map, j.mode, j.seed, j.who, j.over);
  if (j.spawns) w.spawnLog = [];
  play(w);
  return {
    tag: j.tag ?? '', map: j.map, seed: j.seed, time: w.time, winner: w.winner, score: w.score, spawns: w.spawnLog?.map(({ spawn, life, side }) => ({ spawn, life, side })),
    rows: w.ents.map((e) => { const b = w.brains[e.id] as Brain; return { level: e.skill, weapon: e.primary, team: e.team, jams: b.jams, longest: b.longestJam, ...e.stats }; }),
  };
}
export async function farm(jobs: Job[], workers = Number(process.env.WORKERS ?? 1)): Promise<Result[]> {
  const out: Result[] = new Array(jobs.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, () => new Promise<void>((done, fail) => {
    const k = new Worker(fileURLToPath(import.meta.url), { workerData: { farm: true } });
    const give = () => { if (next >= jobs.length) { void k.terminate(); done(); } else { const i = next++; k.postMessage({ i, job: jobs[i] }); } };
    k.on('message', (m: { i: number; r: Result }) => { out[m.i] = m.r; give(); }); k.on('error', fail); give();
  })));
  return out;
}
if (!isMainThread && workerData?.farm) parentPort!.on('message', (m: { i: number; job: Job }) => parentPort!.postMessage({ i: m.i, r: runJob(m.job) }));
/** 95% interval for a share, Wilson method. */
export function wilson(k: number, n: number): [number, number] { const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), r = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - r) / d, (c + r) / d]; }
export const pct = (v: number) => (100 * v).toFixed(0) + '%';
