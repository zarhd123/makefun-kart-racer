// sound.js — synth WebAudio only: engine hum that follows speed, pickup
// chime, boost whoosh, spin wobble, countdown beeps and a finish jingle.
// No audio files, nothing loads over the network. M mutes.

let ctx = null, engine = null, engineGain = null, muted = false;

export function initSound() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
  } catch { ctx = null; }
}

export function setEngine(speedRatio, boosting) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(52 + speedRatio * 150 + (boosting ? 46 : 0), t, 0.06);
  engineGain.gain.setTargetAtTime(muted ? 0 : 0.018 + speedRatio * 0.03, t, 0.09);
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

export const sfx = {
  pickup() { tone(880, 0.12, 'triangle', 0.14); tone(1318, 0.16, 'triangle', 0.12, null, 0.07); },
  boost() { tone(220, 0.45, 'sawtooth', 0.07, 880); },
  drift() { tone(340, 0.3, 'square', 0.035, 520); },
  spin() { tone(720, 0.8, 'triangle', 0.13, 140); },
  shield() { tone(520, 0.25, 'sine', 0.12, 780); },
  kite() { tone(980, 0.4, 'sine', 0.08, 620); },
  beep(final) { tone(final ? 1046 : 523, final ? 0.5 : 0.18, 'square', 0.1); },
  lap() { tone(784, 0.14, 'triangle', 0.13); tone(1046, 0.2, 'triangle', 0.13, null, 0.11); },
  finish() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.14, null, i * 0.14)); },
  bump() { tone(120, 0.12, 'square', 0.09, 70); },
};

export function toggleMute() { muted = !muted; return muted; }
