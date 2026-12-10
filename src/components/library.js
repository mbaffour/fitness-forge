// ═══════════════════════════════════════════
//   FITNESS FORGE — Exercise Library
//   Searchable, filterable browser over the
//   full exercise database. Cards open the
//   existing detail modal (openExDetail).
// ═══════════════════════════════════════════

import { EXERCISES, MUSCLE_GROUPS, LOCATION_PRESETS, EQUIP_ITEMS, equipTags, exerciseAvailable } from '../data/exercises.js';
import { exPreviewHTML } from './modal.js';
import { MOVEMENT_PATTERNS, movementPattern } from './movement-patterns.js';
import { pageHeader } from './ui.js';
import { addCustomExercise, deleteCustomExercise, getOwnedItems } from '../store.js';

// Filter state (module-level so it survives re-renders within a visit)
let _q     = '';
let _grp   = 'all';
let _equip = 'all';
let _diff  = 'all';
let _pattern = 'all';
let _availableOnly = false;
let _view = 'demos';
let _filtersOpen=false;
let _collection = 'all';
let _shown = 60;
const attr = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const equipmentLabel = new Map(EQUIP_ITEMS.map(item => [item.id, item.label]));
const presetItems = new Map(LOCATION_PRESETS.map(preset => ['preset:'+preset.id,new Set(preset.items)]));
const NAME_ALIASES = {
  bench_bb:['flat bench chest press','bb bench'], bench_db:['flat dumbbell chest press','db bench'],
  squat_bb:['back squat','bb squat'], deadlift:['conventional deadlift','bb deadlift'],
  rdl_bb:['barbell romanian deadlift','barbell rdl','rdl'], rdl_db:['dumbbell romanian deadlift','db rdl'], pullup:['pull up','pullup','pullups'], chinup:['chin up','chinup','chinups'],
  pushup:['push up','pushup','pushups','press up'], lat_pull:['lat pulldown','pull down'],
  legpress:['leg press machine'], bss:['rfess','rear foot elevated split squat'],
  ohp_bb:['military press','overhead shoulder press','strict press'],
};
function normalizeSearch(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,' ').trim().replace(/\bdbs?\b/g,'dumbbell')
    .replace(/\bbbs?\b/g,'barbell').replace(/\bkbs?\b/g,'kettlebell')
    .replace(/\b(hamstring|quad|glute|dumbbell|kettlebell|calf|band)s\b/g,'$1');
}
const searchIndex = new WeakMap();
function getSearchIndex(id,ex) {
  let ix=searchIndex.get(ex);
  if (ix) return ix;
  const groups=(ex.groups || []).map(g=>MUSCLE_GROUPS.find(m=>m.id===g)?.label || g);
  const aliases=Array.isArray(ex.aliases) ? ex.aliases : [];
  const fields=[ex.name,...aliases,...(Object.hasOwn(NAME_ALIASES,id) ? NAME_ALIASES[id] : [])].map(normalizeSearch).filter(Boolean);
  const equipment=ex.requires?.length ? ex.requires.map(k=>equipmentLabel.get(k)||k) : ['bodyweight no equipment'];
  ix={fields, hay:normalizeSearch([...fields,ex.muscle,id,...groups,...equipment,...equipTags(id)].join(' '))};
  searchIndex.set(ex,ix);
  return ix;
}

function catalogScore(id,ex,q) {
  if (!q) return 0;
  const {fields,hay}=getSearchIndex(id,ex);
  if (!q.split(' ').every(token=>hay.includes(token))) return -1;
  if (fields[0]===q) return 5;
  if (fields.includes(q)) return 4;
  if (fields.some(field=>field.startsWith(q))) return 3;
  if (fields.some(field=>field.includes(q))) return 2;
  return 1;
}


const DIFF_OPTIONS = [
  { id: 'all', label: 'All Levels' },
  { id: 'beg', label: 'Beginner' },
  { id: 'int', label: 'Intermediate' },
  { id: 'adv', label: 'Advanced' },
];

