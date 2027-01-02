# Status

Branch `campaign`, January 1, 2027. Nothing here is pushed.

## Open it

```
npm run build
npm run preview
```

Then open the address it prints. A first visit offers a one-minute warm-up, then match 1.

## What works

- A campaign of ten matches with three difficulties, stars, saved progress, and a little help after each loss.
- Six named rivals with their own shape, colour, habit and a way to beat them. They also turn up in quick matches, and can be switched off there.
- Four pieces of gear on E: dash, hook, air cannon, spring. There is a button for it on phones.
- Four new arenas: High Rise, Long Pier, Deep Mine, Press Hall. Seven in all, and six modes.
- Stronger hit and kill feedback, view kick, and a shotgun sight that no longer covers the target.
- The mouse lock, pause and full-screen code is unchanged.

## The three weakest points at the start

1. **Nothing to come back for.** Now the campaign, stars and gear.
2. **Every enemy was the same robot.** Now the rivals.
3. **Every gun and map asked for the same thing.** Now arenas with height, long sight lines, darkness and moving parts, and gear that changes how you move.

## Tested

- All of `npm test`, including a check that a scripted beginner can win every campaign match on Easy.
- In a hidden, muted browser with a pretend mouse lock: first visit, a campaign loss and win, gear, saving, the normal match flow, lost graphics, refused mouse, phone and touch.
- Every menu page at five desktop sizes and a phone both ways round.
- Balance: twenty plays per match at each difficulty. The table is in the README.

## Frame rate: not proven

The PC was fully busy with other projects, so these numbers are too low to judge 60 fps. They only compare the arenas with each other. Middle frame time at medium quality: Steelworks 20 ms, Dye Yard 27, High Rise 22, Long Pier 25, Deep Mine 22, Press Hall 28. The new arenas cost about the same as the old ones. Press Hall is the heaviest. To measure it properly on a quiet PC: `node tools/fps.ts <address> presshall medium`.

## Not tested

- No person has played it. Win rates come from scripted players.
- The real mouse lock was not used in any of these tests. Its code is unchanged.
- The new sounds were never heard: every test was muted.
- No real phone.
- Once, on a very busy PC, the check after Resume found the mouse not captured. Three more full runs passed. The cause was not found.

## Weak spots

- The robots on High Rise miss a jump-pad landing about once in 700 trips, then pick another way. About 8% of lives there end within 2.5 seconds of starting, more than in Deep Mine (2%).
- With twenty plays a match, a win rate can be off by about 20 points.

## One question for Zach

Play matches 1 to 4 on Normal: is losing to a rival fun enough to try again, or annoying?
