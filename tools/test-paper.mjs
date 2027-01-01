// node tools/test-paper.mjs — a plan on paper: letters, lines, and a file any reader opens.
import { planPDF, wrap, widthOf, plain, odd, SIZES } from '../src/engine/paper.js';
let n = 0, bad = 0; const ok = (x, m) => { n++; if (!x) { bad++; console.log('✗', m); } };
ok(plain('3 × 8–10 · Café') === '3 × 8–10 · Café' && !odd('Café') && plain('Łukasz Dvořák') === 'Lukasz Dvorák' && odd('Жим') && !odd('Why?') && plain('a\n  b') === 'a b', 'letters');
ok(Math.abs(widthOf('Hello', 10) - 22.78) < 0.01 && widthOf('Hello', 10, true) > widthOf('Hello', 10), `widths ${widthOf('Hello', 10)}`);
for (const w of [40, 90, 186]) for (const t of ['Single-Arm Dumbbell Bent-Over Row with a Pause', 'Pneumonoultramicroscopicsilicovolcanoconiosis press', '']) { const l = wrap(t, 10, w, true); ok(l.every((x) => widthOf(x, 10, true) <= w), `${t} in ${w}: ${l}`); ok(l.join('').replace(/ /g, '') === t.replace(/ /g, ''), 'nothing lost'); }
const row = (i, sets = 3) => ({ mark: i % 3 ? '' : 'A1', name: `Exercise ${i} (one \\ two)`, lines: ['3 × 8–10, 135 lbs', 'Rest 90 sec'], sets, steps: ['Stand tall and hold the weight close to you, feet under your hips.', 'Push back up.'] });
const text = (b) => Array.from(b, (c) => String.fromCharCode(c)).join('');
for (const size of Object.keys(SIZES)) for (const many of [1, 6, 25]) for (const steps of [false, true]) {
  const { bytes, pages } = planPDF({ name: 'My “plan”', sub: 'January 1, 2027', size, steps, foot: 'Foot', workouts: [1, 2, 3].map((k) => ({ label: `Day ${k}`, about: 'about', rows: Array.from({ length: many }, (_, i) => row(i, (i % 10) + 1)) })) }), t = text(bytes), at = `${size} ${many} ${steps}`;
  ok(t.startsWith('%PDF-1.4') && t.endsWith('%%EOF\n') && (t.match(/\/Type \/Page /g) || []).length === pages && pages >= 3 + steps, `${at}: ${pages} pages`);
  const x = Number(/startxref\n(\d+)/.exec(t)[1]); ok(t.slice(x, x + 4) === 'xref', `${at}: the table is where it says`);
  const rows = [...t.slice(x).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1])); ok(rows.every((o, i) => t.slice(o).startsWith(`${i + 1} 0 obj`)), `${at}: every part is where it says`);
  ok([...t.matchAll(/\/Length (\d+) >>\nstream\n/g)].every((m) => t.slice(m.index + m[0].length + Number(m[1])).startsWith('\nendstream')), `${at}: lengths`);
  ok([...t.matchAll(/ (-?[\d.]+) (-?[\d.]+) Td/g)].every(([, a, b]) => +a >= 30 && +a < SIZES[size][0] - 30 && +b >= 20 && +b < SIZES[size][1] - 20), `${at}: everything is on the page`);
  if (many === 25) for (let i = 0; i < 25; i++) ok(t.includes(`Exercise ${i} `), `${at}: ${i} is there`);
}
const e = planPDF({ name: '', workouts: [] }); ok(e.pages === 1 && !/NaN|undefined/.test(text(e.bytes)), 'nothing in it'); ok(!/NaN|undefined/.test(text(planPDF({ name: 'x', size: 'x', steps: true, workouts: [{ label: '', rows: [{ name: 'y' }] }] }).bytes)), 'half of it');
console.log(`paper: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
