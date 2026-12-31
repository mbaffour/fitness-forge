// ═══════════════════════════════════════════
//   FITNESS FORGE — Train → Stretch
//   Routines by what they are for and how long someone has, and one full screen
//   that runs them: when to hold, when to change sides, what is next. The maths
//   and which stretch goes where are in engine/stretch.js. Read off the clock,
//   and saved as an ordinary session of the kind `mobility`.
// ═══════════════════════════════════════════

import { state, save, saveOk, logSession, updateStreak, deleteWorkout, cleanText } from '../store.js';
import { EXERCISES, MUSCLE_GROUPS, parentOf, prefOf, isTimedMove } from '../data/exercises.js';
import * as R from '../engine/stretch.js';
import { muscleFigure } from './analytics.js';
import { cue, ring, hush, queueCues, clearQueue, speak, setting, acquireWakeLock, releaseWakeLock } from './feedback.js';
import { exThumbHTML } from './modal.js';
import { loopHTML } from './games.js';
import { toast, sure, sheet, tickMask, pageHeader } from './ui.js';

const $ = (id) => document.getElementById(id), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const mmss = (s) => { const v = Math.max(0, Math.ceil(s)); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
const nameOf = (id) => EXERCISES[id]?.name || id;
const thumb = (id) => exThumbHTML({ ...EXERCISES[id], id });
const live = () => document.body.classList.contains('session-on');

// ── WHAT THERE IS ──
const mins = () => (R.LENGTHS.includes(state.settings?.stretchMins) ? state.settings.stretchMins : 10);
const skip = (id) => !Object.hasOwn(EXERCISES, id) || prefOf(id) === 'never' || !!R.soreFor(id, state.hurts);
const label = (m) => MUSCLE_GROUPS.find((g) => g.id === m)?.label || '';
const words = (l) => l.map((m, i) => (i ? label(m).toLowerCase() : label(m))).join(', ').replace(/, ([^,]*)$/, ' and $1');
const muscles = (l) => [...new Set((l || []).map(parentOf))].filter((m) => label(m));
let _pick = [], _open = null;              // muscles ticked on the page; the routine in the sheet
const made = (o) => { const r = R.ROUTINES.find((x) => x.id === o.id); return r ? { ...o, name: r.name, l: R.fit(r.l, mins(), { skip, up: r.up }) } : { ...o, name: words(o.ms), l: R.fit(R.forMuscles(o.ms), mins(), { skip }) }; };
const about = (l) => Math.max(1, Math.round(R.lengthOf(l) / 60));
// The muscles with work in them from the last two days.
const worked = () => {
  const from = Date.now() - 48 * 3600e3, n = {};
  for (const s of state.sessions || []) { if (!(Date.parse(s?.date) > from) || s.workoutType === 'mobility') continue; for (const e of s.exercises || []) { const m = parentOf(EXERCISES[e?.exId]?.groups?.[0]), k = (e?.sets || []).filter((x) => x?.completed && !x.warmup).length; if (label(m) && k) n[m] = (n[m] || 0) + k; } }
  return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m]) => m);
};

