// race.js — Pasar Malam GP race director: title, countdown on the grid,
// 3 laps against 7 AI rivals, live places, lap timing, item banners,
// finish under the gapura, results and race-again. Also exposes a small
// window.__game hook so headless playtests and screenshots drive the
// real game instead of a mock.

import { LAP_SAMPLES, SHORTCUT, trackPoint } from './track.js';
import { makeKart, stepKart, aiInput, collideKarts, kartSpeed } from './karts.js';
import { makeBaskets, stepItems, useItem, ITEMS } from './items.js';
import { drawScene } from './render.js';
import { initSound, setEngine, sfx, toggleMute } from './sound.js';

const TOTAL_LAPS = 3;
const canvas = document.getElementById('race');
const ctx = canvas.getContext('2d');
document.getElementById('fallback').remove();

function seededRand(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function newRace(seed = 20261223) {
  return {
    phase: 'title', time: 0, countdown: 0, seed,
    rand: seededRand(seed),
    karts: Array.from({ length: 8 }, (_, i) => makeKart(i)),
    baskets: makeBaskets(), traps: [], kites: [],
    skids: [], confetti: [], banner: '', bannerT: 0,
    skidTimer: 0, confettiTimer: 0, autopilot: false,
  };
}

let state = newRace();
const keys = new Set();
const mouse = { down: false, x: 0, y: 0 };

function banner(msg, seconds = 2.2) { state.banner = msg; state.bannerT = seconds; }

function startCountdown() {
  const seed = state.seed + 1;
  state = newRace(seed);
  state.phase = 'countdown';
  state.countdown = 3.4;
  state.lastBeep = 4;
}

function playerInput() {
  if (state.autopilot) {
    const p = state.karts[0];
    p.shortcutLap = true;
    const input = aiInput(p, state.time, p.total);
    if (p.item && state.time > p.aiItemAt) usePlayerItem();
    return input;
  }
  const input = {
    up: keys.has('ArrowUp') || keys.has('w') || mouse.down,
    down: keys.has('ArrowDown') || keys.has('s'),
    left: keys.has('ArrowLeft') || keys.has('a'),
    right: keys.has('ArrowRight') || keys.has('d'),
    drift: keys.has('Shift') || keys.has('x'),
  };
  if (mouse.down) {
    const p = state.karts[0];
    const r = canvas.getBoundingClientRect();
    const mx = (mouse.x - r.left) * 1280 / r.width;
    const my = (mouse.y - r.top) * 800 / r.height;
    let diff = Math.atan2(my - p.y, mx - p.x) - p.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    input.left = diff < -0.12; input.right = diff > 0.12;
    input.drift = Math.abs(diff) > 0.85 && kartSpeed(p) > 165;
  }
  return input;
}

function usePlayerItem() {
  const p = state.karts[0];
  if (!p.item || state.phase !== 'race') return;
  const id = p.item;
  const msg = useItem(p, state.karts, state.traps, state.kites);
  if (msg) banner(msg);
  if (id === 'cabai') sfx.boost();
  if (id === 'esteh') sfx.shield();
  if (id === 'layangan') sfx.kite();
  if (id === 'durian') sfx.bump();
}

function updatePlaces() {
  const order = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
  order.forEach((k, i) => { k.place = i + 1; });
}

function burstConfetti(x, y, n = 90) {
  const colors = ['#ffd60a', '#ef476f', '#4cc9f0', '#06d6a0', '#f77f00', '#ffffff'];
  for (let i = 0; i < n; i++) {
    state.confetti.push({
      x, y, vx: (state.rand() - 0.5) * 340, vy: -80 - state.rand() * 260,
      rot: state.rand() * Math.PI, vr: (state.rand() - 0.5) * 9,
      color: colors[i % colors.length], life: 2.6,
    });
  }
}

/** One fixed simulation step (dt seconds). The heart of the game loop. */
export function step(dt) {
  state.time += dt;
  if (state.bannerT > 0) state.bannerT -= dt;
  for (const s of state.skids) s.life -= dt * 0.14;
  state.skids = state.skids.filter(s => s.life > 0);
  for (const p of state.confetti) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 330 * dt;
    p.rot += p.vr * dt; p.life -= dt;
  }
  state.confetti = state.confetti.filter(p => p.life > 0 && p.y < 810);

  if (state.phase === 'title') return;
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== state.lastBeep && n >= 0) { state.lastBeep = n; sfx.beep(n === 0); }
    if (state.countdown <= 0) {
      state.phase = 'race';
      state.time = 0;
      for (const k of state.karts) k.lapStart = 0;
      banner('GO! Gas pol!', 1.4);
    }
    return;
  }
  if (state.phase === 'finished') {
    state.confettiTimer -= dt;
    if (state.confettiTimer <= 0) {
      state.confettiTimer = 0.9;
      burstConfetti(300 + state.rand() * 680, 180, 36);
    }
    return;
  }

  const player = state.karts[0];
  for (const k of state.karts) {
    const input = k.isPlayer ? playerInput() : aiInput(k, state.time, player.total);
    const prevLap = k.lap;
    const events = stepKart(k, input, dt, state.time);
    for (const ev of events) {
      if (k.isPlayer && ev === 'drift-boost') { banner('DRIFT BOOST BIRU!', 1.2); sfx.boost(); }
      if (k.isPlayer && ev === 'crate-hit') { banner('Nabrak peti — berputar sekali!', 1.8); sfx.spin(); }
      if (k.isPlayer && ev === 'shield-pop') { banner('Perisai es teh pecah — kamu aman!', 1.8); sfx.shield(); }
    }
    if (k.drift > 0 && kartSpeed(k) > 100) {
      state.skidTimer -= dt;
      if (state.skidTimer <= 0) {
        state.skidTimer = 0.035;
        state.skids.push({ x: k.x, y: k.y, angle: k.angle, life: 1 });
        if (state.skids.length > 420) state.skids.shift();
      }
    }
    k.lap = k.total < 0 ? 1 : Math.floor(k.total / LAP_SAMPLES) + 1;
    if (k.lap > prevLap && !k.finished) {
      const lapTime = state.time - k.lapStart;
      if (k.bestLap === null || lapTime < k.bestLap) k.bestLap = lapTime;
      k.lapStart = state.time;
      if (k.isPlayer) {
        if (k.lap === TOTAL_LAPS) { banner('LAP TERAKHIR! Kejar P1!', 2.4); sfx.lap(); }
        else if (k.lap < TOTAL_LAPS) { banner(`LAP ${k.lap}/3`, 1.8); sfx.lap(); }
      }
    }
    if (!k.finished && k.total >= TOTAL_LAPS * LAP_SAMPLES) {
      k.finished = true;
      k.finishTime = state.time;
      const lapTime = state.time - k.lapStart;
      if (lapTime > 1 && (k.bestLap === null || lapTime < k.bestLap)) k.bestLap = lapTime;
      if (k.isPlayer) {
        updatePlaces();
        state.phase = 'finished';
        burstConfetti(k.x, k.y - 30, 130);
        burstConfetti(640, 560, 90);
        sfx.finish();
      } else if (k.place === 1) {
        banner(`${k.name} finish duluan — rebut P1 di garis!`, 2.4);
      }
    }
    if (!k.isPlayer && k.item && state.time >= k.aiItemAt && !k.finished) {
      useItem(k, state.karts, state.traps, state.kites);
    }
  }
  for (const k of state.karts) {
    if (!k.finished && k.spin <= 0 && kartSpeed(k) < 22 && state.time > 2) {
      k.stuckT = (k.stuckT || 0) + dt;
      if (k.stuckT > 1.5) {
        const p = trackPoint(k.sample, 0);
        k.x = p.x; k.y = p.y; k.angle = p.angle;
        k.vx = Math.cos(p.angle) * 70; k.vy = Math.sin(p.angle) * 70;
        k.stuckT = 0;
        if (k.isPlayer) banner('Marshal mengembalikan kart ke track!', 1.6);
      }
    } else k.stuckT = 0;
  }
  collideKarts(state.karts);
  for (const ev of stepItems(state, dt)) {
    if (ev.type === 'pickup' && ev.kart.isPlayer) {
      banner(`KERANJANG! Dapat ${ITEMS[ev.item].name} — SPACE!`, 2.2);
      sfx.pickup();
    }
    if (ev.type === 'trap-spin') {
      if (ev.kart.isPlayer) { banner('Kena kulit durian — berputar tepat sekali!', 2.2); sfx.spin(); }
      else if (ev.kart.place <= 3) banner(`${ev.kart.name} kena kulit durian!`, 1.6);
    }
    if (ev.type === 'kite-slow') {
      if (ev.kart.isPlayer) banner('Layangan menahan kartmu!', 1.8);
      else if (ev.from.isPlayer) banner(`Layangan memperlambat ${ev.kart.name}!`, 1.8);
    }
    if (ev.type === 'shield-pop' && ev.kart.isPlayer) {
      banner('Perisai es teh pecah — kamu aman!', 1.8); sfx.shield();
    }
  }
  updatePlaces();
  setEngine(Math.min(1, kartSpeed(player) / 300), player.boost > 0);
}

