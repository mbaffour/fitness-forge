// ═══════════════════════════════════════════
//   FITNESS FORGE — Plans of your own, and sharing by link
//   Build a week, or start from a plan the app has; run it like any program
//   (the run itself is programs.js). Every change is stored as it is made.
//   A saved workout or a plan can be sent as a link: engine/share-link.js.
// ═══════════════════════════════════════════

import { state, save, savePlan, deletePlan, addCustomExercise, cleanCustomExercise, cleanText, saveWorkoutAs, getOwnedItems } from '../store.js';
import { EXERCISES, isTimedMove, isStretch, MUSCLE_GROUPS, PHASE_NAMES } from '../data/exercises.js';
import { getProgram } from '../data/programs.js';
import { estMinutes } from '../engine/session-fit.js';
import { setTargets, TRACKED, weekSets } from '../engine/muscle-progress.js';
import { encodeShare, decodeShare, codeIn } from '../engine/share-link.js';
import { exFacts, exRowsHTML, fitToday, forLogger, sessionFactsHTML, saveSession } from './session-view.js';
import { readWorkout, SURE } from '../engine/read-workout.js';
import { exThumbHTML } from './modal.js';
import { openPicker, closePicker } from './picker.js';
import { prescribedSession } from './program-tools.js';
import { icon, pageHeader, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const attr = (x) => String(x ?? '').replace(/[<>"&]/g, '');
const has = (id) => Object.hasOwn(EXERCISES, id);
const planOf = (id) => (id === 'main' ? mainPlan() : (state.myPlans || []).find((p) => p.id === id) || null);
const copy = (x) => JSON.parse(JSON.stringify(x));
const minutesOf = (p) => { const l = p.days.filter((d) => d.exercises.length).map((d) => estMinutes(d.exercises)); return l.length ? Math.round(l.reduce((a, x) => a + x, 0) / l.length / 5) * 5 : 0; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// ── THE PROGRAM THE APP WROTE ───────────────────────────────────────────────
// The same editor on the workouts of this phase. What is added, swapped or
// removed carries on into the phases after it; sets and reps are this one's.
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const phase = () => state.currentPhase || 1, phaseDays = (n) => state.program?.phaseWorkouts?.[`phase${n}`] || {};
function mainPlan() {
  const w = phaseDays(phase()), days = WEEKDAYS.filter((d) => Array.isArray(w[d]?.exercises)).map((d) => ({ key: d, label: w[d].label || d, exercises: strip(w[d].exercises) }));
  return days.length ? { id: 'main', name: 'Your workouts', weeks: state.program.totalWeeks || 16, easyEvery: 0, progress: 'double', rest: 90, days } : null;
}
function putMain(next) {
  const now = phaseDays(phase()), full = (e, was) => { const x = EXERCISES[e.id], o = was.find((y) => y.id === e.id); const f = { ...(o || { id: e.id, name: x.name, muscle: x.muscle }), sets: e.sets, reps: e.reps }; if (e.pair) f.pair = e.pair; else delete f.pair; return f; };
  for (const d of next.days) {
    const day = now[d.key]; if (!day) continue;
    const was = day.exercises, had = was.map((e) => e.id), has_ = d.exercises.map((e) => e.id), gone = had.filter((id) => !has_.includes(id)), come = has_.filter((id) => !had.includes(id));
    day.exercises = d.exercises.filter((e) => has(e.id)).map((e) => full(e, was));
    if (!gone.length && !come.length) continue;
    for (let n = phase() + 1; n <= 4; n++) {
      const l = phaseDays(n)[d.key]?.exercises; if (!Array.isArray(l)) continue;
      const swap = gone.length === 1 && come.length === 1;
      if (swap) { const at = l.findIndex((e) => e.id === gone[0]); if (at >= 0 && !l.some((e) => e.id === come[0])) { const e = d.exercises.find((x) => x.id === come[0]), timed = isTimedMove(e.id, EXERCISES[e.id]); l[at] = { id: e.id, name: EXERCISES[e.id].name, muscle: EXERCISES[e.id].muscle, sets: l[at].sets, reps: timed === /s$/.test(l[at].reps) ? l[at].reps : e.reps, ...(l[at].rest ? { rest: l[at].rest } : {}), ...(l[at].pair ? { pair: l[at].pair } : {}) }; } continue; }
      for (const id of gone) { const at = l.findIndex((e) => e.id === id); if (at >= 0 && l.length > 1) l.splice(at, 1); }
      for (const id of come) if (l.length < 20 && !l.some((e) => e.id === id)) l.push(full(d.exercises.find((e) => e.id === id), []));
    }
  }
  return save() ? next : null;
}
const put = (p) => (p.id === 'main' ? putMain(p) : savePlan(p));

let _edit = null, _menu = null, _back = null;   // plan id; 'day' or 'day-exercise'

export function renderMyPlans() {
  const p = _edit && planOf(_edit);
  return p ? editorHTML(p) : listHTML();
}
const rerender = () => { const el = document.getElementById('page-myplans'); if (el) el.innerHTML = renderMyPlans(); };

// ── THE LIST ────────────────────────────────────────────────────────────────
function listHTML() {
  const list = state.myPlans || [], run = state.goalProgram?.id;
  return `${pageHeader('My plans', { sub: 'Your own days, your own exercises' })}
  <div class="pl-top"><button class="btn btn-fire btn-lg" onclick="planNew()">Build a plan</button><button class="btn btn-secondary btn-lg" onclick="linkPaste()">Paste one</button></div>
  ${list.length ? `<div class="pl-list">${list.map((p) => {
    const all = p.days.flatMap((d) => d.exercises), on = run === p.id;
    return `<section class="card pl-card"><div class="saved-top"><div><h2 class="ex-row-name pl-name">${p.name}</h2><div class="ex-row-sub">${plural(p.weeks, 'week')} · ${plural(p.days.length, 'day')} a week${all.length ? ` · about ${minutesOf(p)} min` : ''}</div></div>
      ${on ? '<button class="btn btn-secondary" onclick="navigate(\'programs\')">Open</button>' : `<button class="btn btn-secondary" onclick="planStart('${p.id}')" ${all.length ? '' : 'disabled'}>Start</button>`}</div>
      ${on ? '<div class="pl-on">✓ You are on this plan</div>' : ''}${all.length ? sessionFactsHTML(all) : '<p class="dim fs14">No exercises yet.</p>'}
      <div class="saved-acts"><button class="sec-link" onclick="planEdit('${p.id}')">Edit</button>${all.length ? `<button class="sec-link" onclick="planSend('${p.id}')">Send link</button>` : ''}<button class="sec-link" onclick="planCopy('${p.id}')">Copy</button><button class="sec-link" onclick="planDelete('${p.id}')">Delete</button></div></section>`;
  }).join('')}</div>` : `<section class="card"><h2 class="ex-row-name" style="font-size:1rem">How it works</h2><ul class="pl-how"><li>Name your days and pick the exercises, sets and reps.</li><li>The app works out the weights, tells you when to add more, and shows the next session on Today.</li><li>Or open any plan under Programs and make it yours.</li></ul></section>`}`;
}

window.planNew = () => {
  const mine = Object.values(state.program?.phaseWorkouts?.[`phase${state.currentPhase || 1}`] || {}).filter((d) => d?.exercises?.length).length;
  const row = (t, n, call) => `<button class="pl-from" onclick="${call}"><span><b>${t}</b><small>${n}</small></span>${icon('chevron-right')}</button>`;
  sheet({ id: 'plan-new', title: 'Build a plan', body: `
  ${row('Start empty', 'Three days to fill in', "planFrom('empty')")}
  ${mine ? row('From my current workouts', `The ${mine} days of your current plan`, "planFrom('mine')") : ''}
  ${(state.savedWorkouts || []).length ? row('From my saved workouts', `${plural(Math.min(7, state.savedWorkouts.length), 'day')}, one for each`, "planFrom('saved')") : ''}
  ${row('From one of the app’s programs', 'Open it there and choose Make it mine', "closeSheet('plan-new');navigate('programs')")}` });
};
const strip = (list) => list.filter((e) => has(e.id)).map((e) => ({ id: e.id, sets: parseInt(e.sets) || 3, reps: cleanText(e.reps, 20), ...(e.pair ? { pair: e.pair } : {}) }));
window.planFrom = (what) => {
  let p = { name: 'My plan', weeks: 8, easyEvery: 0, progress: 'double', rest: 90, days: ['Day 1', 'Day 2', 'Day 3'].map((label) => ({ label, exercises: [] })) };
  if (what === 'mine') {
    const w = state.program?.phaseWorkouts?.[`phase${state.currentPhase || 1}`] || {};
    p.days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].filter((d) => w[d]?.exercises?.length).map((d) => ({ label: w[d].label || d, exercises: strip(w[d].exercises) }));
  } else if (what === 'saved') { p.days = state.savedWorkouts.slice(0, 7).map((w) => ({ label: w.name, exercises: strip(w.exercises) })); p.name = 'My workouts'; }
  else if (what !== 'empty') {
    const g = getProgram(what); if (!g) return;
    p = { ...p, name: `${g.name}, mine`, weeks: g.weeks, easyEvery: g.deloadEvery || 0, progress: ['linear', 'lifts'].includes(g.overload) ? 'linear' : 'double', rest: g.restSeconds || 90, days: g.sessions.map((s, i) => ({ label: s.label, exercises: strip(prescribedSession(g, i, 1, { level: 'advanced' }).exercises) })) };
  }
  const saved = savePlan(p);
  if (!saved) return toast('There is room for 20 plans. Delete one you no longer use.', { type: 'danger' });
  window.closeSheet('plan-new'); cue('select');
  _edit = saved.id; _menu = null;
  window.navigate('myplans'); rerender(); window.scrollTo(0, 0);
};
// `at` is an exercise or a weekday to open on.
window.planEdit = (id, at = null) => {
  _edit = planOf(id) ? id : null; _menu = null; _back = id === 'main' ? (document.querySelector('.page.active')?.id.slice(5) || 'workout') : null;
  const i = _edit && at ? planOf(id).days.findIndex((d) => d.key === at || d.exercises.some((e) => e.id === at)) : -1, k = i >= 0 ? planOf(id).days[i].exercises.findIndex((e) => e.id === at) : -1;
  if (k >= 0) _menu = `${i}-${k}`;
  window.navigate('myplans'); rerender(); window.scrollTo(0, 0);
  if (i >= 0) document.querySelector(k >= 0 ? '#page-myplans .pl-ex [aria-expanded="true"]' : `#pl-day-${i}`)?.scrollIntoView({ block: k >= 0 ? 'center' : 'start' });
};
window.planDone = () => { const to = _back; _edit = null; _menu = null; _back = null; rerender(); if (to) window.navigate(to); window.scrollTo(0, 0); };
window.planCopy = (id) => { const p = planOf(id); if (!p) return; const c = savePlan({ ...copy(p), id: null, name: `${p.name} copy` }); if (!c) return toast('There is room for 20 plans.', { type: 'danger' }); rerender(); };
window.planDelete = (id) => { const undo = deletePlan(id); if (!undo) return; _edit = null; rerender(); toast('Plan deleted', { action: { label: 'Undo', fn: () => { undo(); rerender(); } } }); };
window.planStart = (id) => {
  const on = state.goalProgram, p = planOf(id); if (!p) return;
  const go = () => { _edit = null; window.programStart(id); window.navigate('programs'); };
  const cur = on && on.id !== id && getProgram(on.id);
  if (!cur) return go();
  sheet({ id: 'plan-swap', title: `Start ${p.name}?`, body: `<p>You are on ${cur.name}, with ${plural((on.done || []).length, 'session')} done. Starting this one ends it. Your workouts stay in your history.</p>`, foot: `<button class="btn btn-fire btn-lg w100" onclick="planSwapGo()">Start ${p.name}</button>` });
  window.planSwapGo = () => { window.closeSheet('plan-swap'); go(); };
};

// ── THE EDITOR ──────────────────────────────────────────────────────────────
const EASY = [[0, 'None'], [4, 'Every 4th week'], [6, 'Every 6th week']], REST = [60, 90, 120, 180];
const chips = (label, items, now, call) => `<h3 class="brief-h">${label}</h3><div class="snd-chips" role="group" aria-label="${label}">${items.map(([v, l]) => `<button class="seg-btn${v === now ? ' active' : ''}" aria-pressed="${v === now}" onclick="${call(v)}">${l}</button>`).join('')}</div>`;
function editorHTML(p) {
  if (p.id === 'main') return `<div class="pl-edit"><div class="pl-head"><button class="sec-link" onclick="planDone()">${icon('chevron-left')} Back</button></div>
  <div><h1 class="page-title">Your workouts</h1><p class="page-sub">${phase() < 4 ? `The ${PHASE_NAMES[phase() - 1].toLowerCase()} phase. What you add, swap or remove carries on into the next phases; sets and reps are for this one.` : 'The last phase of your program.'}</p></div>
  <div id="pl-sets">${setsHTML(p)}</div>
  ${p.days.map((d, i) => dayHTML(p, d, i)).join('')}
  <div class="pl-end"><button class="btn btn-secondary btn-lg w100" onclick="daysSheet()">Change days</button><button class="btn btn-fire btn-lg w100" onclick="planDone()">Done</button></div></div>`;
  return `<div class="pl-edit"><div class="pl-head"><button class="sec-link" onclick="planDone()">${icon('chevron-left')} My plans</button></div>
  <h1 class="page-title sr-only">Edit ${p.name}</h1>
  <input class="input pl-title" value="${attr(p.name)}" maxlength="60" aria-label="Plan name" oninput="planSet('name', this.value)">
  <details class="card pl-sets pl-set"${document.querySelector('.pl-set')?.open ? ' open' : ''}><summary><b>How it runs</b><span>${plural(p.weeks, 'week')}, ${p.easyEvery ? `easier every ${p.easyEvery}th` : 'no easier weeks'}, ${p.rest < 120 ? `${p.rest} sec` : `${p.rest / 60} min`} rest</span></summary><div class="pl-row"><span>Weeks</span>${stepper(p.weeks, 1, 52, 'planSet(\'weeks\', V)', 'weeks')}</div>
    ${chips('Easier week', EASY, p.easyEvery, (v) => `planSet('easyEvery', ${v})`)}
    ${chips('Getting stronger', [['double', 'More reps, then more weight'], ['linear', 'More weight every time']], p.progress, (v) => `planSet('progress', '${v}')`)}
    ${chips('Rest between sets', REST.concat(REST.includes(p.rest) ? [] : [p.rest]).sort((a, b) => a - b).map((s) => [s, s < 120 ? `${s} sec` : `${s / 60} min`]), p.rest, (v) => `planSet('rest', ${v})`)}</details>
  <div id="pl-sets">${setsHTML(p)}</div>
  ${p.days.map((d, i) => dayHTML(p, d, i)).join('')}
  ${p.days.length < 7 ? `<button class="btn btn-secondary btn-lg w100" onclick="planDay('add')">${icon('plus')} Add a day</button>` : ''}
  <div class="pl-end"><button class="btn btn-fire btn-lg w100" onclick="planDone()">Done</button></div></div>`;
}
const stepper = (v, lo, hi, call, name) => `<span class="pl-step"><button aria-label="Fewer ${name}" onclick="${call.replace('V', v - 1)}" ${v <= lo ? 'disabled' : ''}>−</button><b>${v}</b><button aria-label="More ${name}" onclick="${call.replace('V', v + 1)}" ${v >= hi ? 'disabled' : ''}>+</button></span>`;

// Hard sets a week for each muscle, against the range for this person.
function setsHTML(p) {
  const all = p.days.flatMap((d) => d.exercises); if (!all.length) return '';
  const now = Date.now(), done = weekSets([{ date: new Date(now).toISOString(), exercises: all.map((e) => ({ exId: e.id, sets: Array(e.sets).fill({ completed: true }) })) }], now - 1000), goal = setTargets(state.profile || {}, p.days.length);
  const rows = TRACKED.map((g) => ({ g, label: MUSCLE_GROUPS.find((x) => x.id === g).label, n: Math.floor(done[g] || 0), lo: goal[g][0], hi: goal[g][1] })), low = rows.filter((r) => r.n < r.lo), high = rows.filter((r) => r.n > r.hi * 1.25);
  const names = (l) => l.map((r) => r.label.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const say = !low.length ? 'Every muscle gets enough' : low.length > 6 ? 'Most muscles need more' : `Light on ${names(low)}`;
  return `<details class="card pl-sets"${document.querySelector('.pl-sets')?.open ? ' open' : ''}><summary><b>Sets a week</b><span>${say}${high.length ? `. A lot for ${names(high)}` : ''}</span></summary>
  ${rows.map((x) => `<div class="sets-row"><span>${x.label}</span><i class="sets-bar"><u class="${x.n >= x.lo ? 'full' : ''}" style="width:${Math.min(100, (x.n / x.hi) * 100).toFixed(0)}%"></u><s style="left:${((x.lo / x.hi) * 100).toFixed(0)}%"></s></i><b>${x.n}<small> of ${x.lo}–${x.hi}</small></b></div>`).join('')}
  <p class="dim fs13" style="margin-top:10px">A muscle that helps counts half. The mark is where most of the benefit starts for your level and goal.</p></details>`;
}

const RANGES = ['3–5', '5–8', '6–10', '8–12', '10–15', '15–20'], HOLDS = ['20s', '30s', '45s', '60s'];
const same = (a, b) => String(a).replace(/-/g, '–') === String(b).replace(/-/g, '–');
function dayHTML(p, d, i) {
  const open = _menu === `${i}`;
  let html = '';
  d.exercises.forEach((e, k) => {
    const next = d.exercises[k + 1], prev = d.exercises[k - 1], first = e.pair && next?.pair === e.pair, second = e.pair && prev?.pair === e.pair, key = `${i}-${k}`, name = EXERCISES[e.id]?.name || 'An exercise', timed = EXERCISES[e.id]?.timed || /s$/.test(e.reps), opts = timed ? HOLDS : RANGES;
    html += `${first ? '<div class="ex-pair pl-pair"><span class="ex-pair-tag">Superset: one set of each, then rest</span>' : ''}
    <div class="pl-ex"><button class="pl-ex-open" onclick="openExDetail('${e.id}')">${exThumbHTML({ ...(EXERCISES[e.id] || {}), id: e.id })}<span class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${exFacts(e.id)}</span></span></button>
      <button class="sx-more" aria-label="More for ${name}" aria-expanded="${_menu === key}" onclick="planMenu('${key}')">${icon('ellipsis')}</button>
      <div class="pl-nums"><span class="pl-num"><span>Sets</span>${stepper(e.sets, 1, 10, `planEx(${i},${k},'sets',V)`, `sets of ${name}`)}</span><label class="pl-num"><span>${timed ? 'Hold' : 'Reps'}</span><select onchange="planEx(${i},${k},'reps',this.value)" aria-label="Reps of ${name}">${(opts.some((r) => same(r, e.reps)) ? opts : [e.reps, ...opts]).map((r) => `<option${same(r, e.reps) ? ' selected' : ''}>${attr(r)}</option>`).join('')}</select></label></div>
      ${_menu === key ? `<div class="sx-menu">${k ? `<button onclick="planMove(${i},${k},-1)">Move up</button>` : ''}${next ? `<button onclick="planMove(${i},${k},1)">Move down</button>` : ''}
        ${e.pair ? `<button onclick="planPair(${i},${k})">${icon('link-2')} Undo the superset</button>` : next && !next.pair ? `<button onclick="planPair(${i},${k})">${icon('link-2')} Superset with the next one</button>` : ''}
        <button onclick="planPick(${i},${k})">${icon('repeat-2')} Swap it</button><button class="is-danger" onclick="planDrop(${i},${k})">${icon('trash-2')} Remove</button></div>` : ''}</div>${second ? '</div>' : ''}`;
  });
  return `<section class="card pl-day" id="pl-day-${i}"><div class="pl-day-head">${d.key ? `<h2>${d.key}<span>${d.label}</span></h2></div>` : `<input class="input" value="${attr(d.label)}" maxlength="40" aria-label="Name of day ${i + 1}" oninput="planDay('name', ${i}, this.value)">
    <button class="sx-more" aria-label="More for ${attr(d.label)}" aria-expanded="${open}" onclick="planMenu('${i}')">${icon('ellipsis')}</button></div>`}
    ${open ? `<div class="sx-menu">${i ? `<button onclick="planDay('up', ${i})">Move up</button>` : ''}${i < p.days.length - 1 ? `<button onclick="planDay('down', ${i})">Move down</button>` : ''}${p.days.length < 7 ? `<button onclick="planDay('copy', ${i})">Copy this day</button>` : ''}${p.days.length > 1 ? `<button class="is-danger" onclick="planDay('drop', ${i})">${icon('trash-2')} Remove this day</button>` : ''}</div>` : ''}
    ${d.exercises.length ? `<div class="ex-row-sub">${plural(d.exercises.length, 'exercise')}, ${d.exercises.reduce((a, e) => a + e.sets, 0)} sets, about ${estMinutes(d.exercises)} min</div>` : ''}
    ${html}<button class="btn btn-secondary w100 pl-add" onclick="planPick(${i})">${icon('plus')} Add exercises</button></section>`;
}

// Change the plan being edited, store it, draw it again where it was.
function change(fn, { draw = true, undo = '' } = {}) {
  const p = planOf(_edit); if (!p) return;
  const before = copy(p), next = copy(p); if (fn(next) === false) return;
  const wk = p.id === 'main' && undo ? copy(state.program.phaseWorkouts) : null;
  if (!put(next)) return toast('Not saved: storage is full', { type: 'danger' });
  if (!draw) return;
  const at = document.activeElement?.getAttribute?.('aria-label'), y = window.scrollY;
  _menu = null; rerender(); window.scrollTo(0, y);
  if (at) [...document.querySelectorAll('#page-myplans [aria-label]')].find((x) => x.getAttribute('aria-label') === at)?.focus({ preventScroll: true });
  if (undo) toast(undo, { action: { label: 'Undo', fn: () => { if (wk) { state.program.phaseWorkouts = wk; save(); } else put(before); _edit = before.id; rerender(); } } });
}
window.planMenu = (k) => { _menu = _menu === k ? null : k; const y = window.scrollY; rerender(); window.scrollTo(0, y); document.querySelector('#page-myplans [aria-expanded="true"]')?.focus({ preventScroll: true }); };
window.planSet = (k, v) => {
  if (k === 'name') return change((p) => { p.name = v || 'My plan'; }, { draw: false });
  if (['weeks', 'easyEvery', 'progress', 'rest'].includes(k)) change((p) => { p[k] = v; });
};
window.planDay = (what, i, v) => {
  if (what === 'name') return change((p) => { if (p.days[i]) p.days[i].label = v; }, { draw: false });
  change((p) => {
    const d = p.days;
    if (what === 'add') d.push({ label: `Day ${d.length + 1}`, exercises: [] });
    else if (!d[i]) return false;
    else if (what === 'copy') d.splice(i + 1, 0, { ...copy(d[i]), label: `${d[i].label} 2`.slice(0, 40) });
    else if (what === 'drop') d.splice(i, 1);
    else { const j = i + (what === 'up' ? -1 : 1); if (!d[j]) return false; [d[i], d[j]] = [d[j], d[i]]; }
  }, { undo: what === 'drop' ? 'Day removed' : '' });
};
window.planEx = (i, k, what, v) => change((p) => { const e = p.days[i]?.exercises[k]; if (!e) return false; e[what] = v; });
window.planDrop = (i, k) => change((p) => { if (!p.days[i]?.exercises[k]) return false; p.days[i].exercises.splice(k, 1); }, { undo: 'Exercise removed' });
// Pairs only make sense side by side; one moved apart is a pair no more.
const settle = (l) => { l.forEach((e, k) => { if (e.pair && l[k - 1]?.pair !== e.pair && l[k + 1]?.pair !== e.pair) delete e.pair; }); };
window.planMove = (i, k, by) => change((p) => { const l = p.days[i]?.exercises; if (!l?.[k] || !l[k + by]) return false; [l[k], l[k + by]] = [l[k + by], l[k]]; settle(l); });
window.planPair = (i, k) => change((p) => { const l = p.days[i]?.exercises, e = l?.[k]; if (!e) return false; if (e.pair) { const n = e.pair; l.forEach((x) => { if (x.pair === n) delete x.pair; }); } else if (l[k + 1] && !l[k + 1].pair) e.pair = l[k + 1].pair = Math.max(0, ...l.map((x) => x.pair || 0)) + 1; else return false; });

// ── PICKING EXERCISES ───────────────────────────────────────────────────────
window.planPick = (i, k = null) => {
  const p = planOf(_edit), old = k == null ? null : p?.days[i]?.exercises[k]; if (!p?.days[i]) return;
  _menu = null;
  const day = () => planOf(_edit)?.days[i]?.exercises || [], g = old && EXERCISES[old.id]?.groups?.[0], used = new Set(day().map((e) => e.id));
  openPicker({ title: old ? `Instead of ${EXERCISES[old.id]?.name || 'this'}` : `Add to ${p.days[i].key || p.days[i].label}`, one: !!old, owned: getOwnedItems(), kind: old ? (isStretch({ id: old.id, ...EXERCISES[old.id] }) ? 'stretch' : g || 'all') : 'all', skip: old ? used : null,
    on: () => new Set(day().map((e) => e.id)), done: () => (day().length ? `Done, ${plural(day().length, 'exercise')}` : 'Done'),
    pick: (id) => {
      const next = copy(planOf(_edit)), l = next.days[i].exercises, at = l.findIndex((e) => e.id === id), ex = EXERCISES[id], timed = isTimedMove(id, ex);
      if (old) { l[k] = { ...l[k], id, reps: timed ? '30s' : /s$/.test(l[k].reps) ? '8–12' : l[k].reps }; put(next); cue('select'); return closePicker(); }
      if (at >= 0) { l.splice(at, 1); settle(l); } else if (l.length >= 20) return toast('Twenty exercises is as many as a day can hold.'); else l.push({ id, sets: 3, reps: timed ? '30s' : ex.type === 'isolation' ? '10–15' : '8–12' });
      put(next);
    },
    onClose: () => { const y = window.scrollY; rerender(); window.scrollTo(0, y); } });
};

// ── SENDING ─────────────────────────────────────────────────────────────────
async function send(x) {
  const ids = (x.exercises || x.days.flatMap((d) => d.exercises)).map((e) => e.id), custom = {};
  for (const id of ids) if (state.customExercises?.[id]) { const c = cleanCustomExercise(state.customExercises[id]); custom[id] = { name: c.name, muscle: c.muscle, groups: c.groups, requires: c.requires, type: c.type }; }
  const url = `${location.origin}${location.pathname}#add=${await encodeShare({ ...x, custom })}`;
  try { if (matchMedia('(pointer: coarse)').matches && navigator.share) { await navigator.share({ title: x.name, url }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); }
  catch { sheet({ id: 'link-copy', title: 'Copy this link', body: `<textarea class="input" rows="5" readonly aria-label="Link" onfocus="this.select()">${attr(url)}</textarea>` }); }
}
window.planSend = (id) => { const p = planOf(id); if (p) send({ kind: 'plan', ...copy(p), days: p.days.filter((d) => d.exercises.length) }); };
window.savedSend = (id) => { const w = (state.savedWorkouts || []).find((x) => x.id === id); if (w) send({ kind: 'workout', name: w.name, exercises: w.exercises }); };

// ── RECEIVING ───────────────────────────────────────────────────────────────
window.linkPaste = () => sheet({ id: 'link-paste', title: 'Paste a workout', body: `<p class="dim fs14">A link someone sent you, or a workout written out: a coach’s message, your notes, a page you found.</p><textarea class="input" id="link-in" rows="8" aria-label="Link or workout" placeholder="Day 1&#10;Bench press 3 x 8&#10;Dumbbell row 3 x 10&#10;Plank 3 x 30 sec" style="margin-top:10px" oninput="linkRead(this.value)"></textarea><p class="fs14" id="link-say" role="status"></p>`, foot: '<button class="btn btn-fire btn-lg w100" id="link-go" onclick="textShow()" disabled>Read it</button>' });
window.linkRead = async (v) => {
  const code = codeIn(v), say = document.getElementById('link-say');
  const go = document.getElementById('link-go');
  if (!code) {
    const x = _text = readWorkout(v, EXERCISES), n = x.days.reduce((a, d) => a + d.items.length, 0);
    if (go) go.disabled = !n;
    if (say) say.textContent = n ? `${plural(n, 'exercise')}${x.days.length > 1 ? ` over ${plural(x.days.length, 'day')}` : ''} found.` : v.trim().length > 12 ? 'No exercises found in that yet. Put each one on its own line, like Bench press 3 x 8.' : '';
    return;
  }
  if (!(await openShared(code)) && say) say.textContent = 'That link is damaged or incomplete. Ask for it again.';
};
// ── A WORKOUT AS TEXT ───────────────────────────────────────────────────────
// What was read is shown beside what was written, so a wrong guess is seen and
// put right before anything is kept.
let _text = null;
const LEAVE = 'leave';
window.textShow = () => {
  const x = _text; if (!x?.days.length) return;
  for (const d of x.days) for (const it of d.items) { it.id = it.found[0]?.score >= SURE ? it.found[0].id : null; if (/^\d+$/.test(it.reps) && it.id && isTimedMove(it.id)) it.reps += 's'; }
  const many = x.days.length > 1; window.closeSheet('link-paste');
  sheet({ id: 'text-read', title: 'Is this right?', width: 560, body: `<div id="text-body"></div>`,
    foot: many ? '<button class="btn btn-fire btn-lg w100" id="text-keep" onclick="textKeep()">Make it a plan</button>' : '<div class="ph-foot"><button class="btn btn-secondary btn-lg" id="text-go" onclick="textKeep(true)">Start now</button><button class="btn btn-fire btn-lg" id="text-keep" onclick="textKeep()">Save workout</button></div>' });
  textDraw();
};
function textDraw() {
  const x = _text, el = document.getElementById('text-body'); if (!el) return;
  const all = x.days.flatMap((d) => d.items), ask = all.filter((i) => !i.id).length, kept = all.filter((i) => i.id && i.id !== LEAVE).length;
  el.innerHTML = `<p class="dim fs14">${ask ? `${ask === 1 ? 'One needs' : `${ask} need`} you to pick. ` : ''}Weights are worked out for you. Any weight you wrote is not copied.</p>
  ${x.days.map((d, i) => `${x.days.length > 1 ? `<h3 class="brief-h">${attr(cleanText(d.label, 60))}</h3>` : ''}<div class="tx-list">${d.items.map((it, k) => `<div class="tx-row${it.id ? it.id === LEAVE ? ' is-left' : '' : ' is-ask'}"><small>${attr(cleanText(it.text, 90))}</small><div><select class="input" aria-label="Exercise for ${attr(cleanText(it.name, 60))}" onchange="textPick(${i}, ${k}, this.value)">${it.id ? '' : '<option value="" selected>Pick the closest</option>'}${it.found.map((f) => `<option value="${f.id}"${f.id === it.id ? ' selected' : ''}>${attr(EXERCISES[f.id].name)}</option>`).join('')}<option value="${LEAVE}"${it.id === LEAVE ? ' selected' : ''}>Leave it out</option></select><span>${it.sets} × ${attr(it.reps)}</span></div></div>`).join('')}</div>`).join('')}
  ${x.left.length ? `<details class="tx-left"><summary>${plural(x.left.length, 'line')} not used</summary>${x.left.map((l) => `<p>${attr(cleanText(l, 120))}</p>`).join('')}</details>` : ''}`;
  for (const id of ['text-keep', 'text-go']) { const b = document.getElementById(id); if (b) b.disabled = !kept || ask > 0; }
}
window.textPick = (i, k, id) => { const it = _text?.days[i]?.items[k]; if (!it) return; it.id = id === LEAVE || has(id) ? id : null; textDraw(); };
window.textKeep = (start = false) => {
  const x = _text; if (!x) return;
  const days = x.days.map((d) => ({ label: cleanText(d.label, 40), exercises: settled(d.items.filter((i) => i.id && i.id !== LEAVE).map((i) => ({ id: i.id, sets: i.sets, reps: cleanText(i.reps, 20), ...(i.pair ? { pair: i.pair } : {}) }))) })).filter((d) => d.exercises.length);
  if (!days.length) return;
  if (days.length > 1) {
    const p = savePlan({ name: 'Pasted plan', weeks: 8, easyEvery: 0, progress: 'double', rest: 90, days });
    if (!p) return toast('There is room for 20 plans. Delete one you no longer use.', { type: 'danger' });
    window.closeSheet('text-read'); window.planEdit(p.id); toast('Plan made. Give it a name, then start it.'); return;
  }
  const name = days[0].label && days[0].label !== 'Workout' ? days[0].label : 'Pasted workout';
  window.closeSheet('text-read');
  if (start) window.startActiveWorkout(`shared-${Date.now()}`, name, forLogger(fitToday(days[0].exercises).list), 'strength');
  else saveSession(name, days[0].exercises);
};
// The same lift twice, or half a superset left behind, is not a list to run.
function settled(l) { const seen = new Set(), out = l.filter((e) => !seen.has(e.id) && seen.add(e.id)); settle(out); return out; }

let _got = null;
// Show what a link holds. Nothing is kept until the person says so.
export async function openShared(code) {
  const x = await decodeShare(code); if (!x) return false;
  const lost = new Set(), lists = x.kind === 'plan' ? x.days : [x];
  for (const d of lists) d.exercises = d.exercises.filter((e) => { const c = !has(e.id) && x.custom[e.id] && cleanCustomExercise(x.custom[e.id]); if (has(e.id) || (c && c.groups.every((g) => MUSCLE_GROUPS.some((m) => m.id === g)))) return true; lost.add(e.id); return false; });
  if (x.kind === 'plan') x.days = x.days.filter((d) => d.exercises.length);
  if (!lists.some((d) => d.exercises.length)) return false;
  _got = x;
  const nameOf = (e) => (has(e.id) ? null : cleanText(x.custom[e.id].name, 80));
  const show = (l) => { const known = l.filter((e) => has(e.id)), own = l.filter((e) => !has(e.id)); return exRowsHTML(known.map((e) => ({ ...e, name: EXERCISES[e.id].name }))) + own.map((e) => `<div class="ex-row"><span class="ex-row-main"><span class="ex-row-name">${nameOf(e)}</span><span class="ex-row-sub">Made by the sender</span></span><span class="ex-row-n">${e.sets} × ${attr(e.reps)}</span></div>`).join(''); };
  const tab = window.isIOS?.() && !window.isStandalone?.();
  window.closeSheet('link-paste');
  sheet({ id: 'shared', title: x.name, width: 560, onClose: () => { _got = null; }, body: `
    <p class="dim">${x.kind === 'plan' ? `A plan someone shared: ${plural(x.weeks, 'week')}, ${plural(x.days.length, 'day')} a week.` : `A workout someone shared: ${plural(x.exercises.length, 'exercise')}, about ${estMinutes(x.exercises)} min.`} Weights are worked out for you, not copied.</p>
    ${x.kind === 'plan' ? x.days.map((d) => `<h3 class="brief-h">${d.label}</h3><div class="ex-list">${show(d.exercises)}</div>`).join('') : `<div class="ex-list">${show(x.exercises)}</div>`}
    ${lost.size ? `<p class="dim fs13">${plural(lost.size, 'exercise')} left out: this version of the app does not have ${lost.size === 1 ? 'it' : 'them'}.</p>` : ''}
    ${tab ? '<p class="keep-note">Do you open Fitness Forge from your Home Screen? This is a separate copy in Safari. Copy the link you were sent, and in that one choose Paste one under Train, My plans.</p>' : ''}`,
    foot: x.kind === 'plan' ? '<button class="btn btn-fire btn-lg w100" onclick="sharedKeep()">Add to my plans</button>' : '<div class="ph-foot"><button class="btn btn-secondary btn-lg" onclick="sharedStart()">Start now</button><button class="btn btn-fire btn-lg" onclick="sharedKeep()">Save workout</button></div>' });
  return true;
}
// Exercises the sender made come along under an id of this app's own making.
function adopt(x) {
  const ids = {};
  return (list) => list.map((e) => { if (!has(e.id)) ids[e.id] ||= addCustomExercise(cleanCustomExercise(x.custom[e.id])); return { ...e, id: ids[e.id] || e.id }; });
}
window.sharedKeep = () => {
  const x = _got; if (!x) return;
  const mine = adopt(x);
  const done = x.kind === 'plan' ? savePlan({ ...x, id: null, days: x.days.map((d) => ({ label: d.label, exercises: mine(d.exercises) })) }) : saveWorkoutAs(x.name, mine(x.exercises));
  if (!done) return toast(x.kind === 'plan' && state.myPlans.length >= 20 ? 'There is room for 20 plans. Delete one first.' : 'Not saved: storage is full', { type: 'danger' });
  window.closeSheet('shared'); cue('setDone');
  if (x.kind === 'plan') { _edit = null; window.navigate('myplans'); rerender(); toast(`${done.name} added`); }
  else { window.navigate('train'); window.refreshCurrentPage?.(); toast(`${done.name} saved`); setTimeout(() => document.getElementById('saved-workouts')?.scrollIntoView({ block: 'start' }), 60); }
};
window.sharedStart = () => { const x = _got; if (!x) return; const list = adopt(x)(x.exercises); window.closeSheet('shared'); window.startActiveWorkout(`shared-${Date.now()}`, x.name, forLogger(fitToday(list).list), 'strength'); };
