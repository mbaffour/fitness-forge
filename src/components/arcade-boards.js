// ═══════════════════════════════════════════
//   FITNESS FORGE — Quick games: tic-tac-toe, four in a row, reversi
//   Two people on one phone, or one against it. Nothing is kept but the count
//   while the app is open. The rules, and how the phone thinks: engine/arcade-boards.js.
// ═══════════════════════════════════════════
import { BOARDS, newMatch, move, count } from '../engine/arcade-boards.js';
import { addGame, kit } from './arcade.js';
import { announce } from './ui.js';
import { cue } from './feedback.js';

const WHO = [['two', 'Two of us'], ['easy', 'Phone, easy'], ['hard', 'Phone, hard']], r = Math.random;
const _vs = { ttt: 'two', four: 'two', reversi: 'two' }, _won = {};
const SHAPE = { ttt: ['X', 'O'] };
const mark = (k, p) => (k === 'ttt' ? `<svg class="ar-xo is-p${p}" viewBox="0 0 24 24" aria-hidden="true">${p === 1 ? '<path d="M5 5l14 14M19 5 5 19"/>' : '<circle cx="12" cy="12" r="7.4"/>'}</svg>` : `<i class="ar-man is-p${p}"></i>`);
const name = (k, p) => (_vs[k] !== 'two' ? (p === 1 ? 'You' : 'The phone') : SHAPE[k] ? SHAPE[k][p - 1] : `Player ${p}`);
const mine = (k, g) => !g.m.over && (_vs[k] === 'two' || g.m.turn === 1);
const spot = (G, i) => `row ${Math.floor(i / G.w) + 1}, column ${i % G.w + 1}`;
function line(k, g) {
  const m = g.m, phone = _vs[k] !== 'two', two = k === 'reversi' ? count(m.b) : null;
  if (m.over) return m.over.who ? `${mark(k, m.over.who)} ${phone ? (m.over.who === 1 ? 'You win' : 'The phone wins') : `${name(k, m.over.who)} wins`}${two ? `, ${Math.max(...two)} to ${Math.min(...two)}` : ''}` : 'A draw';
  const t = phone ? (m.turn === 1 ? 'Your turn' : 'The phone is thinking') : `${name(k, m.turn)} to play`; return `${mark(k, m.turn)} ${m.passed ? `${phone ? (m.passed === 1 ? 'You have' : 'The phone has') : `${name(k, m.passed)} has`} no move. ` : ''}${t}`;
}
function boardHTML(k, g) {
  const G = BOARDS[k], b = g.m.b, on = mine(k, g), can = on ? G.moves(b, g.m.turn) : [], lit = g.m.over?.line || [], cls = (i) => `${i === g.m.last ? ' is-last' : ''}${lit.includes(i) ? ' is-line' : ''}`, said = (v) => (!v ? 'empty' : name(k, v));
  if (k === 'four') return `<div class="ar-drop" role="group" aria-label="Board">${[0, 1, 2, 3, 4, 5, 6].map((c) => { const l = [5, 4, 3, 2, 1, 0].map((y) => b[y * 7 + c]).filter(Boolean); return `<button data-at="${c}" aria-label="Column ${c + 1}, ${l.length ? `from below: ${l.map(said).join(', ')}` : 'empty'}"${can.includes(c) ? '' : ' aria-disabled="true"'} onclick="arcMove(${c})">${[0, 1, 2, 3, 4, 5].map((y) => `<span class="${cls(y * 7 + c)}">${b[y * 7 + c] ? mark(k, b[y * 7 + c]) : ''}</span>`).join('')}</button>`; }).join('')}</div>`;
  return `<div class="ar-cells is-${k}" role="group" aria-label="Board">${b.map((v, i) => `<button class="${cls(i)}${k === 'reversi' && can.includes(i) ? ' is-can' : ''}" data-at="${i}" aria-label="${spot(G, i)[0].toUpperCase()}${spot(G, i).slice(1)}, ${said(v)}${k === 'reversi' && can.includes(i) ? ', you can play here' : ''}"${can.includes(i) ? '' : ' aria-disabled="true"'} onclick="arcMove(${i})">${v ? mark(k, v) : ''}</button>`).join('')}</div>`;
}
window.arcMove = (i, phone = false) => {
  const k = kit.now(), g = kit.KEEP[k]; if (!BOARDS[k] || !g || (!phone && !mine(k, g))) return; const was = g.m, m = move(k, was, i); if (m === was) { if (!phone) cue('error'); return; }
  g.m = m; cue('tick'); if (phone) announce(`The phone: ${k === 'four' ? `column ${i + 1}` : spot(BOARDS[k], i)}`);
  if (m.over) { const w = (_won[k] ||= { two: [0, 0, 0], phone: [0, 0, 0] })[_vs[k] === 'two' ? 'two' : 'phone']; w[m.over.who]++; cue(m.over.who && (_vs[k] === 'two' || m.over.who === 1) ? 'pr' : 'finish'); }
  kit.draw(); if (m.over) { announce(document.getElementById('ar-turn')?.textContent || ''); if (!phone) document.getElementById('ar-again')?.focus({ preventScroll: true }); }
};
window.arcVs = (v) => { const k = kit.now(); if (!_vs[k] || !WHO.some(([x]) => x === v)) return; _vs[k] = v; cue('select'); const g = kit.KEEP[k]; kit.hold(); g.think = false; if (g.m.over || g.m.last < 0) { g.m = newMatch(k, g.first); } kit.draw(); };
window.arcRematch = () => { const k = kit.now(), g = kit.KEEP[k]; if (!BOARDS[k] || !g) return; kit.hold(); kit.KEEP[k] = { first: 3 - g.first, m: newMatch(k, 3 - g.first), think: false }; kit.draw(); };
for (const k of Object.keys(BOARDS)) addGame(k, {
  start: () => ({ first: 1, m: newMatch(k), think: false }),
  view(g) {
    const w = _won[k]?.[_vs[k] === 'two' ? 'two' : 'phone'], n = k === 'reversi' ? count(g.m.b) : null; kit.top(n ? `${n[0]} : ${n[1]}` : '');
    return `<div class="ar-vs seg-group" role="group" aria-label="Who plays">${WHO.map(([v, t]) => `<button class="seg-btn${_vs[k] === v ? ' active' : ''}" aria-pressed="${_vs[k] === v}" onclick="arcVs('${v}')">${t}</button>`).join('')}</div><h3 class="ar-line ar-turn" id="ar-turn" role="status">${line(k, g)}</h3>${boardHTML(k, g)}
    ${g.m.over ? `<div class="gp-foot"><button class="btn btn-secondary btn-lg" onclick="arcClose()">Done</button><button class="btn btn-fire btn-lg" id="ar-again" onclick="arcRematch()">Again</button></div>` : ''}<p class="dim fs14 ar-tally">${w ? `${name(k, 1)} ${w[1]}, ${name(k, 2).replace('The', 'the')} ${w[2]}${w[0] ? `, drawn ${w[0]}` : ''}` : ''}</p>`;
  },
  after(el, g) { if (g.m.over || _vs[k] === 'two' || g.m.turn === 1 || g.think) return; g.think = true; kit.soon(() => { g.think = false; if (kit.KEEP[k] !== g) return; window.arcMove(BOARDS[k].think(g.m.b, 2, _vs[k] === 'hard', r), true); }, 520); },
  leave: (g) => { if (g) g.think = false; },
  key(e, g) { const at = e.target.closest?.('#ar-main [data-at]')?.dataset.at, d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: k === 'four' ? 0 : -BOARDS[k].w, ArrowDown: k === 'four' ? 0 : BOARDS[k].w }[e.key]; if (d == null) return false; const n = k === 'four' ? 7 : g.m.b.length, to = at == null ? 0 : Math.max(0, Math.min(n - 1, +at + d)); document.querySelector(`#ar-main [data-at="${to}"]`)?.focus(); return true; },
});
