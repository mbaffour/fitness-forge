// ═══════════════════════════════════════════
//   FITNESS FORGE — A month or a year, looked back on
//   Totals, records and most-trained muscles between two local days, beside
//   the same length of time before. Pure (tools/test-review.mjs).
// ═══════════════════════════════════════════

import { wasAt, nowAt } from './zones.js';
import { EXERCISES, regionOf, isStretch } from '../data/exercises.js';
import { loads } from './recovery.js';
import { inWorkouts, climbOf } from './past.js';
import { estimateOneRepMax } from './overload.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => { if (/^\d{4}-\d{2}-\d{2}$/.test(String(d))) return d; const x = wasAt(d); return Number.isFinite(x.getTime()) ? `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` : ''; };
const add = (k, n) => { const [y, m, d] = k.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n, 12)); };

// '2026-11' or '2026' → { from, to } as local days, `to` not included, and the
// name to show. The one before it is what it is compared with.
export function periodOf(id) {
  const [y, m] = String(id).split('-').map(Number);
  if (!(y > 1970 && y < 3000)) return null;
  if (!String(id).includes('-')) return { id: String(y), kind: 'year', from: `${y}-01-01`, to: `${y + 1}-01-01`, name: String(y), prev: String(y - 1), next: String(y + 1) };
  if (!(m >= 1 && m <= 12)) return null;
  const at = (n) => { const d = new Date(y, m - 1 + n, 1, 12); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  return { id: at(0), kind: 'month', from: `${at(0)}-01`, to: `${at(1)}-01`, name: new Date(y, m - 1, 1, 12).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), prev: at(-1), next: at(1) };
}

const working = (e) => (e?.sets || []).filter((x) => x?.completed && !x.warmup);
const e1 = (x) => (x.weight > 0 && !x.timed && x.reps >= 1 && x.reps <= 30 ? estimateOneRepMax(x.weight, x.reps) || 0 : 0);

function totals(data, from, to) {
  const inside = (d) => { const k = dayKey(d); return k >= from && k < to; };
  const logs = (data.workoutLog || []).filter((l) => l && l.type !== 'rest' && inside(l.date));
  const cardio = (data.cardioLog || []).filter((c) => c && inside(c.date)), active = (data.activityLog || []).filter((a) => a && inside(a.date)), hiit = (data.hiit || []).filter((h) => h && inside(h.date));
  const sessions = (data.sessions || []).filter((s) => s && inside(s.date));
  const days = new Set([...logs, ...cardio, ...active, ...hiit].map((x) => dayKey(x.date)));
  let sets = 0, reps = 0;
  for (const s of sessions) if (s.workoutType !== 'mobility') for (const e of s.exercises || []) for (const x of working(e)) { if (!x.drop) sets++; if (!x.timed) reps += num(x.reps); }
  const miles = cardio.reduce((a, c) => a + (num(c.distM) > 0 ? num(c.distM) / 1609.344 : num(c.distanceMiles)), 0) + inWorkouts(sessions).reduce((a, c) => a + num(c.distanceMiles), 0);
  const climbM = cardio.reduce((a, c) => a + climbOf(c), 0);
  const minutes = logs.reduce((a, l) => a + Math.min(300, num(l.duration)), 0) + cardio.reduce((a, c) => a + Math.min(600, num(c.durationMinutes)), 0) + active.reduce((a, c) => a + Math.min(600, num(c.durationMin)), 0) + hiit.reduce((a, h) => a + Math.min(240, num(h.mins)), 0);
  return { days: days.size, workouts: logs.length, active: cardio.length + active.length + hiit.length, minutes: Math.round(minutes), volume: logs.reduce((a, l) => a + num(l.totalVolume), 0), sets, reps, miles, climbM, sessions, logs, dayset: days };
}

