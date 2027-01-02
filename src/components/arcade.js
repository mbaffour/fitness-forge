// ═══════════════════════════════════════════
//   FITNESS FORGE — Train → Games → Quick games
//   Small ones for a rest day or between two sets, on one full screen
//   (#arc-on). The rules are engine/arcade.js. They are not training: nothing
//   here is logged, gives XP or keeps a streak, and only a best is kept.
//   Others bring themselves in through addGame(), and are fetched when one is
//   opened (LATER): nobody waits for them at the start of a workout.
// ═══════════════════════════════════════════
import { state, save, localDateStr, weightUnitLabel } from '../store.js';
import { EXERCISES, MUSCLE_GROUPS, prefOf, isStrengthExercise } from '../data/exercises.js';
import { EXERCISE_LOOPS } from '../data/exercise-media.js';
import * as A from '../engine/arcade.js';
import { repsFor, cleanPlay } from '../engine/games.js';
import { TRAILS } from '../data/trails.js';
import { readFoods, usualAmount, amountText, inGrams } from '../engine/foods.js';
import { sheet, toast, icon, announce } from './ui.js';
import { cue } from './feedback.js';
import { loopHTML } from './games.js';
import { exPhotoURL } from './modal.js';

const KEY = 'fitness_forge_active_arcade', r = Math.random;
const ART = { bricks: 'gm-bricks', stack: 'gm-stack', ball: 'ff-med-ball', gym: 'gm-lanes', hurdles: 'gm-hurdles', cross: 'gm-cross', dust: 'gm-dust', whack: 'gm-whack', catch: 'gm-catch', hop: 'gm-hop', ttt: 'gm-ttt', four: 'gm-four', reversi: 'gm-reversi', sudoku: 'gm-sudoku', mines: 'gm-mines', tiles: 'gm-tiles', flood: 'gm-flood', cards: 'gm-cards', letters: 'gm-letters', ladder: 'gm-ladder', mixed: 'gm-mixed', ink: 'gm-ink', word: 'book-open', pairs: 'ff-kettlebell', echo: 'bell', hands: 'zap', double: 'ff-barbell', rope: 'activity', protein: 'drumstick', muscle: 'biceps-flexed' };
const Q = () => { state.play ||= cleanPlay(null, TRAILS, state.profile?.level); return (state.play.quick ||= A.cleanQuick(null)); };
const inWorkout = () => document.body.classList.contains('session-on');
const box = () => document.getElementById('arc-on');
let _raf = 0, _dealt = '', _k = null, _back = null, _iv = 0, _step = 0, _late = [], _told = false, _foods = null, _end = null;
const KEEP = {};      // a game put down is where it was until the app is closed
try { const g = A.cleanBoard(JSON.parse(localStorage.getItem(KEY) || 'null')); if (g) KEEP.double = g; } catch { /* a new board */ }
const soon = (fn, ms) => { const k = _k; _late.push(setTimeout(() => { if (_k === k && box()) fn(); }, ms)); };
const hold = () => { _late.forEach(clearTimeout); _late = []; clearInterval(_step); _step = 0; cancelAnimationFrame(_raf); _raf = 0; };
/** What another file adds: { start(), view(g), after?(el, g), key?(e, g), pause?(g) } */
const MORE = {};
const LATER = [
  [['bricks', 'stack', 'ball', 'gym', 'hurdles', 'cross', 'dust', 'whack', 'catch', 'hop'], () => import('./arcade-action.js')],
  [['ttt', 'four', 'reversi'], () => import('./arcade-boards.js')],
  [['sudoku', 'mines', 'tiles', 'flood', 'cards'], () => import('./arcade-puzzles.js')],
  [['letters', 'ladder', 'mixed', 'ink'], () => import('./arcade-words.js')],
];
let _want = '', _warm = 0;
/** Ahead of a tap, once the list is on screen. */
const warm = () => { _warm ||= setTimeout(() => LATER.forEach(([, get]) => get().catch(() => { _warm = 0; })), 800); };
export const addGame = (k, o) => { MORE[k] = o; START[k] = o.start; VIEW[k] = o.view; };
/** fn(seconds) for every frame until it is put down; a phone that was away does not count. */
function frames(fn) { let was = performance.now(); const k = _k, go = (t) => { if (_k !== k || !box() || _end) { _raf = 0; return; } _raf = requestAnimationFrame(go); const dt = Math.min(0.034, Math.max(0, (t - was) / 1000)); was = t; fn(dt); }; cancelAnimationFrame(_raf); _raf = requestAnimationFrame(go); }
function still() { const on = _step || _raf; clearInterval(_step); _step = 0; cancelAnimationFrame(_raf); _raf = 0; if (on) { MORE[_k]?.pause?.(KEEP[_k]); draw(); } }
export const kit = { KEEP, frames, still, draw: () => draw(), top: (t) => top(t), finish: (v, say) => finish(v, say), soon, hold, now: () => _k, live: () => !!(_raf || _step), ended: () => !!_end };

