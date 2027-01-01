// Someone new to it and sixty or more: every plan the app writes for them.
import { generateProgram, buildDays, STEADY, isGentle } from '../src/engine/generator.js';
import { EXERCISES, exerciseAvailable, toItemSet, isTimedMove } from '../src/data/exercises.js';
let n = 0, bad = 0; const ok = (x, m) => { n++; if (!x) { bad++; if (bad < 30) console.log('✗', m); } };
for (const [k, l] of Object.entries(STEADY)) { ok(EXERCISES[k], k); for (const id of l) ok(EXERCISES[id] && (!STEADY[id] || id === k), `${k} → ${id}`); }
ok(isGentle('beginner', 60) && !isGentle('beginner', 59) && !isGentle('beginner') && !isGentle('beginner', null) && !isGentle('intermediate', 70), 'who it is for');
const NO = /lunge|barbell|side plank|shoulder tap|jump|hanging|chair dip/i, KITS = ['full_gym', 'home_basic', 'dumbbells', 'bodyweight', 'bands', 'kettlebell'], GOALS = ['general', 'get_stronger', 'build_muscle', 'lose_fat', 'athletic'];
const day = (ex, kit, say) => {
  ok(ex.length >= 3, `${say}: ${ex.length} exercises`); ok(new Set(ex.map((e) => e.id)).size === ex.length, `${say}: twice: ${ex.map((e) => e.id)}`);
  for (const e of ex) { const x = EXERCISES[e.id]; ok(x && !NO.test(x.name), `${say}: ${x?.name}`); ok(exerciseAvailable(x, toItemSet(kit), e.id), `${say}: no kit for ${e.id}`); ok(!e.name || e.name === x.name, `${say}: ${e.name} is ${x.name}`); ok(isTimedMove(e.id) === /s$/.test(e.reps), `${say}: ${e.id} ${e.reps}`); if (!isTimedMove(e.id)) ok(parseInt(e.reps, 10) >= 8, `${say}: ${e.id} ${e.reps}`); ok(Number(e.sets) >= 1 && Number(e.sets) <= 4, `${say}: ${e.id} ${e.sets} sets`); }
};
for (let round = 0; round < 4; round++) for (const equipment of KITS) for (const g of GOALS) for (const d of [2, 3, 4, 5, 6]) for (const minutes of [null, 30]) {
  const p = generateProgram({ age: 70, weight: 160, height: 170, goals: [g], goal: g, level: 'beginner', daysPerWeek: d, equipment, cardioLevel: 'light', minutes });
  for (const [ph, w] of Object.entries(p.phaseWorkouts)) for (const [k, x] of Object.entries(w)) if (!minutes) day(x.exercises, equipment, `${equipment} ${g} ${d} ${ph} ${k}`); else ok(x.exercises.length >= 2, `${equipment} ${g} ${d} 30 min: ${x.exercises.length}`);
}
for (const kit of KITS) for (const l of buildDays(['Full body', 'Upper body', 'Lower body', 'Push', 'Pull', 'Legs'], toItemSet(kit), 'beginner', ['general'], null, 65)) day(l, kit, `own ${kit}`);
console.log(`${n - bad}/${n} checks`); process.exit(bad ? 1 : 0);
