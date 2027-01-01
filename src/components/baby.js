// ═══════════════════════════════════════════
//   FITNESS FORGE — Pregnant, or a new baby
//   Said once, and every session follows it: what to
//   leave out, weights that do not go up, food at what
//   someone burns. The rules are in engine/baby.js.
//   Nothing here celebrates or asks why it was ended.
// ═══════════════════════════════════════════

import { state, save, babyNow, setBaby, keepBaby, localDateStr } from '../store.js';
import { EXERCISES, goalsOf } from '../data/exercises.js';
import { SOURCES, WHY, QUIET, CHECK, babyWhy, keyPlus } from '../engine/baby.js';
import { icon, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const again = () => window.refreshCurrentPage?.();
const day = (k) => new Date(`${k}T12:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
const weeks = (n) => `${n} week${n === 1 ? '' : 's'}`;
const mine = () => state.profile?.baby || null;
/** For a row in Settings. */
export const babyWords = () => { const n = babyNow(); return !n ? 'No' : n.pre ? (n.week == null || n.over ? 'Pregnant' : `Pregnant, week ${Math.min(42, n.week)}`) : `${weeks(n.weeks)} after the birth`; };

let B = null;      // the sheet: { kind: 'pre' | 'post', date, bad }
const list = (l) => `<ul class="gc-list">${l.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const field = () => `<label class="pa-f"><span>${B.kind === 'pre' ? 'Due date, if you want to say' : 'Born on'}</span><input class="input" type="date" id="bb-date" value="${B.date}" min="${B.kind === 'pre' ? keyPlus(localDateStr(), -21) : keyPlus(localDateStr(), -400)}" max="${B.kind === 'pre' ? keyPlus(localDateStr(), 290) : localDateStr()}" onchange="babyDate(this.value)"></label><p class="pa-bad" id="bb-bad" role="alert">${B.bad || ''}</p>`;
function whatHTML() {
  const pre = B.kind === 'pre';
  return `<h3 class="brief-h">What changes</h3>${list(pre ? [
    'Jumps, sprints and lifts where you could fall or be knocked are swapped for something else.',
    'After week 12, or from now if you give no date, nothing is done lying flat on your back or on your belly.',
    'Weights stay where they are. Nothing asks you to go heavier.',
    'Food stays at what you burn, with no deficit, no goal weight and no fasts.',
  ] : [
    'Until your check, about six weeks after the birth, nothing is planned and nothing counts as missed. Your plan waits.',
    'After your check, workouts start well under the weights you had.',
    'Running, jumps, sit-ups and heavy bar lifts stay out for three months, and until you say so.',
    'Food stays at what you burn, with no deficit, no goal weight and no fasts.',
  ])}
  <h3 class="brief-h">${pre ? 'Good to know' : 'In the first weeks'}</h3>${list(pre ? [
    'Most people can go on training. About 150 minutes a week where you can still talk is what the NHS and the CDC aim for, with strength on two days.',
    'If you did not run or train hard before, now is not the time to begin with it.',
    'Keep cool, drink, and do not train on an empty stomach.',
    'Talk to your doctor or midwife first if you are expecting more than one, have bleeding, high blood pressure, a low placenta, a short cervix, or a heart, lung or thyroid condition.',
  ] : [
    'After a straightforward birth, walks, gentle stretches and pelvic floor exercises can start as soon as you feel up to them.',
    'After a caesarean it takes longer: at least six weeks, and nothing heavier than your baby until then.',
    'Have your belly and pelvic floor looked at before you run or jump again. Leaking means not yet.',
  ])}
  <p class="bb-stop"><b>Stop, and call your doctor or midwife,</b> if ${pre ? 'you have bleeding, pain in your belly, back or pelvis, chest pain, trouble breathing, dizziness, a headache, a sore or swollen calf, or if your baby moves less.' : 'anything hurts, or pulls on a scar.'}</p>
  <details class="bb-src"><summary><b>Where this comes from</b>${icon('chevron-right')}</summary><ul class="gc-list gc-src">${SOURCES.map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${n} ↗</a></li>`).join('')}</ul><p class="dim fs14">Which exercise falls under which rule is a judgement this app makes from its name. No doctor or midwife has checked it, and what yours says comes first.</p></details>`;
}
function body() {
  const on = mine(), chip = (k, l) => `<button class="seg-btn${B.kind === k ? ' active' : ''}" aria-pressed="${B.kind === k}" onclick="babyKind('${k}')">${l}</button>`;
  return `<div class="snd-chips" role="group" aria-label="Which">${chip('pre', 'I am pregnant')}${chip('post', 'I had a baby')}</div>
  ${B.kind ? `<div class="bb-date">${field()}</div>${whatHTML()}` : '<p class="dim bb-date">Your workouts, weights and food then follow it. It stays on this device, and is in no picture you share.</p>'}
  ${state.p500?.status === 'active' ? '<p class="keep-note">Project 500 builds towards a test. Its own weights and runs are not changed by this, so pause it under Setup.</p>' : ''}
  ${on ? '<button class="set-link pa-del" onclick="babyOff()">Turn this off</button>' : ''}`;
}
function draw() {
  const b = document.querySelector('#baby .modal-body'); if (!b) return; b.innerHTML = body();
  document.querySelector('#baby .btn-fire').disabled = !B.kind;
}
window.babyOpen = (kind = null) => {
  const on = mine(), k = kind === 'pre' || kind === 'post' ? kind : on ? (on.born ? 'post' : 'pre') : null;
  B = { kind: k, date: k === 'post' ? on?.born || localDateStr() : on?.due || '' };
  sheet({ id: 'baby', title: 'Pregnant, or a new baby', body: body(), foot: `<button class="btn btn-fire btn-lg w100" onclick="babySave()"${k ? '' : ' disabled'}>Save</button>`, onClose: () => { B = null; } });
};
window.babyKind = (k) => { if (!B || !['pre', 'post'].includes(k)) return; B = { kind: k, date: k === 'post' ? mine()?.born || localDateStr() : mine()?.due || '' }; cue('select'); draw(); document.querySelector('#baby .seg-btn.active')?.focus({ preventScroll: true }); };
window.babyDate = (v) => { if (B) { B.date = v; B.bad = ''; const e = document.getElementById('bb-bad'); if (e) e.textContent = ''; } };
window.babySave = () => {
  if (!B?.kind) return; const v = document.getElementById('bb-date')?.value || '', today = localDateStr(), on = mine();
  const bad = (t) => { const e = document.getElementById('bb-bad'); if (e) e.textContent = t; document.getElementById('bb-date')?.focus(); cue('error'); };
  if (B.kind === 'pre' && v && (v < keyPlus(today, -21) || v > keyPlus(today, 290))) return bad('Check the date: that is not a likely due date.');
  if (B.kind === 'post' && (!v || v > today || v < keyPlus(today, -400))) return bad('Give the day your baby was born, in the last year.');
  const same = on?.born === v, undo = setBaby(B.kind === 'pre' ? { on: true, due: v || null } : { born: v, ok: same ? on.ok : false });
  window.closeSheet('baby'); cue('select'); again(); toast('Saved. Your workouts follow it from today', { action: { label: 'Undo', fn: () => { undo(); again(); } } });
};
const off = (say) => { const undo = setBaby(null); window.closeSheet('baby'); cue('select'); again(); toast(say, { action: { label: 'Undo', fn: () => { undo(); again(); } } }); };
window.babyOff = () => off('Turned off. Your plan is as it was');
window.babyAll = () => off('Everything is back in your workouts');
// The check after the birth: workouts come back, light.
window.babyOk = () => { const b = mine(); if (!b?.born) return; const undo = setBaby({ born: b.born, ok: true }); cue('select'); again(); toast('Your workouts are back, and light', { action: { label: 'Undo', fn: () => { undo(); again(); } } }); };
window.babyLater = (n = 14) => { const b = mine(); if (!b) return; const undo = setBaby({ ...b, later: keyPlus(localDateStr(), n === 7 ? 7 : 14) }); cue('select'); again(); toast(`Fine. This asks again in ${n === 7 ? 'a week' : 'two weeks'}`, { action: { label: 'Undo', fn: () => { undo(); again(); } } }); };

const card = (title, say, acts) => `<section class="card nudge" id="baby-ask"><div><h2>${title}</h2><p>${say}</p></div><div class="nudge-acts">${acts}</div></section>`;
/** On Today: one question, only when there is one. */
export function babyTodayHTML() {
  const n = babyNow(), b = mine(); if (!n || (b.later && b.later > localDateStr())) return '';
  if (n.pre) return n.over ? card('Your due date was ' + day(b.due), 'If something has changed, say it here and your workouts follow.', '<button class="btn btn-secondary" onclick="babyOpen(\'post\')">My baby is born</button><button class="sec-link" onclick="babyLater(7)">Not yet</button><button class="sec-link" onclick="babyOff()">Turn this off</button>') : '';
  if (n.early) return n.weeks >= CHECK ? card('Have you had your check?', 'After about six weeks a doctor or midwife looks at how you have healed. If they are happy for you to train, your workouts come back, light.', '<button class="btn btn-secondary" onclick="babyOk()">Yes, I can train</button><button class="sec-link" onclick="babyLater()">Not yet</button>') : '';
  return n.done ? card('Three months since the birth', `Running, jumps, sit-ups and heavy bar lifts can come back, if nothing leaks or hurts.${goalsOf(state.profile).includes('lose_fat') ? ' Your food goal goes back to eating a little less than you burn. If you are breastfeeding, ask about that first.' : ''}`, '<button class="btn btn-secondary" onclick="babyAll()">Bring them back</button><button class="sec-link" onclick="babyLater()">Not yet</button>') : '';
}
/** What Today and Workout say while nothing is planned after a birth. */
export const babyRest = () => { const n = babyNow(); return n && !n.pre && n.early ? { title: 'Time to recover', when: n.weeks ? `${weeks(n.weeks)} after the birth` : 'The first week', note: 'Nothing is planned and nothing counts as missed. Short walks, gentle stretches and pelvic floor exercises are plenty, when you feel up to them.' } : null; };

/** On the exercise page: why it is left out, and the way to have it in. */
export function babyExHTML(id) {
  const b = mine(), n = babyNow(); if (!n) return ''; const why = babyWhy(id, n), kept = b.keep.includes(id); if (!why) return '';
  return kept ? `<p class="hu-ex">Kept in, as you asked. <button class="sec-link" onclick="babyFine('${id}')">Leave it out</button></p>` : `<p class="hu-ex">Left out for now, because ${WHY[why]}. <button class="sec-link" onclick="babyFine('${id}')">This one is fine</button></p>`;
}
window.babyFine = (id) => { if (!Object.hasOwn(EXERCISES, id)) return; keepBaby(id); cue('select'); const el = document.getElementById('ex-hurt'); if (el) el.innerHTML = babyExHTML(id); again(); };
/** Above what goes all out: HIIT, and the challenges against the clock. */
export const babyHardHTML = () => { const n = babyNow(); return n ? `<section class="card"><p>${n.pre ? 'This is hard, fast work. If you did it before, keep to a pace where you can still talk. If you did not, now is not the time to begin.' : `Hard, fast work waits until about three months after the birth. ${n.weeks >= QUIET ? 'Begin with the easiest level.' : 'Walks and your workouts are enough for now.'}`}</p></section>` : ''; };