// ── THE LIST ────────────────────────────────────────────────────────────────
const bestOf = (k) => { const q = Q(); if (k === 'word') { const w = q.word?.day === localDateStr() ? q.word : null, a = A.wordFor(localDateStr()); return !w?.tries.length ? '' : w.tries.at(-1) === a ? `Found in ${w.tries.length}` : w.tries.length > 5 ? 'Tomorrow again' : `${6 - w.tries.length} tries left`; } return q.best[k] == null ? '' : `Best: ${A.sayScore(k, q.best[k])}`; };
const listHTML = () => `<div class="ar-sets">${A.SETS.map(([s, name]) => `<h3 class="ar-set">${name}</h3><div class="ar-list">${Object.entries(A.QUICK).filter(([, g]) => g.set === s).map(([k, g]) => `<button class="ar-pick" onclick="arcOpen('${k}')"><span class="ar-ic">${icon(ART[k])}</span><span><b>${g.name}</b>${bestOf(k) ? `<small>${bestOf(k)}</small>` : `<small class="ar-what">${g.say}</small>`}</span></button>`).join('')}</div>`).join('')}</div>`;
const flip = (key, name, note) => `<div class="snd-row"><div><div class="snd-name">${name}</div><div class="snd-note">${note}</div></div><button class="switch" role="switch" aria-checked="${Q()[key]}" aria-label="${name}" onclick="arcSet('${key}', this)"><i></i></button></div>`;
export const quickHTML = () => { warm(); return `<section class="card" id="ar-card"><h2 class="ar-h">Quick games</h2><p class="dim fs14">For a day off, or between two sets. Just for fun: they do not count as training.</p>${listHTML()}
  ${flip('between', 'Play while I rest', 'A Play button beside the rest timer. The game stops when the rest is over')}${flip('moves', 'A few reps between games', 'Every new go costs you something small, like 8 squats')}</section>`; };
window.arcSet = (key, el) => { if (!['between', 'moves'].includes(key)) return; const q = Q(); q[key] = !q[key]; save(); cue('select'); el?.setAttribute('aria-checked', q[key]); };
/** From the rest bar: one is dealt, and another is a tap away. */
export const playBetween = () => Q().between;
window.arcDeal = () => window.arcOpen(_dealt = A.dealRest(r, _k || _dealt));
window.arcMenu = () => sheet({ id: 'arc-menu', title: 'Quick games', body: listHTML() });

