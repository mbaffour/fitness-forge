// ═══════════════════════════════════════════
//   FITNESS FORGE — Workouts you have done
//   Log → Workouts: by month, with a search. One opens to every set it had,
//   and can be put right, renamed, done again, saved, shared or deleted.
// ═══════════════════════════════════════════

import { wasAt } from '../engine/zones.js';
import { featCard } from './feats.js';
import { state, everySession, bringBack, deleteWorkout, renameWorkout, formatWeight, localDateStr } from '../store.js';
import { EXERCISES } from '../data/exercises.js';
import { findWorkouts, beside } from '../engine/lifts.js';
import { findExercises } from '../engine/find.js';
import { setsText } from './session-view.js';
import { exThumbHTML, closeExModal } from './modal.js';
import { editWorkout, betterText } from './active-workout.js';
import { pageHeader, sheet, toast, otherYear } from './ui.js';
import { cue } from './feedback.js';

const attr = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/[<>]/g, '').replace(/"/g, '&quot;');
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const hard = (e) => (e?.sets || []).filter((x) => x?.completed && !x.warmup && !x.drop).length;
const refresh = () => window.refreshCurrentPage?.();
const NONE = '2000-01', time = (l) => { const t = Date.parse(l.date) || 0; return t > 0 && t < 41e11 ? t : 0; };   // a year mistyped long ago is no date
const monthOf = (d) => localDateStr(d).slice(0, 7), monthName = (k) => (k === NONE ? 'No date' : new Date(`${k}-15T12:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
let _q = '', _n = 40, _open = null;   // what is searched for, how many of it, months opened or closed by hand

// ── A ROW ───────────────────────────────────────────────────────────────────
const factsOf = (l, s) => [l.duration ? `${l.duration} min` : '', l.totalVolume ? formatWeight(l.totalVolume) : '', s ? plural((s.exercises || []).reduce((a, e) => a + hard(e), 0), 'set') : l.sum?.n ? plural(l.sum.n, 'set') : ''].filter(Boolean).join(' · ');
export function logRowHTML(l, { s = everySession().find((x) => x.date === l.date), hit = null } = {}) {
  const d = wasAt(l.date), id = hit || s?.exercises?.find((e) => EXERCISES[e?.exId])?.exId, t = Date.parse(l.date);
  const did = hit && (s.exercises || []).find((e) => e.exId === hit && hard(e));
  return `<button class="log-row" onclick="workoutOpen(${Number.isFinite(t) ? t : 0})">
    ${id && EXERCISES[id] ? exThumbHTML({ ...EXERCISES[id], id }) : `<span class="ex-thumb log-ic">${l.type === 'cardio' ? '🏃' : l.type === 'mobility' ? '🧘' : '🏋'}</span>`}
    <span class="ex-row-main"><span class="ex-row-name">${l.label || 'Workout'}</span>
      <span class="ex-row-sub">${did ? `${EXERCISES[hit].name}: ${setsText(hit, did.sets, 4)}` : factsOf(l, s) || 'Marked complete'}</span>
      ${l.notes ? `<span class="ex-row-sub log-note">${l.notes}</span>` : ''}</span>
    <span class="ex-row-n">${Number.isFinite(t) ? `${d.toLocaleDateString('en-US', { weekday: 'short' })}<br><span class="muted">${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(otherYear(d) && (hit || _q) ? { year: '2-digit' } : {}) })}</span>` : ''}</span>
  </button>`;
}

// ── THE PAGE ────────────────────────────────────────────────────────────────
export function renderHistory() {
  const log = state.workoutLog || [], first = log.findLast((l) => time(l));
  return `${pageHeader('Workouts', { sub: log.length ? `${plural(log.length, 'workout')}${first ? ` since ${monthName(monthOf(wasAt(first.date)))}` : ''}` : 'Every session you finish is kept here' })}
${log.length > 5 ? `<input type="search" class="lib-search" id="hist-q" placeholder="Search exercises, names, notes, months" aria-label="Search your workouts" value="${attr(_q)}" autocomplete="off" autocapitalize="off" autocorrect="off" enterkeyhint="search" oninput="histFind(this.value)">` : ''}
<button class="btn btn-secondary w100 hist-past" onclick="pastWorkout()">Log a workout you already did</button>
<div id="hist-list">${listHTML()}</div>`;
}
const idsFor = (q) => { const f = findExercises({ q }); return f.guess ? new Set() : new Set([...f.here, ...f.away].slice(0, 60)); };
function listHTML() {
  const log = state.workoutLog || [];
  if (!log.length) return `<section class="card empty-next"><h2 class="ex-row-name">No workouts yet</h2><p class="fs14">Finish one and it stays here, with every set.</p><button class="btn btn-fire" onclick="navigate('workout')">Go to today’s workout</button><p class="fs14">Used Strong, Hevy or another app before? <button class="set-link" onclick="openImportDialog()">Bring your workouts</button></p></section>`;
  if (_q.trim()) {
    const hits = findWorkouts(log, everySession(), _q, idsFor);
    if (!hits.length) return `<section class="card empty-next"><h2 class="ex-row-name">Nothing found for “${attr(_q.trim())}”</h2><p class="fs14">Try an exercise, the name of a workout, a word from a note, or a month like “March”.</p></section>`;
    return `<p class="dim fs14 hist-count" role="status">${plural(hits.length, 'workout')}</p><div class="card list-card">${hits.slice(0, _n).map((r) => logRowHTML(r.l, r)).join('')}</div>
      ${hits.length > _n ? `<button class="btn btn-secondary w100 hist-more" onclick="histMore()">Show ${Math.min(40, hits.length - _n)} more</button>` : ''}`;
  }
  const by = months(), ks = [...by.keys()];
  return `${ks.map((k, i) => { const l = by.get(k), vol = l.reduce((a, x) => a + (Number(x.totalVolume) || 0), 0), on = _open?.[k] ?? i < 2;
    return `<details class="card list-card hist-m" ${on ? 'open' : ''} ontoggle="histMonth(this, '${k}')"><summary><h2>${monthName(k)}</h2><span>${plural(l.length, 'workout')}${vol ? ` · ${formatWeight(vol)}` : ''}</span></summary><div>${on ? rowsOf(l) : ''}</div></details>`; }).join('')}
  <button class="quiet-danger" onclick="historyClear()">Clear workout history</button>`;
}
function months() { const by = new Map(); for (const l of state.workoutLog || []) { const d = wasAt(l.date), k = time(l) ? monthOf(d) : NONE; if (!by.has(k)) by.set(k, []); by.get(k).push(l); } return by; }
function rowsOf(l) { const by = new Map(everySession().map((s) => [s.date, s])); return l.map((x) => logRowHTML(x, { s: by.get(x.date) })).join(''); }
const redraw = () => { const el = document.getElementById('hist-list'); if (el) el.innerHTML = listHTML(); };
// A month's rows are made when it is opened, so years of them cost nothing.
window.histMonth = (el, k) => { (_open ||= {})[k] = el.open; const box = el.querySelector('div'); if (el.open && !box.childElementCount) box.innerHTML = rowsOf(months().get(k) || []); };
window.histFind = (q) => { _q = String(q).slice(0, 60); _n = 40; redraw(); };
window.histMore = () => { _n += 40; redraw(); };
/** The page, already searched for something. */
window.histShow = (q) => { _q = q; _n = 40; window.closeSheet('workout'); window.navigate('history'); refresh(); window.scrollTo(0, 0); };
/** Everything done on one day: one opens, several are listed. */
window.histDay = (k) => { const l = (state.workoutLog || []).filter((x) => localDateStr(x.date) === k); if (l.length === 1) return window.workoutOpen(Date.parse(l[0].date)); if (l.length) window.histShow(new Date(`${k}T12:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).replace(',', '')); };

