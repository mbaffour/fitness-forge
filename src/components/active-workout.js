import { wasAt, there, nowAt } from '../engine/zones.js';
import { exThumbHTML } from './modal.js';
import { roundHTML } from './fun.js';
import { beside } from '../engine/lifts.js';
import { exFacts, cardioSay, helpSay, kindSay, feelChanges, equipOf, equipText, lastOf, setsShort, perHand, attr } from './session-view.js';
import { plateSet, loadFor, PLATE_SIZES, BARS } from '../engine/plates.js';
import { couldBeSore, trainedIn, breakNow, sayGap } from '../engine/checkin.js';
import { summary as gamifySummary, enabled as gamifyEnabled, levelFor } from '../engine/gamify.js';
import { getProgram } from '../data/programs.js';
import { runSayHTML } from './programs.js';
import { healthStartHTML, healthAfterHTML } from './health.js';
import { completedProgramKey } from './program-tools.js';
import { programSuggestion, programProfile } from './program-coach.js';
// ═══════════════════════════════════════════
//   FITNESS FORGE — Active Workout Logger
//   Live set-by-set session overlay
// ═══════════════════════════════════════════

import { state, schemeNow, everySession, ownRest, savePlan, replaceWorkout, logSession, saveOk, together, recordPR, clampReps, clampSeconds, MAX_WEIGHT_LB, MAX_REPS, updateStreak, checkFirstSession, formatWeight, weightUnitLabel, toStoredWeight, toDisplayWeight, weightInputStep, toStoredDist, toDisplayDist, distUnitLabel, todayMods, ownedToday, setExPref, setExNote, setExRest, save, easyNow, setFeel, cleanText, localDateStr, weightsHere, weightsAt, elsewhere, setWeights } from '../store.js';
import { detectPR, implementOf, computeSessionVolume, estimateOneRepMax, suggestAdded, suggestHelp, suggestCarry, loadedHold, suggestBand, namedBand, nextBand, carriesOwnWeight, correctStart, nextOnRack, setLoad, howOf, howsFor, SET_HOW } from '../engine/overload.js';
import { openPicker, closePicker } from './picker.js';
import { placeOf, repsAt, moveFor, firstSetSays } from '../engine/ladders.js';
import { plannedRest, setRestRule, cleanMinutes, warmupSets, estMinutes, altFor, altsFor, setsOf, asCardio, swapReps, blocksOf, turnWord } from '../engine/session-fit.js';
import { goodSide } from '../engine/hurts.js';
import { EXERCISES, exerciseAvailable, isTimedMove, isStretch, subOf, regionOf, hurtOf, cardioOf, helpedMove, bandMove, BANDS, bandSay, secsOf, minSay } from '../data/exercises.js';
import { cue, ring, hush, queueCues, clearQueue, speak, setting, acquireWakeLock, releaseWakeLock, notify, countUp, reducedMotion, tickText } from './feedback.js';
import { toast, hideToast, icon, leave, sheet, sure, announce } from './ui.js';
import { wordHTML } from './words.js';
import { mateHTML, mateOwes, mateLink, mateEnd, mateSumHTML, cleanMates, setMateHooks } from './mate.js';
import { sentPlanHTML } from './people.js';

let sessionState = null;  // current in-progress session
let timerInterval = null;
let startTime     = null;
// Paused time is taken out by moving the start along, so the clock is one
// subtraction everywhere. `_lastMs`: how far in the last set was done.
let _pausedAt = null, _lastMs = null, _restHeld = false;
const elapsed = () => Math.max(0, (_pausedAt ?? Date.now()) - startTime);
let editingSet    = null; // {exIdx,setIdx} currently being edited inline

// Detect exercises that are logged by TIME (holds/carries) rather than reps,
// and single-limb (unilateral) movements logged per-side. Honors an explicit
// data flag when present, else falls back to a name/muscle heuristic.
const _UNILAT_RE = /single-?arm|single-?leg|one-?arm|one-?leg|bulgarian|split squat|pistol|unilateral|\bstep-?up|lunge|concentration curl/i;
const isTimed = (exId, exData) => isTimedMove(exId, exData);
// Cardio in a workout: minutes on a clock, and how far if they like. One from
// before v3.117 was logged in reps, and is left as it was written.
const _cardio = (ex) => (ex?.timed ? cardioOf(ex.exId) : null);
const minField = (s) => (s % 60 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : `${s / 60}`);
// '10', '10:30' or '10.5' as seconds; 0 when it is none of them, or over four hours.
function _readMin(v) {
  const t = String(v ?? '').trim().replace(',', '.'), m = /^(\d{1,3}):(\d{1,2})$/.exec(t), s = m ? (m[2] < 60 ? m[1] * 60 + Number(m[2]) : 0) : /^\d*\.?\d+$|^\d+\.$/.test(t) ? Math.round(parseFloat(t) * 60) : 0;
  return s >= 1 && s <= 240 * 60 ? s : 0;
}
// Miles, null when nothing was written, NaN when it cannot be right.
// A rowing machine counts in metres, everything else in miles or kilometres.
const _rows = (c) => c?.as === 'row';
const _farIs = (c) => (_rows(c) ? 'metres' : distUnitLabel());
const _farOf = (c, mi) => (_rows(c) ? Math.round(mi * 1609.344) : toDisplayDist(mi));
function _readFar(el, c) { const t = String(el?.value ?? '').trim().replace(',', '.'); if (!t) return null; const n = _rows(c) ? (Number(t) < 50 ? NaN : Number(t) / 1609.344) : toStoredDist(t); return n > 0 && n <= 200 ? n : NaN; }
function isUnilateral(exId, exData) {
  if (goodSide(exId, state.hurts)) return false;   // the other side rests
  if (exData?.unilateral != null) return !!exData.unilateral;
  return _UNILAT_RE.test(exData?.name || exId || '');
}

// ── REST TIMER ──
// Time comes from the clock, not from counting ticks: a locked phone or a
// background tab runs a one-second interval late or not at all, so a counted
// 90 s rest could last several minutes. The bar is built once and only its
// text changes, so a tap never lands on a button that was just replaced.
let _rest = null;   // { endAt, total, pausedLeft (ms, or null), ex, iv, shown }
let _over = null;   // { ex, iv } once it has ended and nothing has been done since
const OVER_MAX = 15 * 60000;

const _restDraft = () => { if (sessionState) window.saveSessionDraft(); };
const _restMs = () => (_rest ? (_rest.pausedLeft ?? _rest.endAt - Date.now()) : 0);
const _restTxt = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : String(s));

// `ex` is the exercise just done; what comes next is worked out from it, so
// deleting a set or swapping an exercise mid-rest keeps the label right.
function startRestTimer(seconds, ex) {
  stopRestTimer();
  if (!(seconds > 0) || sessionState?.past) return;   // nobody is resting from last Tuesday
  _rest = { endAt: Date.now() + seconds * 1000, total: seconds * 1000, pausedLeft: null, ex, shown: null };
  _restDraft();
  _rest.iv = setInterval(tickRest, 250);
  const bar = document.createElement('div');
  bar.id = 'rest-timer-bar';
  bar.className = 'rest-timer-bar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Rest timer');
  if (!_ask.length) _askLast(ex);
  bar.innerHTML = `
    <div class="rest-track"><i id="rest-fill"></i></div>
    <div id="rest-ask">${_askHTML()}</div>
    <div class="rest-main">
      <div class="rest-countdown" id="rest-cd" role="timer"></div>
      <div class="rest-text"><div class="rest-label"><span id="rest-state">Rest</span><span id="rest-what"></span></div><div class="rest-next" id="rest-next"></div></div>
    </div>
    <div class="rest-controls">
      <button class="rest-btn" onclick="adjustRest(-15)" aria-label="15 seconds less">−15s</button>
      <button class="rest-btn" onclick="adjustRest(30)" aria-label="30 seconds more">+30s</button>
      <button class="rest-btn" id="rest-keep" onclick="restKeep()" hidden>Always this</button>
      <button class="rest-btn" id="rest-pause" onclick="toggleRestPause()">Pause</button>
      ${state.play?.quick?.between !== false ? '<button class="rest-btn" onclick="arcDeal()">Play</button>' : ''}
      <button class="rest-btn" onclick="skipRest()">Skip</button>
    </div>`;
  document.body.appendChild(bar);
  tickRest();
  _restSpaceSoon();
}

const _restNext = () => { const i = sessionState?.exercises.indexOf(_rest?.ex) ?? -1; return i < 0 ? '' : _nextUpLabel(i); };
function _paintNextUp() {
  const el = document.getElementById('rest-next'), what = document.getElementById('rest-what'), ex = _rest?.ex || _over?.ex; if (!el || !ex) return;
  const [name, load] = _nextLoad(sessionState?.exercises.indexOf(ex) ?? -1);
  tickText(what, name ? (_over ? `. Next: ${name}` : `, then ${name}`) : '');
  tickText(el, load);
}
// What the next set is and what goes on the bar for it, as the row has it now:
// read while walking back, without looking for the row.
function _nextLoad(from) {
  if (from < 0) return ['', ''];
  const ex = _owed(from); if (!ex) return ['', 'All sets done'];
  const i = sessionState.exercises.indexOf(ex), n = _doneSets(ex), w = !n && ex.warm?.[0];
  if (w) return [ex.exName, `Warm-up, ${formatWeight(w.w)} × ${w.r}`];
  const W = document.getElementById(`wi-${i}`)?.value.trim(), R = document.getElementById(`ri-${i}`)?.value.trim();
  if (_cardio(ex)) return [ex.exName, _readMin(R) ? minSay(_readMin(R)) : ''];
  return [ex.exName, `Set ${n + 1}${R ? `, ${W && document.getElementById(`wi-${i}`).tagName === 'SELECT' ? `${bandSay(W)} × ` : W ? `${_plain(W)} ${weightUnitLabel()}${helpedMove(ex.exId) ? ' help' : ''} × ` : ''}${_plain(R)}${ex.timed ? ' seconds' : W ? '' : ' reps'}` : ''}`];
}

// Room for the bar: messages sit above it and the page can scroll clear of it.
let _barH = 0;
function _restSpace() {
  const h = document.getElementById('rest-timer-bar')?.offsetHeight || 0; if (h) _barH = h;
  document.documentElement.style.setProperty('--rest-h', `${h}px`);
}
// As high as the last one was, and measured once the page has been laid out
// anyway: in the middle of logging a set that would be one layout more.
function _restSpaceSoon() {
  if (_barH) document.documentElement.style.setProperty('--rest-h', `${_barH}px`); else _restSpace();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (document.getElementById('rest-timer-bar')) _restSpace(); }));
}

function tickRest() {
  if (!_rest) return;
  const ms = _restMs(), left = Math.max(0, Math.ceil(ms / 1000));
  if (ms <= 0) return _restDone(-ms);
  if (left === _rest.shown) return;
  // The bar goes with the number, once a second: a few pixels, and nothing to
  // draw in between. It used to glide, at sixty pictures a second.
  const fill = document.getElementById('rest-fill'); if (fill) fill.style.transform = `scaleX(${Math.min(1, ms / _rest.total).toFixed(3)})`;
  // Soft ticks for the last 3 s — not when a nudge or a resume lands there.
  if (left <= 3 && _rest.shown === left + 1 && _rest.pausedLeft == null) cue('tick');
  _rest.shown = left; _paintBar();
  const cd = document.getElementById('rest-cd');
  tickText(cd, _restTxt(left));
  document.getElementById('rest-timer-bar')?.classList.toggle('urgent', left <= 10);
  updateTitleCountdown();
}

function _restDone(overMs) {
  const nextUp = _restNext(), ex = _rest.ex;
  clearInterval(_rest.iv);
  _rest = null;
  // Local notification when the app is backgrounded (opt-in). Offline-safe.
  if (document.hidden && state.settings?.restNotify) {
    notify('Rest complete 🔥', nextUp ? `Next: ${nextUp}` : 'Time for your next set.');
  }
  _restoreTitle();
  const bar = document.getElementById('rest-timer-bar');
  if (!bar) return;
  // It stays, and counts on: after a call or a chat the question is how long it
  // has been. The next set, or its own button, takes it away.
  const since = Date.now() - overMs, from = ex; _ask = [];
  bar.classList.remove('urgent'); bar.classList.add('is-done');
  bar.innerHTML = `<div class="rest-main"><div class="rest-countdown" id="rest-cd"></div><div class="rest-text"><div class="rest-label" role="status"><span class="rest-done-flash">Rest over</span><span id="rest-what"></span></div><div class="rest-next" id="rest-next"></div></div><button class="rest-shut" aria-label="Close" onclick="skipRest()">✕</button></div>`;
  const count = () => { const cd = document.getElementById('rest-cd'), x = Math.max(0, Math.floor((Date.now() - since) / 1000)), t = `+${Math.floor(x / 60)}:${pad(x % 60)}`; tickText(cd, t); if (Date.now() - since > OVER_MAX) stopRestTimer(); };
  _over = { ex: from, iv: setInterval(count, 500) }; count(); _paintNextUp(); if (_aside) _paintBar();
  if (setting('repeat') === 'until') bar.insertAdjacentHTML('beforeend', '<div class="rest-controls"><button class="rest-btn" onclick="stopRestAlarm()">Stop the alarm</button></div>');
  _restSpace();
  let said = false;
  const say = () => { if (!said) { said = true; if (nextUp) speak(nextUp.replace(/ · /g, ', ')); } };
  // Picked the phone up long after: the bar says so, an alarm would be late news.
  if (overMs > 120000) return;
  ring(say, nextUp ? nextUp.replace(/ · /g, ', ') : 'Rest over');
}
window.stopRestAlarm = () => { hush(); document.querySelector('#rest-timer-bar .rest-controls')?.remove(); _restSpace(); };

// ── Tab-title countdown ──
// When the user switches tabs mid-rest, mirror the countdown in the tab title
// so it stays visible; restore the original title when rest ends.
const _origTitle = document.title;

function updateTitleCountdown() {
  if (!document.hidden || !_rest) { _restoreTitle(); return; }
  document.title = `⏱ ${_restTxt(_rest.shown)}${_rest.shown < 60 ? 's' : ''} rest — Fitness Forge`;
}

function _restoreTitle() {
  if (document.title !== _origTitle && document.title.startsWith('⏱')) document.title = _origTitle;
}
document.addEventListener('visibilitychange', () => {
  if (!_rest) return;
  if (document.hidden && _rest.pausedLeft == null) {
    const s = _restMs() / 1000;
    queueCues([[3, 'tick'], [2, 'tick'], [1, 'tick'], [0, 'alarm']].filter(([n]) => s > n).map(([n, c]) => [c, s - n]));
  } else clearQueue();
  tickRest(); updateTitleCountdown();
});

function stopRestTimer() {
  if (_rest) clearInterval(_rest.iv);
  _rest = null;
  clearQueue(); hush();
  clearInterval(_over?.iv); _over = null;
  _restoreTitle();
  document.getElementById('rest-timer-bar')?.remove();
  document.documentElement.style.removeProperty('--rest-h');
  if (_aside) _paintBar();
}

window.toggleRestPause = () => {
  if (!_rest) return;
  if (_rest.pausedLeft == null) _rest.pausedLeft = Math.max(1, _rest.endAt - Date.now());
  else { _rest.endAt = Date.now() + _rest.pausedLeft; _rest.pausedLeft = null; }
  const paused = _rest.pausedLeft != null;
  const b = document.getElementById('rest-pause'), l = document.getElementById('rest-state');
  if (b) b.textContent = paused ? 'Resume' : 'Pause';
  if (l) l.textContent = paused ? 'Paused' : 'Rest';
  tickRest(); _restDraft();
};
window.adjustRest = (delta) => {
  if (!_rest) return;
  const ms = Math.max(1000, _restMs() + delta * 1000);
  if (_rest.pausedLeft != null) _rest.pausedLeft = ms; else _rest.endAt = Date.now() + ms;
  _rest.total = Math.max(_rest.total, ms);
  _rest.shown = null; _restDraft();
  _rest.want = Math.min(600, Math.max(15, (_rest.want ?? _restFor(_rest.ex)) + delta));
  const k = document.getElementById('rest-keep'); if (k) { k.hidden = _rest.want === _restFor(_rest.ex); k.textContent = `Always ${_restSay(_rest.want)}`; } _restSpace();
  tickRest();
};
window.restKeep = () => { const ex = _rest?.ex; if (!ex || !_rest.want) return; setExRest(ex.exId, _rest.want); document.getElementById('rest-keep').hidden = true; _restSpace(); cue('select'); const i = sessionState?.exercises.indexOf(ex) ?? -1; if (i >= 0) refreshExerciseBlock(i); toast(`${_restSay(_rest.want)} after ${ex.exName} from now on`); };
/** For a game played meanwhile: seconds left, 0 when it is over, null without one. */
window.restNow = () => { const ex = _rest?.ex || _over?.ex; if (!ex) return null; const [name, load] = _nextLoad(sessionState?.exercises.indexOf(ex) ?? -1); return { left: _rest ? Math.max(0, Math.ceil(_restMs() / 1000)) : 0, next: [name, load].filter(Boolean).join(', ') }; };
window.skipRest = () => { _ask = []; stopRestTimer(); _restDraft(); };

// ── REPS LEFT ──
// Asked about the set just done, once it is done: in the rest bar, under the
// thumb. With no rest running (an earlier day, the last set) it is under the set.
// In a superset the sets of one round are asked about in turn.
let _ask = [];   // [{ ex, set }]
let _askMore = false;
const _canAsk = (ex, set) => !!set?.completed && !set.warmup && !set.drop && !set.timed && !sessionState?.edit && sessionState?.workoutType !== 'mobility' && !!ex;
const _asking = () => _ask.find((x) => x.set.rir == null) || _ask.at(-1);
function _askLast(ex) { const set = ex?.sets.findLast?.((x) => x.completed && !x.warmup && !x.drop); if (_canAsk(ex, set)) _ask = [{ ex, set }]; }
const _rirBtns = (now, fn) => [0, 1, 2, 3, 4, 5].map((r) => `<button type="button" class="rir-btn${now === r ? ' active' : ''}" data-rir="${r}" aria-pressed="${now === r}" aria-label="${r === 5 ? '5 or more' : r} left" onclick="${fn}">${r === 5 ? '5+' : r}</button>`).join('');
function _askHTML() {
  const a = _asking(); if (!a || !sessionState?.exercises.includes(a.ex) || !a.ex.sets.includes(a.set)) return '';
  const n = a.ex.sets.filter((x) => !x.warmup && !x.drop).indexOf(a.set) + 1;
  return `<div class="rir-selector" id="rir-ask" role="group" aria-label="${a.ex.exName}, set ${n}: how many more reps you could have done"><button class="rir-cap word" onclick="wordOpen('left')" title="What is that?">${_ask.length > 1 || _owed(sessionState.exercises.indexOf(a.ex)) !== a.ex && _rest ? `${a.ex.exName}, set ${n}` : `Set ${n}`}: reps you had left</button>${_rirBtns(a.set.rir ?? null, 'rateSet(+this.dataset.rir)')}</div>`;
}
// With no rest bar the next question may belong to the partner's card.
function _askBelow(but) { const i = _rest || _askMore ? -1 : sessionState.exercises.indexOf(_asking()?.ex); if (i >= 0 && i !== but) refreshExerciseBlock(i); }
window.rateSet = (v) => {
  const a = _asking(); if (!a) return;
  a.set.rir = a.set.rir === v ? null : v; cue('select');
  const i = sessionState.exercises.indexOf(a.ex); if (i >= 0) refreshExerciseBlock(i);   // a first weight follows from the answer
  _askBelow(i);
  const at = document.getElementById('rest-ask'); if (at) at.innerHTML = _askHTML();
  document.querySelector(`#rir-ask [data-rir="${v}"]`)?.focus({ preventScroll: true }); _restSpace();
};

// ── SESSION BOOTSTRAP ──

/**
 * Start an active workout session.
 * @param {string} workoutId    - e.g. 'Monday-phase2' or 'freestyle'
 * @param {string} workoutLabel - Human-readable label
 * @param {Array}  exercises    - [{ id, name, sets (str), reps (str), ... }]
 * @param {string} [workoutType] - optional type tag e.g. 'calisthenics'
 */
