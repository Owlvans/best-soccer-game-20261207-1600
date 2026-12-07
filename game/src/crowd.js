// crowd.js — the stands and the noise. Crowd dots are generated once from
// the seed: a few hundred tiny spectators in the top and bottom stands,
// each with a colour, a phase and a seat. Excitement (0..1) makes them jump
// and wave; a goal fires confetti from the stands and a banner across the
// pitch. Particles (confetti, ball trail, grass kicks) live here too.
import { PITCH, VIEW } from './config.js';

const CROWD_COLORS = ['#e8e6df', '#f2a71b', '#17b3a6', '#d94f3d', '#7fb069', '#c9a227', '#8ecae6', '#e07a5f'];

export function createCrowd(rng) {
  const dots = [];
  for (let i = 0; i < 520; i++) {
    const top = rng() < 0.5;
    dots.push({
      x: 30 + rng() * (VIEW.W - 60),
      y: top ? 14 + rng() * 52 : VIEW.H - 66 + rng() * 52,
      c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
      phase: rng() * Math.PI * 2,
      speed: 2 + rng() * 3,
    });
  }
  return {
    dots,
    excitement: 0,
    banner: '',
    bannerT: 0,
    particles: [],
    trail: [],
    excite(amount) { this.excitement = Math.min(1, this.excitement + amount); },
    goalBanner(text) { this.banner = text; this.bannerT = 2.6; },
    confetti(x, y, n) {
      for (let i = 0; i < (n || 90); i++) {
        this.particles.push({
          x, y,
          vx: (Math.random() - 0.5) * 320,
          vy: -60 - Math.random() * 260,
          g: 340,
          life: 1.4 + Math.random() * 0.9,
          max: 2.3,
          size: 3 + Math.random() * 4,
          c: CROWD_COLORS[Math.floor(Math.random() * CROWD_COLORS.length)],
          spin: (Math.random() - 0.5) * 9,
          rot: Math.random() * Math.PI,
        });
      }
    },
    puff(x, y, c) {
      for (let i = 0; i < 6; i++) {
        this.particles.push({
          x, y,
          vx: (Math.random() - 0.5) * 90,
          vy: -20 - Math.random() * 50,
          g: 120, life: 0.5, max: 0.5, size: 2 + Math.random() * 3,
          c: c || 'rgba(255,255,255,0.7)', spin: 0, rot: 0,
        });
      }
    },
    addTrail(x, y) {
      this.trail.push({ x, y, life: 0.28, max: 0.28 });
      if (this.trail.length > 26) this.trail.shift();
    },
    update(dt, now) {
      this.excitement = Math.max(0, this.excitement - dt * 0.45);
      if (this.bannerT > 0) this.bannerT -= dt;
      for (const p of this.particles) {
        p.life -= dt;
        p.vy += p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.spin * dt;
      }
      this.particles = this.particles.filter((p) => p.life > 0 && p.y < VIEW.H + 20);
      for (const t of this.trail) t.life -= dt;
      this.trail = this.trail.filter((t) => t.life > 0);
      void now;
    },
  };
}

// Draw the stands: two bands with a roof line, then the dots, jumping with
// excitement. Called before the pitch is drawn.
export function drawCrowd(ctx, crowd, now) {
  ctx.fillStyle = '#101827';
  ctx.fillRect(0, 0, VIEW.W, PITCH.y - 6);
  ctx.fillRect(0, PITCH.y + PITCH.h + 6, VIEW.W, VIEW.H - (PITCH.y + PITCH.h + 6));
  // Roof shadow lines.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, PITCH.y - 10, VIEW.W, 4);
  ctx.fillRect(0, PITCH.y + PITCH.h + 6, VIEW.W, 4);
  for (const d of crowd.dots) {
    const jump = crowd.excitement * Math.abs(Math.sin(now * d.speed * 2.2 + d.phase)) * 7;
    ctx.fillStyle = d.c;
    ctx.globalAlpha = 0.92;
    ctx.fillRect(d.x, d.y - jump, 3.4, 3.4);
  }
  ctx.globalAlpha = 1;
}
