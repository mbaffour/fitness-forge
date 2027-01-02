// ═══════════════════════════════════════════
//   FITNESS FORGE — What the graphs on Analytics are made of
//   Weeks from Monday, when in the day someone trains, and a weight in things
//   people can picture. Pure (tools/test-graphs.mjs).
// ═══════════════════════════════════════════

import { wasAt, nowAt, clockAt } from './zones.js';
const two = (n) => String(n).padStart(2, '0');
export const keyOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

// The last `n` weeks, oldest first, by the calendar: a week in which the clocks
// change is not 168 hours long.
export function weeksBack(n, now = nowAt()) {
  const m = new Date(now); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - (m.getDay() + 6) % 7);
  return Array.from({ length: n }, (_, i) => {
    const a = new Date(m), b = new Date(m); a.setDate(m.getDate() - (n - 1 - i) * 7); b.setDate(m.getDate() - (n - 2 - i) * 7);
    return { key: keyOf(a), from: a.getTime(), to: b.getTime() };
  });
}

const working = (e) => (e?.sets || []).filter((x) => x?.completed && !x.warmup);
export const liftedIn = (s) => (s?.exercises || []).reduce((t, e) => t + working(e).reduce((a, x) => a + (x.weight > 0 && x.reps > 0 ? x.weight * x.reps * (x.perSide ? 2 : 1) : 0), 0), 0);
const setsIn = (s) => (s?.workoutType === 'mobility' ? 0 : (s?.exercises || []).reduce((t, e) => t + working(e).length, 0));

// `days` is { 'YYYY-MM-DD': { min, trained } }, by the app's one rule for a
// training day. → [{ key, from, to, lifted (lbs), sets, min, days, names }]
export function byWeek({ sessions = [], days = {} }, n, now = nowAt()) {
  const out = weeksBack(n, now).map((w) => ({ ...w, lifted: 0, sets: 0, min: 0, days: 0, names: [] }));
  const at = (t) => (t >= out[0].from && t < out[n - 1].to ? out.findLast((w) => t >= w.from) : null);
  for (const s of sessions || []) {
    const w = at(wasAt(s?.date).getTime()); if (!w) continue;
    w.lifted += liftedIn(s); w.sets += setsIn(s);
    const name = String(s.workoutLabel || '').trim(); if (name && !w.names.includes(name)) w.names.unshift(name);   // sessions are newest first
  }
  for (const [k, d] of Object.entries(days)) { const w = at(new Date(`${k}T12:00`).getTime()); if (!w) continue; w.min += d.min || 0; if (d.trained) w.days++; }
  return out;
}
// The best finished week, once there are enough of them for "best" to mean
// something. A tie goes to the first to get there; -1 when there is none.
export function bestOf(list) {
  const l = list.map((v, i) => [Number(v) || 0, i]).filter(([v]) => v > 0); if (l.length < 4) return -1;
  const [top, i] = l.reduce((a, b) => (b[0] > a[0] ? b : a));
  return l.filter(([v]) => v === top).length > l.length / 3 ? -1 : i;   // most weeks the same: none of them is a record
}

// ── WHEN ────────────────────────────────────────────────────────────────────
export const PARTS = [['Early', 'before 8'], ['Morning', '8 to 12'], ['Afternoon', '12 to 5'], ['Evening', '5 to 9'], ['Late', 'after 9']];
const PART_WORDS = ['early mornings', 'mornings', 'afternoons', 'evenings', 'late nights'], DAY_WORDS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const partOf = (h) => (h < 4 ? 4 : h < 8 ? 0 : h < 12 ? 1 : h < 17 ? 2 : h < 21 ? 3 : 4);
// `times` are full timestamps; a bare day says nothing about the hour.
// → { grid[part][weekday], n, top, say } or null when there are too few.
export function whenOf(times, min = 6) {
  const grid = PARTS.map(() => Array(7).fill(0)); let n = 0;
  for (const x of times || []) {
    if (!/T\d\d:\d\d/.test(String(x))) continue;
    const d = wasAt(x); if (isNaN(d)) continue;
    grid[partOf(clockAt(x).getHours())][(d.getDay() + 6) % 7]++; n++;
  }
  if (n < min) return null;
  const top = Math.max(...grid.flat()), days = DAY_WORDS.map((_, i) => grid.reduce((a, r) => a + r[i], 0)), parts = grid.map((r) => r.reduce((a, b) => a + b, 0));
  // Only what clearly stands out is said.
  const lead = (l, share) => { const m = Math.max(...l), i = l.indexOf(m), next = Math.max(0, ...l.filter((_, k) => k !== i)); return m / n >= share && m > next ? i : -1; };
  const p = lead(parts, 0.45), d = lead(days, 0.24);
  const say = p >= 0 && d >= 0 ? `Mostly ${PART_WORDS[p]}, and ${DAY_WORDS[d]} more than any other day` : p >= 0 ? `Mostly ${PART_WORDS[p]}` : d >= 0 ? `${DAY_WORDS[d]} more than any other day` : 'No fixed time';
  return { grid, n, top, say, days, parts };
}

// ── A WEIGHT IN THINGS ──────────────────────────────────────────────────────
// Round figures: a concert grand is about 1,000 lb, a family car 4,000, a large
// African elephant 13,000.
const LIKE = [[13000, 'elephant'], [4000, 'car'], [1000, 'grand piano']];
export function likeOf(lbs) {
  const hit = LIKE.find(([w]) => lbs >= w * 0.95); if (!hit) return '';
  const k = lbs / hit[0], n = k < 3 ? Math.round(k * 2) / 2 : Math.round(k), half = n % 1 ? `${Math.floor(n)}½` : n.toLocaleString('en-US');
  return `about ${n === 1 ? (hit[1][0] === 'e' ? 'an' : 'a') : half} ${hit[1]}${n === 1 ? '' : 's'}`;
}

// How far a see-saw tips, in degrees, for so many sets on each side. Level at
// even, and never past 14 however lopsided.
export const tilt = (left, right) => (!(left + right) ? 0 : Math.max(-14, Math.min(14, Math.log2((right + 0.5) / (left + 0.5)) * 8)));
