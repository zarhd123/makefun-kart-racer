// render.js — all drawing: night-market ground, red-white edged track,
// shortcut gang, ferris wheel, warung tents, karts with names, item icons,
// HUD (lap / position / held item), minimap with the shortcut gap, live
// P1-P8 standings, countdown and the results panel. Flat colours and big
// type so every required element reads when the screenshot is shrunk.

import { SAMPLES, LAP_SAMPLES, SHORTCUT, TENTS, CRATES, FERRIS, LIGHT_POLES, TRACK_HALF, trackPoint } from './track.js';
import { ITEMS } from './items.js';
import { kartSpeed } from './karts.js';

const INK = '#fff7e0';
const BULBS = ['#ffd60a', '#ef476f', '#4cc9f0', '#06d6a0', '#f77f00'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7); ctx.strokeStyle = 'rgba(18,12,42,.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}

export function drawScene(ctx, state) {
  drawGround(ctx, state.time);
  drawTrack(ctx);
  drawShortcutGang(ctx);
  drawStartGrid(ctx);
  drawGapura(ctx);
  drawFerris(ctx, state.time);
  for (const tent of TENTS) drawTent(ctx, tent, state.time);
  drawGangSign(ctx);
  drawStringLights(ctx, state.time);
  for (const c of CRATES) drawCrate(ctx, c);
  for (const skid of state.skids) drawSkid(ctx, skid);
  for (const trap of state.traps) drawDurianTrap(ctx, trap);
  for (const b of state.baskets) if (b.active) drawBasket(ctx, b, state.time);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(ctx, k, state.time);
  for (const kite of state.kites) drawKite(ctx, kite);
  drawConfetti(ctx, state);
  drawHud(ctx, state);
  drawMinimap(ctx, state);
  drawStandings(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'countdown') drawCountdown(ctx, state);
  if (state.phase === 'finished') drawResults(ctx, state);
  if (state.bannerT > 0 && state.phase === 'race') {
    ctx.font = '900 40px "Trebuchet MS", Verdana, sans-serif';
    const w = ctx.measureText(state.banner).width;
    text(ctx, state.banner, 640, 118, w > 840 ? Math.floor(40 * 840 / w) : 40, '#ffd60a', 'center', 900);
  }
}

function drawGround(ctx, time) {
  ctx.fillStyle = '#2b214f'; ctx.fillRect(0, 0, 1280, 800);
  ctx.fillStyle = '#33265c';
  for (const [x, y, rx, ry] of [[320, 420, 300, 210], [950, 430, 280, 220], [640, 760, 520, 90], [640, 110, 460, 80]]) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,214,120,.13)';
  for (let i = 0; i < 130; i++) {
    const x = (i * 197) % 1280, y = 76 + ((i * 149) % 712);
    ctx.fillRect(x, y, 4, 4);
  }
}

function centrelinePath(ctx) {
  ctx.beginPath();
  SAMPLES.forEach((s, i) => i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y));
  ctx.closePath();
}

