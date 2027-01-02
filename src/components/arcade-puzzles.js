// ═══════════════════════════════════════════
//   FITNESS FORGE — Quick games: the puzzles
//   Small sudoku, Wet floor, Fifteen, One colour, Solitaire. The rules are
//   engine/arcade-puzzles.js, the screen around them arcade.js.
// ═══════════════════════════════════════════
import * as P from '../engine/arcade-puzzles.js';
import { addGame, kit } from './arcade.js';
import { suitSVG } from './games.js';
import { announce, icon } from './ui.js';
import { cue } from './feedback.js';

const r = Math.random, at = (k) => (kit.now() === k && !kit.ended() ? kit.KEEP[k] : null), cap = (s) => s[0].toUpperCase() + s.slice(1);
const place = (i, w) => `row ${Math.floor(i / w) + 1}, column ${i % w + 1}`, clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
// The time someone looks at it. Put down, or with the phone away, it stands still.
let _t = 0;
function timed(k) { clearInterval(_t); let was = Date.now(); _t = setInterval(() => { const g = at(k), now = Date.now(); if (!g) { clearInterval(_t); return; } if (!document.hidden && g.going && !g.won) { g.sec += Math.min(1, (now - was) / 1000); kit.top(clock(g.sec)); } was = now; }, 250); kit.top(clock(at(k)?.sec || 0)); }
// Arrow keys go from one to the next on any board of w across.
const walk = (e, w, n) => { const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -w, ArrowDown: w }[e.key]; if (!d) return false; const a = e.target.closest?.('#ar-main [data-at]')?.dataset.at, to = /^\d+$/.test(a ?? '') ? +a + d : 0; if (to >= 0 && to < n) document.querySelector(`#ar-main [data-at="${to}"]`)?.focus(); return true; };

// ── SMALL SUDOKU ────────────────────────────────────────────────────────────
addGame('sudoku', {
  start: () => ({ ...P.newSudoku(r), going: false }),
  view(g) {
    const left = [1, 2, 3, 4, 5, 6].map((n) => 6 - g.v.filter((v) => v === n).length), on = g.v[g.at];
    return `<div class="ar-su" role="group" aria-label="Board">${g.v.map((v, i) => `<button class="${g.clue[i] ? 'is-clue' : ''}${i === g.at ? ' is-on' : on && v === on ? ' is-same' : ''}${P.clash(g.v, i) ? ' is-clash' : ''}" data-at="${i}" aria-label="${cap(place(i, 6))}, ${v || 'empty'}${g.clue[i] ? ', given' : ''}${P.clash(g.v, i) ? ', twice' : ''}"${i === g.at ? ' aria-current="true"' : ''} onclick="arcSu(${i})">${v || ''}</button>`).join('')}</div>
    <div class="ar-nums" role="group" aria-label="Write">${[1, 2, 3, 4, 5, 6].map((n) => `<button class="btn btn-secondary${left[n - 1] < 1 ? ' is-all' : ''}" data-at="n${n}" onclick="arcSuPut(${n})">${n}</button>`).join('')}<button class="btn btn-secondary" data-at="n0" aria-label="Empty it" onclick="arcSuPut(0)">⌫</button></div><p class="dim">Every row, column and box has 1 to 6 once.</p>`;
  },
  after: () => timed('sudoku'),
  key(e, g) { if (/^[0-6]$/.test(e.key) || e.key === 'Backspace' || e.key === 'Delete') { window.arcSuPut(+e.key || 0); return true; } if (!/^Arrow/.test(e.key)) return false; const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6 }[e.key], to = g.at + d; if (to >= 0 && to < 36) { g.at = to; kit.draw(); document.querySelector(`#ar-main [data-at="${to}"]`)?.focus({ preventScroll: true }); } return true; },
});
window.arcSu = (i) => { const g = at('sudoku'); if (!g) return; g.at = i; g.going = true; cue('select'); kit.draw(); };
window.arcSuPut = (n) => {
  const g = at('sudoku'); if (!g || g.won) return; if (g.clue[g.at]) { cue('error'); return; } g.going = true; g.v[g.at] = g.v[g.at] === n ? 0 : n; cue(P.clash(g.v, g.at) ? 'error' : 'tick'); kit.draw();
  if (P.sudokuDone(g.v)) { g.won = true; kit.soon(() => kit.finish(Math.max(1, Math.round(g.sec))), 500); }
};

