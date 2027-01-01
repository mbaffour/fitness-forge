// ═══════════════════════════════════════════
//   FITNESS FORGE — Full body
//   Three full-body sessions, A, B and C, done in turn, for the kit there is.
//   The page opens on the next one, ready to start. (Overload and Equipment
//   were two pages of this until v3.83; both addresses still open it.)
// ═══════════════════════════════════════════

import { state, save, getOverloadVariant, advanceOverloadVariant } from '../store.js';
import { EXERCISES, MUSCLE_GROUPS, getExercisesForItems, isStrengthExercise, goalsOf } from '../data/exercises.js';
import { OVERLOAD_VARIANTS, buildFullBodyOverload, gentled, isGentle } from '../engine/generator.js';
import { fitWeek, cleanMinutes } from '../engine/session-fit.js';
import { exListHTML, sessionBriefHTML, sessionStatsHTML, fitNoteHTML, fitToday, forLogger, load } from './session-view.js';
import { kitNow, kitBarHTML, andList } from './equipment.js';
import { pageHeader, icon, dayWord } from './ui.js';
import { cue } from './feedback.js';

// A, B or C, as one switch.
const abcHTML = (on, call) => `<div class="one-of" role="group" aria-label="Session">${OVERLOAD_VARIANTS.map((v, i) => `<button class="seg-btn${i === on ? ' active' : ''}" aria-pressed="${i === on}" aria-label="Session ${v.key}" onclick="${call}(${i})">${v.key}</button>`).join('')}</div>`;
const cardHTML = (fit) => `<section class="card wo-card">
  ${sessionStatsHTML(fit.list)}
  ${fitNoteHTML(fit)}
  ${document.body.classList.contains('session-on') ? '<button class="btn btn-fire btn-lg w100" onclick="openWorkout()">Back to your workout</button>' : '<button class="btn btn-fire btn-lg w100" onclick="overloadStart()">Start workout</button>'}
  ${sessionBriefHTML(fit.list)}
  ${exListHTML(fit.list, load())}
  <button class="btn btn-secondary w100 wo-edit" onclick="overloadShuffle()">${icon('shuffle')} Other exercises</button>
</section>`;

// ── THE PAGE ────────────────────────────────────────────────────────────────
// The plan is kept so drawing the page again does not deal new exercises.
let _plan = null;
function buildPlan(force = false) {
  const p = state.profile || {}, equip = kitNow(), level = p.level || 'intermediate', goal = goalsOf(p), phase = state.currentPhase || 1, variant = getOverloadVariant(), min = cleanMinutes(p.minutes);
  const key = `${min}|${isGentle(level, p.age)}|${[...equip].sort()}|${level}|${goal}|${phase}|${variant}`;
  if (!force && _plan?.key === key) return _plan;
  // In less time the three are made shorter together, so that none of them always misses the same.
  const seed = Math.random(), soft = isGentle(level, p.age), make = (v) => { const l = buildFullBodyOverload(equip, level, goal, phase, v, seed).filter(Boolean); return soft ? gentled(l, equip) : l; };
  return (_plan = { key, variant, label: OVERLOAD_VARIANTS[variant].label, exercises: min ? fitWeek([0, 1, 2].map(make), min)[variant] : make(variant) });
}
const lastOf = (v) => Math.max(0, ...(state.sessions || []).filter((s) => s?.workoutId === `overload-${v}` || s?.workoutId === `equipment-${v}`).map((s) => Date.parse(s.date) || 0));
// The turn passes when a session is saved, not when it is opened: `at` is when
// the turn came to the one that is next.
function takeTurn() {
  const o = (state.overloadState ||= { nextVariant: 0 });
  if (!Number.isFinite(o.at)) { o.at = Date.now(); return; }
  const t = lastOf(getOverloadVariant()); if (t <= o.at) return;
  advanceOverloadVariant(); state.overloadState.at = t; save();
}

// The kit on this page is what the session is made for, so today's place has
// nothing left to swap.
const _fit = (plan) => fitToday(plan.exercises, { place: false, have: [...kitNow()] });
// What is next, for the Train page.
export const fullBodyNext = () => { takeTurn(); return OVERLOAD_VARIANTS[getOverloadVariant()].label; };
export function renderOverloadMode() {
  takeTurn();
  const plan = buildPlan(), fit = _fit(plan), last = lastOf(plan.variant), own = kitNow(), level = state.profile?.level || 'intermediate';
  const cannot = MUSCLE_GROUPS.filter((g) => !getExercisesForItems(g.id, own, level).some(isStrengthExercise)).map((g) => g.label.toLowerCase());
  return `${pageHeader(plan.label, { sub: last ? `Last done ${lowerDay(dayWord(last))}` : 'Not done yet' })}
${kitBarHTML()}
${abcHTML(plan.variant, 'overloadPick')}
${fit.list.length ? cardHTML(fit) : '<section class="card empty-next"><p class="fs14">There is no session for this kit yet. Add something to it.</p><button class="btn btn-fire" onclick="equipEdit()">Edit kit</button></section>'}
${cannot.length ? `<p class="dim fs14 eq-cannot">This kit cannot train ${andList(cannot)}.</p>` : ''}
<details class="card how-it"><summary>How it works${icon('chevron-right')}</summary>
  <p>Three sessions, A, B and C, take turns. Together they train every muscle. Do them on any days, best with one between.</p>
  <p>Each exercise shows a weight and reps worked out from the last time you did it. Reach them, and it asks for a little more next time.</p>
  <p>When you save a session, the next letter is up. You can also pick one yourself.</p></details>`;
}
const lowerDay = (w) => (/^(Today|Yesterday)$/.test(w) ? w.toLowerCase() : w);

function rerender() {
  const el = document.getElementById('page-overload');
  if (el) el.innerHTML = renderOverloadMode();
}
window.overloadShuffle = () => { buildPlan(true); cue('select'); rerender(); };
window.overloadPick = (i) => {
  state.overloadState = { ...state.overloadState, nextVariant: ((i % 3) + 3) % 3, at: Date.now() };
  save(); rerender(); document.querySelector('#page-overload .one-of .active')?.focus({ preventScroll: true });
};
window.overloadStart = () => {
  const plan = buildPlan();
  window.startActiveWorkout(`overload-${plan.variant}`, plan.label, forLogger(_fit(plan).list), 'strength');
};
