/** The campaign: ten matches in order, each with something new, and what winning them opens up. No page code here, so tests can play it. */
import { RIVALS, type HabitId } from './sim/bot/habits.ts';
import type { GearId } from './sim/weapons.ts';
import { MODES, type Mode, type ModeId, type World } from './sim/world.ts';

/** Easy, Normal, Hard. Winning gives that many stars. */
export type Grade = 1 | 2 | 3;
export const GRADES: [Grade, string, string][] = [[1, 'Easy', 'Slow, sloppy robots'], [2, 'Normal', 'They aim and take cover'], [3, 'Hard', 'They flank and hunt you']];
export interface Chapter {
  id: string; name: string; map: string; mode: ModeId; over: Partial<Mode>; rivals: HabitId[]; level: [number, number, number];
  /** One line about what is different this time. */ text: string; prize?: GearId; goal: string;
}
export const CHAPTERS: Chapter[] = [
  { id: 'foundry', name: 'Out of the Fire', map: 'steelworks', mode: 'ffa', over: { limit: 10, size: 4, time: 480 }, rivals: ['tusk'], level: [1, 1.8, 3], text: 'Tusk blows a horn before it charges. Step aside.', goal: 'First to 10 kills', prize: 'dash' },
  { id: 'pier', name: 'Long Shot', map: 'longpier', mode: 'tdm', over: { limit: 20, size: 6, time: 480 }, rivals: ['longshot'], level: [1, 2, 3.2], text: 'Two watch towers see the whole pier. Cross behind the moving carts.', goal: 'Your team to 20 kills' },
  { id: 'town', name: 'Pulled In', map: 'oldtown', mode: 'lms', over: { size: 5, time: 420 }, rivals: ['magnet'], level: [1, 2, 3.3], text: 'Four lives each, and no coming back after that. Magnet will come to you.', goal: 'Be the last one standing', prize: 'hook' },
  { id: 'tower', name: 'No Railings', map: 'highrise', mode: 'ffa', over: { limit: 10, size: 4, time: 480 }, rivals: ['bellows'], level: [1, 2.1, 3.4], text: 'Blue pads throw you up a floor. Everything past the edge is a long way down.', goal: 'First to 10 kills', prize: 'cannon' },
  { id: 'vats', name: 'Hold the Yard', map: 'dyeyard', mode: 'koth', over: { limit: 60, size: 6, time: 480 }, rivals: ['tusk', 'magnet'], level: [1.1, 2.2, 3.5], text: 'Stand in the marked zone to score. It moves.', goal: 'Hold the zone for 60 seconds' },
  { id: 'mine', name: 'Lights Out', map: 'deepmine', mode: 'duel', over: { limit: 6, time: 420 }, rivals: ['hush'], level: [1, 2.2, 3.6], text: 'Nobody sees you in the dark until you shoot. Hush hums when it is close.', goal: 'First to 6 kills', prize: 'spring' },
  { id: 'line', name: 'The Line', map: 'presshall', mode: 'ladder', over: { size: 5 }, rivals: ['bellows', 'tusk'], level: [1, 2.3, 3.7], text: 'Every two kills change your gun. Presses drop on a timer, whoever is under them.', goal: 'Get through all seven guns first' },
  { id: 'night', name: 'Nowhere to Hide', map: 'longpier', mode: 'lms', over: { size: 6, time: 480 }, rivals: ['longshot', 'hush'], level: [1, 2.4, 3.8], text: 'One watches from far away. One is right behind you.', goal: 'Be the last one standing' },
  { id: 'storm', name: 'Top Floor', map: 'highrise', mode: 'tdm', over: { limit: 30, size: 8, time: 540 }, rivals: ['magnet', 'bellows', 'longshot'], level: [1.2, 2.5, 4], text: 'Three rivals on one team. Yours has you.', goal: 'Your team to 30 kills' },
  { id: 'foreman', name: 'The Foreman', map: 'presshall', mode: 'duel', over: { limit: 7, time: 600 }, rivals: ['foreman'], level: [1, 2.6, 4.2], text: 'It built all the others. Every life it fights like a different one.', goal: 'First to 7 kills' },
];
export interface Seat { team: number; level: number; habit: HabitId | null; }
/** Losing the same match makes the robots a little gentler next time, and the menu says so. */
export const EASE = 0.3, EASE_MOST = 3;
export function table(c: Chapter, g: Grade, losses = 0): { mode: Mode; seats: Seat[]; extra: number } {
  const base = MODES[c.mode], mode: Mode = { ...base, ...c.over }, lv = Math.max(1, c.level[g - 1] - EASE * Math.min(EASE_MOST, losses)), seats: Seat[] = []; let r = 0;
  for (let i = 1; i < mode.size; i++) { const team = mode.teams ? i % 2 : 10 + i, foe = !mode.teams || team === 1, habit = foe && r < c.rivals.length ? c.rivals[r++] : null; seats.push({ team, level: mode.teams && !foe ? Math.max(lv, 1.6) : lv, habit }); }
  return { mode, seats, extra: mode.lives ? 3 - g : 0 };
}
export const rivalOf = (c: Chapter) => RIVALS[c.rivals[c.rivals.length - 1]];
export const won = (w: World, me: number): boolean => (w.mode.teams ? w.winner === w.ents[me].team : w.winner === me);

