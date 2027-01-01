// node tools/test-hurts.mjs — what is left out while something hurts.
import { EXERCISES, setHurtTest, prefOf, ownPrefOf, isStretch, isStrengthExercise } from '../src/data/exercises.js';
import { loads, areasOf, cleanHurts, hurtTest, HURT_AREAS, standIns, repsFor } from '../src/engine/hurts.js';
import { movementPattern } from '../src/engine/overload.js';
import { fitSession, altFor } from '../src/engine/session-fit.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const YES = { knee: 'squat_bb squat_front bss lunge_db lunge_bb leg_ext jump_sq burpee stepup', shoulder: 'ohp_bb ohp_db arnold_press dips upright_row lat_raise pushpress', back: 'deadlift rdl_bb good_morning squat_bb row_bb pendlay_row farmer', elbow: 'skull tri_push dips tri_oh', wrist: 'pushup wrist_curl squat_front', ankle: 'jump_sq lunge_db burpee', neck: 'shrug_bb shrug_db', hip: 'squat_bb deadlift hip_adduction lunge_db' };
const NO = { knee: 'bench_bb row_bb ohp_db hipthrust_bb curl_db plank', shoulder: 'squat_bb legpress legcurl curl_db rdl_bb calfr_bb', back: 'bench_bb curl_db legpress lat_pull leg_ext legcurl row_chest', elbow: 'squat_bb legcurl legpress hipthrust_bb plank', wrist: 'legpress legcurl squat_bb hipthrust_bb', ankle: 'bench_bb row_bb legcurl', neck: 'legpress bench_bb curl_db', hip: 'bench_bb row_bb calfr_bb' };
for (const a in YES) for (const id of YES[a].split(' ')) if (EXERCISES[id]) ok(loads(a, id, 1), `${a} should leave out ${id}`);
for (const a in NO) for (const id of NO[a].split(' ')) if (EXERCISES[id]) ok(!loads(a, id, 1), `${a} should keep ${id}`);
const all = Object.keys(EXERCISES);
for (const { id: a } of HURT_AREAS) {
  const one = all.filter((id) => loads(a, id, 1)), two = all.filter((id) => loads(a, id, 2)), S = new Set(two), str = all.filter((id) => isStrengthExercise({ id, ...EXERCISES[id] })).length;
  ok(one.every((id) => S.has(id)), `${a}: a lot includes a bit`); ok(two.length > one.length, `${a}: a lot is more`); ok(!two.some((id) => id !== 'ff_lateral_step_reach' && isStretch({ id, ...EXERCISES[id] })), `${a}: no stretch`); ok(two.length < str * 0.85, `${a}: something is left (${two.length} of ${str})`);
  if (process.argv[2] === '-v') console.log(a, one.length, two.length);
}
// Everywhere, by one door.
const H = { knee: { t: Date.now(), level: 1, ok: ['bss'] } }; setHurtTest(hurtTest(H));
ok(prefOf('squat_bb') === 'never' && ownPrefOf('squat_bb') === null && prefOf('bench_bb') === null, 'by prefOf'); ok(prefOf('bss') === null, 'one that is fine is kept');
const day = [{ id: 'squat_bb', sets: '4', reps: '5' }, { id: 'bss', sets: '3', reps: '8' }, { id: 'bench_bb', sets: '3', reps: '8' }], f = fitSession(day);
ok(f.swapped[0]?.from === 'squat_bb' && f.swapped[0].why === 'hurt' && f.swapped[0].area === 'knee', 'swapped, and says for what'); ok(f.list.some((e) => e.id === 'bench_bb') && f.list.some((e) => e.id === 'bss'), 'the rest stays'); ok(!f.list.some((e) => loads('knee', e.id, 1) && e.id !== 'bss'), 'nothing on the knee in it'); ok(day[0].id === 'squat_bb', 'the plan is untouched');
for (const { id: a } of HURT_AREAS) for (const level of [1, 2]) { setHurtTest(hurtTest({ [a]: { t: 1, level, ok: [] } })); for (const id of all.filter((x) => loads(a, x, level) && !/^fx_/.test(x))) { const t = altFor(id); ok(!t || !loads(a, t.id, level), `${a} ${level}: ${id} → ${t?.id}`); } }
const sw = (area, level, id, kit) => { setHurtTest(hurtTest({ [area]: { t: 1, level, ok: [] } })); return altFor(id, kit ? { owned: kit } : {})?.id || null; };
ok(sw('knee', 1, 'squat_bb') === 'legpress' && sw('knee', 2, 'squat_bb') === 'hipthrust_bb' && sw('knee', 2, 'squat_bb', []) === 'hipthrust_bw', 'knee: press, then hips'); ok(sw('back', 1, 'deadlift') !== null && !/rdl/.test(sw('back', 1, 'deadlift')), 'back: no lighter deadlift'); ok(sw('shoulder', 2, 'bench_bb') === null, 'nothing honest: left out'); ok(sw('elbow', 2, 'row_bb') === 'str_pull', 'straight arms'); ok(sw('shoulder', 1, 'dips') === 'machine_press', 'dips');
for (const { id: a } of HURT_AREAS) for (const id of standIns(Object.keys(YES).includes(a) ? YES[a].split(' ')[0] : 'squat_bb')) ok(EXERCISES[id], 'exists ' + id);
for (const g of all) for (const x of standIns(g)) if (!EXERCISES[x]) ok(false, 'exists ' + x);
ok(repsFor('leg_ext', 'squat_bb', '5') === '10–15' && repsFor('legpress', 'squat_bb', '5') === '5' && repsFor('deadbug', 'plank', '60s') === '10–15' && repsFor('hipthrust_bw', 'squat_bb', '8–12') === '8–12', 'reps that suit it');
ok(movementPattern('wg_seated_leg_curl', EXERCISES.wg_seated_leg_curl) === 'leg_curl' && movementPattern('curl_db', EXERCISES.curl_db) === 'curl', 'a leg curl is not a biceps curl');
setHurtTest(hurtTest({})); ok(prefOf('squat_bb') === null, 'better: back');
ok(areasOf('squat_bb').includes('knee') && areasOf('ohp_bb')[0] === 'shoulder', 'areas of a lift: ' + areasOf('ohp_bb'));
// One arm or one leg out of action: only what is on its list, and it exists.
{ const H = await import('../src/engine/hurts.js'), { generateProgram } = await import('../src/engine/generator.js'), { LOCATION_PRESETS } = await import('../src/data/exercises.js');
  for (const a of ['arm', 'leg']) { const left = all.filter((id) => !loads(a, id) && !isStretch({ id, ...EXERCISES[id] })); ok(left.length > 25, `${a}: ${left.length}`);
    setHurtTest(hurtTest({ [a]: { t: 1, level: 1, ok: [] } })); for (const g of all) for (const x of standIns(g, a)) ok(EXERCISES[x] && !loads(a, x), `${a}: ${x}`);
    for (const id of a === 'arm' ? ['bench_bb', 'pullup', 'deadlift', 'squat_bb', 'pushup', 'row_bb', 'plank'] : ['squat_bb', 'lunge_db', 'deadlift', 'ohp_bb', 'row_cable', 'calfr_bw', 'burpee', 'squat_bw']) ok(loads(a, id) && !left.includes(altFor(id)?.id) === false || !altFor(id), `${a}: ${id} → ${altFor(id)?.id}`);
    for (const days of [2, 3, 4, 5]) { const p = generateProgram({ level: 'intermediate', daysPerWeek: days, goals: ['muscle'], equipment: 'full_gym', weight: 180 }); for (const w of Object.values(p.phaseWorkouts.phase1)) if (w.exercises?.length) { const f = fitSession(w.exercises, { owned: LOCATION_PRESETS?.full_gym?.items }); ok(f.list.every((e) => left.includes(e.id) || isStretch({ id: e.id, ...EXERCISES[e.id] })), `${a}, ${days}: ${f.list.map((e) => e.id)}`); if (process.argv[2] === '-v') console.log(a, days, f.list.map((e) => e.id).join(), '| out', f.dropped.length); } } }
  ok(!H.areasOf('squat_bb').some(H.isOut) && H.goodSide('curl_hammer', { arm: {} }) === 'arm' && !H.goodSide('legpress', { arm: {} }) && H.goodSide('leg_ext', { leg: {} }) === 'leg' && !H.goodSide('lat_pull', { leg: {} }), 'the good side'); setHurtTest(hurtTest({})); ok(cleanHurts({ arm: { t: 5, level: 7 } }, 9).arm.level === 1, 'kept'); }
// A save can hold anything.
for (const v of [null, 5, 'x', [], [1], { knee: null }, { knee: 5 }, { knee: { t: 'x' } }, { __proto__: { t: 1 } }, { '"><img>': { t: 1, level: 1 } }]) ok(!Object.keys(cleanHurts(v)).length, 'clean ' + JSON.stringify(v));
const c = cleanHurts({ knee: { t: 1e99, level: '2', ok: ['bss', '__proto__', 5, '<b>', 'bss'], x: 1 } }, 1000).knee; ok(c.t === 1000 && c.level === 1 && c.ok.join() === 'bss' && !('x' in c), 'field by field');
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
