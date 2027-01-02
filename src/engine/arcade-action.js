// ═══════════════════════════════════════════
//   FITNESS FORGE — Quick games, the fast ones
//   A wall to break, plates to stack, a ball to keep up, a busy gym to walk
//   through. Each is a state and step(g, seconds, r); nothing here draws or reads
//   a clock. The floor is W by H, whatever the screen is. Pure.
//   tools/test-arcade-action.mjs
// ═══════════════════════════════════════════
export const W = 100, H = 130;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── BREAK THE WALL ──────────────────────────────────────────────────────────
export const PAD = { w: 24, h: 3, y: 120 }, BALL = 1.9, COLS = 7;
const BW = 13, BH = 5.4, X0 = (W - COLS * (BW + 1) + 1) / 2;
function wall(level) {
  const rows = Math.min(7, 3 + level), out = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < COLS; x++) if (level % 3 !== 2 || (x + y) % 2 === 0) out.push({ x: X0 + x * (BW + 1), y: 12 + y * (BH + 1.2), w: BW, h: BH, k: y % 4, hp: y === 0 && level > 1 ? 2 : 1 });
  return out;
}
export const newWall = () => ({ pad: W / 2, ball: null, lives: 3, level: 1, bricks: wall(1), n: 0, over: false });
export const pushPad = (g, x) => { g.pad = clamp(x, PAD.w / 2, W - PAD.w / 2); };
/** Off it goes, up and a little to one side. */
export function serve(g, r) { if (g.ball || g.over) return; const s = 62 + g.level * 7, a = (r() - 0.5) * 0.9; g.ball = { x: g.pad, y: PAD.y - BALL - 0.1, vx: Math.sin(a) * s, vy: -Math.cos(a) * s }; }
export function stepWall(g, dt) {
  const ev = []; if (!g.ball || g.over) return ev;
  const b = g.ball, sp = Math.hypot(b.vx, b.vy), k = Math.max(1, Math.ceil(sp * dt / 1.2)), d = dt / k;
  for (let i = 0; i < k && g.ball; i++) {
    b.x += b.vx * d; let hit = g.bricks.find((q) => over(b, q)); if (hit) { b.x -= b.vx * d; b.vx = -b.vx; } else { b.y += b.vy * d; hit = g.bricks.find((q) => over(b, q)); if (hit) { b.y -= b.vy * d; b.vy = -b.vy; } }
    if (hit) { if (--hit.hp < 1) { g.bricks.splice(g.bricks.indexOf(hit), 1); g.n++; ev.push('hit'); } else ev.push('dent'); }
    if (b.x < BALL) { b.x = BALL; b.vx = Math.abs(b.vx); } if (b.x > W - BALL) { b.x = W - BALL; b.vx = -Math.abs(b.vx); } if (b.y < BALL) { b.y = BALL; b.vy = Math.abs(b.vy); }
    if (b.vy > 0 && b.y > PAD.y - BALL && b.y < PAD.y + PAD.h && Math.abs(b.x - g.pad) < PAD.w / 2 + BALL) { const a = clamp((b.x - g.pad) / (PAD.w / 2), -1, 1) * 1.05; b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp; b.y = PAD.y - BALL; ev.push('pad'); }
    if (b.y > H + 4) { g.ball = null; g.lives--; ev.push('lost'); if (!g.lives) g.over = true; }
    if (!g.bricks.length) { g.level++; g.bricks = wall(g.level); g.ball = null; ev.push('clear'); }
  }
  // Never so flat that it goes from side to side for ever.
  if (g.ball && Math.abs(b.vy) < sp * 0.25) { b.vy = (b.vy < 0 ? -1 : 1) * sp * 0.25; b.vx = Math.sign(b.vx || 1) * Math.sqrt(sp * sp - b.vy * b.vy); }
  return ev;
}
const over = (b, q) => b.x + BALL > q.x && b.x - BALL < q.x + q.w && b.y + BALL > q.y && b.y - BALL < q.y + q.h;

