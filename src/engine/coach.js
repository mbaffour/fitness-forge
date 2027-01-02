// ═══════════════════════════════════════════
//   FITNESS FORGE — The coach
//   Turns a goal someone picked into a week of training for the days, minutes
//   and kit they have, says why each exercise is there, and changes it by what
//   they do. The shape of the week stays; only the amount moves. Pure
//   (tools/test-coach.mjs). What can be picked: data/coach-goals.js.
//
//   state.coach = { goal, planId, startedAt, weeks, days, minutes, kit, test,
//                   tests: [{ v, at }], log: [{ week, by, text, at }],
//                   step, stepAt (5K runs), back: ms of the last "welcome back",
//                   judged: the Monday of the last week looked at,
//                   stuck: { exId: ms it was last asked about } }
//   In the log, a week looked at has `of`, its Monday; anything else is a note.
//   state.coachPast = [{ coach, plan, done, endedAt }], goals put aside, newest first.
// ═══════════════════════════════════════════

import { nowAt, here } from './zones.js';
import { EXERCISES, exerciseAvailable, prefOf, calmly, isTimedMove } from '../data/exercises.js';
import { SLOTS, SOFT, SEATED, SEATED_BASE, SEATED_LEGS, BASE, coachGoal, RUN_STEPS, RUN_WEEKS, HALF_WEEKS } from '../data/coach-goals.js';
import { estMinutes } from './session-fit.js';
import { estimateOneRepMax } from './overload.js';
import { weekSets, TRACKED } from './muscle-progress.js';
import { isEasy, cleanFeel } from './checkin.js';
import { mondayOf, keyOf, dayIndex, restDays } from './week-plan.js';
import { liftTrends } from './lifts.js';
import { seatNow, seatedWhy, sitPull, sitPush, LEG_GROUPS } from './seated.js';

const DAY = 864e5;
const mainOf = (id) => EXERCISES[id]?.groups?.[0] || null;
const UPPER = new Set(['chest', 'back', 'shoulders', 'biceps', 'triceps', 'traps', 'forearms']);
const LAST = new Set(['core', 'forearms']);      // a tired middle or grip spoils what follows
const halfOf = (key) => { const g = mainOf(SLOTS[key].ids[0]); return g === 'core' ? 'both' : UPPER.has(g) ? 'upper' : 'lower'; };
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const hard = (e) => (e?.sets || []).filter((x) => x?.completed && !x.warmup && !x.drop);
const timeOf = (s) => new Date(s?.date).getTime();

// Someone new gains little from a fifth day.
export const DAY_CHOICES = (goal, level) => (goal?.stretch ? [3, 4, 5, 6] : goal?.run || goal?.gentle || seatNow() ? [2, 3] : level === 'beginner' ? [2, 3, 4] : [2, 3, 4, 5]);

// ── HOW MUCH ────────────────────────────────────────────────────────────────
// Hard sets a week for what the person picked, starting from what they already
// do. A judgement built on the volume research, not a number any study gives.
const WANT = { beginner: [8, 10], intermediate: [12, 16], advanced: [14, 20] };
const LITTLE = new Set(['core', 'calves', 'forearms', 'traps']);
export function wantSets(goal, level = 'intermediate', logged = {}) {
  const [lo, hi] = WANT[level] || WANT.intermediate, share = goal.focus.length > 1 ? 0.8 : 1;
  return Object.fromEntries(goal.focus.map((g) => {
    const k = share * (LITTLE.has(g) ? 0.75 : 1), a = Math.round(lo * k), b = Math.round(hi * k);
    // Someone already past the top keeps what they do, within reason.
    const top = Math.max(b, Math.min(20, Math.round(logged[g] || 0)));
    return [g, { lo: a, hi: top, start: clamp(Math.round((logged[g] || 0) * 1.2), a, top) }];
  }));
}
// Weekly hard sets lately, over the weeks with any training in the last four.
export function loggedSets(sessions, now = Date.now()) {
  const weeks = [0, 1, 2, 3].map((k) => weekSets(sessions, now - (k + 1) * 7 * DAY, now - k * 7 * DAY)).filter((w) => Object.keys(w).length);
  const out = {};
  for (const w of weeks) for (const [g, n] of Object.entries(w)) out[g] = (out[g] || 0) + n / weeks.length;
  return out;
}
// Sets a week in a plan, a muscle that only helps counting half.
export function planSets(days, now = Date.now()) {
  const ex = days.flatMap((d) => d.exercises);
  return ex.length ? weekSets([{ date: new Date(now).toISOString(), exercises: ex.map((e) => ({ exId: e.id, sets: Array(e.sets).fill({ completed: true }) })) }], -Infinity) : {};
}

