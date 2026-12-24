// node tools/test-find.mjs — nothing is ever missing from the exercise picker, and words find what people mean
import { EXERCISES, MUSCLE_GROUPS, LOCATION_PRESETS, exerciseAvailable, setExercisePrefs } from '../src/data/exercises.js';
import { findExercises as find, forgetIndex, KINDS } from '../src/engine/find.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 30) console.log('FAIL', m); } };
const all = Object.keys(EXERCISES), both = (r) => [...r.here, ...r.away], top = (q, o = {}) => EXERCISES[both(find({ q, ...o }))[0]]?.name || '-';
for (const p of [null, ...LOCATION_PRESETS]) { const r = find({ owned: p?.items || null }), l = both(r); ok(l.length === all.length && new Set(l).size === all.length, `${p?.id}: ${l.length} of ${all.length}`); if (p) { const k = new Set(p.items); ok(r.here.every((id) => exerciseAvailable(EXERCISES[id], k, id)) && r.away.every((id) => !exerciseAvailable(EXERCISES[id], k, id)), `${p.id}: what is here comes first`); } }
{ const seen = new Set(); for (const [k] of KINDS.slice(1)) both(find({ kind: k })).forEach((id) => seen.add(id)); const miss = all.filter((id) => !seen.has(id)); ok(!miss.length, `under no heading: ${miss.slice(0, 8)} (${miss.length})`); }
for (const [k, l] of KINDS) ok(both(find({ kind: k })).length > 5, `${l} is not empty`);
for (const g of MUSCLE_GROUPS) ok(EXERCISES[both(find({ kind: g.id }))[0]].groups[0] === g.id, `${g.id} starts with its own`);
for (const id of all) ok(both(find({ q: EXERCISES[id].name })).slice(0, 12).includes(id), `by its own name: ${EXERCISES[id].name}`);
for (const [q, re] of [['bench press', /Bench Press/], ['db bench', /Dumbbell Bench Press/], ['press dumbbell bench', /Dumbbell Bench Press/], ['pullups', /Pull-?Ups?/i], ['pull up', /Pull-?Up/i], ['ohp', /Overhead Press/], ['rdl', /Romanian Deadlift/], ['lat pulldown', /Lat Pulldown/], ['squats', /Squat/], ['kb swing', /Kettlebell Swing/], ['treadmill', /Treadmill/], ['hamstring stretch', /Hamstring/], ['farmers', /Farmer/], ['LEG   PRESS', /Leg Press/], ['tricep', /Tri/i], ['romanain deadlift', /Deadlift/]]) ok(re.test(top(q)), `"${q}" → ${top(q)}`);
ok(find({ q: 'zzzzqq' }).here.length === 0, 'nonsense finds nothing'); ok(!both(find({ skip: new Set(['bench_bb']) })).includes('bench_bb'), 'skips'); ok(both(find({ kind: 'chest', first: 'dips' }))[0] === 'dips', 'the closest leads');
setExercisePrefs({ bench_bb: 'never' }); forgetIndex(); ok(both(find({ q: 'barbell bench press' })).includes('bench_bb') && both(find({ kind: 'chest' }))[0] !== 'bench_bb', 'never suggested, still findable'); setExercisePrefs({});
{ const t = performance.now(); for (let i = 0; i < 50; i++) find({ q: 'press' }); ok((performance.now() - t) / 50 < 15, 'fast enough to type into'); }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
