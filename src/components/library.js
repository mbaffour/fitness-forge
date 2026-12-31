// ═══════════════════════════════════════════
//   FITNESS FORGE — Exercise Library
//   Every exercise there is: the same search as the picker, what was done
//   lately first, and one row each. A row opens the exercise page.
// ═══════════════════════════════════════════

import { EXERCISES, EQUIP_ITEMS, ownPrefOf } from '../data/exercises.js';
import { findExercises, KINDS } from '../engine/find.js';
import { state } from '../store.js';
import { exThumbHTML } from './modal.js';
import { exFacts, setsShort } from './session-view.js';
import { MOVEMENT_PATTERNS, movementPattern } from './movement-patterns.js';
import { kitNow, gymName } from './equipment.js';
import { ownSheet } from './picker.js';
import { pageHeader, icon, sheet } from './ui.js';
import { cue } from './feedback.js';

const PAGE = 40, LATELY = 4, attr = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const NONE = { kit: 'all', move: 'all', level: 'all', mine: 'all' };
// Kept while the app is open, so coming back is to the same list.
let F = { q: '', kind: 'all', n: PAGE, ...NONE };

const LEVEL = [['all', 'Any'], ['beg', 'Beginner'], ['int', 'Intermediate'], ['adv', 'Advanced']];
const MINE = [['all', 'All'], ['done', 'Done before'], ['new', 'Never done'], ['own', 'Made by you'], ['never', 'Never suggested']];
const kits = () => [['all', 'Any'], ['here', `What I have${gymName() ? `, ${gymName()}` : ''}`], ['none', 'No equipment'], ...EQUIP_ITEMS.map((i) => [i.id, i.label])];
const MOVES = () => [['all', 'Any'], ...MOVEMENT_PATTERNS.map((p) => [p.id, p.label])];
const GROUPS = () => [['kit', 'Equipment', kits()], ['move', 'Movement', MOVES()], ['level', 'Level', LEVEL], ['mine', 'Yours', MINE]];

// What was done with each, newest first: { id: { date, sets } }.
let _last = new Map();
function readLast() {
  _last = new Map();
  for (const s of state.sessions || []) if (!s.game) for (const e of s.exercises || []) if (!_last.has(e.exId) && e.sets?.some((x) => x?.completed && !x.warmup)) _last.set(e.exId, { date: s.date, sets: e.sets });
}

function list() {
  const r = findExercises({ q: F.q, kind: F.kind, owned: F.kit === 'here' ? [...kitNow()] : null });
  const ok = (id) => { const x = EXERCISES[id], req = x.requires || [];
    return (F.kit === 'all' || F.kit === 'here' || (F.kit === 'none' ? !req.length && /No equipment/.test(exFacts(id)) : req.includes(F.kit)))
      && (F.move === 'all' || movementPattern(x) === F.move) && (F.level === 'all' || x.diff === F.level)
      && (F.mine === 'all' || (F.mine === 'done' ? _last.has(id) : F.mine === 'new' ? !_last.has(id) : F.mine === 'own' ? !!x.custom : ownPrefOf(id) === 'never')); };
  return { ids: r.here.filter(ok), guess: r.guess, fixed: r.fixed };
}
let L = { ids: [] };

function rowHTML(id) {
  const x = EXERCISES[id], l = _last.get(id);
  return `<button class="ex-row" onclick="openExDetail('${id}')">${exThumbHTML({ ...x, id })}<span class="ex-row-main"><span class="ex-row-name">${x.name}</span><span class="ex-row-sub">${exFacts(id) || x.muscle || ''}</span>${l ? `<span class="ex-row-sub lib-last">Last ${setsShort(id, l.sets)}</span>` : ''}</span></button>`;
}
const chosen = () => GROUPS().filter(([k]) => F[k] !== 'all').map(([k, , l]) => [k, l.find(([v]) => v === F[k])?.[1] || '']);
const count = () => `${L.ids.length.toLocaleString()} exercise${L.ids.length === 1 ? '' : 's'}`;
const tail = () => { const left = L.ids.length - F.n; return left > 0 ? `<button class="btn btn-secondary w100" id="lib-more" onclick="libMore()">Show more, ${left.toLocaleString()} left</button>` : ''; };

