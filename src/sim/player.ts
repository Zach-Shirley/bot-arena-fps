import { Geom, RADIUS, STEP } from './geom.ts';
import { clamp, wrap, type Rng } from './rng.ts';
import { WEAPONS, type Weapon, type WeaponId } from './weapons.ts';

export const STAND = 1.8, CROUCH = 1.2, SLIDE = 1.0;
export const EYE_DROP = 0.16;
export const MOVE_RULES = {
  run: 5.7, sprint: 7.7, crouch: 2.9, adsMul: 0.66,
  accel: 68, brake: 46, overBrake: 17, airAccel: 15,
  jump: 5.9, gravity: 16.5,
  slideSpeed: 10.6, slideMin: 3.6, slideDrag: 6.4, slideCooldown: 0.75, slideNeed: 5.9,
};

export interface Input {
  /** -1..1 along the facing direction and to the right. */
  fwd: number; side: number;
  jump: boolean; crouch: boolean; sprint: boolean;
  fire: boolean; ads: boolean; reload: boolean; melee: boolean; frag: boolean;
  /** Weapon slot wanted (0 or 1). */
  slot: number;
}
export const newInput = (): Input => ({
  fwd: 0, side: 0, jump: false, crouch: false, sprint: false, fire: false, ads: false, reload: false, melee: false, frag: false, slot: 0,
});

export interface Stats { kills: number; deaths: number; assists: number; damage: number; shots: number; hits: number; heads: number; streak: number; best: number; zone: number; }
export const newStats = (): Stats => ({ kills: 0, deaths: 0, assists: 0, damage: 0, shots: 0, hits: 0, heads: 0, streak: 0, best: 0, zone: 0 });

export const HIST = 48, HSTRIDE = 6;

export class Ent {
  id: number; name: string; team: number; isBot: boolean; skill: number;
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0;
  /** Where the body was one step ago, for smooth drawing. */
  lx = 0; ly = 0; lz = 0; lh = STAND;
  yaw = 0; pitch = 0;
  /** Recoil sits on top of the aim angles and settles back to zero. */
  rYaw = 0; rPitch = 0;
  height = STAND;
  grounded = true; sliding = false; crouched = false; sprinting = false;
  slideCd = 0; coyote = 0; jumpBuf = 0; stepAcc = 0; airTime = 0;
  hp = 100; shield = 0; alive = false; respawnAt = 0; protectedUntil = 0; lastHurt = -99; diedAt = -99; spawnedAt = 0;
  killer = -1;
  primary: WeaponId = 'rifle'; nextPrimary: WeaponId = 'rifle';
  mags: [number, number] = [30, 12];
  slot = 0;
  nextFire = 0; reloadUntil = 0; drawUntil = 0; ads = 0; bloom = 0; burstLeft = 0; shotsInRow = 0; lastShot = -99;
  meleeAt = -99; meleeDone = true; frags = 2; fragAt = -99; fragDone = true;
  input: Input = newInput(); prev: Input = newInput();
  stats: Stats = newStats();
  hurtBy = new Map<number, { dmg: number; t: number }>();
  hist = new Float32Array(HIST * HSTRIDE);

  constructor(id: number, name: string, team: number, isBot: boolean, skill: number) {
    this.id = id; this.name = name; this.team = team; this.isBot = isBot; this.skill = skill;
  }
  get weapon(): Weapon { return WEAPONS[this.slot === 0 ? this.primary : 'pistol']; }
  get eyeY(): number { return this.y + this.height - EYE_DROP; }
  get speed(): number { return Math.hypot(this.vx, this.vz); }

  /** Turn the view. Pulling against recoil uses up the recoil first, as a hand on a mouse would. */
  look(dYaw: number, dPitch: number): void {
    if (this.rPitch > 0 && dPitch < 0) { const u = Math.min(this.rPitch, -dPitch); this.rPitch -= u; dPitch += u; }
    if (this.rYaw * dYaw < 0) { const u = Math.min(Math.abs(this.rYaw), Math.abs(dYaw)) * Math.sign(this.rYaw); this.rYaw -= u; dYaw += u; }
    this.yaw = wrap(this.yaw + dYaw);
    this.pitch = clamp(this.pitch + dPitch, -1.5, 1.5);
  }
}

export interface MoveSounds { step(e: Ent, loud: number): void; jump(e: Ent): void; land(e: Ent, v: number): void; slide(e: Ent): void; }

/** Current top ground speed for the entity's stance and weapon. */
export function topSpeed(e: Ent): number {
  const w = e.weapon.speed;
  if (e.crouched) return MOVE_RULES.crouch;
  if (e.sprinting) return MOVE_RULES.sprint * w;
  return MOVE_RULES.run * w * (1 - (1 - MOVE_RULES.adsMul) * e.ads);
}

