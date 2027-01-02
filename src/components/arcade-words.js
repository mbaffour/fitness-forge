// ═══════════════════════════════════════════
//   FITNESS FORGE — Quick games: words
//   Missing letters, One letter, Mixed up, and Colour or word. The rules and the
//   lists are engine/arcade-words.js, the screen around them arcade.js.
// ═══════════════════════════════════════════
import * as G from '../engine/arcade-words.js';
import { addGame, kit, ROWS } from './arcade.js';
import { announce } from './ui.js';
import { cue } from './feedback.js';

const r = Math.random, at = (k) => (kit.now() === k && !kit.ended() ? kit.KEEP[k] : null);
const keysHTML = (fn, cls = () => '', extra = '') => `<div class="ar-keys">${ROWS.map((l, i) => `<div>${[...l].map((c) => `<button class="${cls(c)}" data-at="${c}" aria-label="${c}${cls(c) ? `, ${cls(c) === 'is-yes' ? 'in it' : 'not in it'}` : ''}" onclick="${fn}('${c}')">${c}</button>`).join('')}${i === 2 ? extra : ''}</div>`).join('')}</div>`;
const letter = (e) => (/^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : '');

// ── MISSING LETTERS ─────────────────────────────────────────────────────────
// Every letter that is not there takes a plate off the bar; the last one ends it.
const bar = (miss) => { const on = (i) => i >= miss; return `<svg class="ar-bar" viewBox="0 0 120 40" role="img" aria-label="${G.TRIES - miss} plates left"><path class="sh" d="M6 20h108"/>${[[14, 9], [22, 13], [30, 17], [85, 17], [93, 13], [101, 9]].map(([x, h], i) => { const k = [0, 2, 4, 5, 3, 1][i]; return on(k) ? `<rect class="pt" x="${x}" y="${20 - h}" width="6" height="${h * 2}" rx="2"/>` : ''; }).join('')}</svg>`; };
addGame('letters', {
  start: () => ({ n: 0, seen: [], q: G.newLetters(r) }), dead: (g) => g.end,
  view(g) { const q = g.q, out = q.miss >= G.TRIES; kit.top(g.n ? `${g.n} in a row` : ''); return `${bar(q.miss)}<p class="dim">${q.kind}</p><div class="ar-miss" role="img" aria-label="${[...q.w].map((c) => (q.got.includes(c) || out ? c : 'gap')).join(' ')}">${[...q.w].map((c) => `<i class="${q.got.includes(c) ? 'is-got' : out ? 'is-late' : ''}">${q.got.includes(c) || out ? c : ''}</i>`).join('')}</div>${keysHTML('arcLetter', (c) => (!q.got.includes(c) ? '' : q.w.includes(c) ? 'is-yes' : 'is-no'))}`; },
  key(e) { const c = letter(e); if (!c) return false; window.arcLetter(c); return true; },
});
window.arcLetter = (c) => {
  const g = at('letters'); if (!g || g.end || g.next || !/^[a-z]$/.test(c)) return; const q = G.guess(g.q, c); if (q === g.q) return; const yes = q.miss === g.q.miss; g.q = q; cue(yes ? 'tick' : 'error');
  if (q.miss >= G.TRIES) { g.end = true; kit.draw(); announce(`It was ${q.w}`); kit.soon(() => kit.finish(g.n, `It was ${q.w}`), 1600); return; }
  if (G.lettersDone(q)) { g.n++; g.seen.push(q.w); g.next = true; cue('xp'); kit.draw(); announce(`${q.w}. ${g.n} in a row`); kit.soon(() => { g.q = G.newLetters(r, g.seen); g.next = false; kit.draw(); }, 1100); return; }
  kit.draw(); announce(yes ? `${c}, yes` : `No ${c}. ${G.TRIES - q.miss} plates left`);
};

