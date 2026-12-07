// physics.js — the ball and the bodies. One step advances everything in fixed
// 1/60 s slices: players accelerate toward their desired velocity, the ball
// rolls with friction and a little height (z) when it is struck hard, and the
// pitch walls bounce it back except inside a goal mouth, where a goal is a
// goal. Tackles are decided here too: a defender pressed onto the carrier
// for a short hold wins the ball.
import { BALL, PITCH, PLAYER } from './config.js';
import { clamp, dist } from './rng.js';

export function createBall() {
  return { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: -1 };
}

export function createPlayer(team, role, x, y, number) {
  return {
    team, role, number,
    x, y, vx: 0, vy: 0,
    face: team === 0 ? 0 : Math.PI,   // direction the player is looking
    stamina: PLAYER.staminaMax,
    sprinting: false,
    // AI blackboard (ai.js writes, physics only reads desired velocity).
    tx: x, ty: y, desiredVx: 0, desiredVy: 0,
    state: 'hold',
    stateTime: 0,
    pressTime: 0, tackleAt: 0,
    hasBall: false,
    runPhase: Math.random() * Math.PI * 2,
  };
}

// Move one player toward its desired velocity with acceleration, then integrate.
export function stepPlayer(p, dt) {
  const tired = p.stamina < 25 ? PLAYER.lowStaminaSpeed : 1;
  const wantX = p.desiredVx * tired;
  const wantY = p.desiredVy * tired;
  const ax = clamp(wantX - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  const ay = clamp(wantY - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  p.vx += ax; p.vy += ay;
  p.x += p.vx * dt; p.y += p.vy * dt;
  // Keep bodies on the pitch; a keeper may step a little behind his own
  // line into the goal mouth, nobody else leaves the grass.
  const m = PLAYER.radius + 2;
  let minX = PITCH.x + m;
  let maxX = PITCH.x + PITCH.w - m;
  if (p.role === 'GK') {
    if (p.team === 0) minX = PITCH.x - PITCH.goalDepth + 6;
    else maxX = PITCH.x + PITCH.w + PITCH.goalDepth - 6;
  }
  p.x = clamp(p.x, minX, maxX);
  p.y = clamp(p.y, PITCH.y + m, PITCH.y + PITCH.h - m);
  if (Math.hypot(p.vx, p.vy) > 12) p.face = Math.atan2(p.vy, p.vx);
  p.runPhase += Math.hypot(p.vx, p.vy) * dt * 0.055;
  // Stamina: sprinting drains, everything else regains.
  if (p.sprinting && Math.hypot(p.vx, p.vy) > 60) {
    p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  } else {
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  }
}

// Gentle separation so players never stack on one spot. O(n^2) is fine at 10.
export function separate(players, dt) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i]; const b = players[j];
      const d = dist(a.x, a.y, b.x, b.y);
      const min = PLAYER.radius * 2 + 2;
      if (d > 0.01 && d < min) {
        const push = ((min - d) / 2) * Math.min(1, dt * 10);
        const nx = (b.x - a.x) / d; const ny = (b.y - a.y) / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

// Roll the ball. Returns 'goal-left' / 'goal-right' when it crosses a line
// inside the mouth low enough to count, else null. Walls bounce it back.
export function stepBall(ball, dt, onBounce) {
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp; ball.vy *= damp;
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 520 * dt;           // gravity on the little height axis
    ball.z += ball.vz * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx *= BALL.maxSpeed / speed; ball.vy *= BALL.maxSpeed / speed;
  }
  const cy = PITCH.y + PITCH.h / 2;
  const inMouth = Math.abs(ball.y - cy) < PITCH.goalHalf - BALL.radius;
  // Left line.
  if (ball.x - BALL.radius < PITCH.x) {
    if (inMouth && ball.z < 26) return 'goal-left';
    ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * BALL.bounce;
    if (onBounce) onBounce();
  }
  // Right line.
  if (ball.x + BALL.radius > PITCH.x + PITCH.w) {
    if (inMouth && ball.z < 26) return 'goal-right';
    ball.x = PITCH.x + PITCH.w - BALL.radius; ball.vx = -Math.abs(ball.vx) * BALL.bounce;
    if (onBounce) onBounce();
  }
  if (ball.y - BALL.radius < PITCH.y) {
    ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * BALL.bounce;
    if (onBounce) onBounce();
  }
  if (ball.y + BALL.radius > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h - BALL.radius; ball.vy = -Math.abs(ball.vy) * BALL.bounce;
    if (onBounce) onBounce();
  }
  return null;
}

// Glue the ball to its carrier's feet, a dribble offset ahead of them.
export function dribble(ball, carrier) {
  ball.x = carrier.x + Math.cos(carrier.face) * PLAYER.dribbleOffset;
  ball.y = carrier.y + Math.sin(carrier.face) * PLAYER.dribbleOffset;
  ball.vx = carrier.vx; ball.vy = carrier.vy;
  ball.z = 0; ball.vz = 0;
}

// Strike the ball from `from` toward an angle with a speed and some height.
export function strike(ball, from, angle, speed, rise) {
  ball.owner = null;
  ball.x = from.x + Math.cos(angle) * (PLAYER.radius + BALL.radius + 2);
  ball.y = from.y + Math.sin(angle) * (PLAYER.radius + BALL.radius + 2);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.z = 0;
  ball.vz = rise || 0;
  ball.lastTouch = from.team;
}

// A defender glued to the carrier wins the ball after a short hold.
export function tackleCheck(players, ball, now, onSteal) {
  if (!ball.owner) return;
  const carrier = ball.owner;
  for (const p of players) {
    if (p.team === carrier.team) continue;
    if (now < p.tackleAt) continue;
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    if (d < PLAYER.tackleRange + PLAYER.radius) {
      p.pressTime += 1 / 60;
      if (p.pressTime >= PLAYER.tackleHold) {
        p.pressTime = 0;
        p.tackleAt = now + PLAYER.tackleCooldown;
        onSteal(p);
        return;
      }
    } else {
      p.pressTime = 0;
    }
  }
}

// Who is closest to the ball on a team (used for switching control).
export function nearestToBall(players, team, ball) {
  let best = null; let bd = Infinity;
  for (const p of players) {
    if (p.team !== team) continue;
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
