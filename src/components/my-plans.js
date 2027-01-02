// ═══════════════════════════════════════════
//   FITNESS FORGE — Plans of your own, and sharing by link
//   Build a week, or start from a plan the app has; run it like any program
//   (the run itself is programs.js). Every change is stored as it is made.
//   A saved workout or a plan can be sent as a link: engine/share-link.js.
// ═══════════════════════════════════════════

import { wasAt } from '../engine/zones.js';
import { SET_HOW, howsFor, howOf } from '../engine/overload.js';
import { state, save, savePlan, deletePlan, clearMoves, addCustomExercise, cleanCustomExercise, cleanText, saveWorkoutAs, getOwnedItems, addLifts, everySession, formatWeight } from '../store.js';
import { moveUnit } from '../engine/feats.js';
import { takeOwn } from './feat-own.js';
import { dareOwn } from './feats.js';
import { saySets } from './mate.js';
import { peopleHTML, theirsHTML, asSets, isKept } from './people.js';
import { EXERCISES, isTimedMove, cardioOf, secsOf, isStretch, MUSCLE_GROUPS, PHASE_NAMES, goalsOf } from '../data/exercises.js';
import { getProgram } from '../data/programs.js';
import { estMinutes, swapReps, asCardio, settlePairs, pairsIn, blocksOf, turnWord } from '../engine/session-fit.js';
import { setTargets, TRACKED, weekSets } from '../engine/muscle-progress.js';
import { encodeShare, decodeShare, codeIn } from '../engine/share-link.js';
import { exFacts, askText, exRowsHTML, fitToday, forLogger, sessionFactsHTML, saveSession } from './session-view.js';
import { readWorkout, SURE } from '../engine/read-workout.js';
import { exThumbHTML } from './modal.js';
import { openPicker, closePicker } from './picker.js';
import { movedRun, programProgress, prescribedSession } from './program-tools.js';
import { daysOf } from './programs.js';
import { dayChipsHTML } from './pages.js';
import { runDays } from '../engine/week-plan.js';
import { buildDays } from '../engine/generator.js';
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
  const now = phaseDays(phase()), full = (e, was) => { const x = EXERCISES[e.id], o = was.find((y) => y.id === e.id); const f = { ...(o || { id: e.id, name: x.name, muscle: x.muscle }), sets: e.sets, reps: e.reps }; if (e.pair) f.pair = e.pair; else delete f.pair; if (e.how) f.how = e.how; else delete f.how; return f; };
  for (const d of next.days) {
    const day = now[d.key]; if (!day) continue;
    const was = day.exercises, had = was.map((e) => e.id), has_ = d.exercises.map((e) => e.id), gone = had.filter((id) => !has_.includes(id)), come = has_.filter((id) => !had.includes(id));
    day.exercises = d.exercises.filter((e) => has(e.id)).map((e) => full(e, was));
    if (!gone.length && !come.length) continue;
    for (let n = phase() + 1; n <= 4; n++) {
      const l = phaseDays(n)[d.key]?.exercises; if (!Array.isArray(l)) continue;
      const swap = gone.length === 1 && come.length === 1;
      if (swap) { const at = l.findIndex((e) => e.id === gone[0]); if (at >= 0 && !l.some((e) => e.id === come[0])) { const e = d.exercises.find((x) => x.id === come[0]), timed = isTimedMove(e.id, EXERCISES[e.id]); l[at] = { id: e.id, name: EXERCISES[e.id].name, muscle: EXERCISES[e.id].muscle, sets: cardioOf(e.id) || cardioOf(gone[0]) ? e.sets : l[at].sets, reps: cardioOf(e.id) || cardioOf(gone[0]) ? e.reps : timed === /s$/.test(l[at].reps) ? l[at].reps : e.reps, ...(l[at].rest ? { rest: l[at].rest } : {}), ...(l[at].pair ? { pair: l[at].pair } : {}) }; } continue; }
      for (const id of gone) { const at = l.findIndex((e) => e.id === id); if (at >= 0 && l.length > 1) l.splice(at, 1); }
      for (const id of come) if (l.length < 20 && !l.some((e) => e.id === id)) l.push(full(d.exercises.find((e) => e.id === id), []));
    }
  }
  return save() ? next : null;
}
// The weekdays of a plan of one's own, Monday 0, one for each of its days.
const liftDays = () => (state.program?.splitDays || []).filter((d) => d?.type === 'strength').map((d) => WEEKDAYS.indexOf(d.day)).filter((d) => d >= 0);
const running = (id) => (state.goalProgram?.id === id ? state.goalProgram : null);
function onOf(p) {
  const run = running(p.id), full = p.days.every((d) => d.exercises.length);
  if (run?.on?.length === p.days.length && full) return [...run.on].sort((a, b) => a - b);
  if (p.on?.length === p.days.length) return p.on;
  return run && full ? daysOf(run, getProgram(p.id)) : runDays(null, p.days.length, liftDays());
}
// The free weekday furthest from the ones in use.
function freeDay(on) {
  const gap = (d) => Math.min(9, ...on.map((x) => Math.min((d - x + 7) % 7, (x - d + 7) % 7)));
  return [0, 1, 2, 3, 4, 5, 6].filter((d) => !on.includes(d)).sort((a, b) => gap(b) - gap(a) || a - b)[0];
}
// Where each session was, so a plan changed while it runs keeps what is done.
const tagged = (p) => { let n = 0; const c = copy(p); for (const d of c.days) d.was = d.exercises.length ? n++ : null; return c; };
function put(p) {
  if (p.id === 'main') return putMain(p);
  const run = running(p.id), prog = run && getProgram(p.id), from = p.days.filter((d) => d.exercises.length).map((d) => d.was ?? null), tag = p.days.some((d) => 'was' in d);
  const next = prog && tag && (from.length !== prog.sessions.length || from.some((x, i) => x !== i)) && from.length ? movedRun(run, prog, from) : null;
  const saved = savePlan(p); if (!saved) return null;
  if (run) {
    const on = getProgram(p.id)?.on; if (next) state.goalProgram = next;
    if (on && state.goalProgram.on?.join() !== on.join()) { state.goalProgram = { ...state.goalProgram, on }; clearMoves('on'); }
    save();
  }
  return saved;
}