// ── THE SCREEN ──────────────────────────────────────────────────────────────
window.arcOpen = (k) => {
  if (!A.isQuick(k)) return; _want = k;
  if (!START[k]) return LATER.find(([l]) => l.includes(k))[1]().then(() => { if (_want === k) window.arcOpen(k); }, () => { toast('That game did not load. Try again in a moment'); });
  window.closeSheet('arc-menu'); if (box()) shut();
  _k = k; _told = false; _end = null; _back = document.activeElement;
  const el = document.createElement('div'); el.id = 'arc-on'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', A.QUICK[k].name);
  el.innerHTML = `<header class="gp-top"><button class="btn btn-ghost" onclick="arcClose()">Close</button><h2 class="ar-name" tabindex="-1">${A.QUICK[k].name}</h2><span class="ar-top" id="ar-top"></span></header><div class="ar-rest" id="ar-rest" hidden></div><div class="gp-main ar-main" id="ar-main"></div>`;
  document.body.append(el); document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', keys, true); el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up);
  if (!KEEP[k] || MORE[k]?.dead?.(KEEP[k])) { if (!KEEP[k] && MORE[k]?.load) KEEP[k] = MORE[k].load() || undefined; if (!KEEP[k] || MORE[k]?.dead?.(KEEP[k])) fresh(k); } draw(); el.querySelector('h2').focus({ preventScroll: true });
  rest(); _iv = setInterval(rest, 250); cue('select');
};
function shut() {
  const el = box(); if (!el) return; hold(); clearInterval(_iv); document.removeEventListener('keydown', keys, true);
  MORE[_k]?.leave?.(KEEP[_k]); if (_k === 'echo' && KEEP.echo) KEEP.echo.on = false; if (_k === 'hands' && KEEP.hands) KEEP.hands.s = 'ready';
  el.remove(); _k = null; if (!inWorkout() || !document.body.classList.contains('session-active')) document.body.style.overflow = '';
  const c = document.getElementById('ar-card'); if (c) c.querySelector('.ar-sets').outerHTML = listHTML();
  if (_back?.isConnected) _back.focus?.({ preventScroll: true });
}
window.arcClose = shut;
window.arcadeForget = () => { shut(); for (const k of Object.keys(KEEP)) delete KEEP[k]; localStorage.removeItem(KEY); localStorage.removeItem('fitness_forge_active_cards'); };
function fresh(k) { hold(); _end = null; delete KEEP[k]; KEEP[k] = START[k](); }
const top = (t) => { const el = document.getElementById('ar-top'); if (el) el.textContent = t; };
function draw() {
  const m = document.getElementById('ar-main'); if (!m || !_k) return;
  const at = document.activeElement?.closest?.('#ar-main') ? document.activeElement.dataset.at : null;
  m.classList.toggle('gp-over', !!_end); m.innerHTML = _end ? overHTML() : VIEW[_k](KEEP[_k]);
  if (!_end) MORE[_k]?.after?.(m, KEEP[_k]);
  if (at != null && !_end) m.querySelector(`[data-at="${at}"]`)?.focus({ preventScroll: true });
}
// The rest it is played in: how long is left, and the way back when it is over.
function rest() {
  const el = document.getElementById('ar-rest'), t = window.restNow?.(); if (!el) return;
  if (!t) { if (!el.hidden && !_told) { el.hidden = true; el.innerHTML = ''; } return; }
  if (t.left > 0) { _told = false; el.hidden = false; el.className = 'ar-rest is-on'; if (!el.querySelector('b')) el.innerHTML = '<b></b><button class="btn btn-secondary btn-sm" onclick="arcDeal()">Another</button><button class="btn btn-secondary btn-sm" onclick="arcClose()">Skip game</button>'; const s = `Rest ${Math.floor(t.left / 60)}:${String(t.left % 60).padStart(2, '0')}`; if (el.firstChild.textContent !== s) el.firstChild.textContent = s; return; }
  if (_told) return; _told = true; el.hidden = false; el.className = 'ar-rest is-over'; still();
  el.innerHTML = `<span><b>Rest over</b>${t.next ? `<small>Next: ${t.next}</small>` : ''}</span><button class="btn btn-fire" onclick="arcClose()">Back to it</button>`; announce(`Rest over. ${t.next ? `Next: ${t.next}` : ''}`);
}

