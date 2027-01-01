// Several goals at once: what each one does to the plan, and that they add up.
// Usage: node tools/test-goals.mjs
import { goalsOf, goalNames, GOAL_OPTIONS, EXERCISES, exerciseAvailable, toItemSet } from '../src/data/exercises.js';
import { generateProgram, buildFullBodyOverload, buildTargets, goalNotes, planGaps } from '../src/engine/generator.js';
import { calcMacros, calorieAdjust } from '../src/engine/bmr.js';

let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) pass++; else { fail++; console.log('FAIL', m, x); } };
const make = (goals, o = {}) => generateProgram({ goals, level: 'intermediate', equipment: 'full_gym', daysPerWeek: 5, cardioLevel: 'light', ...o });
const day = (p, phase, label) => Object.values(p.phaseWorkouts[`phase${phase}`]).find((d) => d.label === label).exercises;

// reading
ok(goalsOf({ goal: 'lose_fat' }).join() === 'lose_fat', 'a save with one goal still reads');
ok(goalsOf({ goals: ['athletic', 'build_muscle', 'x"><img>'] }).join() === 'build_muscle,athletic', 'unknown ids dropped');
ok(goalsOf(null).join() === 'general_fitness' && goalsOf({ goals: [] }).join() === 'general_fitness', 'nothing chosen');
ok(goalNames({ goals: ['lose_fat', 'get_stronger'] }) === 'Lose fat, get stronger', 'names', goalNames({ goals: ['lose_fat', 'get_stronger'] }));

// calories: one goal is as it always was
for (const [g, d] of [['build_muscle', 250], ['lose_fat', -400], ['get_stronger', 100], ['general_fitness', 0], ['athletic', 200]]) ok(calcMacros(2500, g, 180).calories === 2500 + d, `calories ${g}`);
ok(calorieAdjust(['lose_fat', 'build_muscle']) === -250, 'fat loss with muscle: a smaller deficit');
ok(calorieAdjust(['lose_fat', 'general_fitness']) === -400, 'general fitness does not soften it');
ok(calorieAdjust(['get_stronger', 'build_muscle']) === 250, 'surpluses do not stack');
ok(calcMacros(2500, ['lose_fat', 'build_muscle'], 180).protein === 180 && calcMacros(2500, 'lose_fat', 180).protein === 153, 'more protein to keep muscle in a deficit');

// workouts: random picks, so repeat
for (let i = 0; i < 60; i++) {
  const base = make(['general_fitness']), str = make(['get_stronger']), all = make(GOAL_OPTIONS.map((g) => g.id));
  ok(day(base, 1, 'Lower Body')[0].reps === '10–12', 'base main lift');
  const s0 = day(str, 1, 'Lower Body')[0];
  ok(s0.reps === (EXERCISES[s0.id].requires.length ? '6–8' : '10–12'), 'stronger: heavier main lift', JSON.stringify(s0));
  ok(day(str, 3, 'Lower Body')[0].reps === '4–6', 'later phases keep their own scheme');
  ok(day(make(['build_muscle']), 1, 'Pull').length > day(base, 1, 'Pull').length, 'muscle: more pulling work');
  ok(day(make(['lose_fat']), 1, 'Push').every((e) => e.rest !== '60s'), 'fat loss: shorter rests');
  const mix = make(['get_stronger', 'lose_fat', 'build_muscle']);
  const push = day(mix, 1, 'Push');
  ok(push.some((e) => e.rest === '45s') && push.filter((e) => /tri|skull|cgbench|dips/.test(e.id)).length === 2, 'combined: muscle and fat loss both show', JSON.stringify(push));
  const hn = day(mix, 1, 'Lower Body')[1];
  ok(hn.reps === '6–8', 'combined: strength shows too', JSON.stringify(hn));
  ok(/boxjump|jump_sq/.test(day(all, 3, 'Lower Body')[0].id) && !/boxjump|jump_sq/.test(day(all, 1, 'Lower Body')[0].id), 'athletic: jumps from phase 3');
  for (const p of [1, 2, 3, 4]) for (const d of Object.values(all.phaseWorkouts[`phase${p}`])) {
    ok(new Set(d.exercises.map((e) => e.id)).size === d.exercises.length, 'no exercise twice', JSON.stringify(d.exercises.map((e) => e.id)));
    ok(d.exercises.length <= 10 && d.exercises.every((e) => e.sets && e.reps && e.rest), 'a session stays a sane length', d.exercises.length);
  }
  const fb = buildFullBodyOverload('dumbbells', 'beginner', ['get_stronger', 'athletic', 'build_muscle'], 1, 0);
  ok(fb.some((e) => ['lunge_db', 'lunge_bw', 'stepup'].includes(e.id)), 'full body: single-leg work', JSON.stringify(fb.map((e) => e.id)));
  ok(fb.filter((e) => e.reps === '6–8').length >= 1 && fb.some((e) => e.sets === '4' && e.reps === '12–15'), 'full body: strength and muscle both show', JSON.stringify(fb.map((e) => [e.id, e.sets, e.reps])));
  ok(!buildFullBodyOverload('bodyweight', 'beginner', ['get_stronger'], 1, 0).some((e) => e.reps === '6–8' && !EXERCISES[e.id].requires.length), 'no low-rep sets without a load');
  for (const eq of ['full_gym', 'dumbbells', 'home_basic', 'bodyweight']) for (const n of [2, 3, 4, 5, 6]) ok(Object.values(make(['athletic', 'lose_fat'], { equipment: eq, daysPerWeek: n, level: 'beginner' }).phaseWorkouts.phase3).every((d) => d.exercises.length && !d.exercises.some((e) => /boxjump|jump_sq/.test(e.id))), 'beginners get no jumps', `${eq} ${n}`);
}

