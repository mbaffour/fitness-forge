// ═══════════════════════════════════════════
//   FITNESS FORGE — How each lift is going
//   Every lift over a stretch of time: where it was, where it is, and whether
//   it has stopped moving. Also which records stand once an old workout is
//   changed or deleted, and finding one again. Pure: tools/test-lifts.mjs.
// ═══════════════════════════════════════════

import { EXERCISES, isStretch } from '../data/exercises.js';
import { estimateOneRepMax, carriesOwnWeight } from './overload.js';

const WK = 6048e5, at = (s) => Date.parse(s?.date);
const counts = (x) => !!x?.completed && !x.warmup;
const e1 = (x) => (x.weight > 0 && x.reps >= 1 && x.reps <= 30 && !x.timed ? estimateOneRepMax(x.weight, x.reps) || 0 : 0);

// What one session was worth on one lift, in every way it can be measured.
function markOf(sets) {
  let load = 0, reps = 0, sec = 0, added = 0, set = null;
  for (const x of sets) {
    const e = e1(x); if (e > load) { load = e; set = x; }
    if (x.timed) sec = Math.max(sec, Number(x.seconds) || 0); else { reps = Math.max(reps, Number(x.reps) || 0); added = Math.max(added, x.weight > 0 ? x.weight : 0); }
  }
  return { load, reps, sec, added, set };
}

/** Every session of every lift, newest first: Map(exId → [{ t, date, sets, load, reps, sec, added, set }]) */
export function liftLog(sessions, only = null) {
  const by = new Map();
  for (const s of sessions || []) {
    const t = at(s); if (!Number.isFinite(t) || s.game || s.workoutType === 'mobility') continue;
    const mine = new Map();
    for (const e of s.exercises || []) { if (!e || (only && e.exId !== only)) continue; const sets = (e.sets || []).filter(counts); if (sets.length) mine.set(e.exId, [...(mine.get(e.exId) || []), ...sets]); }
    for (const [id, sets] of mine) { if (!by.has(id)) by.set(id, []); by.get(id).push({ t, date: s.date, sets, ...markOf(sets) }); }
  }
  for (const l of by.values()) l.sort((a, b) => b.t - a.t);
  return by;
}

// How a lift is measured: by its estimated max when most sessions had weight,
// by added weight on a pull-up or dip done that way, else by reps or seconds.
export function measureOf(id, log) {
  const n = log.length, most = (k) => log.filter((x) => x[k] > 0).length * 2 >= n;
  if (carriesOwnWeight(id)) return most('added') ? 'added' : most('sec') ? 'sec' : 'reps';
  return most('load') ? 'load' : most('sec') ? 'sec' : 'reps';
}

// No better for five weeks, six sessions in a row, and still being done.
// That is a judgement: a week or two without a best is only training.
export const STUCK = { weeks: 5, times: 6, still: 3 };
export function stuckFor(points, now) {
  if (points.length <= STUCK.times || now - points[0].t > STUCK.still * WK) return 0;
  let best = 0, when = points.at(-1).t, since = 0;
  for (const p of [...points].reverse()) if (p.v > best) { best = p.v; when = p.t; since = 0; } else since++;
  // A break in the middle is not being stuck.
  const run = points.slice(0, since + 1); for (let i = 0; i + 1 < run.length; i++) if (run[i].t - run[i + 1].t > 3 * WK) return 0;
  const weeks = Math.floor((now - when) / WK);
  return since >= STUCK.times && weeks >= STUCK.weeks ? weeks : 0;
}

const top = (l) => Math.max(...l.map((p) => p.v));
/**
 * Each lift done at least twice since `from`, most often done first.
 * → [{ id, by, times, last, points (newest first, {t,v}), now, was, pct, diff, stuck }]
 * `now` is the best of the last three sessions and `was` the best of the first
 * three, so one good or bad day decides nothing.
 */
