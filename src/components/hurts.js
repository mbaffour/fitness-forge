// ═══════════════════════════════════════════
//   FITNESS FORGE — Something hurts, and the +
//   Say what is sore and every session works around
//   it until it is better (engine/hurts.js). And one
//   button to write anything down.
// ═══════════════════════════════════════════

import { wasAt } from '../engine/zones.js';
import { state, save, setHurt, putHurts, addBodyCheckIn, logWater, localDateStr, toStoredWeight, toDisplayWeight, weightUnitLabel, updateBodyCheckIn } from '../store.js';
import { EXERCISES, hurtOf } from '../data/exercises.js';
import { babyExHTML } from './baby.js';
import { healthExHTML } from './health.js';
import { seatedExHTML } from './seated.js';
import { HURT_AREAS, OUT_AREAS, OUT_SOURCES, hurtLabel, areasOf, loads, isOut, goodSide } from '../engine/hurts.js';
import { icon, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const DAY = 864e5;
const on = () => Object.entries(state.hurts || {});
const low = (id) => hurtLabel(id).toLowerCase();
const list = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || '');
const days = (t) => Math.floor((Date.now() - t) / DAY);
export const hurtWords = () => list(on().map(([k]) => low(k)));

// ── THE SHEET ───────────────────────────────────────────────────────────────
let H = null;      // { ex, start, done }: the exercise it was opened from, what it was before
const row = ([k, h]) => (isOut(k) ? `<div class="hu-row"><div class="hu-top"><b>${hurtLabel(k)} out of action</b><button class="sec-link" onclick="hurtBetter('${k}')">I can use it again</button></div><p>${k === 'arm' ? 'Workouts keep to your legs, on a seat or the floor, and your good arm.' : 'Workouts keep to what you do sitting or lying, and your good leg.'}</p></div>` : `<div class="hu-row"><div class="hu-top"><b>${hurtLabel(k)}</b><button class="sec-link" onclick="hurtBetter('${k}')">It is better</button></div>
  <div class="snd-chips" role="group" aria-label="How much, ${low(k)}">${[[1, 'A bit'], [2, 'A lot']].map(([n, l]) => `<button class="seg-btn${h.level === n ? ' active' : ''}" aria-pressed="${h.level === n}" onclick="hurtSet('${k}', ${n})">${l}</button>`).join('')}</div>
  <p>${h.level === 2 ? 'Everything that leans on it is left out.' : 'Only what asks most of it is left out.'}</p></div>`);
