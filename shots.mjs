// shots.mjs — 4 real screenshots (1280x800 PNG) of the running game:
// cover grid under the gapura, keranjang item moment, drift at the
// shortcut gang mouth, P1 finish with results. Cover is first by name.
// Run: node shots.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchGame, sleep } from './cdp.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const plan = [
  ['01-cover.png', 'cover'],
  ['02-item-keranjang.png', 'item'],
  ['03-drift-gang-potong.png', 'drift'],
  ['04-finish-p1.png', 'finish'],
];
mkdirSync(join(here, 'screenshots'), { recursive: true });
for (const [file, shot] of plan) {
  const page = await launchGame(`?shot=${shot}`);
  try {
    await sleep(420);                       // let flames/confetti settle in
    const png = await page.screenshot('png');
    const path = join(here, 'screenshots', file);
    writeFileSync(path, png);
    // Palette-quantize to 256 colours: flat night-market art stays crisp
    // and drops from ~370 KiB to ~120 KiB, under the 256 KiB cap.
    execFileSync('python3', ['-c',
      'import sys; from PIL import Image; im = Image.open(sys.argv[1]).convert("RGB");' +
      'im.quantize(colors=256, method=Image.MEDIANCUT).save(sys.argv[1], optimize=True)', path]);
    const { statSync } = await import('node:fs');
    console.log(`${file}  ${statSync(path).size} bytes  ${await page.eval('JSON.stringify(window.__game.summary())')}`);
  } finally {
    await page.close();
  }
}
