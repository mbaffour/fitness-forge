// ════════════════════════════════════════════════
//   Calisthenics — training with your own bodyweight
//   Circuits, moves with a rep target that follows what you have logged, and
//   the steps towards the hard skills.
// ════════════════════════════════════════════════

import { EXERCISES, isTimedMove, exerciseAvailable } from '../data/exercises.js';
import { state, save } from '../store.js';
import { estMinutes } from '../engine/session-fit.js';
import { placeOf, repsAt } from '../engine/ladders.js';
import { kitNow } from './equipment.js';
import { suggestNextSet } from '../engine/overload.js';
import { exRowHTML, sessionFactsHTML, fitToday, fitNoteHTML, forLogger } from './session-view.js';
import { exThumbHTML } from './modal.js';
import { logRowHTML } from './history.js';
import { pageHeader, sheet, icon, toast } from './ui.js';
import { cue } from './feedback.js';

const LEVELS = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']];
const DIFFS = { beginner: ['beg'], intermediate: ['beg', 'int'], advanced: ['beg', 'int', 'adv'] };

const CATEGORIES = [
  ['Push', ['pushup', 'diamond_pu', 'pike_pu', 'hspu', 'dips', 'ring_dip']],
  ['Pull', ['pullup', 'chinup', 'inverted_row', 'muscle_up']],
  ['Legs', ['squat_bw', 'lunge_bw', 'bss', 'stepup', 'hipthrust_bw', 'jump_sq', 'pistol_sq', 'nordic_curl', 'calfr_bw']],
  ['Core', ['plank', 'deadbug', 'crunch', 'russian', 'legraise', 'hollow', 'ab_wheel', 'l_sit', 'dragon_flag']],
  ['Conditioning', ['burpee', 'mtn_climber', 'boxjump']],
];

// Rep or duration target of each, before anything has been logged.
const REPS = {
  pushup: '10–20 reps', diamond_pu: '8–15 reps', pike_pu: '8–12 reps', hspu: '3–8 reps', dips: '8–15 reps', ring_dip: '5–10 reps',
  pullup: '5–12 reps', chinup: '5–12 reps', inverted_row: '10–15 reps', muscle_up: '3–6 reps',
  squat_bw: '15–25 reps', lunge_bw: '12–16 reps', bss: '8–12/side', stepup: '10–15/side', hipthrust_bw: '15–25 reps', jump_sq: '10–15 reps', pistol_sq: '3–8/side', nordic_curl: '3–8 reps', calfr_bw: '15–25/side',
  boxjump: '5–10 reps', plank: '30–60s', deadbug: '8–12/side', crunch: '15–25 reps', russian: '20–30 reps', legraise: '8–15 reps', hollow: '20–40s', ab_wheel: '6–12 reps', l_sit: '10–20s hold', dragon_flag: '4–8 reps',
  burpee: '10–15 reps', mtn_climber: '20–30 reps',
};

const CIRCUITS = {
  beginner:     { label: 'Foundation circuit', rounds: 3, exercises: ['pushup', 'squat_bw', 'inverted_row', 'lunge_bw', 'plank', 'crunch'] },
  intermediate: { label: 'Strength circuit', rounds: 4, exercises: ['pullup', 'dips', 'bss', 'diamond_pu', 'inverted_row', 'hollow', 'mtn_climber'] },
  advanced:     { label: 'Skill and power circuit', rounds: 5, exercises: ['muscle_up', 'ring_dip', 'hspu', 'pistol_sq', 'l_sit', 'dragon_flag', 'nordic_curl'] },
};

// Each step: name, the exercise that logs it, and how many (reps, or seconds
// for a hold) in one set mean you are past it.
const SKILLS = [
  ['hspu', 'Handstand push-up', [['Pike push-up', 'pike_pu', 12], ['Feet-elevated pike push-up', 'wg_feet_elevated_pike_push_up', 10], ['Wall handstand push-up', 'wg_wall_handstand_push_up', 5], ['Handstand push-up', 'hspu', 1]]],
  ['mu', 'Muscle-up', [['Dead hang', 'wg_dead_hang', 30], ['Pull-up', 'pullup', 10], ['High pull-up, bar to chest'], ['Slow lowering over the bar'], ['Muscle-up', 'muscle_up', 1]]],
  ['pistol', 'Pistol squat', [['Bodyweight squat', 'squat_bw', 20], ['One leg, down to a box', 'wg_single_leg_box_squat', 8], ['Assisted pistol squat', 'wg_assisted_pistol_squat', 8], ['Pistol squat', 'pistol_sq', 1]]],
  ['lsit', 'L-sit', [['Seated knee tuck', 'wg_seated_knee_tuck', 15], ['Tuck hold, one leg straight'], ['L-sit', 'l_sit', 10]]],
  ['flag', 'Dragon flag', [['Hollow body hold', 'hollow', 30], ['Tuck flag'], ['Flag with one leg straight'], ['Dragon flag', 'dragon_flag', 1]]],
  ['rings', 'Ring dips', [['Dips on bars', 'dips', 15], ['Holding still at the top of the rings'], ['Slow lowering on the rings'], ['Ring dips', 'ring_dip', 1]]],
];

