# Derby Lights

A five-a-side soccer game under the floodlights. Ember FC (amber) vs
Harbour City (teal), a full 90-minute derby in about two and a half real
minutes: kickoff, goals, half time, full time and the final score.

## Play

- Move: WASD / arrow keys. The ringed player is yours; control switches to
  the Ember player nearest the ball.
- Pass: Space (or click toward a spot). Through-balls find the striker.
- Shoot: hold X to charge, release to shoot. Aim with your movement keys.
- Sprint: Shift. Sprinting drains stamina; tired players run slower.
- Pause: P. Enter starts the match and starts a new derby after full time.
- No input? The match starts on its own and your player is AI-driven until
  you touch a key, so the derby always plays.

## The teams

Each side has a keeper, two defenders, a midfielder and a striker, all
running role FSMs (hold / chase / press / support / attack) with hysteresis
so nobody flickers. The keeper tracks the ball along his line, rushes loose
balls and dives at shots. Passes, pressing, shooting and stamina all matter:
shape a move instead of chasing the ball.

## Feel

Goals fire the crowd (jumping stands, confetti, a GOAL banner, a roar and a
shake); shots rise and leave a trail; every sound is synthesized WebAudio —
no audio files. The pitch is striped, shaded and marked: boxes, spots, arcs
and corner arcs, with netted goals.

## Structure

- `game/src/config.js` — palette, pitch, tuning (one place for all numbers)
- `game/src/rng.js` — seeded random
- `game/src/audio.js` — synthesized sound effects
- `game/src/input.js` — keyboard + mouse
- `game/src/physics.js` — players, ball, tackles, keeper saves
- `game/src/ai.js` — role FSMs, passing choices
- `game/src/match.js` — match flow: kickoff, clock, goals, halves, stats
- `game/src/crowd.js` — stands, confetti, particles
- `game/src/render.js` — everything drawn
- `game/src/shots.js` — deterministic staging for the four screenshots
- `game/src/main.js` — boot + fixed-step loop

## Run it

`node serve.ts`, then open http://localhost:8080. `?seed=N` fixes the
match; `?shot=start|attack|goal|end` stages a screenshot scene.