function drawTrack(ctx) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  centrelinePath(ctx);
  ctx.strokeStyle = '#e63946'; ctx.lineWidth = TRACK_HALF * 2 + 15; ctx.stroke();
  centrelinePath(ctx);
  ctx.strokeStyle = '#f8f4e3'; ctx.lineWidth = TRACK_HALF * 2 + 15;
  ctx.setLineDash([30, 30]); ctx.stroke(); ctx.setLineDash([]);
  centrelinePath(ctx);
  ctx.strokeStyle = '#3d405b'; ctx.lineWidth = TRACK_HALF * 2; ctx.stroke();
  centrelinePath(ctx);
  ctx.strokeStyle = 'rgba(255,243,196,.75)'; ctx.lineWidth = 4;
  ctx.setLineDash([20, 26]); ctx.stroke(); ctx.setLineDash([]);
  // String-light bulbs hugging both edges so the circuit pops at night.
  for (let i = 0; i < LAP_SAMPLES; i += 6) {
    const s = SAMPLES[i];
    for (const side of [-1, 1]) {
      ctx.fillStyle = BULBS[(i / 6 + (side > 0 ? 2 : 0)) % BULBS.length | 0];
      ctx.beginPath();
      ctx.arc(s.x + s.nx * side * (TRACK_HALF + 11), s.y + s.ny * side * (TRACK_HALF + 11), 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawShortcutGang(ctx) {
  const p = SHORTCUT.path;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const [w, color] of [[50, '#7c4a21'], [42, '#d9b380']]) {
    ctx.beginPath();
    p.forEach((pt, i) => i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  }
  ctx.beginPath();
  p.forEach((pt, i) => i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
  ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 4; ctx.setLineDash([12, 14]); ctx.stroke();
  ctx.setLineDash([]);
}

function drawGangSign(ctx) {
  // Signpost at the gang mouth: discoverable, narrow and risky.
  ctx.save();
  ctx.translate(1024, 366); ctx.rotate(Math.PI / 2);
  roundRect(ctx, -78, -17, 156, 34, 8);
  ctx.fillStyle = '#ffd60a'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#7c4a21'; ctx.stroke();
  ctx.font = '900 19px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#3b2408';
  ctx.fillText('GANG POTONG ↑', 0, 1);
  ctx.restore();
}

function drawStartGrid(ctx) {
  ctx.strokeStyle = 'rgba(255,247,224,.85)'; ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const p = trackPoint(-8 - Math.floor(i / 2) * 7, i % 2 === 0 ? -24 : 24);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    ctx.strokeRect(-24, -17, 48, 34);
    ctx.restore();
  }
}

function drawGapura(ctx) {
  const s = SAMPLES[0];
  // Checkered finish line across the asphalt.
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 10; c++) {
      const lane = -TRACK_HALF + c * (TRACK_HALF * 2 / 10);
      const p = trackPoint(r * 0.55, lane + TRACK_HALF / 10);
      ctx.fillStyle = (r + c) % 2 ? '#14102b' : '#ffffff';
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(s.angle);
      ctx.fillRect(-5, -TRACK_HALF / 10, 10, TRACK_HALF / 5);
      ctx.restore();
    }
  }
  // Gapura arch: two striped pillars and a banner naming the finish.
  for (const side of [-1, 1]) {
    const x = s.x + s.nx * side * (TRACK_HALF + 16);
    const y = s.y + s.ny * side * (TRACK_HALF + 16);
    ctx.fillStyle = '#8d2f39'; ctx.fillRect(x - 13, y - 34, 26, 68);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 13, y - 34, 26, 10); ctx.fillRect(x - 13, y + 24, 26, 10);
    drawCheckerFlag(ctx, x, y - 52, side);
  }
  const bx = s.x + 120, by = s.y + TRACK_HALF + 30;
  roundRect(ctx, bx - 215, by - 24, 430, 48, 10);
  ctx.fillStyle = '#c1121f'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#ffd60a'; ctx.stroke();
  text(ctx, '★ FINISH — PASAR MALAM GP ★', bx, by + 1, 27, '#ffffff', 'center', 900);
}

function drawCheckerFlag(ctx, x, y, side) {
  ctx.strokeStyle = '#f8f4e3'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y + 20); ctx.lineTo(x, y - 14); ctx.stroke();
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#14102b' : '#ffffff';
    ctx.fillRect(x + (side > 0 ? c * 7 : -28 + c * 7), y - 14 + r * 7, 7, 7);
  }
}

function drawFerris(ctx, time) {
  const { x, y, r } = FERRIS;
  ctx.strokeStyle = 'rgba(255,214,120,.28)'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(x, y, r + 8, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = time * 0.12 + i * Math.PI / 4;
    const gx = x + Math.cos(a) * r, gy = y + Math.sin(a) * r;
    ctx.strokeStyle = 'rgba(255,209,102,.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(gx, gy); ctx.stroke();
    ctx.fillStyle = BULBS[i % BULBS.length];
    roundRect(ctx, gx - 13, gy - 9, 26, 18, 6); ctx.fill();
    ctx.fillStyle = 'rgba(20,16,43,.75)'; ctx.fillRect(gx - 8, gy - 4, 16, 7);
  }
  ctx.fillStyle = '#ef476f';
  ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'BIANGLALA', x, y + 2, 13, '#ffffff', 'center', 900);
}

