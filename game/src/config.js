// config.js — every number that tunes Derby Lights lives here, in one place.
// One palette: a night match under floodlights. Deep green stripes, warm amber
// for Ember, cool teal for Harbour, dark navy chrome, amber accents.
export const VIEW = { W: 1280, H: 720 };

// Pitch geometry (play area inside the stands).
export const PITCH = {
  x: 64, y: 84, w: 1152, h: 552,          // outer touchlines
  goalHalf: 78,                           // goal mouth half-height (mouth = 156px)
  goalDepth: 26,                          // how deep the net box reads
  lineWidth: 3,
};

// Team definitions. Kits must read at a glance when the sheet shrinks:
// Ember = warm amber shirts + navy shorts; Harbour = teal shirts + white shorts.
export const TEAMS = [
  {
    name: 'Ember', short: 'EMB',
    shirt: '#f2a71b', shirtDark: '#c47f08', shorts: '#1d2a4a', socks: '#f2a71b',
    trim: '#fff3d6', attacksRight: true,
  },
  {
    name: 'Harbour', short: 'HAR',
    shirt: '#17b3a6', shirtDark: '#0d7d74', shorts: '#f4f6f8', socks: '#17b3a6',
    trim: '#062a28', attacksRight: false,
  },
];

export const PALETTE = {
  standTop: '#101827', standBottom: '#0b1220',
  stripeA: '#2e7d46', stripeB: '#2a7340',        // mowing stripes
  stripeEdge: '#35904f',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.85)',
  post: '#f5f7fa',
  hudBg: 'rgba(8,14,28,0.86)', hudLine: 'rgba(255,255,255,0.16)',
  hudText: '#f5f7fa', hudMuted: '#9fb0c8', accent: '#f2a71b',
  banner: '#f2a71b', bannerText: '#1d2a4a',
  grassShadow: 'rgba(0,0,0,0.28)',
};

// Match tuning. A full match is 150 real seconds = 90 match-minutes
// (clock runs 0.6 match-minutes per real second), two 75 s halves.
export const MATCH = {
  halfSeconds: 75,
  clockRate: 0.6,                 // match-minutes per real second of play
  kickoffSeconds: 1.4,
  goalSeconds: 3.2,
  halftimeSeconds: 4.0,
  titleAutoStart: 3.0,            // title rolls into kickoff on its own
};

// Player tuning.
export const PLAYER = {
  radius: 11,
  speed: 168,                     // base run speed px/s
  sprintSpeed: 238,
  accel: 1400,
  staminaMax: 100,
  sprintDrain: 26,                // stamina per second while sprinting
  staminaRegen: 13,               // per second while not sprinting
  lowStaminaSpeed: 0.72,          // speed factor when stamina < 25
  dribbleOffset: 15,              // ball sits this far ahead of the carrier
  tackleRange: 17,
  tackleHold: 0.34,               // seconds pressed on the carrier to win it
  tackleCooldown: 1.0,
};

// Ball tuning.
export const BALL = {
  radius: 7,
  friction: 1.45,                 // exponential damping per second on the ground
  passSpeed: 430,
  throughSpeed: 520,
  shootMin: 500, shootMax: 820,   // by charge 0..1
  shootRise: 150,                 // peak height velocity for a charged shot
  bounce: 0.55,                   // touchline bounce keep factor
  maxSpeed: 900,
};

// AI tuning (role FSMs in ai.js). Hysteresis on press/chase so agents never flicker.
export const AI = {
  thinkHz: 8,                     // perception refresh per second
  pressEnter: 150, pressExit: 210, // press the carrier inside / give up outside
  supportSpread: 130,
  keeperLine: 26,                 // keeper stands this far off his line
  keeperRush: 95,                 // ball this close + shot coming -> rush out
  shootRange: 250,                // striker shoots inside this range
  shootAngle: 0.62,               // cos of max angle to goal centre when shooting
  reactionDelay: 0.22,            // seconds before AI reacts to a loose ball
  stuckSeconds: 2.0,
};

// Feel tuning (game-feel tiers): goal = large, shot = medium, pass = small.
export const FEEL = {
  goalTrauma: 0.85, goalHitStop: 0.10,
  shotTrauma: 0.35, shotHitStop: 0.045,
  passTrauma: 0.10,
  traumaDecay: 1.35,
  maxShake: 13,
};
