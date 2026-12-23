// karts.js — the 8 racers: arcade kart physics, deliberate drift with a
// charged blue-flame boost, exactly-one-spin hits, and AI rivals who follow
// a racing line, brake for bends and sometimes dive through the shortcut.

import { SAMPLES, LAP_SAMPLES, SHORTCUT, trackPoint, nearestSampleWindow, shortcutDist, TRACK_HALF, SHORTCUT_HALF, CRATES } from './track.js';

export const RACERS = [
  { name: 'KAMU',   color: '#ffd60a', dark: '#b8860b', helmet: '#ef476f' },
  { name: 'SARI',   color: '#ef476f', dark: '#a4133c', helmet: '#ffffff' },
  { name: 'BIMO',   color: '#4361ee', dark: '#2b2d8f', helmet: '#ffd60a' },
  { name: 'DEWI',   color: '#06d6a0', dark: '#047857', helmet: '#7b2d8b' },
  { name: 'JOKO',   color: '#f77f00', dark: '#9a3412', helmet: '#4361ee' },
  { name: 'RINA',   color: '#9d4edd', dark: '#5a189a', helmet: '#06d6a0' },
  { name: 'AGUS',   color: '#e63946', dark: '#7f1d1d', helmet: '#ffffff' },
  { name: 'PUTRI',  color: '#4cc9f0', dark: '#0369a1', helmet: '#ef476f' },
];

/** Fresh kart on the start grid: two columns behind the finish gapura. */
export function makeKart(i) {
  const row = Math.floor(i / 2), col = i % 2;
  const index = -8 - row * 7;                       // samples behind finish
  const lane = col === 0 ? -24 : 24;
  const p = trackPoint(index, lane);
  return {
    i, name: RACERS[i].name, color: RACERS[i].color, dark: RACERS[i].dark,
    helmet: RACERS[i].helmet, isPlayer: i === 0,
    x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0,
    sample: ((index % LAP_SAMPLES) + LAP_SAMPLES) % LAP_SAMPLES,
    total: index, lap: 1, lapStart: 0, bestLap: null, finished: false,
    finishTime: null, place: i + 1,
    skill: i === 0 ? 1 : 0.90 + ((i * 37) % 10) * 0.016,   // AI pace spread
    laneBias: i === 0 ? 0 : -26 + ((i * 53) % 52),
    shortcutLap: i % 3 === 1,                       // some AI try the gang
    item: null, itemTimer: 0, shield: 0, boost: 0, boostKind: null,
    slow: 0, spin: 0, spinFrom: 0, drift: 0, driftDir: 0, driftCharge: 0,
    offTrack: false, skid: 0, aiItemAt: 2 + i, wobble: i * 1.7,
  };
}

export function kartSpeed(k) { return Math.hypot(k.vx, k.vy); }

const TOP = 208;            // px/s on asphalt
const ACCEL = 215;

/**
 * Advance one kart. input: {up, down, left, right, drift}.
 * Returns event names ('drift-boost', 'crate-hit', ...) for sound/HUD.
 */
export function stepKart(k, input, dt, raceTime) {
  const events = [];
  const speed = kartSpeed(k);
  const near = nearestSampleWindow(k.x, k.y, k.sample);
  const gang = shortcutDist(k.x, k.y);
  k.offTrack = near.dist > TRACK_HALF && gang > SHORTCUT_HALF;
  k.sample = near.index;

  if (k.spin > 0) {
    // A hit spins the kart exactly once: 360 degrees, then it drives on.
    k.spin = Math.max(0, k.spin - dt / 0.9);
    const done = 1 - k.spin;
    k.angle = k.spinFrom + Math.PI * 2 * (done * done * (3 - 2 * done));
    k.vx *= Math.pow(0.12, dt); k.vy *= Math.pow(0.12, dt);
    k.x += k.vx * dt; k.y += k.vy * dt;
    if (k.spin === 0) events.push('spin-done');
    updateProgress(k);
    return events;
  }

  const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const wantDrift = input.drift && steer !== 0 && speed > 118;
  if (wantDrift && k.drift === 0) { k.drift = 1; k.driftDir = steer; k.driftCharge = 0; }
  if (!input.drift && k.drift > 0) {
    // Releasing the drift pays out the charge as a clear blue boost.
    if (k.driftCharge > 0.35) {
      k.boost = Math.max(k.boost, 0.45 + Math.min(0.85, k.driftCharge * 0.55));
      k.boostKind = 'drift';
      events.push('drift-boost');
    }
    k.drift = 0; k.driftCharge = 0;
  }
  if (k.drift > 0) {
    k.driftCharge = Math.min(1.6, k.driftCharge + dt);
    k.skid = 1;
  }

  const turnRate = (k.drift ? 2.55 : 1.95) * Math.min(1, speed / 130 + 0.25);
  k.angle += steer * turnRate * dt * (input.down && speed < 40 ? -1 : 1);

  let top = TOP * k.skill;
  if (k.offTrack) top *= 0.52;                       // pasar ground is slow
  if (k.slow > 0) { top *= 0.52; k.slow = Math.max(0, k.slow - dt); }
  if (k.boost > 0) { top += 128; k.boost = Math.max(0, k.boost - dt); }
  if (k.shield > 0) k.shield = Math.max(0, k.shield - dt);

  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  const forward = k.vx * fx + k.vy * fy;
  if (input.up) {
    const power = ACCEL * (k.boost > 0 ? 1.7 : 1) * (forward < top ? 1 : 0.15);
    k.vx += fx * power * dt; k.vy += fy * power * dt;
  }
  if (input.down) {
    if (forward > 24) { k.vx -= fx * 300 * dt; k.vy -= fy * 300 * dt; }
    else { k.vx -= fx * 110 * dt; k.vy -= fy * 110 * dt; }   // gentle reverse
  }

  // Grip: velocity is pulled toward the heading; drifting loosens it so
  // the kart slides sideways in a deliberate, readable arc.
  const grip = k.drift ? 2.1 : 7.5;
  const latX = k.vx - fx * forward, latY = k.vy - fy * forward;
  const keep = Math.exp(-grip * dt);
  k.vx -= latX * (1 - keep); k.vy -= latY * (1 - keep);
  const drag = Math.exp(-(input.up ? 0.32 : 0.85) * dt);
  k.vx *= drag; k.vy *= drag;
  const sp = kartSpeed(k), cap = top + 46;
  if (sp > cap) { k.vx *= cap / sp; k.vy *= cap / sp; }

  k.x += k.vx * dt; k.y += k.vy * dt;
  k.x = Math.max(24, Math.min(1256, k.x));
  k.y = Math.max(92, Math.min(776, k.y));

  for (const c of CRATES) {
    const dx = k.x - c.x, dy = k.y - c.y, d = Math.hypot(dx, dy);
    if (d < c.r + 15 && d > 0.01) {
      k.x = c.x + dx / d * (c.r + 15); k.y = c.y + dy / d * (c.r + 15);
      if (speed > 150 && k.shield <= 0) { startSpin(k); events.push('crate-hit'); }
      else { k.vx *= 0.45; k.vy *= 0.45; if (k.shield > 0) { k.shield = 0; events.push('shield-pop'); } }
    }
  }
  updateProgress(k);
  return events;
}

