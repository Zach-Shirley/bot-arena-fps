/** Timetables of moving parts. Everything is a plain function of the clock, so it can be learned and replays exactly. */
import type { Geom, Solid } from './geom.ts';
import type { MapDef, Mover } from './maps/types.ts';

/** How long a press shakes before it drops, and how long it stays down. */
export const PRESS = { warn: 0.9, fall: 0.13, down: 0.8, rise: 1.3 };
const ease = (t: number) => t * t * (3 - 2 * t);
/** Seconds into the press's own round. */
export const pressClock = (m: Mover, time: number): number => (((time + m.phase) % m.period) + m.period) % m.period;
/** True while a press is shaking and about to fall, or falling. */
export const pressWarns = (m: Mover, time: number): boolean => { const t = pressClock(m, time), up = m.period - PRESS.warn - PRESS.fall - PRESS.down - PRESS.rise; return t >= up && t < up + PRESS.warn + PRESS.fall; };
/** Distance moved from where it was built, along its axis. */
export function offset(m: Mover, time: number): number {
  const t = pressClock(m, time);
  if (m.kind === 'press') {
    const up = m.period - PRESS.warn - PRESS.fall - PRESS.down - PRESS.rise, f = t - up - PRESS.warn;
    return m.travel * (f <= 0 ? 0 : f < PRESS.fall ? (f / PRESS.fall) ** 2 : f < PRESS.fall + PRESS.down ? 1 : 1 - ease((f - PRESS.fall - PRESS.down) / PRESS.rise));
  }
  // to and fro with a rest at each end
  const half = m.period / 2, rest = 1.6, q = t % half, k = ease(Math.min(1, q / (half - rest))); return m.travel * (t < half ? k : 1 - k);
}
/** Where each moving solid was built, kept once per map. */
const home = new WeakMap<Solid, [number, number, number, number]>();
export function place(map: MapDef & { geom: Geom }, time: number): void {
  (map as { clock?: number }).clock = time;
  for (const m of map.movers) {
    const s = map.solids[m.solid]; let h = home.get(s); if (!h) { h = [s.cx, s.cz, s.y0, s.y1]; home.set(s, h); }
    const o = offset(m, time); if (m.axis === 'x') s.cx = h[0] + o; else if (m.axis === 'z') s.cz = h[1] + o; else { s.y0 = h[2] + o; s.y1 = h[3] + o; }
  }
}
