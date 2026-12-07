// render.js — everything the eye sees. One palette, depth everywhere:
// striped mowing with a vignette, shaded goals with netting, players with
// a shirt, shorts, socks, a number and a soft shadow, a ball that reads at
// speed (trail + shadow that shrinks as it rises), and a scoreboard that
// stays legible when the contact sheet shrinks it. The camera never moves
// except for trauma shake, so the whole pitch is always the shot.
import { PALETTE, PITCH, PLAYER, TEAMS, VIEW } from './config.js';
import { drawCrowd } from './crowd.js';
import { clamp } from './rng.js';

export function createRenderer(canvas, crowd) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.W;
  canvas.height = VIEW.H;

  function shakeOffset(trauma, now) {
    if (trauma <= 0.01) return { x: 0, y: 0 };
    const s = trauma * trauma * 13;
    return {
      x: (Math.sin(now * 61.7) + Math.sin(now * 113.3) * 0.6) * s * 0.5,
      y: (Math.cos(now * 71.1) + Math.sin(now * 97.7) * 0.6) * s * 0.5,
    };
  }

  function drawPitch(now) {
    const { x, y, w, h } = PITCH;
    // Mowing stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
    }
    // Vignette: darker at the edges, lit in the middle.
    const grad = ctx.createRadialGradient(
      x + w / 2, y + h / 2, h * 0.35, x + w / 2, y + h / 2, w * 0.62,
    );
    grad.addColorStop(0, 'rgba(255,255,240,0.05)');
    grad.addColorStop(1, 'rgba(0,0,0,0.20)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = PALETTE.line;
    ctx.fillStyle = PALETTE.line;
    ctx.lineWidth = PITCH.lineWidth;
    // Touchlines.
    ctx.strokeRect(x, y, w, h);
    // Halfway line + centre circle + spot.
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 74, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2); ctx.fill();
    // Boxes, six-yard boxes, penalty spots, arcs — both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const dir = side === 0 ? 1 : -1;
      const cy = y + h / 2;
      ctx.strokeRect(side === 0 ? x : x + w - 132, cy - 148, 132, 296);
      ctx.strokeRect(side === 0 ? x : x + w - 52, cy - 88, 52, 176);
      ctx.beginPath(); ctx.arc(gx + dir * 96, cy, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 96, cy, 62, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
      ctx.stroke();
      // Corner arcs.
      for (const cy2 of [y, y + h]) {
        ctx.beginPath();
        ctx.arc(gx, cy2, 14, side === 0 ? (cy2 === y ? 0 : -Math.PI / 2) : (cy2 === y ? Math.PI / 2 : Math.PI), side === 0 ? (cy2 === y ? Math.PI / 2 : 0) : (cy2 === y ? Math.PI : Math.PI * 1.5));
        ctx.stroke();
      }
    }
    void now;
  }

  function drawGoal(side) {
    const { x, y, w, h } = PITCH;
    const cy = y + h / 2;
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? -1 : 1;
    // Net box with a shaded net pattern.
    ctx.fillStyle = 'rgba(10,16,30,0.55)';
    ctx.fillRect(gx + (dir < 0 ? -PITCH.goalDepth : 0), cy - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.strokeStyle = PALETTE.net;
    ctx.lineWidth = 1;
    for (let i = -PITCH.goalHalf; i <= PITCH.goalHalf; i += 11) {
      ctx.beginPath();
      ctx.moveTo(gx, cy + i);
      ctx.lineTo(gx + dir * PITCH.goalDepth, cy + i * 0.82);
      ctx.stroke();
    }
    for (let i = 0; i <= PITCH.goalDepth; i += 9) {
      ctx.beginPath();
      ctx.moveTo(gx + dir * i, cy - PITCH.goalHalf);
      ctx.lineTo(gx + dir * i, cy + PITCH.goalHalf);
      ctx.stroke();
    }
    // Posts and crossbar, bright so the mouth reads at small size.
    ctx.fillStyle = PALETTE.post;
    ctx.fillRect(gx - 3, cy - PITCH.goalHalf - 3, 6, 6);
    ctx.fillRect(gx - 3, cy + PITCH.goalHalf - 3, 6, 6);
    ctx.fillRect(gx - 3, cy - PITCH.goalHalf, 6, PITCH.goalHalf * 2);
  }

  function drawPlayer(p, isControlled, now) {
    const team = TEAMS[p.team];
    // Soft shadow, offset by the run bounce.
    const bob = Math.sin(p.runPhase) * 1.5;
    ctx.fillStyle = PALETTE.grassShadow;
    ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + PLAYER.radius * 0.85, 11, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    // Control ring under the human's player.
    if (isControlled) {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + PLAYER.radius * 0.9, 15, 6.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 14 + bob * 0.4);
      ctx.lineTo(p.x - 6, p.y - PLAYER.radius - 22 + bob * 0.4);
      ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 22 + bob * 0.4);
      ctx.closePath(); ctx.fill();
    }
    // Legs (two little socks) and body: shirt with a darker shade on one
    // side, shorts, head with hair.
    const lean = clamp(p.vx * 0.02, -3, 3);
    ctx.fillStyle = team.socks;
    ctx.fillRect(p.x - 6 + lean, p.y + 4, 4, 8);
    ctx.fillRect(p.x + 2 + lean, p.y + 4, 4, 8);
    ctx.fillStyle = team.shorts;
    ctx.fillRect(p.x - 8, p.y + 1, 16, 7);
    ctx.fillStyle = team.shirt;
    ctx.beginPath(); ctx.arc(p.x, p.y - 4 + bob * 0.3, PLAYER.radius - 2, 0, Math.PI * 2); ctx.fill();
    // Shirt shading: a darker crescent on the lower-right.
    ctx.fillStyle = team.shirtDark;
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.arc(p.x + 3, p.y - 1 + bob * 0.3, PLAYER.radius - 4, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // Trim stripe across the chest.
    ctx.fillStyle = team.trim;
    ctx.fillRect(p.x - 8, p.y - 8 + bob * 0.3, 16, 2.5);
    // Head.
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath(); ctx.arc(p.x, p.y - PLAYER.radius - 6 + bob * 0.3, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.team === 0 ? '#2b2118' : '#101010';
    ctx.beginPath(); ctx.arc(p.x, p.y - PLAYER.radius - 8 + bob * 0.3, 6.5, Math.PI, Math.PI * 2); ctx.fill();
    // Number on the shirt.
    ctx.fillStyle = team.trim;
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y - 3 + bob * 0.3);
    // Stamina pip above the controlled player and the carrier.
    if (isControlled || p.hasBall) {
      const w = 26;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y - PLAYER.radius - 32, w, 4);
      ctx.fillStyle = p.stamina > 25 ? '#7ee787' : '#f2a71b';
      ctx.fillRect(p.x - w / 2, p.y - PLAYER.radius - 32, w * clamp(p.stamina / 100, 0, 1), 4);
    }
    void now;
  }

  function drawBall(ball, trail) {
    // Trail: fading white ghosts of where the ball has been.
    for (const t of trail) {
      ctx.globalAlpha = (t.life / t.max) * 0.35;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(t.x, t.y, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Shadow shrinks as the ball rises (z).
    const shScale = clamp(1 - ball.z / 220, 0.4, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(ball.x + 2, ball.y + 6, 8 * shScale, 3.5 * shScale, 0, 0, Math.PI * 2); ctx.fill();
    const by = ball.y - ball.z * 0.55;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(ball.x, by, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d2a4a';
    ctx.beginPath(); ctx.arc(ball.x - 1.5, by - 1, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ball.x + 2.5, by + 2, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(29,42,74,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(ball.x, by, 7, 0, Math.PI * 2); ctx.stroke();
  }

  function drawScoreboard(match) {
    const cx = VIEW.W / 2;
    const w = 340; const h = 58;
    ctx.fillStyle = PALETTE.hudBg;
    roundRect(cx - w / 2, 8, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.lineWidth = 1;
    roundRect(cx - w / 2, 8, w, h, 10);
    ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('EMB', cx - 128, 27);
    ctx.fillText('HAR', cx + 128, 27);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`${match.score[0]}  –  ${match.score[1]}`, cx, 27);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(clockText(match.clock), cx, 50);
    // Half tag.
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(match.half === 1 ? '1ST HALF' : '2ND HALF', cx - w / 2 + 12, 50);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText('DERBY LIGHTS', cx + w / 2 - 12, 50);
  }

  function clockText(minutes) {
    const mm = Math.floor(minutes);
    const ss = Math.floor((minutes - mm) * 60);
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBanner(match, crowd) {
    if (crowd.bannerT > 0 && crowd.banner) {
      const a = clamp(crowd.bannerT / 0.4, 0, 1) * clamp((2.6 - crowd.bannerT) / 0.25, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = PALETTE.banner;
      const w = 460; const h = 74;
      roundRect(VIEW.W / 2 - w / 2, VIEW.H / 2 - h / 2 - 40, w, h, 12);
      ctx.fill();
      ctx.fillStyle = PALETTE.bannerText;
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(crowd.banner, VIEW.W / 2, VIEW.H / 2 - 40);
      ctx.globalAlpha = 1;
    } else if (match.message && match.messageT > 0) {
      const a = clamp(match.messageT / 0.4, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(8,14,28,0.72)';
      const w = 360; const h = 56;
      roundRect(VIEW.W / 2 - w / 2, VIEW.H / 2 - h / 2 - 40, w, h, 12);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(match.message, VIEW.W / 2, VIEW.H / 2 - 40);
      ctx.globalAlpha = 1;
    }
  }

  function drawCharge(match) {
    if (!match.charging) return;
    const w = 220; const h = 12;
    const x = VIEW.W / 2 - w / 2; const y = VIEW.H - 108;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(x, y, w, h, 6); ctx.fill();
    ctx.fillStyle = match.charge > 0.75 ? '#e5484d' : PALETTE.accent;
    roundRect(x, y, w * match.charge, h, 6); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER — release X to shoot', VIEW.W / 2, y - 8);
  }

  function drawHints(match) {
    if (match.state !== 'play') return;
    // The hints sit on the crowd band, so they get their own dark pills —
    // otherwise the crowd dots cross the text.
    ctx.font = '12px system-ui, sans-serif';
    ctx.textBaseline = 'alphabetic';
    const left = 'WASD / arrows — move    SPACE — pass    hold X — shoot    SHIFT — sprint    P — pause';
    const poss = match.stats.possession;
    const tot = poss[0] + poss[1] || 1;
    const right = `Possession  EMB ${Math.round((poss[0] / tot) * 100)}% — ${Math.round((poss[1] / tot) * 100)}% HAR`;
    ctx.fillStyle = 'rgba(8,14,28,0.78)';
    const lw = ctx.measureText(left).width;
    roundRect(10, VIEW.H - 26, lw + 16, 20, 6); ctx.fill();
    const rw = ctx.measureText(right).width;
    roundRect(VIEW.W - 10 - rw - 16, VIEW.H - 26, rw + 16, 20, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'left';
    ctx.fillText(left, 18, VIEW.H - 12);
    ctx.textAlign = 'right';
    ctx.fillText(right, VIEW.W - 18, VIEW.H - 12);
  }

  function drawTitle(match) {
    ctx.fillStyle = 'rgba(6,10,20,0.72)';
    ctx.fillRect(0, 0, VIEW.W, VIEW.H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('UNDER THE FLOODLIGHTS', VIEW.W / 2, 218);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('DERBY LIGHTS', VIEW.W / 2, 300);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Ember FC  vs  Harbour City  —  five-a-side, 90 minutes, one derby', VIEW.W / 2, 348);
    ctx.fillStyle = '#fff';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Move  WASD / arrows      Pass  SPACE      Shoot  hold X      Sprint  SHIFT', VIEW.W / 2, 420);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 18px system-ui, sans-serif';
    const blink = Math.floor(match.now * 2) % 2 === 0;
    if (blink) ctx.fillText('Press ENTER to kick off', VIEW.W / 2, 470);
  }

  function drawFulltime(match) {
    ctx.fillStyle = 'rgba(6,10,20,0.78)';
    ctx.fillRect(0, 0, VIEW.W, VIEW.H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('FULL TIME', VIEW.W / 2, 180);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(`Ember ${match.score[0]} — ${match.score[1]} Harbour`, VIEW.W / 2, 258);
    const winner = match.score[0] === match.score[1] ? 'A derby draw — honours even'
      : match.score[0] > match.score[1] ? 'Ember take the derby!' : 'Harbour take the derby!';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(winner, VIEW.W / 2, 306);
    // Stats table.
    const s = match.stats;
    const rows = [
      ['Shots', s.shots[0], s.shots[1]],
      ['Passes', s.passes[0], s.passes[1]],
      ['Completed', s.completed[0], s.completed[1]],
      ['Saves', s.saves[0], s.saves[1]],
    ];
    ctx.font = '18px system-ui, sans-serif';
    let y = 370;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText('EMBER', VIEW.W / 2 - 170, y);
    ctx.fillText('HARBOUR', VIEW.W / 2 + 170, y);
    y += 34;
    for (const [label, a, b] of rows) {
      ctx.fillStyle = '#fff';
      ctx.fillText(String(a), VIEW.W / 2 - 170, y);
      ctx.fillText(String(b), VIEW.W / 2 + 170, y);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.fillText(label, VIEW.W / 2, y);
      y += 30;
    }
    const poss = s.possession;
    const tot = poss[0] + poss[1] || 1;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(`Possession  ${Math.round((poss[0] / tot) * 100)}% — ${Math.round((poss[1] / tot) * 100)}%`, VIEW.W / 2, y + 8);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 16px system-ui, sans-serif';
    if (Math.floor(match.now * 2) % 2 === 0) ctx.fillText('Press ENTER for another derby', VIEW.W / 2, y + 52);
  }

  function drawPaused(match) {
    ctx.fillStyle = 'rgba(6,10,20,0.6)';
    ctx.fillRect(0, 0, VIEW.W, VIEW.H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.W / 2, VIEW.H / 2);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press P to resume', VIEW.W / 2, VIEW.H / 2 + 40);
  }

  function render(match, crowd, now) {
    ctx.save();
    const sh = shakeOffset(match.trauma, now);
    ctx.translate(sh.x, sh.y);
    drawCrowd(ctx, crowd, now);
    drawPitch(now);
    drawGoal(0);
    drawGoal(1);
    // Ball trail + ball under the players' feet layer order: trail, ball,
    // then players so the carrier reads on top.
    drawBall(match.ball, crowd.trail);
    // Sort by y so nearer players overlap farther ones.
    const sorted = [...match.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) drawPlayer(p, p === match.controlled, now);
    // Confetti and grass puffs on top.
    for (const pt of crowd.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      ctx.fillStyle = pt.c;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    drawScoreboard(match);
    drawBanner(match, crowd);
    drawCharge(match);
    drawHints(match);
    if (match.state === 'title') drawTitle(match);
    if (match.state === 'fulltime') drawFulltime(match);
    if (match.paused) drawPaused(match);
  }

  return { render, clockText };
}
