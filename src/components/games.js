// ═══════════════════════════════════════════
//   FITNESS FORGE — Train → Games
//   A deck of cards, dice, sealed workouts, a bingo card for the week and a
//   long walk along a real trail. The rules are engine/games.js; what is played
//   is kept as an ordinary workout, so muscles, streaks and XP follow.
// ═══════════════════════════════════════════
import { state, everyCardio, save, saveOk, logSession, updateStreak, localDateStr, distUnitLabel, ownedToday } from '../store.js';
import { EXERCISES, parentOf, targetsOf, isStretch, isTimedMove, isStrengthExercise, getExercisesForItems, rankedForGroup, prefOf } from '../data/exercises.js';
import { EXERCISE_LOOPS, LOOP_BASE } from '../data/exercise-media.js';
import { TRAILS, trailOf } from '../data/trails.js';
import * as G from '../engine/games.js';
import { _internals, weekOf } from '../engine/gamify.js';
import { kindOf } from '../engine/past.js';
import { fmtTime } from '../engine/project500.js';
import { recoveryNow, freshNow, noLegs, sessionStatsHTML, sessionBriefHTML, exListHTML, load, fitToday, fitNoteHTML, forLogger } from './session-view.js';
import { exThumbHTML, exPhotoURL } from './modal.js';
import { quickHTML } from './arcade.js';
import './arcade-action.js';
import './arcade-boards.js';
import './arcade-puzzles.js';
import './arcade-words.js';
import { pageHeader, sectionHead, sheet, sure, toast, icon } from './ui.js';
import { cue, speak, setting, ring, acquireWakeLock, releaseWakeLock, reducedMotion } from './feedback.js';

const KEY = 'fitness_forge_active_game', { collectDays, isActive, addDays } = _internals;
const nameOf = (id) => EXERCISES[id]?.name || id, plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const on = () => !!document.getElementById('page-games')?.classList.contains('active');
const play = () => { if (!state.play) state.play = G.cleanPlay(null, TRAILS, state.profile?.level); return state.play; };
const played = () => (state.sessions || []).map((s) => s?.game).filter(Boolean);
const redraw = () => { const el = document.getElementById('games-root'); if (el && on()) el.innerHTML = bodyHTML(); };
const dist = (m, dp = 1) => `${(m / (distUnitLabel() === 'km' ? 1000 : 1609.344)).toFixed(dp).replace(/\.0$/, '')} ${distUnitLabel()}`;
const day = (d) => new Date(typeof d === 'string' ? `${d}T12:00` : d).toLocaleDateString([], { month: 'short', day: 'numeric' });

// Drawn, because the same characters come out as colour emoji on some phones.
const SUIT = {
  spade: 'M12 2C9 6.5 3.5 9 3.5 13.6c0 2.6 2 4.4 4.3 4.4 1.3 0 2.4-.5 3.2-1.4-.1 2-.9 3.9-2.5 5.4h7c-1.6-1.5-2.4-3.4-2.5-5.4.8.9 1.9 1.4 3.2 1.4 2.3 0 4.3-1.8 4.3-4.4C20.5 9 15 6.5 12 2Z',
  heart: 'M12 21C7 16.7 3 13.3 3 9a4.8 4.8 0 0 1 9-2.3A4.8 4.8 0 0 1 21 9c0 4.3-4 7.7-9 12Z',
  club: 'M12 2a4.3 4.3 0 0 0-3.7 6.5A4.3 4.3 0 1 0 11 16.3c-.1 2-.9 4.2-2.5 5.7h7c-1.6-1.5-2.4-3.7-2.5-5.7a4.3 4.3 0 1 0 2.7-7.8A4.3 4.3 0 0 0 12 2Z',
  diamond: 'M12 2 20 12 12 22 4 12Z',
};
export const suitSVG = (i) => `<svg class="gsuit is-${G.SUITS[i]}" viewBox="0 0 24 24" aria-hidden="true"><path d="${SUIT[G.SUITS[i]]}"/></svg>`;
const PIPS = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const dieSVG = (n, cls = '') => `<svg class="gdie ${cls}" viewBox="0 0 60 60" role="img" aria-label="${n}"><rect x="1" y="1" width="58" height="58" rx="13"/>${PIPS[n].map((p) => `<circle cx="${15 + (p % 3) * 15}" cy="${15 + Math.floor(p / 3) * 15}" r="5.2"/>`).join('')}</svg>`;
const chips = (list, now, fn, label) => `<div class="snd-chips" role="group" aria-label="${label}">${list.map(([v, l]) => `<button class="seg-btn${v === now ? ' active' : ''}" aria-pressed="${v === now}" onclick="${fn}(${typeof v === 'number' ? v : `'${v}'`})">${l}</button>`).join('')}</div>`;

