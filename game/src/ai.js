// ai.js — the brains. Every outfield player is a small FSM (hold, chase,
// press, support, attack, recover) fed by one perception pass, and the
// keeper is his own FSM (line, track, rush, dive). Layers stay separate:
// perceive writes facts, decide picks an intent, steer turns it into a
// velocity. Hysteresis on every threshold so nobody flickers between states.
import { AI, PITCH, PLAYER } from './config.js';
import { angleTo, clamp, dist } from './rng.js';

const ROLES = {
  GK: { home: [0.045, 0.5] },
  DF: { home: [0.24, 0.28] },
  DF2: { home: [0.24, 0.72] },
  MF: { home: [0.46, 0.5] },
  FW: { home: [0.68, 0.5] },
};

// Home spot for a role, mirrored for the team that attacks left.
export function homeSpot(p, teamAttacksRight) {
  const def = ROLES[p.role] || ROLES.MF;
  let fx = def.home[0];
  if (!teamAttacksRight) fx = 1 - fx;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + def.home[1] * PITCH.h,
  };
}

function goalX(team, attacksRight) {
  // The goal this team DEFENDS.
  return attacksRight ? PITCH.x : PITCH.x + PITCH.w;
}
function attackX(team, attacksRight) {
  return attacksRight ? PITCH.x + PITCH.w : PITCH.x;
}
function goalY() { return PITCH.y + PITCH.h / 2; }

function setState(p, s, now) {
  if (p.state !== s) { p.state = s; p.stateTime = 0; }
}
function steerTo(p, x, y, speed, sprint) {
  const d = dist(p.x, p.y, x, y);
  if (d < 6) { p.desiredVx = 0; p.desiredVy = 0; return; }
  const sp = speed * Math.min(1, d / 40 + 0.25);
  const a = angleTo(p.x, p.y, x, y);
  p.desiredVx = Math.cos(a) * sp;
  p.desiredVy = Math.sin(a) * sp;
  p.sprinting = !!sprint && p.stamina > 12;
}

// The ball's owner team, or -1 when loose. Written by match.js each tick.
export function createBrain(rng) {
  let thinkAt = 0;
  return {
    // Decide every AI player's intent. `ctl` is the human-controlled player
    // (null in demo mode); it is skipped. `ball` carries owner/lastTouch.
    update(players, ball, now, dt, ctl, teamsAttackRight) {
      thinkAt -= dt;
      if (thinkAt > 0) return;               // perception runs at AI.thinkHz
      thinkAt = 1 / AI.thinkHz;
      const carrier = ball.owner;
      const carrierTeam = carrier ? carrier.team : -1;
      for (const p of players) {
        if (p === ctl) continue;
        p.stateTime += dt;
        if (p.role === 'GK') keeperThink(p, ball, now, teamsAttackRight);
        else fieldThink(p, ball, carrier, carrierTeam, players, now, teamsAttackRight);
      }
    },
  };
}

function keeperThink(p, ball, now, teamsAttackRight) {
  const attacksRight = teamsAttackRight[p.team];
  const gx = goalX(p.team, attacksRight);
  const gy = goalY();
  const dir = attacksRight ? 1 : -1;         // out of the goal, onto the pitch
  const ballD = dist(p.x, p.y, ball.x, ball.y);
  const shotComing = ball.owner == null
    && Math.hypot(ball.vx, ball.vy) > 260
    && Math.sign(ball.vx) === -dir
    && Math.abs(ball.y - gy) < PITCH.goalHalf + 60;
  if (shotComing && ballD < 320) {
    setState(p, 'dive', now);
    // Rush the intercept point on the ball's line, not the ball itself.
    const t = clamp((gx - ball.x) / (ball.vx || 1), 0, 0.6);
    const ix = ball.x + ball.vx * t;
    const iy = clamp(ball.y + ball.vy * t, gy - PITCH.goalHalf, gy + PITCH.goalHalf);
    steerTo(p, ix, iy, PLAYER.sprintSpeed, true);
    return;
  }
  if (ball.owner == null && ballD < AI.keeperRush && Math.sign(ball.x - gx) === dir) {
    setState(p, 'rush', now);
    steerTo(p, ball.x, ball.y, PLAYER.sprintSpeed, true);
    return;
  }
  setState(p, 'line', now);
  // Track the ball along the line: shadow its y, squashed toward the centre.
  const ty = gy + (ball.y - gy) * 0.42;
  const tx = gx + dir * AI.keeperLine;
  steerTo(p, tx, ty, PLAYER.speed * 0.85, false);
}

