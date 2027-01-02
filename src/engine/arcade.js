// ═══════════════════════════════════════════
//   FITNESS FORGE — Quick games
//   The list of small games, and the rules of the first eight, to pass a rest with: old ideas that belong
//   to nobody, written for this app. Pure; chance comes in as r().
//   tools/test-arcade.mjs
// ═══════════════════════════════════════════
import { rng, seedOf, shuffle } from './games.js';

// better: 'hi' a high number wins, 'lo' a low one.
// set: where it stands in the list. also: what else someone may search for. rest: short enough to be dealt in a rest.
export const SETS = [['fast', 'Quick hands and eyes'], ['think', 'Puzzles'], ['words', 'Words and questions'], ['two', 'For two, or against the phone']];
export const QUICK = {
  bricks: { set: 'fast', also: 'brick breaker paddle', name: 'Break the wall', say: 'Brick breaker, with a barbell for a bat', better: 'hi', unit: 'plate' },
  stack:  { set: 'fast', also: 'tower', rest: 1, name: 'Stack the plates', say: 'Tap when it is right above', better: 'hi', unit: 'plate' },
  ball:   { set: 'fast', also: 'bounce tap', rest: 1, name: 'Keep it up', say: 'Tap to lift the ball through the racks', better: 'hi', unit: 'rack' },
  gym:    { set: 'fast', also: 'dodge lanes runner', rest: 1, name: 'Busy gym', say: 'Three lanes, and something in the way', better: 'hi', unit: 'row' },
  rope:   { set: 'fast', rest: 1, also: 'snake', name: 'Long rope', say: 'Like snake: pick up plates, do not trip', better: 'hi', unit: 'plate' },
  hurdles:{ set: 'fast', also: 'jump runner endless dino', rest: 1, name: 'Over the bench', say: 'Keep running, jump what comes', better: 'hi', unit: 'jump' },
  hop:    { set: 'fast', also: 'jump platform doodle', rest: 1, name: 'Box jumps', say: 'Up and up, from box to box', better: 'hi', unit: 'box' },
  cross:  { set: 'fast', also: 'frog road crossy traffic', name: 'Mind the carts', say: 'Get across, row after row', better: 'hi', unit: 'row' },
  dust:   { set: 'fast', also: 'space invaders shooter aliens', name: 'Dust bunnies', say: 'They march down. Spray them off', better: 'hi', unit: 'bunny' },
  whack:  { set: 'fast', also: 'whack a mole', rest: 1, name: 'Pop up', say: 'Tap the bells, never the feet', better: 'hi', unit: 'bell' },
  catch:  { set: 'fast', also: 'falling basket', rest: 1, name: 'Spotter', say: 'Catch the plates, not the shoes', better: 'hi', unit: 'plate' },
  hands:  { set: 'fast', also: 'reaction', rest: 1, name: 'Quick hands', say: 'Tap when it says go', better: 'lo', unit: 'ms' },
  sudoku: { set: 'think', also: 'numbers', name: 'Small sudoku', say: 'Six by six, always one answer', better: 'lo', unit: 'time' },
  mines:  { set: 'think', also: 'minesweeper bombs', name: 'Wet floor', say: 'Like minesweeper: find the puddles', better: 'lo', unit: 'time' },
  tiles:  { set: 'think', also: 'sliding puzzle 15', name: 'Fifteen', say: 'Slide the tiles into order', better: 'lo', unit: 'move' },
  flood:  { set: 'think', also: 'flood fill colour', name: 'One color', say: 'Take the board, a color at a time', better: 'lo', unit: 'turn' },
  cards:  { set: 'think', also: 'klondike patience cards', name: 'Solitaire', say: 'Put all the cards up', better: 'lo', unit: 'move' },
  pairs:  { set: 'think', also: 'memory', name: 'Pairs', say: 'Find the two that match', better: 'lo', unit: 'turn' },
  echo:   { set: 'think', also: 'memory sounds', rest: 1, name: 'Echo', say: 'Repeat what it plays, one longer each time', better: 'hi', unit: 'round' },
  double: { set: 'think', also: '2048', name: 'Double up', say: 'Like 2048: slide equal weights together', better: 'hi', unit: 'point' },
  word:   { set: 'words', also: 'five letter', name: 'Word of the day', say: 'Five letters, six tries, all about training', better: null },
  letters:{ set: 'words', also: 'hangman', rest: 1, name: 'Missing letters', say: 'Like hangman, with plates on a bar', better: 'hi', unit: 'word' },
  ladder: { set: 'words', also: 'word ladder', name: 'One letter', say: 'From one word to another, a letter at a time', better: 'lo', unit: 'extra step' },
  mixed:  { set: 'words', also: 'anagram scramble', rest: 1, name: 'Mixed up', say: 'Put the letters right, sixty seconds', better: 'hi', unit: 'word' },
  ink:    { set: 'words', also: 'stroop colour', rest: 1, name: 'Color or word', say: 'Tap what you see, not what you read', better: 'hi', unit: 'right', plain: 1 },
  protein:{ set: 'words', rest: 1, name: 'More protein?', say: 'Two foods, one question', better: 'hi', unit: 'in a row' },
  muscle: { set: 'words', name: 'What does it train?', say: 'Ten exercises, four answers each', better: 'hi', unit: 'of 10' },
  ttt:    { set: 'two', also: 'noughts and crosses xo', rest: 1, name: 'Tic-tac-toe', say: 'Three in a row', better: null },
  four:   { set: 'two', also: 'connect', name: 'Four in a row', say: 'Drop them in, join four', better: null },
  reversi:{ set: 'two', also: 'discs flip', name: 'Reversi', say: 'Close them in and they are yours', better: null },
};
/** One for a rest, not the one just played. */
export const dealRest = (r, was = '') => { const l = Object.keys(QUICK).filter((k) => QUICK[k].rest && k !== was); return l[Math.floor(r() * l.length)]; };
export const isQuick = (k) => Object.hasOwn(QUICK, k);
export const beats = (k, v, best) => !!QUICK[k].better && (best == null || (QUICK[k].better === 'lo' ? v < best : v > best));
export function sayScore(k, v) { const u = QUICK[k].unit; return u === 'time' ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : QUICK[k].plain ? `${v} ${u}` : u === 'ms' ? `${v} ms` : /^(in a row|of 10)$/.test(u) ? `${v} ${u}` : `${v.toLocaleString('en')} ${v === 1 ? u : u.endsWith('y') ? `${u.slice(0, -1)}ies` : `${u}${u.endsWith('x') ? 'es' : 's'}`}`; }
/** What is stored: { best: { id: number }, word: { day, tries } }, whatever was there. */
export function cleanQuick(q) {
  const o = q && typeof q === 'object' && !Array.isArray(q) ? q : {}, best = {};
  for (const k of Object.keys(QUICK)) { const v = o.best && Object.hasOwn(o.best, k) ? o.best[k] : null; if (QUICK[k].better && Number.isFinite(v) && v >= 0 && v < 1e7) best[k] = Math.round(v); }
  const w = o.word, ok = w && /^\d{4}-\d\d-\d\d$/.test(w.day) && Array.isArray(w.tries);
  return { best, word: ok ? { day: w.day, tries: w.tries.filter((t) => typeof t === 'string' && /^[a-z]{5}$/.test(t)).slice(0, 6) } : null, between: o.between !== false, moves: o.moves === true };
}