// ── THE GAME IN HAND ────────────────────────────────────────────────────────
let NOW = null, _iv = null, _dare = null, _over = null, _rang = false;
try { NOW = G.cleanGame(JSON.parse(localStorage.getItem(KEY) || 'null')); if (NOW) NOW.from = null; } catch { NOW = null; }
const keep = () => { try { if (NOW) localStorage.setItem(KEY, JSON.stringify({ ...NOW, spent: G.spentMs(NOW), from: null })); else localStorage.removeItem(KEY); } catch { /* the game goes on */ } };
const score = (g) => (g.k === 'deck' ? fmtTime(g.sec) : `${g.reps} reps`);
const titleOf = (g) => (g.k === 'deck' ? (g.n === 52 ? 'Full deck' : `${g.n} cards`) : `Dice, ${g.n} min`);
const freshSeed = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch { return Math.floor(Math.random() * 4294967296); } };

// ── THE PAGE ────────────────────────────────────────────────────────────────
export function renderGames() { return `${pageHeader('Games', { sub: 'Workouts that do not feel like one, and a few quick games just for fun.' })}<div id="games-root" class="gm-page">${bodyHTML()}</div>`; }
function bodyHTML() {
  const p = play();
  return `${dareHTML()}${handHTML()}${state.profile?.seated ? '<section class="card"><p>The cards and the dice are floor moves, so they are not here. Sealed workouts and bingo follow what you can do sitting down.</p></section>' : cardsHTML(p)}${quickHTML()}${sealedHTML()}${bingoHTML(p)}${walkHTML(p)}`;
}
function dareHTML() {
  if (!_dare) return '';
  const d = _dare, what = d.k === 'deck' ? `${d.n === 52 ? 'a full deck' : `these ${d.n} cards`} in ${fmtTime(d.dare)}` : `${d.dare} reps in ${d.n} minutes of dice`;
  return `<section class="card nudge gc-asked"><div><h2>A friend did ${what}</h2><p>You get the same ${d.k === 'deck' ? 'cards in the same order' : 'rolls'}: ${d.ids.map((id) => nameOf(id).toLowerCase()).join(', ')}.</p></div><div class="nudge-acts"><button class="btn btn-fire" onclick="playDare()">Beat it</button><button class="btn btn-ghost" onclick="playDare(false)">Not now</button></div></section>`;
}
function handHTML() {
  if (!NOW) return '';
  const left = NOW.k === 'deck' ? `${NOW.turn} of ${NOW.n} cards` : `${plural(NOW.turn, 'roll')}, ${fmtTime(Math.max(0, NOW.n * 60 - G.spentMs(NOW) / 1000))} left`;
  return `<section class="card nudge gc-asked"><div><h2>${titleOf(NOW)}, paused</h2><p>${left}. It is waiting where you left it.</p></div><div class="nudge-acts"><button class="btn btn-fire" onclick="playOn()">Carry on</button><button class="btn btn-ghost" onclick="playDrop()">Throw away</button></div></section>`;
}
const LONG = { 13: 6, 26: 12, 52: 25 };
function cardsHTML(p) {
  const all = played(), best = (k, n) => { const b = G.bestOf(all, { k, n, lv: p.lv, ids: p.moves.slice(0, k === 'deck' ? 4 : 6) }); return b ? `<p class="gbest">${icon('trophy')} Your best: ${score(b)}</p>` : ''; };
  return `<div class="gm-two">
  <section class="card gm-game"><div class="gm-art gm-fan" aria-hidden="true">${[0, 1, 3].map((s, i) => `<span class="gcard"><b>${['A', 'K', '7'][i]}</b>${suitSVG(s)}</span>`).join('')}</div>
    <h2>Deck of cards</h2><p class="dim">Each suit is a move, and the higher the card the more reps. Turn the next one when you are ready, until they are gone.</p>
    ${chips(G.SIZES.map((n) => [n, n === 52 ? 'Full deck' : `${n} cards`]), p.size, 'playSize', 'How many cards')}<p class="dim fs13">About ${LONG[p.size]} minutes.</p>${best('deck', p.size)}
    <button class="btn btn-secondary btn-lg w100" onclick="playNew('deck')">Deal</button></section>
  <section class="card gm-game"><div class="gm-art" aria-hidden="true">${dieSVG(5)}${dieSVG(3)}${dieSVG(6)}</div>
    <h2>Dice</h2><p class="dim">One die picks the move, two add up to the reps, and a double counts twice. As many reps as you can before time is up.</p>
    ${chips(G.MINUTES.map((n) => [n, `${n} min`]), p.mins, 'playMins', 'How long')}${best('dice', p.mins)}
    <button class="btn btn-secondary btn-lg w100" onclick="playNew('dice')">Roll</button></section></div>
  <section class="card list-card"><button class="pl-from" onclick="playSetup()"><span><b>Moves and level</b><small>${p.moves.slice(0, 4).map((id) => nameOf(id)).join(', ')}. ${G.LEVELS.find(([k]) => k === p.lv)[1]}.</small></span>${icon('chevron-right')}</button></section>`;
}
window.playSize = (n) => { play().size = n; save(); cue('select'); redraw(); };
window.playMins = (n) => { play().mins = n; save(); cue('select'); redraw(); };

