// ═══════════════════════════════════════════
//   FITNESS FORGE — Habits
//   Things to tick off, a day at a time. A habit is a name and the days it was
//   done: no streak, no goal missed, only how many of the last thirty days.
//   Pure (tools/test-habits.mjs).
// ═══════════════════════════════════════════

const ISO = /^\d{4}-\d{2}-\d{2}$/, real = (d) => typeof d === 'string' && ISO.test(d) && d >= '1990-01-01' && Number.isFinite(Date.parse(d)) && new Date(Date.parse(d)).toISOString().slice(0, 10) === d;
export const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const MOST = 12;
const KEEP = 4000;     // days of one, about eleven years
const nameOf = (v) => String(typeof v === 'string' ? v : '').replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40), same = (a, b) => a.toLowerCase() === b.toLowerCase();
const newest = (l) => [...new Set(l)].sort().reverse().slice(0, KEEP);

/** From a save: [{ id, name, since, days: [newest first] }]. */
export function cleanHabits(v, today) {
  const out = [], ids = new Set();
  for (const h of Array.isArray(v) ? v : []) {
    const name = nameOf(h?.name); if (!name || out.length >= MOST || out.some((x) => same(x.name, name))) continue;
    let id = Number(h.id); if (!Number.isSafeInteger(id) || id < 1) id = 1; while (ids.has(id)) id++; ids.add(id);
    const days = newest((Array.isArray(h.days) ? h.days : []).filter((d) => real(d) && d <= today)), first = days.at(-1) || today;
    out.push({ id, name, since: real(h.since) && h.since <= first ? h.since : first, days });
  }
  return out;
}
/** A new one, or the reason there is none: 'name' | 'twice' | 'many'. */
export function addHabit(l, name, today) {
  const n = nameOf(name); if (!n) return 'name'; if (l.some((h) => same(h.name, n))) return 'twice'; if (l.length >= MOST) return 'many';
  return [...l, { id: Math.max(0, ...l.map((h) => h.id)) + 1, name: n, since: today, days: [] }];
}
export const renameHabit = (l, id, name) => { const n = nameOf(name); return !n ? 'name' : l.some((h) => h.id !== id && same(h.name, n)) ? 'twice' : l.map((h) => (h.id === id ? { ...h, name: n } : h)); };
/** Done on that day, or not after all. */
export const tick = (l, id, d) => l.map((h) => (h.id !== id ? h : h.days.includes(d) ? { ...h, days: h.days.filter((x) => x !== d) } : { ...h, since: d < h.since ? d : h.since, days: newest([...h.days, d]) }));
/** How many of the last thirty days, or of those since it began. Today only counts once it is done. */
export function lately(h, today) {
  const done = h.days.includes(today), end = done ? today : plus(today, -1), from = [plus(end, -29), h.since].sort().at(-1), of = Math.max(0, Math.round((Date.parse(end) - Date.parse(from)) / 864e5) + 1);
  return { n: h.days.filter((d) => d >= from && d <= end).length, of };
}
/** Weeks from Monday, the newest last: [[{ d, on, out }]]. `out` is a day still to come. */
export function weeks(h, today, n) {
  const mon = plus(today, -((new Date(Date.parse(today)).getUTCDay() + 6) % 7)), on = new Set(h.days);
  return Array.from({ length: n }, (_, i) => Array.from({ length: 7 }, (_, k) => { const d = plus(mon, (i - n + 1) * 7 + k); return { d, on: on.has(d), out: d > today }; }));
}
/** Two phones: the same name is the same habit, with the days of both. */
export const joinHabits = (a, b, today) => { const l = cleanHabits(a, today), more = cleanHabits(b, today); return cleanHabits([...l.map((h) => { const o = more.find((x) => same(x.name, h.name)); return o ? { ...h, since: [h.since, o.since].sort()[0], days: [...h.days, ...o.days] } : h; }), ...more], today); };
