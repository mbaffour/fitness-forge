import { wasAt, nowAt, here } from '../engine/zones.js';
import { state, everySession, save, logWorkout, updateStreak, deleteWorkout, setWhen, setPlanDays, setProgram, formatWeight, weightUnitLabel, distUnitLabel, waterSay, localDateStr, renameSavedWorkout, deleteSavedWorkout, todayMods, setTodayMods } from '../store.js';
import { rankWidgetHTML } from './achievements.js';
import { p5Today, p5DayHTML, p5FeelHTML, p5RowHTML, p5Week, leads as p5Leads } from './project500.js';
import { trainingWeek, trainedOnDay } from '../engine/gamify.js';
import { lightKit, generateProgram, buildPhaseWorkouts, fewReps, planGaps, plainNote, isGentle, askedTooMuch } from '../engine/generator.js';
import { PHASE_NAMES, PHASE_DESCS, EXERCISES, goalsOf, toItemSet } from '../data/exercises.js';
import { logRowHTML } from './history.js';
import { exPhotoURL, exThumbHTML } from './modal.js';
import { LEG_GROUPS } from '../engine/seated.js';
import { cardioWhat, cardioFactsHTML } from './heart.js';
import { freshNow, noLegs, load, exHeadHTML, exRowsHTML, exListHTML, sessionBriefHTML, tiredHTML, sessionFactsHTML, sessionStatsHTML, fitNoteHTML, fitToday, forLogger, saveSession, easyOfferHTML, backHTML, backNow, muscleTileHTML, recoveryNow, weekNow } from './session-view.js';
import { restAfter, restSay } from './active-workout.js';
import { estMinutes, setsOf, pairsIn, cleanMinutes, fitPhases } from '../engine/session-fit.js';
import { WEEK, dayIndex, todayPlan, phaseOfWeek, keyOf, offOn, weekSlots, startWeek } from '../engine/week-plan.js';
import { breakNow } from '../engine/checkin.js';
import { byFreshness } from '../engine/recovery.js';
import { photoLayer, pageHeader, toast, sheet, sure, icon, spanWord } from './ui.js';
import { backupNudgeHTML } from './vault.js';
import { pastList, isWater, usualWeek } from '../engine/past.js';
import { activityRowHTML } from './past.js';
import { prescribedSession } from './program-tools.js';
import { runCtx, nextSession, runDoneHTML, runWeeks } from './programs.js';
import { hurtTodayHTML, hurtWords } from './hurts.js';
import { dawnTodayHTML } from './dawn.js';
import { babyTodayHTML, babyRest } from './baby.js';
import { coachTodayHTML } from './coach.js';
import { gamesRowHTML } from './games.js';
import { reviewNudgeHTML } from './review.js';
import { challengeRowHTML } from './challenges.js';
import { meetRowHTML } from './meet.js';
import { hiitRowHTML } from './hiit.js';
import { cue } from './feedback.js';
import { looseRow, offLine, untilText } from './when.js';
import { trainedOn } from './log.js';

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
  const p = state.program, t = todayPlan({ split: p.splitDays || [], sessions: state.sessions, log: state.workoutLog, since: planSince(), when: state.when });
  const day = DAYS[new Date(nowAt()).getDay()], m = todayMods(), want = m.pick ? t.slots.find((d) => d.day === m.pick && d.type === 'strength') : null, picked = want && !t.done[m.pick] ? want : null;
  if (m.pick && !picked) _unpick();   // done, or gone from the plan: the short time was only for it
  // `day` is the plan's own name for the session, `on` the day it falls on this week.
  const slot = picked || (t.early ? { day, at: day, type: 'rest', label: 'Rest' } : t.today);
  return { ...t, picked: !!picked, slot, day: slot.type === 'strength' ? slot.day : day, on: picked && !t.loose ? picked.at : day };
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
  if (t.picked) return row(t.tomorrow && t.tomorrow.day !== t.day ? `${t.tomorrow.label} is tomorrow. If you are sore then, take it a day later.` : t.loose ? 'Out of its turn. The others keep their order.' : `From ${t.on}.`, '', `Back to today’s plan`, true);
  if (state.when?.none) return '';
  if (t.slot?.type === 'strength') return t.late ? row(`${t.late.label} from ${t.late.at} is still to do.`, t.late.day, 'Do that instead', true, true) : '';
  if (t.away) return '';
  if (t.late) return row(`${t.late.label} from ${t.late.at} is still to do.`, t.late.day, 'Do it today', quiet, true);
  if (t.next) return row(`${t.early ? `You did today’s session on ${new Date(`${t.early}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })}. ` : ''}Next is ${t.next.label}${t.loose ? '' : ` on ${t.next.at}`}.`, t.next.day, 'Do it today', true);
  return '';
}
const PHASE_BARE = ['', 'One more set of the main moves.', 'The same sets, and the next move up whenever you are ready.', 'The most sets of the plan.'];
const PHASE_SAYS = ['', 'More sets than before, to build muscle.', 'Heavier weights and fewer reps.', 'The heaviest sets of the plan, for few reps.'];
const PHASE_BANDS = ['', 'One more set of the main moves.', 'Fewer reps of the main moves, with a stronger band where you can.', 'The most sets of the plan.'];
const PHASE_BELL = ['', 'One more set of the main moves.', 'Fewer reps of the main moves, with a heavier kettlebell if you have one.', 'The most sets of the plan.'];
const _bare = () => !toItemSet(state.profile?.equipment || 'full_gym').size;
// A plan with no equipment made before moves had a next one up.
function oldPlanHTML() {
  if (state.when?.none) return '';
  if (!state.settings.softAsked && isGentle(state.profile?.level, state.profile?.age) && !state.program.ended && !state.goalProgram?.main && !p5Leads() && askedTooMuch(state.program)) return `<section class="card nudge" id="old-plan"><div><h2>Workouts with your age in mind</h2><p>Your plan asks for lunges, a barbell or side planks. A new version has steadier moves for the same muscles, for eight reps or more. Your days, week and history stay.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="oldPlanNew()">Update my workouts</button><button class="sec-link" onclick="oldPlanNo('softAsked')">Keep mine</button></div></section>`;
  const gaps = state.settings.gapAsked || state.program.ended || state.goalProgram?.main || p5Leads() || _bare() ? [] : planGaps(state.program, state.currentPhase);
  if (gaps.length) return `<section class="card nudge" id="old-plan"><div><h2>Your plan leaves something out</h2><p>In this phase nothing trains ${gaps.join(', ').replace(/, ([^,]*)$/, ' or $1')} directly. A new version has work for every muscle each week, and keeps the same main lifts from start to end. Your days, week and history stay.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="oldPlanNew()">Update my workouts</button><button class="sec-link" onclick="oldPlanNo('gapAsked')">Keep mine</button></div></section>`;
  if (!_bare() || state.settings.bareAsked || state.program.ended || !fewReps(state.program)) return '';
  return `<section class="card nudge" id="old-plan"><div><h2>Workouts that get harder</h2><p>With no equipment, your plan only asked for fewer reps of the same moves. A new version goes from one move to a harder one when you are ready. Your days, week and history stay.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="oldPlanNew()">Update my workouts</button><button class="sec-link" onclick="oldPlanNo()">Keep mine</button></div></section>`;
}
window.oldPlanNo = (what = 'bareAsked') => { if (['gapAsked', 'softAsked', 'bareAsked'].includes(what)) state.settings[what] = true; save(); window.refreshCurrentPage?.(); };
window.oldPlanNew = () => {
  const p = state.program, pr = state.profile, before = p.phaseWorkouts;
  p.phaseWorkouts = buildPhaseWorkouts(pr.equipment, pr.level || 'beginner', goalsOf(pr), p.splitDays || [], pr.minutes, pr.age); save(); cue('select'); window.refreshCurrentPage?.();
  toast('Workouts updated', { action: { label: 'Undo', fn: () => { p.phaseWorkouts = before; save(); window.refreshCurrentPage?.(); } } });
};
function planNoteHTML() {
  if (state.when?.none) return '';
  const p = state.program, total = p.totalWeeks || 16, w = state.currentWeek, ph = phaseOfWeek(w, total);
  if (p.ended) return `<section class="card nudge" id="plan-ended"><div><h2>That was all ${total} weeks</h2><p>Start again with new exercises, or pick something to work towards.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="planRenew()">Start a new ${total} weeks</button><button class="sec-link" onclick="navigate('coach')">See the goals</button></div></section>`;
  return ph > 1 && ph === state.currentPhase && phaseOfWeek(w - 1, total) < ph ? `<p class="phase-note"><b>New phase, ${PHASE_NAMES[ph - 1].toLowerCase()}.</b> ${({ none: PHASE_BARE, bands: PHASE_BANDS, kettlebell: PHASE_BELL }[lightKit(state.profile?.equipment || 'full_gym')] || PHASE_SAYS)[ph - 1]}</p>` : '';
}
const _planCopy = () => JSON.parse(JSON.stringify({ when: state.when, program: state.program, currentPhase: state.currentPhase, currentWeek: state.currentWeek, d: state.profile.daysPerWeek, m: state.profile.minutes ?? null }));
const _planUndo = (b) => ({ label: 'Undo', fn: () => { const { d, m, ...x } = b; Object.assign(state, x); state.profile.daysPerWeek = d; state.profile.minutes = m; save(); window.refreshCurrentPage?.(); } });
window.planRenew = () => {
  const b = _planCopy(), days = (state.program.splitDays || []).filter((d) => d.type === 'strength').map((d) => d.day);
  setProgram(generateProgram({ ...state.profile, daysPerWeek: days.length, weeks: state.program.totalWeeks })); setPlanDays(days, 0);
  window.refreshCurrentPage?.(); toast('New plan, week 1', { action: _planUndo(b) });
};

// ── HOW LONG ──
// Less time than before shortens the workouts there are, so nothing they chose
// or know is swapped; more time needs new ones.
window.planTime = (n) => {
  const m = cleanMinutes(n), pr = state.profile, p = state.program, was = cleanMinutes(pr?.minutes); if (!pr || !p) return;
  window.closeSheet('set-time'); window.closeAdjustToday?.(); if (m === was) return;
  const b = _planCopy(), t = todayMods().minutes; pr.minutes = m; setTodayMods({ minutes: null, short: false });
  p.phaseWorkouts = m && (!was || m < was) ? fitPhases(p.phaseWorkouts, m) : buildPhaseWorkouts(pr.equipment || 'full_gym', pr.level || 'beginner', goalsOf(pr), p.splitDays || [], m, pr.age);
  save(); cue('select'); window.refreshCurrentPage?.(); const undo = _planUndo(b);
  toast(m ? `Workouts of about ${m} minutes now` : 'Workouts as long as they take', { action: { ...undo, fn: () => { setTodayMods({ minutes: t }); undo.fn(); } } });
};

// ── WHICH DAYS ──
let _days = null, _loose = false, _none = false;
// ── NO PLAN TO LIFT ──
// Someone who plays, rides or climbs need not be told every day about a workout
// they will not do. The plan is kept as it is, and comes back in one tap.
const _usual = () => usualWeek(pastList(state));
window.planOff = (on) => {
  const b = _planCopy(); setWhen({ none: !!on }); if (!on) { state.program.since = Date.now(); state.program.weekOf = startWeek(state.program.splitDays || []); save(); }
  cue('select'); window.refreshCurrentPage?.(); window.scrollTo({ top: 0 }); toast(on ? 'No workouts on your days now. Your plan is kept.' : 'Your workouts are back', { action: _planUndo(b) });
};
// Offered once: three weeks without lifting, and plenty of other things.
function _noneOffer() {
  const D21 = Date.now() - 21 * 864e5, lately = (d) => Date.parse(d) >= D21;
  if (state.when?.none || state.settings.noneAsked || p5Leads() || state.goalProgram || state.program.ended || !(Number(state.program.createdAt) <= D21) || (Number(state.program.since) || 0) > D21 || (state.workoutLog || []).some((l) => l?.type === 'strength' && lately(l.date))) return '';
  const l = pastList(state).filter((x) => x.t >= D21 && x.log !== 'w' && x.key !== 'Weightlifting'); if (l.length < 6) return '';
  return `<section class="card nudge" id="none-offer"><div><h2>Leave the workouts out?</h2><p>You have not lifted for three weeks, and did ${l.length} other things. Today can go by those instead. Your plan is kept, and comes back whenever you want it.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="noneAnswer(true)">Leave them out</button><button class="sec-link" onclick="noneAnswer(false)">Keep my workouts</button></div></section>`;
}
window.noneAnswer = (yes) => { state.settings.noneAsked = true; if (yes) window.planOff(true); else { save(); window.refreshCurrentPage?.(); } };
const _usualSay = (u, i) => `${u.n} of the last ${u.of} ${WEEK[i]}s${u.sec >= 300 ? `, about ${spanWord(Math.round(u.sec / 300) * 5)}` : ''}`;
window.usualLog = (i = dayIndex(nowAt())) => { const u = _usual()[i]; window.logActivity(u?.key || null); };
// What Today and Train say when no workout is planned: what is usual on this day.
function _noneDay() {
  const i = dayIndex(nowAt()), u = _usual()[i], gps = u && ['run', 'walk', 'hike', 'ride', 'push', 'hand'].includes(u.kind), B = (c, l, f) => `<button class="btn btn-${c} btn-lg" onclick="${f}">${l}</button>`;
  return { u, title: u ? esc(u.what) : 'Nothing planned', note: u ? `You did this on ${_usualSay(u, i)}.` : 'Do what you feel like, and log it here.', cta: `<div class="today-two">${gps ? B('fire', 'Start it', `rtSet('activity','${u.key === 'ruck' ? 'ruck' : u.kind}');navigate('run')`) + B('secondary', 'Log it after', 'usualLog()') : B('fire', u ? 'Log it' : 'Log an activity', 'usualLog()') + B('secondary', 'Something else', u ? 'logActivity()' : "navigate('train')")}</div>` };
}
const _daysSay = () => {
  const now = (state.program.splitDays || []).filter((d) => d.type === 'strength').length, n = _days.length;
  return n < 2 || n > 6 ? 'Pick two to six days.' : n === now ? `${n} days. Same workouts, on the days you pick.` : `${n} days instead of ${now}. This builds new workouts. Your week and history stay.`;
};
export const dayChipsHTML = (on, call) => `<div class="day-pick" role="group" aria-label="Training days">${WEEK.map((d) => `<button class="${on.includes(d) ? 'is-on' : ''}" aria-pressed="${on.includes(d)}" aria-label="${d}" onclick="${call}('${d}')">${d.slice(0, 3)}</button>`).join('')}</div>`;
const _switch = (name, note, on, call) => `<div class="snd-row"><div><div class="snd-name">${name}</div><div class="snd-note">${note}</div></div><button class="switch" role="switch" aria-checked="${on}" aria-label="${name}" onclick="${call}"><i></i></button></div>`;
const _daysBody = () => `${_none ? '<p class="keep-note">Today and Schedule go by what you do. Your workouts are kept as they are.</p>' : `${dayChipsHTML(_days, 'dayFlip')}<p class="keep-note" aria-live="polite">${_daysSay()}</p>${looseRow(_loose, 'dayLoose()')}`}${_switch('No weights plan', 'For weeks of sport, classes or runs', _none, 'dayNone()')}`;
window.dayLoose = () => { _loose = !_loose; cue('select'); const el = document.querySelector('#days-sheet .modal-body'); el.innerHTML = _daysBody(); el.querySelector('.switch').focus({ preventScroll: true }); };
const _daysOk = () => _none || (_days.length >= 2 && _days.length <= 6);
window.dayNone = () => { _none = !_none; cue('select'); const el = document.querySelector('#days-sheet .modal-body'); el.innerHTML = _daysBody(); el.querySelector('[onclick="dayNone()"]').focus({ preventScroll: true }); document.querySelector('#days-sheet .btn-fire').disabled = !_daysOk(); };
window.daysSheet = () => {
  _days = (state.program?.splitDays || []).filter((d) => d.type === 'strength').map((d) => d.day); _loose = !!state.when?.loose; _none = !!state.when?.none;
  sheet({ id: 'days-sheet', title: 'Your training days', body: _daysBody(), foot: '<button class="btn btn-fire btn-lg w100" onclick="daysSave()">Save</button>' });
};
window.dayFlip = (d) => {
  _days = _days.includes(d) ? _days.filter((x) => x !== d) : [..._days, d];
  const el = document.querySelector('#days-sheet .modal-body'); el.innerHTML = _daysBody(); el.querySelector(`[aria-label="${d}"]`).focus({ preventScroll: true });
  document.querySelector('#days-sheet .btn-fire').disabled = !_daysOk();
};
window.daysSave = () => {
  const b = _planCopy(), old = (state.program.splitDays || []).filter((d) => d.type === 'strength').map((d) => d.day);
  if (!_daysOk()) return;
  if (_none) { window.closeSheet('days-sheet'); if (!state.when?.none) window.planOff(true); return; }
  if (state.when?.none) window.planOff(false);
  window.closeSheet('days-sheet'); const same = old.length === _days.length && old.every((d) => _days.includes(d)), turned = _loose !== !!state.when?.loose; if (same && !turned) return;
  if (turned) setWhen({ loose: _loose });
  if (same) { window.refreshCurrentPage?.(); return toast(_loose ? 'Your workouts come in order now' : 'Back to fixed days', { action: _planUndo(b) }); }
  if (_days.length !== old.length) {
    const { currentPhase, currentWeek, program } = state;
    state.profile.daysPerWeek = _days.length; setProgram({ ...generateProgram({ ...state.profile, weeks: program.totalWeeks }), weekOf: program.weekOf, createdAt: program.createdAt });
    Object.assign(state, { currentPhase, currentWeek }); state.program.weekOf = program.weekOf;
  }
  setPlanDays(_days, 0); window.refreshCurrentPage?.(); toast('Days changed', { action: _planUndo(b) });
};
// Starts what Today shows, from the end of the first-run questions.
// From any page: the card of Today as it is now, whether Today is open or not.
window.startToday = () => {
  let at = document.querySelector('#page-dashboard.active'); if (!at) { at = document.createElement('div'); at.innerHTML = renderDashboard(); }
  at.querySelector('.today-card [data-start]')?.click();
};

// ── DASHBOARD ──
export function renderDashboard() {
  const { profile, program, workoutLog } = state, begun = [workoutLog, state.cardioLog, state.activityLog, state.hiitState?.logs, state.nutritionLog, state.bodyLog, state.sleepLog].some((l) => l?.length);
  if (!profile || !program) return '<div style="padding:40px"><p class="dim">No program found. Start onboarding.</p></div>';
  // One question at a time, and none between a person and their workout.
  const baby = babyTodayHTML(), offer = baby ? '' : _noneOffer(), back = offer || baby || state.profile.baby ? null : backNow(), easy = back || offer || baby ? '' : easyOfferHTML(), coach = back ? '' : coachTodayHTML(), asks = /gc-hint/.test(coach), day = _day();
  const nudge = back || easy || offer || baby ? '' : runDoneHTML() || oldPlanHTML() || backupNudgeHTML() || reviewNudgeHTML() || (asks && workoutLog.length > 2 ? coach : '');
  const main = day.p5 ? '' : _todayCardHTML(day), dawn = back || day.away || main.includes('id="dawn-today"') ? '' : dawnTodayHTML(!!day.open);
  return `
<div class="dash">
  <div class="dash-main">
    ${meetRowHTML()}${baby}${offer}${back ? backHTML(day.p5 || day.next || program.ended ? '' : `Your plan waited at week ${state.currentWeek}.`) : `${easy}${day.p5 || day.next ? '' : planNoteHTML()}`}${day.p5 ? `${p5DayHTML(undefined, { also: _alsoHTML(day) })}${back ? '' : p5FeelHTML()}` : main}
    ${dawn}${hurtTodayHTML()}${asks || offer ? '' : coach}${back || day.away ? '' : _smallHTML()}
    ${day.open || (day.away && babyRest()) ? '' : _recoveryCardHTML(!!day.did)}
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
  const next = nextSession(), t = planNow(), isToday = (d) => localDateStr(wasAt(d)) === localDateStr(), byDate = new Map((state.sessions || []).map((s) => [s?.date, s]));
  const lifts = (state.workoutLog || []).filter((l) => l?.date && l.type !== 'rest' && isToday(l.date)), side = (l) => l.type === 'mobility' || !!byDate.get(l.date)?.game;
  const up = !!next && (next.due || !!todayMods().run), planned = next ? up : t.slot?.type === 'strength', acts = pastList(state).filter((x) => isToday(x.t)), hiit = (state.hiitState?.logs || []).filter((h) => h?.date === localDateStr());
  const p5 = p5Today();
  if (p5) return { p5, next: null, t, away: false, planned: p5.need, rest: !p5.need, open: p5.open, did: p5.done ? {} : null, lifts: lifts.filter((l) => !p5.counted('s', byDate.get(l.date)?.id)), acts: acts.filter((x) => !p5.counted(x.log, x.id)), hiit };
  const main = lifts.find((l) => !side(l)) || null;
  const did = main ? { log: main } : planned ? null : acts[0] ? { act: acts[0] } : hiit[0] ? { hiit: hiit[0] } : lifts[0] ? { log: lifts[0] } : null;
  return { next, none: !next && !!state.when?.none, t, away: !up && t.away && !t.picked, planned, rest: !!next && !up && !did, open: planned && !did, did, lifts: lifts.filter((l) => l !== did?.log), acts: acts.filter((x) => x !== did?.act), hiit: hiit.filter((h) => h !== did?.hiit) };
}
// Is it a training day, for food: something done that counts as one, or today's
// plan. Without fixed days nobody knows until it is done.
export function trainsOn(date) {
  if (trainedOnDay(date)) return true; if (date !== localDateStr() || !state.program || state.when?.loose) return false;
  const d = _day(); return d.planned || !d.p5 && !d.next && !d.none && !d.away && d.t.slot?.type === 'cardio' && !d.t.slot.skipped;
}
// What someone does beside their plan: today's part of a challenge, and HIIT.
function _smallHTML() { const l = p5RowHTML() + challengeRowHTML() + hiitRowHTML(); return l ? `<section class="card list-card" id="today-small"><h2>On the side</h2>${l}</section>` : ''; }
// What else was done today, under what heads it.
function _alsoHTML({ did, lifts, acts, hiit }) {
  const rows = [...lifts.map((l) => logRowHTML(l)), ...acts.map(activityRowHTML), ...hiit.map((h) => `<button class="ex-row" onclick="navigate('hiit')"><span class="ex-thumb log-ic">⚡</span><span class="ex-row-main"><span class="ex-row-name">${esc(h.type || 'HIIT')}</span></span><span class="ex-row-n">${Math.round(Number(h.mins) || 0)} min</span></button>`)];
  return rows.length ? `<h3 class="brief-h">${did ? 'Also today' : 'Done today'}</h3><div class="today-list">${rows.join('')}</div>` : '';
}

const _doneToday = () => (state.workoutLog || []).find((l) => l?.date && l.type !== 'rest' && localDateStr(wasAt(l.date)) === localDateStr());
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
window.todayIds = () => { if (!state.program) return []; const d = _day(); if (d.p5) return d.p5.list.map((e) => e.id); return d.open ? (_upNow(d).w?.exercises || []).map((e) => e.id) : []; };
// One of them as it is to be done today, and what the logger will be told of it.
window.todayEx = (id) => { if (!state.program) return null; const d = _day(); if (d.p5 || !d.open) return null; const e = (_upNow(d).w?.exercises || []).find((x) => x.id === id); return e ? { e, hint: plainNote(e.note), ctx: d.next ? runCtx(d.next) : null } : null; };
// The exercises of the week ahead, what is up next first: [ids, how many are the next session's].
export function weekIds() {
  if (!state.program) return [[], 0];
  const up = window.todayIds(), nx = nextSession(), ids = (l) => (l || []).map((e) => e.id);
  const all = nx ? nx.prog.sessions.map((_, k) => ids(prescribedSession(nx.prog, (nx.index + k) % nx.of, nx.week, state.profile || {})?.exercises))
    : state.when?.none ? [] : Object.values(state.program.phaseWorkouts?.[phaseKey(state.currentPhase)] || {}).filter((w) => w?.exercises?.length).map((w) => ids(fitToday(w.exercises, { plan: true }).list));
  return [[...up, ...all.flat()], (up.length ? up : all[0] || []).length];
}
function _todayCardHTML(day) {
  const { program, currentWeek } = state;
  const now = new Date(nowAt());
  const { next, t, did, away } = day, { sched, fit, w, has, start } = _upNow(day), gone = away && !did, free = day.none && !did && !gone ? _noneDay() : null;
  const done = did?.log, act = did?.act, hiit = did?.hiit;
  // Once trained, the photo is from what was actually done, not what was planned.
  const doneIds = done ? (state.sessions || []).find((x) => x.date === done.date)?.exercises?.map((e) => e.exId) : null;
  const photoEx = (doneIds || (has && !did ? w.exercises.map((e) => e.id) : [])).map((id) => EXERCISES[id]).find((e) => e?.imgKey) || null;
  const title = done ? done.label : act ? esc(act.name) : hiit ? esc(hiit.type || 'HIIT') : gone ? 'Time off' : free ? free.title : next?.race === 0 && !next.due ? 'Race day' : sched?.label === 'Rest' ? 'Rest day' : sched?.label || 'Rest day';
  const when = free ? now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : gone ? `Away until ${untilText(t.off.to)}` : t.loose && !next ? `${now.toLocaleDateString('en-US', { weekday: 'long' })} · ${_leftWords(t)}` : day.rest ? `${now.toLocaleDateString('en-US', { weekday: 'long' })} · ${next.prog.name}, week ${next.week} of ${next.prog.weeks}` : next ? `${next.prog.name} · Week ${next.week} of ${next.prog.weeks}, session ${next.index + 1} of ${next.of}` : `${now.toLocaleDateString('en-US', { weekday: 'long' })} · Week ${currentWeek} of ${program.totalWeeks}`;
  const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  let stats = '', list = '', cta = '';
  if (done) {
    const s = (state.sessions || []).find((x) => x.date === done.date);
    const sets = s ? s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.completed && !x.warmup && !x.drop).length, 0) : 0;
    stats = [done.duration ? stat(done.duration, 'min') : '', sets ? stat(sets, sets === 1 ? 'set' : 'sets') : '', done.totalVolume ? stat(formatWeight(done.totalVolume, false), `${weightUnitLabel()} lifted`) : ''].join('');
    cta = `<div class="today-two"><button class="btn btn-secondary btn-lg" onclick="workoutOpen(${Date.parse(done.date)})">View session</button>${sets && Number.isFinite(s.id) ? `<button class="btn btn-secondary btn-lg" onclick="sessionPicture(${s.id})">Share a picture</button>` : ''}</div>`;
  } else if (act) {
    stats = [act.distM ? (isWater(act.key) ? stat(...waterSay(act.key, act.distM, act.entry).split(' ')) : stat((act.distM / (distUnitLabel() === 'km' ? 1000 : 1609.344)).toFixed(2), distUnitLabel())) : '', act.sec ? stat(Math.round(act.sec / 60), 'min') : ''].join('');
    cta = `<button class="btn btn-secondary btn-lg w100" onclick="pastOpen('${act.log}', ${act.id})">View activity</button>`;
  } else if (hiit) {
    stats = stat(Math.round(Number(hiit.mins) || 0), 'min'); cta = '<button class="btn btn-secondary btn-lg w100" onclick="navigate(\'hiit\')">View HIIT</button>';
  } else if (has) {
    const kg = load(next ? runCtx(next) : null);
    list = `${sessionBriefHTML(w.exercises)}${exHeadHTML(w.exercises, kg)}<div class="today-list">${exRowsHTML(w.exercises.slice(0, 3), kg)}${w.exercises.length > 3 ? `<button class="today-more" aria-expanded="false" onclick="todayMore(this)">${w.exercises.length - 3} more</button><div hidden>${exRowsHTML(w.exercises.slice(3), kg)}</div>` : ''}</div>`;
    cta = `${fitNoteHTML(fit)}<button class="btn ${backNow() ? 'btn-secondary' : 'btn-fire'} btn-lg w100" data-start onclick='${start}'>Start workout</button>${next ? (next.due && !next.loose && next.on.includes(dayIndex(now)) ? _moveLink(`moveRun('${localDateStr()}')`) : '') : t.loose || t.picked ? '' : _moveLink(`moveOpen('${t.day}')`)}`;
  } else if (free) {
    cta = free.cta;
  } else if (gone) {
    cta = '<div class="today-two"><button class="btn btn-secondary btn-lg" onclick="offBack()">I am back</button><button class="btn btn-secondary btn-lg" onclick="offOpen()">Change</button></div>';
  } else if (sched?.type === 'cardio') {
    cta = '<div class="today-two"><button class="btn btn-fire btn-lg" onclick="navigate(\'run\')">Start activity</button><button class="btn btn-secondary btn-lg" onclick="logActivity()">Log it after</button></div>';
  } else {
    cta = '<button class="btn btn-secondary btn-lg w100" onclick="stretchFor([])">Stretch</button>';
  }
  // Everything in it leans on what hurts.
  const none = !did && !has && fit?.dropped.some((x) => x.why === 'hurt'), rest = gone && babyRest();
  if (rest) cta = '<div class="today-two"><button class="btn btn-secondary btn-lg" onclick="logActivity(\'walk\')">Log a walk</button><button class="btn btn-secondary btn-lg" onclick="babyOpen()">What changes</button></div>';
  if (none) cta = `${fitNoteHTML(fit)}<button class="btn btn-fire btn-lg w100" onclick="navigate('bodymap')">Train something else</button>`;
  // One already running comes first: the button goes back to it.
  if (has && !did && document.body.classList.contains('session-on')) cta = '<button class="btn btn-fire btn-lg w100" onclick="openWorkout()">Back to your workout</button>';
  // Whether to start now or after sunset is settled before the button.
  if (!did && !gone && !rest && (has || sched?.type === 'cardio') && !backNow()) cta = dawnTodayHTML(true, true) + cta;
  return `
<section class="card today-card${photoEx ? ' has-photo' : ''}">
  <div class="today-top">
    ${photoEx ? photoLayer(exPhotoURL(photoEx), `${photoEx.name}, today's first movement`) : ''}
    <div class="today-id"><div class="today-when">${did ? '<span class="today-done">✓ Completed</span>' : rest ? rest.when : when}</div><h1 class="hero-title">${rest ? rest.title : title}</h1></div>
  </div>
  <div class="today-body">
    ${has && !did ? sessionStatsHTML(w.exercises) : stats ? `<div class="today-stats">${stats}</div>` : `<p class="dim today-note">${rest ? rest.note : gone ? 'Nothing is planned and nothing counts as missed. Your plan and your streaks wait.' : free ? free.note : none ? (hurtWords() ? `Everything in this workout leans on your ${hurtWords()}.` : 'Nothing in this workout suits you right now.') : sched?.type === 'cardio' ? 'Easy to moderate effort.' : 'Easy movement, sleep and food. The next session is stronger for it.'}</p>`}
    ${cta}
    ${gone ? '' : next ? _runLineHTML(day) : done ? _nextLineHTML(t) : otherSessionHTML(t, !!did)}
    ${list}
    ${_alsoHTML(day)}
  </div>