// Which moves, and how many reps a number is worth.
const WORTH = { push: 'Push', legs: 'Legs', core: 'Core', whole: 'Whole body' };
function setupHTML() {
  const p = play();
  return `${chips(G.LEVELS.map(([k, l]) => [k, l]), p.lv, 'playLevel', 'Level')}<p class="dim fs14">A card with 10 on it is ${G.repsFor(10, p.moves[0], p.lv)} × ${nameOf(p.moves[0]).toLowerCase()} and ${G.repsFor(10, p.moves[3], p.lv)} × ${nameOf(p.moves[3]).toLowerCase()}.</p>
  <div class="gm-moves">${p.moves.map((id, i) => `<div class="gm-move">${exThumbHTML({ ...EXERCISES[id], id })}<label>${i < 4 ? suitSVG(i) : ''} ${WORTH[G.SLOTS[i]]}${i < 4 ? '' : ', dice only'}<select class="input" onchange="playMove(${i}, this.value)">${G.MOVES[G.SLOTS[i]].map(([m]) => `<option value="${m}"${m === id ? ' selected' : ''}${m !== id && p.moves.includes(m) ? ' disabled' : ''}>${nameOf(m)}</option>`).join('')}</select></label></div>`).join('')}</div>`;
}
window.playSetup = () => sheet({ id: 'play-set', title: 'Moves and level', body: setupHTML(), foot: '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'play-set\')">Done</button>', onClose: redraw });
const setupDraw = () => { const el = document.querySelector('#play-set .modal-body'); if (el) el.innerHTML = setupHTML(); };
window.playLevel = (v) => { if (!G.LEVELS.some(([k]) => k === v)) return; play().lv = v; save(); cue('select'); setupDraw(); };
window.playMove = (i, id) => { const p = play(), l = p.moves.slice(); l[i] = id; p.moves = G.cleanMoves(l, 6, state.profile?.level); save(); setupDraw(); };

