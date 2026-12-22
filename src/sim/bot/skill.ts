import { clamp } from '../rng.ts';

/** Everything that makes one bot better than another. No level gets information it could not see or hear. */
export interface Skill {
  /** Mean seconds from an enemy coming into view to acting on it. */
  react: number;
  /** Seconds between where a target is and where the bot perceives it, partly made up by leading. */
  lag: number; lead: number;
  /** Steady aim wobble in degrees, extra wobble per degree/second of target motion, and error on fast turns. */
  wobble: number; track: number; flick: number; settle: number;
  /** Aim stiffness, top turn speed in degrees a second. */
  grip: number; turn: number;
  /** Share of recoil the bot pulls back. */
  recoil: number;
  /** Chance of going for the head on a given burst. */
  head: number;
  /** How close to the target the sights must be before shooting; above 1 is trigger-happy. */
  trigger: number; burst: number; click: number;
  fov: number; hear: number; hearErr: number; memory: number;
  /** Movement in a fight, slides and jumps. */
  strafe: number; agile: number; sprint: number;
  cover: number; flank: number; search: number; preaim: number; frag: number; team: number; items: number;
  /** Seconds between fresh decisions. */
  think: number;
}
export type SkillTable = { [K in keyof Skill]: [number, number, number, number, number] };

//                 Level:   1      2      3      4      5
export const LEVELS: SkillTable = {
  react:            [0.68, 0.48, 0.402, 0.313, 0.205],
  lag:              [0.27, 0.22, 0.196, 0.163, 0.12],
  lead:             [0.35, 0.55, 0.661, 0.767, 0.92],
  wobble:           [3.4, 2.2, 1.76, 1.2, 0.58],
  track:            [0.085, 0.06, 0.0489, 0.0344, 0.017],
  flick:            [0.26, 0.19, 0.146, 0.108, 0.06],
  settle:           [0.6, 0.42, 0.331, 0.25, 0.15],
  grip:             [5, 7.5, 9.2, 12.2, 18],
  turn:             [200, 300, 404, 552, 860],
  recoil:           [0.1, 0.35, 0.535, 0.712, 0.93],
  head:             [0, 0.06, 0.149, 0.281, 0.52],
  trigger:          [2.4, 1.7, 1.37, 1.11, 0.9],
  burst:            [0, 0.2, 0.496, 0.768, 1],
  click:            [0.34, 0.27, 0.226, 0.188, 0.145],
  fov:              [84, 94, 99.9, 106, 116],
  hear:             [0.35, 0.6, 0.785, 0.934, 1],
  hearErr:          [0.32, 0.24, 0.181, 0.126, 0.07],
  memory:           [1.5, 4, 6.96, 10.8, 18],
  strafe:           [0.12, 0.4, 0.607, 0.792, 1],
  agile:            [0, 0.06, 0.164, 0.34, 0.7],
  sprint:           [0.45, 0.8, 0.948, 1, 1],
  cover:            [0, 0.2, 0.459, 0.718, 1],
  flank:            [0, 0.08, 0.28, 0.518, 0.85],
  search:           [0, 0, 0.37, 0.724, 1],
  preaim:           [0, 0.25, 0.509, 0.768, 1],
  frag:             [0, 0.15, 0.335, 0.568, 0.9],
  team:             [0, 0.25, 0.509, 0.768, 1],
  items:            [0.05, 0.2, 0.385, 0.618, 0.95],
  think:            [0.5, 0.34, 0.266, 0.206, 0.14],
};
export const LEVEL_NAMES = ['Beginner', 'Casual', 'Solid', 'Sharp', 'Ruthless'];

/** Skill at any level from 1 to 5, including between levels. */
export function skillAt(level: number, table: SkillTable = LEVELS): Skill {
  const l = clamp(level, 1, 5) - 1, i = Math.min(3, Math.floor(l)), f = l - i, out = {} as Skill;
  for (const k of Object.keys(table) as (keyof Skill)[]) out[k] = table[k][i] + (table[k][i + 1] - table[k][i]) * f;
  return out;
}
