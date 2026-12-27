// ═══════════════════════════════════════════
//   FITNESS FORGE — Body Map trainer
//   Tap a muscle on the figure → see its best exercises with progressive-
//   overload targets (starting weights on a cold start), then either start an
//   instant targeted workout or stack several muscles into one session.
// ═══════════════════════════════════════════

import { state, logWorkout, deleteWorkout, ownedToday, formatWeight, save, setMuscleFeel } from '../store.js';
import { EXERCISES, getExercisesForItems, isStrengthExercise, isStretch, rankedForGroup, equipTags, isTimedMove, regionOf, parentOf, subOf, targetsOf } from '../data/exercises.js';
import { renderBodyFigures } from './analytics.js';
import { exFacts, sessionBriefHTML, sessionStatsHTML, fitNoteHTML, fitToday, forLogger, saveSession, exRowsHTML, perHand, muscleTileHTML, recoveryNow, weekNow, needNow, recLegendHTML } from './session-view.js';
import { freshSplit, byFreshness, readyText, lastText } from '../engine/recovery.js';
import { suggestNextSet } from '../engine/overload.js';
import { cue, reducedMotion } from './feedback.js';
import { toast } from './ui.js';
import { exThumbHTML, hasMotion } from './modal.js';

// A selection id is a REGION: one of the 12 groups, or a refinement (lower
// back, obliques, adductors, neck) that the figure draws on its own.
const GROUP = (id) => regionOf(id);
// Multi-muscle selection: tap muscles to add them to the target, then build one
// workout across all of them. Persisted so a reload mid-pick doesn't lose it.
function sel() {
  if (!Array.isArray(state.bodyMapSel)) state.bodyMapSel = [];
  return state.bodyMapSel;
}
const selSet = () => new Set(sel());
let _showAll = false;
let _added = [], _left = new Set();
const clearPicks = () => { _added = []; _left.clear(); };
// 'train' lists strength work with a load for every set; 'stretch' lists the
// stretches for the same muscles and builds a timed hold routine instead.
let _mode = 'train';

// How hard to go, for this session only. (Freestyle's three intensities, from
// before it became part of this page.) A small exercise is never taken to 4–6.
const EFFORTS = [['light', 'Light', '12 to 15 reps'], ['usual', 'Usual', '8 to 15 reps'], ['heavy', 'Heavy', '4 to 6 reps on the big lifts']];
let _effort = 'usual';
function prescribe(ex) {
  const iso = ex.type === 'isolation';
  if (isTimedMove(ex.id, ex)) return { sets: 3, reps: _effort === 'light' ? '20-30s' : _effort === 'heavy' ? '45-60s' : '30-45s' };
  if (_effort === 'light') return { sets: 3, reps: '12-15' };
  if (_effort === 'heavy') return iso ? { sets: 3, reps: '8-10' } : { sets: 4, reps: '4-6' };
  return { sets: iso ? 3 : 4, reps: iso ? '10-15' : '8-12' };
}

// Top N available exercises for a muscle group, compounds first.
function pickForGroup(groupId, n = 8) {
  const level = state.profile?.level || 'intermediate';
  // Query the parent group, then keep what actually trains this region:
  // "Back" no longer lists back extensions now that Lower Back is its own
  // target, and "Lower Back" lists only those.
  const list = getExercisesForItems(parentOf(groupId), ownedToday(), level)
    .filter(isStrengthExercise)
    .filter(ex => targetsOf(ex).has(groupId));
  // Exercises you've actually logged surface first — they carry real history,
  // so their targets are progressed rather than cold-start estimates.
  const logged = new Set();
  for (const sess of state.sessions || [])
    for (const e of sess.exercises || [])
      if ((e.sets || []).some(st => st.completed && !st.warmup)) logged.add(e.exId);
  // Recognizable staples first: curated exercises (hand-authored short ids with
  // form cues) rank above the bulk-imported free-exercise-db / workout-guide
  // entries (fx_/wg_ ids). Then primary-group match, compound, then name.
  // Logged lifts first (they carry real history, so their loads are progressed
  // rather than estimated), then the shared staple ranking every generator uses.
  // rankedForGroup also puts bands after free weights within a tier — sorting
  // on stapleRank alone then the name put Band Chest Press ahead of Barbell
  // Bench Press for someone with a full gym. The sort below is stable.
  const ranked = rankedForGroup(list, groupId)
    .sort((a, b) => (logged.has(a.id) ? 0 : 1) - (logged.has(b.id) ? 0 : 1));
  return n === Infinity ? ranked : ranked.slice(0, n);
}

