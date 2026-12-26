// Writes the <link rel="modulepreload"> list in index.html: every module main.js
// reaches through static imports, nearest first. Run it after adding or removing a
// file; `--check` only says whether the list, and PRECACHE in sw.js, are complete.
import fs from 'node:fs'; import path from 'node:path';
const root = path.join(import.meta.dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const seen = new Set(), queue = ['src/main.js'], lazy = new Set();
while (queue.length) {
  const f = queue.shift(); if (seen.has(f)) continue; seen.add(f);
  const s = read(f), at = (m) => path.posix.join(path.posix.dirname(f), m);
  for (const m of s.matchAll(/^(?:import\s*|(?:import|export)\b[^;'"`()]*?\bfrom\s*)['"](\.[^'"\s]+\.js)['"]/gm)) queue.push(at(m[1]));
  for (const m of s.matchAll(/\bimport\(\s*['"](\.[^'"\s]+\.js)['"]/g)) lazy.add(at(m[1]));
}
const list = [...seen].map((f) => `  <link rel="modulepreload" href="${f}">`).join('\n');
const html = read('index.html'), now = html.replace(/(<!-- preload -->)[\s\S]*?( *<!-- \/preload -->)/, `$1\n${list}\n$2`), sw = read('sw.js');
const gone = [...seen, ...lazy].filter((f) => !sw.includes(`'./${f}'`));
if (gone.length) { console.log('not in PRECACHE:', gone.join(', ')); process.exitCode = 1; }
if (process.argv.includes('--check')) { if (now !== html) { console.log('index.html: run node tools/preload.mjs'); process.exitCode = 1; } else console.log(`${seen.size} modules, all listed`); }
else { fs.writeFileSync(path.join(root, 'index.html'), now); console.log(`${seen.size} modules listed, ${lazy.size} loaded later`); }