/** Unwrapped race progress in samples, so laps and places just sort. */
function updateProgress(k) {
  const idx = nearestSampleWindow(k.x, k.y, k.sample).index;
  let delta = idx - k.sample;
  if (delta > LAP_SAMPLES / 2) delta -= LAP_SAMPLES;
  if (delta < -LAP_SAMPLES / 2) delta += LAP_SAMPLES;
  // Clamp wild jumps (a kart shoved across the infield) to honest motion.
  delta = Math.max(-6, Math.min(6, delta));
  k.total += delta;
  k.sample = idx;
}

/** Begin the single 360-degree spin, unless a shield eats the hit. */
export function hitKart(k) {
  if (k.shield > 0) { k.shield = 0; return 'shield-pop'; }
  if (k.spin > 0) return null;
  startSpin(k);
  return 'spin';
}

function startSpin(k) {
  k.spin = 1; k.spinFrom = k.angle; k.drift = 0; k.driftCharge = 0;
  k.boost = 0;
}

/** AI input for one rival: racing line, bend braking, shortcut dives. */
export function aiInput(k, raceTime, playerTotal) {
  const speed = kartSpeed(k);
  const look = 9 + speed * 0.055;
  let target;
  const idx = k.sample;
  const inGangWindow = idx > SHORTCUT.from - 26 && idx < SHORTCUT.from + 4;
  if (k.shortcutLap && inGangWindow && k.lap % 2 === 1) {
    // Aim down the gang between the tents, then rejoin past the hairpin.
    const p = SHORTCUT.path;
    target = p[p.length - 1];
    for (let i = 1; i < p.length; i++) {
      if (Math.hypot(p[i].x - k.x, p[i].y - k.y) > 30) { target = p[i]; break; }
    }
  } else if (shortcutDist(k.x, k.y) <= SHORTCUT_HALF + 6 && idx > SHORTCUT.from - 4 && idx < SHORTCUT.to) {
    target = trackPoint(SHORTCUT.to + 8, 0);
  } else {
    const lane = k.laneBias + Math.sin(raceTime * 0.35 + k.wobble) * 13;
    target = trackPoint(idx + look, lane);
  }
  const want = Math.atan2(target.y - k.y, target.x - k.x);
  let diff = want - k.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const bend = Math.abs(SAMPLES[(idx + 14) % LAP_SAMPLES].curve);
  const brake = bend > 0.85 && speed > 172;
  // Gentle rubber-banding keeps the pack — and comebacks — alive.
  const gap = playerTotal - k.total;
  k.skill = Math.max(0.86, Math.min(1.04, k.skill + gap * 0.000004));
  return {
    up: !brake, down: brake,
    left: diff < -0.06, right: diff > 0.06,
    drift: Math.abs(diff) > 0.55 && speed > 140,
  };
}

/** Kart-to-kart bumps: soft push-apart, nobody spins from a nudge. */
export function collideKarts(karts) {
  for (let a = 0; a < karts.length; a++) {
    for (let b = a + 1; b < karts.length; b++) {
      const A = karts[a], B = karts[b];
      const dx = B.x - A.x, dy = B.y - A.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 34) {
        const push = (34 - d) / 2, ux = dx / d, uy = dy / d;
        A.x -= ux * push; A.y -= uy * push;
        B.x += ux * push; B.y += uy * push;
        const rel = (B.vx - A.vx) * ux + (B.vy - A.vy) * uy;
        if (rel < 0) {
          A.vx += ux * rel * 0.55; A.vy += uy * rel * 0.55;
          B.vx -= ux * rel * 0.55; B.vy -= uy * rel * 0.55;
        }
      }
    }
  }
}
