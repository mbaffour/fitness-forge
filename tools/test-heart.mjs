// node tools/test-heart.mjs — heart rate: what is kept, the highest, easy and hard, beats for a distance.
import { cleanHeart, topOf, rangeOf, wordOf, kindOfDay, beatsPerM, SOURCES } from '../src/engine/heart.js';
import { runSignal } from '../src/engine/working.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗', m); } }, same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}`);
for (const v of [null, 4, 'x', {}, [], { max: 99 }, { max: 231 }, { max: '<b>' }, { max: [180] }, { max: NaN, slow: 'yes' }]) same(cleanHeart(v), null, 'nothing');
same(cleanHeart({ max: '184.4', slow: true, x: 1 }), { max: 184, slow: true }, 'kept');
same(topOf(null, 40), { bpm: 180, guess: true }, '40'); same(topOf(null, 75), { bpm: 156, guess: true }, '75'); same(topOf({ max: 190 }, 40), { bpm: 190, guess: false }, 'theirs');
for (const a of [null, 0, 17, 101, 'x', undefined]) same(topOf(null, a), null, `age ${a}`); same(topOf({ max: 170 }, 15), { bpm: 170, guess: false }, 'measured at 15'); same(topOf({ max: 190, slow: true }, 40), null, 'medicine');
same(rangeOf('easy', topOf(null, 40)), [115, 137], 'easy at 40'); same(rangeOf('hard', topOf(null, 40)), [139, 167], 'hard at 40'); same(rangeOf('easy', null), null, 'no range'); same(rangeOf('constructor', topOf(null, 40)), null, 'no such kind');
for (let a = 18; a <= 100; a++) { const t = topOf(null, a), e = rangeOf('easy', t), h = rangeOf('hard', t); ok(e[0] < e[1] && e[1] <= h[0] && h[1] < t.bpm, `in order at ${a}`); ok(wordOf(e[0] + 2, t) === 'easy' && wordOf(h[1] - 2, t) === 'hard' && wordOf(t.bpm, t) === 'very hard' && wordOf(60, t) === 'very easy', `words at ${a}`); }
same([wordOf(150, null), wordOf(0, { bpm: 180 }), wordOf(900, { bpm: 180 })], ['', '', ''], 'nothing to say');
same(['Zone 2 Easy Run', 'Steady-State Cardio', 'Tempo Run', 'VO2 Max Intervals', 'HIIT', null].map(kindOfDay), ['easy', 'easy', 'hard', 'hard', 'hard', 'hard'], 'kinds');
ok(Math.abs(beatsPerM({ hr: 150, sec: 1800, distM: 5000 }) - 0.9) < 1e-9 && !beatsPerM({ hr: 0, sec: 9, distM: 9 }) && !beatsPerM({ hr: 999, sec: 9, distM: 9 }) && !beatsPerM({ hr: 150, sec: 9, distM: 0 }), 'beats');
const NOW = Date.parse('2026-12-24T12:00:00Z'), runs = (f, k = 24) => Array.from({ length: k }, (_, i) => ({ t: NOW - i * 3 * 864e5, sec: 1500, distM: 5000, ...f(i, k) }));
let r = runSignal(runs((i) => ({ hr: 145 + i })), { now: NOW }); ok(r.beat && r.better[0] === 'beat' && r.beat.now < r.beat.was && r.beat.points.at(-1).v < r.beat.points[0].v, `the same pace, a slower heart: ${r.better}`);
r = runSignal(runs((i) => ({ hr: 168 - i })), { now: NOW }); ok(r.beat.now > r.beat.was && !r.better.includes('beat'), 'a faster heart is no better'); r = runSignal(runs((i) => ({ hr: 150 + (i % 3) })), { now: NOW }); ok(!r.better.includes('beat'), 'about the same');
ok(runSignal(runs(() => ({})), { now: NOW }).beat === null && runSignal(runs((i) => ({ hr: i < 3 ? 150 : 0 })), { now: NOW }).beat === null, 'too few with one'); ok(SOURCES.every(([a, u]) => a && /^https:/.test(u)), 'sources');
console.log(`heart: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
