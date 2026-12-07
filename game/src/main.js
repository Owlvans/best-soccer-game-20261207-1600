// main.js — boot and the one loop. Input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast
// one), and the renderer paints what is there. The game moves between six
// screens: title, kickoff, play, goal, halftime and full time.
//
// ?seed=N fixes the match. ?shot=start|attack|goal|end stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { createRandom } from './rng.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createMatch } from './match.js';
import { createCrowd } from './crowd.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { PITCH } from './config.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.5;   // slow frames (software rendering) still catch up

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const rng = createRandom(seed);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const input = createInput(canvas);
const crowd = createCrowd(rng);
const match = createMatch(rng, audio);
const renderer = createRenderer(canvas, crowd);

// Debug hook for the playtest driver (and curious players): the live match.
window.__derby = { match, crowd, seed };

function fireGoalEffects() {
  // The ball went in on the end the scoring team attacks.
  const scorer = match.lastGoal.team;
  const gx = match.attacksRight[scorer] ? PITCH.x + PITCH.w : PITCH.x;
  const gy = PITCH.y + PITCH.h / 2;
  crowd.excite(1);
  crowd.goalBanner('GOAL!');
  crowd.confetti(gx - (match.attacksRight[scorer] ? 40 : -40), gy - 60, 110);
  crowd.confetti(gx - (match.attacksRight[scorer] ? 40 : -40), gy + 60, 60);
}

if (shot) {
  // Screenshot mode: one frozen, deterministic frame.
  stageShot(match, crowd, shot);
  renderer.render(match, crowd, 0.6);
  renderer.render(match, crowd, 0.6);
  window.__shotReady = true;
} else {
  let last = performance.now();
  let acc = 0;
  let seenGoalAt = null;
  let seenMessage = '';

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    input.update();
    if (input.pausePressed() && match.state !== 'title' && match.state !== 'fulltime') {
      match.paused = !match.paused;
    }
    if (!match.paused) {
      acc += elapsed;
      while (acc >= STEP) {
        match.update(STEP, input);
        crowd.update(STEP, match.now);
        // A fast ball leaves a readable trail.
        const speed = Math.hypot(match.ball.vx, match.ball.vy);
        if (!match.ball.owner && speed > 300) crowd.addTrail(match.ball.x, match.ball.y);
        // Goal just happened: fire the crowd once.
        if (match.lastGoal && match.lastGoal.at !== seenGoalAt) {
          seenGoalAt = match.lastGoal.at;
          fireGoalEffects();
        }
        // Keeper save: a smaller cheer, once, when the message appears.
        if (match.message !== seenMessage) {
          seenMessage = match.message;
          if (match.message === 'SAVED!') crowd.excite(0.4);
        }
        acc -= STEP;
      }
    }
    renderer.render(match, crowd, match.now);
    const mm = String(Math.floor(match.clock)).padStart(2, '0');
    const ss = String(Math.floor((match.clock % 1) * 60)).padStart(2, '0');
    status.textContent = `Derby Lights. Ember ${match.score[0]}, Harbour ${match.score[1]}. ${mm}:${ss}.`;
    input.endFrame();
  }
  requestAnimationFrame(frame);
}
