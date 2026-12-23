// ═══════════════════════════════════════════
//   FITNESS FORGE — Progressive Overload Mode
//   A rotating 3-day full-body plan that hits
//   every muscle group across the week, with
//   auto-progressed weight/rep targets.
// ═══════════════════════════════════════════

import { state, getOverloadVariant, advanceOverloadVariant, formatWeight } from '../store.js';
import { EXERCISES, MUSCLE_GROUPS, getExercisesForGroup, goalsOf } from '../data/exercises.js';
import { OVERLOAD_VARIANTS, buildFullBodyOverload } from '../engine/generator.js';
import { suggestNextSet } from '../engine/overload.js';
import { muscleFigure } from './analytics.js';
import { exListHTML, sessionBriefHTML, sessionStatsHTML, fitNoteHTML, fitToday, forLogger, perHand } from './session-view.js';

// Cache the built plan so re-renders (opening the modal, logging) don't reshuffle
// the workout. Keyed by profile + phase + variant; cleared by an explicit shuffle.
let _plan = null;

function planKey(equip, level, goal, phase, variant) {
  return `${equip}|${level}|${goal}|${phase}|${variant}`;
}

function buildPlan(force = false) {
  const p     = state.profile || {};
  const equip = p.equipment || 'full_gym';
  const level = p.level      || 'intermediate';
  const goal  = goalsOf(p);
  const phase = state.currentPhase || 1;
  const variant = getOverloadVariant();
  const key = planKey(equip, level, goal, phase, variant);
  if (!force && _plan && _plan.key === key) return _plan;
  _plan = {
    key, variant,
    label:     OVERLOAD_VARIANTS[variant].label,
    exercises: buildFullBodyOverload(equip, level, goal, phase, variant),
  };
  return _plan;
}

// ── SMALL VIEW HELPERS ──

function coverageCounts() {
  const p     = state.profile || {};
  const equip = p.equipment || 'full_gym';
  const level = p.level      || 'intermediate';
  const avail = {};
  MUSCLE_GROUPS.forEach(g => { avail[g.id] = getExercisesForGroup(g.id, equip, level).length > 0; });

  const counts = {};
  MUSCLE_GROUPS.forEach(g => { counts[g.id] = 0; });
  OVERLOAD_VARIANTS.forEach(v => {
    [...new Set(v.groups)].forEach(g => { if (counts[g] != null && avail[g]) counts[g]++; });
  });
  return counts;
}

function ring(pct, label, value, color) {
  const deg = Math.round(Math.max(0, Math.min(100, pct)) * 3.6);
  return `
  <div class="ov-ring-wrap">
    <div class="ring" style="--deg:${deg}deg;--ring:${color || 'var(--fire)'}">
      <div class="ring-inner"><span class="ring-val">${value}</span></div>
    </div>
    <div class="ov-ring-label">${label}</div>
  </div>`;
}

function sessionsThisWeek() {
  const now = new Date();
  const start = new Date(now); start.setDate(now.getDate() - now.getDay()); start.setHours(0,0,0,0);
  return (state.sessions || []).filter(s => new Date(s.date) >= start).length;
}

// ── TARGET LINE (progressive overload suggestion) ──

function targetLine(ex) {
  const sug = suggestNextSet(ex.id, ex.reps, state.sessions || [], state.profile || {});
  const reps = sug.reps != null ? sug.reps : ex.reps;
  const load = sug.isBodyweight
    ? `${reps} reps`
    : (sug.weight != null ? `${formatWeight(sug.weight)}${perHand(EXERCISES[ex.id]) ? '/hand' : ''} × ${reps}` : `~${reps} reps`);
  const tag = sug.isColdStart ? 'start' : (sug.isBodyweight ? 'bodyweight' : 'target');
  return { load, tag, rationale: sug.rationale || '' };
}

// ── MAIN RENDER ──

