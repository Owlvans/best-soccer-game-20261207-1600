// shots.js — deterministic staging for the four screenshots. Each shot sets
// the match, the ball and the crowd to one exact moment, then main.js paints
// it twice and raises window.__shotReady. Nothing here runs the loop: the
// frame is frozen, so the capture is the same every run for a given seed.
import { PITCH } from './config.js';
import { homeSpot } from './ai.js';
import { clamp } from './rng.js';

const CX = PITCH.x + PITCH.w / 2;
const CY = PITCH.y + PITCH.h / 2;

function placeFormation(match, attacksRight) {
  for (const p of match.players) {
    const spot = homeSpot(p, attacksRight[p.team]);
    p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0;
    p.face = p.team === 0 ? 0 : Math.PI;
    p.desiredVx = 0; p.desiredVy = 0;
  }
}

function setScore(match, a, b, clock, half) {
  match.score = [a, b];
  match.clock = clock;
  match.half = half;
}

export function stageShot(match, crowd, shot) {
  const ball = match.ball;
  match.message = '';
  match.messageT = 0;
  match.charging = false;
  match.charge = 0;
  match.trauma = 0;
  match.hitStop = 0;
  crowd.banner = '';
  crowd.bannerT = 0;
  crowd.excitement = 0;
  crowd.particles = [];
  crowd.trail = [];

  if (shot === 'start') {
    // Cover: kickoff, full pitch, both teams in formation, 0-0, 00:00.
    match.attacksRight = [true, false];
    placeFormation(match, match.attacksRight);
    const taker = match.players.find((p) => p.team === 0 && p.role === 'FW');
    taker.x = CX - 26; taker.y = CY;
    ball.x = CX; ball.y = CY; ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
    ball.owner = taker; ball.lastTouch = 0;
    taker.hasBall = true;
    match.controlled = taker;
    setScore(match, 0, 0, 0, 1);
    match._setState('play', 0);
    // No banner on the cover: the kickoff formation, the ball on the spot
    // and the centre circle must all read without anything over them.
    match.message = ''; match.messageT = 0;
    return;
  }

  if (shot === 'attack') {
    // Mid-play: Ember building an attack, a pass travelling to the striker,
    // Harbour's defenders pressing, the keeper set. 0-0, 34th minute.
    match.attacksRight = [true, false];
    placeFormation(match, match.attacksRight);
    const mf = match.players.find((p) => p.team === 0 && p.role === 'MF');
    const fw = match.players.find((p) => p.team === 0 && p.role === 'FW');
    const df = match.players.find((p) => p.team === 1 && p.role === 'DF');
    const df2 = match.players.find((p) => p.team === 1 && p.role === 'DF2');
    const gk = match.players.find((p) => p.team === 1 && p.role === 'GK');
    mf.x = 780; mf.y = 400; mf.face = 0.1;
    fw.x = 1010; fw.y = 300; fw.face = 0;
    df.x = 950; df.y = 330; df.face = Math.PI;
    df2.x = 900; df2.y = 430; df2.face = Math.PI;
    gk.x = PITCH.x + PITCH.w - 26; gk.y = CY + 18;
    // The pass is in the air: ball travelling from the midfielder to the
    // striker, with a visible trail behind it.
    ball.owner = null; ball.lastTouch = 0;
    ball.x = 830; ball.y = 385; ball.vx = 430; ball.vy = -95; ball.z = 0; ball.vz = 0;
    for (let i = 1; i <= 14; i++) {
      crowd.trail.push({ x: 830 - i * 9, y: 385 + i * 2.1, life: 0.28 - i * 0.012, max: 0.28 });
    }
    match.controlled = fw;
    setScore(match, 0, 0, 34.2, 1);
    match._setState('play', 0);
    return;
  }

  if (shot === 'goal') {
    // The moment: Ember's shot has beaten the keeper, the ball is over the
    // line, the crowd is up and the GOAL banner is out. 1-0, 35th minute.
    match.attacksRight = [true, false];
    placeFormation(match, match.attacksRight);
    const fw = match.players.find((p) => p.team === 0 && p.role === 'FW');
    const gk = match.players.find((p) => p.team === 1 && p.role === 'GK');
    const df = match.players.find((p) => p.team === 1 && p.role === 'DF');
    fw.x = 1060; fw.y = 330; fw.face = 0;
    gk.x = PITCH.x + PITCH.w - 8; gk.y = CY + 42;
    df.x = 1040; df.y = 420; df.face = Math.PI;
    ball.owner = null; ball.lastTouch = 0;
    ball.x = PITCH.x + PITCH.w - 6; ball.y = CY - 20; ball.vx = 520; ball.vy = -40;
    ball.z = 8; ball.vz = 0;
    for (let i = 1; i <= 10; i++) {
      crowd.trail.push({ x: ball.x - i * 11, y: ball.y + i * 1.2, life: 0.28 - i * 0.015, max: 0.28 });
    }
    match.controlled = fw;
    setScore(match, 1, 0, 34.8, 1);
    match.lastGoal = { team: 0, minute: 34.8, at: 0 };
    match._setState('goal', 0.6);
    crowd.excitement = 1;
    crowd.goalBanner('GOAL!');
    // The frozen frame never ticks the banner, so park it at full alpha
    // (its fade-in term is zero at the fresh 2.6 s value).
    crowd.bannerT = 2.0;
    crowd.confetti(PITCH.x + PITCH.w - 40, CY - 60, 110);
    crowd.confetti(PITCH.x + PITCH.w - 40, CY + 60, 60);
    return;
  }

  if (shot === 'end') {
    // Full time: the final score and the stats table. Ember win the derby 2-1.
    match.attacksRight = [false, true];
    placeFormation(match, match.attacksRight);
    ball.x = CX; ball.y = CY; ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
    ball.owner = null; ball.lastTouch = 0;
    setScore(match, 2, 1, 90, 2);
    match.stats.shots = [9, 6];
    match.stats.passes = [41, 35];
    match.stats.completed = [33, 27];
    match.stats.saves = [2, 3];
    match.stats.possession = [98, 82];
    match.lastGoal = { team: 0, minute: 81.4, at: 0 };
    match._setState('fulltime', 2);
    // No message pill: the full-time screen already says FULL TIME, and
    // the pill would sit on top of the stats table.
    match.message = ''; match.messageT = 0;
    return;
  }

  // Unknown shot name: fall back to the kickoff cover.
  stageShot(match, crowd, 'start');
}
