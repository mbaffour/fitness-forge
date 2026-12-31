// ═══════════════════════════════════════════
//   FITNESS FORGE — Check-ins that move the sets
//   After a workout the person says how it was and what was still sore. Here
//   that becomes one set more or less for a muscle next time, and, when lifts
//   are going backwards, the offer of an easier week. Everything is worked out
//   from the sessions each time, never stored (tools/test-checkin.mjs).
//
//   session.feel = { load: 1 could do more | 0 about right | -1 too much,
//                    sore: [muscle ids still sore when it started] }
// ═══════════════════════════════════════════

import { EXERCISES, cardioOf } from '../data/exercises.js';
import { estimateOneRepMax } from './overload.js';

const DAY = 864e5;
const mainOf = (id) => (cardioOf(id) ? null : EXERCISES[id]?.groups?.[0] || null);
const hard = (e) => (e?.sets || []).filter((x) => x?.completed && !x.warmup && !x.drop);
const timeOf = (s) => new Date(s?.date).getTime();
export const isEasy = (s) => !!(s?.easy || s?.programDeload);

// Main muscles a session trained, most sets first.
export function trainedIn(s) {
  const n = {};
  for (const e of s?.exercises || []) { const g = mainOf(e?.exId), k = hard(e).length; if (g && k) n[g] = (n[g] || 0) + k; }
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([g]) => g);
}
// Those of them trained in the ten days before, so still-sore makes sense.
export function couldBeSore(s, sessions) {
  const t = timeOf(s), before = new Set();
  for (const x of sessions || []) { const d = t - timeOf(x); if (d > 6 * 36e5 && d <= 10 * DAY) trainedIn(x).forEach((g) => before.add(g)); }
  return trainedIn(s).filter((g) => before.has(g));
}
export function cleanFeel(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) return null;
  const load = [1, 0, -1].includes(f.load) ? f.load : null, sore = Array.isArray(f.sore) ? [...new Set(f.sore)].filter((g) => typeof g === 'string' && /^[a-z_]{1,24}$/.test(g)).slice(0, 12) : [];
  return load == null && !sore.length ? null : { load, sore };
}

// → { muscle: sets to add or take away }, from the last six weeks of check-ins.
// A muscle moves by one at a time and at most once in five days, so training it
// twice a week does not count one good week twice. It stops at two fewer and
// three more, and starts again after an easy week.
const LO = -2, HI = 3;
export function setChanges(sessions, { now = Date.now(), since = 0 } = {}) {
  const out = {}, moved = {};
  const list = (sessions || []).filter((s) => { const t = timeOf(s); return cleanFeel(s?.feel) && !isEasy(s) && t <= now && now - t <= 42 * DAY && t >= since; }).sort((a, b) => timeOf(a) - timeOf(b));
  for (const s of list) {
    const t = timeOf(s), f = cleanFeel(s.feel);
    for (const g of trainedIn(s)) {
      const by = f.sore.includes(g) || f.load === -1 ? -1 : f.load === 1 ? 1 : 0;
      if (!by || t - (moved[g] ?? -Infinity) < 5 * DAY - 6 * 36e5) continue;
      out[g] = Math.max(LO, Math.min(HI, (out[g] || 0) + by)); moved[g] = t;
    }
  }
  for (const g of Object.keys(out)) if (!out[g]) delete out[g];
  return out;
}

// The changes put into a list about to be trained. More goes to the exercise
// with the fewest sets, up to five; less comes from the end, down to two. A
// session grows by three sets at most, and a muscle already at the top of its
// weekly range (`room`: { muscle: sets left }) does not grow.
export function applySets(list, changes, { max = 3, room = null } = {}) {
  const out = (list || []).map((e) => ({ ...e })), did = {}, n = (e) => parseInt(e.sets) || 3;
  let grown = 0;
  for (const [g, by] of Object.entries(changes || {})) {
    const mine = out.filter((e) => mainOf(e.id) === g);
    for (let k = 0; k < Math.abs(by) && mine.length; k++) {
      if (by > 0) {
        if (grown >= max || (room && (room[g] ?? 1) <= k)) break;
        const e = mine.slice().sort((a, b) => n(a) - n(b))[0];
        if (n(e) >= 5) break;
        e.sets = String(n(e) + 1); grown++; did[g] = (did[g] || 0) + 1;
      } else {
        const e = mine.slice().reverse().sort((a, b) => n(b) - n(a)).find((x) => n(x) > 2);
        if (!e) break;
        e.sets = String(n(e) - 1); did[g] = (did[g] || 0) - 1;
      }
    }
  }
  return { list: out, changed: Object.entries(did).map(([id, by]) => ({ id, by })) };
}

