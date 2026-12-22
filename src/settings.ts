/** Player settings, kept in localStorage under keys that start with the game's id. */
export interface Settings {
  sens: number; adsSens: number; fov: number; invert: boolean; autoSprint: boolean; toggleAds: boolean; bob: number;
  master: number; effects: number; ambience: number; muted: boolean;
  quality: 'low' | 'medium' | 'high'; fps: number; enemy: 'red' | 'orange' | 'magenta' | 'green'; damage: boolean; radar: boolean; showFps: boolean;
  keys: Record<string, string>;
  mode: string; map: string; level: number; weapon: string; matched: number; name: string;
}
export const DEFAULT_KEYS: Record<string, string> = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', slide: 'KeyC', sprint: 'ShiftLeft', reload: 'KeyR', melee: 'KeyV', frag: 'KeyG', swap: 'KeyQ', mute: 'KeyM', scores: 'Tab' };
export const KEY_NAMES: Record<string, string> = { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', jump: 'Jump', slide: 'Crouch / slide', sprint: 'Sprint (slide if auto sprint is on)', reload: 'Reload', melee: 'Knife', frag: 'Grenade', swap: 'Swap weapon', mute: 'Mute', scores: 'Scoreboard' };
const KEY = 'bot-arena-fps:settings';
const base: Settings = { sens: 2, adsSens: 1, fov: 100, invert: false, autoSprint: true, toggleAds: false, bob: 1, master: 0.7, effects: 1, ambience: 0.6, muted: false, quality: 'high', fps: 72, enemy: 'red', damage: true, radar: true, showFps: false, keys: { ...DEFAULT_KEYS }, mode: 'ffa', map: 'steelworks', level: 2, weapon: 'rifle', matched: 2.5, name: 'You' };
export function load(): Settings { try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { ...base, ...s, keys: { ...DEFAULT_KEYS, ...(s.keys ?? {}) } }; } catch { return { ...base, keys: { ...DEFAULT_KEYS } }; } }
export function save(s: Settings): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: settings last until the tab closes */ } }
