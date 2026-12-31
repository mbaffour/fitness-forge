// node tools/test-session-fit.mjs — today's session: swaps, time, warm-ups.
import { fitSession, fitToTime, estMinutes, altFor, warmupSets, setsOf, hereFor, hereAgain, plannedRest, setRestRule } from '../src/engine/session-fit.js';
import { EXERCISES, setExercisePrefs, getExercisesForItems, rankedForGroup, exerciseAvailable, EQUIP_ITEMS, subOf } from '../src/data/exercises.js';
import { buildPhaseWorkouts, generateProgram, buildFullBodyOverload } from '../src/engine/generator.js';
let n = 0, bad = 0, r; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const E = (id, sets = '4', rest = '90s') => ({ id, name: EXERCISES[id].name, sets, reps: '8–12', rest });
const plan = [E('bench_bb', '4', '2 min'), E('row_bb', '4', '2 min'), E('ohp_db'), E('lat_raise', '3', '60s'), E('curl_db', '3', '60s'), E('tri_push', '3', '60s'), E('face_pull', '3', '60s')];
const copy = JSON.stringify(plan);

// time: every length, with and without supersets
const base = estMinutes(plan);
for (const ss of [true, false]) for (const m of [10, 15, 20, 30, 45, 60, 75, 90]) {
  const r = fitSession(plan, { minutes: m, supersets: ss });
  const got = estMinutes(r.list);
  ok(r.list.length >= 1, `${m}: not empty`);
  ok(got <= m + 5, `${m} (${ss}): fits, got ${got}`);
  if (m >= base + 15) ok(got > base, `${m}: uses the extra time, ${got} from ${base}`);
  if (m >= 20) ok(r.list.some((e) => e.id === 'bench_bb') && r.list.some((e) => e.id === 'row_bb'), `${m}: main lifts stay`);
  ok(new Set(r.list.map((e) => e.id)).size === r.list.length, `${m}: nothing twice`);
  ok(r.list.every((e) => setsOf(e) >= 1 && setsOf(e) <= 5), `${m}: sane sets`);
  const pairs = {}; r.list.forEach((e, i) => { if (e.pair) (pairs[e.pair] ||= []).push(i); });
  ok(Object.values(pairs).every((p) => p.length === 2 && p[1] === p[0] + 1), `${m}: pairs sit together ${JSON.stringify(pairs)}`);
  ok(Object.values(pairs).every(([a, b]) => !EXERCISES[r.list[a].id].groups.some((g) => EXERCISES[r.list[b].id].groups.includes(g))), `${m}: a pair shares no muscle`);
  if (!ss) ok(!Object.keys(pairs).length, `${m}: no pairs when off`);
}
ok(JSON.stringify(plan) === copy, 'the plan itself is untouched');
ok(fitSession(plan).list.length === plan.length && JSON.stringify(fitSession(plan).list) === copy, 'no change asked, none made');
const s30 = fitSession(plan, { minutes: 30, supersets: true }), p30 = fitSession(plan, { minutes: 30, supersets: false });
ok(s30.list.length > p30.list.length || s30.list.reduce((a, e) => a + setsOf(e), 0) > p30.list.reduce((a, e) => a + setsOf(e), 0), 'supersets keep more work in 30 minutes');
ok(JSON.stringify(fitSession(plan, { minutes: 45 })) === JSON.stringify(fitSession(plan, { minutes: 45 })), 'same answer every time');
const twoPress = [E('bench_bb'), E('incline_bb', '3'), E('ohp_bb', '3'), E('cable_fly', '3', '60s'), E('pullup', '3', '2 min'), E('row_bb', '3')];
r = fitSession(twoPress, { minutes: 20 });
ok(r.list.some((e) => e.id === 'bench_bb') && r.list.some((e) => EXERCISES[e.id].groups[0] === 'back'), `20 minutes of upper body is a press and a pull: ${r.list.map((e) => e.id)}`);
ok(fitToTime([], 30).list.length === 0 && fitToTime(plan, 0).list.length === plan.length, 'empty and zero');

