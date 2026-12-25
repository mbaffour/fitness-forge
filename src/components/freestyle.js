// ════════════════════════════════════════
//   Freestyle Workout Generator
//   User picks muscle groups + intensity
//   → personalised session with weight suggestions
// ════════════════════════════════════════

import { toast } from './ui.js';
import { muscleFigure } from './analytics.js';
import { MUSCLE_GROUPS, getExercisesForGroup, rankedForGroup, EXERCISES } from '../data/exercises.js';
import { state, formatWeight, weightUnitLabel, todayMods } from '../store.js';
import { suggestNextSet } from '../engine/overload.js';
import { exListHTML, sessionBriefHTML, sessionStatsHTML, fitNoteHTML, fitToday, forLogger, saveSession, perHand } from './session-view.js';

// Rep schemes by intensity
const SCHEMES = {
  light:    { sets: 3, repRange: '12–15', rest: '60s',    rpe: '~RPE 6', desc: 'Light session — focus on form, pump' },
  moderate: { sets: 3, repRange: '8–12',  rest: '90s',    rpe: '~RPE 7–8', desc: 'Balanced volume and intensity' },
  heavy:    { sets: 4, repRange: '4–6',   rest: '2–3 min', rpe: '~RPE 9',   desc: 'Heavy strength focus — big weights, low reps' },
};

// Freestyle used to carry its OWN copy of the cold-start weight model — the
// same one that shipped in the engine, with the same two faults: a level
// fraction multiplied on top of a per-exercise bodyweight fraction (halving
// every number) and a flat 0.25x fallback for anything outside its 20-entry
// table. Two models also meant Freestyle ignored your training history and
// always quoted a first-timer's load, even for a lift you had logged for
// months. It now asks the shared engine, which reads both.
function weightSuggestion(exId, reps) {
  const sug = suggestNextSet(exId, reps, state.sessions || [], state.profile || {},
                             state.settings?.progression || 'double');
  if (sug.isBodyweight) {
    return { text: 'Bodyweight', note: sug.rationale || 'Add weight when form is solid' };
  }
  if (sug.weight == null) {
    return sug.rationale ? { text: `${sug.reps ?? reps} reps`, note: sug.rationale } : null;
  }
  const ex = EXERCISES[exId];
  const unit = weightUnitLabel();
  return {
    text: `${formatWeight(sug.weight, false)} ${unit}${perHand(ex) ? '/hand' : ''}`,
    note: sug.rationale || '',
  };
}

let selectedGroups = [];
let selectedIntensity = 'moderate';
let generatedSession = null;