// ── ONE LETTER ──────────────────────────────────────────────────────────────
addGame('ladder', {
  start: () => ({ i: 0, extra: 0, slot: 0, note: '', q: G.newLadder(3, r) }),
  view(g) {
    const q = g.q, now = q.path.at(-1), rows = q.path.length > 5 ? [q.path[0], '…', ...q.path.slice(-4, -1)] : q.path.slice(0, -1), word = (w, c = '') => `<div class="ar-rung${c}">${w === '…' ? '…' : [...w].map((x) => `<i>${x}</i>`).join('')}</div>`; kit.top(`${g.i + 1} of 3`);
    return `<p class="dim">Change one letter at a time. Every step is a word.</p><div class="ar-lad">${rows.map((w) => word(w)).join('')}<div class="ar-rung is-now" role="group" aria-label="Now ${now}">${[...now].map((x, i) => `<button class="${g.slot === i ? 'is-on' : ''}" aria-pressed="${g.slot === i}" aria-label="Letter ${i + 1}, ${x}" data-at="s${i}" onclick="arcSlot(${i})">${x}</button>`).join('')}</div><p class="ar-to">to</p>${word(q.to, ' is-goal')}</div>
    <p class="dim ar-hint" role="status">${g.note || `${q.path.length - 1} ${q.path.length === 2 ? 'step' : 'steps'}, it can be done in ${q.steps}`}</p>${g.next ? '' : `${keysHTML('arcRung', undefined, '<button class="is-wide" aria-label="One step back" onclick="arcRung(\'back\')">⌫</button>')}<button class="btn btn-ghost btn-sm" onclick="arcRung('show')">Show me one, for 2 steps more</button>`}`;
  },
  key(e, g) { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { window.arcSlot((g.slot + (e.key === 'ArrowLeft' ? 3 : 1)) % 4); return true; } if (e.key === 'Backspace') { window.arcRung('back'); return true; } const c = letter(e); if (!c) return false; window.arcRung(c); return true; },
});
window.arcSlot = (i) => { const g = at('ladder'); if (!g) return; g.slot = i; cue('select'); kit.draw(); };
window.arcRung = (c) => {
  const g = at('ladder'); if (!g || g.next) return; const q = g.q, now = q.path.at(-1); let w = ''; g.note = '';
  if (c === 'back') { if (q.path.length > 1) { q.path.pop(); cue('select'); } kit.draw(); return; }
  if (c === 'show') { w = G.way(now, q.to)[1]; g.extra += 2; g.slot = [...w].findIndex((x, i) => x !== now[i]); } else if (/^[a-z]$/.test(c)) w = now.slice(0, g.slot) + c + now.slice(g.slot + 1);
  if (!w || w === now) return; if (!G.isFour(w)) { g.note = `${w[0].toUpperCase()}${w.slice(1)} is not on the list`; cue('error'); announce(g.note); kit.draw(); return; }
  q.path.push(w); cue('tick'); announce(w);
  if (w === q.to) { g.extra += Math.max(0, q.path.length - 1 - q.steps); g.next = true; const best = q.path.length - 1 <= q.steps; g.note = best ? 'There, and no shorter way' : `There, in ${q.path.length - 1}. One way in ${q.steps}: ${G.way(q.from, q.to).join(', ')}`; cue('xp'); kit.draw(); kit.soon(() => { if (++g.i > 2) { kit.finish(g.extra, 'Three ladders'); return; } g.q = G.newLadder(3 + g.i, r); g.slot = 0; g.note = ''; g.next = false; kit.draw(); }, best ? 1300 : 2600); return; }
  kit.draw();
};

