import { state, save, setPlanDays, setProgram, formatWeight, weightUnitLabel, distUnitLabel, localDateStr, pruneIdMap, cleanCustomExercise, cleanMetricDefs, cleanMetricLog, renameSavedWorkout, deleteSavedWorkout, todayMods, setTodayMods } from '../store.js';
import { rankWidgetHTML } from './achievements.js';
import { p500DashCardHTML } from './project500.js';
import { trainingWeek } from '../engine/gamify.js';
import { generateProgram, buildPhaseWorkouts, fewReps } from '../engine/generator.js';
import { PHASE_NAMES, PHASE_DESCS, EXERCISES, goalsOf, toItemSet } from '../data/exercises.js';
import { logRowHTML } from './history.js';
import { exPhotoURL, exThumbHTML } from './modal.js';
import { exRowsHTML, exListHTML, sessionBriefHTML, sessionFactsHTML, sessionStatsHTML, fitNoteHTML, fitToday, forLogger, saveSession, easyOfferHTML, backHTML, backNow, muscleTileHTML, recoveryNow, weekNow } from './session-view.js';
import { estMinutes, setsOf } from '../engine/session-fit.js';
import { WEEK, dayIndex, todayPlan, phaseOfWeek, keyOf } from '../engine/week-plan.js';
import { breakNow } from '../engine/checkin.js';
import { freshSplit, byFreshness } from '../engine/recovery.js';
import { photoLayer, pageHeader, toast, sheet, sure, icon } from './ui.js';
import { keepCopy, backupNudgeHTML, putRoutes } from './vault.js';
import { cleanRoute, pastList } from '../engine/past.js';
import { activityRowHTML } from './past.js';
import { nextSession, runDoneHTML } from './programs.js';
import { hurtTodayHTML, hurtWords } from './hurts.js';
import { coachTodayHTML } from './coach.js';
import { gamesRowHTML } from './games.js';
import { reviewNudgeHTML } from './review.js';
import { challengeRowHTML } from './challenges.js';
import { hiitRowHTML } from './hiit.js';
import { cue } from './feedback.js';

// ── HELPERS ──
function phaseKey(n) { return `phase${n}`; }