// every plan is one the person can do: nothing empty, nothing needing kit they lack
const NEEDS = /sled|strap|suspended|assisted|sandbag|rope|chin-?up|pull-?up/i;
// Held or carried is seconds, whatever the plan, and no name stands twice in a day
{ const { LOCATION_PRESETS, isTimedMove } = await import('../src/data/exercises.js');
  for (const k of LOCATION_PRESETS) for (const level of ['beginner', 'intermediate', 'advanced']) for (const daysPerWeek of [2, 3, 4, 5, 6]) for (let i = 0; i < 6; i++) for (const ph of Object.values(make([['build_muscle'], ['lose_fat'], ['athletic']][i % 3], { level, equipment: k.items, daysPerWeek }).phaseWorkouts)) for (const d of Object.values(ph)) {
    const names = d.exercises.map((e) => e.name); ok(new Set(names).size === names.length, 'twice', `${k.id} ${names}`); ok(d.exercises.every((e) => !isTimedMove(e.id) || /s$/.test(e.reps)), 'seconds', `${k.id} ${d.exercises.map((e) => `${e.id} ${e.reps}`)}`); } }
// A whole week, from four days on: every muscle has its work, no day is one half of the body twice over, and the main lifts stay
{ const MUSCLES = { chest: 6, back: 9, shoulders: 6, biceps: 6, triceps: 6, quads: 9, hamstrings: 6, glutes: 6, calves: 6, core: 6 };
  for (let i = 0; i < 12; i++) for (const equipment of ['full_gym', 'dumbbells', 'home_basic']) for (const level of ['beginner', 'intermediate', 'advanced']) for (const daysPerWeek of [4, 5, 6]) {
    const goal = GOAL_OPTIONS[i % 5].id, p = make([goal], { equipment, level, daysPerWeek }), at = `${equipment} ${level} ${daysPerWeek} ${goal}`, lead = [];
    for (const [k, ph] of Object.entries(p.phaseWorkouts)) {
      const n = Object.fromEntries(Object.keys(MUSCLES).map((m) => [m, 0])), days = Object.values(ph);
      for (const d of days) for (const e of d.exercises) (EXERCISES[e.id].groups || []).forEach((g, j) => { if (g in n) n[g] += parseInt(e.sets) * (j ? 0.5 : 1); });
      for (const [m, min] of Object.entries(MUSCLES)) ok(n[m] >= min, `enough for ${m}`, `${at} ${k}: ${n[m]}`);
      for (const d of days) { const first = d.exercises.filter((e) => !/jump/.test(e.id)); if (k === 'phase1') lead.push(first[0].id); else ok(lead[days.indexOf(d)] === first[0].id, 'the main lift stays', `${at} ${k} ${d.label}`);
        if (/Upper/.test(d.label)) ok(/curl/.test(d.exercises.map((e) => e.id)) && d.exercises.some((e) => /^tri_|skull|cgbench|dips/.test(e.id)) && d.exercises.length <= 8, 'arms on an upper day', `${at} ${d.exercises.map((e) => e.id)}`);
        if (/Lower|Legs/.test(d.label)) ok(d.exercises.some((e) => /calf/i.test(e.id)), 'calves on a leg day', at);
        for (const e of d.exercises) ok(Number(/(\d+)\D*$/.exec(e.reps)?.[1]) > 6 || !EXERCISES[e.id].requires.length || EXERCISES[e.id].requires.includes('barbell') || /^(pull|chin)up$|jump/.test(e.id), 'few reps only with a bar', `${at} ${e.id} ${e.reps}`); }
      if (goal === 'get_stronger' && equipment === 'full_gym' && level !== 'beginner') ok(EXERCISES[days.find((d) => /Lower|Legs/.test(d.label)).exercises.find((e) => !/jump/.test(e.id)).id].requires.includes('barbell'), 'stronger: on a bar', at);
    } } }
