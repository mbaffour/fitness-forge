// ═══════════════════════════════════════════
//   FITNESS FORGE — Quick games: the puzzles
//   A small sudoku, a wet floor, sliding tiles, one colour, solitaire. All of it
//   pure; chance comes in as r(). tools/test-arcade-puzzles.mjs
// ═══════════════════════════════════════════
import { rng, shuffle } from './games.js';

// ── SMALL SUDOKU ────────────────────────────────────────────────────────────
// Six by six, boxes three wide and two high, always with one answer.
const ALL6 = [0, 1, 2, 3, 4, 5], boxOf = (i) => Math.floor(i / 12) * 2 + Math.floor((i % 6) / 3);
const SEE = Array.from({ length: 36 }, (_, i) => Array.from({ length: 36 }, (_, j) => j).filter((j) => j !== i && (i % 6 === j % 6 || Math.floor(i / 6) === Math.floor(j / 6) || boxOf(i) === boxOf(j))));
function answers(v, max = 2) {
  let at = -1, can = null; for (let i = 0; i < 36; i++) if (!v[i]) { const c = [1, 2, 3, 4, 5, 6].filter((n) => !SEE[i].some((j) => v[j] === n)); if (!can || c.length < can.length) { at = i; can = c; } }
  if (at < 0) return 1; let n = 0; for (const c of can) { v[at] = c; n += answers(v, max - n); v[at] = 0; if (n >= max) break; } return n;
}
export function newSudoku(r, clues = 15) {
  const num = shuffle([1, 2, 3, 4, 5, 6], r), row = shuffle([0, 1, 2], r).flatMap((b) => shuffle([0, 1], r).map((x) => b * 2 + x)), col = shuffle([0, 1], r).flatMap((b) => shuffle([0, 1, 2], r).map((x) => b * 3 + x));
  const full = ALL6.flatMap((y) => ALL6.map((x) => num[(row[y] % 2 * 3 + Math.floor(row[y] / 2) + col[x]) % 6])), v = full.slice(); let left = 36;
  for (const i of shuffle(Array.from({ length: 36 }, (_, k) => k), r)) { if (left <= clues) break; const was = v[i]; v[i] = 0; if (answers(v.slice()) === 1) left--; else v[i] = was; }
  return { clue: v, v: v.slice(), full, at: v.indexOf(0), sec: 0 };
}
export const clash = (v, i) => !!v[i] && SEE[i].some((j) => v[j] === v[i]);
export const sudokuDone = (v) => v.every(Boolean) && !v.some((_, i) => clash(v, i));

// ── WET FLOOR ───────────────────────────────────────────────────────────────
// Eight by eight, ten puddles; the first step is dry and so is all around it, and
// it can be worked out from there without a guess.
export const SIDE = 8, WET = 10;
const NEXT = Array.from({ length: 64 }, (_, i) => { const x = i % 8, y = i >> 3, o = []; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if ((a || b) && x + a >= 0 && x + a < 8 && y + b >= 0 && y + b < 8) o.push((y + b) * 8 + x + a); return o; });
export const around = (wet, i) => NEXT[i].filter((j) => wet.includes(j)).length;
export const newFloor = () => ({ wet: null, open: [], flag: [], sec: 0, slipped: -1 });
function spread(wet, open, from) { const has = new Set(open), go = [from]; while (go.length) { const i = go.pop(); if (has.has(i)) continue; has.add(i); if (!around(wet, i)) go.push(...NEXT[i].filter((j) => !has.has(j))); } return [...has]; }
/** Can someone work it out from the first step? One number at a time, then two beside each other. */
export function workable(wet, first) {
  let open = spread(wet, [], first); const flag = new Set();
  for (let on = true; on;) {
    on = false; const has = new Set(open), dry = new Set(), rows = open.map((i) => ({ s: NEXT[i].filter((j) => !has.has(j) && !flag.has(j)), n: around(wet, i) - NEXT[i].filter((j) => flag.has(j)).length })).filter((x) => x.s.length);
    for (const a of rows) { if (!a.n) a.s.forEach((j) => dry.add(j)); else if (a.n === a.s.length) for (const j of a.s) if (!flag.has(j)) { flag.add(j); on = true; } }
    if (!on && !dry.size) for (const a of rows) for (const b of rows) if (a !== b && a.s.length < b.s.length && a.s.every((j) => b.s.includes(j))) { const rest = b.s.filter((j) => !a.s.includes(j)); if (b.n === a.n) rest.forEach((j) => dry.add(j)); else if (b.n - a.n === rest.length) for (const j of rest) if (!flag.has(j)) { flag.add(j); on = true; } }
    for (const j of dry) { open = spread(wet, open, j); on = true; }
  }
  return open.length === 64 - WET;
}
function lay(first, r) { const free = Array.from({ length: 64 }, (_, i) => i).filter((i) => i !== first && !NEXT[first].includes(i)); let wet; for (let k = 0; k < 400; k++) { wet = shuffle(free, r).slice(0, WET); if (workable(wet, first)) break; } return wet; }
/** A step on i, or around a number whose puddles are all marked. */
export function stepOn(g, i, r) {
  if (g.slipped >= 0 || g.flag.includes(i)) return g; const wet = g.wet || lay(i, r); let to = [i];
  if (g.open.includes(i)) { if (around(wet, i) !== NEXT[i].filter((j) => g.flag.includes(j)).length) return g; to = NEXT[i].filter((j) => !g.flag.includes(j) && !g.open.includes(j)); if (!to.length) return g; }
  const bad = to.find((j) => wet.includes(j)); if (bad != null) return { ...g, wet, slipped: bad };
  let open = g.open; for (const j of to) open = spread(wet, open, j); return { ...g, wet, open, flag: g.flag.filter((j) => !open.includes(j)) };
}
export const mark = (g, i) => (g.open.includes(i) || g.slipped >= 0 ? g : { ...g, flag: g.flag.includes(i) ? g.flag.filter((j) => j !== i) : [...g.flag, i] });
export const floorDone = (g) => g.slipped < 0 && g.open.length === 64 - WET;