function _matches(id, ex, owned) {
  if (_pattern !== 'all' && movementPattern(ex) !== _pattern) return false;
  if (_collection === 'coached' && !ex.coached) return false;
  if (_grp !== 'all' && !(ex.groups || []).includes(_grp)) return false;
  if (_diff !== 'all' && ex.diff !== _diff) return false;
  if (_availableOnly && !exerciseAvailable(ex,owned)) return false;
  if (_equip === 'bodyweight' && (ex.requires || []).length) return false;
  const preset=presetItems.get(_equip);
  if (preset && !exerciseAvailable(ex,preset)) return false;
  if (_equip !== 'all' && _equip !== 'bodyweight' && !preset && !(ex.requires || []).includes(_equip)) return false;
  return true;
}

function _filtered() {
  const q=normalizeSearch(_q);
  const owned=new Set(getOwnedItems());
  return Object.entries(EXERCISES)
    .filter(([id, ex]) => _matches(id,ex,owned))
    .map(([id,ex]) => [id,ex,catalogScore(id,ex,q)])
    .filter(([, , score])=>score>=0)
    .sort((a,b)=>b[2]-a[2]);
}

// Original compact group map (not anatomy, recovery, or form instruction).
// One front/back pair is useful even offline and remains readable in high contrast.
function targetPreview(ex) {
  const inputGroups=ex.groups || [];
  const name=ex.muscle || '';
  // The catalog groups inner thigh under quads and shins with calves; don't light the full region.
  const groups=inputGroups.map(g=>g==='quads' && /^adductor/i.test(name) ? 'adductors' : g==='calves' && /tibialis/i.test(name) ? 'shins' : g);
  const ink=keys=>keys.includes(groups[0]) ? '#ff923c' : keys.some(k=>groups.includes(k)) ? '#56d6d0' : '#37465a';
  const region=(keys,d)=>`<path fill="${ink(keys)}" d="${d}"/>`;
  const body=(back)=>`<svg width="50" height="64" viewBox="0 0 58 75" aria-hidden="true" focusable="false">
    <path fill="#243143" stroke="#758399" d="M29 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM20 19l9-2 9 2 8 5 5 19-4 3-6-16-2 9-1 8 1 11-3 13h-5l-2-18-2 18h-5l-3-13 1-11-1-8-2-9-6 16-4-3 5-19z"/>
    ${region(['shoulders'],'M14 24l7-4v8l-5 3zm30 0l-7-4v8l5 3z')}
    ${region([back?'triceps':'biceps'],'M13 28l5 2-4 10-5-2zm32 0l-5 2 4 10 5-2z')}
    ${region(['forearms'],'M9 38l5 2-3 6-4-2zm40 0l-5 2 3 6 4-2z')}
    ${region(back?['back']:['chest'],'M22 22h14l2 10-9 2-9-2z')}
    ${region(back?['traps','back']:['core'],'M23 34l6 2 6-2 2 10-8 4-8-4z')}
    ${back?region(['glutes'],'M22 43l7 3 7-3 2 8-4 4-5-4-5 4-4-4z'):''}
    ${region([back?'hamstrings':'quads'],'M21 48l7 3-1 10-6 1zm16 0l-7 3 1 10 6 1z')}
    ${!back ? region(['adductors'],'M26 50l3 1-1 9-2-2zm6 0l-3 1 1 9 2-2z') : ''}
    ${region([back?'calves':'shins'],'M22 62h5l-1 8h-4zm14 0h-5l1 8h4z')}
  </svg>`;
  return `<div class="lib-target-preview" role="img" aria-label="Target groups: ${attr(name || groups.join(', ') || 'not specified')}">
    <div>${body(false)}${body(true)}</div><span>${groups.length ? 'Target groups' : 'No target groups recorded'}</span>
  </div>`;
}
function previewHTML(id,ex) {
  if (_view==='targets' || ex.coached) return targetPreview(ex);
  const demo=exPreviewHTML({...ex,name:attr(ex.name),id},{variant:'thumb'});
  // A useful schematic remains under network media; a failed image can never turn into a blank card.
  return demo ? `<div class="lib-preview-stack">${targetPreview(ex)}${demo}</div>` : targetPreview(ex);
}