// → null when nothing was done in the period. `through` is the last day to
// count, for one still running: it is then compared with the same number of
// days of the one before.
export function review(data, id, today = dayKey(new Date(nowAt()))) {
  const p = periodOf(id); if (!p || p.from > today) return null;
  const running = today < p.to, end = running ? add(today, 1) : p.to, q = periodOf(p.prev);
  const a = totals(data, p.from, end);
  if (!a.days && !(data.alsoDays || []).some((k) => k >= p.from && k < end)) return null;   // only a daily challenge: no active day, and still something
  let span = 0; for (let k = p.from; k < end && span < 400; k = add(k, 1)) span++;
  const cut = running ? add(q.from, span) : q.to, b = totals(data, q.from, cut < q.to ? cut : q.to);

  // The best set of each lift now, and what stood before the period began.
  const best = {}, before = {}, count = {}, first = {};
  for (const s of data.sessions || []) {
    const k = dayKey(s?.date); if (!k || k >= end) continue;
    for (const e of s.exercises || []) {
      if (!EXERCISES[e?.exId] || isStretch({ id: e.exId, ...EXERCISES[e.exId] })) continue;
      const w = working(e); if (!w.length) continue;
      if (k >= p.from) count[e.exId] = (count[e.exId] || 0) + 1;
      for (const x of w) {
        const v = e1(x); if (!v) continue;
        if (k >= p.from && (!first[e.exId] || k < first[e.exId].date || (k === first[e.exId].date && v > first[e.exId].v))) first[e.exId] = { v, set: x, date: k };
        if (k < p.from) before[e.exId] = Math.max(before[e.exId] || 0, v);
        else if (v > (best[e.exId]?.v || 0)) best[e.exId] = { v, set: x, date: k };
      }
    }
  }
  const lifts = Object.entries(best).map(([ex, x]) => ({ id: ex, name: EXERCISES[ex].name, times: count[ex], ...x, gain: before[ex] ? Math.round((x.v / before[ex] - 1) * 100) : null, record: !!before[ex] && x.v > before[ex] * 1.0001 }))
    .sort((x, y) => y.times - x.times || y.v - x.v);
  // The lift that went up most inside the period: its first day there against its
  // best one, done four times or more and three weeks apart (both a judgement).
  const climb = lifts.filter((l) => l.times >= 4 && first[l.id] && (Date.parse(l.date) - Date.parse(first[l.id].date)) >= 21 * 864e5 && l.v >= first[l.id].v * 1.05 && first[l.id].set.weight > 0)
    .map((l) => ({ id: l.id, name: l.name, from: first[l.id], to: { v: l.v, set: l.set, date: l.date }, pct: Math.round((l.v / first[l.id].v - 1) * 100) })).sort((x, y) => y.pct - x.pct)[0] || null;
  const sum = {};
  for (const { t, load } of loads({ sessions: a.sessions, exercises: EXERCISES, flat: true })) for (const [g, n] of Object.entries(load)) if (t) sum[g] = (sum[g] || 0) + n;
  const muscles = Object.entries(sum).sort((x, y) => y[1] - x[1]).map(([g, n]) => ({ id: g, label: regionOf(g)?.label || g, sets: Math.round(n) })).filter((m) => m.sets > 0);
  const top = Object.entries(count).sort((x, y) => y[1] - x[1])[0];
  // Active days for each month (a year) or each week-row (a month).
  const bars = p.kind === 'year' ? Array.from({ length: 12 }, (_, i) => ({ label: 'JFMAMJJASOND'[i], n: [...a.dayset].filter((k) => Number(k.slice(5, 7)) === i + 1).length })) : null;
  const biggest = a.logs.filter((l) => num(l.totalVolume) > 0).sort((x, y) => num(y.totalVolume) - num(x.totalVolume))[0] || null;
  // Sets, muscles and lifts come from the detailed log, which keeps the newest
  // workouts only; say so when the period reaches further back than it does.
  const detailed = (data.sessions || []).reduce((m, s) => { const k = dayKey(s?.date); return k && k < m ? k : m; }, '9999');
  const partial = a.logs.some((l) => l.totalVolume > 0 && dayKey(l.date) < detailed);
  const { sessions, logs, dayset, ...now } = a, was = b.days ? { days: b.days, workouts: b.workouts, active: b.active, minutes: b.minutes, volume: b.volume, sets: b.sets, miles: b.miles } : null;
  return { period: p, running, end, climb, before: { from: q.from, to: cut < q.to ? cut : q.to }, span, now, was, trainedOn: [...dayset].sort(), lifts, records: lifts.filter((l) => l.record).sort((x, y) => y.gain - x.gain), muscles, favourite: top ? { id: top[0], name: EXERCISES[top[0]].name, times: top[1] } : null, bars, biggest: biggest ? { label: biggest.label, volume: num(biggest.totalVolume), date: dayKey(biggest.date) } : null, partial };
}