// Concrete per-set plan for one exercise: every working set gets a stated
// weight and rep count, straight off the progressive-overload engine (which
// falls back to a bodyweight-derived starting weight with no history).
function setPlan(ex) {
  const { sets, reps } = prescribe(ex);
  const scheme = state.settings?.progression || 'double';
  const sug = suggestNextSet(ex.id, reps, state.sessions || [], state.profile || {}, scheme);
  const r = sug.reps != null ? sug.reps : parseInt(reps, 10) || 10;
  return {
    sets, reps, weight: sug.weight,
    isBodyweight: !!sug.isBodyweight,
    perHand: perHand(ex),
    isColdStart: !!sug.isColdStart,
    perSet: Array.from({ length: sets }, () => ({
      w: sug.isBodyweight || sug.weight == null ? null : sug.weight,
      r,
    })),
  };
}

// "135 lb × 8" / "BW × 12" — the headline load for an exercise.
function loadText(plan) {
  if (plan.isBodyweight || plan.weight == null) return `BW × ${plan.perSet[0]?.r ?? plan.reps}`;
  return `${formatWeight(plan.weight)}${plan.perHand ? '/hand' : ''} × ${plan.perSet[0].r}`;
}

// How recovered a muscle is, for its heading: "82% recovered · trained 2 days ago".
function recoveryText(groupId, rec = recoveryNow()) {
  const r = rec.find((x) => x.id === groupId);
  if (!r) return { label: '', tone: 'fresh' };
  const ready = r.readyAt ? ` · ${readyText(r).toLowerCase()}` : '';
  return { label: `${r.pct}% recovered · ${lastText(r).toLowerCase()}${ready}`, tone: r.status };
}

// Shape an exercise for the active-workout logger.
function toSessionExercise(ex) {
  const { sets, reps } = prescribe(ex);
  return { id: ex.id, name: ex.name, sets, reps, muscle: ex.muscle || GROUP(subOf(ex))?.label || '' };
}

// ── STRETCHES ────────────────────────────────────────────────────────────────
// A stretch is held (force: static) or moved through (circles, swings). The
// source's force field decides which, so the logger opens a hold timer for
// one and a rep count for the other.
const isSMR = (ex) => equipTags(ex.id).includes('foam_roller') || /\bsmr\b/i.test(ex.name || '');

function stretchDose(ex) {
  if (isSMR(ex)) return { sets: 1, reps: '45s', label: 'Roll 45s' };
  return ex.timed ? { sets: 2, reps: '30s', label: 'Hold 30s × 2' } : { sets: 1, reps: '10', label: '10 reps' };
}

// Stretches whose PRIMARY target is this muscle, then ones that reach it as a
// secondary if the primary list is thin. Kit you do not own is left out (a
// stability ball); a foam roller is not a tracked item, so foam-roller work is
// kept but labelled and ranked last. Animated ones lead: a moving demo teaches
// a stretch better than a still.
function pickStretches(groupId) {
  const owned = new Set(ownedToday());
  const rank = (ex) =>
    (isSMR(ex) ? 4 : 0) + (hasMotion(ex.id) ? 0 : 1) + (ex.timed ? 0 : 1);
  const all = Object.entries(EXERCISES)
    .map(([id, ex]) => ({ id, ...ex }))
    .filter((ex) => isStretch(ex) && (ex.requires || []).every((r) => owned.has(r)));
  const primary = all.filter((ex) => subOf(ex) === groupId);
  const secondary = primary.length >= 4 ? [] : all.filter((ex) => subOf(ex) !== groupId && targetsOf(ex).has(groupId));
  const byRank = (a, b) => rank(a) - rank(b) || (a.name || '').localeCompare(b.name || '');
  return [...primary.sort(byRank), ...secondary.sort(byRank)];
}