// ── SESSION SUMMARIES ──
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const esc = (x) => String(x ?? '').replace(/[<>"&]/g, '').replace(/'/g, '&#39;');
// Starts the logger with this session; used by the dashboard and Workout page.
function startCall(w, dayName, phase) {
  const list = JSON.stringify(forLogger(w.exercises)).replace(/'/g, '&#39;');
  return `window.startActiveWorkout("${dayName}-phase${phase}", "${esc(w.label)}", ${list})`;
}
// ── TODAY'S PLACE IN THE PLAN ──
// The session on today, or one from another day this week that was picked in its
// place. Today and Workout both read it here.
// It is kept with today's other changes, so a reload does not lose it.
const SHORT = 20;
// Nothing from before the plan, a change of days or the end of a break is owed.
const planSince = () => Math.max(Number(state.program.createdAt) || 0, Number(state.program.since) || 0, breakNow(state.sessions)?.since || 0);
function planNow() {
  const p = state.program, t = todayPlan({ split: p.splitDays || [], sessions: state.sessions, log: state.workoutLog, since: planSince() });
  const day = DAYS[new Date().getDay()], m = todayMods(), slot = m.pick ? (p.splitDays || []).find((d) => d.day === m.pick && d.type === 'strength') : null, picked = slot && !t.done[m.pick] ? slot : null;
  if (m.pick && !picked) _unpick();   // done, or gone from the plan: the short time was only for it
  return { ...t, picked: !!picked, slot: picked || (t.early ? { day, type: 'rest', label: 'Rest' } : t.today), day: picked?.day || day };
}
const _unpick = () => { const m = todayMods(); setTodayMods({ pick: null, short: false, ...(m.short ? { minutes: m.was } : {}) }); };
window.pickSession = (day, short = false) => {
  if (todayMods().pick) _unpick();
  if (day) setTodayMods({ pick: day, ...(short ? { was: todayMods().minutes, minutes: SHORT, short: true } : {}) });
  cue('select'); window.refreshCurrentPage?.(); window.scrollTo({ top: 0 });
};
// A session missed earlier in the week is offered, never counted against anyone.
function otherSessionHTML(t, quiet = false) {
  const row = (say, day, btn, link, short) => `<div class="today-alt${short ? ' has-two' : ''}"><p>${say}</p>${btn ? `<button class="${link ? 'sec-link' : 'btn btn-secondary'}" onclick="pickSession('${day}')">${btn}</button>` : ''}${short ? `<button class="${link ? 'sec-link' : 'btn btn-secondary'}" onclick="pickSession('${day}', true)">Short version, ${SHORT} min</button>` : ''}</div>`;
  if (t.picked) return row(t.tomorrow && t.tomorrow.day !== t.day ? `${t.tomorrow.label} is tomorrow. If you are sore then, take it a day later.` : `From ${t.day}.`, '', `Back to today’s plan`, true);
  if (t.slot?.type === 'strength') return t.late ? row(`${t.late.label} from ${t.late.day} is still to do.`, t.late.day, 'Do that instead', true, true) : '';
  if (t.late) return row(`${t.late.label} from ${t.late.day} is still to do.`, t.late.day, 'Do it today', quiet, true);
  if (t.next) return row(`${t.early ? `You did today’s session on ${new Date(`${t.early}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })}. ` : ''}Next is ${t.next.label} on ${t.next.day}.`, t.next.day, 'Do it today', true);
  return '';
}
const PHASE_BARE = ['', 'One more set of the main moves.', 'The same sets, and the next move up whenever you are ready.', 'The most sets of the plan.'];
const PHASE_SAYS = ['', 'More sets than before, to build muscle.', 'Heavier weights and fewer reps.', 'The heaviest sets of the plan, for few reps.'];
const _bare = () => !toItemSet(state.profile?.equipment || 'full_gym').size;
// A plan with no equipment made before moves had a next one up.
function oldPlanHTML() {
  if (!_bare() || state.settings.bareAsked || state.program.ended || !fewReps(state.program)) return '';
  return `<section class="card nudge" id="old-plan"><div><h2>Workouts that get harder</h2><p>With no equipment, your plan only asked for fewer reps of the same moves. A new version goes from one move to a harder one when you are ready. Your days, week and history stay.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="oldPlanNew()">Update my workouts</button><button class="sec-link" onclick="oldPlanNo()">Keep mine</button></div></section>`;
}
window.oldPlanNo = () => { state.settings.bareAsked = true; save(); window.refreshCurrentPage?.(); };
window.oldPlanNew = () => {
  const p = state.program, pr = state.profile, before = p.phaseWorkouts;
  p.phaseWorkouts = buildPhaseWorkouts(pr.equipment, pr.level || 'beginner', goalsOf(pr), p.splitDays || []); save(); cue('select'); window.refreshCurrentPage?.();
  toast('Workouts updated', { action: { label: 'Undo', fn: () => { p.phaseWorkouts = before; save(); window.refreshCurrentPage?.(); } } });
};
function planNoteHTML() {
  const p = state.program, total = p.totalWeeks || 16, w = state.currentWeek, ph = phaseOfWeek(w, total);
  if (p.ended) return `<section class="card nudge" id="plan-ended"><div><h2>That was all ${total} weeks</h2><p>Start again with new exercises, or pick something to work towards.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="planRenew()">Start a new ${total} weeks</button><button class="sec-link" onclick="navigate('coach')">See the goals</button></div></section>`;
  return ph > 1 && ph === state.currentPhase && phaseOfWeek(w - 1, total) < ph ? `<p class="phase-note"><b>New phase, ${PHASE_NAMES[ph - 1].toLowerCase()}.</b> ${(_bare() ? PHASE_BARE : PHASE_SAYS)[ph - 1]}</p>` : '';
}
const _planCopy = () => JSON.parse(JSON.stringify({ program: state.program, currentPhase: state.currentPhase, currentWeek: state.currentWeek, d: state.profile.daysPerWeek }));
const _planUndo = (b) => ({ label: 'Undo', fn: () => { const { d, ...x } = b; Object.assign(state, x); state.profile.daysPerWeek = d; save(); window.refreshCurrentPage?.(); } });
window.planRenew = () => {
  const b = _planCopy(), days = (state.program.splitDays || []).filter((d) => d.type === 'strength').map((d) => d.day);
  setProgram(generateProgram({ ...state.profile, daysPerWeek: days.length, weeks: state.program.totalWeeks })); setPlanDays(days, 0);
  window.refreshCurrentPage?.(); toast('New plan, week 1', { action: _planUndo(b) });
};

// ── WHICH DAYS ──
let _days = null;
const _daysSay = () => {
  const now = (state.program.splitDays || []).filter((d) => d.type === 'strength').length, n = _days.length;
  return n < 2 || n > 6 ? 'Pick two to six days.' : n === now ? `${n} days. Same workouts, on the days you pick.` : `${n} days instead of ${now}. This builds new workouts. Your week and history stay.`;
};
export const dayChipsHTML = (on, call) => `<div class="day-pick" role="group" aria-label="Training days">${WEEK.map((d) => `<button class="${on.includes(d) ? 'is-on' : ''}" aria-pressed="${on.includes(d)}" aria-label="${d}" onclick="${call}('${d}')">${d.slice(0, 3)}</button>`).join('')}</div>`;
const _daysBody = () => `${dayChipsHTML(_days, 'dayFlip')}<p class="keep-note" aria-live="polite">${_daysSay()}</p>`;
window.daysSheet = () => {
  _days = (state.program?.splitDays || []).filter((d) => d.type === 'strength').map((d) => d.day);
  sheet({ id: 'days-sheet', title: 'Your training days', body: _daysBody(), foot: '<button class="btn btn-fire btn-lg w100" onclick="daysSave()">Save</button>' });
};
window.dayFlip = (d) => {
  _days = _days.includes(d) ? _days.filter((x) => x !== d) : [..._days, d];
  const el = document.querySelector('#days-sheet .modal-body'); el.innerHTML = _daysBody(); el.querySelector(`[aria-label="${d}"]`).focus({ preventScroll: true });
  document.querySelector('#days-sheet .btn-fire').disabled = _days.length < 2 || _days.length > 6;
};
window.daysSave = () => {
  const b = _planCopy(), old = (state.program.splitDays || []).filter((d) => d.type === 'strength').map((d) => d.day);
  if (_days.length < 2 || _days.length > 6) return;
  window.closeSheet('days-sheet'); if (old.length === _days.length && old.every((d) => _days.includes(d))) return;
  if (_days.length !== old.length) {
    const { currentPhase, currentWeek, program } = state;
    state.profile.daysPerWeek = _days.length; setProgram({ ...generateProgram({ ...state.profile, weeks: program.totalWeeks }), weekOf: program.weekOf, createdAt: program.createdAt });
    Object.assign(state, { currentPhase, currentWeek }); state.program.weekOf = program.weekOf;
  }
  setPlanDays(_days, 0); window.refreshCurrentPage?.(); toast('Days changed', { action: _planUndo(b) });
};
// Starts what Today shows, from the end of the first-run questions.
window.startToday = () => document.querySelector('#page-dashboard .today-card [data-start]')?.click();

// ── DASHBOARD ──
export function renderDashboard() {
  const { profile, program, workoutLog } = state, begun = [workoutLog, state.cardioLog, state.activityLog, state.hiitState?.logs, state.nutritionLog, state.bodyLog, state.sleepLog].some((l) => l?.length);
  if (!profile || !program) return '<div style="padding:40px"><p class="dim">No program found. Start onboarding.</p></div>';
  // One question at a time, and none between a person and their workout.
  const back = backNow(), easy = back ? '' : easyOfferHTML(), coach = back ? '' : coachTodayHTML(), asks = /gc-hint/.test(coach), day = _day();
  const nudge = back || easy ? '' : runDoneHTML() || oldPlanHTML() || backupNudgeHTML() || reviewNudgeHTML() || (asks && workoutLog.length > 2 ? coach : '');
  return `
<div class="dash">
  <div class="dash-main">
    ${back ? backHTML(day.next || program.ended ? '' : `Your plan waited at week ${state.currentWeek}.`) : `${easy}${day.next ? '' : planNoteHTML()}`}${_todayCardHTML(day)}
    ${hurtTodayHTML()}${asks ? '' : coach}${back ? '' : _smallHTML()}
    ${p500DashCardHTML()}
    ${day.open ? '' : _recoveryCardHTML(!!day.did)}
  </div>
  <div class="dash-side">
    ${_weekCardHTML(day)}
    ${nudge}
    ${begun ? rankWidgetHTML() : ''}
  </div>
</div>`;
}

// ── WHAT TODAY IS ──
// Read once for the whole page. `open`: a workout is planned and still to do.
// `did`: what heads the day once that is over. A stretch or a deck of cards is
// not the workout; a run on a day without one is.
function _day() {
  const next = nextSession(), t = planNow(), isToday = (d) => localDateStr(new Date(d)) === localDateStr(), byDate = new Map((state.sessions || []).map((s) => [s?.date, s]));
  const lifts = (state.workoutLog || []).filter((l) => l?.date && l.type !== 'rest' && isToday(l.date)), side = (l) => l.type === 'mobility' || !!byDate.get(l.date)?.game;
  const up = !!next && (next.due || !!todayMods().run), planned = next ? up : t.slot?.type === 'strength', acts = pastList(state).filter((x) => isToday(x.t)), hiit = (state.hiitState?.logs || []).filter((h) => h?.date === localDateStr());
  const main = lifts.find((l) => !side(l)) || null;
  const did = main ? { log: main } : planned ? null : acts[0] ? { act: acts[0] } : hiit[0] ? { hiit: hiit[0] } : lifts[0] ? { log: lifts[0] } : null;
  return { next, t, planned, rest: !!next && !up && !did, open: planned && !did, did, lifts: lifts.filter((l) => l !== did?.log), acts: acts.filter((x) => x !== did?.act), hiit: hiit.filter((h) => h !== did?.hiit) };
}
// What someone does beside their plan: today's part of a challenge, and HIIT.
function _smallHTML() { const l = challengeRowHTML() + hiitRowHTML(); return l ? `<section class="card list-card" id="today-small"><h2>On the side</h2>${l}</section>` : ''; }
// What else was done today, under what heads it.
function _alsoHTML({ did, lifts, acts, hiit }) {
  const rows = [...lifts.map((l) => logRowHTML(l)), ...acts.map(activityRowHTML), ...hiit.map((h) => `<button class="ex-row" onclick="navigate('hiit')"><span class="ex-thumb log-ic">⚡</span><span class="ex-row-main"><span class="ex-row-name">${esc(h.type || 'HIIT')}</span></span><span class="ex-row-n">${Math.round(Number(h.mins) || 0)} min</span></button>`)];
  return rows.length ? `<h3 class="brief-h">${did ? 'Also today' : 'Done today'}</h3><div class="today-list">${rows.join('')}</div>` : '';
}

const _doneToday = () => (state.workoutLog || []).find((l) => l?.date && l.type !== 'rest' && localDateStr(new Date(l.date)) === localDateStr());
// The session that is up, from the same phaseWorkouts the Workout page renders,
// and what starts it. Today and Train both show this one. A plan the person put
// first leads with its next session, whatever the day.
function _upNow({ next, t, rest }) {
  if (rest) return { sched: { label: 'Rest day', type: 'rest' }, fit: null, w: null, has: false, start: '' };
  const sched = next ? { label: next.session.label, type: 'strength' } : t.slot;
  const plan = next ? next.session : sched?.type === 'strength' ? state.program.phaseWorkouts?.[phaseKey(state.currentPhase)]?.[t.day] : null;
  const fit = next ? next.fit : plan?.exercises?.length ? fitToday(plan.exercises, { grow: true }) : null, w = fit ? { ...plan, exercises: fit.list } : plan, has = !!w?.exercises?.length;
  return { sched, fit, w, has, start: !has ? '' : next ? `programStartSession(${next.index}, ${next.week})` : startCall(w, t.day, state.currentPhase) };
}
// What is still to do today, for the page of an exercise in it.
window.todayIds = () => { if (!state.program) return []; const d = _day(); return d.open ? (_upNow(d).w?.exercises || []).map((e) => e.id) : []; };
function _todayCardHTML(day) {
  const { program, currentWeek } = state;
  const now = new Date();
  const { next, t, did } = day, { sched, fit, w, has, start } = _upNow(day);
  const done = did?.log, act = did?.act, hiit = did?.hiit;
  // Once trained, the photo is from what was actually done, not what was planned.
  const doneIds = done ? (state.sessions || []).find((x) => x.date === done.date)?.exercises?.map((e) => e.exId) : null;
  const photoEx = (doneIds || (has && !did ? w.exercises.map((e) => e.id) : [])).map((id) => EXERCISES[id]).find((e) => e?.imgKey) || null;
  const title = done ? done.label : act ? esc(act.name) : hiit ? esc(hiit.type || 'HIIT') : sched?.label || 'Rest day';
  const when = day.rest ? `${now.toLocaleDateString('en-US', { weekday: 'long' })} · ${next.prog.name}, week ${next.week} of ${next.prog.weeks}` : next ? `${next.prog.name} · Week ${next.week} of ${next.prog.weeks}, session ${next.index + 1} of ${next.of}` : `${now.toLocaleDateString('en-US', { weekday: 'long' })} · Week ${currentWeek} of ${program.totalWeeks}`;
  const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  let stats = '', list = '', cta = '';
  if (done) {
    const s = (state.sessions || []).find((x) => x.date === done.date);
    const sets = s ? s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.completed && !x.warmup && !x.drop).length, 0) : 0;
    stats = [done.duration ? stat(done.duration, 'min') : '', sets ? stat(sets, sets === 1 ? 'set' : 'sets') : '', done.totalVolume ? stat(formatWeight(done.totalVolume, false), `${weightUnitLabel()} lifted`) : ''].join('');
    cta = `<div class="today-two"><button class="btn btn-secondary btn-lg" onclick="workoutOpen(${Date.parse(done.date)})">View session</button>${sets && Number.isFinite(s.id) ? `<button class="btn btn-secondary btn-lg" onclick="sessionPicture(${s.id})">Share a picture</button>` : ''}</div>`;
  } else if (act) {
    stats = [act.distM ? stat((act.distM / (distUnitLabel() === 'km' ? 1000 : 1609.344)).toFixed(2), distUnitLabel()) : '', act.sec ? stat(Math.round(act.sec / 60), 'min') : ''].join('');
    cta = `<button class="btn btn-secondary btn-lg w100" onclick="pastOpen('${act.log}', ${act.id})">View activity</button>`;
  } else if (hiit) {
    stats = stat(Math.round(Number(hiit.mins) || 0), 'min'); cta = '<button class="btn btn-secondary btn-lg w100" onclick="navigate(\'hiit\')">View HIIT</button>';
  } else if (has) {
    list = `${sessionBriefHTML(w.exercises)}<h3 class="brief-h">Exercises</h3><div class="today-list">${exRowsHTML(w.exercises.slice(0, 3))}${w.exercises.length > 3 ? `<button class="today-more" aria-expanded="false" onclick="todayMore(this)">${w.exercises.length - 3} more</button><div hidden>${exRowsHTML(w.exercises.slice(3))}</div>` : ''}</div>`;
    cta = `${fitNoteHTML(fit)}<button class="btn ${backNow() ? 'btn-secondary' : 'btn-fire'} btn-lg w100" data-start onclick='${start}'>Start workout</button>`;
  } else if (sched?.type === 'cardio') {
    cta = '<div class="today-two"><button class="btn btn-fire btn-lg" onclick="navigate(\'run\')">Start activity</button><button class="btn btn-secondary btn-lg" onclick="logActivity()">Log it after</button></div>';
  } else {
    cta = '<button class="btn btn-secondary btn-lg w100" onclick="bodyMapStretchFor([])">Stretch</button>';
  }
  // Everything in it leans on what hurts.
  const none = !did && !has && fit?.dropped.some((x) => x.why === 'hurt');
  if (none) cta = `${fitNoteHTML(fit)}<button class="btn btn-fire btn-lg w100" onclick="navigate('bodymap')">Train something else</button>`;
  // One already running comes first: the button goes back to it.
  if (has && !did && document.body.classList.contains('session-on')) cta = '<button class="btn btn-fire btn-lg w100" onclick="openWorkout()">Back to your workout</button>';
  return `
<section class="card today-card${photoEx ? ' has-photo' : ''}">
  <div class="today-top">
    ${photoEx ? photoLayer(exPhotoURL(photoEx, 0), `${photoEx.name}, today's first movement`) : ''}
    <div class="today-id"><div class="today-when">${did ? '<span class="today-done">✓ Completed</span>' : when}</div><h1 class="hero-title">${title}</h1></div>
  </div>
  <div class="today-body">
    ${has && !did ? sessionStatsHTML(w.exercises) : stats ? `<div class="today-stats">${stats}</div>` : `<p class="dim today-note">${none ? `Everything in this workout leans on your ${hurtWords()}.` : sched?.type === 'cardio' ? 'Easy to moderate effort.' : 'Easy movement, sleep and food. The next session is stronger for it.'}</p>`}
    ${cta}
    ${next ? _runLineHTML(day) : done ? _nextLineHTML(t) : otherSessionHTML(t, !!did)}
    ${list}
    ${_alsoHTML(day)}
  </div>
</section>`;
}

// The rest of the list opens where it is; Workout is for changing it.
window.todayMore = (b) => { const more = b.nextElementSibling; more.hidden = false; b.remove(); more.querySelector('button')?.focus({ preventScroll: true }); };
// After training: what is next, and what today's plan was if it was something else.
function _nextLineHTML(t) {
  const left = t.slot?.type === 'strength' && !t.done[t.slot.day] ? t.slot : null, say = left ? `${left.label} was planned for today.${dayIndex(new Date()) < 6 ? ' It will be offered again this week.' : ''}` : t.late ? `${t.late.label} from ${t.late.day} is still to do this week.` : t.next ? `Next is ${t.next.label} on ${t.next.day}.` : 'That was the last one this week.';
  return `<div class="today-alt"><p>${say}</p></div>`;
}

// The same for a program: its sessions come in order, on its own days.
function _runLineHTML({ next, did, rest }) {
  const at = new Date(`${next.next}T12:00:00`), tm = new Date(); tm.setDate(tm.getDate() + 1);
  const on = next.next === localDateStr(tm) ? 'tomorrow' : `on ${at.toLocaleDateString('en-US', { weekday: 'long' })}`, name = next.session.label;
  const row = (say, btn, call) => `<div class="today-alt"><p>${say}</p>${btn ? `<button class="sec-link" onclick="${call}">${btn}</button>` : ''}</div>`;
  if (did) return row(next.due ? `${name} was planned for today. It waits until you are ready.` : `Next is ${name} ${on}.`);
  if (rest) return row(next.late ? `${name} is still to do this week.` : `Next is ${name} ${on}.`, 'Do it today', 'runToday(true)');
  return next.due ? '' : row('Not one of your training days.', 'Rest today', 'runToday(false)');
}
window.runToday = (on) => { setTodayMods({ run: !!on }); cue('select'); window.refreshCurrentPage?.(); window.scrollTo({ top: 0 }); };

const _monday = (d = new Date()) => { const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };

// Monday to Sunday against the person's own goal, the same week and number the
// training-week streak uses.
function _weekCardHTML({ next, t }) {
  const { trained, count: n, goal } = trainingWeek(), split = state.program.splitDays || [];
  const mon = _monday(), now = dayIndex(new Date());
  const cells = WEEK.map((name, i) => {
    const d = new Date(mon); d.setDate(mon.getDate() + i);
    const key = localDateStr(d), on = trained.has(key), plan = next ? !on && next.days.includes(key) && { label: next.prog.name } : !on && i >= now ? split.find((x) => x?.day === name && x.type === 'strength' && !t.done[name]) : null;
    const say = `${name} ${d.getDate()}${on ? ', trained' : plan ? `, ${plan.label}` : ''}`;
    return `<button class="wk-day ${on ? 'on' : plan ? 'plan' : ''} ${i === now ? 'today' : ''}" title="${esc(say)}" aria-label="${esc(say)}" onclick="${on ? `weekDay('${key}')` : `navigate('${next ? 'programs' : 'schedule'}')`}"><span>${name[0]}</span><i>${on ? '✓' : d.getDate()}</i></button>`;
  }).join('');
  const kg = (state.workoutLog || []).reduce((a, l) => a + (l?.totalVolume > 0 && new Date(l.date) >= mon ? l.totalVolume : 0), 0);
  const games = gamesRowHTML(), lifted = kg ? `<button class="sec-link" onclick="navigate('analytics')">${formatWeight(kg, false)} ${weightUnitLabel()} lifted</button>` : '';
  return `<section class="card"><div class="card-head"><h2>This week</h2><span>${n >= goal ? `Goal of ${goal} met` : `${n} of ${goal} days`}${n ? ' <button class="sec-link wk-share" onclick="shareOpen(\'week\')">Share</button>' : ''}</span></div><div class="wk-days">${cells}</div>${lifted || games ? `<div class="wk-foot">${lifted}${games}</div>` : ''}</section>`;
}
// A day in the week opens what was done on it.
window.weekDay = (key) => {
  const of = (d) => localDateStr(new Date(d)) === key, l = (state.workoutLog || []).filter((x) => x?.date && x.type !== 'rest' && of(x.date)), a = l.length ? null : pastList(state).find((x) => of(x.t));
  if (l.length) window.histDay(key); else if (a) window.pastOpen(a.log, a.id); else window.navigate('hiit');
};

// How recovered each muscle is, freshest first, and the session that suits it.
const SMALL = new Set(['lower_back', 'obliques', 'adductors', 'neck']);   // on the body map, not here
function _recoveryCardHTML(trained = false) {
  if (!(state.sessions || []).length && !(state.cardioLog || []).length) return '';
  const week = Object.fromEntries(weekNow().map((w) => [w.id, w]));
  const rec = recoveryNow(), split = freshSplit(rec, Date.now(), Object.fromEntries(Object.values(week).map((w) => [w.id, w.short])));
  const list = byFreshness(rec).filter((r) => !SMALL.has(r.id));
  const name = (id) => rec.find((r) => r.id === id).label.toLowerCase();
  const tired = list.filter((r) => r.status === 'tired').slice(-3).reverse();
  const names = split ? split.muscles.map(name) : [];
  return `
<section class="card rec-card"><div class="card-head"><h2>Fresh muscles</h2><button class="sec-link" onclick="navigate('bodymap')">Body map</button></div>
  <p class="rec-lead">${split ? `Freshest together: <b>${names.slice(0, -1).join(', ')}${names.length > 1 ? ' and ' : ''}${names.at(-1)}</b>.` : 'Everything has been worked hard lately. A rest day or a walk fits best.'}${tired.length ? ` Still recovering: ${tired.map((r) => r.label.toLowerCase()).join(', ')}.` : ''}</p>
  <div class="mt-row">${list.map((r) => muscleTileHTML(r, r, { note: week[r.id] ? `${week[r.id].done} of ${week[r.id].lo} sets` : '' })).join('')}</div>
  <p class="dim fs13 rec-foot">Sets are this week’s, Monday to Sunday.</p>
  ${split && !trained ? `<button class="btn btn-secondary w100" onclick="bodyMapTarget(${JSON.stringify(split.muscles).replace(/"/g, "'")})">Build a ${split.label.toLowerCase()} session</button>` : ''}
</section>`;
}

// ── WHAT IS UP, FOR THE TRAIN PAGE ──
// The same day Today shows, in one card: start it, or see all of it.
export function upNextHTML() {
  if (!state.profile || !state.program) return '';
  const day = _day(), { next, t, did } = day, { sched, fit, w, has, start } = _upNow(day), live = document.body.classList.contains('session-on');
  const ex = !did && has ? EXERCISES[(w.exercises.find((e) => EXERCISES[e.id]?.imgKey) || w.exercises[0]).id] : null, id = ex && w.exercises.find((e) => EXERCISES[e.id] === ex).id;
  const none = !did && !has && fit?.dropped.some((x) => x.why === 'hurt');
  const title = did ? did.log?.label || esc(did.act?.name || did.hiit?.type || 'HIIT') : sched?.label || 'Rest day', sets = has ? w.exercises.reduce((a, e) => a + setsOf(e), 0) : 0;
  const sub = did ? '✓ Done today' : has ? `${w.exercises.length} exercises, ${sets} sets, ${estMinutes(w.exercises)} min` : none ? `Everything in it leans on your ${hurtWords()}.` : sched?.type === 'cardio' ? 'Easy to moderate effort' : 'Nothing planned today';
  const see = `<button class="btn btn-secondary btn-lg" onclick="navigate('${next ? 'programs' : 'workout'}')">See it</button>`;
  return `<section class="card tr-up"><div class="tr-top">${id ? exThumbHTML({ ...ex, id }) : ''}<div><div class="tr-when">${next && !did ? next.prog.name : t.picked && !did ? `From ${t.day}` : 'Today'}</div><h2>${title}</h2><p>${sub}</p></div></div>
  ${live ? '<button class="btn btn-fire btn-lg w100" onclick="openWorkout()">Back to your workout</button>' : did ? '' : has ? `<div class="tr-go"><button class="btn btn-fire btn-lg" onclick='${start}'>Start workout</button>${see}</div>` : sched?.type === 'cardio' ? '<button class="btn btn-fire btn-lg w100" onclick="navigate(\'run\')">Start activity</button>' : ''}
  ${next ? _runLineHTML(day) : did ? _nextLineHTML(t) : otherSessionHTML(t, true)}</section>`;
}
// Where the plan stands, in a few words.
export const planWords = () => { const t = planNow(), l = (state.program.splitDays || []).filter((d) => d.type === 'strength'); return `Week ${state.currentWeek} of ${state.program.totalWeeks}, ${l.filter((d) => t.done[d.day]).length} of ${l.length} done this week`; };

// ── WORKOUT ──
let _planOpen = false;
window.workoutPlanOpen = (v) => { _planOpen = !!v; };
export function renderWorkout() {
  const { profile, program, currentPhase, currentWeek } = state;
  if (!profile || !program) return '<p class="dim">No program found.</p>';

  const t = planNow(), dayName = t.day, todaySchedule = t.slot;
  const phData   = program.phaseWorkouts?.[phaseKey(currentPhase)];
  const todayWorkout  = todaySchedule?.type === 'strength' ? phData?.[dayName] : null;
  const phaseDesc = PHASE_DESCS[currentPhase - 1] || '', done = todayWorkout ? null : _doneToday();

  return `
<div class="page-header">
  <h1 class="display page-title">${done ? done.label : todaySchedule?.type === 'rest' ? 'Rest day' : todaySchedule?.label || 'Workout'}</h1>
  <div class="page-sub">${dayName} · ${PHASE_NAMES[currentPhase-1]} phase · Week ${currentWeek} of ${program.totalWeeks}</div>
</div>

${todayWorkout ? renderExerciseCard(todayWorkout, todaySchedule, currentPhase, dayName) : _otherDayHTML(todaySchedule, dayName, done, t.next)}
${done ? '' : otherSessionHTML(t)}

<!-- LOG BUTTON -->
<div class="wo-acts">
  ${done ? '' : `<button class="btn btn-secondary btn-lg" id="log-btn" onclick="logToday('${todaySchedule?.label || dayName}','${todaySchedule?.type || 'rest'}')">Mark complete</button>`}
  <button class="btn btn-secondary btn-lg" onclick="navigate('history')">History</button>
</div>

<!-- Which week you are on is set once and rarely touched, so it sits below
     the workout rather than two rows deep above it. -->
<details class="card wo-plan" ${_planOpen ? 'open' : ''} ontoggle="workoutPlanOpen(this.open)">
  <summary>Phase and week<span>${currentPhase}. ${PHASE_NAMES[currentPhase-1]} · W${currentWeek}</span></summary>
  <p class="dim fs13">${phaseDesc}</p>
  <p class="dim fs13">The week moves on by itself once you have done at least half of its workouts.</p>
  <div class="label">Phase</div>
  <div class="sel-row" role="group" aria-label="Phase">
    ${PHASE_NAMES.map((n, i) => `<button class="wtab ${i+1 === currentPhase ? 'active' : ''}" onclick="changePhase(${i+1})" aria-pressed="${i+1 === currentPhase}">${n}</button>`).join('')}
  </div>
  <div class="label">Week</div>
  <div class="sel-row sel-scroll" role="group" aria-label="Week">
    ${Array.from({length:program.totalWeeks},(_,i)=>i+1).map(w => `<button class="wtab ${w===currentWeek?'active':''}" onclick="changeWeek(${w})" aria-pressed="${w===currentWeek}" aria-label="Week ${w}">${w}</button>`).join('')}
  </div>
</details>
`;
}

function renderExerciseCard(plan, sched, currentPhase, dayName) {
  if (!plan?.exercises?.length) return '<div class="card tc" style="padding:40px"><div class="dim">No exercises defined for this session.</div></div>';
  const fit = fitToday(plan.exercises, { grow: true }), workout = { ...plan, exercises: fit.list };
  return `
<section class="card wo-card">
  ${sessionStatsHTML(workout.exercises)}
  ${fitNoteHTML(fit)}
  <button class="btn btn-fire btn-lg w100" onclick='${startCall(workout, dayName, currentPhase)}'>Start workout</button>
  ${sessionBriefHTML(workout.exercises)}
  ${exListHTML(workout.exercises, (ex) => ({ below: ex.rest ? `rest ${ex.rest}` : '', extra: ex.note || '' }))}
  <button class="btn btn-secondary w100 wo-edit" onclick="planEdit('main','${dayName}')">Edit this workout</button>
</section>
`;
}

// ── SAVED WORKOUTS ──
let _renaming = null;
export function savedHTML() {
  const list = state.savedWorkouts || [];
  if (!list.length) return '';
  return `
<section class="card saved-card" id="saved-workouts"><div class="card-head"><h2>Saved workouts</h2><span>${list.length}</span></div>
  ${list.map((w) => `<div class="saved">
    ${_renaming === w.id ? `<form onsubmit="event.preventDefault();savedRename(${w.id}, this.elements.n.value)"><input name="n" class="saved-in" value="${w.name}" maxlength="60" aria-label="Name"><button class="btn btn-secondary btn-sm">Save</button></form>`
    : `<div class="saved-top"><div><div class="ex-row-name">${w.name}</div><div class="ex-row-sub">${w.exercises.length} exercises · ${estMinutes(fitToday(w.exercises).list)} min</div></div><button class="btn btn-secondary" onclick="savedStart(${w.id})" aria-label="Start ${w.name}">Start</button></div>`}
    ${sessionFactsHTML(w.exercises)}
    <div class="saved-acts"><button class="sec-link" onclick="savedRename(${w.id})">Rename</button><button class="sec-link" onclick="savedSend(${w.id})">Send link</button><button class="sec-link" onclick="savedDelete(${w.id})">Delete</button></div>
  </div>`).join('')}
</section>`;
}
// Written down afterwards: which day, then what it was closest to. The logger
// opens on that day, where exercises can be added, swapped and taken out.
let _past = null;
window.pastWorkout = (on = '') => {
  const y = new Date(); y.setDate(y.getDate() - 1);
  const plan = Object.values(state.program?.phaseWorkouts?.[phaseKey(state.currentPhase)] || {}).filter((d) => d?.exercises?.length).map((d) => ({ name: d.label, list: d.exercises }));
  const own = (state.myPlans || []).flatMap((p) => p.days.filter((d) => d.exercises.length).map((d) => ({ name: `${d.label}, ${p.name}`, list: d.exercises })));
  const saved = (state.savedWorkouts || []).map((w) => ({ name: w.name, list: w.exercises })), seen = new Set();
  const again = (state.sessions || []).filter((x) => x.workoutType !== 'mobility' && !seen.has(x.workoutLabel) && seen.add(x.workoutLabel)).slice(0, 6).map((x) => { const a = _again(x.id); return a && { name: x.workoutLabel || 'Workout', list: a.list }; }).filter(Boolean);
  _past = [['Done before', again], ['Saved', saved], ['Your plan', plan], ['My plans', own]].filter(([, l]) => l.length);
  sheet({ id: 'past-sheet', title: 'What did you do?', onClose: () => { _past = null; }, body: `<label class="pc-in">Day<input type="date" class="input" id="past-day" value="${on || localDateStr(y)}" max="${localDateStr()}"></label>
    ${_past.map(([h, l], i) => `<h3 class="brief-h">${h}</h3>${l.slice(0, 12).map((w, k) => `<button class="pl-from" onclick="pastStart(${i}, ${k})"><span><b>${w.name}</b><small>${w.list.length} exercise${w.list.length === 1 ? '' : 's'}: ${w.list.slice(0, 3).map((e) => EXERCISES[e.id]?.name).filter(Boolean).join(', ')}</small></span></button>`).join('')}`).join('')}
    <p class="keep-note">Soccer, a run or anything else that was not lifting goes under <button class="sec-link" onclick="closeSheet('past-sheet');logActivity(null, '${on}')">Activities</button>, on any day you choose.</p>` });
};
window.pastStart = (i, k) => {
  const w = _past?.[i]?.[1][k], day = document.getElementById('past-day')?.value; if (!w) return;
  window.closeSheet('past-sheet');
  window.startActiveWorkout(`past-${Date.now()}`, w.name, forLogger(w.list), 'strength');
  window.sessionPast(day);
};
window.savedRename = (id, name) => {
  if (name === undefined) _renaming = _renaming === id ? null : id; else { renameSavedWorkout(id, name); _renaming = null; }
  window.refreshCurrentPage?.();
  document.querySelector('.saved-in')?.select();
};
window.savedDelete = (id) => { const undo = deleteSavedWorkout(id); window.refreshCurrentPage?.(); if (undo) toast('Workout deleted', { action: { label: 'Undo', fn: () => { undo(); window.refreshCurrentPage?.(); } } }); };
window.savedStart = (id) => {
  const w = (state.savedWorkouts || []).find((x) => x.id === id); if (!w) return;
  window.startActiveWorkout(`saved-${w.id}`, w.name, forLogger(fitToday(w.exercises).list), 'strength');
};
// A past session, done again: the same lifts and the sets you did, with today's
// weights worked out from it.
const _again = (id) => {
  const s = (state.sessions || []).find((x) => x.id === id);
  const list = (s?.exercises || []).filter((e) => EXERCISES[e.exId]).map((e) => ({ id: e.exId, sets: Math.max(1, (e.sets || []).filter((x) => x.completed && !x.warmup && !x.drop).length || e.targetSets || 3), reps: e.targetReps || '8–12' }));
  return list.length ? { s, list } : null;
};
window.sessionAgain = (id) => { const x = _again(id); if (x) window.startActiveWorkout(`again-${Date.now()}`, x.s.workoutLabel || 'Workout', forLogger(fitToday(x.list).list), x.s.workoutType || 'strength'); };
// From the summary card the button itself answers: a message would cover it.
window.sessionSave = (id, btn = null) => {
  const x = _again(id); if (!x) return;
  const w = saveSession(x.s.workoutLabel || 'My workout', x.list, { quiet: !!btn });
  if (btn) { btn.textContent = w ? '✓ Saved. Find it under Workout' : 'Not saved: storage is full'; btn.disabled = true; }
};

// A day with nothing to lift: what was done, the cardio that is on it, or rest.
function _otherDayHTML(sched, dayName, done, next) {
  const coming = next ? `<p class="dim fs14">Next is ${next.label} on ${next.day}.</p>` : '', at = done ? Date.parse(done.date) : 0;
  if (done) return `<section class="card wo-other"><p class="today-done">✓ Completed today</p><button class="btn btn-secondary btn-lg w100" onclick="workoutOpen(${at})">See what you did</button>${coming}</section>`;
  const c = sched?.type === 'cardio' ? _dayInfo(dayName, 0).cardio : null, li = (k, v) => (v ? `<li><span>${k}</span>${v}</li>` : '');
  if (sched?.type === 'cardio') return `<section class="card wo-other">${c ? `<p class="pg-lead">${_dashes(c.desc)}</p><ul class="pg-miles">${li('What', c.type === 'Zone 2 Easy Run' ? 'Easy run' : c.type)}${li('How long', c.duration)}${li('Heart rate', c.hrRange)}${li('Effort', c.zone)}</ul>` : '<p class="pg-lead">Easy to moderate effort, or a day off.</p>'}
    <button class="btn btn-fire btn-lg w100" onclick="navigate('run')">Start activity</button><button class="btn btn-secondary btn-lg w100" onclick="logActivity()">Log one you did</button></section>`;
  return `<section class="card wo-other"><p class="pg-lead">Nothing to lift today. A walk or some stretching is fine if you feel like it.</p><button class="btn btn-secondary btn-lg w100" onclick="bodyMapStretchFor([])">Stretch</button><button class="btn btn-secondary btn-lg w100" onclick="logActivity()">Log an activity</button></section>`;
}

// ── SCHEDULE ──
// This week as seven rows, then the next one. A row opens its session. A day
// that went by is offered as still to do, and nothing more is said about it.
const _weekKey = (n) => { const m = _monday(); m.setDate(m.getDate() + 7 * n); return m; };
const _nextWeek = () => { const { program: p, currentWeek: w } = state, total = p.totalWeeks || 16; return p.ended || w >= total && !(p.weekOf > keyOf(_monday())) ? null : p.weekOf > keyOf(_monday()) ? w : w + 1; };
const _slots = () => WEEK.map((day) => (state.program?.splitDays || []).find((d) => d?.day === day) || { day, type: 'rest', label: 'Rest' });
// Which cardio a cardio day is: the long one on the long day, else in turn.
function _cardioFor(slot, cardio) {
  const l = (state.program.cardioPrescriptions || []).filter((c) => c?.duration); if (!l.length) return null;
  const by = (re) => l.find((c) => re.test(`${c.type} ${c.label}`));
  return /long/i.test(slot.label) ? by(/steady|long/i) || l.at(-1) : /zone 2/i.test(slot.label) ? by(/zone 2|easy/i) || l[0] : l[cardio.indexOf(slot) % l.length];
}
const _dashes = (t) => String(t ?? '').replace(/\s*→\s*/g, ', then ');
function _dayInfo(day, week) {
  const next = week === 1, slots = _slots(), slot = slots.find((d) => d.day === day), i = WEEK.indexOf(day), date = _weekKey(week); date.setDate(date.getDate() + i);
  const t = planNow(), phase = next ? phaseOfWeek(_nextWeek() || state.currentWeek, state.program.totalWeeks || 16) : state.currentPhase, now = !next && i === dayIndex(new Date()), key = localDateStr(date);
  const w = slot.type === 'strength' ? state.program.phaseWorkouts?.[phaseKey(phase)]?.[day] : null;
  const fit = w?.exercises?.length ? fitToday(w.exercises, now || (!next && t.picked && t.day === day) ? { grow: true } : { plan: true }) : null;
  const cardio = slot.type === 'cardio' ? _cardioFor(slot, slots.filter((d) => d.type === 'cardio')) : null;
  const moved = slot.type === 'cardio' && !next && [...(state.cardioLog || []), ...(state.activityLog || [])].some((c) => c?.date && (/T/.test(c.date) ? localDateStr(new Date(c.date)) : c.date) === key);
  const since = planSince();
  const done = next ? null : slot.type === 'strength' ? t.done[day] || null : moved ? key : null;
  return { slot, day, date, key, phase, now, next, w, fit, cardio, done, picked: !next && t.picked && t.day === day, late: !next && !done && !!fit && i < dayIndex(new Date()) && (!since || key >= keyOf(since)) };
}
const _dayFacts = (d) => (d.fit ? `${d.fit.list.length} exercises, ${estMinutes(d.fit.list)} min` : d.slot.type === 'strength' ? 'No exercises yet' : d.cardio ? `${d.cardio.type === 'Zone 2 Easy Run' ? 'Easy run' : d.cardio.type}, ${d.cardio.duration}, ${d.cardio.hrRange}` : d.slot.type === 'cardio' ? 'Anything easy, or a day off' : 'A walk or some stretching, if you like');
function _dayRow(d) {
  const at = `<span class="sc-day"><b>${d.day.slice(0, 3)}</b>${d.date.getDate()}</span>`, rest = !d.fit && !d.cardio;
  const end = d.done ? '<span class="pg-tick" role="img" aria-label="Done">✓</span>' : d.picked ? '<span class="tag">Picked for today</span>' : d.now ? '<span class="tag">Today</span>' : d.late ? '<span class="sc-late">Still to do</span>' : rest ? '' : icon('chevron-right');
  const main = `${at}<span class="ex-row-main"><span class="ex-row-name">${d.slot.label || d.day}</span><span class="ex-row-sub">${_dayFacts(d)}</span></span>${end}`;
  return rest ? `<div class="log-row sc-rest">${main}</div>` : `<button class="log-row" onclick="scheduleOpen('${d.day}', ${d.next ? 1 : 0})">${main}</button>`;
}
export function renderSchedule() {
  const { profile, program, currentPhase, currentWeek } = state;
  if (!profile || !program) return '<p class="dim">No program found.</p>';
  const total = program.totalWeeks || 16, week = WEEK.map((d) => _dayInfo(d, 0)), lift = week.filter((d) => d.slot.type === 'strength'), n = lift.filter((d) => d.done).length;
  const soon = program.weekOf > keyOf(_monday()), nw = _nextWeek(), next = nw ? WEEK.map((d) => _dayInfo(d, 1)) : [], np = nw && phaseOfWeek(nw, total), lead = nextSession();
  return `${pageHeader('Schedule', { sub: program.ended ? `All ${total} weeks are done` : soon ? `Week ${currentWeek} of ${total} starts on Monday` : `Week ${currentWeek} of ${total}, ${PHASE_NAMES[currentPhase - 1].toLowerCase()} phase` })}
${lead ? `<p class="sc-lead">Today follows ${lead.prog.name}, on ${lead.on.map((d) => WEEK[d].slice(0, 3)).join(', ')}. This is your other plan. <button class="sec-link" onclick="navigate('programs')">See the program</button></p>` : ''}
<div class="sc-weeks">
<section class="card list-card sc-week"><div class="card-head"><h2>This week</h2><span>${n} of ${lift.length} done</span></div>${week.map(_dayRow).join('')}</section>
${nw ? `<details class="card list-card sc-week hist-m" ${window.innerWidth >= 1100 ? 'open' : ''}><summary><h2>Next week</h2><span>${np !== currentPhase ? `${PHASE_NAMES[np - 1]} phase begins` : `${next.filter((d) => d.fit).length} workouts`}</span></summary>${next.map(_dayRow).join('')}</details>` : ''}
</div>
<div class="sc-acts"><button class="btn btn-secondary btn-lg" onclick="daysSheet()">Change days</button><button class="btn btn-secondary btn-lg" onclick="schedulePhase()">Phase and week</button><button class="btn btn-secondary btn-lg" onclick="calOpen()">Add to calendar</button></div>`;
}
window.schedulePhase = () => { _planOpen = true; window.navigate('workout'); setTimeout(() => document.querySelector('#page-workout .wo-plan')?.scrollIntoView({ block: 'center' }), 60); };
window.scheduleOpen = (day, week = 0) => {
  if (!WEEK.includes(day)) return;
  const d = _dayInfo(day, week ? 1 : 0), when = d.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  if (d.cardio) {
    const c = d.cardio, li = (k, v) => (v ? `<li><span>${k}</span>${v}</li>` : '');
    return sheet({ id: 'sched', title: d.slot.label, width: 480, body: `<p class="wk-when">${when}</p><p class="pg-lead">${_dashes(c.desc)}</p><ul class="pg-miles">${li('How long', c.duration)}${li('Heart rate', c.hrRange)}${li('Effort', c.zone)}${li('How often', String(c.frequency || '').replace('×/week', ' times a week'))}</ul>${c.type === 'Zone 2 Easy Run' ? '<p class="dim fs14">A bike, a row or a brisk walk does the same job.</p>' : ''}`,
      foot: d.next ? '' : d.done ? `<button class="btn btn-secondary btn-lg w100" onclick="closeSheet('sched');navigate('past')">See what you did</button>` : d.now ? `<button class="btn btn-fire btn-lg w100" onclick="closeSheet('sched');navigate('run')">Start activity</button>` : '' });
  }
  if (!d.fit) return;
  const on = document.body.classList.contains('session-on'), btn = (c, l, fn) => `<button class="btn btn-${c} btn-lg w100" onclick="closeSheet('sched');${fn}">${l}</button>`;
  sheet({ id: 'sched', title: d.slot.label, width: 560, body: `<p class="wk-when">${when}<span>${d.done && d.done !== d.key ? `Done on ${new Date(`${d.done}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })}` : d.done ? 'Done' : d.late ? 'Still to do' : ''}</span></p>${sessionStatsHTML(d.fit.list, { adjust: false })}${fitNoteHTML(d.fit)}${sessionBriefHTML(d.fit.list)}${exListHTML(d.fit.list)}`,
    foot: d.next ? '' : d.done ? btn('secondary', 'See what you did', `histDay('${d.done}')`) : on ? btn('fire', 'Back to your workout', 'openWorkout()') : d.now || d.picked ? btn('fire', 'Start workout', `scheduleStart('${day}')`) : btn('fire', 'Do it today', `scheduleToday('${day}')`) });
};
window.scheduleStart = (day) => { const d = WEEK.includes(day) && _dayInfo(day, 0); if (d?.fit) window.startActiveWorkout(`${day}-phase${d.phase}`, d.w.label || d.slot.label, forLogger(d.fit.list), 'strength'); };
window.scheduleToday = (day) => { window.navigate('workout'); window.pickSession(day); };

// ── WORKOUT HISTORY ──
window.historyClear = async () => { const n = state.workoutLog.length; if (await sure(`Delete all ${n} workout${n === 1 ? '' : 's'} from your history? Their sets and your records go too. This cannot be undone.`)) window.clearWorkoutLog(); };

// ── GLOBAL HANDLERS ──

// Reduce a restored backup to the shape this app writes. Unknown top-level
// keys are dropped rather than carried along: `__proto__`, `constructor` and
// `prototype` among them, so nothing in a backup can reach Object.prototype
// even if a future loader stops using spread.
const BACKUP_KEYS = [
  'onboarded', 'profile', 'program', 'currentPhase', 'currentWeek',
  'workoutLog', 'sessions', 'cardioLog', 'nutritionLog', 'bodyLog', 'sleepLog',
  'activityLog', 'achievements', 'prs', 'customExercises', 'streak', 'settings',
  'gymProfiles', 'activeGymId', 'goalProgram', 'heldProgram', 'challenge', 'challengesPast', 'bodyMapTray',
  'bodyMapSel', 'metricDefs', 'metricLog', 'gamify', 'p500',
  // These four were missing — the list said 'fasting', a key the app never
  // writes — so restoring a backup silently dropped the whole fasting history,
  // any fast in progress, HIIT progress and the Overload rotation.
  'fastingLog', 'activeFast', 'hiitState', 'overloadState',
  'exPrefs', 'exNotes', 'exRest', 'savedWorkouts', 'recoveryAdj', 'eased', 'hurts', 'burn', 'meals', 'myPlans', 'easyWeek', 'gear', 'coach', 'play',
];
function sanitizeBackup(parsed) {
  const out = {};
  for (const k of BACKUP_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(parsed, k)) continue;
    out[k] = parsed[k];
  }
  out.prs = pruneIdMap(out.prs);
  out.customExercises = pruneIdMap(out.customExercises);
  for (const [id, ex] of Object.entries(out.customExercises)) {
    const clean = cleanCustomExercise(ex);
    if (clean) out.customExercises[id] = clean; else delete out.customExercises[id];
  }
  out.metricDefs = cleanMetricDefs(out.metricDefs);
  out.metricLog = cleanMetricLog(out.metricLog, out.metricDefs);
  return out;
}

