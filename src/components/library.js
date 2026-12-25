// ═══════════════════════════════════════════
//   FITNESS FORGE — Exercise Library
//   Searchable, filterable browser over the
//   full exercise database. Cards open the
//   existing detail modal (openExDetail).
// ═══════════════════════════════════════════

import { EXERCISES, MUSCLE_GROUPS, EQUIPMENT_OPTIONS, EQUIP_ITEMS } from '../data/exercises.js';
import { exPreviewHTML } from './modal.js';
import { exFacts } from './session-view.js';
import { MOVEMENT_PATTERNS, movementPattern } from './movement-patterns.js';
import { toast, pageHeader, icon, leave, sure } from './ui.js';
import { addCustomExercise, deleteCustomExercise } from '../store.js';

// Filter state (module-level so it survives re-renders within a visit)
let _q     = '';
let _grp   = 'all';
let _equip = 'all';
let _diff  = 'all';
let _pattern = 'all';
let _collection = 'all';
let _shown = 60;
let _open = false;   // the filter panel
const attr = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const DIFF_OPTIONS = [
  { id: 'all', label: 'All Levels' },
  { id: 'beg', label: 'Beginner' },
  { id: 'int', label: 'Intermediate' },
  { id: 'adv', label: 'Advanced' },
];

function _matches(id, ex) {
  if (_pattern !== 'all' && movementPattern(ex) !== _pattern) return false;
  if (_collection === 'coached' && !ex.coached) return false;
  if (_grp !== 'all' && !(ex.groups || []).includes(_grp)) return false;
  if (_equip !== 'all' && !(ex.equip || []).includes(_equip)) return false;
  if (_diff !== 'all' && ex.diff !== _diff) return false;
  if (_q) {
    const hay = `${ex.name} ${ex.muscle} ${id}`.toLowerCase();
    if (!hay.includes(_q)) return false;
  }
  return true;
}

function _filtered() {
  return Object.entries(EXERCISES).filter(([id, ex]) => _matches(id, ex));
}

function _cardHTML(id, ex) {
  const diffLabel = ex.diff === 'beg' ? 'Beginner' : ex.diff === 'int' ? 'Intermediate' : 'Advanced';
  return `
<div class="lib-card" onclick="openExDetail('${id}')" role="button" tabindex="0"
     onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openExDetail('${id}')}">
  ${exPreviewHTML({ ...ex, id }, { variant: 'thumb' }) || `<div class="ex-gif-wrap ex-gif-thumb lib-noimg">🏋</div>`}
  <div class="lib-card-body">
    <div class="lib-card-name">${ex.name}</div>
    <div class="lib-card-muscle">${exFacts(id) || ex.muscle || ''}</div>
    <div class="lib-card-tags">
      <span class="tag ${ex.type === 'compound' ? 't-fire' : 't-steel'}">${ex.type}</span>
      <span class="tag t-dim">${diffLabel}</span>
      ${ex.custom ? `<span class="tag t-green">Custom</span>` : ''}
      ${ex.coached ? '<span class="tag t-fire">Coached</span>' : ''}
    </div>
  </div>
  ${ex.custom ? `<button class="lib-del-custom" title="Delete custom exercise" onclick="event.stopPropagation();libDeleteCustom('${id}')">🗑</button>` : ''}
</div>`;
}

const _CAP = 60;  // cap rendered cards so the ~900-exercise DB stays fast on mobile

function _resultsHTML() {
  const list = _filtered();
  if (!list.length) {
    return `<div class="card tc p-6"><div style="font-size:2.5rem;margin-bottom:12px">🔍</div>
      <div class="dim fs13" style="margin-bottom:16px">No exercises match.</div>
      ${_active().length || _q ? '<button class="btn btn-secondary" onclick="libClear()">Clear search and filters</button>' : ''}</div>`;
  }
  const shown = list.slice(0, _shown);
  const more  = list.length - shown.length;
  return `
<div class="lib-grid">${shown.map(([id, ex]) => _cardHTML(id, ex)).join('')}</div>
${more > 0 ? `<button class="btn btn-secondary lib-load-more" onclick="libLoadMore()">Show ${Math.min(_CAP, more)} more · ${more} remaining</button>` : ''}`;
}

