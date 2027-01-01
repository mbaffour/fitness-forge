// ═══════════════════════════════════════════
//   FITNESS FORGE — Games
//   The rules of the deck, the dice, the weekly bingo card and the long walk.
//   Pure, and every shuffle comes from a seed, so two people can be dealt the
//   same cards and a game picked up after a reload goes on where it was.
//   tools/test-games.mjs
// ═══════════════════════════════════════════

// ── CHANCE ──────────────────────────────────────────────────────────────────
// mulberry32: small, even, and the same everywhere.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function seedOf(text) { let h = 2166136261; for (const c of String(text)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
export function shuffle(list, r) { const l = list.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }

// ── MOVES ───────────────────────────────────────────────────────────────────
// Nothing here needs any kit or a bench. `x` is how a card's number becomes
// reps: ten burpees are not ten jumping jacks.
export const SUITS = ['spade', 'heart', 'club', 'diamond'];
export const SLOTS = ['push', 'legs', 'core', 'whole', 'legs', 'core'];   // the deck uses the first four, the dice all six
export const MOVES = {
  push:  [['pushup', 1], ['wg_plank_shoulder_tap', 2], ['fx_Push_Up_Wide', 1], ['pike_pu', 0.7], ['diamond_pu', 0.7], ['wg_knee_push_up', 1], ['wg_wall_push_up', 1]],
  legs:  [['squat_bw', 1.5], ['hipthrust_bw', 1.5], ['lunge_bw', 1], ['wg_skater_hop', 1.5], ['jump_sq', 0.8], ['wg_glute_bridge_march', 1.5]],
  core:  [['crunch', 1.5], ['deadbug', 1], ['wg_bicycle_crunch', 1.5], ['mtn_climber', 2], ['fx_Sit_Up', 1], ['v_up', 0.7], ['wg_heel_tap', 2]],
  whole: [['wg_jumping_jack', 2], ['wg_high_knees', 2], ['wg_plank_jack', 1.5], ['fx_Star_Jump', 0.8], ['burpee', 0.6]],
};
const X = new Map(Object.values(MOVES).flat());
export const kindOfMove = (id) => Object.keys(MOVES).find((k) => MOVES[k].some(([m]) => m === id)) || null;
export const LEVELS = [['easy', 'Easier', 0.6], ['std', 'Standard', 1], ['hard', 'Harder', 1.4]];
const lvl = (id) => LEVELS.find(([k]) => k === id) || LEVELS[1];
export const repsFor = (n, id, level = 'std') => Math.max(1, Math.round(n * (X.get(id) || 1) * lvl(level)[2]));
export function startMoves(level) {
  return level === 'beginner' ? ['wg_knee_push_up', 'squat_bw', 'crunch', 'wg_jumping_jack', 'hipthrust_bw', 'deadbug'] : ['pushup', 'squat_bw', 'crunch', 'burpee', 'lunge_bw', 'mtn_climber'];
}
// One of ours in every place, whatever was stored.
export function cleanMoves(list, n = 6, level = null) {
  const d = startMoves(level), out = [];
  for (let i = 0; i < n; i++) {
    const v = Array.isArray(list) ? list[i] : null, k = SLOTS[i], free = (id) => MOVES[k].some(([m]) => m === id) && !out.includes(id);
    out.push(free(v) ? v : free(d[i]) ? d[i] : MOVES[k].map(([m]) => m).find(free));
  }
  return out;
}

// ── THE DECK ────────────────────────────────────────────────────────────────
// 13 is one of each number, 26 two, 52 all four, so every deck of a size asks
// for the same total and times can be compared.
export const SIZES = [13, 26, 52];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const points = (r) => (r === 0 ? 11 : Math.min(10, r + 1));
export function dealt(seed, size = 26) {
  const r = rng(seed), each = (SIZES.includes(size) ? size : 26) / 13, out = [];
  // Suits are handed out in turn from a shuffled order, so a short deck does
  // not come out all push-ups.
  let bag = [];
  for (const rank of shuffle(RANKS.map((_, i) => i), r)) {
    const mine = [];
    while (mine.length < each) { if (!bag.length) bag = shuffle([0, 1, 2, 3], r); const i = bag.findIndex((s) => !mine.includes(s)); if (i < 0) { bag = [...bag, ...shuffle([0, 1, 2, 3], r)]; continue; } mine.push(bag.splice(i, 1)[0]); }
    for (const suit of mine) out.push({ suit, rank });
  }
  return shuffle(out, r);
}