// ── THE STAGE OF AN ABILITY ─────────────────────────────────────────────────
export const stageOf = (goal, n) => (goal.stages ? goal.stages.find((s) => (n || 0) <= s.to) || goal.stages.at(-1) : null);
export const nextMark = (goal, n) => { const m = goal.test?.marks; if (!m || n == null) return null; return goal.test.dir === 'down' ? (n > m[0] ? m[0] : null) : m.find((x) => x > n) ?? null; };

// ── THE PLAN ────────────────────────────────────────────────────────────────
// What may fill a place, for this goal.
const NONE = { ids: [], why: '' }, soft = (goal, key) => (seatNow() ? SEATED[key] || NONE : (goal?.steady && SOFT[key]) || null);
function pick(key, { owned, level, gentle, used, goal }) {
  const s = soft(goal, key) || SLOTS[key], easy = level === 'beginner' || gentle;
  const ok = (id) => EXERCISES[id] && !used.has(id) && prefOf(id) !== 'never' && !seatedWhy(id, seatNow()) && exerciseAvailable(EXERCISES[id], owned, id);
  const list = (easy && s.easy ? s.easy : s.ids).filter(ok);
  return list.find((id) => prefOf(id) === 'more') || list.find((id) => prefOf(id) !== 'less') || list[0] || s.ids.find(ok) || null;
}
const clash = (a, b) => (EXERCISES[a.id]?.groups || []).some((g) => (EXERCISES[b.id]?.groups || []).includes(g));
// Two small exercises that share no muscle, done in turn, so one rests while
// the other works. The big lifts keep their rests.
function pairUp(list) {
  const out = list.map(({ pair, ...e }) => e), small = out.filter((e) => SLOTS[e.slot]?.small);
  let n = 0;
  while (small.length > 1) {
    const a = small.shift(), j = small.findIndex((b) => !clash(a, b)); if (j < 0) continue;
    const [b] = small.splice(j, 1); a.pair = b.pair = ++n;
    out.splice(out.indexOf(b), 1); out.splice(out.indexOf(a) + 1, 0, b);
  }
  return out;
}
const rank = (e) => (LAST.has(mainOf(e.id)) ? 3 : e.first ? 0 : SLOTS[e.slot]?.small ? 2 : 1);
const order = (list) => {
  const at = (e) => (e.pair ? Math.max(...list.filter((x) => x.pair === e.pair).map(rank)) : rank(e));
  return list.map((e, i) => [at(e), i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
};
// As it is if it fits the time, paired if that makes it fit, or null.
const inTime = (list, minutes) => { const a = order(list.map(({ pair, ...e }) => e)); if (estMinutes(a) <= minutes) return a; const b = order(pairUp(a)); return estMinutes(b) <= minutes ? b : null; };

const TOUGH = new Set(['pushup', 'pike_pu', 'diamond_pu', 'bss', 'fx_Bench_Dips', 'fx_Push_Ups___Close_Triceps_Position', 'fx_Push_Ups_With_Feet_Elevated', 'wg_towel_hamstring_curl', 'wg_doorway_row', 'wg_towel_row', 'hr_pushup']);
const SPLIT = { 2: ['full', 'full'], 3: ['full', 'full', 'full'], 4: ['upper', 'lower', 'upper', 'lower'], 5: ['upper', 'lower', 'focus', 'upper', 'lower'] };
const NAMES = { full: 'Whole body', upper: 'Upper body', lower: 'Lower body' };

export const buildPlan = (goal, opts) => calmly(() => _plan(goal, opts));
function _plan(goal, { days = 3, minutes = 45, owned = new Set(), level = 'intermediate', test = null, logged = {} } = {}) {
  const seat = seatNow(), own = owned instanceof Set ? owned : new Set(owned), stage = stageOf(goal, test), lead = stage?.lead || goal.lead;
  if (goal.stretch) return stretchPlan(goal, lead[0], { days, own, level });
  days = clamp(days, 2, seat ? 3 : 5);
  let split = SPLIT[days].slice();
  const pool = [...new Set(Array.from({ length: 4 }, (_, i) => lead.map((l) => l[i])).flat().filter(Boolean))];
  const lower = pool.filter((k) => halfOf(k) === 'lower').length > pool.filter((k) => halfOf(k) === 'upper').length;
  if (lower && days >= 4) split = split.map((x) => ({ upper: 'lower', lower: 'upper' }[x] || x));
  const setsFor = (key, first) => { const s = SLOTS[key]; return goal.gentle ? 2 : s.sets || (/^[1-4]–[1-5]$/.test(s.reps) ? (level === 'beginner' ? 3 : 4) : first || level !== 'beginner' ? 3 : 2); };
  const repsFor = (key) => (stage?.reps?.[key] && test != null ? stage.reps[key](test) : key === 'hold' && goal.secs ? `${goal.secs(test || 30)}s` : (goal.steady || seat) && SLOTS[key].reps === '6–10' ? '8–12' : SLOTS[key].reps);
  // Without weight the same movement needs more of it; a pull-up needs fewer.
  const repsOf = (key, id) => {
    const r = repsFor(key), timed = isTimedMove(id);
    if (timed !== /s$/.test(r)) return timed ? '30s' : '10–15';
    if (stage || !/^(6|8|10)–1[025]$/.test(r)) return r;
    if (id === 'pullup' || id === 'chinup') return '4–8';
    return (EXERCISES[id].requires || []).length ? r : TOUGH.has(id) ? '6–15' : '10–20';
  };
  const seen = {}, out = [];
  split.forEach((half, i) => {
    const k = seen[half] = (seen[half] || 0) + 1, used = new Set(), have = new Set(), list = [];
    const put = (key, first, any = false) => {
      if (have.has(key)) return false;
      const twin = (k2) => SLOTS[k2].ids[0] === SLOTS[key].ids[0] || [...SLOTS[k2].ids].sort().join() === [...SLOTS[key].ids].sort().join();
      if ([...have].some(twin) || (!first && used.has(SLOTS[key].ids[0]))) return false;
      const id = pick(key, { owned: own, level, gentle: goal.gentle, used, goal }); if (!id) return false;
      const g = mainOf(id), same = list.filter((e) => mainOf(e.id) === g);
      if (!first && !any && (same.length >= 3 || same.filter((e) => EXERCISES[e.id].type === 'compound').length >= 2 || (goal.focus.includes(g) && (same.length || goal.kind !== 'ability')))) return false;
      const fit = inTime([...list, { id, slot: key, first, sets: setsFor(key, first), reps: repsOf(key, id) }], minutes);
      if (!fit) return false;
      list.splice(0, list.length, ...fit); used.add(id); have.add(key); return true;
    };
    // What they came for, first.
    let mine;
    if (half === 'full') mine = lead[(k - 1) % lead.length];
    else if (half === 'focus') mine = lead[2 % lead.length].concat(pool).filter((x, j, a) => a.indexOf(x) === j).slice(0, 4);
    else {
      const fits = pool.filter((x) => halfOf(x) === half || halfOf(x) === 'both'), at = lead[(k - 1) % lead.length].filter((x) => fits.includes(x));
      mine = at.concat(fits.filter((x) => !at.includes(x))).slice(0, fits.some((x) => halfOf(x) === half) ? 3 : 1);
      if (!mine.length) mine = pool.filter((x) => SLOTS[x].small).slice(k - 1, k);
    }
    mine.forEach((key) => put(key, true));
    // Then the rest of the body, big things first.
    const base = seat ? [...SEATED_BASE[(k - 1) % 3].slice(0, 4), ...(seat.legs ? SEATED_LEGS[(k - 1) % 3] : []), ...SEATED_BASE[(k - 1) % 3].slice(4)] : half === 'focus' ? BASE.full[2] : BASE[half][(k - 1) % BASE[half].length];
    base.forEach((key) => { if (list.length < 8) put(key, false); });
    // With little kit the ways to train the rest run out: better more of the same.
    const all = seat ? SEATED_BASE.flat() : BASE[half === 'focus' ? 'full' : half].flat();
    for (const key of all) if (list.length < 4) put(key, false, list.length < 3);
    // Long sessions: a little more of the rest.
    if (minutes >= 60 && !goal.gentle) for (const key of all) {
      if (list.length >= 8 || estMinutes(list) > minutes - 15) break;
      if (!(EXERCISES[SLOTS[key].ids[0]].groups || []).some((g) => goal.focus.includes(g))) put(key, false);
    }
    out.push({ label: half === 'focus' ? `${goal.name} day` : split.filter((x) => x === half).length > 1 ? `${NAMES[half]} ${k}` : NAMES[half], ...(seat && !seat.legs ? { label: `${NAMES.upper} ${k}` } : {}), exercises: list });
  });
  const want = wantSets(goal, level, logged);
  if (goal.kind !== 'ability') fill(out, want, minutes);
  if (seat) even(out, minutes, goal);
  const sets = planSets(out);
  const thin = goal.kind !== 'ability' && goal.focus.some((g) => Math.round(sets[g] || 0) < want[g].lo - 1);
  // With this kit nothing trains it directly: said before anyone starts.
  const none = goal.focus.filter((g) => !((sets[g] || 0) >= 2));
  // Muscles this leaves with almost nothing, said rather than hidden.
  const light = TRACKED.filter((g) => !goal.focus.includes(g) && (sets[g] || 0) < 2 && (!seat || seat.legs || !LEG_GROUPS.includes(g)));
  return { name: goal.name, weeks: goal.weeks || 8, easyEvery: 0, progress: 'double', rest: goal.rest || 90, days: out, want, sets, thin, none, light, stage };
}

// From a chair there is at least as much pulling as pushing: pulls get more sets
// while the time allows, then pushes give some up. Where nothing here pulls,
// it stays as it is, and the page says so.
function even(days, minutes, goal) {
  const all = days.flatMap((d) => d.exercises.map((e) => ({ d, e }))), sum = (f) => all.filter(({ e }) => f(e.id)).reduce((a, { e }) => a + e.sets, 0), did = [];
  if (!all.some(({ e }) => sitPull(e.id) && mainOf(e.id) === 'back')) return did;
  for (let n = 40; n-- && sum(sitPull) < sum(sitPush);) {
    const up = all.filter(({ d, e }) => { if (!sitPull(e.id) || e.sets > 4) return false; e.sets++; const fit = estMinutes(d.exercises) <= minutes; e.sets--; return fit; }).sort((a, b) => a.e.sets - b.e.sets)[0];
    if (up) { up.e.sets++; did.push(up.e.id); continue; }
    const mine = ({ e }) => goal.focus.includes(mainOf(e.id)), down = all.filter(({ e }) => sitPush(e.id) && e.sets > 1).sort((a, b) => mine(a) - mine(b) || b.e.sets - a.e.sets)[0]; if (!down) break;
    down.e.sets--; did.push(down.e.id);
  }
  return did;
}

// More of the focus, a set at a time on the day with the least of it, up to
// eight hard sets a day and five of one exercise. When the time is full,
// something else gives up its third set first.
function fill(days, want, minutes) {
  for (const [g, w] of Object.entries(want)) {
    const main = (d) => d.exercises.filter((e) => mainOf(e.id) === g), inDay = (d) => main(d).reduce((a, e) => a + e.sets, 0);
    // Several good exercises can add up to too much. The later ones do two sets,
    // then one that is done on another day anyway goes.
    const small = (e, d) => d.exercises.indexOf(e) > 0 && SLOTS[e.slot]?.small;
    for (let n = 40; planSets(days)[g] > w.start + 2 && n--;) {
      const all = days.flatMap((d) => main(d).map((e) => ({ d, e, at: inDay(d) + d.exercises.indexOf(e) / 10 }))).sort((a, b) => b.at - a.at);
      const cut = all.find(({ d, e }) => e.sets > 2 && small(e, d));
      if (cut) { cut.e.sets--; continue; }
      const drop = all.find(({ d, e }) => d.exercises.length > 3 && (small(e, d) || main(d).length > 2) && all.some((x) => x.d !== d && x.e.id === e.id) && days.filter((x) => x !== d && main(x).length).length > 1);
      if (drop) { drop.d.exercises = inTime(drop.d.exercises.filter((x) => x !== drop.e), minutes) || drop.d.exercises.filter((x) => x !== drop.e); continue; }
      const last = planSets(days)[g] > w.hi && all.find(({ e }) => e.sets > 2); if (!last) break;
      last.e.sets--;
    }
    let guard = 40;
    while ((planSets(days)[g] || 0) < w.start - 0.5 && guard--) {
      let done = false;
      for (const d of days.filter((x) => main(x).length && inDay(x) < 8).sort((a, b) => inDay(a) - inDay(b))) {
        const e = main(d).filter((x) => x.sets < 5).sort((a, b) => a.sets - b.sets)[0]; if (!e) continue;
        e.sets++;
        let fit = inTime(d.exercises, minutes);
        if (!fit) { const give = [...d.exercises].reverse().find((x) => !want[mainOf(x.id)] && x.sets > 2); if (give) { give.sets--; fit = inTime(d.exercises, minutes); if (!fit) give.sets++; } }
        if (fit) { d.exercises = fit; done = true; break; }
        e.sets--;
      }
      if (!done) break;
    }
  }
}
function stretchPlan(goal, keys, { days, own, level }) {
  const n = clamp(days, 3, 6), used = new Set(), list = [];
  for (const key of keys) { const id = pick(key, { owned: own, level, used }); if (id) { used.add(id); list.push({ id, slot: key, first: true, sets: key === 'swings' ? 1 : 2, reps: SLOTS[key].reps }); } }
  const plan = Array.from({ length: n }, (_, i) => ({ label: `Stretch ${i + 1}`, exercises: list.map((e) => ({ ...e })) }));
  return { name: goal.name, weeks: goal.weeks || 6, easyEvery: 0, progress: 'double', rest: 30, days: plan, want: {}, sets: {}, thin: false, none: [], light: [], stage: null };
}
// Why an exercise is in this plan: the goal's own slots first, then the rest.
export function whyOf(goal, id, test = null) {
  const lead = (stageOf(goal, test)?.lead || goal.lead || []).flat(), base = [...Object.values(BASE).flat(2), ...(seatNow() ? [...SEATED_BASE, ...SEATED_LEGS].flat() : [])];
  for (const [keys, first] of [[lead, true], [base, false]]) for (const pass of [0, 1]) for (const key of keys) {
    const mild = soft(goal, key); if (mild) { if (pass ? mild.ids.includes(id) : mild.ids[0] === id) return { why: mild.why, src: null, first, slot: key }; continue; }
    const s = SLOTS[key]; if (pass ? s.ids.concat(s.easy || []).includes(id) : s.ids[0] === id) return { why: s.why, src: s.src || null, first, slot: key };
  }
  return null;
}

// ── HOW IT IS GOING ─────────────────────────────────────────────────────────
// The best of each session for one exercise: estimated max with weight, reps
// without, seconds for a hold.
function bests(sessions, id) {
  const timed = isTimedMove(id), out = [];
  for (const s of sessions || []) for (const e of s.exercises || []) {
    if (e.exId !== id) continue;
    const sets = hard(e), lb = Math.max(0, ...sets.filter((x) => x.weight > 0 && x.reps >= 1 && x.reps <= 15).map((x) => estimateOneRepMax(x.weight, x.reps) || 0)), n = Math.max(0, ...sets.map((x) => (timed ? x.reps || x.secs || 0 : x.reps || 0)));
    if (lb || n) out.push({ t: timeOf(s), lb, n, unit: timed ? 'sec' : lb ? 'lb' : 'reps' });
  }
  return out.sort((a, b) => a.t - b.t);
}
// → [{ id, unit: 'lb'|'reps'|'sec', from, to, times }] for the lifts that matter
// most here, from the first time since the start (or the last time before it).
export function markers(goal, days, sessions, startedAt, max = 3) {
  if (goal.stretch) return [];
  const count = {};
  days.forEach((d) => d.exercises.forEach((e, i) => { const g = mainOf(e.id); if (e.id === goal.ex || !goal.focus.length || goal.focus.includes(g)) count[e.id] = (count[e.id] || 0) + (e.id === goal.ex ? 10 : 1) + (EXERCISES[e.id]?.type === 'compound' ? 0.5 : 0) - i / 100; }));
  if (goal.ex && !count[goal.ex]) count[goal.ex] = 10;
  return Object.entries(count).sort((a, b) => b[1] - a[1]).map(([id]) => {
    const all = bests(sessions, id), since = all.filter((x) => x.t >= startedAt); if (!since.length) return null;
    const unit = since.at(-1).unit, k = unit === 'lb' ? 'lb' : 'n', before = all.filter((x) => x.t < startedAt && startedAt - x.t < 60 * DAY && x.unit === unit).at(-1), same = since.filter((x) => x.unit === unit);
    const from = before || same[0], last = same.slice(-2);
    return { id, unit, from: from[k], to: Math.max(...last.map((x) => x[k])), times: same.length + (before ? 1 : 0) };
  }).filter(Boolean).slice(0, max);
}
// Best result for an ability since the start, from the sets logged.
export function loggedTest(goal, sessions, since = 0) {
  if (!goal.ex || goal.lift || !['reps', 'sec'].includes(goal.test?.unit)) return null;
  const n = Math.max(0, ...(sessions || []).filter((s) => timeOf(s) >= since).flatMap((s) => (s.exercises || []).filter((e) => e.exId === goal.ex).flatMap((e) => hard(e).map((x) => x.reps || 0))));
  return n || null;
}

// ── WHICH WEEKS TO LOOK AT ──────────────────────────────────────────────────
// A week is Monday to Sunday, as everywhere else, and is looked at once it is
// over, or as soon as all of it is done. A week that began, changed or stood
// still halfway is `soft`: whatever was done in it is fine.
const NOTE = /^(Changed to|Back after|Picked up|New stage|Runs:|You did not|The strength part|An easier week, then|.{1,80} (starts lighter|instead of))/;
export const isReview = (x) => !!x && (!!x.of || !NOTE.test(x.text || ''));
const shift = (key, n) => { const [y, m, d] = key.split('-').map(Number); return keyOf(new Date(y, m - 1, d + n, 12)); };
export function weeksDue(c, sessions, { now = nowAt(), planned = 3, when = null } = {}) {
  const this_ = mondayOf(now), last = (c.log || []).at(-1);
  let m = c.judged ? shift(c.judged, 7) : last ? shift(mondayOf(here(last.at)), 7) : mondayOf(here(c.startedAt));
  if (m < shift(this_, -28)) m = shift(this_, -28);
  const out = [];
  for (; m <= this_; m = shift(m, 7)) {
    const end = shift(m, 7), inIt = (t) => { const k = keyOf(typeof t === 'number' ? here(t) : t); return k >= m && k < end; }, done = (sessions || []).filter((s) => inIt(s.date));
    if (m === this_ && done.length < planned) break;
    const soft = (inIt(c.startedAt) && dayIndex(here(c.startedAt)) > 0) || (Number.isFinite(c.back) && inIt(c.back)) || (c.log || []).some((x) => !isReview(x) && /^(Changed|Back|Picked)/.test(x.text) && inIt(x.at)) || restDays(when, m, 7) > 0;
    out.push({ monday: m, done, over: m < this_, soft: soft && done.length < planned });
  }
  return out;
}

// ── AFTER A WEEK ────────────────────────────────────────────────────────────
// One decision with its reason: two sets more for the focus, two fewer, or
// leave it. Early on it listens to the person; it never adds after a week that
// was not finished.
//   week: { monday, planned, done: [sessions] }, log: what came before
export function weekReview(goal, days, week, { want = {}, log = [] } = {}) {
  const ss = week.done, n = ss.length, feel = ss.map((s) => cleanFeel(s.feel)).filter(Boolean), focus = goal.focus;
  const too = feel.filter((f) => f.load === -1 || f.sore.some((g) => focus.includes(g))).length, more = feel.filter((f) => f.load === 1).length;
  const now = planSets(days), top = focus.length > 0 && focus.every((g) => (now[g] || 0) >= (want[g]?.hi ?? 16)), low = focus.length > 0 && focus.every((g) => (now[g] || 0) <= Math.max(4, (want[g]?.lo ?? 8) - 3));
  // Only weeks looked at count as weeks, and a "no" is heard for three of them.
  const looked = log.filter(isReview), last = looked.at(-1), before = last?.of && week.monday && shift(last.of, 7) !== week.monday ? null : last, refused = looked.slice(-3).some((x) => x.kept);
  const what = focus.length ? 'for what you picked' : 'a week', r = (by, text, more = {}) => ({ by, text, ...more });
  if (goal.stretch) return r(0, n >= 3 ? 'Enough to keep loosening. Carry on.' : 'A few minutes on more days beats one long session.');
  if (ss.some(isEasy)) return r(0, 'That was an easier week, so nothing changes. Next week picks up where you were.');
  if (!n) return r(0, 'No sessions that week. The plan waited where you left it.', { missed: true });
  // Too much is heard first: it is a likely reason for a day that was missed.
  if (too && too * 2 >= feel.length) return low ? r(0, 'It was a lot, but this is already a small amount. Sleep and food are the things to look at.') : r(-2, `You said it was too much, or you were still sore. Two sets fewer ${what}.`);
  if (n < week.planned) return r(0, `${n} of ${week.planned} sessions. The plan stays as it is until a whole week fits.`, { missed: true, ...(before?.missed && !refused && week.planned > 2 ? { fewer: Math.max(2, Math.min(week.planned - 1, n)) } : {}) });
  if (goal.gentle) return days.some((d) => d.exercises.some((e) => e.sets < 3)) ? r('all', 'That went fine, so the main exercises go up to three sets.') : r(0, 'Three sets of each is where this stays. The weights go up from here.');
  if (goal.kind === 'ability') return r(0, 'All sessions done. The weights and reps move on their own; the plan stays.');
  if (top) return r(0, 'You are at the most sets that are likely to help. From here it is about the weights.');
  if (refused) return r(0, 'Every session done. The plan stays as you wanted it.');
  if (more && more * 2 >= feel.length) return r(2, `You could have done more, so two sets are added ${what}.`);
  if (before && !before.by && !before.missed && !too) return r(2, `Two whole weeks in a row. Two more sets ${what}.`);
  return r(0, 'Every session done and it felt about right. Nothing to change yet.');
}
export function applyReview(goal, days, by, minutes = 60) {
  const out = days.map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ ...e })) })), did = [];
  if (!by) return { days: out, did };
  if (by === 'all') { out.forEach((d) => d.exercises.forEach((e, i) => { if (e.sets < 3 && i < 4 && !/s$/.test(e.reps)) { e.sets = 3; did.push(e.id); } })); return { days: out, did }; }
  const mine = (d) => d.exercises.filter((e) => !goal.focus.length || goal.focus.includes(mainOf(e.id))), sum = (d) => mine(d).reduce((a, e) => a + e.sets, 0);
  for (let k = 0; k < Math.abs(by); k++) {
    const list = out.filter((d) => mine(d).length).sort((a, b) => (by > 0 ? sum(a) - sum(b) : sum(b) - sum(a)));
    for (const d of list) {
      const e = mine(d).filter((x) => (by > 0 ? x.sets < 5 : x.sets > 2)).sort((a, b) => (by > 0 ? a.sets - b.sets : b.sets - a.sets))[0];
      if (!e || (by > 0 && goal.focus.length && sum(d) >= 9)) continue;
      e.sets += Math.sign(by);
      if (by > 0 && estMinutes(d.exercises) > minutes + 5) { e.sets--; continue; }
      did.push(e.id); break;
    }
  }
  if (seatNow() && by > 0) did.push(...even(out, minutes + 5, goal));
  return { days: out, did };
}