function _cardHTML(id, ex) {
  const diffLabel = ex.diff === 'beg' ? 'Beginner' : ex.diff === 'int' ? 'Intermediate' : 'Advanced';
  return `
<div class="lib-card" data-exercise-id="${attr(id)}" onclick="openExDetail(this.dataset.exerciseId)" role="button" tabindex="0"
     onkeydown="if(event.target===this&&(event.key==='Enter'||event.key===' ')){event.preventDefault();openExDetail(this.dataset.exerciseId)}">
  ${previewHTML(id,ex)}
  <div class="lib-card-body">
    <div class="lib-card-name">${attr(ex.name)}</div>
    <div class="lib-card-muscle">${attr(ex.muscle || '')}</div>
    <div class="lib-card-equipment">${attr(ex.requires?.map(k=>equipmentLabel.get(k)||k).join(' · ') || 'Bodyweight')}</div>
    <div class="lib-card-tags">
      <span class="tag ${ex.type === 'compound' ? 't-fire' : 't-steel'}">${attr(ex.type === 'compound' ? 'Compound' : ex.type === 'isolation' ? 'Isolation' : ex.type || '')}</span>
      <span class="tag t-dim">${diffLabel}</span>
      ${ex.custom ? `<span class="tag t-green">Custom</span>` : ''}
      ${ex.coached ? '<span class="tag t-fire">Coached</span>' : ''}
    </div>
  </div>
  ${ex.custom ? `<button class="lib-del-custom" title="Delete custom exercise" aria-label="Delete custom exercise" onclick="event.stopPropagation();libDeleteCustom(this.closest('[data-exercise-id]').dataset.exerciseId)">🗑</button>` : ''}
</div>`;
}

const _CAP = 60;  // cap rendered cards so the exercise catalog stays fast on mobile

function _resultsHTML() {
  const list = _filtered();
  if (!list.length) {
    return `<div class="card tc p-6"><div style="font-size:40px;margin-bottom:12px">🔍</div>
      <div class="dim fs13">No exercises match those filters.</div><button class="btn btn-secondary btn-sm" onclick="libClearFilters()">Clear filters</button></div>`;
  }
  const shown = list.slice(0, _shown);
  const more  = list.length - shown.length;
  return `
<div class="dim fs12" role="status" aria-live="polite" style="margin-bottom:12px">${list.length} exercise${list.length === 1 ? '' : 's'}${more > 0 ? ` · showing ${shown.length}` : ''}</div>
<div class="lib-grid">${shown.map(([id, ex]) => _cardHTML(id, ex)).join('')}</div>
${more > 0 ? `<button class="btn btn-secondary lib-load-more" onclick="libLoadMore()">Show ${Math.min(_CAP, more)} more · ${more} remaining</button>` : ''}`;
}

function _refreshResults() {
  const el = document.getElementById('lib-results');
  if (el) el.innerHTML = _resultsHTML();
}

function _refreshChips() {
  document.querySelectorAll('#lib-pattern-seg .seg-btn').forEach(b => { b.classList.toggle('active', b.dataset.pattern === _pattern); b.setAttribute('aria-pressed', String(b.dataset.pattern === _pattern)); });
  document.querySelectorAll('#lib-collection-seg .seg-btn').forEach(b => { b.classList.toggle('active', b.dataset.collection === _collection); b.setAttribute('aria-pressed', String(b.dataset.collection === _collection)); });
  document.querySelectorAll('#lib-grp-chips .lib-chip').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.grp === _grp);
    btn.setAttribute('aria-pressed',String(btn.dataset.grp===_grp));
  });
  document.querySelectorAll('#lib-view-seg .seg-btn').forEach(btn=>{
    btn.classList.toggle('active',btn.dataset.libView===_view);
    btn.setAttribute('aria-pressed',String(btn.dataset.libView===_view));
  });
  document.querySelectorAll('#lib-diff-seg .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.diff === _diff);
    btn.setAttribute('aria-pressed',String(btn.dataset.diff===_diff));
  });
}