</section>`;
}

// The rest of the list opens where it is; Workout is for changing it.
window.todayMore = (b) => { const more = b.nextElementSibling; more.hidden = false; b.remove(); more.querySelector('button')?.focus({ preventScroll: true }); };
const _moveLink = (call) => `<button class="sec-link today-move" onclick="${call}">Another day</button>`;
const _leftWords = (t) => { const l = t.slots.filter((d) => d.type === 'strength' && !d.skipped); return `${l.filter((d) => t.done[d.day]).length} of ${l.length} done this week`; };
// After training: what is next, and what today's plan was if it was something else.
function _nextLineHTML(t) {
  if (state.when?.none) return '';
  const left = !t.loose && t.slot?.type === 'strength' && !t.done[t.slot.day] ? t.slot : null, say = left ? `${left.label} was planned for today.${dayIndex(nowAt()) < 6 ? ' It will be offered again this week.' : ''}` : t.late ? `${t.late.label} from ${t.late.at} is still to do this week.` : t.next ? `Next is ${t.next.label}${t.loose ? ', whenever you train next' : ` on ${t.next.at}`}.` : 'That was the last one this week.';
  return `<div class="today-alt"><p>${say}</p></div>`;
}

// The same for a program: its sessions come in order, on its own days.
function _runLineHTML({ next, did, rest }) {
  const at = new Date(`${next.next}T12:00:00`), tm = new Date(nowAt()); tm.setDate(tm.getDate() + 1);
  const on = next.next === localDateStr(tm) ? 'tomorrow' : `on ${at.toLocaleDateString('en-US', { weekday: 'long' })}`, name = next.session.label;
  const row = (say, btn, call) => `<div class="today-alt"><p>${say}</p>${btn ? `<button class="sec-link" onclick="${call}">${btn}</button>` : ''}</div>`;
  if (next.race != null && !next.due) return row(did ? `Next is ${name} ${on}.` : next.race ? `${next.race === 1 ? 'Your race is tomorrow' : `Your race is in ${next.race} days`}. No strength until it is over.` : 'Start slower than you want to, and walk when you need to.');
  if (next.loose) return did ? row(`Next is ${name}, whenever you train next.`) : rest ? row(`That was this week’s ${next.on.length}. Next is ${name}.`, 'Do it today', 'runToday(true)') : '';
  if (did) return row(next.due ? `${name} was planned for today. It waits until you are ready.` : `Next is ${name} ${on}.`);
  if (rest) return row(next.late ? `${name} is still to do this week.` : `Next is ${name} ${on}.`, 'Do it today', 'runToday(true)');
  return next.due ? '' : row('Not one of your training days.', 'Rest today', 'runToday(false)');
}
window.runToday = (on) => { setTodayMods({ run: !!on }); cue('select'); window.refreshCurrentPage?.(); window.scrollTo({ top: 0 }); };

const _monday = (d = new Date(nowAt())) => { const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };

// Monday to Sunday against the person's own goal, the same week and number the
// training-week streak uses.
function _weekCardHTML({ next, t, p5, none }) {
  const { trained, count: n, goal } = trainingWeek();
  const mon = _monday(), now = dayIndex(nowAt());
  const use = none ? _usual() : null, five = p5 ? p5Week(localDateStr(mon)).days : null;
  const cells = WEEK.map((name, i) => {
    const d = new Date(mon); d.setDate(mon.getDate() + i);
    const key = localDateStr(d), on = trained.has(key), plan = five ? !on && five[i].open && { label: five[i].name } : next ? !on && next.days.includes(key) && { label: next.prog.name } : use ? !on && i >= now && !offOn(state.when, key) && use[i] && { label: `usually ${use[i].what}` } : !on && i >= now && !t.loose && t.slots[i].open ? t.slots[i] : null, off = !on && !plan && !!offOn(state.when, key) && i >= now;
    const say = `${name} ${d.getDate()}${on ? ', trained' : plan ? `, ${plan.label}` : off ? ', time off' : ''}`;
    return `<button class="wk-day ${on ? 'on' : plan ? 'plan' : ''} ${i === now ? 'today' : ''}" title="${esc(say)}" aria-label="${esc(say)}" onclick="${on ? `weekDay('${key}')` : five ? `p5Open('${key}')` : `navigate('schedule')`}"><span>${name[0]}</span><i>${on ? '✓' : d.getDate()}</i></button>`;
  }).join('');
  const kg = (state.workoutLog || []).reduce((a, l) => a + (l?.totalVolume > 0 && wasAt(l.date) >= mon ? l.totalVolume : 0), 0);
  const games = gamesRowHTML(), lifted = kg ? `<button class="sec-link" onclick="navigate('analytics')">${formatWeight(kg, false)} ${weightUnitLabel()} lifted</button>` : '';
  return `<section class="card"><div class="card-head"><h2>This week</h2><span>${n >= goal ? `Goal of ${goal} met` : `${n} of ${goal} days`}${n ? ' <button class="sec-link wk-share" onclick="shareOpen(\'week\')" aria-label="Share your week">Share</button>' : ''}</span></div><div class="wk-days">${cells}</div>${lifted || games ? `<div class="wk-foot">${lifted}${games}</div>` : ''}</section>`;
}
// A day in the week opens what was done on it.
window.weekDay = (key) => {
  const of = (d) => localDateStr(wasAt(d)) === key, l = (state.workoutLog || []).filter((x) => x?.date && x.type !== 'rest' && of(x.date)), a = l.length ? null : pastList(state).find((x) => of(x.t));
  if (l.length) window.histDay(key); else if (a) window.pastOpen(a.log, a.id); else window.navigate('hiit');
};

// How recovered each muscle is, freshest first, and the session that suits it.
const SMALL = new Set(['lower_back', 'obliques', 'adductors', 'neck']);   // on the body map, not here
function _recoveryCardHTML(trained = false) {
  if (!(state.sessions || []).length && !(state.cardioLog || []).length && !(state.activityLog || []).length) return '';
  const week = Object.fromEntries(weekNow().map((w) => [w.id, w]));
  const rec = recoveryNow(), split = freshNow(rec);
  const list = byFreshness(rec).filter((r) => !SMALL.has(r.id) && !(noLegs() && LEG_GROUPS.includes(r.id)));
  const name = (id) => rec.find((r) => r.id === id).label.toLowerCase();
  const tired = list.filter((r) => r.status === 'tired').slice(-3).reverse();
  const names = split ? split.muscles.map(name) : [];
  return `