// ── FIFTEEN ─────────────────────────────────────────────────────────────────
export const TILED = [...Array.from({ length: 15 }, (_, i) => i + 1), 0];
const swaps = (t) => { let n = 0; const l = t.filter(Boolean); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (l[i] > l[j]) n++; return n; };
export const solvable = (t) => (swaps(t) + Math.floor(t.indexOf(0) / 4)) % 2 === 1;
export function newTiles(r) { let t; do { t = shuffle(TILED, r); if (!solvable(t)) { const a = t.findIndex(Boolean), b = t.findIndex((v, i) => v && i > a); [t[a], t[b]] = [t[b], t[a]]; } } while (tilesDone(t)); return { t, n: 0 }; }
/** The tile at i and all between it and the gap move along; null when they cannot. */
export function push(t, i) { const g = t.indexOf(0), same = (f) => f(i) === f(g), by = same((x) => x % 4) ? 4 : same((x) => x >> 2) ? 1 : 0; if (i === g || !by) return null; const n = t.slice(), d = i < g ? -by : by; for (let k = g; k !== i; k += d) n[k] = n[k + d]; n[i] = 0; return n; }
export const tilesDone = (t) => t.every((v, i) => v === TILED[i]);

// ── ONE COLOUR ──────────────────────────────────────────────────────────────
export const SPOTS = 10, INKS = 5;
export const newFlood = (r) => ({ c: Array.from({ length: SPOTS * SPOTS }, () => Math.floor(r() * INKS)), n: 0 });
export function mineIn(c) { const has = new Set([0]), go = [0]; while (go.length) { const i = go.pop(), x = i % SPOTS; for (const j of [x ? i - 1 : -1, x < SPOTS - 1 ? i + 1 : -1, i - SPOTS, i + SPOTS]) if (j >= 0 && j < c.length && !has.has(j) && c[j] === c[0]) { has.add(j); go.push(j); } } return has; }
export function pour(g, k) { if (k === g.c[0]) return g; const m = mineIn(g.c); return { c: g.c.map((v, i) => (m.has(i) ? k : v)), n: g.n + 1 }; }
export const floodDone = (g) => g.c.every((v) => v === g.c[0]);

