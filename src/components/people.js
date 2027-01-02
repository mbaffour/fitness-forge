// ═══════════════════════════════════════════
//   FITNESS FORGE — People you train
//   For a trainer, or whoever writes a friend's plan. There is no server: the
//   plan goes out as a link, and the sets come back as one. What comes back is
//   kept here under that person and never counts as this person's training.
//
//   state.people  [{ id, name, note, plan: a plan's id | null,
//                    log: [{ at, name, min, note?, feel?: 1 | -1, ex: [{ id, name?, sets: [as in mate.js] }] }] }]
//                 20 people, the 40 newest workouts of each; written only through putPeople()
//   An exercise they made themselves keeps its name on the entry, and is never
//   added to the exercises here.
// ═══════════════════════════════════════════

import { state, putPeople, cleanText, displayName, everySession, localDateStr } from '../store.js';
import { EXERCISES } from '../data/exercises.js';
import { liftLog, beside } from '../engine/lifts.js';
import { sheet, toast, icon, otherYear } from './ui.js';
import { cue } from './feedback.js';
import { attr, setsText } from './session-view.js';
import { exThumbHTML } from './modal.js';
import { betterText } from './active-workout.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const all = () => state.people || [], of = (id) => all().find((p) => p.id === id) || null;
const key = (s) => String(s || '').trim().toLowerCase();
const redraw = () => { if (document.getElementById('page-myplans')?.classList.contains('active')) window.refreshCurrentPage?.(); };
const day = (t, o = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(t).toLocaleDateString('en-US', { ...o, ...(otherYear(new Date(t)) ? { year: 'numeric' } : {}) });
function ago(t) { const n = Math.round((new Date(`${localDateStr()}T12:00`) - new Date(`${localDateStr(new Date(t).toISOString())}T12:00`)) / 864e5); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? `${n} days ago` : n < 60 ? `${Math.round(n / 7)} weeks ago` : `on ${day(t, { month: 'short', day: 'numeric' })}`; }

// Their sets in the shape the rest of the app reads, and back.
export const asSets = (l) => l.map((s) => (s.s ? { weight: s.w || 0, reps: null, seconds: s.s, timed: true, completed: true } : { weight: s.w || 0, reps: s.r, ...(s.b ? { band: s.b } : s.h != null ? { help: s.h } : {}), completed: true }));
const packed = (l) => (l || []).filter((x) => x?.completed && !x.warmup).map((x) => (x.timed || (x.seconds > 0 && !x.reps) ? { s: x.seconds, ...(x.weight > 0 ? { w: x.weight } : {}) } : x.band ? { b: x.band, r: x.reps } : x.help != null ? { h: x.help, r: x.reps } : { w: x.weight > 0 ? x.weight : 0, r: x.reps })).filter((x) => x.s > 0 || x.r > 0).slice(0, 20);
const asSession = (w) => ({ id: w.at, date: new Date(w.at).toISOString(), exercises: w.ex.map((e) => ({ exId: e.id, sets: asSets(e.sets) })) });
const nameOf = (e) => EXERCISES[e.id]?.name || attr(e.name) || 'An exercise';

// ── SENDING YOUR OWN SETS ───────────────────────────────────────────────────
/** One workout of this person's, as a link for whoever writes their plan. */
window.setsSend = (t, note = null) => {
  const s = everySession().find((x) => Date.parse(x.date) === t); if (!s) return;
  const exercises = (s.exercises || []).map((e) => ({ id: e.exId, sets: packed(e.sets) })).filter((e) => e.sets.length); if (!exercises.length) return toast('There are no sets in it to send.');
  // What they wrote to themselves goes along only when they say so.
  if (s.notes && note == null) return sheet({ id: 'sets-send', title: 'Send your note too?', body: `<p class="wk-note">${attr(s.notes)}</p>`, foot: `<div class="ph-foot"><button class="btn btn-secondary btn-lg" onclick="setsSend(${t}, false)">Only the sets</button><button class="btn btn-fire btn-lg" onclick="setsSend(${t}, true)">With the note</button></div>` });
  window.closeSheet('sets-send');
  window.doneSend({ kind: 'done', mine: true, name: s.workoutLabel || 'Workout', by: state.profile?.name ? displayName() : '', at: Date.parse(s.date), min: s.durationMinutes || 0, note: note ? s.notes : '', feel: s.feel?.load || 0, exercises });
};
/** At the end of a workout from a plan somebody sent. */
export function sentPlanHTML(session) {
  const id = /^program-(my_\d+)-/.exec(session.workoutId || '')?.[1], p = id && (state.myPlans || []).find((x) => x.id === id);
  return p?.src ? `<div class="pal-sum"><div><b>${p.name}</b><span>You were sent this plan. Send back what you did, and how it felt.</span></div><button class="btn btn-secondary" onclick="setsSend(${Date.parse(session.date) || 0})">Send my sets</button></div>` : '';
}

// ── ON MY PLANS ─────────────────────────────────────────────────────────────
export function peopleHTML() {
  const l = [...all()].sort((a, b) => (b.log[0]?.at || 0) - (a.log[0]?.at || 0) || a.name.localeCompare(b.name));
  if (!l.length) return '<p class="dim fs14 ppl-none">Do you write plans for other people? <button class="set-link" onclick="personNew()">Keep them here</button></p>';
  return `<section class="card list-card" id="people"><div class="card-head"><h2>People you train</h2><button class="sec-link" onclick="personNew()">Add</button></div>
  ${l.map((p) => `<button class="log-row" onclick="personOpen('${p.id}')"><span class="ex-row-main"><span class="ex-row-name">${attr(p.name)}</span><span class="ex-row-sub">${p.log.length ? `${p.log[0].name}, ${ago(p.log[0].at)}` : 'Nothing from them yet'}</span></span>${icon('chevron-right')}</button>`).join('')}</section>`;
}
window.personNew = () => {
  if (all().length >= 20) return toast('There is room for 20 people.', { type: 'danger' });
  sheet({ id: 'person-new', title: 'Someone you train', body: '<form onsubmit="event.preventDefault();personAdd()"><label class="pa-f"><span>Name</span><input class="input" id="pn-name" maxlength="24" autocomplete="off" enterkeyhint="done"></label></form><p class="dim fs14" style="margin-top:12px">You send them a plan as a link. They send back what they did, and it is kept here, apart from your own workouts. Nothing goes through a server.</p>', foot: '<button class="btn btn-fire btn-lg w100" onclick="personAdd()">Add</button>' });
  document.getElementById('pn-name')?.focus();
};
window.personAdd = () => {
  const el = document.getElementById('pn-name'), name = cleanText(el?.value, 24).trim(); if (!name) { el?.focus(); return toast('A name is needed', { type: 'danger' }); }
  const had = all().find((p) => key(p.name) === key(name));
  if (!had && !putPeople([...all(), { name, log: [] }])) return toast('Not saved: storage is full', { type: 'danger' });
  window.closeSheet('person-new'); cue('select'); redraw(); window.personOpen((had || all().at(-1)).id);
};

// ── ONE PERSON ──────────────────────────────────────────────────────────────
let _id = null;
const first = (p) => attr(p.name);
function bodyHTML(p) {
  const plans = state.myPlans || [], plan = plans.find((x) => x.id === p.plan), sess = p.log.map(asSession);
  const lifts = [...liftLog(sess)].filter(([, l]) => l.length > 1).sort((a, b) => b[1].length - a[1].length || b[1][0].t - a[1][0].t).slice(0, 8), named = (id) => nameOf(p.log.flatMap((w) => w.ex).find((e) => e.id === id) || { id });
  return `<h3 class="brief-h">Their plan</h3>${plans.length ? `<select class="input" aria-label="The plan ${first(p)} follows" onchange="personPlan(this.value)"><option value="">None yet</option>${plans.map((x) => `<option value="${x.id}"${x === plan ? ' selected' : ''}>${attr(x.name)}</option>`).join('')}</select>` : '<p class="dim fs14">Build one on this page first, and choose it here.</p>'}
  ${plan ? `<div class="ppl-acts"><button class="btn btn-secondary" onclick="closeSheet('person');planEdit('${plan.id}')">Edit it</button><button class="btn btn-fire" onclick="planSend('${plan.id}')">Send the link</button></div><p class="dim fs13">Changed it? Send it again. It can take the place of the one they have, and they stay in the same week.</p>` : ''}
  <h3 class="brief-h"><label for="pn-note">To remember</label></h3><textarea class="ex-note" id="pn-note" rows="2" maxlength="600" placeholder="Goals, what to watch for, when you meet" onchange="personNote(this.value)">${attr(p.note)}</textarea>
  <h3 class="brief-h">What they did</h3>
  ${p.log.length ? `<div class="ppl-log">${p.log.map((w, i) => { const up = betterText(beside(sess[i], sess)); return `<button class="log-row" onclick="personDid(${w.at})"><span class="ex-row-main"><span class="ex-row-name">${attr(w.name)}</span><span class="ex-row-sub">${plural(w.ex.reduce((a, e) => a + e.sets.length, 0), 'set')}${w.min ? `, ${w.min} min` : ''}${w.feel === -1 ? ', too much' : w.feel === 1 ? ', could do more' : ''}</span>${up ? `<span class="ex-row-sub"><i class="ex-up" aria-hidden="true">↑</i>${up.replace('last time', 'the time before')}</span>` : ''}</span><span class="ex-row-n">${day(w.at)}</span></button>`; }).join('')}</div>${p.log.length >= 40 ? '<p class="dim fs13">The 40 newest are kept.</p>' : ''}`
    : `<p class="fs14">Nothing yet. After a workout, ${first(p)} taps <b>Send my sets</b>. It is also on any workout in their Log. Open the link here, or copy it and paste it in.</p>`}
  <button class="btn btn-secondary w100 ppl-paste" onclick="linkPaste()">Paste a link from them</button>
  ${lifts.length ? `<h3 class="brief-h">First and latest</h3><div class="ppl-lifts">${lifts.map(([id, l]) => `<div><b>${named(id)}</b><span>${setsText(id, l.at(-1).sets)}</span><span>${setsText(id, l[0].sets)}</span></div>`).join('')}</div>` : ''}
  <button class="quiet-danger" onclick="personDrop()">Remove ${first(p)}</button>`;
}
window.personOpen = (id) => { const p = of(id); if (!p) return; _id = id; sheet({ id: 'person', title: p.name, width: 560, body: bodyHTML(p), onClose: () => { redraw(); } }); };
const draw = () => { const p = of(_id), el = document.querySelector('#person .modal-body'); if (p && el) { const y = el.scrollTop; el.innerHTML = bodyHTML(p); el.scrollTop = y; } };
const change = (patch) => { const ok = putPeople(all().map((p) => (p.id === _id ? { ...p, ...patch } : p))); if (!ok) toast('Not saved: storage is full', { type: 'danger' }); return ok; };
window.personPlan = (id) => { if (change({ plan: id || null })) { draw(); document.querySelector('#person select')?.focus(); } };
window.personNote = (v) => { change({ note: v }); };
window.personDrop = () => {
  const undo = putPeople(all().filter((p) => p.id !== _id)); if (!undo) return;
  window.closeSheet('person'); redraw(); toast('Removed, with what they sent', { action: { label: 'Undo', fn: () => { undo(); redraw(); } } });
};
// One of their workouts, set by set.
window.personDid = (at) => {
  const p = of(_id), w = p?.log.find((x) => x.at === at); if (!w) return;
  const sess = p.log.map(asSession), up = new Set(beside(sess[p.log.indexOf(w)], sess).filter((x) => x.how === 'more').map((x) => x.id));
  sheet({ id: 'person-did', title: w.name, width: 560, body: `<p class="wk-when">${attr(p.name)}, ${day(w.at, { weekday: 'long', month: 'long', day: 'numeric' })}<span>${w.min ? `${w.min} min` : ''}</span></p>
    ${w.feel ? `<p class="fs14">${w.feel === 1 ? 'They could do more.' : 'It was too much.'}</p>` : ''}${w.note ? `<p class="wk-note">${attr(w.note)}</p>` : ''}
    <div class="wk-list">${w.ex.map((e) => `<div class="wk-ex"><span class="pl-ex-open">${exThumbHTML({ ...(EXERCISES[e.id] || {}), id: e.id })}<span class="ex-row-main"><span class="ex-row-name">${up.has(e.id) ? '<i class="ex-up" aria-hidden="true">↑</i><span class="sr-only">Better: </span>' : ''}${nameOf(e)}</span><span class="wk-sets">${setsText(e.id, asSets(e.sets), 30)}</span></span></span></div>`).join('')}</div>
    <button class="quiet-danger" onclick="personUndo(${at})">Delete this workout</button>` });
};
window.personUndo = (at) => {
  const p = of(_id); if (!p) return; const undo = putPeople(all().map((x) => (x === p ? { ...x, log: x.log.filter((w) => w.at !== at) } : x))); if (!undo) return;
  window.closeSheet('person-did'); draw(); toast('Workout deleted', { action: { label: 'Undo', fn: () => { undo(); draw(); redraw(); } } });
};

// ── SETS THAT COME IN ───────────────────────────────────────────────────────
// x is a link of the kind 'done' with `mine`, its exercises checked (my-plans.js).
let _x = null;
export const isKept = (x) => all().find((p) => p.log.some((w) => Math.abs(w.at - x.at) < 6e4 && w.name === x.name && w.ex.length === x.exercises.length && (!x.by || key(p.name) === key(x.by)))) || null;
const exOf = (x, e) => (Object.hasOwn(EXERCISES, e.id) && !x.custom[e.id] ? { id: e.id, sets: e.sets } : (() => { const name = cleanText(x.custom[e.id]?.name, 80), same = Object.entries(state.customExercises || {}).find(([, c]) => key(c.name) === key(name)); return { id: same ? same[0] : e.id, name, sets: e.sets }; })());
export function theirsHTML(x) {
  _x = x; const names = all().map((p) => p.name), d = day(x.at, { weekday: 'long', month: 'long', day: 'numeric' }), by = attr(x.by);
  return { body: `<p class="dim">${by ? `What ${by} did on ${d}` : `What someone did on ${d}`}${x.min ? `, in ${x.min} minutes` : ''}. It is kept under their name and is not added to your own workouts.</p>
    <label class="pa-f"><span>Keep it under</span><input class="input" id="th-name" maxlength="24" autocomplete="off" value="${by}" placeholder="Their name"></label>
    ${names.length ? `<div class="snd-chips" role="group" aria-label="People you train">${names.map((n) => `<button class="seg-btn" onclick="document.getElementById('th-name').value=this.textContent">${attr(n)}</button>`).join('')}</div>` : ''}
    ${x.feel ? `<p class="fs14">${x.feel === 1 ? 'They could do more.' : 'It was too much.'}</p>` : ''}${x.note ? `<p class="wk-note">${attr(x.note)}</p>` : ''}
    <div class="ex-list">${x.exercises.map((e) => exOf(x, e)).map((e) => `<div class="ex-row">${exThumbHTML({ ...(EXERCISES[e.id] || {}), id: e.id })}<span class="ex-row-main"><span class="ex-row-name">${nameOf(e)}</span><span class="ex-row-sub">${setsText(e.id, asSets(e.sets), 20)}</span></span></div>`).join('')}</div>`,
  foot: '<button class="btn btn-fire btn-lg w100" onclick="theirsKeep()">Keep it</button>' };
}
window.theirsKeep = () => {
  const x = _x, el = document.getElementById('th-name'), name = cleanText(el?.value, 24).trim(); if (!x) return; if (!name) { el?.focus(); return toast('Whose is it?', { type: 'danger' }); }
  const had = all().find((p) => key(p.name) === key(name)), w = { at: x.at, name: x.name, min: x.min, note: x.note, feel: x.feel, ex: x.exercises.map((e) => exOf(x, e)) };
  if (!had && all().length >= 20) return toast('There is room for 20 people.', { type: 'danger' });
  if (had?.log.some((y) => y.at === w.at)) { window.closeSheet('shared'); return window.personOpen(had.id); }
  // A workout older than the forty here would be gone at once.
  if (had && had.log.length >= 40 && had.log.at(-1).at > w.at) return toast('Not kept: there are 40 newer ones.');
  const undo = putPeople(had ? all().map((p) => (p === had ? { ...p, log: [w, ...p.log] } : p)) : [...all(), { name, log: [w] }]);
  if (!undo) return toast('Not saved: storage is full', { type: 'danger' });
  _x = null; window.closeSheet('shared'); cue('setDone'); window.navigate('myplans'); redraw();
  const p = all().find((y) => key(y.name) === key(name)); window.personOpen(p.id);
  toast(`Kept under ${p.name}`, { action: { label: 'Undo', fn: () => { undo(); if (of(_id)) draw(); else window.closeSheet('person'); redraw(); } } });
};
