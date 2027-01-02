// ═══════════════════════════════════════════
//   FITNESS FORGE — Challenges for right now, and big totals: the rules
//   What each asks for, step by step, what is a better score, the link to send
//   one, and how far a total has come. Pure (tools/test-feats.mjs); what there
//   is to do is data/challenges.js.
//
//   one going on { id, lv, turn, spent, from, dare? }
//   one done     { k: 'feat', id, lv, v: the score, sec, reps, all }
//   a best       play.feats['id.lv'] = { v, at, n: how often }
//   a total      { id, goal, days, startedAt: 'YYYY-MM-DD' }
// ═══════════════════════════════════════════
import { FEATS, getFeat, getTotal, getChallenge } from '../data/challenges.js';
import { rng, seedOf, shuffle } from './games.js';

export const LEVELS = [['easy', 'Easier', 0.6], ['std', 'As it is', 1], ['hard', 'Harder', 1.4]];
const LV = LEVELS.map(([k]) => k), times = (lv) => (LEVELS.find(([k]) => k === lv) || LEVELS[1])[2];
/** Only what is raced against the clock has levels: the others measure themselves. */
export const hasLevels = (f) => f.kind === 'time';
export const levelOf = (f, lv) => (hasLevels(f) && LV.includes(lv) ? lv : 'std');
export const movesOf = (f) => (f.moves ? f.moves.map(([id]) => id) : [f.id1]);
export const isTimedFeat = (f) => f.kind === 'hold';
/** A lower score is better only against the clock. */
export const lessIsMore = (f) => f.kind === 'time';
export const better = (f, a, b) => (lessIsMore(f) ? a < b : a > b);
/** What the score is counted in. */
export const unitOf = (f) => ({ time: 'time', hold: 'time', call: 'time', climb: 'minutes' }[f.kind] || 'reps');

const scaled = (n, lv) => Math.max(1, Math.round(n * times(lv)));
/** Every step of one that has an end: [{ id, reps, round, of }]. */
export function stepsOf(f, lv = 'std') {
  if (f.kind !== 'time') return [];
  const out = [], of = f.pile ? f.moves.length : f.steps ? f.steps.length : f.rounds;
  for (let r = 0; r < of; r++) for (const [id, n] of f.pile ? f.moves.slice(0, r + 1) : f.moves) out.push({ id, reps: scaled(n * (f.steps ? f.steps[r] : 1), lv), round: r + 1, of });
  return out;
}
/** What is to be done at a turn; null when there is no more. */
export function stepAt(f, turn, lv = 'std') {
  if (f.kind === 'time') return stepsOf(f, lv)[turn] || null;
  if (f.kind === 'amrap') { const [id, reps] = f.moves[turn % f.moves.length]; return { id, reps, round: Math.floor(turn / f.moves.length) + 1, of: 0 }; }
  if (f.kind === 'climb') return { id: f.id1, reps: f.by * (turn + 1), round: turn + 1, of: 0 };
  return { id: f.id1, reps: 0, round: 1, of: 1 };
}
/** The whole of it, added up: [{ id, reps }]. */
export function tallyOf(f, turn, lv = 'std', extra = 0) {
  const by = new Map(), put = (id, n) => n > 0 && by.set(id, (by.get(id) || 0) + n);
  for (let i = 0; i < turn; i++) { const s = stepAt(f, i, lv); if (!s) break; put(s.id, s.reps); }
  if (extra > 0) put(stepAt(f, turn, lv)?.id || movesOf(f)[0], extra);
  return [...by].map(([id, reps]) => ({ id, reps }));
}
/** In words, for the list: what it is made of. */
export function sayFeat(f, nameOf, lv = 'std') {
  const min = (s) => (s % 60 ? `${s} seconds` : `${s / 60} minute${s === 60 ? '' : 's'}`);
  if (f.kind === 'time') { const t = tallyOf(f, 999, lv), all = t.reduce((a, x) => a + x.reps, 0); return t.length === 1 ? `${all} × ${nameOf(t[0].id)}` : `${all} reps, ${t.length} moves`; }
  if (f.kind === 'amrap') return `${f.mins} minutes, ${f.moves.length} moves`;
  if (f.kind === 'max') return `${nameOf(f.id1)}, ${f.sec ? min(f.sec) : 'one set'}`;
  if (f.kind === 'climb') return `${nameOf(f.id1)}, ${f.by} more every minute`;
  return `${nameOf(f.id1)}${f.kind === 'call' ? `, up to ${min(f.sec)}` : ''}`;
}

