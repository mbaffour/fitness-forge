// Writes the two lists of modules in index.html: what start.js needs for the first
// question, and everything main.js reaches through static imports, nearest first. Run it after adding or removing a
// file; `--check` only says whether the list, and PRECACHE in sw.js, are complete.
import fs from 'node:fs'; import path from 'node:path';
const root = path.join(import.meta.dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const lazy = new Set();
const reach = (from) => { const seen = new Set(), queue = [from]; while (queue.length) {
  const f = queue.shift(); if (seen.has(f)) continue; seen.add(f);
  const s = read(f), at = (m) => path.posix.join(path.posix.dirname(f), m);
  for (const m of s.matchAll(/^(?:import\s*|(?:import|export)\b[^;'"`()]*?\bfrom\s*)['"](\.[^'"\s]+\.js)['"]/gm)) queue.push(at(m[1]));
  for (const m of s.matchAll(/\bimport\(\s*['"](\.[^'"\s]+\.js)['"]/g)) lazy.add(at(m[1]));
} return seen; };
const first = reach('src/start.js'), seen = new Set([...first, ...reach('src/main.js')]), rest = [...seen].filter((f) => !first.has(f)); lazy.delete('src/main.js');
const list = `${[...first].map((f) => `  <link rel="modulepreload" href="${f}">`).join('\n')}
  <script>
    window.__known = (function () { try { return (localStorage.getItem('fitness_forge_v1') || '').indexOf('"onboarded":true') > -1; } catch (e) { return false; } })();
    window.__fetchApp = function () { '${rest.map((f) => f.slice(4, -3)).join(' ')}'.split(' ').forEach(function (f) { var l = document.createElement('link'); l.rel = 'modulepreload'; l.href = 'src/' + f + '.js'; document.head.append(l); }); };
    if (window.__known) window.__fetchApp();
  </script>`;
const html = read('index.html'), now = html.replace(/(<!-- preload -->)[\s\S]*?( *<!-- \/preload -->)/, `$1\n${list}\n$2`), sw = read('sw.js');
const late = new Set([...lazy].flatMap((f) => [...reach(f)])), gone = [...seen, ...late].filter((f) => !sw.includes(`'./${f}'`));
if (gone.length) { console.log('not in PRECACHE:', gone.join(', ')); process.exitCode = 1; }
if (process.argv.includes('--check')) { if (now !== html) { console.log('index.html: run node tools/preload.mjs'); process.exitCode = 1; } else console.log(`${seen.size} modules, all listed`); }
else { fs.writeFileSync(path.join(root, 'index.html'), now); console.log(`${seen.size} modules listed, ${lazy.size} loaded later`); }