function stretchRowHTML(ex) {
  const dose = stretchDose(ex);
  const tags = [isSMR(ex) ? 'Foam roller' : ex.timed ? 'Static' : 'Dynamic',
                hasMotion(ex.id) ? 'Animated' : ''].filter(Boolean).join(' · ');
  return `
  <div class="bm-ex">
    <div class="bm-ex-top">
      ${exThumbHTML(ex)}
      <div class="bm-ex-main">
        <div class="bm-ex-name">${ex.name}</div>
        <div class="bm-ex-meta">${tags}</div>
      </div>
      <div class="bm-ex-target">${dose.label}</div>
      <button class="bm-demo" onclick="event.stopPropagation();openExDetail('${ex.id}')"
              title="How to do it — demo and step-by-step"
              aria-label="How to do ${ex.name}">▶</button>
    </div>
  </div>`;
}

function stretchSectionHTML(groupId) {
  const g = GROUP(groupId);
  const all = pickStretches(groupId);
  const picks = _showAll ? all : all.slice(0, 5);
  return `
  <div class="bm-sec">
    <div class="bm-sec-head">
      <div>
        <div class="bm-panel-title">${g.label}</div>
        <div class="bm-recov bm-fresh">${all.length} stretch${all.length === 1 ? '' : 'es'}</div>
      </div>
      <button class="btn btn-ghost btn-sm" onclick="bodyMapTap('${groupId}')">Remove</button>
    </div>
    ${all.length
      ? `<div class="bm-ex-list">${picks.map(stretchRowHTML).join('')}</div>`
      : '<div class="dim fs13 tc p-4">No stretches for this muscle with your current kit.</div>'}
  </div>`;
}

// Two or three per muscle — a routine, not an inventory. Holds first: they are
// what most of a cool-down is.
function selectedStretches() {
  const chosen = sel();
  const per = chosen.length <= 2 ? 3 : 2;
  const out = [], seen = new Set();
  for (const id of chosen) {
    let taken = 0;
    for (const ex of pickStretches(id)) {
      if (taken >= per) break;
      if (seen.has(ex.id) || isSMR(ex)) continue;
      seen.add(ex.id);
      const d = stretchDose(ex);
      out.push({ id: ex.id, name: ex.name, sets: d.sets, reps: d.reps, muscle: GROUP(id)?.label || '' });
      taken++;
    }
  }
  return out;
}

// ── TARGET PANEL (one section per selected muscle) ───────────────────────────
function exRowHTML(ex, picked, groupId) {
  const plan = setPlan(ex);
  return `
  <div class="bm-ex">
    <div class="bm-ex-top">
      <button class="bm-ex-open" onclick="openExDetail('${ex.id}')" title="How to do it">
        ${exThumbHTML(ex)}
        <span class="bm-ex-main"><span class="bm-ex-name">${ex.name}</span><span class="bm-ex-meta">${exFacts(ex.id)}</span><span class="bm-ex-meta">${loadText(plan)}${plan.isColdStart && !plan.isBodyweight ? ' to start' : ''}</span></span>
      </button>
      <button class="bm-pick ${picked.has(ex.id) ? 'is-on' : ''}" onclick="bodyMapPick('${ex.id}','${groupId}')" aria-pressed="${picked.has(ex.id)}"
              title="${picked.has(ex.id) ? 'In this session. Tap to leave it out' : 'Add to this session'}" aria-label="${ex.name} in this session">${picked.has(ex.id) ? '✓' : '+'}</button>
    </div>
  </div>`;
}

