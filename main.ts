// Pasar Malam GP — hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file into /output and writes
// /output/dossier.json via buildDossier from the vendored make.fun library.
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync }
  from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

let dossier: string | undefined;
try {
  dossier = buildDossier(out, caps);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`Pasar Malam GP hand-in refused: ${err.message}`);
  process.exitCode = 1;
}

if (dossier !== undefined) {
  writeFileSync(join(out, 'dossier.json'), dossier);
  const problems = validateHandIn(out);
  if (problems.length) {
    for (const problem of problems) console.error(`  hand-in: ${problem}`);
    process.exitCode = 1;
  } else {
    console.log('Pasar Malam GP hand-in: game/ + screenshots/ copied, dossier.json written — OK');
    console.log(summarizeDossier(join(out, 'dossier.json')));
  }
}

/** Check the copied hand-in against the caps the scorer enforces. */
function validateHandIn(outDir: string): string[] {
  const problems: string[] = [];
  if (!existsSync(join(outDir, 'game', 'index.html'))) {
    problems.push('game/index.html is missing');
  }
  const shots = readdirSync(join(outDir, 'screenshots'))
    .filter((name) => /\.(jpe?g|png)$/i.test(name));
  if (shots.length < 3 || shots.length > caps.screenshots.max) {
    problems.push(`screenshots: ${shots.length} found, need 3-${caps.screenshots.max}`);
  }
  for (const shot of shots.slice().sort()) {
    const bytes = statSync(join(outDir, 'screenshots', shot)).size;
    if (bytes > caps.screenshots.max_bytes) {
      problems.push(`screenshots/${shot} is ${bytes} bytes, over 256 KiB`);
    }
    const size = imageSize(join(outDir, 'screenshots', shot));
    if (size && (Math.max(size.width, size.height) > 1280 ||
                 Math.min(size.width, size.height) < 480)) {
      problems.push(`screenshots/${shot} is ${size.width}x${size.height}, outside 1280/480`);
    }
  }
  let gameFiles = 0;
  let gameBytes = 0;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else { gameFiles++; gameBytes += statSync(path).size; }
    }
  };
  walk(join(outDir, 'game'));
  if (gameFiles > caps.game_max_files) {
    problems.push(`game/ holds ${gameFiles} files, over ${caps.game_max_files}`);
  }
  if (gameBytes > caps.game_max_bytes) {
    problems.push(`game/ is ${gameBytes} bytes, over the 48 MiB cap`);
  }
  return problems;
}

/** Width/height from a PNG IHDR or JPEG start-of-frame, or null. */
function imageSize(path: string): { width: number; height: number } | null {
  const bytes = readFileSync(path);
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8) {
      return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

/** One line per source file in the dossier — what the judge outline shows. */
function summarizeDossier(dossierPath: string): string {
  const parsed = JSON.parse(readFileSync(dossierPath, 'utf8')) as { text?: string };
  const heading = /^### (.+) \((\d+) lines, (\d+) bytes\)$/gm;
  const lines: string[] = [];
  let totalBytes = 0;
  let match: RegExpExecArray | null;
  while ((match = heading.exec(parsed.text ?? '')) !== null) {
    totalBytes += Number(match[3]);
    lines.push(`  source: ${match[1]} (${match[2]} lines, ${match[3]} bytes)`);
  }
  return [
    `dossier sources (${lines.length} files, ${totalBytes.toLocaleString('en-US')} bytes):`,
    ...lines,
  ].join('\n');
}
