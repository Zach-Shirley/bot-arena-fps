/** Scripted stand-ins for people of different ability. Assumptions, not measurements: see player.ts. */
import type { Skill } from '../src/sim/bot/skill.ts';
const base: Skill = { react: 0.42, lag: 0.21, lead: 0.55, wobble: 2.0, track: 0.055, flick: 0.18, settle: 0.4, grip: 8, turn: 420, recoil: 0.45, head: 0.12, trigger: 1.5, burst: 0.3, click: 0.22, fov: 100, hear: 0.7, hearErr: 0.2, memory: 6, strafe: 0.55, agile: 0.25, sprint: 1, cover: 0.3, flank: 0.2, search: 0.4, preaim: 0.4, frag: 0.2, team: 0.3, items: 0.3, think: 0.3 };
export const PEOPLE: Record<string, Skill> = {
  newcomer: { ...base, react: 0.62, lag: 0.26, wobble: 3.1, track: 0.08, flick: 0.25, settle: 0.55, grip: 5.5, turn: 260, recoil: 0.15, head: 0.02, trigger: 2.1, strafe: 0.2, agile: 0.05, cover: 0.05, preaim: 0.1, memory: 3, think: 0.45 },
  moderate: base,
  strong: { ...base, react: 0.29, lag: 0.155, lead: 0.78, wobble: 1.05, track: 0.03, flick: 0.1, settle: 0.24, grip: 13, turn: 700, recoil: 0.75, head: 0.32, trigger: 1.1, burst: 0.8, click: 0.17, hear: 0.95, hearErr: 0.12, memory: 12, strafe: 0.85, agile: 0.55, cover: 0.55, flank: 0.4, search: 0.7, preaim: 0.75, frag: 0.5, items: 0.6, think: 0.2 },
  // a very good competitive player: quicker and steadier than 'strong', but still slower to react than level 5
  expert: { ...base, react: 0.235, lag: 0.13, lead: 0.9, wobble: 0.7, track: 0.02, flick: 0.065, settle: 0.17, grip: 17, turn: 900, recoil: 0.9, head: 0.5, trigger: 0.95, burst: 0.92, click: 0.14, hear: 1, hearErr: 0.08, memory: 16, strafe: 0.95, agile: 0.75, cover: 0.75, flank: 0.6, search: 0.9, preaim: 0.92, frag: 0.7, items: 0.8, think: 0.15 },
};
// people halfway between two of the above, so the levels are not tuned to a few exact scripts
const mix = (a: Skill, b: Skill, f = 0.5): Skill => Object.fromEntries(Object.keys(a).map((k) => [k, a[k as keyof Skill] * (1 - f) + b[k as keyof Skill] * f])) as unknown as Skill;
PEOPLE.casual = mix(PEOPLE.newcomer, PEOPLE.moderate); PEOPLE.good = mix(PEOPLE.moderate, PEOPLE.strong);