window.libSetQ = (v) => { _q = v || ''; _shown = _CAP; _refreshResults(); };
window.libSetGrp = (g) => { _grp = g; _shown = _CAP; _refreshChips(); _refreshResults(); };
window.libSetEquip = (e) => { _equip = e; _shown = _CAP; _refreshChips(); _refreshResults(); };
window.libKeepFiltersOpen = open => { _filtersOpen=open; };
window.libSetOwned = on => { _availableOnly=on; _shown=_CAP; _refreshResults(); };
window.libSetView = view => { _view=view; _refreshChips(); _refreshResults(); };
window.libClearFilters = () => {
  _q=''; _grp='all'; _equip='all'; _diff='all'; _pattern='all'; _collection='all'; _availableOnly=false; _shown=_CAP;
  const page=document.getElementById('page-library');
  if (page) { page.innerHTML=renderLibrary(); page.querySelector('input[type=search]')?.focus(); }
};
window.libSetDiff = (d) => { _diff = d; _shown = _CAP; _refreshChips(); _refreshResults(); };

window.libSetPattern = p => { _pattern = p; _shown = _CAP; _refreshChips(); _refreshResults(); };
window.libSetCollection = c => { _collection = c; _shown = _CAP; _refreshChips(); _refreshResults(); };
window.libLoadMore = () => { _shown += _CAP; _refreshResults(); };
// ── CREATE / DELETE CUSTOM EXERCISE ──
const _createGroups = new Set();

window.libDeleteCustom = (id) => {
  if (!confirm('Delete this custom exercise?')) return;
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
  _q = name; _availableOnly = false; _grp = 'all'; _equip = 'all'; _diff = 'all'; _pattern = 'all'; _collection = 'all'; _shown = _CAP;
  const page = document.getElementById('page-library');
  if (page) page.innerHTML = renderLibrary();
};

