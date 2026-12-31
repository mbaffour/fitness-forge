// Workouts out of Strong, Hevy, FitNotes and Fitbod.  node tools/test-csv-workouts.mjs
// No export file of anyone's was at hand: the columns are the ones published
// for each app, in every spelling found.
import { parseCSV, readDate, readMinutes, readWorkouts, matchName, ownFrom, newLifts, routinesFrom, assisted } from '../src/engine/csv-workouts.js';
import { EXERCISES } from '../src/data/exercises.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  FAIL', m); } }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} not ${JSON.stringify(b)}`);
const at = (...a) => new Date(...a).getTime();

// ── the file itself
eq(parseCSV('\ufeffa,b\r\n"x, ""y""","1\n2"\r\n\r\n'), [['a', 'b'], ['x, "y"', '1\n2']], 'quotes, commas, line ends');
eq(parseCSV('a;b\n1,5;2'), [['a', 'b'], ['1,5', '2']], 'semicolons');
// ── dates
for (const [v, t] of [['2024-10-22 17:34:05', at(2024, 9, 22, 17, 34, 5)], ['2024-10-22', at(2024, 9, 22, 12)], ['28 Mar 2025, 17:34', at(2025, 2, 28, 17, 34)], ['8 Mar 2025, 07:04', at(2025, 2, 8, 7, 4)], ['Mar 28, 2025, 5:34 PM', at(2025, 2, 28, 17, 34)], ['28 Mar 2025 12:05 AM', at(2025, 2, 28, 0, 5)], ['2021-12-27 10:02:51 +0000', at(2021, 11, 27, 10, 2, 51)], ['28/3/2025', at(2025, 2, 28, 12)], ['28.3.2025 18:00', at(2025, 2, 28, 18)], ['28 thg 3 2025, 17:34', at(2025, 2, 28, 17, 34)]]) eq(readDate(v), t, v);
eq(readDate('3/28/2025', true), at(2025, 2, 28, 12), 'month first');
for (const v of ['', 'x', '31 Feb 2025', '2025-13-01', '1 Foo 2025', '99', null]) ok(Number.isNaN(readDate(v)), `no date: ${v}`);
for (const lang of ['en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'pl', 'sv', 'da', 'tr', 'ru']) for (let m = 0; m < 12; m++) for (const month of ['short', 'long']) {
  const w = new Intl.DateTimeFormat(lang, { day: 'numeric', month, year: 'numeric' }).format(new Date(2025, m, 9)); eq(readDate(`${w}, 18:20`), at(2025, m, 9, 18, 20), `${lang} ${w}`);
}
eq(['1h 5m', '45m', '1h', '1:05:00', '1:05', '3900', '30s', '9h', '', 'x'].map(readMinutes), [65, 45, 60, 65, 65, 65, 1, 0, 0, 0], 'how long it took');

// ── Strong, the older kind
const H = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n';
let r = readWorkouts(`${H}2024-01-05 18:10:00,"Push, heavy",1h 5m,Bench Press (Barbell),W,40,10,0,0,,Felt good,
2024-01-05 18:10:00,"Push, heavy",1h 5m,Bench Press (Barbell),1,82.5,5,0,0,Pause on the chest,Felt good,8
2024-01-05 18:10:00,"Push, heavy",1h 5m,Bench Press (Barbell),Rest Timer,0,0,0,120,,,
2024-01-05 18:10:00,"Push, heavy",1h 5m,Bench Press (Barbell),D,60,12,0,0,,,
2024-01-05 18:10:00,"Push, heavy",1h 5m,Bench Press (Barbell),F,60,7,0,0,,,
2024-01-05 18:10:00,"Push, heavy",1h 5m,Plank,1,0,0,0,75,,,
2024-01-05 18:10:00,"Push, heavy",1h 5m,Running,1,0,0,5,1650,,,
2024-01-05 18:10:00,"Push, heavy",1h 5m,Squat (Barbell),1,0,0,0,0,,,
bad,"Push",1h,Bench Press (Barbell),1,80,5,0,0,,,
`);
eq([r.format, r.unit, r.sessions.length, r.skipped, r.runs.length], ['Strong', null, 1, 2, 1], 'Strong');
let s = r.sessions[0]; eq([s.start, s.label, s.min, s.notes, s.rows.length], [at(2024, 0, 5, 18, 10), 'Push, heavy', 65, 'Felt good', 5], 'the workout');
eq(s.rows.map((x) => [x.w, x.reps, x.sec, x.warm, x.drop, x.rir]), [[40, 10, 0, true, false, null], [82.5, 5, 0, false, false, 2], [60, 12, 0, false, true, null], [60, 7, 0, false, false, 0], [0, 0, 75, false, false, null]], 'its sets');
eq(s.rows[1].note, 'Pause on the chest', 'a note'); eq([r.runs[0].type, r.runs[0].sec, r.runs[0].dist, r.runs[0].distM], ['run', 1650, 5, null], 'a run in it');
// the newer kind
r = readWorkouts('"Workout #";"Date";"Workout Name";"Duration (sec)";"Exercise Name";"Set Order";"Weight (kg)";"Reps";"RPE";"Distance (meters)";"Seconds";"Notes";"Workout Notes"\n"12";"2025-03-01 09:00:00";"Legs";"3600";"Squat (Barbell)";"1";"102,5";"5";"7,5";"";"";"";""\n"13";"2025-03-01 18:00:00";"Legs";"99999";"Squat (Barbell)";"1";"60";"5";"";"";"";"";""\n');
eq([r.unit, r.sessions.map((x) => [x.min, x.rows[0].w, x.rows[0].rir])], ['kg', [[0, 60, null], [60, 102.5, 3]]], 'Strong, newer: two a day, decimal comma, a clock left running');
// ── Hevy
const V = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"\n';
r = readWorkouts(`${V}"Pull","22 Oct 2024, 17:34","22 Oct 2024, 18:40","","Lat Pulldown (Cable)","","slow","0","warmup","60","12","","",""
"Pull","22 Oct 2024, 17:34","22 Oct 2024, 18:40","","Lat Pulldown (Cable)","","slow","1","normal","120","10","","","9.5"
"Pull","22 Oct 2024, 17:34","22 Oct 2024, 18:40","","Lat Pulldown (Cable)","","slow","2","dropset","90","8","","",""
"Pull","22 Oct 2024, 17:34","22 Oct 2024, 18:40","","Lat Pulldown (Cable)","","slow","3","drop_set","70","8","","",""
"Pull","22 Oct 2024, 17:34","22 Oct 2024, 18:40","","Lat Pulldown (Cable)","","slow","4","failure","70","6","","",""
"Pull","22 Oct 2024, 17:34","22 Oct 2024, 18:40","","Treadmill","","","0","normal","","","2","1200",""
`);
s = r.sessions[0]; eq([r.format, r.unit, s.min, s.rows.map((x) => [x.warm, x.drop, x.rir])], ['Hevy', 'lbs', 66, [[true, false, null], [false, false, 1], [false, true, null], [false, true, null], [false, false, 0]]], 'Hevy');
eq(s.rows.map((x) => x.note), ['slow', '', '', '', ''], 'one note for the exercise, once'); eq(Math.round(r.runs[0].distM), 3219, 'miles');
// ── FitNotes and Fitbod
r = readWorkouts('Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment\n2023-05-01,Flat Barbell Bench Press,Chest,100,kgs,5,,,,ok\n2023-05-01,Plank,Abs,,,,,,0:01:30,\n2023-05-03,Deadlift,Back,140,kgs,3,,,,\n');
eq([r.format, r.unit, r.sessions.length, r.sessions[1].rows.map((x) => [x.w, x.reps, x.sec])], ['FitNotes', 'kg', 2, [[100, 5, 0], [0, 0, 90]]], 'FitNotes');
r = readWorkouts('Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier\n2021-12-27 10:02:51 +0000,Dumbbell Row, 10, 20.0,0.0,0.0,0.0,0.0,true,,1.0\n2021-12-27 10:06:51 +0000,Dumbbell Row,10,30.0,0.0,0.0,0.0,0.0,false,,1.0\n');
eq([r.format, r.unit, r.sessions.length, r.sessions[0].rows.map((x) => x.warm)], ['Fitbod', 'kg', 1, [true, false]], 'Fitbod: a set has its own time, the day is the workout');
// which way round a date is
const F = (d) => `Date,Exercise,Weight (kg),Reps\n${d.map((x) => `${x},Squat,100,5`).join('\n')}`;
eq(new Date(readWorkouts(F(['3/4/2025', '3/28/2025'])).sessions[1].start).getMonth(), 2, 'settled by another line'); eq(new Date(readWorkouts(F(['3/4/2025'])).sessions[0].start).getMonth(), 3, 'day first'); eq(new Date(readWorkouts(F(['3/4/2025']), { us: true }).sessions[0].start).getMonth(), 2, 'or month first');
// ── not ours, or hostile
for (const t of ['', 'a', 'a,b\n1,2', 'Activity ID,Activity Date\n1,2', null, '\u0000\u0000', '"""""']) eq(readWorkouts(t).format, 'unknown', `not a workout file: ${t}`);
r = readWorkouts(`${H}2024-01-05 18:10:00,A,1h,X,1,1e308,5,0,0,,,\n2024-01-05 18:10:00,A,1h,X,1,-50,5,0,0,,,\n2024-01-05 18:10:00,A,1h,X,1,50,1e9,0,0,,,\n2024-01-05 18:10:00,A,1h,X,1,NaN,NaN,0,0,,,\n2024-01-05 18:10:00,A,1h,__proto__,1,50,5,0,0,,,\n`);
eq([r.skipped, r.sessions[0].rows.length], [3, 2], 'numbers nobody lifted'); ok(({}).sets === undefined, 'no one else is touched');

// ── names
const is = (name, id) => { const m = matchName(name, EXERCISES); eq(m.id, id, name); };
for (const [a, id] of Object.entries({ 'Bench Press (Barbell)': 'bench_bb', 'Bench Press (Dumbbell)': 'bench_db', 'bench press barbell': 'bench_bb', 'Squat (Barbell)': 'squat_bb', 'Deadlift (Barbell)': 'deadlift', 'Romanian Deadlift (Barbell)': 'rdl_bb', 'Romanian Deadlift (Dumbbell)': 'rdl_db', 'Overhead Press (Barbell)': 'ohp_bb', 'Pull Up': 'pullup', 'Pull Up (Weighted)': 'pullup', 'Incline Bench Press (Dumbbell)': 'incline_db', 'Lateral Raise (Dumbbell)': 'lat_raise', 'Lat Pulldown (Cable)': 'lat_pull', 'Leg Press (Machine)': 'legpress', 'Triceps Pushdown': 'tri_push', 'Goblet Squat (Kettlebell)': 'kb_goblet', "Farmer's Walk": 'farmer', 'Hip Thrust (Barbell)': 'hipthrust_bb' })) is(a, id);
for (const a of ['Pull Up (Assisted)', 'Thruster (Barbell)', 'My gym’s odd machine', 'Zzz', '']) is(a, null);
// The kit in brackets is never swapped for other kit without a question.
for (const base of ['Bench Press', 'Bicep Curl', 'Shoulder Press', 'Lunge', 'Row', 'Squat', 'Deadlift', 'Hip Thrust', 'Shrug', 'Calf Raise', 'Triceps Extension', 'Chest Fly', 'Pullover']) for (const [kit, no] of [['Barbell', /dumbbell|\bDB\b|kettlebell|machine|cable/i], ['Dumbbell', /barbell|kettlebell|machine|cable/i], ['Smith Machine', /^(?!.*smith)/i], ['Kettlebell', /^(?!.*(kettlebell|kb))/i]]) { const m = matchName(`${base} (${kit})`, EXERCISES); ok(!m.id || !no.test(EXERCISES[m.id].name), `${base} (${kit}) became ${EXERCISES[m.id]?.name}`); }
const src = (await import('node:fs')).readFileSync(new URL('../src/engine/csv-workouts.js', import.meta.url), 'utf8'), SAME = src.slice(src.indexOf('const SAME'), src.indexOf('const flat'));
for (const [, id] of SAME.matchAll(/["']: '(\w+)'/g)) ok(Object.hasOwn(EXERCISES, id), `${id} exists`);
ok(assisted('Pull Up (Assisted)') && !assisted('Pull Up'), 'help');
let o = ownFrom({ name: 'Thruster (Barbell)', sets: 4 }); eq([o.requires, o.groups[0], o.timed], [['barbell'], 'quads', false], 'one of their own');
o = ownFrom({ name: 'Zzz', sets: 4, held: 4 }); eq([o.requires, o.groups, o.timed, o.muscle], [[], [], true, 'Other'], 'nothing known about it'); eq(ownFrom({ name: 'Zzz', loaded: true }).requires, ['machine'], 'done with weight');

// ── what is here already
const w = (start, label, ids) => ({ start, label, exercises: ids.map((exId) => ({ exId, sets: [] })) }), T = at(2025, 0, 6, 18);
const S = (t, more) => ({ date: new Date(t).toISOString(), exercises: [{ exId: 'bench_bb' }, { exId: 'ohp_bb' }], ...more });
const c = (l) => { const x = newLifts([w(T, 'Push', ['bench_bb', 'ohp_bb', 'tri_push'])], l); return [x.fresh.length, x.old.length, x.here]; };
eq(c([]), [1, 0, 0], 'new'); eq(c([S(T, { imported: true, from: 'Strong', workoutLabel: 'Push' })]), [0, 0, 1], 'brought in before'); eq(c([S(T + 36e5, { workoutLabel: 'Upper' })]), [0, 0, 1], 'logged here too'); eq(c([S(T - 9 * 36e5, {})]), [1, 0, 0], 'another workout that day');
eq(c([S(at(2025, 0, 6, 12), { imported: true, workoutLabel: 'Push' })]), [1, 1, 0], 'brought in by an earlier version'); eq(c([null, {}, { date: 'x' }]), [1, 0, 0], 'damaged list');
// ── what they keep doing
const day = (i, label, rows) => ({ start: T + i * 864e5, label, rows: rows.map(([name, reps, o]) => ({ name, reps, sec: 0, w: 50, ...o })) }), list = [];
for (let k = 0; k < 8; k++) list.push(day(k * 7, 'Push', [['b', 10, { warm: true }], ['b', 6 + (k % 3)], ['b', 6], ['p', 0, { sec: 58 }]]), day(k * 7 + 2, 'Pull', [['r', 8], ['r', 8]]), day(k * 7 + 3, 'Evening Workout', [['r', 8]]));
list.push(day(1, 'Once', [['r', 8]])); list.sort((a, b) => b.start - a.start);
eq(routinesFrom(list, { b: 'bench_bb', r: 'row_bb', p: 'plank' }, { now: T + 60 * 864e5 }), [{ label: 'Push', exercises: [{ id: 'bench_bb', sets: 2, reps: '6–7' }, { id: 'plank', sets: 1, reps: '60s' }] }, { label: 'Pull', exercises: [{ id: 'row_bb', sets: 2, reps: '8' }] }], 'a plan out of a habit');
eq(routinesFrom(list, { b: 'bench_bb' }, { now: T + 400 * 864e5 }), [], 'not one from long ago'); eq(routinesFrom([], {}), [], 'nothing');
{ // done in turn, as Hevy writes it
  const row = (d, ex, ss) => `Pull,"${d} Aug 2025, 17:34","${d} Aug 2025, 18:10",,${ex},${ss},,0,normal,20,8,,,`, h = 'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe\n' + [4, 11, 18].flatMap((d) => [row(d, 'A', 0), row(d, 'B', 0), row(d, 'C', ''), row(d, 'D', 1)]).join('\n'), x = readWorkouts(h);
  eq(x.sessions[0].rows.map((y) => y.turn || ''), ['0', '0', '', '1'], 'which go together'); eq(routinesFrom(x.sessions, { A: 'curl_db', B: 'row_db', C: 'bench_bb', D: 'plank' }, { now: x.sessions[0].start + 864e5 })[0]?.exercises.map((e) => e.pair || 0), [1, 1, 0, 0], 'in the plan too, one alone is in none');
}
// ── ten years of it, quickly
const big = H + Array.from({ length: 60000 }, (_, i) => `${new Date(T - Math.floor(i / 24) * 864e5).toISOString().slice(0, 10)} 18:00:00,Day ${i % 3},1h,Exercise ${i % 60},1,50,8,0,0,,,`).join('\n'), t0 = Date.now(); r = readWorkouts(big); ok(r.sessions.length >= 2500 && Date.now() - t0 < 4000, `60,000 sets in ${Date.now() - t0} ms`);
console.log(`${n - bad}/${n} checks passed`); process.exit(bad ? 1 : 0);
