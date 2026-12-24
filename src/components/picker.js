// ═══════════════════════════════════════════
//   FITNESS FORGE — Picking an exercise
//   One dialog for a workout being logged and for a plan: search, muscles,
//   stretches and cardio, photos, every exercise there is, and one of your own
//   when it is not there. What the kit at hand cannot do comes last.
// ═══════════════════════════════════════════

import { addCustomExercise } from '../store.js';
import { EXERCISES, MUSCLE_GROUPS } from '../data/exercises.js';
import { findExercises, forgetIndex, KINDS } from '../engine/find.js';
import { exFacts } from './session-view.js';
import { exThumbHTML } from './modal.js';
import { icon, sheet } from './ui.js';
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
  const say = !P.ids.length ? '<p class="dim pick-none">Nothing by that name.</p>' : r.guess ? '<p class="dim pick-none">Nothing by that name. The closest ones:</p>' : '';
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

// ── ONE OF YOUR OWN ─────────────────────────────────────────────────────────
window.pickOwn = () => {
  if (!P) return;
  const g = MUSCLE_GROUPS.some((m) => m.id === P.kind) ? P.kind : '';
  document.getElementById('pick-list').innerHTML = `<form class="pick-new" onsubmit="event.preventDefault();pickOwnSave()"><label>Name<input class="input" id="own-name" maxlength="60" value="${attr(P.q)}" placeholder="What do you call it?"></label>
    <label>Main muscle<select class="input" id="own-mus"><option value="">Choose one</option>${MUSCLE_GROUPS.map((m) => `<option value="${m.id}"${m.id === g ? ' selected' : ''}>${m.label}</option>`).join('')}</select></label>
    <label>Done with<select class="input" id="own-kit"><option value="barbell">Barbell</option><option value="dumbbells" selected>Dumbbells</option><option value="kettlebell">Kettlebell</option><option value="cable">Cable</option><option value="machine">Machine</option><option value="">Only my body</option></select></label>
    <button class="btn btn-secondary btn-lg w100">Add it</button></form>`;
  document.getElementById('own-name').focus();
};
window.pickOwnSave = () => {
  const n = document.getElementById('own-name'), m = document.getElementById('own-mus'), kit = document.getElementById('own-kit').value; if (!P) return;
  for (const el of [n, m]) if (!el.value.trim()) { el.focus(); el.classList.add('is-bad'); cue('error'); return; }
  const id = addCustomExercise({ name: n.value.trim(), type: 'compound', diff: 'int', equip: [kit ? (kit === 'dumbbells' ? 'dumbbells' : 'full_gym') : 'bodyweight'], requires: kit ? [kit] : [], groups: [m.value], muscle: MUSCLE_GROUPS.find((x) => x.id === m.value).label });
  forgetIndex(); const p = P; p.pick(id); if (p.one || !P) return;
  P.q = EXERCISES[id].name; document.querySelector('#exercise-picker .lib-search').value = P.q; draw();
};