function drawTent(ctx, t, time) {
  ctx.fillStyle = 'rgba(10,6,28,.4)';
  roundRect(ctx, t.x + 5, t.y + 7, t.w, t.h, 8); ctx.fill();
  ctx.save();
  roundRect(ctx, t.x, t.y, t.w, t.h, 8); ctx.clip();
  for (let i = -2; i < 12; i++) {
    ctx.fillStyle = i % 2 ? t.c1 : t.c2;
    ctx.beginPath();
    ctx.moveTo(t.x + i * 16, t.y + t.h);
    ctx.lineTo(t.x + i * 16 + 22, t.y);
    ctx.lineTo(t.x + i * 16 + 38, t.y);
    ctx.lineTo(t.x + i * 16 + 16, t.y + t.h);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(30,18,54,.88)';
  ctx.fillRect(t.x, t.y + t.h - 24, t.w, 24);
  ctx.restore();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,243,196,.8)';
  roundRect(ctx, t.x, t.y, t.w, t.h, 8); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = BULBS[(i + Math.floor(time * 2)) % BULBS.length];
    ctx.beginPath(); ctx.arc(t.x + 10 + i * (t.w - 20) / 5, t.y + 4, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  text(ctx, t.name, t.x + t.w / 2, t.y + t.h - 12, t.w > 105 ? 15 : 13, '#ffe9b8', 'center', 900);
}

function drawStringLights(ctx, time) {
  const pairs = [[0, 1], [1, 2], [3, 7], [7, 4], [5, 7], [7, 6], [8, 5], [6, 9]];
  for (const [a, b] of pairs) {
    const [ax, ay] = LIGHT_POLES[a], [bx, by] = LIGHT_POLES[b];
    ctx.strokeStyle = 'rgba(255,233,184,.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + 34, bx, by); ctx.stroke();
    for (let i = 1; i < 9; i++) {
      const t = i / 9;
      const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * (ax + bx) / 2 + t * t * bx;
      const y = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * ((ay + by) / 2 + 34) + t * t * by;
      ctx.fillStyle = BULBS[(i + Math.floor(time * 1.5)) % BULBS.length];
      ctx.beginPath(); ctx.arc(x, y + 4, 3.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const [x, y] of LIGHT_POLES) {
    ctx.fillStyle = '#5b4a8a'; ctx.fillRect(x - 3, y - 4, 6, 18);
  }
}

function drawCrate(ctx, c) {
  ctx.fillStyle = '#a4713b';
  roundRect(ctx, c.x - c.r, c.y - c.r, c.r * 2, c.r * 2, 4); ctx.fill();
  ctx.strokeStyle = '#6f4518'; ctx.lineWidth = 3;
  roundRect(ctx, c.x - c.r, c.y - c.r, c.r * 2, c.r * 2, 4); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(c.x - c.r, c.y - c.r); ctx.lineTo(c.x + c.r, c.y + c.r);
  ctx.moveTo(c.x + c.r, c.y - c.r); ctx.lineTo(c.x - c.r, c.y + c.r);
  ctx.stroke();
}

function drawSkid(ctx, s) {
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle);
  ctx.fillStyle = `rgba(16,12,32,${0.4 * s.life})`;
  ctx.fillRect(-14, -13, 16, 5); ctx.fillRect(-14, 8, 16, 5);
  ctx.restore();
}

function drawBasket(ctx, b, time) {
  const bob = Math.sin(time * 3 + b.bob) * 3;
  ctx.fillStyle = 'rgba(255,214,10,.30)';
  ctx.beginPath(); ctx.arc(b.x, b.y, 27 + Math.sin(time * 4 + b.bob) * 3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(b.x, b.y, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.save(); ctx.translate(b.x, b.y + bob);
  ctx.strokeStyle = '#8d5a2b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, -4, 13, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#e09f3e';
  ctx.beginPath();
  ctx.moveTo(-16, -4); ctx.lineTo(16, -4); ctx.lineTo(12, 15); ctx.lineTo(-12, 15);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#9c6644'; ctx.lineWidth = 2.5;
  for (const yy of [2, 8]) { ctx.beginPath(); ctx.moveTo(-14, yy); ctx.lineTo(14, yy); ctx.stroke(); }
  for (const xx of [-8, 0, 8]) { ctx.beginPath(); ctx.moveTo(xx, -4); ctx.lineTo(xx * 0.75, 15); ctx.stroke(); }
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.arc(-6, -8, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#80b918';
  ctx.beginPath(); ctx.arc(6, -9, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawItemIcon(ctx, id, x, y, size) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 44, size / 44);
  if (id === 'cabai') {
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(-6, -14); ctx.quadraticCurveTo(20, -6, 14, 12);
    ctx.quadraticCurveTo(10, 22, -2, 20); ctx.quadraticCurveTo(8, 4, -12, -4);
    ctx.quadraticCurveTo(-16, -10, -6, -14); ctx.fill();
    ctx.strokeStyle = '#2d6a4f'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-7, -13); ctx.quadraticCurveTo(-14, -22, -4, -23); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.ellipse(2, 2, 3.4, 9, 0.5, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'durian') {
    ctx.fillStyle = '#80b918';
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, r = i % 2 ? 13 : 20;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#588157';
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fefae0';
    ctx.beginPath(); ctx.arc(-3, -3, 3.4, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'layangan') {
    ctx.fillStyle = '#4cc9f0';
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(15, 0); ctx.lineTo(0, 20); ctx.lineTo(-15, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(15, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff7e0'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, 20); ctx.quadraticCurveTo(8, 28, 2, 34); ctx.stroke();
  } else if (id === 'esteh') {
    ctx.fillStyle = 'rgba(255,183,3,.92)';
    ctx.beginPath();
    ctx.moveTo(-13, -14); ctx.lineTo(13, -14); ctx.lineTo(9, 19); ctx.lineTo(-9, 19);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.fillRect(-8, -8, 8, 8); ctx.fillRect(2, 0, 8, 8);
    ctx.strokeStyle = '#e63946'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(4, -12); ctx.lineTo(13, -24); ctx.stroke();
    ctx.strokeStyle = '#fff7e0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-14, -15); ctx.lineTo(14, -15); ctx.stroke();
  }
  ctx.restore();
}

function drawDurianTrap(ctx, trap) {
  ctx.fillStyle = 'rgba(128,185,24,.30)';
  ctx.beginPath(); ctx.arc(trap.x, trap.y, 24, 0, Math.PI * 2); ctx.fill();
  drawItemIcon(ctx, 'durian', trap.x, trap.y, 40);
}

function drawKart(ctx, k, time) {
  const speed = kartSpeed(k);
  ctx.save(); ctx.translate(k.x, k.y);
  ctx.fillStyle = 'rgba(8,5,24,.45)';
  ctx.beginPath(); ctx.ellipse(3, 7, 24, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(k.angle);
  // Boost flames: blue for a drift boost, orange-red for cabai turbo.
  if (k.boost > 0 || k.drift > 0) {
    const blue = k.drift > 0 || k.boostKind === 'drift';
    const len = (k.drift > 0 ? 26 + k.driftCharge * 22 : 44) + Math.sin(time * 42 + k.i) * 7;
    for (const side of [-8, 8]) {
      ctx.fillStyle = blue ? '#38bdf8' : '#fb8500';
      ctx.beginPath();
      ctx.moveTo(-19, side - 5); ctx.lineTo(-19 - len, side); ctx.lineTo(-19, side + 5);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = blue ? '#e0f2fe' : '#ffd60a';
      ctx.beginPath();
      ctx.moveTo(-19, side - 2.6); ctx.lineTo(-19 - len * 0.55, side); ctx.lineTo(-19, side + 2.6);
      ctx.closePath(); ctx.fill();
    }
  }
  if (k.drift > 0 && speed > 90) {
    ctx.fillStyle = 'rgba(240,240,255,.5)';
    for (const side of [-13, 13]) {
      ctx.beginPath(); ctx.arc(-18, side, 7 + Math.sin(time * 18 + side) * 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Wheels, body, nose, seat, helmet, spoiler, racing number.
  ctx.fillStyle = '#17142b';
  for (const [wx, wy] of [[13, -14], [13, 9], [-16, -15], [-16, 10]]) {
    roundRect(ctx, wx, wy, 13, 6, 2.5); ctx.fill();
  }
  ctx.fillStyle = k.color;
  ctx.beginPath();
  ctx.moveTo(24, 0); ctx.quadraticCurveTo(22, -11, 8, -12);
  ctx.lineTo(-15, -12); ctx.quadraticCurveTo(-22, -12, -22, 0);
  ctx.quadraticCurveTo(-22, 12, -15, 12); ctx.lineTo(8, 12);
  ctx.quadraticCurveTo(22, 11, 24, 0); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(18,12,42,.7)'; ctx.stroke();
  ctx.fillStyle = k.dark;
  roundRect(ctx, -24, -15, 7, 30, 3); ctx.fill();            // spoiler
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(13, 0, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#17142b';
  ctx.font = '900 11px Verdana, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(k.i + 1), 13, 0.5);
  ctx.fillStyle = '#2b2d42';
  roundRect(ctx, -11, -8, 15, 16, 5); ctx.fill();            // seat
  ctx.fillStyle = k.helmet;
  ctx.beginPath(); ctx.arc(-3, 0, 7.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(20,16,43,.85)';
  ctx.beginPath(); ctx.arc(0.5, 0, 4.6, -1.1, 1.1); ctx.fill();  // visor
  ctx.restore();

  if (k.shield > 0) {
    ctx.strokeStyle = 'rgba(255,183,3,.95)'; ctx.lineWidth = 3.5;
    ctx.fillStyle = 'rgba(255,183,3,.16)';
    ctx.beginPath(); ctx.arc(k.x, k.y, 31 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  if (k.spin > 0) {
    for (let i = 0; i < 3; i++) {
      const a = time * 9 + i * Math.PI * 2 / 3;
      text(ctx, '★', k.x + Math.cos(a) * 24, k.y - 18 + Math.sin(a) * 7, 17, '#ffd60a', 'center', 900);
    }
  }
  if (k.slow > 0) text(ctx, '🐌', k.x, k.y - 34, 17, INK, 'center');
  // Name label: player biggest, rivals small but distinct.
  if (k.isPlayer) {
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(k.x, k.y - 30); ctx.lineTo(k.x - 9, k.y - 44); ctx.lineTo(k.x + 9, k.y - 44);
    ctx.closePath(); ctx.fill();
    text(ctx, 'KAMU', k.x, k.y - 56, 17, '#ffd60a', 'center', 900);
  } else {
    text(ctx, k.name, k.x, k.y - 27, 12.5, '#ffffff', 'center', 900);
  }
}

function drawKite(ctx, kite) {
  ctx.strokeStyle = 'rgba(255,247,224,.8)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(kite.from.x, kite.from.y - 12);
  ctx.quadraticCurveTo((kite.from.x + kite.x) / 2, Math.min(kite.from.y, kite.y) - 46, kite.x, kite.y);
  ctx.stroke();
  drawItemIcon(ctx, 'layangan', kite.x, kite.y, 52);
}

function drawConfetti(ctx, state) {
  for (const p of state.confetti) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    ctx.fillStyle = p.color; ctx.fillRect(-4, -2.5, 8, 5);
    ctx.restore();
  }
}

function fmtTime(t) {
  if (t === null || t === undefined) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function drawHud(ctx, state) {
  const player = state.karts[0];
  ctx.fillStyle = 'rgba(18,13,42,.96)'; ctx.fillRect(0, 0, 1280, 66);
  ctx.fillStyle = '#ffd60a'; ctx.fillRect(0, 66, 1280, 3);
  text(ctx, `LAP ${Math.min(3, player.lap)}/3`, 20, 34, 36, '#ffffff', 'left', 900);
  text(ctx, `P${player.place}`, 196, 34, 40, '#ffd60a', 'left', 900);
  text(ctx, 'dari 8', 262, 40, 17, '#cbb8ff', 'left', 700);
  // Held item, big in the middle: readable before it is used.
  roundRect(ctx, 452, 7, 376, 53, 12);
  ctx.fillStyle = player.item ? 'rgba(255,214,10,.20)' : 'rgba(255,255,255,.07)';
  ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = player.item ? '#ffd60a' : 'rgba(255,255,255,.28)'; ctx.stroke();
  if (player.item) {
    drawItemIcon(ctx, player.item, 492, 34, 46);
    text(ctx, ITEMS[player.item].name, 526, 27, 23, '#ffffff', 'left', 900);
    text(ctx, ITEMS[player.item].hint, 526, 49, 14.5, '#ffe9b8', 'left', 700);
  } else {
    text(ctx, 'ITEM: ambil keranjang bercahaya', 640, 34, 19, '#cbb8ff', 'center', 800);
  }
  text(ctx, fmtTime(state.time), 862, 27, 24, '#ffffff', 'left', 900);
  text(ctx, player.bestLap ? `lap terbaik ${fmtTime(player.bestLap)}` : 'lap terbaik --:--.-',
    862, 50, 14.5, '#cbb8ff', 'left', 700);
  const kmh = Math.round(kartSpeed(player) * 0.62);
  text(ctx, `${kmh}`, 1218, 27, 30, player.boost > 0 ? '#38bdf8' : '#ffffff', 'right', 900);
  text(ctx, 'km/jam', 1218, 51, 13.5, '#cbb8ff', 'right', 700);
  text(ctx, '↑ gas • ←→ belok • SHIFT drift • SPACE item • R ulang',
    640, 786, 15, 'rgba(255,233,184,.92)', 'center', 700);
}

function drawMinimap(ctx, state) {
  const x = 14, y = 80, w = 204, h = 138;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(18,13,42,.88)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,214,10,.65)'; ctx.stroke();
  const sx = px => x + 10 + px / 1280 * (w - 20);
  const sy = py => y + 26 + (py - 66) / 734 * (h - 36);
  ctx.beginPath();
  SAMPLES.forEach((s, i) => i === 0 ? ctx.moveTo(sx(s.x), sy(s.y)) : ctx.lineTo(sx(s.x), sy(s.y)));
  ctx.closePath();
  ctx.strokeStyle = '#8f86c9'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath();
  SHORTCUT.path.forEach((p, i) => i === 0 ? ctx.moveTo(sx(p.x), sy(p.y)) : ctx.lineTo(sx(p.x), sy(p.y)));
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 4; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
  for (const k of state.karts) {
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
    if (k.isPlayer) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke(); }
  }
  text(ctx, 'PETA — gang potong = kuning', x + w / 2, y + 13, 13, '#ffe9b8', 'center', 900);
}

function drawStandings(ctx, state) {
  const x = 1054, y = 80, w = 212;
  roundRect(ctx, x, y, w, 240, 10);
  ctx.fillStyle = 'rgba(18,13,42,.88)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,214,10,.65)'; ctx.stroke();
  text(ctx, 'POSISI LIVE', x + w / 2, y + 17, 15, '#ffd60a', 'center', 900);
  const order = [...state.karts].sort((a, b) => a.place - b.place);
  order.forEach((k, i) => {
    const ry = y + 42 + i * 24;
    if (k.isPlayer) {
      roundRect(ctx, x + 6, ry - 11, w - 12, 22, 6);
      ctx.fillStyle = 'rgba(255,214,10,.28)'; ctx.fill();
    }
    text(ctx, `P${k.place}`, x + 14, ry, 16, '#ffffff', 'left', 900);
    ctx.fillStyle = k.color;
    roundRect(ctx, x + 52, ry - 8, 24, 16, 4); ctx.fill();
    text(ctx, k.name, x + 84, ry, 16, k.isPlayer ? '#ffd60a' : '#ffffff', 'left', 900);
    if (k.item) drawItemIcon(ctx, k.item, x + w - 22, ry, 24);
    if (k.finished) text(ctx, '🏁', x + w - 48, ry, 15, INK, 'center');
  });
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = 'rgba(18,13,42,.97)'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#ffd60a'; ctx.stroke();
}

function drawTitle(ctx, state) {
  panel(ctx, 330, 196, 620, 372);
  text(ctx, 'PASAR MALAM GP', 640, 252, 58, '#ffd60a', 'center', 900);
  text(ctx, 'Balapan kart mengelilingi pasar malam — 8 kart, 3 lap', 640, 300, 21, '#ffffff', 'center', 800);
  text(ctx, 'Ambil keranjang item: cabai turbo, kulit durian,', 640, 346, 19, '#ffe9b8', 'center', 700);
  text(ctx, 'layangan pengejar, es teh perisai. Drift untuk boost biru.', 640, 374, 19, '#ffe9b8', 'center', 700);
  text(ctx, 'Ada GANG POTONG di antara tenda — sempit, berisiko, cepat.', 640, 408, 19, '#7bf1d3', 'center', 800);
  text(ctx, '↑ gas   ← → belok   SHIFT drift   SPACE pakai item', 640, 452, 20, '#ffffff', 'center', 900);
  const blink = Math.sin(state.time * 4) > -0.25;
  if (blink) text(ctx, 'TEKAN ENTER / KLIK UNTUK BALAPAN', 640, 512, 27, '#ef476f', 'center', 900);
}

function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  text(ctx, 'PASAR MALAM GP — 3 LAP • 8 KART', 640, 112, 34, '#ffd60a', 'center', 900);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = n <= 3 - i ? '#e63946' : 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.arc(584 + i * 56, 168, 21, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff7e0'; ctx.stroke();
  }
  text(ctx, n > 0 ? String(n) : 'GO!', 640, 300, 120, '#ffffff', 'center', 900);
  text(ctx, 'Tahan ↑ saat GO — jangan curi start!', 640, 386, 22, '#ffe9b8', 'center', 800);
}

function drawResults(ctx, state) {
  const player = state.karts[0];
  panel(ctx, 390, 150, 500, 470);
  text(ctx, player.place === 1 ? '🏆 MENANG P1!' : `FINISH P${player.place}`,
    640, 206, 48, player.place === 1 ? '#ffd60a' : '#ffffff', 'center', 900);
  text(ctx, `Waktu ${fmtTime(player.finishTime)} • lap terbaik ${fmtTime(player.bestLap)}`,
    640, 252, 20, '#ffe9b8', 'center', 800);
  const order = [...state.karts].sort((a, b) => a.place - b.place);
  order.forEach((k, i) => {
    const ry = 296 + i * 33;
    if (k.isPlayer) {
      roundRect(ctx, 430, ry - 15, 420, 30, 8);
      ctx.fillStyle = 'rgba(255,214,10,.30)'; ctx.fill();
    }
    text(ctx, `P${k.place}`, 452, ry, 21, '#ffffff', 'left', 900);
    ctx.fillStyle = k.color; roundRect(ctx, 504, ry - 10, 32, 20, 5); ctx.fill();
    text(ctx, k.name, 548, ry, 21, k.isPlayer ? '#ffd60a' : '#ffffff', 'left', 900);
    text(ctx, k.finishTime ? fmtTime(k.finishTime) : `lap ${Math.min(3, k.lap)}/3`,
      828, ry, 18, '#cbb8ff', 'right', 800);
  });
  text(ctx, 'ENTER / KLIK — BALAPAN LAGI', 640, 582, 25, '#ef476f', 'center', 900);
}
