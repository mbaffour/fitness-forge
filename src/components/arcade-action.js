// ═══════════════════════════════════════════
//   FITNESS FORGE — Quick games: the ones that move
//   One stage for all of them, a canvas in a button: tap it, drag on it, or use
//   the arrow keys and Space. The rules are engine/arcade-action.js and
//   engine/arcade-run.js, the screen around it arcade.js.
// ═══════════════════════════════════════════
import * as G from '../engine/arcade-action.js';
import * as R from '../engine/arcade-run.js';
import { addGame, kit } from './arcade.js';
import { cue } from './feedback.js';

const r = Math.random, { W, H } = G;
let C = {};
const colours = () => { const s = getComputedStyle(document.documentElement); for (const k of ['bg-2', 'bg-3', 'bg-4', 'border', 'text', 'text-2', 'text-3', 'fire', 'ember', 'steel', 'green']) C[k] = s.getPropertyValue(`--${k}`).trim(); C.plates = [C.fire, C.steel, C.ember, C.green]; };
const box = (x, a, b, w, h, rad, fill) => { x.fillStyle = fill; x.beginPath(); x.roundRect(a, b, w, h, rad); x.fill(); };
const disc = (x, a, b, rad, fill) => { x.fillStyle = fill; x.beginPath(); x.arc(a, b, rad, 0, 7); x.fill(); };

