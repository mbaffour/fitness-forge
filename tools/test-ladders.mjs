// Ladders: what comes after a move, and when.
// Usage: node tools/test-ladders.mjs
import { altsFor } from '../src/engine/session-fit.js';
import { EXERCISES, exerciseAvailable, isTimedMove, setSoft, rankedForGroup } from '../src/data/exercises.js';
import { LADDERS, SOFT, placeOf, stepFrom, harder, easier, repsAt, moveFor, firstSetSays } from '../src/engine/ladders.js';
import { generateProgram, buildFullBodyOverload, fewReps } from '../src/engine/generator.js';
import { suggestNextSet } from '../src/engine/overload.js';

let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) pass++; else { fail++; console.log('FAIL', m, x); } };
const day = (id, counts, o = {}) => ({ date: '2026-12-20T10:00:00Z', exercises: [{ exId: id, sets: counts.map((n) => ({ completed: true, weight: 0, ...(isTimedMove(id) ? { timed: true, seconds: n } : { reps: n }), ...o.set })) }], ...o.s });

const seen = new Set();
for (const [k, l] of Object.entries(LADDERS)) for (const [id, n] of l) { ok(EXERCISES[id], 'it exists', id); ok(!seen.has(id), 'on one ladder only', id); seen.add(id); ok(Number.isInteger(n) && n >= 6 && n <= 60, 'a number', id); ok(/^\d+–\d+s?$/.test(repsAt(id)) && /s$/.test(repsAt(id)) === isTimedMove(id), 'its reps', repsAt(id)); ok(placeOf(id).name === k, 'its place', id); }
// Without kit, up never needs kit; with it, up and down are each other's way back.
for (const l of Object.values(LADDERS)) for (const [id] of l) for (const owned of [null, [], ['pull_up_bar'], ['pull_up_bar', 'bench']]) for (const by of [1, -1]) {
  const to = stepFrom(id, by, { owned }); if (!to) continue; const kit = new Set(owned || EXERCISES[id].requires);
  ok(exerciseAvailable(EXERCISES[to], kit, to), 'can be done', `${id} ${to}`); ok(Math.sign(placeOf(to).at - placeOf(id).at) === by, 'the right way', `${id} ${to}`);
}
ok(harder('pushup') === 'fx_Decline_Push_Up' && easier('pushup') === 'wg_knee_push_up', 'push-up');
ok(harder('fx_Push_Up_Wide') === 'fx_Decline_Push_Up' && harder('fx_Single_Arm_Push_Up') === null && easier('wg_wall_push_up') === null, 'beside, the top and the bottom');
ok(harder('wg_doorway_row', { owned: [] }) === null && harder('wg_doorway_row', { owned: ['pull_up_bar'] }) === 'inverted_row', 'a bar opens the way');
ok(harder('pushup', { skip: ['fx_Decline_Push_Up'] }) === null && harder('bench_bb') === null && harder('__proto__') === null, 'already there, not on one, nonsense');

ok(moveFor('pushup', [day('pushup', [15, 16, 15])])?.to === 'fx_Decline_Push_Up', 'all of them: up');
ok(moveFor('pushup', [day('pushup', [15, 15, 14])]) === null && moveFor('pushup', [day('pushup', [20])]) === null, 'one short, or one set only');
ok(moveFor('pushup', [day('pushup', [3, 2])])?.dir === -1 && moveFor('pushup', [day('pushup', [4, 3])]) === null, 'too few: down');
ok(moveFor('pushup', [day('pushup', [15, 15], { set: { weight: 20 } })]) === null && moveFor('pushup', [day('pushup', [15, 15], { set: { warmup: true } })]) === null, 'with weight, or warm-ups');
ok(moveFor('pushup', [day('squat_bw', [30, 30]), day('pushup', [8, 8]), day('pushup', [15, 15])]) === null, 'the last time counts, not an older one');
ok(moveFor('pushup', [day('pushup', [30, 30], { s: { game: { k: 'deck' } } }), day('pushup', [9, 9])]) === null, 'a game does not count');
ok(moveFor('plank', [day('plank', [60, 65])])?.to === 'hollow' && moveFor('plank', [day('plank', [5, 6])]) === null, 'holds; nothing under a plank');
for (const bad of [null, [null], [{}], [{ exercises: null }], [{ exercises: [null, { exId: 'pushup' }] }], [{ exercises: [{ exId: 'pushup', sets: [null, 'x', {}] }] }]]) ok(moveFor('pushup', bad) === null, 'a damaged log');
ok(firstSetSays('pushup', { reps: 23 })?.dir === 1 && firstSetSays('pushup', { reps: 16 }) === null && firstSetSays('pushup', { reps: 3 })?.dir === -1 && firstSetSays('pushup', { reps: 0 }) === null, 'the first set');

