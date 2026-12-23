// ═══════════════════════════════════════════
//   FITNESS FORGE — Weekly sets and strength, per muscle
//   Two questions: has this muscle had enough this week, and is it getting
//   stronger. Pure (tools/test-muscle-progress.mjs).
// ═══════════════════════════════════════════

import { EXERCISES, regionOf, goalsOf } from '../data/exercises.js';
import { loads } from './recovery.js';
import { standardOneRm, implementOf, estimateOneRepMax } from './overload.js';

// Muscles worth a weekly number. Traps and forearms get theirs from rows,
// deadlifts and carries.
export const TRACKED = ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps', 'calves', 'core'];
const SMALL = new Set(['biceps', 'triceps', 'calves', 'core']);

// A range of hard sets a week, by experience, then eased for few training days
// and for goals other than size. About ten a week is where research keeps
// finding most of the benefit; beginners need less, experienced lifters more.
const RANGE = { beginner: [6, 10], intermediate: [10, 16], advanced: [12, 20] };
export function setTargets(profile = {}, days = 4) {
  const [lo, hi] = RANGE[profile?.level] || RANGE.intermediate;
  const size = goalsOf(profile).includes('build_muscle') ? 1 : 0.8;
  const time = days <= 2 ? 0.7 : days === 3 ? 0.85 : 1;
  return Object.fromEntries(TRACKED.map((id) => {
    const k = size * time * (SMALL.has(id) ? 0.7 : 1);
    return [id, [Math.max(3, Math.round(lo * k)), Math.max(5, Math.round(hi * k))]];
  }));
}

// Hard sets since `from` (ms). A helper counts half, like recovery.
export function weekSets(sessions, from, to = Infinity) {
  const out = {};
  for (const { t, load } of loads({ sessions, exercises: EXERCISES, flat: true })) {
    if (t < from || t >= to) continue;
    for (const [id, n] of Object.entries(load)) out[id] = (out[id] || 0) + n;
  }
  // The finer regions are part of their parent here: a back extension is back work.
  for (const [sub, parent] of [['lower_back', 'back'], ['obliques', 'core'], ['adductors', 'quads']]) if (out[sub]) out[parent] = (out[parent] || 0) + out[sub];
  return out;
}

// → [{ id, label, done, lo, hi, short }], furthest behind first.
export function weekProgress({ sessions, profile, days, from }) {
  const done = weekSets(sessions, from), goal = setTargets(profile, days);
  return TRACKED.map((id) => {
    const n = Math.floor(done[id] || 0), [lo, hi] = goal[id];
    return { id, label: regionOf(id).label, done: n, lo, hi, short: Math.max(0, (lo - n) / lo) };
  }).sort((a, b) => b.short - a.short || a.done / a.lo - b.done / b.lo);
}

// ── STRENGTH ────────────────────────────────────────────────────────────────
// Best estimated one-rep max for each muscle's main lifts over eight weeks,
// against the app's own standard for that lift at this person's bodyweight, age
// and sex. 50 is an intermediate lifter of the same build. It is not a ranking
// against other users: the app has no one else's data.
const WINDOW = 56 * 864e5;
export const BANDS = [[80, 'Elite'], [60, 'Advanced'], [45, 'Intermediate'], [30, 'Novice'], [0, 'Beginner']];
export const bandOf = (n) => BANDS.find(([min]) => n >= min)[1];

function scoresAt(sessions, profile, now) {
  const best = {};     // exId → e1rm in stored pounds
  for (const s of sessions || []) {
    const t = new Date(s?.date).getTime();
    if (!(t <= now) || now - t > WINDOW) continue;
    for (const e of s.exercises || []) for (const st of e?.sets || []) {
      if (!st?.completed || st.warmup || st.timed || !(st.weight > 0) || !(st.reps >= 1 && st.reps <= 12)) continue;
      const v = estimateOneRepMax(st.weight, st.reps);
      if (v > (best[e.exId] || 0)) best[e.exId] = v;
    }
  }
  const by = {};
  for (const [id, v] of Object.entries(best)) {
    const ex = EXERCISES[id], g = ex?.groups?.[0], std = ex && standardOneRm(id, profile);
    if (!TRACKED.includes(g) || !(std > 0)) continue;
    // One gym's machine or cable stack is not another's, so free weights speak
    // first and the rest only where there is nothing else.
    const free = ['barbell', 'dumbbell', 'kettlebell'].includes(implementOf(id, ex));
    (by[g] ||= []).push({ id, r: v / std, free });
  }
  const out = {};
  for (const [g, l] of Object.entries(by)) {
    const use = (l.some((x) => x.free) ? l.filter((x) => x.free) : l).sort((a, b) => b.r - a.r).slice(0, 2);
    out[g] = { score: Math.max(1, Math.min(120, Math.round((use.reduce((a, x) => a + x.r, 0) / use.length) * 50))), from: use.map((x) => x.id) };
  }
  return out;
}

// → { overall, change, band, muscles: [{ id, label, score, change, from }] } or
//   null without a bodyweight or a loaded set to go on.
export function strength({ sessions, profile }, now = Date.now()) {
  if (!(profile?.weight > 0)) return null;
  const a = scoresAt(sessions, profile, now), b = scoresAt(sessions, profile, now - 28 * 864e5);
  const muscles = TRACKED.filter((id) => a[id]).map((id) => ({ id, label: regionOf(id).label, ...a[id], change: b[id] ? a[id].score - b[id].score : null }))
    .sort((x, y) => y.score - x.score);
  if (!muscles.length) return null;
  const mean = (l) => Math.round(l.reduce((t, x) => t + x, 0) / l.length);
  // Compared over the same muscles, or adding a weak one would read as a loss.
  const both = muscles.filter((m) => m.change != null);
  const overall = mean(muscles.map((m) => m.score));
  return { overall, band: bandOf(overall), change: both.length ? mean(both.map((m) => m.change)) : null, muscles };
}