// What is here now is copied first, so a wrong file is not the end of it.
window.restoreText = async (text) => {
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { /* said below */ }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.onboarded) return toast('That is not a Fitness Forge backup.', { type: 'danger' });
  // A backup is an UNTRUSTED file: it is a thing a user can be sent. Reducing
  // it here means a hostile one is defused before it is stored; the boot scrub
  // in store.js then catches anything an older build left in storage.
  const safe = JSON.stringify(sanitizeBackup(parsed));
  await keepCopy('restore');
  const routes = (Array.isArray(parsed.routes) ? parsed.routes : []).slice(0, 3000).map((x) => ({ id: Number(x?.id), date: String(x?.date || '').slice(0, 40), route: cleanRoute(x?.route) })).filter((x) => Number.isFinite(x.id) && x.route);
  try { localStorage.setItem('fitness_forge_v1', safe); } catch { return toast('There is not enough room to restore that.', { type: 'danger' }); }
  await putRoutes(routes);
  window.location.reload();
};
window.importData = (evt) => {
  const file = evt.target.files?.[0];
  // Clear the picker, or choosing the same file again fires no change event.
  evt.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    let n = -1;
    try { const p = JSON.parse(e.target.result); if (p?.onboarded) n = Array.isArray(p.workoutLog) ? p.workoutLog.length : 0; } catch { /* not ours */ }
    if (n < 0) return toast('That is not a Fitness Forge backup.', { type: 'danger' });
    _restoring = e.target.result;
    sheet({ id: 'restore-ask', title: 'Restore this backup?', body: `<p>It has ${n} workout${n === 1 ? '' : 's'}; the app has ${(state.workoutLog || []).length} now. It replaces everything here. What you have now is kept as a copy on this device, so you can go back.</p>`, foot: '<button class="btn btn-fire btn-lg w100" onclick="restoreGo()">Restore</button>', onClose: () => { _restoring = null; } });
  };
  reader.readAsText(file);
};
let _restoring = null;
window.restoreGo = () => { if (_restoring) window.restoreText(_restoring); };

