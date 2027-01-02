export type WeaponId = 'rifle' | 'smg' | 'shotgun' | 'burst' | 'sniper' | 'launcher' | 'pistol';

export interface Weapon {
  id: WeaponId; name: string; blurb: string;
  damage: number; head: number; legs: number;
  /** Full damage up to near metres, falling to minDamage at far. */
  near: number; far: number; minDamage: number;
  /** Seconds between shots (or between bursts). */
  delay: number;
  auto: boolean; burst: number; burstDelay: number; pellets: number;
  mag: number; reload: number; draw: number;
  /** Spread cones in degrees (half angle). */
  hip: number; ads: number; moveSpread: number; bloom: number; bloomMax: number;
  adsTime: number; zoom: number; scope: boolean;
  /** Upward kick per shot in degrees, sideways wander, recovery per second. */
  kick: number; side: number; recover: number;
  speed: number;
  projectile: boolean;
  /** Range in which bots prefer to fight. */
  best: [number, number];
  loud: number;
}

const base = {
  head: 1.5, legs: 0.85, auto: true, burst: 1, burstDelay: 0, pellets: 1, scope: false, projectile: false,
  moveSpread: 0.6, bloom: 0.12, bloomMax: 1.2, adsTime: 0.2, zoom: 1.25, recover: 9, speed: 1, draw: 0.42, loud: 1,
};

export const WEAPONS: Record<WeaponId, Weapon> = {
  rifle: { ...base, id: 'rifle', name: 'Assault Rifle', blurb: 'Steady at any range', damage: 24, near: 22, far: 46, minDamage: 17,
    delay: 0.094, mag: 30, reload: 1.9, hip: 1.9, ads: 0.12, kick: 0.62, side: 0.24, best: [7, 24] },
  smg: { ...base, id: 'smg', name: 'SMG', blurb: 'Fast hands, short reach', damage: 18, head: 1.4, near: 10, far: 25, minDamage: 10,
    delay: 0.066, mag: 34, reload: 1.55, hip: 1.45, ads: 0.35, moveSpread: 0.25, kick: 0.4, side: 0.28, adsTime: 0.14, zoom: 1.15, speed: 1.07, draw: 0.32, best: [3, 12], loud: 0.85 },
  shotgun: { ...base, id: 'shotgun', name: 'Shotgun', blurb: 'One good shot up close', damage: 13, head: 1.2, legs: 0.9, near: 6, far: 17, minDamage: 3,
    delay: 0.78, auto: false, pellets: 9, mag: 6, reload: 2.2, hip: 2.9, ads: 2.3, moveSpread: 0.2, bloom: 0, kick: 2.6, side: 0.5, adsTime: 0.18, zoom: 1.12, speed: 1.05, best: [1.5, 7], loud: 1.15 },
  burst: { ...base, id: 'burst', name: 'Burst Rifle', blurb: 'Three tight rounds', damage: 29, near: 26, far: 55, minDamage: 22,
    delay: 0.36, auto: false, burst: 3, burstDelay: 0.062, mag: 27, reload: 2.0, hip: 2.1, ads: 0.08, kick: 0.5, side: 0.12, zoom: 1.45, best: [10, 30] },
  sniper: { ...base, id: 'sniper', name: 'Sniper Rifle', blurb: 'One hit, chest or head', damage: 100, head: 2, legs: 0.75, near: 100, far: 200, minDamage: 100,
    delay: 1.15, auto: false, mag: 5, reload: 2.6, hip: 5.5, ads: 0, moveSpread: 1.6, bloom: 0, kick: 3.4, side: 0.5, adsTime: 0.3, zoom: 3.2, scope: true, speed: 0.95, draw: 0.6, best: [14, 60], loud: 1.4 },
  launcher: { ...base, id: 'launcher', name: 'Grenade Launcher', blurb: 'Bounces round corners', damage: 100, head: 1, legs: 1, near: 100, far: 200, minDamage: 100,
    delay: 0.75, auto: false, mag: 4, reload: 2.5, hip: 0.6, ads: 0.2, bloom: 0, kick: 2.2, side: 0.3, zoom: 1.15, speed: 0.98, projectile: true, draw: 0.55, best: [6, 20], loud: 0.8 },
  pistol: { ...base, id: 'pistol', name: 'Pistol', blurb: 'Quicker than reloading', damage: 27, head: 1.7, near: 14, far: 32, minDamage: 16,
    delay: 0.15, auto: false, mag: 12, reload: 1.25, hip: 1.1, ads: 0.15, kick: 0.95, side: 0.25, adsTime: 0.12, zoom: 1.15, speed: 1.1, draw: 0.24, best: [3, 14], loud: 0.85 },
};
export const PRIMARIES: WeaponId[] = ['rifle', 'smg', 'shotgun', 'burst', 'sniper', 'launcher'];

/**
 * Gear: one extra tool on its own key. It moves people about and does little or no damage.
 * wait: seconds before it can be used again.
 */
export type GearId = 'dash' | 'hook' | 'cannon' | 'spring';
export const GEAR: Record<GearId, { id: GearId; name: string; blurb: string; wait: number }> = {
  dash: { id: 'dash', name: 'Dash', blurb: 'A burst of speed the way you are moving, on the ground or in the air', wait: 3 },
  hook: { id: 'hook', name: 'Hook', blurb: 'Pulls you to the wall, ledge or robot you point at. Jump lets go', wait: 5 },
  cannon: { id: 'cannon', name: 'Air Cannon', blurb: 'Shoves robots away and you backwards. Fire it at the floor to leap', wait: 4 },
  spring: { id: 'spring', name: 'Spring', blurb: 'Drops a pad that throws anyone who steps on it high into the air', wait: 7 },
};
export const GEARS = Object.keys(GEAR) as GearId[];
export const DASH = { speed: 16, time: 0.19 };
export const HOOK = { reach: 28, pull: 18, time: 1.5 };
export const CANNON = { reach: 7.5, cone: 0.8, push: 13, lift: 4.5, self: 11, damage: 12 };
export const SPRING = { up: 11.2, last: 12 };

export const MELEE = { damage: 60, back: 120, range: 2.3, time: 0.55, hitAt: 0.12 };
export const FRAG = { damage: 125, radius: 6.2, fuse: 2.0, speed: 16.5, gravity: 14, carry: 2 };
export const SHELL = { damage: 105, radius: 4.4, fuse: 1.5, speed: 27, gravity: 14 };
