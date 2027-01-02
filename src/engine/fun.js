// ═══════════════════════════════════════════
//   FITNESS FORGE — Fun numbers
//   What all those push-ups and squats come to: how many, how high, the most in
//   a day, and how far to the next round number. Pure (tools/test-fun.mjs).
// ═══════════════════════════════════════════
import { wasAt } from './zones.js';
import { EXERCISES, isTimedMove, isStretch, cardioOf } from '../data/exercises.js';

// What is counted together, by name. `rise` is how far one of them goes up, as a
// part of someone's height: a judgement, and the page says "about". `who`: what
// goes up. Without it, it is the person.
export const KINDS = [
  { id: 'pushups', name: 'Push-ups', one: 'push-up', ex: 'pushup', is: /push.?up/i, not: /plank|tap|scap|machine/i, rise: 0.2, who: 'Your chest' },
  { id: 'squats', name: 'Squats', one: 'squat', ex: 'squat_bw', is: /squat/i, not: /split|stretch|hold/i, rise: 0.24 },
  { id: 'pulls', name: 'Pull-ups', one: 'pull-up', ex: 'pullup', is: /\b(pull|chin).?ups?\b/i, not: /scap/i, rise: 0.33 },
  { id: 'dips', name: 'Dips', one: 'dip', ex: 'dips', is: /\bdips?\b/i, not: /hip|squat|plank/i, rise: 0.2 },
  { id: 'lunges', name: 'Lunges', one: 'lunge', ex: 'lunge_bw', is: /lunge|split squat/i, not: /stretch/i, rise: 0.2 },
  { id: 'burpees', name: 'Burpees', one: 'burpee', ex: 'burpee', is: /burpee/i, rise: 0.8 },
  { id: 'situps', name: 'Sit-ups and crunches', one: 'sit-up', ex: 'crunch', is: /sit.?up|crunch/i, not: /stretch/i },
  { id: 'bridges', name: 'Hip thrusts and bridges', one: 'bridge', ex: 'hipthrust_bw', is: /hip.?thrust|glute bridge/i, not: /hold|stretch/i, rise: 0.15, who: 'Your hips' },
  { id: 'jacks', name: 'Jumping jacks', one: 'jumping jack', ex: 'wg_jumping_jack', is: /jumping.?jack|star jump/i },
  { id: 'swings', name: 'Kettlebell swings', one: 'swing', ex: 'kb_swing', is: /swing/i, not: /hammer|arm|leg/i, rise: 0.4, who: 'The bell' },
  { id: 'deadlifts', name: 'Deadlifts', one: 'deadlift', ex: 'deadlift', is: /deadlift/i, rise: 0.3, who: 'The weight' },
  { id: 'bench', name: 'Bench presses', one: 'bench press', ex: 'bench_bb', is: /bench press/i, rise: 0.22, who: 'The weight' },
  { id: 'rows', name: 'Rows', one: 'row', ex: 'row_db', is: /\brows?\b/i },
  { id: 'curls', name: 'Curls', one: 'curl', ex: 'curl_db', is: /curl/i, not: /leg|ham|nordic|back|finger|wrist/i },
  { id: 'calves', name: 'Calf raises', one: 'calf raise', ex: 'calfr_bw', is: /calf raise/i, not: /seated|press/i, rise: 0.05 },
];
export const getKind = (id) => KINDS.find((k) => k.id === id) || null;
const made = {};
/** The kind an exercise is counted with; the first that fits. */
export function kindFor(id, name = EXERCISES[id]?.name || '') {
  if (!name || (EXERCISES[id] && (isStretch({ id, ...EXERCISES[id] }) || isTimedMove(id) || cardioOf(id)))) return null;
  const k = `${id}|${name}`; if (!(k in made)) made[k] = KINDS.find((x) => x.is.test(name) && !x.not?.test(name)) || null;
  return made[k];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/, pad = (n) => String(n).padStart(2, '0');
const key = (d) => { if (DAY.test(d)) return d; const x = wasAt(d); return Number.isFinite(x.getTime()) ? `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` : ''; };
const count = (v, hi = 5000) => { const n = Math.round(Number(v)); return n > 0 ? Math.min(hi, n) : 0; };
const noon = (d) => Date.parse(`${d}T12:00:00Z`);

/** Every set that counts, one row each: { d, k, n } for reps, { d, k: 'holds', n: seconds } for what is held.
 *  `daily` are the days of daily challenges: { d, exId, n }, which are in no workout. */
export function repRows({ sessions = [], daily = [] }) {
  const out = [];
  const put = (d, id, name, n, sec, set) => { if (!d) return; if (EXERCISES[id] && isTimedMove(id) && !isStretch({ id, ...EXERCISES[id] }) && !cardioOf(id)) { const s = count(sec, 3600); if (s) out.push({ d, k: 'holds', n: s, set }); return; } const k = kindFor(id, name), r = count(n); if (k && r) out.push({ d, k: k.id, n: r, set }); };
  for (const s of sessions) { const d = key(s?.date); if (!d || s.workoutType === 'mobility') continue; for (const e of s.exercises || []) for (const x of e?.sets || []) if (x?.completed && !x.warmup) put(d, e.exId, EXERCISES[e.exId]?.name || e.exName || '', x.reps, x.seconds, !x.drop); }
  for (const x of daily) if (DAY.test(x?.d) && EXERCISES[x.exId]) put(x.d, x.exId, EXERCISES[x.exId].name, x.n, x.n, false);
  return out;
}

export const ROUND = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];
/** The round number just gone past, when there is one. */
export const passed = (was, now) => ROUND.filter((r) => was < r && now >= r).at(-1) || 0;