const GAMES = {
  bricks: { start: G.newWall, n: (g) => g.n, pads: true, label: 'The floor. Drag to move the bar', hint: 'Drag to move the bar. Tap to send the ball off.',
    begun: (g) => g.n || g.lives < 3, step: (g, dt) => G.stepWall(g, dt), tap: (g) => G.serve(g, r), dir: (g, d) => G.pushPad(g, g.pad + d * 13), drag: (g, x) => G.pushPad(g, x), info: (g) => `${g.lives === 1 ? 'Last ball' : `${g.lives} balls`} · wall ${g.level}`,
    cues: { hit: 'tick', dent: 'select', pad: 'select', lost: 'error', clear: 'xp' },
    paint(x, g) { for (const b of g.bricks) { box(x, b.x, b.y, b.w, b.h, 1.4, C.plates[b.k]); if (b.hp > 1) box(x, b.x + 1, b.y + 1, b.w - 2, b.h - 2, 0.9, C['bg-2']); }
      const p = g.pad - G.PAD.w / 2; box(x, p, G.PAD.y + 0.9, G.PAD.w, 1.3, 0.6, C['text-2']); for (const a of [p + 1, p + 4, p + G.PAD.w - 3.4, p + G.PAD.w - 6.4]) box(x, a, G.PAD.y - (a === p + 4 || a === p + G.PAD.w - 6.4 ? 1.2 : 0), 2.4, a === p + 4 || a === p + G.PAD.w - 6.4 ? 5.4 : 3, 0.8, C.text); disc(x, g.ball?.x ?? g.pad, g.ball?.y ?? G.PAD.y - G.BALL - 1.4, G.BALL, C.fire); } },
  stack: { start: G.newStack, n: (g) => g.n, label: 'Drop the plate', hint: 'Tap when the plate is right above the pile.', begun: (g) => g.n,
    step: (g, dt) => { G.stepStack(g, dt); if (g.cut) { g.fall = (g.fall || 0) + dt; if (g.fall > 0.6) g.cut = null; } return []; }, tap(g) { const d = G.dropPlate(g); g.fall = 0; cue(d === 'straight' ? 'xp' : d === 'cut' ? 'tick' : 'select'); },
    paint(x, g) { const top = Math.max(0, g.pile.length - 9), y = (i) => 112 - (i - top) * G.PLATE; box(x, W / 2 - 1, 8, 2, 112, 1, C['bg-3']); box(x, 8, 119.5, W - 16, 2, 1, C['bg-4']);
      g.pile.forEach((p, i) => { if (i >= top) box(x, p.x - p.w / 2, y(i), p.w, G.PLATE - 0.7, 1.6, C.plates[i % 4]); }); const i = g.pile.length; if (g.cut) { x.globalAlpha = Math.max(0, 1 - g.fall * 1.6); box(x, g.cut.x - g.cut.w / 2, y(i - 1) + g.fall * 90, g.cut.w, G.PLATE - 0.7, 1.2, C.plates[(i - 1) % 4]); x.globalAlpha = 1; }
      box(x, g.now.x - g.now.w / 2, y(i) - 1.5 + (g.over ? 9 : 0), g.now.w, G.PLATE - 0.7, 1.6, C.plates[i % 4]); } },
  ball: { start: () => G.newBall(r), n: (g) => g.n, label: 'Lift the ball', hint: 'Every tap lifts the ball.', begun: (g) => g.n || g.y !== H * 0.42, step: (g, dt) => G.stepBall(g, dt, r), tap: (g) => { G.lift(g); cue('select'); }, cues: { through: 'tick' },
    paint(x, g) { for (const q of g.racks) { const a = q.y - q.gap / 2, b = q.y + q.gap / 2; box(x, q.x, -4, G.RACK, a + 4, 2, C['text-3']); box(x, q.x, b, G.RACK, H - b + 4, 2, C['text-3']); box(x, q.x - 1.5, a - 4, G.RACK + 3, 4, 1.2, C['text-2']); box(x, q.x - 1.5, b, G.RACK + 3, 4, 1.2, C['text-2']); }
      disc(x, G.BX, g.y, G.RAD, C.fire); x.strokeStyle = C['bg-2']; x.lineWidth = 0.8; for (const s of [-1, 1]) { x.beginPath(); x.arc(G.BX + s * 5.4, g.y, 4, s < 0 ? -0.9 : Math.PI - 0.9, s < 0 ? 0.9 : Math.PI + 0.9); x.stroke(); } } },
  gym: { start: () => G.newGym(r), n: (g) => g.n, pads: true, label: 'The gym floor. Tap the side to step to', hint: 'Tap left or right to step aside.', begun: (g) => g.n, step: (g, dt) => { const to = (g.at + 0.5) * W / 3; g.px = (g.px ?? to) + (to - (g.px ?? to)) * Math.min(1, dt * 22); return G.stepGym(g, dt, r); }, dir: (g, d) => { G.aside(g, d); cue('select'); }, side: true,
    paint(x, g) { const L = W / 3; for (const a of [L, 2 * L]) for (let y = -6; y < H; y += 12) box(x, a - 0.4, y + 3, 0.8, 6, 0.4, C['bg-4']);
      for (const q of g.rows) for (let l = 0; l < 3; l++) if (!q.free.includes(l)) { const a = l * L + 4, w = L - 8, y = q.y - G.DEEP / 2; if (q.k === 0) { box(x, a + 3, y - 1.5, 2, G.DEEP + 3, 0.6, C['text-3']); box(x, a + w - 5, y - 1.5, 2, G.DEEP + 3, 0.6, C['text-3']); box(x, a, y + 1, w, G.DEEP - 2, 2, C.steel); } else if (q.k === 1) { for (const k of [0.2, 0.5, 0.8]) { disc(x, a + w * k, q.y, 4.2, C.ember); disc(x, a + w * k, q.y, 1.2, C['bg-2']); } } else { box(x, a + 1, y, w - 2, G.DEEP, 1.2, C.green); box(x, a + 4, y + 2.4, w - 8, G.DEEP - 4.8, 0.8, C['bg-2']); } }
      const px = g.px ?? (g.at + 0.5) * L; x.fillStyle = C.fire; x.beginPath(); x.ellipse(px, G.YOU, 7.5, 3.6, 0, 0, 7); x.fill(); disc(x, px, G.YOU, 3.3, C.text); } },
  hurdles: { start: () => R.newRun(r), n: (g) => g.n, label: 'Jump', hint: 'Tap to jump.', begun: (g) => g.t > 0, step: (g, dt) => R.stepRun(g, dt, r), tap: (g) => { if (R.jump(g)) cue('select'); }, cues: { past: 'tick', jump: 'select' },
    paint(x, g) { box(x, 0, R.FLOOR, W, 2, 0, C['bg-4']); const go = (g.t * R.runPace(g.n)) % 20; for (let i = 0; i < 7; i++) box(x, i * 20 - go, R.FLOOR + 7 + (i % 2) * 5, 8, 1.4, 0.7, C['bg-4']);
      for (const q of g.things) { const y = R.FLOOR - q.h; if (q.k) { box(x, q.x, y, q.w, 2.4, 0.8, C.ember); box(x, q.x + q.w / 2 - 0.9, y + 2, 1.8, q.h - 2, 0.4, C['text-3']); } else { box(x, q.x, y, q.w, 2.8, 1.2, C.steel); box(x, q.x + 1, y + 2.6, 1.6, q.h - 2.6, 0.4, C['text-3']); box(x, q.x + q.w - 2.6, y + 2.6, 1.6, q.h - 2.6, 0.4, C['text-3']); } }
      const y = R.FLOOR - g.y, a = R.MAN.x, k = g.y ? 0.9 : Math.sin(g.t * 16); x.strokeStyle = C.fire; x.lineWidth = 2.6; x.lineCap = 'round'; x.beginPath(); x.moveTo(a, y - 6.5); x.lineTo(a + k * 3.4, y - 1.2); x.moveTo(a, y - 6.5); x.lineTo(a - k * 3.4, y - (g.y ? 3 : 1.2)); x.moveTo(a, y - 6.5); x.lineTo(a + 0.9, y - 11.5); x.moveTo(a + 0.7, y - 10.4); x.lineTo(a - k * 3, y - 7.6); x.moveTo(a + 0.7, y - 10.4); x.lineTo(a + 1 + k * 3, y - 8); x.stroke(); disc(x, a + 1.5, y - 14.4, 2.3, C.text); } },
  cross: { start: () => R.newCross(r), n: (g) => g.n, pads: 3, label: 'The gym floor. Tap to step forward', hint: 'Tap to step forward, swipe to step aside.', swipe: true, begun: (g) => g.t > 0, step: (g, dt) => { const k = Math.min(1, dt * 20), to = g.row * R.ROW; g.py = (g.py ?? to) + (to - (g.py ?? to)) * k; g.px = (g.px ?? g.x) + (g.x - (g.px ?? g.x)) * k; return R.stepCross(g, dt); }, tap: (g) => { R.forward(g, r); cue('tick'); }, dir: (g, d) => { R.sideways(g, d); cue('select'); },
    paint(x, g) { const cam = g.cam, y = (i) => R.STAND - (i * R.ROW - cam); for (let i = Math.max(0, g.row - 8); i < g.lanes.length; i++) { const q = g.lanes[i], a = y(i); if (a < -R.ROW || a > H + R.ROW) continue; if (q.safe) box(x, 0, a - R.ROW / 2, W, R.ROW, 0, C['bg-3']); else { box(x, 0, a + R.ROW / 2 - 0.3, W, 0.6, 0, C['bg-4']); for (const c of R.cartsOf(q, g.t)) { box(x, c - q.w / 2, a - 4, q.w, 7, 1.6, C.plates[q.c]); disc(x, c - q.w / 2 + 2.6, a + 3.6, 1.5, C['text-2']); disc(x, c + q.w / 2 - 2.6, a + 3.6, 1.5, C['text-2']); } } }
      const a = R.STAND - ((g.py ?? g.row * R.ROW) - cam), b = g.px ?? g.x; x.fillStyle = C.fire; x.beginPath(); x.ellipse(b, a, 4.6, 2.8, 0, 0, 7); x.fill(); disc(x, b, a, 2.4, C.text); } },
  dust: { start: R.newDust, n: (g) => g.n, pads: true, label: 'The floor. Drag to move the spray', hint: 'Drag to aim. It sprays by itself.', begun: (g) => g.n || g.load, step: (g, dt) => R.stepDust(g, dt, r), dir: (g, d) => R.steer(g, g.to + d * 11), drag: (g, x) => R.steer(g, x), info: (g) => `${g.lives === 1 ? 'Last try' : `${g.lives} tries`} · wave ${g.wave}`, cues: { hit: 'tick', lost: 'error', clear: 'xp' },
    paint(x, g) { for (const b of g.buns) { for (const [a, c, s] of [[-2.6, 0.6, 2.4], [2.6, 0.6, 2.4], [0, -0.6, 3], [0, 1.4, 2.6]]) disc(x, b.x + a, b.y + c, s, C[['text-3', 'steel', 'ember'][b.k]]); disc(x, b.x - 1.2, b.y - 0.4, 0.7, C['bg-2']); disc(x, b.x + 1.2, b.y - 0.4, 0.7, C['bg-2']); }
      for (const s of g.shots) box(x, s.x - 0.6, s.y - 2, 1.2, 4, 0.6, C.fire); for (const f of g.fluff) disc(x, f.x, f.y, 1.7, C['text-2']); x.globalAlpha = g.safe && Math.floor(g.safe * 10) % 2 ? 0.35 : 1; box(x, g.at - 4, R.GUN - 2, 8, 9, 2, C.fire); box(x, g.at - 1.4, R.GUN - 5, 2.8, 4, 0.8, C.text); x.globalAlpha = 1; } },
  whack: { start: R.newPop, done: 'xp', n: (g) => g.n, label: 'Nine places. Keys 1 to 9 tap them', hint: 'Tap the bells. Leave the feet alone.', begun: (g) => g.left < R.LAST, step: (g, dt) => { if (g.ring) { g.ring.t += dt; if (g.ring.t > 0.3) g.ring = null; } return R.stepPop(g, dt, r); }, poke: (g, a, b) => { const i = R.placeAt(a, b), w = R.bonk(g, i); if (w) { g.ring = { i, t: 0, foot: w === 'foot' }; cue(w === 'foot' ? 'error' : 'tick'); } }, info: (g) => `${Math.ceil(g.left)} seconds left`,
    paint(x, g) { for (let i = 0; i < 9; i++) { const q = R.spot(i); x.fillStyle = C['bg-4']; x.beginPath(); x.ellipse(q.x, q.y + 12, 13, 4, 0, 0, 7); x.fill(); }
      for (const u of g.up) { const q = R.spot(u.i), up = Math.min(1, u.t / 0.09, (u.stay - u.t) / 0.09), y = q.y + 12 - 11 * up; x.save(); x.beginPath(); x.rect(q.x - 15, q.y - 20, 30, 32); x.clip(); if (u.foot) { box(x, q.x - 5, y - 13, 7.5, 22, 3, C.text); box(x, q.x - 5, y + 3, 14, 7, 3.2, C.text); box(x, q.x - 5, y - 9, 7.5, 2, 0, C.steel); } else { x.strokeStyle = C.fire; x.lineWidth = 3; x.beginPath(); x.arc(q.x, y - 7, 4.6, 0, 7); x.stroke(); disc(x, q.x, y + 3, 8.4, C.fire); box(x, q.x - 2.6, y + 2, 5.2, 2, 0.8, C['bg-2']); } x.restore(); }
      if (g.ring) { const q = R.spot(g.ring.i); x.globalAlpha = 1 - g.ring.t / 0.3; x.strokeStyle = g.ring.foot ? C['text-2'] : C.green; x.lineWidth = 2; x.beginPath(); x.arc(q.x, q.y + 4, 8 + g.ring.t * 30, 0, 7); x.stroke(); x.globalAlpha = 1; } } },
  catch: { start: R.newCatch, n: (g) => g.n, pads: true, label: 'Drag to move the crate', hint: 'Catch the plates, not the shoes.', begun: (g) => g.n || g.all.length, step: (g, dt) => R.stepCatch(g, dt, r), dir: (g, d) => R.steer(g, g.to + d * 15), drag: (g, x) => R.steer(g, x), info: (g) => (g.lives === 1 ? 'One more mistake' : `${g.lives} mistakes left`), cues: { hit: 'tick', lost: 'error' },
    paint(x, g) { for (const q of g.all) { if (q.shoe) { box(x, q.x - 5.5, q.y - 3, 6, 6, 1.6, C['text-2']); box(x, q.x - 5.5, q.y, 11, 4, 1.8, C['text-2']); box(x, q.x - 5.5, q.y + 3.2, 11, 1.2, 0.5, C.text); } else { disc(x, q.x, q.y, 5, C.plates[q.k]); disc(x, q.x, q.y, 1.5, C['bg-2']); } }
      const a = g.at - R.BOX.w / 2; box(x, a, R.BOX.y, R.BOX.w, 9, 1.6, C.text); box(x, a + 2, R.BOX.y + 2.6, R.BOX.w - 4, 1.3, 0.6, C['bg-2']); box(x, a + 2, R.BOX.y + 5.4, R.BOX.w - 4, 1.3, 0.6, C['bg-2']); } },
  hop: { start: () => R.newHop(r), n: (g) => g.n, pads: true, label: 'Drag to steer', hint: 'It jumps by itself. Drag to steer.', begun: (g) => g.y > 0, step: (g, dt) => R.stepHop(g, dt, r), dir: (g, d) => R.steer(g, g.to + d * 20), drag: (g, x) => R.steer(g, x), cues: { hop: 'select', up: 'tick' },
    paint(x, g) { const y = (v) => 112 - (v - g.cam); for (const b of g.boxes) { box(x, b.x - b.w / 2, y(b.y), b.w, 5, 1.4, b.v ? C.steel : C.ember); if (b.i && b.i % 10 === 0) box(x, b.x - b.w / 2 + 2, y(b.y) + 1.8, b.w - 4, 1.4, 0.6, C['bg-2']); } const a = y(g.y), up = g.v > 0; x.strokeStyle = C.fire; x.lineWidth = 2.6; x.lineCap = 'round'; x.beginPath(); x.moveTo(g.x, a - 10.5); x.lineTo(g.x, a - 5.5); x.moveTo(g.x, a - 5.5); x.lineTo(g.x - 2.6, a - (up ? 0.8 : 2.6)); x.moveTo(g.x, a - 5.5); x.lineTo(g.x + 2.6, a - (up ? 0.8 : 2.6)); x.moveTo(g.x, a - 9.6); x.lineTo(g.x - 3.4, a - (up ? 12.5 : 8)); x.moveTo(g.x, a - 9.6); x.lineTo(g.x + 3.4, a - (up ? 12.5 : 8)); x.stroke(); disc(x, g.x, a - 13.4, 2.3, C.text); } },
};

