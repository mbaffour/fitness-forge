// node tools/test-coach.mjs — the goal coach: every goal × kit × days × time × level, reviews, storage.
import { EXERCISES, LOCATION_PRESETS, exerciseAvailable, setExercisePrefs, isTimedMove } from '../src/data/exercises.js';
import { COACH_GOALS, SLOTS, SOFT, SEATED, goalFits, BASE, SOURCES, RUN_STEPS, RUN_WEEKS, coachGoal } from '../src/data/coach-goals.js';
import * as C from '../src/engine/coach.js';
import { estMinutes } from '../src/engine/session-fit.js';
import { setSeat, seatedWhy, sitKit, kitSays, sitPull, sitPush, LEG_GROUPS } from '../src/engine/seated.js';

let n = 0, bad = 0;
const ok = (x, m) => { n++; if (!x) { bad++; if (bad < 40) console.log('✗', m); } };
const DAY = 864e5, NOW = Date.UTC(2026, 11, 24, 18);

// ── the data ──
for (const [k, s] of Object.entries(SLOTS)) {
  for (const id of [...s.ids, ...(s.easy || [])]) ok(EXERCISES[id], `${k}: ${id} does not exist`);
  ok(s.why && !/!/.test(s.why), `${k}: says why`); ok(!s.src || SOURCES[s.src], `${k}: source`);
}
ok(new Set(COACH_GOALS.map((g) => g.id)).size === COACH_GOALS.length, 'ids are unique');
for (const g of COACH_GOALS) {
  ok(/^[a-z0-9]{1,20}$/.test(g.id), `${g.id}: id`); ok(g.name && g.line, `${g.id}: words`);
  (g.src || []).forEach((s) => ok(SOURCES[s], `${g.id}: ${s}`));
  [g.lead, ...(g.stages || []).map((s) => s.lead)].filter(Boolean).flat(2).forEach((k) => ok(SLOTS[k], `${g.id}: slot ${k}`));
  if (g.stages) ok(g.stages.every((s, i) => !i || s.to > g.stages[i - 1].to), `${g.id}: stages climb`);
}
Object.values(BASE).flat(2).forEach((k) => ok(SLOTS[k], `base ${k}`));
Object.values(SOURCES).forEach((s) => ok(/^https:\/\//.test(s.url) && s.t && s.by, 'a source has a link'));

for (const [k, s] of Object.entries(SOFT)) { ok(SLOTS[k] && s.why, `soft ${k}: a place, with words`); for (const id of s.ids) ok(EXERCISES[id], `soft ${k}: ${id} does not exist`); }
// The plan for after 60: nobody is asked for a full push-up, a hang, a jump or a bar on the back, and every exercise has its reason.
{ const g = coachGoal('over60'), no = /^(Push-Up|Pike|Diamond|Pull-Up|Chin-Up|Side Plank|Single.Leg Glute|Barbell|Box Jump|Jump)|Dead Hang|Negative|Towel Row/;
  for (const p of LOCATION_PRESETS) for (const days of [2, 3]) for (const minutes of [30, 45, 60]) for (const level of ['beginner', 'advanced']) for (const d of C.buildPlan(g, { days, minutes, owned: new Set(p.items), level }).days) { ok(d.exercises.length >= 4, `over60 ${p.id}: ${d.exercises.length}`); for (const e of d.exercises) { ok(!no.test(EXERCISES[e.id].name), `over60 ${p.id}: ${EXERCISES[e.id].name}`); ok(C.whyOf(g, e.id)?.why, `over60: why ${e.id}`); ok(e.sets === 2 && !/^[3-6]–/.test(e.reps) || /row/i.test(EXERCISES[e.id].name), `over60 ${e.id}: ${e.sets} × ${e.reps}`); } } }

// ── every plan ──
const kits = LOCATION_PRESETS.map((p) => [p.id, new Set(p.items)]);
let plans = 0;
for (const g of COACH_GOALS) for (const [kit, owned] of kits) for (const level of ['beginner', 'intermediate', 'advanced']) for (const days of C.DAY_CHOICES(g, level)) for (const minutes of [20, 30, 45, 60, 75]) for (const test of g.test ? [null, 0, 3, 12] : [null]) {
  if (g.needs && !owned.has(g.needs)) continue;
  const p = C.buildPlan(g, { days, minutes, owned, level, test }), at = `${g.id} ${kit} ${days}d ${minutes}m ${level} ${test}`; plans++;
  ok(p.days.length === days, `${at}: ${p.days.length} days`);
  ok(new Set(p.days.map((d) => d.label)).size === days, `${at}: day names`);
  for (const d of p.days) {
    ok(d.exercises.length >= (minutes < 30 ? 2 : 3), `${at}: ${d.label} has ${d.exercises.length}`);
    ok(new Set(d.exercises.map((e) => e.id)).size === d.exercises.length, `${at}: ${d.label} repeats one`);
    ok(estMinutes(d.exercises) <= minutes || g.stretch, `${at}: ${d.label} ${estMinutes(d.exercises)} min`);
    for (const e of d.exercises) {
      ok(exerciseAvailable(EXERCISES[e.id], owned, e.id), `${at}: no kit for ${e.id}`);
      ok(e.sets >= 1 && e.sets <= 5, `${at}: ${e.id} ${e.sets} sets`);
      ok(isTimedMove(e.id) === /s$/.test(e.reps), `${at}: ${e.id} ${e.reps}`);
      const r = e.reps.match(/\d+/g).map(Number); ok(r[0] >= 1 && (r[1] ?? r[0]) >= r[0], `${at}: ${e.id} reps ${e.reps}`);
      ok(C.whyOf(g, e.id, test), `${at}: no reason for ${e.id}`);
    }
    d.exercises.forEach((e, i) => { if (e.pair) ok([d.exercises[i - 1], d.exercises[i + 1]].filter((x) => x?.pair === e.pair).length === 1, `${at}: pair split`); });
  }
  if (g.kind !== 'ability') for (const f of g.focus) {
    if (p.none.includes(f)) continue;
    const rich = kit === 'full_gym' || kit === 'home_basic' || kit === 'dumbbells';
    if (minutes >= 45 && days >= 3 && rich) ok(p.sets[f] >= p.want[f].lo * 0.75, `${at}: ${f} ${p.sets[f]} of ${p.want[f].lo}`);
    ok(p.sets[f] <= p.want[f].hi * 1.6 + 2, `${at}: ${f} ${p.sets[f]}, most ${p.want[f].hi}`);
    ok(p.thin || p.sets[f] >= p.want[f].lo - 1.5, `${at}: thin and not said`);
  }
}
// Sitting down: only what works from a chair, at least as much pulling as pushing, eight reps or more, and a reason for each.
{ const list = COACH_GOALS.filter((g) => !g.run && !g.stretch); let fits = 0;
  for (const s of [{ move: false, legs: false }, { move: true, legs: false }, { move: true, legs: true }]) { const seat = { on: true, chair: true, keep: [], ...s }; setSeat(seat);
    for (const [k, p] of Object.entries(SEATED)) { ok(SLOTS[k] && p.why && p.ids.length, `seated ${k}`); p.ids.forEach((id) => ok(EXERCISES[id] && seatedWhy(id, { ...seat, move: true, legs: true }) === null, `seated ${k}: ${id}`)); }
    for (const g of list.filter((x) => goalFits(x, seat))) { fits++; for (const [kit, owned] of kits) for (const level of ['beginner', 'advanced']) for (const days of C.DAY_CHOICES(g, level)) for (const minutes of [30, 45, 60]) {
      if (!sitKit(owned, seat)) continue; const p = C.buildPlan(g, { days, minutes, owned, level }), at = `sit ${g.id} ${kit} ${days}d ${minutes}m ${level} ${s.move} ${s.legs}`; plans++; if (p.none.length) continue;
      const all = p.days.flatMap((d) => d.exercises), sum = (f) => all.filter((e) => f(e.id)).reduce((a, e) => a + e.sets, 0);
      ok(days <= 3 && new Set(p.days.map((d) => d.label)).size === days, `${at}: days`);
      for (const d of p.days) { ok(d.exercises.length >= 3, `${at}: ${d.exercises.length}`); ok(estMinutes(d.exercises) <= minutes, `${at}: ${estMinutes(d.exercises)} min`); ok(new Set(d.exercises.map((e) => e.id)).size === d.exercises.length, `${at}: twice`); }
      for (const e of all) { ok(seatedWhy(e.id, seat) === null, `${at}: ${e.id}`); ok(Number(/\d+/.exec(e.reps)[0]) >= 8, `${at}: ${e.id} ${e.reps}`); ok(C.whyOf(g, e.id), `${at}: no reason for ${e.id}`); ok(e.sets >= 1 && e.sets <= 5, `${at}: ${e.sets} sets`); }
      if (!kitSays([...owned])) ok(sum(sitPull) >= sum(sitPush), `${at}: pulls ${sum(sitPull)}, pushes ${sum(sitPush)}`);
      if (g.id === 'sitstrong' && !kitSays([...owned]) && minutes >= 45) ok(sum(sitPull) >= sum(sitPush) * 1.3 && p.days.every((d) => d.exercises.some((e) => SEATED.reardelt.ids.concat(SEATED.cuff.ids).includes(e.id))), `${at}: the back of the shoulder every day, ${sum(sitPull)} to ${sum(sitPush)}`);
      if (!s.legs) ok(!p.light.some((x) => LEG_GROUPS.includes(x)), `${at}: says legs are light`);
      const more = C.applyReview(g, p.days, 2, minutes).days.flatMap((d) => d.exercises), sm = (f) => more.filter((e) => f(e.id)).reduce((a, e) => a + e.sets, 0); if (!kitSays([...owned])) ok(sm(sitPull) >= sm(sitPush), `${at}: more, and still balanced`); } }
    ok(!goalFits(coachGoal('squat'), seat) && !goalFits(coachGoal('over60'), seat) && goalFits(coachGoal('quads'), seat) === (s.move && s.legs), 'which goals'); }
  setSeat(null); ok(!goalFits(coachGoal('sitstrong'), null) && goalFits(coachGoal('squat'), null) && fits > 40, 'and standing');
}
// what someone never wants is not in it
const glutes = coachGoal('glutes'), gym = new Set(LOCATION_PRESETS.find((p) => p.id === 'full_gym').items);
setExercisePrefs({ hipthrust_bb: 'never', legpress: 'more' });
let p = C.buildPlan(glutes, { days: 3, minutes: 45, owned: gym });
ok(!JSON.stringify(p.days).includes('"hipthrust_bb"'), 'never is never'); ok(JSON.stringify(p.days).includes('"legpress"'), 'more is preferred');
setExercisePrefs({});
// someone who does more already starts higher, but not past the top
p = C.buildPlan(glutes, { days: 4, minutes: 60, owned: gym, logged: { glutes: 14 } }); ok(p.want.glutes.start === 16, `starts at ${p.want.glutes.start}`);
ok(C.wantSets(glutes, 'intermediate', { glutes: 60 }).glutes.start === 20, 'capped');
ok(C.buildPlan(glutes, { days: 2, minutes: 20, owned: gym, level: 'advanced' }).thin, 'two short days are called thin');

// ── stages ──
const pull = coachGoal('pullups');
ok(C.stageOf(pull, 0).to === 0 && C.stageOf(pull, 1).to === 4 && C.stageOf(pull, 9).to === 9 && C.stageOf(pull, 40).to === 99, 'pull-up stages');
ok(!JSON.stringify(C.buildPlan(pull, { days: 3, minutes: 45, owned: gym, test: 0 }).days).includes('"pullup"'), 'no full pull-ups for someone who has none');
ok(C.nextMark(pull, 0) === 1 && C.nextMark(pull, 6) === 8 && C.nextMark(pull, 25) === null && C.nextMark(coachGoal('toes'), 8) === 0 && C.nextMark(coachGoal('toes'), 0) === null, 'next marks');

// ── the weekly review ──
const S = (days, feel, ex = [['hipthrust_bb', 3, 100, 8]], more = {}) => ({ id: days, date: new Date(NOW - days * DAY).toISOString(), exercises: ex.map(([exId, k, weight, reps]) => ({ exId, sets: Array(k).fill({ completed: true, weight, reps }) })), ...(feel ? { feel } : {}), ...more });
p = C.buildPlan(glutes, { days: 3, minutes: 45, owned: gym });
const rev = (done, o = {}) => C.weekReview(o.goal || glutes, o.days || p.days, { n: o.n || 1, planned: 3, done }, { want: p.want, log: o.log || [] });
const mid = { load: 0, sore: [] }, up = { load: 1, sore: [] }, dn = { load: -1, sore: [] };
ok(rev([S(1, mid), S(2, mid), S(3, mid)]).by === 0, 'about right: no change');
ok(rev([S(1, up), S(2, up), S(3, mid)]).by === 2, 'could do more: two more');
ok(rev([S(1, dn), S(2, dn), S(3, up)]).by === -2, 'too much: two fewer');
ok(rev([S(1, { load: 0, sore: ['glutes'] }), S(2, { load: 0, sore: ['glutes'] }), S(3, mid)]).by === -2, 'still sore there: two fewer');
ok(rev([S(1, { load: 1, sore: ['chest'] }), S(2, up), S(3, up)]).by === 2, 'sore elsewhere does not count');
ok(rev([S(1, up), S(2, up)]).by === 0 && rev([S(1, up)]).missed, 'never more after a week that was not finished');
ok(rev([S(1, up)], { log: [{ by: 0, missed: true }] }).fewer === 2, 'two short weeks: offer fewer days');
ok(rev([S(1), S(2), S(3)], { n: 2, log: [{ by: 0 }] }).by === 2 && rev([S(1), S(2), S(3)], { n: 3, log: [{ by: 2 }] }).by === 0, 'says nothing: up every second week');
ok(rev([S(1, up, undefined, { easy: true }), S(2, up), S(3, up)]).by === 0, 'an easier week changes nothing');
const full = { ...p, days: p.days.map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ ...e, sets: 5 })) })) };
ok(rev([S(1, up), S(2, up), S(3, up)], { days: full.days }).by === 0, 'stops at the top');
ok(rev([S(1, mid), S(2, mid), S(3, mid)], { goal: coachGoal('comeback'), days: C.buildPlan(coachGoal('comeback'), { days: 3, minutes: 45, owned: gym }).days }).by === 'all', 'back after a break goes to three sets');
for (const by of [2, -2]) {
  const r = C.applyReview(glutes, p.days, by, 60), sum = (d) => d.flatMap((x) => x.exercises).reduce((a, e) => a + e.sets, 0);
  ok(sum(r.days) - sum(p.days) === by && r.did.length === 2, `applied ${by}`); ok(r.did.every((id) => EXERCISES[id].groups[0] === 'glutes'), 'on the focus'); ok(sum(p.days) === sum(C.buildPlan(glutes, { days: 3, minutes: 45, owned: gym }).days), 'the plan passed in is untouched');
}
{ let d = p.days; for (let i = 0; i < 30; i++) d = C.applyReview(glutes, d, 2, 60).days; ok(d.every((x) => x.exercises.every((e) => e.sets <= 5)), 'never past five'); for (let i = 0; i < 60; i++) d = C.applyReview(glutes, d, -2, 60).days; ok(d.every((x) => x.exercises.every((e) => e.sets >= 2)), 'never under two'); }