// ── SOLITAIRE ───────────────────────────────────────────────────────────────
// Card c: suit c / 13, rank c % 13 from the ace. Suits 1 and 3 are the red ones.
// A game is its seed and the moves, so a saved one is played again to be read.
export const suitOf = (c) => Math.floor(c / 13), rankOf = (c) => c % 13, isRed = (c) => suitOf(c) % 2 === 1;
export function dealCards(seed) { const d = shuffle(Array.from({ length: 52 }, (_, i) => i), rng(seed)), tab = []; let k = 0; for (let i = 0; i < 7; i++) { tab.push({ down: d.slice(k, k + i), up: [d[k + i]] }); k += i + 1; } return { stock: d.slice(k), waste: [], home: [0, 0, 0, 0], tab }; }
const fitsOn = (c, t) => (t.up.length ? rankOf(t.up.at(-1)) === rankOf(c) + 1 && isRed(t.up.at(-1)) !== isRed(c) : !t.down.length && rankOf(c) === 12);
/** One move: 'd' turns a card, 'from:n:to' carries n cards; from w or 0–6, to h or 0–6. Null when it is none. */
export function playCard(s, mv) {
  if (mv === 'd') { if (s.stock.length) return { ...s, stock: s.stock.slice(0, -1), waste: [...s.waste, s.stock.at(-1)] }; return s.waste.length ? { ...s, stock: s.waste.slice().reverse(), waste: [] } : null; }
  const m = /^([w0-6]):(\d{1,2}):([h0-6])$/.exec(mv); if (!m) return null; const [, from, k, to] = m, n = +k, src = from === 'w' ? { up: s.waste, down: [] } : s.tab[+from]; if (n < 1 || n > src.up.length || (from === 'w' && n > 1) || from === to) return null;
  const run = src.up.slice(-n), c = run[0], home = s.home.slice(), tab = s.tab.slice(); let waste = s.waste;
  if (to === 'h') { if (n > 1 || home[suitOf(c)] !== rankOf(c)) return null; home[suitOf(c)]++; } else { if (!fitsOn(c, tab[+to])) return null; tab[+to] = { down: tab[+to].down, up: [...tab[+to].up, ...run] }; }
  if (from === 'w') waste = waste.slice(0, -1); else { let up = src.up.slice(0, -n), down = src.down; if (!up.length && down.length) { up = [down.at(-1)]; down = down.slice(0, -1); } tab[+from] = { down, up }; }
  return { ...s, waste, home, tab };
}
/** Where n cards from there may go, home first. A king that has a column to itself stays. */
export function placesFor(s, from, n) { return ['h', 0, 1, 2, 3, 4, 5, 6].filter((to) => playCard(s, `${from}:${n}:${to}`) && !(to !== 'h' && from !== 'w' && !s.tab[to].up.length && !s.tab[+from].down.length && n === s.tab[+from].up.length)).map(String); }
export const cardsDone = (s) => s.home.every((n) => n === 13);
/** What is left only has to be put up: the moves that do it, or null. */
export function homeward(s) {
  if (s.tab.some((t) => t.down.length)) return null; const out = []; let idle = 0;
  while (!cardsDone(s)) { const from = ['w', 0, 1, 2, 3, 4, 5, 6].find((f) => playCard(s, `${f}:1:h`)), mv = from != null ? `${from}:1:h` : 'd', n = playCard(s, mv); if (!n || (mv === 'd' && idle++ > 60)) return null; if (mv !== 'd') idle = 0; out.push(mv); s = n; } return out;
}
/** Is anything left to do? A whole turn of the pile, with nothing that helps, is the end. */
export function anyMove(s) {
  const pile = [...s.stock, ...s.waste]; if (pile.some((c) => s.home[suitOf(c)] === rankOf(c) || s.tab.some((t) => fitsOn(c, t)))) return true;
  return s.tab.some((t, i) => { if (!t.up.length) return false; if (playCard(s, `${i}:1:h`)) return true; const n = t.up.length; if ((t.down.length || rankOf(t.up[0]) !== 12) && s.tab.some((q, j) => j !== i && fitsOn(t.up[0], q))) return true; for (let k = 1; k < n; k++) { const under = t.up[n - k - 1]; if (s.home[suitOf(under)] === rankOf(under) && s.tab.some((q, j) => j !== i && fitsOn(t.up[n - k], q))) return true; } return false; });
}
export function readCards(g) { if (!g || !Number.isInteger(g.seed) || g.seed < 0 || g.seed > 2 ** 32 || !Array.isArray(g.moves) || g.moves.length > 3000) return null; let s = dealCards(g.seed); for (const m of g.moves) { s = typeof m === 'string' ? playCard(s, m) : null; if (!s) return null; } return s; }
