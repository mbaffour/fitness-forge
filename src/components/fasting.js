// ═══════════════════════════════════════════
//   FITNESS FORGE — Fasting
//   Log → Fasting: one fast at a time against the clock, a weekly plan of low
//   days (5:2), and every fast there has been.
// ═══════════════════════════════════════════

import { state, save, startFast, endFast, cancelFast, moveFastStart, updateFast, removeFast, nutritionDay, localDateStr } from '../store.js';
import { pageHeader, sheet, toast, sure, tickMask, dayWord, clockWord, spanWord } from './ui.js';
import { cue } from './feedback.js';

const PROTOCOLS = [
  { id: '12:12', fastHours: 12 },
  { id: '16:8',  fastHours: 16 },
  { id: '18:6',  fastHours: 18 },
  { id: '20:4',  fastHours: 20 },
  { id: 'OMAD',  fastHours: 23, name: 'One meal' },
  { id: '5:2',   fastHours: 0, weekly: true },
];
const R = 108, C = 2 * Math.PI * R, H = 36e5, HOLD = 'fastEndNow';
let _sel = null, _n = 20;
const byId = (id) => PROTOCOLS.find((p) => p.id === id);
const nameOf = (id) => byId(id)?.name || id;
// The one used last, until another is picked.
const picked = () => byId(_sel) || (!state.fastingLog.length && state.settings.fasting52Days?.length ? byId('5:2') : byId(state.fastingLog[0]?.protocol)) || byId('16:8');
const refresh = () => window.refreshCurrentPage?.();
const small = (w) => w.replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase());
// "today at 11:00 AM", "tomorrow at …", "Tue, Dec 22 at …"
const at = (t) => `${localDateStr(new Date(t)) === localDateStr(new Date(Date.now() + 864e5)) ? 'tomorrow' : small(dayWord(t))} at ${clockWord(t)}`;
const hours = (f) => (Number(f.actualHours) || 0) * 60;