// never
setExercisePrefs({ bench_bb: 'never', curl_db: 'never' });
r = fitSession(plan);
ok(!r.list.some((e) => ['bench_bb', 'curl_db'].includes(e.id)) && r.swapped.length === 2 && r.list.length === plan.length, 'never: swapped out');
ok(r.swapped.every((s) => s.why === 'never' && subOf({ id: s.to, ...EXERCISES[s.to] }) === subOf({ id: s.from, ...EXERCISES[s.from] })), 'for the same muscle');
ok(!getExercisesForItems('chest', EQUIP_ITEMS.map((i) => i.id), 'advanced').some((e) => e.id === 'bench_bb'), 'and out of every generator');
for (let i = 0; i < 40; i++) { const all = Object.values(generateProgram({ level: 'intermediate', goals: ['build_muscle'], daysPerWeek: 4, equipment: 'full_gym', weight: 180, height: 70, age: 30, sex: 'male' }).phaseWorkouts).flatMap((d) => Object.values(d)).flatMap((w) => w.exercises || []); ok(!all.some((e) => e.id === 'curl_db'), 'and out of new plans'); }
setExercisePrefs({ incline_db: 'more' });
ok(rankedForGroup(getExercisesForItems('chest', ['dumbbells', 'bench', 'barbell'], 'advanced'), 'chest')[0].id === 'incline_db', 'more: first in the list');
let hits = 0; for (let i = 0; i < 300; i++) if (buildFullBodyOverload('full_gym', 'intermediate', [], 1, 0).some((e) => e.id === 'incline_db')) hits++;
ok(hits > 150 && hits < 295, `more: often, not always (${hits}/300)`);
setExercisePrefs({ incline_db: 'less' });
hits = 0; for (let i = 0; i < 200; i++) if (buildFullBodyOverload('full_gym', 'intermediate', [], 1, 0).some((e) => e.id === 'incline_db')) hits++;
ok(hits === 0, `less: behind the others (${hits})`);
setExercisePrefs({});

// kit: every preset, every curated lift a plan uses
const presets = { hotel: ['dumbbells', 'bench'], none: [], bands: ['resistance_bands'], kb: ['kettlebell'] };
for (const [name, owned] of Object.entries(presets)) {
  const kit = new Set(owned);
  for (const lv of ['beginner', 'advanced']) {
    const q = fitSession(plan, { owned, level: lv });
    ok(q.list.length >= 3, `${name} ${lv}: enough left (${q.list.length})`);
    ok(q.list.every((e) => exerciseAvailable(EXERCISES[e.id], kit)), `${name}: all doable`);
    ok(q.list.length + q.dropped.length === plan.length, `${name}: everything accounted for`);
    ok(new Set(q.list.map((e) => e.id)).size === q.list.length, `${name}: nothing twice`);
  }
}
const full = Object.keys(EXERCISES).filter((id) => !/^(fx_|wg_|wgr_|ff_)/.test(id)).slice(0, 150);
for (const id of full) { const a = altFor(id); ok(!a || a.id !== id, `alt for ${id}`); }
ok(altFor('plank') === null || /plank|hold/i.test(altFor('plank').name), `a hold is swapped for a hold: ${altFor('plank')?.name}`);
ok(/press/i.test(altFor('bench_bb', { owned: ['dumbbells', 'bench'] }).name), `bench without a bar: ${altFor('bench_bb', { owned: ['dumbbells', 'bench'] }).name}`);
ok(fitSession([{ id: 'gone', sets: '3' }, null].filter(Boolean)).list.length === 1, 'an unknown exercise is left alone');
ok(fitSession(null).list.length === 0, 'nothing');

// what else would do, for every exercise there is
const { altsFor } = await import('../src/engine/session-fit.js'), { isStretch } = await import('../src/data/exercises.js');
let none = 0;
for (const id of Object.keys(EXERCISES)) for (const owned of [undefined, ['dumbbells'], []]) {
  const l = altsFor(id, { owned }), ids = l.map((a) => a.id); if (!owned && !l.length) none++;
  ok(l.length <= 6 && new Set(ids).size === ids.length && !ids.includes(id), `alternatives for ${id}`);
  if (owned) ok(ids.every((x) => exerciseAvailable(EXERCISES[x], new Set(owned))), `${id} with ${owned}: doable`);
  if (isStretch({ id, ...EXERCISES[id] })) ok(ids.every((x) => isStretch({ id: x, ...EXERCISES[x] })), `${id}: a stretch for a stretch`);
}
ok(none <= 6, `few with nothing else: ${none}`);
ok(altsFor('bench_bb')[0].how === 'same' && altsFor('bench_bb').some((a) => !(EXERCISES[a.id].requires || []).length), 'bench: the same movement first, and one with no kit');
ok(!altsFor('bench_bb', { used: new Set([altsFor('bench_bb')[0].id]) }).some((a) => a.id === altsFor('bench_bb')[0].id), 'not one already in the session');
ok(altsFor('no_such').length === 0, 'an unknown one');