// What the plan is for
const n = (r) => Number(/(\d+)\D*$/.exec(r)[1]);
for (const level of ['beginner', 'intermediate', 'advanced']) for (const daysPerWeek of [2, 3, 4, 5, 6]) for (const goals of [['general_fitness'], ['get_stronger'], ['build_muscle', 'lose_fat'], ['athletic']]) {
  const p = generateProgram({ goals, level, equipment: 'bodyweight', daysPerWeek, cardioLevel: 'none' }), at = `${level} ${daysPerWeek} ${goals}`; ok(!fewReps(p), 'not a plan of few reps', at);
  const sets = [1, 2, 3, 4].map((k) => Object.values(p.phaseWorkouts[`phase${k}`]).flatMap((d) => d.exercises).reduce((a, e) => a + n(e.sets), 0)); ok(sets[1] > sets[0] && sets[2] >= sets[1] && sets[3] > sets[2], 'more work each phase', `${at} ${sets}`);
  for (const ph of Object.values(p.phaseWorkouts)) { const ds = Object.values(ph); for (const d of ds) for (const e of d.exercises) { ok(e.id === 'jump_sq' || n(e.reps) >= 8, 'enough reps', `${at} ${e.id} ${e.reps}`); if (level === 'beginner') ok(EXERCISES[e.id].diff !== 'adv' && !['pushup', 'pike_pu'].includes(e.id), 'a beginner starts low', e.id); }
    if (daysPerWeek > 1) ok(new Set(ds.map((d) => d.exercises.map((e) => e.id).join())).size === ds.length, 'no two days alike', at); }
}
// Bands and nothing heavier: mostly bands, all of it possible, each day complete
import { lightKit } from '../src/engine/generator.js'; import { bandMove } from '../src/data/exercises.js';
ok(lightKit([]) === 'none' && lightKit('bands') === 'bands' && lightKit(['resistance_bands', 'pull_up_bar', 'bench']) === 'bands' && lightKit('home_basic') === null && lightKit(['kettlebell', 'resistance_bands']) === 'kettlebell' && lightKit(['kettlebell', 'dumbbells']) === null && lightKit('kettlebell') === 'kettlebell', 'what there is');
for (const equipment of ['bands', ['resistance_bands', 'pull_up_bar'], 'kettlebell', ['kettlebell', 'resistance_bands', 'pull_up_bar']]) for (const level of ['beginner', 'intermediate', 'advanced']) for (const daysPerWeek of [2, 3, 4, 5, 6]) for (const goals of [['general_fitness'], ['get_stronger'], ['build_muscle', 'lose_fat'], ['athletic']]) {
  const p = generateProgram({ goals, level, equipment, daysPerWeek, cardioLevel: 'none' }), at = `${equipment} ${level} ${daysPerWeek} ${goals}`, have = new Set([].concat(equipment === 'bands' ? 'resistance_bands' : equipment)), bell = have.has('kettlebell'), kit = (x) => (bell ? EXERCISES[x].requires.includes('kettlebell') : bandMove(x));
  for (const ph of Object.values(p.phaseWorkouts)) { const ds = Object.values(ph); for (const d of ds) { const ids = d.exercises.map((e) => e.id);
      ok(ids.length >= 5 && new Set(ids).size === ids.length, 'whole, nothing twice', `${at} ${ids}`); ok(ids.filter(kit).length >= 2, 'made of the kit', `${at} ${ids}`);
      for (const x of ids) { ok(exerciseAvailable(EXERCISES[x], have, x), 'can be done', `${at} ${x}`); ok(EXERCISES[x].cues?.length >= 2 || !kit(x) || x === 'fx_Band_Assisted_Pull_Up', 'has its steps', x); if (level === 'beginner') ok(EXERCISES[x].diff === 'beg' || !kit(x) || x === 'wgr_975', 'for a beginner', x); } }
    ok(new Set(ds.map((d) => d.exercises.map((e) => e.id).join())).size === ds.length, 'no two days alike', at); }
  const all = Object.values(p.phaseWorkouts.phase1).flatMap((d) => d.exercises.map((e) => e.id)), g = new Set(all.flatMap((x) => EXERCISES[x].groups)); for (const m of ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'core']) ok(g.has(m), 'every muscle', `${at} ${m}`);
}
const first = (level) => generateProgram({ goals: [], level, equipment: 'bodyweight', daysPerWeek: 3 }).phaseWorkouts.phase1.Monday.exercises.map((e) => e.id);
ok(new Set(['beginner', 'intermediate', 'advanced'].map((l) => first(l).slice(0, 2).join())).size === 3, 'each level starts somewhere else');
for (const v of [0, 1, 2]) ok(buildFullBodyOverload('bodyweight', 'intermediate', [], 1, v).length >= 6, 'full body');
ok(fewReps({ phaseWorkouts: { phase4: { Monday: { exercises: [{ id: 'pushup', reps: '3–5' }] } } } }) && !fewReps(null) && !fewReps({ phaseWorkouts: { a: null, b: { c: { exercises: [null, { id: 'x' }] } } } }), 'an old plan is known');

