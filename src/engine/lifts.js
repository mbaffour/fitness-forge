// ═══════════════════════════════════════════
//   FITNESS FORGE — How each lift is going
//   Every lift over a stretch of time: where it was, where it is, and whether
//   it has stopped moving. Also which records stand once an old workout is
//   changed or deleted, and finding one again. Pure: tools/test-lifts.mjs.
// ═══════════════════════════════════════════

import { wasAt } from './zones.js';
import { EXERCISES, isStretch, targetsOf, cardioOf, helpedMove, bandMove } from '../data/exercises.js';
import { estimateOneRepMax, carriesOwnWeight } from './overload.js';

const WK = 6048e5, at = (s) => Date.parse(s?.date);
const counts = (x) => !!x?.completed && !x.warmup;
const e1 = (x) => (x.weight > 0 && x.reps >= 1 && x.reps <= 30 && !x.timed ? estimateOneRepMax(x.weight, x.reps) || 0 : 0);

// What one session was worth on one lift, in every way it can be measured.
function markOf(sets, id) {
  const way = sets.some((x) => x.band) ? bandMove(id) || 1 : 0, bands = way ? sets.filter((x) => x.band && !x.drop).map((x) => x.band * way) : [];   // the one that helps: lighter is more
  let load = 0, reps = 0, sec = 0, added = 0, set = null, help = null, carry = 0;
  for (const x of sets) {
    if (Number.isFinite(x.help) && !x.drop) help = help == null ? x.help : Math.min(help, x.help);
    const e = e1(x); if (e > load) { load = e; set = x; }
    if (x.timed) { sec = Math.max(sec, Number(x.seconds) || 0); carry = Math.max(carry, x.weight > 0 ? x.weight : 0); } else { reps = Math.max(reps, Number(x.reps) || 0); added = Math.max(added, x.weight > 0 ? x.weight : 0); }
  }
  return { load, reps, sec, added, set, ...(carry ? { carry } : {}), ...(bands.length ? { band: Math.max(...bands) } : {}), ...(help == null ? {} : { help: 0 - help }) };   // less help is more
}

/** Every session of every lift, newest first: Map(exId → [{ t, date, sets, load, reps, sec, added, set }]) */
export function liftLog(sessions, only = null) {
  const by = new Map();
  for (const s of sessions || []) {
    const t = at(s); if (!Number.isFinite(t) || s.game || s.workoutType === 'mobility') continue;
    const mine = new Map();
    for (const e of s.exercises || []) { if (!e || (only && e.exId !== only)) continue; const sets = (e.sets || []).filter(counts); if (sets.length) mine.set(e.exId, [...(mine.get(e.exId) || []), ...sets]); }
    for (const [id, sets] of mine) { if (!by.has(id)) by.set(id, []); by.get(id).push({ t, date: s.date, sets, ...markOf(sets, id) }); }
  }
  for (const l of by.values()) l.sort((a, b) => b.t - a.t);
  return by;
}

// How a lift is measured: by its estimated max when most sessions had weight,
// by added weight on a pull-up or dip done that way, else by reps or seconds.
export function measureOf(id, log) {
  const n = log.length, most = (k) => log.filter((x) => x[k] > 0).length * 2 >= n;
  if (helpedMove(id) && log.filter((x) => x.help != null).length * 2 >= n) return 'help';
  const on = log.map((x) => x.band).filter(Boolean); if (on.length * 2 >= n && on.length) return new Set(on).size > 1 ? 'band' : 'reps';
  if (carriesOwnWeight(id)) return most('added') ? 'added' : most('sec') ? 'sec' : 'reps';
  if (most('carry') && new Set(log.map((x) => x.carry).filter(Boolean)).size > 1) return 'carry';   // the same weight every time: by how long
  return most('load') ? 'load' : most('sec') ? 'sec' : 'reps';
}

