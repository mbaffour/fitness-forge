// ═══════════════════════════════════════════
//   FITNESS FORGE — Activities, as one list
//   Runs, walks, hikes, rides and sports sit in two logs with different fields.
//   This reads both into one shape, checks a stored route, and sorts routes
//   into the places they were done. Pure; tools/test-past.mjs.
// ═══════════════════════════════════════════
import { haversine, viewPath } from './run-tracker.js';
import { cardioOf } from '../data/exercises.js';
import { packOf } from './ruck.js';
import { here, nowAt, clock } from './zones.js';

const MI = 1609.344;
const KIND = { run: 'run', walk: 'walk', ruck: 'walk', hike: 'hike', bike: 'ride', ride: 'ride', push: 'push', hand: 'hand', Running: 'run', Walking: 'walk', Hiking: 'hike', Cycling: 'ride' };
export const KINDS = [['run', 'Run'], ['walk', 'Walk'], ['hike', 'Hike'], ['ride', 'Ride'], ['push', 'Wheelchair push'], ['hand', 'Hand cycle ride'], ['other', 'Other']];
// What goes by speed and power rather than by pace.
export const isPedal = (kind) => kind === 'ride' || kind === 'hand';
// Before they had a kind of their own they were kept by name.
const NAMED = { 'wheelchair push': 'push', 'hand cycling': 'hand', ruck: 'walk', rucking: 'walk', 'ruck march': 'walk' };
// How hard it was, as it is kept and as it is said.
export const HARD = [['Low', 'Easy'], ['Moderate', 'Moderate'], ['High', 'Hard'], ['Max', 'All out']];
export const hardWord = (v) => HARD.find(([k]) => k === v)?.[1] || '';
const NAME = { run: 'Run', walk: 'Walk', ruck: 'Ruck', hike: 'Hike', bike: 'Ride', push: 'Wheelchair push', hand: 'Hand cycle ride', swim: 'Swim', row: 'Row', elliptical: 'Elliptical', jumprope: 'Jump rope', other: 'Cardio',
  Running: 'Run', Walking: 'Walk', Hiking: 'Hike', Cycling: 'Ride', Swimming: 'Swim', Rowing: 'Row' };
