// ═══════════════════════════════════════════
//   FITNESS FORGE — Health conditions
//   Said once in one sheet, and workouts follow it. What
//   changes, what to do before and when to stop, with the
//   pages it rests on. The rules are in engine/health.js.
//   It is in no picture to share, and never judged.
// ═══════════════════════════════════════════

import { state, healthNow, setHealth, keepHealth, glpProtein } from '../store.js';
import { EXERCISES, hurtOf } from '../data/exercises.js';
import { CONDITIONS, SOURCES, WHY, bonesWhy, before, cleanHealth } from '../engine/health.js';
import { icon, sheet, toast } from './ui.js';
import { dawnWarn } from './dawn.js';
import { cue } from './feedback.js';

const again = () => window.refreshCurrentPage?.();
/** For a row in Settings. */
export const healthWords = () => { const h = healthNow(), l = CONDITIONS.filter((c) => h?.[c.id]); return !l.length ? 'None' : l.length === 1 ? l[0].name : String(l.length); };

const CHANGES = {
  pressure: () => ['Nothing with a weight is asked for under eight reps, and no set to your limit. The weights come down to match.', 'Breathe out as you lift and in as you lower. Holding your breath pushes blood pressure up.', 'One try with all you have raises it the most, so leave out testing a max.', 'If a reading has been 180 or higher, or you have had a heart attack, ask your doctor before hard training.'],
  sugar: (n) => [n === 2 ? 'Each workout starts with a reminder to check your blood sugar. At 100 mg/dL (5.6 mmol/L) or lower, have 15 to 20 g of carbohydrate and wait until it is back above that.' : 'Training can go on as planned. Have water with you, wear shoes that do not rub, and look at your feet afterwards.', ...(n === 2 ? ['Exercise can lower your blood sugar for 24 hours or more, so keep checking it afterwards.', 'No fasts or low days start here until you have agreed it with your doctor.', 'Ask whether to take less insulin or eat something around training.'] : []), 'If you have lost feeling in your feet, or have trouble with your eyes, ask before you do anything that needs balance.'],
  asthma: () => ['Each workout starts with a reminder: reliever with you, and a longer warm-up.', 'If your doctor or your asthma plan says to take it before exercise, do that 10 to 15 minutes before.', 'Stop and take it if symptoms come, and go on only when they are gone. If they come back, that is it for today.', 'Cold, dry or polluted air can set it off. Train inside on those days.'],
  glp: () => ['This is for semaglutide, tirzepatide and others like them, for weight or for diabetes.', 'Some of the weight that comes off is muscle. Lifting two or three days a week, and enough protein, keep more of it.', `Your protein goal is ${glpProtein()} g a day. Have some of it at every meal, and eat it first. Log food has a list of what has the most.`, 'Your calorie goal is a guide for eating enough, and the app does not lower it. If a week stays very low it tells you.', 'Progress looks at whether your lifts hold while the weight comes off.', 'No fasts or low days start here until you have agreed it with whoever prescribes your medicine.', 'On a day you feel sick, Adjust on Today makes a workout shorter, and Another day moves it.'],
  bones: (n) => ['Sit-ups, toe touches and other moves that round your back hard are swapped for something else.', ...(n === 2 ? ['Jumps, running and lifts where you could fall are left out too.', 'Talk to your doctor or physiotherapist before you start. A bone that is still healing comes first.'] : []), 'Strength and being on your feet are good for bones. Build up slowly.', 'Bend from your hips with your back straight, and put a weight down if you feel it in your back.'],
};
let H = null;   // the sheet: { h }
const list = (l) => `<ul class="gc-list">${l.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const block = (c) => { const n = H.h[c.id]; return `<section class="hc-one"><h3 class="brief-h">${c.name}</h3>${c.ask ? `<p class="hc-ask" id="hc-q-${c.id}">${c.ask}</p><div class="snd-chips" role="group" aria-labelledby="hc-q-${c.id}">${c.opts.map((o, i) => `<button class="seg-btn${n === i + 1 ? ' active' : ''}" aria-pressed="${n === i + 1}" onclick="healthHow('${c.id}', ${i + 1})">${o}</button>`).join('')}</div>` : ''}${list(CHANGES[c.id](n))}</section>`; };
function body() {
  const on = CONDITIONS.filter((c) => H.h[c.id]);
  return `<div class="snd-chips" role="group" aria-label="Conditions">${CONDITIONS.map((c) => `<button class="seg-btn${H.h[c.id] ? ' active' : ''}" aria-pressed="${!!H.h[c.id]}" onclick="healthPick('${c.id}')">${c.name}</button>`).join('')}</div>
  ${state.profile?.seated ? '' : '<button class="set-link" onclick="closeSheet(\'health\');seatedOpen()">I train sitting down</button>'}
  ${on.length ? '' : '<p class="dim bb-date">Pick what you live with, and your workouts follow it. It stays on this device and in your own backup, and is in no picture you share.</p>'}
  ${on.map(block).join('')}
  ${on.length && state.p500?.status === 'active' ? '<p class="keep-note">Project 500 builds towards a test with heavy lifts and fast runs. Its weights and runs are not changed by this, so ask your doctor, or pause it under Setup.</p>' : ''}
  ${on.length ? `<p class="bb-stop"><b>Stop if</b> you get chest tightness, feel dizzy or faint, are badly short of breath, or something hurts. <b>Call for an ambulance</b> for chest pain that does not go away.${H.h.glp ? ' <b>Get help the same day</b> for strong pain in your stomach or back that stays, or if you cannot keep fluids down.' : ''}</p>
  <details class="bb-src"><summary><b>Where this comes from</b>${icon('chevron-right')}</summary><ul class="gc-list gc-src">${on.flatMap((c) => SOURCES[c.id]).map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${n} ↗</a></li>`).join('')}</ul><p class="dim fs14">How these pages are turned into workouts is a judgement this app makes. No doctor has checked it, and what yours says comes first.</p></details>` : '<p class="dim fs14">Something else, such as a heart condition? It is not covered here: ask your doctor what is right for you before you train.</p>'}`;
}
const draw = (focus) => { const b = document.querySelector('#health .modal-body'); if (!b) return; const y = b.scrollTop; b.innerHTML = body(); b.scrollTop = y; if (focus) b.querySelector(focus)?.focus({ preventScroll: true }); };
window.healthOpen = () => {
  H = { h: { ...(healthNow() || {}) } };
  sheet({ id: 'health', title: 'Health conditions', body: body(), foot: '<button class="btn btn-fire btn-lg w100" onclick="healthSave()">Save</button>', onClose: () => { H = null; } });
};
window.healthPick = (id) => { const i = CONDITIONS.findIndex((c) => c.id === id); if (!H || i < 0) return; if (H.h[id]) delete H.h[id]; else H.h[id] = 1; if (id === 'sugar' || id === 'glp') delete H.h.fast; cue('select'); draw(`.snd-chips button:nth-child(${i + 1})`); };
window.healthHow = (id, n) => { if (!H?.h[id] || ![1, 2].includes(n)) return; H.h[id] = n; if (id === 'sugar') delete H.h.fast; cue('select'); draw(`[aria-labelledby="hc-q-${id}"] button:nth-child(${n})`); };
window.healthSave = () => {
  if (!H) return; const next = cleanHealth(H.h), was = healthNow(), same = CONDITIONS.every((c) => (next?.[c.id] || 0) === (was?.[c.id] || 0));
  if (same) return window.closeSheet('health');
  const undo = setHealth(next); window.closeSheet('health'); cue('select'); again();
  toast(next ? 'Saved. Your workouts follow it from today' : 'Turned off. Your plan is as it was', { action: { label: 'Undo', fn: () => { undo(); again(); } } });
};

