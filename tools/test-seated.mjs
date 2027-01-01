// node tools/test-seated.mjs
import { EXERCISES, LOCATION_PRESETS, setHurtTest, isTimedMove, toItemSet, exerciseAvailable } from '../src/data/exercises.js';
import { cleanSeated, setSeat, seatedWhy, sitInstead, sitSay, seatedLabels, kitSays, SOURCES } from '../src/engine/seated.js';
import { generateProgram, buildDays, buildFullBodyOverload, relabel, planGaps } from '../src/engine/generator.js';
import { fitSession, setsOf } from '../src/engine/session-fit.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 25) console.log('✗', m); } };

for (const v of [null, 3, [], {}, { on: 1 }, { chair: true }]) ok(cleanSeated(v) === null, JSON.stringify(v));
ok(JSON.stringify(cleanSeated({ on: true, chair: 1, move: true, legs: 'x', keep: ['squat_bb', '__proto__', 4], z: 1 })) === '{"on":true,"chair":false,"move":true,"legs":false,"keep":["squat_bb"]}', 'rebuilt');

const S = (move, legs) => cleanSeated({ on: true, chair: true, move, legs });
for (const id of ['squat_bb', 'deadlift', 'pushup', 'plank', 'burpee', 'pullup', 'row_db', 'rdl_db', 'fx_Running_Treadmill', 'fx_Childs_Pose', 'wgs_standing_quad_stretch']) ok(seatedWhy(id, S(true, true)) === 'stand', id);
for (const id of ['ohp_db', 'band_row', 'face_pull', 'curl_hammer', 'fx_Triceps_Stretch']) ok(!seatedWhy(id, S(false, false)), id);
ok(seatedWhy('lat_pull', S(false, false)) === 'bench' && !seatedWhy('lat_pull', S(true, false)), 'the bench'); ok(seatedWhy('leg_ext', S(true, false)) === 'legs' && seatedWhy('leg_ext', S(false, true)) === 'bench' && !seatedWhy('leg_ext', S(true, true)), 'the legs');
ok(!seatedWhy('squat_bb', null) && !seatedWhy('custom_mine', S(false, false), { name: 'Mine', groups: ['chest'] }), 'nobody, and their own');
for (const [id, ex] of Object.entries(EXERCISES)) if (!seatedWhy(id, S(true, true)) && /\bstanding\b/i.test(ex.name)) ok(sitSay(id), `${ex.name} says how`);
ok(/band/.test(kitSays('bodyweight')) && /pull/.test(kitSays(['dumbbells'])) && !kitSays('full_gym'), 'what a kit leaves out');
ok(SOURCES.every(([a, u]) => a && /^https:\/\//.test(u)), 'sources'); ok(seatedLabels(3, S(0, 0)).join() === 'Upper Body A,Upper Body B,Upper Body C' && seatedLabels(5, S(0, 0)).join() === 'Pull A,Push A,Pull B,Push B,Pull C', 'names');

const PULL = new Set(['back', 'biceps', 'traps']), pulls = (e) => PULL.has(EXERCISES[e.id].groups[0]) || /face pull|rear delt|pull-apart|reverse pec|rotation/i.test(EXERCISES[e.id].name), push = (e) => !/leg|calf|hip/i.test(EXERCISES[e.id].name) && /press|fly|flye|pec deck|extension|pushdown|raise/i.test(EXERCISES[e.id].name) && !pulls(e);
for (const s of [S(false, false), S(true, false), S(false, true), S(true, true)]) { setSeat(s); setHurtTest((id) => (seatedWhy(id, s) ? 'seated' : null));
  for (const kit of ['full_gym', 'dumbbells', 'bodyweight', 'bands', 'kettlebell', 'home_basic']) for (const level of ['beginner', 'intermediate', 'advanced']) for (const d of [2, 3, 4, 5, 6]) for (const minutes of [null, 30]) for (const age of [0, 70]) {
    const g = generateProgram({ goals: ['build_muscle', 'athletic', 'lose_fat'], goal: 'build_muscle', level, daysPerWeek: d, equipment: kit, weight: 150, cardioLevel: 'none', minutes, age }), m = `${kit} ${level} ${d} ${s.move}${s.legs}`;
    ok(g.splitDays.filter((x) => x.type === 'strength').length === d, `${m}: days`); ok(!planGaps(g).length, `${m}: nothing is called missing`);
    for (const ph of Object.values(g.phaseWorkouts)) { const all = [];
      for (const w of Object.values(ph)) { all.push(...w.exercises); ok(w.exercises.length >= (minutes ? 3 : 4), `${m} ${w.label}: ${w.exercises.length}`); ok(new Set(w.exercises.map((e) => e.id)).size === w.exercises.length, `${m}: twice`);
        for (const e of w.exercises) { ok(!seatedWhy(e.id, s), `${m}: ${e.id}`); ok(isTimedMove(e.id) || parseInt(e.reps, 10) >= 8, `${m}: ${e.id} ${e.reps}`); ok(setsOf(e) >= 2 && setsOf(e) <= 4, `${m}: ${e.id} × ${e.sets}`); if (!['bodyweight', 'kettlebell'].includes(kit)) ok(exerciseAvailable(EXERCISES[e.id], toItemSet(kit), e.id), `${m}: ${e.id} is not there`); }
        ok(fitSession(w.exercises, { level }).list.length === w.exercises.length, `${m}: nothing of it is swapped`); }
      const sum = (f) => all.filter(f).reduce((a, e) => a + setsOf(e), 0); if (!['dumbbells'].includes(kit) && !minutes) ok(sum(pulls) >= sum(push), `${m}: pulls ${sum(pulls)}, pushes ${sum(push)}`);
      if (s.legs && s.move && kit === 'full_gym') ok(all.some((e) => e.id === 'leg_ext') && all.some((e) => /leg_curl/.test(e.id)), `${m}: legs`); }
    for (let i = 0; d >= 4 && i < 1; i++) { const l = g.splitDays.filter((x) => x.type === 'strength').map((x) => x.label[2]); ok(l.every((x, k) => !k || x !== l[k - 1]), `${m}: ${l}`); }
  }
  for (const kit of [['dumbbells'], ['cable'], ['resistance_bands'], [], ['barbell', 'bench']]) { for (const l of buildDays(['Full body', 'Upper', 'Lower', 'Push', 'Pull', 'Legs'], kit, 'intermediate', ['build_muscle'])) ok(l.length >= 4 && l.every((e) => !seatedWhy(e.id, s)), `build ${kit}: ${l.map((e) => e.id)}`); for (const v of [0, 1, 2]) ok(buildFullBodyOverload(kit, 'beginner', ['build_muscle'], 1, v).every((e) => !seatedWhy(e.id, s)), 'Full body'); }
  // A plan from somewhere else.
  const f = fitSession(['squat_bb', 'bench_bb', 'row_bb', 'ohp_bb', 'curl_bb', 'plank'].map((id) => ({ id, sets: '3', reps: '8–10' })), { level: 'intermediate' }); ok(f.list.length >= 4 && f.list.every((e) => !seatedWhy(e.id, s)), `swapped: ${f.list.map((e) => e.id)}`);
  for (const id of Object.keys(EXERCISES)) for (const t of sitInstead(id)) ok(!seatedWhy(t, s), `${t} stands in`);
}
const was = generateProgram({ goals: ['build_muscle'], level: 'beginner', daysPerWeek: 4, equipment: 'full_gym', cardioLevel: 'light' }).splitDays; setSeat(null); setHurtTest(() => null);
const back = relabel(was).filter((x) => x.type === 'strength').map((x) => x.label).join(); ok(back === 'Upper Body A,Lower Body A,Upper Body B,Lower Body B', back);
console.log(bad ? `${bad} of ${n} failed` : `${n} checks ok`); process.exit(bad ? 1 : 0);
