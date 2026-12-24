// node tools/test-games.mjs — the deck, the dice, dares, bingo, the long walk, the chase
import * as G from '../src/engine/games.js';
import { TRAILS } from '../src/data/trails.js';
import { EXERCISES, isTimedMove } from '../src/data/exercises.js';
import { EXERCISE_LOOPS } from '../src/data/exercise-media.js';
import * as T from '../src/engine/run-tracker.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
// moves
for (const [id] of Object.values(G.MOVES).flat()) { ok(EXERCISES[id], id); ok(!(EXERCISES[id]?.requires || []).length, `${id} needs no kit`); ok(!isTimedMove(id), `${id} is counted`); ok(EXERCISE_LOOPS[id], `${id} moves`); }
for (const l of [null, 'beginner', 'advanced']) { const m = G.startMoves(l); eq(G.cleanMoves(m, 6, l), m, 'its own start stands'); eq(new Set(m).size, 6, 'six of them'); }
for (const x of [null, 7, 'x', ['burpee', 'burpee'], [{}], Array(9).fill('__proto__'), ['crunch', 'pushup'], ['pushup', 'squat_bw', 'crunch', 'burpee', 'squat_bw', 'crunch']]) { const m = G.cleanMoves(x); eq(m.length, 6, 'six'); eq(new Set(m).size, 6, 'no two the same'); m.forEach((id, i) => ok(G.MOVES[G.SLOTS[i]].some(([k]) => k === id), `${id} in its place`)); }
// decks
const totals = {};
for (const size of G.SIZES) for (let s = 0; s < 400; s++) {
  const d = G.dealt(s * 7919, size); if (d.length !== size) { ok(false, `size ${size} seed ${s}`); continue; }
  ok(new Set(d.map((c) => `${c.suit}-${c.rank}`)).size === size, 'no card twice'); const sum = d.reduce((a, c) => a + G.points(c.rank), 0); totals[size] ??= sum; ok(sum === totals[size], 'same total every time');
  const per = [0, 1, 2, 3].map((k) => d.filter((c) => c.suit === k).length); ok(Math.max(...per) - Math.min(...per) <= (size === 52 ? 0 : 2), `suits even ${size}: ${per}`);
}
eq(totals, { 13: 95, 26: 190, 52: 380 }, 'totals'); eq(G.dealt(5, 26), G.dealt(5, 26), 'the same seed deals the same'); ok(JSON.stringify(G.dealt(5, 26)) !== JSON.stringify(G.dealt(6, 26)), 'another does not');
// dice
const seen = Array(7).fill(0), mv = Array(6).fill(0); let dbl = 0; for (let i = 0; i < 60000; i++) { const r = G.rollAt(99, i); seen[r.a]++; seen[r.b]++; mv[r.move]++; if (r.double) dbl++; if (r.n !== (r.a + r.b) * (r.a === r.b ? 2 : 1)) ok(false, 'sum'); }
ok(seen[0] === 0 && Math.max(...seen.slice(1)) / Math.min(...seen.slice(1)) < 1.05, `fair: ${seen}`); ok(Math.max(...mv) / Math.min(...mv) < 1.07, `moves fair ${mv}`); ok(Math.abs(dbl / 60000 - 1 / 6) < 0.01, 'doubles one in six'); eq(G.rollAt(3, 8), G.rollAt(3, 8), 'repeatable');
// a game
const g = G.cleanGame({ k: 'deck', n: 26, lv: 'std', seed: 12345, ids: G.startMoves().slice(0, 4), turn: 26 }), all = G.tally(g);
eq(all.reduce((a, x) => a + x.reps, 0), G.dealt(12345, 26).reduce((a, c) => a + G.repsFor(G.points(c.rank), g.ids[c.suit]), 0), 'the tally adds up'); eq(G.turnAt(g, 26), null, 'no card after the last');
for (const { id, reps } of all) { const s = G.asSets(reps, id); eq(s.reduce((a, b) => a + b, 0), reps, `${id} sets add up`); ok(s.every((x) => x > 0) && Math.max(...s) - Math.min(...s) <= 1, 'evenly'); }
for (let r = 1; r < 2000; r++) if (G.asSets(r, 'pushup').reduce((a, b) => a + b, 0) !== r) ok(false, `sets of ${r}`);
for (const x of [null, [], {}, { k: 'poker' }, { k: 'deck', n: 27, seed: 1 }, { k: 'deck', n: 26, seed: -1 }, { k: 'deck', n: 26, seed: 1.5 }, { k: 'dice', n: 99, seed: 1 }, { k: 'deck', n: 26, seed: '<img>' }]) eq(G.cleanGame(x), null, 'not a game');
const h = G.cleanGame({ k: 'deck', n: 13, seed: 4, turn: 1e9, spent: Infinity, from: 9e15, lv: '"><b>', ids: ['x'], dare: 'x' }); eq([h.turn, h.spent, h.from, h.lv, h.dare, h.ids.length], [13, 0, null, 'std', undefined, 4], 'bounded');
eq(G.spentMs({ spent: 1000, from: 5000 }, 9000), 5000, 'clock'); eq(G.spentMs({ spent: 1000, from: null }, 9000), 1000, 'paused');
// bests
const P = (o) => G.cleanPlayed({ ...g, sec: 600, reps: 300, all: true, ...o }); eq(G.bestOf([P({ sec: 700 }), P({ sec: 640 }), P({ sec: 100, all: false }), P({ sec: 200, lv: 'easy' }), P({ sec: 90, n: 13 })], g).sec, 640, 'only whole decks at the same setting'); eq(G.bestOf([], g), null, 'none');
eq(G.bestOf([10, 40, 20].map((reps) => G.cleanPlayed({ k: 'dice', n: 10, lv: 'std', seed: 1, ids: G.startMoves(), reps, all: true })), { k: 'dice', n: 10, lv: 'std', ids: G.startMoves() }).reps, 40, 'dice go by reps');
// dares
for (const [k, size, ids] of [['deck', 26, G.startMoves().slice(0, 4)], ['deck', 52, ['diamond_pu', 'jump_sq', 'v_up', 'burpee']], ['dice', 10, G.startMoves('beginner')]]) for (const seed of [0, 1, 4294967295, 77777]) { const a = G.cleanGame({ k, n: size, lv: 'hard', seed, ids }), c = G.dareCode(a, 581), b = G.readDare(`https://x.y/#play=${c}`); ok(b, c); eq({ ...b, dare: 0 }, { ...a, dare: 0 }, 'there and back'); eq(b?.dare, 581, 'with the number'); eq(G.readDare(c), b, 'or just the code'); }
for (const c of ['', 'x', '#play=', '#play=d-26-std-1-0000-0', '#play=d-27-std-1-0000-50', '#play=d-26-std-1-9999-50', '#play=d-26-std-zzzzzzz-0000-50', '#play=r-10-std-1-0000-50', '#play=d-26-std-1-0000-50<img>', '#play=d-26-std-1-000000-50', '#play=r-10-std-1-000000-50']) { const r = G.readDare(c); ok(r === null, `${c} → ${JSON.stringify(r)}`); }
// bingo
const none = { muscles: new Set(), walkM: 0, farM: 0, days: 0, run: 0, maxSets: 0, nights: 0, foodDays: 0 }, full = { early: 1, late: 1, stretch: 1, fresh: 1, records: 1, walkM: 9999, farM: 9999, days: 7, run: 7, maxSets: 99, short: 1, long: 1, muscles: new Set(['quads', 'core', 'back', 'chest', 'biceps', 'triceps', 'calves', 'traps', 'glutes']), weekend: 1, nights: 7, foodDays: 7, measured: 1, hold: 1, sport: 1, game: 1 };
const often = {}; for (let i = 0; i < 520; i++) { const w = new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10), c = G.cardFor(w); c.forEach((s) => { often[s.id] = (often[s.id] || 0) + 1; }); ok(c.length === 9 && new Set(c.map((s) => s.id)).size === 9 && c[4].id === 'game', w); eq(G.bingo(w, none).count, 0, 'empty'); eq([G.bingo(w, full).count, G.bingo(w, full).lines.length], [9, 8], 'full'); const t = G.cardFor(w, { week: w, i: 5 }); ok(t[5].id !== c[5].id && t.filter((s, k) => s.id === c[k].id).length === 8 && new Set(t.map((s) => s.id)).size === 9, 'one traded'); eq(G.cardFor(w, { week: '2020-01-06', i: 5 }).map((s) => s.id), c.map((s) => s.id), 'an old trade is over'); eq(G.cardFor(w, { week: w, i: 4 }).map((s) => s.id), c.map((s) => s.id), 'not the middle'); }
eq(Object.keys(often).length, G.SQUARES.length + 1, 'every square turns up'); G.SQUARES.forEach(([id, l, h2]) => { ok(l.length <= 24, `${id} fits`); ok(h2.endsWith('.'), id); });
// the walk
for (const t of TRAILS) { ok(t.stops[0][1] === 0 && t.stops.every(([nm, m], i) => nm && (!i || m > t.stops[i - 1][1])), `${t.name} goes forward`); ok(t.src.every(([, u]) => /^https:\/\//.test(u)), 'has a source'); ok(!/['<>"]/.test(t.name + t.stops.map(([x]) => x).join('')), `${t.name} is safe in a handler`); }
const M = TRAILS[0], j = G.journeyAt(M, [{ t: 3, m: 5000 }, { t: 1, m: 6000 }, { t: 2, m: -5 }, { t: NaN, m: 9 }]); eq([j.m, j.at, j.next.name, j.left, j.stops[1].t, j.doneAt, j.trips], [11000, 1, 'Top of the climb', 20000, 3, null, 2], 'in order, and the first stop on the day it was passed');
const e = G.journeyAt(M, [{ t: 1, m: 42195 }, { t: 2, m: 9 }]); eq([e.pct, e.doneAt, e.next, e.m], [1, 1, null, 42195], 'there'); eq([G.journeyAt(M, []).m, G.journeyAt(M, []).at], [0, 0], 'not begun');
// stored
const c = G.cleanPlay({ moves: 'x', size: 27, mins: 10, lv: 'x', swap: { week: '"><img>', i: 1 }, seen: { week: '2026-01-05', lines: 99 }, journey: { id: '__proto__', from: '2026-01-01' }, walked: [{ id: 'whw', from: '2026-01-01', to: '2026-02-01', x: '<b>' }, { id: 'nope' }, null] }, TRAILS, 'beginner'); eq([c.size, c.mins, c.lv, c.swap, c.seen.lines, c.journey, c.walked], [26, 10, 'easy', null, 8, null, [{ id: 'whw', from: '2026-01-01', to: '2026-02-01' }]], 'only what is ours'); eq(G.cleanPlay(c, TRAILS, 'beginner'), c, 'and stable');
// the chase
for (const mins of T.CHASE_MIN) for (let s = 0; s < 500; s++) { const l = T.chaseSteps(mins, s), sum = l.reduce((a, x) => a + x.sec, 0), w = l.filter((x) => x.k === 'work'); if (Math.abs(sum - mins * 60) > 5) ok(false, `${mins} min is ${sum}`); if (w.length < mins / 4 || w.some((x) => x.sec < 20 || x.sec > 60) || l.some((x) => x.sec < 5)) ok(false, `${mins}/${s}: ${l.map((x) => x.k[0] + x.sec)}`); if (l.some((x, i) => i && x.k === l[i - 1].k)) ok(false, 'in turn'); }
const cg = T.cleanIntervals({ chase: true, mins: 15, seed: 42, warm: 0 }); eq(T.cleanIntervals(cg), cg, 'stable'); eq(T.planSteps(cg), T.chaseSteps(15, 42), 'the same after a reload');
eq(T.chaseScore([{ k: 'rest', sec: 100, m: 250 }, { k: 'work', sec: 40, m: 140 }, { k: 'rest', sec: 100, m: 250 }, { k: 'work', sec: 40, m: 101 }, { k: 'rest', sec: 60, m: 0 }, { k: 'work', sec: 30, m: 90 }]), { n: 2, away: 1, each: [true, false, null] }, 'judged by what was measured');
console.log(`games: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