// A workout already in the history, opened to be put right: the same table, with
// its sets done. Saving puts it back in its place; nothing is earned twice.
export function editWorkout(session) {
  if (sessionState || !session?.exercises?.length) return false;
  startTime = Date.now(); _pausedAt = _lastMs = null; _restHeld = false;
  document.querySelector('.session-summary-toast')?.remove();
  sessionState = { ...structuredClone(session), edit: session.date,
    exercises: session.exercises.filter((e) => EXERCISES[e?.exId]).map((e) => { const x = structuredClone(e); return { ...x, exName: EXERCISES[e.exId].name, sets: x.sets || [], warm: [], targetSets: Math.max(1, _doneSets({ sets: x.sets || [] })), targetReps: x.targetReps || '8–12', timed: x.timed ?? isTimed(e.exId, EXERCISES[e.exId]), unilateral: x.unilateral ?? isUnilateral(e.exId, EXERCISES[e.exId]) }; }) };
  sessionState.past = _cleanPast({ day: localDateStr(session.date), min: session.durationMinutes });
  renderOverlay();
  document.getElementById('session-notes').value = sessionState.notes || '';
  updateVolumeDisplay(); startTimer(); _saveDraft(); cue('select');
  return true;
}
function _finishEdit() {
  const s = sessionState, was = s.edit, day = s.past?.day, moved = day && day !== localDateStr(was);
  if (moved) s.date = _noonOf(day);
  s.durationMinutes = s.past?.min || s.durationMinutes || 0; s.totalVolume = computeSessionVolume(s);
  s.notes = document.getElementById('session-notes')?.value || '';
  const { edit, past, ...next } = s, undo = replaceWorkout(was, { ...next, exercises: next.exercises.filter((e) => e.sets.some((x) => x.completed)).map(({ warm, ...e }) => e) }), kept = undo && saveOk();
  if (!kept) { undo?.(); toast(undo ? 'Not saved: storage is full' : 'That workout is no longer in your history', { type: 'danger' }); if (undo) return; }
  closeOverlay(); cue('select');
  if (kept) toast('Workout updated', { action: { label: 'Undo', fn: () => { undo(); window.refreshCurrentPage?.(); } } });
}
// Noon on that day, moved on a second at a time if another workout already has
// it, since the lists are matched by date.
function _noonOf(day) {
  const taken = new Set(state.workoutLog.map((l) => l?.date)); let at = there(new Date(`${day}T12:00:00`).getTime());
  while (taken.has(new Date(at).toISOString())) at += 1000;
  return new Date(at).toISOString();
}

export async function startActiveWorkout(workoutId, workoutLabel, exercises, workoutType, programContext = null) {
  if (!exercises?.length) {
    toast('There are no exercises in this session', { type: 'danger' });
    return;
  }
  // One is still running behind the page. With nothing done in it there is
  // nothing to lose; otherwise they are asked, and No goes back to it.
  if (sessionState) {
    const s = sessionState, n = s.exercises.reduce((a, e) => a + _doneSets(e), 0);
    if ((n || s.edit) && !await sure(`Drop the workout you have open? ${s.workoutLabel}, ${s.edit ? 'your changes to it' : n === 1 ? '1 set' : `${n} sets`} not saved yet.`, 'Drop it')) { window.openWorkout(); return; }
    if (sessionState === s) closeOverlay({ quiet: true });
    if (sessionState) return;
  }

  startTime = Date.now(); _pausedAt = _lastMs = null; _restHeld = false;
  document.querySelector('.session-summary-toast')?.remove();   // the last workout's card

  sessionState = {
    workoutId,
    workoutLabel,
    ...(programContext || {}),
    ...(easyNow() && workoutType !== 'mobility' ? { easy: true } : {}),
    workoutType: workoutType || 'strength',
    date: new Date().toISOString(),
    exercises: exercises.map(asCardio).map(ex => {
      const exData = EXERCISES[ex.id] || {};
      return {
        exId:   ex.id,
        exName: ex.name || exData.name || ex.id,
        targetSets: parseInt(ex.sets) || 3,
        targetReps: ex.reps || '8–10',
        ...(howOf(ex.id, ex.how) ? { how: ex.how } : {}),
        ...(typeof ex.say === 'string' && ex.say ? { say: cleanText(ex.say, 140) } : {}),   // from whoever wrote the plan
        ...(plannedRest(ex) ? { rest: `${plannedRest(ex)}s` } : {}),
        timed:      isTimed(ex.id, exData),
        unilateral: isUnilateral(ex.id, exData),
        groupId:    Number.isFinite(ex.pair) ? `pair_${ex.pair}` : null,   // superset group (shared id links adjacent exercises)
        // What a structured program prescribed (Project 500). Kept beside the
        // sets so the logged session holds both the plan and what was done.
        prescribed: _cleanPrescribed(ex.prescribed),
        sets: [],
      };
    }),
    notes: '',
  };
  _planWarmups();

  renderOverlay();
  document.getElementById('active-session-overlay')?.classList.add('is-new');
  startTimer();
  _saveDraft();
  cue('start');
  acquireWakeLock();   // keep the screen on for the whole session
}

// Lighter sets before the first heavy lift for each muscle: worked out here
// from the weight the logger is about to suggest, and logged as warm-ups, so
// they never count toward volume, records or recovery.
function _warmFor(ex) {
  const d = EXERCISES[ex.exId];
  if (state.settings?.autoWarmup === false || sessionState.workoutType === 'mobility' || d?.type !== 'compound' || ex.timed || helpedMove(ex.exId) || namedBand(ex.exId)) return [];
  const w = ex.prescribed?.weight || _suggest(ex).weight;
  const m = todayMods().minutes || cleanMinutes(state.profile?.minutes);
  return warmupSets(w, { impl: implementOf(ex.exId, d), kg: weightUnitLabel() === 'kg', short: !!m && m <= 30, load: _warmLoad(implementOf(ex.exId, d)) });
}
// Only what there is: their plates on a bar, their own dumbbells.
function _warmLoad(impl) {
  if (impl === 'barbell') return _own() ? (x, bar) => _load(x, bar).total : null;
  const l = impl === 'dumbbell' ? weightsHere('dumbbells') : impl === 'kettlebell' ? weightsHere('kettlebells') : null;
  return l ? (x) => l.findLast((v) => v <= x * 1.15) || 0 : null;
}
// Asked once in a workout, of someone who does not train in a full gym and has not said.
const _fewSizes = (ex, impl, s, last) => s.isColdStart && !last && /^(dumbbell|kettlebell)$/.test(impl) && !weightsAt(`${impl}s`) && !elsewhere() && !ownedToday().includes('machine') && sessionState.exercises.find((e) => implementOf(e.exId, EXERCISES[e.exId]) === impl) === ex;
function _planWarmups() {
  const warm = new Set();
  for (const ex of sessionState.exercises) {
    const groups = EXERCISES[ex.exId]?.groups || [];
    ex.warm = warm.has(groups[0]) ? [] : _warmFor(ex);
    // A bench press has the triceps and shoulders ready too.
    if (EXERCISES[ex.exId]?.type === 'compound') groups.forEach((g) => warm.add(g));
  }
}
// What a set shows as its weight: on an assisted machine, the help.
const _kgOf = (ex, x) => (helpedMove(ex.exId) ? x.help : x.weight) || 0;
const _band = (ex) => (ex.timed ? 0 : namedBand(ex.exId));
const _bandField = (id, n, label, more = '') => `<select class="set-input set-band" id="${id}" data-def="${n || ''}" aria-label="${label}"${more}><option value="">–</option>${BANDS.slice(1).map((b, i) => `<option value="${i + 1}"${i + 1 === n ? ' selected' : ''}>${b}</option>`).join('')}</select>`;
const _suggest = (ex, ctx = sessionState) => {
  if (_band(ex)) return suggestBand(ex.exId, ex.targetReps, state.sessions, schemeNow(), !!ctx?.programDeload);
  if (!ex.timed && helpedMove(ex.exId)) return suggestHelp(ex.exId, ex.targetReps, state.sessions, schemeNow(), !!ctx?.programDeload);
  if (ex.timed && loadedHold(ex.exId)) return suggestCarry(ex.exId, ex.targetReps, state.sessions, programProfile(state.profile || {}, state.bodyLog || []), schemeNow(), !!ctx?.programDeload);
  const base = _suggestPlain(ex, ctx); if (ex.timed || !carriesOwnWeight(ex.exId) || ex.loaded === false) return base;
  return suggestAdded(ex.exId, ex.targetReps, state.sessions, schemeNow(), !!ctx?.programDeload) || (ex.loaded ? { ...base, weight: null, added: true, isBodyweight: false } : base);
};
const _suggestPlain = (ex, ctx) => programSuggestion(ex.exId, ex.targetReps, state.sessions,
  programProfile(state.profile || {}, state.bodyLog || []),
  ctx?.programProgression ? { ...ctx, targetSets: ex.targetSets } : null,
  schemeNow());
// The weight the first set will open with, for a list that has not been started:
// the same sums as the logger's own, so a page never says another number.
// ctx: a program's { programProgression, programDeload }.
export function opensAt(e, ctx = null) {
  const d = EXERCISES[e.id]; const timed = !!d && isTimed(e.id, d); if (!d || (timed && !loadedHold(e.id))) return null;
  const ex = { exId: e.id, timed, targetReps: e.reps || '8–10', targetSets: parseInt(e.sets) || 3, how: howOf(e.id, e.how) };
  const had = (state.sessions || []).map((x) => x?.exercises?.find?.((y) => y?.exId === e.id)?.sets?.filter((y) => y?.completed && !y.warmup && !y.drop) || []).find((l) => l.length) || [];
  if (_band(ex)) { const s = _suggest(ex, ctx), way = _band(ex), b = had.map((x) => x.band).filter(Boolean); return { w: s.weight || 0, top: s.weight || 0, reps: s.reps, band: true, cold: !!s.isColdStart, up: b.length > 0 && b.every((x) => (s.weight - x) * way > 0) }; }
  const last = Math.max(0, ...had.map((x) => x.weight || 0)), s = _suggest(ex, ctx), top = s.isBodyweight ? 0 : Number(_loadable(ex, s.weight, last)) || 0, w = _stepped(ex) && top ? _setAt(ex, top, 0) : top;
  return { w, top, reps: s.reps, added: !!s.added, ...(s.help ? { help: true } : {}), ...(s.hold ? { hold: true } : {}), body: !!s.isBodyweight, cold: !!s.isColdStart || !!s.conv, up: !s.conv && last > 0 && top > last + 0.01 };
}
// Sets that differ (SET_HOW): what set i weighs, on plates they have.
const _stepped = (ex) => !ex.prescribed && (ex.how === 'up' || ex.how === 'top');
const _setAt = (ex, heavy, i, last = null) => { const w = setLoad(ex.how, { heavy, i, n: ex.targetSets, impl: implementOf(ex.exId, EXERCISES[ex.exId]), last }); return w > 0 && w !== heavy && w !== last ? _loadable(ex, w) : w; };