// Bodyweight progression IS rep progression, so the base range goes through the
// same engine as a loaded lift: once a move is logged its target follows.
function targetOf(id) {
  const base = (placeOf(id) && !EXERCISES[id].requires?.length && repsAt(id)) || REPS[id] || '8–12 reps', sug = suggestNextSet(id, base, state.sessions || [], state.profile || {}), plain = base.replace(/ reps$| hold$/, '');
  if (sug.isColdStart || sug.reps == null) return { n: plain, why: '' };
  const unit = isTimedMove(id) ? 's' : /side/.test(base) ? '/side' : '';
  // At the top of the range the engine takes reps off, because the next step is
  // a harder version. The mark that was reached stays; the note says the rest.
  if (sug.signal === 'HIT_UPPER' && sug.bestReps) return { n: `${sug.bestReps}${unit} ✓`, why: sug.rationale || '' };
  return { n: `${sug.reps}${unit}`, why: sug.rationale || '' };
}

let _level = null;
const level = () => (_level ||= Object.hasOwn(DIFFS, state.profile?.level) ? state.profile.level : 'beginner');
const rounds = (n) => `${n} round${n === 1 ? '' : 's'}`;

// ── CIRCUITS ────────────────────────────────────────────────────────────────
const circuit = (c) => fitToday(c.exercises.filter((id) => EXERCISES[id]).map((id) => ({ id, name: EXERCISES[id].name, sets: String(c.rounds), reps: REPS[id] || '10 reps', muscle: EXERCISES[id].muscle })), { own: true });
function circuitsHTML() {
  const now = LEVELS.findIndex(([k]) => k === level());
  return `<section class="card list-card"><div class="card-head hiit-h"><h2>Circuits</h2></div>${LEVELS.map(([k, l], i) => {
    const c = CIRCUITS[k], open = i <= now, fit = circuit(c);
    return `<div class="saved"><div class="saved-top"><div><div class="ex-row-name">${c.label}</div><div class="ex-row-sub">${fit.list.length} moves, ${rounds(c.rounds)}, about ${estMinutes(fit.list)} min</div></div>${open ? `<button class="btn btn-secondary" onclick="startCaliCircuit('${k}')" aria-label="Start ${c.label.toLowerCase()}">Start</button>` : ''}</div>
      ${open ? `${sessionFactsHTML(fit.list)}${fitNoteHTML(fit)}` : `<p class="cali-shut">Opens when your level is ${l.toLowerCase()}. Change it at the top of the page.</p>`}</div>`; }).join('')}</section>`;
}