// ── WET FLOOR ───────────────────────────────────────────────────────────────
addGame('mines', {
  start: () => ({ ...P.newFloor(), marking: false, going: false }), dead: (g) => g.slipped >= 0,
  view(g) {
    const show = g.slipped >= 0;
    return `<div class="ar-floor" role="group" aria-label="Floor">${Array.from({ length: 64 }, (_, i) => { const o = g.open.includes(i), f = g.flag.includes(i), w = show && g.wet.includes(i), n = o ? P.around(g.wet, i) : 0; return `<button class="${o ? `is-open is-n${n}` : ''}${w ? ' is-wet' : ''}${i === g.slipped ? ' is-slip' : ''}" data-at="${i}" aria-label="${cap(place(i, 8))}, ${w ? 'wet' : o ? (n ? `${n} beside it` : 'dry all around') : f ? 'marked' : 'not stepped on'}" onclick="arcStep(${i})">${w ? icon('gm-flood') : o ? n || '' : f ? icon('gm-mines') : ''}</button>`; }).join('')}</div>
    <div class="ar-vs seg-group" role="group" aria-label="A tap"><button class="seg-btn${g.marking ? '' : ' active'}" aria-pressed="${!g.marking}" onclick="arcMark(false)">Step</button><button class="seg-btn${g.marking ? ' active' : ''}" aria-pressed="${g.marking}" onclick="arcMark(true)">Put a sign</button></div>
    <p class="dim">${g.wet ? ((n) => `${n} ${n === 1 ? 'puddle' : 'puddles'} without a sign`)(Math.max(0, P.WET - g.flag.length)) : 'A number says how many puddles are beside it. Hold a tile to put a sign on it.'}</p>`;
  },
  after(el) {
    timed('mines'); const b = el.querySelector('.ar-floor'); let t = 0;
    b.addEventListener('pointerdown', (e) => { const q = e.target.closest('[data-at]'); if (!q || e.button) return; clearTimeout(t); t = setTimeout(() => { _held = Date.now(); sign(+q.dataset.at); }, 420); }); for (const x of ['pointerup', 'pointercancel', 'pointerleave', 'pointermove']) b.addEventListener(x, (e) => { if (x !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(t); });
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); const q = e.target.closest('[data-at]'); if (q && Date.now() - _held > 700) { clearTimeout(t); sign(+q.dataset.at); } });
  },
  key(e, g) { if (/^[fm]$/i.test(e.key)) { const a = e.target.closest?.('#ar-main .ar-floor [data-at]'); if (a) sign(+a.dataset.at); else window.arcMark(!g.marking); return true; } return walk(e, 8, 64); },
});
let _held = 0;
const keepMine = (g, n) => { Object.assign(n, { marking: g.marking, sec: g.sec, going: true }); kit.KEEP.mines = n; return n; };
function sign(i) { const g = at('mines'); if (!g || !g.wet) return; const n = P.mark(g, i); if (n === g) return; keepMine(g, n); cue('select'); announce(n.flag.includes(i) ? 'Marked' : 'Sign taken away'); kit.draw(); }
window.arcMark = (on) => { const g = at('mines'); if (!g) return; g.marking = on; cue('select'); kit.draw(); };
window.arcStep = (i) => {
  if (Date.now() - _held < 700) return; const g = at('mines'); if (!g || g.won || g.slipped >= 0) return; if (g.marking && g.wet && !g.open.includes(i)) { sign(i); return; }
  const n = P.stepOn(g, i, r); if (n === g) return; keepMine(g, n); if (n.slipped >= 0) { cue('error'); announce('Wet. You slipped'); kit.draw(); kit.soon(() => kit.finish(null, 'You slipped'), 1500); return; }
  cue('tick'); kit.draw(); if (P.floorDone(n)) { n.won = true; kit.soon(() => kit.finish(Math.max(1, Math.round(n.sec)), 'Dry feet'), 500); }
};

// ── FIFTEEN ─────────────────────────────────────────────────────────────────
addGame('tiles', {
  start: () => P.newTiles(r),
  view(g) { kit.top(g.n ? String(g.n) : ''); return `<div class="ar-fif" role="group" aria-label="Tiles">${g.t.map((v, i) => (v ? `<button class="${v === i + 1 ? 'is-home' : ''}" data-at="${i}" aria-label="${v}, ${place(i, 4)}" onclick="arcTile(${i})">${v}</button>` : '<i></i>')).join('')}</div><p class="dim">${g.n ? '' : 'Put them in order, the gap at the end. Tap one and it slides, and takes the ones between along.'}</p>`; },
  key(e, g) { const d = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: 4, ArrowDown: -4 }[e.key]; if (!d) return false; const b = g.t.indexOf(0), to = b + d; if (to >= 0 && to < 16 && (Math.abs(d) === 4 || Math.floor(to / 4) === Math.floor(b / 4))) window.arcTile(to); return true; },
});
window.arcTile = (i) => { const g = at('tiles'); if (!g || g.won) return; const t = P.push(g.t, i); if (!t) { cue('error'); return; } g.t = t; g.n++; cue('select'); kit.draw(); if (P.tilesDone(t)) { g.won = true; kit.soon(() => kit.finish(g.n), 500); } };