// ── markers and tests ──
let m = C.markers(glutes, p.days, [S(1, null, [['hipthrust_bb', 3, 120, 8]]), S(20, null, [['hipthrust_bb', 3, 100, 8]]), S(300, null, [['hipthrust_bb', 3, 300, 8]])], NOW - 30 * DAY);
ok(m.length === 1 && m[0].id === 'hipthrust_bb' && m[0].to > m[0].from && m[0].times === 2, `markers ${JSON.stringify(m)}`);
ok(C.markers(glutes, p.days, [], NOW).length === 0, 'nothing logged, nothing claimed');
ok(C.loggedTest(pull, [S(1, null, [['pullup', 3, 0, 4]]), S(90, null, [['pullup', 3, 0, 9]])], NOW - 10 * DAY) === 4, 'best since');
ok(C.loggedTest(coachGoal('toes'), [S(1)], 0) === null, 'a reach is never read from the log');

// ── runs ──
ok(C.runStart(0) === 0 && C.runStart(1) === 0 && C.runStart(10) > 3 && C.runStart(60) === RUN_STEPS.length - 1, 'where the runs start');
RUN_STEPS.forEach((s, i) => { ok(!i || s[0] > RUN_STEPS[i - 1][0], 'each step jogs longer'); ok(s[0] * s[2] >= 8 && s[0] * s[2] <= 30, `step ${i}: ${s[0] * s[2]} min`); const g = C.runGoal(s); ok(g.reps === s[2] && g.work.sec === s[0] * 60, 'as intervals'); });

