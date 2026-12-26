import { weeksBack, byWeek, bestOf, whenOf, likeOf, tilt, liftedIn } from '../src/engine/graphs.js';
let n = 0, bad = 0; const eq = (m, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('FAIL', m, JSON.stringify(a), '≠', JSON.stringify(b)); } }, ok = (m, c) => eq(m, !!c, true);
const sat = new Date(2026, 11, 26, 15).getTime(), w = weeksBack(8, sat);
eq('weeks', [w.length, w[0].key, w[7].key], [8, '2026-11-02', '2026-12-21']); ok('touching', w.every((x, i) => !i || x.from === w[i - 1].to));
eq('a Monday is its own week', weeksBack(1, new Date(2026, 11, 21, 0, 5).getTime())[0].key, '2026-12-21'); eq('so is its Sunday', weeksBack(1, new Date(2026, 11, 27, 23, 55).getTime())[0].key, '2026-12-21');
for (const x of weeksBack(60, sat)) { const d = new Date(x.from); eq('midnight on a Monday', [d.getDay(), d.getHours()], [1, 0]); }   // both clock changes are in here
const set = (weight, reps, o = {}) => ({ completed: true, weight, reps, ...o }), s = (d, sets, label = 'Push', o = {}) => ({ date: d.toISOString(), workoutLabel: label, exercises: [{ sets }], ...o });
eq('lifted', liftedIn(s(new Date(), [set(100, 5), set(100, 5, { warmup: true }), set(100, 5, { completed: false }), set(50, 10, { perSide: true }), set(null, 12), set(-5, 3)])), 1500); eq('nothing', [liftedIn(null), liftedIn({ exercises: [{}, null] })], [0, 0]);
const l = [s(new Date(2026, 11, 24, 18), [set(100, 10)], 'Legs'), s(new Date(2026, 11, 21, 0, 1), [set(100, 10), set(0, 12)]), s(new Date(2026, 11, 20, 23, 59), [set(50, 10)]), s(new Date(2020, 1, 1), [set(999, 9)]), s(new Date(2027, 1, 1), [set(999, 9)]), { date: 'junk' }, null, s(new Date(2026, 11, 23), [set(null, 1)], 'Stretch', { workoutType: 'mobility' })];
const b = byWeek({ sessions: l, days: { '2026-12-21': { min: 50, trained: true }, '2026-12-27': { min: 10 }, '2026-12-20': { min: 30, trained: true }, junk: { min: 9 } } }, 8, sat);
eq('this week', [b[7].lifted, b[7].sets, b[7].min, b[7].days, b[7].names], [2000, 3, 60, 1, ['Stretch', 'Push', 'Legs']]); eq('last week', [b[6].lifted, b[6].min, b[6].days], [500, 30, 1]); eq('out of range left out', b.reduce((a, x) => a + x.lifted, 0), 2500);
eq('empty', byWeek({}, 4, sat).map((x) => x.lifted), [0, 0, 0, 0]);
eq('best', [bestOf([1, 5, 3, 2]), bestOf([1, 5, 3]), bestOf([0, 0, 0, 0, 0]), bestOf([4, 4, 4, 4, 3]), bestOf([1, 5, 2, 3, 1, 5, 2, 1]), bestOf([null, 2, NaN, 3, 4, 9])], [1, -1, -1, -1, 1, 5]);
const at = (d, h) => new Date(2026, 11, d, h).toISOString(), eve = [21, 14, 7, 21, 14, 23, 16].map((d) => at(d, 18));
const g = whenOf([...eve, at(26, 9), '2026-12-25', 'junk', null]); eq('when', [g.n, g.top, g.grid[3][0], g.say], [8, 5, 5, 'Mostly evenings, and Monday more than any other day']);
eq('too few', whenOf(eve.slice(0, 5)), null); eq('bare days say nothing', whenOf(Array(20).fill('2026-12-25')), null); eq('spread', whenOf([21, 22, 23, 24, 25, 26, 27].flatMap((d) => [at(d, 6), at(d, 10), at(d, 15)])).say, 'No fixed time'); eq('after midnight is late', whenOf(Array(6).fill(at(23, 2))).parts[4], 6);
eq('like', [likeOf(500), likeOf(1000), likeOf(1500), likeOf(4000), likeOf(6100), likeOf(13000), likeOf(25110), likeOf(52000), likeOf(1.3e6), likeOf(0), likeOf(NaN)], ['', 'about a grand piano', 'about 1½ grand pianos', 'about a car', 'about 1½ cars', 'about an elephant', 'about 2 elephants', 'about 4 elephants', 'about 100 elephants', '', '']);
eq('level', [tilt(10, 10), tilt(0, 0)], [0, 0]); ok('tips to the heavier side', tilt(20, 10) < 0 && tilt(10, 20) > 0); eq('never over', [tilt(500, 0), tilt(0, 500)], [-14, 14]);
console.log(`graphs: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