function _refreshResults() {
  const el = document.getElementById('lib-results');
  if (el) el.innerHTML = _resultsHTML();
  _refreshBar();
}

// What is narrowing the list, as [label, handler to undo it]. Muscle is left
// out: its row is always on screen.
function _active() {
  return [
    _collection === 'coached' && ['Coached', "libSetCollection('all')"],
    _pattern !== 'all' && [MOVEMENT_PATTERNS.find((p) => p.id === _pattern)?.label, "libSetPattern('all')"],
    _equip !== 'all' && [EQUIPMENT_OPTIONS.find((o) => o.id === _equip)?.label, "libSetEquip('all')"],
    _diff !== 'all' && [DIFF_OPTIONS.find((o) => o.id === _diff)?.label, "libSetDiff('all')"],
  ].filter(Boolean);
}
const _filterBtn = () => { const n = _active().length; return `${icon('sliders-horizontal')}<span>Filters</span>${n ? `<b>${n}</b>` : ''}`; };
function _barHTML() {
  const n = _filtered().length;
  return `<span>${n.toLocaleString()} exercise${n === 1 ? '' : 's'}</span>${_active().map(([l, fn]) => `<button class="lib-on" onclick="${fn}" aria-label="Remove filter: ${l}">${l} ✕</button>`).join('')}
  <button class="sec-link" onclick="libOpenCreate()">Create your own</button>`;
}
function _refreshBar() {
  const bar = document.getElementById('lib-bar'); if (bar) bar.innerHTML = _barHTML();
  const b = document.getElementById('lib-filter-btn'); if (b) b.innerHTML = _filterBtn();
  const d = document.getElementById('lib-done'); if (d) d.textContent = `Show ${_filtered().length.toLocaleString()} exercises`;
}
window.libToggleFilters = () => {
  _open = !_open;
  const p = document.getElementById('lib-panel'); if (p) p.hidden = !_open;
  document.getElementById('lib-filter-btn')?.setAttribute('aria-expanded', String(_open));
};
window.libClear = () => {
  _q = ''; _grp = _equip = _diff = _pattern = _collection = 'all'; _shown = _CAP;
  const i = document.querySelector('#page-library .lib-search'); if (i) i.value = '';
  _refreshChips(); _refreshResults();
};

function _refreshChips() {
  document.querySelectorAll('#lib-pattern-seg .seg-btn').forEach(b => { b.classList.toggle('active', b.dataset.pattern === _pattern); b.setAttribute('aria-pressed', String(b.dataset.pattern === _pattern)); });
  document.querySelectorAll('#lib-collection-seg .seg-btn').forEach(b => { b.classList.toggle('active', b.dataset.collection === _collection); b.setAttribute('aria-pressed', String(b.dataset.collection === _collection)); });
  document.querySelectorAll('#lib-grp-chips .lib-chip').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.grp === _grp);
  });
  document.querySelectorAll('#lib-equip-seg .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.equip === _equip); btn.setAttribute('aria-pressed', String(btn.dataset.equip === _equip));
  });
  document.querySelectorAll('#lib-diff-seg .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.diff === _diff); btn.setAttribute('aria-pressed', String(btn.dataset.diff === _diff));
  });
}

window.libSetQ = (v) => { _q = (v || '').trim().toLowerCase(); _shown = _CAP; _refreshResults(); };
window.libSetGrp = (g) => { _grp = g; _shown = _CAP; _refreshChips(); _refreshResults(); };
window.libSetEquip = (e) => { _equip = e; _shown = _CAP; _refreshChips(); _refreshResults(); };
window.libSetDiff = (d) => { _diff = d; _shown = _CAP; _refreshChips(); _refreshResults(); };

