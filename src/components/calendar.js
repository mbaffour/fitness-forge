// ═══════════════════════════════════════════
//   FITNESS FORGE — Your workouts in your phone's own calendar
//   A website cannot remind anyone reliably; a calendar can. `calOpen()` makes
//   a file of the sessions still to come, from the weekly schedule or from the
//   program being run. Nothing is sent anywhere.
// ═══════════════════════════════════════════

import { nowAt } from '../engine/zones.js';
import { state, save, localDateStr } from '../store.js';
import { getProgram } from '../data/programs.js';
import { daysOf } from './programs.js';
import { prescribedSession } from './program-tools.js';
import { EXERCISES } from '../data/exercises.js';
import { estMinutes } from '../engine/session-fit.js';
import { WEEK, daysFrom, dayIndex, mondayOf, phaseOfWeek, doneThisWeek, weekSlots, isResting } from '../engine/week-plan.js';
import { makeICS, queueDays, isTime } from '../engine/ics.js';
import { programProfile } from './program-coach.js';
import { deliver } from './photo-share.js';
import { sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const LEADS = [[null, 'None'], [0, 'At the time'], [15, '15 minutes'], [60, 'An hour']];
const plus = (key, n) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let C = null;   // the sheet: { from: 'week'|'program', days: [0–6], time, before, weeks, cardio }

const running = () => { const gp = state.goalProgram, prog = gp && getProgram(gp.id); return prog?.sessions?.length ? { gp, prog } : null; };
const listText = (list) => list.map((e) => { const x = EXERCISES[e.id]; return x ? `${x.name}: ${parseInt(e.sets) || 3} × ${e.reps}` : ''; }).filter(Boolean).join('\n');

// What is still to do in the program, in order.
function programLeft() {
  const { gp, prog } = running(), done = new Set(gp.done || []), prof = programProfile(state.profile || {}, state.bodyLog || []), out = [];
  for (let w = 1; w <= prog.weeks; w++) prog.sessions.forEach((_, i) => { if (done.has(`w${w}d${i}`)) return; const s = prescribedSession(prog, i, w, prof); if (s) out.push({ uid: `${prog.id}-w${w}d${i}`, w, title: s.label, list: s.exercises }); });
  return out;
}
function weekLeft() {
  const p = state.program, total = p.totalWeeks || 16, monday = mondayOf(nowAt()), today = localDateStr(), slots = p.splitDays || [], done = doneThisWeek(slots, state.sessions, state.workoutLog, monday), out = [];
  const start = p.weekOf > monday ? p.weekOf : monday; if (p.ended) return out;
  let wk = null;
  for (let w = state.currentWeek, k = 0; w <= total; w++, k++) for (const i of WEEK.keys()) {
    const mon = plus(start, k * 7), slot = (i ? wk : (wk = weekSlots(slots, state.when, mon, mon === monday ? done : {})))[i], date = slot.key; if (date < today || slot.off || (slot.type === 'strength' && !slot.open)) continue;
    if (slot.type === 'strength') { const plan = p.phaseWorkouts?.[`phase${phaseOfWeek(w, total)}`]?.[slot.day]; if (plan?.exercises?.length) out.push({ uid: `week-${date}`, date, week: k, title: plan.label || slot.label, list: plan.exercises }); }
    else if (slot.type === 'cardio' && C.cardio) out.push({ uid: `cardio-${date}`, date, week: k, title: slot.label || 'Cardio', min: 40 });
  }
  return out;
}
// The sessions of the chosen source, dated, for as many weeks as asked.
function events() {
  const today = localDateStr();
  const list = C.from === 'program' ? (() => { const l = programLeft(), same = daysOf(running().gp, running().prog).join() === [...C.days].sort((a, b) => a - b).join(), on = queueDays(l.length, C.days, today, (key, i) => !isResting(state.when, key) && (same && state.when?.weeks?.[mondayOf(new Date(`${key}T12:00:00`))]?.on || C.days).includes(i)), end = plus(today, C.weeks * 7); return l.map((s, i) => ({ ...s, date: on[i] })).filter((s) => s.date && s.date < end); })() : weekLeft().filter((s) => s.week < C.weeks);
  const url = `${location.origin}${location.pathname}#dashboard`;
  // One that would have started already today is not worth a reminder.
  const now = Date.now();
  return list.filter((s) => Date.parse(`${s.date}T${C.time}`) > now).map((s) => ({ uid: s.uid, date: s.date, time: C.time, min: s.min || estMinutes(s.list), title: s.title, notes: `${s.list ? `${listText(s.list)}\n\n` : ''}Planned in Fitness Forge. The app has today's version.`, url }));
}
const chips = (name, items, now, key) => `<h3 class="brief-h">${name}</h3><div class="snd-chips" role="group" aria-label="${name}">${items.map(([v, l]) => `<button class="seg-btn${v === now ? ' active' : ''}" aria-pressed="${v === now}" onclick="calSet('${key}', ${JSON.stringify(v).replace(/"/g, '&quot;')})">${l}</button>`).join('')}</div>`;
const when = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
function body() {
  const run = running(), hasWeek = !!state.program?.splitDays?.length, cardio = C.from === 'week' && state.program.splitDays.some((d) => d.type === 'cardio'), list = events();
  return `${run && hasWeek ? chips('Which workouts', [['program', esc(run.prog.name)], ['week', 'My weekly schedule']], C.from, 'from') : ''}
  ${C.from === 'program' ? `<h3 class="brief-h">Days</h3><div class="day-pick" role="group" aria-label="Days">${WEEK.map((d, i) => `<button class="${C.days.includes(i) ? 'is-on' : ''}" aria-pressed="${C.days.includes(i)}" aria-label="${d}" onclick="calDay(${i})">${d.slice(0, 3)}</button>`).join('')}</div>` : ''}
  <label class="pa-f cal-time"><span class="brief-h">Time</span><input class="input" type="time" id="cal-time" value="${C.time}" onchange="calSet('time', this.value)"></label>
  ${chips('Reminder before', LEADS, C.before, 'before')}
  ${chips('How far ahead', [[4, '4 weeks'], [8, '8 weeks'], [52, 'All of it']], C.weeks, 'weeks')}
  ${cardio ? `<div class="snd-row"><div class="snd-name">Cardio days too</div><button class="switch" role="switch" aria-checked="${C.cardio}" aria-label="Cardio days too" onclick="calSet('cardio', ${!C.cardio})"><i></i></button></div>` : ''}
  <p class="keep-note" id="cal-say" aria-live="polite">${list.length ? `${plural(list.length, 'workout')}, the first on ${when(list[0].date)}.` : C.from === 'program' && !C.days.length ? 'Pick at least one day.' : 'Nothing left to add.'}</p>
  <p class="dim fs14">Your calendar keeps its own copy, so it does not follow later changes. If it asks where to put them, choose a new calendar: then they are easy to take out together.</p>`;
}
function draw() {
  const el = document.querySelector('#cal .modal-body'); if (!el) return;
  const f = document.activeElement, sel = f?.getAttribute?.('onclick') || (f?.id && `#${f.id}`);
  el.innerHTML = body(); document.querySelector('#cal .btn-fire').disabled = !events().length;
  if (sel) (sel[0] === '#' ? el.querySelector(sel) : [...el.querySelectorAll('button')].find((b) => b.getAttribute('onclick') === sel || b.getAttribute('onclick').split(',')[0] === sel.split(',')[0] && b.matches('.switch')))?.focus({ preventScroll: true });
}
window.calOpen = (from) => {
  const run = running(), kept = state.settings.calendar || {}; if (!run && !state.program?.splitDays?.length) return; if (!run && state.when?.none) return toast('No workouts are planned. Put them back in Training days first.');
  const n = run?.prog.sessions.length || 3, plan = (state.program?.splitDays || []).filter((d) => d.type === 'strength').map((d) => WEEK.indexOf(d.day));
  const by = run ? daysOf(run.gp, run.prog) : null;
  C = { from: run && (from === 'program' || (from !== 'week' && run.gp.main)) ? 'program' : state.program?.splitDays?.length ? 'week' : 'program',
    days: by ? by : plan.length === n ? plan : n > 6 ? [0, 1, 2, 3, 4, 5, 6] : n === 1 ? [dayIndex(nowAt())] : daysFrom(n, 0).map((d) => WEEK.indexOf(d)),
    time: isTime(kept.time) ? kept.time : '18:00', before: LEADS.some(([v]) => v === kept.before) ? kept.before : 60, weeks: 4, cardio: false };
  sheet({ id: 'cal', title: 'Add to your calendar', width: 520, body: body(), foot: '<button class="btn btn-fire btn-lg w100" onclick="calSave()">Add to calendar</button>', onClose: () => { C = null; } });
  document.querySelector('#cal .btn-fire').disabled = !events().length;
};
window.calSet = (key, v) => {
  if (!C) return;
  if (key === 'time' && !isTime(v)) return draw();
  if ({ from: ['week', 'program'].includes(v), time: true, before: LEADS.some(([x]) => x === v), weeks: [4, 8, 52].includes(v), cardio: typeof v === 'boolean' }[key]) C[key] = v;
  cue('select'); draw();
};
window.calDay = (i) => { if (!C) return; C.days = C.days.includes(i) ? C.days.filter((d) => d !== i) : [...C.days, i]; cue('select'); draw(); };
window.calSave = async () => {
  const list = C && events(); if (!list?.length) return;
  state.settings.calendar = { time: C.time, before: C.before }; save();
  const name = C.from === 'program' ? running().prog.name : 'Fitness Forge', ics = makeICS(list, { name, before: C.before });
  if (await deliver(new Blob([ics], { type: 'text/calendar' }), 'workouts.ics')) { window.closeSheet('cal'); toast(`${plural(list.length, 'workout')} in the file. Open it to add them.`, { ms: 6000 }); }
};
