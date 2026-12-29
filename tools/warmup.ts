/** The warm-up on every main map: a scripted beginner does each step, targets are always in front of them, and nobody can be hurt. Usage: node tools/warmup.ts */
import { Dummy } from '../src/sim/bot/brain.ts';
import { loadMap } from '../src/sim/maps/index.ts';
import { DT, MODES, World } from '../src/sim/world.ts';
import { STEPS, Warmup } from '../src/warmup.ts';
let bad = 0;
for (const id of ['steelworks', 'oldtown', 'dyeyard', 'yard', 'range']) for (let seed = 1; seed <= 24; seed++) {
  const wall = seed % 2 === 0; // every other beginner walks straight ahead for up to four seconds, often into a wall
  const w = new World(loadMap(id), { ...MODES.practice, size: 4 }, seed), me = w.add('You', 10, null, 0, 'rifle'); me.isBot = false; for (let i = 1; i < 4; i++) w.add('T' + i, 11, new Dummy(seed * 7 + i), 1);
  w.start(0); const t0 = performance.now(), W = new Warmup(w, me), ms = performance.now() - t0, sees = () => w.ents.filter((e) => e !== me && e.alive && w.geom.clear(me.x, me.eyeY, me.z, e.x, e.y + 1.2, e.z)).length, start = sees(), took: string[] = []; let n = 0, at = 0, t = 0, blind = 0, dark = 0;
  while (!W.done && n++ < 60 * 120) {
    const I = me.input, s = W.step.id; Object.assign(I, { fwd: 0, side: 0, fire: false, ads: false, reload: false, crouch: false, sprint: false });
    if (wall && n < 240 && (s === 'move' || W.ticked && W.at === 0)) { I.fwd = 1; I.sprint = true; } else if (s === 'move') I.side = n % 120 < 60 ? 1 : -1; if (s === 'shoot' || s === 'aim') { let b = null, d = 1e9; for (const e of w.ents) if (e !== me && e.alive && w.geom.clear(me.x, me.eyeY, me.z, e.x, e.y + 1.2, e.z)) { const q = Math.hypot(e.x - me.x, e.z - me.z); if (q < d) { d = q; b = e; } } if (b) { me.yaw = Math.atan2(-(b.x - me.x), -(b.z - me.z)); me.pitch = Math.atan2(b.y + 1.2 - me.eyeY, d); I.ads = s === 'aim'; I.fire = s === 'shoot' || me.ads > 0.8; } }
    if (s === 'reload') I.reload = n % 60 === 5; if (s === 'slide') { I.fwd = 1; I.sprint = n % 120 < 60; I.crouch = n % 120 >= 60 && n % 120 < 90; if (n % 120 === 119) me.yaw += 1.5; }
    dark = !W.ticked && (s === 'shoot' || s === 'aim') && !sees() ? dark + DT : 0; blind = Math.max(blind, dark); // longest wait with nothing to shoot at
    w.update(); W.update(DT); if (W.at !== at || W.done) { took.push(`${STEPS[at].id} ${(w.time - t).toFixed(1)}`); at = W.at; t = w.time; }
  }
  const ok = W.done && start >= 2 && me.hp === 100 && blind < 1.5; if (!ok) bad++; if (!ok || seed === 1) console.log(`${ok ? 'ok ' : 'BAD'} ${id} seed ${seed}: ${start} targets in view at the start, set up in ${ms.toFixed(0)} ms; ${took.join(', ')} s; longest wait for a target ${blind.toFixed(1)} s`);
}
console.log(bad ? `BAD: ${bad} warm-ups did not finish` : 'every warm-up finished');
