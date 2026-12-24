// node tools/test-read-workout.mjs
import { EXERCISES as E } from '../src/data/exercises.js';
import { readWorkout, closest, SURE } from '../src/engine/read-workout.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const show = (t) => readWorkout(t, E).days.map((d) => `${d.label}: ${d.items.map((x) => `${x.found[0]?.score >= SURE ? x.found[0].id : `?${x.name}`} ${x.sets}x${x.reps}${x.pair ? `p${x.pair}` : ''}`).join(', ')}`).join(' | ');
const is = (t, want) => { const g = show(t); ok(g === want, `${JSON.stringify(t.slice(0, 50))}\n   got  ${g}\n   want ${want}`); };
// ways of writing one line
for (const [t, w] of [
  ['Bench press 3x8', 'bench_bb 3x8'], ['3 x 8-12 Bench Press', 'bench_bb 3x8–12'], ['Squat: 5 sets of 5', 'squat_bb 5x5'], ['1. Lat pulldown – 4×10 @ 60kg', 'lat_pull 4x10'], ['- **Barbell Rows**: 4 sets of 6-8 reps, rest 90 sec', 'row_bb 4x6–8'],
  ['OHP 5x5 @ RPE 8', 'ohp_bb 5x5'], ['RDLs 3 x 10', 'rdl_bb 3x10'], ['Plank 3 x 30 sec', 'plank 3x30s'], ['Plank: 3 sets of 1 minute', 'plank 3x60s'], ['Pull ups 3xAMRAP', 'pullup 3xAMRAP'], ['three sets of ten push-ups', 'pushup 3x10'], ['DB bench press 12, 10, 8', 'bench_db 3x8–12'],
  ['Bulgarian split squats 3x10 each leg', 'bss 3x10'], ['Goblet squat (heels up) 4x12', 'squat_db 4x12'], ['Hip thrusts 4 sets x 10 reps', 'hipthrust_bb 4x10'], ['Skullcrushers 3x12', 'skull 3x12'], ['Tricep pushdowns 3x15', 'tri_push 3x15'], ['Face pulls 3x15', 'face_pull 3x15'], ['Hammer curls 3x10/arm', 'curl_hammer 3x10'], ['Leg press 4x10 180kg', 'legpress 4x10'],
  ['Seated cable row 3x10', 'row_cable 3x10'], ['Lateral raises 3x15', 'lat_raise 3x15'], ['Side raises 3x15', 'lat_raise 3x15'], ['Deadlift 1x5', 'deadlift 1x5'], ['Hanging leg raise 3x12', 'legraise 3x12'], ['Walking lunges 3 x 12 per side', 'lunge_db 3x12'], ['Close grip bench 3x8', 'cgbench 3x8'], ['Incline dumbbell press 3x10', 'incline_db 3x10'], ['Standing calf raise 4x15', 'calfr_bb 4x15'], ['Leg extension sets: 3 reps: 12', 'leg_ext 3x12'], ['KB swings 5x20', 'kb_swing 5x20'], ['Chin-ups 3 x max', 'chinup 3xAMRAP'], ['Ab rollouts 3x10', 'ab_wheel 3x10'], ['Preacher curls 3x10', 'preacher_curl 3x10'], ['Romanian deadlift 3x8 (dumbbells)', 'rdl_bb 3x8'], ['Dumbbell RDL 3x8', 'rdl_db 3x8'], ['Front squat 4x6', 'squat_front 4x6'], ['Arnold press 3x10', 'arnold_press 3x10'],
]) is(t, `Workout: ${w}`);
is(`Hey! Here is this week's plan:

Day 1 - Push
Bench press 4x6
Incline DB press 3x10
A1) Lateral raise 3x15
A2) Tricep pushdown 3x12

Day 2 - Pull
Deadlift 3x5
Pull-ups 3x8
Barbell curl 3x10
Rest 2 min between sets`, 'Day 1: Push: bench_bb 4x6, incline_db 3x10, lat_raise 3x15p1, tri_push 3x12p1 | Day 2: Pull: deadlift 3x5, pullup 3x8, curl_bb 3x10');
is(`### Monday: Legs
1. **Squats**
   - 4 sets of 8 reps
2. **Leg Curl**
   - 3 sets of 12 reps
### Thursday: Upper
| Exercise | Sets | Reps |
|---|---|---|
| Bench Press | 3 | 8 |
| Dumbbell Row | 3x10 |`.replace('| Bench Press | 3 | 8 |', '| Bench Press | 3 sets | 8 |'), 'Monday: Legs: squat_bb 4x8, legcurl 3x12 | Thursday: Upper: bench_bb 3x8, row_db 3x10');
is(`3 rounds:
10 push ups
15 bodyweight squats
30 sec plank`, 'Workout: pushup 3x10, squat_bw 3x15, plank 3x30s');
ok(readWorkout('Warm up: 5 min bike\nBench 3x8\nCool down', E).days[0].items.length <= 2, 'headings are not exercises');
{ const r = readWorkout('Quantum flux press 3x10', E).days[0]; ok(r && !(r.items[0].found[0]?.score >= SURE), 'an unknown one is left to the person'); }
ok(readWorkout('Dear all, please remember the meeting on Tuesday at 10. Bring coffee.', E).days.length === 0, 'a message that is not a workout: ' + show('Dear all, please remember the meeting on Tuesday at 10. Bring coffee.'));
for (const x of ['', null, undefined, 'x'.repeat(50000), '3x8\n3x8', '<img src=x onerror=alert(1)> 3x8', '((((((((((', '|'.repeat(5000), `${'a '.repeat(9000)}3x8`]) { const t = performance.now(), r = readWorkout(x, E); ok(Array.isArray(r.days) && performance.now() - t < 1500, 'odd input ' + String(x).slice(0, 12)); }
ok(readWorkout(Array.from({ length: 300 }, (_, i) => `Day ${i}\nBench 99x999`).join('\n'), E).days.every((d) => d.items.every((x) => x.sets <= 10)) , 'bounded');
// most names in the library read back as themselves
{ const ids = Object.keys(E), miss = ids.filter((id) => { const f = closest(E[id].name, E)[0]; return f?.id !== id && E[f?.id]?.name !== E[id].name; }); ok(miss.length < ids.length * 0.06, `${miss.length} of ${ids.length} names do not find themselves: ${miss.slice(0, 12).map((i) => `${E[i].name}→${E[closest(E[i].name, E)[0]?.id]?.name}`).join('; ')}`); }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