const withFast = (l, hard) => [dawnWarn(hard), ...l].filter(Boolean);
const lines = (l) => l.map(([i, t]) => `<li>${icon(i)}<span>${t}</span></li>`).join('');
/** At the top of a workout, until it has been read. */
export const healthStartHTML = () => { const l = withFast(before(healthNow())); return l.length ? `<div class="card hc-start" id="hc-start"><h2>Before you start</h2><ul>${lines(l)}</ul><button class="btn btn-secondary" onclick="healthRead()">Got it</button></div>` : ''; };
/** Above what goes all out. */
export const healthHardHTML = () => { const l = withFast(before(healthNow(), { hard: true }), true); return l.length ? `<section class="card hc-start"><ul>${lines(l)}</ul></section>` : ''; };
/** Above an activity about to start. */
export const healthOutHTML = (inside = false) => { const l = withFast(before(healthNow(), { out: true })); return l.length ? `<section class="card hc-start"><ul>${lines(inside ? l.map(([i, t]) => [i, t.replace(/ In cold or dry air.*$/, '')]) : l)}</ul></section>` : ''; };
/** After one: what can still happen. */
export const healthAfterHTML = () => (healthNow()?.sugar === 2 ? `<p class="hc-after">${icon('droplet')}<span>Your blood sugar can keep dropping for 24 hours or more. Keep checking it.</span></p>` : '');

/** On the exercise page: why it is left out, and the way to have it in. */
export function healthExHTML(id) {
  const h = healthNow(), why = h?.bones && bonesWhy(id, h.bones); if (!why) return '';
  return h.keep.includes(id) ? `<p class="hu-ex">Kept in, as you asked. <button class="sec-link" onclick="healthFine('${id}')">Leave it out</button></p>` : hurtOf(id) === 'bones' ? `<p class="hu-ex">Left out, because ${WHY[why]}. <button class="sec-link" onclick="healthFine('${id}')">This one is fine</button></p>` : '';
}
window.healthFine = (id) => { if (!Object.hasOwn(EXERCISES, id)) return; keepHealth(id); cue('select'); const el = document.getElementById('ex-hurt'); if (el) el.innerHTML = healthExHTML(id); again(); };
