/* Run: node tools/test-gamify-week.mjs */
import assert from 'node:assert/strict';
import { buildWeekRecap, buildWorkoutHeatmap, summary } from '../src/engine/gamify.js';
import { localDateStr, state } from '../src/store.js';
const day = (values = {}) => ({
  strength: 0, cardio: 0, hiit: 0, activity: 0, mobility: 0, assess: 0, aft: 0,
  moveMin: 0, prs: 0, checkin: false, sleep: false, foodDay: false, metrics: 0, fast: false, ...values,
});
const days = new Map([
  ['2026-12-01', day({ strength: 1 })],
  ['2026-12-06', day({ strength: 1 })],
  ['2026-12-07', day({ strength: 2, prs: 2 })],
  ['2026-12-08', day({ mobility: 1 })],
  ['2026-12-09', day({ activity: 1, moveMin: 19 })],
  ['2026-12-10', day({ sleep: true })],
  ['2026-12-11', day({ strength: 1, prs: 7 })],
]);
const result = buildWeekRecap(days, '2026-12-10', 1);
assert.deepEqual(result.slots.map(d => d.kind), ['training','mobility','movement','checkin','upcoming','upcoming','upcoming']);
assert.equal(result.training, 1, 'two workouts on one day count once');
assert.equal(result.logged, 3);
assert.equal(result.prs, 2, 'future workouts cannot count now');
assert.equal(result.lastWeekSoFar, 1, 'compare the same day of the week, not last Sunday');
assert.equal(result.met, true);
assert.equal(result.slots.filter(d => d.today).length, 1);
const todayDone = new Map(days);
todayDone.set('2026-12-10', day({ activity: 1, moveMin: 20 }));
assert.equal(buildWeekRecap(todayDone, '2026-12-10', 2).training, 2);
const acrossYear = buildWeekRecap(new Map(), '2027-01-01', 3);
assert.equal(acrossYear.slots[0].date,'2026-12-28');
assert.equal(acrossYear.slots[4].kind,'unlogged');
assert.equal(acrossYear.slots[6].date,'2027-01-03');
const now = new Date();
state.settings.weeklyGoal = 1;
state.workoutLog = [{ date: localDateStr(now), type:'strength', duration:40 }];
const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate()+1);
state.workoutLog.push({date:localDateStr(tomorrow),type:'strength',duration:20});
const all = summary();
assert.equal(all.weekRecap.training,1);
assert.equal(all.weekly.thisWeek,all.weekRecap.training);
assert.equal(all.weekly.goal,all.weekRecap.goal);
console.log('PASS: weekly recap matches log; double sessions, light/mobility/check-in, local week, and future dates handled.');

const heat = buildWorkoutHeatmap(todayDone, '2026-12-10');
const flat = heat.weeks.flat();
assert.equal(flat.length,84);
assert.equal(flat[0].date,'2026-09-21');
assert.equal(heat.workoutDays,3);
assert.equal(flat.find(c=>c.date==='2026-12-07').count,2);
assert.equal(flat.find(c=>c.date==='2026-12-08').count,0);
assert.equal(flat.find(c=>c.date==='2026-12-10').count,0,'general activity is not a workout session');
assert.deepEqual(flat.find(c=>c.date==='2026-12-11'),{date:'2026-12-11',count:0,today:false,future:true});
assert.equal(buildWorkoutHeatmap(new Map(), '2027-01-01').workoutDays,0);
assert.equal(all.workoutHeatmap.workoutDays,1);
console.log('PASS: 12 local calendar weeks; workouts versus other activity; double sessions; no future credit.');
