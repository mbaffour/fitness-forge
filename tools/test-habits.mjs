// node tools/test-habits.mjs — habits: what is kept, what is counted.
import { cleanHabits, addHabit, renameHabit, tick, lately, weeks, joinHabits, plus, MOST } from '../src/engine/habits.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗', m); } }, same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}`), T = '2026-12-24';
for (const v of [null, 4, 'x', {}, [], [null, 3, { name: '' }, { name: 7 }, { name: '<>' }]]) same(cleanHabits(v, T), [], 'nothing');
same(cleanHabits([{ id: 'x', name: ' A <b>walk</b> ', days: ['2026-12-01', '2026-12-03', '2026-12-03', '2027-01-01', '2026-02-31', null], since: '2026-12-02' }, { id: 1, name: 'a bwalk/b' }], T), [{ id: 1, name: 'A bwalk/b', since: '2026-12-01', days: ['2026-12-03', '2026-12-01'] }], 'cleaned');
ok(cleanHabits(Array.from({ length: 30 }, (_, i) => ({ id: 1, name: `h${i}` })), T).length === MOST && new Set(cleanHabits(Array.from({ length: 9 }, (_, i) => ({ id: 1, name: `h${i}` })), T).map((h) => h.id)).size === 9, 'twelve, each its own');
let l = addHabit([], 'Walk', T); ok(l.length === 1 && addHabit(l, 'walk ', T) === 'twice' && addHabit(l, ' ', T) === 'name' && renameHabit(l, 1, 'Run')[0].name === 'Run' && renameHabit(l, 1, '') === 'name', 'named');
same(lately(l[0], T), { n: 0, of: 0 }, 'just begun'); l = tick(l, 1, T); same(lately(l[0], T), { n: 1, of: 1 }, 'today'); l = tick(l, 1, '2026-12-20'); same([lately(l[0], T), l[0].since], [{ n: 2, of: 5 }, '2026-12-20'], 'before it began'); same(lately(tick(l, 1, T)[0], T), { n: 1, of: 4 }, 'today is not missed yet');
const long = { id: 1, name: 'x', since: '2026-01-01', days: Array.from({ length: 90 }, (_, i) => plus(T, -i)) }; same(lately(long, T), { n: 30, of: 30 }, 'thirty'); same(lately({ ...long, days: long.days.slice(1) }, T), { n: 30, of: 30 }, 'and before today is ticked');
const w = weeks(long, T, 6); ok(w.length === 6 && w[5][0].d === '2026-12-21' && w[5][3].d === T && w[5][3].on && w[5][4].out && w[0][0].d === '2026-11-16', 'weeks from Monday');
const j = joinHabits([{ id: 1, name: 'Walk', days: ['2026-12-01'] }], [{ id: 1, name: 'walk', days: ['2026-12-02'] }, { id: 2, name: 'Read', days: [] }], T); ok(j.length === 2 && j[0].days.length === 2 && j[0].since === '2026-12-01', 'two phones');
console.log(`habits: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
