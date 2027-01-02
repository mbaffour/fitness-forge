// ═══════════════════════════════════════════
//   FITNESS FORGE — Muscle recovery
//   How ready each muscle is, 0–100 %, worked out from the logs. Pure: no DOM,
//   no state; the caller passes the logs in (tools/test-recovery.mjs).
//
//   It is an ESTIMATE from sets, effort and time, and the app says so. Nothing
//   here measures a muscle. The shape follows what is well established: harder
//   and higher-volume work takes longer, big muscles longer than small ones,
//   most of it back within two to three days.
// ═══════════════════════════════════════════

import { packOf } from './ruck.js';
import { here, nowAt } from './zones.js';
import { REGIONS, subOf, isStretch, cardioOf } from '../data/exercises.js';

const HOUR = 36e5;
export const FRESH = 90, NEARLY = 60;

// Hours to full recovery after a hard session for that muscle.
const HOURS = {
  quads: 72, hamstrings: 72, glutes: 72, back: 72, lower_back: 72, adductors: 66,
  chest: 66, shoulders: 54, traps: 54, triceps: 48, biceps: 48,
  calves: 42, forearms: 36, core: 36, obliques: 36, neck: 36,
};
const WINDOW = 5 * 24 * HOUR;       // nothing older can still count

// How tired n hard sets leave a muscle (0–1): 3 sets about half, 10 sets nearly
// all the way. It saturates, so a marathon session cannot take a week to clear.
const peakOf = (n) => 1 - Math.exp(-n / 4.2);

// A light session clears sooner than a hard one.
const spanOf = (id, peak) => (HOURS[id] || 48) * (0.45 + 0.55 * peak) * HOUR;

// Reps left in reserve, when it was logged: to failure costs more, easy less.
function effortOf(set) {
  const r = set?.rir;
  if (!Number.isFinite(r)) return 1;
  return r <= 0 ? 1.25 : r === 1 ? 1.1 : r === 2 ? 1 : r === 3 ? 0.85 : 0.7;
}

// Endurance work, as hard sets per ten minutes. Walking is left out: it helps.
const CARDIO = [
  // First, or a hand cycle would be taken for a bike.
  [/wheelchair|hand ?cycl|^(push|hand)? ?(push|hand)$/i, { shoulders: 1, triceps: 0.8, chest: 0.6, back: 0.4, biceps: 0.3 }],
  [/run|jog|sprint|treadmill|tempo/i, { quads: 0.8, calves: 1, hamstrings: 0.7, glutes: 0.5 }],
  [/\bruck/i,                         { quads: 0.6, calves: 0.6, glutes: 0.6, traps: 0.3, lower_back: 0.3 }],
  [/hik|stair/i,                      { quads: 0.6, calves: 0.6, glutes: 0.6 }],
  [/bike|cycl|ride|spin/i,            { quads: 0.7, glutes: 0.4, hamstrings: 0.3 }],
  [/\brow/i,                           { back: 0.7, quads: 0.5, hamstrings: 0.4 }],
  [/swim/i,                           { back: 0.6, shoulders: 0.6 }],
  // Sports: stop, start and turn, so the legs again, a little under a run.
  [/soccer|football|rugby|hockey|lacrosse/i, { quads: 0.7, hamstrings: 0.7, calves: 0.8, glutes: 0.5, adductors: 0.5 }],
  [/basketball|volleyball|handball|netball/i, { quads: 0.7, calves: 0.8, glutes: 0.4, hamstrings: 0.4 }],
  [/tennis|badminton|squash|padel|pickleball/i, { quads: 0.5, calves: 0.6, glutes: 0.4, shoulders: 0.3, forearms: 0.4 }],
  [/box|martial|judo|karate|wrestl/i, { shoulders: 0.7, core: 0.4, calves: 0.4 }],
  [/\b(climb|boulder)(ing)?\b/i,     { forearms: 1, back: 0.7, biceps: 0.5, core: 0.3 }],
  [/\bski|snowboard|skat/i,           { quads: 0.7, glutes: 0.5, hamstrings: 0.3, adductors: 0.4 }],
  [/danc/i,                           { calves: 0.5, quads: 0.4 }],
];
// What is carried makes it harder; by how much is a judgement.
const carried = (e) => { const p = packOf(e); return p ? Math.min(1.6, 0.9 + p / 100) : 1; };
// How hard an activity was, as the person logged it.
const HARD = { Low: 0.6, Moderate: 1, High: 1.25, Max: 1.5 };

const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const timeOf = (d) => {
  const s = String(d || '');
  // A date with no time is a local day; noon keeps it on that day everywhere.
  const t = new Date(isDay(s) ? `${s}T12:00:00` : s).getTime();
  return Number.isFinite(t) ? t : null;
};