window.libSetPattern = p => { _pattern = p; _shown = _CAP; _refreshChips(); _refreshResults(); };
window.libSetCollection = c => { _collection = c; _shown = _CAP; _refreshChips(); _refreshResults(); };
window.libLoadMore = () => { _shown += _CAP; _refreshResults(); };
// ── CREATE / DELETE CUSTOM EXERCISE ──
const _createGroups = new Set();

window.libDeleteCustom = async (id) => {
  if (!await sure('Delete this custom exercise?')) return;
  if (window.inWorkout?.(id)) { toast('It is in the workout you have open'); return; }
  deleteCustomExercise(id);
  _refreshResults();
};

window.libToggleCreateGrp = (gid) => {
  _createGroups.has(gid) ? _createGroups.delete(gid) : _createGroups.add(gid);
  document.querySelector(`#create-grps .lib-chip[data-grp="${gid}"]`)?.classList.toggle('active');
};

window.libSaveCreate = () => {
  const name = document.getElementById('create-name')?.value.trim();
  if (!name) { document.getElementById('create-name')?.focus(); return; }
  const type  = document.getElementById('create-type')?.value || 'compound';
  const diff  = document.getElementById('create-diff')?.value || 'int';
  // The select names the one piece of kit the movement needs. It used to offer
  // the onboarding presets (Full Gym, Dumbbells Only…) and save `requires: []`
  // whatever was chosen — and an empty `requires` is how the engine spots a
  // bodyweight movement, so every custom exercise was logged with no weight.
  const item  = document.getElementById('create-equip')?.value || 'bodyweight';
  const requires = EQUIP_ITEMS.some(i => i.id === item) ? [item] : [];
  const equip = !requires.length ? 'bodyweight' : item === 'dumbbells' ? 'dumbbells' : 'full_gym';
  const groups = [..._createGroups];
  const muscle = groups.map(g => MUSCLE_GROUPS.find(m => m.id === g)?.label).filter(Boolean).join(' / ') || 'General';
  const id = addCustomExercise({ name, type, diff, equip: [equip], requires, groups, muscle });
  _createGroups.clear();
  window.libCloseCreate();
  // surface the new exercise: clear filters and search for it
  _q = name.toLowerCase(); _grp = 'all'; _equip = 'all'; _diff = 'all'; _pattern = 'all'; _collection = 'all'; _shown = _CAP;
  const page = document.getElementById('page-library');
  if (page) page.innerHTML = renderLibrary();
};

window.libCloseCreate = () => {
  leave(document.getElementById('create-ex-modal'));
  document.body.style.overflow = '';
};

window.libOpenCreate = () => {
  document.getElementById('create-ex-modal')?.remove();
  _createGroups.clear();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'create-ex-modal';
  overlay.innerHTML = `
<div class="modal" style="max-width:440px" onclick="event.stopPropagation()">
  <div class="modal-head">
    <div><div class="label" style="margin-bottom:4px">Your library</div><div class="display" style="font-size:1.3rem">Create exercise</div></div>
    <button class="modal-close" onclick="libCloseCreate()" aria-label="Close">✕</button>
  </div>
  <div class="modal-body">
    <label class="label">Name</label>
    <input id="create-name" class="lib-search" style="margin:6px 0 14px" placeholder="e.g. Landmine Press" autofocus>
    <div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px">
      <div>
        <label class="label">Type</label>
        <select id="create-type" class="form-input" style="width:100%;margin-top:6px">
          <option value="compound">Compound</option>
          <option value="isolation">Isolation</option>
        </select>
      </div>
      <div>
        <label class="label">Level</label>
        <select id="create-diff" class="form-input" style="width:100%;margin-top:6px">
          <option value="beg">Beginner</option>
          <option value="int" selected>Intermediate</option>
          <option value="adv">Advanced</option>
        </select>
      </div>
    </div>
    <label class="label">Equipment</label>
    <select id="create-equip" class="form-input" style="width:100%;margin:6px 0 14px">
      <option value="bodyweight">None — bodyweight</option>
      ${EQUIP_ITEMS.map(o => `<option value="${o.id}"${o.id === 'barbell' ? ' selected' : ''}>${o.label}</option>`).join('')}
    </select>
    <label class="label">Muscle groups</label>
    <div id="create-grps" class="lib-chips" style="margin-top:6px">
      ${MUSCLE_GROUPS.map(g => `<button class="lib-chip" data-grp="${g.id}" style="--chip:${g.color}" onclick="libToggleCreateGrp('${g.id}')">${g.label}</button>`).join('')}
    </div>
    <button class="btn btn-fire btn-lg w100" style="margin-top:18px" onclick="libSaveCreate()">Save Exercise</button>
  </div>
</div>`;
  overlay.addEventListener('click', () => window.libCloseCreate());
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
  document.getElementById('create-name')?.focus();
};