// Every month and year with something in it, newest first.
export function periodsWith(data) {
  const months = new Set();
  for (const l of [...(data.workoutLog || []), ...(data.cardioLog || []), ...(data.activityLog || []), ...(data.hiit || [])]) { const k = dayKey(l?.date); if (k && periodOf(k.slice(0, 7))) months.add(k.slice(0, 7)); }
  for (const k of data.alsoDays || []) if (periodOf(String(k).slice(0, 7))) months.add(k.slice(0, 7));
  const m = [...months].sort().reverse();
  return { months: m, years: [...new Set(m.map((x) => x.slice(0, 4)))] };
}

// ── AS A STORY ──────────────────────────────────────────────────────────────
// The same period told one thing at a time: which parts there are, and what each
// says. Only what is good news or plain fact; nothing is compared with a better
// year, and bodyweight is not in it, since it is made to be shown to others.
export const STORY_DAYS = 8;   // fewer than this is not a story yet (a judgement)
export function storyOf(r, moves = [], did = [], took = [], counted = null) {
  if (!r || r.now.days < STORY_DAYS) return [];
  const out = [{ k: 'days', n: r.now.days, on: r.trainedOn, span: r.span, from: r.period.from }], best = r.bars && r.bars.reduce((m, b, i) => (b.n > (r.bars[m]?.n || 0) ? i : m), 0);
  out.push({ k: 'time', minutes: r.now.minutes, bars: r.bars, best, workouts: r.now.workouts, active: r.now.active });
  if (r.now.volume >= 1000) out.push({ k: 'lifted', lbs: r.now.volume, sets: r.now.sets });
  if (r.muscles.length > 2) out.push({ k: 'muscles', top: r.muscles.slice(0, 3) });
  if (r.climb) out.push({ k: 'climb', ...r.climb, records: r.records.length });
  if (r.favourite?.times >= 4) out.push({ k: 'often', ...r.favourite, others: r.lifts.filter((l) => l.id !== r.favourite.id).slice(0, 3) });
  if (counted) out.push({ k: 'count', ...counted });
  // Finished ones, or enough tries of them to be worth a page (a judgement).
  if (took.some((x) => x.done) || took.reduce((a, x) => a + x.n, 0) >= 3) out.push({ k: 'took', l: took.slice(0, 4), more: Math.max(0, took.length - 4), n: took.length });
  const other = did.filter((x) => x.n > 0); if (other.reduce((a, x) => a + x.n, 0) >= 4 && (other.length > 1 || !moves.length)) out.push({ k: 'did', lift: r.now.workouts > 0, l: other.slice(0, 4), more: Math.max(0, other.length - 4) });
  const far = moves.filter((m) => m.distM > 0 && m.sec > 0);
  if (far.length > 1) out.push({ k: 'moves', n: far.length, distM: far.reduce((a, m) => a + m.distM, 0), climbM: r.now.climbM || 0, long: far.reduce((a, m) => (m.distM > a.distM ? m : a)), kinds: [...new Set(far.map((m) => m.kind))] });
  return [...out, { k: 'end' }];
}