// Each session as { t, load: { region: hard sets } }, newest or not.
// `flat` counts every hard set as one, for weekly totals.
export function loads({ sessions = [], cardioLog = [], activityLog = [], extra = [], exercises = {}, flat = false } = {}) {
  const out = [];
  for (const s of sessions || []) {
    // Counted by the week it goes by the clock there; how long ago it was does not.
    const t = flat && s?.date ? here(s.date) : timeOf(s?.date);
    if (t == null || Number.isNaN(t)) continue;
    const load = {};
    for (const e of s.exercises || []) {
      const ex = exercises[e?.exId] ? { id: e.exId, ...exercises[e.exId] } : null;
      if (!ex || isStretch(ex)) continue;
      // Cardio inside a workout asks what the same minutes of it do anywhere
      // else, and is no set for a muscle when those are being counted.
      const c = cardioOf(e.exId);
      if (c) {
        const min = flat ? 0 : Math.min(240, (e.sets || []).reduce((a, st) => a + (st?.completed && st.timed ? Number(st.seconds) || 0 : 0), 0) / 60);
        for (const [g, k] of Object.entries((min > 0 && CARDIO.find(([re]) => re.test(c.as))?.[1]) || {})) load[g] = (load[g] || 0) + k * (min / 10);
        continue;
      }
      const n = (e.sets || []).reduce((a, st) => a + (st?.completed && !st.warmup ? (flat ? 1 : effortOf(st)) * (st.drop ? 0.5 : 1) : 0), 0);
      if (!n) continue;
      const main = subOf(ex);
      if (main) load[main] = (load[main] || 0) + n;
      // A muscle that helps does about half the work.
      for (const g of new Set((ex.groups || []).slice(1))) if (g !== main) load[g] = (load[g] || 0) + n * 0.5;
    }
    if (Object.keys(load).length) out.push({ t, load, lifted: true });
  }
  for (const c of cardioLog || []) {
    const t = timeOf(c?.date), kind = `${c?.activity || ''} ${c?.type || ''}`;
    const min = Math.min(240, Number(c?.durationMinutes) || (Number(c?.timeSec) || 0) / 60);
    const map = CARDIO.find(([re]) => re.test(kind))?.[1];
    if (t == null || !map || !(min > 0)) continue;
    const h = Object.hasOwn(HARD, c.intensity) ? HARD[c.intensity] : 1, load = {};
    for (const [g, k] of Object.entries(map)) load[g] = k * h * carried(c) * (min / 10);
    out.push({ t, load, lifted: false, day: isDay(c.date) });
  }
  for (const a of activityLog || []) {
    const t = timeOf(a?.date), min = Math.min(240, Number(a?.durationMin) || 0), name = `${a?.type || ''} ${a?.type === 'Custom' ? String(a?.notes || '').split(' · ')[0] : ''}`;   // its name, not what was written about it
    const map = CARDIO.find(([re]) => re.test(name))?.[1];
    if (t == null || !map || !(min > 0)) continue;
    const k = Object.hasOwn(HARD, a.intensity) ? HARD[a.intensity] : 1, load = {};
    for (const [g, x] of Object.entries(map)) load[g] = x * k * carried(a) * (min / 10);
    out.push({ t, load, lifted: false, day: isDay(a.date) });
  }
  // HIIT and daily challenges, already counted as hard sets of each exercise.
  for (const x of extra || []) {
    const t = timeOf(x?.date), load = {}; if (t == null) continue;
    for (const [id, k] of Object.entries(x.sets || {})) {
      const ex = Object.hasOwn(exercises, id) ? { id, ...exercises[id] } : null, n = Math.min(20, Number(k) || 0); if (!ex || !(n > 0) || isStretch(ex)) continue;
      const main = subOf(ex); if (main) load[main] = (load[main] || 0) + n;
      for (const g of new Set((ex.groups || []).slice(1))) if (g !== main) load[g] = (load[g] || 0) + n * 0.5;
    }
    if (Object.keys(load).length) out.push({ t, load, lifted: false, day: isDay(x.date) });
  }
  return out;
}

