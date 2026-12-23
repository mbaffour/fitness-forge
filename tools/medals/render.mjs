// ═══════════════════════════════════════════
//   Badge medals, rendered in Blender → media/medals/<icon>-<tier>.webp
//   One-time generator (NOT shipped to the app). Needs Playwright, ffmpeg, and
//   a Python that has Blender's `bpy` module:
//     uv venv --python 3.13 v && uv pip install --python v/bin/python bpy numpy
//     node tools/medals/render.mjs v/bin/python [work folder]
//   Makes only what is missing, so a new badge icon is one more run.
// ═══════════════════════════════════════════
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
const { ICONS } = await import('../../src/data/icons.js');
const { MEDAL_ICONS } = await import('../../src/data/medals.js');
const here = dirname(fileURLToPath(import.meta.url)), out = resolve(here, '../../media/medals');
const [python, work = join(tmpdir(), 'forge-medals')] = process.argv.slice(2);
if (!python) { console.error('usage: node tools/medals/render.mjs <python with bpy> [work folder]'); process.exit(1); }
mkdirSync(work, { recursive: true }); mkdirSync(out, { recursive: true });

const METALS = ['bronze', 'silver', 'gold', 'platinum'], want = [];
for (const icon of new Set(Object.values(MEDAL_ICONS))) METALS.forEach((m, i) => { if (!existsSync(join(out, `${icon}-${i + 1}.webp`))) want.push([join(work, `${icon}.png`), m, join(work, `${icon}-${i + 1}.png`)]); });
const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 512, height: 512 } });
for (const icon of new Set(Object.values(MEDAL_ICONS))) {
  await p.setContent(`<body style="margin:0;background:#000"><svg width="512" height="512" viewBox="-9.5 -9.5 43 43" fill="none" stroke="#fff" color="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</svg>`);
  await p.screenshot({ path: join(work, `${icon}.png`) });
}
await b.close();
const jobs = want.filter(([, , png]) => !existsSync(png));     // an interrupted run picks up where it stopped
console.log(`${jobs.length} to render`);
const half = Math.ceil(jobs.length / 2);
await Promise.all([jobs.slice(0, half), jobs.slice(half)].filter((l) => l.length).map((list, i) => new Promise((ok, no) => {
  const f = join(work, `jobs${i}.json`); writeFileSync(f, JSON.stringify(list));
  spawn(python, ['-I', join(here, 'medal.py'), f], { stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', (c) => (c ? no(new Error(`Blender stopped: ${c}`)) : ok()));
})));
for (const [, , png] of want) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-quality', '84', join(out, png.split('/').pop().replace('.png', '.webp'))]);
console.log('done');
