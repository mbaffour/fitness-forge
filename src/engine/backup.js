// ═══════════════════════════════════════════
//   What a backup file holds, how it differs from what is in the app, and the
//   two brought together. Everything here takes a file as a stranger's: it is
//   read, counted and joined, and store.js still cleans every field when the
//   app starts on the result. Pure; tools/test-backup.mjs.
// ═══════════════════════════════════════════
import { recordsIn } from './lifts.js';
import { joinCycles } from './cycle.js';
import { joinHabits } from './habits.js';

const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) : []);
const map = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const str = (v) => String(v ?? '');
const day = (v) => { const s = str(v); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const time = (v) => { const t = Date.parse(str(v)); return Number.isFinite(t) ? t : 0; };

// What makes two entries the same one. The number an entry was given is only
// unique on the phone that made it, so it is the moment that counts.
const SAME = {
  workoutLog: (x) => str(x.date), sessions: (x) => str(x.date),
  cardioLog: (x) => `${str(x.date)}|${str(x.type)}|${str(x.activity)}`, activityLog: (x) => `${str(x.date)}|${str(x.type)}|${str(x.id)}`,
  bodyLog: (x) => day(x.date), sleepLog: (x) => `${day(x.date)}|${x.nap ? `nap ${str(x.bedtime)}` : ''}`,
  fastingLog: (x) => str(x.startTime || x.date), metricLog: (x) => `${str(x.metric)}|${str(x.date)}|${str(x.value)}`,
  savedWorkouts: (x) => str(x.name).toLowerCase(), mates: (x) => str(x.name).toLowerCase(), people: (x) => str(x.name).toLowerCase(), meals: (x) => str(x.name).toLowerCase(), myPlans: (x) => str(x.id),
  gymProfiles: (x) => str(x.name).toLowerCase(), gear: (x) => str(x.name).toLowerCase(), achievements: (x) => str(x.id), challengesPast: (x) => `${str(x.id)}|${str(x.at)}`, coachPast: (x) => `${str(x.coach?.goal)}|${str(x.coach?.startedAt)}`,
};
// What someone would miss, in their words, and in the order it is told.
const TOLD = [['workoutLog', 'workout'], ['cardioLog', 'run or ride', 'runs and rides'], ['activityLog', 'other activity', 'other activities'], ['nutritionLog', 'day of food', 'days of food'], ['sleepLog', 'night of sleep', 'nights of sleep'], ['bodyLog', 'check-in'], ['fastingLog', 'fast'], ['metricLog', 'measurement']];
const food = (x) => arr(x.entries).length > 0 || Number(x.water) > 0;
const told = (s, k) => (k === 'nutritionLog' ? arr(s?.[k]).filter(food) : arr(s?.[k]));
const keyOf = (k) => (k === 'nutritionLog' ? (x) => day(x.date) : SAME[k]);

/** Reads a file's text. Null when it is not one of ours. */
export function readBackup(text) {
  let s = null; try { s = JSON.parse(text); } catch { return null; }
  if (!s || typeof s !== 'object' || Array.isArray(s) || !s.onboarded) return null;
  const at = Number(s.madeAt), last = Math.max(0, ...['workoutLog', 'cardioLog', 'activityLog'].flatMap((k) => arr(s[k]).map((x) => time(x.date))));
  return { state: s, at: at > 1.5e12 && at < 4e12 ? at : 0, last, photos: arr(s.photos).length, name: typeof s.profile?.name === 'string' ? s.profile.name : '', counts: counts(s) };
}
export const counts = (s) => Object.fromEntries(TOLD.map(([k]) => [k, told(s, k).length]));
/** "214 workouts, 31 runs and rides and 40 days of food". */
export function inWords(c, most = 3) {
  const l = TOLD.filter(([k]) => c[k] > 0).slice(0, most).map(([k, one, many]) => `${c[k].toLocaleString('en-US')} ${c[k] === 1 ? one : many || `${one}s`}`);
  return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || '';
}
export const total = (c) => Object.values(c).reduce((a, n) => a + n, 0);
/** What `a` has that `b` has not, counted. */
export function onlyIn(a, b) {
  return Object.fromEntries(TOLD.map(([k]) => {
    if (k === 'nutritionLog') { const has = new Map(told(b, k).map((d) => [day(d.date), d])); return [k, told(a, k).filter((d) => { const o = has.get(day(d.date)); return !o || moreFood(o, d).length; }).length]; }
    const has = new Set(told(b, k).map(keyOf(k))); return [k, told(a, k).filter((x) => !has.has(keyOf(k)(x))).length];
  }));
}
const bite = (e) => `${str(e.meal)}|${str(e.name)}|${str(e.calories)}|${str(e.time)}`;
// A day from long ago is one entry for everything: either all of it is there, or nothing more is.
const folded = (d) => arr(d?.entries).some((e) => e?.sum);
function moreFood(has, x) { if (arr(has.entries).length && arr(x.entries).length && (folded(has) || folded(x))) return []; const n = new Map(); for (const e of arr(has.entries)) n.set(bite(e), (n.get(bite(e)) || 0) + 1); return arr(x.entries).filter((e) => { const c = n.get(bite(e)) || 0; if (c) n.set(bite(e), c - 1); return !c; }); }

const CAP = { workoutLog: 3000, cardioLog: 2500, activityLog: 2500, sleepLog: 2500, fastingLog: 1500, savedWorkouts: 50, meals: 60, myPlans: 20, mates: 5, people: 20 };
const DATED = new Set(['workoutLog', 'sessions', 'cardioLog', 'activityLog', 'bodyLog', 'sleepLog', 'metricLog', 'fastingLog', 'nutritionLog']);
/** Everything in `base`, with what only `more` has. Plan, settings and anything there is one of are `base`'s. */
export function together(base, more) {
  const out = { ...base }, moved = new Map();
  for (const [k, same] of Object.entries(SAME)) {
    const mine = arr(base[k]), has = new Set(mine.map(same)), ids = new Set(mine.map((x) => x.id)), next = [];
    for (const x of arr(more[k])) {
      if (has.has(same(x))) continue; has.add(same(x));
      let y = x;
      // Two things under one number: this one gets another, and its set log with it.
      if (k !== 'achievements' && k !== 'challengesPast' && x.id != null && ids.has(x.id)) { let id = Number(x.id); if (Number.isFinite(id)) { while (ids.has(id)) id++; } else id = `${str(x.id).slice(0, 40)}_2`; if (k === 'gear') moved.set(x.id, id); y = { ...x, id }; if (y.routeKept) delete y.routeKept; }
      ids.add(y.id); next.push(y);
    }
    out[k] = [...mine, ...next];
  }
  // Shoes under another number, and one name for the same pair on both phones.
  const pair = new Map(arr(more.gear).map((g) => [g.id, moved.get(g.id) ?? arr(out.gear).find((x) => SAME.gear(x) === SAME.gear(g))?.id])), old = new Set(arr(base.cardioLog));
  out.cardioLog = out.cardioLog.map((x) => (old.has(x) || x.gear == null || !pair.get(x.gear) ? x : { ...x, gear: pair.get(x.gear) }));
  const days = new Map(arr(base.nutritionLog).map((d) => [day(d.date), d]));
  for (const d of arr(more.nutritionLog)) {
    const o = days.get(day(d.date)); if (!o || (folded(o) && arr(d.entries).length && !folded(d))) { days.set(day(d.date), d); continue; }
    const add = moreFood(o, d); if (!add.length && !(Number(d.water) > Number(o.water || 0))) continue;
    const n = { ...o, entries: [...arr(o.entries), ...add], water: Math.max(Number(o.water) || 0, Number(d.water) || 0) }, taken = new Set();
    n.entries = n.entries.map((e, i) => { let id = Number(e.id) || i + 1; while (taken.has(id)) id++; taken.add(id); return id === e.id ? e : { ...e, id }; });
    for (const m of ['calories', 'protein', 'carbs', 'fat']) n[m] = Math.round(n.entries.reduce((a, e) => a + (Number(e[m]) || 0), 0) * 10) / 10;
    if (n.totals) n.totals = Object.fromEntries(['calories', 'protein', 'carbs', 'fat'].map((m) => [m, n[m]]));
    days.set(day(d.date), n);
  }
  out.nutritionLog = [...days.values()];
  for (const k of DATED) out[k].sort((a, b) => time(b.startTime || b.date) - time(a.startTime || a.date) || (a.nap ? 1 : 0) - (b.nap ? 1 : 0));
  for (const [k, n] of Object.entries(CAP)) if (out[k]?.length > n) out[k] = out[k].slice(0, n);
  for (const k of ['customExercises', 'metricDefs', 'exNotes', 'exRest', 'exPrefs', 'eased', 'hurts', 'recoveryAdj']) out[k] = { ...map(more[k]), ...map(base[k]) };
  out.prs = { ...map(base.prs) };
  for (const [id, r] of Object.entries(map(more.prs))) if (!Object.hasOwn(out.prs, id) || Number(r?.e1rm) > (Number(out.prs[id]?.e1rm) || 0)) out.prs[id] = r;
  // On a phone that knew nothing, every first set looked like a record.
  const kept = new Set(arr(base.sessions));
  if (out.sessions.length < 400) out.sessions = out.sessions.map((s) => (kept.has(s) || !Array.isArray(s.prExIds) ? s : { ...s, prExIds: recordsIn(s, out.sessions) }));
  const st = [map(base.streak), map(more.streak)].sort((a, b) => str(b.lastSessionDate).localeCompare(str(a.lastSessionDate)));
  out.streak = { ...st[0], longest: Math.max(Number(st[0].longest) || 0, Number(st[1].longest) || 0) };
  const cy = joinCycles(base.cycle, more.cycle, '9999-12-31'); if (cy) out.cycle = cy;
  if (base.habits || more.habits) out.habits = joinHabits(base.habits, more.habits, '9999-12-31');
  const made = [...arr(base.play?.own), ...arr(more.play?.own)], seen = new Set(); if (made.length) out.play = { ...map(out.play), own: made.filter((x) => !seen.has(str(x.id)) && seen.add(str(x.id))), feats: { ...map(more.play?.feats), ...map(base.play?.feats) } };
  // Somebody they train on both phones: one person, with the workouts of each.
  out.people = arr(out.people).map((p) => { const o = arr(more.people).find((x) => x !== p && SAME.people(x) === SAME.people(p)); return o ? { ...p, note: p.note || o.note, plan: p.plan || o.plan, log: [...arr(p.log), ...arr(o.log).filter((w) => !arr(p.log).some((y) => y.at === w.at))] } : p; });
  if (!out.activeFast) out.activeFast = more.activeFast || null;
  if (!out.dawn) out.dawn = more.dawn || null;
  if ((more.zones || []).length > (out.zones || []).length) out.zones = more.zones;     // whoever travelled knows where
  if (!(out.dayStart || []).length) out.dayStart = more.dayStart || [];
  return out;
}