let _x = null, _el = null, _said = -1, _key = 0;
const paint = (o, g) => { if (!_x) return; _x.setTransform(1, 0, 0, 1, 0, 0); _x.clearRect(0, 0, _x.canvas.width, _x.canvas.height); const s = _x.canvas.width / W; _x.setTransform(s, 0, 0, s, 0, 0); o.paint(_x, g); };
const say = (o, g) => { const n = o.n(g); if (n !== _said) { _said = n; kit.top(String(n)); } const el = document.getElementById('ar-info'); if (el && o.info) { const t = o.info(g); if (el.textContent !== t) el.textContent = t; } };
/** Under way, or carried on after a pause. */
function run(k, o) {
  if (kit.live()) return false; const g = kit.KEEP[k]; if (!g || g.over) return false; _el?.querySelector('.ar-say')?.remove(); g.seen = true;
  kit.frames((dt) => { const ev = g.over ? [] : o.step(g, dt); for (const e of ev) if (o.cues?.[e]) cue(o.cues[e]); paint(o, g); say(o, g); if (g.over && !g.end) { g.end = true; cue(o.done || 'error'); kit.soon(() => { if (kit.KEEP[k] === g) kit.finish(o.n(g)); }, 550); } });
  return true;
}
// The first tap only starts it, except where the tap is the move.
function act(k, o, d) { const g = kit.KEEP[k]; if (!g || g.over || kit.ended()) return; const first = run(k, o); if (d) o.dir?.(g, d); else if (!first || k === 'ball' || k === 'bricks') o.tap?.(g); paint(o, g); }

