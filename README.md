# Bot Arena FPS

A fast first-person arena shooter in the browser, played against bots that are meant to put up a real fight.

**Play: https://zach-shirley.github.io/bot-arena-fps/** (desktop, mouse and keyboard)

![Steelworks](docs/steelworks.webp)

All rights reserved; source is public to read.

## Why

Browser shooters are quick to get into, but once you are good at them most lobbies stop being a contest. This project puts the effort into the opponents: five levels of bots that differ in how they see, hear, aim, move and think, not in how much health they have.

## What is in it

- **Five bot levels**, plus "Match me", which shifts after every kill so the fight stays close.
- **Four modes**: free-for-all, team deathmatch, king of the hill and duels. There are also moving targets to practise on.
- **Two detailed maps**: Steelworks, a compact foundry that is the same from both sides, and Old Town, a hill town at sunset with a gallery over its square. Two plain test maps are included as well.
- **Six main weapons**: assault rifle, SMG, shotgun, burst rifle, sniper rifle and grenade launcher. Everyone also carries a pistol, a knife and two grenades.
- Sprinting, sliding, slide jumps and air control. Learnable recoil, adjustable sensitivity, field of view and keys.

![Old Town](docs/oldtown.webp)

## How the bots work

A bot plays through the same body, inputs and rules as you do. It never reads your position directly.

- **Sight** arrives late, through a field of view, and only where there is a clear line. Being far away, crouched or at the edge of view makes you slower to notice.
- **Hearing** gives a rough position for steps, shots and reloads. Crouched steps are silent.
- **Memory**: when it loses you, it keeps a spreading map of where you could have gone and searches the likely places.
- **Aim** is a hand on a mouse: it has speed, overshoot, wobble, tracking lag and recoil it has to pull against.
- **Reading the fight**: it estimates your health only from the hits it has landed, chases you when you should be weak, sidesteps towards a corner when it is losing, falls back to heal only once you have lost sight of it, and remembers over a match where you like to fight.
- **Decisions**: hold, chase, flank, fall back to cover, reload somewhere safe, throw a grenade, contest the zone. Better levels weigh these more often and more carefully.

Everything is in [`src/sim/bot`](src/sim/bot). The simulation has no graphics in it and runs from a seed, so thousands of matches can be played without a screen.

## Controls

| | |
|---|---|
| Move | W A S D |
| Look, shoot, aim | Mouse, left button, right button |
| Jump | Space |
| Crouch, or slide while running | C or Left Shift |
| Reload, grenade, knife | R, G, V |
| Swap weapon | Q, wheel, 1, 2 |
| Scoreboard, mute, pause | Tab, M, Esc |

Every key except pause can be changed in Settings.

## Test results

Measured on the simulation with fresh random seeds.

**Each level beats the one below.** First to ten kills, 80 duels per pair on the two main maps:

| | Duels won | Share of kills |
|---|---|---|
| Level 2 over 1 | 100% | 86% |
| Level 3 over 2 | 98% | 72% |
| Level 4 over 3 | 100% | 73% |
| Level 5 over 4 | 100% | 82% |

**Estimated difficulty for people.** These are scripted stand-ins with assumed human reaction times and aim, not real players, so read them as a rough guide. Share of kills over 24 duels each (duels won in brackets):

| | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| Newcomer | 78% (100%) | 30% (4%) | 13% (0%) | 4% (0%) | 1% (0%) |
| Casual | 85% (100%) | 52% (50%) | 25% (0%) | 8% (0%) | 1% (0%) |
| Moderate | 91% (100%) | 64% (92%) | 38% (13%) | 20% (0%) | 4% (0%) |
| Good | 94% (100%) | 81% (100%) | 61% (92%) | 34% (8%) | 13% (0%) |
| Strong | 100% (100%) | 90% (100%) | 83% (100%) | 59% (83%) | 27% (4%) |
| Expert | 98% (100%) | 91% (100%) | 85% (100%) | 75% (100%) | 40% (25%) |

**No side has a clear advantage.** Between equal level 4 bots, one side won 60% of 80 team deathmatches on Steelworks, 45% of 100 in Old Town, and 50% of 24 king of the hill matches on Steelworks. All are within chance, though a small edge can't be ruled out from this many matches.

**Bots find their way.** Bots walked to every point on every map in random order over many seeds: 12,414 trips on the current version, none failed. The longest any bot stood still while trying to move, in any test, was 2 seconds.

**Enemies can be picked out at range.** A test draws a robot at real sight lines and compares its colours with what is behind it. On Steelworks, 0% to 4% of enemies are hard to see at 10 to 34 metres. The light that does this is drawn on the robot itself, so it does not show through cover.

The game itself was tested in Chrome on Windows with an automated player: full matches, pausing, settings, rematch, damaged saves, a lost graphics context and a phone-sized screen.

## Known limits

- Needs a mouse and keyboard. On a phone you can only watch the bots play.
- Not tested in Safari or Firefox, or on a real phone.
- No online play.
- Steelworks is small and crowded: with level 4 bots, 4% to 8% of lives end within 2.5 seconds of respawning. The worst spawn points reach 14%.
- Speed was measured on an Intel UHD chip only: about 55 frames a second at 1920x1080 on automatic quality. Quality drops by itself if the game runs slowly.
- The first load generates textures and compiles shaders, which takes several seconds on slower machines.

## Run it

Needs Node 24.

```
npm install
npm run dev        # play at http://localhost:5186
npm run build      # production files in dist/
npm test           # quick checks, about a minute
```

Longer tools: `tools/ladder.ts` (levels), `tools/fair.ts` (sides and spawns), `tools/player.ts` (difficulty estimate), `tools/deaths.ts` and `tools/cover.ts` (how bots die), `tools/seen.ts` (how well enemies stand out), `tools/sweep.sh` (walking every map), `tools/browser.ts` (the game in a real browser) and `tools/bake.ts` (map lighting).

## How it was made

Designed and directed by Zach Shirley, and built with Claude, Anthropic's AI model, which wrote the code, maps and tests.

There are no downloaded models, pictures or sounds. Robots, weapons, maps and textures are generated in code, sounds are synthesised in the browser, and the light in each map is traced ahead of time by the baker in this repository.

Third-party work: [three.js](https://threejs.org) (MIT) and the Barlow and Barlow Condensed fonts (SIL Open Font License). Full notices are in [`public/notices.txt`](public/notices.txt).
