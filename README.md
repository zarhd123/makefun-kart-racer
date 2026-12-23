# makefun-kart-racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zarhd123/makefun-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zarhd123/makefun-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Pasar Malam GP.** A complete kart racer around an Indonesian night
market, whole circuit in one frame: 8 karts on the start grid under the
finish gapura, ferris wheel (bianglala) in the infield, striped warung
tents (sate, martabak, bakso, es teh jumbo), string lights, and
red-white track edges that read at a glance. Three laps against seven
named AI rivals with live P1–P8 standings, a minimap, lap counter and
best-lap timer.

- **Keranjang item pickups** — glowing shopping baskets on the asphalt
  grant one of four items, shown large in the HUD: **cabai turbo**
  (chili flame boost), **kulit durian** (spiky trap dropped behind),
  **layangan** (a kite that flies at the kart ahead and slows it), and
  **es teh perisai** (a shield that eats one hit). Trailing racers draw
  stronger comeback items.
- **Drift boost** — hold Shift through a bend, charge the slide, release
  for a clear blue-flame boost with skid marks.
- **Gang Potong shortcut** — a narrow sandy alley between the warung
  tents cuts the right-hand hairpin, guarded by crates; it shows as a
  yellow gap on the minimap and saves real time if you thread it clean.
- **Exactly-one-spin hits** — a durian trap or a hard crate hit spins
  your kart precisely 360°, then you drive on; no chain stuns.
- Countdown start, final-lap banner, confetti finish under the gapura,
  results panel with best lap, race again. Keyboard (arrows/WASD,
  Shift drift, Space item, R restart, M mute) or hold the mouse to
  steer. Synth WebAudio engine and effects, static files only, no
  network requests, no libraries — everything is drawn in canvas code.

## Run it

```sh
node serve.ts --port 8173   # then open http://localhost:8173/
# or just open game/index.html in desktop Chrome
node play.mjs               # headless playtest: full race, 13 checks
node shots.mjs              # regenerate the 4 screenshots at 1280x800
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in + dossier
```

## Layout

- `game/index.html` + `game/css/kart.css` + `game/js/` — one job per
  file: `track.js` circuit geometry, shortcut gang, tents and baskets;
  `karts.js` kart physics, drift, one-spin hits and AI rivals;
  `items.js` keranjang pickups and the four item effects; `race.js`
  countdown, laps, places, finish and results; `render.js` all drawing
  (track, karts, HUD, minimap, standings); `sound.js` synth audio.
- `main.ts` copies `game/` + `screenshots/` to `/output` and writes
  `dossier.json` via the vendored `vendor/makefun-game.ts`.
- `screenshots/` — cover (grid under the gapura, baskets, lap counter,
  finish in one frame), keranjang item moment, drift at the Gang Potong
  mouth, P1 finish with results. Real headless-Chromium renders of the
  running game.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