function resultsHTML() {
  L = list();
  const on = chosen(), bare = !F.q && F.kind === 'all' && !on.length, lately = bare ? [..._last.keys()].filter((id) => EXERCISES[id]).slice(0, LATELY) : [];
  const bar = `<div class="lib-bar"><span aria-live="polite">${L.guess ? 'Nothing by that name. The closest ones:' : L.fixed ? `${count()} for ${L.fixed}` : count()}</span>${on.map(([k, l]) => `<button class="lib-on" onclick="libSet('${k}','all')" aria-label="Remove filter: ${attr(l)}">${l} ✕</button>`).join('')}<button class="sec-link" onclick="libOwn()">Add your own</button></div>`;
  if (!L.ids.length) return `${bar}<div class="card lib-none"><p>No exercise fits that.</p><button class="btn btn-secondary" onclick="libClear()">Clear search and filters</button></div>`;
  return `${lately.length ? `<h2 class="sec-head">Done lately</h2><div class="card lib-list">${lately.map(rowHTML).join('')}</div>` : ''}
  ${bar}<div class="card lib-list" id="lib-list">${L.ids.slice(0, F.n).map(rowHTML).join('')}</div><div id="lib-tail">${tail()}</div>`;
}
const btnHTML = () => { const n = chosen().length; return `${icon('sliders-horizontal')}<span>Filters</span>${n ? `<b>${n}</b>` : ''}`; };
function draw() {
  const el = document.getElementById('lib-results'); if (!el) return;
  el.innerHTML = resultsHTML();
  document.getElementById('lib-filter-btn').innerHTML = btnHTML();
  document.querySelectorAll('#lib-kinds .lib-chip').forEach((b) => { const on = b.dataset.k === F.kind; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
  const s = document.querySelector('#lib-filters .modal-body'), d = document.getElementById('lib-show');
  if (s) { const y = s.scrollTop; s.innerHTML = filtersHTML(); s.scrollTop = y; } if (d) d.textContent = L.ids.length ? `Show ${L.ids.length.toLocaleString()}` : 'Nothing fits';
}

window.libFind = (v) => { F.q = v || ''; F.n = PAGE; draw(); };
window.libStretches = () => window.libKind('stretch');
window.libKind = (k) => { F.kind = k; F.n = PAGE; cue('select'); draw(); };
window.libSet = (k, v) => { if (!Object.hasOwn(NONE, k)) return; const a = document.activeElement?.dataset?.f; F[k] = v; F.n = PAGE; cue('select'); draw(); if (a) document.querySelector(`#lib-filters [data-f="${a}"]`)?.focus({ preventScroll: true }); };
window.libClear = () => { F = { q: '', kind: 'all', n: PAGE, ...NONE }; const i = document.querySelector('#page-library .lib-search'); if (i) i.value = ''; draw(); };
window.libMore = () => {
  const at = F.n, el = document.getElementById('lib-list'); if (!el || at >= L.ids.length) return;
  F.n += PAGE; el.insertAdjacentHTML('beforeend', L.ids.slice(at, F.n).map(rowHTML).join('')); document.getElementById('lib-tail').innerHTML = tail();
};
// More rows as the end comes near.
addEventListener('scroll', () => { if (document.getElementById('page-library')?.classList.contains('active') && innerHeight + scrollY > document.documentElement.scrollHeight - 900) window.libMore(); }, { passive: true });

const filtersHTML = () => GROUPS().map(([k, h, l]) => `<h3 class="brief-h">${h}</h3><div class="snd-chips" role="group" aria-label="${h}">${l.map(([v, t]) => `<button class="seg-btn${F[k] === v ? ' active' : ''}" data-f="${k}-${v}" aria-pressed="${F[k] === v}" onclick="libSet('${k}','${v}')">${t}</button>`).join('')}</div>`).join('');
window.libFilters = () => { sheet({ id: 'lib-filters', title: 'Filters', body: filtersHTML(), foot: `<div class="ex-foot2"><button class="btn btn-secondary btn-lg" onclick="libClear()">Clear</button><button class="btn btn-fire btn-lg" id="lib-show" onclick="closeSheet('lib-filters')">Show ${L.ids.length.toLocaleString()}</button></div>` }); };
window.libOwn = () => ownSheet({ name: L.guess || !L.ids.length ? F.q : '', group: F.kind, done: (id) => { F = { q: EXERCISES[id].name, kind: 'all', n: PAGE, ...NONE }; window.refreshCurrentPage?.(); window.openExDetail(id); } });

export function renderLibrary() {
  readLast();
  requestAnimationFrame(() => { const a = document.querySelector('#lib-kinds .active'), k = a?.parentElement; if (k) k.scrollLeft = a.offsetLeft - k.offsetLeft - (k.clientWidth - a.offsetWidth) / 2; });   // sideways only: the page keeps its place
  return `
${pageHeader('Exercise Library')}
<div class="lib-top">
  <input type="search" class="lib-search" placeholder="Search ${Object.keys(EXERCISES).length.toLocaleString()} exercises" value="${attr(F.q)}" oninput="libFind(this.value)" aria-label="Search exercises">
  <button class="btn btn-secondary lib-filter-btn" id="lib-filter-btn" onclick="libFilters()" aria-haspopup="dialog">${btnHTML()}</button>
</div>
<div id="lib-kinds" class="lib-chips lib-scroll" role="group" aria-label="Muscle or kind">${KINDS.map(([id, l]) => `<button class="lib-chip${F.kind === id ? ' active' : ''}" data-k="${id}" aria-pressed="${F.kind === id}" onclick="libKind('${id}')">${l}</button>`).join('')}</div>
<div id="lib-results">${resultsHTML()}</div>
<p class="dim lib-credit">Exercise data and photos: <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener">free-exercise-db</a> (public domain). Every demo names its source.</p>`;
}