let _edit = null, _open = null, _more = false, _back = null;   // plan id; the day that is open, and its menu; the page to go back to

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
      <div class="saved-acts"><button class="sec-link" onclick="planEdit('${p.id}')">Edit</button>${all.length ? `<button class="sec-link" onclick="planSend('${p.id}')">Send link</button><button class="sec-link" onclick="paperOpen('${p.id}')">Print</button>` : ''}<button class="sec-link" onclick="planCopy('${p.id}')">Copy</button><button class="sec-link" onclick="planDelete('${p.id}')">Delete</button></div></section>`;
  }).join('')}</div>` : `<section class="card"><h2 class="ex-row-name" style="font-size:1rem">How it works</h2><ul class="pl-how"><li>Name your days and pick the exercises, sets and reps.</li><li>The app works out the weights, tells you when to add more, and shows the next session on Today.</li><li>Or open any plan under Programs and make it yours.</li></ul></section>`}${peopleHTML()}`;
}

// What a week of so many days can be split into; the first is what most people do.
const SHAPES = {
  1: [['Full body', ['Full body']]], 2: [['Full body', ['Full body A', 'Full body B']], ['Upper, lower', ['Upper body', 'Lower body']]],
  3: [['Full body', ['Full body A', 'Full body B', 'Full body C']], ['Push, pull, legs', ['Push', 'Pull', 'Legs']]],
  4: [['Upper, lower', ['Upper body A', 'Lower body A', 'Upper body B', 'Lower body B']], ['Push, pull, legs, full', ['Push', 'Pull', 'Legs', 'Full body']]],
  5: [['Push, pull, legs, upper, lower', ['Push', 'Pull', 'Legs', 'Upper body', 'Lower body']]],
  6: [['Push, pull, legs twice', ['Push A', 'Pull A', 'Legs A', 'Push B', 'Pull B', 'Legs B']], ['Upper, lower, three times', ['Upper body A', 'Lower body A', 'Upper body B', 'Lower body B', 'Upper body C', 'Lower body C']]],
  7: [],
};
let _new = null;
const shapesOf = (n) => [...(SHAPES[n] || []), ['My own', Array.from({ length: n }, (_, i) => `Day ${i + 1}`)]];
function newBody() {
  const n = _new.on.length, l = shapesOf(n), own = _new.shape >= l.length - 1, mine = Object.values(phaseDays(phase())).filter((d) => d?.exercises?.length).length;
  const row = (t, s, call) => `<button class="pl-from" onclick="${call}"><span><b>${t}</b><small>${s}</small></span>${icon('chevron-right')}</button>`;
  return `<h3 class="brief-h">Which days</h3>${dayChipsHTML(_new.on.map((d) => WEEKDAYS[d]), 'planNewDay')}
  ${n ? `<h3 class="brief-h">What kind of week</h3><div class="snd-chips" role="group" aria-label="What kind of week">${l.map(([t], i) => `<button class="seg-btn${i === _new.shape ? ' active' : ''}" aria-pressed="${i === _new.shape}" onclick="planNewShape(${i})">${t}</button>`).join('')}</div>
  ${own ? '<p class="keep-note">You name the days and pick everything.</p>' : `<div class="snd-row"><div><div class="snd-name">Pick exercises for me</div><div class="snd-note">For your equipment and level. Change any of them.</div></div><button class="switch" role="switch" aria-checked="${_new.fill}" aria-label="Pick exercises for me" onclick="planNewFill()"><i></i></button></div>`}` : '<p class="keep-note">Pick at least one day.</p>'}
  <h3 class="brief-h">Or start from</h3>
  ${mine ? row('My current workouts', `The ${mine} days of your weekly plan`, "planFrom('mine')") : ''}
  ${(state.savedWorkouts || []).length ? row('My saved workouts', `${plural(Math.min(7, state.savedWorkouts.length), 'day')}, one for each`, "planFrom('saved')") : ''}
  ${row('One of the app’s programs', 'Open it there and choose Make it mine', "closeSheet('plan-new');navigate('programs')")}`;
}
const newDraw = (sel) => { const el = document.querySelector('#plan-new .modal-body'); if (!el) return; cue('select'); el.innerHTML = newBody(); el.querySelector(sel)?.focus({ preventScroll: true }); document.querySelector('#plan-new .btn-fire').disabled = !_new.on.length; };
window.planNew = () => {
  const own = liftDays(); _new = { on: own.length ? own : [0, 2, 4], shape: 0, fill: true };
  sheet({ id: 'plan-new', title: 'Build a plan', body: newBody(), foot: '<button class="btn btn-fire btn-lg w100" onclick="planFrom(\'new\')">Build it</button>' });
};
window.planNewDay = (name) => { const d = WEEKDAYS.indexOf(name); if (!_new || d < 0) return; const was = shapesOf(_new.on.length), own = _new.on.length && _new.shape === was.length - 1; _new.on = (_new.on.includes(d) ? _new.on.filter((x) => x !== d) : [..._new.on, d]).sort((a, b) => a - b); _new.shape = own && was.length > 1 ? shapesOf(_new.on.length).length - 1 : 0; newDraw(`[aria-label="${name}"]`); };
window.planNewShape = (i) => { if (_new && shapesOf(_new.on.length)[i]) { _new.shape = i; newDraw('.snd-chips .active'); } };
window.planNewFill = () => { if (_new) { _new.fill = !_new.fill; newDraw('.switch'); } };
const filled = (labels) => buildDays(labels, getOwnedItems(), state.profile?.level || 'beginner', goalsOf(state.profile || {}), state.profile?.minutes, state.profile?.age).map(strip);
const strip = (list) => list.filter((e) => has(e.id)).map((e) => ({ id: e.id, sets: parseInt(e.sets) || 3, reps: cleanText(e.reps, 20), ...(e.pair ? { pair: e.pair } : {}), ...(howOf(e.id, e.how) ? { how: e.how } : {}), ...(e.say ? { say: e.say } : {}) }));
window.planFrom = (what) => {
  let p = { name: 'My plan', weeks: 8, easyEvery: 0, progress: 'double', rest: 90, days: ['Day 1', 'Day 2', 'Day 3'].map((label) => ({ label, exercises: [] })) };
  if (what === 'new') {
    if (!_new?.on.length) return;
    const l = shapesOf(_new.on.length), i = Math.min(_new.shape, l.length - 1), labels = l[i][1], lists = i < l.length - 1 && _new.fill ? filled(labels) : [];
    p.on = _new.on; p.days = labels.map((label, k) => ({ label, exercises: lists[k] || [] })); if (i < l.length - 1) p.name = l[i][0];
  } else if (what === 'mine') {
    const w = phaseDays(phase()), days = WEEKDAYS.filter((d) => w[d]?.exercises?.length);
    p.days = days.map((d) => ({ label: w[d].label || d, exercises: strip(w[d].exercises) })); p.on = days.map((d) => WEEKDAYS.indexOf(d));
  } else if (what === 'saved') { p.days = state.savedWorkouts.slice(0, 7).map((w) => ({ label: w.name, exercises: strip(w.exercises) })); p.name = 'My workouts'; }
  else if (what !== 'empty') {
    const g = getProgram(what); if (!g) return;
    p = { ...p, name: `${g.name}, mine`, weeks: g.weeks, easyEvery: g.deloadEvery || 0, progress: ['linear', 'lifts'].includes(g.overload) ? 'linear' : 'double', rest: g.restSeconds || 90, days: g.sessions.map((s, i) => ({ label: s.label, exercises: strip(prescribedSession(g, i, 1, { level: 'advanced' }).exercises) })) };
  }
  const saved = savePlan(p);
  if (!saved) return toast('There is room for 20 plans. Delete one you no longer use.', { type: 'danger' });
  window.closeSheet('plan-new'); cue('select');
  _edit = saved.id; _back = null; _more = false; _open = saved.days[0].exercises.length ? null : 0;
  window.navigate('myplans'); rerender(); window.scrollTo(0, 0);
};
// `at` is an exercise or a weekday to open on.
window.planEdit = (id, at = null) => {
  const p = planOf(id), here = document.querySelector('.page.active')?.id.slice(5); _edit = p ? id : null; _more = false; _back = here && here !== 'myplans' ? here : null;
  const i = p && at ? p.days.findIndex((d) => d.key === at || d.exercises.some((e) => e.id === at)) : -1, k = i >= 0 ? p.days[i].exercises.findIndex((e) => e.id === at) : -1;
  _open = i >= 0 ? i : p?.days.length === 1 ? 0 : null;
  window.navigate('myplans'); rerender(); window.scrollTo(0, 0);
  if (i > 0) document.getElementById(`pl-day-${i}`)?.scrollIntoView({ block: 'start' });
  if (k >= 0) window.planExOpen(i, k);
};
window.planDone = () => { const to = _back; _edit = null; _open = null; _back = null; rerender(); if (to) window.navigate(to); window.scrollTo(0, 0); };
window.planCopy = (id) => { const p = planOf(id); if (!p) return; const c = savePlan({ ...copy(p), id: null, src: null, name: `${p.name} copy` }); if (!c) return toast('There is room for 20 plans.', { type: 'danger' }); rerender(); };
window.planDelete = (id) => { const undo = deletePlan(id); if (!undo) return; _edit = null; rerender(); toast('Plan deleted', { action: { label: 'Undo', fn: () => { undo(); rerender(); } } }); };
window.planStart = (id) => {
  const on = state.goalProgram, p = planOf(id); if (!p) return;
  const go = () => { _edit = null; _open = null; window.programStart(id); window.navigate('dashboard'); window.refreshCurrentPage?.(); };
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
  <section class="card list-card pl-days">${p.days.map((d, i) => dayHTML(p, d, i)).join('')}</section>
  <div class="pl-end is-two"><button class="btn btn-secondary btn-lg" onclick="daysSheet()">Change days</button><button class="btn btn-fire btn-lg" onclick="planDone()">Done</button></div></div>`;
  const run = running(p.id), on = onOf(p), at = run ? programProgress(run, getProgram(p.id) || { sessions: [], weeks: p.weeks }).week : 1, full = p.days.filter((d) => d.exercises.length).length, bare = p.days.map((d, i) => (d.exercises.length ? '' : WEEKDAYS[on[i]])).filter(Boolean);
  const how = `<details class="card pl-sets pl-set"${document.querySelector('.pl-set')?.open ? ' open' : ''}><summary><b>How it runs</b><span>${plural(p.weeks, 'week')}, ${p.easyEvery ? `easier every ${p.easyEvery}th` : 'no easier weeks'}, ${p.rest < 120 ? `${p.rest} sec` : `${p.rest / 60} min`} rest</span></summary><div class="pl-row"><span>Weeks</span>${stepper(p.weeks, at, 52, 'planSet(\'weeks\', V)', 'weeks')}</div>
    ${chips('Easier week', EASY, p.easyEvery, (v) => `planSet('easyEvery', ${v})`)}
    ${chips('Getting stronger', [['double', 'More reps, then more weight'], ['linear', 'More weight every time']], p.progress, (v) => `planSet('progress', '${v}')`)}
    ${chips('Rest between sets', REST.concat(REST.includes(p.rest) ? [] : [p.rest]).sort((a, b) => a - b).map((s) => [s, s < 120 ? `${s} sec` : `${s / 60} min`]), p.rest, (v) => `planSet('rest', ${v})`)}</details>`;
  return `<div class="pl-edit"><div class="pl-head"><button class="sec-link" onclick="planDone()">${icon('chevron-left')} My plans</button></div>
  <h1 class="page-title sr-only">Edit ${p.name}</h1>
  <input class="input pl-title" value="${attr(p.name)}" maxlength="60" aria-label="Plan name" oninput="planSet('name', this.value)">
  <section class="card list-card pl-days"><div class="card-head"><h2>Your week</h2><button class="sec-link" onclick="planDays()">Change days</button></div>${p.days.map((d, i) => dayHTML(p, d, i, on[i])).join('')}
  ${p.days.length < 7 ? `<button class="log-row pl-more" onclick="planDay('add')"><span class="ex-row-main"><span class="ex-row-name">${icon('plus')} Add a day</span></span></button>` : ''}</section>
  ${full && bare.length ? `<p class="dim fs14">${bare.join(' and ')} ${bare.length > 1 ? 'have' : 'has'} no exercises yet, so ${bare.length > 1 ? 'they are' : 'it is'} left out.</p>` : ''}
  <div id="pl-sets">${setsHTML(p)}</div>
  ${how}
  ${run ? '<div class="pl-end"><button class="btn btn-fire btn-lg w100" onclick="planDone()">Done</button></div>' : `<div class="pl-end is-two"><button class="btn btn-secondary btn-lg" onclick="planDone()">Keep for later</button><button class="btn btn-fire btn-lg" onclick="planStart('${p.id}')" ${full ? '' : 'disabled'}>Start plan</button></div>`}</div>`;
}
const stepper = (v, lo, hi, call, name) => `<span class="pl-step"><button aria-label="Fewer ${name}" onclick="${call.replace('V', v - 1)}" ${v <= lo ? 'disabled' : ''}>−</button><b>${v}</b><button aria-label="More ${name}" onclick="${call.replace('V', v + 1)}" ${v >= hi ? 'disabled' : ''}>+</button></span>`;