// No better for five weeks, six sessions in a row, and still being done.
// That is a judgement: a week or two without a best is only training.
export const STUCK = { weeks: 5, times: 6, still: 3 };
export function stuckFor(points, now) {
  if (points.length <= STUCK.times || now - points[0].t > STUCK.still * WK) return 0;
  let best = -Infinity, when = points.at(-1).t, since = 0;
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
    const ex = EXERCISES[id]; if (!ex || isStretch({ id, ...ex }) || cardioOf(id)) continue;
    const by = measureOf(id, log), every = log.filter((x) => (by === 'help' || by === 'band' ? x[by] != null : x[by] > 0) && x.t <= now).map((x) => ({ t: x.t, v: x[by], ...(by === 'load' ? { set: x.set } : {}) })), points = every.filter((p) => p.t >= from);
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

/**
 * Every lift of a session beside the time before it: [{ id, sets, was: sets|null,
 * how: 'first'|'more'|'same'|'less' }]. Its best set is looked at first; when
 * that is the same, everything done at it.
 */
export function beside(session, sessions) {
  const t = at(session), mine = liftLog([{ ...session, game: null }]), before = liftLog((sessions || []).filter((s) => s && s !== session && s.id !== session.id && at(s) < t));
  const work = (sets) => sets.filter((x) => !x.drop), near = (a, b) => (Math.abs(a - b) <= 0.004 * Math.max(a, b) ? 0 : Math.sign(a - b));
  return [...mine].map(([id, [{ sets: all }]]) => {
    const sets = work(all), prev = work(before.get(id)?.find((x) => work(x.sets).length)?.sets || []); if (!sets.length) return null; if (!prev.length) return cardioOf(id) ? { id, sets, was: null, how: 'cardio' } : { id, sets, was: null, how: 'first' };
    if (cardioOf(id)) return { id, sets, was: prev, how: 'cardio' };   // longer is not better, only longer
    const a = markOf(sets, id), b = markOf(prev, id), sum = (l, k) => l.reduce((n, x) => n + (Number(x[k]) || 0), 0), top = (l, m) => sum(l.filter((x) => (x.weight > 0 ? x.weight : 0) >= m.added - 0.01), 'reps');
    const at = (l, m) => l.filter((x) => (x.weight > 0 ? x.weight : 0) >= (m.carry || 0) - 0.01), longest = (l, m) => Math.max(0, ...at(l, m).map((x) => Number(x.seconds) || 0));   // a heavier carry is more, however long
    const way = bandMove(id) || 1, onIt = (l, m) => l.filter((x) => (x.band || 0) * way >= m.band);
    const eased = (l, m) => sum(l.filter((x) => x.help <= 0.01 - m.help), 'reps');
    const d = a.help != null && b.help != null ? (Math.abs(a.help - b.help) < 0.5 ? 0 : Math.sign(a.help - b.help)) || near(eased(sets, a), eased(prev, b))
      : a.band && b.band ? Math.sign(a.band - b.band) || near(markOf(onIt(sets, a)).reps, markOf(onIt(prev, b)).reps) || near(sum(onIt(sets, a), 'reps'), sum(onIt(prev, b), 'reps'))
      : a.sec && b.sec ? near(a.carry || 0, b.carry || 0) || near(longest(sets, a), longest(prev, b)) || near(sum(at(sets, a), 'seconds'), sum(at(prev, b), 'seconds'))
      : carriesOwnWeight(id) ? near(a.added, b.added) || near(a.reps, b.reps) || near(top(sets, a), top(prev, b)) : near(a.load, b.load) || near(a.reps, b.reps) * !(a.load && b.load) || (near(a.added, b.added) ? 0 : near(top(sets, a), top(prev, b)));
    return { id, sets, was: prev, how: d > 0 ? 'more' : d < 0 ? 'less' : 'same' };
  }).filter(Boolean);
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
    const d = wasAt(r.l.date), when = Number.isFinite(d.getTime()) ? `${d.toLocaleDateString('en-US', { month: 'long', weekday: 'long' })} ${d.getDate()} ${d.getFullYear()}` : '';
    const done = (r.s?.exercises || []).filter((e) => (e.sets || []).some(counts));
    const ex = done.find((e) => has(plain(EXERCISES[e.exId]?.name || e.exName).split(' '))) || done.find((e) => ids.has(e.exId));
    if (ex) return { ...r, hit: ex.exId };
    const said = [r.l.label, r.l.notes, r.s?.notes, ...(r.s?.exercises || []).flatMap((e) => (e.sets || []).map((x) => x?.note))].join(' ');
    return has(plain(`${said} ${when}`).split(' ')) ? r : null;
  }).filter(Boolean);
}

// ── YEARS OF THEM ───────────────────────────────────────────────────────────
// The main store holds the newest workouts set by set, and the rest are in the
// second one (vault.js). What an old one was worth stays on its log entry, as
// `sum`, so the days, the level and the medals are the same either way.
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** What one workout comes to: { n: sets, v: weight moved, r: [muscles] } */
export function sumOf(s) {
  const out = { n: 0, v: 0, r: [] }; if (s?.workoutType === 'mobility') return out;
  const r = new Set();
  for (const ex of s?.exercises || []) {
    let worked = false;
    for (const x of ex?.sets || []) { if (!counts(x)) continue; worked = true; out.n++; const w = num(x.weight), k = num(x.reps); if (w > 0 && k > 0 && !x.timed) out.v += w * k; }
    const def = EXERCISES[ex?.exId]; if (worked && def && !isStretch(ex.exId)) for (const g of targetsOf(def)) r.add(g);
  }
  out.r = [...r]; return out;
}
/** Records in each workout, one a lift. The logger's own verdict where there is one, else judged against what came before it. → Map(session → n) */
export function prCounts(sessions) {
  const best = {}, out = new Map();
  for (const s of [...(sessions || [])].filter((x) => Number.isFinite(at(x))).sort((a, b) => at(a) - at(b))) {
    let n = 0;
    if (s.workoutType !== 'mobility') for (const ex of s.exercises || []) for (const x of ex?.sets || []) {
      if (!counts(x)) continue; const w = num(x.weight), r = num(x.reps); if (!(w > 0 && r > 0) || x.timed || r > 30) continue;
      const e = estimateOneRepMax(w, r); if (e && (best[ex.exId] == null || e > best[ex.exId])) { best[ex.exId] = e; n++; }
    }
    out.set(s, Array.isArray(s.prExIds) ? new Set(s.prExIds).size : Number.isFinite(s.prn) ? s.prn : Math.min(n, (s.exercises || []).length));
  }
  return out;
}
/** Splits them at the `max` newest. → { here, over, log } with what the older ones came to in the log. */
export function splitOff(sessions, log, max) {
  const all = [...sessions].sort((a, b) => (at(b) || 0) - (at(a) || 0)), bare = (l) => { const { sum, ...x } = l; return x; };
  const prs = all.length > max ? prCounts(all) : null, mark = (s) => (!prs || Array.isArray(s.prExIds) || Number.isFinite(s.prn) ? s : { ...s, prn: prs.get(s) || 0 });
  const here = all.slice(0, max).map(mark), over = all.slice(max).map(mark), old = new Map(over.map((s) => [s.date, s])), now = new Set(here.map((s) => s.date)), had = new Set();
  const next = (log || []).map((l) => { const s = l && old.get(l.date); if (s && !had.has(l.date)) { had.add(l.date); return { ...l, sum: { ...sumOf(s), pr: Array.isArray(s.prExIds) ? new Set(s.prExIds).size : s.prn || 0 } }; } return l?.sum && now.has(l.date) ? bare(l) : l; });
  return { here, over, log: next };
}