// ── PLAYING ─────────────────────────────────────────────────────────────────
window.playNew = async (k) => {
  if (NOW && NOW.turn && !await sure(`Throw away the one you paused? ${titleOf(NOW)}, ${plural(NOW.turn, NOW.k === 'deck' ? 'card' : 'roll')} in.`, 'Throw away')) return;
  const p = play(); start({ k, n: k === 'deck' ? p.size : p.mins, lv: p.lv, seed: freshSeed(), ids: p.moves.slice(0, k === 'deck' ? 4 : 6) });
};
window.playDare = async (yes = true) => {
  const d = _dare; if (yes && NOW && NOW.turn && !await sure(`Throw away the one you paused? ${titleOf(NOW)}, ${plural(NOW.turn, NOW.k === 'deck' ? 'card' : 'roll')} in.`, 'Throw away')) return;
  _dare = null; if (yes && d) start(d); else redraw();
};
export function takeDare(code) { const g = G.readDare(code); if (!g) return false; _dare = g; window.navigate?.('games'); redraw(); return true; }
function start(g) { NOW = G.cleanGame({ ...g, turn: 0, spent: 0 }); _over = null; _rang = false; cue('start'); window.playOn(); }
window.playDrop = async () => { if (NOW?.turn && !await sure('Throw this game away? Nothing from it is kept.', 'Throw away')) return; NOW = null; keep(); redraw(); };
window.playOn = () => {
  if (!NOW || document.getElementById('play-on')) return;
  if (document.body.classList.contains('session-on')) { toast('Finish your workout first'); return; }
  NOW.from = Date.now(); keep();
  const back = document.activeElement, el = document.createElement('div'); el.id = 'play-on'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', titleOf(NOW)); el._back = back;
  document.body.append(el); document.body.style.overflow = 'hidden'; acquireWakeLock(); draw(true);
  clearInterval(_iv); _iv = setInterval(tick, 250); document.addEventListener('keydown', keys, true);
};
function shut() {
  const el = document.getElementById('play-on'); if (!el) return;
  clearInterval(_iv); document.removeEventListener('keydown', keys, true); releaseWakeLock(); document.body.style.overflow = ''; el.remove(); redraw();
  if (el._back?.isConnected) el._back.focus?.({ preventScroll: true });
}
window.playPause = () => { if (NOW) { NOW.spent = G.spentMs(NOW); NOW.from = null; keep(); } shut(); };
function keys(e) {
  if (document.querySelector('.modal-overlay:not(.is-leaving)')) return;
  const el = document.getElementById('play-on'); if (!el) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (_over) window.playClose(); else window.playPause(); }
  if (e.key !== 'Tab') return;
  const f = [...el.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent), at = f.indexOf(document.activeElement); if (!f.length) return;
  if (at < 0 || (e.shiftKey ? at === 0 : at === f.length - 1)) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); }
}
const clock = () => { const s = G.spentMs(NOW) / 1000; return NOW.k === 'deck' ? fmtTime(s) : fmtTime(Math.max(0, Math.ceil(NOW.n * 60 - s))); };
function tick() {
  if (!NOW || _over) return;
  const el = document.getElementById('gp-clock'); if (el && el.textContent !== clock()) el.textContent = clock();
  if (NOW.k === 'dice' && !_rang && G.spentMs(NOW) >= NOW.n * 60000) { _rang = true; ring(); draw(false); }
  if (Date.now() - (tick._at || 0) > 5000) { tick._at = Date.now(); keep(); }
}
export const loopHTML = (id) => { const f = Object.hasOwn(EXERCISE_LOOPS, id) && EXERCISE_LOOPS[id]; return f && !reducedMotion() ? `<video src="${LOOP_BASE}${f}.mp4"${EXERCISES[id]?.imgKey ? ` poster="${exPhotoURL(EXERCISES[id])}"` : ''} onerror="loopGone(this, '${id}')" autoplay muted loop playsinline disablepictureinpicture aria-hidden="true"></video>` : exThumbHTML({ ...EXERCISES[id], id }); };
window.loopGone = (v, id) => { v.outerHTML = exThumbHTML({ ...EXERCISES[id], id }); };   // no line: its photo
function draw(fresh = true) {
  const el = document.getElementById('play-on'); if (!el || !NOW) return;
  const deck = NOW.k === 'deck', t = G.turnAt(NOW, NOW.turn), up = !deck && G.spentMs(NOW) >= NOW.n * 60000, last = deck && NOW.turn === NOW.n - 1;
  const top = `<header class="gp-top"><button class="btn btn-ghost" onclick="playPause()">Pause</button><b id="gp-clock" class="${up ? 'is-up' : ''}">${clock()}</b><button class="btn btn-ghost" onclick="playEnd()">Finish</button></header>
    <div class="gp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(100 * (deck ? NOW.turn / NOW.n : Math.min(1, G.spentMs(NOW) / (NOW.n * 60000))))}"><i style="width:${(100 * (deck ? NOW.turn / NOW.n : Math.min(1, G.spentMs(NOW) / (NOW.n * 60000)))).toFixed(1)}%"></i></div>`;
  const note = deck ? `Card ${NOW.turn + 1} of ${NOW.n}${NOW.dare ? `, ${fmtTime(NOW.dare)} to beat` : ''}` : up ? 'Time is up. This roll still counts.' : `${G.tally(NOW).reduce((a, x) => a + x.reps, 0)} reps so far${NOW.dare ? `, ${NOW.dare} to beat` : ''}`;
  const middle = deck
    ? `<div class="gcard gp-card${fresh ? ' is-in' : ''}"><span class="gc-corner"><b>${G.RANKS[t.rank]}</b>${suitSVG(t.suit)}</span><div class="gp-pic">${loopHTML(t.id)}</div><div class="gp-do" aria-live="polite"><b>${t.reps}</b><span>${nameOf(t.id)}</span></div><span class="gc-corner is-low" aria-hidden="true"><b>${G.RANKS[t.rank]}</b>${suitSVG(t.suit)}</span></div>`
    : `<div class="gp-dice${fresh ? ' is-in' : ''}">${dieSVG(t.move + 1, 'is-move')}${dieSVG(t.a)}${dieSVG(t.b)}</div><div class="gcard gp-card is-roll"><div class="gp-pic">${loopHTML(t.id)}</div><div class="gp-do" aria-live="polite"><b>${t.reps}</b><span>${nameOf(t.id)}</span>${t.double ? '<small>A double, so it counts twice</small>' : ''}</div></div>`;
  el.innerHTML = `${top}<div class="gp-main">${middle}<p class="dim">${note}</p></div><footer class="gp-foot"><button class="btn btn-secondary btn-lg" onclick="openExDetail('${t.id}')">How to</button><button class="btn btn-fire btn-lg" id="gp-next" onclick="playNext()">${last || up ? 'Done' : deck ? 'Done, next card' : 'Done, roll again'}</button></footer>`;
  el.querySelector('#gp-next').focus({ preventScroll: true });
  if (fresh) { cue(deck ? 'deal' : 'roll'); if (setting('voice')) speak(`${t.reps} ${nameOf(t.id)}`); }
}
let _tap = 0;
window.playNext = () => {
  if (!NOW || _over || Date.now() - _tap < 350) return;      // two taps are one card
  _tap = Date.now(); NOW.turn++; keep();
  if (NOW.k === 'deck' ? NOW.turn >= NOW.n : G.spentMs(NOW) >= NOW.n * 60000) end(true); else draw(true);
};
window.playEnd = async () => {
  if (!NOW || _over) return;
  if (!NOW.turn) { NOW = null; keep(); shut(); return; }
  if (await sure(`Finish here? What you have done is kept.${NOW.k === 'deck' ? ' It will not count as a time for the deck.' : ''}`, 'Finish') && NOW) end(false);
};