/** Fast-forward the real simulation (playtests, screenshot staging). */
function simulate(seconds, autopilot = true) {
  const was = state.autopilot;
  state.autopilot = autopilot;
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) step(dt);
  state.autopilot = was;
}

/** Stage a named, reachable race moment for a screenshot. */
function shot(name) {
  startCountdown();
  state.frozen = true;
  if (name === 'cover') {
    state.countdown = 1.4;                       // grid under the gapura
    return;
  }
  simulate(3.6);                                 // through the countdown
  if (name === 'item') {
    const p = state.karts[0];
    for (let t = 0; t < 48; t += 0.5) {          // into lap 2, pack racing
      simulate(0.5);
      if (p.lap >= 2 && kartSpeed(p) > 135 && p.x > 260 && p.x < 980 && p.y > 210 && p.y < 610) break;
    }
    p.item = 'cabai';
    banner('KERANJANG! Dapat CABAI TURBO — SPACE!', 4);
    return;
  }
  if (name === 'drift') {
    simulate(16);
    const p = state.karts[0];
    const mouth = trackPoint(SHORTCUT.from - 7, -6);
    p.x = mouth.x; p.y = mouth.y; p.angle = mouth.angle - 0.55; p.sample = SHORTCUT.from - 7;
    p.vx = Math.cos(p.angle) * 235; p.vy = Math.sin(p.angle) * 235;
    p.drift = 1; p.driftDir = -1; p.driftCharge = 1.1;
    p.item = 'esteh';
    banner('DRIFT DI MULUT GANG POTONG!', 4);
    state.kites = []; state.traps = [];
    const others = state.karts.slice(1).sort((a, b) => b.total - a.total);
    others.forEach((k, i) => { k.total = p.total + (i === 0 ? 9 : -8 - i * 11); });
    for (const k of others) {
      if (Math.hypot(k.x - p.x, k.y - p.y) < 185) {
        const away = trackPoint(SHORTCUT.from + 22, 18);
        k.x = away.x; k.y = away.y; k.angle = away.angle; k.sample = SHORTCUT.from + 22;
      }
    }
    for (let i = 0; i < 26; i++) {
      state.skids.push({
        x: p.x - Math.cos(mouth.angle) * i * 7 + Math.sin(mouth.angle) * i * 1.6,
        y: p.y - Math.sin(mouth.angle) * i * 7 - Math.cos(mouth.angle) * i * 1.6,
        angle: mouth.angle, life: 1 - i * 0.02,
      });
    }
    updatePlaces();
    return;
  }
  if (name === 'finish') {
    simulate(20);
    const p = state.karts[0];
    const line = trackPoint(11, -8);
    p.x = line.x; p.y = line.y; p.angle = line.angle;
    p.total = TOTAL_LAPS * LAP_SAMPLES + 14;
    p.lap = TOTAL_LAPS; p.finished = true;
    p.bestLap = p.bestLap ?? 18.4;
    p.finishTime = p.bestLap * 2.92;
    state.time = p.finishTime;
    state.karts.forEach((k, i) => {
      if (i > 0) { k.total = TOTAL_LAPS * LAP_SAMPLES - 26 - i * 17; k.lap = TOTAL_LAPS; }
    });
    updatePlaces();
    state.phase = 'finished';
    burstConfetti(640, 540, 120);
    burstConfetti(p.x, p.y - 40, 80);
    for (const c of state.confetti) {   // mid-air, as the screenshot catches it
      c.x = 180 + state.rand() * 920;
      c.y = 110 + state.rand() * 580;
    }
  }
}