// ── THE PAGE ────────────────────────────────────────────────────────────────
export function renderFasting() {
  return `${pageHeader('Fasting')}<div class="dy-cols"><div class="dy-col">${state.activeFast ? runningHTML() : idleHTML()}</div>${historyHTML()}</div>`;
}
function idleHTML() {
  const p = picked(), last = state.fastingLog[0];
  return `<section class="card fa-idle">${last ? `<p class="fa-last">Your last fast was <b>${spanWord(hours(last))}</b>${last.endTime ? `, ending ${at(last.endTime)}` : ''}.</p>` : '<p class="fa-last">Start a fast and this counts down to its end, then keeps how long each one was.</p>'}
  <div class="snd-chips" role="group" aria-label="Protocol">${PROTOCOLS.map((x) => `<button class="seg-btn${x === p ? ' active' : ''}" aria-pressed="${x === p}" onclick="setFastProtocol('${x.id}')">${nameOf(x.id)}</button>`).join('')}</div>
  ${p.weekly ? weekHTML() : `<p class="fa-about">Fast for ${p.fastHours} hours, eat within ${24 - p.fastHours === 1 ? 'one' : 24 - p.fastHours}. Started now, it ends ${at(Date.now() + p.fastHours * H)}.</p><button class="btn btn-fire btn-lg w100" onclick="toggleFast()">Start fast</button>`}</section>`;
}
// 5:2 is a week, not a clock: two days with little food, the rest as usual.
function weekHTML() {
  const on = state.settings.fasting52Days || [], D = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], now = (new Date().getDay() + 6) % 7, ate = Math.round(nutritionDay().calories);
  return `<p class="fa-about">Two days a week of about 500 kcal, the others as usual. Tap your low days.</p>
  <div class="fa-week" role="group" aria-label="Low days">${D.map((d, i) => `<button class="${on.includes(i) ? 'is-on' : ''}" aria-pressed="${on.includes(i)}" aria-label="${d}" onclick="toggle52Day(${i})">${d.slice(0, 3)}</button>`).join('')}</div>
  <p class="fa-today">${on.length ? (on.includes(now) ? `Today is a low day${ate ? `, with ${ate.toLocaleString()} kcal logged so far` : ''}.` : `Your next low day is ${D[[1, 2, 3, 4, 5, 6, 7].map((k) => (now + k) % 7).find((k) => on.includes(k))]}.`) : 'No low days picked yet.'}</p>`;
}
function now() {
  const f = state.activeFast, t0 = Date.parse(f.startTime), plan = f.plannedHours * H, gone = Math.max(0, Date.now() - t0), done = gone >= plan;
  return { f, t0, end: t0 + plan, done, part: plan ? Math.min(1, gone / plan) : 1, big: spanWord(done ? Math.floor(gone / 6e4) : Math.ceil((plan - gone) / 6e4)) };
}
function runningHTML() {
  const x = now();
  return `<section class="card fa-run${x.done ? ' is-done' : ''}" data-done="${x.done}"><div class="fa-ring"><svg viewBox="0 0 240 240" aria-hidden="true">${tickMask('fa-ticks')}<g mask="url(#fa-ticks)"><circle cx="120" cy="120" r="${R}" class="it-track"/><circle cx="120" cy="120" r="${R}" class="fa-arc" transform="rotate(-90 120 120)" style="stroke-dasharray:${C.toFixed(1)};stroke-dashoffset:${(C * (1 - x.part)).toFixed(1)}"/></g></svg>
    <div class="it-center" role="timer"><b class="big-n" id="fa-n">${x.big}</b><span>${x.done ? 'fasted' : 'left'}</span></div></div>
  <h2>${x.done ? `Reached ${at(x.end)}` : `Ends ${at(x.end)}`}</h2><p>${nameOf(x.f.protocol)}, started ${at(x.t0)}</p>
  ${x.done ? '<button class="btn btn-fire btn-lg w100" onclick="fastEndNow()">End fast</button>' : `<button class="btn btn-secondary btn-lg w100" data-hold="${HOLD}" data-hold-ask="End the fast early?" data-hold-yes="End it">Hold to end early</button>`}
  <div class="fa-links"><button class="sec-link" onclick="fastStartEdit()">Change start time</button><button class="sec-link" onclick="cancelActiveFast()">Discard</button></div></section>`;
}
function historyHTML() {
  const log = state.fastingLog; if (!log.length) return '';
  return `<section class="card list-card dy-list"><div class="card-head"><h2>Your fasts</h2><span>${log.length === 1 ? '1 fast' : `${log.filter((f) => f.completed).length} of ${log.length} reached`}</span></div>${log.slice(0, _n).map((f) => `<button class="ex-row" onclick="fastEdit(${f.id})"><span class="ex-row-main"><span class="ex-row-name">${dayWord(f.startTime || f.date) || 'No date'}</span><span class="ex-row-sub">${[f.startTime && f.endTime ? `${clockWord(f.startTime)} to ${clockWord(f.endTime)}` : '', nameOf(f.protocol)].filter(Boolean).join(' · ')}</span></span>
    <span class="ex-row-n"><b>${spanWord(hours(f))}</b></span><span class="fa-tick" ${f.completed ? 'role="img" aria-label="Goal reached">✓' : '>'}</span></button>`).join('')}
  ${log.length > _n ? `<button class="sec-link dy-other" onclick="fastMore()">Show ${Math.min(40, log.length - _n)} more</button>` : ''}</section>`;
}
window.fastMore = () => { _n += 40; refresh(); };

// Only the figure and the arc move, so nothing under a finger is replaced.
export function scheduleFastingTimer() {
  clearInterval(window._fastTimerInterval);
  if (!state.activeFast) return;
  window._fastTimerInterval = setInterval(() => {
    const el = document.querySelector('#page-fasting.active .fa-run');
    if (!el || !state.activeFast) return clearInterval(window._fastTimerInterval);
    const x = now(), n = document.getElementById('fa-n');
    if (String(x.done) !== el.dataset.done) return refresh();
    if (n.textContent !== x.big) n.textContent = x.big;
    el.querySelector('.fa-arc').style.strokeDashoffset = (C * (1 - x.part)).toFixed(1);
  }, 1000);
}

