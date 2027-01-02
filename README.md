# Bot Arena FPS

A fast first-person arena shooter in the browser, played against bots that are meant to put up a real fight.

**Play: https://zach-shirley.github.io/bot-arena-fps/** (best with mouse and keyboard; a sideways phone works too)

![Steelworks](docs/steelworks.webp)

All rights reserved; source is public to read.

## Why

Browser shooters are quick to get into, but once you are good at them most lobbies stop being a contest. This project puts the effort into the opponents: five levels of bots that differ in how they see, hear, aim, move and think, not in how much health they have.

## What is in it

- **Five bot levels**, plus "Match me", which shifts after every kill so the fight stays close.
- **A campaign of ten matches** that open one after another, on Easy, Normal or Hard for one, two or three stars. Each changes something: a tower with no railings, a pier with one long sight line, a mine where nobody sees you in the dark, a line of presses that drop on a timer. Losing a match makes its robots a little slower next time, and the game says so.
- **Six rivals** with their own shape, colour and habit. Tusk sounds a horn and charges. Longshot aims with a laser you can see. Magnet hooks you in. Bellows shoots from the air. Hush creeps up behind you, humming. The Foreman copies a different one every life.
- **Four pieces of gear**, won in the campaign: a dash, a hook, an air cannon and a spring. They change how you move; only the air cannon hurts anyone, and only a little. Rivals use them too.
- **A one-minute warm-up** on the first visit: walk, shoot, aim, reload and slide, one at a time, against robots that never shoot. Then the first campaign match. It can be skipped, and it stays in the menu.
- **Six modes** for a quick match: free-for-all, team deathmatch, king of the hill, duels, last one standing (four lives each) and weapon ladder (two kills for the next gun). There are also moving targets to practise on.
- **Seven arenas**: Steelworks, a compact foundry that is the same from both sides; Old Town, a hill town at sunset with a gallery over its square; and Dye Yard, a small open-air dye works at midday, where two workshops face each other across the vats; High Rise, the open top of an unfinished tower with jump pads; Long Pier, eighty metres of docks with carts that carry your cover along; Deep Mine, dark tunnels with a few lanterns; and Press Hall, with working presses and moving belts. Two plain test maps are included as well.
- **Six main weapons**: assault rifle, SMG, shotgun, burst rifle, sniper rifle and grenade launcher. Everyone also carries a pistol, a knife and two grenades.
- Sprinting, sliding, slide jumps and air control. Learnable recoil, adjustable sensitivity, field of view and keys.

![Dye Yard](docs/dyeyard.webp)

![Old Town](docs/oldtown.webp)

## How the bots work

A bot plays through the same body, inputs and rules as you do. It never reads your position directly.

- **Sight** arrives late, through a field of view, and only where there is a clear line. Being far away, crouched or at the edge of view makes you slower to notice.
- **Hearing** gives a rough position for steps, shots and reloads. Crouched steps are silent.
- **Memory**: when it loses you, it keeps a spreading map of where you could have gone and searches the likely places.
- **Aim** is a hand on a mouse: it has speed, overshoot, wobble, tracking lag and recoil it has to pull against.
- **Reading the fight**: it estimates your health only from the hits it has landed, chases you when you should be weak, sidesteps towards a corner when it is losing, falls back to heal only once you have lost sight of it, picks up armour on the way if you can't see it go, and remembers over a match where you like to fight.
- **Decisions**: hold, chase, flank, fall back to cover, reload somewhere safe, throw a grenade, contest the zone. Better levels weigh these more often and more carefully.

Everything is in [`src/sim/bot`](src/sim/bot). The simulation has no graphics in it and runs from a seed, so thousands of matches can be played without a screen.

## Controls