// ── THE DICE ────────────────────────────────────────────────────────────────
// One picks the move, two make the number, and a double counts twice.
export const MINUTES = [5, 10, 15, 20];
export function rollAt(seed, i) {
  const r = rng((seed ^ Math.imul(i + 1, 0x9E3779B1)) >>> 0), d = () => 1 + Math.floor(r() * 6);
  const move = d() - 1, a = d(), b = d();
  return { move, a, b, double: a === b, n: (a + b) * (a === b ? 2 : 1) };
}

// ── A GAME ──────────────────────────────────────────────────────────────────
// { k: 'deck'|'dice', n: size or minutes, lv, seed, ids, at, turn, paused, t0, done, dare }
export function cleanGame(g, now = Date.now()) {
  if (!g || typeof g !== 'object' || !['deck', 'dice'].includes(g.k)) return null;
  const deck = g.k === 'deck', n = Number(g.n), seed = Number(g.seed), turn = Number(g.turn);
  if (!(deck ? SIZES : MINUTES).includes(n) || !Number.isInteger(seed) || seed < 0 || seed > 0xFFFFFFFF) return null;
  const dare = Number(g.dare), spent = Number(g.spent);
  return { k: g.k, n, lv: lvl(g.lv)[0], seed, ids: cleanMoves(g.ids, deck ? 4 : 6), turn: Number.isInteger(turn) && turn >= 0 ? Math.min(turn, deck ? n : 2000) : 0,
    spent: Number.isFinite(spent) && spent >= 0 ? Math.min(spent, 6 * 36e5) : 0, from: Number.isFinite(g.from) && g.from <= now ? g.from : null, ...(dare > 0 && dare < 36000 ? { dare: Math.round(dare) } : {}) };
}
export const spentMs = (g, now = Date.now()) => g.spent + (g.from ? Math.max(0, now - g.from) : 0);
export function turnAt(g, i) {
  if (g.k === 'deck') { const c = dealt(g.seed, g.n)[i]; return c ? { ...c, id: g.ids[c.suit], reps: repsFor(points(c.rank), g.ids[c.suit], g.lv) } : null; }
  const r = rollAt(g.seed, i); return { ...r, id: g.ids[r.move], reps: repsFor(r.n, g.ids[r.move], g.lv) };
}
// What was done: reps for each move, most first.
export function tally(g) {
  const by = new Map();
  if (g.k === 'deck') for (const c of dealt(g.seed, g.n).slice(0, g.turn)) by.set(g.ids[c.suit], (by.get(g.ids[c.suit]) || 0) + repsFor(points(c.rank), g.ids[c.suit], g.lv));
  else for (let i = 0; i < g.turn; i++) { const t = turnAt(g, i); by.set(t.id, (by.get(t.id) || 0) + t.reps); }
  return [...by].map(([id, reps]) => ({ id, reps })).sort((a, b) => b.reps - a.reps);
}
// As sets, so the muscles count it as about the work it was: a card with three
// push-ups on it is not a set of push-ups.
export function asSets(reps, id) {
  const per = 12 * (X.get(id) || 1), n = Math.max(1, Math.min(12, Math.round(reps / per))), base = Math.floor(reps / n);
  return Array.from({ length: n }, (_, i) => base + (i < reps - base * n ? 1 : 0));
}
export const sameGame = (a, b) => a && b && a.k === b.k && a.n === b.n && a.lv === b.lv && a.ids.length === b.ids.length && [...a.ids].sort().join() === [...b.ids].sort().join();
// Kept with the session it became. `all` is a deck finished to the last card.
export function cleanPlayed(g) {
  const c = cleanGame(g); if (!c) return null;
  const sec = Number(g.sec), reps = Number(g.reps);
  return { k: c.k, n: c.n, lv: c.lv, seed: c.seed, ids: c.ids, turn: c.turn, sec: Number.isFinite(sec) ? Math.max(0, Math.min(21600, Math.round(sec))) : 0, reps: Number.isFinite(reps) ? Math.max(0, Math.min(99999, Math.round(reps))) : 0, all: g.all === true };
}
// The best before: the quickest whole deck, the most reps with the dice.
export function bestOf(played, g) {
  const l = played.filter((p) => p && p.all && sameGame(p, g)); if (!l.length) return null;
  return l.reduce((a, b) => (g.k === 'deck' ? (b.sec < a.sec ? b : a) : b.reps > a.reps ? b : a));
}

