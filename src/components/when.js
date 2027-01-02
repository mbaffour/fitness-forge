// ═══════════════════════════════════════════
//   FITNESS FORGE — When the week is not like the others
//   Moving one workout for one week, time away (with other kit, or none), and
//   having no fixed days. Kept in `state.when`, worked out in
//   engine/week-plan.js. The plan itself is never changed from here.
// ═══════════════════════════════════════════

import { nowAt } from '../engine/zones.js';
import { state, setWhen, setWhenWeek, localDateStr } from '../store.js';
import { LOCATION_PRESETS } from '../data/exercises.js';
import { WEEK, addOff, dayIndex, doneThisWeek, keyOf, mondayOf, moveDay, offOn, isResting, placesFor } from '../engine/week-plan.js';
import { runNow } from './programs.js';
import { cue } from './feedback.js';
import { icon, sheet, toast } from './ui.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const at = (key) => new Date(`${key}T12:00:00`), plus = (key, n) => { const d = at(key); d.setDate(d.getDate() + n); return keyOf(d); };
const say = (key, o = { weekday: 'long' }) => at(key).toLocaleDateString('en-US', o), SHORT = { month: 'short', day: 'numeric' };
const again = () => window.refreshCurrentPage?.();
const undoable = (msg, undo) => { cue('select'); again(); toast(msg, { action: { label: 'Undo', fn: () => { undo(); again(); } } }); };
// "until Sunday" within a week, a date after that.
export const untilText = (key) => (key === localDateStr() ? 'today' : key < plus(localDateStr(), 7) ? say(key) : say(key, { month: 'long', day: 'numeric' }));

// ── ONE WORKOUT, ANOTHER DAY, THIS WEEK ONLY ──
let _move = null;   // { kind: 'plan', day, monday } or { kind: 'run', key, monday }
function places() {
  const today = localDateStr();
  if (_move.kind === 'plan') return placesFor(state.program.splitDays, state.when, _move.monday, _move.day, { today, done: doneThisWeek(state.program.splitDays, state.sessions, state.workoutLog, _move.monday) });
  const r = runNow(), on = state.when?.weeks?.[_move.monday]?.on || r.on;
  return WEEK.map((_, i) => ({ i, key: plus(_move.monday, i) })).filter((d) => d.key !== _move.key && d.key >= today && !on.includes(d.i) && !isResting(state.when, d.key) && !(d.key === today && r.doneToday));
}
function openMove(title, name) {
  const l = places(), row = (d) => `<button class="log-row" onclick="moveGo(${d.i})"><span class="ex-row-main"><span class="ex-row-name">${d.key === localDateStr() ? 'Today' : say(d.key)}</span><span class="ex-row-sub">${d.with || (d.cardio && !d.past) ? `Trades places with ${esc(d.with?.label || d.cardio)}` : d.cardio ? `In place of ${esc(d.cardio)}` : 'Free'}</span></span><span class="ex-row-n">${say(d.key, SHORT)}</span></button>`;
  sheet({ id: 'move', title, width: 480, body: `${l.length ? `<p class="dim fs14">Only for this week. Your plan stays as it is.</p><div class="mv-list">${l.map(row).join('')}</div>` : '<p class="pg-lead">No day is free in the rest of that week.</p>'}
    <div class="mv-more"><button class="set-link" onclick="moveSkip()">Leave it out this week</button><button class="set-link" onclick="closeSheet('move');offOpen()">I am away for a few days</button></div>`, onClose: () => { _move = null; } });
  _move.name = name;
}
window.moveOpen = (day, week = 0) => {
  const slot = (state.program?.splitDays || []).find((d) => d.day === day); if (!slot) return;
  _move = { kind: 'plan', day, monday: plus(mondayOf(nowAt()), week ? 7 : 0) }; openMove(`Move ${esc(slot.label)}`, slot.label);
};
window.moveRun = (key) => { const r = runNow(); if (!r || !/^\d{4}-\d\d-\d\d$/.test(key)) return; _move = { kind: 'run', key, monday: mondayOf(at(key)) }; openMove(`Move ${say(key)}’s workout`, 'Workout'); };
window.moveGo = (i) => {
  const m = _move, d = m && places().find((x) => x.i === i); if (!d) return;
  const undo = m.kind === 'plan' ? setWhenWeek(m.monday, { order: moveDay(state.when, m.monday, m.day, i) }) : setWhenWeek(m.monday, { on: [...(state.when?.weeks?.[m.monday]?.on || runNow().on).filter((x) => x !== dayIndex(at(m.key))), i] });
  window.closeSheet('move'); window.closeSheet('sched'); undoable(`${m.name} moved to ${d.key === localDateStr() ? 'today' : say(d.key)}`, undo);
};
window.moveSkip = () => {
  const m = _move; if (!m) return;
  const wk = state.when?.weeks?.[m.monday], undo = m.kind === 'plan' ? setWhenWeek(m.monday, { skip: [...new Set([...(wk?.skip || []), m.day])] }) : setWhenWeek(m.monday, { on: (wk?.on || runNow().on).filter((x) => x !== dayIndex(at(m.key))) });
  window.closeSheet('move'); window.closeSheet('sched'); undoable(m.kind === 'plan' ? `${m.name} left out this week` : 'Left out. That session comes next time.', undo);
};
window.moveBack = (day, week = 0) => { const monday = plus(mondayOf(nowAt()), week ? 7 : 0); window.closeSheet('sched'); undoable('Back in this week', setWhenWeek(monday, { skip: (state.when?.weeks?.[monday]?.skip || []).filter((d) => d !== day) })); };