export function renderLibrary() {
  const row = (label, id, body) => `<div class="lib-frow"><div class="label">${label}</div><div id="${id}" class="seg">${body}</div></div>`;
  const b = (attrName, val, cur, fn, label) => `<button class="seg-btn ${cur === val ? 'active' : ''}" data-${attrName}="${val}" onclick="${fn}('${val}')" aria-pressed="${cur === val}">${label}</button>`;
  return `
${pageHeader('Exercise Library')}

<div class="lib-top">
  <input type="search" class="lib-search" placeholder="Search exercises" value="${attr(_q)}" oninput="libSetQ(this.value)" aria-label="Search exercises">
  <button class="btn btn-secondary lib-filter-btn" id="lib-filter-btn" onclick="libToggleFilters()" aria-expanded="${_open}" aria-controls="lib-panel">${_filterBtn()}</button>
</div>

<div class="lib-panel card" id="lib-panel" ${_open ? '' : 'hidden'}>
  ${row('Movement', 'lib-pattern-seg', b('pattern', 'all', _pattern, 'libSetPattern', 'Any') + MOVEMENT_PATTERNS.map((p) => b('pattern', p.id, _pattern, 'libSetPattern', p.label)).join(''))}
  ${row('Equipment', 'lib-equip-seg', b('equip', 'all', _equip, 'libSetEquip', 'Any') + EQUIPMENT_OPTIONS.map((o) => b('equip', o.id, _equip, 'libSetEquip', o.label)).join(''))}
  ${row('Level', 'lib-diff-seg', DIFF_OPTIONS.map((o) => b('diff', o.id, _diff, 'libSetDiff', o.id === 'all' ? 'Any' : o.label)).join(''))}
  ${row('Collection', 'lib-collection-seg', b('collection', 'all', _collection, 'libSetCollection', 'All exercises') + b('collection', 'coached', _collection, 'libSetCollection', `Coached · ${Object.values(EXERCISES).filter((e) => e.coached).length}`))}
  <button class="btn btn-secondary w100" id="lib-done" onclick="libToggleFilters()">Show ${_filtered().length.toLocaleString()} exercises</button>
</div>

<div id="lib-grp-chips" class="lib-chips lib-scroll" role="group" aria-label="Muscle">
  <button class="lib-chip ${_grp === 'all' ? 'active' : ''}" data-grp="all" onclick="libSetGrp('all')">All muscles</button>
  ${MUSCLE_GROUPS.map((g) => `<button class="lib-chip ${_grp === g.id ? 'active' : ''}" data-grp="${g.id}" onclick="libSetGrp('${g.id}')">${g.label}</button>`).join('')}
</div>
<div class="lib-bar" id="lib-bar" aria-live="polite">${_barHTML()}</div>

<div id="lib-results">${_resultsHTML()}</div>

<div class="dim fs11 tc" style="margin-top:28px;padding-top:14px;border-top:1px solid var(--border)">
  New coaching notes and pattern diagrams: Fitness Forge. Movement diagrams are schematic labels; use the written technique steps.<br>Imported exercise data &amp; images: <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener" style="color:var(--text-2)">free-exercise-db</a> (public domain). Tutorials link to YouTube.
</div>
`;
}
