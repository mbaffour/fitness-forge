// Pregnant, or a new baby: dates, what is left out and what stands in, weights that do not go up.
import { EXERCISES, LOCATION_PRESETS, setHurtTest, isStretch, exerciseAvailable } from '../src/data/exercises.js';
import { babyAt, babyWhy, cleanBaby, insteadOf, keyPlus } from '../src/engine/baby.js';
import { suggestNextSet, suggestAdded } from '../src/engine/overload.js';
import { calcMacros, leastGoal, whyNoDeficit } from '../src/engine/bmr.js';
import { buildPhaseWorkouts, generateProgram } from '../src/engine/generator.js';
import { fitSession } from '../src/engine/session-fit.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 30) console.log('FAIL', m); } };
const T = '2026-12-24', due = (d) => cleanBaby({ on: true, due: keyPlus(T, d) }), born = (d, o = false) => cleanBaby({ born: keyPlus(T, -d), ok: o });

// Dates: 280 days, the 13th week, past the day, and without one the careful half.
ok(babyAt(due(280), T).week === 0 && !babyAt(due(280), T).late, 'the first day'); ok(babyAt(due(190), T).week === 12 && !babyAt(due(190), T).late, 'week 12'); ok(babyAt(due(189), T).late, 'week 13'); ok(babyAt(due(-1), T).over && !babyAt(due(0), T).over, 'past it');
ok(babyAt(cleanBaby({ on: true }), T).late, 'no date'); ok(babyAt(born(41), T).weeks === 5 && babyAt(born(42), T).weeks === 6, 'six weeks'); ok(!babyAt(born(200), T).done && babyAt(born(91, true), T).done && !babyAt(born(90, true), T).done, 'three months, with a check');
for (const v of [null, 3, [], 'x', {}, { due: 'x' }, { born: '2026-99-99' }, { on: 'yes' }]) ok(cleanBaby(v) === null, JSON.stringify(v));
{ const b = cleanBaby({ born: '2026-12-01', ok: 1, keep: ['bench_bb', '<img>', 'bench_bb', 4], since: 'x', later: '<b>' }); ok(b.ok === false && b.keep.join() === 'bench_bb' && !('later' in b), 'rebuilt'); }

// What is left out.
const late = babyAt(cleanBaby({ on: true }), T), soon = babyAt(due(250), T), post = babyAt(born(50, true), T), idOf = (name) => Object.keys(EXERCISES).find((id) => EXERCISES[id].name === name);
for (const [name, l, e, p] of [['Barbell Bench Press', 'flat', null, null], ['Smith Machine Bench Press', 'flat', null, null], ['Dumbbell Floor Press', 'flat', null, null], ['Glute Bridge', 'flat', null, null], ['Dead Bug', 'flat', null, null], ['Crunches', 'flat', null, 'abs'], ['Superman Hold', 'belly', null, null], ['Lying Leg Curls', 'belly', null, null], ['Box Jumps', 'jump', 'jump', 'jump'], ['Burpee', 'jump', 'jump', 'jump'], ['Handstand Push-Up', 'fall', 'fall', null], ['Hanging Leg Raises', 'abs', null, 'abs'], ['Running, Treadmill', null, null, 'jump'], ['Barbell Back Squat', null, null, 'heavy'], ['Conventional Deadlift', null, null, 'heavy'],
  ['Machine Chest Press', null, null, null], ['Incline DB Press', null, null, null], ['Goblet Squat', null, null, null], ['Lat Pulldown', null, null, null], ['Bird Dog', null, null, null], ['Side-Lying Leg Raise', null, null, null], ['Walking, Treadmill', null, null, null], ['Leg Press', null, null, null]]) {
  const id = idOf(name); ok(id, `there is a ${name}`); ok(babyWhy(id, late) === l, `${name} late: ${babyWhy(id, late)}`); ok(babyWhy(id, soon) === e, `${name} early: ${babyWhy(id, soon)}`); ok(babyWhy(id, post) === p, `${name} after: ${babyWhy(id, post)}`); ok(babyWhy(id, null) === null, 'nobody else');
}
// Names that say lying, jump or bench press flat can never slip through late on.
for (const [id, x] of Object.entries(EXERCISES)) { if (isStretch({ id, ...x }) || /side|incline|machine squat/i.test(x.name)) continue; if (/\blying\b|\bjumps?\b|(?<!leverage )(barbell|dumbbell|smith machine|decline) bench press|sit-up/i.test(x.name)) ok(babyWhy(id, late), `${x.name} is in`); }
for (const id of Object.keys(EXERCISES)) for (const t of insteadOf(id)) ok(EXERCISES[t] && !babyWhy(t, late) && !babyWhy(t, post), `${t} stands in and is itself left out`);