// ── OVER ────────────────────────────────────────────────────────────────────
function finish(v, say = '') {
  const k = _k, q = Q(), was = q.best[k], won = v != null && A.beats(k, v, was); if (won) { q.best[k] = v; save(); }
  hold(); delete KEEP[k]; if (k === 'double') localStorage.removeItem(KEY);
  _end = { v, was, won, say, move: q.moves && !inWorkout() ? forfeit() : '' }; cue(won && was != null ? 'pr' : 'finish'); draw(); document.querySelector('#ar-main h2')?.focus({ preventScroll: true });
}
function forfeit() { const p = state.play, l = p.moves.slice(0, 4).filter((id) => prefOf(id) !== 'never'); if (!l.length) return ''; const id = l[Math.floor(r() * l.length)], n = repsFor(6 + Math.floor(r() * 4), id, p.lv); return `${n} × ${(EXERCISES[id]?.name || '').toLowerCase()}`; }
function overHTML() {
  const e = _end; if (e.v == null) return `<h2 tabindex="-1" class="ar-score">${e.say || 'Not this time'}</h2><p>${e.was == null ? '' : `Your best is ${A.sayScore(_k, e.was)}`}</p>${e.move ? `<p class="ar-move">First: <b>${e.move}</b></p>` : ''}${footHTML(e)}`;
  const line = e.won ? (e.was == null ? 'Your first. Now there is one to beat.' : `Your best yet. Before: ${A.sayScore(_k, e.was)}`) : `Your best is ${A.sayScore(_k, e.was)}`;
  return `${e.say ? `<p class="dim">${e.say}</p>` : ''}<h2 tabindex="-1" class="ar-score">${A.sayScore(_k, e.v)}</h2><p>${line}</p>${e.move ? `<p class="ar-move">First: <b>${e.move}</b></p>` : ''}
  ${footHTML(e)}`;
}
const footHTML = (e) => `<div class="gp-foot"><button class="btn btn-secondary btn-lg" onclick="arcClose()">Done</button><button class="btn btn-fire btn-lg" onclick="arcAgain()">${e.move ? 'Did them, again' : 'Again'}</button></div>`;
window.arcAgain = () => { if (!_k) return; fresh(_k); draw(); top(''); document.querySelector('#arc-on .ar-name')?.focus({ preventScroll: true }); };

// ── HANDS ON ────────────────────────────────────────────────────────────────
const ARROW = { ArrowLeft: 0, ArrowUp: 1, ArrowRight: 2, ArrowDown: 3 };
function keys(e) {
  const el = box(); if (!el || document.querySelector('.modal-overlay:not(.is-leaving)')) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); return; }
  if (e.key === 'Tab') { const f = [...el.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent), at = f.indexOf(document.activeElement); if (f.length && (at < 0 || (e.shiftKey ? at === 0 : at === f.length - 1))) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); } return; }
  if (_end || e.metaKey || e.ctrlKey || e.altKey) return;
  if (MORE[_k]?.key?.(e, KEEP[_k])) { e.preventDefault(); return; }
  if (e.key in ARROW && ['double', 'rope'].includes(_k)) { e.preventDefault(); window.arcGo(ARROW[e.key]); }
  if (_k === 'word') { if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); window.arcKey(e.key.toLowerCase()); } else if (e.key === 'Backspace') { e.preventDefault(); window.arcKey('back'); } else if (e.key === 'Enter' && !document.activeElement?.closest?.('#arc-on button')) { e.preventDefault(); window.arcKey('enter'); } }
}
let _p = null;
const down = (e) => { _p = e.target.closest('.ar-swipe') ? [e.clientX, e.clientY] : null; };
const up = (e) => { if (!_p) return; const x = e.clientX - _p[0], y = e.clientY - _p[1]; _p = null; if (Math.max(Math.abs(x), Math.abs(y)) < 18) { if (_k === 'rope') window.arcGo(null); return; } window.arcGo(Math.abs(x) > Math.abs(y) ? (x < 0 ? 0 : 2) : y < 0 ? 1 : 3); };
const padHTML = () => `<div class="ar-pad" role="group" aria-label="Direction">${[['Left', 0, '←'], ['Up', 1, '↑'], ['Down', 3, '↓'], ['Right', 2, '→']].map(([l, d, s]) => `<button class="btn btn-secondary" data-at="p${d}" aria-label="${l}" onclick="arcGo(${d})">${s}</button>`).join('')}</div>`;
window.arcGo = (d) => {
  const g = KEEP[_k]; if (!g || _end) return;
  if (_k === 'double' && d != null) {
    const m = A.slide(g.board, d); if (!m.moved) return;
    const board = A.drop(m.board, r), born = board.findIndex((v, i) => v !== m.board[i]); KEEP.double = { board, score: g.score + m.gain, joined: m.joined, born };
    try { localStorage.setItem(KEY, JSON.stringify({ board, score: KEEP.double.score })); } catch { /* played on without */ }
    if (m.gain) cue('select'); draw(); if (A.stuck(board)) { announce('No more moves'); soon(() => finish(KEEP.double.score, `Heaviest: ${Math.max(...board)}`), 700); }
  }
  if (_k === 'rope') { if (d != null) KEEP.rope = A.turn(g, d); if (!_step) { crawl(); if (!_end) run(); } }
};
function run() { clearInterval(_step); _step = setInterval(crawl, A.pace(KEEP.rope.n)); draw(); }
function crawl() {
  const was = KEEP.rope; if (!was || _k !== 'rope') { hold(); return; } const g = KEEP.rope = A.crawl(was, r);
  if (g.over) { cue('error'); finish(g.n); return; } if (g.n !== was.n) { cue('xp'); if (_step) { run(); return; } } draw();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) still(); });