// Two or three days: each is the whole body, legs front and back, a press and a pull
{ const LOADED = ['quads', 'hamstrings', 'chest'], NEED = { 2: { chest: 4.5, back: 6, shoulders: 3, biceps: 3, triceps: 3, quads: 6, hamstrings: 3, glutes: 3, calves: 3, core: 3 }, 3: { chest: 6, back: 9, shoulders: 6, biceps: 3, triceps: 3, quads: 9, hamstrings: 6, glutes: 6, calves: 6, core: 6 } };
  const trains = (d, re) => d.exercises.some((e) => re.test(EXERCISES[e.id].groups[0]));
  for (let i = 0; i < 12; i++) for (const equipment of ['full_gym', 'dumbbells', 'home_basic', ['dumbbells']]) for (const level of ['beginner', 'intermediate', 'advanced']) for (const daysPerWeek of [2, 3]) {
    const goal = GOAL_OPTIONS[i % 5].id, p = make([goal], { equipment, level, daysPerWeek }), at = `${equipment} ${level} ${daysPerWeek} ${goal}`, lead = [];
    for (const [k, ph] of Object.entries(p.phaseWorkouts)) { const days = Object.values(ph), n = {};
      for (const d of days) { ok(trains(d, /quads/) && trains(d, /hamstrings|glutes/) && trains(d, /chest/) && trains(d, /back/), 'the whole body, each day', `${at} ${d.label} ${d.exercises.map((e) => e.id)}`); ok(d.exercises.length >= 6 && d.exercises.length <= 8, 'six to eight', `${at} ${d.exercises.length}`);
        ok(new Set(d.exercises.map((e) => e.id)).size === d.exercises.length, 'nothing twice', `${at} ${d.exercises.map((e) => e.id)}`);
        const main = d.exercises.filter((e) => !/jump/.test(e.id) && EXERCISES[e.id].groups[0] === 'quads')[0].id; if (goal !== 'athletic') { if (k === 'phase1') lead.push(main); else ok(lead[days.indexOf(d)] === main, 'the main lift stays', `${at} ${k}`); }
        if (level !== 'beginner' && goal !== 'athletic') ok(d.exercises.every((e) => !LOADED.includes(EXERCISES[e.id].groups[0]) || EXERCISES[e.id].requires.length), 'weight on it where there is weight', `${at} ${d.exercises.map((e) => e.id)}`);
        if (equipment !== 'full_gym' && !Array.isArray(equipment)) ok(!d.exercises.some((e) => /Floor_Press/.test(e.id)), 'a bench is used', at);
        for (const e of d.exercises) (EXERCISES[e.id].groups || []).forEach((g, j) => { n[g] = (n[g] || 0) + parseInt(e.sets) * (j ? 0.5 : 1); }); }
      for (const [m, min] of Object.entries(NEED[daysPerWeek])) ok(n[m] >= min, `enough for ${m}`, `${at} ${k}: ${n[m]}`); } } }
{ const old = { ...make(['build_muscle'], { daysPerWeek: 4 }), createdAt: 1e12 }; ok(!planGaps(old).length && !planGaps({ ...old, createdAt: 9e15 }).length && !planGaps(null).length && !planGaps({ phaseWorkouts: { phase1: null } }).length, 'nothing left out');
  const no = structuredClone(old); for (const d of Object.values(no.phaseWorkouts.phase1)) d.exercises = [null, ...d.exercises.filter((e) => EXERCISES[e.id].groups[0] !== 'calves')]; ok(planGaps(no).join() === 'calves' && !planGaps(no, 2).length && !planGaps({ ...no, createdAt: 9e15 }).length, 'calves left out', planGaps(no)); }