RUN_WEEKS.forEach((w, i) => { ok(!i || (w.long > RUN_WEEKS[i - 1].long && w.long <= RUN_WEEKS[i - 1].long * 1.1 + 1e-9), `long run ${i} grows by a tenth at most`); const f = 10 + w.fast[0] * (w.fast[1] + w.fast[2]); ok(f <= w.long && w.easy < w.long, `the long one is the longest, ${i}: ${f}`); });
ok(C.weekStart(0) === 0 && C.weekStart(25) === 0 && C.weekStart(30) === 1 && C.weekStart(500) === RUN_WEEKS.length - 1, 'where the weeks start'); for (let n = 30; n < 130; n++) ok(RUN_WEEKS[C.weekStart(n)].long <= n * 1.1 + 1e-9, `no jump from ${n}`);
const R = (min, kind = 'open') => ({ timeSec: min * 60, goal: { kind } }), tick = (...r) => Object.entries(C.weekTicks(RUN_WEEKS[2], r)).filter((x) => x[1]).map((x) => x[0]).join();
ok(tick() === '' && tick(R(36)) === 'long' && tick(R(22)) === 'easy' && tick(R(26, 'intervals')) === 'fast' && tick(R(22), R(25)) === 'easy,fast' && tick(R(22), R(25), R(20)) === 'easy,fast' && tick(R(40), R(25), R(20)) === 'easy,fast,long' && tick(R(36), R(26, 'intervals')) === 'fast,long', 'which runs are done');
ok(C.farthest([]) === null && C.metresOf(C.farthest([{ distM: 3000 }, { distanceMiles: 3 }, {}])) > 4800, 'the farthest'); ok(C.secsOf({ durationMinutes: 30 }) === 1800 && C.secsOf({}) === 0, 'time of a run typed in');