// ── DOWN, AND UP ────────────────────────────────────────────────────────────
/** When the phone calls: [{ t: seconds, down }], the same number of each. Never under two seconds apart. */
export function callsOf(f, seed) {
  const r = rng(seed >>> 0), out = []; let t = 1;
  while (t < f.sec - 8) { const held = 2 + Math.round(r() * (t > f.sec * 0.5 ? 10 : 6)), free = 2 + Math.round(r() * 3); if (t + held > f.sec - 1) break; out.push({ t, down: true }, { t: t + held, down: false }); t += held + free; }
  return out;
}

// ── ONE OF TODAY ────────────────────────────────────────────────────────────
/** The same one all day, and every one before any comes again. */
export function featOfDay(day, list = FEATS) {
  if (!list.length) return null; const n = Math.floor(Date.parse(`${day}T12:00:00Z`) / 864e5), turn = Math.floor(n / list.length);
  return shuffle(list, rng(seedOf(`feat ${turn}`)))[((n % list.length) + list.length) % list.length];
}

// ── KEEPING ─────────────────────────────────────────────────────────────────
const int = (v, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(0, n)) : 0; };
const TOP = 86400;
/** From a draft, which can hold anything. Only what goes step by step is picked up again. */
export function cleanGoing(v, now = Date.now()) {
  const f = v && typeof v === 'object' && getFeat(v.id); if (!f || !['time', 'amrap', 'climb'].includes(f.kind)) return null;
  const lv = levelOf(f, v.lv), dare = int(v.dare, TOP), turn = int(v.turn, 999);
  return { id: f.id, lv, turn: f.kind === 'time' ? Math.min(turn, stepsOf(f, lv).length - 1) : turn, spent: int(v.spent, 6 * 36e5), from: Number.isFinite(v.from) && v.from <= now ? v.from : null, ...(dare ? { dare } : {}) };
}
/** What is kept with the workout it became. */
export function cleanDone(g) {
  const f = g && typeof g === 'object' && g.k === 'feat' && getFeat(g.id); if (!f) return null;
  return { k: 'feat', id: f.id, lv: levelOf(f, g.lv), v: int(g.v, TOP), sec: int(g.sec, TOP), reps: int(g.reps, 99999), all: g.all === true };
}
export const keyOf = (f, lv) => `${f.id}.${levelOf(f, lv)}`;
export function cleanBests(v, now = Date.now()) {
  const out = {}; if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const f of FEATS) for (const lv of hasLevels(f) ? LV : ['std']) { const x = Object.hasOwn(v, `${f.id}.${lv}`) && v[`${f.id}.${lv}`], s = x && int(x.v, TOP); if (s) out[`${f.id}.${lv}`] = { v: s, at: Number.isFinite(x.at) && x.at > 0 && x.at <= now ? x.at : now, n: Math.max(1, int(x.n, 9999)) }; }
  return out;
}

/** The best there is in the workouts that are left, once one has gone. */
export function bestFrom(sessions, f, lv) {
  let b = null; for (const s of sessions) { const g = s?.game; if (g?.k !== 'feat' || g.id !== f.id || g.lv !== lv || !g.all || !g.v) continue; const at = Date.parse(s.date) || 1; b = { ...(!b || better(f, g.v, b.v) ? { v: g.v, at } : b), n: (b?.n || 0) + 1 }; }
  return b;
}

