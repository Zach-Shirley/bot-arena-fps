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
  react:            [0.68, 0.48, 0.375, 0.265, 0.205],
  lag:              [0.27, 0.22, 0.187, 0.145, 0.12],
  lead:             [0.35, 0.55, 0.7, 0.82, 0.92],
  wobble:           [3.4, 2.2, 1.6, 0.88, 0.58],
  track:            [0.085, 0.06, 0.045, 0.026, 0.017],
  flick:            [0.26, 0.19, 0.13, 0.09, 0.06],
  settle:           [0.6, 0.42, 0.3, 0.21, 0.15],
  grip:             [5, 7.5, 9.8, 14, 18],
  turn:             [200, 300, 440, 640, 860],
  recoil:           [0.1, 0.35, 0.6, 0.8, 0.93],
  head:             [0, 0.06, 0.18, 0.36, 0.52],
  trigger:          [2.4, 1.7, 1.25, 1.0, 0.9],
  burst:            [0, 0.2, 0.6, 0.9, 1],
  click:            [0.34, 0.27, 0.21, 0.17, 0.145],
  fov:              [84, 94, 102, 110, 116],
  hear:             [0.35, 0.6, 0.85, 1, 1],
  hearErr:          [0.32, 0.24, 0.16, 0.1, 0.07],
  memory:           [1.5, 4, 8, 13, 18],
  strafe:           [0.12, 0.4, 0.68, 0.88, 1],
  agile:            [0, 0.06, 0.2, 0.45, 0.7],
  sprint:           [0.45, 0.8, 1, 1, 1],
  cover:            [0, 0.2, 0.55, 0.85, 1],
  flank:            [0, 0.08, 0.35, 0.65, 0.85],
  search:           [0, 0, 0.5, 0.9, 1],
  preaim:           [0, 0.25, 0.6, 0.9, 1],
  frag:             [0, 0.15, 0.4, 0.7, 0.9],
  team:             [0, 0.25, 0.6, 0.9, 1],
  items:            [0.05, 0.2, 0.45, 0.75, 0.95],
  think:            [0.5, 0.34, 0.24, 0.18, 0.14],
};
export const LEVEL_NAMES = ['Beginner', 'Casual', 'Solid', 'Sharp', 'Ruthless'];

/** Skill at any level from 1 to 5, including between levels. */
export function skillAt(level: number, table: SkillTable = LEVELS): Skill {
  const l = clamp(level, 1, 5) - 1, i = Math.min(3, Math.floor(l)), f = l - i, out = {} as Skill;
  for (const k of Object.keys(table) as (keyof Skill)[]) out[k] = table[k][i] + (table[k][i + 1] - table[k][i]) * f;
  return out;
}