// ── A DARE ──────────────────────────────────────────────────────────────────
// The same game for someone else, in a link: nothing about the sender but the
// number to beat. d~26~std~seed~ids~number
export const dareCode = (g, score) => [g.k === 'deck' ? 'd' : 'r', g.n, g.lv, g.seed.toString(36), g.ids.map((id) => MOVES[kindOfMove(id)].findIndex(([m]) => m === id)).join(''), Math.max(0, Math.round(score))].join('-');
export function readDare(text) {
  const m = /(?:#play=|^)([dr])-(\d{1,2})-(easy|std|hard)-([0-9a-z]{1,7})-(\d{4,6})-(\d{1,5})(?=$|\s)/.exec(String(text || '').trim()); if (!m) return null;
  const deck = m[1] === 'd'; if (m[5].length !== (deck ? 4 : 6)) return null;
  const ids = [...m[5]].map((c, i) => MOVES[SLOTS[i]][+c]?.[0]); if (ids.some((x) => !x) || new Set(ids).size !== ids.length) return null;
  const g = cleanGame({ k: deck ? 'deck' : 'dice', n: +m[2], lv: m[3], seed: parseInt(m[4], 36), ids, dare: +m[6] });
  return g?.dare ? g : null;
}

// ── BINGO ───────────────────────────────────────────────────────────────────
// Nine squares a week, the same all week, filled in by the logs. The middle one
// is always the same. [id, what the square says, what counts, facts → done]
export const SQUARES = [
  ['early', 'Train before 7 am', 'Any workout you start before seven.', (f) => f.early],
  ['late', 'Train after 9 pm', 'Any workout after nine in the evening.', (f) => f.late],
  ['stretch', 'Stretch', 'A routine from the Stretch page.', (f) => f.stretch],
  ['new', 'Try a new exercise', 'One you have never logged before.', (f) => f.fresh],
  ['record', 'Set a record', 'Beat your best on any lift.', (f) => f.records],
  ['walk', 'Walk a mile or more', 'A walk, a hike or a wheelchair push, in one go.', (f) => f.walkM >= 1600],
  ['far', 'Go 5 km', 'On foot or on wheels, in one go.', (f) => f.farM >= 5000],
  ['three', 'Train on 3 days', 'Three different days this week.', (f) => f.days >= 3],
  ['inarow', 'Two days in a row', 'Training or a walk on both.', (f) => f.run >= 2],
  ['sets', '15 sets in a workout', 'Warm-ups do not count.', (f) => f.maxSets >= 15],
  ['short', 'Fit in a short one', 'A workout of 25 minutes or less.', (f) => f.short],
  ['long', 'Train for an hour', 'One workout, start to finish.', (f) => f.long],
  ['legs', 'Train your legs', 'Quads, hamstrings or glutes.', (f) => ['quads', 'hamstrings', 'glutes'].some((m) => f.muscles.has(m))],
  ['core', 'Train your core', 'Abs or obliques, any exercise.', (f) => ['core', 'obliques'].some((m) => f.muscles.has(m))],
  ['pull', 'Pull something', 'Any exercise for your back.', (f) => f.muscles.has('back')],
  ['eight', 'Work 8 muscles', 'Across the whole week.', (f) => f.muscles.size >= 8],
  ['weekend', 'Move at the weekend', 'Saturday or Sunday, anything logged.', (f) => f.weekend],
  ['sleep', 'Log 3 nights of sleep', 'On the Sleep page.', (f) => f.nights >= 3],
  ['food', 'Log food on 3 days', 'On the Nutrition page.', (f) => f.foodDays >= 3],
  ['weigh', 'Weigh in', 'Or measure anything, on Body & Metrics.', (f) => f.measured],
  ['carry', 'Hold or carry', 'A plank, a hang, a farmer’s carry.', (f) => f.hold],
  ['sport', 'Play a sport', 'Soccer, a swim, yoga: anything of the kind you logged under Activities.', (f) => f.sport],
];
const CENTRE = ['game', 'Play a game', 'The deck, the dice or a sealed workout.', (f) => f.game];
export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const square = ([id, label, hint, test]) => ({ id, label, hint, test });
export function cardFor(week, swap = null) {
  const l = shuffle(SQUARES, rng(seedOf(`bingo:${week}`))), nine = l.slice(0, 8);
  // One square a week can be traded for the next in the pile.
  if (swap?.week === week && Number.isInteger(swap.i) && swap.i >= 0 && swap.i < 9 && swap.i !== 4) nine[swap.i > 4 ? swap.i - 1 : swap.i] = l[8];
  nine.splice(4, 0, CENTRE);
  return nine.map(square);
}
export function bingo(week, facts, swap) {
  const squares = cardFor(week, swap).map((s) => ({ ...s, done: !!s.test(facts) })), lines = LINES.filter((l) => l.every((i) => squares[i].done));
  return { squares, lines, count: squares.filter((s) => s.done).length };
}

// ── THE LONG WALK ───────────────────────────────────────────────────────────
// A real trail, walked with whatever is logged on foot from the day it began.
// trips: [{ t (ms), m }]; stops: [[name, metres from the start], …]
export function journeyAt(trail, trips) {
  const end = trail.stops.at(-1)[1], l = trips.filter((x) => x.m > 0 && Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
  let m = 0, at = 0, doneAt = null; const seen = trail.stops.map(([name, d]) => ({ name, m: d, t: null }));
  seen[0].t = l[0]?.t ?? null;
  for (const x of l) { m += x.m; while (at + 1 < seen.length && seen[at + 1].m <= m) seen[++at].t = x.t; if (at === seen.length - 1) { doneAt = x.t; break; } }
  const next = seen[at + 1] || null;
  return { m: Math.min(m, end), end, pct: Math.min(1, m / end), stops: seen, at, next, left: next ? next.m - m : 0, doneAt, trips: l.length };
}

// ── WHAT IS STORED ──────────────────────────────────────────────────────────
// { moves, size, mins, lv, swap: { week, i }, seen: { week, lines }, journey: { id, from }, walked: [{ id, from, to }] }
const DAY = /^\d{4}-\d\d-\d\d$/, day = (v) => (typeof v === 'string' && DAY.test(v) ? v : null);
export function cleanPlay(p, trails = [], level = null) {
  const o = p && typeof p === 'object' && !Array.isArray(p) ? p : {}, has = (id) => trails.some((t) => t.id === id), j = o.journey;
  return {
    moves: cleanMoves(o.moves, 6, level), size: SIZES.includes(o.size) ? o.size : 26, mins: MINUTES.includes(o.mins) ? o.mins : 10, lv: LEVELS.some(([k]) => k === o.lv) ? o.lv : level === 'beginner' ? 'easy' : 'std',
    swap: day(o.swap?.week) && Number.isInteger(o.swap.i) && o.swap.i >= 0 && o.swap.i < 9 ? { week: o.swap.week, i: o.swap.i } : null,
    seen: day(o.seen?.week) ? { week: o.seen.week, lines: Math.max(0, Math.min(8, Math.round(Number(o.seen.lines) || 0))) } : null,
    journey: j && has(j.id) && day(j.from) ? { id: j.id, from: j.from } : null,
    walked: (Array.isArray(o.walked) ? o.walked : []).filter((w) => w && has(w.id) && day(w.from) && day(w.to)).slice(0, 60).map((w) => ({ id: w.id, from: w.from, to: w.to })),
  };
}
