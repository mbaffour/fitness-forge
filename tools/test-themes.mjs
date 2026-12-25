// Can everything be read in every theme?   node tools/test-themes.mjs
// Reads the colours out of style.css and checks WCAG contrast (4.5 for text),
// that every theme is offered, applied and precached, and, where Playwright is
// installed, that text holds up over each scene as it is actually drawn.
import fs from 'fs'; import { createRequire } from 'module';
const R = new URL('../', import.meta.url), read = (f) => fs.readFileSync(new URL(f, R), 'utf8');
const css = read('src/style.css'), pages = read('src/components/settings.js'), main = read('src/main.js'), sw = read('sw.js');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const vars = (body) => Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const base = vars(css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {'))));
const themes = { forge: base };
for (const m of css.matchAll(/^html\[data-theme="(\w+)"\] \{([^}]*--bg:[^}]*)\}/gm)) themes[m[1]] = { ...base, ...vars(m[2]) };
const rgb = (h) => { const x = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); };
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const [id, t] of Object.entries(themes)) {
  const c = (k) => rgb(t[k]);
  for (const s of ['--bg', '--bg-2', '--bg-3']) for (const k of ['--text', '--text-2', '--text-3']) { const v = con(c(k), c(s)); ok(v >= 4.5, `${id}: ${k} on ${s} is ${v.toFixed(2)}`); }
  for (const k of ['--fire', '--ember', '--steel', '--forge-green', '--danger']) { const v = con(c(k), c('--bg-2')); ok(v >= 4.5, `${id}: ${k} on a card is ${v.toFixed(2)}`); }
  ok(con(c('--bg'), c('--fire')) >= 4.5, `${id}: the main button's label is ${con(c('--bg'), c('--fire')).toFixed(2)}`);
  const row = pages.match(new RegExp(`\\['${id}', '[^']+', '(#\\w+)', '(#\\w+)', '(#\\w+)', '(#\\w+)', '(#\\w+)'\\]`));
  ok(row && row[1] === t['--bg'] && row[2] === t['--bg-2'] && row[3] === t['--fire'], `${id}: its tile shows its real colours`);
  ok(row && [row[4], row[5]].every((x) => ['--steel', '--ember', '--forge-green'].some((k) => t[k] === x)), `${id}: the tile's bars are its own colours`);
  ok(main.includes(`'${id}'`), `${id}: can be applied`);
  if (t['--scene']) ok(fs.existsSync(new URL(`src/scenes/${id}.svg`, R)) && sw.includes(`./src/scenes/${id}.svg`) && t['--scene'].includes(`scenes/${id}.svg`), `${id}: scene is drawn and precached`);
}
ok(Object.keys(themes).length === 16, `16 themes, found ${Object.keys(themes).length}`);
let pw = null; try { pw = createRequire(import.meta.url)('playwright'); } catch { console.log('Playwright is not here: scenes not measured'); }
if (pw) {
  const b = await pw.chromium.launch(), p = await b.newPage();
  for (const [id, t] of Object.entries(themes)) {
    if (!t['--scene']) continue;
    const svg = 'data:image/svg+xml;base64,' + Buffer.from(read(`src/scenes/${id}.svg`)).toString('base64');
    const px = await p.evaluate(async ([src, bg]) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = 600; c.height = 250; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 600, 250); g.drawImage(i, 0, 0, 600, 250); const d = g.getImageData(0, 0, 600, 250).data, s = new Set(); for (let k = 0; k < d.length; k += 4) s.add(d[k] * 65536 + d[k + 1] * 256 + d[k + 2]); return [...s]; }, [svg, t['--bg']]);
    const worst = (k) => Math.min(...px.map((v) => con(rgb(t[k]), [v >> 16, (v >> 8) & 255, v & 255])));
    ok(worst('--text') >= 7, `${id}: titles over the scene ${worst('--text').toFixed(2)}`); ok(worst('--text-2') >= 4.5, `${id}: small text over the scene ${worst('--text-2').toFixed(2)}`); ok(worst('--fire') >= 3, `${id}: the tab mark over the scene ${worst('--fire').toFixed(2)}`);
  }
  await b.close();
}
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
