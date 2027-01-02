/** Player settings, kept in localStorage under keys that start with the game's id. */
export interface Settings {
  sens: number; adsSens: number; fov: number; invert: boolean; autoSprint: boolean; toggleAds: boolean; bob: number;
  master: number; effects: number; ambience: number; muted: boolean;
  quality: 'auto' | 'low' | 'medium' | 'high'; fps: number; enemy: 'red' | 'orange' | 'magenta' | 'green'; damage: boolean; radar: boolean; showFps: boolean;
  /** Mouse and keyboard only: fill the screen during a match. */
  full: boolean;
  /** Which version of the defaults these were saved with. */
  v: number;
  keys: Record<string, string>;
  mode: string; map: string; level: number; weapon: string; matched: number; name: string;
  /** The keys have been shown once, at the start of a first match. */
  shown: boolean;
  /** The warm-up was finished or skipped, so the menu opens with every choice. */
  trained: boolean;
  /** Quick matches: named rivals take some of the seats. */
  rivals: boolean;
  /** Touch only: how far a swipe turns, and the gentle help with aiming. */
  touchSens: number; assist: boolean;
}
export const DEFAULT_KEYS: Record<string, string> = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', slide: 'KeyC', sprint: 'KeyF', reload: 'KeyR', melee: 'KeyV', frag: 'KeyG', gear: 'KeyE', swap: 'KeyQ', mute: 'KeyM', scores: 'Tab' };
export const KEY_NAMES: Record<string, string> = { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', jump: 'Jump', slide: 'Crouch / slide', sprint: 'Sprint', reload: 'Reload', melee: 'Knife', frag: 'Grenade', gear: 'Gear', swap: 'Swap weapon', mute: 'Mute', scores: 'Scoreboard' };
const KEY = 'bot-arena-fps:settings';
const base: Settings = { sens: 2, adsSens: 1, fov: 100, invert: false, autoSprint: true, toggleAds: false, bob: 1, master: 0.7, effects: 1, ambience: 0.6, muted: false, quality: 'auto', fps: 72, enemy: 'red', damage: true, radar: true, showFps: false, full: true, v: 2, keys: { ...DEFAULT_KEYS }, mode: 'ffa', map: 'steelworks', level: 2, weapon: 'rifle', matched: 2.5, name: 'You', shown: false, trained: false, rivals: false, touchSens: 1, assist: true };
const ALLOWED: Partial<Record<keyof Settings, unknown[]>> = { quality: ['auto', 'low', 'medium', 'high'], fps: [60, 72, 120, 144], enemy: ['red', 'orange', 'magenta', 'green'], mode: ['ffa', 'tdm', 'koth', 'duel', 'lms', 'ladder', 'practice'], map: ['steelworks', 'oldtown', 'dyeyard', 'highrise', 'longpier', 'deepmine', 'presshall', 'yard', 'range'], level: [0, 1, 2, 3, 4, 5], weapon: ['rifle', 'smg', 'shotgun', 'burst', 'sniper', 'launcher'] };
const RANGE: Partial<Record<keyof Settings, [number, number]>> = { sens: [0.1, 8], adsSens: [0.3, 2], fov: [75, 120], bob: [0, 1], master: [0, 1], effects: [0, 1], ambience: [0, 1], matched: [1, 5], touchSens: [0.3, 3] };
/** Reads the saved settings. Anything missing, of the wrong kind or out of range falls back to the default. */
export function load(): Settings {
  const out: Settings = { ...base, keys: { ...DEFAULT_KEYS } }, o = out as unknown as Record<string, unknown>; let s: Record<string, unknown> = {};
  if (matchMedia('(pointer: coarse)').matches) { out.fov = 85; out.fps = 60; } // enemies would be tiny on a phone at the wide desktop view
  try { s = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { return out; }
  for (const k of Object.keys(base) as (keyof Settings)[]) {
    const v = s[k], r = RANGE[k]; if (k === 'keys' || typeof v !== typeof base[k]) continue;
    if (ALLOWED[k] ? ALLOWED[k].includes(v) : r ? Number.isFinite(v) && (v as number) >= r[0] && (v as number) <= r[1] : true) o[k] = v;
  }
  const keys = s.keys as Record<string, unknown> | undefined; if (keys && typeof keys === 'object') for (const k in DEFAULT_KEYS) if (typeof keys[k] === 'string') out.keys[k] = keys[k];
  // saved before there was a gear key, with E already doing something else
  if (keys && typeof keys.gear !== 'string' && Object.entries(out.keys).some(([k, v]) => k !== 'gear' && v === 'KeyE')) out.keys.gear = ['KeyT', 'KeyX', 'KeyB', 'KeyZ', 'KeyH', 'KeyY'].find((k) => !Object.values(out.keys).includes(k)) ?? 'KeyE';
  // Left Shift was the first default. Five quick taps of it make Windows open its Sticky Keys box over the match.
  if (typeof s.v !== 'number' && out.keys.sprint === 'ShiftLeft' && !Object.values(out.keys).includes('KeyF')) out.keys.sprint = 'KeyF';
  if (Object.keys(s).length && typeof s.trained !== 'boolean') out.trained = true; // was here before there was a warm-up
  out.v = base.v;
  return out;
}
export function save(s: Settings): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: settings last until the tab closes */ } }