// ── THE WORD ────────────────────────────────────────────────────────────────
export const WORDS = `squat press bench plank lunge chest thigh ankle wrist elbow waist spine glute torso joint sweat swing clean climb track field medal champ coach class match score relay vault punch boxer skate skier tempo power force speed pulse heart lungs water sleep fruit salad toast steak bread pasta juice lemon mango berry grape peach apple olive beans rower hiker trail march miles pound ounce plate strap chalk socks shoes shirt towel bands chain floor stand reach twist slide shake fresh quick light heavy extra first final round timer clock hours night early daily habit break pause start focus brave tough arena court pitch goals serve rally drive kayak canoe ropes rings steps raise curls crawl jumps hands knees heels palms belly brain cheer trial prize crown games stone`.split(' ');
const DAY0 = Date.UTC(2026, 0, 1);
/** The same for everyone, and none comes twice until all have been. */
export function wordFor(day) { const [y, m, d] = day.split('-').map(Number), n = Math.max(0, Math.round((Date.UTC(y, m - 1, d) - DAY0) / 864e5)), L = WORDS.length; return shuffle(WORDS, rng(seedOf(`words:${Math.floor(n / L)}`)))[n % L]; }
/** 'yes' right place, 'near' in the word elsewhere, 'no'. A letter is only near as often as it is there. */
export function mark(guess, word) {
  const out = Array(5).fill('no'), left = [...word];
  for (let i = 0; i < 5; i++) if (guess[i] === word[i]) { out[i] = 'yes'; left[left.indexOf(guess[i])] = ''; }
  for (let i = 0; i < 5; i++) if (out[i] === 'no' && left.includes(guess[i])) { out[i] = 'near'; left[left.indexOf(guess[i])] = ''; }
  return out;
}
/** What is known of each letter so far. */
export function lettersOf(tries, word) { const o = {}, rank = { no: 0, near: 1, yes: 2 }; for (const t of tries) mark(t, word).forEach((m, i) => { if (!(rank[o[t[i]]] >= rank[m])) o[t[i]] = m; }); return o; }

// ── PAIRS ───────────────────────────────────────────────────────────────────
export const deal = (things, r) => shuffle([...things, ...things], r);

