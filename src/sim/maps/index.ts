import { Geom } from '../geom.ts';
import { Nav } from '../nav.ts';
import { dyeYard } from './dyeyard.ts';
import { oldTown } from './oldtown.ts';
import { steelworks } from './steelworks.ts';
import { aimRange, movementYard } from './tests.ts';
import type { GameMap, MapDef } from './types.ts';

export const MAPS: Record<string, () => MapDef> = { steelworks, oldtown: oldTown, dyeyard: dyeYard, yard: movementYard, range: aimRange };
export const MAP_IDS = Object.keys(MAPS);
const cache = new Map<string, GameMap>();

export function loadMap(id: string): GameMap {
  const hit = cache.get(id);
  if (hit) return hit;
  const def = MAPS[id](), b = def.bounds, geom = new Geom(def.solids, b[0], b[1], b[2], b[3]);
  for (const s of def.spawns) { const g = geom.ground(s.x, s.z, s.y + 0.3); if (g > -10) s.y = g; }
  const map: GameMap = { ...def, geom, nav: new Nav(geom, b, def.spawns) };
  cache.set(id, map);
  return map;
}