// → [{ id, label, pct, status, last, readyAt }] for every region, in body order.
//   last    — when it was last trained directly or as a helper (ms), or null
//   readyAt — when it is expected to be fresh again (ms), or null if it is now
export function recovery(logs, now = Date.now()) {
  // A day with no time counts from noon. Before noon today that is still to
  // come, and the match you just played would not count, so it is now instead.
  const list = loads(logs).map((x) => (x.day && x.t > now && x.t - now < 12 * 36e5 ? { ...x, t: now } : x)), adjust = logs?.adjust || {};
  return REGIONS.map(({ id, label }) => {
    let last = null;
    const live = [];
    // The person's own word for a muscle beats the estimate from that moment:
    // "fresh" clears what came before it, "sore" tires it as a hard day would.
    const said = Object.hasOwn(adjust, id) && adjust[id].t <= now && now - adjust[id].t < WINDOW ? adjust[id] : null;
    if (said?.to === 'sore') live.push({ t: said.t, peak: 0.75, span: spanOf(id, 0.75) });
    for (const { t, load, lifted } of list) {
      const n = load[id];
      if (!n || t > now) continue;
      if (lifted && n >= 1 && (last == null || t > last)) last = t;
      if (now - t < WINDOW && !(said && t <= said.t)) { const peak = peakOf(n); live.push({ t, peak, span: spanOf(id, peak) }); }
    }
    // Sessions stack: what the second one finds is already partly tired.
    const at = (when) => Math.round(100 * live.reduce((left, x) => {
      const k = Math.max(0, 1 - (when - x.t) / x.span);
      return left * (1 - x.peak * k ** 1.2);
    }, 1));
    const pct = at(now);
    let readyAt = null;
    if (pct < FRESH) for (let h = 1; h <= 120; h++) if (at(now + h * HOUR) >= FRESH) { readyAt = now + h * HOUR; break; }
    return { id, label, pct, status: statusOf(pct), last, readyAt, said: said?.to || null };
  });
}

export const statusOf = (pct) => (pct >= FRESH ? 'fresh' : pct >= NEARLY ? 'nearly' : 'tired');

// "Fresh" / "Ready tomorrow" / "Ready in 2 days", for a person to read.
export function readyText(r, now = Date.now()) {
  if (!r?.readyAt) return 'Fresh';
  const h = (r.readyAt - now) / HOUR;
  if (h <= 12) return `Ready in ${Math.max(1, Math.round(h))} h`;
  const day = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const days = Math.round((day(r.readyAt) - day(now)) / (24 * HOUR));
  return days <= 0 ? 'Ready tonight' : days === 1 ? 'Ready tomorrow' : `Ready in ${days} days`;
}

export function lastText(r, now) {
  if (!r?.last) return 'Not trained yet';
  const day = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const n = Math.round((day(now === undefined ? nowAt() : now) - day(now === undefined ? here(r.last) : r.last)) / (24 * HOUR));
  return n <= 0 ? 'Trained today' : n === 1 ? 'Trained yesterday' : n < 60 ? `Trained ${n} days ago` : 'Not trained lately';
}

// Freshest first; between equals, the big muscles people plan around first.
const ORDER = ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps', 'core', 'calves', 'traps', 'forearms', 'lower_back', 'obliques', 'adductors', 'neck'];
export const byFreshness = (rec) => rec.slice().sort((a, b) => b.pct - a.pct || ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

// ── WHAT TO TRAIN NEXT ──────────────────────────────────────────────────────
// Muscles that belong in one session. The freshest set wins; between equals,
// the one left longest. A set with a tired main muscle is not offered, and a
// tired helper is dropped from the one that is.
const SPLITS = [
  { id: 'push',  label: 'Push',       main: ['chest', 'shoulders'], also: ['triceps'] },
  { id: 'pull',  label: 'Pull',       main: ['back', 'biceps'],     also: ['traps', 'forearms'] },
  { id: 'legs',  label: 'Legs',       main: ['quads', 'hamstrings', 'glutes'], also: ['calves'] },
  { id: 'arms',  label: 'Arms',       main: ['biceps', 'triceps'],  also: ['forearms'], weight: -20 },
  { id: 'core',  label: 'Core',       main: ['core', 'obliques'],   also: ['lower_back'], weight: -30 },
];

// `need` (muscle → 0–1, how far behind this week) tips it between fresh ones.
export function freshSplit(rec, now = Date.now(), need = {}) {
  const by = Object.fromEntries(rec.map((r) => [r.id, r]));
  const days = (id) => (by[id]?.last ? Math.min(7, (now - by[id].last) / (24 * HOUR)) : 7);
  const scored = SPLITS.map((s, i) => {
    const pct = Math.min(...s.main.map((id) => by[id]?.pct ?? 100));
    const rest = s.main.reduce((a, id) => a + days(id), 0) / s.main.length;
    const behind = s.main.reduce((a, id) => a + (need[id] || 0), 0) / s.main.length;
    return { ...s, pct, score: pct + rest * 1.5 + behind * 30 + (s.weight || 0) - i * 0.01 };
  }).filter((s) => s.pct >= 80).sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best) return null;
  return { id: best.id, label: best.label, muscles: [...best.main, ...best.also.filter((id) => (by[id]?.pct ?? 100) >= 80)] };
}