function groupSectionHTML(groupId, picked, recs, week) {
  const g = GROUP(groupId);
  const all = pickForGroup(groupId, Infinity);
  const picks = _showAll ? all.slice(0, 30) : all.slice(0, 5);
  const rec = recoveryText(groupId, recs);
  if (!all.length) {
    return `
    <div class="bm-sec">
      <div class="bm-sec-head"><span class="bm-panel-title">${g.label}</span></div>
      <div class="dim fs13 tc p-4">No exercises with your current equipment.
        <div class="mt-3"><button class="btn btn-secondary btn-sm" onclick="equipEdit()">Edit equipment</button></div>
      </div>
    </div>`;
  }
  return `
  <div class="bm-sec">
    <div class="bm-sec-head">
      <div>
        <div class="bm-panel-title">${g.label}</div>
        <div class="bm-recov bm-${rec.tone}">${rec.label}</div>
        ${week[groupId] ? `<div class="bm-recov">${week[groupId].done} sets this week, aim for ${week[groupId].lo} to ${week[groupId].hi}</div>` : ''}
      </div>
      <button class="btn btn-ghost btn-sm" onclick="bodyMapTap('${groupId}')">Remove</button>
    </div>
    <div class="bm-feel" role="group" aria-label="How ${g.label} feels">${[['sore', 'Feels sore'], ['fresh', 'Feels fresh']].map(([v, l]) => { const on = recs.find((r) => r.id === groupId)?.said === v; return `<button class="seg-btn${on ? ' active' : ''}" aria-pressed="${on}" onclick="bodyMapFeel('${groupId}','${on ? '' : v}')">${l}</button>`; }).join('')}</div>
    <div class="bm-ex-list">${picks.map((ex) => exRowHTML(ex, picked, groupId)).join('')}</div>
  </div>`;
}

// Nothing chosen: what is fresh, and every muscle to pick from.
function freshHTML(recs) {
  const split = freshSplit(recs, Date.now(), needNow());
  return `
  <div class="card">
    <div class="card-head"><h2>${split ? `Fresh for ${split.id === 'legs' ? 'legs' : `${/^[aeiou]/.test(split.id) ? 'an' : 'a'} ${split.id} session`}` : 'Take it easy'}</h2></div>
    <p class="rec-lead">${split ? `${split.muscles.map((id, i) => { const l = GROUP(id).label; return i ? l.toLowerCase() : l; }).join(', ')}.` : 'Every main muscle is still recovering. Rest, walk or stretch today.'}</p>
    ${split ? `<button class="btn btn-fire btn-lg w100" onclick="bodyMapTarget(['${split.muscles.join("','")}'])">Build this session</button>` : `<button class="btn btn-secondary btn-lg w100" onclick="bodyMapMode('stretch')">Stretch instead</button>`}
    <h3 class="brief-h">Or choose muscles, freshest first</h3>
    <div class="mt-grid">${byFreshness(recs).map((r) => muscleTileHTML(r, r, { tap: 'bodyMapTap', note: r.readyAt ? readyText(r) : lastText(r).replace(/^Trained (.)/, (_, c) => c.toUpperCase()) })).join('')}</div>
    <p class="dim fs13" style="margin-top:12px">An estimate from your logged sets, how hard they were, runs, rides and sports, and the time since.</p>
  </div>`;
}

