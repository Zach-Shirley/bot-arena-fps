import { Geom, SIGHT } from '../geom.ts';
import { Nav } from '../nav.ts';
import { deepMine } from './deepmine.ts';
import { dyeYard } from './dyeyard.ts';
import { highRise } from './highrise.ts';
import { longPier } from './longpier.ts';
import { oldTown } from './oldtown.ts';
import { pressHall } from './presshall.ts';
import { steelworks } from './steelworks.ts';
import { aimRange, movementYard } from './tests.ts';
import type { GameMap, MapDef, Spawn } from './types.ts';

export const MAPS: Record<string, () => MapDef> = { steelworks, oldtown: oldTown, dyeyard: dyeYard, highrise: highRise, longpier: longPier, deepmine: deepMine, presshall: pressHall, yard: movementYard, range: aimRange };
export const MAP_IDS = Object.keys(MAPS);
const cache = new Map<string, GameMap>();

/** Nobody should start nose to a wall: a cramped view turns to the most open direction, the smaller turn winning when two are close. */
function faceOpen(geom: Geom, s: Spawn): number {
  const view = (yaw: number) => { let t = 0; for (const k of [-0.5, -0.25, 0, 0.25, 0.5]) t += geom.ray(s.x, s.y + 1.65, s.z, -Math.sin(yaw + k), 0, -Math.cos(yaw + k), 20, SIGHT) ? geom.hit.t : 20; return t / 5; };
  if (view(s.yaw) > 8) return s.yaw; let best = s.yaw, bs = view(best);
  for (let i = 1; i < 16; i++) { const turn = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8), v = view(s.yaw + turn) - Math.abs(turn) * 1.2; if (v > bs + 0.01) { bs = v; best = s.yaw + turn; } }
  return best;
}
export function loadMap(id: string): GameMap {
  const hit = cache.get(id);
  if (hit) return hit;
  const def = MAPS[id](), b = def.bounds, geom = new Geom(def.solids, b[0], b[1], b[2], b[3]);
  for (const s of def.spawns) { const g = geom.ground(s.x, s.z, s.y + 0.3); if (g > -10) s.y = g; s.yaw = faceOpen(geom, s); }
  // routes are planned as if moving things were out of the way; bots deal with them when they get there
  const held = def.movers.map((m) => { const s = def.solids[m.solid], b = s.blocks; s.blocks = 0; return [s, b] as const; });
  const map: GameMap = { ...def, geom, nav: new Nav(geom, b, def.spawns, def.pads, def.dark ? def.lamps : null, def.pit > -30) };
  for (const [s, b] of held) s.blocks = b;
  cache.set(id, map);
  return map;
}