export function renderStretch() {
  const w = worked(), top = w.length ? made({ ms: w }) : made({ id: 'whole' }), wait = NOW && !$('stretch-on');
  const row = (r) => { const m = made({ id: r.id }); return m.l.length ? `<button class="ex-row" onclick="stretchOpen('${r.id}')">${thumb(m.l[0].id)}<span class="ex-row-main"><span class="ex-row-name">${r.name}</span><span class="ex-row-sub">${r.note}</span></span><span class="ex-row-n">${about(m.l)} min</span></button>` : ''; };
  return `${pageHeader('Stretch')}
<div class="stx-page">
  ${wait ? `<section class="card nudge"><div><h2>${NOW.name}, paused</h2><p>${mmss(R.totalOf(NOW.P) - spent())} left. It is waiting where you left it.</p></div><div class="nudge-acts"><button class="btn btn-fire" onclick="stretchOn()">Carry on</button><button class="btn btn-ghost" onclick="stretchAway()">Throw away</button></div></section>` : ''}
  <div class="seg stx-mins" role="group" aria-label="How long">${R.LENGTHS.map((n) => `<button class="seg-btn${n === mins() ? ' active' : ''}" aria-pressed="${n === mins()}" onclick="stretchMins(${n})">${n} min</button>`).join('')}</div>
  <div class="stx-cols"><div>
  ${top.l.length ? `<section class="card stx-top"><div class="stx-pic" aria-hidden="true">${muscleFigure(w.length ? w : ['back', 'hamstrings', 'glutes'], 'var(--fire)', true)}</div><div><h2>${w.length ? 'What you trained' : 'Whole body'}</h2><p class="dim">${w.length ? `${words(w)}. ` : ''}${plural(top.l.length, 'stretch').replace(/stretchs/, 'stretches')}, about ${about(top.l)} min</p><button class="btn ${wait ? 'btn-secondary' : 'btn-fire'} btn-lg" onclick="${w.length ? 'stretchTrained()' : "stretchOpen('whole')"}">See it</button></div></section>` : '<p class="dim">Every stretch is something you never want, or leans on what hurts.</p>'}
  <section class="card list-card"><h2>Routines</h2>${R.ROUTINES.filter((r) => w.length || r.id !== 'whole').map(row).join('')}</section>
  </div><div>
  <section class="card"><h2>Pick muscles</h2><div class="stx-mus">${MUSCLE_GROUPS.filter((g) => R.forMuscles([g.id]).length).map((g) => `<button class="mt${_pick.includes(g.id) ? ' is-on' : ''}" aria-pressed="${_pick.includes(g.id)}" onclick="stretchPick('${g.id}')">${muscleFigure(g.id)}<span class="mt-name">${g.label}</span></button>`).join('')}</div>
    <button class="btn btn-secondary btn-lg w100" id="stx-make" onclick="stretchMake()"${_pick.length ? '' : ' disabled'}>${_pick.length ? `Stretch ${words(_pick).toLowerCase()}` : 'Tap the ones that feel tight'}</button></section>
  <button class="sec-link" onclick="stretchAll()">Every stretch, foam rolling too</button>
  </div></div>
</div>`;
}
const redraw = () => { const el = $('page-stretch'); if (el?.classList.contains('active')) el.innerHTML = renderStretch(); };
const again = (sel) => { redraw(); document.querySelector(sel)?.focus({ preventScroll: true }); };
window.stretchMins = (n) => { if (!R.LENGTHS.includes(n)) return; state.settings.stretchMins = n; save(); cue('select'); if ($('stretch-go')) { _open = made(_open); $('stretch-go').querySelector('.modal-body').innerHTML = bodyHTML(); redraw(); document.querySelector('#stretch-go .stx-mins .active')?.focus({ preventScroll: true }); } else again('.stx-mins .active'); };
window.stretchPick = (m) => { if (!label(m)) return; const i = _pick.indexOf(m); if (i < 0) _pick.push(m); else _pick.splice(i, 1); cue('select'); again(`.stx-mus .mt:nth-child(${MUSCLE_GROUPS.filter((g) => R.forMuscles([g.id]).length).findIndex((g) => g.id === m) + 1})`); };
window.stretchMake = () => { if (_pick.length) openGo({ ms: [..._pick] }); };
window.stretchTrained = () => openGo({ ms: worked() });
window.stretchOpen = (id) => { if (R.ROUTINES.some((r) => r.id === id)) openGo({ id }); };
window.stretchAll = () => { window.navigate('library'); window.libStretches?.(); };
/** From anywhere that knows which muscles were just worked; none opens the page. */
window.stretchFor = (groups) => { const ms = muscles(groups); window.navigate('stretch'); if (ms.length) setTimeout(() => openGo({ ms }), 60); };