// ── ONE COLOUR ──────────────────────────────────────────────────────────────
// A shape on every colour, so it can be played without telling them apart.
const SIGN = ['<circle cx=".5" cy=".5" r=".17"/>', '<path d="M.33.33h.34v.34H.33z"/>', '<path d="M.5.3.72.68H.28z"/>', '<path d="M.5.27.73.5.5.73.27.5z"/>', '<path d="M.44.28h.12v.16h.16v.12H.56v.16H.44V.56H.28V.44h.16z"/>'], SHADE = ['Orange circle', 'Blue square', 'Yellow triangle', 'Green diamond', 'Grey cross'];
addGame('flood', {
  start: () => P.newFlood(r),
  view(g) { const m = P.mineIn(g.c), n = P.SPOTS; kit.top(g.n ? String(g.n) : ''); return `<svg class="ar-fl" viewBox="0 0 ${n} ${n}" role="img" aria-label="You have ${m.size} of ${n * n}">${g.c.map((c, i) => `<g transform="translate(${i % n} ${Math.floor(i / n)})"><path class="fl-${c}" d="M0 0h1.01v1.01H0z"/>${m.has(i) ? '' : `<g class="fl-s">${SIGN[c]}</g>`}</g>`).join('')}</svg>
    <div class="ar-pour" role="group" aria-label="Pour">${SHADE.map((s, k) => `<button data-at="${k}" aria-label="${s}"${g.c[0] === k ? ' aria-disabled="true"' : ''} onclick="arcPour(${k})"><svg viewBox="0 0 1 1" aria-hidden="true"><path class="fl-${k}" d="M0 0h1v1H0z"/><g class="fl-s">${SIGN[k]}</g></svg></button>`).join('')}</div><p class="dim">${g.n ? '' : 'You begin in the top left corner. Pick a color and it takes in all of it that touches. Fewer turns is better.'}</p>`; },
  key(e) { if (/^[1-5]$/.test(e.key)) { window.arcPour(+e.key - 1); return true; } return false; },
});
window.arcPour = (k) => { const g = at('flood'); if (!g || g.won) return; const n = P.pour(g, k); if (n === g) return; kit.KEEP.flood = n; cue('select'); kit.draw(); announce(`You have ${P.mineIn(n.c).size}`); if (P.floodDone(n)) { n.won = true; kit.soon(() => kit.finish(n.n), 500); } };