function end(all) {
  const g = { ...NOW, spent: G.spentMs(NOW), from: null }, did = G.tally(g), sec = Math.max(1, Math.round(g.spent / 1000)), reps = did.reduce((a, x) => a + x.reps, 0);
  const rec = G.cleanPlayed({ ...g, sec, reps, all: all || (g.k === 'dice' && g.spent >= g.n * 60000) }), before = G.bestOf(played(), rec), streak = { ...state.streak };
  const session = { workoutId: `game-${g.k}`, workoutLabel: g.k === 'deck' ? (g.n === 52 ? 'Deck of cards' : `Deck of ${g.n} cards`) : 'Dice', workoutType: 'strength', date: new Date().toISOString(), durationMinutes: Math.max(1, Math.round(sec / 60)), totalVolume: 0, prExIds: [], notes: '', game: rec,
    exercises: did.map(({ id, reps: n }) => { const sets = G.asSets(n, id); return { exId: id, exName: nameOf(id), targetSets: sets.length, targetReps: String(sets[0]), timed: false, sets: sets.map((r) => ({ weight: 0, reps: r, completed: true })) }; }) };
  logSession(session); updateStreak(); const kept = saveOk();
  _over = { g: rec, did, before, dare: g.dare || null, date: session.date, streak, kept };
  if (kept) { NOW = null; keep(); } else { NOW.from = null; NOW.spent = g.spent; }
  const won = rec.all && before && (rec.k === 'deck' ? rec.sec < before.sec : rec.reps > before.reps);
  cue(won ? 'pr' : 'finish'); doneHTML(won); clearInterval(_iv);
}
function doneHTML(won) {
  const el = document.getElementById('play-on'); if (!el) return; const o = _over, g = o.g, deck = g.k === 'deck';
  const beat = o.dare && g.all ? (deck ? g.sec < o.dare : g.reps > o.dare) : null;
  const line = beat != null ? (beat ? `You beat them${deck ? ` by ${fmtTime(o.dare - g.sec)}` : ` by ${plural(g.reps - o.dare, 'rep')}`}` : `${deck ? `${fmtTime(g.sec - o.dare)} behind them` : `${plural(o.dare - g.reps, 'rep')} short`}. Same ${deck ? 'cards' : 'rolls'} again any time.`)
    : won ? `Your best yet. Before: ${score(o.before)}` : g.all && o.before ? `Your best is ${score(o.before)}` : g.all ? 'Your first at this setting. Now there is one to beat.' : deck ? `${g.turn} of ${g.n} cards in ${fmtTime(g.sec)}` : `In ${fmtTime(g.sec)}`;
  el.innerHTML = `<div class="gp-main gp-over"><p class="dim">${titleOf(g)}</p><h2 tabindex="-1">${g.all ? score(g) : plural(g.reps, 'rep')}</h2><p>${line}</p>
    <div class="gp-tally">${o.did.map((x) => `<div class="ex-row">${exThumbHTML({ ...EXERCISES[x.id], id: x.id })}<span class="ex-row-main"><span class="ex-row-name">${nameOf(x.id)}</span></span><span class="ex-row-n"><b>${x.reps}</b></span></div>`).join('')}</div>
    <p class="dim fs13" role="status">${o.kept ? `${!g.all ? '' : deck ? `${plural(g.reps, 'rep')}. ` : `${plural(g.turn, 'roll')}. `}Saved to your workouts, added up into sets.` : 'Not saved: storage is full. Back up in Settings, then finish again.'}</p>
    ${o.kept ? `<div class="gp-links">${g.all ? `<button class="sec-link" onclick="playSend()">Send this to a friend</button>` : ''}<button class="sec-link" onclick="playShare()">Share a picture</button><button class="sec-link" onclick="playUnsave()">Do not keep it</button></div>` : ''}</div>
    <footer class="gp-foot"><button class="btn btn-secondary btn-lg" onclick="playAgain()">${deck ? 'New deck' : 'Again'}</button><button class="btn btn-fire btn-lg" onclick="playClose()">Done</button></footer>`;
  el.querySelector('h2').focus({ preventScroll: true });
}
window.playClose = () => { shut(); _over = null; };
window.playAgain = () => { const g = _over?.g; shut(); if (g) start({ k: g.k, n: g.n, lv: g.lv, ids: g.ids, seed: freshSeed() }); };
window.playUnsave = () => {
  const o = _over; if (!o) return;
  const s = state.sessions.filter((x) => x.date !== o.date), w = state.workoutLog.filter((x) => x.date !== o.date), was = [state.sessions, state.workoutLog, state.streak];
  state.sessions = s; state.workoutLog = w; state.streak = o.streak; save(); window.playClose();
  toast('Not kept', { action: { label: 'Undo', fn: () => { [state.sessions, state.workoutLog, state.streak] = was; save(); redraw(); } } });
};
window.playSend = async () => {
  const g = _over?.g; if (!g) return;
  const url = `${location.origin}${location.pathname}#play=${G.dareCode(g, g.k === 'deck' ? g.sec : g.reps)}`, text = g.k === 'deck' ? `I did ${g.n === 52 ? 'a full deck' : `${g.n} cards`} in ${fmtTime(g.sec)}. Same cards, your turn.` : `${g.reps} reps in ${g.n} minutes of dice. Same rolls, your turn.`;
  try { if (matchMedia('(pointer: coarse)').matches && navigator.share) { await navigator.share({ title: 'Fitness Forge', text, url }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Link copied'); }
  catch { sheet({ id: 'link-copy', title: 'Copy this link', body: `<textarea class="input" rows="4" readonly aria-label="Link" onfocus="this.select()">${text} ${url}</textarea>` }); }
};
window.playShare = () => { const o = _over; if (!o) return; const s = state.sessions.find((x) => x.date === o.date); if (s) window.shareOpen?.('game', s.id); };

// ── SEALED WORKOUTS ─────────────────────────────────────────────────────────
// Three a day, the same three all day, each with one clue on the back.
const SEALED = {
  old: { name: 'An old favourite', clue: 'Things you have done, and done often', ic: 'heart' },
  quick: { name: 'Short and full', clue: 'Whole body, in and out', ic: 'timer' },
  odd: { name: 'Something new', clue: 'Nothing in it you have ever logged', ic: 'rocket' },
};
function sealed(k) {
  const r = G.rng(G.seedOf(`${localDateStr()}:${k}`)), owned = ownedToday(), level = state.profile?.level || 'intermediate', rec = recoveryNow(), pct = Object.fromEntries(rec.map((x) => [x.id, x.pct]));
  const done = new Map(); for (const s of state.sessions || []) if (!s.game && s.workoutType !== 'mobility') for (const e of s.exercises || []) if ((e.sets || []).some((x) => x?.completed && !x.warmup)) done.set(e.exId, (done.get(e.exId) || 0) + 1);
  const pool = (g) => rankedForGroup(getExercisesForItems(g, owned, level).filter((e) => isStrengthExercise(e) && prefOf(e.id) !== 'never'), g), out = [], used = new Set();
  const add = (e, sets, reps) => { if (!e || used.has(e.id)) return false; used.add(e.id); out.push({ id: e.id, name: e.name, muscle: e.muscle, sets, reps: isTimedMove(e.id) ? '30 sec' : reps }); return true; };
  if (k === 'quick') { for (const g of ['quads', 'chest', 'back', 'core']) add(pool(g).slice(0, 5)[Math.floor(r() * Math.min(5, pool(g).length))], 3, '10–12'); return out; }
  const split = freshNow(rec), main = split ? split.muscles : noLegs() ? ['chest', 'back', 'shoulders', 'core'] : ['quads', 'chest', 'back', 'core'];
  if (k === 'old') {
    const l = [...done].map(([id, n]) => ({ id, n: n + r() * 1.5, ...(EXERCISES[id] || {}) })).filter((e) => e.name && !isStretch(e.id) && prefOf(e.id) !== 'never' && isStrengthExercise(e)).sort((a, b) => b.n - a.n), per = {};
    for (const e of l) { const g = parentOf([...targetsOf(e)][0]); if (out.length >= 5) break; if ((pct[g] ?? 100) < 60 || (per[g] || 0) >= 2) continue; if (add(e, 3, '8–12')) per[g] = (per[g] || 0) + 1; }
    return out;
  }
  for (const g of [...main, ...main].slice(0, 6)) { if (out.length >= 5) break; const l = pool(g).filter((e) => !done.has(e.id) && !used.has(e.id)).slice(0, 14); add(l[Math.floor(r() * l.length)], 3, '10–12'); }
  return out;
}
function sealedHTML() {
  const have = Object.keys(SEALED).filter((k) => k !== 'old' || (state.sessions || []).filter((s) => !s.game).length >= 3);
  return `${sectionHead('Sealed workouts', 'New ones tomorrow')}<div class="gm-sealed">${have.map((k) => `<button class="gm-back" onclick="playOpen('${k}')"><span class="gm-back-in">${icon(SEALED[k].ic)}<b>${SEALED[k].name}</b><small>${SEALED[k].clue}</small></span></button>`).join('')}</div>`;
}
let _seal = null;
window.playOpen = (k) => {
  if (!Object.hasOwn(SEALED, k)) return; const raw = sealed(k), fit = fitToday(raw), list = fit.list;
  if (list.length < 2) { toast(k === 'odd' ? 'You have tried everything your kit allows. Change it in Settings, under Equipment.' : 'Not enough to go on yet'); return; }
  _seal = { k, list }; cue('deal');
  sheet({ id: 'play-seal', title: SEALED[k].name, cls: 'gm-open', body: `${sessionStatsHTML(list)}${fitNoteHTML(fit)}${sessionBriefHTML(list)}${exListHTML(list, load())}`, foot: '<button class="btn btn-fire btn-lg w100" onclick="playSealed()">Start</button>' });
};
window.playSealed = () => { const s = _seal; if (!s) return; window.closeSheet('play-seal'); window.startActiveWorkout(`sealed-${s.k}`, SEALED[s.k].name, forLogger(s.list)); };

// ── BINGO ───────────────────────────────────────────────────────────────────
function facts(week) {
  const days = collectDays(), keys = Array.from({ length: 7 }, (_, i) => addDays(week, i)), D = keys.map((k) => days.get(k)), some = (f) => D.some((d) => d && f(d)), count = (f) => D.filter((d) => d && f(d)).length;
  const inWeek = (x) => { const t = x?.date && localDateStr(/^\d{4}-\d\d-\d\d$/.test(x.date) ? new Date(`${x.date}T12:00`) : new Date(x.date)); return t >= week && t <= keys[6]; };
  const mine = (state.sessions || []).filter(inWeek), before = new Set(), muscles = new Set(); let maxSets = 0, hold = false, fresh = false, run = 0, most = 0;
  for (const s of state.sessions || []) if (!mine.includes(s)) (s.exercises || []).forEach((e) => before.add(e.exId));
  for (const s of mine) {
    if (s.workoutType === 'mobility') continue; let n = 0;
    for (const e of s.exercises || []) { const c = (e.sets || []).filter((x) => x?.completed && !x.warmup).length, ex = EXERCISES[e.exId]; if (!c) continue; n += c; if (!before.has(e.exId)) fresh = true; if (!ex || isStretch(e.exId)) continue; if (isTimedMove(e.exId)) hold = true; for (const g of targetsOf({ id: e.exId, ...ex })) { muscles.add(parentOf(g)); if (g === 'obliques') muscles.add('core'); } }
    maxSets = Math.max(maxSets, n);
  }
  for (const d of D) { run = d && isActive(d) ? run + 1 : 0; most = Math.max(most, run); }
  const mins = (state.workoutLog || []).filter((w) => inWeek(w) && w.type !== 'mobility').map((w) => Number(w.duration) || 0), trips = everyCardio().filter(inWeek).map((e) => ({ k: kindOf(e), m: metres(e) }));
  return { early: some((d) => d.early), late: some((d) => d.late), stretch: some((d) => d.mobility), fresh, records: some((d) => d.prs), walkM: Math.max(0, ...trips.filter((t) => ['walk', 'hike', 'push'].includes(t.k)).map((t) => t.m)), farM: Math.max(0, ...trips.map((t) => t.m)),
    days: count((d) => d.strength + d.cardio + d.hiit + d.assess + d.aft > 0), run: most, maxSets, short: mins.some((m) => m >= 5 && m <= 25), long: mins.some((m) => m >= 60), muscles, weekend: [D[5], D[6]].some((d) => d && isActive(d)), nights: count((d) => d.sleep), foodDays: count((d) => d.foodDay), measured: some((d) => d.checkin || d.metrics > 0), hold,
    sport: (state.activityLog || []).some(inWeek), game: mine.some((s) => s.game || /^sealed-/.test(s.workoutId || '')) };
}
const metres = (e) => Number(e?.distM) || (Number(e?.distanceMiles) || 0) * 1609.344;
const bingoNow = () => { const week = weekOf(localDateStr()); return { week, ...G.bingo(week, facts(week), play().swap) }; };
const countText = (b) => `${b.count} of 9${b.lines.length ? `, ${b.lines.length === 8 ? 'full card' : plural(b.lines.length, 'line')}` : ''}`;
// A line is said once, wherever it is first seen.
function sayLine(b) {
  const p = play(), was = p.seen?.week === b.week ? p.seen.lines : 0; if (b.lines.length === was) return;
  p.seen = { week: b.week, lines: b.lines.length }; save(); if (b.lines.length < was) return;
  setTimeout(() => { cue('milestone'); toast(b.lines.length === 8 ? 'Bingo: the whole card' : was ? 'Bingo: another line' : 'Bingo: that is a line', { type: 'green', action: on() ? null : { label: 'See it', fn: () => window.navigate('games') } }); }, 400);
}
function bingoHTML() {
  const b = bingoNow(); sayLine(b); const lit = new Set(b.lines.flat());
  return `${sectionHead('Bingo this week', countText(b))}<section class="card gm-bingo-card"><div class="gm-bingo">${b.squares.map((s, i) => `<button class="gm-sq${s.done ? ' is-done' : ''}${lit.has(i) ? ' is-line' : ''}" onclick="playSquare(${i})" aria-label="${s.label}${s.done ? ', done' : ''}">${s.done ? '<i aria-hidden="true">✓</i>' : ''}<span>${s.label}</span></button>`).join('')}</div><p class="dim fs13">Three in a row, any way. It fills itself in from what you log, and a new card comes on Monday.</p></section>`;
}
window.playSquare = (i) => {
  const b = bingoNow(), s = b.squares[i]; if (!s) return; const can = i !== 4 && !s.done && play().swap?.week !== b.week;
  sheet({ id: 'play-sq', title: s.label, width: 400, body: `<p>${s.hint}</p><p class="dim fs14">${s.done ? 'Done this week.' : can ? 'You can trade one square a week for another.' : i === 4 || play().swap?.week !== b.week ? '' : 'You have already traded a square this week.'}</p>`, foot: `<div class="pic-foot">${can ? `<button class="btn btn-secondary btn-lg" onclick="playSwap(${i})">Trade it</button>` : ''}<button class="btn btn-fire btn-lg" onclick="closeSheet('play-sq')">Got it</button></div>` });
};
window.playSwap = (i) => { const p = play(), week = weekOf(localDateStr()); if (p.swap?.week === week || i === 4) return; p.swap = { week, i }; save(); cue('deal'); window.closeSheet('play-sq'); redraw(); };

// ── THE LONG WALK ───────────────────────────────────────────────────────────
const tripsSince = (from) => everyCardio().filter((e) => ['run', 'walk', 'hike', 'push'].includes(kindOf(e))).map((e) => ({ t: new Date(/^\d{4}-\d\d-\d\d$/.test(e.date) ? `${e.date}T12:00` : e.date).getTime(), m: metres(e) })).filter((x) => localDateStr(new Date(x.t)) >= from);
export function walkNow() {
  const j = play().journey, trail = j && trailOf(j.id); if (!trail) return null;
  return { trail, from: j.from, ...G.journeyAt(trail, tripsSince(j.from)) };
}
function walkHTML(p) {
  const w = walkNow(), been = p.walked;
  if (!w) return `${sectionHead('A long walk')}<section class="card list-card"><p class="dim gm-lead">Pick a real trail. Every walk, run, hike and wheelchair push you log takes you further along it, on a treadmill too.</p>${TRAILS.map((t) => { const n = been.filter((x) => x.id === t.id).length; return `<button class="pl-from" onclick="playWalk('${t.id}')"><span><b>${t.name}</b><small>${t.where}. ${t.line}.${n ? ` Walked${n > 1 ? ` ${n} times` : ''}.` : ''}</small></span><span class="gm-far">${dist(t.stops.at(-1)[1], 0)}</span></button>`; }).join('')}</section>`;
  const stop = (s, i) => `<li class="${s.t && i <= w.at ? 'is-past' : ''}${i === w.at + 1 ? ' is-next' : ''}"><span>${s.name}</span><small>${s.t && i ? day(s.t) : i === w.at + 1 && !w.doneAt ? `${dist(w.left)} to go` : dist(s.m, 0)}</small></li>`;
  const near = w.stops.map((s, i) => [s, i]).filter(([, i]) => i >= w.at - 1 && i <= w.at + 3);
  return `${sectionHead('A long walk')}<section class="card gm-walk"><div class="card-head"><h2>${w.trail.name}</h2><span>${Math.floor(w.pct * 100)}%</span></div>
    <div class="big-n">${dist(w.m).replace(/ .*/, '')}<small>of ${dist(w.end, 0)}</small></div><div class="gp-bar"><i style="width:${(w.pct * 100).toFixed(1)}%"></i></div>
    <p class="dim">${w.doneAt ? `You made it on ${day(w.doneAt)}, ${plural(Math.round((w.doneAt - new Date(`${w.from}T12:00`)) / 864e5) + 1, 'day')} after setting off.` : w.trips ? `Since ${day(w.from)}: ${plural(w.trips, 'outing')}.` : `Setting off from ${w.stops[0].name}. Log a walk and you are on your way.`}</p>
    <ol class="gm-stops">${(w.doneAt || _allStops ? w.stops.map((s, i) => [s, i]) : near).map(([s, i]) => stop(s, i)).join('')}</ol>
    ${w.doneAt || w.stops.length <= near.length ? '' : `<button class="sec-link" onclick="playStops()">${_allStops ? 'Show fewer' : `All ${w.stops.length} places`}</button>`}
    <div class="gp-links">${w.doneAt ? '<button class="btn btn-secondary" onclick="playWalkDone()">Pick the next one</button>' : '<button class="btn btn-secondary" onclick="navigate(\'run\')">Go for a walk or run</button>'}<button class="sec-link" onclick="shareOpen('journey')">Share</button>${w.doneAt ? '' : '<button class="sec-link" onclick="playWalkStop()">Leave the trail</button>'}</div>
    <p class="dim fs13">Distances: ${w.trail.src.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${n}</a>`).join(', ')}.</p></section>`;
}
let _allStops = false;
window.playStops = () => { _allStops = !_allStops; redraw(); };
window.playWalk = (id) => {
  const t = trailOf(id); if (!t) return; const year = `${new Date().getFullYear()}-01-01`, m = tripsSince(year).reduce((a, x) => a + x.m, 0);
  sheet({ id: 'play-walk', title: t.name, body: `<p>${t.where}. ${t.line}.</p><p class="dim fs14">${t.stops.length} places, ${dist(t.stops.at(-1)[1], 0)} from ${t.stops[0][0]} to ${t.stops.at(-1)[0]}. Rides do not count: this one is on foot.</p>${m > 400 ? `<p class="dim fs14">You have covered ${dist(m)} on foot this year.</p>` : ''}`,
    foot: `<div class="pic-foot">${m > 400 ? `<button class="btn btn-secondary btn-lg" onclick="playWalkGo('${id}', '${year}')">Count this year</button>` : ''}<button class="btn btn-fire btn-lg" onclick="playWalkGo('${id}')">Set off today</button></div>` });
};
window.playWalkGo = (id, from = localDateStr()) => { if (!trailOf(id) || !/^\d{4}-\d\d-\d\d$/.test(from)) return; play().journey = { id, from }; save(); cue('start'); window.closeSheet('play-walk'); redraw(); };
window.playWalkStop = () => { const p = play(), was = p.journey; p.journey = null; save(); redraw(); toast('You left the trail', { action: { label: 'Undo', fn: () => { p.journey = was; save(); redraw(); } } }); };
window.playWalkDone = () => { const p = play(), w = walkNow(); if (!w?.doneAt) return; p.walked.unshift({ id: w.trail.id, from: w.from, to: localDateStr(new Date(w.doneAt)) }); p.journey = null; save(); redraw(); };

// ── ON TODAY ────────────────────────────────────────────────────────────────
// One quiet row under the week: the card, and the walk while there is one.
export function gamesRowHTML() {
  if (!(state.sessions || []).length && !play().journey) return '';
  const b = bingoNow(), w = walkNow(); sayLine(b);
  return `<div class="wk-games"><button class="sec-link" onclick="navigate('games')">Bingo: ${countText(b)}</button>${w ? `<button class="sec-link" onclick="navigate('games')">${w.doneAt ? `${w.trail.name}: you made it` : `${w.next.name} in ${dist(w.left)}`}</button>` : ''}</div>`;
}
