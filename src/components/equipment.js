// ═══════════════════════════════════════════
//   FITNESS FORGE — Equipment
//   Say where you are or what you have, and there is a full-body session for
//   it. Saved gyms are kept here and used all over the app.
// ═══════════════════════════════════════════

import { state, save, getOwnedItems, saveGymProfile, setActiveGym, deleteGymProfile, renameGymProfile } from '../store.js';
import { EQUIP_ITEMS, LOCATION_PRESETS, MUSCLE_GROUPS, getExercisesForItems, isStrengthExercise, goalsOf } from '../data/exercises.js';
import { buildFullBodyOverload, OVERLOAD_VARIANTS } from '../engine/generator.js';
import { fitToday, forLogger } from './session-view.js';
import { abcHTML, readyCardHTML } from './overload-mode.js';
import { pageHeader, icon, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const KNOWN = new Set(EQUIP_ITEMS.map((i) => i.id));
const attr = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/[<>]/g, '').replace(/"/g, '&quot;');
let _try = null;        // a kit looked at without saving it; null is the gym in use
let _variant = 0, _plan = null;
const gym = () => (_try ? null : (state.gymProfiles || []).find((g) => g.id === state.activeGymId) || null);
const kit = () => new Set((_try || getOwnedItems()).filter((i) => KNOWN.has(i)));
const same = (a, b) => { const x = new Set(a), y = new Set(b); return x.size === y.size && [...x].every((i) => y.has(i)); };

function plan(force = false) {
  const p = state.profile || {}, own = kit(), key = [_variant, state.currentPhase, p.level, goalsOf(p), [...own].sort()].join('|');
  if (force || _plan?.key !== key) _plan = { key, list: buildFullBodyOverload(own, p.level || 'intermediate', goalsOf(p), state.currentPhase || 1, _variant) };
  return _plan.list;
}
const andList = (l) => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
const kitText = (own) => { const l = EQUIP_ITEMS.filter((i) => own.has(i.id)).map((i) => i.label.toLowerCase()); const t = !l.length ? 'no equipment' : l.length === EQUIP_ITEMS.length ? 'everything in a full gym' : l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : andList(l); return t[0].toUpperCase() + t.slice(1); };

export function renderEquipment() {
  const own = kit(), on = gym(), gyms = state.gymProfiles || [], level = state.profile?.level || 'intermediate';
  const chip = (is, label, call) => `<button class="seg-btn${is ? ' active' : ''}" aria-pressed="${is}" onclick="${call}">${label}</button>`;
  // The one in use is brought into view the first time the page is drawn.
  requestAnimationFrame(() => { const row = document.getElementById('eq-spots'), a = row?.querySelector('.active'); if (a && !row.dataset.at) { row.dataset.at = '1'; if (!row.scrollLeft) row.scrollLeft = a.offsetLeft - row.clientWidth + a.offsetWidth + 16; } });
  const spots = gyms.map((g) => chip(on?.id === g.id, attr(g.name) || 'My gym', `equipLoadProfile(${Number(g.id)})`))
    .concat(LOCATION_PRESETS.map((l) => chip(!on && same(l.items, own), l.label, `equipPreset('${l.id}')`)));
  const fit = fitToday(plan(), { place: false });
  const cannot = MUSCLE_GROUPS.filter((g) => !getExercisesForItems(g.id, own, level).some(isStrengthExercise)).map((g) => g.label.toLowerCase());
  return `${pageHeader('Equipment', { sub: 'A full-body session from what you have' })}
<div class="chip-line" id="eq-spots" role="group" aria-label="Where you train">${spots.join('')}</div>
<div class="eq-now"><p>${kitText(own)}</p><button class="sec-link" onclick="equipEdit()">Edit kit</button></div>
${abcHTML(_variant, 'equipVariant')}
${fit.list.length ? readyCardHTML(fit, 'equipStart()', { other: 'equipShuffle()' }) : '<section class="card empty-next"><p class="fs14">There is no session for this kit yet. Add something to it.</p><button class="btn btn-fire" onclick="equipEdit()">Edit kit</button></section>'}
${cannot.length ? `<p class="dim fs14 eq-cannot">This kit cannot train ${andList(cannot)}.</p>` : ''}`;
}
function rerender() {
  const el = document.getElementById('page-equipment'); if (!el) return;
  const x = document.getElementById('eq-spots')?.scrollLeft || 0; el.innerHTML = renderEquipment(); document.getElementById('eq-spots').scrollLeft = x;
}

// ── EDIT KIT ────────────────────────────────────────────────────────────────
// A saved gym changes as it is ticked; anything else can be kept as a new one.
const editBody = () => { const own = kit(), g = gym();
  return `${g ? `<label class="eq-name">Name<input class="input" id="eq-name" value="${attr(g.name)}" maxlength="40" onchange="equipRenameProfile(${Number(g.id)}, this.value)"></label>` : ''}
  <h3 class="brief-h">What you have</h3><div class="eq-kit" role="group" aria-label="What you have">${EQUIP_ITEMS.map((i) => { const on = own.has(i.id); return `<button class="eq-item${on ? ' is-on' : ''}" aria-pressed="${on}" onclick="equipToggle('${i.id}')">${icon(i.icon)}<span>${i.label}</span><i>${on ? '✓' : ''}</i></button>`; }).join('')}</div>
  ${g ? `<button class="quiet-danger" onclick="equipDeleteProfile(${Number(g.id)})">Delete this gym</button>`
    : `<form class="eq-save" onsubmit="event.preventDefault();equipSaveProfile(this.elements.n.value)"><label for="eq-new">Keep it as a gym</label><div><input class="input" id="eq-new" name="n" maxlength="40" placeholder="Home, work, travel" enterkeyhint="done"><button class="btn btn-secondary">Save</button></div><p class="dim fs13">The rest of the app then suggests only what you can do there.</p></form>`}`; };
const redrawEdit = () => { const b = document.querySelector('#eq-edit .modal-body'); if (!b) return; const y = b.scrollTop, at = document.activeElement?.getAttribute?.('onclick'), typed = document.getElementById('eq-new')?.value; b.innerHTML = editBody(); b.scrollTop = y; const i = document.getElementById('eq-new'); if (i && typed) i.value = typed; if (at) [...b.querySelectorAll('button')].find((x) => x.getAttribute('onclick') === at)?.focus({ preventScroll: true }); };
window.equipEdit = () => sheet({ id: 'eq-edit', title: 'Edit kit', body: editBody(), foot: '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'eq-edit\')">Done</button>' });
window.equipToggle = (id) => {
  if (!KNOWN.has(id)) return;
  const own = kit(), g = gym(); if (!own.delete(id)) own.add(id);
  if (g) { g.items = [...own]; save(); } else _try = [...own];
  cue('select'); rerender(); redrawEdit();
};
window.equipSaveProfile = (name) => {
  saveGymProfile(String(name || '').trim() || `Gym ${(state.gymProfiles || []).length + 1}`, [...kit()]);
  _try = null; window.closeSheet('eq-edit'); rerender(); toast('Saved. The app now goes by this gym');
};
window.equipRenameProfile = (id, name) => { if (renameGymProfile(id, String(name || '').trim())) rerender(); };
window.equipDeleteProfile = (id) => {
  const i = state.gymProfiles.findIndex((g) => g.id === id), g = state.gymProfiles[i], was = state.activeGymId; if (!g) return;
  window.closeSheet('eq-edit'); deleteGymProfile(id); rerender();
  toast(`${new DOMParser().parseFromString(g.name, 'text/html').body.textContent} deleted`, { action: { label: 'Undo', fn: () => { state.gymProfiles.splice(i, 0, g); state.activeGymId = was; save(); rerender(); } } });
};

// ── CHOOSING ────────────────────────────────────────────────────────────────
window.equipPreset = (id) => { const l = LOCATION_PRESETS.find((x) => x.id === id); if (!l) return; _try = l.items.slice(); cue('select'); rerender(); };
window.equipLoadProfile = (id) => { if (!state.gymProfiles.some((g) => g.id === id)) return; _try = null; setActiveGym(id); cue('select'); rerender(); };
window.equipVariant = (i) => { _variant = ((i % 3) + 3) % 3; rerender(); document.querySelector('#page-equipment .one-of .active')?.focus({ preventScroll: true }); };
window.equipShuffle = () => { plan(true); cue('select'); rerender(); };
window.equipStart = () => window.startActiveWorkout(`equipment-${_variant}`, OVERLOAD_VARIANTS[_variant].label, forLogger(fitToday(plan(), { place: false }).list), 'strength');