// one chosen for today
const pl = [{ id: 'bench_bb', name: 'B', sets: '4', reps: '6–8' }, { id: 'plank', name: 'P', sets: '3', reps: '45s' }, { id: 'row_bb', name: 'R', sets: '3', reps: '8' }], sw = (swap) => fitSession(pl, { swap });
ok(sw({ bench_bb: 'bench_db' }).list[0].id === 'bench_db' && sw({ bench_bb: 'bench_db' }).list[0].reps === '6–8' && sw({ bench_bb: 'bench_db' }).swapped[0].why === 'own', 'swapped, same reps');
ok(sw({ bench_bb: 'row_bb' }).list[0].id === 'bench_bb', 'not to one already there');
ok(!/s$/.test(sw({ plank: 'bench_db' }).list[1].reps), 'seconds do not become reps');
ok(sw({ bench_bb: 'gone' }).list[0].id === 'bench_bb' && sw({ toString: 'bench_db' }).list.length === 3, 'nonsense does nothing');

// warm-ups
const W = (w, o) => warmupSets(w, o).map((x) => `${x.w}x${x.r}`).join(' ');
ok(W(135) === '45x10 70x5 95x3', 'bar 135: ' + W(135));
ok(W(225) === '45x10 115x5 160x3 190x1', 'bar 225: ' + W(225));
ok(W(45) === '' && W(55) === '' && W(0) === '' && W(null) === '', 'too light to need one');
ok(W(50, { impl: 'dumbbell' }) === '25x10 40x5', 'dumbbells: ' + W(50, { impl: 'dumbbell' }));
ok(W(200, { short: true }) === '120x5', 'short: ' + W(200, { short: true }));
ok(warmupSets(220.462, { kg: true }).every((x) => Math.abs((x.w / 2.20462) % 2.5) < 0.02 || Math.abs((x.w / 2.20462) % 2.5 - 2.5) < 0.02), 'kilos land on plates');
for (let w = 20; w < 600; w += 5) for (const impl of ['barbell', 'dumbbell', 'cable', 'machine']) { const l = warmupSets(w, { impl }); ok(l.every((x, i) => x.w < w && (!i || x.w > l[i - 1].w)), `${impl} ${w}: rising, below the work weight`); }
ok(!warmupSets(100, { impl: 'band' }).length, 'bands have none');

// what a free station can do
const all = Object.keys(EXERCISES), on = (re) => all.filter((id) => re.test(EXERCISES[id].name)), nm = (id) => EXERCISES[id].name;
r = hereFor(['bench_bb', 'squat_bb', 'lat_raise'], on(/smith/i)); ok(r.length === 2 && /Bench Press/.test(nm(r[0].to)) && /Smith Machine Squat/.test(nm(r[1].to)), `smith: ${r.map((x) => nm(x.to))}`);
r = hereFor(['bench_bb', 'row_bb'], ['bench_bb']); ok(r.length === 1 && r[0].how === 'it' && r[0].to === 'bench_bb', 'the exercise itself');
r = hereFor(['bench_bb', 'bench_db'], on(/cable/i)); ok(r.length === 2 && r[0].to !== r[1].to, 'nothing twice');
ok(!hereFor(['bench_bb'], on(/throw|slam|jump/i)).length, 'a throw is not a press'); ok(!hereFor([], all).length && !hereFor(['bench_bb', 'nope', '__proto__'], []).length, 'nothing');
setExercisePrefs({ [hereFor(['bench_bb'], on(/smith/i))[0].to]: 'never' }); hereAgain(); ok(!/^Smith Machine Bench Press$/.test(nm(hereFor(['bench_bb'], on(/smith/i))[0].to)), 'never means never here too'); setExercisePrefs({}); hereAgain();
for (const [t, s] of [['90s', 90], ['2.5 min', 150], ['3–4 min', 180], ['45s', 45], ['60 sec', 60], ['0s', 0], ['99 min', 0], ['min', 0], ['', 0], [null, 0], ['x', 0]]) ok(plannedRest({ rest: t }) === s, `rest ${t}: ${plannedRest({ rest: t })}`);
{ const l = ['bench_bb', 'row_bb', 'squat_bb'].map((id) => ({ id, sets: 4, reps: '5', rest: '3 min' })), a = estMinutes(l); setRestRule(() => 60); const b = estMinutes(l); setRestRule((id) => (id === 'bench_bb' ? 60 : 0)); const c = estMinutes(l); setRestRule(() => 0); ok(b < c && c < a && estMinutes(l) === a, `the rest they chose: ${b} ${c} ${a}`); }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
