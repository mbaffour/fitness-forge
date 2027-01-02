// ═══════════════════════════════════════════
//   FITNESS FORGE — Quick games, six more that move
//   Benches to jump, carts to cross between, dust to clear, bells to tap, plates
//   to catch, boxes to jump up. Like arcade-action.js: a state and a step, on the
//   same floor of W by H. Pure. tools/test-arcade-run.mjs
// ═══════════════════════════════════════════
import { W, H } from './arcade-action.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── OVER THE BENCH ──────────────────────────────────────────────────────────
export const FLOOR = 106, MAN = { x: 22, w: 6, h: 15 };
const JUMP = 128, PULL = 350, AIR = (2 * JUMP) / PULL;
export const runPace = (n) => Math.min(98, 48 + n * 0.9);
function nextBench(g, r) { const was = g.things.at(-1), sp = runPace(g.made), room = sp * (AIR + 0.42 + r() * 0.7), low = r() < 0.4; g.made++; g.things.push({ x: (was ? was.x + was.w : W - room + 24) + room, w: low ? 8 + r() * 5 : 4, h: low ? 7 : 9 + r() * 4, k: low ? 0 : 1, done: false }); }
export function newRun(r) { const g = { y: 0, v: 0, soon: 0, t: 0, things: [], made: 0, n: 0, over: false }; for (let i = 0; i < 4; i++) nextBench(g, r); return g; }
/** On the floor it jumps; just before landing it is remembered. */
export function jump(g) { if (g.over) return false; if (g.y > 0) { g.soon = 0.14; return false; } g.v = JUMP; g.y = 0.01; return true; }
export function stepRun(g, dt, r) {
  if (g.over) return []; const ev = [], sp = runPace(g.n); g.t += dt; g.soon = Math.max(0, g.soon - dt);
  if (g.y > 0) { g.y += g.v * dt - PULL * dt * dt / 2; g.v -= PULL * dt; if (g.y <= 0) { g.y = 0; g.v = 0; if (g.soon) { g.soon = 0; jump(g); ev.push('jump'); } } }
  for (const q of g.things) { q.x -= sp * dt; if (q.x < MAN.x + MAN.w / 2 - 1 && q.x + q.w > MAN.x - MAN.w / 2 + 1 && g.y < q.h - 0.8) { g.over = true; ev.push('hit'); return ev; } if (!q.done && q.x + q.w < MAN.x - MAN.w / 2) { q.done = true; g.n++; ev.push('past'); } }
  if (g.things[0].x + g.things[0].w < -6) { g.things.shift(); nextBench(g, r); } return ev;
}

// ── MIND THE CARTS ──────────────────────────────────────────────────────────
// Row after row of carts going by, and the floor comes after whoever waits.
export const ROW = 13, SIDE = 11, STAND = 100;
function lane(i, r) {
  if (i < 2 || (i > 2 && i % 4 === 0)) return { safe: true }; const hard = Math.min(1, i / 60), w = 10 + r() * 4 + hard * 4, k = r() < 0.15 + hard * 0.5 ? 3 : 2, each = (k === 3 ? 48 : 64) + (1 - hard) * 8;
  return { safe: false, w, v: (r() < 0.5 ? -1 : 1) * (9 + r() * 8 + hard * 16), k, each, off: r() * each, c: Math.floor(r() * 4) };
}
export function newCross(r) { const g = { row: 0, x: W / 2, cam: -20, t: 0, lanes: [], n: 0, over: false }; for (let i = 0; i < 14; i++) g.lanes.push(lane(i, r)); return g; }
/** Where the carts of a row are now, by their middles. */
export function cartsOf(q, t) { if (q.safe) return []; const all = q.k * q.each; return Array.from({ length: q.k }, (_, i) => { const x = (q.off + i * q.each + q.v * t) % all; return (x < 0 ? x + all : x) - (all - W) / 2; }); }
export const onCart = (q, t, x) => cartsOf(q, t).some((c) => Math.abs(c - x) < q.w / 2 + 2.6);
export function forward(g, r) { if (g.over) return; g.row++; g.n = g.row; while (g.lanes.length < g.row + 14) g.lanes.push(lane(g.lanes.length, r)); }
export const sideways = (g, d) => { if (!g.over) g.x = clamp(g.x + d * SIDE, 6, W - 6); };
export function stepCross(g, dt) {
  if (g.over) return []; g.t += dt; if (g.row) g.cam += Math.min(12, 5 + g.n * 0.1) * dt; g.cam = Math.max(g.cam, g.row * ROW - 42);
  if (onCart(g.lanes[g.row], g.t, g.x) || g.row * ROW - g.cam < -24) { g.over = true; return ['hit']; } return [];
}