// ── SOLITAIRE ───────────────────────────────────────────────────────────────
const KEY = 'fitness_forge_active_cards', RANK = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SAID = ['Ace', ...RANK.slice(1, 10), 'Jack', 'Queen', 'King'], SUIT = ['spades', 'hearts', 'clubs', 'diamonds'];
const named = (c) => `${SAID[P.rankOf(c)]} of ${SUIT[P.suitOf(c)]}`, face = (c) => `<b>${RANK[P.rankOf(c)]}</b>${suitSVG(P.suitOf(c))}`;
const store = (g) => { try { localStorage.setItem(KEY, JSON.stringify({ seed: g.seed, moves: g.moves })); } catch { /* played on without */ } }, drop = () => localStorage.removeItem(KEY);
const deal = () => { const seed = Math.floor(r() * 2 ** 32); return { seed, moves: [], s: P.dealCards(seed), sel: null }; };
addGame('cards', {
  start: deal, forget: drop,
  load() { try { const g = JSON.parse(localStorage.getItem(KEY) || 'null'), s = P.readCards(g); if (s && !P.cardsDone(s)) return { seed: g.seed, moves: g.moves, s, sel: null }; } catch { /* a new deal */ } return null; },
  view(g) {
    const s = g.s, sel = g.sel, to = sel ? P.placesFor(s, sel.from, sel.n) : [], can = (x) => (to.includes(String(x)) ? ' is-can' : ''), w = s.waste.at(-1); kit.top(g.moves.length ? String(g.moves.length) : '');
    const card = (c, from, n, style = '') => `<button class="gcard ar-c${P.isRed(c) ? ' is-red' : ''}${sel?.from === String(from) && n <= sel.n ? ' is-sel' : ''}" data-at="${from}-${n}"${style} aria-label="${named(c)}, ${from === 'w' ? 'turned up' : `column ${+from + 1}`}${n > 1 ? `, ${n - 1} on top of it` : ''}" onclick="arcCard('${from}', ${n})">${face(c)}</button>`;
    const long = Math.max(...s.tab.map((t) => t.down.length * 0.34 + t.up.length)); 
    return `<div class="ar-sol" style="--long:${Math.max(7, long).toFixed(2)}"><div class="ar-top7"><button class="ar-c ar-back${s.stock.length ? '' : ' is-none'}" data-at="d" aria-label="${s.stock.length ? `Turn a card, ${s.stock.length} left` : s.waste.length ? 'Turn the pile over' : 'The pile is empty'}" onclick="arcCard('d')">${s.stock.length ? '' : '↻'}</button>${w == null ? '<span class="ar-c is-none"></span>' : card(w, 'w', 1)}<span></span>${[0, 1, 2, 3].map((k) => { const n = s.home[k]; return `<button class="ar-c${n ? ` gcard${k % 2 ? ' is-red' : ''}` : ' is-none'}${to.includes('h') && sel && P.suitOf(sel.from === 'w' ? w : s.tab[+sel.from].up.at(-1)) === k ? ' is-can' : ''}" data-at="h${k}" aria-label="Home of ${SUIT[k]}, ${n ? SAID[n - 1] : 'empty'}" onclick="arcCard('h')">${n ? face(k * 13 + n - 1) : suitSVG(k)}</button>`; }).join('')}</div>
    <div class="ar-tab">${s.tab.map((t, i) => `<div class="${can(i)}">${t.down.map((_, k) => `<span class="ar-c ar-back" style="--y:${(k * 0.34).toFixed(2)}"></span>`).join('')}${t.up.map((c, k) => card(c, i, t.up.length - k, ` style="--y:${(t.down.length * 0.34 + k).toFixed(2)}"`)).join('')}${t.up.length ? '' : `<button class="ar-c is-none" data-at="${i}-0" aria-label="Column ${i + 1}, empty" onclick="arcCard('${i}', 0)"></button>`}</div>`).join('')}</div></div>
    <p class="dim ar-hint" role="status">${!P.anyMove(s) ? 'Nothing left to do here. Take some back, or deal again.' : sel ? 'Where to? Tap the column or the home.' : g.moves.length ? '' : 'Tap a card and it goes where it fits.'}</p>
    <div class="ar-solfoot"><button class="btn btn-secondary" data-at="undo" onclick="arcBack()"${g.moves.length ? '' : ' disabled'}>Take back</button><button class="btn btn-secondary" data-at="new" onclick="arcDealNew()">New deal</button>${P.homeward(s) ? '<button class="btn btn-fire" onclick="arcHome()">Put the rest up</button>' : ''}</div>`;
  },
});
function did(g, mv) { const s = P.playCard(g.s, mv); if (!s) return false; g.s = s; g.moves.push(mv); g.sel = null; store(g); return true; }
function over(g) { if (!P.cardsDone(g.s)) return; g.won = true; drop(); kit.soon(() => kit.finish(g.moves.length), 600); }
window.arcCard = (from, n) => {
  const g = at('cards'); if (!g || g.won) return; if (from === 'd') { g.sel = null; cue(did(g, 'd') ? 'select' : 'error'); const c = g.s.waste.at(-1); if (c != null) announce(named(c)); kit.draw(); return; }
  if (g.sel) { const s = g.sel; if (from !== s.from && did(g, `${s.from}:${s.n}:${from}`)) { cue('tick'); kit.draw(); over(g); return; } g.sel = null; if (from === s.from || from === 'h' || !n) { kit.draw(); return; } }
  if (from === 'h' || !n) return; const to = P.placesFor(g.s, from, n); if (!to.length) { cue('error'); announce('It fits nowhere'); kit.draw(); return; }
  if (to[0] === 'h' || to.length === 1) { did(g, `${from}:${n}:${to[0]}`); cue('tick'); announce(to[0] === 'h' ? 'Put up' : `To column ${+to[0] + 1}`); kit.draw(); over(g); return; }
  g.sel = { from, n }; cue('select'); kit.draw();
};
window.arcBack = () => { const g = at('cards'); if (!g?.moves.length || g.won) return; g.moves.pop(); g.s = P.readCards({ seed: g.seed, moves: g.moves }); g.sel = null; store(g); cue('select'); kit.draw(); };
window.arcDealNew = () => { const g = at('cards'); if (!g || g.won) return; kit.KEEP.cards = deal(); store(kit.KEEP.cards); cue('select'); kit.draw(); };
window.arcHome = () => { const g = at('cards'), l = g && !g.won && P.homeward(g.s); if (!l) return; for (const m of l) did(g, m); cue('xp'); kit.draw(); over(g); };