// ── EACH ONE ────────────────────────────────────────────────────────────────
const THINGS = [['ff-kettlebell', 'Kettlebell'], ['ff-barbell', 'Barbell'], ['dumbbell', 'Dumbbell'], ['ff-bench', 'Bench'], ['ff-rings', 'Rings'], ['ff-med-ball', 'Medicine ball'], ['boxing-glove', 'Boxing glove'], ['stairs-arrow-up-right', 'Stairs']];
const PADS = ['Orange', 'Green', 'Blue', 'Yellow'], ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
export { ROWS };
const groups = MUSCLE_GROUPS.map((g) => g.id), label = (id) => MUSCLE_GROUPS.find((g) => g.id === id)?.label || id;
// The drawings light up the muscles at work, so the photo asks and the drawing answers.
let _pool = null;
const pool = () => (_pool ||= Object.entries(EXERCISES).filter(([id, e]) => Object.hasOwn(EXERCISE_LOOPS, id) && e.imgKey && isStrengthExercise({ ...e, id }) && e.groups?.length && !/^(fx|wg|wger)_/.test(id)).map(([id, e]) => ({ id, muscle: e.groups[0], also: e.groups.slice(1) })));
const START = {
  word: () => { const q = Q(), day = localDateStr(); if (q.word?.day !== day) q.word = { day, tries: [] }; return { day, now: '', note: '' }; },
  pairs: () => ({ cards: A.deal(THINGS.map((_, i) => i), r), open: [], done: [], n: 0 }),
  echo: () => ({ seq: [], at: 0, on: false, lit: -1 }),
  hands: () => ({ s: 'ready', got: [], t: 0 }),
  double: () => ({ board: A.newBoard(r), score: 0 }),
  rope: () => A.newRope(r),
  protein: () => ({ n: 0, q: null, pick: -1 }),
  muscle: () => ({ i: 0, n: 0, seen: [], q: null, pick: null }),
};
const VIEW = {
  word(g) {
    if (g.day !== localDateStr()) { KEEP.word = START.word(); g = KEEP.word; }
    const t = Q().word.tries, w = A.wordFor(g.day), won = t.at(-1) === w, over = won || t.length > 5, know = A.lettersOf(t, w), say = { yes: 'right place', near: 'in the word, elsewhere', no: 'not in the word' };
    top(over ? '' : `${t.length + 1} of 6`);
    const row = (i) => { const x = t[i], m = x && A.mark(x, w), l = x || (i === t.length && !over ? g.now : ''); return `<div class="ar-row"${x ? ` role="img" aria-label="${x}: ${m.map((v, j) => `${x[j]} ${say[v]}`).join(', ')}"` : ' aria-hidden="true"'}>${[0, 1, 2, 3, 4].map((j) => `<i class="${m ? `is-${m[j]}` : l[j] ? 'is-in' : ''}">${l[j] || ''}</i>`).join('')}</div>`; };
    return `<div class="ar-word">${[0, 1, 2, 3, 4, 5].map(row).join('')}</div>${over ? `<h3 class="ar-line" role="status">${won ? `${w[0].toUpperCase()}${w.slice(1)}, in ${t.length}` : `It was ${w}`}</h3><p class="dim">The next one is there tomorrow.</p><div class="gp-foot"><button class="btn btn-fire btn-lg" onclick="arcClose()">Done</button></div>` : `<p class="dim ar-note" role="status">${g.note || (t.length ? '' : 'Something you do, eat, wear or use when you train. Green is right, yellow is somewhere else.')}</p>
    <div class="ar-keys">${ROWS.map((l, i) => `<div>${i === 2 ? '<button class="is-wide" onclick="arcKey(\'enter\')">Enter</button>' : ''}${[...l].map((c) => `<button class="${know[c] ? `is-${know[c]}` : ''}" data-at="${c}" aria-label="${c}${know[c] ? `, ${say[know[c]]}` : ''}" onclick="arcKey('${c}')">${c}</button>`).join('')}${i === 2 ? '<button class="is-wide" aria-label="Delete" onclick="arcKey(\'back\')">⌫</button>' : ''}</div>`).join('')}</div>`}`;
  },
  pairs(g) { top(g.n ? A.sayScore('pairs', g.n) : ''); return `<div class="ar-grid">${g.cards.map((c, i) => { const s = g.open.includes(i) || g.done.includes(c); return `<button class="ar-tile${s ? ' is-up' : ''}${g.done.includes(c) ? ' is-done' : ''}" data-at="${i}" aria-label="${s ? THINGS[c][1] : `Card ${i + 1}, closed`}" onclick="arcFlip(${i})">${s ? icon(THINGS[c][0]) : ''}</button>`; }).join('')}</div><p class="dim">${g.n ? '' : 'Turn two at a time. Fewer turns is better.'}</p>`; },
  echo(g) { top(g.seq.length ? `Round ${g.seq.length}` : ''); return `<div class="ar-echo">${PADS.map((c, i) => `<button class="ar-pd is-${i}${g.lit === i ? ' is-lit' : ''}" data-at="${i}" aria-label="${c}"${g.on && !g.play ? '' : ' aria-disabled="true"'} onclick="arcPad(${i})"></button>`).join('')}</div>${g.on ? `<p class="dim" role="status">${g.play ? 'Watch' : 'Your turn'}</p>` : `<div class="gp-foot"><button class="btn btn-fire btn-lg" onclick="arcEcho()">${g.seq.length ? 'Carry on' : 'Start'}</button></div>`}`; },
  hands(g) { top(g.got.length ? `${g.got.length} of 5` : ''); const T = { ready: [g.got.length ? `${g.got.at(-1)} ms` : 'Tap to begin', g.got.length ? 'Tap for the next' : 'Then wait for green, and tap'], wait: ['Wait', ''], go: ['Go', ''], early: ['Too soon', 'Tap to try that one again'] }[g.s]; return `<button class="ar-hands is-${g.s}" data-at="h" ontouchstart="arcHand(event)" onmousedown="arcHand(event)" onclick="arcHand(event)"><b>${T[0]}</b><span>${T[1]}</span></button>`; },
  double(g) { top(g.score.toLocaleString()); return `<div class="ar-board ar-swipe" role="img" aria-label="${[0, 1, 2, 3].map((y) => `Row ${y + 1}: ${g.board.slice(y * 4, y * 4 + 4).map((v) => v || 'empty').join(', ')}`).join('. ')}">${g.board.map((v, i) => `<i class="${v ? `is-on${g.joined?.includes(i) ? ' is-join' : g.born === i ? ' is-born' : ''}` : ''}" style="--w:${v ? Math.min(52, 8 + Math.log2(v / 5) * 5) : 0}%"${String(v).length > 3 ? ' data-long' : ''}>${v || ''}</i>`).join('')}</div>${g.score ? '' : `<p class="dim">Swipe. Two of the same become one twice as heavy.</p>`}${padHTML()}`; },
  rope(g) {
    top(g.n ? A.sayScore('rope', g.n) : ''); const c = (p, k) => `<rect class="${k}" x="${p[0] + 0.06}" y="${p[1] + 0.06}" width=".88" height=".88" rx=".28"/>`;
    return `<svg class="ar-rope ar-swipe" viewBox="0 0 ${A.N} ${A.N}" role="img" aria-label="A rope of ${g.rope.length}">${g.rope.map((p, i) => c(p, i ? 'rp' : 'rp is-head')).join('')}${g.plate ? `<circle class="pl" cx="${g.plate[0] + 0.5}" cy="${g.plate[1] + 0.5}" r=".42"/><circle class="ho" cx="${g.plate[0] + 0.5}" cy="${g.plate[1] + 0.5}" r=".12"/>` : ''}</svg><p class="dim">${_step ? '' : g.n || g.rope[0].some((v) => v !== 6) ? 'Waiting. Swipe to go on.' : 'Swipe to turn. The rope grows with every plate.'}</p>${padHTML()}`;
  },
  protein(g) {
    top(g.n ? `${g.n} in a row` : ''); if (!_foods) { loadFoods(); return '<p class="dim">One moment.</p>'; }
    if (!g.q) g.q = A.askProtein(_foods, r); if (!g.q) return '<p class="dim">There is nothing to ask.</p>';
    return `<h3 class="ar-line">Which has more protein?</h3><div class="ar-two">${g.q.map((f, i) => `<button class="ar-food${g.pick >= 0 ? (f.protein === Math.max(...g.q.map((x) => x.protein)) ? ' is-right' : ' is-wrong') : ''}" data-at="${i}" onclick="arcFood(${i})"><b>${f.name}</b><small>${f.amt}</small>${g.pick >= 0 ? `<span>${f.protein} g</span>` : ''}</button>`).join('')}</div><p class="dim fs13">Averages from the US Department of Agriculture.</p>`;
  },
  muscle(g) {
    top(`${g.i + 1} of 10`); if (!g.q) { g.q = A.askMuscle(pool(), groups, r, g.seen); if (!g.q) return '<p class="dim">There is nothing to ask.</p>'; g.seen.push(g.q.id); }
    const q = g.q, e = EXERCISES[q.id];
    return `<div class="gcard ar-ex"><div class="gp-pic">${g.pick ? loopHTML(q.id) : `<img src="${exPhotoURL(e)}" alt="" onerror="this.remove()">`}</div></div><h3 class="ar-line">${e.name}</h3><p class="dim">${g.pick ? `${g.pick === q.right ? 'Yes.' : `No, mostly ${label(q.right).toLowerCase()}.`}${e.groups.length > 1 ? ` It works ${e.groups.map((x) => label(x).toLowerCase()).join(', ')}.` : ''}` : 'What does it train most?'}</p>
    <div class="ar-opts">${q.options.map((m, i) => `<button class="btn btn-secondary btn-lg${g.pick ? (m === q.right ? ' is-right' : m === g.pick ? ' is-wrong' : '') : ''}" data-at="${i}" onclick="arcMuscle('${m}')">${label(m)}</button>`).join('')}</div>${g.pick ? `<div class="gp-foot"><button class="btn btn-fire btn-lg" id="ar-next" onclick="arcNext()">${g.i > 8 ? 'See how you did' : 'Next'}</button></div>` : ''}`;
  },
};