<section class="card rec-card"><div class="card-head"><h2>Fresh muscles</h2><button class="sec-link" onclick="navigate('bodymap')">Body map</button></div>
  <p class="rec-lead">${split ? `Freshest together: <b>${names.slice(0, -1).join(', ')}${names.length > 1 ? ' and ' : ''}${names.at(-1)}</b>.` : 'Everything has been worked hard lately. A rest day or a walk fits best.'}${tired.length ? ` Still recovering: ${tired.map((r) => r.label.toLowerCase()).join(', ')}.` : ''}</p>
  <div class="mt-row">${list.map((r) => muscleTileHTML(r, r, { note: week[r.id] && !state.when?.none ? `${week[r.id].done} of ${week[r.id].lo} sets` : '' })).join('')}</div>
  ${state.when?.none ? '' : '<p class="dim fs13 rec-foot">Sets are this week’s, Monday to Sunday.</p>'}
  ${split && !trained && !state.when?.none ? `<button class="btn btn-secondary w100" onclick="bodyMapTarget(${JSON.stringify(split.muscles).replace(/"/g, "'")})">Build a ${split.label.toLowerCase()} session</button>` : ''}
</section>`;
}

// ── WHAT IS UP, FOR THE TRAIN PAGE ──
// The same day Today shows, in one card: start it, or see all of it.
export function upNextHTML() {
  if (!state.profile || !state.program) return '';
  const day = _day(); if (day.p5) return _p5UpHTML(day.p5);
  const { next, t, did } = day, gone = day.away && !did, free = day.none && !did && !gone ? _noneDay() : null, { sched, fit, w, has, start } = _upNow(day), live = document.body.classList.contains('session-on');
  const ex = !did && has ? EXERCISES[(w.exercises.find((e) => EXERCISES[e.id]?.imgKey) || w.exercises[0]).id] : null, id = ex && w.exercises.find((e) => EXERCISES[e.id] === ex).id;
  const none = !did && !has && fit?.dropped.some((x) => x.why === 'hurt');
  const title = did ? did.log?.label || esc(did.act?.name || did.hiit?.type || 'HIIT') : gone ? 'Time off' : free ? free.title : next?.race === 0 && !next.due ? 'Race day' : sched?.label === 'Rest' ? 'Rest day' : sched?.label || 'Rest day', sets = has ? w.exercises.reduce((a, e) => a + setsOf(e), 0) : 0;
  const sub = did ? '✓ Done today' : free ? free.note : has ? `${w.exercises.length} exercises, ${sets} sets, ${estMinutes(w.exercises)} min` : none ? `Everything in it leans on your ${hurtWords()}.` : sched?.type === 'cardio' ? 'Easy to moderate effort' : gone ? `Until ${untilText(t.off.to)}. Your plan waits.` : 'Nothing planned today';
  const see = `<button class="btn btn-secondary btn-lg" onclick="navigate('${next ? 'programs' : 'workout'}')">See it</button>`;
  return `<section class="card tr-up"><div class="tr-top">${id ? exThumbHTML({ ...ex, id }) : ''}<div><div class="tr-when">${next && !did ? next.prog.name : t.picked && !did && !t.loose ? `From ${t.on}` : 'Today'}</div><h2>${title}</h2><p>${sub}</p></div></div>
  ${live ? '<button class="btn btn-fire btn-lg w100" onclick="openWorkout()">Back to your workout</button>' : did ? '' : free ? free.cta : has ? `<div class="tr-go"><button class="btn btn-fire btn-lg" onclick='${start}'>Start workout</button>${see}</div>` : sched?.type === 'cardio' ? '<button class="btn btn-fire btn-lg w100" onclick="navigate(\'run\')">Start activity</button>' : ''}
  ${gone ? '' : next ? _runLineHTML(day) : did ? _nextLineHTML(t) : otherSessionHTML(t, true)}</section>`;
}
function _p5UpHTML(x) {
  const live = document.body.classList.contains('session-on'), id = x.list.find((e) => EXERCISES[e.id]?.imgKey)?.id, see = `<button class="btn btn-secondary btn-lg" onclick="navigate('project500')">See it</button>`;
  return `<section class="card tr-up"><div class="tr-top">${id ? exThumbHTML({ ...EXERCISES[id], id }) : ''}<div><div class="tr-when">Project 500, week ${x.week}</div><h2>${esc(x.name)}</h2><p>${esc(x.facts)}</p></div></div>
  ${live ? '<button class="btn btn-fire btn-lg w100" onclick="openWorkout()">Back to your workout</button>' : x.open ? `<div class="tr-go"><button class="btn btn-fire btn-lg" onclick="${x.start}">${x.label}</button>${see}</div>` : see}</section>`;
}
// Where the plan stands, in a few words.
export const planWords = () => { if (state.when?.none) return 'Your usual week, no weights plan'; const t = planNow(), l = (state.program.splitDays || []).filter((d) => d.type === 'strength'); return `Week ${state.currentWeek} of ${state.program.totalWeeks}, ${l.filter((d) => t.done[d.day]).length} of ${l.length} done this week`; };

// ── WORKOUT ──
let _planOpen = false;
window.workoutPlanOpen = (v) => { _planOpen = !!v; };
export function renderWorkout() {
  const { profile, program, currentPhase, currentWeek } = state;
  if (!profile || !program) return '<p class="dim">No program found.</p>';

  if (state.when?.none) { const d = _doneToday(); return `${pageHeader('Workout', { sub: 'No weights plan' })}${d ? _otherDayHTML(null, '', d, {}) : ''}<section class="card wo-other"><p class="pg-lead">Your days go by what you do. Your workouts are kept, at week ${currentWeek} of ${program.totalWeeks}, and nothing in them counts as missed.</p><button class="btn btn-fire btn-lg w100" onclick="planOff(false)">Put my workouts back</button><button class="btn btn-secondary btn-lg w100" onclick="navigate('bodymap')">Only one for today</button><button class="btn btn-secondary btn-lg w100" onclick="navigate('history')">History</button></section>`; }
  const t = planNow(), dayName = t.day, todaySchedule = t.slot;
  const phData   = program.phaseWorkouts?.[phaseKey(currentPhase)];
  const todayWorkout  = todaySchedule?.type === 'strength' ? phData?.[dayName] : null;
  const phaseDesc = PHASE_DESCS[currentPhase - 1] || '', done = todayWorkout ? null : _doneToday();

  return `
