// ═══════════════════════════════════════════
//   FITNESS FORGE — Daily challenges, the rules
//   How much each day asks, from what someone can do in one go on the day they
//   start, and what is kept of a day done. Pure (tools/test-challenge.mjs).
//   How fast it climbs and the easier day are a judgement.
//
//   { id, startedAt, best, k, log: [{ d, n, s? }], part: { d, s: [] } | null }
//   best  what they could do in one go at the start, or null when never said
//   k     what every day is multiplied by, settled at the start
//   log   one entry a day done: the day, how much, and in how many sets
//   part  the sets of a day not finished yet
// ═══════════════════════════════════════════

export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX = 2000;
const num = (v, lo, hi, d) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const amount = (v) => Math.round(num(v, 0, MAX, 0));

/** Counted in amounts, or a day either done or not. */
export const counted = (c) => !/moved|session/.test(c.unit);
export const isHold = (c) => /^seconds/.test(c.unit);

// The last day comes to four times what someone can do in one go, or a little
// over twice as long a hold. The day's reps are split into sets, a hold less so.
const END = (c) => (isHold(c) ? 2.2 : 4);
export function scaleFor(c, best) {
  if (!counted(c) || !(best > 0)) return 1;
  return Math.min(4, Math.max(0.05, (best * END(c)) / c.target(c.days - 1)));
}
/** What someone who has not said is taken to manage in one go. */
export const usualBest = (c) => Math.max(1, Math.round(c.target(c.days - 1) / END(c) / (isHold(c) ? 5 : 1)) * (isHold(c) ? 5 : 1));

// Every seventh day is an easier one, but never the last.
export const isEasy = (c, i) => counted(c) && c.days > 10 && (i + 1) % 7 === 0 && i + 1 < c.days;
export function targetOf(c, i, k = 1) {
  if (!counted(c)) return 1;
  const n = c.target(Math.min(Math.max(0, i), c.days - 1)) * k * (isEasy(c, i) ? 0.6 : 1);
  return Math.max(1, isHold(c) && n >= 20 ? Math.round(n / 5) * 5 : Math.round(n));
}

const nextDay = (d, by = 1) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + by); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const dayBefore = (d) => nextDay(d, -1);

/** From a save or a backup, which can hold anything, or the way it was kept before. */
export function cleanChallenge(v, c, today, { best = null, now = Date.now() } = {}) {
  if (!v || typeof v !== 'object' || !c || v.id !== c.id) return null;
  const old = !Array.isArray(v.log), k0 = num(v.k, 0.05, 4, 0), own = num(v.best, 1, MAX, null);
  const k = k0 || (own ? scaleFor(c, own) : scaleFor(c, best));
  let log = old
    ? (Array.isArray(v.done) ? [...new Set(v.done.filter((x) => Number.isInteger(x) && x >= 0 && x < c.days))] : []).map((_, i, l) => ({ d: i === l.length - 1 && DAY_RE.test(v.last) ? v.last : null, n: targetOf(c, i, k) }))
    : v.log.filter((x) => x && typeof x === 'object').map((x) => ({ d: DAY_RE.test(x.d) ? x.d : null, n: amount(x.n), ...(num(x.s, 1, 99, 0) ? { s: Math.round(num(x.s, 1, 99, 1)) } : {}) }));
  const seen = new Set(); log = log.filter((x) => !x.d || (x.d <= today && !seen.has(x.d) && seen.add(x.d))).slice(0, c.days);
  const p = v.part, s = p && p.d === today && Array.isArray(p.s) ? p.s.map(amount).filter(Boolean).slice(0, 60) : [];
  return { id: c.id, startedAt: num(v.startedAt, 1, now, now), best: own == null ? null : Math.round(own), k, log, part: s.length ? { d: today, s } : null };
}

export const isOver = (ch, c) => ch.log.length >= c.days;
export const doneOn = (ch, d) => ch.log.some((x) => x.d === d);
export const partOf = (ch, today) => (ch.part?.d === today ? ch.part.s.reduce((a, x) => a + x, 0) : 0);

/** A set done today. True when it finished the day. */
export function addSet(ch, c, today, n) {
  if (isOver(ch, c) || doneOn(ch, today) || !(amount(n) > 0)) return false;
  const s = ch.part?.d === today ? ch.part.s : []; s.push(amount(n)); ch.part = { d: today, s };
  return partOf(ch, today) >= targetOf(c, ch.log.length, ch.k) && finishDay(ch, c, today);
}
/** The day is done, with what was counted or with what it asked for. */
export function finishDay(ch, c, d) {
  if (isOver(ch, c) || doneOn(ch, d)) return false;
  const want = targetOf(c, ch.log.length, ch.k), s = ch.part?.d === d ? ch.part.s : [], n = s.reduce((a, x) => a + x, 0);
  ch.log.push(counted(c) ? { d, n: Math.max(want, n), ...(s.length ? { s: s.length + (n < want ? 1 : 0) } : {}) } : { d, n: 1 });
  ch.log.sort((a, b) => (a.d || '').localeCompare(b.d || '')); ch.part = null; return true;
}
/** Yesterday can be put in, when it was done and never marked. */
export function yesterdayOpen(ch, c, today, startDay) {
  const y = dayBefore(today); return !isOver(ch, c) && startDay <= y && !doneOn(ch, y) && !doneOn(ch, today) && !partOf(ch, today);
}
/** Days that count by themselves: `moved` holds the days there is something for. */
export function countDays(ch, c, today, startDay, moved) {
  let n = 0;
  for (const d of [...moved].sort()) if (d >= startDay && d <= today && !isOver(ch, c) && !doneOn(ch, d)) { ch.log.push({ d, n: 1 }); n++; }
  if (n) ch.log.sort((a, b) => (a.d || '').localeCompare(b.d || ''));
  return n;
}
/** An easier or harder way on from here: a tenth at a time. */
export function ease(ch, by) { ch.k = Math.min(4, Math.max(0.05, ch.k * (by < 0 ? 0.85 : 1.15))); }

/** What is kept once one is finished or stopped. */
export const record = (ch, c, at, after = null) => ({ id: ch.id, at, over: isOver(ch, c), best: ch.best, after, log: ch.log.map(({ d, n }) => ({ d, n })) });
export function cleanPast(v, now = Date.now()) {
  return (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && /^[a-z0-9_]{1,40}$/.test(x.id)).slice(0, 60).map((x) => ({
    id: x.id, at: num(x.at, 1, now, now), over: x.over === true, best: num(x.best, 1, MAX, null), after: num(x.after, 1, MAX, null), ...(Number(x.got) > 0 && Number(x.got) < 1e9 ? { got: Number(x.got) } : {}),
    log: (Array.isArray(x.log) ? x.log : []).filter((l) => l && typeof l === 'object').slice(0, 60).map((l) => ({ d: DAY_RE.test(l.d) ? l.d : null, n: amount(l.n) })),
  }));
}