const s = suggestNextSet('pushup', '8–15', [day('pushup', [15, 15, 15])], { weight: 180 }); ok(s.reps === 15 && /Decline Push-Up/.test(s.rationale), 'the next one by name', JSON.stringify(s));
const q = suggestNextSet('fx_Single_Arm_Push_Up', '4–8', [day('fx_Single_Arm_Push_Up', [8, 8])], { weight: 180 }); ok(q.reps === 8 && !/Ready/.test(q.rationale), 'the top', JSON.stringify(q));
// Sixty or more, and new to it: nothing that wobbles, hangs or jumps comes next, or stands in while there is anything else.
setSoft(true); const WILD = /lunge|split squat|pistol|jump|handstand|nordic|archer|single[- ]leg|l-sit|v-up|dragon|pike|side plank|pull-up|chin-up/i, ALL = ['pull_up_bar', 'dumbbells', 'bench', 'barbell', 'cable_machine', 'weight_machine', 'resistance_bands', 'kettlebell'];
for (const [k, l] of Object.entries(LADDERS)) for (const [id] of l) for (const owned of [[], ALL]) { let at = id; for (let i = 0; i < 9 && at; i++) { at = harder(at, { owned }); ok(!at || (!WILD.test(EXERCISES[at].name) && SOFT[k].includes(at)), `gentle, up from ${id}`, at); } const d = easier(id, { owned }); ok(!d || !WILD.test(EXERCISES[d].name), `gentle, down from ${id}`, d); }
ok(harder('squat_bw', { owned: [] }) === 'stepup' && harder('stepup', { owned: ALL }) === null && easier('bss', { owned: [] }) === 'stepup' && easier('pushup', { owned: [] }) === 'wg_knee_push_up', 'a step, and no lunges after it', [harder('squat_bw', { owned: [] }), harder('stepup', { owned: ALL }), easier('bss', { owned: [] })].join());
for (const id of ['legpress', 'squat_db', 'rdl_db', 'machine_press', 'bench_db', 'row_db', 'ohp_db', 'hipthrust_bw', 'stepup', 'curl_db', 'squat_bw', 'fx_Incline_Push_Up', 'wg_bird_dog', 'deadbug']) for (const owned of [[], ['dumbbells'], ['dumbbells', 'bench'], ALL]) { const a = altsFor(id, { owned, level: 'beginner' }, 3); ok(!a[0] || !WILD.test(EXERCISES[a[0].id].name), `instead of ${id} with ${owned.length} kinds of kit`, a.map((x) => x.id).join()); }
ok(rankedForGroup(Object.entries(EXERCISES).filter(([, x]) => x.groups?.[0] === 'quads').map(([id, x]) => ({ id, ...x })), 'quads').slice(0, 15).every((x) => !WILD.test(x.name)), 'nor first for the legs'); setSoft(false); ok(harder('squat_bw', { owned: [] }) === 'lunge_bw', 'everybody else as before');
console.log(`${fail} failed, ${pass} passed`); process.exit(fail ? 1 : 0);
