// node tools/test-health.mjs
import { EXERCISES, setHurtTest, isTimedMove, cardioOf, LOCATION_PRESETS } from '../src/data/exercises.js';
import { CONDITIONS, SOURCES, cleanHealth, bonesWhy, lighter, before, waitsFast, littleFood } from '../src/engine/health.js';
import { calcMacros, proteinFor } from '../src/engine/bmr.js';
import { answers, inTheWay } from '../src/engine/working.js';
import { fitSession, setsOf } from '../src/engine/session-fit.js';
import { generateProgram } from '../src/engine/generator.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 25) console.log('✗', m); } };
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}`);

// What a save can hold.
for (const v of [null, 7, 'x', [], {}, { pressure: 0 }, { pressure: '1' }, { sugar: 3 }, { __proto__: { pressure: 1 } }, { keep: ['crunch'] }]) same(cleanHealth(v), null, 'nothing');
same(cleanHealth({ pressure: 2, sugar: 2, fast: true, bones: 2, keep: ['crunch', 'crunch', '__proto__', '<i>', 4], x: 1 }), { pressure: 1, sugar: 2, bones: 2, fast: true, keep: ['crunch'] }, 'cleaned');
same(cleanHealth({ sugar: 1, fast: true }), { sugar: 1, keep: [] }, 'no word about fasts without the medicine');

// Weight loss medicine: protein somebody can eat, fasts that wait, a week with little in it.
same(cleanHealth({ glp: 2, fast: true }), { glp: 1, fast: true, keep: [] }, 'glp'); ok(waitsFast({ glp: 1 }) && waitsFast({ sugar: 2 }) && !waitsFast({ sugar: 1 }) && !waitsFast(null), 'who waits');
same([90, 150, 200, 230, 400, 0, NaN].map(proteinFor), [80, 80, 110, 120, 120, 100, 100], 'protein');
for (let w = 80; w < 600; w += 3) ok(proteinFor(w) >= 80 && proteinFor(w) <= 120, `${w}`);
{ const p = { health: { glp: 1 }, sex: 'male', weight: 300 }; ok(calcMacros(3000, ['lose_fat', 'build_muscle'], 300, p).protein === 120 && calcMacros(3000, ['lose_fat', 'build_muscle'], 300, { sex: 'male' }).protein === 300 && calcMacros(3000, ['lose_fat'], 300, { ...p, baby: { on: '2026-01-01' } }).protein === 255, 'the goal'); }
const fd = (l) => l.map((c, i) => ({ date: new Date(Date.parse('2026-12-24') - i * 864e5).toISOString().slice(0, 10), calories: c }));
same(littleFood(fd([0, 900, 1000, 0, 800, 900]), '2026-12-24'), { days: 4, kcal: 900 }, 'little'); same([littleFood(fd([0, 900, 900, 900]), '2026-12-24'), littleFood(fd([100, 1500, 1500, 1500, 1500]), '2026-12-24'), littleFood(fd([0, 0, 0, 0, 0, 0, 0, 0, 0, 500, 500, 500, 500]), '2026-12-24'), littleFood(null, '2026-12-24')], [null, null, null, null], 'not enough to say');
{ const s = { goals: ['build_muscle'], weeks: 10, lifts: { n: 6, up: 1, down: 1 }, weight: { pct: -6, weekly: -0.8, days: 60, change: -12 }, days: { avg: 3, goal: 3, hit: 9, weeks: 10 }, care: null }; same([answers({ ...s, med: true })[0].why, answers(s)[0].why, answers({ ...s, med: true, lifts: { n: 6, up: 5, down: 0 } })[0].answer, answers({ ...s, lifts: { n: 6, up: 5, down: 0 } })[0].why, answers({ ...s, med: true, lifts: { n: 6, up: 0, down: 5 } })[0].why], ['holding', 'lifts', 'yes', 'losing', 'lifts'], 'lifts held while it comes off'); ok(!inTheWay(answers({ ...s, med: true }), s), 'nothing in the way'); }

// Bones.
for (const id of ['crunch', 'fx_Sit_Up', 'fx_Standing_Toe_Touches', 'wgs_seated_forward_fold_stretch', 'fx_Hug_Knees_To_Chest']) { ok(bonesWhy(id, 1) === 'bend', id); ok(!bonesWhy(id, 0), id); }
for (const id of ['plank', 'deadbug', 'pallof', 'squat_bb', 'rdl_db', 'good_morning', 'pushup', 'wg_bird_dog', 'stepup', 'calfr_bw']) ok(!bonesWhy(id, 2), `${id} stays`);
for (const id of ['burpee', 'jump_sq', 'fx_Rope_Jumping']) ok(!bonesWhy(id, 1) && bonesWhy(id, 2) === 'jump', id);
ok(bonesWhy('fx_Power_Snatch', 2) === 'fall', 'snatch');

// Blood pressure: the reps and the sets.
const L = (id, reps, sets = '5', o = {}) => lighter({ id, reps, sets, ...o });
same([L('bench_bb', '5').reps, L('bench_bb', '5').sets, L('bench_bb', '3–5', 3).reps, L('bench_bb', '6–12').reps, L('bench_bb', '5/side').reps], ['8–10', '4', '8–10', '8–12', '8–10/side'], 'reps');
for (const [id, r, o] of [['bench_bb', '8–12'], ['plank', '30s'], ['pullup', '3–5'], ['treadmill', '5 min'], ['bench_bb', '5', { rx: {} }], ['bench_bb', ''], ['nope', '5']]) { const e = { id, reps: r, sets: '3', ...o }; ok(lighter(e) === e, `${id} ${r} as it was`); }
ok(!('how' in L('bench_bb', '8', 3, { how: 'max' })) && L('bench_bb', '8', 3, { how: 'up' }).how === 'up', 'no last set to the limit');

// Whole plans, for every kit, level and number of days.
const loaded = (ex) => (ex.requires || []).some((i) => !['bench', 'pull_up_bar', 'ab_wheel', 'rings_trx', 'dip_station'].includes(i));
for (const h of [1, 2]) { setHurtTest((id) => (bonesWhy(id, h) ? 'bones' : null));
  for (const kit of ['full_gym', 'dumbbells', 'bodyweight', 'bands', 'kettlebell', 'home_basic']) for (const level of ['beginner', 'intermediate', 'advanced']) for (const d of [2, 3, 4, 5, 6]) for (const goal of ['get_stronger', 'build_muscle']) {
    const have = LOCATION_PRESETS.find((l) => l.id === kit)?.items, prog = generateProgram({ goals: [goal], goal, level, daysPerWeek: d, equipment: kit, weight: 150, cardioLevel: 'none' });
    for (const ph of Object.values(prog.phaseWorkouts)) for (const w of Object.values(ph)) { if (!w?.exercises?.length) continue;
      const f = fitSession(w.exercises, { have, level, gentle: true }), m = `${kit} ${level} ${d} ${w.label}`; ok(f.list.length >= Math.min(3, w.exercises.length), `${m}: ${f.list.length} left of ${w.exercises.length}`);
      for (const e of f.list) { const ex = EXERCISES[e.id]; ok(!bonesWhy(e.id, h), `${e.id} for bones`); if (loaded(ex) && !isTimedMove(e.id, ex) && !cardioOf(e.id)) ok(parseInt(String(e.reps).match(/\d+/)?.[0], 10) >= 8 && setsOf(e) > 0, `${m} ${e.id} ${e.reps}`); }
      ok(new Set(f.list.map((e) => e.id)).size === f.list.length, `${m} twice`); }
  } }
setHurtTest(() => null);

// What is said.
ok(!before(null).length, 'nothing to nobody'); same(before({ bones: 1 }, { out: true }), [], 'nothing about bones on a walk');
for (const h of [{ pressure: 1 }, { sugar: 1 }, { sugar: 2 }, { asthma: 1 }, { bones: 1 }, { bones: 2 }, { glp: 1 }, { pressure: 1, sugar: 2, asthma: 1, bones: 2, glp: 1 }]) { const l = before(h); ok(l.length === Object.keys(h).length && l.every(([i, t]) => i && t.length < 200 && !/best|cure|prevent|guarantee/i.test(t)), JSON.stringify(h)); }
ok(/100 mg\/dL \(5\.6 mmol\/L\)/.test(before({ sugar: 2 })[0][1]) && !/100 mg/.test(before({ sugar: 1 })[0][1]), 'only for the medicine');
ok(/180/.test(before({ pressure: 1 }, { hard: true })[0][1]), 'all out');
for (const c of CONDITIONS) ok(SOURCES[c.id]?.length && SOURCES[c.id].every(([a, u]) => a && /^https:\/\/[\w.-]+\/\S+$/.test(u)), c.id);
console.log(bad ? `${bad} of ${n} failed` : `${n} checks ok`); process.exit(bad ? 1 : 0);
