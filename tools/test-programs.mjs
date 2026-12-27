// The programs themselves, and the days one is followed on. node tools/test-programs.mjs
import { PROGRAMS, getProgram } from '../src/data/programs.js';
import { EXERCISES, isStretch } from '../src/data/exercises.js';
import { COACH_GOALS } from '../src/data/coach-goals.js';
import { prescribedSession, programProgress } from '../src/components/program-tools.js';
import { programSuggestion } from '../src/components/program-coach.js';
import { estMinutes } from '../src/engine/session-fit.js';
import { runDay, runDays, keyOf } from '../src/engine/week-plan.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗', m); } }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} not ${JSON.stringify(b)}`);

// ── every program, every week ──
ok(PROGRAMS.length >= 62 && new Set(PROGRAMS.map((p) => p.id)).size === PROGRAMS.length, 'ids');
const PROMISE = /visible (change|arm)|look (and feel )?sharp|flaring|injury-free|bulletproof|guarantee|\+\d+.{0,6}(lbs|inches|kg)/i;
for (const p of PROGRAMS) {
  eq(p.sessions.length, p.days, `${p.id} days`); ok(p.goal && p.blurb && p.progression, `${p.id} has its words`);
  const words = [p.name, p.blurb, p.goal, ...(p.milestones || [])].join(' '); ok(!PROMISE.test(words), `${p.id} promises: ${words}`);
  for (const m of p.milestones || []) { const w = /^Week (\d+) — \S/.exec(m); ok(w && +w[1] <= p.weeks, `${p.id}: ${m}`); }
  if (p.coach) ok(COACH_GOALS.some((g) => g.id === p.coach), `${p.id} coach`);
  for (let w = 1; w <= p.weeks; w++) p.sessions.forEach((_, i) => {
    const s = prescribedSession(p, i, w, { level: 'intermediate' }), ids = s.exercises.map((e) => e.id);
    ok(ids.length >= 2 && ids.length <= 8, `${p.id} w${w}d${i}: ${ids.length} exercises`); ok(ids.every((x) => EXERCISES[x]), `${p.id} w${w}d${i} known`);
    ok(new Set(ids).size === ids.length || p.id === 'first_pullup' && 0, `${p.id} w${w}d${i} twice: ${ids}`); ok(s.exercises.every((e) => e.sets > 0 && e.reps && !('from' in e) && !('to' in e)), `${p.id} w${w} clean`);
    const m = estMinutes(s.exercises); ok(m >= 5 && m <= 95, `${p.id} w${w}d${i}: ${m} min`);
  });
}
const has = (id, w, x) => getProgram(id).sessions.some((_, i) => prescribedSession(getProgram(id), i, w).exercises.some((e) => e.id === x));
// Nobody is asked on day one for what the program is there to reach.
for (const [id, x, w] of [['first_pullup', 'pullup', 4], ['first_pushup', 'pushup', 4], ['first_dip', 'dips', 3], ['pistol_squat', 'pistol_sq', 7], ['muscle_up_prog', 'muscle_up', 7]]) { ok(!has(id, 1, x) && !has(id, w - 1, x), `${id} starts below it`); ok(has(id, w, x) && has(id, getProgram(id).weeks, x), `${id} gets there`); }
const sets = (id, w, x) => getProgram(id).sessions.flatMap((_, i) => prescribedSession(getProgram(id), i, w).exercises).filter((e) => !x || e.id === x).reduce((a, e) => a + e.sets, 0);
ok(sets('meet_prep', 8) > sets('meet_prep', 9) && sets('meet_prep', 9) > sets('meet_prep', 12), 'a meet comes after less, not more'); ok(['squat_bb', 'bench_bb', 'deadlift'].every((x) => sets('meet_prep', 12, x) > 0 && sets('meet_prep', 12, x) <= 3), 'the last week is easy');
// Fixed low reps go up in weight each time; the rest goes up in reps first.
const hist = (id, reps) => [{ date: new Date(Date.now() - 2 * 864e5).toISOString(), exercises: [{ exId: id, sets: reps.map((r) => ({ completed: true, weight: 100, reps: r, rir: 2 })) }] }], go = (id, t, reps, k) => programSuggestion(id, t, hist(id, reps), { level: 'intermediate', weight: 180 }, { programProgression: 'lifts', targetSets: k }).weight;
ok(go('squat_bb', '5', [5, 5, 5, 5, 5], 5) > 100, 'five fives: heavier'); eq(go('squat_bb', '5', [5, 5, 5], 5), 100, 'three of them: the same'); eq(go('row_bb', '8-10', [8, 8, 8], 3), 100, 'eights of 8–10: the same'); ok(go('row_bb', '8-10', [10, 10, 10], 3) > 100, 'tens: heavier');
eq(programProgress({ done: ['w1d0', 'w9d9', 'w1d0'] }, getProgram('first_dip')).done, 1, 'only real sessions count');

// ── its days ──
const D = 864e5, at = (d, h = 12) => new Date(2026, 11, d, h).getTime(), k = (d) => keyOf(at(d));   // Mon 21, Thu 24, Sun 27 December
const run = (now, done, since = at(1), on = [0, 2, 4]) => runDay({ on, done: done.map(k), since, now: at(now) });
eq(run(21, []), { due: true, late: false, next: k(21), days: [k(21), k(23), k(25)] }, 'Monday, nothing done');
eq(run(21, [21]), { due: false, late: false, next: k(23), days: [k(23), k(25)] }, 'Monday, done');
eq(run(22, [21]), { due: false, late: false, next: k(23), days: [k(23), k(25)] }, 'Tuesday is off');
eq(run(22, []).late, true, 'Tuesday, Monday missed: still to do'); eq(run(22, []).due, false, 'but not pushed');
ok(run(23, []).due && !run(23, []).late, 'Wednesday after a missed Monday: a session is due'); eq(run(25, [21, 22]), { due: true, late: false, next: k(25), days: [k(25)] }, 'one done early: Friday still has one'); 
eq(run(23, [21, 22]), { due: false, late: false, next: k(25), days: [k(25)] }, 'Wednesday’s was done on Tuesday'); eq(run(26, [21, 22, 23]), { due: false, late: false, next: k(28), days: [] }, 'all done: next week');
eq(run(27, [21]).late, true, 'Sunday, two behind'); eq(run(27, [21]).next, k(28), 'and Monday is next'); eq(run(28, []).late, false, 'a new week owes nothing'); ok(run(28, []).due, 'and starts with one');
eq(run(24, [], at(24)), { due: true, late: false, next: k(24), days: [k(24)] }, 'started on a Thursday: the first one is there'); eq(run(27, [], at(27)).due, true, 'and on a Sunday'); eq(run(21, [], at(21)), { due: true, late: false, next: k(21), days: [k(21), k(23), k(25)] }, 'and on a Monday'); eq(run(24, [], at(23)), { due: false, late: true, next: k(25), days: [k(25)] }, 'the day after, from Wednesday: still to do'); eq(run(24, [24], at(24)).next, k(28), 'done on the day it began, in place of Friday’s');
for (let d = 1; d < 29; d++) for (let m = 0; m < 128; m++) { const on = [0, 1, 2, 3, 4, 5, 6].filter((i) => m & (1 << i)); if (!on.length) continue; for (const done of [[], [d], [d - 1], [d - 1, d - 2], [d - 3, d]]) { const r = run(d, done.filter((x) => x > 0), at(1), on); ok(!(r.due && r.late) && r.next >= k(d) && (!r.due || r.next === k(d)) && r.days.length <= on.length && !(r.due && done.includes(d)), `${d} ${on} ${done} ${JSON.stringify(r)}`); } }
eq(runDays([1, 3, 5], 3, [0, 2, 4]), [1, 3, 5], 'the days chosen'); eq(runDays(null, 3, [0, 2, 4]), [0, 2, 4], 'their own'); eq(runDays([1, 3], 3, [0, 1, 3, 4]), [0, 2, 4], 'three, a day apart, for someone with four'); eq(runDays(null, 4, [0, 1, 2, 3, 4]).length, 4, 'four of five'); eq(runDays(null, 3, [0, 3], at(24)), [0, 3, 5], 'spread from the day it began');
eq(runDays('x', 7), [0, 1, 2, 3, 4, 5, 6], 'every day'); eq(runDays([9, 9], 1, [], at(24)), [3], 'one day'); for (const junk of [[NaN, 1, 2], [1, 1, 2], { length: 3 }, [0, 1, '2'], null]) ok(runDays(junk, 3).length === 3, 'junk'); for (let q = 1; q < 10; q++) eq(new Set(runDays(null, q)).size, Math.min(7, q), `${q} days`);
console.log(`${n - bad}/${n} program checks passed`); process.exit(bad ? 1 : 0);