/** How they have gone: [{ f, lv, tries: [{ t, v }] oldest first, first, best, better: by how much, last }], the latest first. One left halfway is not a try. */
export function featTries(sessions, from = 0) {
  const m = new Map();
  for (const s of sessions || []) {
    const g = s?.game, t = Date.parse(s?.date), f = g?.k === 'feat' && getFeat(g.id); if (!f || !g.all || !(g.v > 0) || !Number.isFinite(t) || t < from) continue;
    const lv = levelOf(f, g.lv), k = `${f.id}.${lv}`; if (!m.has(k)) m.set(k, { f, lv, tries: [] }); m.get(k).tries.push({ t, v: g.v });
  }
  return [...m.values()].map((x) => { x.tries.sort((a, b) => a.t - b.t); const first = x.tries[0].v, best = x.tries.reduce((a, y) => (better(x.f, y.v, a) ? y.v : a), first); return { ...x, first, best, better: Math.abs(best - first), last: x.tries.at(-1).t }; }).sort((a, b) => b.last - a.last);
}

// ── BETWEEN TWO DAYS ────────────────────────────────────────────────────────
const at0 = (d) => Date.parse(`${d}T00:00`);
/** What someone took on from `from` up to `to` (not in it), finished first:
 *  a daily one   { kind: 'daily', id, n: days of it, sum, done, best, after }
 *  a total made  { kind: 'total', id, d, got }
 *  one right now { kind: 'feat', id, lv, n, best, t, base: what it was before, up, by }
 *  `daily` holds the one being done and the ones behind, `made` totals that are
 *  there and not taken yet. One of these left halfway is not a try. */
export function tookOn({ sessions = [], daily = [], made = [] }, from, to) {
  const a = at0(from), b = at0(to), inside = (d) => DAY.test(d) && d >= from && d < to, out = [];
  for (const x of daily) {
    const c = getChallenge(x?.id); if (!c || !Array.isArray(x.log)) continue;
    const l = x.log.filter((y) => inside(y?.d)), last = x.log.reduce((m, y) => (DAY.test(y?.d) && y.d > m ? y.d : m), ''); if (!l.length) continue;
    const done = (x.over === true || x.log.length >= c.days) && inside(last);
    out.push({ kind: 'daily', id: c.id, n: l.length, sum: l.reduce((m, y) => m + int(y.n, 2000), 0), done, d: last, best: done && x.best > 0 ? x.best : null, after: done && x.after > 0 ? x.after : null });
  }
  for (const x of [...daily.filter((y) => y?.over === true).map((y) => ({ id: y.id, d: y.log?.at?.(-1)?.d, got: y.got })), ...made]) if (getTotal(x.id) && inside(x.d)) out.push({ kind: 'total', id: x.id, d: x.d, got: x.got > 0 ? x.got : null, done: true });
  for (const x of featTries(sessions.filter((s) => Date.parse(s?.date) < b))) {
    const l = x.tries.filter((y) => y.t >= a), old = x.tries.filter((y) => y.t < a); if (!l.length) continue;
    const top = (m) => m.reduce((p, y) => (better(x.f, y.v, p.v) ? y : p)), best = top(l), base = old.length ? top(old).v : l.length > 1 ? l[0].v : null;
    out.push({ kind: 'feat', id: x.f.id, lv: x.lv, n: l.length, best: best.v, t: best.t, base, up: base != null && better(x.f, best.v, base), by: base == null ? 0 : Math.abs(best.v - base) });
  }
  const rank = (x) => (x.done ? 0 : x.kind === 'daily' ? 1 : 2);
  return out.sort((x, y) => rank(x) - rank(y) || y.n - x.n || 0);
}

// ── IN TURNS ────────────────────────────────────────────────────────────────
export const MOST_MATES = 7;            // and the one whose phone it is
/** Who came where: [{ who, v, place }], best first. No score at all comes last, the same score shares its place. */
export function ranking(f, scores) {
  const l = scores.map((v, who) => ({ who, v: v || 0 })).sort((a, b) => (!a.v || !b.v ? !a.v - !b.v : lessIsMore(f) ? a.v - b.v : b.v - a.v) || a.who - b.who);
  return l.map((x, i) => ({ ...x, place: l.findIndex((y) => y.v === x.v) + 1 })).map((x, _, all) => ({ ...x, place: x.v ? x.place : all.length }));
}