// ── IN THE WATER ────────────────────────────────────────────────────────────
// A swim is metres or yards and a pace for 100 of them, a row is metres and a
// pace for 500. `rough`: it was kept to a hundredth of a mile, so to the 25.
const YD = 0.9144;
export const isWater = (key) => key === 'swim' || key === 'row';
export const waterUnit = (key, unit) => (key === 'swim' && unit === 'yd' ? YD : 1);
export const waterPer = (key, unit) => (key === 'row' ? 500 : 100 * waterUnit(key, unit));
export function waterFar(key, m, unit = 'm', rough = false) {
  const n = (Number(m) || 0) / waterUnit(key, unit);
  return `${(rough ? Math.round(n / 25) * 25 : Math.round(n)).toLocaleString('en-US')} ${key === 'swim' && unit === 'yd' ? 'yd' : 'm'}`;
}
export function waterPace(key, secPerM, unit = 'm') {
  const s = Math.round(secPerM * waterPer(key, unit)); if (!(s > 0 && s < 3600)) return '—';
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}/${key === 'row' ? 500 : 100} ${key === 'swim' && unit === 'yd' ? 'yd' : 'm'}`;
}
// The pool it was in, { len, unit }, or null for open water and for nonsense.
export function cleanPool(p) {
  const len = Number(p?.len), unit = p?.unit === 'yd' ? 'yd' : 'm';
  return len >= 5 && len <= 200 ? { len: Math.round(len * 100) / 100, unit } : null;
}
export const lengthsOf = (m, pool) => Math.round(((Number(m) || 0) / (pool.len * waterUnit('swim', pool.unit))) * 10) / 10;

const hhmm = (ms) => new Date(ms).toTimeString().slice(0, 8);
// When it began, in ms: larger than any amount `pos` lets through.
const moment = (v) => { const n = Number(v); return n > 0 && n < 4e12 ? n : 0; };
const own = (o, k) => (typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : null);
const pos = (v) => { const n = Number(v); return n > 0 && n < 1e12 ? n : 0; };

const said = (v) => (typeof v === 'string' ? v.trim().slice(0, 40) : '');
export const kindOf = (e) => own(KIND, e?.activity) || own(KIND, e?.type) || 'other';

// What was done, finer than its kind: 'swim', 'Soccer', or '~climbing' for one
// the person named. It is their text, so it never goes into a handler.
const KEY = { swim: 'swim', Swimming: 'swim', row: 'row', Rowing: 'row', elliptical: 'elliptical', jumprope: 'jumprope', other: 'cardio' };
const SPORT = ['Soccer', 'Basketball', 'Tennis', 'Boxing', 'Dancing', 'Yoga', 'HIIT', 'Weightlifting'];
const keyOf = (type, kind, what) => (kind !== 'other' ? kind : own(KEY, type) || (SPORT.includes(type) ? type : `~${what.toLowerCase()}`));

// The run on the treadmill between two lifts is a run too. Cardio in saved
// workouts, in the shape of a cardio entry, with the workout it is in (`within`).
// Its minutes are already in that workout's, so whoever adds up time leaves it out.
export function inWorkouts(sessions) {
  const out = [];
  for (const s of Array.isArray(sessions) ? sessions : []) {
    const t = Date.parse(s?.date); if (!Number.isFinite(t) || s.game || !Array.isArray(s.exercises)) continue;
    s.exercises.forEach((e, i) => {
      const c = cardioOf(e?.exId); if (!c) return;
      const l = (Array.isArray(e.sets) ? e.sets : []).filter((x) => x?.completed && x.timed && pos(x.seconds)), sec = l.reduce((a, x) => a + pos(x.seconds), 0); if (!sec) return;
      const far = l.reduce((a, x) => a + pos(x.dist), 0), type = { run: 'run', walk: 'walk', bike: 'bike', row: 'row' }[c.as] || 'other', kind = c.kit === 'Elliptical' ? 'elliptical' : c.kit === 'Jump rope' ? 'jumprope' : type;
      out.push({ id: t * 100 + (i % 100), date: s.date, type: kind, ...(['run', 'walk'].includes(kind) ? { activity: kind } : {}), durationMinutes: Math.round(sec / 60), durationSeconds: sec, ...(far ? { distanceMiles: far, distM: far * MI } : {}), ...(kind === 'other' ? { title: c.kit } : {}), within: { t, label: s.workoutLabel } });
    });
  }
  return out;
}

// ── CLIMBING GRADES ─────────────────────────────────────────────────────────
// Four scales, easiest first. They are never turned into each other: a grade is
// only held against others of its own scale.
const abc = (from, to) => { const out = []; for (let n = from; n <= to; n++) for (const l of 'abc') for (const p of ['', '+']) out.push(`${n}${l}${p}`); return out; };
export const GRADES = {
  v: ['Boulder, V', ['VB', ...Array.from({ length: 18 }, (_, i) => `V${i}`)]],
  font: ['Boulder, Font', ['3', '4', '4+', '5', '5+', ...abc(6, 9).slice(0, 19).map((g) => g.toUpperCase())]],
  yds: ['Rope, 5.10', ['5.4', '5.5', '5.6', '5.7', '5.8', '5.9', ...[10, 11, 12, 13, 14, 15].flatMap((n) => [...'abcd'].map((l) => `5.${n}${l}`))]],
  fr: ['Rope, 6a', ['3', '4a', '4b', '4c', '5a', '5b', '5c', ...abc(6, 9).slice(0, 23)]],
};
export const isClimb = (name) => /\b(climb|boulder)(ing)?\b/i.test(String(name || '')) && !/stair|hill|step|ladder/i.test(name);
export function cleanGrade(g) { const s = g && typeof g === 'object' && Object.hasOwn(GRADES, g.s) ? g.s : null; return s && GRADES[s][1].includes(g.g) ? { s, g: g.g } : null; }
export const gradeAt = (g) => GRADES[g.s][1].indexOf(g.g);

// Metres climbed, and watts on average, when there is a number to believe.
export const climbOf = (e) => { const m = pos(e?.climbM) || pos(e?.elevGainFt) / 3.28084; return m <= 20000 ? m : 0; };
export const wattsOf = (e) => { const w = pos(e?.watts); return w <= 2000 ? Math.round(w) : 0; };
// On a machine or a trainer, where the distance is what the machine says.
export const heartOf = (e) => { const h = pos(e?.avgHR) || pos(e?.hr); return h >= 30 && h <= 250 ? Math.round(h) : 0; };
export const isInside = (e) => e?.source === 'treadmill' || e?.source === 'indoor' || ['Indoor', 'Treadmill'].includes(e?.surface);

// A walk with a pack is a walk wherever walks are counted (its `kind`), and a
// thing of its own wherever they are compared (its `key`).
const RUCK = /^ruck(ing| march)?$/i;

// Everything done, newest first. `log` and `id` find the entry again.
// `exact`: its time is known to the second.
export function pastList({ cardioLog = [], activityLog = [], gym = [] } = {}) {
  const out = [];
  for (const e of Array.isArray(cardioLog) ? cardioLog : []) {
    const t = here(e?.date), at = clock(e?.date);
    if (!Number.isFinite(t)) continue;
    const kind = kindOf(e), what = own(NAME, e.activity === 'ride' ? 'bike' : e.activity) || own(NAME, e.type) || said(String(e.type || '')) || 'Cardio';
    const sec = pos(e.timeSec) || pos(e.durationSeconds) || Math.round(pos(e.durationMinutes) * 60), tracked = ['gps', 'track', 'treadmill', 'indoor'].includes(e.source) && pos(e.timeSec) > 0;
    out.push({ log: 'c', id: Number(e.id) || 0, t, at, kind, key: e.activity === 'ruck' ? 'ruck' : keyOf(e.type, kind, what), pack: kind === 'hike' || e.activity === 'ruck' ? packOf(e) : 0, what, name: said(e.title) || what,
      sec, distM: pos(e.distM) || pos(e.distanceMiles) * MI, tracked, exact: tracked || sec % 60 > 0, timed: true, climbM: climbOf(e), watts: isPedal(kind) ? wattsOf(e) : 0, inside: isInside(e), hr: heartOf(e), entry: e });
  }
  for (const e of Array.isArray(activityLog) ? activityLog : []) {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(e?.date), began = moment(e?.start), at = began ? clock(began) : 0, t = began ? (day ? new Date(`${e.date}T${hhmm(at)}`).getTime() : here(began)) : (day ? new Date(`${e.date}T12:00:00`).getTime() : NaN);
    if (!Number.isFinite(t)) continue;
    const first = said(String(e.notes || '').split(' · ')[0]);
    const kind = own(KIND, e.type) || (e.type === 'Custom' && own(NAMED, first.toLowerCase())) || 'other', what = e.type === 'Custom' ? (RUCK.test(first) ? 'Ruck' : kind !== 'other' ? NAME[kind] : first || 'Activity') : own(NAME, e.type) || said(String(e.type || '')) || 'Activity';
    out.push({ log: 'a', id: Number(e.id) || 0, t, at, kind, key: what === 'Ruck' ? 'ruck' : keyOf(e.type, kind, what), pack: what === 'Ruck' ? packOf(e) : 0, what, name: said(e.title) || what,
      sec: pos(e.sec) || pos(e.durationMin) * 60, distM: pos(e.distM) || pos(e.distance) * MI, tracked: false, exact: pos(e.sec) % 60 > 0, timed: began > 0, grade: isClimb(what) ? cleanGrade(e.grade) : null, entry: e });
  }
  if (gym.length) for (const x of pastList({ cardioLog: gym })) out.push({ ...x, log: 'w', within: x.entry.within });
  return out.sort((a, b) => b.t - a.t);
}

// What this person does, most often first; of two as often, the later one.
// `last` is the newest of each, `n` how many.
export function mostDone(list) {
  const by = new Map();
  for (const x of list) { const g = by.get(x.key); if (g) g.n++; else by.set(x.key, { key: x.key, what: x.what, n: 1, last: x }); }
  return [...by.values()].sort((a, b) => b.n - a.n || b.last.t - a.last.t);
}

// What someone does on each day of the week, Monday first: done on at least
// three of the last six of that day, and not given up since. Null where nothing is.
const OF = 6;
export function usualWeek(list, now = nowAt()) {
  const d = new Date(now), start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), day = (t) => { const x = new Date(t); return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
  const by = Array.from({ length: 7 }, () => new Map());
  for (const x of list) {
    const k = day(x.t), ago = Math.round((start - k) / 864e5); if (!(ago >= 1 && ago <= OF * 7)) continue;
    const m = by[(new Date(k).getDay() + 6) % 7], g = m.get(x.key) || { key: x.key, what: x.what, kind: x.kind, days: new Set(), secs: [], ago };
    g.days.add(k); g.ago = Math.min(g.ago, ago); if (x.sec > 0) g.secs.push(x.sec); m.set(x.key, g);
  }
  return by.map((m) => { const g = [...m.values()].filter((x) => x.days.size >= 3 && x.ago <= 21).sort((a, b) => b.days.size - a.days.size || a.ago - b.ago)[0]; return g ? { key: g.key, what: g.what, kind: g.kind, n: g.days.size, of: OF, sec: g.secs.sort((a, b) => a - b)[g.secs.length >> 1] || 0 } : null; });
}

// The last `n` weeks, Monday to Sunday, oldest first, with the distance in each.
export function byWeek(list, now = nowAt(), n = 12) {
  const d = new Date(now), monday = (k) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) - (n - 1 - k) * 7).getTime();
  const out = Array.from({ length: n }, (_, k) => ({ t: monday(k), to: monday(k + 1), distM: 0, count: 0 }));
  for (const x of list) { const w = x.distM > 0 && out.find((o) => x.t >= o.t && x.t < o.to); if (w) { w.distM += x.distM; w.count++; } }
  return out;
}

// The farthest and the longest of each thing done at least twice.
export function bestsOf(list) {
  return mostDone(list).filter((g) => g.n > 1).map((g) => {
    const mine = list.filter((x) => x.key === g.key), top = (k) => mine.reduce((a, x) => (x[k] > (a?.[k] || 0) ? x : a), null);
    const least = g.key === 'swim' ? 380 : 1950, fast = isPedal(g.key) ? mine.filter((x) => x.distM >= 15000 && x.sec > 0 && !x.inside).reduce((a, x) => (!a || x.sec / x.distM < a.sec / a.distM ? x : a), null) : isWater(g.key) ? mine.filter((x) => x.distM >= least && x.sec > 0).reduce((a, x) => (!a || x.sec / x.distM < a.sec / a.distM ? x : a), null) : null;
    return { ...g, far: top('distM'), long: top('sec'), grade: mine.filter((x) => x.grade).reduce((a, x) => (!a || (x.grade.s === a.grade.s && gradeAt(x.grade) > gradeAt(a.grade)) ? x : a), null), fast, climb: mine.filter((x) => x.climbM >= 50).length > 1 ? top('climbM') : null, pack: g.key === 'ruck' ? top('pack') : null, watts: mine.filter((x) => x.watts && x.sec >= 1200).reduce((a, x) => (!a || x.watts > a.watts ? x : a), null) };
  }).filter((g) => g.far || g.long);
}

// Months, each with what was done in it.
export function byMonth(list) {
  const out = [];
  for (const x of list) {
    const d = new Date(x.t), key = `${d.getFullYear()}-${d.getMonth()}`;
    if (out.at(-1)?.key !== key) out.push({ key, t: x.t, items: [], distM: 0 });
    out.at(-1).items.push(x); out.at(-1).distM += x.distM;
  }
  return out;
}

// A stored route, or null. It can come out of a backup someone was sent, so it
// is rebuilt number by number.
export function cleanRoute(r, max = 2000) {
  if (!Array.isArray(r)) return null;
  const out = [];
  for (const p of r.slice(0, max)) {
    if (!Array.isArray(p) || typeof p[0] !== 'number' || typeof p[1] !== 'number' || !(Math.abs(p[0]) <= 90) || !(Math.abs(p[1]) <= 180)) continue;
    out.push(p.slice(0, 5).map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)));
  }
  return out.length > 1 ? out : null;
}

// The places routes were done: starts within `km` of a place's first one belong
// to it. Most routes first.
export function areasOf(items, km = 40) {
  const out = [];
  for (const x of items) {
    const at = { lat: x.route[0][0], lon: x.route[0][1] }, a = out.find((o) => haversine(o.at, at) <= km * 1000);
    if (a) a.items.push(x); else out.push({ at, items: [x] });
  }
  return out.sort((a, b) => b.items.length - a.items.length);
}

// Which route a tap on the map landed on, or -1. The first of two as close wins.
export function routeAt(routes, view, w, h, x, y, within = 16) {
  let best = -1, bd = within;
  routes.forEach((r, i) => {
    const p = viewPath(r, view, w, h); if (!p) return;
    const pts = p.d.slice(1).split(' L').map((s) => s.trim().split(' ').map(Number));
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], dx = pts[k][0] - ax, dy = pts[k][1] - ay, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0, d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
      if (d < bd) { bd = d; best = i; }
    }
  });
  return best;
}

// ── SHOES AND BIKES ─────────────────────────────────────────────────────────
// [{ id, name, kind: 'shoes'|'bike', startM, limitM (0 for none), use: [kinds], done }]
// How far each has gone is worked out from the log, never counted up.
export function cleanGear(list) {
  const seen = new Set(), used = new Set(), num = (v, hi) => Math.min(hi, Math.max(0, Number(v) || 0));
  return (Array.isArray(list) ? list : []).slice(0, 40).map((g) => {
    const name = String(g?.name ?? '').replace(/[<>"`\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!name || !/^g_[a-z0-9]{1,20}$/.test(g.id) || seen.has(g.id)) return null;
    seen.add(g.id);
    const done = g.done === true, use = done ? [] : (Array.isArray(g.use) ? g.use : []).filter((k) => ['run', 'walk', 'hike', 'ride'].includes(k) && !used.has(k));
    use.forEach((k) => used.add(k));                                        // one pair for each thing
    return { id: g.id, name, kind: g.kind === 'bike' ? 'bike' : 'shoes', startM: num(g.startM, 1e9), limitM: num(g.limitM, 1e9), use: [...new Set(use)], ...(done ? { done } : {}) };
  }).filter(Boolean);
}
export function gearDist(list, cardioLog) {
  const out = Object.fromEntries((list || []).map((g) => [g.id, g.startM]));
  for (const e of cardioLog || []) if (e?.gear && Object.hasOwn(out, e.gear)) out[e.gear] += pos(e.distM) || pos(e.distanceMiles) * MI;
  return out;
}
export const gearFor = (list, kind) => (list || []).find((g) => !g.done && g.use.includes(kind)) || null;

// A corrected distance or time carries through the route, so its chart and
// splits still agree with it.
export const scaleRoute = (route, kd, ke) => route.map((p) => [p[0], p[1], Math.round((p[2] || 0) * ke * 10) / 10, Math.round((p[3] || 0) * kd * 10) / 10, ...p.slice(4)]);