// ── ONE ROUTINE ──
const doseOf = (m) => `${m.sec} sec${m.sides > 1 ? ' each side' : ''}`;
const bodyHTML = () => {
  const o = _open, sore = [...new Set((R.ROUTINES.find((r) => r.id === o.id)?.l || R.forMuscles(o.ms || [])).map((id) => R.soreFor(id, state.hurts)).filter(Boolean))];
  let at = ''; const rows = o.l.map((m) => { const here = R.atOf(m.id), head = here !== at ? `<h3 class="brief-h">${R.AT[here]}</h3>` : ''; at = here; return `${head}<button class="ex-row" onclick="openExDetail('${m.id}')">${thumb(m.id)}<span class="ex-row-main"><span class="ex-row-name">${EXERCISES[m.id].name}</span><span class="ex-row-sub">${EXERCISES[m.id].muscle || label(R.POOL[m.id][2][0])}</span></span><span class="ex-row-n">${doseOf(m)}</span></button>`; }).join('');
  return `<div class="seg stx-mins" role="group" aria-label="How long">${R.LENGTHS.map((n) => `<button class="seg-btn${n === mins() ? ' active' : ''}" aria-pressed="${n === mins()}" onclick="stretchMins(${n})">${n} min</button>`).join('')}</div>
    ${o.l.length ? `<p class="dim fs14">${plural(o.l.length, 'stretch').replace(/stretchs/, 'stretches')}, about ${about(o.l)} min. ${o.id === 'before' ? 'Keep moving, easy at first.' : 'As far as it pulls, never as far as it hurts.'}${sore.length ? ' Without the ones that lean on what hurts.' : ''}</p>${rows}` : '<p>Nothing is left: these are ones you never want, or they lean on what hurts.</p>'}
    ${o.l.some((m) => m.id === 'fx_Hamstring_Stretch') ? '<p class="dim fs13">Have a belt or a towel at hand.</p>' : ''}
    <div class="snd-row"><div><div class="snd-name">Say it out loud</div><div class="snd-note">The next stretch and when to change sides, so you need not look</div></div><button class="switch" role="switch" aria-checked="${setting('voice')}" aria-label="Say it out loud" onclick="stretchVoice()"><i></i></button></div>`;
};
function openGo(o) { _open = made(o); sheet({ id: 'stretch-go', title: _open.name, body: bodyHTML(), foot: `<button class="btn btn-fire btn-lg w100" onclick="stretchStart()"${_open.l.length ? '' : ' disabled'}>Start</button>` }); }
window.stretchVoice = () => { state.settings.voice = !setting('voice'); save(); cue('select'); const b = document.querySelector('#stretch-go .switch'); b?.setAttribute('aria-checked', String(state.settings.voice)); if (state.settings.voice) speak('I will tell you when to change sides'); };
window.stretchStart = () => { const o = _open; if (o?.l.length) begin({ name: o.id ? o.name : `Stretch: ${o.name.toLowerCase()}`, id: `stretch-${o.id || o.ms.join('-')}`, l: o.l }); };
window.stretchRun = (...a) => stretchRun(...a);
/** A list from elsewhere: one stretch from its page, one done before, a day of Project 500. */
export function stretchRun(id, name, list, more = null) {
  const two = (x) => /switch (sides|legs)|other (side|leg|arm)|changing sides|each leg/i.test((EXERCISES[x]?.cues || []).join(' '));
  begin({ id, name, l: R.fromList(list.filter((e) => Object.hasOwn(EXERCISES, e?.id)), isTimedMove, two), more });
}

