import type { Geom, Solid } from '../geom.ts';
import type { Nav } from '../nav.ts';

export interface Spawn { x: number; y: number; z: number; yaw: number; side: number; }
export interface Zone { x: number; y: number; z: number; hx: number; hz: number; }
export interface Pickup { x: number; y: number; z: number; every: number; }
export type V3 = [number, number, number];

export interface PrimOpts { yaw?: number; tint?: number; edge?: boolean; lm?: number; skip?: string; uv?: number; }
/** Things that are drawn. The light baker and the renderer both turn these into the same patches. */
export type Prim =
  | ({ k: 'box'; mat: string; x: number; y: number; z: number; sx: number; sy: number; sz: number } & PrimOpts)
  | ({ k: 'wedge'; mat: string; x: number; y: number; z: number; len: number; h: number; w: number; low: number } & PrimOpts)
  /** Tapered tube from point a along direction d. */
  | ({ k: 'tube'; mat: string; a: V3; d: V3; len: number; r0: number; r1: number; seg: number; a0: number; a1: number; caps: number; inside?: boolean } & PrimOpts)
  | ({ k: 'quad'; mat: string; o: V3; u: V3; v: V3; both?: boolean } & PrimOpts)
  /** Wall panel with a round-topped opening. */
  | ({ k: 'arch'; mat: string; x: number; y: number; z: number; w: number; h: number; depth: number; open: number; spring: number } & PrimOpts);

export interface Lamp { x: number; y: number; z: number; color: V3; power: number; size: number; dir?: V3; cone?: number; }
export interface Look {
  sun?: { dir: V3; color: V3; soft: number };
  skyTop: V3; skyHorizon: V3; ground: V3;
  fog: number; fogDensity: number; exposure: number; bloom: number;
  sky: 'dusk' | 'hall' | 'plain' | 'night' | 'day' | 'sea' | 'above';
  sound: 'foundry' | 'town' | 'plain' | 'harbour';
  /** Lightmap texels per metre. */
  density: number;
}
export interface Extra { kind: string; x: number; y: number; z: number; yaw: number; s: number; data?: number[]; }

/** Throws anyone who steps on it to a fixed place. */
export interface Pad { x: number; y: number; z: number; to: V3; /** Seconds in the air. */ t: number; }
/** Moving floor: carries whoever stands on it. */
export interface Belt { x0: number; x1: number; z0: number; z1: number; y: number; vx: number; vz: number; }
/** A solid that moves on a fixed timetable. `press` slams down and flattens; `cart` runs to and fro and can be ridden. */
export interface Mover { kind: 'press' | 'cart'; solid: number; axis: 'x' | 'y' | 'z'; travel: number; period: number; phase: number; prims: Prim[]; }

export interface MapDef {
  id: string; name: string; blurb: string; test: boolean;
  bounds: [number, number, number, number]; top: number;
  solids: Solid[]; prims: Prim[]; lamps: Lamp[]; extras: Extra[];
  spawns: Spawn[]; zones: Zone[]; pickups: Pickup[]; look: Look;
  pads: Pad[]; belts: Belt[]; movers: Mover[];
  /** Below this height a body is lost. */
  pit: number;
  /** Dark map: bots only make things out where the lamps reach, or close by. */
  dark: boolean;
}
export interface GameMap extends MapDef { geom: Geom; nav: Nav; }