// ── which weeks, eight weeks in ──
{ const N = new Date(2026, 11, 24, 10).getTime(), mon = new Date(2026, 10, 2, 9).getTime(), on = (w, d) => ({ date: new Date(2026, 10, 2 + w * 7 + d, 18).toISOString(), exercises: [] }), base = { startedAt: mon, log: [] };
  const due = (c, l, o = {}) => C.weeksDue({ ...base, ...c }, l, { now: N, planned: 3, ...o }), brief = (l) => l.map((w) => `${w.monday.slice(5)}:${w.done.length}${w.over ? '' : '*'}${w.soft ? 's' : ''}`).join(' ');
  ok(brief(due({ judged: '2026-12-07' }, [on(6, 0), on(6, 2)])) === '12-14:2', 'a week over is looked at, the running one is not');
  ok(brief(due({ judged: '2026-12-14' }, [on(7, 0), on(7, 1), on(7, 2)])) === '12-21:3*', 'all done: at once'); ok(!due({ judged: '2026-12-21' }, [on(7, 0), on(7, 1), on(7, 2)]).length, 'only once');
  ok(due({}, []).length === 4, 'four weeks back at the most'); ok(brief(due({ startedAt: new Date(2026, 11, 17, 9).getTime() }, [on(6, 3)])) === '12-14:1s', 'a week begun on a Thursday is not short');
  ok(due({ judged: '2026-12-07' }, [on(6, 0)], { when: { off: [{ from: '2026-12-16', to: '2026-12-18', items: null }] } })[0].soft, 'days away'); ok(due({ judged: '2026-12-07', log: [{ text: 'Changed to 2 days of about 45 minutes.', at: new Date(2026, 11, 16).getTime() }] }, [on(6, 0)])[0].soft, 'a change halfway');
  ok(due({ log: [{ week: 3, by: 0, text: 'x', at: new Date(2026, 11, 11).getTime() }] }, [])[0].monday === '2026-12-14', 'a save from before'); }