// Every plan there is, fitted: nothing of it left in, and something to do on every day.
for (const now of [late, post]) { setHurtTest((id) => (babyWhy(id, now) ? 'baby' : null));
  for (const kit of ['full_gym', 'dumbbells', 'bodyweight', 'bands', 'kettlebell', 'home_basic']) for (const level of ['beginner', 'intermediate', 'advanced']) for (const d of [2, 3, 4, 5, 6]) {
    const items = LOCATION_PRESETS.find((l) => l.id === kit)?.items, prog = generateProgram({ goals: ['build_muscle'], goal: 'build_muscle', level, daysPerWeek: d, equipment: kit, weight: 150, cardioLevel: 'none' });
    for (const ph of Object.values(prog.phaseWorkouts)) for (const [day, w] of Object.entries(ph)) { if (!w?.exercises?.length) continue; const f = fitSession(w.exercises, { ...(items ? { have: items } : {}), level });
      ok(f.list.every((e) => !babyWhy(e.id, now)), `${kit} ${level} ${d} ${day}: left in`); ok(f.list.length >= Math.min(3, w.exercises.length - 2), `${kit} ${level} ${d} ${day}: ${f.list.length} of ${w.exercises.length}`); if (items) for (const s of f.swapped) ok(exerciseAvailable(EXERCISES[s.to], new Set(items), s.to), `${s.to} needs other kit than ${kit}`); } } }
setHurtTest(() => null);

// Weights: the same, lighter when it was too much or the reps go up, never heavier.
const P = { weight: 150, sex: 'female', age: 31, level: 'intermediate' }, NOW = Date.parse(`${T}T12:00`), s = (w, reps, ago, sets = 3) => ({ date: new Date(NOW - ago * 864e5).toISOString(), exercises: [{ exId: 'row_cable', targetReps: '8-10', targetSets: sets, sets: Array.from({ length: sets }, () => ({ completed: true, weight: w, reps })) }] }), q = (r, l, m) => suggestNextSet('row_cable', r, l, P, m, NOW);
ok(q('8-10', [s(100, 10, 4)], 'double').weight > 100, 'otherwise more'); for (const m of ['hold', 'light']) { ok(q('8-10', [s(100, 10, 4)], m).weight === 100, `${m}: the same`); ok(q('8-10', [s(100, 4, 4)], m).weight < 100, `${m}: too much`); ok(q('3-5', [s(100, 10, 4)], m).weight === 100, `${m}: fewer reps`); ok(q('15-20', [s(100, 5, 4)], m).weight < 100, `${m}: more reps`); ok(q('8-10', [], m).weight < q('8-10', [], 'double').weight, `${m}: first guess`); }
ok(q('8-10', [s(100, 10, 50)], 'light').weight <= 60, 'after the birth well under'); ok(suggestAdded('pullup', '6-8', [{ date: new Date(NOW - 4e8).toISOString(), exercises: [{ exId: 'pullup', sets: [{ completed: true, weight: 10, reps: 8 }] }] }], 'hold')?.weight === 10, 'on a belt');

// Food: never under what they burn.
const B = { ...P, height: 165, baby: { on: true } }; ok(whyNoDeficit(B) === 'baby' && leastGoal(B) === null, 'why'); ok(calcMacros(2200, ['lose_fat'], 150, B).calories === 2200 && calcMacros(2200, ['lose_fat'], 150, { ...B, baby: undefined }).calories === 1800, 'no deficit');
console.log(`baby: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
