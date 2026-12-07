// audio.js — all sound is synthesized with WebAudio oscillators and filtered
// noise. No audio files, no network. Created lazily on the first user gesture
// (browsers block audio before interaction); the demo/attract path stays silent.
export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || ctx.state === 'suspended') return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol || 0.5, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, lowpass) {
    if (!ensure() || ctx.state === 'suspended') return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = lowpass || 1200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.5, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    kick(power) { tone(150 + power * 90, 0.09, 'triangle', 0.55, 70); noise(0.05, 0.18, 900); },
    pass() { tone(340, 0.06, 'sine', 0.3, 240); },
    bounce() { tone(120, 0.05, 'sine', 0.2, 90); },
    save() { tone(520, 0.12, 'square', 0.22, 260); noise(0.12, 0.25, 1600); },
    cheer() {
      // A crowd roar: layered noise swells, then a rising whistle of voices.
      noise(1.6, 0.6, 900); noise(1.1, 0.4, 2400);
      tone(660, 0.5, 'sine', 0.10, 990); tone(880, 0.4, 'sine', 0.07, 1320);
    },
    whistle(long) {
      const d = long ? 0.85 : 0.28;
      tone(2350, d, 'square', 0.14); tone(2480, d, 'square', 0.08);
      if (long) setTimeout(() => tone(2350, 0.5, 'square', 0.14), 320);
    },
  };
}
