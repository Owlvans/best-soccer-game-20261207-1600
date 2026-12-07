// match.js — the match itself: formations, kickoff, clock, goals, halves,
// possession and control switching, and every ball action (pass, shoot,
// tackle, keeper save). The renderers only paint what this file decides.
import { AI, BALL, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { createBrain, choosePass, homeSpot, throughTarget } from './ai.js';
import {
  createBall, createPlayer, dribble, nearestToBall, separate,
  stepBall, stepPlayer, strike, tackleCheck,
} from './physics.js';
import { clamp, dist, angleTo } from './rng.js';

export const STATE_TITLE = 'title';
export const STATE_KICKOFF = 'kickoff';
export const STATE_PLAY = 'play';
export const STATE_GOAL = 'goal';
export const STATE_HALFTIME = 'halftime';
export const STATE_FULLTIME = 'fulltime';

const FORMATION = [
  ['GK', 1], ['DF', 2], ['DF2', 3], ['MF', 8], ['FW', 9],
];

export function createMatch(rng, audio) {
  const brain = createBrain(rng);
  const ball = createBall();
  const players = [];
  for (let t = 0; t < 2; t++) {
    for (const [role, num] of FORMATION) {
      const spot = homeSpot({ role }, TEAMS[t].attacksRight);
      players.push(createPlayer(t, role, spot.x, spot.y, num));
    }
  }

  const m = {
    rng, audio, ball, players,
    state: STATE_TITLE,
    stateT: 0,
    paused: false,
    half: 1,
    attacksRight: [true, false],      // team 0 attacks right in half 1
    score: [0, 0],
    clock: 0,                          // match-minutes 0..90
    controlled: null,
    charge: 0,                         // human shot charge 0..1
    charging: false,
    trauma: 0,
    hitStop: 0,
    lastGoal: null,
    stats: {
      shots: [0, 0], passes: [0, 0], completed: [0, 0],
      possession: [0, 0], saves: [0, 0],
    },
    titleT: 0,
    lastInputAt: -10,
    aiDecideAt: 0,
    goalScorer: null,
    message: '',
    messageT: 0,
    now: 0,
  };

  function resetPositions(kickoffTeam) {
    const cx = PITCH.x + PITCH.w / 2;
    const cy = PITCH.y + PITCH.h / 2;
    for (const p of players) {
      const spot = homeSpot(p, m.attacksRight[p.team]);
      p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0;
      p.stamina = PLAYER.staminaMax;
      p.desiredVx = 0; p.desiredVy = 0; p.state = 'hold'; p.pressTime = 0;
    }
    // Kickoff: the taker stands on the ball at centre.
    const taker = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    taker.x = cx - (m.attacksRight[kickoffTeam] ? 26 : -26);
    taker.y = cy;
    ball.x = cx; ball.y = cy; ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
    ball.owner = taker; ball.lastTouch = kickoffTeam;
    taker.hasBall = true;
    m.controlled = kickoffTeam === 0 ? taker : nearestToBall(players, 0, ball);
  }

  function startKickoff(kickoffTeam) {
    resetPositions(kickoffTeam);
    m.state = STATE_KICKOFF; m.stateT = 0;
    m.message = m.half === 1 ? 'KICK OFF' : 'SECOND HALF';
    m.messageT = MATCH.kickoffSeconds;
  }

  function goalScored(side) {
    // side: 'goal-left' means the ball crossed the LEFT line, so team 1
    // (attacking left in half 1... no: whoever attacks that end) scored.
    // Score for the team attacking the end the ball entered.
    const scorer = side === 'goal-left'
      ? (m.attacksRight[0] ? 1 : 0)
      : (m.attacksRight[0] ? 0 : 1);
    // Keeper save: if the defending keeper is on the ball as it crosses,
    // he claws it away instead.
    const conceding = 1 - scorer;
    const keeper = players.find((p) => p.team === conceding && p.role === 'GK');
    if (keeper && dist(keeper.x, keeper.y, ball.x, ball.y) < 34 && ball.z < 20) {
      m.stats.saves[conceding]++;
      audio.save();
      const away = angleTo(ball.x, ball.y, PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2)
        + (rng() - 0.5) * 0.9;
      ball.vx = Math.cos(away) * 460; ball.vy = Math.sin(away) * 460;
      ball.vz = 90; ball.owner = null; ball.lastTouch = conceding;
      m.message = 'SAVED!'; m.messageT = 1.1;
      return false;
    }
    m.score[scorer]++;
    m.lastGoal = { team: scorer, minute: m.clock, at: m.now };
    m.state = STATE_GOAL; m.stateT = 0;
    m.trauma = 1; m.hitStop = 0.1;
    audio.cheer();
    m.message = 'GOAL!'; m.messageT = MATCH.goalSeconds;
    return true;
  }

  function doPass(from, aimX, aimY) {
    const mate = choosePass(from, players, aimX, aimY);
    if (!mate) return false;
    const lead = mate.role === 'FW'
      ? throughTarget(mate, m.attacksRight[from.team])
      : { x: mate.x + mate.vx * 0.22, y: mate.y + mate.vy * 0.22 };
    const ang = angleTo(from.x, from.y, lead.x, lead.y);
    const speed = mate.role === 'FW' ? BALL.throughSpeed : BALL.passSpeed;
    strike(ball, from, ang, speed, 0);
    ball.lastTouch = from.team;
    from.hasBall = false;
    m.stats.passes[from.team]++;
    m.stats._passTarget = mate;
    m.stats._passTeam = from.team;
    audio.pass();
    return true;
  }

  function doShoot(from, charge) {
    const attacksRight = m.attacksRight[from.team];
    const gx = attacksRight ? PITCH.x + PITCH.w : PITCH.x;
    const gy = PITCH.y + PITCH.h / 2;
    // Placement: aim at the far post by default; the mover nudges it.
    const aimY = clamp(gy + (from.y > gy ? -1 : 1) * (PITCH.goalHalf - 18), gy - PITCH.goalHalf + 14, gy + PITCH.goalHalf - 14);
    const ang = angleTo(from.x, from.y, gx, aimY);
    const power = BALL.shootMin + (BALL.shootMax - BALL.shootMin) * charge;
    strike(ball, from, ang, power, BALL.shootRise * charge);
    ball.lastTouch = from.team;
    from.hasBall = false;
    m.stats.shots[from.team]++;
    m.trauma = Math.max(m.trauma, 0.35);
    m.hitStop = Math.max(m.hitStop, 0.045);
    audio.kick(charge);
  }

  // AI with the ball: shoot when it is on, pass when pressed, else dribble.
  function aiBallAction(p) {
    const attacksRight = m.attacksRight[p.team];
    const gx = attacksRight ? PITCH.x + PITCH.w : PITCH.x;
    const gy = PITCH.y + PITCH.h / 2;
    const goalD = dist(p.x, p.y, gx, gy);
    const ang = angleTo(p.x, p.y, gx, gy);
    const facing = Math.abs(((ang - p.face + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (goalD < AI.shootRange && facing < 0.9) {
      const charge = clamp(1 - goalD / (AI.shootRange * 1.6), 0.35, 1);
      doShoot(p, charge);
      return;
    }
    let nearest = Infinity;
    for (const o of players) {
      if (o.team === p.team) continue;
      nearest = Math.min(nearest, dist(p.x, p.y, o.x, o.y));
    }
    if (nearest < 46) doPass(p, gx, gy);
  }

  function pickControlled() {
    // Control the outfielder nearest the ball on the human team; when the
    // other team has it, that is the closest presser.
    m.controlled = nearestToBall(players, 0, ball);
  }

  function update(dt, input) {
    m.now += dt;
    if (m.hitStop > 0) { m.hitStop -= dt; return; }
    m.trauma = Math.max(0, m.trauma - 1.35 * dt);
    if (m.messageT > 0) m.messageT -= dt;

    const humanActive = input && (input.move.x !== 0 || input.move.y !== 0
      || input.sprintHeld() || input.passPressed() || input.shootHeld()
      || input.shootPressed());
    if (humanActive) m.lastInputAt = m.now;

    switch (m.state) {
      case STATE_TITLE: {
        m.titleT += dt;
        // The match starts on its own so any load reaches live play.
        if ((input && input.confirmPressed()) || m.titleT > MATCH.titleAutoStart) {
          audio.unlock();
          m.half = 1; m.clock = 0; m.score = [0, 0];
          m.stats = { shots: [0, 0], passes: [0, 0], completed: [0, 0], possession: [0, 0], saves: [0, 0] };
          m.attacksRight = [true, false];
          startKickoff(0);
        }
        break;
      }
      case STATE_KICKOFF: {
        m.stateT += dt;
        idleDrift(dt);
        if (m.stateT >= MATCH.kickoffSeconds) { m.state = STATE_PLAY; m.stateT = 0; audio.whistle(false); }
        break;
      }
      case STATE_PLAY: {
        m.stateT += dt;
        m.clock += MATCH.clockRate * dt;
        if (m.clock >= 45 && m.half === 1) {
          m.half = 2; m.state = STATE_HALFTIME; m.stateT = 0;
          m.attacksRight = [false, true];
          audio.whistle(true);
          m.message = 'HALF TIME'; m.messageT = MATCH.halftimeSeconds;
          break;
        }
        if (m.clock >= 90) {
          m.state = STATE_FULLTIME; m.stateT = 0;
          audio.whistle(true);
          // The full-time screen carries the words; the banner only flashes
          // briefly so it never sits on the stats table.
          m.message = 'FULL TIME'; m.messageT = 2.0;
          break;
        }
        playTick(dt, input);
        break;
      }
      case STATE_GOAL: {
        m.stateT += dt;
        idleDrift(dt);
        if (m.stateT >= MATCH.goalSeconds) {
          // The conceding team kicks off.
          startKickoff(1 - m.lastGoal.team);
        }
        break;
      }
      case STATE_HALFTIME: {
        m.stateT += dt;
        idleDrift(dt);
        if (m.stateT >= MATCH.halftimeSeconds) startKickoff(1);
        break;
      }
      case STATE_FULLTIME: {
        m.stateT += dt;
        if (input && input.confirmPressed() && m.stateT > 1.2) {
          m.state = STATE_TITLE; m.stateT = 0; m.titleT = 0;
          m.message = ''; m.lastGoal = null;
        }
        break;
      }
      default: break;
    }
  }

  // Players mill about a little during stoppages so the scene stays alive.
  function idleDrift(dt) {
    for (const p of players) {
      p.desiredVx = Math.sin(m.now * 0.7 + p.number) * 6;
      p.desiredVy = Math.cos(m.now * 0.5 + p.number * 2) * 6;
      stepPlayer(p, dt);
    }
    separate(players, dt);
  }

  function playTick(dt, input) {
    const humanDrives = input && (m.now - m.lastInputAt < 0.5);
    const ctl = humanDrives ? m.controlled : null;
    brain.update(players, ball, m.now, dt, ctl, m.attacksRight);

    // The human's player: input steers; otherwise the brain steers him too.
    const c = m.controlled;
    if (c && ball.owner !== c) c.hasBall = false;
    if (c) {
      if (humanDrives && input) {
        const sp = input.sprintHeld() ? PLAYER.sprintSpeed : PLAYER.speed;
        c.desiredVx = input.move.x * sp;
        c.desiredVy = input.move.y * sp;
        c.sprinting = input.sprintHeld() && (input.move.x !== 0 || input.move.y !== 0);
      }
      // Pass / shoot from the human.
      if (humanDrives && input && ball.owner === c) {
        if (input.passPressed()) {
          const aimX = input.mouse.clicked ? input.mouse.x : (c.x + input.move.x * 100 || c.x + Math.cos(c.face) * 100);
          const aimY = input.mouse.clicked ? input.mouse.y : (c.y + input.move.y * 100 || c.y + Math.sin(c.face) * 100);
          if (doPass(c, aimX, aimY)) pickControlled();
        }
        if (input.shootHeld()) { m.charging = true; m.charge = Math.min(1, m.charge + dt / 0.7); }
        else if (m.charging) {
          doShoot(c, Math.max(0.25, m.charge));
          m.charging = false; m.charge = 0;
          pickControlled();
        }
      } else {
        m.charging = false; m.charge = 0;
      }
    }

    // AI with the ball decides what to do with it.
    m.aiDecideAt -= dt;
    if (ball.owner && ball.owner !== c && m.aiDecideAt <= 0) {
      m.aiDecideAt = 0.45;
      aiBallAction(ball.owner);
    }

    // Step everyone.
    for (const p of players) stepPlayer(p, dt);
    separate(players, dt);

    // Possession clock.
    if (ball.owner) m.stats.possession[ball.owner.team] += dt;

    // Loose-ball pickup.
    if (!ball.owner) {
      const speed = Math.hypot(ball.vx, ball.vy);
      for (const p of players) {
        const reach = p.role === 'GK' ? 22 : 16;
        if (speed < 300 && dist(p.x, p.y, ball.x, ball.y) < reach + BALL.radius) {
          const prev = m.stats._passTeam;
          if (m.stats._passTarget === p && prev !== undefined && prev === p.team) {
            m.stats.completed[p.team]++;
          }
          m.stats._passTarget = null;
          ball.owner = p; p.hasBall = true;
          if (p.team === 0) m.controlled = p;
          break;
        }
      }
    }

    // Dribble glue or free roll.
    if (ball.owner) {
      dribble(ball, ball.owner);
    } else {
      const goal = stepBall(ball, dt, () => audio.bounce());
      if (goal) {
        if (goalScored(goal)) {
          // Kickoff reset happens when the goal scene ends.
        }
      }
    }

    // Tackles.
    tackleCheck(players, ball, m.now, (thief) => {
      if (ball.owner) ball.owner.hasBall = false;
      ball.owner = thief; thief.hasBall = true;
      ball.lastTouch = thief.team;
      if (thief.team === 0) m.controlled = thief;
      else pickControlled();
      audio.kick(0.2);
    });

    // Control follows the ball when our team wins or loses it.
    if (!ball.owner) pickControlled();
    else if (ball.owner.team === 0 && m.controlled !== ball.owner && ball.owner.role !== 'GK') {
      // Keep control on the carrier when we win it back.
      m.controlled = ball.owner;
    }
  }

  // Live object: renderers read match.score / match.state / match.clock
  // every frame, so the returned object must BE the state, not a copy.
  m.update = update;
  m.startKickoff = startKickoff;
  // Test/screenshot hooks: force a state from outside.
  m._setState = (s, t) => { m.state = s; m.stateT = t || 0; };
  return m;
}