const wk = (by, more = {}) => ({ by, text: 'x', of: '2026-12-07', ...more }), all = [S(1), S(2), S(3)];
ok(rev(all, { log: [wk(0, { missed: true })] }).by === 0, 'one whole week after a short one is not two in a row'); ok(rev(all, { log: [wk(0), { by: 0, text: 'Back after 12 days.' }] }).by === 2 && rev(all, { log: [{ by: 0, text: 'Changed to 3 days of about 45 minutes.' }] }).by === 0, 'a note is not a week');
ok(rev([S(1, dn)], { log: [wk(0)] }).by === -2, 'too much is heard after a short week too'); ok(!rev([S(1, up)], { log: [wk(0, { missed: true, kept: true })] }).fewer && rev([S(1, up), S(2, up), S(3, up)], { log: [wk(0, { kept: true })] }).by === 0, 'no means no for a while'); ok(!rev([], { log: [wk(0, { missed: true })] }).fewer && rev([]).missed, 'nothing done: the plan waits');
ok(C.weekReview(glutes, p.days, { monday: '2026-12-21', planned: 3, done: all }, { want: p.want, log: [wk(0)] }).by === 0 && C.weekReview(glutes, p.days, { monday: '2026-12-14', planned: 3, done: all }, { want: p.want, log: [wk(0)] }).by === 2, 'only weeks beside each other are in a row');

