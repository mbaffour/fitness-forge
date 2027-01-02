// ═══════════════════════════════════════════
//   FITNESS FORGE — Is it working?
//   An answer for each goal a person has, from what they logged: lifts, weight,
//   waist, runs and days trained, and the likeliest thing in the way when the
//   answer is no. Every limit here is a judgement, made to be hard to fool by
//   one good or bad day. Pure: tools/test-working.mjs.
// ═══════════════════════════════════════════

import { beatsPerM } from './heart.js';

const D = 864e5, WK = 7 * D, mid = (l) => { const s = [...l].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const ok = (v) => typeof v === 'number' && Number.isFinite(v);

/** Lifts from liftTrends(): how many are up, down and level. A lift is one more rep, or 1%, before it counts. */
export function liftSignal(trends) {
  const move = (t) => (t.by === 'load' ? t.pct : Math.round(t.diff)), n = trends.length;
  return n ? { n, up: trends.filter((t) => move(t) > 0).length, down: trends.filter((t) => move(t) < 0).length } : null;
}

/** Weight from a smoothed trend [{ x: ms, y }], oldest first: over the time asked for, and lately. */
export function weightSignal(trend, { from = 0, now = Date.now() } = {}) {
  const l = trend.filter((p) => p.x >= from && p.x <= now); if (l.length < 4) return null;
  const a = l[0], b = l.at(-1), days = (b.x - a.x) / D; if (days < 14 || now - b.x > 21 * D) return null;
  const old = l.filter((p) => p.x <= b.x - 21 * D).at(-1) || a, wk = (b.x - old.x) / WK;
  return { was: a.y, now: b.y, change: b.y - a.y, pct: ((b.y - a.y) / a.y) * 100, days, weekly: wk >= 1 ? ((b.y - old.y) / old.y) * 100 / wk : 0 };   // weekly: % of bodyweight, last three weeks
}

/**
 * Runs (or rides, or walks), [{ t, sec, distM }]: the pace of those about as
 * long as each other, the distance in a week, and the longest one.
 */
// With a pack, pace is held against the same weight, give or take a tenth.
const alike = (a = 0, b = 0) => Math.abs((a || 0) - (b || 0)) <= Math.max(a || 0, b || 0) * 0.1;
export function runSignal(list, { from = 0, now = Date.now(), least = 400 } = {}) {
  // One without a distance (a bike that stands still) counts by its time.
  const l = list.filter((x) => x.t >= from && x.t <= now && x.sec > 60 && (x.distM >= least || (!(x.distM > 0) && x.sec >= 600))).sort((a, b) => a.t - b.t), measured = l.filter((x) => x.distM > 0); if (l.length < 4) return null;
  const span = Math.max(l[0].t, from), weeks = (now - span) / WK; if (weeks < 3 || now - l.at(-1).t > 21 * D) return null;
  let set = []; for (const x of measured) { const s = measured.filter((y) => !y.inside === !x.inside && alike(x.pack, y.pack) && Math.abs(y.distM / x.distM - 1) <= 0.12); if (s.length > set.length) set = s; }
  const half = Math.min(4, weeks / 2), first = l.filter((x) => x.t < span + half * WK), last = l.filter((x) => x.t > now - half * WK), add = (a, k) => a.reduce((n, x) => n + (x[k] || 0), 0) / half, sum = (a) => add(a, 'distM'), far = (a) => Math.max(0, ...a.map((x) => x.distM));
  const k = Math.min(3, set.length >> 1), rate = (a) => mid(a.map((x) => x.sec / x.distM));
  const pace = k >= 2 ? { distM: mid(set.map((x) => x.distM)), was: rate(set.slice(0, k)), now: rate(set.slice(-k)), points: set.map((x) => ({ t: x.t, v: x.distM / x.sec })) } : null;
  // Power is held against rides of about the same time.
  let hard = []; const strong = l.filter((x) => x.watts > 0 && x.sec >= 600); for (const x of strong) { const s = strong.filter((y) => Math.abs(y.sec / x.sec - 1) <= 0.2); if (s.length > hard.length) hard = s; }
  const h = Math.min(3, hard.length >> 1), watts = (a) => mid(a.map((x) => x.watts)), power = h >= 2 ? { sec: mid(hard.map((x) => x.sec)), was: watts(hard.slice(0, h)), now: watts(hard.slice(-h)), points: hard.map((x) => ({ t: x.t, v: x.watts })) } : null;
  // Beats for each metre, on the same lot as the pace.
  const beats = set.map((x) => ({ t: x.t, v: beatsPerM(x) })).filter((x) => x.v > 0), b = Math.min(3, beats.length >> 1), per = (a) => mid(a.map((x) => x.v)), beat = pace && b >= 2 ? { distM: pace.distM, was: per(beats.slice(0, b)), now: per(beats.slice(-b)), points: beats.map((x) => ({ t: x.t, v: x.v })) } : null;
  const week = { was: sum(first), now: sum(last) }, long = { was: far(first), now: far(last) }, time = { was: add(first, 'sec'), now: add(last, 'sec') }, times = { was: first.length / half, now: last.length / half }, climb = { was: add(first, 'climbM'), now: add(last, 'climbM') };
  const top = (a) => Math.max(0, ...a.map((x) => x.pack || 0)), loaded = l.filter((x) => x.pack > 0), pack = loaded.length >= 2 ? { was: top(first), now: top(last), points: loaded.map((x) => ({ t: x.t, v: x.pack })) } : null;
  const better = [pack && pack.was > 0 && pack.now > pack.was * 1.04 && 'pack', power && power.now >= power.was * 1.02 && 'power', !measured.length && time.now > time.was * 1.1 && 'time', pace && pace.now < pace.was * 0.985 && 'pace', beat && beat.now <= beat.was * 0.97 && 'beat', week.now > week.was * 1.1 && 'week', long.now > long.was * 1.1 && 'long'].filter(Boolean);
  return { n: l.length, far: measured.length, pack, pace, beat, power, week, long, time, times, climb, better };
}

/**
 * The hardest climb then and now, [{ t, s: scale, i: place in it }], in the
 * scale used most: the first four weeks (or half of it) beside the last four.
 */
export function gradeSignal(list, { from = 0, now = Date.now() } = {}) {
  const all = list.filter((x) => x.t >= from && x.t <= now).sort((a, b) => a.t - b.t), n = {}; for (const x of all) n[x.s] = (n[x.s] || 0) + 1;
  const s = Object.keys(n).sort((a, b) => n[b] - n[a])[0], l = all.filter((x) => x.s === s); if (!l.length) return null;
  const top = (a) => Math.max(...a.map((x) => x.i)), weeks = (now - l[0].t) / WK, half = Math.min(4, weeks / 2), last = l.filter((x) => x.t > now - half * WK), points = l.map((x) => ({ t: x.t, v: x.i }));
  if (l.length < 4 || weeks < 3 || !last.length) return { s, best: top(l), points, was: null, now: null };
  return { s, best: top(l), points, was: top(l.filter((x) => x.t < l[0].t + half * WK)), now: top(last) };
}

/** Whole weeks behind us, oldest first, as days trained: how many reached the goal. */
export function daysSignal(weeks, goal) {
  const first = weeks.findIndex((n) => n > 0), l = first < 0 ? [] : weeks.slice(first); if (!l.length) return null;
  if (l.length > 3) l.shift();   // begun on a Thursday, the first week is not a short one
  return { weeks: l.length, hit: l.filter((n) => n >= goal).length, avg: l.reduce((a, n) => a + n, 0) / l.length, goal };
}

const enough = (d) => !!d && (d.avg >= d.goal * 0.8 || d.hit / d.weeks >= 0.7);
/** 'yes' at half of the lifts up, 'partly' at a quarter, 'no' under it. */
const liftAnswer = (l) => (l.up / l.n >= 0.5 ? 'yes' : l.up / l.n >= 0.25 ? 'partly' : 'no');

/**
 * 'gain' is not one of the goals in a profile: it is asked for somebody whose
 * goal weight is above what they weigh. Faster than 0.7% a week is called fast,
 * though never to someone young or light.
 * s: { goals, weeks (since the first thing logged), lifts, weight, weighed (how many times), waist (inches), run, days, care: 'young'|'light'|null,
 * med: on weight loss medicine }
 * → [{ goal, answer: 'yes'|'partly'|'no'|'early'|'ask', why }]
 */
export function answers(s) {
  return s.goals.map((goal) => ({ goal, ...one(goal, s) }));
}
function one(goal, { goals, weeks, lifts, weight: w, weighed = 0, waist, run, sport = false, days, care, med = false }) {
  // On weight loss medicine the weight comes off on purpose, whatever goals were picked.
  const cutting = goals.includes('lose_fat') || med;
  const down = w && w.pct <= -1, up = w && w.pct >= 1, thin = ok(waist) && waist <= -0.5;
  if (goal === 'lose_fat' && !care) {
    if (weeks < 3 && (w || weighed > 1)) return { answer: 'early', why: 'weeks' };   // the first weeks are mostly water
    if (!w && !ok(waist)) return { answer: 'ask', why: 'weigh' };
    if (down || thin) {
      if (w && w.weekly < -1.1) return { answer: 'partly', why: 'fast' };
      if (lifts && lifts.n >= 3 && lifts.down / lifts.n > 0.5) return { answer: 'partly', why: 'lifts' };
      if (down && w.days >= 42 && w.weekly > -0.1) return { answer: 'partly', why: 'stalled' };
      return { answer: 'yes', why: down ? 'weight' : 'waist' };
    }
    if (weeks < 4) return { answer: 'early', why: 'weeks' };
    return { answer: 'no', why: up ? 'gaining' : 'level' };
  }
  if (goal === 'gain') {
    if (weeks < 3 && (w || weighed > 1)) return { answer: 'early', why: 'weeks' };
    if (!w) return { answer: 'ask', why: 'weigh' };
    if (up) return w.weekly > 0.7 && !care ? { answer: 'partly', why: 'quick' } : w.days >= 42 && w.weekly < 0.05 ? { answer: 'partly', why: 'stopped' } : { answer: 'yes', why: 'heavier' };
    return weeks < 4 ? { answer: 'early', why: 'weeks' } : { answer: 'no', why: down ? 'lighter' : 'same' };
  }
  if (goal === 'build_muscle' || goal === 'get_stronger') {
    if (!lifts) return weeks < 3 ? { answer: 'early', why: 'weeks' } : { answer: 'ask', why: 'lifts' };
    if (weeks < 3) return { answer: 'early', why: 'weeks' };
    const a = liftAnswer(lifts);
    if (a === 'yes') return goal === 'build_muscle' && down && !cutting ? { answer: 'partly', why: 'losing' } : { answer: 'yes', why: 'lifts' };
    // Holding what you lift while the weight comes off on purpose is the job done.
    if (cutting && !care && down && lifts.down / lifts.n <= 0.5) return { answer: 'partly', why: 'holding' };
    return { answer: a, why: 'lifts' };
  }
  if (weeks < 3) return { answer: 'early', why: 'weeks' };
  const better = !!run?.better.length, strong = lifts && liftAnswer(lifts) === 'yes';
  if (goal === 'athletic') {
    // A sport or a class has no number that goes up here, so it goes by the days.
    if (!lifts && !run) return !days || !sport ? { answer: 'ask', why: 'either' } : enough(days) ? { answer: 'yes', why: 'doing' } : days.avg >= days.goal * 0.4 ? { answer: 'partly', why: 'doing' } : { answer: 'no', why: 'doing' };
    const got = [lifts && strong, run && better].filter((x) => x !== null && x !== undefined && x !== false).length, of = (lifts ? 1 : 0) + (run ? 1 : 0);
    return { answer: got === of ? 'yes' : got ? 'partly' : lifts && liftAnswer(lifts) === 'partly' ? 'partly' : 'no', why: 'both' };
  }
  // General fitness, and losing weight for someone it is not meant for: turning up, and anything getting better.
  if (!days) return { answer: 'ask', why: 'either' };
  return enough(days) || ((better || strong) && days.avg >= days.goal * 0.6) ? { answer: 'yes', why: better || strong ? 'better' : 'days' } : days.avg >= days.goal * 0.4 ? { answer: 'partly', why: 'days' } : { answer: 'no', why: 'days' };
}

/**
 * What is likeliest in the way, one thing, from what is logged; null when all
 * is well or it is too soon. sleep: hours a night or null; short: muscles under
 * their range; stuck: a lift that has stopped.
 */
export function inTheWay(list, { days, sleep = null, short = [], stuck = null } = {}) {
  const bad = list.filter((a) => ['no', 'partly', 'ask'].includes(a.answer) && a.why !== 'holding'), has = (...w) => bad.find((a) => w.includes(a.why)); if (!bad.length) return null;
  if (has('weigh')) return 'weigh';
  if (has('fast')) return 'fast';
  if (has('quick')) return 'less';
  if (has('same', 'lighter', 'stopped')) return 'more';
  if (has('losing')) return 'eat';
  if (days && days.avg < days.goal * 0.75) return 'days';
  if (has('level', 'gaining', 'stalled')) return 'food';
  if (ok(sleep) && sleep < 6.5) return 'sleep';
  if (!has('lifts')) return null;
  return short.length ? 'sets' : stuck ? 'stuck' : null;
}