function panelHTML(recs = recoveryNow()) {
  const chosen = sel();
  if (!chosen.length) {
    return _mode === 'stretch' ? `
    <div class="card tc p-6 bm-empty">
      <div class="fs13" style="margin-bottom:4px">Tap any muscle to stretch it</div>
      <div class="dim fs12">Pick what feels tight — or what you just trained — and get a timed hold routine.</div>
    </div>` : freshHTML(recs);
  }
  if (_mode === 'stretch') {
    const labels = chosen.map(id => GROUP(id)?.label).filter(Boolean).join(' + ');
    const anyMore = chosen.some(id => pickStretches(id).length > 5);
    const routine = selectedStretches();
    return `
  <div class="bm-panel card">
    <div class="bm-panel-head">
      <div>
        <div class="label" style="margin-bottom:4px">Stretching ${chosen.length} muscle${chosen.length === 1 ? '' : 's'}</div>
        <div class="bm-panel-title">${labels}</div>
      </div>
      <button class="btn btn-ghost btn-sm" onclick="bodyMapClearSel()">Clear</button>
    </div>
    ${chosen.map(stretchSectionHTML).join('')}
    ${anyMore ? `<button class="btn btn-ghost btn-sm bm-more" onclick="bodyMapToggleAll()">${_showAll ? 'Show top 5 each ▲' : 'Show all ▼'}</button>` : ''}
    <div class="bm-panel-actions">
      <button class="btn btn-fire" style="flex:1" onclick="bodyMapStartStretch()" ${routine.length ? '' : 'disabled'}>
        🧘 Start stretch routine (${routine.length})</button>
    </div>
    <div class="dim fs11 tc" style="margin-top:8px">Holds open a timer · ▶ on any stretch for its demo and steps</div>
  </div>`;
  }
  const picks = selectedExercises(recs), fit = fitToday(picks), session = fit.list, picked = new Set(picks.map((e) => e.id));
  const week = Object.fromEntries(weekNow().map((w) => [w.id, w]));
  const anyMore = chosen.some(id => pickForGroup(id, Infinity).length > 5);
  const labels = chosen.map((id, i) => { const l = GROUP(id)?.label || ''; return i ? l.toLowerCase() : l; }).join(', ');
  return `
  <div class="bm-panel card">
    <div class="bm-panel-head">
      <h2 class="bm-title">${labels}</h2>
      <button class="btn btn-ghost btn-sm" onclick="bodyMapClearSel()">Clear</button>
    </div>
    <div class="one-of bm-effort" role="group" aria-label="How hard">${EFFORTS.map(([id, l, say]) => `<button class="seg-btn${_effort === id ? ' active' : ''}" aria-pressed="${_effort === id}" aria-label="${l}, ${say}" onclick="bodyMapEffort('${id}')">${l}</button>`).join('')}</div>
    ${session.length ? `
    ${sessionStatsHTML(session)}
    ${fitNoteHTML(fit)}
    <div class="bm-panel-actions">
      <button class="btn btn-fire btn-lg" onclick="bodyMapStartSel()">Start workout</button>
      <button class="btn btn-secondary btn-lg" onclick="bodyMapAddSel()">Save for later</button>
    </div>
    <button class="sec-link bm-did" onclick="bodyMapDid()">I have already done this</button>
    ${sessionBriefHTML(session, { rec: recs })}
    <h3 class="brief-h">Exercises</h3>
    <div class="ex-list">${exRowsHTML(session, (e) => ({ below: loadText(setPlan({ ...EXERCISES[e.id], id: e.id })).replace(/ × .*/, '') }))}</div>` : '<p class="dim">Nothing picked yet. Add exercises below.</p>'}
  </div>
  <div class="bm-panel card">
    <h2 class="bm-title">Change the exercises</h2>
    ${chosen.map((id) => groupSectionHTML(id, picked, recs, week)).join('')}
    ${anyMore ? `<button class="btn btn-ghost btn-sm bm-more" onclick="bodyMapToggleAll()">${_showAll ? 'Show fewer' : 'Show more per muscle'}</button>` : ''}
  </div>`;
}