// An easy week keeps the lifts and the weights and drops about four sets in ten.
export const easySets = (list) => (list || []).map((e) => ({ ...e, sets: String(Math.max(1, Math.ceil((parseInt(e.sets) || 3) * 0.6))) }));

// ── A BREAK ─────────────────────────────────────────────────────────────────
// Two weeks without a workout. `away` is the days since the last one while it
// lasts, `since` when training started again (now, while still away), and
// `days` how long the break was. Stretching does not end a break, and someone
// who has trained twice has nothing to come back to.
export const BREAK = 14;
export function breakNow(sessions, now = Date.now()) {
  const t = [...new Set((sessions || []).filter((s) => s && s.workoutType !== 'mobility').map(timeOf).filter((x) => x > 0 && x <= now))].sort((a, b) => a - b);
  if (t.length < 3) return null;
  const gap = (a, b) => Math.floor((b - a) / DAY), away = gap(t.at(-1), now);
  if (away >= BREAK) return { away, since: now, days: away };
  for (let i = t.length - 1; i > 1; i--) if (gap(t[i - 1], t[i]) >= BREAK) return { away: 0, since: t[i], days: gap(t[i - 1], t[i]) };
  return null;
}
const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
export const sayGap = (days) => (days < 63 ? `${COUNT[Math.max(1, Math.floor(days / 7))]} week${days < 14 ? '' : 's'}` : days < 365 ? `${COUNT[Math.min(11, Math.floor(days / 30.4))]} months` : days < 730 ? 'over a year' : `over ${COUNT[Math.min(11, Math.floor(days / 365))]} years`);

// ── WHEN TO OFFER ONE ───────────────────────────────────────────────────────
// Not by the calendar: only when two or more lifts, and at least half of those
// done often enough to judge, were both of the last two times clearly below
// their best of the six weeks before, or when "too much" was the answer in
// three of the last four check-ins. Lifts that are lighter because someone has
// just come back are not going backwards, so nothing before a break counts.
export function wantsEasyWeek(sessions, { now = Date.now(), since = 0 } = {}) {
  since = Math.max(since, breakNow(sessions, now)?.since || 0);
  const list = (sessions || []).filter((s) => { const t = timeOf(s); return t <= now && now - t <= 42 * DAY && t >= since; }).sort((a, b) => timeOf(a) - timeOf(b));
  if (list.some((s) => isEasy(s) && now - timeOf(s) < 14 * DAY)) return null;
  const by = {};
  for (const s of list) for (const e of s.exercises || []) {
    const best = Math.max(0, ...hard(e).filter((x) => x.weight > 0 && !x.timed && x.reps >= 1 && x.reps <= 15).map((x) => estimateOneRepMax(x.weight, x.reps) || 0));
    if (best > 0 && EXERCISES[e.exId]) (by[e.exId] ||= []).push({ t: timeOf(s), best });
  }
  let judged = 0; const down = [];
  for (const [id, h] of Object.entries(by)) {
    if (h.length < 4 || now - h.at(-1).t > 10 * DAY) continue;
    judged++;
    const peak = Math.max(...h.slice(0, -2).map((x) => x.best)), last = h.slice(-2);
    if (last.every((x) => x.best < peak * 0.96)) down.push({ id, by: Math.round((1 - Math.max(...last.map((x) => x.best)) / peak) * 100) });
  }
  if (down.length >= 2 && down.length * 2 >= judged) return { why: 'drop', lifts: down.sort((a, b) => b.by - a.by) };
  const said = list.map((s) => cleanFeel(s.feel)).filter((f) => f?.load != null).slice(-4);
  if (said.length === 4 && said.filter((f) => f.load === -1).length >= 3) return { why: 'said', n: said.filter((f) => f.load === -1).length };
  return null;
}