export function renderOverloadMode() {
  const plan   = buildPlan();
  const cov    = coverageCounts();
  const hit    = Object.values(cov).filter(c => c > 0).length;
  const total  = MUSCLE_GROUPS.length;
  const swk    = sessionsThisWeek();

  const fit = fitToday(plan.exercises), session = fit.list;
  const exercisesJson = JSON.stringify(forLogger(session)).replace(/'/g, '&#39;');

  const coverageGrid = MUSCLE_GROUPS.map((g) => `<div class="mt ${cov[g.id] ? '' : 'is-none'}">${muscleFigure(g.id, cov[g.id] ? 'var(--fire)' : 'var(--body-muscle)')}<span class="mt-name">${g.label}</span><span class="mt-note">${cov[g.id] || 0}× a week</span></div>`).join('');

  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Progressive overload</div>
  <h1 class="display page-title">${plan.label}</h1>
  <div class="page-sub">Every muscle group, 3× a week — auto-progressed from your last sessions.</div>
</div>

<div class="alert alert-neutral mb24" style="margin-bottom:20px">
  <span>📈</span>
  <span class="fs13">Three rotating full-body sessions (A · B · C). Across the week they train
  <strong>all ${total} muscle groups</strong>. Each lift shows your next target — beat it to progress.</span>
</div>

<!-- RINGS -->
<div class="ov-rings">
  ${ring((hit / total) * 100, 'Muscle coverage', `${hit}/${total}`, 'var(--fire)')}
  ${ring(Math.min(swk / 3, 1) * 100, 'Sessions this wk', `${swk}/3`, 'var(--forge-green)')}
  ${ring(((plan.variant + 1) / 3) * 100, 'Rotation', plan.label.replace('Full Body ',''), 'var(--steel)')}
</div>

<!-- SESSION SELECTOR -->
<div style="display:flex;flex-wrap:wrap;gap:6px;margin:18px 0 10px">
  <span class="label" style="align-self:center;margin-right:6px">Session:</span>
  ${OVERLOAD_VARIANTS.map((v, i) => `
    <button class="wtab ${i === plan.variant ? 'active' : ''}" onclick="overloadPick(${i})">${v.key}</button>
  `).join('')}
  <button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="overloadShuffle()">🔀 Shuffle</button>
</div>

<!-- WORKOUT CARD -->
<div class="card wo-card">
  <div class="card-head"><h2>${plan.label}</h2></div>
  ${session.length ? `${sessionStatsHTML(session)}
  ${fitNoteHTML(fit)}
  <button class="btn btn-fire btn-lg w100" onclick='window.overloadStart("${plan.label}", ${exercisesJson})'>Start workout</button>
  ${sessionBriefHTML(session)}
  ${exListHTML(session, (ex) => { const t = targetLine(ex); return { below: t.load, extra: t.tag === 'target' ? t.rationale : '' }; })}` : '<div class="dim tc" style="padding:24px">No exercises for your equipment. Try Full Gym in Settings.</div>'}
</div>

<!-- COVERAGE HEATMAP -->
<div class="sec-head" style="margin-top:28px">Weekly muscle coverage</div>
<div class="mt-grid">${coverageGrid}</div>
`;
}

// ── HANDLERS ──

function rerender() {
  const el = document.getElementById('page-overload');
  if (el) el.innerHTML = renderOverloadMode();
}

window.overloadShuffle = () => { buildPlan(true); rerender(); };

window.overloadPick = (i) => {
  // Jump the rotation pointer to the picked session and rebuild.
  if (!state.overloadState) state.overloadState = { nextVariant: 0 };
  state.overloadState.nextVariant = ((i % 3) + 3) % 3;
  buildPlan(true);
  rerender();
};

window.overloadStart = (label, exercises) => {
  const id = `overload-${getOverloadVariant()}`;
  window.startActiveWorkout(id, label, exercises, 'strength');
  // Advance the rotation so the next visit shows the next session.
  advanceOverloadVariant();
  _plan = null;
};