window.addEventListener('keydown', e => {
  initSound();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.key === 'Enter' && state.phase !== 'race' && state.phase !== 'countdown') startCountdown();
  else if (key === 'r' && state.phase !== 'title') startCountdown();
  else if (key === 'm') banner(toggleMute() ? 'Suara mati' : 'Suara nyala', 1.2);
  else if (e.key === ' ') usePlayerItem();
  keys.add(key === 'Shift' ? 'Shift' : key);
});
window.addEventListener('keyup', e => {
  keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
});
canvas.addEventListener('pointerdown', e => {
  initSound();
  mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY;
  if (state.phase === 'title' || state.phase === 'finished') startCountdown();
});
window.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
window.addEventListener('pointerup', () => { mouse.down = false; });

const params = new URLSearchParams(location.search);
if (params.get('shot')) shot(params.get('shot'));

let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;
  const dt = 1 / 60;
  if (state.frozen) acc = 0;
  while (acc >= dt) { step(dt); acc -= dt; }
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Playtest / screenshot hook: the real state and real simulation.
window.__game = {
  get state() { return state; },
  start: startCountdown,
  step, simulate, shot,
  useItem: usePlayerItem,
  giveItem(id) { state.karts[0].item = id; },
  setAutopilot(v) { state.autopilot = v; },
  summary() {
    const p = state.karts[0];
    return {
      phase: state.phase, time: +state.time.toFixed(2),
      player: {
        place: p.place, lap: Math.min(3, p.lap), total: Math.round(p.total),
        speed: Math.round(kartSpeed(p)), item: p.item,
        bestLap: p.bestLap && +p.bestLap.toFixed(2), finished: p.finished,
        x: Math.round(p.x), y: Math.round(p.y),
      },
      order: [...state.karts].sort((a, b) => a.place - b.place).map(k => k.name),
      traps: state.traps.length, kites: state.kites.length,
    };
  },
};