// ── DOUBLE UP ───────────────────────────────────────────────────────────────
// A board of 16, 0 for empty. dir: 0 left, 1 up, 2 right, 3 down.
const LINE = [0, 1, 2, 3].map((d) => [0, 1, 2, 3].map((a) => [0, 1, 2, 3].map((b) => (d === 0 ? a * 4 + b : d === 2 ? a * 4 + 3 - b : d === 1 ? b * 4 + a : (3 - b) * 4 + a))));
export function slide(board, dir) {
  const out = Array(16).fill(0), joined = []; let gain = 0;
  for (const line of LINE[dir]) {
    const l = line.map((i) => board[i]).filter(Boolean); let at = 0;
    for (let i = 0; i < l.length; i++, at++) if (l[i] === l[i + 1]) { out[line[at]] = l[i] * 2; gain += l[i] * 2; joined.push(line[at]); i++; } else out[line[at]] = l[i];
  }
  return { board: out, gain, joined, moved: out.some((v, i) => v !== board[i]) };
}
export function drop(board, r) { const free = board.flatMap((v, i) => (v ? [] : [i])); if (!free.length) return board; const b = board.slice(); b[free[Math.floor(r() * free.length)]] = r() < 0.9 ? 5 : 10; return b; }
export const stuck = (board) => [0, 1, 2, 3].every((d) => !slide(board, d).moved);
export const newBoard = (r) => drop(drop(Array(16).fill(0), r), r);
export const cleanBoard = (g) => (g && Array.isArray(g.board) && g.board.length === 16 && g.board.every((v) => v === 0 || (Number.isInteger(Math.log2(v / 5)) && v >= 5 && v <= 5 * 2 ** 17)) && g.board.some(Boolean) && Number.isFinite(g.score) && g.score >= 0 && g.score < 1e7 ? { board: g.board, score: Math.round(g.score) } : null);

// ── LONG ROPE ───────────────────────────────────────────────────────────────
// A rope on a square floor of N. The edges end it, and so does the rope itself.
export const N = 13;
const STEP = [[-1, 0], [0, -1], [1, 0], [0, 1]];
const freeSpot = (rope, r) => { const has = new Set(rope.map(([x, y]) => y * N + x)), free = []; for (let i = 0; i < N * N; i++) if (!has.has(i)) free.push(i); const i = free[Math.floor(r() * free.length)]; return i == null ? null : [i % N, Math.floor(i / N)]; };
export function newRope(r) { const m = Math.floor(N / 2), rope = [[m, m], [m - 1, m], [m - 2, m]]; return { rope, dir: 2, turns: [], plate: freeSpot(rope, r), n: 0, over: false }; }
/** Two quick turns are both kept, and one straight back is not a turn. */
export function turn(g, dir) { const last = g.turns.at(-1) ?? g.dir; return g.over || g.turns.length > 1 || dir === last || (dir + 2) % 4 === last ? g : { ...g, turns: [...g.turns, dir] }; }
export function crawl(g, r) {
  if (g.over) return g;
  const dir = g.turns[0] ?? g.dir, turns = g.turns.slice(1), [hx, hy] = g.rope[0], x = hx + STEP[dir][0], y = hy + STEP[dir][1], got = g.plate && x === g.plate[0] && y === g.plate[1], body = got ? g.rope : g.rope.slice(0, -1);
  if (x < 0 || y < 0 || x >= N || y >= N || body.some(([a, b]) => a === x && b === y)) return { ...g, dir, turns: [], over: true };
  const rope = [[x, y], ...body], plate = got ? freeSpot(rope, r) : g.plate;
  return { rope, dir, turns, plate, n: g.n + (got ? 1 : 0), over: !plate };
}
/** Milliseconds a step takes: slowly quicker, never frantic. */
export const pace = (n) => Math.max(95, 210 - n * 4);

// ── QUESTIONS ───────────────────────────────────────────────────────────────
/** Two foods of the kind people eat, by their usual portion, never too close to call. foods: [{ name, amt, protein }] */
export function askProtein(foods, r, keep = null) {
  const far = (a, b) => a.name !== b.name && Math.abs(a.protein - b.protein) >= Math.max(2, 0.15 * Math.max(a.protein, b.protein));
  const a = keep || foods[Math.floor(r() * foods.length)], l = foods.filter((f) => far(a, f)); return l.length ? [a, l[Math.floor(r() * l.length)]] : null;
}
/** Four muscles, one of them right; the others are none it works at all. pool: [{ id, muscle, also: [] }] */
export function askMuscle(pool, muscles, r, seen = []) {
  const l = pool.filter((x) => !seen.includes(x.id) && muscles.includes(x.muscle)); if (!l.length) return null;
  const want = shuffle([...new Set(l.map((x) => x.muscle))], r)[0], of = l.filter((x) => x.muscle === want), x = of[Math.floor(r() * of.length)];
  const wrong = shuffle(muscles.filter((m) => m !== x.muscle && !x.also.includes(m)), r).slice(0, 3);
  return wrong.length < 3 ? null : { id: x.id, right: x.muscle, options: shuffle([x.muscle, ...wrong], r) };
}