// Hard sets a week for each muscle, against the range for this person.
function setsHTML(p) {
  const all = p.days.flatMap((d) => d.exercises); if (!all.length) return '';
  const now = Date.now(), done = weekSets([{ date: new Date(now).toISOString(), exercises: all.map((e) => ({ exId: e.id, sets: Array(e.sets).fill({ completed: true }) })) }], now - 1000), goal = setTargets(state.profile || {}, p.days.length);
  const rows = TRACKED.map((g) => ({ g, label: MUSCLE_GROUPS.find((x) => x.id === g).label, n: Math.floor(done[g] || 0), lo: goal[g][0], hi: goal[g][1] })), low = rows.filter((r) => r.n < r.lo), high = rows.filter((r) => r.n > r.hi * 1.25);
  const names = (l) => l.map((r) => r.label.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const say = !low.length ? 'Every muscle gets enough' : p.days.some((d) => !d.exercises.length) || low.length > 8 ? 'Fills in as you add exercises' : `Light on ${names(low)}`;
  return `<details class="card pl-sets"${document.querySelector('.pl-sets')?.open ? ' open' : ''}><summary><b>Sets a week</b><span>${say}${high.length ? `. A lot for ${names(high)}` : ''}</span></summary>
  ${rows.map((x) => `<${x.n < x.lo ? `button onclick="planFor('${x.g}')" aria-label="Add an exercise for ${x.label.toLowerCase()}, ${x.n} of ${x.lo} sets"` : 'div'} class="sets-row"><span>${x.label}</span><i class="sets-bar"><u class="${x.n >= x.lo ? 'full' : ''}" style="width:${Math.min(100, (x.n / x.hi) * 100).toFixed(0)}%"></u><s style="left:${((x.lo / x.hi) * 100).toFixed(0)}%"></s></i><b>${x.n}<small> of ${x.lo}–${x.hi}</small></b></${x.n < x.lo ? 'button' : 'div'}>`).join('')}
  <p class="dim fs13" style="margin-top:10px">A muscle that helps counts half. The mark is where most of the benefit starts for your level and goal. Tap a muscle that is short of it to add something.</p></details>`;
}

const RANGES = ['5', '3–5', '5–8', '6–10', '8–12', '10–15', '15–20'], HOLDS = ['20s', '30s', '45s', '60s'], MINS = ['5 min', '10 min', '15 min', '20 min', '30 min'];
const same = (a, b) => String(a).replace(/-/g, '–') === String(b).replace(/-/g, '–');
const timedRow = (e) => isTimedMove(e.id, EXERCISES[e.id]) || /s$/.test(e.reps);
// What someone typed as reps or seconds: one number or a range, or null.
function readReps(v, timed) {
  const m = /^\s*(\d{1,3})\s*(?:s|sec)?\s*(?:(?:[-–]|to)\s*(\d{1,3})\s*(?:s|sec)?)?\s*$/i.exec(String(v)), hi = timed ? 600 : 100; if (!m) return null;
  const l = [m[1], m[2]].filter(Boolean).map(Number).sort((a, b) => a - b); if (l[0] < 1 || l.at(-1) > hi) return null;
  return [...new Set(l)].join('–') + (timed ? 's' : '');
}
const exName = (e) => EXERCISES[e.id]?.name || 'An exercise';
const inTurn = (l, k) => blocksOf(l).find((g) => g.includes(l[k]));
const pairNote = (l, k) => { const g = inTurn(l, k); return g.length < 2 ? '' : g[0] === l[k] ? 'first' : 'second'; };
function dayHTML(p, d, i, wd) {
  const open = _open === i, n = d.exercises.length, when = d.key ? d.key.slice(0, 3) : WEEKDAYS[wd].slice(0, 3), l = d.exercises;
  const head = `<button class="log-row pl-day-open" aria-expanded="${open}" onclick="planOpen(${i})"><span class="pl-wd">${when}</span><span class="ex-row-main"><span class="ex-row-name">${attr(d.label)}</span><span class="ex-row-sub">${n ? `${plural(n, 'exercise')}, ${l.reduce((a, e) => a + e.sets, 0)} sets, about ${estMinutes(l)} min` : 'Nothing yet'}</span></span>${icon('chevron-right')}</button>`;
  if (!open) return `<div class="pl-day" id="pl-day-${i}">${head}</div>`;
  return `<div class="pl-day is-open" id="pl-day-${i}">${head}
    ${d.key ? '' : `<div class="pl-day-head"><input class="input" value="${attr(d.label)}" maxlength="40" aria-label="Name of ${WEEKDAYS[wd]}" oninput="planDay('name', ${i}, this.value)"><button class="sx-more" aria-label="More for ${attr(d.label)}" aria-expanded="${_more}" onclick="planMore()">${icon('ellipsis')}</button></div>
    ${_more ? `<div class="sx-menu">${i ? `<button onclick="planDay('up', ${i})">Do it earlier in the week</button>` : ''}${i < p.days.length - 1 ? `<button onclick="planDay('down', ${i})">Do it later in the week</button>` : ''}${p.days.length < 7 ? `<button onclick="planDay('copy', ${i})">Copy this day</button>` : ''}${p.days.length > 1 ? `<button class="is-danger" onclick="planDay('drop', ${i})">${icon('trash-2')} Remove this day</button>` : ''}</div>` : ''}`}
    <div class="pl-exs">${l.map((e, k) => { const pn = pairNote(l, k); return `${pn === 'first' ? `<p class="pl-pair-say">${turnWord(inTurn(l, k).length)}: one set of each, then rest</p>` : ''}<div class="pl-ex${pn ? ` is-pair is-${pn}` : ''}" data-k="${k}"><button class="pl-ex-open" onclick="planExOpen(${i},${k})" aria-haspopup="dialog">${exThumbHTML({ ...(EXERCISES[e.id] || {}), id: e.id })}<span class="ex-row-main"><span class="ex-row-name">${exName(e)}</span><span class="ex-row-sub">${exFacts(e.id)}</span>${howOf(e.id, e.how) ? `<span class="ex-row-sub pl-how">${SET_HOW[e.how]}</span>` : ''}${e.say ? `<span class="ex-row-sub ex-say">${attr(e.say)}</span>` : ''}</span><span class="ex-row-n">${attr(askText(e))}</span></button>${n > 1 ? `<span class="pl-grab" data-day="${i}" aria-hidden="true"><i></i></span>` : ''}</div>`; }).join('')}</div>
    <div class="pl-acts"><button class="btn btn-secondary pl-add" onclick="planPick(${i})">${icon('plus')} Add exercises</button><button class="btn btn-secondary" onclick="planFill(${i})">Copy in</button></div></div>`;
}
window.planOpen = (i) => { _open = _open === i ? null : i; _more = false; const el = () => document.querySelector(`#pl-day-${i} .pl-day-open`), y = el().getBoundingClientRect().top; rerender(); window.scrollBy(0, el().getBoundingClientRect().top - y); el().focus({ preventScroll: true }); };
window.planMore = () => { _more = !_more; const y = window.scrollY; rerender(); window.scrollTo(0, y); document.querySelector('#page-myplans .pl-day-head .sx-more')?.focus({ preventScroll: true }); };

// ── ONE EXERCISE OF A DAY ───────────────────────────────────────────────────
let _ex = null;   // [day, place]
function exBody() {
  const p = planOf(_edit), [i, k] = _ex, l = p.days[i].exercises, e = asCardio(l[k]), cardio = !!cardioOf(e.id), timed = timedRow(e), opts = cardio ? MINS : timed ? HOLDS : RANGES, own = !opts.some((r) => same(r, e.reps)), next = l[k + 1], on = p.id === 'main' ? null : onOf(p);
  const b = (label, call, ic = '', cls = '') => `<button class="${cls}" onclick="${call}">${ic ? `${icon(ic)} ` : ''}${label}</button>`;
  return `<div class="pl-row"><span>${cardio ? 'Times' : 'Sets'}</span>${stepper(e.sets, 1, 10, `planEx(${i},${k},'sets',V)`, `sets of ${exName(e)}`)}</div>
  <h3 class="brief-h">${cardio ? 'For' : timed ? 'Hold for' : 'Reps'}</h3><div class="snd-chips" role="group" aria-label="${cardio ? 'Minutes' : timed ? 'Seconds' : 'Reps'}">${opts.map((r) => `<button class="seg-btn${same(r, e.reps) ? ' active' : ''}" aria-pressed="${same(r, e.reps)}" onclick="planEx(${i},${k},'reps','${r}')">${timed && !cardio ? `${parseInt(r)} sec` : r}</button>`).join('')}</div>
  <label class="pl-own"><span>${cardio ? 'Other, in minutes' : timed ? 'Other, in seconds' : 'Other, like 4 or 12–20'}</span><input class="input" maxlength="9" value="${own ? attr(e.reps.replace(/s$| min$/, '')) : ''}" aria-label="${cardio ? 'Minutes of your own' : timed ? 'Seconds of your own' : 'Reps of your own'}" onchange="planOwn(this)"></label>
  ${howHTML(e, i, k)}
  ${p.id === 'main' ? '' : `<h3 class="brief-h"><label for="pl-say">A word about it</label></h3><input class="input" id="pl-say" aria-label="A word about it" maxlength="140" autocomplete="off" enterkeyhint="done" value="${attr(l[k].say)}" placeholder="Three seconds down. Stop if the knee hurts." onchange="planSay(this)"><p class="dim fs13" style="margin-top:8px">It stands beside the exercise in the workout, and goes along when you send the plan.</p>`}
  <div class="sx-menu pl-ex-acts">${b('How to do it', `openExDetail('${e.id}')`, 'circle-play')}${b('Swap it', `planPick(${i},${k})`, 'repeat-2')}
  ${turnBtns(l, i, k, b)}
  ${k ? b('Move up', `planMove(${i},${k},-1)`) : ''}${next ? b('Move down', `planMove(${i},${k},1)`) : ''}</div>
  ${p.days.length > 1 ? `<h3 class="brief-h">Move to another day</h3><div class="snd-chips">${p.days.map((d, j) => (j === i ? '' : `<button class="seg-btn" ${d.exercises.some((x) => x.id === e.id) || d.exercises.length >= 20 ? 'disabled' : ''} onclick="planTo(${j})">${(d.key || WEEKDAYS[on[j]]).slice(0, 3)}, ${attr(d.label)}</button>`)).join('')}</div>` : ''}
  <button class="btn btn-danger btn-lg w100 pl-drop" onclick="planDrop(${i},${k})">Remove</button>`;
}
const HOW_SAY = { '': '', up: 'Each set a tenth heavier than the one before, up to the weight for your reps on the last.', top: 'One heavy set while you are fresh, then the rest a tenth lighter.', max: 'The last set has no number: do as many as you can do well. What you load next time comes from the sets before it.' };
function howHTML(e, i, k) {
  const l = howsFor(e.id), now = howOf(e.id, e.how); if (!l.length || e.sets < 2) return '';
  return `<h3 class="brief-h">How the sets go</h3><div class="snd-chips" role="group" aria-label="How the sets go">${['', ...l].map((v) => `<button class="seg-btn${v === now ? ' active' : ''}" aria-pressed="${v === now}" onclick="planEx(${i},${k},'how','${v}')">${SET_HOW[v] || 'All the same'}</button>`).join('')}</div>${now ? `<p class="dim fs13" style="margin-top:8px">${HOW_SAY[now]}</p>` : ''}`;
}
window.planExOpen = (i, k) => {
  const e = planOf(_edit)?.days[i]?.exercises[k]; if (!e) return; _ex = [i, k];
  sheet({ id: 'plan-ex', title: exName(e), body: exBody(), foot: '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'plan-ex\')">Done</button>', onClose: () => { _ex = null; } });
};
// The sheet follows the exercise it is about, wherever that has moved to.
function exDraw() {
  const s = document.getElementById('plan-ex'), el = s?.querySelector('.modal-body'); if (!el || !_ex) return;
  const at = document.activeElement?.getAttribute?.('aria-label') || document.activeElement?.textContent; el.innerHTML = exBody();
  ([...el.querySelectorAll('button, input')].find((x) => !x.disabled && at && (x.getAttribute('aria-label') || x.textContent) === at) || s.querySelector('.sheet-foot .btn')).focus({ preventScroll: true });
}
window.planSay = (el) => { if (_ex) window.planEx(..._ex, 'say', cleanText(el.value, 140).trim()); };
window.planOwn = (el) => {
  const e = _ex && planOf(_edit)?.days[_ex[0]]?.exercises[_ex[1]]; if (!e || !el.value.trim()) return;
  if (cardioOf(e.id)) { const n = Math.round(parseFloat(String(el.value).replace(',', '.'))); if (!(n >= 1 && n <= 240)) { el.value = ''; return toast('A number of minutes, up to 240', { type: 'danger' }); } return window.planEx(..._ex, 'reps', `${n} min`); }
  const v = readReps(el.value, timedRow(e)); if (!v) { el.value = ''; return toast(timedRow(e) ? 'A number of seconds, up to 600' : 'A number or a range, like 5 or 8–12', { type: 'danger' }); }
  window.planEx(_ex[0], _ex[1], 'reps', v);
};
window.planTo = (j) => {
  if (!_ex) return; const [i, k] = _ex;
  const ok = change((p) => { const [e] = p.days[i].exercises.splice(k, 1); delete e.pair; settle(p.days[i].exercises); p.days[j].exercises.push(e); }, { undo: 'Moved' });
  if (ok) window.closeSheet('plan-ex');
};

// Change the plan being edited, store it, draw it again where it was.
function change(fn, { draw = true, undo = '' } = {}) {
  const p = planOf(_edit); if (!p) return false;
  const before = copy(p), next = tagged(p), run = state.goalProgram; if (next.id !== 'main') next.on = onOf(p); if (fn(next) === false) return false;
  const wk = p.id === 'main' && undo ? copy(state.program.phaseWorkouts) : null;
  if (!put(next)) { toast('Not saved: storage is full', { type: 'danger' }); return false; }
  if (!draw) return true;
  const at = document.activeElement?.getAttribute?.('aria-label'), y = window.scrollY, inSheet = !!document.getElementById('plan-ex');
  _more = false; rerender(); window.scrollTo(0, y); if (inSheet) exDraw();
  else if (at) [...document.querySelectorAll('#page-myplans [aria-label]')].find((x) => x.getAttribute('aria-label') === at)?.focus({ preventScroll: true });
  if (undo) toast(undo, { action: { label: 'Undo', fn: () => { if (wk) state.program.phaseWorkouts = wk; else savePlan(before); if (run && run.id === before.id) state.goalProgram = run; save(); _edit = before.id; rerender(); } } });
  return true;
}
window.planSet = (k, v) => {
  if (k === 'name') return change((p) => { p.name = v || 'My plan'; }, { draw: false });
  if (['weeks', 'easyEvery', 'progress', 'rest'].includes(k)) change((p) => { p[k] = v; });
};
window.planDay = (what, i, v) => {
  if (what === 'name') return change((p) => { if (p.days[i]) p.days[i].label = v; }, { draw: false });
  change((p) => {
    const d = p.days;
    // A new day goes on the free weekday furthest from the others, in its place.
    const add = (x) => { const w = freeDay(p.on), k = p.on.filter((y) => y < w).length; d.splice(k, 0, x); p.on = [...p.on, w].sort((a, b) => a - b); _open = k; };
    if (what === 'add') { if (d.length >= 7) return false; add({ label: `Day ${d.length + 1}`, exercises: [] }); }
    else if (!d[i]) return false;
    else if (what === 'copy') { if (d.length >= 7) return false; add({ label: `${d[i].label} 2`.slice(0, 40), exercises: copy(d[i].exercises) }); }
    else if (what === 'drop') { d.splice(i, 1); p.on = p.on.filter((_, x) => x !== i); _open = null; }
    else { const j = i + (what === 'up' ? -1 : 1); if (!d[j]) return false; [d[i], d[j]] = [d[j], d[i]]; _open = j; }
  }, { undo: what === 'drop' ? 'Day removed' : '' });
};
window.planEx = (i, k, what, v) => change((p) => { const e = p.days[i]?.exercises[k]; if (!e) return false; e[what] = v; });
window.planDrop = (i, k) => change((p) => { if (!p.days[i]?.exercises[k]) return false; window.closeSheet('plan-ex'); p.days[i].exercises.splice(k, 1); settle(p.days[i].exercises); }, { undo: 'Exercise removed' });
// Pairs only make sense side by side; one moved apart is a pair no more.
const settle = settlePairs;
window.planMove = (i, k, by) => change((p) => { const l = p.days[i]?.exercises; if (!l?.[k] || !l[k + by]) return false; [l[k], l[k + by]] = [l[k + by], l[k]]; settle(l); if (_ex) _ex = [i, k + by]; });
// 'add': the one after its group joins it, with whatever that is in turn with;
// 'out': this one stands on its own, after the others; 'end': all of them do.
window.planPair = (i, k, how = 'add') => change((p) => {
  const l = p.days[i]?.exercises, g = l?.[k] && inTurn(l, k); if (!g) return false;
  if (how === 'end') g.forEach((e) => delete e.pair);
  else if (how === 'out') { const [e] = l.splice(k, 1); delete e.pair; const at = l.indexOf(g.at(-1) === e ? g.at(-2) : g.at(-1)) + 1; l.splice(at, 0, e); if (_ex) _ex = [i, at]; }
  else { const at = l.indexOf(g.at(-1)) + 1; if (!l[at]) return false; const n = Math.max(0, ...l.map((x) => x.pair || 0)) + 1; for (const e of [...g, ...inTurn(l, at)]) e.pair = n; }
  settle(l);
});
function turnBtns(l, i, k, b) {
  const g = inTurn(l, k), next = l[l.indexOf(g.at(-1)) + 1], more = next && !cardioOf(next.id) && !cardioOf(l[k].id), what = turnWord(g.length).toLowerCase();
  if (g.length < 2) return more ? b(`Superset with ${exName(next)}`, `planPair(${i},${k})`, 'link-2') : '';
  return `${more ? b(`Add ${exName(next)} to the ${what}`, `planPair(${i},${k})`, 'link-2') : ''}${g.length > 2 ? b('Take this one out of the circuit', `planPair(${i},${k},'out')`) : ''}${b(`Undo the ${what}`, `planPair(${i},${k},'end')`)}`;
}

// ── PICKING EXERCISES ───────────────────────────────────────────────────────
window.planPick = (i, k = null, kind = 'all') => {
  const p = planOf(_edit), old = k == null ? null : p?.days[i]?.exercises[k]; if (!p?.days[i]) return;
  window.closeSheet('plan-ex');
  const day = () => planOf(_edit)?.days[i]?.exercises || [], g = old && EXERCISES[old.id]?.groups?.[0], used = new Set(day().map((e) => e.id));
  openPicker({ title: old ? `Instead of ${EXERCISES[old.id]?.name || 'this'}` : `Add to ${p.days[i].key || p.days[i].label}`, one: !!old, owned: getOwnedItems(), kind: old ? (isStretch({ id: old.id, ...EXERCISES[old.id] }) ? 'stretch' : cardioOf(old.id) ? 'cardio' : g || 'all') : kind, skip: old ? used : null,
    on: () => new Set(day().map((e) => e.id)), done: () => (day().length ? `Done, ${plural(day().length, 'exercise')}` : 'Done'),
    pick: (id) => {
      const next = tagged(planOf(_edit)), l = next.days[i].exercises, at = l.findIndex((e) => e.id === id), ex = EXERCISES[id], timed = isTimedMove(id, ex);
      if (old) { const to = cardioOf(id) || cardioOf(old.id) ? swapReps(l[k], id) : { reps: timed ? '30s' : /s$/.test(l[k].reps) ? '8–12' : l[k].reps }; l[k] = { ...l[k], say: '', id, ...to, sets: parseInt(to.sets) || l[k].sets }; put(next); cue('select'); return closePicker(); }
      if (at >= 0) { l.splice(at, 1); settle(l); } else if (l.length >= 20) return toast('Twenty exercises is as many as a day can hold.'); else l.push(cardioOf(id) ? { id, sets: 1, reps: '10 min' } : { id, sets: 3, reps: timed ? '30s' : ex.type === 'isolation' ? '10–15' : '8–12' });
      if (next.id !== 'main') next.on = onOf(planOf(_edit)); put(next);
    },
    onClose: () => { const y = window.scrollY; rerender(); window.scrollTo(0, y); } });
};

// For a muscle that gets too little: on the day that already trains it least,
// of the days with the fewest sets.
window.planFor = (g) => {
  const p = planOf(_edit); if (!p || !MUSCLE_GROUPS.some((m) => m.id === g)) return;
  const hits = (d) => d.exercises.filter((e) => EXERCISES[e.id]?.groups?.includes(g)).length, sets = (d) => d.exercises.reduce((a, e) => a + e.sets, 0);
  const i = p.days.map((d, k) => k).sort((a, b) => hits(p.days[a]) - hits(p.days[b]) || sets(p.days[a]) - sets(p.days[b]))[0]; _open = i; window.planPick(i, null, g);
};

// ── ITS WEEKDAYS ────────────────────────────────────────────────────────────
let _days = null;
const daysBody = (n) => `${dayChipsHTML(_days.map((d) => WEEKDAYS[d]), 'planDayFlip')}<p class="keep-note" aria-live="polite">${_days.length === n ? 'Its workouts come in order, one on each of these days.' : `Pick ${plural(n, 'day')}, one for each workout. You have ${_days.length}.`}</p>`;
window.planDays = () => { const p = planOf(_edit); if (!p || p.id === 'main') return; _days = [...onOf(p)]; sheet({ id: 'plan-days', title: 'Which days', body: daysBody(p.days.length), foot: '<button class="btn btn-fire btn-lg w100" onclick="planDaysSave()">Save</button>' }); };
window.planDayFlip = (name) => {
  const d = WEEKDAYS.indexOf(name), n = planOf(_edit)?.days.length, el = document.querySelector('#plan-days .modal-body'); if (d < 0 || !n || !el) return;
  _days = _days.includes(d) ? _days.filter((x) => x !== d) : [..._days, d]; cue('select'); el.innerHTML = daysBody(n); el.querySelector(`[aria-label="${name}"]`).focus({ preventScroll: true }); document.querySelector('#plan-days .btn-fire').disabled = _days.length !== n;
};
window.planDaysSave = () => { const n = planOf(_edit)?.days.length; if (_days?.length !== n) return; window.closeSheet('plan-days'); change((p) => { p.on = [..._days].sort((a, b) => a - b); }, { undo: 'Days changed' }); };

// ── A DAY FROM SOMETHING ELSE ───────────────────────────────────────────────
const KIND_LIST = ['Full body', 'Upper body', 'Lower body', 'Push', 'Pull', 'Legs'];
let _from = [];
window.planFill = (i) => {
  const p = planOf(_edit), d = p?.days[i]; if (!d) return;
  const seen = new Set(), past = [];
  for (const s of state.sessions || []) {
    const l = (s?.exercises || []).filter((e) => has(e?.exId) && e.sets?.some((x) => x.completed && !x.warmup)), key = l.map((e) => e.exId).sort().join(); if (!l.length || s.game || seen.has(key)) continue; seen.add(key);
    past.push({ name: s.workoutLabel || 'Workout', sub: wasAt(s.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), list: l.map((e, j) => ({ id: e.exId, ...pairsIn(l)[j], sets: Math.min(10, e.sets.filter((x) => x.completed && !x.warmup && !x.drop).length) || 3, reps: cleanText(e.targetReps, 20) || (isTimedMove(e.exId) ? '30s' : '8–12'), ...(howOf(e.exId, e.how) ? { how: e.how } : {}) })) }); if (past.length === 6) break;
  }
  const other = p.days.filter((x, j) => j !== i && x.exercises.length).map((x) => ({ name: attr(x.label), sub: 'In this plan', list: x.exercises })), saved = (state.savedWorkouts || []).slice(0, 10).map((w) => ({ name: attr(w.name), sub: 'Saved', list: w.exercises }));
  _from = [...other, ...saved, ...past];
  const rows = (l, at, title) => (l.length ? `<h3 class="brief-h">${title}</h3>${l.map((x, k) => `<button class="pl-from" onclick="planFillGo(${i}, ${at + k})"><span><b>${attr(cleanText(x.name, 60))}</b><small>${x.sub}, ${plural(x.list.length, 'exercise')}</small></span>${icon('plus')}</button>`).join('')}` : '');
  sheet({ id: 'plan-fill', title: `Copy into ${attr(d.key || d.label)}`, body: `<h3 class="brief-h">Picked for you</h3><div class="snd-chips" role="group" aria-label="Picked for you">${KIND_LIST.map((x) => `<button class="seg-btn" onclick="planFillGo(${i}, '${x}')">${x}</button>`).join('')}</div>${rows(other, 0, 'Another day')}${rows(saved, other.length, 'Saved workouts')}${rows(past, other.length + saved.length, 'Workouts you did')}` });
};
window.planFillGo = (i, x) => {
  const list = typeof x === 'number' ? _from[x]?.list : KIND_LIST.includes(x) ? filled([x])[0] : null; if (!list) return;
  let n = 0; const ok = change((p) => {
    const l = p.days[i]?.exercises; if (!l) return false; const top = Math.max(0, ...l.map((e) => e.pair || 0));
    for (const e of strip(list)) if (l.length < 20 && !l.some((y) => y.id === e.id)) { l.push({ ...e, ...(e.pair ? { pair: e.pair + top } : {}) }); n++; }
    settle(l); return n > 0;
  }, { undo: 'Copied in' });
  window.closeSheet('plan-fill'); if (!ok && !n) toast('Those are all in this day already.');
};

// ── MOVING ONE WITH A FINGER ────────────────────────────────────────────────
// By the handle. A superset moves as one. Move up and Move down in the sheet of
// an exercise do the same without dragging.
document.addEventListener('pointerdown', (ev) => {
  const grab = ev.target.closest?.('.pl-grab'); if (!grab || ev.button > 0) return; ev.preventDefault();
  const i = Number(grab.dataset.day), box = grab.closest('.pl-exs'), all = [...box.querySelectorAll('.pl-ex')], l = planOf(_edit)?.days[i]?.exercises; if (!l) return;
  const units = []; l.forEach((e, k) => { if (e.pair && l[k - 1]?.pair === e.pair) units.at(-1).push(k); else units.push([k]); });
  const k0 = Number(grab.parentElement.dataset.k), u = units.findIndex((x) => x.includes(k0)), y0 = ev.clientY + window.scrollY;
  const spot = units.map((x) => { const a = all[x[0]].getBoundingClientRect(), z = all[x.at(-1)].getBoundingClientRect(); return { top: a.top + window.scrollY, h: z.bottom - a.top, mid: (a.top + z.bottom) / 2 + window.scrollY }; }), els = units.map((x) => x.map((k) => all[k]));
  let to = u, y = ev.clientY, raf = 0; box.classList.add('is-moving'); els[u].forEach((e) => e.classList.add('is-held')); cue('select');
  const place = () => {
    const dy = y + window.scrollY - y0, mid = spot[u].mid + dy, now = spot.filter((s, j) => j !== u && s.mid < mid).length;
    if (now !== to) { to = now; cue('select'); }
    els.forEach((x, j) => { const by = j === u ? dy : j > u && j <= to ? -spot[u].h : j < u && j >= to ? spot[u].h : 0; x.forEach((e) => { e.style.transform = by ? `translateY(${by}px)` : ''; }); });
  };
  const edge = () => { const by = y < 90 ? -8 : y > window.innerHeight - 150 ? 8 : 0; if (by) { window.scrollBy(0, by); place(); } raf = requestAnimationFrame(edge); }; raf = requestAnimationFrame(edge);
  const move = (e) => { y = e.clientY; place(); };
  const end = (e) => {
    cancelAnimationFrame(raf); for (const n of ['pointermove', 'pointerup', 'pointercancel']) document.removeEventListener(n, n === 'pointermove' ? move : end);
    box.classList.remove('is-moving'); els.flat().forEach((x) => { x.style.transform = ''; x.classList.remove('is-held'); });
    if (e.type === 'pointerup' && to !== u) change((p) => { const list = p.days[i].exercises, order = units.map((x) => x.map((k) => list[k])), [m] = order.splice(u, 1); order.splice(to, 0, m); p.days[i].exercises = order.flat(); });
  };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
});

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
window.doneSend = (x) => send(x);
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
  for (const d of x.days) for (const it of d.items) { it.id = it.found[0]?.score >= SURE ? it.found[0].id : null; if (it.id && cardioOf(it.id)) { if (it.sets === 3 || !it.sets) it.sets = 1; it.reps = /s$/.test(it.reps) && secsOf(it.reps) >= 60 ? `${Math.round(secsOf(it.reps) / 60)} min` : '10 min'; } else if (/^\d+$/.test(it.reps) && it.id && isTimedMove(it.id)) it.reps += 's'; }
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
  if (x.kind === 'done') return x.mine ? theirsShow(x) : doneShow(x, lost.size);
  // One against the clock opens where it is done. Short of an exercise it is another workout.
  if (x.kind === 'feat') return featShow(x, lost.size);
  _got = x; const was = x.src && (state.myPlans || []).find((p) => p.src === x.src);   // an older one from the same sender
  const nameOf = (e) => (has(e.id) ? null : cleanText(x.custom[e.id].name, 80));
  const show = (l) => { const known = l.filter((e) => has(e.id)), own = l.filter((e) => !has(e.id)); return exRowsHTML(known.map((e) => ({ ...e, name: EXERCISES[e.id].name }))) + own.map((e) => `<div class="ex-row"><span class="ex-row-main"><span class="ex-row-name">${nameOf(e)}</span><span class="ex-row-sub">Made by the sender</span></span><span class="ex-row-n">${e.sets} × ${attr(e.reps)}</span></div>`).join(''); };
  const tab = window.isIOS?.() && !window.isStandalone?.();
  window.closeSheet('link-paste');
  sheet({ id: 'shared', title: x.name, width: 560, onClose: () => { _got = null; }, body: `
    <p class="dim">${was ? `A newer version of ${attr(was.name)}, which you have:` : x.kind === 'plan' ? `A plan someone shared: ${plural(x.weeks, 'week')}, ${plural(x.days.length, 'day')} a week.` : `A workout someone shared: ${plural(x.exercises.length, 'exercise')}, about ${estMinutes(x.exercises)} min.`} Weights are worked out for you, not copied.</p>
    ${x.kind === 'plan' ? x.days.map((d) => `<h3 class="brief-h">${d.label}</h3><div class="ex-list">${show(d.exercises)}</div>`).join('') : `<div class="ex-list">${show(x.exercises)}</div>`}
    ${lost.size ? `<p class="dim fs13">${plural(lost.size, 'exercise')} left out: this version of the app does not have ${lost.size === 1 ? 'it' : 'them'}.</p>` : ''}
    ${tab ? TAB : ''}`,
    foot: was ? '<div class="ph-foot"><button class="btn btn-secondary btn-lg" onclick="sharedKeep()">Add as another</button><button class="btn btn-fire btn-lg" onclick="sharedNewer()">Update mine</button></div>' : x.kind === 'plan' ? '<button class="btn btn-fire btn-lg w100" onclick="sharedKeep()">Add to my plans</button>' : '<div class="ph-foot"><button class="btn btn-secondary btn-lg" onclick="sharedStart()">Start now</button><button class="btn btn-fire btn-lg" onclick="sharedKeep()">Save workout</button></div>' });
  return true;
}
function featShow(x, lost) {
  const f = x.feat, unit = { m: ' m', s: ' sec', reps: '' }; _got = x; window.closeSheet('link-paste');
  sheet({ id: 'shared', title: x.name, width: 560, onClose: () => { _got = null; }, body: `<p class="dim">A workout against the clock someone sent you: ${f.kind === 'time' ? (f.steps ? `rounds of ${f.steps.join(', ')}` : plural(f.rounds, 'round')) : f.kind === 'amrap' ? `as many rounds as you can in ${f.mins} minutes` : `every minute for ${f.mins} minutes`}.${x.v ? ' They left a score to beat.' : ''}</p>
    <div class="ex-list">${f.moves.map(([id, n, w]) => { const ex = EXERCISES[id]; return `<div class="ex-row">${ex ? exThumbHTML({ ...ex, id }) : ''}<span class="ex-row-main"><span class="ex-row-name">${ex ? ex.name : x.custom[id] ? cleanText(x.custom[id].name, 80) : 'Not in this app'}</span>${w ? `<span class="ex-row-sub">${formatWeight(w)}</span>` : ''}</span><span class="ex-row-n">${f.steps && moveUnit(id) === 'reps' ? '' : `${n}${unit[moveUnit(id)]}`}</span></div>`; }).join('')}</div>
    ${lost ? '<p class="dim fs13">This version of the app does not have all of its exercises, so it cannot be done here.</p>' : ''}`,
    foot: lost ? '<button class="btn btn-secondary btn-lg w100" onclick="closeSheet(\'shared\')">Close</button>' : '<button class="btn btn-fire btn-lg w100" onclick="featTake()">Keep it</button>' });
  return true;
}
window.featTake = () => { const x = _got; if (!x?.feat) return; const mine = adopt(x), id = takeOwn({ ...x.feat, moves: x.feat.moves.map(([m, ...r]) => [mine([{ id: m }])[0].id, ...r]) }); if (!id) return; window.closeSheet('shared'); cue('setDone'); dareOwn(id, x.v); };
const TAB = '<p class="keep-note">Do you open Fitness Forge from your Home Screen? This is a separate copy in Safari. Copy the link you were sent, and in that one choose Paste one under Train, My plans.</p>';
// Their own sets, from somebody you train.
function theirsShow(x) {
  const had = isKept(x), t = theirsHTML(x); window.closeSheet('link-paste'); if (had) { window.closeSheet('person'); window.navigate('myplans'); window.personOpen(had.id); toast(`${had.name} sent you that one before`); return true; }
  window.closeSheet('person'); sheet({ id: 'shared', title: x.name, width: 560, body: t.body + (window.isIOS?.() && !window.isStandalone?.() ? TAB : ''), foot: t.foot });
  return true;
}
// A newer version of a plan from the same sender takes the place of the one
// there is. Whoever follows it stays in the week they are in.
window.sharedNewer = () => {
  const x = _got, old = x && (state.myPlans || []).find((p) => p.src === x.src); if (!old) return;
  const before = copy(old), run = running(old.id) ? copy(state.goalProgram) : null, mine = adopt(x), had = tagged(old).days.filter((d) => d.was != null), by = had.map((d) => d.label), used = new Set();
  const days = x.days.map((d) => ({ label: d.label, exercises: mine(d.exercises), was: null }));
  days.forEach((d) => { const i = by.findIndex((l, j) => l === d.label && !used.has(j)); if (i >= 0) { used.add(i); d.was = i; } });
  if (days.length === by.length) days.forEach((d, i) => { if (d.was == null && !used.has(i)) { used.add(i); d.was = i; } });   // the same days under other names
  const on = days.length === old.days.length ? onOf(old) : null;
  if (!put({ name: x.name, weeks: Math.max(x.weeks, run ? programProgress(run, getProgram(old.id)).week : 1), easyEvery: x.easyEvery, progress: x.progress, rest: x.rest, src: x.src, id: old.id, on, days })) return toast('Not saved: storage is full', { type: 'danger' });
  window.closeSheet('shared'); cue('setDone'); _edit = null; window.navigate('myplans'); rerender();
  toast(`${x.name} is up to date`, { action: { label: 'Undo', fn: () => { savePlan(before); if (run) { state.goalProgram = run; save(); } rerender(); } } });
};
// Sets someone wrote down for you while you trained together.
function doneShow(x, lost) {
  const here = everySession().some((s) => Math.abs(Date.parse(s.date) - x.at) < 6e4), d = new Date(x.at).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), n = x.exercises.reduce((a, e) => a + e.sets.length, 0);
  _got = x; window.closeSheet('link-paste');
  sheet({ id: 'shared', title: x.name, width: 560, onClose: () => { _got = null; }, body: `<p class="dim">${here ? 'This one is already in your log.' : `Your sets from ${d}${x.by ? `, written down by ${attr(x.by)}` : ''}: ${plural(n, 'set')}.`}</p>
    <div class="ex-list">${x.exercises.map((e) => { const ex = EXERCISES[e.id]; return `<div class="ex-row">${ex ? exThumbHTML({ ...ex, id: e.id }) : ''}<span class="ex-row-main"><span class="ex-row-name">${ex ? ex.name : cleanText(x.custom[e.id].name, 80)}</span><span class="ex-row-sub">${saySets(e.sets)}</span></span></div>`; }).join('')}</div>
    ${lost ? `<p class="dim fs13">${plural(lost, 'exercise')} left out: this version of the app does not have ${lost === 1 ? 'it' : 'them'}.</p>` : ''}`,
    foot: here ? '<button class="btn btn-secondary btn-lg w100" onclick="closeSheet(\'shared\')">Close</button>' : '<button class="btn btn-fire btn-lg w100" onclick="doneKeep()">Add to my workouts</button>' });
  return true;
}
window.doneKeep = async () => {
  const x = _got; if (!x) return; const r = addLifts({ sessions: [{ start: x.at, label: x.name, min: x.min, from: 'Link', with: x.by, notes: '', exercises: adopt(x)(x.exercises).map((e) => ({ exId: e.id, sets: asSets(e.sets) })) }] });
  if (!r.ok) return toast('Not saved: storage is full', { type: 'danger' });
  window.closeSheet('shared'); cue('setDone'); window.navigate('history'); window.refreshCurrentPage?.();
  toast(r.added ? 'In your workouts now' : 'That one was here already', r.added ? { action: { label: 'Undo', fn: () => { r.undo(); window.refreshCurrentPage?.(); } } } : {});
};
// The one that came with an earlier link is the same exercise.
const sameOwnEx = (c) => { const n = cleanCustomExercise(c); return Object.entries(state.customExercises || {}).find(([, y]) => y.name.toLowerCase() === n.name.toLowerCase() && y.muscle === n.muscle)?.[0]; };
// Exercises the sender made come along under an id of this app's own making.
function adopt(x) {
  const ids = {};
  return (list) => list.map((e) => { if (!has(e.id)) ids[e.id] ||= sameOwnEx(x.custom[e.id]) || addCustomExercise(cleanCustomExercise(x.custom[e.id])); return { ...e, id: ids[e.id] || e.id }; });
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
