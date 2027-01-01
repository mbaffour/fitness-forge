// node tools/test-cycle.mjs — periods: what is kept, what is worked out, what is said.
import { cleanCycle, cycleNow, seeSomeone, inOne, started, ended, joinCycles, split, plus, between } from '../src/engine/cycle.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 25) console.log('✗', m); } }, same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}`);
const T = '2026-12-24', C = (log, o = {}) => cleanCycle({ log, ...o }, T);
for (const v of [null, 7, 'x', [], {}, { log: 4 }, { log: [] }, { log: [null, 3, { from: '2026-13-40' }, { from: '<img>' }, { from: '2027-01-02' }, { from: '0026-12-01' }] }]) same(cleanCycle(v, T), null, 'nothing');
same(C([{ from: '2026-11-01', to: '2026-11-05', x: '<b>' }, { from: '2026-12-01', to: '2026-11-20' }, { from: '2026-12-01' }], { told: 'x' }), { log: [{ from: '2026-12-01' }, { from: '2026-11-01', to: '2026-11-05' }], guess: true }, 'cleaned, newest first');
same(C([{ from: '2026-11-01', to: '2026-11-05' }, { from: '2026-11-04', to: '2026-11-07' }]).log, [{ from: '2026-11-01', to: '2026-11-07' }], 'two over each other are one');
ok(!C([{ from: '2026-10-01', to: '2026-12-01' }]).log[0].to, 'two months is a slip'); ok(C(Array.from({ length: 900 }, (_, i) => ({ from: plus('2000-01-01', i * 9) }))).log.length === 300, 'not without end');
ok(plus('2026-02-27', 2) === '2026-03-01' && plus('2024-02-28', 1) === '2024-02-29' && between('2026-03-01', '2026-04-01') === 31, 'days');
// Cycles of these lengths, the last one begun so many days ago.
const made = (lens, ago, long = 5, o) => { const log = [{ from: plus(T, -ago), ...(ago >= long ? { to: plus(T, -ago + long - 1) } : {}) }]; for (const l of lens) { const f = plus(log.at(-1).from, -l); log.push({ from: f, to: plus(f, long - 1) }); } return C(log, o); };
let x = cycleNow(made([28, 30, 27], 10), T); ok(x.day === 11 && !x.on && x.usual === 28 && x.bleed === 5 && x.next.from === plus(T, 17) && x.next.to === plus(T, 20), JSON.stringify(x));
ok(!cycleNow(made([28, 30], 10), T).next && cycleNow(made([28, 30], 10), T).usual === 29 && !cycleNow(made([28], 10), T).usual, 'two are not enough to guess');
ok(cycleNow(made([24, 38, 29], 10), T).uneven && !cycleNow(made([24, 38, 29], 10), T).next, 'too uneven'); ok(!cycleNow(made([28, 28, 28], 10, 5, { guess: false }), T).next && !cycleNow(made([28, 28, 28], 40), T).next, 'off, or long past');
x = cycleNow(made([28, 28, 28], 2), T); ok(x.on && x.day === 3 && !x.next, 'in one'); ok(!cycleNow(C([{ from: plus(T, -20) }]), T).on, 'one never ended is not still going');
ok(cycleNow(made([28, 180, 28, 29], 3), T).usual === 28, 'months that were not written down do not count'); ok(cycleNow(null, T) === null && cycleNow(C([{ from: T }]), '2026-01-01') === null, 'none yet');
// A doctor.
const see = (...a) => seeSomeone(made(...a), T);
ok(!see([28, 29, 28], 10) && !see([28, 29, 28], 45) && !see([28, 28, 28], 90) && see([28, 28, 28], 91) === 'missed', 'three missed'); ok(see([28, 28], 10, 8) === 'long' && see([28], 7, 20) === 'long' && !see([28], 6, 20), 'over a week');
ok(see([19, 20, 20], 5) === 'often' && see([36, 38, 40], 20) === 'rare' && !see([21, 21, 21], 5) && !see([35, 35, 35], 5) && !see([40, 41], 5), 'apart'); ok(seeSomeone(null, T) === '', 'nobody');
// Writing it down.
let c = C(started(null, T).log); ok(inOne(c, T) && cycleNow(c, T).day === 1, 'begun'); c = cleanCycle(started(c, plus(T, -2)), T); same(c.log, [{ from: plus(T, -2) }], 'it began earlier'); c = cleanCycle(ended(c, T), T); ok(c.log[0].to === T && inOne(c, T) && !cycleNow(c, T).on, 'ended');
c = cleanCycle(started(c, plus(T, -28)), T); ok(c.log.length === 2, 'the one before'); ok(ended(C([{ from: '2026-09-01' }]), T).log[0].to === undefined, 'not after months');
const d = joinCycles(made([28, 28], 3), made([28, 28, 28, 28], 3), T); ok(d.log.length === 5 && joinCycles(null, null, T) === null && joinCycles(null, made([28], 3), T).log.length === 2, 'two phones');
same(split(made([28], 10), [plus(T, -10), plus(T, -38), plus(T, -20), '2020-01-01']), { in: 2, out: 1 }, 'days in one');
console.log(`cycle: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
