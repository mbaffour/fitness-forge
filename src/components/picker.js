// ═══════════════════════════════════════════
//   FITNESS FORGE — Picking an exercise
//   One dialog for a workout being logged and for a plan: search, muscles,
//   stretches and cardio, photos, every exercise there is, and one of your own
//   when it is not there. What the kit at hand cannot do comes last.
// ═══════════════════════════════════════════

import { addCustomExercise, updateCustomExercise, deleteCustomExercise } from '../store.js';
import { EXERCISES, MUSCLE_GROUPS, EQUIP_ITEMS, isTimedMove } from '../data/exercises.js';
import { findExercises, forgetIndex, KINDS } from '../engine/find.js';
import { exFacts } from './session-view.js';
import { exThumbHTML } from './modal.js';
import { icon, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const PAGE = 40, attr = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/[<>]/g, '').replace(/"/g, '&quot;');
let P = null;

// opts: { title, kind, owned, like, first, skip, one: true = picking ends it,
//         on: () => Set of ids already in, pick: (id) => …, done: () => label, onClose }
export function openPicker(opts) {
  P = { kind: 'all', q: '', n: PAGE, ...opts };
  sheet({ id: 'exercise-picker', title: attr(P.title), width: 560, cls: 'pl-pick', onClose: () => { const f = P?.onClose; P = null; f?.(); },
    body: `<input type="search" class="lib-search" placeholder="Search ${Object.keys(EXERCISES).length.toLocaleString()} exercises" aria-label="Search exercises" oninput="pickFind(this.value)"><div class="lib-chips lib-scroll" id="pick-kinds" role="group" aria-label="Muscle or kind"></div><div id="pick-list" class="ex-list" aria-live="off"></div>`,
    foot: P.one ? '' : '<button class="btn btn-fire btn-lg w100" id="pick-done" onclick="closeSheet(\'exercise-picker\')">Done</button>' });
  document.querySelector('#exercise-picker .modal-body').addEventListener('scroll', (e) => { const b = e.target; if (b.scrollTop + b.clientHeight > b.scrollHeight - 500) more(); }, { passive: true });
  draw();
  document.querySelector('#pick-kinds .active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
export const closePicker = () => window.closeSheet('exercise-picker');

function rowHTML(id) {
  const e = EXERCISES[id], on = P.on?.().has(id);
  return `<div class="pick-row"><button class="pl-ex-open" onclick="openExDetail('${id}')" aria-label="${attr(e.name)}: how to do it">${exThumbHTML({ ...e, id })}<span class="ex-row-main"><span class="ex-row-name">${e.name}</span><span class="ex-row-sub">${id === P.first && !P.q ? 'Closest match · ' : ''}${exFacts(id) || e.muscle || ''}</span></span></button><button class="pick-add${on ? ' is-on' : ''}" data-id="${id}" aria-pressed="${!!on}" aria-label="${on ? 'Take out' : P.one ? 'Use' : 'Add'} ${attr(e.name)}" onclick="pickOne('${id}')">${on ? '✓' : icon('plus')}</button></div>`;
}
const FAR = '<p class="picker-far">Needs equipment you do not have here</p>';
const rows = (a, b) => P.ids.slice(a, b).map((id, i) => (a + i === P.far ? FAR : '') + rowHTML(id)).join('');
const tail = () => { const left = P.ids.length - P.n; return left > 0 ? `<button class="btn btn-secondary w100" id="pick-more" onclick="pickMore()">Show more, ${left.toLocaleString()} left</button>` : `<div class="pick-own"><span>Not here?</span><button class="sec-link" onclick="pickOwn()">Add your own exercise</button></div>`; };
function draw() {
  if (!P) return;
  const bar = document.getElementById('pick-kinds'), x = bar.scrollLeft, r = findExercises(P);
  P.ids = [...r.here, ...r.away]; P.far = r.away.length ? r.here.length : -1;
  bar.innerHTML = KINDS.map(([id, l]) => `<button class="lib-chip ${P.kind === id ? 'active' : ''}" aria-pressed="${P.kind === id}" onclick="pickKind('${id}')">${l}</button>`).join(''); bar.scrollLeft = x;
  const say = !P.ids.length ? '<p class="dim pick-none">Nothing by that name.</p>' : r.guess ? '<p class="dim pick-none">Nothing by that name. The closest ones:</p>' : r.fixed ? `<p class="dim pick-none">Showing ${r.fixed}</p>` : '';
  document.getElementById('pick-list').innerHTML = say + rows(0, P.n) + tail();
  label();
}
const label = () => { const b = document.getElementById('pick-done'); if (b && P.done) b.textContent = P.done(); };
function more() {
  if (!P || P.n >= P.ids.length) return;
  const at = P.n; P.n += PAGE;
  const l = document.getElementById('pick-list'); l.querySelector('#pick-more')?.remove(); l.insertAdjacentHTML('beforeend', rows(at, P.n) + tail());
}
window.pickMore = more;
window.pickFind = (q) => { if (!P) return; P.q = q || ''; P.n = PAGE; draw(); };
window.pickKind = (k) => { if (!P) return; P.kind = k; P.n = PAGE; cue('select'); const b = document.querySelector('#exercise-picker .modal-body'); draw(); b.scrollTop = 0; document.querySelector('#pick-kinds .active')?.focus({ preventScroll: true }); };
window.pickOne = (id) => {
  if (!P || !Object.hasOwn(EXERCISES, id)) return;
  const p = P; p.pick(id); if (p.one || !P) return;
  const b = document.querySelector(`#pick-list .pick-add[data-id="${id}"]`), on = P.on().has(id); cue('select'); label();
  if (b) { b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); b.innerHTML = on ? '✓' : icon('plus'); b.setAttribute('aria-label', `${on ? 'Take out' : 'Add'} ${EXERCISES[id].name}`); }
};

// The exercise page opened from here ends in the same button.
window.pickState = (id) => (!P || !document.getElementById('exercise-picker') || P.skip?.has(id) ? '' : P.one ? 'Use this one' : P.on?.().has(id) ? 'Take it out' : 'Add it');

// ── ONE OF YOUR OWN ─────────────────────────────────────────────────────────
// opts: { name, group, id: the one to change, done: (id) => … }
let O = null;
export function ownSheet(opts = {}) {
  const x = opts.id ? EXERCISES[opts.id] : null, has = (g) => MUSCLE_GROUPS.some((m) => m.id === g);
  const main = x ? x.groups?.[0] : has(opts.group) ? opts.group : '', kit = x ? x.requires?.find((r) => r !== 'bench') || x.requires?.[0] || '' : 'dumbbells';
  O = { ...opts, also: new Set((x?.groups || []).slice(1)), timed: x ? isTimedMove(opts.id) : false };
  sheet({ id: 'own-ex', title: x ? 'Change your exercise' : 'Your own exercise', onClose: () => { O = null; },
    body: `<form class="pick-new" id="own-form" onsubmit="event.preventDefault();ownSave()"><label>Name<input class="input" id="own-name" maxlength="60" value="${attr(x?.name || opts.name)}" placeholder="What do you call it?"></label>
    <label>Main muscle<select class="input" id="own-mus"><option value="">Choose one</option>${MUSCLE_GROUPS.map((m) => `<option value="${m.id}"${m.id === main ? ' selected' : ''}>${m.label}</option>`).join('')}</select></label>
    <label>Done with<select class="input" id="own-kit"><option value="">Only my body</option>${EQUIP_ITEMS.map((i) => `<option value="${i.id}"${i.id === kit ? ' selected' : ''}>${i.label}</option>`).join('')}</select></label>
    <div><h3 class="brief-h">Counted in</h3><div class="snd-chips" role="group" aria-label="Counted in">${[['', 'Reps'], ['1', 'Seconds']].map(([v, l]) => `<button type="button" class="seg-btn${!!v === O.timed ? ' active' : ''}" aria-pressed="${!!v === O.timed}" onclick="ownTimed(this,${!!v})">${l}</button>`).join('')}</div></div>
    <div><h3 class="brief-h">Also works, if any</h3><div class="snd-chips" role="group" aria-label="Also works">${MUSCLE_GROUPS.map((m) => `<button type="button" class="seg-btn${O.also.has(m.id) ? ' active' : ''}" aria-pressed="${O.also.has(m.id)}" onclick="ownAlso(this,'${m.id}')">${m.label}</button>`).join('')}</div></div>
    <label>How to do it, a step on each line<textarea class="input" id="own-how" rows="3" maxlength="1500" placeholder="Optional">${attr((x?.cues || []).join('\n'))}</textarea></label></form>`,
    foot: `<button class="btn btn-fire btn-lg w100" onclick="ownSave()">${x ? 'Save changes' : 'Add it'}</button>` });
  document.getElementById('own-name').focus();
}
const _press = (b, on) => { b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); };
window.ownTimed = (b, on) => { if (!O) return; O.timed = on; b.parentElement.querySelectorAll('button').forEach((x) => _press(x, x === b)); };
window.ownAlso = (b, g) => { if (!O) return; const on = !O.also.has(g); if (on) O.also.add(g); else O.also.delete(g); _press(b, on); };
window.ownSave = () => {
  if (!O) return;
  const n = document.getElementById('own-name'), m = document.getElementById('own-mus'), kit = document.getElementById('own-kit').value, name = n.value.trim();
  n.classList.remove('is-bad'); m.classList.remove('is-bad');
  for (const el of [n, m]) if (!el.value.trim()) { el.focus(); el.classList.add('is-bad'); cue('error'); return; }
  const o = O, groups = [m.value, ...[...o.also].filter((g) => g !== m.value)];
  const x = { name, groups, muscle: groups.map((g) => MUSCLE_GROUPS.find((q) => q.id === g).label).join(' / '), type: groups.length > 1 ? 'compound' : 'isolation', diff: 'int', requires: kit ? [kit] : [], equip: [kit ? (kit === 'dumbbells' ? 'dumbbells' : 'full_gym') : 'bodyweight'], timed: o.timed,
    cues: document.getElementById('own-how').value.split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 20) };
  const id = o.id ? updateCustomExercise(o.id, x) : addCustomExercise(x); forgetIndex(); window.closeSheet('own-ex'); if (id) o.done?.(id);
};
window.pickOwn = () => {
  if (!P) return;
  ownSheet({ name: P.q, group: P.kind, done: (id) => { const p = P; if (!p) return; p.pick(id); if (p.one || !P) return; P.q = EXERCISES[id].name; document.querySelector('#exercise-picker .lib-search').value = P.q; draw(); } });
};
window.ownEdit = (id) => { if (EXERCISES[id]?.custom) ownSheet({ id, done: () => { window.closeExModal?.(true); window.refreshCurrentPage?.(); window.openExDetail(id, null, 'you'); } }); };
window.ownDelete = (id) => {
  const name = EXERCISES[id]?.name; if (!EXERCISES[id]?.custom) return;
  if (window.inWorkout?.(id)) { toast('It is in the workout you have open'); return; }
  const back = deleteCustomExercise(id); forgetIndex(); window.closeExModal?.(true); window.refreshCurrentPage?.(); if (P) draw();
  toast(`${attr(name)} deleted. What you logged stays.`, { action: { label: 'Undo', fn: () => { back?.(); forgetIndex(); window.refreshCurrentPage?.(); if (P) draw(); } } });
};