// ── PAGE ─────────────────────────────────────────────────────────────────────
export function renderBodyMap() {
  const recs = recoveryNow();
  const chosen = sel();
  const chips = chosen.length ? `
    <div class="bm-chips">
      ${chosen.map(id => {
        const g = GROUP(id);
        return `<button class="bm-chip" onclick="bodyMapTap('${id}')" title="Remove ${g?.label}">${g?.label} ✕</button>`;
      }).join('')}
    </div>` : '';

  return `
  <div class="page-header">
    <h1 class="display page-title">Body map</h1>
    <div class="page-sub">${_mode === 'stretch'
      ? 'Tap a muscle to stretch it. Holds get a timer.'
      : 'How recovered each muscle is. Tap the ones you want to train.'}</div>
  </div>
  <div class="seg bm-mode" role="tablist" aria-label="Body map mode">
    <button class="seg-btn ${_mode === 'train' ? 'active' : ''}" role="tab" aria-selected="${_mode === 'train'}" onclick="bodyMapMode('train')">Train</button>
    <button class="seg-btn ${_mode === 'stretch' ? 'active' : ''}" role="tab" aria-selected="${_mode === 'stretch'}" onclick="bodyMapMode('stretch')">Stretch</button>
  </div>
  <div class="card">
    <div class="bm-figure">${renderBodyFigures(recs, { interactive: true, selected: selSet(), recovery: true })}</div>
    ${recLegendHTML()}
    ${chips}
  </div>
  <div id="bm-panel-slot">${panelHTML(recs)}</div>
`;
}

function rerender() {
  const el = document.getElementById('page-bodymap');
  if (el) el.innerHTML = renderBodyMap();
}

// ── HANDLERS ─────────────────────────────────────────────────────────────────
// Tap toggles a muscle in/out of the target set (multi-select).
window.bodyMapTap = (groupId) => {
  cue('select');
  // Pulse the tapped region before the panel below re-renders, so the tap is
  // acknowledged immediately even on a slow list build.
  document.querySelectorAll(`.mm-tap[data-group="${groupId}"]`).forEach((el) => {
    el.classList.add('just-sel');
    setTimeout(() => el.classList.remove('just-sel'), 430);
  });
  const list = sel();
  const i = list.indexOf(groupId);
  if (i >= 0) list.splice(i, 1); else list.push(groupId);
  save();
  rerender();
};

window.bodyMapClearSel = () => { state.bodyMapSel = []; clearPicks(); _effort = 'usual'; save(); rerender(); };

// Exercises the person put in, or took out of, the suggested session.
window.bodyMapPick = (exId, groupId) => {
  if (!EXERCISES[exId]) return;
  cue('select');
  const on = selectedExercises().some((e) => e.id === exId);
  _added = _added.filter((x) => x.id !== exId);
  if (on) _left.add(exId); else { _left.delete(exId); _added.push({ id: exId, group: groupId }); }
  rerender();
};
window.bodyMapToggleAll = () => { _showAll = !_showAll; rerender(); };

// Balanced pick across every selected muscle, capped so one session stays sane:
// with four or more, the first two (the main ones) get two each and the rest one.
// Where there is a choice, a lift that leans on a muscle still recovering waits.
function selectedExercises(recs = recoveryNow()) {
  const chosen = sel();
  if (!chosen.length) return [];
  const tired = new Set(recs.filter((r) => r.status === 'tired' && !chosen.includes(r.id)).map((r) => r.id));
  const n = chosen.length, perFor = (i) => (n === 1 ? 4 : n === 2 ? 3 : n === 3 ? 2 : n < 7 && i < 2 ? 2 : 1);
  const out = [];
  const seen = new Set(_left);
  chosen.forEach((id, i) => {
    const all = pickForGroup(id, Infinity).slice(0, 12);
    const leans = (ex) => [...targetsOf(ex)].some((g) => tired.has(g));
    let taken = 0;                       // count per muscle, not across the whole list
    for (const ex of tired.size ? [...all.filter((ex) => !leans(ex)), ...all.filter(leans)] : all) {
      if (taken >= perFor(i)) break;
      if (seen.has(ex.id)) continue;     // an exercise hitting two selected muscles counts once
      seen.add(ex.id);
      out.push(toSessionExercise(ex));
      taken++;
    }
  });
  for (const { id, group } of _added) if (chosen.includes(group) && !out.some((e) => e.id === id)) out.push(toSessionExercise({ id, ...EXERCISES[id] }));
  return out;
}