window.arcKey = (c) => {
  const g = KEEP.word, q = Q(), w = A.wordFor(g.day), t = q.word.tries; if (_k !== 'word' || t.length > 5 || t.at(-1) === w) return; g.note = '';
  if (c === 'back') g.now = g.now.slice(0, -1); else if (c === 'enter') {
    if (g.now.length < 5) { g.note = 'Five letters'; cue('error'); } else if (t.includes(g.now)) { g.note = 'You tried that one'; cue('error'); } else {
      const x = g.now; t.push(x); g.now = ''; save(); cue(x === w ? 'pr' : 'tick'); announce(x === w ? `Yes, ${w}` : A.mark(x, w).map((m, i) => `${x[i]} ${{ yes: 'right', near: 'elsewhere', no: 'no' }[m]}`).join(', ')); }
  } else if (/^[a-z]$/.test(c) && g.now.length < 5) g.now += c;
  draw();
};
window.arcFlip = (i) => {
  const g = KEEP.pairs; if (_k !== 'pairs' || _end || g.open.includes(i) || g.done.includes(g.cards[i])) return;
  if (g.open.length > 1) { hold(); g.open = []; } g.open.push(i); cue('select');
  if (g.open.length === 2) { g.n++; const [a, b] = g.open; if (g.cards[a] === g.cards[b]) { g.done.push(g.cards[a]); g.open = []; cue('xp'); announce(`${THINGS[g.cards[a]][1]}, a pair`); if (g.done.length === THINGS.length) soon(() => finish(g.n), 600); } else soon(() => { g.open = []; draw(); }, 1100); }
  if (!g.done.includes(g.cards[i])) announce(THINGS[g.cards[i]][1]); draw();
};
window.arcEcho = () => { const g = KEEP.echo; if (_k !== 'echo' || g.on) return; g.on = true; if (!g.seq.length) g.seq = [Math.floor(r() * 4)]; playBack(g); };
function playBack(g) {
  g.play = true; g.at = 0; g.lit = -1; draw(); const ms = Math.max(260, 620 - g.seq.length * 22);
  g.seq.forEach((p, i) => { soon(() => { g.lit = p; cue(`pad${p}`); announce(PADS[p]); draw(); }, 500 + i * ms); soon(() => { g.lit = -1; draw(); }, 500 + i * ms + ms * 0.65); });
  soon(() => { g.play = false; draw(); }, 500 + g.seq.length * ms);
}
window.arcPad = (i) => {
  const g = KEEP.echo; if (_k !== 'echo' || _end || !g.on || g.play) return; cue(`pad${i}`);
  if (g.seq[g.at] !== i) { cue('error'); finish(g.seq.length - 1, `It was ${PADS[g.seq[g.at]].toLowerCase()}`); return; }
  g.lit = i; draw(); soon(() => { if (!g.play) { g.lit = -1; draw(); } }, 160);
  if (++g.at === g.seq.length) { g.seq.push(Math.floor(r() * 4)); g.play = true; soon(() => playBack(g), 450); }
};
// Answered the moment a finger lands; the click after it is the same tap.
let _hand = 0;
window.arcHand = (e) => {
  const now = Date.now(), g = KEEP.hands; if (_k !== 'hands' || _end) return; if (e.type === 'touchstart') e.preventDefault(); if (e.type === 'click' && e.detail) return; if (now - _hand < 60) return; _hand = now;
  if (g.s === 'wait') { hold(); g.s = 'early'; cue('error'); } else if (g.s === 'go') { g.got.push(Math.max(1, now - g.t)); g.s = 'ready'; cue('tick'); if (g.got.length === 5) { finish(Math.round(g.got.reduce((a, x) => a + x, 0) / 5), 'On average'); return; } }
  else { g.s = 'wait'; soon(() => { g.s = 'go'; g.t = Date.now(); draw(); announce('Go'); }, 1200 + r() * 2800); }
  draw();
};
function loadFoods() {
  import('../data/foods.js').then(({ FOODS, PORTIONS }) => { const kg = weightUnitLabel() === 'kg'; _foods = readFoods(FOODS, PORTIONS).filter((f) => f.common && !/beer|wine|vodka|whisk|cocktail|liquor|margarita|daiquiri|martini|rum\b|gin\b|cider|champagne|alcohol|spirits/i.test(f.name)).map((f) => { const a = usualAmount(f, kg); return { name: f.name, amt: amountText(a.n, a.u), protein: inGrams(f.per, a.n * a.g).protein }; }); if (_k === 'protein') draw(); })
    .catch(() => { if (_k === 'protein') { toast('The food list did not load. Try again in a moment'); shut(); } });
}
window.arcFood = (i) => {
  const g = KEEP.protein; if (_k !== 'protein' || _end || g.pick >= 0 || !g.q) return; g.pick = i; const [a, b] = g.q, right = g.q[i].protein > g.q[1 - i].protein;
  if (right) g.n++; cue(right ? 'xp' : 'error'); announce(`${right ? 'Yes' : 'No'}. ${a.name} ${a.protein} grams, ${b.name} ${b.protein} grams`); draw();
  soon(() => { if (right) { g.q = A.askProtein(_foods, r, g.q[1]); g.pick = -1; draw(); } else finish(g.n, `${a.name}: ${a.protein} g. ${b.name}: ${b.protein} g.`); }, 1700);
};
window.arcMuscle = (m) => { const g = KEEP.muscle; if (_k !== 'muscle' || _end || g.pick) return; g.pick = m; if (m === g.q.right) g.n++; cue(m === g.q.right ? 'xp' : 'error'); draw(); announce(m === g.q.right ? 'Yes' : `No, ${label(g.q.right)}`); document.getElementById('ar-next')?.focus({ preventScroll: true }); };
window.arcNext = () => { const g = KEEP.muscle; if (_k !== 'muscle' || !g.pick) return; if (++g.i > 9) { finish(g.n); return; } g.q = null; g.pick = null; draw(); };