// ── ONE WORKOUT ─────────────────────────────────────────────────────────────
let W = null;   // { date, naming }
const here = () => { const l = (state.workoutLog || []).find((x) => x.date === W?.date), s = everySession().find((x) => x.date === W?.date) || null; return l || s ? { l: l || { date: s.date, label: s.workoutLabel, duration: s.durationMinutes, totalVolume: s.totalVolume, notes: s.notes }, s } : null; };
function bodyHTML({ l, s }) {
  const d = wasAt(l.date), did = (s?.exercises || []).filter((e) => (e.sets || []).some((x) => x?.completed)), best = new Set(s?.prExIds || []), by = s && !s.game && s.workoutType !== 'mobility' ? beside(s, everySession()) : [], up = new Set(by.filter((x) => x.how === 'more').map((x) => x.id)), say = s?.easy || s?.programDeload ? '' : betterText(by).replace('last time', 'the time before'), left = (s?.exercises || []).length - did.length;
  return `${W.naming ? `<form class="wk-name" onsubmit="event.preventDefault();workoutName(this.elements.n.value)"><input class="input" name="n" value="${attr(l.label)}" maxlength="60" aria-label="Name" enterkeyhint="done"><button class="btn btn-secondary">Save</button></form>` : ''}
  <p class="wk-when">${isNaN(d) ? 'No date' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}<span>${factsOf(l, s)}${s?.with ? `${factsOf(l, s) ? ' · ' : ''}with ${attr(s.with)}` : ''}</span></p>
  ${s?.game?.k === 'feat' && featCard(s.game) ? `<p class="wk-feat"><b>${featCard(s.game).score}</b>${featCard(s.game).level ? `<span>${featCard(s.game).level}</span>` : ''}</p>` : ''}
  ${l.notes ? `<p class="wk-note">${l.notes}</p>` : ''}
  ${say ? `<p class="wk-up"><i class="ex-up" aria-hidden="true">↑</i>${say}</p>` : ''}
  ${did.length ? `<div class="wk-list">${did.map((e) => { const ex = EXERCISES[e.exId], name = ex?.name || attr(e.exName) || 'An exercise', said = e.sets.filter((x) => x?.completed && x.note);
    return `<div class="wk-ex">${ex ? `<button class="pl-ex-open" onclick="openExDetail('${e.exId}')" aria-label="${attr(name)}: how to do it, and your history">` : '<span class="pl-ex-open">'}${exThumbHTML({ ...(ex || {}), id: e.exId })}<span class="ex-row-main"><span class="ex-row-name">${up.has(e.exId) ? '<i class="ex-up" aria-hidden="true">↑</i>' : ''}${name}${best.has(e.exId) ? '<span class="tag tag-rec">Record</span>' : ''}</span>
      <span class="wk-sets">${setsText(e.exId, e.sets, 30)}</span>${said.map((x) => `<span class="ex-row-sub">${x.note}</span>`).join('')}</span>${ex ? '</button>' : '</span>'}</div>`; }).join('')}</div>${left > 0 ? `<p class="dim fs13">${plural(left, 'exercise')} not done.</p>` : ''}` : `<p class="dim fs14 wk-none">${s ? 'No sets were done.' : l.sum ? 'Its sets are not kept in this browser, only what it came to.' : 'This one was marked complete, so there are no sets to show.'}</p>`}
  <div class="wk-acts">${!W.naming ? `<button class="sec-link" onclick="workoutName()">Rename</button>` : ''}${did.length && Number.isFinite(s.id) && !s.game ? `<button class="sec-link" onclick="closeSheet('workout');sessionSave(${s.id})">Save for later</button>` : ''}${did.length && Number.isFinite(s.id) ? `<button class="sec-link" onclick="sessionPicture(${s.id})">Share</button><button class="sec-link" onclick="setsSend(${Date.parse(s.date) || 0})">Send my sets</button>` : ''}<button class="sec-link is-danger" onclick="workoutDelete()">Delete</button></div>`;
}
window.workoutOpen = (t) => {
  const l = (state.workoutLog || []).find((x) => time(x) === t) || everySession().find((x) => time(x) === t); if (!l) return;
  W = { date: l.date }; const x = here(), can = x.s && !x.s.game && x.s.exercises?.some((e) => EXERCISES[e?.exId]);
  sheet({ id: 'workout', title: x.l.label || 'Workout', width: 560, body: bodyHTML(x), onClose: () => { W = null; },
    foot: can && !document.body.classList.contains('session-on') && Number.isFinite(x.s.id) ? `<div class="sure-acts"><button class="btn btn-secondary btn-lg" onclick="workoutEdit()">Edit</button><button class="btn btn-fire btn-lg" onclick="workoutAgain(${x.s.id})">Do it again</button></div>` : x.s?.game?.k === 'feat' && !document.body.classList.contains('session-on') ? `<button class="btn btn-fire btn-lg w100" onclick="closeSheet('workout');featOpen('${x.s.game.id}')">Do it again</button>` : '' });
};
window.workoutName = (n = null) => {
  if (!W) return;
  if (n != null) { if (!renameWorkout(W.date, n)) return toast('A workout needs a name', { type: 'danger' }); refresh(); }
  W.naming = n == null; const x = here(), el = document.getElementById('workout'); if (!x || !el) return;
  el.querySelector('.modal-title').textContent = new DOMParser().parseFromString(x.l.label || 'Workout', 'text/html').body.textContent;
  el.querySelector('.modal-body').innerHTML = bodyHTML(x); const i = el.querySelector('.wk-name input'); i?.focus(); i?.select();
};
window.workoutAgain = (id) => { window.closeSheet('workout'); closeExModal(); window.sessionAgain(id); };
window.workoutEdit = () => { const s = here()?.s; if (!s) return; window.closeSheet('workout'); closeExModal(); bringBack(s.date); if (!editWorkout(s)) toast('Finish the workout you are in first'); };
window.workoutDelete = () => {
  const x = here(); if (!x) return; const undo = deleteWorkout(x.l.date); if (!undo) return;
  window.closeSheet('workout'); cue('select'); refresh();
  toast('Workout deleted', { action: { label: 'Undo', fn: () => { undo(); refresh(); } } });
};
