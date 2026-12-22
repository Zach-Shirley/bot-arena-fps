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
- **Reading the fight**: it estimates your health only from the hits it has landed, chases you when you should be weak, sidesteps towards a corner when it is losing, and remembers over a match where you like to fight.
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
| Level 2 over 1 | 100% | 87% |
| Level 3 over 2 | 100% | 82% |
| Level 4 over 3 | 100% | 81% |
| Level 5 over 4 | 95% | 69% |

**Estimated difficulty for people.** These are scripted stand-ins with assumed human reaction times and aim, not real players, so read them as a rough guide. Share of 20 duels won:

| | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| Newcomer | 100% | 5% | 0% | 0% | 0% |
| Moderate | 100% | 95% | 0% | 0% | 0% |
| Strong | 100% | 100% | 100% | 30% | 0% |
| Expert | 100% | 100% | 100% | 75% | 10% |

**No side has a clear advantage.** Between equal level 4 bots, one side won 55% of 60 team deathmatches on Steelworks and 45% of 60 in Old Town, and 42% of 80 king of the hill matches on Steelworks. All are within chance, though a small edge can't be ruled out from this many matches.

**Bots find their way.** Bots walked to every point on every map in random order over many seeds: 21,276 trips on the current version, none failed. The longest any bot stood still while trying to move was 1.7 seconds.

The game itself was tested in Chrome on Windows with an automated player: full matches, pausing, settings, rematch, damaged saves, a lost graphics context and a phone-sized screen.

## Known limits

- Needs a mouse and keyboard. On a phone you can only watch the bots play.
- Not tested in Safari or Firefox, or on a real phone.
- No online play.
- Steelworks is small and crowded: with level 4 bots, 6% to 8% of lives end within 2.5 seconds of respawning. The worst spawn points reach 14%.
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

Longer tools: `tools/ladder.ts` (levels), `tools/fair.ts` (sides and spawns), `tools/player.ts` (difficulty estimate), `tools/deaths.ts` (what bots were doing when they died), `tools/sweep.sh` (walking every map), `tools/browser.ts` (the game in a real browser) and `tools/bake.ts` (map lighting).

## How it was made

Designed and directed by Zach Shirley, and built with Claude, Anthropic's AI model, which wrote the code, maps and tests.

There are no downloaded models, pictures or sounds. Robots, weapons, maps and textures are generated in code, sounds are synthesised in the browser, and the light in each map is traced ahead of time by the baker in this repository.

Third-party work: [three.js](https://threejs.org) (MIT) and the Barlow and Barlow Condensed fonts (SIL Open Font License). Full notices are in [`public/notices.txt`](public/notices.txt).