window.libCloseCreate = () => {
  document.getElementById('create-ex-modal')?.remove();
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
    <div><div class="label" style="margin-bottom:4px">Your Library</div><div class="display" style="font-size:1.3rem">CREATE EXERCISE</div></div>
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
      ${MUSCLE_GROUPS.map(g => `<button class="lib-chip" data-grp="${g.id}" style="--chip:${g.color}" onclick="libToggleCreateGrp('${g.id}')">${g.icon} ${g.label}</button>`).join('')}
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
  const total = Object.keys(EXERCISES).length;
  return `
${pageHeader('Exercise Library', { eyebrow: 'Reference', sub: `${total} exercises · find movements by equipment, target, or common name` })}

<div style="display:flex;gap:8px;align-items:center;margin-bottom:var(--s-4)">
  <input type="search" class="lib-search" style="margin:0;flex:1" placeholder="Try DB press or RDL"
         value="${attr(_q)}" oninput="libSetQ(this.value)" aria-label="Search exercises">
  <button class="btn btn-fire" style="white-space:nowrap" onclick="libOpenCreate()">＋ Create</button>
</div>

<div class="lib-filters">
  <div id="lib-collection-seg" class="seg" style="margin-bottom:10px">
    <button class="seg-btn ${_collection === 'all' ? 'active' : ''}" data-collection="all" onclick="libSetCollection('all')" aria-pressed="${_collection === 'all'}">All exercises</button>
    <button class="seg-btn ${_collection === 'coached' ? 'active' : ''}" data-collection="coached" onclick="libSetCollection('coached')" aria-pressed="${_collection === 'coached'}">Coached movements · ${Object.values(EXERCISES).filter(e => e.coached).length}</button>
  </div>
  <div class="lib-discover-row">
    <label class="lib-equip-label">Equipment
      <select id="lib-equipment-select" class="form-input" onchange="libSetEquip(this.value)">
        <option value="all"${_equip==='all' ? ' selected' : ''}>Any equipment</option>
        <option value="bodyweight"${_equip==='bodyweight' ? ' selected' : ''}>Bodyweight / no equipment</option>
        <optgroup label="Uses this item">${EQUIP_ITEMS.map(item=>`<option value="${item.id}"${_equip===item.id ? ' selected' : ''}>${item.label}</option>`).join('')}</optgroup>
        <optgroup label="Fits this setup">${LOCATION_PRESETS.filter(p=>!['bodyweight','full_gym'].includes(p.id)).map(p=>`<option value="preset:${p.id}"${_equip==='preset:'+p.id ? ' selected' : ''}>${p.label}</option>`).join('')}</optgroup>
      </select>
    </label>
    <label class="lib-owned" title="Limit results to the active gym setup">
      <input type="checkbox" onchange="libSetOwned(this.checked)"${_availableOnly ? ' checked' : ''}> My equipment only
    </label>
    <div id="lib-view-seg" class="seg" role="group" aria-label="Exercise card previews">
      <button class="seg-btn${_view==='demos'?' active':''}" data-lib-view="demos" onclick="libSetView('demos')" aria-pressed="${_view==='demos'}">Demos</button>
      <button class="seg-btn${_view==='targets'?' active':''}" data-lib-view="targets" onclick="libSetView('targets')" aria-pressed="${_view==='targets'}">Muscles</button>
    </div>
  </div>
  <details class="lib-extra-filters"${_filtersOpen?' open':''} ontoggle="libKeepFiltersOpen(this.open)">
    <summary>More filters <span class="dim">· movement, level, muscle</span></summary>
  <div id="lib-pattern-seg" class="seg lib-pattern-seg" style="margin-bottom:10px">
    <button class="seg-btn ${_pattern === 'all' ? 'active' : ''}" data-pattern="all" onclick="libSetPattern('all')" aria-pressed="${_pattern === 'all'}">All patterns</button>
    ${MOVEMENT_PATTERNS.map(p => `<button class="seg-btn ${_pattern === p.id ? 'active' : ''}" data-pattern="${p.id}" onclick="libSetPattern('${p.id}')" aria-pressed="${_pattern === p.id}">${p.label}</button>`).join('')}
  </div>
  <div id="lib-diff-seg" class="seg" style="margin-bottom:10px">
    ${DIFF_OPTIONS.map(o => `
      <button class="seg-btn ${_diff === o.id ? 'active' : ''}" data-diff="${o.id}" aria-pressed="${_diff===o.id}" onclick="libSetDiff('${o.id}')">${o.label}</button>`).join('')}
  </div>
  <div id="lib-grp-chips" class="lib-chips">
    <button class="lib-chip ${_grp === 'all' ? 'active' : ''}" data-grp="all" aria-pressed="${_grp==='all'}" onclick="libSetGrp('all')">All</button>
    ${MUSCLE_GROUPS.map(g => `
      <button class="lib-chip ${_grp === g.id ? 'active' : ''}" data-grp="${g.id}" aria-pressed="${_grp===g.id}" style="--chip:${g.color}" onclick="libSetGrp('${g.id}')">${g.icon} ${g.label}</button>`).join('')}
  </div>
  </details>
</div>

<div id="lib-results">${_resultsHTML()}</div>

<div class="dim fs11 tc" style="margin-top:28px;padding-top:14px;border-top:1px solid var(--border)">
  Orange in the target map marks the main group; teal marks other listed groups. These diagrams show targets, not technique.<br>New coaching notes and pattern diagrams: Fitness Forge. Movement diagrams are schematic labels; use the written technique steps.<br>Imported exercise data &amp; images: <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener" style="color:var(--text-2)">free-exercise-db</a> (public domain). Tutorials link to YouTube.
</div>
`;
}