// ── one that has stopped ──
const flat = (id, n, w = 100, step = 0) => Array.from({ length: n }, (_, i) => S(i * 5 + 1, null, [[id, 3, w + (n - i) * step, 8]]));
ok(C.stalled(glutes, p.days, flat('hipthrust_bb', 9), { now: NOW })?.id === 'hipthrust_bb' && !C.stalled(glutes, p.days, flat('hipthrust_bb', 9, 100, 5), { now: NOW }), 'stopped, or still going up'); ok(!C.stalled(glutes, p.days, flat('bench_bb', 9), { now: NOW }) && !C.stalled(glutes, p.days, flat('hipthrust_bb', 9), { now: NOW, skip: () => true }) && !C.stalled(coachGoal('run5k'), p.days, flat('hipthrust_bb', 9), { now: NOW }), 'only what matters here');
for (const g of COACH_GOALS.filter((x) => !x.stretch)) for (const kit of [gym, new Set(['dumbbells', 'bench'])]) { const q = C.buildPlan(g, { days: 3, minutes: 60, owned: kit, test: g.test ? 8 : null }).days, ids = new Set(q.flatMap((d) => d.exercises.map((e) => e.id))); for (const id of ids) { const to = C.swapFor(g, id, q, kit, g.test ? 8 : null); ok(!to || (to !== id && !ids.has(to) && EXERCISES[to] && id !== g.ex), `${g.id}: ${id} → ${to}`); } }

// ── after weeks without running ──
const run = (d) => ({ date: new Date(NOW - d * DAY).toISOString() });
ok(C.runsInARow([run(1), run(4), run(20), run(22)]).length === 2 && C.runsInARow([run(1), run(8), run(15)]).length === 3 && !C.runsInARow([]).length, 'runs before a break do not count');
ok(C.stepBack('run5k', 6, 14) === 5 && C.stepBack('run5k', 6, 22) === 4 && C.stepBack('run5k', 6, 200) === 3 && C.stepBack('run5k', 0, 200) === 0 && C.stepBack('run10k', 8, 15, 30) === 1 && C.stepBack('run10k', 8, 15, 60) === 7, 'where to start again');

// ── storage ──
{ const pl = (x) => (x?.days ? { days: x.days, weeks: 8 } : null), one = { coach: { goal: 'glutes', planId: 'my_1', startedAt: NOW - 9, done: ['w1d0', 'x'] }, plan: { days: [] }, endedAt: NOW }, l = C.cleanPast([null, 3, one, { ...one, plan: 0 }, { ...one, endedAt: 'x' }, { ...one, coach: { goal: '__proto__' } }], pl); ok(l.length === 1 && l[0].plan.id === 'my_1' && l[0].done.join() === 'w1d0' && !C.cleanPast('x', pl).length && C.cleanPast(Array(40).fill(one), pl).length === 12, 'goals put aside');
  const h = C.cleanCoach({ goal: 'glutes', planId: 'my_1', startedAt: NOW, judged: '"><b>', stuck: { '"><img>': 1, hipthrust_bb: NOW, plank: 'x' }, log: [{ week: 1, of: '<b>', kept: 1 }] }); ok(!h.judged && Object.keys(h.stuck).join() === 'hipthrust_bb' && !h.log[0].of && h.log[0].kept === true, 'hostile weeks'); }
