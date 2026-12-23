// track.js — Pasar Malam GP circuit geometry: centreline, shortcut gang,
// warung tents, crates, item-basket rows and the finish gapura position.
// The whole night-market circuit fits one 1280x800 frame on purpose:
// track, grid, baskets, lap counter and finish read at a glance.

export const WORLD = { w: 1280, h: 800, hudH: 66 };
export const TRACK_HALF = 49;          // half the asphalt width, px
export const SHORTCUT_HALF = 23;       // the gang between tents is narrow

// Centreline control points, clockwise from the finish straight (bottom).
const CONTROL = [
  [640, 692], [845, 692], [1005, 652], [1082, 542], [1046, 424],
  [926, 362], [942, 252], [832, 162], [662, 192], [522, 142],
  [382, 172], [302, 262], [182, 302], [152, 432], [222, 542],
  [362, 592], [472, 642],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map(i => 0.5 * (
    2 * p1[i] + (-p0[i] + p2[i]) * t +
    (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
    (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}

/** Sampled centreline: points with heading, normal and curvature. */
export const SAMPLES = (() => {
  const pts = [];
  const per = 18;
  for (let s = 0; s < CONTROL.length; s++) {
    const p0 = CONTROL[(s + CONTROL.length - 1) % CONTROL.length];
    const p1 = CONTROL[s];
    const p2 = CONTROL[(s + 1) % CONTROL.length];
    const p3 = CONTROL[(s + 2) % CONTROL.length];
    for (let k = 0; k < per; k++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, k / per);
      pts.push({ x, y });
    }
  }
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    pts[i].tx = dx / len; pts[i].ty = dy / len;      // tangent
    pts[i].nx = -dy / len; pts[i].ny = dx / len;     // normal
    pts[i].angle = Math.atan2(dy, dx);
  }
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 6) % n], b = pts[(i + 6) % n];
    let d = b.angle - a.angle;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    pts[i].curve = d;                                // signed bend ahead
  }
  return pts;
})();

export const LAP_SAMPLES = SAMPLES.length;

/** Point at sample index (fractional, wraps) shifted sideways by lane px. */
export function trackPoint(index, lane = 0) {
  const n = LAP_SAMPLES;
  const i = ((Math.floor(index) % n) + n) % n;
  const j = (i + 1) % n, f = index - Math.floor(index);
  const a = SAMPLES[i], b = SAMPLES[j];
  return {
    x: a.x + (b.x - a.x) * f + a.nx * lane,
    y: a.y + (b.y - a.y) * f + a.ny * lane,
    angle: a.angle, curve: a.curve,
  };
}

/** Nearest centreline sample to (x, y): index and distance in px. */
export function nearestSample(x, y) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < LAP_SAMPLES; i++) {
    const dx = SAMPLES[i].x - x, dy = SAMPLES[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// The shortcut: a narrow gang between warung tents cutting the right-hand
// hairpin. Entry/exit are centreline indices; the gang itself is a polyline.
export const SHORTCUT = (() => {
  const from = nearestSample(1032, 452).index;
  const to = nearestSample(936, 282).index;
  const a = SAMPLES[from], b = SAMPLES[to];
  // Waypoints slalom between the two guard crates: west of the first,
  // east of the second, so a clean line exists but is easy to miss.
  const path = [
    { x: a.x, y: a.y }, { x: 1008, y: 428 }, { x: 966, y: 380 },
    { x: 984, y: 336 }, { x: 962, y: 300 }, { x: b.x, y: b.y },
  ];
  return { from, to, path, savedSamples: ((to - from + LAP_SAMPLES) % LAP_SAMPLES) };
})();

/** Distance from (x, y) to the shortcut gang polyline. */
export function shortcutDist(x, y) {
  let best = Infinity;
  const p = SHORTCUT.path;
  for (let i = 0; i + 1 < p.length; i++) {
    const ax = p[i].x, ay = p[i].y, bx = p[i + 1].x, by = p[i + 1].y;
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)));
  }
  return best;
}

/** True when (x, y) is on asphalt: main track or the shortcut gang. */
export function onAsphalt(x, y) {
  return nearestSample(x, y).dist <= TRACK_HALF || shortcutDist(x, y) <= SHORTCUT_HALF;
}

// Finish gapura sits on sample 0, heading east along the bottom straight.
export const FINISH = { index: 0, x: SAMPLES[0].x, y: SAMPLES[0].y, angle: SAMPLES[0].angle };

// Item baskets (keranjang): four rows of three across the asphalt.
export const BASKET_ROWS = [26, 96, 168, 238].map(index =>
  [-30, 0, 30].map(lane => ({ index, lane, ...trackPoint(index, lane) })));

// Warung tents ringing the circuit: striped awnings with food names.
export const TENTS = [
  { x: 430, y: 300, w: 118, h: 62, name: 'SATE MADURA', c1: '#e4572e', c2: '#ffd166' },
  { x: 740, y: 312, w: 118, h: 62, name: 'MARTABAK', c1: '#2a9d8f', c2: '#f4f1de' },
  { x: 430, y: 500, w: 118, h: 62, name: 'BAKSO SOLO', c1: '#4361ee', c2: '#ffd166' },
  { x: 770, y: 500, w: 118, h: 62, name: 'ES TEH JUMBO', c1: '#ef476f', c2: '#f4f1de' },
  { x: 600, y: 268, w: 104, h: 54, name: 'KOPI JOSS', c1: '#7b2d8b', c2: '#ffd166' },
  { x: 600, y: 532, w: 104, h: 54, name: 'DODOL GARUT', c1: '#f77f00', c2: '#f4f1de' },
  { x: 1018, y: 268, w: 104, h: 58, name: 'KERUPUK', c1: '#06d6a0', c2: '#ffd166' },
  { x: 820, y: 428, w: 96, h: 56, name: 'CILOK', c1: '#e4572e', c2: '#f4f1de' },
  { x: 96, y: 150, w: 110, h: 56, name: 'NASI KUCING', c1: '#2a9d8f', c2: '#ffd166' },
  { x: 1078, y: 140, w: 110, h: 56, name: 'TAHU BULAT', c1: '#ef476f', c2: '#ffd166' },
  { x: 96, y: 700, w: 116, h: 52, name: 'PASAR MALAM', c1: '#4361ee', c2: '#f4f1de' },
];

// Solid crates: two guard the shortcut gang, the rest dress the infield.
export const CRATES = [
  { x: 1000, y: 384, r: 15 }, { x: 946, y: 332, r: 15 },
  { x: 330, y: 410, r: 16 }, { x: 880, y: 452, r: 16 },
  { x: 520, y: 430, r: 14 }, { x: 732, y: 452, r: 14 },
];

// Ferris wheel (bianglala) in the infield, string-light poles around it.
export const FERRIS = { x: 640, y: 402, r: 86 };
export const LIGHT_POLES = [
  [300, 210], [640, 250], [980, 210], [250, 470], [1030, 600],
  [420, 620], [860, 620], [640, 560], [180, 640], [1120, 330],
];

/** Nearest sample within +-window of a known index. Progress tracking uses
 * this so parallel hairpin branches can never teleport a kart's lap count. */
export function nearestSampleWindow(x, y, center, window = 30) {
  let best = center, bestD = Infinity;
  for (let o = -window; o <= window; o++) {
    const i = ((center + o) % LAP_SAMPLES + LAP_SAMPLES) % LAP_SAMPLES;
    const dx = SAMPLES[i].x - x, dy = SAMPLES[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}