// ── A DARE, IN A LINK ───────────────────────────────────────────────────────
export const dareOf = (g) => `#feat=${g.id}-${g.lv}-${g.v}`;
export function readDare(text) {
  const m = /^#feat=([a-z0-9_]{2,30})-(easy|std|hard)-(\d{1,5})$/.exec(String(text || '').trim()), f = m && getFeat(m[1]); if (!f || !+m[3] || +m[3] > TOP) return null;
  return { id: f.id, lv: levelOf(f, m[2]), dare: +m[3] };
}

// ── BIG TOTALS ──────────────────────────────────────────────────────────────
export const MOST = 3;                  // at once
const MI = 1609.344, LB = 2.2046226218;
/** The goals on offer, as they are kept: metres, pounds, seconds, or a count. */
export const goalsOf = (t, { km = false, kg = false, yd = false } = {}) => (t.unit === 'water' ? t.sizes.map((n) => n * (yd && t.of === 'swim' ? 0.9144 : 1)) : t.unit === 'height' ? (km ? t.m : t.sizes).map((n) => (km ? n : n / 3.28084)) : t.unit === 'dist' ? (km ? t.km : t.sizes).map((n) => Math.round(n * (km ? 1000 : MI))) : t.unit === 'weight' ? (kg ? t.kg : t.sizes).map((n) => Math.round(n * (kg ? LB : 1))) : t.of === 'holds' ? t.sizes.map((n) => n * 60) : t.sizes.slice());
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const plus = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const lastDay = (x) => plus(x.startedAt, x.days - 1);
export const daysLeft = (x, today) => Math.round((Date.parse(`${lastDay(x)}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 864e5) + 1;
export function cleanTotals(v, today) {
  const seen = new Set();
  return (Array.isArray(v) ? v : []).map((x) => { const t = x && typeof x === 'object' && getTotal(x.id), goal = Number(x?.goal); if (!t || seen.has(t.id) || !DAY.test(x.startedAt) || !Number.isFinite(Date.parse(x.startedAt)) || x.startedAt > today || !(goal > 0) || goal > 1e8) return null; seen.add(t.id); return { id: t.id, goal: ['height', 'water'].includes(getTotal(x.id).unit) ? Math.round(goal * 10) / 10 : Math.round(goal), days: Math.min(120, Math.max(t.days, int(x.days, 120))), startedAt: x.startedAt }; }).filter(Boolean).slice(0, MOST);
}
/** Where one stands: how much, whether it is there, and whether the days are over. */
export function standing(x, n, today) { const left = daysLeft(x, today), done = n >= x.goal; return { n, done, left: Math.max(0, left), over: !done && left <= 0, pct: Math.min(100, Math.floor((100 * n) / x.goal)) }; }
/** A little ahead or behind an even pace, once there is something to go by. */
export function paceOf(x, n, today) {
  const gone = x.days - daysLeft(x, today) + 1; if (gone < 3 || n >= x.goal) return '';
  const r = n / ((x.goal * gone) / x.days); return r >= 1.1 ? 'ahead' : r >= 0.85 ? 'on' : 'behind';
}

// Which exercises are counted for what, by their names. An ab exercise that
// only starts like a push-up is not one.
const KIND = { pushups: [/push.?up/i, /plank|tap|scap|machine/i], squats: [/squat/i, /split|stretch|hold/i], pulls: [/\b(pull|chin).?ups?\b/i, /scap/i], lunges: [/lunge|split squat/i, /stretch/i], swings: [/swing/i, /hammer|arm|leg/i] };
export const isOfKind = (of, name) => { const k = KIND[of]; return !!k && k[0].test(name) && !k[1].test(name); };