// ── STACK THE PLATES ────────────────────────────────────────────────────────
// What hangs over falls off. Close enough counts as straight, and widens it again.
export const PLATE = 7, WIDE = 54, CLOSE = 1.6;
export const newStack = () => ({ pile: [{ x: W / 2, w: WIDE }], now: { x: WIDE / 2, w: WIDE, dir: 1 }, n: 0, row: 0, cut: null, over: false });
export const stackPace = (n) => Math.min(105, 46 + n * 2.1);
export function stepStack(g, dt) { if (g.over) return; const p = g.now, lo = p.w / 2 - 12, hi = W - p.w / 2 + 12; p.x += p.dir * stackPace(g.n) * dt; if (p.x > hi) { p.x = hi; p.dir = -1; } if (p.x < lo) { p.x = lo; p.dir = 1; } }
/** 'straight' | 'cut' | 'miss' */
export function dropPlate(g) {
  if (g.over) return ''; const t = g.pile.at(-1), p = g.now, off = p.x - t.x; g.cut = null;
  if (Math.abs(off) >= (t.w + p.w) / 2 - 0.5) { g.over = true; return 'miss'; }
  const straight = Math.abs(off) <= CLOSE; g.row = straight ? g.row + 1 : 0;
  const w = straight ? Math.min(WIDE, t.w + (g.row > 2 ? 3 : 0)) : Math.min(p.w, t.w - Math.abs(off)), x = straight ? t.x : t.x + off / 2;
  if (!straight) g.cut = { x: x + Math.sign(off) * (w + Math.abs(off)) / 2, w: Math.abs(off) };
  g.pile.push({ x, w }); g.n++; const left = g.n % 2 === 0; g.now = { w, x: left ? w / 2 - 12 : W - w / 2 + 12, dir: left ? 1 : -1 };
  return straight ? 'straight' : 'cut';
}

// ── KEEP IT UP ──────────────────────────────────────────────────────────────
export const RAD = 4.2, RACK = 13, BX = 28, GRAV = 215, LIFT = -76;
export const gapAt = (n) => Math.max(38, 52 - n * 0.4);
const nextRack = (g, x, r) => { const gap = gapAt(g.made++), was = g.racks.at(-1)?.y ?? H / 2, y = clamp(was + (r() - 0.5) * 60, gap / 2 + 9, H - gap / 2 - 9); g.racks.push({ x, y, gap, done: false }); };
export function newBall(r) { const g = { y: H * 0.42, v: 0, racks: [], made: 0, n: 0, over: false }; for (let i = 0; i < 3; i++) nextRack(g, W + 20 + i * 62, r); return g; }
export const lift = (g) => { if (!g.over) g.v = LIFT; };
export function stepBall(g, dt, r) {
  if (g.over) return []; const ev = [], sp = Math.min(50, 34 + g.n * 0.6); g.v += GRAV * dt; g.y += g.v * dt; if (g.y < RAD) { g.y = RAD; g.v = Math.max(0, g.v); }
  for (const q of g.racks) { q.x -= sp * dt; if (!q.done && q.x + RACK < BX - RAD) { q.done = true; g.n++; ev.push('through'); } }
  if (g.racks[0].x + RACK < -4) { g.racks.shift(); nextRack(g, g.racks.at(-1).x + 62, r); }
  const hit = g.racks.some((q) => { const nx = clamp(BX, q.x, q.x + RACK), top = q.y - q.gap / 2, low = q.y + q.gap / 2, ny = g.y < q.y ? Math.min(g.y, top) : Math.max(g.y, low); return Math.hypot(BX - nx, g.y - ny) < RAD - 0.3; });
  if (hit || g.y > H - RAD) { g.over = true; ev.push('hit'); } return ev;
}

// ── BUSY GYM ────────────────────────────────────────────────────────────────
// Three lanes; in every row one is free, and never more than a step away.
export const YOU = 108, DEEP = 9, SPACE = 44;
export const gymPace = (n) => Math.min(112, 42 + n * 1.1);
function nextRow(g, y, r) {
  const was = g.rows.at(-1)?.free ?? [1], near = [0, 1, 2].filter((l) => was.every((w) => Math.abs(l - w) <= 1)), one = near[Math.floor(r() * near.length)];
  const free = [0, 1, 2].filter((l) => l === one || (r() < 0.35 && Math.abs(l - one) === 1)); g.rows.push({ y, free: free.length > 2 ? free.slice(0, 2) : free, k: Math.floor(r() * 3), done: false });
}
export function newGym(r) { const g = { at: 1, rows: [], n: 0, over: false }; for (let i = 0; i < 4; i++) nextRow(g, 18 - i * SPACE, r); return g; }
export const aside = (g, d) => { if (!g.over) g.at = clamp(g.at + d, 0, 2); };
export function stepGym(g, dt, r) {
  if (g.over) return []; const ev = [], sp = gymPace(g.n);
  for (const q of g.rows) { q.y += sp * dt; if (q.y + DEEP / 2 > YOU - 4 && q.y - DEEP / 2 < YOU + 4 && !q.free.includes(g.at)) { g.over = true; ev.push('hit'); return ev; } if (!q.done && q.y - DEEP / 2 > YOU + 4) { q.done = true; g.n++; ev.push('past'); } }
  if (g.rows[0].y > H + DEEP) { g.rows.shift(); nextRow(g, g.rows.at(-1).y - SPACE, r); } return ev;
}