const good = { goal: 'glutes', planId: 'my_123', startedAt: NOW, days: 3, minutes: 45, kit: 'full_gym', test: null, tests: [{ v: 3, at: NOW }], log: [{ week: 1, by: 2, text: 'ok', at: NOW }], want: { glutes: { lo: 12, hi: 16 } }, step: 3 };
const c = C.cleanCoach(good); ok(c.goal === 'glutes' && c.log.length === 1 && c.step === 3 && c.want.glutes.hi === 16, 'kept');
ok(JSON.stringify(C.cleanCoach(c)) === JSON.stringify(c), 'cleaning twice is the same');
for (const x of [null, 3, [], {}, { ...good, goal: '__proto__' }, { ...good, goal: 'x"><img src=x onerror=1>' }, { ...good, planId: "my_1');alert(1)//" }, { ...good, startedAt: '1' }]) ok(C.cleanCoach(x) === null, `refused ${JSON.stringify(x)?.slice(0, 60)}`);
const h = C.cleanCoach({ ...good, kit: '<img onerror=1>', days: 1e9, minutes: -4, test: NaN, tests: 'x', log: [{ week: 1e9, by: 'all"', text: '<img src=x onerror=alert(1)>' }, null], want: { '"><b>': { lo: 1, hi: 2 }, chest: { lo: 1e9, hi: 2 } }, step: 99, stepAt: 'x' });
ok(!/[<>"]/.test(h.kit + h.log[0].text) && h.days === 6 && h.minutes === 15 && h.test === null && Object.keys(h.want).join() === 'chest' && h.want.chest.lo === 40 && h.step === RUN_STEPS.length - 1 && h.log[0].by === 0, `hostile ${JSON.stringify(h)}`);

// A half marathon, and a race on a day
{ const h = C.stepsOf('runhalf'), k10 = C.stepsOf('run10k'), T = '2026-12-24', day = (n) => new Date(Date.parse(`${T}T12:00Z`) + n * 864e5).toISOString().slice(0, 10);
  for (const l of [h, k10]) ok(l.every((w, i) => !i || (w.long > l[i - 1].long && w.long <= l[i - 1].long * 1.1 + 0.5)), 'the long run never grows by more than a tenth');
  ok(C.weekStart(46, 'runhalf') === 0 && C.weekStart(72, 'runhalf') === 5 && C.weekStart(500, 'runhalf') === 11 && C.weekStart(30) === 1, 'where to begin'); ok(C.stepBack('runhalf', 9, 30, 60) === 3, 'and after a break');
  ok(C.daysTo(day(10), T) === 10 && C.daysTo(day(-1), T) === -1 && C.daysTo('x', T) === null && C.daysTo(null, T) === null, 'days to go');
  ok(C.raceWeek('runhalf', 5, day(14), T).kind === '' && C.raceWeek('runhalf', 5, day(13), T).kind === 'ease' && C.raceWeek('runhalf', 5, day(13), T).long === 47 && C.raceWeek('runhalf', 5, day(6), T).kind === 'race' && C.raceWeek('runhalf', 5, day(0), T).kind === 'race' && C.raceWeek('runhalf', 5, day(-1), T).kind === '' && C.raceWeek('runhalf', 5, null, T).long === h[5].long, 'two easier weeks');
  let r = C.raceReach('runhalf', 0, day(100), T); ok(r.long === 136 && !r.short && r.weeks === 14 && r.spare === 0, JSON.stringify(r)); r = C.raceReach('runhalf', 0, day(42), T); ok(r.short && r.long === h[3].long, JSON.stringify(r)); r = C.raceReach('runhalf', 11, day(5), T); ok(r.long === 136 && !r.short, JSON.stringify(r)); ok(C.raceReach('runhalf', 0, day(400), T).spare > 30 && C.raceReach('runhalf', 0, day(-3), T) === null, 'time to spare, or none');
  const c = { goal: 'runhalf', planId: 'my_1', startedAt: 1, step: 50, race: day(9) }; ok(C.cleanCoach(c).race === day(9) && C.cleanCoach(c).step === 11 && !('race' in C.cleanCoach({ ...c, race: '"><img>' })) && !('race' in C.cleanCoach({ ...c, goal: 'glutes' })), 'kept, when it is a day'); }
console.log(`${n - bad}/${n} checks, ${plans} plans`); process.exit(bad ? 1 : 0);
