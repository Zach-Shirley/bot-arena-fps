/**
 * Named rivals. Each plays by the same rules as every other bot, with one strong habit on top:
 * something you can see or hear coming, and a way to answer it.
 */
import type { GearId, WeaponId } from '../weapons.ts';
import type { Skill } from './skill.ts';

export type HabitId = 'tusk' | 'longshot' | 'magnet' | 'bellows' | 'hush' | 'foreman';
export interface Rival {
  id: HabitId; name: string; weapon: WeaponId; gear: GearId | null; color: number; eye: number;
  /** What it does, and what to do about it. */
  habit: string; answer: string; line: string;
}
export const RIVALS: Record<HabitId, Rival> = {
  tusk: { id: 'tusk', name: 'Tusk', weapon: 'shotgun', gear: 'dash', color: 0xd8741a, eye: 0xfff0a0, habit: 'Sounds a horn, then charges in a straight line', answer: 'Step aside when you hear the horn, then shoot', line: 'Out of the way!' },
  longshot: { id: 'longshot', name: 'Longshot', weapon: 'sniper', gear: null, color: 0x8a4fd0, eye: 0xff5050, habit: 'Aims with a red laser. Moves after two shots', answer: 'When the laser finds you, get behind something. Then get close', line: 'Hold still.' },
  magnet: { id: 'magnet', name: 'Magnet', weapon: 'smg', gear: 'hook', color: 0x2f9e5b, eye: 0xa0ffc0, habit: 'Hooks you and flies straight in', answer: 'Keep shooting: it can\'t dodge on the line', line: 'Come here.' },
  bellows: { id: 'bellows', name: 'Bellows', weapon: 'rifle', gear: 'cannon', color: 0xd8c22a, eye: 0xffffff, habit: 'Blasts itself into the air and shoots from above', answer: 'Aim where it will land', line: 'Look up.' },
  hush: { id: 'hush', name: 'Hush', weapon: 'smg', gear: null, color: 0x3a3f58, eye: 0x6070ff, habit: 'Creeps up behind you with a knife. It hums when it\'s near', answer: 'Hear humming? Turn round', line: '...' },
  foreman: { id: 'foreman', name: 'The Foreman', weapon: 'shotgun', gear: 'dash', color: 0xe8e2d8, eye: 0xff2a10, habit: 'Copies a different rival every life', answer: 'See who it is being, and answer that', line: 'I built all of them.' },
};
export const COPIES: HabitId[] = ['tusk', 'magnet', 'bellows', 'longshot', 'hush'];

/** What a habit does to the ordinary skills. Aim and reactions stay with the level. */
export function bend(s: Skill, h: HabitId): Skill {
  const o = { ...s };
  if (h === 'tusk') { o.cover = 0; o.flank = 0; o.sprint = 1; o.strafe *= 0.5; }
  else if (h === 'longshot') { o.agile = 0; o.strafe *= 0.3; o.frag = 0; o.hear = Math.max(o.hear, 0.6); }
  else if (h === 'magnet') { o.cover *= 0.4; o.sprint = 1; }
  else if (h === 'bellows') { o.cover *= 0.5; o.sprint = 1; }
  else if (h === 'hush') { o.flank = 1; o.agile = 0; o.frag = 0; o.search = Math.max(o.search, 0.7); o.memory = Math.max(o.memory, 7); o.hear = Math.max(o.hear, 0.8); o.click = Math.min(o.click, 0.3); }
  return o;
}