// ── RUNNING ──
const KEEP = 'fitness_forge_active_stretch';
let NOW = null, OVER = null, _iv = 0;
const spent = (r = NOW) => Math.max(0, ((r.pausedAt ?? Date.now()) - r.t0 - r.pausedMs) / 1000);
function keep() { try { if (!NOW) localStorage.removeItem(KEEP); else { const { P, idx, kept, ...r } = NOW; localStorage.setItem(KEEP, JSON.stringify({ ...r, seen: spent() })); } } catch { /* it still runs */ } }
function readDraft() {
  let d; try { d = JSON.parse(localStorage.getItem(KEEP) || 'null'); } catch { return null; }
  const fin = (v) => typeof v === 'number' && Number.isFinite(v), int = (v, lo, hi, x) => (fin(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : x);
  const l = (Array.isArray(d?.l) ? d.l : []).filter((m) => typeof m?.id === 'string' && Object.hasOwn(EXERCISES, m.id)).slice(0, 30).map((m) => ({ id: m.id, sides: m.sides === 2 ? 2 : 1, sec: int(m.sec, 15, 120, 30), ...(m.mv ? { mv: true } : {}) }));
  if (!l.length || !fin(d.t0) || d.t0 > Date.now() || Date.now() - d.t0 > 24 * 3600e3) return null;
  const p5 = d.more?.p500, more = /^\d{4}-\d\d-\d\d$/.test(p5?.date) ? { p500: { date: p5.date, tpl: /^\w{1,30}$/.test(p5.tpl) ? p5.tpl : null, week: int(p5.week, 0, 99, 0) } } : null;
  const P = R.phases(l), r = { id: /^[\w-]{1,120}$/.test(d.id) ? d.id : 'stretch', name: cleanText(String(d.name ?? ''), 80) || 'Stretch', l, more, P, t0: d.t0, pausedAt: fin(d.pausedAt) ? d.pausedAt : null, pausedMs: fin(d.pausedMs) ? Math.max(0, d.pausedMs) : 0, skips: (Array.isArray(d.skips) ? d.skips : []).filter((n) => Number.isInteger(n) && n >= 0 && n < P.length), idx: -1 };
  // Over long ago, with nobody there: it waits where it was last seen.
  if (r.pausedAt == null && spent(r) > R.totalOf(P) + 600) r.pausedAt = r.t0 + r.pausedMs + int(d.seen, 0, R.totalOf(P) - 1, 0) * 1000;
  return spent(r) >= R.totalOf(P) && r.pausedAt != null ? null : r;
}
async function begin({ id, name, l, more = null }) {
  if (live()) { toast('Finish your workout first'); return; }
  if (!l.length) { toast('There is nothing in it to do'); return; }
  if (NOW && !await sure(`Throw away the one you paused? ${NOW.name}, ${mmss(R.totalOf(NOW.P) - spent())} left.`, 'Throw away')) return;
  window.closeSheet('stretch-go'); document.querySelector('.session-summary-toast')?.remove();
  NOW = { id, name, l, more, P: R.phases(l), t0: Date.now(), pausedAt: null, pausedMs: 0, skips: [], idx: -1 }; OVER = null; cue('start'); keep(); show();
}
window.stretchOn = () => { if (!NOW) return; if (live()) { toast('Finish your workout first'); return; } if (NOW.pausedAt != null) resume(); show(); };
window.stretchAway = async () => { if (!NOW || !await sure('Throw it away? Nothing from it is kept.', 'Throw away')) return; NOW = null; keep(); redraw(); };
function resume() { NOW.pausedMs += Date.now() - NOW.pausedAt; NOW.pausedAt = null; acquireWakeLock(); keep(); }

function show() {
  if ($('stretch-on')) return;
  const el = document.createElement('div'); el.id = 'stretch-on'; el.className = 'ho-on'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', NOW.name); el._back = document.activeElement; el._title = document.title;
  el.innerHTML = `<header class="gp-top"><button class="btn btn-ghost" onclick="stretchPause()">Leave</button><span class="ho-at"></span><button class="btn btn-ghost" onclick="stretchFinish()">Finish</button></header><div class="gp-bar"><i></i></div>
    <div class="ho-main"><button class="ho-pic" aria-label="How to do it"></button><div class="ho-say"><h2></h2><p class="ho-side"></p><p class="ho-next"></p></div>
      <div class="it-ring-wrap"><svg class="it-ring" viewBox="0 0 240 240" aria-hidden="true">${tickMask('stx-ticks')}<g mask="url(#stx-ticks)"><circle cx="120" cy="120" r="108" class="it-track"/><circle cx="120" cy="120" r="108" class="it-arc" pathLength="1" stroke-dasharray="1"/></g></svg><div class="it-center" role="timer" aria-live="off"><div class="it-phase label"></div><div class="it-time display"></div><div class="ho-left"></div></div></div></div>
    <footer class="gp-foot stx-foot"><button class="btn btn-secondary btn-lg" onclick="stretchBack()" aria-label="Back to the one before">Back</button><button class="btn btn-secondary btn-lg" id="stx-hold" onclick="stretchHold()">Pause</button><button class="btn btn-secondary btn-lg" onclick="stretchSkip()">Next</button></footer>`;
  document.body.append(el); document.body.style.overflow = 'hidden'; if (NOW.pausedAt == null) acquireWakeLock();
  NOW.idx = -1; document.addEventListener('keydown', keys, true); clearInterval(_iv); _iv = setInterval(tick, 200); tick(); el.querySelector('#stx-hold')?.focus({ preventScroll: true });
}
function shut() {
  const el = $('stretch-on'); clearInterval(_iv); if (!el) return;
  clearQueue(); releaseWakeLock(); document.removeEventListener('keydown', keys, true); document.body.style.overflow = ''; document.title = el._title; el.remove(); window.refreshCurrentPage?.();
  if (el._back?.isConnected) el._back.focus?.({ preventScroll: true });
}
function keys(e) {
  if (document.querySelector('.modal-overlay:not(.is-leaving)')) return; const el = $('stretch-on'); if (!el) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (OVER) window.stretchClose(); else window.stretchPause(); return; }
  if (e.code === 'Space' && !OVER && e.target.tagName !== 'BUTTON') { e.preventDefault(); window.stretchHold(); }
  if (e.key !== 'Tab') return;
  const f = [...el.querySelectorAll('button')].filter((b) => b.offsetParent), at = f.indexOf(document.activeElement); if (!f.length) return;
  if (at < 0 || (e.shiftKey ? at === 0 : at === f.length - 1)) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); }
}
const WORD = { prep: 'Get into place', hold: 'Hold', move: 'Keep moving', switch: 'Change sides' };
const sideOf = (m, p) => (m.sides < 2 ? 'Both sides at once' : p.kind === 'switch' ? 'Now the other side' : p.side === 2 ? 'Second side' : 'First side');
function tick() {
  if (!NOW || OVER) return; const el = $('stretch-on'), t = spent(), i = R.phaseAt(NOW.P, t); if (!el) return;
  if (i >= NOW.P.length) { finish(true); return; }
  const p = NOW.P[i], m = NOW.l[p.move], held = NOW.pausedAt != null, left = p.start + p.dur - t, set = (sel, v) => { const x = el.querySelector(sel); if (x.textContent !== v) x.textContent = v; };
  if (i !== NOW.idx) {
    const late = NOW.idx < 0 && i > 0; NOW.idx = i; const at = R.atOf(m.id), was = p.move ? R.atOf(NOW.l[p.move - 1].id) : '';
    if (!held && !late) { cue(p.kind === 'prep' ? 'rest' : p.kind === 'switch' ? 'transition' : 'go'); if (p.kind === 'prep') speak(`${p.move ? 'Next' : 'First'}, ${nameOf(m.id)}.${at && at !== was ? ` ${R.AT[at]}.` : ''}`); else if (p.kind === 'switch') speak('Change sides'); else speak(p.kind === 'hold' ? 'Hold' : 'Go'); }
    el.dataset.kind = p.kind;
    const pic = el.querySelector('.ho-pic'); if (pic.dataset.id !== m.id) { pic.dataset.id = m.id; pic.innerHTML = loopHTML(EXERCISES[m.id] ? m.id : ''); pic.classList.toggle('is-photo', !pic.querySelector('video')); pic.setAttribute('aria-label', `How to do ${nameOf(m.id)}`); pic.onclick = () => window.openExDetail(m.id); }
    const nx = NOW.l[p.move + 1]; set('h2', nameOf(m.id)); set('.ho-side', p.kind === 'prep' ? [R.AT[at], m.sides > 1 ? 'one side, then the other' : ''].filter(Boolean).join(', ') : sideOf(m, p).replace('Both sides at once', ' ')); set('.ho-next', nx ? `Then ${nameOf(nx.id).toLowerCase()}` : 'The last one'); set('.ho-at', `${p.move + 1} of ${NOW.l.length}`);
  }
  set('.it-phase', held ? 'Paused' : WORD[p.kind]); set('.it-time', mmss(left)); set('.ho-left', `${mmss(R.totalOf(NOW.P) - t)} left`); el.classList.toggle('is-paused', held);
  el.querySelector('.it-arc').style.strokeDashoffset = String(Math.min(1, left / p.dur)); el.querySelector('.gp-bar i').style.width = `${((100 * t) / R.totalOf(NOW.P)).toFixed(1)}%`;
  const b = el.querySelector('#stx-hold'), say = held ? 'Resume' : 'Pause'; if (b.textContent !== say) { b.textContent = say; b.classList.toggle('btn-fire', held); b.classList.toggle('btn-secondary', !held); }
  const title = `${mmss(left)} ${held ? 'Paused' : WORD[p.kind]} · Forge`; if (document.title !== title) document.title = title;
  if (Date.now() - (NOW.kept || 0) > 5000) { NOW.kept = Date.now(); keep(); }
}
window.stretchHold = () => { if (!NOW || OVER) return; cue('select'); if (NOW.pausedAt == null) { NOW.pausedAt = Date.now(); releaseWakeLock(); try { speechSynthesis?.cancel(); } catch { /* none */ } keep(); } else resume(); tick(); };
window.stretchPause = () => { if (OVER) { window.stretchClose(); return; } if (NOW && NOW.pausedAt == null) NOW.pausedAt = Date.now(); keep(); shut(); };
// The clock is moved, so what is left stays true. Next is the next stretch, both sides.
const jump = (to) => { NOW.t0 -= (to - spent()) * 1000 + (to > spent() ? 1 : 0); };
window.stretchSkip = () => { if (!NOW || OVER) return; const t = spent(), i = R.phaseAt(NOW.P, t), p = NOW.P[i]; if (!p) return; NOW.P.forEach((x, k) => { if (k >= i && x.move === p.move && !NOW.skips.includes(k)) NOW.skips.push(k); }); const nx = NOW.P.find((x) => x.move === p.move + 1); jump(nx ? nx.start : R.totalOf(NOW.P)); cue('select'); keep(); tick(); };
// To its beginning; within its first seconds, to the one before.
window.stretchBack = () => { if (!NOW || OVER) return; const t = spent(), i = R.phaseAt(NOW.P, t), p = NOW.P[i]; if (!p) return; const from = NOW.P.find((x) => x.move === p.move), to = p.kind === 'prep' && p.move ? NOW.P.find((x) => x.move === p.move - 1) : from; NOW.skips = NOW.skips.filter((k) => NOW.P[k].move < to.move); NOW.t0 += (t - to.start) * 1000; NOW.idx = -1; cue('select'); keep(); tick(); };
window.stretchFinish = async () => {
  if (!NOW || OVER) return; const was = NOW;
  if (!R.doneIn(NOW.P, NOW.l, spent(), NOW.skips).length) { if (await sure('Stop here? Nothing has been done yet, so nothing is kept.', 'Stop') && NOW === was) { NOW = null; keep(); shut(); } return; }
  if (await sure('Finish here? What you have done is kept.', 'Finish') && NOW === was && !OVER) finish(false);
};
function finish(all) {
  const r = NOW, total = R.totalOf(r.P), did = R.doneIn(r.P, r.l, Math.min(spent(r), total), r.skips), ended = Math.min(Date.now(), r.t0 + r.pausedMs + total * 1000); clearQueue(); clearInterval(_iv); releaseWakeLock();
  if (!did.length) { NOW = null; keep(); hush(); shut(); toast('Every stretch was skipped, so nothing was saved'); return; }
  const skipped = r.skips.reduce((a, k) => a + r.P[k].dur, 0), sec = Math.max(30, Math.min(spent(r), total) - skipped), m = Math.max(1, Math.round(sec / 60)), streak = { ...state.streak };
  const by = new Map(); for (const x of did) by.set(x.id, [...(by.get(x.id) || []), ...x.secs]);      // done twice is one stretch with more sets
  const s = { id: Date.now(), workoutId: r.id, workoutLabel: r.name, workoutType: 'mobility', ...(r.more || {}), date: new Date(ended).toISOString(), durationMinutes: m, totalVolume: 0, prExIds: [], notes: '',
    exercises: [...by].map(([id, secs]) => ({ exId: id, exName: EXERCISES[id].name, muscle: EXERCISES[id].muscle || '', targetSets: secs.length, targetReps: `${secs[0]}s`, timed: true, sets: secs.map((n, i) => ({ setNum: i + 1, weight: 0, reps: 0, seconds: n, timed: true, completed: true })) })) };
  logSession(s); const ok = saveOk();
  if (ok) { window.dispatchEvent(new CustomEvent('forge:session-saved', { detail: { session: s } })); updateStreak(); NOW = null; keep(); }
  else { state.sessions = state.sessions.filter((x) => x.date !== s.date); state.workoutLog = state.workoutLog.filter((x) => x.date !== s.date); NOW.pausedAt ??= Math.min(Date.now(), ended - 1000); keep(); }
  OVER = { date: s.date, streak }; if (!all || Date.now() - ended > 15000) cue('finish'); else ring(); if (all) speak('All done');
  const el = $('stretch-on'); if (!el) return; document.title = el._title; delete el.dataset.kind; const n = did.length;
  el.innerHTML = `<div class="gp-main gp-over"><p class="dim">${r.name}</p><h2 tabindex="-1">${m} min</h2><p>${n === r.l.length ? `All ${plural(n, 'stretch')}`.replace(/stretchs/, 'stretches') : `${n} of ${r.l.length} stretches`} done</p>
    <p class="dim fs13" role="status">${ok ? 'Saved to your workouts.' : 'Not saved: storage is full. Back up in Settings, then finish again.'}</p>${ok ? '<div class="gp-links"><button class="sec-link" onclick="stretchUnsave()">Do not keep it</button></div>' : ''}</div>
    <footer class="gp-foot"><button class="btn btn-fire btn-lg" onclick="stretchClose()">Done</button></footer>`;
  el.querySelector('h2').focus({ preventScroll: true });
}
window.stretchClose = () => { hush(); OVER = null; shut(); };
window.stretchUnsave = () => { const o = OVER; if (!o) return; const undo = deleteWorkout(o.date), now = state.streak; state.streak = o.streak; save(); window.stretchClose(); toast('Not kept', { action: { label: 'Undo', fn: () => { undo?.(); state.streak = now; save(); window.refreshCurrentPage?.(); } } }); };
document.addEventListener('visibilitychange', () => {
  if (!NOW || OVER || !$('stretch-on')) return; keep(); if (!document.hidden || NOW.pausedAt != null) { clearQueue(); if (!document.hidden) tick(); return; }
  const t = spent(); queueCues(NOW.P.map((p, i) => { const nx = NOW.P[i + 1]; return [!nx ? 'alarm' : nx.kind === 'prep' ? 'rest' : nx.kind === 'switch' ? 'transition' : 'go', p.start + p.dur - t]; }).filter(([, s]) => s > 0));
});
addEventListener('pagehide', () => { if (NOW) keep(); });
NOW = readDraft();
if (NOW && NOW.pausedAt == null) setTimeout(() => { if (!NOW) return; if (state.onboarded && state.program && !live()) show(); else window.stretchPause(); }, 0);
else if (!NOW) keep();
window.stretchForget = () => { NOW = null; };      // everything deleted