const _selName = () => { const l = sel().map((id) => GROUP(id)?.label).filter(Boolean); return l.length === 1 ? `${l[0]} session` : l.map((x, i) => (i ? x.toLowerCase() : x)).join(', '); };
window.bodyMapStartSel = () => {
  const chosen = sel().slice(), label = _selName();
  const exercises = forLogger(fitToday(selectedExercises()).list);
  if (!exercises.length) return;
  state.bodyMapSel = []; clearPicks();
  save();
  window.startActiveWorkout(`bodymap-${chosen.join('-')}`, label, exercises, 'strength');
};

window.bodyMapEffort = (id) => { if (!EFFORTS.some((e) => e[0] === id)) return; _effort = id; cue('select'); rerender(); document.querySelector('.bm-effort .active')?.focus({ preventScroll: true }); };
// Ticked off without its sets: it counts as a workout, not towards any lift.
window.bodyMapDid = () => {
  const date = new Date().toISOString(), was = sel().slice(); if (!selectedExercises().length) return;
  logWorkout({ date, label: _selName(), type: 'strength', phase: state.currentPhase, week: state.currentWeek });
  state.bodyMapSel = []; clearPicks(); save(); rerender();
  toast('Workout added, without its sets', { type: 'green', action: { label: 'Undo', fn: () => { deleteWorkout(date); state.bodyMapSel = was; save(); rerender(); } } });
};
window.bodyMapAddSel = () => {
  const exercises = selectedExercises();
  if (exercises.length) saveSession(_selName(), exercises);
};
window.bodyMapFeel = (id, to) => {
  if (!GROUP(id)) return;
  cue('select');
  setMuscleFeel(id, to || null);
  rerender();
};

window.bodyMapMode = (mode) => {
  if (mode !== 'train' && mode !== 'stretch') return;
  _mode = mode;
  _showAll = false;
  cue('select');
  rerender();
};

window.bodyMapStartStretch = () => {
  const chosen = sel();
  const routine = selectedStretches();
  if (!routine.length) { toast('No stretches available for those muscles.'); return; }
  const label = chosen.length === 1
    ? `${GROUP(chosen[0])?.label} STRETCH`
    : `Stretch · ${chosen.map(id => GROUP(id)?.label).join(' + ')}`;
  state.bodyMapSel = [];
  save();
  window.startActiveWorkout(`stretch-${chosen.join('-')}`, label, routine, 'mobility');
};

// Entry point from anywhere that knows which muscles were just worked — the
// post-workout summary uses it for "stretch what you trained".
window.bodyMapStretchFor = (groups) => {
  const valid = (groups || []).filter((g) => GROUP(g));
  state.bodyMapSel = [...new Set(valid)];
  save();
  _mode = 'stretch';
  _showAll = false;
  window.navigate('bodymap');
};

// Opens on stretches, from the Train page, with whatever was chosen before.
window.bodyMapStretch = () => { _mode = 'stretch'; _showAll = false; window.navigate('bodymap'); };

// Entry point for "train what is lagging" — the push/pull card in Analytics.
window.bodyMapTarget = (groups) => {
  const valid = (groups || []).filter((g) => GROUP(g));
  state.bodyMapSel = [...new Set(valid)]; clearPicks();
  save();
  _mode = 'train';
  _showAll = false;
  // Already here ("Build this session"): show it, rather than navigate to nothing.
  if (!document.getElementById('page-bodymap')?.classList.contains('active')) window.navigate('bodymap');
  else { rerender(); document.getElementById('bm-panel-slot')?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' }); }
};
