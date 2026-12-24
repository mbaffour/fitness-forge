// ═══════════════════════════════════════════
//   FITNESS FORGE — Equipment-Specific Workouts
//   Pick exactly the gear you have → get a
//   full-body session filtered to it, with
//   auto-progressed targets. Save gym profiles.
// ═══════════════════════════════════════════

import { state, getOwnedItems, saveGymProfile, setActiveGym, deleteGymProfile, renameGymProfile, formatWeight } from '../store.js';
import { EQUIP_ITEMS, LOCATION_PRESETS, MUSCLE_GROUPS, EXERCISES, getExercisesForItems, isStrengthExercise, goalsOf } from '../data/exercises.js';
import { buildFullBodyOverload, OVERLOAD_VARIANTS } from '../engine/generator.js';
import { suggestNextSet } from '../engine/overload.js';
import { muscleFigure } from './analytics.js';
import { exListHTML, sessionBriefHTML, sessionStatsHTML, fitNoteHTML, fitToday, forLogger, perHand } from './session-view.js';
import { sectionHead, icon, sure } from './ui.js';

// Session-local selection (seeded from the active gym profile / onboarding preset).
let _owned = new Set(getOwnedItems());
let _variant = 0;
let _plan = null;

function rebuild() {
  const p = state.profile || {};
  const level = p.level || 'intermediate';
  const goal  = goalsOf(p);
  const phase = state.currentPhase || 1;
  _plan = buildFullBodyOverload(_owned, level, goal, phase, _variant);
}

function targetLine(ex) {
  const sug = suggestNextSet(ex.id, ex.reps, state.sessions || [], state.profile || {});
  const reps = sug.reps != null ? sug.reps : ex.reps;
  const load = sug.isBodyweight ? `${reps} reps`
    : (sug.weight != null ? `${formatWeight(sug.weight)}${perHand(EXERCISES[ex.id]) ? '/hand' : ''} × ${reps}` : `~${reps} reps`);
  const tag = sug.isColdStart ? 'start' : (sug.isBodyweight ? 'bodyweight' : 'target');
  return { load, tag, why: sug.rationale || '' };
}