// After an operation, in a cast or a sling.
const outHTML = () => { const open = OUT_AREAS.filter((a) => !state.hurts[a.id]), out = open.length < OUT_AREAS.length;
  return `${open.length ? `<h3 class="brief-h">In a cast or a sling, or not to be used</h3><div class="snd-chips" role="group" aria-label="Out of action">${open.map((a) => `<button class="seg-btn" onclick="hurtSet('${a.id}', 1)">${a.label}</button>`).join('')}</div>` : ''}
  ${out ? `<p class="keep-note">First ask whoever treats it what you may train, and when it may lift again. Go by what they say, not by this list. Training the good side is worth it: in studies with people who had an operation, it helped the resting side keep its strength. Get help if it goes numb, swells, or a cast feels too tight.</p><details class="bb-src"><summary><b>Where this comes from</b>${icon('chevron-right')}</summary><ul class="gc-list gc-src">${OUT_SOURCES.map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${n} ↗</a></li>`).join('')}</ul></details>` : ''}`; };
function body() {
  const first = H.ex ? areasOf(H.ex) : [], open = HURT_AREAS.filter((a) => !state.hurts[a.id]).sort((a, b) => (first.indexOf(a.id) + 1 || 99) - (first.indexOf(b.id) + 1 || 99));
  return `${on().map(row).join('')}
  <h3 class="brief-h">${on().length ? 'Something else' : 'Where?'}</h3>
  <div class="snd-chips" role="group" aria-label="Where it hurts">${open.map((a) => `<button class="seg-btn" onclick="hurtSet('${a.id}', 1)">${a.label}</button>`).join('')}</div>
  ${H.ex ? '' : outHTML()}
  ${H.ex || state.profile?.sex === 'male' ? '' : '<button class="set-link" onclick="closeSheet(\'hurt\');babyOpen()">Pregnant, or a new baby</button>'}
  ${H.ex ? '' : '<button class="set-link" onclick="closeSheet(\'hurt\');healthOpen()">A health condition</button>'}
  <p class="hu-note">Your workouts swap those movements for others until you say it is better. Your plan itself does not change. Runs, stretches and Project 500 stay as they are.</p>
  <p class="hu-note">This goes by what a movement usually loads. It is not medical advice. Have it looked at if it came from a fall or a sudden pop, is swollen, numb or weak, or is no better after two weeks. For pain in the chest, stop and call for help.</p>`;
}
const draw = () => { const b = document.querySelector('#hurt .modal-body'); if (b) b.innerHTML = body(); };
/** `ex`: opened from an exercise being done. `done` runs once it is closed. */
window.hurtOpen = (ex = null, done = null) => {
  H = { ex, done, was: JSON.stringify(state.hurts) };
  sheet({ id: 'hurt', title: 'Something hurts', body: body(), foot: '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'hurt\')">Done</button>',
    onClose: () => { const h = H; H = null;
      if (h.was !== JSON.stringify(state.hurts)) { window.refreshCurrentPage?.(); setTimeout(() => { if (document.activeElement === document.body) document.querySelector('.page.active [data-row="hurts"]')?.focus(); }, 0); }
      setTimeout(() => h.done?.(), 0); } });
};
window.hurtSet = (k, n) => { if (setHurt(k, n) === false) toast('Not saved: storage is full', { type: 'danger' }); cue('select'); draw(); if (!document.getElementById('hurt')) window.refreshCurrentPage?.(); };
// Better: what was left out comes back, and the lifts among it a little lighter,
// if they were out for more than a couple of days.
window.hurtBetter = (k) => {
  const h = state.hurts[k]; if (!h) return;
  const was = state.hurts, eased = { ...state.eased }, next = { ...was }; delete next[k];
  const back = days(h.t) >= 3 ? [...new Set((state.sessions || []).filter((s) => Date.parse(s.date) > Date.now() - 120 * DAY).flatMap((s) => (s.exercises || []).filter((e) => (e.sets || []).some((x) => x.completed && x.weight > 0)).map((e) => e.exId)))].filter((id) => EXERCISES[id] && !h.ok.includes(id) && loads(k, id, h.level)) : [];
  for (const id of back) state.eased[id] = Date.now();
  putHurts(next); cue('select'); draw(); if (!document.getElementById('hurt')) window.refreshCurrentPage?.();
  toast(back.length ? `Good. ${back.length === 1 ? EXERCISES[back[0]].name + ' starts' : `${back.length} lifts start`} 10% lighter` : 'Good. Those movements are back', { action: { label: 'Undo', fn: () => { state.eased = eased; putHurts(was); draw(); window.refreshCurrentPage?.(); } } });
};
window.hurtFine = (id) => { const k = Object.keys(state.hurts).find((a) => state.hurts[a].ok.includes(id)) || hurtOf(id); if (!k) return; setHurt(k, 0, { ok: id }); cue('select'); const el = document.getElementById('ex-hurt'); if (el) el.innerHTML = exHurtHTML(id); window.refreshCurrentPage?.(); };

/** On the exercise page: why it is left out, and the way to have it back. */
export function exHurtHTML(id) {
  if (hurtOf(id) === 'baby' || (!hurtOf(id) && state.profile?.baby?.keep.includes(id))) return babyExHTML(id);
  if (hurtOf(id) === 'bones' || (!hurtOf(id) && state.profile?.health?.keep.includes(id))) return healthExHTML(id);
  if (state.profile?.seated) { const x = hurtOf(id) && hurtOf(id) !== 'seated' ? '' : seatedExHTML(id); if (x) return x; }
  const k = hurtOf(id), kept = on().find(([, h]) => h.ok.includes(id))?.[0];
  const side = goodSide(id, state.hurts); if (side && !k && !kept) return `<p class="hu-ex">With your good ${side} only. Let the other one rest.</p>`;
  if (isOut(k || kept)) return `<p class="hu-ex">${k ? 'Left out' : 'Kept in'} while one ${k || kept} rests. <button class="sec-link" onclick="hurtFine('${id}')">${k ? 'I can do this one' : 'Leave it out'}</button></p>`;
  return k ? `<p class="hu-ex">Left out while your ${low(k)} is sore. <button class="sec-link" onclick="hurtFine('${id}')">This one is fine</button></p>`
    : kept ? `<p class="hu-ex">Kept in, although your ${low(kept)} is sore. <button class="sec-link" onclick="hurtFine('${id}')">Leave it out</button></p>` : '';
}
/** On Today, for as long as something is sore. */
export function hurtTodayHTML() {
  const l = on(); if (!l.length) return '';
  const long = l.some(([, h]) => days(h.t) >= 14), one = l.length === 1;
  const out = l.filter(([k]) => isOut(k)).map(([k]) => k);
  if (out.length) { const both = l.length > out.length ? `, and around your ${list(l.filter(([k]) => !isOut(k)).map(([k]) => low(k)))}` : ''; return `<section class="card hu-card"><div><b>${out.length > 1 ? 'One arm and one leg rest' : `One ${out[0]} rests`}${both}</b><p>Workouts keep to what the rest of you can do.</p></div><div class="hu-acts"><button class="btn btn-secondary btn-sm" onclick="hurtOpen()">Change</button></div></section>`; }
  return `<section class="card hu-card"><div><b>Working around your ${hurtWords()}</b><p>${long ? 'It has been two weeks or more. If it is no better, have someone look at it.' : 'Movements that lean on it are swapped or left out.'}</p></div><div class="hu-acts">${one ? `<button class="btn btn-secondary btn-sm" onclick="hurtBetter('${l[0][0]}')">It is better</button>` : ''}<button class="btn btn-secondary btn-sm" onclick="hurtOpen()">Change</button></div></section>`;
}

// ── THE + ───────────────────────────────────────────────────────────────────
const go = (call, ic, name, note = '') => `<button class="set-go is-two" onclick="closeSheet('add');${call}">${icon(ic)}<span>${name}${note ? `<small>${note}</small>` : ''}</span></button>`;
const latest = () => [...(state.bodyLog || [])].filter((b) => b?.weight > 0).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
window.addOpen = () => {
  const live = document.body.classList.contains('session-on');
  sheet({ id: 'add', title: 'Add', body: `<div class="add-list">
    ${live ? go('openWorkout()', 'dumbbell', 'Back to your workout') : go("navigate('train')", 'dumbbell', 'Start a workout')}
    ${live ? '' : go('pastWorkout()', 'clipboard-list', 'A workout you already did')}
    ${go('rtOpen(true)', 'person-running', 'Start a run, walk or ride')}
    ${go('logActivity()', 'clipboard-list', 'Log an activity', 'A match, a swim, a run you have done')}
    ${go('foodOpen()', 'salad', 'Food')}
    ${go('addWater()', 'droplet', 'A glass of water')}
    ${go('addWeight()', 'scale', 'Your weight')}
    ${go('sleepEdit()', 'moon', 'Sleep')}
    ${state.cycle && !state.profile?.baby ? go('cycleOpen()', 'calendar', 'Period') : ''}
    ${go('hurtOpen()', 'bandage', 'Something hurts')}</div>` });
};
const glasses = () => Number(state.nutritionLog.find((d) => d?.date === localDateStr())?.water) || 0;
window.addWater = () => {
  const n = glasses(); logWater(n + 1); cue('select'); window.refreshCurrentPage?.();
  toast(`${n + 1} ${n ? 'glasses' : 'glass'} of water today`, { action: { label: 'Undo', fn: () => { logWater(Math.max(0, glasses() - 1)); window.refreshCurrentPage?.(); } } });
};
window.addWeight = () => {
  const l = latest();
  sheet({ id: 'add-weight', title: 'Your weight', width: 420, body: `<label class="pa-f is-wide"><span>Today, ${weightUnitLabel()}</span><input class="input" id="aw" type="number" inputmode="decimal" step="any" min="1" value="${l ? +toDisplayWeight(l.weight).toFixed(1) : ''}" onkeydown="if(event.key==='Enter')addWeightSave()"></label><p id="aw-bad" class="fd-bad" role="alert"></p>`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="addWeightSave()">Save</button>' });
  document.getElementById('aw')?.focus();
};
window.addWeightSave = () => {
  const el = document.getElementById('aw'), v = toStoredWeight(parseFloat(el?.value)); if (!el) return;
  if (!(v >= 44 && v <= 1000)) { document.getElementById('aw-bad').textContent = 'Check the number: that is not a likely weight.'; el.focus(); cue('error'); return; }
  const log = JSON.stringify(state.bodyLog), had = state.profile?.weight, same = (state.bodyLog || []).find((b) => b?.weight > 0 && (/^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : localDateStr(wasAt(b.date))) === localDateStr());
  const ok = same ? updateBodyCheckIn(same.id, { ...same, weight: v }) : addBodyCheckIn({ date: new Date().toISOString(), weight: v, bodyFatPct: null, measurements: {}, notes: '' });
  window.closeSheet('add-weight'); window.refreshCurrentPage?.();
  toast(ok === false ? 'Not saved: storage is full' : 'Weight saved', { type: ok === false ? 'danger' : 'green', action: ok === false ? null : { label: 'Undo', fn: () => { state.bodyLog = JSON.parse(log); if (state.profile) state.profile.weight = had; save(); window.refreshCurrentPage?.(); } } });
};
