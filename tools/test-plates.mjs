import { plateSet, cleanPlates, loadFor, PLATE_SIZES } from '../src/engine/plates.js';
let n = 0, bad = 0; const eq = (m, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('FAIL', m, JSON.stringify(a), '≠', JSON.stringify(b)); } }, ok = (m, c) => eq(m, !!c, true);
const full = plateSet(null, 'lbs'), kg = plateSet(null, 'kg');
eq('135', loadFor(135, 45, full), { total: 135, side: [45] }); eq('185', loadFor(185, 45, full), { total: 185, side: [45, 25] }); eq('225', loadFor(225, 45, full).side, [45, 45]);
eq('100 kg', loadFor(100, 20, kg), { total: 100, side: [25, 15] }); eq('62.5 kg', loadFor(62.5, 20, kg), { total: 62.5, side: [20, 1.25] });
eq('empty bar', loadFor(45, 45, full), { total: 45, side: [] }); eq('under the bar', loadFor(20, 45, full), { total: 45, side: [] });
const home = plateSet({ 45: 1, 25: 1, 10: 2 }, 'lbs');
eq('home 135', loadFor(135, 45, home).total, 135); eq('home 140 rounds down', loadFor(140, 45, home).total, 135); eq('home 165', loadFor(165, 45, home), { total: 155, side: [45, 10] }); eq('home most', loadFor(900, 45, home), { total: 225, side: [45, 25, 10, 10] });
eq('odd set beats greedy', loadFor(105, 45, plateSet({ 25: 1, 15: 2 }, 'lbs')), { total: 105, side: [15, 15] });
eq('no plates', loadFor(135, 45, plateSet({}, 'lbs')), { total: 45, side: [] });
for (let t = 45; t <= 700; t += 2.5) { const r = loadFor(t, 45, full); ok(`${t} adds up`, Math.abs(45 + 2 * r.side.reduce((a, x) => a + x, 0) - r.total) < 1e-9); ok(`${t} close`, Math.abs(r.total - t) <= 2.5); }
for (let i = 0; i < 300; i++) { const own = {}; for (const p of PLATE_SIZES.kg) if ((i * 7 + p * 13) % 3 > 1) own[p] = (i % 3) + 1; const set = plateSet(own, 'kg'), t = 20 + (i * 3.7) % 200, r = loadFor(t, 20, set); const used = {}; r.side.forEach((p) => { used[p] = (used[p] || 0) + 1; }); ok(`${i} uses only what is there`, Object.entries(used).every(([p, k]) => k <= (set[p] || 0))); ok(`${i} adds up`, Math.abs(20 + 2 * r.side.reduce((a, x) => a + x, 0) - r.total) < 0.01); }
eq('hostile', cleanPlates({ 45: 'x', '"><img>': 3, 25: 1e9, 10: -4 }, 'lbs'), { 25: 12 }); eq('not a set', cleanPlates([1], 'lbs'), null); eq('nothing', cleanPlates(undefined, 'kg'), null);
const t0 = performance.now(); loadFor(1000, 45, plateSet(Object.fromEntries(PLATE_SIZES.lbs.map((p) => [p, 12])), 'lbs')); ok('fast', performance.now() - t0 < 400);
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