for (const [k, o] of Object.entries(GAMES)) addGame(k, {
  start: o.start, dead: (g) => g.over,
  view: (g) => `<button class="ar-stage" data-at="s" aria-label="${o.label}"><canvas></canvas>${kit.live() || g.over ? '' : `<span class="ar-say"><b>${o.begun(g) ? 'Waiting' : 'Tap to begin'}</b><small>${o.begun(g) ? 'Tap to go on' : o.hint}</small></span>`}</button>${o.info ? '<p class="dim ar-info" id="ar-info"></p>' : ''}${o.pads ? `<div class="ar-pad is-lr${o.pads === 3 ? ' is-three' : ''}" role="group" aria-label="Direction"><button class="btn btn-secondary" data-at="l" aria-label="Left" data-go="-1">←</button>${o.pads === 3 ? '<button class="btn btn-secondary" data-at="u" aria-label="Forward" data-go="0">↑</button>' : ''}<button class="btn btn-secondary" data-at="r" aria-label="Right" data-go="1">→</button></div>` : ''}`,
  after(el, g) {
    _el = el.querySelector('.ar-stage'); _said = -1; if (!_el) return; const c = _el.querySelector('canvas'), b = _el.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1); c.width = Math.round(b.width * dpr); c.height = Math.round(c.width * H / W); _x = c.getContext('2d'); colours(); paint(o, g); say(o, g);
    const at = (e) => { const q = _el.getBoundingClientRect(); return (e.clientX - q.left) / q.width * W; }, down = (e) => { const q = _el.getBoundingClientRect(); return (e.clientY - q.top) / q.height * H; }; let held = false, from = null;
    _el.addEventListener('pointerdown', (e) => { e.preventDefault(); held = true; try { _el.setPointerCapture(e.pointerId); } catch { /* still works under the finger */ } if (o.drag) o.drag(g, at(e)); if (kit.live() && o.poke) { o.poke(g, at(e), down(e)); return; } if (kit.live() && o.swipe) { from = at(e); return; } act(k, o, o.side && kit.live() ? (at(e) < W / 2 ? -1 : 1) : 0); });
    _el.addEventListener('pointermove', (e) => { if (o.drag && (held || e.pointerType === 'mouse') && !g.over) { o.drag(g, at(e)); if (!kit.live()) paint(o, g); } }); for (const t of ['pointerup', 'pointercancel']) _el.addEventListener(t, (e) => { held = false; if (from != null && t === 'pointerup') { const d = at(e) - from; act(k, o, Math.abs(d) > 9 ? Math.sign(d) : 0); } from = null; });
    _el.addEventListener('click', (e) => { if (!e.detail && Date.now() - _key > 400) act(k, o, 0); });
    el.querySelectorAll('[data-go]').forEach((q) => { q.addEventListener('pointerdown', (e) => { e.preventDefault(); act(k, o, +q.dataset.go); }); q.addEventListener('click', (e) => { if (!e.detail && Date.now() - _key > 400) act(k, o, +q.dataset.go); }); });
  },
  key(e) {
    if (o.poke && /^[1-9]$/.test(e.key)) { const g = kit.KEEP[k], q = R.spot(+e.key - 1); if (kit.live()) o.poke(g, q.x, q.y); else act(k, o, 0); return true; }
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && o.dir) { act(k, o, d); return true; }
    if (![' ', 'Enter', 'ArrowUp'].includes(e.key) || (e.key !== 'ArrowUp' && e.target.closest?.('button:not(.ar-stage)'))) return false; if (!e.repeat) { _key = Date.now(); act(k, o, 0); } return true;
  },
});