/** What is kept between visits. */
export interface Progress { stars: Record<string, number>; losses: Record<string, number>; grade: Grade; gear: GearId | null; seen: boolean; }
const KEY = 'bot-arena-fps:campaign';
export const fresh = (): Progress => ({ stars: {}, losses: {}, grade: 1, gear: null, seen: false });
/** Reads progress. Anything damaged or unknown is dropped, never trusted. */
export function readProgress(text: string | null): Progress {
  const p = fresh(); let o: Record<string, unknown>; try { o = JSON.parse(text ?? '{}') ?? {}; } catch { return p; } if (typeof o !== 'object') return p;
  const num = (v: unknown, k: string, most: number) => { const q = (v as Record<string, unknown> | undefined)?.[k]; return typeof q === 'number' && Number.isInteger(q) && q > 0 ? Math.min(most, q) : 0; };
  for (const c of CHAPTERS) { const s = num(o.stars, c.id, 3), l = num(o.losses, c.id, 99); if (s) p.stars[c.id] = s; if (l) p.losses[c.id] = l; }
  if (o.grade === 1 || o.grade === 2 || o.grade === 3) p.grade = o.grade; p.seen = o.seen === true; if (gears(p).includes(o.gear as GearId)) p.gear = o.gear as GearId; return p;
}
export const loadProgress = (): Progress => { try { return readProgress(localStorage.getItem(KEY)); } catch { return fresh(); } };
export const saveProgress = (p: Progress): void => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private window */ } };
/** The first match not yet won, or the number of matches when all are. */
export const nextUp = (p: Progress): number => { const i = CHAPTERS.findIndex((c) => !p.stars[c.id]); return i < 0 ? CHAPTERS.length : i; };
export const open = (p: Progress, i: number): boolean => i <= nextUp(p);
export const gears = (p: Progress): GearId[] => CHAPTERS.filter((c) => c.prize && p.stars[c.id]).map((c) => c.prize!);
export const starCount = (p: Progress): number => CHAPTERS.reduce((a, c) => a + (p.stars[c.id] ?? 0), 0);
/** Where a piece of gear is won. */
export const from = (g: GearId): number => CHAPTERS.findIndex((c) => c.prize === g) + 1;
/** Records a finished match and says what is new. */
export function record(p: Progress, i: number, g: Grade, win: boolean): { prize: GearId | null; first: boolean; better: boolean } {
  const c = CHAPTERS[i], had = p.stars[c.id] ?? 0; if (!win) { p.losses[c.id] = (p.losses[c.id] ?? 0) + 1; return { prize: null, first: false, better: false }; }
  delete p.losses[c.id]; p.stars[c.id] = Math.max(had, g); const prize = !had && c.prize ? c.prize : null; if (prize) p.gear = prize; return { prize, first: !had, better: g > had };
}
