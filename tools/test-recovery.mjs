// node tools/test-recovery.mjs — muscle recovery maths.
import { recovery, loads, freshSplit, readyText, lastText, statusOf } from '../src/engine/recovery.js';
import { EXERCISES } from '../src/data/exercises.js';
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const NOW = new Date(2026, 5, 17, 18, 0, 0).getTime(), H = 36e5;
const S = (hAgo, ...ex) => ({ date: new Date(NOW - hAgo * H).toISOString(), exercises: ex.map(([exId, k, o = {}]) => ({ exId, sets: Array.from({ length: k }, () => ({ completed: true, weight: 100, reps: 8, ...o })) })) });
const R = (sessions, cardioLog = [], now = NOW) => Object.fromEntries(recovery({ sessions, cardioLog, exercises: EXERCISES }, now).map((r) => [r.id, r]));

let r = R([]);
ok(Object.values(r).length === 16 && Object.values(r).every((x) => x.pct === 100 && x.last === null && x.status === 'fresh'), 'nothing logged: all fresh');
ok(lastText(r.chest, NOW) === 'Not trained yet' && readyText(r.chest, NOW) === 'Fresh', 'empty text');

// falls after work, climbs with time, and is back in the expected window
const curve = [0, 6, 12, 24, 36, 48, 60, 72, 96].map((h) => R([S(h, ['bench_bb', 5], ['squat_bb', 5])]));
ok(EXERCISES.bench_bb && EXERCISES.squat_bb, 'ids exist');
for (let i = 1; i < curve.length; i++) for (const id of ['chest', 'quads', 'triceps']) ok(curve[i][id].pct >= curve[i - 1][id].pct, `${id} never falls while resting (${i})`);
ok(curve[0].chest.pct < 40, `5 hard sets leaves chest tired: ${curve[0].chest.pct}`);
ok(curve[3].chest.status !== 'fresh', `chest not fresh next day: ${curve[3].chest.pct}`);
ok(curve[7].quads.pct === 100 && curve[7].chest.pct === 100, 'three days: back');
ok(curve[0].quads.pct <= curve[0].glutes.pct, 'primary more tired than helper');
ok(curve[3].quads.pct < curve[3].triceps.pct, 'big muscle slower than a small helper');
ok(curve[0].biceps.pct === 100, 'untouched stays fresh');

// dose
const d = [1, 3, 6, 12, 30].map((k) => R([S(1, ['bench_bb', k])]).chest.pct);
for (let i = 1; i < d.length; i++) ok(d[i] <= d[i - 1], `more sets, more tired ${d}`);
ok(d[0] > 65 && d[4] >= 0, `one set is light, thirty is not negative: ${d}`);
ok(R([S(12, ['bench_bb', 4, { rir: 0 }])]).chest.pct < R([S(12, ['bench_bb', 4, { rir: 4 }])]).chest.pct, 'failure costs more than easy');
ok(R([S(12, ['bench_bb', 4]), S(36, ['bench_bb', 4])]).chest.pct < R([S(12, ['bench_bb', 4])]).chest.pct, 'sessions stack');

// what must not count
ok(R([S(1, ['bench_bb', 4, { warmup: true }])]).chest.pct === 100, 'warm-ups');
ok(R([S(1, ['bench_bb', 4, { completed: false }])]).chest.pct === 100, 'unfinished sets');
ok(R([S(1, ['wg_standing_hamstring_stretch', 4], ['fx_Hamstring_Stretch', 4])]).hamstrings.pct === 100, 'stretches');
ok(R([S(-5, ['bench_bb', 4])]).chest.pct === 100, 'a session in the future');
ok(R([S(1, ['pushup', 4, { weight: 0 }])]).chest.pct < 70, 'bodyweight work does');
ok(R([S(1, ['plank', 3, { weight: 0, reps: null, seconds: 60, timed: true }])]).core.pct < 70, 'holds do');

// runs and rides
const cd = (o, h = 3) => ({ date: new Date(NOW - h * H).toISOString(), ...o });
ok(R([], [cd({ activity: 'run', type: 'easy', durationMinutes: 45 })]).calves.pct < 60, 'a run tires the calves');
ok(R([], [cd({ activity: 'run', durationMinutes: 45 })]).chest.pct === 100, '…not the chest');
ok(R([], [cd({ activity: 'walk', type: 'walk', durationMinutes: 90 })]).calves.pct === 100, 'a walk does not');
ok(R([], [cd({ type: 'bike', timeSec: 3600 })]).quads.pct < 60, 'ride from timeSec');
ok(R([], [cd({ activity: 'run', durationMinutes: 45 })]).calves.last === null, 'a run is not "trained"');
ok(R([], [{ date: '2026-06-17', activity: 'run', durationMinutes: 45 }]).calves.pct < 70, 'date-only entry');

