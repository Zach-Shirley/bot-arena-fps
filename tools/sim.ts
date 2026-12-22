/** Shared helpers for headless matches. */
import { Brain, pickWeapon } from '../src/sim/bot/brain.ts';
import type { Skill } from '../src/sim/bot/skill.ts';
import { loadMap } from '../src/sim/maps/index.ts';
import { Rng } from '../src/sim/rng.ts';
import type { WeaponId } from '../src/sim/weapons.ts';
import { MODES, TICK, World, type ModeId } from '../src/sim/world.ts';

export interface Who { level: number | Skill; team?: number; weapon?: WeaponId; }
export function match(map: string, mode: ModeId, seed: number, who: Who[], over: Partial<(typeof MODES)['ffa']> = {}): World {
  const w = new World(loadMap(map), { ...MODES[mode], ...over }, seed), r = new Rng(seed ^ 0x5bd1e995);
  who.forEach((p, i) => {
    const wp = p.weapon ?? pickWeapon(r);
    w.add(`b${i}`, MODES[mode].teams ? p.team! : i + 10, new Brain(p.level, seed * 31 + i * 977 + 7, { weapon: p.weapon }), typeof p.level === 'number' ? p.level : 0, wp);
  });
  w.start(); return w;
}
export function play(w: World, each?: (w: World) => void): World { const cap = (w.mode.time + 5) * TICK; for (let i = 0; i < cap && !w.over; i++) { w.update(); each?.(w); } return w; }