// ── STARTING AND ENDING ─────────────────────────────────────────────────────
window.setFastProtocol = (id) => { if (!byId(id) || state.activeFast) return; _sel = id; cue('select'); refresh(); };
window.fastEndNow = () => {
  const was = state.activeFast && { ...state.activeFast }, e = endFast(); if (!e) return;
  cue(e.completed ? 'milestone' : 'select'); refresh();
  toast(`Fast of ${spanWord(hours(e))} kept`, { type: 'green', action: { label: 'Undo', fn: () => { removeFast(e.id); state.activeFast = was; save(); refresh(); } } });
};
window.toggleFast = () => {
  if (state.activeFast) return window.fastEndNow();
  const p = picked(); if (p.weekly) return;
  startFast(p.id, p.fastHours); cue('start'); refresh();
};
window.cancelActiveFast = async () => {
  if (!state.activeFast) return;
  if (!await sure('Discard this fast? It will not be added to your history.', 'Discard')) return;
  cancelFast(); refresh();
};
window.toggle52Day = (i) => {
  const d = state.settings.fasting52Days || [];
  state.settings.fasting52Days = d.includes(i) ? d.filter((x) => x !== i) : [...d, i].sort();
  save(); cue('select'); refresh();
  document.querySelectorAll('.fa-week button')[i]?.focus({ preventScroll: true });
};

// ── PUTTING ONE RIGHT ───────────────────────────────────────────────────────
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const when = (id, label, t) => { const d = t ? new Date(t) : null; return `<div class="pa-form dy-pair"><label class="pa-f"><span>${label}</span><input class="input" type="date" id="${id}-d" max="${localDateStr()}" value="${d ? localDateStr(d) : ''}"></label><label class="pa-f"><span>At</span><input class="input" type="time" id="${id}-t" aria-label="${label} at" value="${d ? hm(d) : ''}"></label></div>`; };
const read = (id) => { const d = document.getElementById(`${id}-d`).value, t = document.getElementById(`${id}-t`).value; return d && t ? new Date(`${d}T${t}`).getTime() : NaN; };
const bad = (t, id) => { document.getElementById('fa-bad').textContent = t; document.getElementById(id)?.focus(); cue('error'); };
const BAD = '<p class="pa-bad" id="fa-bad" role="alert"></p>';
window.fastStartEdit = () => { if (state.activeFast) sheet({ id: 'fast-start', title: 'When did it start?', width: 420, body: when('fs', 'Started', state.activeFast.startTime) + BAD, foot: '<button class="btn btn-fire btn-lg w100" onclick="fastStartSave()">Save</button>' }); };
window.fastStartSave = () => {
  const t = read('fs');
  if (!(t <= Date.now())) return bad('Pick a time that has already been.', 'fs-t');
  if (t < Date.now() - 10 * 864e5) return bad('That is more than ten days ago.', 'fs-d');
  moveFastStart(t); window.closeSheet('fast-start'); cue('select'); refresh();
};
let _id = null;
window.fastEdit = (id) => {
  const f = state.fastingLog.find((x) => x.id === id); if (!f) return; _id = id;
  sheet({ id: 'fast-one', title: 'Edit this fast', width: 420, body: `<p class="dim fs14">${nameOf(f.protocol)}${f.plannedHours ? `, a goal of ${spanWord(f.plannedHours * 60)}` : ''}</p>${when('fb', 'Started', f.startTime)}${when('fe', 'Ended', f.endTime)}${BAD}<button class="set-link pa-del" onclick="fastDelete()">Delete this fast</button>`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="fastSave()">Save</button>' });
};
window.fastSave = () => {
  const start = read('fb'), end = read('fe');
  if (!Number.isFinite(start)) return bad('Enter when it started.', 'fb-t');
  if (!(end <= Date.now())) return bad('Enter an end that has already been.', 'fe-t');
  if (end <= start) return bad('It has to end after it started.', 'fe-t');
  if (end - start > 10 * 864e5) return bad('That is longer than ten days. Check the dates.', 'fb-d');
  const undo = updateFast(_id, { start, end }); window.closeSheet('fast-one'); cue('select'); refresh();
  toast('Fast changed', { type: 'green', action: { label: 'Undo', fn: () => { undo?.(); refresh(); } } });
};
window.fastDelete = () => {
  const undo = removeFast(_id); if (!undo) return;
  window.closeSheet('fast-one'); cue('select'); refresh();
  toast('Fast deleted', { action: { label: 'Undo', fn: () => { undo(); refresh(); } } });
};