// ── SKILLS ──────────────────────────────────────────────────────────────────
const best = (id) => {
  let top = 0;
  for (const s of state.sessions || []) for (const e of s?.exercises || []) if (e?.exId === id) for (const x of e.sets || []) if (x?.completed && !x.warmup) top = Math.max(top, Number(x.timed ? x.seconds : x.reps) || 0);
  return top;
};
const said = (id) => { const v = state.settings?.cali?.[id]; return Number.isInteger(v) && v >= 0 ? v : 0; };      // the step someone put themselves on
// The step after the furthest one the log shows was passed, or the one they
// chose, whichever is further. steps.length: they have it.
function stepOf([id, , steps]) {
  let at = Math.min(said(id), steps.length - 1);
  steps.forEach(([, ex, need], i) => { if (ex && i >= at && best(ex) >= need) at = i + 1; });
  return at;
}
function skillRow(k) {
  const [id, name, steps] = k, at = stepOf(k), have = at >= steps.length, ex = steps.at(-1)[1];
  return `<button class="ex-row" onclick="caliSkill('${id}')">${exThumbHTML({ ...EXERCISES[ex], id: ex })}<span class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${have ? '✓ You have it' : `Step ${at + 1} of ${steps.length}: ${steps[at][0]}`}</span></span>${icon('chevron-right')}</button>`;
}
function skillBody(k) {
  const [id, , steps] = k, at = stepOf(k);
  return `<p class="dim hiit-lead">A step is passed when you log the number beside it in one set. Ones without a number you judge yourself.</p><ol class="cali-steps">${steps.map(([name, ex, need], i) => {
    const done = i < at, on = i === at, unit = need && (isTimedMove(ex) ? `${need}s` : need === 1 ? 'one good rep' : `${need} reps`), had = ex && best(ex);
    return `<li class="${on ? 'is-on' : ''}"><i>${done ? '✓' : i + 1}</i><div class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${[unit ? `Pass: ${unit}` : 'You decide', had ? `best ${had}${isTimedMove(ex) ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</span>
      <span class="cali-acts">${ex ? `<button class="sec-link" onclick="openExDetail('${ex}')">How to</button>` : ''}${i > at ? `<button class="sec-link" onclick="caliStep('${id}', ${i})">I am here</button>` : ''}</span></div></li>`; }).join('')}</ol>${said(id) ? `<button class="sec-link" onclick="caliStep('${id}', 0)">Go by my log only</button>` : ''}`;
}
window.caliSkill = (id) => { const k = SKILLS.find((x) => x[0] === id); if (k) sheet({ id: 'cali-skill', title: k[1], body: skillBody(k) }); };
window.caliStep = (id, i) => {
  const k = SKILLS.find((x) => x[0] === id); if (!k) return; const c = state.settings.cali, old = said(id), set = (v) => { state.settings.cali = { ...(c && typeof c === 'object' && !Array.isArray(c) ? c : {}), [id]: v }; save(); redraw(); const b = document.querySelector('#cali-skill .modal-body'); if (b) b.innerHTML = skillBody(k); };
  set(i); cue('select'); toast(i ? `${k[1]}: step ${i + 1}` : 'Going by your log', { action: { label: 'Undo', fn: () => set(old) } });
};

// ── THE PAGE ────────────────────────────────────────────────────────────────
export function renderCalisthenics() {
  const kit = kitNow(), has = (id) => exerciseAvailable(EXERCISES[id], kit, id); let more = 0;
  const allowed = DIFFS[level()], recent = (state.sessions || []).filter((s) => s?.workoutType === 'calisthenics').slice(0, 5), logs = new Map((state.workoutLog || []).map((l) => [l?.date, l]));
  return `${pageHeader('Calisthenics', { sub: 'Your own bodyweight, almost anywhere' })}
<div class="cali"><div class="snd-chips" role="group" aria-label="Your level">${LEVELS.map(([k, l]) => `<button class="seg-btn${level() === k ? ' active' : ''}" aria-pressed="${level() === k}" onclick="setCaliLevel('${k}')">${l}</button>`).join('')}</div>
${circuitsHTML()}
<div class="cali-cats">${CATEGORIES.map(([name, ids]) => {
    const all = ids.filter((id) => allowed.includes(EXERCISES[id]?.diff)), l = all.filter(has); more += all.length - l.length;
    return l.length ? `<section class="card list-card"><div class="card-head hiit-h"><h2>${name}</h2><span>next set</span></div>${l.map((id) => { const t = targetOf(id); return exRowHTML({ id }, { right: `<b>${t.n}</b>`, extra: t.why }); }).join('')}</section>` : ''; }).join('')}</div>${more ? `<p class="dim cali-more">${more} more with a bar, rings or a bench. <button class="set-link" onclick="equipEdit()">Change your kit</button></p>` : ''}
<section class="card list-card"><div class="card-head hiit-h"><h2>Skills</h2></div>${SKILLS.map(skillRow).join('')}</section>
${recent.length ? `<section class="card list-card"><div class="card-head hiit-h"><h2>Recent</h2></div>${recent.map((s) => logRowHTML(logs.get(s.date) || { date: s.date, label: s.workoutLabel, duration: s.durationMinutes, notes: s.notes }, { s })).join('')}</section>` : ''}</div>`;
}
function redraw() { const el = document.getElementById('page-calisthenics'); if (el?.classList.contains('active')) el.innerHTML = renderCalisthenics(); }

window.setCaliLevel = (l) => { if (!Object.hasOwn(DIFFS, l)) return; _level = l; redraw(); };
window.startCaliCircuit = (k) => {
  const c = Object.hasOwn(CIRCUITS, k) && CIRCUITS[k]; if (!c) return; const list = forLogger(circuit(c).list);
  if (list.length) window.startActiveWorkout(`cali_${k}`, c.label, list, 'calisthenics');
};