// ── DUST BUNNIES ────────────────────────────────────────────────────────────
export const BUN = { w: 9, h: 7 }, GUN = 118;
function swarm(wave) { const rows = Math.min(5, 2 + wave), out = []; for (let y = 0; y < rows; y++) for (let x = 0; x < 6; x++) out.push({ x: 14 + x * 13, y: 14 + y * 10, k: y % 3 }); return out; }
export const newDust = () => ({ at: W / 2, to: W / 2, wave: 1, buns: swarm(1), dir: 1, shots: [], fluff: [], load: 0, safe: 0, lives: 3, n: 0, over: false });
export const steer = (g, x) => { g.to = clamp(x, 6, W - 6); };
export function stepDust(g, dt, r) {
  if (g.over) return []; const ev = []; g.at += clamp(g.to - g.at, -150 * dt, 150 * dt); g.safe = Math.max(0, g.safe - dt);
  const full = swarm(g.wave).length, sp = (5 + g.wave * 1.5) * (1 + 1.3 * (1 - g.buns.length / full)); let turn = false;
  for (const b of g.buns) { b.x += g.dir * sp * dt; if (b.x < 6 || b.x > W - 6) turn = true; } if (turn) { g.dir = -g.dir; for (const b of g.buns) { b.x = clamp(b.x, 6, W - 6); b.y += 4; } }
  g.load -= dt; if (g.load <= 0) { g.load = 0.26; g.shots.push({ x: g.at, y: GUN - 5 }); }
  for (const s of g.shots) s.y -= 120 * dt;
  g.shots = g.shots.filter((s) => { const b = g.buns.find((q) => Math.abs(q.x - s.x) < BUN.w / 2 + 0.8 && Math.abs(q.y - s.y) < BUN.h / 2 + 1); if (b) { g.buns.splice(g.buns.indexOf(b), 1); g.n++; ev.push('hit'); return false; } return s.y > -4; });
  if (g.buns.length && g.fluff.length < 2 + Math.min(3, g.wave) && r() < dt * (0.25 + g.wave * 0.12)) { const b = g.buns[Math.floor(r() * g.buns.length)]; g.fluff.push({ x: b.x, y: b.y + 5 }); }
  for (const f of g.fluff) f.y += (30 + g.wave * 3) * dt;
  g.fluff = g.fluff.filter((f) => { if (Math.abs(f.x - g.at) < 6 && Math.abs(f.y - GUN) < 4.5) { if (!g.safe) { g.lives--; g.safe = 1.4; ev.push('lost'); } return false; } return f.y < H + 4; });
  if (g.lives < 1 || g.buns.some((b) => b.y > GUN - 9)) { g.over = true; return ev; }
  if (!g.buns.length) { g.wave++; g.buns = swarm(g.wave); g.shots = []; g.fluff = []; g.dir = 1; ev.push('clear'); } return ev;
}

// ── POP UP ──────────────────────────────────────────────────────────────────
// Nine places. A bell is a point, a foot takes one away.
export const LAST = 40, spot = (i) => ({ x: W * (i % 3 + 0.5) / 3, y: 24 + Math.floor(i / 3) * 41 });
export const newPop = () => ({ left: LAST, up: [], next: 0.3, n: 0, hit: 0, over: false });
const stay = (g) => 1.35 - 0.6 * (1 - g.left / LAST);
export function stepPop(g, dt, r) {
  if (g.over) return []; g.left -= dt; if (g.left <= 0) { g.left = 0; g.over = true; return ['end']; }
  for (const u of g.up) u.t += dt; g.up = g.up.filter((u) => u.t < u.stay); g.next -= dt;
  if (g.next <= 0 && g.up.length < 4) { const free = [...Array(9).keys()].filter((i) => !g.up.some((u) => u.i === i)); g.up.push({ i: free[Math.floor(r() * free.length)], foot: r() < 0.24, t: 0, stay: stay(g), out: 0 }); g.next = stay(g) * (0.34 + r() * 0.3); }
  return [];
}
/** 'bell' | 'foot' | '' for the place that was tapped. */
export function bonk(g, i) { if (g.over) return ''; const u = g.up.find((x) => x.i === i); if (!u) return ''; g.up.splice(g.up.indexOf(u), 1); if (u.foot) { g.n = Math.max(0, g.n - 1); return 'foot'; } g.n++; return 'bell'; }
export const placeAt = (x, y) => clamp(Math.floor(x / (W / 3)), 0, 2) + 3 * clamp(Math.floor((y - 3.5) / 41), 0, 2);