export function stepMove(e: Ent, geom: Geom, dt: number, snd: MoveSounds): void {
  const M = MOVE_RULES, inp = e.input;
  e.lx = e.x; e.ly = e.y; e.lz = e.z; e.lh = e.height;
  const sy = Math.sin(e.yaw), cy = Math.cos(e.yaw);
  let wx = -sy * inp.fwd + cy * inp.side, wz = -cy * inp.fwd - sy * inp.side;
  const wl = Math.hypot(wx, wz);
  if (wl > 1) { wx /= wl; wz /= wl; }
  const speed = Math.hypot(e.vx, e.vz);

  // stance
  e.slideCd -= dt;
  const pressCrouch = inp.crouch && !e.prev.crouch;
  if (e.sliding) {
    if (!inp.crouch || speed < M.slideMin || (!e.grounded && e.airTime > 0.25)) e.sliding = false;
  } else if (e.grounded && inp.crouch && speed > M.slideNeed && e.slideCd <= 0 && (pressCrouch || e.airTime > 0)) {
    e.sliding = true; e.slideCd = M.slideCooldown;
    const s = Math.max(speed, M.slideSpeed) / speed;
    e.vx *= s; e.vz *= s;
    snd.slide(e);
  }
  const wantLow = e.sliding || inp.crouch;
  const goal = e.sliding ? SLIDE : wantLow ? CROUCH : STAND;
  if (goal > e.height) {
    const c = geom.ceiling(e.x, e.z, e.y);
    const max = Math.min(goal, c - e.y - 0.02);
    e.height = Math.max(e.height, Math.min(max, e.height + dt * 7));
  } else e.height = Math.max(goal, e.height - dt * 9);
  e.crouched = !e.sliding && e.height < 1.55;
  e.sprinting = inp.sprint && inp.fwd > 0.5 && Math.abs(inp.side) < 0.8 && !e.crouched && !e.sliding && !inp.ads && !inp.fire && e.ads < 0.3;

  // jump
  e.jumpBuf = inp.jump && !e.prev.jump ? 0.12 : e.jumpBuf - dt;
  e.coyote = e.grounded ? 0.1 : e.coyote - dt;
  if (e.jumpBuf > 0 && e.coyote > 0 && geom.ceiling(e.x, e.z, e.y) - e.y > e.height + 0.2) {
    e.vy = M.jump; e.grounded = false; e.coyote = 0; e.jumpBuf = 0; e.sliding = false; e.airTime = 0;
    snd.jump(e);
  }

  // horizontal velocity
  if (e.sliding) {
    const k = Math.max(0, speed - M.slideDrag * dt) / (speed || 1);
    e.vx = e.vx * k + wx * 7 * dt; e.vz = e.vz * k + wz * 7 * dt;
  } else if (e.grounded) {
    const top = topSpeed(e), tx = wx * top, tz = wz * top;
    const dx = tx - e.vx, dz = tz - e.vz, d = Math.hypot(dx, dz);
    const a = (speed > top + 0.3 ? M.overBrake : wl > 0.1 ? M.accel : M.brake) * dt;
    if (d <= a) { e.vx = tx; e.vz = tz; } else { e.vx += (dx / d) * a; e.vz += (dz / d) * a; }
  } else if (wl > 0.1) {
    // in the air you can steer and top up to running speed, never lose what you carried in
    const top = Math.max(speed, M.run * e.weapon.speed);
    e.vx += wx * M.airAccel * dt; e.vz += wz * M.airAccel * dt;
    const n = Math.hypot(e.vx, e.vz);
    if (n > top) { e.vx *= top / n; e.vz *= top / n; }
  }

  e.x += e.vx * dt; e.z += e.vz * dt;
  geom.slideOut(e, e.height, e.grounded ? STEP : 0.32);

  // vertical
  const g = geom.ground(e.x, e.z, e.y, e.grounded ? STEP : 0.32);
  if (e.grounded && e.vy <= 0 && g >= e.y - 0.5) { e.y = g; e.vy = 0; e.airTime = 0; }
  else {
    if (e.grounded) { e.grounded = false; e.vy = Math.min(e.vy, 0); }
    e.airTime += dt;
    e.vy -= M.gravity * dt;
    let ny = e.y + e.vy * dt;
    if (e.vy > 0) {
      const c = geom.ceiling(e.x, e.z, e.y);
      if (ny + e.height > c) { ny = c - e.height; e.vy = 0; }
    }
    if (ny <= g) {
      // jumping up a slope: the ground can rise faster than the jump does
      if (e.vy <= 0) { if (e.vy < -2.5) snd.land(e, -e.vy); e.vy = 0; e.grounded = true; }
      ny = g;
    }
    e.y = ny;
  }

  // footsteps
  if (e.grounded && !e.sliding) {
    e.stepAcc += Math.hypot(e.vx, e.vz) * dt;
    const stride = e.sprinting ? 2.5 : 2.05;
    if (e.stepAcc > stride) { e.stepAcc = 0; if (!e.crouched) snd.step(e, e.sprinting ? 1 : e.ads > 0.5 ? 0.45 : 0.7); }
  }
}

/** Keep two bodies from standing inside each other. */
export function separate(a: Ent, b: Ent, geom: Geom): void {
  if (Math.abs(a.y - b.y) > 1.5) return;
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = RADIUS * 2;
  if (d >= min) return;
  const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0, p = (min - d) * 0.5 * 0.6;
  a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p;
  geom.slideOut(a, a.height, STEP); geom.slideOut(b, b.height, STEP);
}

export function addRecoil(e: Ent, w: Weapon, rng: Rng): void {
  const n = e.shotsInRow, soft = e.crouched || e.sliding ? 0.85 : 1;
  const build = w.auto ? Math.min(1.25, 0.75 + n * 0.07) : 1;
  const D = Math.PI / 180, a = 1 - 0.25 * e.ads;
  e.rPitch += w.kick * build * soft * a * D * (0.9 + 0.2 * rng.next());
  // sideways drift follows a slow learnable wave with a little noise on top
  e.rYaw += w.side * soft * a * D * (Math.sin(n * 0.55 + 0.6) * 1.1 + (rng.next() - 0.5) * 0.9);
}
