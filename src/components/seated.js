// ═══════════════════════════════════════════
//   FITNESS FORGE — Training sitting down
//   Said once, and the plan is written for a chair: what
//   is in it, how each is done sitting, and what to watch.
//   The list and the plan are in engine/seated.js.
// ═══════════════════════════════════════════

import { state, save, putSeated, keepSeated } from '../store.js';
import { EXERCISES, goalsOf, hurtOf } from '../data/exercises.js';
import { SOURCES, WHY, seatedWhy, sitSay, kitSays } from '../engine/seated.js';
import { relabel, buildPhaseWorkouts } from '../engine/generator.js';
import { icon, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const mine = () => state.profile?.seated || null, again = () => window.refreshCurrentPage?.();
/** For a row in Settings. */
export const seatedWords = () => { const s = mine(); return !s ? 'No' : s.chair ? 'In a wheelchair' : 'Yes'; };

let C = null;   // the sheet: { who: null | 'chair' | 'sit', move, legs }
const list = (l) => `<ul class="gc-list">${l.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const ask = (k, q) => `<p class="hc-ask" id="st-q-${k}">${q}</p><div class="snd-chips" role="group" aria-labelledby="st-q-${k}">${[[false, 'No'], [true, 'Yes']].map(([v, l]) => `<button class="seg-btn${C[k] === v ? ' active' : ''}" aria-pressed="${C[k] === v}" onclick="seatedAsk('${k}', ${v})">${l}</button>`).join('')}</div>`;
function body() {
  const chair = C.who === 'chair', says = C.who ? kitSays(state.profile?.equipment || 'full_gym') : '', who = (k, l) => `<button class="seg-btn${C.who === k ? ' active' : ''}" aria-pressed="${C.who === k}" onclick="seatedWho('${k}')">${l}</button>`;
  return `<div class="snd-chips" role="group" aria-label="Which">${who('chair', 'I use a wheelchair')}${who('sit', 'I train in a chair')}</div>
  ${!C.who ? '<p class="dim bb-date">Your plan is then written for a chair, and everything else follows it.</p>' : `<div class="st-asks">${ask('move', 'Can you move onto a bench or the seat of a machine?')}${ask('legs', 'Do you want to train your legs as well?')}</div>
  ${says ? `<p class="keep-note">${says}</p>` : ''}
  <h3 class="brief-h">What changes</h3>${list(['Every exercise can be done sitting, and says how where its steps are for standing.', 'There is at least as much pulling as pushing in it, for the muscles that hold your shoulders.', 'Three sets, eight reps or more. On four days or more a pull and a push take turns, so nothing is trained two days running.', 'The pictures show people standing where no seated one exists.'])}
  <h3 class="brief-h">Good to know</h3>${list([...(chair ? ['The NHS and the CDC aim for 150 minutes a week that leave you slightly out of breath, and strength on two days. Wheeling counts: the <b>Activity Tracker</b> can measure it.', 'Start with ten minutes at a time and build up towards twenty.', 'Put the brakes on before you lift, and use a strap if it helps you sit steady.'] : ['Use a solid chair that does not move, without wheels and without arms.', 'Build up slowly, twice a week to begin with.']), 'If your shoulders hurt, say so under <b>Something hurts</b>, and what leans on them is left out.'])}
  ${chair ? `<h3 class="brief-h">After a spinal cord injury</h3>${list(['Talk to your doctor before you start, about bone loss and fractures too.', 'Check your skin before and after. Redness that does not go away is for your doctor.', 'You may not cool down by yourself: drink, and have a cold towel or a spray bottle with you.'])}<p class="bb-stop"><b>At T6 or above, stop right away</b> if you get a headache, sweating, goosebumps, a stuffy nose or feel sick. It can be autonomic dysreflexia: find the cause, and get medical help quickly if it does not pass.</p>` : '<p class="bb-stop"><b>Stop if</b> something hurts or you feel dizzy, and ask a doctor if you are not sure an exercise is right for you.</p>'}
  <details class="bb-src"><summary><b>Where this comes from</b>${icon('chevron-right')}</summary><ul class="gc-list gc-src">${SOURCES.map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${n} ↗</a></li>`).join('')}</ul><p class="dim fs14">Which exercises work from a chair is a list this app keeps by hand. No physiotherapist has checked it, and what yours says comes first.</p></details>`}
  ${mine() ? '<button class="set-link pa-del" onclick="seatedOff()">Turn this off</button>' : ''}`;
}
const draw = (focus) => { const b = document.querySelector('#seated .modal-body'); if (!b) return; const y = b.scrollTop; b.innerHTML = body(); b.scrollTop = y; document.querySelector('#seated .btn-fire').disabled = !C.who; if (focus) b.querySelector(focus)?.focus({ preventScroll: true }); };
window.seatedOpen = () => {
  const s = mine(); C = { who: s ? (s.chair ? 'chair' : 'sit') : null, move: !!s?.move, legs: !!s?.legs };
  sheet({ id: 'seated', title: 'Training sitting down', body: body(), foot: `<button class="btn btn-fire btn-lg w100" onclick="seatedSave()"${C.who ? '' : ' disabled'}>Save, and write my plan</button>`, onClose: () => { C = null; } });
};
window.seatedWho = (k) => { if (!C || !['chair', 'sit'].includes(k)) return; C.who = k; cue('select'); draw('[aria-label="Which"] .active'); };
window.seatedAsk = (k, v) => { if (!C || !['move', 'legs'].includes(k)) return; C[k] = v === true; cue('select'); draw(`[aria-labelledby="st-q-${k}"] .active`); };
// The plan keeps its days and its week; what is in them is written again.
function turn(next, say) {
  const p = state.program, pr = state.profile, was = mine(), before = p && { splitDays: p.splitDays, phaseWorkouts: p.phaseWorkouts };
  putSeated(next);
  if (p?.splitDays?.length) { p.splitDays = relabel(p.splitDays); p.phaseWorkouts = buildPhaseWorkouts(pr.equipment || 'full_gym', pr.level || 'beginner', goalsOf(pr), p.splitDays, pr.minutes, pr.age); }
  save(); window.closeSheet('seated'); cue('select'); again();
  toast(say, { action: { label: 'Undo', fn: () => { if (before) Object.assign(p, before); putSeated(was); again(); } } });
}
window.seatedSave = () => {
  if (!C?.who) return; const s = mine(), n = { on: true, chair: C.who === 'chair', move: C.move, legs: C.legs };
  if (s && ['chair', 'move', 'legs'].every((k) => s[k] === n[k])) return window.closeSheet('seated');
  turn(n, 'Your plan is written for a chair');
};
window.seatedOff = () => turn(null, 'Turned off. Your plan is the usual one again');

/** On the exercise page: how it is done sitting, or why it is left out. */
export function seatedExHTML(id) {
  const s = mine(); if (!s) return ''; const why = seatedWhy(id, s), say = sitSay(id);
  if (!why) return say ? `<p class="hu-ex"><b>Sitting:</b> ${say}</p>` : '';
  return s.keep.includes(id) ? `<p class="hu-ex">Kept in, as you asked. <button class="sec-link" onclick="seatedFine('${id}')">Leave it out</button></p>` : hurtOf(id) === 'seated' ? `<p class="hu-ex">Left out, because ${WHY[why]}. <button class="sec-link" onclick="seatedFine('${id}')">I can do this one</button></p>` : '';
}
window.seatedFine = (id) => { if (!Object.hasOwn(EXERCISES, id)) return; keepSeated(id); cue('select'); const el = document.getElementById('ex-hurt'); if (el) el.innerHTML = seatedExHTML(id); again(); };