// ── NO FIXED DAYS ──
export const looseRow = (on, call) => `<div class="snd-row"><div><div class="snd-name">No fixed days</div><div class="snd-note">Workouts come in order, on whatever day you train</div></div><button class="switch" role="switch" aria-checked="${on}" aria-label="No fixed days" onclick="${call}"><i></i></button></div>`;

// ── TIME AWAY ──
let O = null;   // { from, to, kit: 'no' | a preset's id | a saved gym's number }
const kits = () => [['no', 'Not training'], ...LOCATION_PRESETS.map((l) => [l.id, l.label]), ...(state.gymProfiles || []).map((g) => [Number(g.id), g.name])];
const spanText = (o) => (o.from === o.to ? say(o.from, SHORT) : `${say(o.from, SHORT)} to ${say(o.to, SHORT)}`);
const coming = () => (state.when?.off || []).filter((o) => o.to >= localDateStr());
const goodDates = () => /^\d{4}-\d\d-\d\d$/.test(O.from) && /^\d{4}-\d\d-\d\d$/.test(O.to) && O.to >= O.from && O.to <= plus(O.from, 365) && O.from >= plus(localDateStr(), -21);
function offBody() {
  const today = localDateStr(), sunday = plus(mondayOf(nowAt()), 6), chip = (on, label, call) => `<button class="seg-btn${on ? ' active' : ''}" aria-pressed="${on}" onclick="${call}">${label}</button>`, is = (a, z) => O.from === a && O.to === z;
  const l = coming();
  return `${l.length ? `<div class="mv-list mv-off">${l.map((o) => `<div class="log-row"><span class="ex-row-main"><span class="ex-row-name">${spanText(o)}</span><span class="ex-row-sub">${o.items ? `Training, ${esc(o.place || 'other kit').toLowerCase()}` : o.place === 'baby' ? 'After the birth, until your check' : 'Not training'}</span></span><button class="btn btn-secondary btn-sm" onclick="offDrop('${o.from}')">Remove</button></div>`).join('')}</div><h3 class="brief-h">Another one</h3>` : ''}
  <div class="snd-chips" role="group" aria-label="When">${chip(is(today, today), 'Today', `offSet('${today}', '${today}')`)}${today < sunday ? chip(is(today, sunday), 'Until Sunday', `offSet('${today}', '${sunday}')`) : ''}${chip(is(plus(sunday, 1), plus(sunday, 7)), 'Next week', `offSet('${plus(sunday, 1)}', '${plus(sunday, 7)}')`)}</div>
  <div class="mv-dates"><label class="pa-f"><span class="brief-h">First day</span><input class="input" type="date" id="off-from" value="${O.from}" min="${plus(today, -21)}" onchange="offSet(this.value, null)"></label><label class="pa-f"><span class="brief-h">Last day</span><input class="input" type="date" id="off-to" value="${O.to}" min="${O.from}" onchange="offSet(null, this.value)"></label></div>
  <h3 class="brief-h">What you will train with</h3><div class="snd-chips" role="group" aria-label="What you will train with">${kits().map(([id, l]) => chip(O.kit === id, esc(l), `offKit(${typeof id === 'number' ? id : `'${id}'`})`)).join('')}</div>
  <p class="keep-note" aria-live="polite">${!goodDates() ? (O.from < plus(today, -21) ? 'Pick a first day within the last three weeks.' : 'The last day has to come after the first.') : O.kit === 'no' ? 'Nothing is planned on these days and nothing counts as missed. Your plan and your streaks wait.' : 'Your workouts stay, changed to fit what is there.'}${state.p500?.status === 'active' ? ' Project 500 has its own pause, under Setup.' : ''}</p>`;
}
function offDraw() {
  const el = document.querySelector('#off .modal-body'); if (!el) return; const f = document.activeElement, key = f?.id ? `#${f.id}` : null, call = f?.getAttribute?.('onclick');
  el.innerHTML = offBody(); document.querySelector('#off .btn-fire').disabled = !goodDates();
  (key ? el.querySelector(key) : [...el.querySelectorAll('button')].find((b) => b.getAttribute('onclick') === call))?.focus({ preventScroll: true });
}
window.offOpen = () => {
  const today = localDateStr(), now = offOn(state.when, today); O = { from: now ? plus(now.to, 1) : today, to: now ? plus(now.to, 1) : today, kit: 'no' };
  sheet({ id: 'off', title: 'Time away', width: 480, body: offBody(), foot: '<button class="btn btn-fire btn-lg w100" onclick="offSave()">Save</button>', onClose: () => { O = null; } });
};
window.offSet = (from, to) => { if (!O) return; if (from != null) O.from = from; if (to != null) O.to = to; if (to == null && O.to < O.from) O.to = O.from; offDraw(); };
window.offKit = (id) => { if (!O || !kits().some(([k]) => k === id)) return; O.kit = id; cue('select'); offDraw(); };
window.offSave = () => {
  if (!O || !goodDates()) return;
  const items = O.kit === 'no' ? null : typeof O.kit === 'number' ? state.gymProfiles.find((g) => Number(g.id) === O.kit).items : LOCATION_PRESETS.find((l) => l.id === O.kit).items;
  const x = { from: O.from, to: O.to, items: items ? [...items] : null, place: items ? kits().find(([k]) => k === O.kit)[1] : '' }, undo = setWhen({ off: addOff(state.when?.off, x) });
  window.closeSheet('off'); undoable(`${x.items ? 'Training away' : 'Away'}, ${spanText(x)}`, undo);
};
// Taken out from now on: what is over stays, so the streak it kept is kept.
const drop = (from) => { const y = plus(localDateStr(), -1); return setWhen({ off: (state.when?.off || []).flatMap((o) => (o.from !== from ? [o] : o.from <= y ? [{ ...o, to: y < o.to ? y : o.to }] : [])) }); };
window.offDrop = (from) => { const undo = drop(from); undoable('Removed', () => { undo(); offDraw(); }); offDraw(); };
window.offBack = () => { const o = offOn(state.when, localDateStr()); if (o) undoable('Your plan is back on', drop(o.from)); };
export const offLine = () => { const o = coming()[0]; if (o?.place === 'baby') return ''; return o ? `${icon('luggage')}<span>${o.items ? `Training away, ${esc(o.place).toLowerCase()}` : 'Away'}, ${spanText(o)}</span>` : ''; };