// ── SPOTTER ─────────────────────────────────────────────────────────────────
export const BOX = { w: 20, y: 114 };
const fall = (n) => Math.min(92, 42 + n * 0.8), every = (n) => Math.max(0.58, 1.15 - n * 0.012);
export const newCatch = () => ({ at: W / 2, to: W / 2, all: [], next: 0.2, lives: 3, n: 0, last: W / 2, over: false });
export function stepCatch(g, dt, r) {
  if (g.over) return []; const ev = []; g.at += clamp(clamp(g.to, BOX.w / 2, W - BOX.w / 2) - g.at, -170 * dt, 170 * dt); g.next -= dt;
  if (g.next <= 0) { const shoe = r() < 0.22, far = 74 * every(g.n); g.next = every(g.n); const x = clamp(shoe ? r() * W : g.last + (r() * 2 - 1) * far, 8, W - 8); if (!shoe) g.last = x; g.all.push({ x, y: -5, shoe, k: Math.floor(r() * 4) }); }
  for (const q of g.all) q.y += fall(g.n) * dt;
  g.all = g.all.filter((q) => { if (q.y > BOX.y - 4 && q.y < BOX.y + 4 && Math.abs(q.x - g.at) < BOX.w / 2 + 1) { if (q.shoe) { g.lives--; ev.push('lost'); } else { g.n++; ev.push('hit'); } return false; } if (q.y > H + 4) { if (!q.shoe) { g.lives--; ev.push('lost'); } return false; } return true; });
  if (g.lives < 1) g.over = true; return ev;
}

// ── BOX JUMPS ───────────────────────────────────────────────────────────────
// It jumps by itself from whatever it lands on; someone only says where to.
export const HOP = 112, DOWN = 165;
const TOP = (HOP * HOP) / (2 * DOWN);
function box(g, r) { const was = g.boxes.at(-1), i = was.i + 1, hard = Math.min(1, i / 70), w = 24 - hard * 9; g.boxes.push({ i, x: clamp(was.x + (r() * 2 - 1) * 46, w / 2 + 2, W - w / 2 - 2), y: was.y + 15 + r() * 5 + hard * 9, w, v: i > 8 && r() < 0.15 + hard * 0.35 ? (r() < 0.5 ? -1 : 1) * (8 + hard * 14) : 0 }); }
export function newHop(r) { const g = { x: W / 2, to: W / 2, y: 0, v: HOP, cam: 0, boxes: [{ i: 0, x: W / 2, y: 0, w: 60, v: 0 }], n: 0, over: false }; while (g.boxes.length < 12) box(g, r); return g; }
export function stepHop(g, dt, r) {
  if (g.over) return []; const ev = [], was = g.y; g.x += clamp(g.to - g.x, -125 * dt, 125 * dt); g.v -= DOWN * dt; g.y += g.v * dt;
  for (const b of g.boxes) { if (b.v) { b.x += b.v * dt; if (b.x < b.w / 2 + 1 || b.x > W - b.w / 2 - 1) { b.v = -b.v; b.x = clamp(b.x, b.w / 2 + 1, W - b.w / 2 - 1); } } }
  if (g.v < 0) { const b = g.boxes.find((q) => was >= q.y && g.y <= q.y && Math.abs(q.x - g.x) < q.w / 2 + 2); if (b) { g.y = b.y; g.v = HOP; ev.push('hop'); if (b.i > g.n) { g.n = b.i; ev.push('up'); } } }
  g.cam = Math.max(g.cam, g.y - 50); while (g.boxes[0].y < g.cam - 30) { g.boxes.shift(); } while (g.boxes.at(-1).y < g.cam + H + 30) box(g, r);
  if (g.y < g.cam - 22) { g.over = true; ev.push('hit'); } return ev;
}
export const reach = TOP;