// ── AGAINST THE CLOCK ───────────────────────────────────────────────────────
// Time only runs while it is being played; put down or with the rest over, it waits.
function clocked(k, end) {
  const g = at(k); if (!g || kit.live()) return; g.going = true; let shown = -1;
  kit.frames((dt) => { g.left -= dt; const s = Math.max(0, Math.ceil(g.left)); if (s !== shown) { shown = s; kit.top(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); if (s < 4 && s) cue('select'); } if (g.left <= 0) end(g); }); kit.draw();
}
const startHTML = (g, fn, hint) => `<p class="dim ar-note">${g.going ? `${g.n} so far` : hint}</p><div class="gp-foot"><button class="btn btn-fire btn-lg" data-at="go" onclick="${fn}">${g.going ? 'Carry on' : 'Start'}</button></div>`;
const MIXED = 60, INKED = 45;
addGame('mixed', {
  start: () => ({ n: 0, left: MIXED, seen: [], q: G.newMixed(r), put: [], note: '' }),
  view(g) {
    if (!kit.live()) { kit.top(''); return startHTML(g, 'arcGoMixed()', `The letters of a word about training, in the wrong order. As many as you can in ${MIXED} seconds.`); }
    const q = g.q, l = [...q.m]; return `<p class="dim">${g.n} so far</p><div class="ar-miss" role="status" aria-label="${g.put.map((i) => l[i]).join('') || 'Nothing yet'}">${l.map((_, i) => `<i class="${g.put[i] == null ? '' : 'is-got'}">${g.put[i] == null ? '' : l[g.put[i]]}</i>`).join('')}</div><p class="dim ar-hint" role="status">${g.note}</p>
    <div class="ar-loose">${l.map((c, i) => `<button class="btn btn-secondary" data-at="${i}" aria-label="${c}"${g.put.includes(i) ? ' disabled' : ''} onclick="arcMix(${i})">${c}</button>`).join('')}</div><div class="ar-solfoot"><button class="btn btn-secondary" data-at="back" onclick="arcMix(-1)">Take back</button><button class="btn btn-secondary" data-at="pass" onclick="arcMix(-2)">Another</button></div>`;
  },
  key(e, g) { if (!kit.live()) return false; if (e.key === 'Backspace') { window.arcMix(-1); return true; } const c = letter(e); if (!c) return false; const i = [...g.q.m].findIndex((x, k) => x === c && !g.put.includes(k)); if (i >= 0) window.arcMix(i); return true; },
});
window.arcGoMixed = () => clocked('mixed', (g) => kit.finish(g.n, `The last one was ${g.q.w}`));
window.arcMix = (i) => {
  const g = at('mixed'); if (!g || !kit.live()) return; const nextOne = (note) => { g.seen.push(g.q.w); g.q = G.newMixed(r, g.seen); g.put = []; g.note = note; }; g.note = i === -2 ? '' : g.note;
  if (i === -1) g.put.pop(); else if (i === -2) { nextOne(`It was ${g.q.w}`); cue('select'); } else if (i >= 0 && i < g.q.m.length && !g.put.includes(i)) { g.put.push(i); cue('select'); if (g.put.length === g.q.w.length) { if (g.put.map((k) => g.q.m[k]).join('') === g.q.w) { g.n++; const w = g.q.w; cue('xp'); announce(`${w}, yes`); nextOne(`Yes, ${w}`); } else { cue('error'); g.put = []; g.note = 'Not that'; } } }
  kit.draw();
};
addGame('ink', {
  start: () => ({ n: 0, left: INKED, q: G.newInk(r), last: '' }),
  view(g) {
    if (!kit.live()) { kit.top(''); return startHTML(g, 'arcGoInk()', `A word, written in another color. Tap the color you see, not the one you read. ${INKED} seconds; a wrong one takes one off.`); }
    return `<p class="dim">${g.n} so far</p><div class="ar-inkw is-i${g.q.ink}" role="img" aria-label="${G.INK[g.q.word]}, written in ${G.INK[g.q.ink].toLowerCase()}">${G.INK[g.q.word]}</div><p class="dim ar-hint" role="status">${g.last}</p><div class="ar-opts is-two">${G.INK.map((c, i) => `<button class="btn btn-secondary btn-lg" data-at="${i}" onclick="arcInk(${i})">${c}</button>`).join('')}</div>`;
  },
  key(e) { const i = '1234'.indexOf(e.key); if (i < 0 || !kit.live()) return false; window.arcInk(i); return true; },
});
window.arcGoInk = () => clocked('ink', (g) => kit.finish(g.n));
window.arcInk = (i) => { const g = at('ink'); if (!g || !kit.live()) return; const yes = i === g.q.ink; g.n = Math.max(0, g.n + (yes ? 1 : -1)); g.last = yes ? '' : `That was ${G.INK[g.q.ink].toLowerCase()}`; cue(yes ? 'tick' : 'error'); g.q = G.newInk(r, g.q); kit.draw(); };