| | |
|---|---|
| Move | W A S D |
| Look, shoot, aim | Mouse, left button, right button |
| Jump | Space |
| Crouch, or slide while running | C or F |
| Reload, grenade, knife | R, G, V |
| Gear | E |
| Swap weapon | Q, wheel, 1, 2 |
| Scoreboard, mute, pause | Tab, M, Esc |

Every key except pause can be changed in Settings.

**Full screen.** With a mouse, Play and Resume fill the screen and capture the mouse. Esc pauses and gives both back. In Chrome and Edge the game also takes the keyboard while it is full screen, so browser shortcuts such as Ctrl+W can't fire mid-match; Alt+Tab and the Windows key still work. If something else takes the mouse, time stops at once: the game takes it back if it can, and otherwise waits for a click anywhere. Settings can turn full screen off. A web page can't stop every shortcut that Windows or another program has claimed.

**On a phone**, hold it sideways. The left thumb moves, wherever it lands; pushing all the way forward runs. The right thumb looks, and can keep looking while it holds a button. Fire, Aim, Jump, Crouch, Reload, Grenade, Knife and Swap are round the right thumb, Pause and Scores at the top left. Aim and Crouch stay on until tapped again. Turning the phone upright pauses the match. Settings has look sensitivity and a gentle aim assist, on by default for touch only: looking slows near an enemy in plain view and the view leans slightly toward it while a thumb is down. It never works through walls and never runs with a mouse. Phones start on lighter graphics.

## Test results

Measured on the simulation with fresh random seeds.

**Each level beats the one below.** First to ten kills, 60 duels per pair on each of the three main maps:

| | Duels won | Share of kills | Lowest on any map |
|---|---|---|---|
| Level 2 over 1 | 99% | 86% | 98% of duels |
| Level 3 over 2 | 97% | 72% | 97% of duels |
| Level 4 over 3 | 99% | 75% | 98% of duels |
| Level 5 over 4 | 100% | 81% | 100% of duels |

**The campaign can be won.** Twenty plays of each match by a scripted player who never uses gear and never gets the help that comes after a loss. These are stand-ins with assumed reaction times and aim, not people.

| Match | Newcomer on Easy | Average player on Normal | Good player on Hard |
|---|---|---|---|
| 1. Out of the Fire | 85% | 75% | 75% |
| 2. Long Shot | 100% | 70% | 95% |
| 3. Pulled In | 70% | 45% | 45% |
| 4. No Railings | 65% | 35% | 50% |
| 5. Hold the Yard | 100% | 45% | 65% |
| 6. Lights Out | 65% | 80% | 55% |
| 7. The Line | 80% | 50% | 30% |
| 8. Nowhere to Hide | 70% | 55% | 20% |
| 9. Top Floor | 100% | 70% | 65% |
| 10. The Foreman | 70% | 50% | 85% |

**Estimated difficulty for people.** These are scripted stand-ins with assumed human reaction times and aim, not real players, so read them as a rough guide. Share of kills over 24 duels each (duels won in brackets), on Steelworks and Old Town:

| | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| Newcomer | 75% (100%) | 31% (8%) | 12% (0%) | 7% (0%) | 2% (0%) |
| Casual | 85% (100%) | 52% (58%) | 25% (0%) | 8% (0%) | 4% (0%) |
| Moderate | 92% (100%) | 59% (83%) | 37% (8%) | 20% (0%) | 7% (0%) |
| Good | 97% (100%) | 80% (100%) | 62% (83%) | 34% (4%) | 17% (0%) |
| Strong | 96% (100%) | 93% (100%) | 78% (100%) | 52% (63%) | 26% (4%) |
| Expert | 98% (100%) | 95% (100%) | 89% (100%) | 77% (100%) | 43% (33%) |

And on Dye Yard:

| | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| Newcomer | 76% (100%) | 28% (0%) | 14% (0%) | 5% (0%) | 2% (0%) |
| Casual | 87% (100%) | 52% (67%) | 25% (0%) | 10% (0%) | 3% (0%) |
| Moderate | 92% (100%) | 67% (96%) | 46% (29%) | 17% (0%) | 5% (0%) |
| Good | 96% (100%) | 85% (100%) | 61% (88%) | 34% (17%) | 11% (0%) |
| Strong | 99% (100%) | 94% (100%) | 84% (100%) | 55% (67%) | 28% (4%) |
| Expert | 99% (100%) | 96% (100%) | 95% (100%) | 73% (100%) | 37% (17%) |

**Fights come quickly.** With eight level 4 bots in team deathmatch, someone is killed every 1.4 seconds on Steelworks, 1.5 on Dye Yard and 1.6 in Old Town, and the usual wait before a player's next exchange of shots is 2.5 to 3.1 seconds.

**No side has a clear advantage.** Between equal level 4 bots, one side won 54% of 140 team deathmatches on Steelworks, 45% of 60 in Old Town and 54% of 160 on Dye Yard. In king of the hill it was 57%, 60% and 52% of 60 each. All are within chance, though a small edge can't be ruled out from this many matches.

**Bots find their way.** Bots walked to every point on every map in random order over many seeds: 12,732 trips on the three main maps in the current version, none failed. The longest any bot stood still while trying to move, in any test, was 2.4 seconds.

**Enemies can be picked out at range.** A test draws a robot at real sight lines and compares its colours with what is behind it. At 10 to 34 metres, 0% to 4% of enemies are hard to see on Steelworks and none of the 64 tested on Dye Yard. The light that does this is drawn on the robot itself, so it does not show through cover.

The game itself was tested in Chrome on Windows with an automated player: full matches, pausing, settings, rematch, damaged saves, a lost graphics context, and play with several fingers at once on an emulated phone at 667x375, 844x390 and 932x430. It also loads and starts a match in Playwright's WebKit, the engine family Safari uses.

## Known limits

- Touch controls have only been tested by emulation, never on a real phone, so comfort, heat and speed there are unknown. Bot levels were tuned for mouse play and will feel harder with thumbs.
- Not tested in Safari itself or in Firefox.
- No online play.
- Steelworks is small and crowded: with level 4 bots, 4% to 8% of lives end within 2.5 seconds of respawning. The worst spawn points reach 14%, and 13% on Dye Yard.
- Speed was measured on an Intel UHD chip only: about 60 frames a second on Steelworks and Old Town and about 50 on Dye Yard, at 1920x1080 on medium quality, when nothing else is using the chip. Other programs using it can halve that. Sharpness and quality drop by themselves if the game runs slowly.
- The first load generates textures and compiles shaders, which takes several seconds on slower machines.

## Run it

Needs Node 24.

```
npm install
npm run dev        # play at http://localhost:5186
npm run build      # production files in dist/
npm test           # quick checks, about a minute
```

Longer tools: `tools/ladder.ts` (levels), `tools/fair.ts` (sides and spawns), `tools/player.ts` (difficulty estimate), `tools/deaths.ts` and `tools/cover.ts` (how bots die), `tools/heat.ts` (where and how often fights happen), `tools/seen.ts` (how well enemies stand out), `tools/versus.ts` and `tools/cost.ts` (frame cost), `tools/stall.ts` (stand-offs), `tools/flicker.ts` (overlapping surfaces), `tools/sweep.sh` (walking every map), `tools/browser.ts` (the game in a real browser) and `tools/bake.ts` (map lighting).

## How it was made

Designed and directed by Zach Shirley, and built with Claude, Anthropic's AI model, which wrote the code, maps and tests.

There are no downloaded models, pictures or sounds. Robots, weapons, maps and textures are generated in code, sounds are synthesised in the browser, and the light in each map is traced ahead of time by the baker in this repository.

Third-party work: [three.js](https://threejs.org) (MIT) and the Barlow and Barlow Condensed fonts (SIL Open Font License). Full notices are in [`public/notices.txt`](public/notices.txt).
