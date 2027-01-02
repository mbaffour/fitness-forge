// ═══════════════════════════════════════════
//   FITNESS FORGE — Quick games for two, or against the phone
//   Tic-tac-toe, four in a row and reversi. A board is a list of cells: 0 empty,
//   1 and 2 the players. Pure. tools/test-arcade-boards.mjs
// ═══════════════════════════════════════════
const other = (p) => 3 - p, pick = (l, r) => l[Math.floor(r() * l.length)];
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
function lines(w, h, n) { const out = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy] of DIRS) { const ex = x + dx * (n - 1), ey = y + dy * (n - 1); if (ex < 0 || ey < 0 || ex >= w || ey >= h) continue; out.push(Array.from({ length: n }, (_, i) => (y + dy * i) * w + x + dx * i)); } return out; }
const wonBy = (L) => (b) => { for (const l of L) if (b[l[0]] && l.every((i) => b[i] === b[l[0]])) return { who: b[l[0]], line: l }; return b.every(Boolean) ? { who: 0, line: [] } : null; };

// ── TIC-TAC-TOE ─────────────────────────────────────────────────────────────
const L3 = lines(3, 3, 3);
const ttt = { w: 3, h: 3, start: () => Array(9).fill(0), moves: (b) => b.flatMap((v, i) => (v ? [] : [i])), play: (b, i, p) => b.map((v, j) => (j === i ? p : v)), over: wonBy(L3),
  think(b, p, hard, r) {
    const go = (s, who) => { const o = ttt.over(s); if (o) return o.who ? (o.who === p ? 10 : -10) : 0; const v = ttt.moves(s).map((i) => go(ttt.play(s, i, who), other(who)) * 0.9); return who === p ? Math.max(...v) : Math.min(...v); };
    const l = ttt.moves(b); if (r() < (hard ? 0 : 0.35)) return pick(l, r); const s = l.map((i) => go(ttt.play(b, i, p), other(p))), best = Math.max(...s); return pick(l.filter((_, i) => s[i] === best), r);
  } };

// ── FOUR IN A ROW ───────────────────────────────────────────────────────────
const L4 = lines(7, 6, 4), landing = (b, c) => { for (let y = 5; y >= 0; y--) if (!b[y * 7 + c]) return y * 7 + c; return -1; };
const four = { w: 7, h: 6, start: () => Array(42).fill(0), moves: (b) => [3, 2, 4, 1, 5, 0, 6].filter((c) => !b[c]), play(b, c, p) { const i = landing(b, c), n = b.slice(); n[i] = p; return n; }, landing, over: wonBy(L4),
  think: (b, p, hard, r) => search(four, b, p, hard ? 5 : 2, hard ? 0 : 0.15, r, (s) => { let v = 0; for (const l of L4) { let a = 0, o = 0; for (const i of l) if (s[i] === p) a++; else if (s[i]) o++; if (!o && a) v += a * a * a; if (!a && o) v -= o * o * o; } return v; }) };

// ── REVERSI ─────────────────────────────────────────────────────────────────
const AROUND = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy])).filter(([x, y]) => x || y);
export function flips(b, i, p) {
  if (b[i]) return []; const out = [], x0 = i % 8, y0 = (i - x0) / 8;
  for (const [dx, dy] of AROUND) { const run = []; let x = x0 + dx, y = y0 + dy; while (x >= 0 && y >= 0 && x < 8 && y < 8 && b[y * 8 + x] === other(p)) { run.push(y * 8 + x); x += dx; y += dy; } if (run.length && x >= 0 && y >= 0 && x < 8 && y < 8 && b[y * 8 + x] === p) out.push(...run); } return out;
}
const RING = [[100, -25, 10, 5], [-25, -40, 1, 1], [10, 1, 3, 2], [5, 1, 2, 1]], worth = Array.from({ length: 64 }, (_, i) => RING[Math.min(i >> 3, 7 - (i >> 3))][Math.min(i % 8, 7 - i % 8)]);
export const count = (b) => b.reduce((a, v) => { if (v) a[v - 1]++; return a; }, [0, 0]);
const reversi = { w: 8, h: 8, start() { const b = Array(64).fill(0); b[27] = b[36] = 2; b[28] = b[35] = 1; return b; }, moves: (b, p) => b.flatMap((v, i) => (!v && flips(b, i, p).length ? [i] : [])), play(b, i, p) { const n = b.slice(); for (const j of [i, ...flips(b, i, p)]) n[j] = p; return n; },
  over(b) { if (reversi.moves(b, 1).length || reversi.moves(b, 2).length) return null; const [a, c] = count(b); return { who: a === c ? 0 : a > c ? 1 : 2, line: [] }; },
  think: (b, p, hard, r) => search(reversi, b, p, hard ? 3 : 1, hard ? 0 : 0.2, r, (s) => { let v = (reversi.moves(s, p).length - reversi.moves(s, other(p)).length) * 2; for (let i = 0; i < 64; i++) if (s[i]) v += s[i] === p ? worth[i] : -worth[i]; return v; }) };

// A few moves ahead, and now and then a careless one when it is meant to be easy.
function search(G, b, p, deep, slip, r, value) {
  const go = (s, who, d, lo, hi) => {
    const o = G.over(s); if (o) return o.who ? (o.who === p ? 1e5 + d : -1e5 - d) : 0; if (!d) return value(s);
    const l = G.moves(s, who); if (!l.length) return go(s, other(who), d - 1, lo, hi);
    if (who === p) { let v = -Infinity; for (const m of l) { v = Math.max(v, go(G.play(s, m, who), other(who), d - 1, lo, hi)); lo = Math.max(lo, v); if (lo >= hi) break; } return v; }
    let v = Infinity; for (const m of l) { v = Math.min(v, go(G.play(s, m, who), other(who), d - 1, lo, hi)); hi = Math.min(hi, v); if (lo >= hi) break; } return v;
  };
  const l = G.moves(b, p); if (!l.length) return -1; if (r() < slip) return pick(l, r);
  let best = -Infinity, at = []; for (const m of l) { const v = go(G.play(b, m, p), other(p), deep - 1, -Infinity, Infinity); if (v > best) { best = v; at = [m]; } else if (v === best) at.push(m); } return pick(at, r);
}
export const BOARDS = { ttt, four, reversi };
export const newMatch = (k, first = 1) => ({ b: BOARDS[k].start(), turn: first, last: -1, over: null, passed: 0 });
/** One move, if it is one; whoever then cannot move is passed over. */
export function move(k, g, m) {
  const G = BOARDS[k]; if (g.over || !G.moves(g.b, g.turn).includes(m)) return g;
  const b = G.play(g.b, m, g.turn), last = k === 'four' ? landing(g.b, m) : m, end = G.over(b), next = other(g.turn), stays = !end && !G.moves(b, next).length;
  return { ...g, b, last, over: end, turn: stays ? g.turn : next, passed: stays ? next : 0 };
}