<div class="page-header">
  <h1 class="display page-title">${done ? done.label : t.away && !t.picked ? 'Time off' : todaySchedule?.type === 'rest' ? 'Rest day' : todaySchedule?.label || 'Workout'}</h1>
  <div class="page-sub">${t.on} · ${PHASE_NAMES[currentPhase-1]} phase · Week ${currentWeek} of ${program.totalWeeks}</div>
</div>

${todayWorkout ? renderExerciseCard(todayWorkout, todaySchedule, currentPhase, dayName) : _otherDayHTML(todaySchedule, dayName, done, t)}
${done ? '' : otherSessionHTML(t)}

<div class="wo-acts">
  ${todayWorkout?.exercises?.length ? '<button class="btn btn-secondary btn-lg" id="log-btn" onclick="woDone()">Already done it</button>' : ''}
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

// Done without the app: the sets written down, so next time's weights know, or
// only that it was done. Once, with a way back.
const _woNow = () => { const t = planNow(), w = t.slot?.type === 'strength' ? state.program.phaseWorkouts?.[phaseKey(state.currentPhase)]?.[t.day] : null; return w?.exercises?.length ? { t, w } : null; };
window.woDone = () => {
  if (!_woNow()) return;
  sheet({ id: 'wo-done', title: 'Already done it?', body: `<button class="pl-from" onclick="woWrite()"><span><b>Write down the sets</b><small>So the next weights go by them</small></span>${icon('chevron-right')}</button><button class="pl-from" onclick="woMark()"><span><b>Just mark it done</b><small>Counts as a workout, without weights or records</small></span>${icon('chevron-right')}</button>
    <p class="keep-note">Done on another day, or something else? <button class="sec-link" onclick="closeSheet('wo-done');pastWorkout()">Log a past workout</button></p>` });
};
window.woWrite = () => {
  const x = _woNow(); window.closeSheet('wo-done'); if (!x) return;
  window.startActiveWorkout(`${x.t.day}-phase${state.currentPhase}`, x.w.label, forLogger(fitToday(x.w.exercises, { grow: true }).list), 'strength');
  window.sessionPast(localDateStr());
};
window.woMark = () => {
  const x = _woNow(); window.closeSheet('wo-done'); if (!x) return;
  const date = new Date().toISOString(), streak = { ...state.streak };
  logWorkout({ date, label: x.w.label || x.t.slot.label, type: 'strength', phase: state.currentPhase, week: state.currentWeek, notes: '' }); updateStreak(); cue('select'); window.refreshCurrentPage?.();
  toast('Marked as done', { action: { label: 'Undo', fn: () => { deleteWorkout(date); state.streak = streak; save(); window.refreshCurrentPage?.(); } } });
};