export function renderEquipment() {
  if (!_plan) rebuild();
  const p = state.profile || {};
  const level = p.level || 'intermediate';

  // coverage across the 12 groups given the owned items
  const cov = {};
  // Count only real strength movements — the public-domain library brought in
  // stretches, mobility drills and cardio machines, and counting those made a
  // thin kit look better covered than it is.
  MUSCLE_GROUPS.forEach(g => {
    cov[g.id] = getExercisesForItems(g.id, _owned, level).filter(isStrengthExercise).length;
  });
  const hit = Object.values(cov).filter(c => c > 0).length;

  const presetChips = LOCATION_PRESETS.map(loc => {
    const on = sameSet(loc.items, _owned);
    return `<button class="eq-chip${on ? ' on' : ''}" onclick="equipPreset('${loc.id}')"><span class="eq-ic">${icon(loc.icon)}</span>${loc.label}</button>`;
  }).join('');

  const itemChips = EQUIP_ITEMS.map(it => {
    const on = _owned.has(it.id);
    return `<button class="eq-chip${on ? ' on' : ''}" onclick="equipToggle('${it.id}')"><span class="eq-ic">${icon(it.icon)}</span>${it.label}</button>`;
  }).join('');

  const coverageGrid = MUSCLE_GROUPS.map((g) => `<div class="mt ${cov[g.id] ? '' : 'is-none'}">${muscleFigure(g.id, cov[g.id] ? 'var(--fire)' : 'var(--body-muscle)')}<span class="mt-name">${g.label}</span><span class="mt-note">${cov[g.id] || 'None'}</span></div>`).join('');

  const fit = fitToday(_plan, { place: false }), session = fit.list;
  const exercisesJson = JSON.stringify(forLogger(session)).replace(/'/g, '&#39;');

  // Saved profiles could be created and switched but never renamed or
  // removed — the handlers existed with no button wired to them.
  const activeGym = state.gymProfiles.find(gp => gp.id === state.activeGymId);
  const profilesRow = state.gymProfiles.length ? `
    <div class="flex f-wrap gap-2 mt-3" style="align-items:center">
      ${state.gymProfiles.map(gp => `
        <button class="eq-chip${gp.id === state.activeGymId ? ' on' : ''}" onclick="equipLoadProfile(${Number(gp.id)})" title="${gp.items.length} items">${gp.name}</button>
      `).join('')}
      ${activeGym ? `
        <button class="btn btn-ghost btn-sm" onclick="equipRenameProfile(${Number(activeGym.id)})" title="Rename ${activeGym.name}">✎ Rename</button>
        <button class="btn btn-danger btn-sm" onclick="equipDeleteProfile(${Number(activeGym.id)})" title="Delete ${activeGym.name}">🗑 Delete</button>` : ''}
    </div>` : '';

  return `
<div class="page-header">
  <div class="label mb-2">Equipment Workout</div>
  <h1 class="display page-title">Train with what you have</h1>
  <div class="page-sub">Pick your gear — every exercise shown is one you can actually do.</div>
</div>

${sectionHead('Quick setups')}
<div class="eq-grid mb-4">${presetChips}</div>

${sectionHead('Your equipment')}
<div class="eq-grid">${itemChips}</div>
<div class="flex f-wrap gap-2 mt-4">
  <button class="btn btn-ghost btn-sm" onclick="equipSaveProfile()">💾 Save as Gym Profile</button>
  ${profilesRow ? '<span class="dim fs11" style="align-self:center">Saved:</span>' : ''}
</div>
${profilesRow}

${sectionHead('Session')}
<div class="flex f-wrap gap-2 mb-4" style="align-items:center">
  <span class="label" style="margin-right:4px">Variant:</span>
  ${OVERLOAD_VARIANTS.map((v, i) => `<button class="seg-btn${i === _variant ? ' active' : ''}" onclick="equipVariant(${i})">${v.key}</button>`).join('')}
  <button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="equipShuffle()">🔀 Shuffle</button>
</div>

<div class="card wo-card">
  <div class="card-head"><h2>Full body ${OVERLOAD_VARIANTS[_variant].key}</h2></div>
  ${session.length ? `${sessionStatsHTML(session)}
  ${fitNoteHTML(fit)}
  <button class="btn btn-fire btn-lg w100" onclick='window.equipStart(${exercisesJson})'>Start workout</button>
  ${sessionBriefHTML(session)}
  ${exListHTML(session, (ex) => { const t = targetLine(ex); return { below: t.load, extra: t.tag === 'target' ? t.why : '' }; })}` : '<div class="dim tc" style="padding:24px">Select some equipment above to build a session.</div>'}
</div>

${sectionHead('Coverage with this equipment')}
<div class="page-sub mb-3" style="margin-top:-8px">${hit}/${MUSCLE_GROUPS.length} muscle groups, with how many exercises each has</div>
<div class="mt-grid">${coverageGrid}</div>
`;
}

// ── helpers ──
function sameSet(arr, set) {
  return arr.length === set.size && arr.every(i => set.has(i));
}
function rerender() {
  const el = document.getElementById('page-equipment');
  if (el) el.innerHTML = renderEquipment();
}

// ── window handlers ──
window.equipToggle = (id) => { _owned.has(id) ? _owned.delete(id) : _owned.add(id); rebuild(); rerender(); };
window.equipPreset = (locId) => {
  const loc = LOCATION_PRESETS.find(l => l.id === locId);
  if (loc) { _owned = new Set(loc.items); rebuild(); rerender(); }
};
window.equipVariant = (i) => { _variant = i; rebuild(); rerender(); };
window.equipShuffle = () => { rebuild(); rerender(); };
window.equipSaveProfile = () => {
  const name = prompt('Name this gym setup (e.g. Home, Commercial Gym, Travel):');
  if (name == null) return;
  saveGymProfile(name.trim() || 'My Gym', [..._owned]);
  rerender();
};
window.equipLoadProfile = (id) => {
  const gp = state.gymProfiles.find(p => p.id === id);
  if (gp) { setActiveGym(id); _owned = new Set(gp.items); rebuild(); rerender(); }
};
window.equipRenameProfile = (id) => {
  const gp = state.gymProfiles.find(p => p.id === id);
  if (!gp) return;
  const name = prompt('Rename this gym setup:', gp.name);
  if (name == null) return;
  renameGymProfile(id, name.trim());
  rerender();
};
window.equipDeleteProfile = async (id) => {
  const gp = state.gymProfiles.find(p => p.id === id);
  if (!gp || !await sure(`Delete the gym profile "${gp.name}"?`)) return;
  deleteGymProfile(id);
  // Fall back to whatever is now active (another profile, or the onboarding kit).
  _owned = new Set(getOwnedItems()); rebuild(); rerender();
};
window.equipStart = (exercises) => {
  window.startActiveWorkout(`equipment-${_variant}`, `Full Body ${OVERLOAD_VARIANTS[_variant].key}`, exercises, 'strength');
};
