// ═══════════════════════════════════════════
//   FITNESS FORGE — Periods
//   When they started and ended, how long a cycle usually is,
//   about when the next one may come, and when a page of the
//   NHS says to see a doctor. It never changes a plan: the
//   review in SOURCES found no good reason to.
//   How many cycles a guess needs is a judgement.
//   Pure (tools/test-cycle.mjs).
// ═══════════════════════════════════════════

export const SOURCES = [
  ['NHS: periods', 'https://www.nhs.uk/conditions/periods/'], ['NHS: missed or late periods', 'https://www.nhs.uk/symptoms/missed-or-late-periods/'],
  ['NHS: heavy periods', 'https://www.nhs.uk/conditions/heavy-periods/'], ['NHS: period pain', 'https://www.nhs.uk/conditions/period-pain/'],
  ['Colenso-Semple and others, 2023: the cycle, strength and training', 'https://www.frontiersin.org/articles/10.3389/fspor.2023.1054542/full'],
];
const ISO = /^\d{4}-\d{2}-\d{2}$/, at = (d) => { const [y, m, x] = d.split('-').map(Number); return Date.UTC(y, m - 1, x); };
const isDay = (d) => typeof d === 'string' && ISO.test(d) && new Date(at(d)).toISOString().slice(0, 10) === d && d >= '1990-01-01';
export const between = (a, b) => Math.round((at(b) - at(a)) / 864e5);
export const plus = (d, n) => new Date(at(d) + n * 864e5).toISOString().slice(0, 10);
const median = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length ? Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
const LONGEST = 30, OPEN = 14;   // days one can last in the log, and how long one without an end is taken to be going on

/** From a save: { log: [{ from, to? }] newest first, guess, told? }, or null when there is none. */
export function cleanCycle(v, today) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !Array.isArray(v.log)) return null;
  const l = v.log.filter((x) => x && isDay(x.from) && x.from <= today).map((x) => ({ from: x.from, ...(isDay(x.to) && x.to >= x.from && x.to <= today && between(x.from, x.to) < LONGEST ? { to: x.to } : {}) })).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)), log = [];
  for (const x of l) { const p = log.at(-1); if (p && x.from <= (p.to || p.from)) { const to = [p.to, x.to].filter(Boolean).sort().at(-1); if (to && between(p.from, to) < LONGEST) p.to = to; } else log.push(x); }
  if (!log.length) return null;
  return { log: log.slice(-300).reverse(), guess: v.guess !== false, ...(log.some((x) => x.from === v.told) ? { told: v.told } : {}) };
}
/** The period a day is in, or null. */
export const inOne = (c, d) => c?.log.find((x) => x.from <= d && (x.to ? d <= x.to : between(x.from, d) < OPEN && !c.log.some((y) => y.from > x.from && y.from <= d))) || null;

/** What the log says on a day. */
export function cycleNow(c, today) {
  const l = (c?.log || []).filter((x) => x.from <= today), last = l[0]; if (!last) return null;
  const all = l.slice(0, -1).map((x, i) => between(l[i + 1].from, x.from)), real = all.filter((n) => n >= 10 && n <= 60).slice(0, 6), long = l.filter((x) => x.to).slice(0, 6).map((x) => between(x.from, x.to) + 1);
  const day = between(last.from, today) + 1, on = !last.to && day <= OPEN, usual = real.length > 1 ? median(real) : 0, lo = Math.min(...real), hi = Math.max(...real), uneven = real.length > 2 && hi - lo > 9;
  const from = plus(last.from, Math.min(lo, usual - 1)), to = plus(last.from, Math.max(hi, usual + 1));
  return { last, day, on, usual, lo, hi, real, all, bleed: long.length > 1 ? median(long) : 0, uneven, next: c.guess && !on && real.length > 2 && !uneven && to >= today ? { from, to } : null };
}
/** What a doctor should hear about, one thing at most: 'missed' | 'long' | 'often' | 'rare' | ''. */
export function seeSomeone(c, today) {
  const x = cycleNow(c, today); if (!x) return '';
  if (x.day > 3 * (x.usual || 28) + 7) return 'missed';
  const done = c.log.filter((p) => p.to && p.from <= today).slice(0, 3).filter((p) => between(p.from, p.to) + 1 > 7).length;
  if ((x.on && x.day > 7) || done > 1) return 'long';
  const m = x.real.length > 2 ? median(x.real.slice(0, 3)) : 28; return m < 21 ? 'often' : m > 35 ? 'rare' : '';
}
/** One started on this day. What was there within ten days after it began earlier than was thought. */
export function started(c, d) {
  const log = c?.log || [], soon = log.find((x) => x.from > d && between(d, x.from) <= 10 && !log.some((y) => y.from < x.from && (y.to || y.from) >= d));
  return { guess: true, ...c, log: soon ? log.map((x) => (x === soon ? { ...x, from: d } : x)) : [...log, { from: d }] };
}
/** This was its last day. */
export function ended(c, d) { const x = c?.log.find((p) => p.from <= d); return !x || between(x.from, d) >= LONGEST ? c : { ...c, log: c.log.map((p) => (p === x ? { ...p, to: d } : p)) }; }
/** Two phones brought together. */
export const joinCycles = (a, b, today) => cleanCycle({ ...(b || {}), ...(a || {}), log: [...(a?.log || []), ...(b?.log || [])] }, today);
/** How many of these days were in a period, and how many were not. */
export function split(c, days) { const y = days.filter((d) => inOne(c, d)).length, first = c?.log.at(-1)?.from || '9999'; return { in: y, out: days.filter((d) => d >= first).length - y }; }