// ── WHEN ONE STOPS ──────────────────────────────────────────────────────────
// The first exercise that matters here with no better result for five weeks and
// six times (engine/lifts.js). `skip(id)` for one already dealt with.
export function stalled(goal, days, sessions, { now = Date.now(), skip = () => false } = {}) {
  if (goal.stretch || goal.run) return null;
  const mine = new Set(days.flatMap((d) => d.exercises.map((e) => e.id)).filter((id) => id === goal.ex || !goal.focus.length || goal.focus.includes(mainOf(id))));
  const all = liftTrends(sessions, { now }).filter((t) => t.stuck && mine.has(t.id) && !skip(t.id));
  const main = (t) => (t.id === goal.ex ? 0 : EXERCISES[t.id].type === 'compound' ? 1 : 2);
  return all.sort((a, b) => main(a) - main(b) || b.times - a.times)[0] || null;
}
// Another exercise for the same job: next in its row, counted the same way.
export function swapFor(goal, id, days, owned, test = null) {
  if (id === goal.ex) return null;
  const key = whyOf(goal, id, test)?.slot, has = new Set(days.flatMap((d) => d.exercises.map((e) => e.id))), own = owned instanceof Set ? owned : new Set(owned), bare = (x) => !(EXERCISES[x].requires || []).length;
  return ((soft(goal, key) || SLOTS[key])?.ids || []).find((x) => EXERCISES[x] && !has.has(x) && prefOf(x) !== 'never' && exerciseAvailable(EXERCISES[x], own, x) && isTimedMove(x) === isTimedMove(id) && bare(x) === bare(id)) || null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
// ── 5K ──────────────────────────────────────────────────────────────────────
export function runStart(min) { const n = Number(min) || 0; let i = 0; RUN_STEPS.forEach(([r], k) => { if (r <= Math.max(1, n * 0.6)) i = k; }); return i; }
export const runText = ([run, walk, n]) => (n === 1 ? `Jog ${run} min` : `${n} × ${run} min jog, ${walk} min walk`);
export const runGoal = ([run, walk, n]) => ({ kind: 'intervals', warm: 300, cool: 300, reps: n, work: { sec: run * 60 }, rest: { sec: Math.max(30, walk * 60) } });
export const runsSince = (cardio, t) => (cardio || []).filter((e) => (e?.activity === 'run' || (!e?.activity && e?.type === 'run')) && new Date(e.date).getTime() >= t);

// Runs since a break of two weeks or more; what was before it is not counted
// towards the next step.
export const RUN_BREAK = 14;
export function runsInARow(runs) {
  const l = (runs || []).slice().sort((a, b) => new Date(b.date) - new Date(a.date)), i = l.findIndex((e, k) => k && new Date(l[k - 1].date) - new Date(e.date) >= RUN_BREAK * DAY);
  return i < 0 ? l : l.slice(0, i);
}
// Where to start again after `gap` days: a step back for each week past the
// first, three at most. For 10K the long run must also fit what was run lately.
export function stepBack(id, step, gap, longest = 0) {
  const by = clamp(Math.floor(gap / 7) - 1, 1, 3), to = Math.max(0, (step || 0) - by);
  return isLong(id) ? Math.min(to, weekStart(longest, id)) : to;
}

// ── 10K AND THE HALF ────────────────────────────────────────────────────────
// Weeks of an easy run, a faster one and a long one.
export const isLong = (id) => id === 'run10k' || id === 'runhalf';
export const stepsOf = (id) => (id === 'runhalf' ? HALF_WEEKS : id === 'run10k' ? RUN_WEEKS : RUN_STEPS);
// The first week whose long run is no big jump from the longest one lately.
export function weekStart(min, id = 'run10k') { const n = Number(min) || 0; let i = 0; stepsOf(id).forEach((w, k) => { if (w.long <= n * 1.1) i = k; }); return i; }
export const fastText = ([n, on]) => `${n} × ${on} min`;
export const metresOf = (e) => (Number(e?.distM) > 0 ? Number(e.distM) : (Number(e?.distanceMiles) || 0) * 1609.344);
export const secsOf = (e) => Number(e?.timeSec) || Number(e?.durationSeconds) || (Number(e?.durationMinutes) || 0) * 60;
export const farthest = (runs) => (runs || []).reduce((a, e) => (metresOf(e) > (a ? metresOf(a) : 0) ? e : a), null);
// ── A RACE ON A DAY ──
// The last week but one is shorter, and in the week of it there are two short
// runs. Two weeks of easing off, and how much, are judgements.
export const daysTo = (day, today) => (DATE.test(day || '') ? Math.round((Date.parse(`${day}T12:00Z`) - Date.parse(`${today}T12:00Z`)) / DAY) : null);
export function raceWeek(id, step, race, today) {
  const w = stepsOf(id)[step || 0], d = isLong(id) ? daysTo(race, today) : null; if (d == null || d < 0 || d > 13) return { ...w, kind: '' };
  return d < 7 ? { easy: 20, fast: [4, 1, 2], long: w.long, kind: 'race' } : { easy: Math.min(w.easy, 30), fast: [3, 3, 2], long: Math.round(w.long * 0.6), kind: 'ease' };
}
// How far the long run gets before the easing off, if every week goes well, and
// whether that is enough to run all of it.
export function raceReach(id, step, race, today) {
  const d = daysTo(race, today); if (d == null || d < 0) return null;
  const l = stepsOf(id), more = Math.max(0, Math.floor((d - 13) / 7)), at = Math.min(l.length - 1, (step || 0) + Math.max(0, more - 1));
  return { days: d, weeks: Math.floor(d / 7), long: l[at].long, short: l[at].long < (id === 'runhalf' ? 100 : 50), spare: Math.max(0, (step || 0) + more - l.length) };
}
// Which of a week's three runs are done. The long one has to be long; the
// others are taken as they come, so a run nobody planned still counts.
export function weekTicks(week, runs) {
  const left = (runs || []).slice().sort((a, b) => secsOf(b) - secsOf(a)), out = { easy: false, fast: false, long: false };
  if (left.length && secsOf(left[0]) >= week.long * 54) { out.long = true; left.shift(); }
  const k = left.findIndex((e) => e.goal?.kind === 'intervals'); if (k >= 0) { out.fast = true; left.splice(k, 1); }
  if (left.length) { out.easy = true; left.shift(); }
  if (left.length) out.fast = true;
  return out;
}

// ── WHAT IS STORED ──────────────────────────────────────────────────────────
export function cleanCoach(c) {
  if (!c || typeof c !== 'object' || !coachGoal(c.goal) || !/^my_\d{1,20}$/.test(c.planId) || !Number.isFinite(c.startedAt)) return null;
  const num = (v, lo, hi, d) => (Number.isFinite(v) ? clamp(v, lo, hi) : d), text = (v) => String(v ?? '').replace(/[<>"`]/g, '').slice(0, 200);
  return { goal: c.goal, planId: c.planId, startedAt: c.startedAt, days: num(c.days, 2, 6, 3), minutes: num(c.minutes, 15, 120, 45), kit: text(c.kit).slice(0, 40), test: num(c.test, 0, 1000, null),
    tests: (Array.isArray(c.tests) ? c.tests : []).filter((x) => Number.isFinite(x?.v) && Number.isFinite(x?.at)).slice(-60).map((x) => ({ v: clamp(x.v, 0, 1000), at: x.at })),
    log: (Array.isArray(c.log) ? c.log : []).filter((x) => x && Number.isFinite(x.week)).slice(-60).map((x) => ({ week: num(x.week, 1, 60, 1), by: x.by === 'all' ? 'all' : num(x.by, -4, 4, 0), text: text(x.text), at: num(x.at, 0, 1e14, 0), ...(x.missed ? { missed: true } : {}), ...(x.kept ? { kept: true } : {}), ...(DATE.test(x.of) ? { of: x.of } : {}) })),
    want: Object.fromEntries(Object.entries(c.want && typeof c.want === 'object' ? c.want : {}).filter(([g, w]) => /^[a-z_]{1,24}$/.test(g) && Number.isFinite(w?.lo) && Number.isFinite(w?.hi)).slice(0, 12).map(([g, w]) => [g, { lo: clamp(w.lo, 0, 40), hi: clamp(w.hi, 0, 40) }])),
    ...(Number.isFinite(c.step) ? { step: clamp(Math.round(c.step), 0, stepsOf(c.goal).length - 1), stepAt: num(c.stepAt, 0, 1e14, c.startedAt) } : {}), done: (Array.isArray(c.done) ? c.done : []).filter((x) => /^w\d{1,2}d\d$/.test(x)).slice(0, 400), ...(Number.isFinite(c.back) ? { back: c.back } : {}), ...(DATE.test(c.race) && isLong(c.goal) ? { race: c.race } : {}), ...(DATE.test(c.judged) ? { judged: c.judged } : {}), ...(Number.isInteger(c.at) ? { at: clamp(c.at, 1, 52) } : {}),
    ...(c.stuck && typeof c.stuck === 'object' ? { stuck: Object.fromEntries(Object.entries(c.stuck).filter(([id, t]) => Object.hasOwn(EXERCISES, id) && Number.isFinite(t)).slice(-40)) } : {}) };
}
// Goals put aside. `plan` is cleaned by the store, which knows what a plan is.
export function cleanPast(list, plan) {
  return (Array.isArray(list) ? list : []).map((x) => { const c = cleanCoach(x?.coach), p = c && plan(x.plan); return p && Number.isFinite(x.endedAt) ? { coach: c, plan: { ...p, id: c.planId }, done: c.done, at: Number.isInteger(x.at) ? clamp(x.at, 1, 52) : null, endedAt: x.endedAt } : null; }).filter(Boolean).sort((a, b) => b.endedAt - a.endedAt).slice(0, 12);
}
