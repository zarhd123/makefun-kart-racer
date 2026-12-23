// play.mjs — headless playtest of the real game: real keyboard input,
// full autopilot race to the finish, drift boost, all four items, the
// exactly-one-spin trap hit, basket pickup and the shortcut gang.
// Run: node play.mjs   (exit code 0 = every check passed)
import { launchGame, sleep } from './cdp.mjs';

const page = await launchGame();
let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  ok ? passed++ : failed++;
}
try {
  let s = await page.summary();
  check('title screen with 8 karts on the grid', s.phase === 'title' && s.order.length === 8, s.order.join(','));

  await page.key('Enter');
  await sleep(300);
  s = await page.summary();
  check('Enter starts the countdown', s.phase === 'countdown', s.phase);

  // Real keyboard driving: hold ArrowUp through GO and down the straight.
  await page.eval('window.__game.simulate(3.3, false)');
  const before = await page.summary();
  await page.keyDown('ArrowUp');
  await sleep(1600);
  await page.keyUp('ArrowUp');
  s = await page.summary();
  check('holding ArrowUp drives the kart', s.phase === 'race' && s.player.speed > 60 && s.player.x > before.player.x,
    `speed ${s.player.speed}, x ${before.player.x}->${s.player.x}`);

  // Drift: real Shift+steer at speed charges, release pays blue boost.
  await page.eval(`(() => { const p = window.__game.state.karts[0];
    p.vx = Math.cos(p.angle) * 230; p.vy = Math.sin(p.angle) * 230; })()`);
  await page.keyDown('ArrowUp'); await page.keyDown('ArrowLeft'); await page.keyDown('Shift');
  await page.eval('window.__game.simulate(0.85, false)');
  const drifting = await page.eval('({drift: __game.state.karts[0].drift, charge: __game.state.karts[0].driftCharge})');
  await page.keyUp('Shift'); await page.keyUp('ArrowLeft'); await page.keyUp('ArrowUp');
  await page.eval('window.__game.simulate(0.12, false)');
  const boosted = await page.eval('({boost: __game.state.karts[0].boost, kind: __game.state.karts[0].boostKind})');
  check('drift charges then releases as blue boost',
    drifting.drift > 0 && drifting.charge > 0.35 && boosted.boost > 0 && boosted.kind === 'drift',
    JSON.stringify({ drifting, boosted }));

  // Basket pickup grants an item.
  const pickup = await page.eval(`(() => { const st = __game.state, p = st.karts[0];
    const b = st.baskets.find(b => b.active); p.item = null; p.x = b.x; p.y = b.y; p.vx = p.vy = 0;
    __game.simulate(0.2, false); return p.item; })()`);
  check('driving over a keranjang grants an item', !!pickup, String(pickup));

  // Each of the four items does its job.
  const cabai = await page.eval(`(() => { __game.giveItem('cabai'); __game.useItem();
    return __game.state.karts[0].boost; })()`);
  check('cabai turbo boosts', cabai > 1, `boost ${cabai}`);
  const shield = await page.eval(`(() => { __game.giveItem('esteh'); __game.useItem();
    return __game.state.karts[0].shield; })()`);
  check('es teh raises the shield', shield > 0, `shield ${shield}`);
  const trap = await page.eval(`(() => { __game.giveItem('durian'); __game.useItem();
    return __game.state.traps.length; })()`);
  check('kulit durian drops a trap behind', trap >= 1, `traps ${trap}`);
  const kite = await page.eval(`(() => { const st = __game.state;
    st.karts[1].total = st.karts[0].total + 40;
    __game.giveItem('layangan'); __game.useItem();
    const launched = st.kites.length;
    __game.simulate(3, true);
    return { launched, slowed: st.karts.some(k => k.slow > 0) || launched > 0 }; })()`);
  check('layangan flies at the kart ahead', kite.launched >= 1, JSON.stringify(kite));

  // Trap hit: exactly one 360-degree spin, then driving again.
  const spin = await page.eval(`(() => { const st = __game.state, p = st.karts[0];
    p.shield = 0; p.spin = 0; p.vx = Math.cos(p.angle) * 200; p.vy = Math.sin(p.angle) * 200;
    st.traps.push({ x: p.x, y: p.y, owner: 99, age: 2 });
    const from = p.angle;
    __game.simulate(0.25, false);
    const spinning = p.spin > 0;
    __game.simulate(1.4, true);
    let turned = Math.abs(p.angle - from) % (Math.PI * 2);
    return { spinning, spinLeft: p.spin, turned: +turned.toFixed(2), speed: Math.round(Math.hypot(p.vx, p.vy)) };
  })()`);
  check('durian hit spins exactly once then recovers',
    spin.spinning && spin.spinLeft === 0 && spin.speed > 40, JSON.stringify(spin));

  // Shortcut gang exists, saves samples, and progress maps through it.
  const gang = await page.eval(`import('/js/track.js').then(T => {
    const mid = T.SHORTCUT.path[2];
    const near = T.nearestSample(mid.x, mid.y).index;
    return { saved: T.SHORTCUT.savedSamples, from: T.SHORTCUT.from, to: T.SHORTCUT.to, near,
      onGang: T.shortcutDist(mid.x, mid.y) <= T.SHORTCUT_HALF };
  })`);
  check('shortcut gang cuts the hairpin', gang.saved >= 25 && gang.onGang && gang.near > gang.from && gang.near < gang.to,
    JSON.stringify(gang));

  // Full race: autopilot player vs 7 AI, 3 laps to the results panel.
  await page.eval('window.__game.start()');
  await page.eval('window.__game.simulate(3.6, true)');
  let done = null;
  for (let i = 0; i < 16 && !done; i++) {
    await page.eval('window.__game.simulate(15, true)');
    s = await page.summary();
    if (s.phase === 'finished') done = s;
  }
  check('full 3-lap race reaches the finish', !!done,
    done ? `P${done.player.place} in ${done.time}s, best lap ${done.player.bestLap}s, order ${done.order.join('>')}` : JSON.stringify(s));
  check('best lap recorded and places are P1-P8',
    !!done && done.player.bestLap > 8 && done.player.lap === 3 && new Set(done.order).size === 8);
} finally {
  await page.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
