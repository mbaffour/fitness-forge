// ═══════════════════════════════════════════
//   FITNESS FORGE — Fasting from dawn to sunset (pure)
//   Ramadan, or any other days. The times come from the timetable someone goes
//   by: the first day, the last, and any other they put right. The days between
//   are worked out, a few minutes off at times, which the app says. Never from a
//   place or an angle of the sun: those are not this app's to decide.
//   tools/test-dawn.mjs
// ═══════════════════════════════════════════

export const HOWS = ['hold', 'less', 'same'];
export const MAX_DAYS = 40, GRACE = 21;
const DAY = 864e5, isDay = (d) => typeof d === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(`${d}T12:00Z`)) && new Date(`${d}T12:00Z`).toISOString().slice(0, 10) === d;
export const plus = (d, n) => new Date(Date.parse(`${d}T12:00Z`) + n * DAY).toISOString().slice(0, 10);
export const between = (a, b) => Math.round((Date.parse(`${b}T12:00Z`) - Date.parse(`${a}T12:00Z`)) / DAY);
const keyOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const pair = (v) => (Array.isArray(v) && v.length === 2 && v.every((x) => Number.isInteger(x) && x >= 0 && x < 1440) && v[1] - v[0] >= 240 ? [v[0], v[1]] : null);

/** { from, to, t: { day: [dawn, sunset] in minutes }, skip, how } or null. The first and the last day are always in `t`. */
export function cleanDawn(v) {
  if (!v || typeof v !== 'object' || !isDay(v.from) || !isDay(v.to) || v.to < v.from || between(v.from, v.to) >= MAX_DAYS) return null;
  const src = v.t && typeof v.t === 'object' ? v.t : {}, t = {};
  for (const d of Object.keys(src).sort()) if (isDay(d) && d >= v.from && d <= v.to && pair(src[d])) t[d] = pair(src[d]);
  const known = Object.keys(t); if (!known.length) return null;
  const all = { [v.from]: [...t[known[0]]], ...t, [v.to]: [...t[known.at(-1)]] };
  return { from: v.from, to: v.to, t: all, skip: [...new Set(Array.isArray(v.skip) ? v.skip.filter((d) => isDay(d) && d >= v.from && d <= v.to) : [])].sort(), how: HOWS.includes(v.how) ? v.how : 'hold' };
}

// Real moments between two real moments, so a change of the clocks halfway is in it.
const at = (d, m) => { const x = new Date(`${d}T00:00`); x.setHours(Math.floor(m / 60), m % 60, 0, 0); return x.getTime(); };
/** When a day's fast begins and ends, in ms, to the minute; null outside the days. */
export function timesOf(v, d) {
  if (!v || d < v.from || d > v.to) return null;
  const days = Object.keys(v.t).sort(), p = days.findLast((x) => x <= d), q = days.find((x) => x >= d), n = between(p, q), i = between(p, d);
  const one = (k) => { const t0 = at(p, v.t[p][k]); if (!n) return t0; const drift = at(q, v.t[q][k]) - t0 - n * DAY; return Math.round((t0 + i * DAY + drift * i / n) / 6e4) * 6e4; };
  return { dawn: one(0), sunset: one(1) };
}
/** Where things stand: `state` is before (the first day is to come), fasting, open (eat and drink), off (not today) or over. */
export function dawnNow(v, now) {
  if (!v) return null;
  const d = keyOf(now), of = between(v.from, v.to) + 1, base = { of, day: between(v.from, d) + 1, today: d };
  if (d > v.to) return { ...base, state: 'over' };
  if (d < v.from) return { ...base, state: 'before', in: between(d, v.from) };
  const t = timesOf(v, d), next = timesOf(v, plus(d, 1)), nextOn = next && !v.skip.includes(plus(d, 1)) ? next.dawn : null;
  if (v.skip.includes(d)) return { ...base, ...t, state: 'off', until: nextOn };
  return now < t.dawn ? { ...base, ...t, state: 'open', until: t.dawn, since: null } : now < t.sunset ? { ...base, ...t, state: 'fasting', until: t.sunset, since: t.dawn } : { ...base, ...t, state: 'open', until: nextOn, since: t.sunset };
}
/** The days are on, today counted in: nothing is asked to go up, unless they said so. */
export const holds = (v, d) => !!v && v.how !== 'same' && d >= v.from && d <= v.to;
/** The same, and the weeks after in which no better was to be expected. */
export const quiet = (v, d) => !!v && v.how !== 'same' && d >= v.from && d <= plus(v.to, GRACE);
/** How many of the days so far, today left out while it runs. */
export const counted = (v, d) => { const end = d > v.to ? v.to : plus(d, -1), past = Math.max(0, between(v.from, end) + 1); return { past, off: v.skip.filter((x) => x <= end).length }; };

// Each opened and read (the two trials as their abstracts, through Europe PMC).
export const SOURCES = [
  ['King’s College London: training tips for Ramadan', 'https://www.kcl.ac.uk/sport/assets/training-tips-for-ramadan.pdf'],
  ['Nuffield Health: how to exercise during Ramadan', 'https://www.nuffieldhealth.com/article/how-to-exercise-the-right-way-during-ramadan'],
  ['British Heart Foundation: training through Ramadan', 'https://www.bhf.org.uk/how-you-can-help/events/running-training-schedules/training-through-ramadan'],
  ['NHS, Hull and East Yorkshire: diabetes and Ramadan', 'https://www.hey.nhs.uk/patient-leaflet/diabetes-ramadan-guidance-fasting-holy-month/'],
  ['Trial, 40 men: lifting before or after sunset (abstract)', 'https://europepmc.org/article/MED/37068775'],
  ['Trial, 37 men over eight weeks (abstract)', 'https://europepmc.org/article/MED/39628468'],
];