export function renderFreestyle() {
  const { profile } = state;
  const hasProfile = !!profile;

  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Build a Session</div>
  <h1 class="display page-title">Freestyle</h1>
  <div class="page-sub">Pick your targets → get a custom session on the spot</div>
</div>

${!hasProfile ? `
  <div class="alert alert-fire mb24" style="margin-bottom:24px">
    <span>⚡</span>
    <div>
      <div style="font-weight:500;margin-bottom:2px">No profile set — freestyle still works!</div>
      <div class="fs12">Weight suggestions require a bodyweight. <span style="cursor:pointer;text-decoration:underline" onclick="navigate('onboard')">Complete the quiz →</span></div>
    </div>
  </div>
` : ''}

<!-- STEP 1: MUSCLE GROUPS -->
<div class="sec-head" style="margin-bottom:16px">Muscles</div>
<div class="muscle-grid" id="muscle-grid">
  ${MUSCLE_GROUPS.map(g => `
    <button class="muscle-tile ${selectedGroups.includes(g.id) ? 'selected' : ''}" aria-pressed="${selectedGroups.includes(g.id)}" onclick="toggleMuscle('${g.id}')">
      ${muscleFigure(g.id)}<span class="tile-label">${g.label}</span>
    </button>
  `).join('')}
</div>

<!-- STEP 2: INTENSITY -->
<div class="sec-head" style="margin-bottom:14px">Intensity</div>
<div class="intensity-btns mb24" style="margin-bottom:24px">
  ${Object.entries(SCHEMES).map(([key, s]) => `
    <button class="int-btn ${selectedIntensity === key ? 'active' : ''}" onclick="setIntensity('${key}')">
      ${key[0].toUpperCase() + key.slice(1)} <span style="opacity:0.6;font-size:0.75rem">(${s.repRange} reps)</span>
    </button>
  `).join('')}
</div>

<!-- GENERATE BUTTON -->
<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:32px">
  <button class="btn btn-fire btn-lg" onclick="generateFreestyle()">
    Build session
  </button>
  ${selectedGroups.length > 0 ? `
    <button class="btn btn-ghost" onclick="clearFreestyle()">Clear</button>
  ` : ''}
</div>

<!-- GENERATED SESSION -->
<div id="freestyle-result">${generatedSession ? renderResult(generatedSession, selectedIntensity) : ''}</div>
`;
}

function buildFreestyleSession(groups, intensity, profile) {
  const equip = profile?.equipment || 'full_gym';
  const level = profile?.level    || 'intermediate';
  const scheme = SCHEMES[intensity];

  // Collect exercises per group, deduplicate
  const seen = new Set();
  const exercises = [];

  for (const gid of groups) {
    // Shared ranking: exercises that train this group as their PRIMARY target
    // first, curated staples above the bulk libraries, cardio/SMR excluded.
    // Sorting on compound-vs-isolation alone offered Pull-Ups and Lat Pulldown
    // for a biceps session, and Farmer Carries + Air Bike for core.
    const pool = rankedForGroup(getExercisesForGroup(gid, todayMods().items || equip, level), gid);

    // Take 1–2 per group depending on total groups
    const perGroup = groups.length <= 3 ? 2 : 1;
    let added = 0;
    for (const ex of pool) {
      if (!seen.has(ex.id) && added < perGroup) {
        seen.add(ex.id);
        exercises.push(ex);
        added++;
      }
    }
  }

  // Cap at 8 exercises
  const final = exercises.slice(0, 8);

  return final.map(ex => {
    return {
      ...ex,
      sets: scheme.sets,
      reps: scheme.repRange,
      rest: scheme.rest,
    };
  });
}

function renderResult(all, intensity) {
  const scheme = SCHEMES[intensity];
  const fit = fitToday(all), exercises = fit.list;
  if (!exercises.length) {
    return `<div class="alert alert-neutral"><span>ℹ️</span><span>No exercises found for the selected muscles + equipment. Try adding more muscle groups or changing equipment in settings.</span></div>`;
  }

  return `
<div class="card wo-card">
  <div class="card-head"><h2>Your session</h2></div>
  <p class="rec-lead">${scheme.desc}. ${scheme.sets} sets of ${scheme.repRange}, ${scheme.rest} rest, about ${scheme.rpe.replace('~', '')}.</p>
  ${sessionStatsHTML(exercises)}
  ${fitNoteHTML(fit)}
  <button class="btn btn-fire btn-lg w100" onclick="startFreestyleActive()">Start workout</button>
  <div class="fs-acts"><button class="btn btn-secondary" id="fs-log" onclick="logFreestyleSession()">Mark as done</button><button class="btn btn-secondary" onclick="freestyleSave()">Save</button></div>
  ${sessionBriefHTML(exercises)}
  ${exListHTML(exercises, (ex) => ({ below: weightSuggestion(ex.id, ex.reps)?.text || '' }))}
</div>
`;
}

// ── GLOBAL HANDLERS ──

window.toggleMuscle = (id) => {
  const idx = selectedGroups.indexOf(id);
  if (idx >= 0) selectedGroups.splice(idx, 1);
  else selectedGroups.push(id);
  refreshFreestylePage();
};

window.setIntensity = (val) => {
  selectedIntensity = val;
  refreshFreestylePage();
};

window.clearFreestyle = () => {
  selectedGroups = [];
  generatedSession = null;
  refreshFreestylePage();
};

window.generateFreestyle = () => {
  if (!selectedGroups.length) {
    toast('Pick at least one muscle first', { type: 'danger' });
    return;
  }
  const { profile } = state;
  generatedSession = buildFreestyleSession(selectedGroups, selectedIntensity, profile);

  const result = document.getElementById('freestyle-result');
  if (result) result.innerHTML = renderResult(generatedSession, selectedIntensity);
};

window.startFreestyleActive = () => {
  if (!generatedSession?.length) return;
  const groups = selectedGroups.map(g => MUSCLE_GROUPS.find(m => m.id === g)?.label || g).join(', ');
  const label = `Freestyle: ${groups}`;
  const exercises = forLogger(fitToday(generatedSession).list);
  window.startActiveWorkout('freestyle', label, exercises);
};

window.freestyleSave = () => {
  if (generatedSession?.length) saveSession(selectedGroups.map(g => MUSCLE_GROUPS.find(m => m.id === g)?.label || g).join(', '), generatedSession);
};

window.logFreestyleSession = () => {
  if (!generatedSession) return;
  const { logWorkout } = window.__forge_store;
  const groups = selectedGroups.map(g => MUSCLE_GROUPS.find(m => m.id === g)?.label || g).join(', ');
  logWorkout({
    date: new Date().toISOString(),
    label: `Freestyle: ${groups}`,
    type: 'Freestyle',
    phase: state.currentPhase,
    week: state.currentWeek,
  });
  const btn = document.getElementById('fs-log');
  if (btn) { btn.textContent = '✓ Logged'; btn.disabled = true; }
};

// window.openExDetail is defined once in main.js — this file used to redefine
// it identically, which meant whichever module loaded last silently won.

function refreshFreestylePage() {
  const el = document.getElementById('page-freestyle');
  if (el) el.innerHTML = renderFreestyle();
}