function fieldThink(p, ball, carrier, carrierTeam, players, now, teamsAttackRight) {
  const attacksRight = teamsAttackRight[p.team];
  const ax = attackX(p.team, attacksRight);
  const gx = goalX(p.team, attacksRight);
  const gy = goalY();
  const home = homeSpot(p, attacksRight);
  const myTeamHasIt = carrierTeam === p.team;
  const ballD = dist(p.x, p.y, ball.x, ball.y);
  const loose = carrier == null;

  // --- I have the ball: dribble toward goal, shoot or pass when it is on.
  if (carrier === p) {
    const goalD = dist(p.x, p.y, ax, gy);
    const ang = Math.abs(angleTo(p.x, p.y, ax, gy) - p.face);
    if (p.role === 'FW' || p.role === 'MF') {
      if (goalD < AI.shootRange && Math.cos(ang) > -0.2) {
        setState(p, 'attack', now);
        steerTo(p, ax, gy + (p.y > gy ? -26 : 26), PLAYER.speed, false);
        return;
      }
    }
    setState(p, 'attack', now);
    // Dribble up the pitch, veering away from the nearest opponent.
    let tx = p.x + (attacksRight ? 1 : -1) * 90;
    let ty = p.y + (gy - p.y) * 0.18;
    let nearest = null; let nd = Infinity;
    for (const o of players) {
      if (o.team === p.team) continue;
      const d = dist(p.x, p.y, o.x, o.y);
      if (d < nd) { nd = d; nearest = o; }
    }
    if (nearest && nd < 70) ty += (p.y < nearest.y ? -52 : 52);
    steerTo(p, clamp(tx, PITCH.x + 20, PITCH.x + PITCH.w - 20), clamp(ty, PITCH.y + 24, PITCH.y + PITCH.h - 24), PLAYER.speed, nd < 60);
    return;
  }

  // --- My team has it: support. Forwards make runs, mids find lanes.
  if (myTeamHasIt) {
    setState(p, 'support', now);
    const fx = attacksRight ? 1 : -1;
    let sx = home.x; let sy = home.y;
    if (p.role === 'FW') {
      // Run in behind: push past the last defender, toward the far post.
      sx = carrier.x + fx * 150;
      sy = gy + (p.number % 2 === 0 ? -64 : 64);
    } else if (p.role === 'MF') {
      sx = carrier.x + fx * 90;
      sy = clamp(carrier.y + (p.number % 2 === 0 ? -110 : 110), PITCH.y + 40, PITCH.y + PITCH.h - 40);
    } else {
      // Defenders hold shape, goalside of the ball.
      sx = Math.min(home.x, carrier.x - fx * 40);
    }
    steerTo(p, clamp(sx, PITCH.x + 16, PITCH.x + PITCH.w - 16), clamp(sy, PITCH.y + 20, PITCH.y + PITCH.h - 20), PLAYER.speed * 0.9, false);
    return;
  }

  // --- They have it (or it is loose): press or hold shape.
  const isClosest = nearestOutfielder(players, p.team, ball) === p;
  if (loose) {
    // Loose ball: the closest outfielder chases, the rest hold.
    if (isClosest) {
      setState(p, 'chase', now);
      steerTo(p, ball.x, ball.y, PLAYER.sprintSpeed, true);
    } else {
      setState(p, 'recover', now);
      steerTo(p, home.x, home.y, PLAYER.speed * 0.85, false);
    }
    return;
  }
  // Opponent has it: press only inside the enter radius, keep pressing
  // until it leaves the exit radius (hysteresis), then drop back goalside.
  if (p.state === 'press') {
    if (ballD > AI.pressExit) { setState(p, 'recover', now); }
  } else if (isClosest && ballD < AI.pressEnter) {
    setState(p, 'press', now);
  }
  if (p.state === 'press') {
    steerTo(p, ball.x, ball.y, PLAYER.sprintSpeed, ballD > 60);
    return;
  }
  // Shape: stay goalside of the ball, between it and our goal.
  setState(p, 'recover', now);
  const sx = clamp(home.x * 0.55 + ball.x * 0.45, PITCH.x + 16, PITCH.x + PITCH.w - 16);
  const sy = clamp(home.y * 0.6 + ball.y * 0.4, PITCH.y + 20, PITCH.y + PITCH.h - 20);
  steerTo(p, sx, sy, PLAYER.speed * 0.9, false);
}

function nearestOutfielder(players, team, ball) {
  let best = null; let bd = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// --- Passing choices, used by match.js for both AI and the human pass key.

// Best teammate to pass to from `from`: the one most in the aim direction
// (or, with no aim, the most open teammate up the pitch).
export function choosePass(from, players, aimX, aimY) {
  const team = from.team;
  const mates = players.filter((q) => q.team === team && q !== from && q.role !== 'GK');
  if (!mates.length) return null;
  let best = null; let bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - from.x; const dy = m.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    let score = -d * 0.4;
    if (aimX !== undefined) {
      const ax = aimX - from.x; const ay = aimY - from.y;
      const al = Math.hypot(ax, ay) || 1;
      score += ((dx * ax + dy * ay) / (d * al)) * 320;
    }
    // Prefer forward progress and open lanes (few opponents nearby).
    const fwd = (m.x - from.x) * (team === 0 ? 1 : -1);
    score += fwd * 0.35;
    let crowd = 0;
    for (const o of players) if (o.team !== team) crowd += Math.max(0, 90 - dist(m.x, m.y, o.x, o.y));
    score -= crowd * 0.5;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

// A through-ball: lead the receiver toward goal instead of hitting his feet.
export function throughTarget(receiver, attacksRight) {
  const fx = attacksRight ? 1 : -1;
  return {
    x: clamp(receiver.x + fx * 55, PITCH.x + 12, PITCH.x + PITCH.w - 12),
    y: clamp(receiver.y + (receiver.y - (PITCH.y + PITCH.h / 2)) * 0.1, PITCH.y + 16, PITCH.y + PITCH.h - 16),
  };
}

