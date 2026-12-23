// items.js — keranjang belanja pickups and the four pasar-malam items:
// cabai rawit turbo, kulit durian trap, layangan kite that slows the kart
// ahead, and es teh shield. Trailing racers draw stronger comeback items.

import { BASKET_ROWS } from './track.js';
import { hitKart } from './karts.js';

export const ITEMS = {
  cabai:    { name: 'CABAI TURBO',  short: 'Cabai',    color: '#e63946', hint: 'SPACE: turbo api' },
  durian:   { name: 'KULIT DURIAN', short: 'Durian',   color: '#80b918', hint: 'SPACE: jebakan di belakang' },
  layangan: { name: 'LAYANGAN',     short: 'Layangan', color: '#4cc9f0', hint: 'SPACE: perlambat kart di depan' },
  esteh:    { name: 'ES TEH PERISAI', short: 'Es Teh', color: '#ffb703', hint: 'SPACE: perisai sekali pakai' },
};

/** Fresh basket rows; each basket respawns a few seconds after pickup. */
export function makeBaskets() {
  return BASKET_ROWS.flat().map(b => ({ x: b.x, y: b.y, active: true, respawn: 0, bob: (b.x + b.y) % 6 }));
}

/** Weighted draw: the further back you are, the better the comeback odds. */
export function drawItem(place, rand = Math.random) {
  const back = (place - 1) / 7;                       // 0 leader .. 1 last
  const table = [
    ['cabai', 0.24 + back * 0.34],
    ['layangan', 0.14 + back * 0.26],
    ['durian', 0.34 - back * 0.16],
    ['esteh', 0.28 - back * 0.18],
  ];
  let roll = rand();
  for (const [id, w] of table) { if ((roll -= w) <= 0) return id; }
  return 'cabai';
}

/**
 * Use the held item. Mutates karts/traps/kites, returns a banner message
 * for the HUD (or null). `karts` is sorted by place for kite targeting.
 */
export function useItem(kart, karts, traps, kites) {
  const id = kart.item;
  if (!id) return null;
  kart.item = null;
  if (id === 'cabai') {
    kart.boost = Math.max(kart.boost, 1.7);
    kart.boostKind = 'cabai';
    return kart.isPlayer ? 'CABAI TURBO! Api di roda!' : null;
  }
  if (id === 'esteh') {
    kart.shield = 14;
    return kart.isPlayer ? 'ES TEH: perisai aktif!' : null;
  }
  if (id === 'durian') {
    traps.push({
      x: kart.x - Math.cos(kart.angle) * 34,
      y: kart.y - Math.sin(kart.angle) * 34,
      owner: kart.i, age: 0,
    });
    return kart.isPlayer ? 'Kulit durian ditinggal di belakang!' : null;
  }
  if (id === 'layangan') {
    const ahead = karts.filter(o => o !== kart && o.total > kart.total && !o.finished)
      .sort((a, b) => a.total - b.total)[0]
      || karts.filter(o => o !== kart).sort((a, b) => b.total - a.total)[0];
    if (ahead) kites.push({ x: kart.x, y: kart.y - 30, from: kart, target: ahead, t: 0 });
    return kart.isPlayer ? `Layangan mengejar ${ahead ? ahead.name : ''}!` : null;
  }
  return null;
}

/** Per-frame item world: basket pickups, trap hits, kite flights. */
export function stepItems(state, dt) {
  const events = [];
  for (const b of state.baskets) {
    if (!b.active) {
      b.respawn -= dt;
      if (b.respawn <= 0) b.active = true;
      continue;
    }
    for (const k of state.karts) {
      if (k.item || k.finished) continue;
      if (Math.hypot(k.x - b.x, k.y - b.y) < 30) {
        b.active = false; b.respawn = 6;
        k.item = drawItem(k.place, state.rand);
        k.aiItemAt = state.time + 1.2 + (k.i % 4) * 0.7;
        events.push({ type: 'pickup', kart: k, item: k.item });
        break;
      }
    }
  }
  for (let i = state.traps.length - 1; i >= 0; i--) {
    const trap = state.traps[i];
    trap.age += dt;
    if (trap.age > 26) { state.traps.splice(i, 1); continue; }
    for (const k of state.karts) {
      if (k.i === trap.owner && trap.age < 1.2) continue;
      if (Math.hypot(k.x - trap.x, k.y - trap.y) < 26) {
        const result = hitKart(k);
        state.traps.splice(i, 1);
        events.push({ type: result === 'spin' ? 'trap-spin' : 'shield-pop', kart: k });
        break;
      }
    }
  }
  for (let i = state.kites.length - 1; i >= 0; i--) {
    const kite = state.kites[i];
    kite.t += dt;
    const tx = kite.target.x, ty = kite.target.y - 26;
    kite.x += (tx - kite.x) * Math.min(1, dt * 2.6);
    kite.y += (ty - kite.y) * Math.min(1, dt * 2.6) - Math.sin(kite.t * 7) * 22 * dt;
    if (kite.t > 1.1 && Math.hypot(kite.x - tx, kite.y - ty) < 42) {
      if (kite.target.shield > 0) {
        kite.target.shield = 0;
        events.push({ type: 'shield-pop', kart: kite.target });
      } else {
        kite.target.slow = 2.6;
        events.push({ type: 'kite-slow', kart: kite.target, from: kite.from });
      }
      state.kites.splice(i, 1);
    } else if (kite.t > 4) state.kites.splice(i, 1);
  }
  return events;
}