for (let i = 0; i < 20; i++) for (const equipment of ['full_gym', 'dumbbells', 'home_basic', 'bodyweight']) for (const level of ['beginner', 'intermediate', 'advanced']) for (const daysPerWeek of [2, 3, 4, 5, 6]) {
  const p = make([GOAL_OPTIONS[i % 5].id, GOAL_OPTIONS[(i * 2 + 1) % 5].id], { equipment, level, daysPerWeek }), owned = toItemSet(equipment), at = `${equipment} ${level} ${daysPerWeek}`;
  for (const ph of Object.values(p.phaseWorkouts)) for (const d of Object.values(ph)) {
    ok(d.exercises.length >= 4, 'at least four exercises', `${at} ${d.label} ${d.exercises.length}`);
    ok(new Set(d.exercises.map((e) => e.id)).size === d.exercises.length, 'no exercise twice', `${at} ${d.label} ${d.exercises.map((e) => e.id)}`);
    for (const e of d.exercises) {
      ok(exerciseAvailable(EXERCISES[e.id], owned), 'has the kit', `${at} ${e.id}`);
      if (equipment === 'bodyweight') ok(!NEEDS.test(e.name) || e.id === 'wg_assisted_pistol_squat', 'bodyweight means no kit', `${at} ${e.name}`);
      if (/plank$|superman/i.test(e.name)) ok(/s$/.test(e.reps), 'holds are timed', `${e.name} ${e.reps}`);
    }
    if (/leg|lower/i.test(d.label)) ok(!d.exercises.some((e) => (EXERCISES[e.id].groups || [])[0] === 'chest'), 'leg day is legs', `${at} ${d.exercises.map((e) => e.id)}`);
  }
}

// targets and words
ok(buildTargets('build_muscle').length === 4 && buildTargets(['build_muscle', 'lose_fat']).length === 6, 'targets merge');
const t = buildTargets(GOAL_OPTIONS.map((g) => g.id));
ok(t.filter((x) => /protein/i.test(x)).length === 1 && t.filter((x) => /sleep/i.test(x)).length <= 1, 'protein and sleep said once', JSON.stringify(t));
ok(goalNotes(['lose_fat', 'get_stronger']).join().includes('250 calories a day under'), 'notes state the calories');

// A whole-body day is made of lifts people know, not whatever sorts first.
{ const { STAPLES, EXERCISES: X } = await import('../src/data/exercises.js'), all = new Set(Object.values(STAPLES).flat());
  for (const [g, l] of Object.entries(STAPLES)) for (const id of l) ok(X[id]?.groups.includes(g), 'a staple trains its muscle', `${g} ${id}`);
  for (let i = 0; i < 30; i++) for (const level of ['beginner', 'intermediate', 'advanced']) for (const equipment of ['full_gym', 'dumbbells', 'home_basic']) for (const daysPerWeek of [2, 3]) for (const w of Object.values(make(['general'], { equipment, daysPerWeek, level }).phaseWorkouts)) for (const d of Object.values(w)) {
    const odd = d.exercises.filter((e) => !all.has(e.id)); ok(odd.length === 0, 'whole-body days use the staples', `${equipment} ${level}: ${odd.map((e) => e.name)}`);
    if (equipment === 'full_gym') ok(!d.exercises.some((e) => /band/i.test(e.name)), 'no bands in a full gym', d.exercises.map((e) => e.name).join()); } }
console.log(fail ? `${fail} failed, ${pass} passed` : `all ${pass} passed`);
process.exit(fail ? 1 : 0);