// hostile or broken logs
for (const s of [null, undefined, [null], [{}], [{ date: 'x', exercises: null }], [{ date: new Date(NOW).toISOString(), exercises: [null, { exId: '__proto__', sets: [null] }, { exId: 'bench_bb', sets: null }] }]])
  ok(Object.values(R(s, s)).every((x) => x.pct === 100), `broken log ${JSON.stringify(s)}`);
ok(loads({ sessions: [S(1, ['bench_bb', 3])], exercises: EXERCISES })[0].load.chest === 3, 'loads: primary counts whole');

// readiness text
r = R([S(2, ['squat_bb', 6])]);
ok(r.quads.readyAt > NOW && /^Ready in \d days$|^Ready tomorrow$/.test(readyText(r.quads, NOW)), readyText(r.quads, NOW));
ok(recovery({ sessions: [S(2, ['squat_bb', 6])], exercises: EXERCISES }, r.quads.readyAt).find((x) => x.id === 'quads').pct >= 90, 'and it is, by then');
ok(lastText(r.quads, NOW) === 'Trained today' && lastText(R([S(24, ['squat_bb', 3])]).quads, NOW) === 'Trained yesterday', 'last text');
ok(statusOf(90) === 'fresh' && statusOf(89) === 'nearly' && statusOf(59) === 'tired', 'bands');

// what to train next
const next = (...s) => freshSplit(recovery({ sessions: s, exercises: EXERCISES }, NOW), NOW);
ok(['push', 'pull', 'legs'].includes(next().id), 'cold start gives a main split');
ok(next(S(20, ['bench_bb', 4], ['ohp_bb', 4])).id !== 'push', 'not push the day after push');
ok(next(S(20, ['bench_bb', 5], ['ohp_bb', 4]), S(44, ['squat_bb', 5], ['rdl_bb', 4])).id === 'pull', 'pull after push and legs');
const all = [S(4, ['bench_bb', 6], ['ohp_bb', 6], ['squat_bb', 6], ['rdl_bb', 6], ['pullup', 6], ['curl_bb', 6], ['plank', 6], ['wg_russian_twist', 6], ['fx_Russian_Twist', 6])];
const t = next(...all);
ok(t === null || !['push', 'pull', 'legs'].includes(t.id), 'nothing big offered straight after everything');
// Sports from the Activity log.
const A = (a, now = NOW) => Object.fromEntries(recovery({ activityLog: a, exercises: EXERCISES }, now).map((r) => [r.id, r])), day = '2026-06-17';
for (const e of [{ type: 'Custom', notes: 'Hand cycling · windy' }, { type: 'Custom', notes: 'Wheelchair push' }]) { const x = A([{ ...e, date: day, durationMin: 60 }]); ok(x.shoulders.pct < 90 && x.quads.pct === 100, `${e.notes} is for the arms`); }
r = A([{ type: 'Soccer', date: day, durationMin: 90, intensity: 'High' }]);
ok(['quads', 'hamstrings', 'calves', 'glutes', 'adductors'].every((g) => r[g].pct < 90) && r.chest.pct === 100, 'soccer tires the legs only');
ok(A([{ type: 'Soccer', date: day, durationMin: 90, intensity: 'Low' }]).quads.pct > r.quads.pct && A([{ type: 'Soccer', date: day, durationMin: 20, intensity: 'High' }]).quads.pct > r.quads.pct, 'easier or shorter tires less');
ok(A([{ type: 'Soccer', date: day, durationMin: 90 }], new Date(2026, 5, 17, 9).getTime()).quads.pct < 95, 'a morning match counts the same morning');
ok(A([{ type: 'Soccer', date: '2026-06-10', durationMin: 90, intensity: 'Max' }]).quads.pct === 100, 'last week is over'); ok(A([{ type: 'Walking', date: day, durationMin: 90 }, { type: 'Yoga', date: day, durationMin: 90 }]).quads.pct === 100, 'walking and yoga do not');
ok(A([{ type: 'Custom', notes: 'Rugby training', date: day, durationMin: 80 }]).quads.pct < 95 && A([{ type: 'Boxing', date: day, durationMin: 60 }]).shoulders.pct < 95, 'by its own name, and boxing is shoulders');
ok(A([null, {}, { type: 'Soccer' }, { type: 'Soccer', date: 'x', durationMin: 9 }, { type: 'Soccer', date: day, durationMin: 1e9, intensity: 'constructor' }]).quads.pct >= 0, 'broken entries');
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