export function liftTrends(sessions, { now = Date.now(), from = 0 } = {}) {
  const out = [];
  for (const [id, log] of liftLog(sessions)) {
    const ex = EXERCISES[id]; if (!ex || isStretch({ id, ...ex })) continue;
    const by = measureOf(id, log), every = log.filter((x) => x[by] > 0 && x.t <= now).map((x) => ({ t: x.t, v: x[by], ...(by === 'load' ? { set: x.set } : {}) })), points = every.filter((p) => p.t >= from);
    if (points.length < 2) continue;
    const k = Math.min(3, Math.floor(points.length / 2)), is = top(points.slice(0, k)), was = top(points.slice(-k));
    out.push({ id, by, times: points.length, last: points[0].t, points, now: is, was, diff: is - was, pct: was > 0 ? Math.round((is / was - 1) * 100) : 0, stuck: stuckFor(every, now), nowSet: points.slice(0, k).find((p) => p.v === is).set, wasSet: points.slice(-k).find((p) => p.v === was).set });
  }
  return out.sort((a, b) => b.times - a.times || b.last - a.last || a.id.localeCompare(b.id));
}

// ── RECORDS ─────────────────────────────────────────────────────────────────
/** The best set of one lift in these sessions, as it is kept in `prs`, or null. */
export function recordFrom(sessions, exId) {
  let best = null;
  for (const s of [...(sessions || [])].sort((a, b) => at(a) - at(b))) for (const e of s?.exercises || []) if (e?.exId === exId) for (const x of e.sets || []) {
    if (!counts(x) || !(at(s) > 0)) continue; const v = e1(x);
    if (v && Math.round(v) > (best?.e1rm || 0)) best = { weight: x.weight, reps: x.reps, date: s.date, e1rm: Math.round(v) };
  }
  return best;
}
/** Which lifts of this session beat everything before it. A first time beats nothing. */
export function recordsIn(session, sessions) {
  const t = at(session), before = (sessions || []).filter((s) => s !== session && s.id !== session.id && at(s) < t);
  return [...new Set((session.exercises || []).map((e) => e.exId))].filter((id) => { const was = recordFrom(before, id), is = recordFrom([session], id); return was && is && is.e1rm > was.e1rm; });
}

// ── FINDING A WORKOUT ───────────────────────────────────────────────────────
const plain = (t) => String(t || '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/**
 * Log entries that match every word: the workout's name, a note, a month or
 * year, or an exercise in it (`isIt(word…)` → Set of exercise ids, from the
 * picker's own search). → [{ l, s, hit: exId | null }], in the order given.
 */
export function findWorkouts(log, sessions, q, idsFor = () => new Set()) {
  const words = plain(q).split(' ').filter(Boolean), by = new Map((sessions || []).map((s) => [s.date, s])), all = (log || []).map((l) => ({ l, s: by.get(l.date) || null, hit: null }));
  if (!words.length) return all;
  const ids = idsFor(words.join(' ')), has = (hay) => words.every((w) => hay.some((h) => h.startsWith(w)));
  return all.map((r) => {
    const d = new Date(r.l.date), when = Number.isFinite(d.getTime()) ? `${d.toLocaleDateString('en-US', { month: 'long', weekday: 'long' })} ${d.getDate()} ${d.getFullYear()}` : '';
    const done = (r.s?.exercises || []).filter((e) => (e.sets || []).some(counts));
    const ex = done.find((e) => has(plain(EXERCISES[e.exId]?.name || e.exName).split(' '))) || done.find((e) => ids.has(e.exId));
    if (ex) return { ...r, hit: ex.exId };
    const said = [r.l.label, r.l.notes, r.s?.notes, ...(r.s?.exercises || []).flatMap((e) => (e.sets || []).map((x) => x?.note))].join(' ');
    return has(plain(`${said} ${when}`).split(' ')) ? r : null;
  }).filter(Boolean);
}