/** One kind between two days (`to` not in it): null when there is none of it. */
export function tell(rows, k, { from = '', to = '9999', today } = {}) {
  const l = rows.filter((r) => r.k === k && r.d >= from && r.d < to); if (!l.length) return null;
  const by = new Map(), week = Array(7).fill(0); let n = 0, set = 0;
  for (const r of l) { n += r.n; by.set(r.d, (by.get(r.d) || 0) + r.n); week[(new Date(noon(r.d)).getUTCDay() + 6) % 7] += r.n; if (r.set) set = Math.max(set, r.n); }
  const [d, most] = [...by].reduce((a, x) => (x[1] > a[1] ? x : a)), top = Math.max(...week), i = week.indexOf(top);
  const out = { k, n, days: by.size, day: { d, n: most }, set, week, fav: by.size >= 6 && top / n >= 0.25 && week.filter((x) => x === top).length === 1 ? i : -1, next: null };
  if (today && k !== 'holds') {   // how soon, at the pace of the last four weeks
    const goal = ROUND.find((r) => r > n); if (goal) { const since = noon(today) - 27 * 864e5, lately = l.filter((r) => noon(r.d) >= since && r.d <= today).reduce((a, r) => a + r.n, 0), days = lately ? Math.ceil((goal - n) / (lately / 28)) : 0; out.next = { goal, left: goal - n, days: days && days <= 365 ? days : 0, pct: Math.floor((100 * n) / goal) }; }
  }
  return out;
}
/** All kinds there are, the most first. */
export const tellAll = (rows, o) => KINDS.map((k) => tell(rows, k.id, o)).filter(Boolean).sort((a, b) => b.n - a.n);

// ── AS HIGH AS ──────────────────────────────────────────────────────────────
// In metres, each read on its Wikipedia page (January 2027): to the tip, the
// torch or the summit, above the ground or above the sea. A giraffe is round.
export const HIGH = [[5, 'a giraffe'], [56, 'the Leaning Tower of Pisa'], [93, 'the Statue of Liberty'], [227, 'a tower of the Golden Gate Bridge'], [330, 'the Eiffel Tower'], [443, 'the Empire State Building'], [830, 'the Burj Khalifa'], [1345, 'Ben Nevis'], [3776, 'Mount Fuji'], [8849, 'Mount Everest']];
/** How far up so many of them go, in metres; 0 for what does not go up. */
export const riseOf = (k, n, cm) => { const r = getKind(k)?.rise; return r ? r * (cm >= 100 && cm <= 250 ? cm / 100 : 1.7) * n : 0; };
const times = (r) => (r < 3 ? String(Math.round(r * 2) / 2).replace(/^(\d)\.5$/, '$1½') : Math.round(r).toLocaleString('en-US'));
/** { say: 'about as high as …', next: { name, left, pct } }, or null under a giraffe. */
export function asHigh(m) {
  const at = HIGH.filter(([h]) => m >= h * 0.95).at(-1); if (!at) return null;
  const r = m / at[0], up = HIGH.find(([h]) => h > at[0]);
  return { name: at[1], say: r < 1.25 ? `about as high as ${at[1]}` : `about ${times(r)} times as high as ${at[1]}`, next: up ? { name: up[1], left: Math.max(1, Math.round(up[0] - m)), pct: Math.min(99, Math.floor((100 * m) / up[0])) } : null };
}
// How far: a marathon is 42.195 km, the Channel 34 km at its narrowest, the
// equator 40,075 km.
export function asFar(m, swum = false) {
  if (swum) return m >= 34000 * 0.95 ? `about ${m < 34000 * 1.25 ? 'once' : `${times(m / 34000)} times`} across the English Channel` : '';
  if (m >= 400750) return `${(Math.round(m / 40075) / 10).toLocaleString('en-US')}% of the way round the world`;
  return m >= 42195 * 0.95 ? (m < 42195 * 1.25 ? 'about a marathon' : `about ${times(m / 42195)} marathons`) : '';
}
/** Time spent holding still. A half is 45 minutes, the rest are round. */
export const asLong = (sec) => { const l = [[2700, 'one half of a soccer match', 'halves of a soccer match'], [7200, 'a whole film', 'whole films'], [28800, 'a night’s sleep', 'nights of sleep'], [86400, 'a whole day', 'whole days']].filter(([s]) => sec >= s * 0.95).at(-1); if (!l) return ''; const r = sec / l[0]; return r < 1.25 ? `about ${l[1]}` : `about ${times(r)} ${l[2]}`; };

/** For the story of a period: what was counted most, when it is a good number. Only what goes up, so there is something to hold it against. */
export function countedMost(rows, from, to, cm) {
  const x = tellAll(rows, { from, to }).filter((y) => getKind(y.k).rise && y.n >= 100)[0]; if (!x) return null;
  const m = riseOf(x.k, x.n, cm); return { kind: x.k, n: x.n, m, high: asHigh(m)?.say || '', day: x.day };
}