function _cleanPrescribed(x) {
  if (!x || typeof x !== 'object') return null;
  const w = Number(x.weight);
  return { sets: Number.isFinite(Number(x.sets)) ? Number(x.sets) : null, reps: String(x.reps ?? '').replace(/[<>"]/g, '').slice(0, 30),
           weight: Number.isFinite(w) && w > 0 && w < 1500 ? w : null, rir: String(x.rir ?? '').replace(/[<>"]/g, '').slice(0, 10),
           note: String(x.note ?? '').replace(/[<>"]/g, '').slice(0, 200), sub: !!x.sub };
}

// ── IN-PROGRESS DRAFT ──
// The session lived only in memory, so a reload, a crash, or a phone browser
// discarding the backgrounded tab between sets threw away the whole workout.
// Keep a draft beside the main state (not in it — an unfinished session must
// not reach backups, history or PRs) and pick it back up on boot.
const DRAFT_KEY = 'fitness_forge_active_session';
const DRAFT_MAX_AGE = 12 * 3600 * 1000;

// One tap asks for it several times over: it is written once, before anything
// else can happen. How far down the list is comes from the scrolling itself;
// asking the page for it here made it lay everything out again on every set.
let _draftDue = false, _ovY = 0;
function _draftSoon() { if (_draftDue) return; _draftDue = true; queueMicrotask(() => { if (_draftDue) _saveDraft(); }); }
function _saveDraft() {
  _draftDue = false; if (!sessionState) return;
  const notes = document.getElementById('session-notes')?.value;
  if (notes != null) sessionState.notes = notes;
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, startTime, pausedAt: _pausedAt, lastMs: _lastMs, restHeld: _restHeld, session: sessionState, aside: !!_aside, y: _aside ? _aside.y : _ovY,
    rest: _rest && { endAt: _rest.endAt, total: _rest.total, pausedLeft: _rest.pausedLeft, at: sessionState.exercises.indexOf(_rest.ex) } })); } catch { /* storage full/blocked — the save banner covers it */ }
}
window.saveSessionDraft = _draftSoon;
const _leaving = () => { const ov = document.getElementById('active-session-overlay'); if (ov && !_aside) _ovY = Math.round(ov.scrollTop); _saveDraft(); };
addEventListener('pagehide', _leaving);
document.addEventListener('visibilitychange', () => { if (document.hidden) _leaving(); });
function _clearDraft() {
  _draftDue = false;
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* nothing to clear */ }
}

/** Reopen an unfinished session saved before a reload. Returns true if one was resumed. */
export function resumeActiveWorkout() {
  if (sessionState) return false;
  let d = null;
  try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch { d = null; }
  const s = d?.session;
  // A paused one counts from the pause, one with its time put right from when it began.
  const from = Math.max(Number(d?.startTime), Number(d?.pausedAt) || 0, Math.min(Date.now(), Date.parse(s?.date) || 0)), fresh = Number.isFinite(d?.startTime) && Date.now() - from < DRAFT_MAX_AGE;
  // Ids go into inline handlers: only ones this app could have written.
  const exercises = Array.isArray(s?.exercises)
    ? s.exercises.filter(e => typeof e?.exId === 'string' && /^[A-Za-z0-9_]{1,80}$/.test(e.exId) && EXERCISES[e.exId])
        .map(e => ({ ...e, targetSets: parseInt(e.targetSets) || 3, sets: Array.isArray(e.sets) ? e.sets : [],
                     warm: Array.isArray(e.warm) ? e.warm.filter((x) => Number.isFinite(x?.w) && Number.isFinite(x?.r)).slice(0, 5) : [],
                     exName: String(e.exName || EXERCISES[e.exId].name).replace(/[<>"]/g, '') }))
    : [];
  if (!fresh || !exercises.length) { _clearDraft(); return false; }
  sessionState = { ...s, exercises,
    workoutLabel: String(s.workoutLabel || 'Workout').replace(/[<>"]/g, ''),
    past: null, edit: state.sessions.some((x) => x.date === s.edit) ? s.edit : undefined,
    notes: typeof s.notes === 'string' ? s.notes : '' };
  sessionState.past = _cleanPast(s.past);
  cleanMates(sessionState);
  startTime = d.startTime; _restHeld = d.restHeld === true;
  _pausedAt = Number.isFinite(d.pausedAt) && d.pausedAt >= startTime && d.pausedAt <= Date.now() ? d.pausedAt : null;
  _lastMs = Number.isFinite(d.lastMs) && d.lastMs >= 0 ? d.lastMs : null;
  renderOverlay();
  const notesEl = document.getElementById('session-notes');
  if (notesEl) notesEl.value = sessionState.notes;
  updateVolumeDisplay();
  startTimer();
  const ov = document.getElementById('active-session-overlay'); if (ov && Number.isFinite(d.y)) { ov.scrollTop = d.y; _ovY = d.y; }
  // A rest still running carries on from the clock.
  const r = d.rest, left = r ? (Number.isFinite(r.pausedLeft) ? r.pausedLeft : r.endAt - Date.now()) : 0, of = sessionState.exercises[r?.at];
  if (of && left > 1000 && left <= 900000) {
    startRestTimer(left / 1000, of);
    if (_rest) { _rest.total = Math.max(left, Math.min(900000, Number(r.total) || left)); if (Number.isFinite(r.pausedLeft)) window.toggleRestPause(); }
  }
  if (d.aside) { window.leaveWorkout(false); return true; }
  acquireWakeLock();
  toast(sessionState.edit ? 'You were changing this workout' : 'Resumed your unfinished session');
  return true;
}

function startTimer() {
  clearInterval(timerInterval);
  const tick = () => {
    const el = document.querySelector('#session-timer span'), box = el?.parentElement;
    _paintBar(); box?.classList.toggle('is-day', !!sessionState?.past);
    // An earlier day has no clock to run, so its place says which day this is.
    if (el && sessionState?.past) { el.textContent = new Date(`${sessionState.past.day}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }); return; }
    if (!startTime) return;
    const t = formatDuration(elapsed()), now = document.getElementById('clk-now'); tickText(now, t);
    if (!el) return;
    const on = _pausedAt != null; if (box.classList.contains('is-paused') !== on) box.classList.toggle('is-paused', on);
    const say = on ? `Paused ${t}` : t; tickText(el, say);
  };
  tick();
  timerInterval = setInterval(tick, 1000);
}

// ── THE CLOCK ──
// It can be stopped for a while, and put right when it was left running.
function _pause(on) {
  if (!sessionState || on === (_pausedAt != null)) return;
  if (on) { _pausedAt = Date.now(); _restHeld = !!_rest && _rest.pausedLeft == null; if (_restHeld) window.toggleRestPause(); }
  else { startTime += Date.now() - _pausedAt; _pausedAt = null; if (_restHeld && _rest?.pausedLeft != null) window.toggleRestPause(); _restHeld = false; }
  startTimer(); _draftSoon();
}
const _setDone = () => { _pause(false); _lastMs = elapsed(); };   // a set done means they are back
const _minsOf = (ms) => Math.max(1, Math.round(ms / 60000));
window.sessionClock = () => {
  if (!sessionState) return;
  if (sessionState.past) { const el = document.getElementById('sx-past'); el?.scrollIntoView({ block: 'center' }); el?.querySelector('input[type="number"]')?.focus({ preventScroll: true }); return; }
  const on = _pausedAt != null, idle = _lastMs != null && elapsed() - _lastMs >= 5 * 60000;
  sheet({ id: 'sx-clock', title: 'Workout time', body: `<p class="clk-now"><b id="clk-now">${formatDuration(elapsed())}</b><span>${on ? 'Paused' : 'Running'}</span></p>
  <div class="clk-set"><label>Minutes so far<input class="input" id="clk-min" type="number" inputmode="numeric" min="1" max="600" value="${_minsOf(elapsed())}"></label><button class="btn btn-secondary" onclick="sessionClockSet(document.getElementById('clk-min').value)">Change</button></div>
  ${idle ? `<button class="set-link" onclick="sessionClockSet(${_minsOf(_lastMs)})">Only up to my last set, ${_minsOf(_lastMs)} min</button>` : ''}`,
  foot: `<button class="btn btn-fire btn-lg w100" onclick="sessionPause(${!on})">${on ? 'Carry on' : 'Pause'}</button>` });
};
window.sessionPause = (on) => { window.closeSheet('sx-clock'); _pause(on); cue('select'); if (on) toast('Paused. It carries on when you say so, or tick a set.'); };
window.sessionClockSet = (min) => {
  const n = Math.round(Number(min)); if (!sessionState) return;
  if (!(n >= 1 && n <= 600)) { cue('error'); toast('Between 1 and 600 minutes', { type: 'danger' }); return; }
  const was = { startTime, _lastMs }, s = sessionState, off = (_pausedAt ?? Date.now()) - n * 60000 - startTime;
  startTime += off; _lastMs = null; startTimer(); _saveDraft(); window.closeSheet('sx-clock'); cue('select');
  toast(`Set to ${n} min`, { action: { label: 'Undo', fn: () => { if (sessionState !== s) return; startTime -= off; _lastMs = was._lastMs; startTimer(); _saveDraft(); } } });
};

function formatDuration(ms) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}:${pad(m % 60)}:${pad(s % 60)}`;
  return `${pad(m)}:${pad(s % 60)}`;
}

function pad(n) { return String(n).padStart(2, '0'); }

// ── RENDER ──

function renderOverlay() {
  const mainArea = document.getElementById('main-area');
  if (!mainArea) return;

  // Hide existing pages
  mainArea.querySelectorAll('.page').forEach(p => p.style.display = 'none');

  const overlay = document.createElement('div');
  overlay.id = 'active-session-overlay';
  overlay.className = 'active-session-overlay';
  overlay.innerHTML = buildOverlayHTML();
  mainArea.appendChild(overlay);
  document.getElementById('session-notes').value = sessionState.notes || '';   // before anything saves the draft from it
  _bindBlocks();
  _ovY = 0; overlay.addEventListener('scroll', () => { _ovY = Math.round(overlay.scrollTop); }, { passive: true });
  _startSwipe(overlay); _bindSteps(overlay);
  _ask = []; _askMore = false; _cur = null; _tap = null;
  document.body.classList.add('session-active', 'session-on');  // focus mode: hide nav chrome
  window.syncLayers?.();
  window.scrollTo(0, 0);   // started from low on a page — open at the header
  updateVolumeDisplay();
}

function buildOverlayHTML() {
  const s = sessionState;
  return `
<div class="session-bar">
  <div class="session-bar-row">
    <button type="button" class="session-aside" onclick="leaveWorkout()" aria-label="Look around the app, the workout keeps running">${icon('chevron-right')}</button>
    <div class="session-bar-main">
      <h1 class="session-title">${s.workoutLabel}</h1>
      <div class="session-meta">
        <button type="button" id="session-timer" class="session-clock" title="Pause or change the time" onclick="sessionClock()"><span>00:00</span>${icon('pause')}</button>
        <span><b id="session-sets-done">0</b>/<span id="session-sets-total">0</span> sets</span>
        <span id="session-volume" hidden>${formatWeight(0)}</span>
      </div>
    </div>
    <button type="button" class="btn btn-secondary btn-sm session-finish" id="session-finish"></button>
  </div>
  <div class="session-prog" aria-hidden="true"><i id="session-prog"></i></div>
</div>

${!(state.sessions || []).length && !state.settings?.firstTip && s.workoutType !== 'mobility' ? `<div class="card sx-first" id="sx-first"><h2>Your first workout</h2><ul><li>Do a set, then tap ✓. The rest timer starts by itself.</li><li>It then asks how many <b>reps you had left</b>. Two or three is right, and the next weight follows your answer.</li><li>Tap a picture to see how it is done.</li></ul><button class="btn btn-secondary" onclick="firstTipDone()">Got it</button></div>` : ''}
${s.healthRead || s.past || s.workoutType === 'mobility' || s.exercises.some((e) => _doneSets(e)) ? '' : healthStartHTML()}
<div id="session-exercises">
  ${s.exercises.map((ex, exIdx) => renderExerciseBlock(ex, exIdx)).join('')}
</div>

<button class="btn btn-ghost w100" style="margin-top:8px" onclick="addExerciseToSession()">+ Add Exercise</button>
${s.edit || s.workoutType === 'mobility' ? '' : `<p class="pal-ask" id="pal-ask">${mateLink()}</p>`}

<div class="session-notes-wrap">
  <label class="label">Session notes (optional)</label>
  <textarea id="session-notes" oninput="saveSessionDraft()" placeholder="How did it feel? Any PRs, pain points, notes..."
    style="width:100%;margin-top:8px;padding:10px;background:var(--bg-2);border:1px solid var(--border);color:var(--text);font-family:var(--ff-body);font-size:0.875rem;border-radius:4px;resize:vertical;min-height:60px;box-sizing:border-box"></textarea>
</div>

${/^p500-/.test(s.workoutId || '') ? '' : `<div class="sx-past" id="sx-past">${_pastHTML()}</div>`}

<div class="session-end">
  <button class="btn btn-fire btn-lg" onclick="finishActiveWorkout()">${s.edit ? 'Save changes' : '✓ Finish &amp; save'}</button>
  ${s.edit ? '<button class="btn btn-secondary btn-lg" onclick="discardActiveWorkout()">Leave it as it was</button>' : '<button class="btn btn-danger btn-lg" data-hold="discardActiveWorkout" data-hold-ask="Discard this session and its sets?" data-hold-yes="Discard">Hold to discard</button>'}
</div>
`;
}

// ── LOOKING AROUND ──
// The workout keeps running while the rest of the app is used: its page is put
// away as it stands, and a bar with the clock, or the rest, brings it back.
let _aside = null;   // { y, unit } while it is put away
window.inWorkout = (id) => !!sessionState?.exercises.some((e) => e.exId === id);
window.workoutIds = () => (sessionState?.exercises || []).map((e) => e.exId);
// From the page of an exercise in the workout, to another that does the same job.
window.swapInWorkout = (from, to) => {
  const l = sessionState?.exercises || [], i = l.findIndex((e) => e.exId === from && _owes(e)), at = i >= 0 ? i : l.findIndex((e) => e.exId === from);
  if (at < 0 || !EXERCISES[to]) return; if (window.inWorkout(to)) { toast('It is already in your workout'); return; }
  _swapTo(at, to); if (_aside) { _paintBar(); _saveDraft(); }
};
// What is still to do, for a station that is free.
window.workoutLeft = () => (sessionState?.exercises || []).filter(_owes).map((e) => e.exId);
// Standing at it now: swapped in if it is another, opened, and next.
window.doHere = (from, to = from) => {
  const l = sessionState?.exercises; if (!l || (from !== to && window.inWorkout(to))) return;
  if (from !== to) window.swapInWorkout(from, to);
  window.openWorkout();
  const i = l.findIndex((e) => e.exId === to && _owes(e)); if (i < 0) return;
  _setCur(l[i]); _showNext(true); setTimeout(() => document.querySelector(`#next-set-${i} .btn-log-set`)?.focus({ preventScroll: true }), 60);
};
window.leaveWorkout = (move = true) => {
  const ov = document.getElementById('active-session-overlay');
  if (!sessionState || _aside || !ov) return;
  const notes = document.getElementById('session-notes'); if (notes) sessionState.notes = notes.value;
  document.activeElement?.blur?.();
  _aside = { y: Math.round(ov.scrollTop), unit: weightUnitLabel() };
  if (move && !reducedMotion()) { ov.classList.remove('is-new'); ov.classList.add('is-aside-going'); setTimeout(() => { ov.classList.remove('is-aside-going'); ov.hidden = !!_aside; }, 200); } else ov.hidden = true;
  ov.inert = true;
  document.body.classList.remove('session-active');
  document.getElementById('main-area')?.querySelectorAll('.page').forEach((p) => { p.style.display = ''; });
  releaseWakeLock();
  _paintBar(); _restSpace(); _saveDraft(); window.syncLayers?.();
  window.refreshCurrentPage?.();
  if (move) document.getElementById('sx-mini')?.focus({ preventScroll: true });
};
window.openWorkout = () => {
  if (!sessionState || !_aside) return;
  const was = _aside; _aside = null;
  document.getElementById('sx-mini')?.remove(); document.documentElement.style.removeProperty('--mini-h');
  document.querySelectorAll('.modal-overlay').forEach((m) => leave(m)); document.body.style.overflow = '';
  let ov = document.getElementById('active-session-overlay');
  // The page around it was built again, or weights are now shown in the other unit.
  if (!ov || was.unit !== weightUnitLabel()) { ov?.remove(); editingSet = null; renderOverlay(); ov = document.getElementById('active-session-overlay'); if (!ov) { _aside = was; return; } document.getElementById('session-notes').value = sessionState.notes || ''; }
  ov.hidden = false; ov.inert = false; ov.classList.remove('is-aside-going'); ov.classList.add('is-new');
  document.getElementById('main-area').querySelectorAll('.page').forEach((p) => { p.style.display = 'none'; });
  document.body.classList.add('session-active');
  ov.scrollTop = was.y;
  startTimer(); updateVolumeDisplay(); _restSpace(); acquireWakeLock(); window.syncLayers?.();
  const h = ov.querySelector('.session-title'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
};
function _paintBar() {
  let el = document.getElementById('sx-mini');
  if (!sessionState || !_aside || !document.getElementById('main-area')) { if (el) { el.remove(); document.documentElement.style.removeProperty('--mini-h'); } return; }
  if (!el) {
    el = document.createElement('button'); el.type = 'button'; el.id = 'sx-mini'; el.className = 'sx-mini'; el.onclick = () => window.openWorkout();
    el.innerHTML = `<span class="sx-mini-main"><b></b><small></small></span><span class="sx-mini-t"></span>${icon('chevron-right')}<i></i>`;
    document.body.appendChild(el); document.documentElement.style.setProperty('--mini-h', '64px');
  }
  let n = 0, all = 0; for (const ex of sessionState.exercises) { const d = _doneSets(ex); n += d; all += Math.max(ex.targetSets, d); }
  const resting = !!_rest, over = !_rest && !!document.querySelector('.rest-timer-bar.is-done');
  const set = (q, t) => { const x = el.querySelector(q); tickText(x, t); };
  set('b', sessionState.workoutLabel || 'Workout');
  set('small', resting ? `${_rest.pausedLeft == null ? 'Rest' : 'Rest paused'}${_restNext() ? `, then ${_restNext()}` : ''}` : _pausedAt != null ? 'Paused' : over ? 'Rest done' : `${n} of ${all} sets`);
  set('.sx-mini-t', resting ? _restTxt(Math.max(0, Math.ceil(_restMs() / 1000))) : sessionState.past ? '' : formatDuration(elapsed()));
  el.classList.toggle('is-paused', _pausedAt != null);
  el.classList.toggle('is-rest', resting); el.classList.toggle('is-over', over);
  el.querySelector('i').style.transform = `scaleX(${resting ? Math.min(1, _restMs() / _rest.total) : all ? n / all : 0})`;
  const say = `Back to your workout, ${sessionState.workoutLabel}`; if (el.getAttribute('aria-label') !== say) el.setAttribute('aria-label', say);
}
// From an exercise's own page, while a workout is put away.
window.addToWorkout = (id) => {
  if (!sessionState || !EXERCISES[id]) return;
  if (sessionState.exercises.some((e) => e.exId === id)) { toast('It is already in your workout'); return; }
  const s = sessionState; _addEx(id); _paintBar(); cue('select');
  toast(`${EXERCISES[id].name} added to your workout`, { action: { label: 'Undo', fn: () => { const i = sessionState === s ? s.exercises.findIndex((e) => e.exId === id && !e.sets.length) : -1; if (i >= 0) { _rebuild(() => { s.exercises.splice(i, 1); }); _paintBar(); } } } });
};

// ── AN EARLIER DAY ──
// A workout written down afterwards: which day, and how long it took. The rest
// timer stays off and the clock's own time is not used.
function _cleanPast(p) {
  if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(p.day) || !Number.isFinite(Date.parse(p.day)) || p.day > localDateStr()) return null;
  const min = Math.round(Number(p.min));
  return { day: p.day, min: min >= 1 && min <= 600 ? min : null };
}
function _pastHTML() {
  const p = sessionState.past, y = new Date(nowAt()); y.setDate(y.getDate() - 1);
  if (!p) return `<button class="set-link" onclick="sessionPast('${localDateStr(y)}')">Did this on another day?</button>`;
  return `<div class="sx-past-row"><label>Day<input type="date" class="input" value="${p.day}" max="${localDateStr()}" onchange="sessionPast(this.value)"></label><label>Minutes<input type="number" class="input" inputmode="numeric" min="1" max="600" placeholder="about ${estMinutes(sessionState.exercises.map((e) => ({ id: e.exId, sets: e.targetSets })))}" value="${p.min || ''}" onchange="sessionPast(null, this.value)"></label></div>
  <p class="dim fs13">${sessionState.edit ? 'The day it was done, and how long it took.' : p.day === localDateStr() ? `Done earlier today. Rest timers are off. <button class="set-link" onclick="sessionPast('')">I am doing it now</button>` : `Saved under ${new Date(`${p.day}T12:00:00`).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}. Rest timers are off. <button class="set-link" onclick="sessionPast('')">It is today’s</button>`}</p>`;
}
// Enter goes from the weight to the reps, and logs from there.
window.toReps = (i) => { const r = document.getElementById(`ri-${i}`); if (r) { r.focus(); r.select?.(); } else window.logSet(i); };
window.healthRead = () => { if (!sessionState) return; sessionState.healthRead = true; _saveDraft(); document.getElementById('hc-start')?.remove(); document.querySelector('#session-exercises button')?.focus({ preventScroll: true }); };
window.firstTipDone = () => { state.settings.firstTip = true; save(); document.getElementById('sx-first')?.remove(); };
window.sessionPast = (day, min) => {
  if (!sessionState) return;
  _pause(false); const now = sessionState.past;
  sessionState.past = _cleanPast({ day: day ?? now?.day, min: min ?? now?.min });
  if (sessionState.past) stopRestTimer();
  startTimer();   // the header shows the day at once
  const el = document.getElementById('sx-past'); if (el) { const at = [...el.querySelectorAll('input')].indexOf(document.activeElement); el.innerHTML = _pastHTML(); if (at >= 0) el.querySelectorAll('input')[at]?.focus(); }
  _saveDraft();
};

function renderExerciseBlock(ex, exIdx) {
  const suggestion = _suggest(ex);
  const band = _band(ex), pr = band ? null : state.prs[ex.exId];
  const cardio = _cardio(ex), isBodyweight = suggestion.isBodyweight, help = !ex.timed && !!helpedMove(ex.exId), own = !ex.timed && !help && carriesOwnWeight(ex.exId);   // own: pull-ups, dips, push-ups; help: the machine that takes weight off
  const exData = EXERCISES[ex.exId];

  // What this lift did last time, set by set: the number to match or beat.
  const prevSets = (() => {
    const before = sessionState.edit ? Date.parse(sessionState.edit) : sessionState.past ? Date.parse(`${sessionState.past.day}T00:00:00`) : Infinity;
    for (const x of (state.sessions || [])) {
      if (Date.parse(x.date) >= before) continue;
      const done = x.exercises?.find(e => e.exId === ex.exId)?.sets?.filter(e => e.completed && !e.warmup && !e.drop) || [];
      if (done.length) return done;
    }
    return [];
  })();
  const prevCell = (k) => {
    const p = prevSets[k];
    if (!p) return '–';
    if (p.timed) return cardio ? cardioSay(p, false) : `${p.weight > 0 ? `${own ? '+' : ''}${formatWeight(p.weight, false)} × ` : ''}${Number(p.seconds) || 0}s`;
    if (p.band) return `${BANDS[p.band]} × ${p.reps}`;
    if (help) return p.help > 0 ? `${formatWeight(p.help, false)} × ${p.reps}` : `${p.reps}`;
    return !(p.weight > 0) ? `${p.reps}` : `${own ? '+' : ''}${formatWeight(p.weight, false)} × ${p.reps}`;
  };
  // Working sets are numbered; warm-ups are not.
  let wk = 0;

  // Build existing sets
  const existingSets = ex.sets.map((set, setIdx) => renderSetRow(exIdx, setIdx, set, isBodyweight, set.warmup || set.drop ? null : ++wk, set.warmup || set.drop ? '' : prevCell(wk - 1))).join('');

  // The next set starts from the one just done: a weight you changed for set 1
  // used to snap back to the suggestion for set 2.
  const lastSet = [...ex.sets].reverse().find((x) => x.completed && !x.warmup && !x.drop);
  // A drop set starts about a fifth lighter than the set before it, whichever
  // kind that was, and takes as many reps as it takes.
  const dropping = !!ex.dropNext && !!lastSet, before = dropping ? [...ex.sets].reverse().find((x) => x.completed && !x.warmup) : null;
  // A first-time weight is a guess; the set just done says how good a one.
  const fixed = !dropping && lastSet && (suggestion.isColdStart || suggestion.conv) && !isBodyweight && !own && !help && !band && !ex.timed && !ex.prescribed && !_stepped(ex) ? correctStart(ex.exId, lastSet, ex.targetReps) : null;
  const heavy = _loadable(ex, suggestion.weight, Math.max(0, ...prevSets.map((x) => x.weight || 0))), stepped = _stepped(ex) && !isBodyweight, sure = _doneSets(ex);
  // Every set still to do, from the one being done.
  const steps = []; if (stepped) for (let i = sure, l = lastSet?.weight; i < Math.max(ex.targetSets, sure + 1); i++) { l = _setAt(ex, heavy, i, l); steps.push(l); }
  const nextW = toDisplayWeight(stepped && !dropping ? steps[0] : dropping ? _loadable(ex, before.weight * 0.8) : fixed ? _loadable(ex, fixed.weight) : lastSet ? _kgOf(ex, lastSet) : ex.prescribed?.weight || heavy) || '';
  const nextB = band ? lastSet?.band || suggestion.weight || 0 : 0;
  // A hold starts from the last one, then the plan's seconds, then half a minute.
  const holdFor = lastSet?.seconds || (suggestion.hold && !ex.prescribed && suggestion.reps) || prevSets[_doneSets(ex)]?.seconds || prevSets.at(-1)?.seconds || (/\d+\s*s/.test(`${ex.prescribed?.reps || ex.targetReps}`) ? parseInt(ex.prescribed?.reps || ex.targetReps) : 0) || 30;
  const nextR = cardio ? minField(secsOf(ex.targetReps) || 600) : ex.timed ? holdFor : dropping ? before.reps : lastSet?.reps || (/^\d+$/.test(ex.prescribed?.reps || '') ? Number(ex.prescribed.reps) : 0) || suggestion.reps || '';

  const doneSets = _doneSets(ex);
  const upcoming = Math.max(0, ex.targetSets - doneSets - 1);
  const target = ex.prescribed
    ? `${ex.prescribed.sets ? `${ex.prescribed.sets} × ` : ''}${ex.prescribed.reps || ex.targetReps}${ex.prescribed.weight ? ` at ${formatWeight(ex.prescribed.weight)}` : ''}${ex.prescribed.rir ? `, ${ex.prescribed.rir} reps in reserve` : ''}${ex.prescribed.sub ? ' (substitute)' : ''}${ex.prescribed.note ? `. ${ex.prescribed.note}` : ''}`
    : '';
  const held = ex.timed ? Math.max(0, ...prevSets.map((x) => x.seconds || 0)) : 0;
  const advice = cardio ? '' : band ? (suggestion.isColdStart ? (lastSet ? '' : band > 0 ? 'Pick a band that leaves you two or three reps short of your limit.' : 'Pick a band that gets you through the reps. A lighter one helps less.') : suggestion.quiet ? '' : `${bandSay(suggestion.weight).replace(/^./, (c) => c.toUpperCase())} × ${suggestion.reps}. ${suggestion.rationale}`) : suggestion.hold && !ex.prescribed ? (suggestion.isColdStart ? (lastSet || !suggestion.weight ? '' : `Start around ${formatWeight(suggestion.weight)}`) : suggestion.quiet ? '' : `${formatWeight(suggestion.weight)} for ${suggestion.reps} seconds. ${suggestion.rationale}`) : ex.timed ? (held ? `Last time ${held} seconds. Try ${held + 5}.` : '') : ex.prescribed?.weight ? '' : suggestion.isColdStart
    ? (help ? (lastSet ? '' : 'The number is the help the machine gives. Set enough to do the reps, with one or two left.') : isBodyweight || own ? '' : lastSet ? fixed?.say || '' : suggestion.weight ? `Start around ${formatWeight(suggestion.weight)}${suggestion.own ? `. ${suggestion.rationale}` : ''}` : `Pick a weight you could lift about three more times than asked.`)
    : help ? (suggestion.quiet ? '' : `${helpSay(suggestion.weight)} × ${suggestion.reps}. ${suggestion.rationale}`.replace(/^n/, 'N')) : suggestion.quiet || (suggestion.added && !suggestion.rationale) ? '' : suggestion.added && !suggestion.weight ? 'Write down only the weight you add.' : `${isBodyweight ? `${suggestion.reps} reps` : `${suggestion.added ? '+' : ''}${formatWeight(suggestion.weight)} × ${suggestion.reps}`}. ${suggestion.rationale}`;

  const howSaid = _howSay(ex, doneSets, steps);   // says the weight too, so a first guess is not said twice
  // With no weight to add, the way on is the next move (engine/ladders.js).
  const rung = _rung(ex, lastSet, suggestion);

  // Form cues
  const cuesHTML = exData?.cues?.length ? `
    <details class="ex-cues">
      <summary>Form cues</summary>
      <ul>${exData.cues.map(c => `<li>${c}</li>`).join('')}</ul>
    </details>` : '';

  // Superset context: is this block grouped with the one above/below?
  const groupedAbove = exIdx > 0 && ex.groupId && sessionState.exercises[exIdx-1]?.groupId === ex.groupId;
  const groupedBelow = ex.groupId && sessionState.exercises[exIdx+1]?.groupId === ex.groupId;
  const inSuperset = !!(groupedAbove || groupedBelow);

  const unit = weightUnitLabel(), impl = implementOf(ex.exId, exData);
  const pal = cardio || sessionState.edit || sessionState.workoutType === 'mobility' ? '' : mateHTML(ex, exIdx, isBodyweight);   // whoever trains along
  const pill = (f, word, less, more) => `<div class="set-step" role="group"><button type="button" data-step="-1" data-f="${f}" aria-label="${less}">−</button><span aria-hidden="true">${word}</span><button type="button" data-step="1" data-f="${f}" aria-label="${more}">+</button></div>`;
  return `
<section class="session-ex-block${_curEx() === ex ? ' is-on' : ''}${inSuperset ? ' in-superset' : ''}${cardio ? ` is-cardio${cardio.far ? '' : ' is-bw'}` : isBodyweight ? ' is-bw' : ''}" id="ex-block-${exIdx}" data-group="${ex.groupId || ''}" aria-label="${ex.exName}">
  ${inSuperset && !groupedAbove ? `<div class="superset-label">${_turn(ex) > 2 ? wordHTML('circuit', 'Circuit') : wordHTML('superset', 'Superset')}</div>` : ''}
  <header class="sx-head">
    <h2 class="sx-h"><button class="sx-open" onclick="openExDetail('${ex.exId}')" title="How to do it">
      ${exThumbHTML({ id: ex.exId, ...(EXERCISES[ex.exId] || {}) })}
      <span class="ex-row-main"><span class="ex-row-name">${ex.exName}</span>
        <span class="ex-row-sub">${exFacts(ex.exId)}</span>${ex.unilateral || pr ? `<span class="ex-row-sub">${[ex.unilateral ? 'Per side' : '', pr ? `Best ${formatWeight(pr.weight, false)} × ${pr.reps}` : ''].filter(Boolean).join(' · ')}</span>` : ''}</span>
    </button></h2>
    <button class="sx-more" aria-label="More for ${ex.exName}" aria-haspopup="dialog" onclick="toggleExMenu(${exIdx})">${icon('ellipsis')}</button>
  </header>
  ${ex.say ? `<p class="sx-note sx-say">${_plain(ex.say)}</p>` : ''}
  <div id="sx-own-${exIdx}">${_noteHTML(ex, exIdx)}</div>
  ${target ? `<p class="sx-note"><b>Prescribed</b> ${target}</p>` : ''}
  ${rung ? `<p class="sx-note sx-rung">${rung.say} <button class="set-link" onclick="swapInWorkout('${ex.exId}','${rung.to}')">Do ${EXERCISES[rung.to].name}${doneSets ? ' for the rest' : ' instead'}</button></p>` : advice && !(howSaid && suggestion.isColdStart && !suggestion.own) ? `<p class="sx-note">${advice}${_fewSizes(ex, impl, suggestion, lastSet) ? ` <button class="set-link" onclick="weightsOpen('${impl}s')">Only have some sizes?</button>` : ''}</p>` : ''}
  ${howSaid}
  ${cuesHTML}

  <div class="set-rows-header set-grid" aria-hidden="true">
    <span>${cardio ? '' : 'Set'}</span><span>Previous</span>${cardio ? `<span>Minutes</span>${cardio.far ? `<span>${_rows(cardio) ? 'Metres' : distUnitLabel() === 'km' ? 'Km' : 'Miles'}</span>` : ''}<span></span>` : isBodyweight ? '' : `<span>${own ? '+ ' : ''}${band ? 'Band' : `${weightUnitLabel()}${help ? ' help' : ''}`}</span>`}${cardio ? '' : `<span>${ex.timed ? 'Seconds' : ex.unilateral ? 'Reps/side' : 'Reps'}</span><span></span>`}
  </div>

  <div id="set-rows-${exIdx}">
    ${existingSets}
  </div>
  ${!doneSets && ex.warm?.length ? `<div class="set-warms">${ex.warm.map((w, k) => `<div class="set-grid set-warm"><span>W</span><span class="set-prevcell">Warm-up</span><span>${formatWeight(w.w, false)}</span><span>${w.r}</span><button class="btn-warm" aria-label="Warm-up done: ${formatWeight(w.w)}, ${w.r} reps" onclick="warmDone(${exIdx},${k})">✓</button></div>`).join('')}<button class="set-link" onclick="warmSkip(${exIdx})">Skip warm-ups</button></div>` : ''}

  ${cardio && doneSets < ex.targetSets ? _cardioRow(ex, exIdx, cardio, doneSets, nextR, prevSets.length ? prevCell(doneSets) : '–') : doneSets < ex.targetSets || dropping ? `
  <div class="set-input-row${dropping ? ' is-drop' : ''}" id="next-set-${exIdx}">
    ${dropping ? '<p class="drop-say">Drop set: lighter, straight away, as many as you can</p>' : ''}
    <div class="set-grid">
      ${dropping ? '<span class="set-num set-d" aria-label="Drop set">D</span>' : `<button class="warmup-toggle" id="wu-${exIdx}" data-n="${doneSets + 1}" aria-pressed="false" title="Mark as a warm-up (left out of volume and records)" aria-label="Set ${doneSets + 1} of ${ex.exName}, mark as warm-up" onclick="toggleWarmup(${exIdx})">${doneSets + 1}</button>`}
      ${dropping ? `<button class="set-link" onclick="dropSet(${exIdx}, false)">Cancel</button>` : `<span class="set-prevcell">${prevSets.length ? '<span class="sr-only">Last time </span>' : ''}${prevCell(doneSets)}</span>`}
      ${band ? _bandField(`wi-${exIdx}`, nextB, `Band, set ${doneSets + 1}, ${ex.exName}`) : isBodyweight ? '' : `<input type="text" autocomplete="off" class="set-input" id="wi-${exIdx}" placeholder="${toDisplayWeight(suggestion.weight) || ''}" min="0" step="${weightInputStep()}" value="${nextW}" aria-label="${help ? 'Help' : 'Weight'} in ${weightUnitLabel()}, set ${doneSets + 1}, ${ex.exName}" inputmode="decimal" enterkeyhint="next" onkeydown="if(event.key==='Enter')toReps(${exIdx})">`}
      <input type="text" autocomplete="off" class="set-input" id="ri-${exIdx}" placeholder="${ex.timed ? '30' : (suggestion.reps || ex.targetReps.split('–')[0] || 8)}" min="1" step="1" value="${nextR}" aria-label="${ex.timed ? 'Seconds' : 'Reps'}, set ${doneSets + 1}, ${ex.exName}" inputmode="numeric" onkeydown="if(event.key==='Enter')logSet(${exIdx})">
      <button class="btn-log-set" aria-label="Log set ${doneSets + 1}, ${ex.exName}" onclick="logSet(${exIdx})">✓</button>
    </div>
    <div class="set-extra">
      <div class="set-steps">
        ${isBodyweight ? '' : pill('w', band ? 'band' : help ? 'help' : unit, band ? 'Lighter band' : help ? 'Less help' : 'Less weight', band ? 'Stronger band' : help ? 'More help' : 'More weight')}
        ${pill('r', ex.timed ? 'sec' : 'reps', ex.timed ? '5 seconds less' : 'One rep fewer', ex.timed ? '5 seconds more' : 'One rep more')}
        ${ex.timed ? `<button class="sx-tool sx-time" id="tmr-${exIdx}" aria-label="Hold timer" onclick="toggleSetTimer(${exIdx})">⏱<span class="t-go">Time it</span><span class="t-on">Stop</span></button>` : ''}
        ${isBodyweight || own || help || /dumbbell|kettlebell|cable|band/.test(impl) ? '' : `<button class="sx-tool" title="Plate calculator" aria-label="Plate calculator" onclick="openPlateCalc(document.getElementById('wi-${exIdx}')?.value)">${icon('calculator')}</button>`}
      </div>
      ${impl === 'barbell' && !isBodyweight ? `<p class="set-side" id="sd-${exIdx}">${_sideSay(nextW)}</p>` : ''}
    </div>
  </div>
  ${pal}
  ${cardio ? '' : upcoming && doneSets < ex.targetSets ? `<span class="sr-only">Then ${upcoming} more set${upcoming === 1 ? '' : 's'}</span>` : ''}${Array.from({ length: doneSets < ex.targetSets ? upcoming + (dropping ? 1 : 0) : 0 }, (_, k) => `<div class="set-grid set-next" aria-hidden="true"><span>${doneSets + (dropping ? 1 : 2) + k}</span><span class="set-prevcell">${prevCell(doneSets + (dropping ? 0 : 1) + k)}</span>${isBodyweight ? '' : `<span${band ? ' class="is-band"' : ''}>${(band ? BANDS[nextB] : stepped ? toDisplayWeight(steps[k + (dropping ? 0 : 1)]) : dropping ? toDisplayWeight(lastSet.weight) : nextW) || '–'}</span>`}<span>${ex.how === 'max' && k === upcoming + (dropping ? 1 : 0) - 1 ? 'Max' : `${nextR || ex.targetReps}${ex.timed ? 's' : ''}`}</span><i></i></div>`).join('')}` : pal}
  ${!_rest && !_askMore && _asking()?.ex === ex ? _askHTML() : ''}
  <div class="sx-adds">${cardio && ex.targetSets < 2 && !doneSets ? '' : `<button class="sx-add" onclick="removeSet(${exIdx})" aria-label="${cardio ? 'One time fewer' : 'Remove set'}, ${ex.exName}"><span aria-hidden="true">−</span> ${cardio ? 'Once less' : 'Remove set'}</button>`}<button class="sx-add" onclick="addSetRow(${exIdx})" aria-label="${cardio ? 'Once more' : 'Add set'}, ${ex.exName}">${icon('plus')} ${cardio ? 'Once more' : 'Add set'}</button>${lastSet && !dropping && !isBodyweight && !ex.timed && !help && !band ? `<button class="sx-add" onclick="dropSet(${exIdx})">Drop set</button>` : ''}</div>
</section>
`;
}

// The row to do for cardio: minutes, a clock that fills them in, how far.
function _cardioRow(ex, i, c, done, min, prev) {
  return `<div class="set-input-row" id="next-set-${i}"><div class="set-grid"><span class="set-num" aria-hidden="true">${done + 1}</span><span class="set-prevcell">${prev === '–' ? '' : '<span class="sr-only">Last time </span>'}${prev}</span>
      <input type="text" autocomplete="off" class="set-input" id="ri-${i}" value="${min}" inputmode="decimal" aria-label="Minutes, ${ex.exName}" onkeydown="if(event.key==='Enter')logSet(${i})">
      ${c.far ? `<input type="text" autocomplete="off" class="set-input" id="di-${i}" placeholder="–" inputmode="decimal" aria-label="Distance in ${_farIs(c)}, if you like, ${ex.exName}" onkeydown="if(event.key==='Enter')logSet(${i})">` : ''}
      <button class="btn-log-set" aria-label="Log ${ex.exName}" onclick="logSet(${i})">✓</button></div>
    <div class="set-extra"><div class="set-steps"><div class="set-step" role="group"><button type="button" data-step="-1" data-f="r" aria-label="One minute less">−</button><span aria-hidden="true">min</span><button type="button" data-step="1" data-f="r" aria-label="One minute more">+</button></div>
      <button class="sx-tool sx-time" id="tmr-${i}" onclick="toggleSetTimer(${i})">⏱<span class="t-go">Start clock</span><span class="t-on">Stop clock</span></button></div></div></div>`;
}

function renderSetRow(exIdx, setIdx, set, isBodyweight, num, prev) {
  const c = set.timed ? cardioOf(sessionState.exercises[exIdx]?.exId) : null;
  const n = num ?? (set.drop ? 'D' : 'W'), band = !set.timed && (!!set.band || (!(set.weight > 0) && !!_band(sessionState.exercises[exIdx])));
  const val = c ? minSay(set.seconds || 0) : set.timed ? `${set.seconds ?? '–'}s` : `${set.reps || '–'}`;
  // Inline edit mode for this row?
  if (editingSet && editingSet.exIdx === exIdx && editingSet.setIdx === setIdx) {
    return `
<div class="set-row-edit" id="set-row-${exIdx}-${setIdx}">
  <div class="set-grid">
    <span class="set-num">${n}</span>
    <button class="set-link" onclick="cancelEditSet(${exIdx})">Cancel</button>
    ${band ? _bandField(`edit-w-${exIdx}-${setIdx}`, set.band, 'Band') : isBodyweight ? '' : `<input type="text" autocomplete="off" class="set-input" id="edit-w-${exIdx}-${setIdx}" value="${toDisplayWeight(_kgOf(sessionState.exercises[exIdx], set)) || ''}" min="0" step="${weightInputStep()}" inputmode="decimal" aria-label="${helpedMove(sessionState.exercises[exIdx].exId) ? 'Help' : 'Weight'}">`}
    <input type="text" autocomplete="off" class="set-input" id="edit-r-${exIdx}-${setIdx}" value="${c ? minField(set.seconds || 0) : set.timed ? (set.seconds ?? '') : (set.reps ?? '')}" min="1" step="1" inputmode="${c ? 'decimal' : 'numeric'}" aria-label="${c ? 'Minutes' : set.timed ? 'Seconds' : 'Reps'}">${c?.far ? `<input type="text" autocomplete="off" class="set-input" id="edit-d-${exIdx}-${setIdx}" value="${set.dist > 0 ? _farOf(c, set.dist) : ''}" placeholder="–" inputmode="decimal" aria-label="Distance in ${_farIs(c)}">` : ''}
    <button class="btn-log-set" title="Save" aria-label="Save set" onclick="saveEditSet(${exIdx},${setIdx})">✓</button>
  </div>
  ${set.timed || set.warmup || set.drop ? '' : `<div class="rir-selector" role="group" aria-label="Reps you had left"><span class="rir-cap" aria-hidden="true">Reps you had left</span>${_rirBtns(set.rir ?? null, 'editRIR(this)')}</div>`}
  <input class="set-note-in" id="edit-n-${exIdx}-${setIdx}" value="${_plain(set.note)}" maxlength="120" placeholder="Note on this set" aria-label="Note on this set" onkeydown="if(event.key==='Enter')saveEditSet(${exIdx},${setIdx})">
  <button class="set-bin" onclick="deleteSet(${exIdx},${setIdx})">${icon('trash-2')} Delete this set</button>
</div>`;
  }
  // Tap a row to edit or delete it; swiping left deletes it directly.
  return `
<div class="set-swipe" data-ex="${exIdx}" data-set="${setIdx}">
<button class="set-row set-grid${set.completed ? ' set-row-done' : ''}${set.warmup ? ' set-row-warmup' : ''}${set.drop ? ' set-row-drop' : ''}" id="set-row-${exIdx}-${setIdx}" onclick="startEditSet(${exIdx},${setIdx})" aria-label="${c ? cardioSay(set) : num ? `Set ${num}` : set.drop ? 'Drop set' : 'Warm-up'}${c ? '' : `: ${isBodyweight ? '' : `${band || set.band ? bandSay(set.band) : Number.isFinite(set.help) ? helpSay(set.help) : formatWeight(set.weight || 0)}, `}${val}${set.timed ? '' : ' reps'}`}. Edit or delete">
  <span class="set-num">${n}</span>
  <span class="set-prevcell">${prev || ''}</span>
  ${isBodyweight ? '' : `<span class="set-val${set.band ? ' is-band' : ''}">${set.band ? BANDS[set.band] : _kgOf(sessionState.exercises[exIdx], set) ? formatWeight(_kgOf(sessionState.exercises[exIdx], set), false) : '–'}</span>`}
  <span class="set-val">${val}${set.rir != null ? `<small>${set.rir === 5 ? '5+' : set.rir} left</small>` : ''}</span>${c?.far ? `<span class="set-val">${set.dist > 0 ? _farOf(c, set.dist) : '–'}</span>` : ''}
  <span class="set-check">✓</span>
  ${set.note ? `<span class="set-note">${_plain(set.note)}</span>` : ''}
</button>
</div>
`;
}

// ── WARM-UPS ──
window.warmDone = (exIdx, k) => {
  const ex = sessionState?.exercises[exIdx], w = ex?.warm?.[k];
  if (!w) return;
  ex.warm.splice(k, 1);
  _setDone();
  ex.sets.push({ setNum: ex.sets.length + 1, weight: w.w, reps: w.r, seconds: null, timed: false, perSide: !!ex.unilateral, warmup: true, rir: null, completed: true, timestamp: Date.now() });
  cue('warmup'); if (_over) stopRestTimer();
  refreshExerciseBlock(exIdx); _showNext(false);
};
window.warmSkip = (exIdx) => { const ex = sessionState?.exercises[exIdx]; if (ex) { ex.warm = []; refreshExerciseBlock(exIdx); _saveDraft(); } };

// ── YOUR NOTE, AND NEVER AGAIN ──
const _plain = (x) => String(x ?? '').replace(/[<>"&]/g, '');
function _noteHTML(ex, exIdx) {
  const t = state.exNotes?.[ex.exId];
  return t ? `<button class="sx-own" onclick="noteEdit(${exIdx})" aria-label="Your note: ${_plain(t)}. Edit">${_plain(t)}</button>` : '';
}
window.noteEdit = (exIdx) => {
  const ex = sessionState?.exercises[exIdx], el = document.getElementById(`sx-own-${exIdx}`);
  if (!ex || !el) return;
  el.innerHTML = `<textarea class="ex-note" rows="2" maxlength="300" aria-label="Your note for ${ex.exName}" placeholder="Seat height, grip, what to watch for">${_plain(state.exNotes?.[ex.exId])}</textarea>`;
  const ta = el.firstElementChild;
  ta.focus();
  ta.addEventListener('blur', () => { setExNote(ex.exId, ta.value); if (el.isConnected) el.innerHTML = _noteHTML(ex, exIdx); }, { once: true });
};
// Say where, and it offers another in its place; what is done stays done.
window.thisHurts = (exIdx) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  window.hurtOpen(ex.exId, () => {
    if (!sessionState || !hurtOf(ex.exId)) return;
    const more = sessionState.exercises.filter((e) => e !== ex && hurtOf(e.exId) && _doneSets(e) < e.targetSets).length;
    window.swapExercise(sessionState.exercises.indexOf(ex));
    if (more) toast(`${more} more in this workout ${more === 1 ? 'leans' : 'lean'} on it too`, { ms: 6000 });
  });
};
window.neverAgain = (exIdx) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  const id = ex.exId, name = ex.exName, was = state.exPrefs[id] || null;
  setExPref(id, 'never');
  window.swapExercise(exIdx);
  toast(`${name} won’t be suggested again`, { action: { label: 'Undo', fn: () => setExPref(id, was) } });
};

// Weight on a bodyweight move, for this workout and, once logged, from then on.
window.addedLoad = (exIdx, on) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  ex.loaded = !!on; cue('select'); refreshExerciseBlock(exIdx, { fresh: true }); _saveDraft();
  if (on) document.getElementById(`wi-${exIdx}`)?.focus();
};
// How long to rest after this one: its own time, the plan's, or the usual.
// The rest after an exercise: their own for it, the program's, one they chose for
// all, what the plan says for it, or 90 seconds.
const _usualRest = (e, ctx = sessionState) => ctx?.programRestSeconds ?? (ownRest() || plannedRest(e) || 90);
export const restAfter = (e, ctx = null) => state.exRest?.[e.id] ?? _usualRest(e, ctx);
setRestRule((id) => state.exRest?.[id] || ownRest());
const _restFor = (ex) => state.exRest?.[ex.exId] ?? _usualRest(ex);
export const restSay = (s) => _restSay(s);
const _restSay = (s) => (s < 120 && s % 60 ? `${s} sec` : s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60} min`);
window.restPick = (exIdx) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  const now = state.exRest?.[ex.exId] || 0, usual = _usualRest(ex), chip = (v, l) => `<button class="seg-btn${v === now ? ' active' : ''}" aria-pressed="${v === now}" onclick="restSet(${exIdx}, ${v})">${l}</button>`;
  sheet({ id: 'rest-pick', title: `Rest after ${ex.exName}`, body: `<div class="snd-chips" role="group" aria-label="Rest">${chip(0, `As usual, ${_restSay(usual)}`)}${[30, 45, 60, 90, 120, 150, 180, 240, 300].concat(now && ![30, 45, 60, 90, 120, 150, 180, 240, 300].includes(now) ? [now] : []).sort((a, b) => a - b).map((s) => chip(s, _restSay(s))).join('')}</div><p class="dim fs14" style="margin-top:14px">Remembered for this exercise, in every workout.</p>` });
};
window.restSet = (exIdx, sec) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  setExRest(ex.exId, sec); window.closeSheet('rest-pick'); cue('select'); refreshExerciseBlock(exIdx); toast(sec ? `${_restSay(sec)} after ${ex.exName}` : 'Back to your usual rest');
};
// Everything else about one exercise. It used to open inside the list and push
// the sets a third of a screen down.
window.toggleExMenu = (exIdx) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  const isBodyweight = _suggest(ex).isBodyweight, own = !ex.timed && !helpedMove(ex.exId) && carriesOwnWeight(ex.exId), groupedAbove = exIdx > 0 && ex.groupId && sessionState.exercises[exIdx - 1]?.groupId === ex.groupId;
  const el = sheet({ id: 'ex-menu', title: ex.exName, body: `<div class="sx-menu" id="sx-menu-${exIdx}">
    <button onclick="openExDetail('${ex.exId}')">${icon('circle-play')} How to do it</button>
    ${_owes(ex) && _kitOf(ex.exId) ? `<button onclick="takenOpen(${exIdx})">${icon('lock')} It is taken</button>` : ''}
    <button onclick="swapExercise(${exIdx})">${icon('repeat-2')} Swap exercise</button>
    ${exIdx > 0 ? `<button onclick="toggleSuperset(${exIdx})">${icon('link-2')} ${groupedAbove ? `Remove from the ${turnWord(_turn(ex)).toLowerCase()}` : `${_turn(sessionState.exercises[exIdx - 1]) > 1 ? 'Add to the ones above' : 'Superset with the one above'}`}</button>` : ''}
    ${!ex.timed ? `<button onclick="logRemainingSets(${exIdx})">${icon('list-checks')} Log all remaining sets</button>` : ''}
    ${own ? `<button onclick="addedLoad(${exIdx}, ${isBodyweight})">${icon('dumbbell')} ${isBodyweight ? 'Add weight (belt, vest, plate)' : 'Only my bodyweight'}</button>` : ''}
    ${{ dumbbell: 1, kettlebell: 1 }[implementOf(ex.exId, EXERCISES[ex.exId])] ? `<button onclick="closeSheet('ex-menu');weightsOpen('${implementOf(ex.exId, EXERCISES[ex.exId])}s')">${icon('dumbbell')} The ${implementOf(ex.exId, EXERCISES[ex.exId])}s you have</button>` : ''}
    ${bandMove(ex.exId) && !ex.timed ? `<button onclick="closeSheet('ex-menu');bandsOpen()">${icon('dumbbell')} The bands you have</button>` : ''}
    ${!ex.prescribed && _owes(ex) && howsFor(ex.exId).length ? `<button onclick="howPick(${exIdx})">${icon('trending-up')} ${SET_HOW[howOf(ex.exId, ex.how)] || 'All sets the same'}</button>` : ''}
    <button onclick="restPick(${exIdx})">${icon('timer')} Rest: ${_restSay(_restFor(ex))}${state.exRest?.[ex.exId] ? '' : ' (usual)'}</button>
    <button onclick="noteEdit(${exIdx})">${icon('scroll-text')} ${state.exNotes?.[ex.exId] ? 'Edit your note' : 'Add a note'}</button>
    ${sessionState.edit || sessionState.workoutType === 'mobility' ? '' : `<button onclick="mateOpen()">${icon('handshake')} ${sessionState.mate ? 'Who is training with you' : 'Training with someone'}</button>`}
    <button onclick="thisHurts(${exIdx})">${icon('bandage')} This hurts</button>
    <button onclick="neverAgain(${exIdx})">${icon('repeat-2')} Swap and never suggest it</button>
    <button class="is-danger" onclick="removeExerciseFromSession(${exIdx})">${icon('trash-2')} Remove exercise</button>
  </div>` });
  // Closed first, so what the button opens is on top and keeps the focus.
  el.querySelector('.sx-menu').addEventListener('click', (e) => { if (e.target.closest('button')) window.closeSheet('ex-menu'); }, true);
};

// ── SETS THAT DIFFER ──
function _howSay(ex, done, steps) {
  if (!howOf(ex.exId, ex.how) || ex.prescribed || done >= ex.targetSets) return '';
  const w = (x) => formatWeight(x), last = steps.at(-1);
  const say = ex.how === 'max' ? (done === ex.targetSets - 1 ? 'Last set: as many as you can do well.' : '') : ex.how === 'up' ? (steps.length > 1 && last > steps[0] ? `Heavier each set, up to ${w(last)}.` : done && steps.length === 1 ? 'The heaviest set.' : '') : !done ? `The heaviest set first${steps.length > 1 && last < steps[0] ? `, then ${w(last)}` : ''}.` : '';
  return say ? `<p class="sx-note sx-how">${say}</p>` : '';
}
window.howPick = (exIdx) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  const row = (v, l) => `<button aria-pressed="${(ex.how || '') === v}" onclick="howSet(${exIdx},'${v}')"><span class="how-tick" aria-hidden="true">${(ex.how || '') === v ? '✓' : ''}</span> ${l}</button>`;
  sheet({ id: 'how-pick', title: 'How the sets go', body: `<div class="sx-menu">${row('', 'All sets the same')}${howsFor(ex.exId).map((v) => row(v, SET_HOW[v])).join('')}</div><p class="dim fs13" style="margin-top:12px">${planBehind(sessionState) ? 'For this workout. At the end you can keep it for next time.' : 'For this workout.'}</p>` });
};
window.howSet = (exIdx, v) => {
  const ex = sessionState?.exercises[exIdx]; window.closeSheet('how-pick'); if (!ex) return;
  _rebuild(() => { _pending.delete(ex); if (howOf(ex.exId, v)) ex.how = v; else delete ex.how; ex.howOwn = true; }); _saveDraft(); cue('select');
};

// ── GLOBAL HANDLERS ──

// ── IT IS TAKEN ──
// Someone is on it. Do it later, or the same job on something else: never on
// the same equipment, which is what is taken.
const _kitOf = (id) => { const l = equipOf(id).map((e) => e.label).filter((x) => x !== 'No equipment'); return l.filter((x) => x !== 'Bench').join(' + ') || l.join(); };
function _elsewhere(ex) {
  const kit = _kitOf(ex.exId), used = new Set(sessionState.exercises.map((e) => e.exId));
  return altsFor(ex.exId, { owned: ownedToday(), level: state.profile?.level || 'intermediate', used }, 14).filter((a) => _kitOf(a.id) !== kit && a.how !== 'cardio').slice(0, 4);
}
// The one it would wait for: the next still to do, with its superset.
function _after(ex) {
  const l = sessionState.exercises, g = ex.groupId, next = [...l.slice(l.indexOf(ex) + 1), ...l.slice(0, l.indexOf(ex))].find((e) => _owes(e) && !(g && e.groupId === g));
  return next || null;
}
window.takenOpen = (exIdx) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  const next = _after(ex), l = _elsewhere(ex), how = { same: 'Same movement', close: 'Close to it', muscle: 'Same muscle' };
  sheet({ id: 'ex-taken', title: `${ex.exName} is taken`, body: `
    ${next ? `<button class="btn btn-fire btn-lg w100" onclick="takenLater(${exIdx})">Do it later</button><p class="dim fs13 tk-next">Next is ${next.exName}. ${ex.exName} comes after it.</p>` : ''}
    ${l.length ? `<h3 class="brief-h">Or on something else</h3><div class="ex-list">${l.map((a) => { const e = EXERCISES[a.id], last = lastOf(a.id); return `<div class="pick-row"><button class="pl-ex-open" onclick="openExDetail('${a.id}','${ex.exId}')">${exThumbHTML({ id: a.id, ...e })}<span class="ex-row-main"><span class="ex-row-name">${e.name}</span><span class="ex-row-sub">${how[a.how]} · ${equipText(a.id)}</span>${last ? `<span class="ex-row-sub">Last ${setsShort(a.id, last.sets)}</span>` : ''}</span></button><button class="btn btn-secondary ex-use" aria-label="Swap in ${attr(e.name)}" onclick="takenSwap(${exIdx},'${a.id}')">Swap</button></div>`; }).join('')}</div>` : ''}
    <button class="set-link" onclick="takenFree()">Show me what each station can do</button>` });
};
window.takenSwap = (exIdx, id) => { window.closeSheet('ex-taken'); _swapTo(exIdx, id); const i = sessionState.exercises.findIndex((e) => e.exId === id); if (i >= 0) { _setCur(sessionState.exercises[i]); _showNext(true); } };
window.takenFree = () => { window.closeSheet('ex-taken'); window.leaveWorkout(false); window.navigate('stations'); };
window.takenLater = (exIdx) => {
  const s = sessionState, ex = s?.exercises[exIdx], next = ex && _after(ex); if (!next) return;
  window.closeSheet('ex-taken');
  const was = s.exercises.slice(), part = (e) => (e.groupId ? s.exercises.filter((x) => x.groupId === e.groupId) : [e]), mine = part(ex), theirs = part(next);
  if (_setTimer && mine.includes(_setTimer.ex)) _stopSetTimer();
  _rebuild(() => { const l = was.filter((e) => !mine.includes(e)); l.splice(l.indexOf(theirs.at(-1)) + 1, 0, ...mine); s.exercises.splice(0, l.length, ...l); });
  _setCur(next); _showNext(true); _saveDraft(); cue('select');
  toast(`${ex.exName} after ${theirs.at(-1).exName}`, { action: { label: 'Undo', fn: () => { if (sessionState !== s || was.length !== s.exercises.length || was.some((e) => !s.exercises.includes(e))) return; _rebuild(() => s.exercises.splice(0, was.length, ...was)); _setCur(ex); _showNext(true); _saveDraft(); } } });
};

// One set fewer: a set still to do goes first, then the last one done. Taking
// away the only one takes the exercise. All of it can be taken back.
window.removeSet = (exIdx) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  const done = _doneSets(ex), last = ex.sets.map((s, i) => [s, i]).filter(([s]) => s.completed && !s.warmup).at(-1);
  if (ex.targetSets <= 1 && !ex.sets.length) return window.removeExerciseFromSession(exIdx);
  if (ex.targetSets <= done && last) return window.deleteSet(exIdx, last[1]);
  if (ex.targetSets <= 1) return last ? window.deleteSet(exIdx, last[1]) : window.removeExerciseFromSession(exIdx);
  const own = ex.grown; ex.targetSets -= 1; if (own) ex.grown -= 1; cue('select');
  refreshExerciseBlock(exIdx); _saveDraft();
  toast(`${ex.exName}: ${ex.targetSets} set${ex.targetSets === 1 ? '' : 's'}`, { action: { label: 'Undo', fn: () => { const i = sessionState?.exercises.indexOf(ex) ?? -1; if (i < 0) return; ex.targetSets += 1; if (own) ex.grown = own; refreshExerciseBlock(i); _saveDraft(); } } });
};
window.addSetRow = (exIdx) => {
  if (!sessionState) return;
  const ex = sessionState.exercises[exIdx]; sessionState.grown = true; ex.targetSets += 1; ex.grown = (Number(ex.grown) || 0) + 1;   // may be kept in the plan afterwards
  refreshExerciseBlock(exIdx);
};

// A drop set follows the one just done with no rest, so the rest timer stops.
window.dropSet = (exIdx, on = true) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  ex.dropNext = on;
  if (on) { stopRestTimer(); cue('select'); }
  refreshExerciseBlock(exIdx, { fresh: true });
  if (on && matchMedia('(pointer: fine)').matches) document.getElementById(`wi-${exIdx}`)?.select();
  _saveDraft();
};
const _doneSets = (ex) => ex.sets.filter((s) => s.completed && !s.warmup && !s.drop).length;

window.editRIR = (btn) => { const was = btn.classList.contains('active'); btn.parentElement.querySelectorAll('.rir-btn').forEach((b) => { const on = b === btn && !was; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }); cue('select'); };

// ── ONE EXERCISE AT A TIME ──
// The one being done has the buttons under its row; the others are only listed.
let _cur = null;
const _owes = (ex) => _doneSets(ex) < ex.targetSets;
// In a superset the one furthest behind; then this one, those below it, and any skipped above.
const _owed = (from) => {
  const l = sessionState?.exercises || [], g = l[from]?.groupId, round = g ? l.filter((e) => e.groupId === g && _owes(e)) : [];
  if (round.length) return round.reduce((a, e) => (_doneSets(e) < _doneSets(a) ? e : a));
  return [...l.slice(from), ...l.slice(0, from)].find(_owes) || null;
};
const _curEx = () => { const l = sessionState?.exercises || []; if (!_cur || !l.includes(_cur)) _cur = l.find(_owes) || l[0] || null; return _cur; };
// `keep` stays where it is on the screen while others open and close around it.
function _setCur(ex, keep = null) {
  if (!ex || _cur === ex) return;
  const ov = document.getElementById('active-session-overlay'), y = keep?.getBoundingClientRect().top;
  _cur = ex;
  document.querySelectorAll('.session-ex-block').forEach((b) => b.classList.toggle('is-on', b._ex === ex));
  if (keep?.isConnected && ov) ov.scrollTop += keep.getBoundingClientRect().top - y;
}
// The next set, brought into the space between the header and the rest bar,
// and left alone when it is there already.
function _showNext(moved) {
  const ov = document.getElementById('active-session-overlay'); if (!ov || _aside || !sessionState) return;
  const i = sessionState.exercises.indexOf(_curEx()), block = document.getElementById(`ex-block-${i}`), done = !sessionState.exercises.some(_owes);
  const pal = block?.querySelector('.pal'), wait = mateOwes(_curEx()), row = wait && !_owes(_curEx()) ? pal : done ? ov.querySelector('.session-end') : document.getElementById(`next-set-${i}`); if (!row) return;
  const top = ov.querySelector('.session-bar').getBoundingClientRect().bottom + 12, floor = innerHeight - Math.max(16, document.getElementById('rest-timer-bar')?.offsetHeight || 0) - 12;
  const first = done ? row : moved ? block : block.querySelector('.set-warms') || row, a = first.getBoundingClientRect().top, z = row.getBoundingClientRect().bottom;
  if (a >= top - 12 && z <= floor + 12) return;
  const d = Math.max((done ? a : block.getBoundingClientRect().top) - top, z - floor);
  ov.scrollBy({ top: d, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

// ── LESS AND MORE ──
// The steps are weights that exist: the next dumbbell, the next plates they own.
const _sideWords = (side) => { const n = {}; side.forEach((p) => { n[p] = (n[p] || 0) + 1; }); return Object.keys(n).map(Number).sort((a, b) => b - a).map((p) => (n[p] > 1 ? `${n[p]} × ${p}` : `${p}`)).join(' + '); };
function _sideSay(v) {
  const w = parseFloat(String(v ?? '').replace(',', '.')), unit = _unit(), bar = BARS[unit].includes(_pcBar) ? _pcBar : BARS[unit][0];
  if (!(w >= bar) || w > 1500) return '';
  const { total, side } = _load(w, bar); if (Math.abs(total - w) > 0.01) return '';
  return side.length ? `Each side: ${_sideWords(side)}` : 'Just the bar';
}
function _paintSide(i) { const el = document.getElementById(`sd-${i}`); if (el) el.textContent = _sideSay(document.getElementById(`wi-${i}`)?.value); }
function _nextWeight(ex, v, dir) {
  const impl = implementOf(ex.exId, EXERCISES[ex.exId]), bar = BARS[_unit()][0]; let to = nextOnRack(v, impl, dir);
  if (impl === 'barbell' && !v) to = dir > 0 ? bar : 0;
  else if (impl === 'barbell' && _own() && v >= bar) { to = v; for (let t = v + dir * 0.5; t >= bar && t <= v + 120; t += dir * 0.5) { const x = _load(t, bar).total; if (dir > 0 ? x > v : x < v) { to = x; break; } } }
  return Math.max(0, to);
}
setMateHooks({ session: () => sessionState, draft: () => _saveDraft(), read: (el) => _readWeight(el), count: (el, timed) => _readCount(el, timed), flag: (el, why) => _flagInput(el, why), step: _nextWeight, kind: (ex) => (_band(ex) ? 'b' : !ex.timed && helpedMove(ex.exId) ? 'h' : ''), side: (ex, v) => (implementOf(ex.exId, EXERCISES[ex.exId]) === 'barbell' ? _sideSay(v) : null), done: (ex) => _doneSets(ex),
  draw: (i) => { if (i != null) return refreshExerciseBlock(i); _rebuild(); const p = document.getElementById('pal-ask'); if (p) p.innerHTML = mateLink(); if (sessionState.mate) _showNext(true); },
  after: (i) => { const ex = sessionState?.exercises[i]; if (ex && !_owes(ex) && !mateOwes(ex) && _curEx() === ex) _goOn(i); } });
function _step(btn) {
  const block = btn.closest('.session-ex-block'), ex = block?._ex; if (!ex) return;
  const i = sessionState.exercises.indexOf(ex), dir = Number(btn.dataset.step), el = document.getElementById(`${btn.dataset.f}i-${i}`); if (!el) return;
  const v = parseFloat(el.value.replace(',', '.')) || 0;
  if (btn.dataset.f === 'r' && _cardio(ex)) { if (_setTimer?.ex === ex) window.toggleSetTimer(i); const s = _readMin(el.value); el.value = Math.min(240, Math.max(1, dir > 0 ? Math.floor(s / 60) + 1 : Math.ceil(s / 60) - 1)); }
  else if (btn.dataset.f === 'r') { const by = ex.timed ? 5 : 1; if (_setTimer?.ex === ex) window.toggleSetTimer(i); el.value = Math.min(ex.timed ? 3600 : MAX_REPS, Math.max(by, ex.timed ? (dir > 0 ? Math.floor(v / 5) + 1 : Math.ceil(v / 5) - 1) * 5 : v + dir)); }
  else if (el.tagName === 'SELECT') el.value = v ? nextBand(v, dir) : 3;
  else { el.value = _nextWeight(ex, v, dir) || ''; _paintSide(i); }
  cue('tick'); _paintNextUp();
}
// Held down it keeps going; the lift at the end is then not one more.
function _bindSteps(ov) {
  let h = null, ran = false;
  const stop = () => { clearTimeout(h); clearInterval(h); h = null; };
  ov.addEventListener('pointerdown', (e) => { const b = e.target.closest?.('[data-step]'); if (!b || e.button > 0) return; stop(); ran = false; h = setTimeout(() => { ran = true; _step(b); h = setInterval(() => (b.isConnected ? _step(b) : stop()), 110); }, 450); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave', 'scroll']) ov.addEventListener(t, stop, { passive: true });
  ov.addEventListener('contextmenu', (e) => { if (e.target.closest?.('[data-step]')) e.preventDefault(); });
  ov.addEventListener('click', (e) => { const b = e.target.closest?.('[data-step]'); if (!b) return; if (!ran || !e.detail) _step(b); ran = false; });
  ov.addEventListener('input', (e) => { const m = /^wi-(\d+)$/.exec(e.target.id || ''); if (m) _paintSide(m[1]); if (/^[wr]i-/.test(e.target.id || '')) _paintNextUp(); });
  // A second tap in the same place, straight after a set, is the same tap: by
  // then something else is under the thumb.
  ov.addEventListener('click', (e) => {
    const again = _tap && e.detail && e.timeStamp - _tap.t < 350 && Math.hypot(e.clientX - _tap.x, e.clientY - _tap.y) < 40;
    if (again) { e.stopPropagation(); e.preventDefault(); return; }
    const b = e.target.closest?.('.btn-log-set, .btn-warm'); _tap = b && e.detail ? { t: e.timeStamp, x: e.clientX, y: e.clientY } : null;
    const at = e.target.closest?.('.set-input-row, .set-warms, .sx-adds'), block = at?.closest('.session-ex-block'); if (block?._ex && _owes(block._ex)) _setCur(block._ex, at);
  }, true);
  ov.addEventListener('focusin', (e) => { const at = e.target.closest?.('.set-input-row'), ex = at?.closest('.session-ex-block')?._ex; if (ex && e.target.matches('input')) _setCur(ex, at); });
}
let _tap = null;

// Warm-up toggle for the pending set (excluded from volume + PRs).
window.toggleWarmup = (exIdx) => {
  const block = document.getElementById(`ex-block-${exIdx}`);
  if (!block) return;
  const on = block.dataset.pendingWarmup === '1';
  block.dataset.pendingWarmup = on ? '' : '1';
  const b = document.getElementById(`wu-${exIdx}`);
  if (b) { b.classList.toggle('active', !on); b.setAttribute('aria-pressed', String(!on)); b.textContent = on ? b.dataset.n : 'W'; }
};

// Inline count-up timer that fills the seconds field for timed holds/carries.
// It follows the exercise, not the input node: the block can be rebuilt or
// move up the list while a plank is running.
let _setTimer = null;
const _held = new WeakMap();    // seconds on a timer that was stopped, to carry on from
window.toggleSetTimer = (exIdx) => {
  const ex = sessionState?.exercises[exIdx];
  const input = document.getElementById(`ri-${exIdx}`);
  if (!ex || !input) return;
  const mine = _setTimer?.ex === ex;
  _stopSetTimer();
  const c = _cardio(ex), read = () => (c ? _readMin(input.value) : parseInt(input.value) || 0);
  delete ex.clock; if (mine) { _held.set(ex, read()); _saveDraft(); document.getElementById(`tmr-${exIdx}`)?.classList.remove('active'); return; }
  document.querySelectorAll('[id^="tmr-"].active').forEach((b) => b.classList.remove('active'));
  // What the field holds is the target until this timer has run: count from zero.
  const t0 = Date.now() - (_held.has(ex) && _held.get(ex) === read() ? _held.get(ex) : 0) * 1000;
  // Minutes of cardio go on over a reload; the minutes asked for are said once.
  if (c) ex.clock = { t0, to: _held.has(ex) && ex.clockTo ? ex.clockTo : (ex.clockTo = read()) };
  _runSetTimer(ex, t0); if (c) { announce('Clock started'); _saveDraft(); }
};
function _runSetTimer(ex, t0) {
  const c = _cardio(ex), at = () => sessionState?.exercises.indexOf(ex), sec = () => Math.max(0, Math.floor((Date.now() - t0) / 1000));
  const show = () => { const el = document.getElementById(`ri-${at()}`); if (el) el.value = c ? `${Math.floor(sec() / 60)}:${pad(sec() % 60)}` : sec(); };
  document.getElementById(`tmr-${at()}`)?.classList.add('active');
  let was = sec(); show();
  _setTimer = { ex, iv: setInterval(() => {
    const now = sec(), to = ex.clock?.to; show();
    if (c && to >= 60 && was < to && now >= to) { if (now - to < 120) { ring(); toast(`${minSay(to)} done. The clock goes on until you stop it.`); } _paintNextUp(); }
    was = now;
  }, 250) };
}
function _stopSetTimer() { if (_setTimer) { clearInterval(_setTimer.iv); _setTimer = null; } }

// The partner to go straight to: further down the same superset and a set
// behind. After the last one of a round there is a rest, then the first again.
function _nextInSuperset(exIdx) {
  const l = sessionState.exercises, ex = l[exIdx]; if (!ex?.groupId) return null;
  for (let j = exIdx + 1; j < l.length && l[j].groupId === ex.groupId; j++) if (_owes(l[j]) && _doneSets(l[j]) < _doneSets(ex)) return j;
  return null;
}
function _nextUpLabel(exIdx) {
  const ex = _owed(exIdx);
  return ex ? `${ex.exName} · set ${_doneSets(ex) + 1}` : 'All sets done';
}

// Read a typed weight in the display unit. `null` = reject and re-prompt:
// negative, zero, or above the store's ceiling. Clamping instead turned a
// typo of 1e308 lbs into a logged 5,000 lb set and a PR nothing could beat.
// An empty field is allowed (0) — bands and unloaded variations have no load.
function _readWeight(el) {
  if (el?.tagName === 'SELECT') return Number(el.value) || 0;
  const raw = String(el?.value ?? '').trim().replace(',', '.');   // 62,5 on many keypads
  if (raw === '') return 0;
  if (!/^\d*\.?\d*$/.test(raw)) return null;
  const n = parseFloat(raw);
  const lbs = n * toStoredWeight(1);          // 1 display unit in stored lbs
  if (!Number.isFinite(lbs) || lbs <= 0 || lbs > MAX_WEIGHT_LB) return null;
  return toStoredWeight(raw);
}
// Reps/seconds: 0 = reject (empty, < 1, or past the ceiling — not clamped).
function _readCount(el, timed) {
  const n = Math.round(Number(el?.value));
  if (!timed && n > MAX_REPS) return 0;
  return timed ? clampSeconds(el?.value) : clampReps(el?.value);
}
function _flagInput(el, why = '') {
  if (!el) return;
  if (why && !_quickLog) toast(why, { type: 'danger' });
  el.classList.add('input-error');
  cue('error');
  setTimeout(() => el.classList.remove('input-error'), 800);
}

// Best estimated 1RM already on record for this lift: the stored PR, or a
// working set earlier in this session. PRs are only written to the store when
// the session is saved, so a typo you delete — or a session you discard —
// can no longer leave behind a record nothing will ever beat.
function _bestE1rm(exId, exclude) {
  let best = state.prs[exId]?.e1rm || 0;
  for (const e of sessionState?.exercises || []) {
    if (e.exId !== exId) continue;
    for (const st of e.sets) {
      if (st === exclude || !st.completed || st.warmup || st.timed || !(st.weight > 0) || !(st.reps <= 30)) continue;
      best = Math.max(best, estimateOneRepMax(st.weight, st.reps) || 0);
    }
  }
  return best;
}

window.logSet = (exIdx) => {
  if (!sessionState) return;
  const ex = sessionState.exercises[exIdx];
  const isBodyweight = !document.getElementById(`wi-${exIdx}`);

  const weightEl = document.getElementById(`wi-${exIdx}`);
  const repsEl   = document.getElementById(`ri-${exIdx}`);
  const block    = document.getElementById(`ex-block-${exIdx}`);
  _stopSetTimer();

  // Inputs are in the user's display unit; convert back to canonical lbs to store.
  // A typed negative or an out-of-range value re-prompts rather than being
  // clamped into something the user did not lift.
  const weight = isBodyweight ? 0 : _readWeight(weightEl);
  if (weight === null) { _flagInput(weightEl, 'That weight does not look right.'); return; }
  const cardio = _cardio(ex), farEl = cardio && document.getElementById(`di-${exIdx}`), far = _readFar(farEl, cardio);
  if (Number.isNaN(far)) { _flagInput(farEl, _rows(cardio) ? 'Write it in metres, like 2000.' : 'That distance does not look right.'); return; }
  const count = cardio ? _readMin(repsEl?.value) : _readCount(repsEl, ex.timed);
  if (!count || count < 1) { _flagInput(repsEl, cardio ? 'Enter how many minutes, like 10 or 10:30.' : ex.timed ? 'Enter how many seconds you held it.' : 'Enter how many reps you did.'); return; }

  _held.delete(ex); const help = !ex.timed && !!helpedMove(ex.exId), band = !!_band(ex) && weightEl?.tagName === 'SELECT';
  const drop       = !!ex.dropNext && !ex.timed && !isBodyweight;
  const warmup     = !drop && block?.dataset.pendingWarmup === '1';

  const setData = {
    setNum:    ex.sets.length + 1,
    weight:    isBodyweight || help || band ? 0 : weight, ...(band && weight ? { band: weight } : {}), ...(help ? { help: weight } : {}),
    reps:      ex.timed ? null : count,
    seconds:   ex.timed ? count : null,
    timed:     !!ex.timed,
    perSide:   !!ex.unilateral,
    warmup,
    rir:       null,
    completed: true,
    timestamp: Date.now(),
    ...(drop ? { drop: true } : {}),
    ...(far ? { dist: far } : {}),
  };
  ex.dropNext = false; delete ex.clock; delete ex.clockTo;

  _setDone();
  ex.sets.push(setData);

  // PR only for real working sets: non-warmup, weighted, rep-based.
  let wasPR = false;
  if (!warmup && !drop && !ex.timed && !isBodyweight && !help && !band && weight > 0) {
    // Finding the weight in a first session is not setting records, and the
    // summary does not count it as one either.
    const best = state.prs[ex.exId]?.e1rm > 0 ? _bestE1rm(ex.exId, setData) : 0;
    // A first-ever set has nothing to beat, so it is not announced as a record
    // (it is still stored as the mark to beat when the session is saved).
    const { isPR } = best ? detectPR(ex.exId, weight, count, { [ex.exId]: { e1rm: best } }) : { isPR: false };
    if (isPR) {
      wasPR = true;
      showPRToast(ex.exName, weight, count, estimateOneRepMax(weight, count));
      cue('pr');
    }
  }
  if (!wasPR && !_quickLog) cue(warmup ? 'warmup' : 'setDone');

  // What comes after it: the partner in a superset, with no rest; else the rest.
  const ss = warmup || _quickLog ? null : _nextInSuperset(exIdx);
  if (!warmup && !_quickLog) {
    if (!_askMore) _ask = [];
    _askMore = ss != null; if (_canAsk(ex, setData)) _ask.push({ ex, set: setData });
    if (ss != null) stopRestTimer(); else _restAfter(ex, exIdx);
  } else if (_over) stopRestTimer();
  // A new input row: what was typed for this set does not carry to the next.
  const hadFocus = block?.contains(document.activeElement);
  refreshExerciseBlock(exIdx, { fresh: true });
  const row = document.getElementById(`set-row-${exIdx}-${ex.sets.length - 1}`);
  if (row && !_quickLog) row.classList.add('is-new');
  // The next set's tick has the focus, for a keyboard and for a screen reader; a
  // phone's own keyboard closes, since a button does not call for it.
  if (hadFocus && !_quickLog) document.querySelector(`#next-set-${exIdx} .btn-log-set`)?.focus({ preventScroll: true });

  if (_quickLog) return;
  if (ss != null) cue('go');
  _askBelow(exIdx); _goOn(exIdx, ss);
  // Where to go on is one swipe away, also when this exercise is done.
  if (hadFocus && (!document.activeElement || document.activeElement === document.body)) (document.querySelector('.session-ex-block.is-on .btn-log-set') || document.getElementById('session-finish'))?.focus({ preventScroll: true });
  const left = _owed(exIdx), num = ex.sets.filter((x) => !x.warmup && !x.drop).length;
  announce(`${cardio ? `${ex.exName} done: ${cardioSay(setData, true, ex.exId)}` : `${warmup ? 'Warm-up' : drop ? 'Drop set' : `Set ${num}`} done: ${isBodyweight ? '' : `${band ? bandSay(weight) : help ? helpSay(weight) : formatWeight(weight)}, `}${count} ${ex.timed ? 'seconds' : count === 1 ? 'rep' : 'reps'}`}.${wasPR ? ' A new record.' : ''}${_rest ? ` Rest ${_restSay(Math.round(_restMs() / 1000))}.` : ''}${!left ? ' That was the last set.' : left !== ex ? ` Next: ${left.exName}.` : ''}${_asking()?.set === setData && _rest ? ' How many more you could have done is asked at the end of the screen.' : ''}`);
};
function _goOn(exIdx, ss = null) {
  // Whoever is training along has this set to do too, before the next exercise.
  if (mateOwes(sessionState.exercises[exIdx]) && !_owes(sessionState.exercises[exIdx])) return _showNext(false);
  const was = _curEx(), to = ss != null ? sessionState.exercises[ss] : _owed(exIdx);
  if (to) _setCur(to);
  _showNext(was !== _curEx());
}
// Nothing to rest for after the last set, unless the workout is being made up as it goes.
function _restAfter(ex, exIdx) {
  const s = sessionState;
  if (_cardio(ex) && !_owes(ex) && !state.exRest?.[ex.exId]) return stopRestTimer();   // straight on to what is next
  if (!s.grown && s.exercises.length > 1 && _nextUpLabel(exIdx) === 'All sets done') return stopRestTimer();
  startRestTimer(_restFor(ex), ex);
}

// ── QUICK-LOG: one tap logs every remaining target set with the shown values ──
// (confirm-not-type: each new input row starts from the set just logged, so every
// pass logs what was on screen when the button was pressed.)
let _quickLog = false;
window.logRemainingSets = (exIdx) => {
  if (!sessionState) return;
  const ex = sessionState.exercises[exIdx];
  if (!ex || ex.timed) return;
  ex.dropNext = false;
  const remaining = () => ex.targetSets - _doneSets(ex);
  if (remaining() <= 0) return;
  _quickLog = true;
  const had = ex.sets.length;
  let guard = 12;                       // hard stop if validation ever fails
  let before;
  do {
    before = ex.sets.length;
    window.logSet(exIdx);
  } while (remaining() > 0 && ex.sets.length > before && guard-- > 0);
  _quickLog = false;
  if (ex.sets.length === had) return;   // the input was rejected — nothing to rest from
  for (let i = had; i < ex.sets.length; i++) document.getElementById(`set-row-${exIdx}-${i}`)?.classList.add('is-new');
  cue('setDone'); _ask = []; _askMore = false;
  _restAfter(ex, exIdx); _goOn(exIdx);
};

// ── EDIT / DELETE LOGGED SETS ──
window.startEditSet = (exIdx, setIdx) => { const old = editingSet?.exIdx; editingSet = { exIdx, setIdx }; if (old != null && old !== exIdx) refreshExerciseBlock(old); refreshExerciseBlock(exIdx); };
window.cancelEditSet = (exIdx) => { editingSet = null; refreshExerciseBlock(exIdx); };
window.saveEditSet = (exIdx, setIdx) => {
  const ex = sessionState?.exercises[exIdx];
  const set = ex?.sets[setIdx];
  if (!set) return;
  const wEl = document.getElementById(`edit-w-${exIdx}-${setIdx}`);
  const rEl = document.getElementById(`edit-r-${exIdx}-${setIdx}`);
  const c = _cardio(ex), dEl = c && document.getElementById(`edit-d-${exIdx}-${setIdx}`), far = _readFar(dEl, c); if (Number.isNaN(far)) { _flagInput(dEl, _rows(c) ? 'Write it in metres, like 2000.' : 'That distance does not look right.'); return; }
  const count = c ? _readMin(rEl?.value) : _readCount(rEl, set.timed);
  if (!count || count < 1) { _flagInput(rEl); return; }
  // Same rule as logging: a negative or absurd weight re-prompts instead of
  // silently becoming a 0-load set.
  const w = wEl ? _readWeight(wEl) : 0;
  if (w === null) { _flagInput(wEl); return; }
  if (wEl) { if (wEl.tagName === 'SELECT') { if (w) set.band = w; else delete set.band; } else if (helpedMove(ex.exId)) set.help = w; else set.weight = w; }
  const note = cleanText(document.getElementById(`edit-n-${exIdx}-${setIdx}`)?.value, 120);
  if (note) set.note = note; else delete set.note;
  if (set.timed) set.seconds = count; else set.reps = count;
  if (dEl) { if (far) set.dist = far; else delete set.dist; }
  const rir = document.querySelector(`#set-row-${exIdx}-${setIdx} .rir-selector`); if (rir) { const on = rir.querySelector('.active'); set.rir = on ? +on.dataset.rir : null; }
  editingSet = null;
  updateVolumeDisplay();
  refreshExerciseBlock(exIdx);
  // PRs are written at finish from the sets as they stand, so an edit counts.
};
// Deleting is instant and can be taken back. Undo holds the exercise itself,
// not its position, so it still lands right after a swap or a removal.
window.deleteSet = (exIdx, setIdx) => {
  const ex = sessionState?.exercises[exIdx];
  const set = ex?.sets[setIdx];
  if (!set) return;
  const h = document.getElementById(`set-row-${exIdx}-${setIdx}`)?.parentElement.offsetHeight || 0;
  // It is gone, not waiting to be done again. The last one leaves an empty row.
  const was = ex.targetSets;
  ex.sets.splice(setIdx, 1);
  if (!set.warmup && !set.drop) ex.targetSets = Math.max(1, _doneSets(ex), was - 1);
  _renumber(ex);
  if (editingSet && editingSet.exIdx === exIdx) editingSet = null;
  refreshExerciseBlock(exIdx);
  _closeGap(exIdx, setIdx, h);
  toast(`Set ${setIdx + 1} deleted`, { action: { label: 'Undo', fn: () => {
    const i = sessionState?.exercises.indexOf(ex) ?? -1;
    if (i < 0) return;
    ex.sets.splice(Math.min(setIdx, ex.sets.length), 0, set);
    if (!set.warmup && !set.drop) ex.targetSets = Math.max(ex.targetSets, Math.min(was, ex.targetSets + 1));
    _renumber(ex);
    editingSet = null;
    refreshExerciseBlock(i);
    document.getElementById(`set-row-${i}-${ex.sets.indexOf(set)}`)?.classList.add('is-new');
  } } });
};
function _renumber(ex) { ex.sets.forEach((s, i) => { s.setNum = i + 1; }); }

// The rows below slide up instead of jumping.
function _closeGap(exIdx, setIdx, h) {
  const host = document.getElementById(`set-rows-${exIdx}`);
  if (!host || !h || reducedMotion()) return;
  const gap = document.createElement('div');
  gap.className = 'set-gap';
  gap.setAttribute('aria-hidden', 'true');
  host.insertBefore(gap, host.querySelectorAll(':scope > .set-swipe, :scope > .set-row-edit')[setIdx] || null);
  const a = gap.animate([{ height: `${h}px` }, { height: '0px' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' });
  a.onfinish = a.oncancel = () => gap.remove();
}

// ── SWIPE A SET AWAY ──
// The row follows the finger once the movement is clearly sideways; vertical
// scrolling is never taken over. Past 40% of the row, or on a quick flick, it
// goes; otherwise it springs back.
const SWIPE_LOCK = 8, SWIPE_COMMIT = 0.4, SWIPE_FLICK = 0.5 /* px per ms */;
function _startSwipe(overlay) {
  let g = null;
  const row = () => g.el.firstElementChild;
  overlay.addEventListener('pointerdown', (e) => {
    const el = e.target.closest?.('.set-swipe');
    if (!el || e.button > 0 || g) return;
    g = { el, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, px: e.clientX, pt: e.timeStamp, v: 0 };
  });
  overlay.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.on) {
      if (Math.abs(dy) > SWIPE_LOCK && Math.abs(dy) >= Math.abs(dx)) { g = null; return; }
      if (dx > -SWIPE_LOCK || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      g.on = true;
      try { g.el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      g.el.classList.add('is-swiping');
    }
    const dt = e.timeStamp - g.pt;
    if (dt > 0) { g.v = (e.clientX - g.px) / dt; g.px = e.clientX; g.pt = e.timeStamp; }
    g.dx = Math.min(0, dx);
    row().style.transform = `translateX(${g.dx}px)`;
    const past = -g.dx > g.el.offsetWidth * SWIPE_COMMIT;
    if (past !== g.past) { g.past = past; g.el.classList.toggle('is-past', past); if (past) cue('select'); }
  });
  const end = (e, ok) => {
    if (!g || e.pointerId !== g.id) return;
    const s = g, r = row();
    g = null;
    if (!s.on) return;
    // The lift would otherwise click whichever button the swipe began on.
    const eat = (c) => { c.stopPropagation(); c.preventDefault(); };
    window.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 50);
    const flick = s.v < -SWIPE_FLICK && s.dx < -40 && e.timeStamp - s.pt < 80;
    const go = ok && s.el.isConnected && (s.past || flick);
    const from = `translateX(${s.dx}px)`;
    const done = () => {
      if (go) { if (s.el.isConnected) window.deleteSet(Number(s.el.dataset.ex), Number(s.el.dataset.set)); return; }
      s.el.classList.remove('is-swiping', 'is-past');
    };
    r.style.transform = go ? 'translateX(-100%)' : '';
    if (reducedMotion()) return done();
    const a = r.animate([{ transform: from }, { transform: go ? 'translateX(-100%)' : 'none' }], { duration: go ? 140 : 200, easing: 'cubic-bezier(.2,.8,.2,1)' });
    a.onfinish = done;
  };
  overlay.addEventListener('pointerup', (e) => end(e, true));
  overlay.addEventListener('pointercancel', (e) => end(e, false));
}

// ── SUPERSETS ──
const _turn = (ex) => blocksOf(sessionState.exercises, 'groupId').find((g) => g.includes(ex))?.length || 1;
window.toggleSuperset = (exIdx) => {
  if (!sessionState || exIdx < 1) return;
  const ex = sessionState.exercises[exIdx];
  const prev = sessionState.exercises[exIdx - 1];
  if (ex.groupId && ex.groupId === prev.groupId) {
    // The ones after it stay with the ones before: it goes behind them.
    const l = sessionState.exercises, g = l.filter((e) => e.groupId === ex.groupId); ex.groupId = null;
    l.splice(exIdx, 1); l.splice(l.indexOf(g.at(-1) === ex ? g.at(-2) : g.at(-1)) + 1, 0, ex);
  } else {
    const id = _turn(prev) > 1 ? prev.groupId : (prev.groupId = `${Date.now()}_${exIdx}`), mine = ex.groupId; for (const e of sessionState.exercises) if (e === ex || (mine && e.groupId === mine)) e.groupId = id;
  }
  _rebuild();
};

// ── ADD / REMOVE EXERCISE MID-SESSION ──
window.removeExerciseFromSession = (exIdx) => {
  const ex = sessionState?.exercises[exIdx];
  if (!ex) return;
  if (_setTimer?.ex === ex) _stopSetTimer();
  const s = sessionState;
  _rebuild(() => { s.exercises.splice(exIdx, 1); });
  toast(`${ex.exName} removed`, { action: { label: 'Undo', fn: () => {
    if (sessionState !== s || s.exercises.includes(ex)) return;
    const at = Math.min(exIdx, s.exercises.length);
    _rebuild(() => { s.exercises.splice(at, 0, ex); });
    scrollToExercise(at);
  } } });
};

window.addExerciseToSession = (exId) => {
  if (!exId) return openExercisePicker();
  if (EXERCISES[exId] && sessionState) { _addEx(exId); scrollToExercise(sessionState.exercises.length - 1); }
};
// The reps of the plan do not fit every move on a ladder.
const _repsOn = (id, reps) => (placeOf(id) && !EXERCISES[id].requires?.length ? repsAt(id) : reps);
function _rung(ex, lastSet) {
  const on = helpedMove(ex.exId); if (on && !lastSet && _owes(ex) && !sessionState.exercises.some((e) => e.exId === on)) { const s = _suggest(ex); if (s.better && !s.weight && exerciseAvailable(EXERCISES[on], ownedToday())) return { to: on, say: 'You hardly need the help any more.' }; }
  if (ex.prescribed || ['none', 'hold', 'light'].includes(schemeNow()) || !placeOf(ex.exId) || !_owes(ex)) return null;
  const o = { owned: ownedToday(), skip: sessionState.exercises.map((e) => e.exId) }, u = ex.timed ? 's' : '';
  if (lastSet) { const m = firstSetSays(ex.exId, lastSet, o), n = ex.timed ? lastSet.seconds : lastSet.reps; return m && { to: m.to, say: m.dir > 0 ? `${n}${u} is more than this one asks for.` : `${n}${u} is few. An easier one lets you do enough.` }; }
  const m = moveFor(ex.exId, state.sessions, o); return m && { to: m.to, say: m.dir > 0 ? `Last time ${m.did.map((x) => x + u).join(', ')}. You are ready for the next one.` : `Last time ${m.did.map((x) => x + u).join(', ')}. An easier one builds up to it.` };
}
// Ten minutes on a bike is not three sets of eight, nor the other way round.
const _swapAsk = (cur, to) => { if (!cardioOf(cur.exId) && !cardioOf(to)) return {}; const r = swapReps({ id: cur.exId, sets: cur.targetSets, reps: cur.targetReps }, to); return { targetReps: r.reps, ...(r.sets ? { targetSets: parseInt(r.sets) } : {}), clock: undefined, clockTo: undefined }; };
function _swapTo(i, exId) {
    const exData = EXERCISES[exId], s = sessionState, cur = s?.exercises[i];
    if (cur && exData) {
      if (_setTimer?.ex === cur) _stopSetTimer();
      const was = { ...cur }, did = _doneSets(cur);
      // Sets already done stay where they were; the new one takes what is left.
      if (did) {
        const next = { exId, exName: exData.name || exId, from: cur.from || cur.exId, targetSets: Math.max(1, cur.targetSets - did), targetReps: _repsOn(exId, cur.targetReps), ..._swapAsk(cur, exId), ...(cur.how === 'max' && howOf(exId, 'max') ? { how: 'max' } : {}),
          timed: isTimed(exId, exData), unilateral: isUnilateral(exId, exData), groupId: cur.groupId || null, sets: [], warm: [], prescribed: cur.prescribed ? { ...cur.prescribed, weight: null, sub: true } : null };
        _pending.delete(cur);
        _rebuild(() => { cur.targetSets = did; s.exercises.splice(i + 1, 0, next); });
        scrollToExercise(i + 1);
        toast(`${next.exName} for the rest`, { action: { label: 'Undo', fn: () => {
          const at = s.exercises.indexOf(next); if (sessionState !== s || at < 0) return;
          _rebuild(() => { s.exercises.splice(at, 1); cur.targetSets = was.targetSets; });
        } } });
        return;
      }
      _pending.delete(cur);
      _rebuild(() => Object.assign(cur, {
        from: cur.from || cur.exId,          // what the plan had, for keeping the change
        exId,
        exName: exData.name || exId,
        targetReps: _repsOn(exId, cur.targetReps), ..._swapAsk(cur, exId),
        how: howOf(exId, cur.how) || undefined, say: undefined,
        timed: isTimed(exId, exData),
        unilateral: isUnilateral(exId, exData),
        loaded: undefined,
        sets: [],   // different lift → start fresh
        warm: [],
        // The prescribed load was for the other lift.
        prescribed: cur.prescribed ? { ...cur.prescribed, weight: null, sub: true } : null,
      }), cur);
      if (was.warm?.length || !was.sets.length) { cur.warm = i === 0 || was.warm?.length ? _warmFor(cur) : []; refreshExerciseBlock(i); }
      toast(`Swapped to ${cur.exName}`, { action: { label: 'Undo', fn: () => {
        if (sessionState !== s || !s.exercises.includes(cur)) return;
        _rebuild(() => Object.assign(cur, was), cur);
      } } });
    }
}
function _addEx(exId) {
  const exData = EXERCISES[exId], timed = isTimed(exId, exData);
  sessionState.grown = true; sessionState.exercises.push({
    exId, exName: exData.name || exId, added: true,
    targetSets: cardioOf(exId) ? 1 : 3, targetReps: cardioOf(exId) ? '10 min' : timed ? '30s' : '8–10',
    timed, unilateral: isUnilateral(exId, exData),
    groupId: null, sets: [],
  });
  _rebuild();
}

window.discardActiveWorkout = () => {
  if (!sessionState) return;
  const kept = sessionState.edit;
  closeOverlay();
  toast(kept ? 'Nothing was changed' : 'Session discarded');
};

window.finishActiveWorkout = (opts) => {
  if (!sessionState) return;
  const totalSets = sessionState.exercises.reduce((s, ex) => s + _doneSets(ex), 0);
  if (totalSets === 0 && !opts?.empty) {
    toast('No working sets logged', { action: { label: 'Save anyway', fn: () => window.finishActiveWorkout({ empty: true }) }, focus: true });
    return;
  }
  if (sessionState.edit) return _finishEdit();

  clearInterval(timerInterval);
  const durationMs = elapsed();
  const durationMinutes = Math.round(durationMs / 60000);
  // Finished long after the last set: the summary offers the time up to it.
  const lastMin = !sessionState.past && _lastMs != null && durationMs - _lastMs >= 15 * 60000 ? _minsOf(_lastMs) : null;

  sessionState.notes = document.getElementById('session-notes')?.value || '';
  for (const e of sessionState.exercises) { delete e.clock; delete e.clockTo; }
  sessionState.totalVolume = computeSessionVolume(sessionState);
  sessionState.durationMinutes = durationMinutes;
  mateEnd(sessionState);

  const past = _cleanPast(sessionState.past);
  sessionState.past = past;
  if (past) {
    const today = past.day === localDateStr(); sessionState.date = today ? new Date().toISOString() : _noonOf(past.day);
    sessionState.durationMinutes = past.min || estMinutes(sessionState.exercises.filter((e) => _doneSets(e)).map((e) => ({ id: e.exId, sets: _doneSets(e), ...(_cardio(e) ? { reps: `${e.sets.reduce((a, x) => a + (x.seconds || 0), 0) / 60 / _doneSets(e)} min` } : {}) })));
    if (today) delete sessionState.past; else delete sessionState.easy;   // written down the same day, it is a workout like any other
  } else delete sessionState.past;

  const sessionId = Date.now();
  sessionState.id = sessionId;

  // Records are written now, from the sets as they finally stand — edited,
  // deleted and discarded sets never reach the PR board. Which lifts beat
  // their previous best is worked out first, for the summary.
  // A first time has nothing to beat, so it is kept as the mark but is no record.
  // XP before the save, so the summary can say what this session earned.
  const xpBefore = gamifyEnabled() ? gamifySummary().xp : null;
  const gp = state.goalProgram, key = completedProgramKey(sessionState, gp, gp && getProgram(gp.id)), previousDone = Array.isArray(gp?.done) ? gp.done : [];
  // The records, the workout, the program and the streak are one thing: written once.
  together(() => {
  const prExIds = new Set(), had = new Set(Object.keys(state.prs).filter((id) => state.prs[id]?.e1rm > 0));
  for (const ex of sessionState.exercises) {
    for (const st of ex.sets) {
      if (!st.completed || st.warmup || st.timed || !(st.weight > 0)) continue;
      if (detectPR(ex.exId, st.weight, st.reps, state.prs).isPR && recordPR(ex.exId, st.weight, st.reps, sessionState.date)) {
        if (had.has(ex.exId)) prExIds.add(ex.exId);
      }
    }
  }
  sessionState.prExIds = [...prExIds];

  if (key) gp.done = [...new Set([...previousDone, key])];
  logSession({ ...sessionState });
  if (!sessionState.past) updateStreak(localDateStr(sessionState.date));
  checkFirstSession();
  });
  const persisted = saveOk();
  // Programs that track their own history (Project 500) pick the session up here.
  if (persisted) window.dispatchEvent(new CustomEvent('forge:session-saved', { detail: { session: { ...sessionState } } }));
  if (!persisted && key) gp.done = previousDone;

  showSessionSummary(sessionState, persisted, xpBefore, lastMin);
  closeOverlay();
};

// ── HELPERS ──

// A block is rebuilt whenever its sets change. What was half-typed for the
// next set (weight, reps, reps left, warm-up) is put back afterwards; it used
// to vanish when you deleted a set or edited one further up.
const _pending = new WeakMap();   // exercise → { w, r, wu }
function _keepTyped(block) {
  const ex = block?._ex;
  if (!ex) return;
  const [w, r] = ['wi', 'ri'].map((k) => { const el = block.querySelector(`[id^="${k}-"]`); return el && el.value !== (el.dataset.def ?? el.defaultValue) ? el.value : null; });
  _pending.set(ex, { w, r, wu: block.dataset.pendingWarmup === '1' });
}
function _bindBlocks() {
  sessionState?.exercises.forEach((ex, i) => _bindBlock(ex, i));
}
function _bindBlock(ex, i) {
  const block = document.getElementById(`ex-block-${i}`);
  if (!block) return;
  block._ex = ex;
  const p = _pending.get(ex);
  _pending.delete(ex);
  if (_setTimer?.ex === ex) document.getElementById(`tmr-${i}`)?.classList.add('active');
  else if (_cardio(ex) && ex.clock?.t0 > 0 && !_setTimer) _runSetTimer(ex, ex.clock.t0);   // still going after a reload
  if (!p) return;
  const w = document.getElementById(`wi-${i}`), r = document.getElementById(`ri-${i}`);
  if (w && p.w != null) w.value = p.w;
  if (r && p.r != null) r.value = p.r;
  if (p.wu) window.toggleWarmup(i);
  _paintSide(i);
}

function refreshExerciseBlock(exIdx, { fresh = false } = {}) {
  const ex = sessionState.exercises[exIdx];
  const block = document.getElementById(`ex-block-${exIdx}`);
  if (!block) return;
  if (!fresh) _keepTyped(block);
  block.outerHTML = renderExerciseBlock(ex, exIdx);
  _bindBlock(ex, exIdx);
  updateVolumeDisplay();
}

// Rebuild the whole exercise list (after add/remove/superset changes so every
// block's index and grouping context is correct). `change` edits the list;
// `swapped` is an exercise whose typed values belong to another lift.
function _rebuild(change, swapped = null) {
  const host = document.getElementById('session-exercises');
  if (!host || !sessionState) return;
  host.querySelectorAll('.session-ex-block').forEach((b) => { if (b._ex !== swapped) _keepTyped(b); });
  editingSet = null;
  change?.();
  host.innerHTML = sessionState.exercises.map((ex, i) => renderExerciseBlock(ex, i)).join('');
  _bindBlocks();
  updateVolumeDisplay();
}

function scrollToExercise(exIdx) {
  const ex = sessionState?.exercises[exIdx]; if (ex && _owes(ex)) _setCur(ex);
  document.getElementById(`ex-block-${exIdx}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ── EXERCISE PICKER (add mid-session) ──
// Something else for the same muscle, the closest match first. Everything else
// is one tap away in the same dialog.
window.swapExercise = (exIdx) => {
  const ex = sessionState?.exercises[exIdx]; if (!ex) return;
  const g = EXERCISES[ex.exId]?.groups?.[0] || 'all', stretch = isStretch({ id: ex.exId, ...EXERCISES[ex.exId] }), skip = new Set(sessionState.exercises.map((e) => e.exId));
  openPicker({ title: `Swap ${ex.exName}`, one: true, owned: ownedToday(), skip, kind: stretch ? 'stretch' : cardioOf(ex.exId) ? 'cardio' : g, first: stretch ? null : altFor(ex.exId, { owned: ownedToday(), level: state.profile?.level, used: skip })?.id,
    pick: (id) => { closePicker(); _swapTo(sessionState?.exercises.indexOf(ex) ?? -1, id); } });
};
// Adding: as many as they like, a second tap takes one out again.
function openExercisePicker() {
  if (!sessionState) return;
  const s = sessionState, before = s.exercises.length, ids = () => new Set(s.exercises.map((e) => e.exId));
  openPicker({ title: 'Add exercises', owned: ownedToday(), on: ids, done: () => (s.exercises.length > before ? `Done, ${s.exercises.length - before} added` : 'Done'),
    pick: (id) => {
      const i = s.exercises.findIndex((e) => e.exId === id);
      if (i < 0) return _addEx(id);
      if (s.exercises[i].sets.length) return toast(`${s.exercises[i].exName} already has sets logged. Remove it from its menu.`);
      _rebuild(() => { s.exercises.splice(i, 1); });
    },
    onClose: () => { if (sessionState === s && s.exercises.length > before) scrollToExercise(before); } });
}

function updateVolumeDisplay() {
  if (!sessionState) return;
  const vol = computeSessionVolume(sessionState);
  let sets = 0, total = 0;
  for (const ex of sessionState.exercises) {
    const n = _doneSets(ex);
    sets += n; total += Math.max(ex.targetSets, n);
  }
  const $ = (id) => document.getElementById(id);
  const volEl = $('session-volume');
  if (volEl) { volEl.hidden = !(vol > 0); countUp(volEl, vol, { format: (n) => formatWeight(Math.round(n)) }); }
  tickText($('session-sets-done'), sets); tickText($('session-sets-total'), total);
  if ($('session-prog')) $('session-prog').style.transform = `scaleX(${total ? sets / total : 0})`;
  _paintNextUp();
  // One tap ends a workout that is finished; one with sets left asks for a
  // hold, since the button is always under the thumb.
  const fin = $('session-finish');
  const done = !!sessionState.edit || sets > 0 && sessionState.exercises.every((ex) => _doneSets(ex) >= ex.targetSets);
  if (fin && fin.dataset.state !== (done ? 'done' : 'open')) {
    fin.dataset.state = done ? 'done' : 'open';
    fin.textContent = sessionState.edit ? 'Save' : done ? '✓ Finish' : 'Hold to finish';
    fin.classList.toggle('btn-fire', done);
    fin.classList.toggle('btn-secondary', !done);
    if (done) { fin.removeAttribute('data-hold'); fin.onclick = () => window.finishActiveWorkout(); }
    else { fin.onclick = null; fin.dataset.hold = 'finishActiveWorkout'; fin.dataset.holdAsk = 'Finish with sets left?'; fin.dataset.holdYes = 'Finish'; }
  }
  _draftSoon();   // every set change funnels through here
}

function closeOverlay({ quiet = false } = {}) {
  hideToast();   // an Undo or a question about this session must not outlive it
  clearInterval(timerInterval);
  stopRestTimer();
  releaseWakeLock();
  _stopSetTimer();
  closePicker();
  _clearDraft();
  editingSet   = null;
  sessionState = null;
  startTime    = null; _pausedAt = _lastMs = null; _restHeld = false;
  _aside = null; _paintBar();

  const overlay = document.getElementById('active-session-overlay');
  if (overlay) leave(overlay);
  document.body.classList.remove('session-active', 'session-on');  // exit focus mode
  window.syncLayers?.();

  // Restore pages
  const mainArea = document.getElementById('main-area');
  if (mainArea) {
    mainArea.querySelectorAll('.page').forEach(p => p.style.display = '');
  }

  // The page underneath was rendered before the session — re-render it so the
  // streak, session count and today's card reflect what was just logged.
  if (!quiet) window.refreshCurrentPage?.();
}

function showPRToast(exName, weight, reps, e1rm) {
  if (sessionState?.edit) return;   // putting an old one right is no record
  const toast = document.createElement('div');
  toast.className = 'pr-toast';
  toast.innerHTML = `<b>New record</b><span>${exName}, ${formatWeight(weight)} × ${reps}. Estimated 1RM ${formatWeight(e1rm)}</span>`;
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add('show'), 50);
  setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 400); }, 3500);
}

// ── PLATE CALCULATOR + WARM-UP RAMP ──
// Per-side plate breakdown for barbell loading, in the user's display unit.
// Opened from the 🏋 button beside any weight input (prefilled with that value).

let _pcBar = null;   // selected bar weight (in display unit)

const _isKg = () => weightUnitLabel() === 'kg';
const _unit = () => (_isKg() ? 'kg' : 'lbs');
// The person's own plates, or null for a full gym's.
const _own = () => weightsHere('plates');
const _load = (total, bar) => loadFor(total, bar, plateSet(_own(), _unit()));
// A suggested weight on a bar, moved to the nearest one their plates can make.
// More than last time stays more: with no small plates, adding 2.5 would round
// straight back and the lift would never move.
function _loadable(ex, lbs, last = 0) {
  if (!(lbs > 0) || !_own() || implementOf(ex.exId, EXERCISES[ex.exId]) !== 'barbell') return lbs;
  const bar = BARS[_unit()][0], w = toDisplayWeight(lbs);
  if (w < bar) return lbs;
  let { total } = _load(w, bar);
  const was = toDisplayWeight(last) || 0;
  if (lbs > last && last > 0 && total <= was) for (let t = was + 0.5; t <= was + 60; t += 0.5) { const up = _load(t, bar).total; if (up > was) { total = up; break; } }
  return toStoredWeight(total);
}

function _pcOutHTML(target, bar, unit) {
  if (target < bar) return `<p class="dim fs14" style="padding:12px 0">That is less than the bar on its own (${bar} ${unit}).</p>`;
  const { total, side } = _load(target, bar), big = PLATE_SIZES[unit][0];
  const ramp = [['Empty bar', bar, 10], ['55%', total * 0.55, 5], ['70%', total * 0.7, 3], ['85%', total * 0.85, 1]].map(([l, w, r]) => [l, l === 'Empty bar' ? bar : _load(w, bar).total, r]).filter(([, w], k, a) => w < total && (!k || w > a[k - 1][1]));
  return `
  <h3 class="brief-h">Each side${Math.abs(total - target) > 0.01 ? `, for ${total} ${unit}` : ''}</h3>
  ${side.length ? `<div class="pc-bar" aria-hidden="true"><i class="pc-sleeve"></i>${side.map((p) => `<i class="pc-plate" style="height:${Math.round(34 + (p / big) * 46)}px;width:${Math.round(10 + (p / big) * 8)}px"></i>`).join('')}<i class="pc-end"></i></div>
  <p class="pc-say">${_sideWords(side)} ${unit}</p>` : '<p class="dim fs14">Just the bar.</p>'}
  ${Math.abs(total - target) > 0.01 ? `<p class="dim fs14">${target} ${unit} cannot be made with ${_own() ? 'your' : 'the usual'} plates. ${total} is the closest.</p>` : ''}
  ${ramp.length ? `<h3 class="brief-h">Warming up to it</h3>${ramp.map(([l, w, r]) => `<div class="warmup-row"><span class="warmup-pct">${l}</span><span class="warmup-w">${w} ${unit}</span><span class="warmup-scheme">× ${r}</span></div>`).join('')}` : ''}`;
}
// Pairs of each plate, for a rack that is not a full one.
function _pcPlatesHTML() {
  const unit = _unit(), own = _own();
  return `<div class="snd-row"><div><div class="snd-name">Only my plates</div><div class="snd-note">For a home gym. The logger suggests weights you can load</div></div><button class="switch" role="switch" aria-checked="${!!own}" aria-label="Only my plates" onclick="pcOwn(${!own})"><i></i></button></div>
  ${own ? `<div class="pc-own">${PLATE_SIZES[unit].map((p) => { const n = own[p] || 0; return `<div class="pl-row"><span>${p} ${unit}</span><span class="pl-step"><button aria-label="One pair fewer of ${p}" onclick="pcPairs(${p}, ${n - 1})" ${n ? '' : 'disabled'}>−</button><b>${n ? `${n} pair${n === 1 ? '' : 's'}` : 'none'}</b><button aria-label="One pair more of ${p}" onclick="pcPairs(${p}, ${n + 1})" ${n > 9 ? 'disabled' : ''}>+</button></span></div>`; }).join('')}</div>` : ''}`;
}
let _pcMoved = false;   // plates changed: suggested weights may have too
function _pcSet(own) {
  _pcMoved = true; setWeights('plates', own); cue('select');
  const el = document.getElementById('pc-plates'), at = document.activeElement?.getAttribute('aria-label');
  if (el) { el.innerHTML = _pcPlatesHTML(); [...el.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === at && !x.disabled)?.focus({ preventScroll: true }); }
  window.pcUpdate();
}
// Turning it on starts from what most home sets have.
window.pcOwn = (on) => _pcSet(on ? (_isKg() ? { 20: 1, 15: 1, 10: 1, 5: 1, 2.5: 1, 1.25: 1 } : { 45: 1, 35: 1, 25: 1, 10: 2, 5: 1, 2.5: 1 }) : null);
window.pcPairs = (p, n) => { const own = { ...(_own() || {}) }; if (n > 0) own[p] = Math.min(10, n); else delete own[p]; _pcSet(own); };

window.pcUpdate = () => {
  const unit = _unit();
  const target = parseFloat(document.getElementById('pc-weight')?.value) || 0;
  const out = document.getElementById('pc-out');
  if (out) out.innerHTML = target > 0 ? _pcOutHTML(target, _pcBar, unit) : '<p class="dim fs14" style="padding:12px 0">Type a weight to see the plates.</p>';
};

window.pcSetBar = (b) => {
  _pcBar = b;
  document.querySelectorAll('#pc-bars .seg-btn').forEach(btn =>
    { const on = parseFloat(btn.dataset.bar) === b; btn.classList.toggle('active', on); btn.setAttribute('aria-pressed', on); });
  window.pcUpdate();
};

window.closePlateCalc = () => window.closeSheet('plate-calc-modal');
// The weights someone has were changed: what is suggested may have too.
window.weightsMoved = () => { sessionState?.exercises.forEach((ex, i) => { ex.warm = ex.warm?.length && !ex.sets.length ? _warmFor(ex) : ex.warm; refreshExerciseBlock(i); }); };
window.platesOpen = () => sheet({ id: 'pl-own', title: 'Your plates', body: `<div id="pc-plates">${_pcPlatesHTML()}</div>`, foot: '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'pl-own\')">Done</button>', onClose: () => { if (_pcMoved) { window.weightsMoved(); window.refreshCurrentPage?.(); } _pcMoved = false; window.equipRedraw?.(); } });
window.openPlateCalc = (weightDisp = null) => {
  const unit = _unit();
  if (_pcBar == null || !BARS[unit].includes(_pcBar)) _pcBar = BARS[unit][0];
  // The set-weight input is already in the person's display unit.
  const initial = parseFloat(weightDisp);
  sheet({ id: 'plate-calc-modal', title: 'Plate calculator', width: 420, onClose: () => { if (_pcMoved) sessionState?.exercises.forEach((_, i) => refreshExerciseBlock(i)); _pcMoved = false; }, body: `
    <label class="pc-in">Weight (${unit})<input type="number" class="input" id="pc-weight" inputmode="decimal" min="0" step="${unit === 'kg' ? 2.5 : 5}" value="${initial > 0 ? initial : ''}" oninput="pcUpdate()" placeholder="${unit === 'kg' ? 60 : 135}"></label>
    <h3 class="brief-h">Bar</h3>
    <div class="snd-chips" id="pc-bars" role="group" aria-label="Bar">${BARS[unit].map((b) => `<button class="seg-btn ${b === _pcBar ? 'active' : ''}" data-bar="${b}" aria-pressed="${b === _pcBar}" onclick="pcSetBar(${b})">${b} ${unit}</button>`).join('')}</div>
    <div id="pc-out"></div>
    <div id="pc-plates">${_pcPlatesHTML()}</div>` });
  window.pcUpdate();
};


// ── HOW WAS THAT ──
// One tap, two at most. The answers move next time's sets (engine/checkin.js).
function _feelHTML(id) {
  const s = state.sessions.find((x) => x.id === id); if (!s) return '';
  const f = s.feel || { load: null, sore: [] }, could = couldBeSore(s, state.sessions), mine = trainedIn(s), ch = feelChanges();
  const chip = (on, label, call) => `<button class="seg-btn${on ? ' active' : ''}" aria-pressed="${on}" onclick="${call}">${label}</button>`;
  const name = (g) => regionOf(g)?.label.toLowerCase(), list = (l) => l.map(name).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const by = {}; for (const g of mine) if (ch[g]) (by[ch[g]] ||= []).push(g);
  const say = Object.entries(by).map(([n, l]) => `${Math.abs(n)} ${n > 0 ? 'more' : 'fewer'} set${Math.abs(n) === 1 ? '' : 's'} for ${list(l)}`).join(', ');
  return `<h3>How much was it?</h3><div class="snd-chips" role="group" aria-label="How much was it?">${[[1, 'Could do more'], [0, 'About right'], [-1, 'Too much']].map(([v, l]) => chip(f.load === v, l, `feel(${id}, { load: ${f.load === v ? null : v} })`)).join('')}</div>
  ${could.length ? `<h3>Still sore when you started?</h3><div class="snd-chips" role="group" aria-label="Still sore when you started?">${could.map((g) => chip(f.sore.includes(g), regionOf(g)?.label, `feelSore(${id}, '${g}')`)).join('')}</div>` : ''}
  ${f.load != null || f.sore.length ? `<p class="feel-say" role="status">${say ? `In your plan from next time: ${say}.` : 'Your plan stays as it is.'}</p>` : ''}`;
}
function _feelDraw(id) {
  cue('select');
  const el = document.getElementById('feel'); if (!el) return;
  const at = [...el.querySelectorAll('button')].indexOf(document.activeElement);
  el.innerHTML = _feelHTML(id);
  if (at >= 0) el.querySelectorAll('button')[at]?.focus({ preventScroll: true });
}
window.feel = (id, patch) => { setFeel(id, patch); _feelDraw(id); };
window.feelSore = (id, g) => { const now = state.sessions.find((x) => x.id === id)?.feel?.sore || []; setFeel(id, { sore: now.includes(g) ? now.filter((x) => x !== g) : [...now, g] }); _feelDraw(id); };

// ── KEEPING A CHANGE ────────────────────────────────────────────────────────
// Something swapped or added while training can go into the plan it came from:
// one of the person's own, a saved workout, or the app's program. The app's
// ready-made programs are not theirs to edit, so those are left alone.
let _keep = null;
function planBehind(session) {
  const id = String(session.workoutId || ''); let m;
  if ((m = /^program-(my_\w+)-w\d+d(\d+)$/.exec(id))) { const p = state.myPlans.find((x) => x.id === m[1]), days = p?.days.filter((d) => d.exercises.length), d = days?.[m[2]]; return d ? { name: p.name, now: d.exercises, lists: [d.exercises], all: days.map((x) => x.exercises), own: true, coached: state.coach?.planId === p.id } : null; }
  if ((m = /^saved-(\d+)$/.exec(id))) { const w = state.savedWorkouts.find((x) => x.id === Number(m[1])); return w ? { name: w.name, now: w.exercises, lists: [w.exercises] } : null; }
  if ((m = /^([A-Z][a-z]+day)-phase(\d)$/.exec(id))) { const all = Object.values(state.program?.phaseWorkouts || {}).map((w) => w?.[m[1]]?.exercises).filter(Array.isArray); return all.length ? { name: 'your program', now: state.program.phaseWorkouts[`phase${m[2]}`]?.[m[1]]?.exercises || all[0], lists: all, named: true, all: Object.values(state.program.phaseWorkouts).flatMap((w) => Object.values(w || {}).map((d) => d?.exercises).filter(Array.isArray)) } : null; }
  return null;
}
// Another set, or sets that go another way: only what the person did themselves,
// against what the plan has, since a short day or a check-in moves sets too. The
// sets of a plan the coach wrote are the coach's.
function _setChanges(session, plan) {
  if (plan.coached) return [];
  return session.exercises.flatMap((e) => {
    const p = !e.from && !e.added && plan.now.find((x) => x.id === e.exId); if (!p || !_doneSets(e)) return [];
    const more = session.easy ? 0 : Math.min(e.grown || 0, _doneSets(e) - setsOf(p), 10 - setsOf(p)), now = howOf(e.exId, e.how), turn = e.howOwn && now !== howOf(e.exId, p.how);
    return more > 0 || turn ? [{ id: e.exId, more: Math.max(0, more), sets: setsOf(p) + Math.max(0, more), ...(turn ? { how: now || '' } : {}) }] : [];
  });
}
function changesIn(session, plan) {
  const did = session.exercises.filter((e) => EXERCISES[e.exId] && _doneSets(e)), has = (id) => plan.lists.some((l) => l.some((e) => e.id === id));
  return { swaps: did.filter((e) => e.from && e.from !== e.exId && has(e.from) && !has(e.exId)).map((e) => [e.from, e.exId]), adds: did.filter((e) => e.added && !e.from && !has(e.exId)).map((e) => ({ id: e.exId, sets: Math.min(10, _doneSets(e)), reps: _cardio(e) ? `${Math.max(1, Math.round(Math.max(...e.sets.map((x) => x.seconds || 0)) / 60))} min` : e.timed ? '30s' : e.targetReps, ...(howOf(e.exId, e.how) ? { how: e.how } : {}) })), sets: _setChanges(session, plan) };
}
function keepChangeHTML(session) {
  const plan = planBehind(session), c = plan && changesIn(session, plan); _keep = null;
  if (!c || (!c.swaps.length && !c.adds.length && !c.sets.length)) return '';
  _keep = { session, c };
  const n = (id) => EXERCISES[id].name, bits = [...c.swaps.map(([a, b]) => `${n(b)} in place of ${EXERCISES[a]?.name || 'another'}`), ...c.adds.map((a) => `${n(a.id)} added`), ...c.sets.map((x) => `${n(x.id)}: ${[x.more && `${x.sets} sets`, x.how != null && (x.how ? SET_HOW[x.how].toLowerCase() : 'all sets the same')].filter(Boolean).join(', ')}`)];
  return `<div class="keep-change" id="keep-change"><p>${bits.join('. ')}. Do it this way next time?</p><button class="btn btn-secondary" onclick="keepChange()">Keep in ${plan.name}</button></div>`;
}
const _otherId = (e, b, named) => {
  const ex = EXERCISES[b], reps = _repsOn(b, null); if (named) for (const k of Object.keys(e)) if (!['sets', 'reps', 'rest'].includes(k)) delete e[k];
  e.id = b; delete e.say; if (named) Object.assign(e, { name: ex.name, muscle: ex.muscle });
  if (cardioOf(b)) { e.reps = '10 min'; e.sets = typeof e.sets === 'string' ? '1' : 1; } else if (/min$/.test(String(e.reps))) { e.reps = isTimed(b, ex) ? '30s' : '8–12'; e.sets = typeof e.sets === 'string' ? '3' : 3; } else if (reps) e.reps = reps; else if (isTimed(b, ex) !== /s$/.test(String(e.reps))) e.reps = isTimed(b, ex) ? '30s' : '8–12';
};
function _putKept(el, session, plan, lists, change) {
  const before = lists.map((l) => l.map((e) => ({ ...e }))), put = () => { if (plan.own) { const p = state.myPlans.find((x) => x.days.some((d) => d.exercises === plan.lists[0])); if (p) savePlan(p); } save(); };
  lists.forEach(change); put();
  el.innerHTML = `<p>✓ Kept in ${plan.name}.</p><button class="set-link">Undo</button>`;
  // Saving a plan makes new lists of it, so they are looked up again.
  el.querySelector('button').onclick = () => { const p = planBehind(session); (lists === plan.all ? p?.all : p?.lists)?.forEach((l, i) => l.splice(0, l.length, ...before[i])); if (p?.own) { const o = state.myPlans.find((x) => x.days.some((d) => d.exercises === p.lists[0])); if (o) savePlan(o); } save(); el.remove(); };
}
window.keepChange = () => {
  const plan = _keep && planBehind(_keep.session), el = document.getElementById('keep-change'); if (!plan || !el) return;
  const { swaps, adds, sets } = _keep.c, session = _keep.session; _keep = null;
  _putKept(el, session, plan, plan.lists, (l) => {
    for (const [a, b] of swaps) { const e = l.find((x) => x.id === a); if (e && !l.some((x) => x.id === b)) _otherId(e, b, plan.named); }
    for (const x of sets) { const e = l.find((y) => y.id === x.id); if (!e) continue; if (x.more) { const to = Math.min(10, setsOf(e) + x.more); e.sets = typeof e.sets === 'string' ? String(to) : to; } if (x.how) e.how = x.how; else if (x.how === '') delete e.how; }
    for (const a of adds) if (l.length < 20 && !l.some((x) => x.id === a.id)) l.push({ ...a, ...(plan.named ? { name: EXERCISES[a.id].name, muscle: EXERCISES[a.id].muscle } : {}) });
  });
};

// ── THE NEXT ONE UP ─────────────────────────────────────────────────────────
// Every set at the number that ends a move, or too few to be training: the plan
// can go to the next one, on every day that has it. The coach decides for the
// plans it wrote itself.
let _steps = null;
function stepUpHTML(session) {
  const plan = planBehind(session); _steps = null;
  if (!plan?.all || plan.coached || ['none', 'hold', 'light'].includes(schemeNow())) return '';
  const has = (id) => plan.all.some((l) => l.some((e) => e.id === id)), l = [];
  // Another day may have the next one already; the same day may not.
  const fits = (m) => plan.all.some((d) => d.some((e) => e.id === m.from) && !d.some((e) => e.id === m.to));
  for (const e of session.exercises) { const m = has(e.exId) && moveFor(e.exId, [session], { owned: ownedToday() }); if (m && fits(m) && !l.some((x) => x.to === m.to)) l.push(m); }
  if (!l.length) return '';
  _steps = { session, l }; const n = (id) => EXERCISES[id].name;
  return `<div class="keep-change" id="step-up"><h3>${l.every((m) => m.dir > 0) ? 'Ready for the next one' : l.every((m) => m.dir < 0) ? 'Build up to it' : 'What to do next time'}</h3><ul class="step-list">${l.map((m) => `<li><span>${n(m.from)} ${m.did.map((x) => x + (m.timed ? 's' : '')).join(', ')}</span><b>${m.dir > 0 ? 'Next' : 'Easier'}: ${n(m.to)}</b></li>`).join('')}</ul><button class="btn btn-secondary" onclick="stepUp()">Put ${l.length > 1 ? 'them' : 'it'} in ${plan.name}</button></div>`;
}
window.stepUp = () => {
  const plan = _steps && planBehind(_steps.session), el = document.getElementById('step-up'); if (!plan || !el) return;
  const { session, l } = _steps; _steps = null; cue('select');
  _putKept(el, session, plan, plan.all, (list) => { for (const m of l) { const e = list.find((x) => x.id === m.from); if (e && !list.some((x) => x.id === m.to)) _otherId(e, m.to, plan.named); } });
};

window.sumTime = (date, min, back, btn) => {
  const box = btn.closest('.session-summary-toast'); if (!replaceWorkout(date, { durationMinutes: min })) return;
  cue('select'); box.querySelector('.sum-stats b').textContent = min;
  btn.closest('.sum-time').innerHTML = `<span>Counted as ${min} min.</span><button class="set-link" onclick="sumTime('${date}', ${back}, ${min}, this)">Use ${back} min</button>`;
};
// ── HOW IT WENT ─────────────────────────────────────────────────────────────
// Every lift beside the last time it was done, what was a record first, and
// what to load next time: the number the next workout will open with.
export const betterText = (l) => { const n = l.filter((x) => x.how === 'more').length, of = l.filter((x) => x.was && x.how !== 'cardio').length; return n ? (n === of && n > 1 ? `All ${n} better than last time` : `${n} of ${of} better than last time`) : ''; };
function liftsHTML(session) {
  if (session.workoutType === 'mobility' || session.game) return '';
  const rec = new Set(session.prExIds || []), rank = (x) => (rec.has(x.id) ? 0 : x.how === 'more' ? 1 : 2), l = beside(session, everySession()).filter((x) => EXERCISES[x.id]).sort((a, b) => rank(a) - rank(b)); if (!l.length) return '';
  const ctx = session.programProgression ? { programProgression: session.programProgression } : null, light = session.easy || session.programDeload;
  const next = (x) => {
    const e = session.exercises.find((y) => y.exId === x.id); if (session.past || light || e?.prescribed || x.how === 'cardio' || ['none', 'hold', 'light'].includes(schemeNow())) return '';
    const s = opensAt({ id: x.id, sets: e.targetSets, reps: e.targetReps }, ctx); if (!s || (!s.w && !s.reps)) return '';
    return `<span class="ex-row-n sum-next">Next time<br><b class="ex-load">${s.help || s.band ? `${s.up ? '<i class="ex-up" aria-hidden="true">↑</i>' : ''}${kindSay(s)} × ${s.reps}` : s.w ? `${s.up ? '<i class="ex-up" aria-hidden="true">↑</i>' : ''}${s.added ? '+' : ''}${formatWeight(s.w)}${s.reps ? ` × ${s.reps}${s.hold ? 's' : ''}` : ''}` : `try ${s.reps}`}</b></span>`; };
  const row = (x) => { const name = EXERCISES[x.id].name; return `<div class="sum-lift"><div class="ex-row-main"><span class="ex-row-name">${name}${rec.has(x.id) ? `<button class="tag tag-rec" onclick="shareOpen('lift','${x.id}')" aria-label="Record in ${name}: share it">Record <span aria-hidden="true">↗</span></button>` : ''}</span><span class="ex-row-sub${x.how === 'more' ? ' is-up' : ''}">${x.how === 'more' ? '<i class="ex-up" aria-hidden="true">↑</i><span class="sr-only">Better: </span>' : ''}${setsShort(x.id, x.sets)}</span><span class="ex-row-sub">${x.was ? `Last time ${setsShort(x.id, x.was)}` : x.how === 'cardio' ? 'Cardio' : 'First time'}</span></div>${next(x)}</div>`; };
  const few = l.length > 4 ? 3 : 4, say = light ? '' : betterText(l);
  return `<section class="sum-lifts"><h3>${say || 'Your lifts'}</h3>${l.slice(0, few).map(row).join('')}${l.length > few ? `<button class="today-more" aria-expanded="false" onclick="todayMore(this)">${l.length - few} more</button><div hidden>${l.slice(few).map(row).join('')}</div>` : ''}</section>`;
}
function showSessionSummary(session, persisted = true, xpBefore = null, lastMin = null) {
  const vol   = session.totalVolume || 0;
  const sets  = session.exercises.reduce((s, ex) => s + _doneSets(ex), 0);
  const dur   = session.durationMinutes;
  const b0 = breakNow(state.sessions), broke = b0 && !b0.away && Math.abs(b0.since - Date.parse(session.date)) < 1000 ? b0 : null;

  // The muscles this session actually worked — strength sets only, primary
  // target, most-hit first — so the cool-down offer stretches what you used.
  // A stretch routine gets no offer: you have just done one.
  const hits = {};
  for (const ex of session.exercises) {
    const data = EXERCISES[ex.exId];
    if (!data || isStretch({ id: ex.exId, ...data })) continue;
    if (!ex.sets.some(x => x.completed && !x.warmup)) continue;
    const g = subOf({ id: ex.exId, ...data });   // lower back, not "back", after back extensions
    if (g) hits[g] = (hits[g] || 0) + 1;
  }
  const worked = Object.entries(hits).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g)
    .filter(g => /^[a-z_]+$/.test(g));   // group ids go into an inline handler

  const toast = document.createElement('div');
  toast.className = 'session-summary-toast';
  toast.setAttribute('role', 'dialog');
  toast.setAttribute('aria-label', 'Workout summary');
  toast.innerHTML = `
<div class="sum-head">${persisted ? '<span class="sum-ok">✓ Saved' + (session.past ? ' under ' + wasAt(session.date).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) : '') + '</span>' : '<span class="sum-bad">Not saved: storage is full</span>'}
  <h2 class="sum-title">${session.workoutLabel || 'Workout'}</h2>${persisted && !session.past && session.workoutType !== 'mobility' && broke ? `<p class="sum-back">Your first workout in ${sayGap(broke.days)}. That was the hard one.</p>` : ''}${persisted ? runSayHTML(session) : ''}</div>
<div class="sum-stats">
  <div><b>${dur}</b><span>min</span></div><div><b>${sets}</b><span>set${sets === 1 ? '' : 's'}</span></div>
  ${vol > 0 ? `<div><b>${formatWeight(vol, false)}</b><span>${weightUnitLabel()}</span></div>` : ''}
</div>
${persisted && lastMin ? `<div class="sum-time"><span>Your last set was ${lastMin} min in.</span><button class="set-link" onclick="sumTime('${session.date}', ${lastMin}, ${dur}, this)">Count ${lastMin} min</button></div>` : ''}
${persisted && !session.past && session.workoutType !== 'mobility' ? healthAfterHTML() : ''}${persisted && session.workoutType !== 'mobility' ? roundHTML(session) : ''}${persisted ? liftsHTML(session) : ''}
${persisted && xpBefore != null ? (() => {
  const G = gamifySummary();
  const gain = Math.max(0, G.xp - xpBefore);
  // The bar starts where you were before this session and fills to where you
  // are now (from empty if you levelled up) — watching it move is the point.
  const before = levelFor(xpBefore);
  const fromPct = before.level === G.level ? before.pct : 0;
  return `<div class="gm-sum" data-gain="${gain}" data-to="${(G.pct * 100).toFixed(1)}">
    <div class="gm-sum-row"><span class="gm-sum-xp" data-count-from="0">+0 XP</span><span class="muted fs11">Level ${G.level} · ${G.rank.name}</span></div>
    <div class="gm-bar"><i style="width:${(fromPct * 100).toFixed(1)}%;transition:width 1.2s cubic-bezier(.2,.8,.2,1) .35s"></i></div>
    <div class="muted fs12">${G.weekly.thisWeek >= G.weekly.goal ? 'Your week is done' : `${G.weekly.thisWeek} of ${G.weekly.goal} days this week`}${G.weekly.current > 1 ? `, ${G.weekly.current} weeks in a row` : ''}</div>
  </div>`;
})() : ''}
${persisted ? mateSumHTML(session) + keepChangeHTML(session) + stepUpHTML(session) : ''}
${persisted && sets && state.settings?.autoSets !== false && session.workoutType !== 'mobility' && !/^p500-/.test(session.workoutId || '') && !session.programDeload && !session.easy && trainedIn(session).length ? `<div class="feel" id="feel">${_feelHTML(session.id)}</div>` : ''}
${persisted ? sentPlanHTML(session) : ''}
<div class="sum-acts">
  ${persisted && Number.isFinite(session.id) && sets ? `<button class="btn btn-secondary" onclick="sessionPicture(${session.id})">Share a picture</button>` : ''}
  ${persisted && Number.isFinite(session.id) && !/^(saved|program|p500)-/.test(session.workoutId || '') && session.workoutType !== 'mobility' ? `<button class="btn btn-secondary" onclick="sessionSave(${session.id}, this)">Save this workout</button>` : ''}
  ${worked.length ? `<button class="btn btn-secondary w100" onclick="this.closest('.session-summary-toast').remove();stretchFor(${JSON.stringify(worked).replace(/"/g, "'")})" title="A short hold routine for the muscles you just trained">Stretch what you trained</button>` : ''}
</div>
<div class="sum-done"><button class="btn btn-fire btn-lg w100" onclick="this.closest('.session-summary-toast').remove();refreshCurrentPage()">Done</button></div>
`;
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add('show'), 50);
  const sum = toast.querySelector('.gm-sum');
  if (sum) {
    setTimeout(() => {
      const gain = Number(sum.dataset.gain) || 0;
      countUp(sum.querySelector('.gm-sum-xp'), gain, { ms: 1100, format: (n) => `+${Math.round(n).toLocaleString()} XP` });
      const bar = sum.querySelector('.gm-bar i');
      if (bar) bar.style.width = `${sum.dataset.to}%`;
      if (gain > 0) cue('xp');
    }, 300);
  }
}