function renderExerciseCard(plan, sched, currentPhase, dayName) {
  if (!plan?.exercises?.length) return '<div class="card tc" style="padding:40px"><div class="dim">No exercises defined for this session.</div></div>';
  const fit = fitToday(plan.exercises, { grow: true }), workout = { ...plan, exercises: fit.list }, kg = load();
  return `
<section class="card wo-card">
  ${sessionStatsHTML(workout.exercises)}
  ${fitNoteHTML(fit)}
  <button class="btn btn-fire btn-lg w100" onclick='${startCall(workout, dayName, currentPhase)}'>Start workout</button>
  ${tiredHTML(workout.exercises)}
  ${exListHTML(workout.exercises, (ex) => { const hint = plainNote(ex.note); return { ...kg(ex), extra: `Rest ${restSay(restAfter(ex))}${hint ? `<span class="ex-cue"> · ${hint}</span>` : ''}` }; })}
  <button class="btn btn-secondary w100 wo-edit" onclick="planEdit('main','${dayName}')">Edit this workout</button>
  ${sessionBriefHTML(workout.exercises, { warn: false })}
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
  const y = new Date(nowAt()); y.setDate(y.getDate() - 1);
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
  const s = everySession().find((x) => x.id === id);
  const done = (s?.exercises || []).filter((e) => EXERCISES[e.exId]), pairs = pairsIn(done), list = done.map((e, i) => ({ id: e.exId, ...pairs[i], sets: Math.max(1, (e.sets || []).filter((x) => x.completed && !x.warmup && !x.drop).length || e.targetSets || 3), reps: e.targetReps || '8–12', ...(e.how ? { how: e.how } : {}), ...(e.rest ? { rest: e.rest } : {}) }));
  return list.length ? { s, list } : null;
};
window.sessionAgain = (id) => { const x = _again(id); if (x?.s.workoutType === 'mobility') { window.stretchRun(/^p500-/.test(x.s.workoutId) ? 'stretch' : x.s.workoutId, x.s.workoutLabel || 'Stretch', x.s.exercises.map((e) => ({ id: e.exId, sets: 1, reps: `${e.sets?.find((z) => z?.seconds > 0)?.seconds || 30}s` }))); return; } if (x) window.startActiveWorkout(`again-${Date.now()}`, x.s.workoutLabel || 'Workout', forLogger(fitToday(x.list).list), x.s.workoutType || 'strength'); };
// From the summary card the button itself answers: a message would cover it.
window.sessionSave = (id, btn = null) => {
  const x = _again(id); if (!x) return;
  const w = saveSession(x.s.workoutLabel || 'My workout', x.list, { quiet: !!btn });
  if (btn) { btn.textContent = w ? '✓ Saved. Find it under Workout' : 'Not saved: storage is full'; btn.disabled = true; }
};

// A day with nothing to lift: what was done, the cardio that is on it, or rest.
function _otherDayHTML(sched, dayName, done, { next, loose, away, off }) {
  const coming = next ? `<p class="dim fs14">Next is ${next.label}${loose ? '' : ` on ${next.at}`}.</p>` : '', at = done ? Date.parse(done.date) : 0;
  if (done) return `<section class="card wo-other"><p class="today-done">✓ Completed today</p><button class="btn btn-secondary btn-lg w100" onclick="workoutOpen(${at})">See what you did</button>${coming}</section>`;
  const rest = away && babyRest(); if (rest) return `<section class="card wo-other"><p class="pg-lead">${rest.note}</p><button class="btn btn-secondary btn-lg w100" onclick="babyOpen()">What changes</button></section>`;
  if (away) return `<section class="card wo-other"><p class="pg-lead">You are away until ${untilText(off.to)}. Nothing is planned and nothing counts as missed.</p><button class="btn btn-secondary btn-lg w100" onclick="offBack()">I am back</button></section>`;
  const c = sched?.type === 'cardio' ? _dayInfo(dayName, 0).cardio : null;
  if (sched?.type === 'cardio') return `<section class="card wo-other">${c ? `<p class="pg-lead">${cardioWhat(c)}</p>${cardioFactsHTML(c)}` : '<p class="pg-lead">Easy to moderate effort, or a day off.</p>'}
    <button class="btn btn-fire btn-lg w100" onclick="navigate('run')">Start activity</button><button class="btn btn-secondary btn-lg w100" onclick="logActivity()">Log one you did</button></section>`;
  return `<section class="card wo-other"><p class="pg-lead">Nothing to lift today. A walk or some stretching is fine if you feel like it.</p><button class="btn btn-secondary btn-lg w100" onclick="stretchFor([])">Stretch</button><button class="btn btn-secondary btn-lg w100" onclick="logActivity()">Log an activity</button></section>`;
}

// ── SCHEDULE ──
// This week as seven rows, then the next one. A row opens its session. A day
// that went by is offered as still to do, and nothing more is said about it.
const _weekKey = (n) => { const m = _monday(); m.setDate(m.getDate() + 7 * n); return m; };
const _nextWeek = () => { const { program: p, currentWeek: w } = state, total = p.totalWeeks || 16; return p.ended || w >= total && !(p.weekOf > keyOf(_monday())) ? null : p.weekOf > keyOf(_monday()) ? w : w + 1; };
const _slots = (week = 0) => { const m = keyOf(_weekKey(week)); return weekSlots(state.program?.splitDays, state.when, m, week ? {} : planNow().done); };
// Which cardio a cardio day is: the long one on the long day, else in turn.
function _cardioFor(slot, cardio) {
  const l = (state.program.cardioPrescriptions || []).filter((c) => c?.duration); if (!l.length) return null;
  const by = (re) => l.find((c) => re.test(`${c.type} ${c.label}`));
  return /long/i.test(slot.label) ? by(/steady|long/i) || l.at(-1) : /zone 2/i.test(slot.label) ? by(/zone 2|easy/i) || l[0] : l[cardio.indexOf(slot) % l.length];
}
// `day` is where it falls in the week; `slot.day` is the plan's own name for it.
function _dayInfo(day, week) {
  const next = week === 1, i = WEEK.indexOf(day), t = planNow(), slots = next ? _slots(1) : t.slots, slot = slots[i], id = slot.day, date = _weekKey(week); date.setDate(date.getDate() + i);
  const phase = next ? phaseOfWeek(_nextWeek() || state.currentWeek, state.program.totalWeeks || 16) : state.currentPhase, key = slot.key, off = offOn(state.when, key), loose = !!state.when?.loose;
  const now = !next && (loose ? slot.type === 'strength' && t.today.type === 'strength' && t.today.day === id : i === dayIndex(nowAt())), picked = !next && t.picked && t.day === id;
  const w = slot.type === 'strength' ? state.program.phaseWorkouts?.[phaseKey(phase)]?.[id] : null;
  const fit = w?.exercises?.length ? fitToday(w.exercises, now || picked ? { grow: true } : { plan: true, there: off?.items || null }) : null;
  const cardio = slot.type === 'cardio' && !slot.off && !(id !== day && key < localDateStr()) ? _cardioFor(slot, slots.filter((d) => d.type === 'cardio')) : null;
  const moved = slot.type === 'cardio' && !next && !loose && [...(state.cardioLog || []), ...(state.activityLog || [])].some((c) => c?.date && (/T/.test(c.date) ? localDateStr(c.date) : c.date) === key);
  const since = planSince(), done = next ? null : slot.type === 'strength' ? t.done[id] || null : moved ? key : null;
  return { slot, id, day, date, key, phase, now, next, w, fit, cardio, done, off, loose, picked, gone: slot.type !== 'strength' && id !== day && key < localDateStr(), late: !next && !loose && !!fit && slot.open && i < dayIndex(nowAt()) && (!since || key >= keyOf(here(since))) };
}
const _dayFacts = (d) => (d.slot.skipped ? 'Left out this week' : d.gone ? '' : d.slot.off && !d.done ? 'Nothing planned' : d.fit ? `${d.fit.list.length} exercises, ${estMinutes(d.fit.list)} min${d.off?.items ? `, ${esc(d.off.place).toLowerCase()}` : ''}` : d.slot.type === 'strength' ? 'No exercises yet' : d.cardio ? `${d.cardio.type === 'Zone 2 Easy Run' ? 'Easy run' : d.cardio.type}, ${d.cardio.duration}, ${d.cardio.hrRange}` : d.slot.type === 'cardio' ? 'Anything easy, or a day off' : '');
// What was really done on a day that has begun, planned or not: a match on a day
// off counts, and a day with something on it is not called empty.
function _didOn(key, next = false) {
  if (next || !key || key > localDateStr()) return null;
  const l = trainedOn(key); if (!l.length) return null;
  const min = l.reduce((a, x) => a + x.min, 0);
  return { name: l.map((x) => esc(x.name)).join(', '), facts: min >= 1 ? spanWord(min) : 'Done', call: l.length === 1 ? l[0].open : `weekDay('${key}')` };
}
// One row for both: the day, the session, what about it, and moving it.
const _schedRow = ({ day, n, name, facts, end, call, move, rest }) => {
  const main = `<span class="sc-day">${day ? `<b>${day.slice(0, 3)}</b>${n}` : `<b>${n}</b>`}</span><span class="ex-row-main"><span class="ex-row-name">${name}</span>${facts ? `<span class="ex-row-sub">${facts}</span>` : ''}</span>${end || ''}`;
  return `<div class="sc-row">${call ? `<button class="log-row${rest ? ' sc-rest' : ''}" onclick="${call}">${main}${move || end ? '' : icon('chevron-right')}</button>` : `<div class="log-row sc-rest">${main}</div>`}${move ? `<button class="sc-move" aria-label="Move ${esc(name)}" onclick="${move}">Move</button>` : ''}</div>`;
};
const _TICK = '<span class="pg-tick" role="img" aria-label="Done">✓</span>', _tag = (t) => `<span class="tag">${t}</span>`;
function _dayRow(d, i) {
  const did = d.loose && !d.done ? null : _didOn(d.key, d.next), own = d.done && d.fit;   // the day's own workout, wherever it was done
  if (did && !own && (d.cardio || !d.fit)) return _schedRow({ day: d.day, n: d.date.getDate(), name: did.name, facts: did.facts, end: _TICK, call: did.call });
  const away = d.slot.off && !d.done, dim = away || d.slot.skipped || !d.fit && !d.cardio, open = d.fit && !d.done && !away && !d.slot.skipped && !d.loose;
  return _schedRow({ day: d.loose ? '' : d.day, n: d.loose ? i + 1 : d.date.getDate(), name: away ? (offOn(state.when, d.key)?.place === 'baby' ? 'Time to recover' : 'Away') : d.gone || d.slot.label === 'Rest' ? 'Rest day' : d.slot.label || d.day, facts: own ? (d.done !== d.key ? `Done on ${new Date(`${d.done}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })}${did ? `. You did ${did.name}, ${did.facts}` : ''}` : did ? did.facts : _dayFacts(d)) : did ? `${d.slot.skipped ? 'Left out this week. ' : ''}You did ${did.name}, ${did.facts}` : _dayFacts(d), rest: dim,
    end: d.done && !d.gone ? _TICK : d.picked ? _tag('Picked for today') : d.now ? _tag(d.loose ? 'Next' : 'Today') : d.late ? '<span class="sc-late">Still to do</span>' : '',
    call: dim && !(d.slot.skipped && d.fit) ? (away ? (offOn(state.when, d.key)?.place === 'baby' ? 'babyOpen()' : 'offOpen()') : '') : `scheduleOpen('${d.day}', ${d.next ? 1 : 0})`, move: open ? `moveOpen('${d.id}', ${d.next ? 1 : 0})` : '' });
}
// The sessions of a program, on the days they will fall.
function _runRow(prog, d, i, next) {
  const x = d.item, date = d.key && new Date(`${d.key}T12:00:00`), today = d.key === localDateStr(), day = date ? WEEK[dayIndex(date)] : '';
  if (d.done) return _schedRow({ day, n: date.getDate(), name: esc(String(d.done.workoutLabel || prog.name).split(' · ').pop()), facts: d.done.durationMinutes ? `${Math.round(d.done.durationMinutes)} min` : 'Done', end: _TICK, call: `histDay('${d.key}')` });
  const did = _didOn(d.key, next); if (did && !(x && today)) return _schedRow({ day, n: date.getDate(), name: did.name, facts: did.facts, end: _TICK, call: did.call });
  if (!x) return _schedRow({ day, n: date.getDate(), name: d.off && !d.off.items ? (d.off.place === 'baby' ? 'Time to recover' : 'Away') : 'Rest day', facts: d.off && !d.off.items ? 'Nothing planned' : '', end: today ? _tag('Today') : '', call: d.off && !d.off.items ? (d.off.place === 'baby' ? 'babyOpen()' : 'offOpen()') : '', rest: true });
  return _schedRow({ day, n: date ? date.getDate() : i + 1, name: x.label, facts: `${x.facts}${d.off?.items ? `, ${esc(d.off.place).toLowerCase()}` : ''}`, end: today ? _tag('Today') : '', call: `programOpen('${prog.id}', ${x.i}, ${x.w})`, move: d.key ? `moveRun('${d.key}')` : '' });
}
const _p5Row = (d) => { const at = new Date(`${d.key}T12:00:00`), now = d.key === localDateStr(), did = !d.need && !d.done && !d.half && _didOn(d.key); if (did) return _schedRow({ day: WEEK[dayIndex(at)], n: at.getDate(), name: did.name, facts: did.facts, end: _TICK, call: did.call }); return _schedRow({ day: WEEK[dayIndex(at)], n: at.getDate(), name: esc(d.name), facts: d.done ? 'Done' : d.half ? 'Half done' : d.late ? 'Not done' : d.need ? 'Planned' : '', end: d.done ? _TICK : now ? _tag('Today') : '', call: `p5Open('${d.key}')`, rest: !d.need, move: d.open && !d.half ? `p5Change('${d.key}')` : '' }); };
let _other = false;   // the weekly plan is shown though a program leads
let _nextOpen = null;   // as they left it, over a redraw
window.schedNext = (on) => { _nextOpen = on; };
window.scheduleSide = (on) => { _other = !!on; cue('select'); window.refreshCurrentPage?.(); };
const _weeksHTML = (one, two) => `<div class="sc-weeks"><section class="card list-card sc-week"><div class="card-head"><h2>This week</h2><span>${one.say}</span></div>${one.rows || '<p class="dim fs14" style="margin:0 0 16px">Nothing more to do this week.</p>'}</section>${two ? `<details class="card list-card sc-week hist-m" ${_nextOpen ?? window.innerWidth >= 1100 ? 'open' : ''} ontoggle="schedNext(this.open)"><summary><h2>Next week</h2><span>${two.say}</span></summary>${two.rows}</details>` : ''}</div>`;
const _workouts = (n) => `${n} workout${n === 1 ? '' : 's'}`;
export function renderSchedule() {
  const { profile, program, currentPhase, currentWeek } = state;
  if (!profile || !program) return '<p class="dim">No program found.</p>';
  const p5 = p5Leads(), run = p5 ? null : runWeeks(), away = offLine(), loose = !!state.when?.loose, B = (l, c) => `<button class="btn btn-secondary btn-lg" onclick="${c}">${l}</button>`;
  const side = run || p5 ? `<div class="snd-chips sc-side" role="group" aria-label="Which plan">${[[false, p5 ? 'Project 500' : run.nx.prog.name], [true, 'Weekly plan']].map(([v, l]) => `<button class="seg-btn${v === _other ? ' active' : ''}" aria-pressed="${v === _other}" onclick="scheduleSide(${v})">${esc(l)}</button>`).join('')}</div>` : '';
  const note = `${away ? `<button class="sc-away" onclick="offOpen()">${away}</button>` : ''}${loose ? '<p class="sc-lead">No fixed days. Do the next one whenever you train.</p>' : ''}`;
  if (p5 && !_other) {
    const [a, z] = [0, 1].map((n) => p5Week(keyOf(_weekKey(n)))), all = a.days.filter((d) => d.need);
    return `${pageHeader('Schedule', { sub: a.week ? `Project 500, week ${a.week} of 52` : 'Project 500' })}${side}${away ? `<button class="sc-away" onclick="offOpen()">${away}</button>` : ''}
${_weeksHTML({ say: all.length ? `${all.filter((d) => d.done).length} of ${all.length} done` : '', rows: a.days.map((d) => _p5Row(d)).join('') }, z.week ? { say: _workouts(z.days.filter((d) => d.need).length).replace('workout', 'session'), rows: z.days.map((d) => _p5Row(d)).join('') } : null)}
<div class="sc-acts">${B('All 52 weeks', "navigate('project500');p5Calendar()")}${B('Time away', 'offOpen()')}${B('Add to calendar', 'p5ExportICS()')}</div>`;
  }
  if (run && !_other) {
    const { prog, week } = run.nx, [a, z] = run.weeks, n = a.filter((d) => d.done).length;
    return `${pageHeader('Schedule', { sub: `${esc(prog.name)}, week ${week} of ${prog.weeks}` })}${side}${note}
${_weeksHTML({ say: n + a.filter((d) => d.item).length ? `${n} of ${n + a.filter((d) => d.item).length} done` : '', rows: a.map((d, i) => _runRow(prog, d, i, 0)).join('') }, z.some((d) => d.item) ? { say: _workouts(z.filter((d) => d.item).length), rows: z.map((d, i) => _runRow(prog, d, i, 1)).join('') } : null)}
<div class="sc-acts">${prog.own ? B('Edit workouts', `planEdit('${prog.id}')`) : ''}${B('Change days', 'runDaysSheet()')}${B('Time away', 'offOpen()')}${B('Add to calendar', "calOpen('program')")}${B('Print it', `paperOpen('${prog.id}')`)}</div>`;
  }
  if (state.when?.none) {
    const use = _usual(), now = dayIndex(nowAt()), { count, goal } = trainingWeek();
    const rows = WEEK.map((d, i) => { const at = _weekKey(0); at.setDate(at.getDate() + i); const key = keyOf(at), did = _didOn(key), u = i >= now && !offOn(state.when, key) ? use[i] : null;
      return did ? _schedRow({ day: d, n: at.getDate(), name: did.name, facts: did.facts, end: _TICK, call: did.call }) : _schedRow({ day: d, n: at.getDate(), name: u ? esc(u.what) : offOn(state.when, key) ? (offOn(state.when, key).place === 'baby' ? 'Time to recover' : 'Away') : i < now ? 'Nothing logged' : 'Free', facts: u ? _usualSay(u, i) : '', end: i === now ? _tag('Today') : '', call: i < now ? `logActivity(null, '${key}')` : i === now ? 'usualLog()' : '', rest: !u }); }).join('');
    return `${pageHeader('Schedule', { sub: 'Your usual week' })}${side}${away ? `<button class="sc-away" onclick="offOpen()">${away}</button>` : ''}
${_weeksHTML({ say: `${count} of ${goal} days`, rows }, null)}<p class="keep-note">What you do on the same day in three of six weeks shows here by itself.</p>
<div class="sc-acts">${B('Put my workouts back', 'planOff(false)')}${B('Time away', 'offOpen()')}</div>`;
  }
  const total = program.totalWeeks || 16, all = (k) => { const l = WEEK.map((d) => _dayInfo(d, k)); return loose ? l.filter((d) => d.fit || d.cardio).sort((x, y) => (y.slot.type === 'strength') - (x.slot.type === 'strength')) : l; };
  const week = all(0), lift = week.filter((d) => d.slot.type === 'strength' && !d.slot.skipped), n = lift.filter((d) => d.done).length;
  const soon = program.weekOf > keyOf(_monday()), nw = _nextWeek(), next = nw ? all(1) : [], np = nw && phaseOfWeek(nw, total);
  return `${pageHeader('Schedule', { sub: program.ended ? `All ${total} weeks are done` : soon ? `Week ${currentWeek} of ${total} starts on Monday` : `Week ${currentWeek} of ${total}, ${PHASE_NAMES[currentPhase - 1].toLowerCase()} phase` })}${side}${note}
${_weeksHTML({ say: lift.length ? `${n} of ${lift.length} done` : '', rows: week.map(_dayRow).join('') }, nw ? { say: np !== currentPhase ? `${PHASE_NAMES[np - 1]} phase begins` : _workouts(next.filter((d) => d.slot.open).length), rows: next.map(_dayRow).join('') } : null)}
<div class="sc-acts">${B('Edit workouts', "planEdit('main')")}${B('Change days', 'daysSheet()')}${B('Time away', 'offOpen()')}${B('Phase and week', 'schedulePhase()')}${B('Add to calendar', 'calOpen()')}${B('Print it', "paperOpen('week')")}</div>`;
}
window.schedulePhase = () => { _planOpen = true; window.navigate('workout'); setTimeout(() => document.querySelector('#page-workout .wo-plan')?.scrollIntoView({ block: 'center' }), 60); };
window.scheduleOpen = (day, week = 0) => {
  if (!WEEK.includes(day)) return;
  const d = _dayInfo(day, week ? 1 : 0), when = d.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  if (d.cardio) {
    const c = d.cardio;
    return sheet({ id: 'sched', title: d.slot.label, width: 480, body: `<p class="wk-when">${when}</p><p class="pg-lead">${cardioWhat(c)}</p>${cardioFactsHTML(c, { what: false })}${c.type === 'Zone 2 Easy Run' ? '<p class="dim fs14">A bike, a row or a brisk walk does the same job.</p>' : ''}`,
      foot: d.next ? '' : d.done ? `<button class="btn btn-secondary btn-lg w100" onclick="closeSheet('sched');navigate('past')">See what you did</button>` : d.now ? `<button class="btn btn-fire btn-lg w100" onclick="closeSheet('sched');navigate('run')">Start activity</button>` : '' });
  }
  if (!d.fit) return;
  const on = document.body.classList.contains('session-on'), btn = (c, l, fn) => `<button class="btn btn-${c} btn-lg w100" onclick="closeSheet('sched');${fn}">${l}</button>`;
  sheet({ id: 'sched', title: d.slot.label, width: 560, body: `<p class="wk-when">${d.loose ? 'Any day' : when}<span>${d.done && d.done !== d.key ? `Done on ${new Date(`${d.done}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })}` : d.done ? 'Done' : d.late ? 'Still to do' : ''}</span></p>${sessionStatsHTML(d.fit.list, { adjust: false })}${fitNoteHTML(d.fit)}${sessionBriefHTML(d.fit.list)}${exListHTML(d.fit.list, d.done ? undefined : load())}`,
    foot: d.done ? btn('secondary', 'See what you did', `histDay('${d.done}')`) : d.slot.skipped ? btn('secondary', 'Put it back', `moveBack('${d.id}', ${d.next ? 1 : 0})`) : d.next ? '' : on ? btn('fire', 'Back to your workout', 'openWorkout()') : d.now || d.picked ? btn('fire', 'Start workout', `scheduleStart('${day}')`) : btn('fire', 'Do it today', `scheduleToday('${d.id}')`) });
};
window.scheduleStart = (day) => { const d = WEEK.includes(day) && _dayInfo(day, 0); if (d?.fit) window.startActiveWorkout(`${d.id}-phase${d.phase}`, d.w.label || d.slot.label, forLogger(d.fit.list), 'strength'); };
window.scheduleToday = (day) => { window.navigate('workout'); window.pickSession(day); };

// ── WORKOUT HISTORY ──
window.historyClear = async () => { const n = state.workoutLog.length; if (await sure(`Delete all ${n} workout${n === 1 ? '' : 's'} from your history? Their sets and your records go too. This cannot be undone.`)) window.clearWorkoutLog(); };

// ── GLOBAL HANDLERS ──


