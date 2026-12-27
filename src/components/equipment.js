// ═══════════════════════════════════════════
//   FITNESS FORGE — Equipment
//   Where someone trains and what is there: the row of places on Full body, and
//   the sheet to change a kit, which Settings opens too. Saved gyms are kept
//   here and used all over the app.
// ═══════════════════════════════════════════

import { state, save, getOwnedItems, ownedToday, todayMods, setTodayMods, saveGymProfile, setActiveGym, deleteGymProfile, renameGymProfile } from '../store.js';
import { EQUIP_ITEMS, LOCATION_PRESETS } from '../data/exercises.js';
import { icon, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const KNOWN = new Set(EQUIP_ITEMS.map((i) => i.id));
const attr = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/[<>]/g, '').replace(/"/g, '&quot;');
const same = (a, b) => { const x = new Set(a), y = new Set(b); return x.size === y.size && [...x].every((i) => y.has(i)); };
// A kit looked at without saving it. A place chosen for today afterwards, under
// Adjust, is newer and wins.
let _try = null, _at = '';
const today = () => JSON.stringify(todayMods().items || 0);
const tryKit = (items) => { _try = items; _at = today(); };
const trying = () => { if (_try && _at !== today()) _try = null; return _try; };
const gym = () => { if (trying()) return null; const g = (state.gymProfiles || []).find((x) => x.id === state.activeGymId); return g && (!todayMods().items || same(todayMods().items, g.items)) ? g : null; };
export const kitNow = () => new Set((trying() || ownedToday()).filter((i) => KNOWN.has(i)));
export const andList = (l) => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
const kitText = (own) => { const l = EQUIP_ITEMS.filter((i) => own.has(i.id)).map((i) => i.label.toLowerCase()); const t = !l.length ? 'no equipment' : l.length === EQUIP_ITEMS.length ? 'everything in a full gym' : l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : andList(l); return t[0].toUpperCase() + t.slice(1); };
// What the rest of the app goes by: the saved gym in use, or the kind of place.
export const gymName = () => { const g = (state.gymProfiles || []).find((x) => x.id === state.activeGymId), own = getOwnedItems(); return g ? attr(g.name) || 'My gym' : LOCATION_PRESETS.find((l) => same(l.items, own))?.label || ''; };

const spotsHTML = () => { const on = gym(), own = kitNow(), chip = (is, label, call) => `<button class="seg-btn${is ? ' active' : ''}" aria-pressed="${is}" onclick="${call}">${label}</button>`;
  return (state.gymProfiles || []).map((g) => chip(on?.id === g.id, attr(g.name) || 'My gym', `equipLoadProfile(${Number(g.id)})`))
    .concat(LOCATION_PRESETS.map((l) => chip(!on && same(l.items, own), l.label, `equipPreset('${l.id}')`))).join(''); };
export function kitBarHTML() {
  // The one in use is brought into view the first time the row is drawn.
  requestAnimationFrame(() => { const row = document.getElementById('eq-spots'), a = row?.querySelector('.active'); if (a && !row.dataset.at) { row.dataset.at = '1'; row.scrollLeft = _x ?? a.offsetLeft - row.clientWidth + a.offsetWidth + 16; } _x = null; });
  return `<div class="chip-line" id="eq-spots" role="group" aria-label="Where you train">${spotsHTML()}</div>
<div class="eq-now"><p>${kitText(kitNow())}</p><button class="sec-link" onclick="equipEdit()">Edit kit</button></div>`;
}
let _x = null;
const rerender = () => { _x = document.getElementById('eq-spots')?.scrollLeft ?? null; window.refreshCurrentPage?.(); redrawEdit(); };

// ── EDIT KIT ────────────────────────────────────────────────────────────────
// A saved gym changes as it is ticked; anything else can be kept as a new one.
const editBody = () => { const own = kitNow(), g = gym();
  return `<div class="snd-chips eq-places" role="group" aria-label="Where you train">${spotsHTML()}</div>${g ? `<label class="eq-name">Name<input class="input" id="eq-name" value="${attr(g.name)}" maxlength="40" onchange="equipRenameProfile(${Number(g.id)}, this.value)"></label>` : ''}
  <h3 class="brief-h">What you have</h3><div class="eq-kit" role="group" aria-label="What you have">${EQUIP_ITEMS.map((i) => { const on = own.has(i.id); return `<button class="eq-item${on ? ' is-on' : ''}" aria-pressed="${on}" onclick="equipToggle('${i.id}')">${icon(i.icon)}<span>${i.label}</span><i>${on ? '✓' : ''}</i></button>`; }).join('')}</div>
  ${g ? `<button class="quiet-danger" onclick="equipDeleteProfile(${Number(g.id)})">Delete this gym</button>`
    : `<form class="eq-save" onsubmit="event.preventDefault();equipSaveProfile(this.elements.n.value)"><label for="eq-new">Keep it as a gym</label><div><input class="input" id="eq-new" name="n" maxlength="40" placeholder="Home, work, travel" enterkeyhint="done"><button class="btn btn-secondary">Save</button></div><p class="dim fs13">${trying() ? 'Until then this is only for Full body. ' : ''}Once kept, the whole app suggests only what you can do there.</p></form>`}`; };
const redrawEdit = () => { const b = document.querySelector('#eq-edit .modal-body'); if (!b) return; const y = b.scrollTop, at = document.activeElement?.getAttribute?.('onclick'), typed = document.getElementById('eq-new')?.value; b.innerHTML = editBody(); b.scrollTop = y; const i = document.getElementById('eq-new'); if (i && typed) i.value = typed; if (at) [...b.querySelectorAll('button')].find((x) => x.getAttribute('onclick') === at)?.focus({ preventScroll: true }); };
window.equipEdit = () => sheet({ id: 'eq-edit', title: 'Your equipment', body: editBody(), foot: '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'eq-edit\')">Done</button>' });
window.equipToggle = (id) => {
  if (!KNOWN.has(id)) return;
  const own = kitNow(), g = gym(); if (!own.delete(id)) own.add(id);
  if (g) { g.items = [...own]; if (todayMods().items) setTodayMods({ place: null, items: null }); save(); } else tryKit([...own]);
  cue('select'); rerender();
};
window.equipSaveProfile = (name) => {
  saveGymProfile(String(name || '').trim() || `Gym ${(state.gymProfiles || []).length + 1}`, [...kitNow()]);
  _try = null; window.closeSheet('eq-edit'); rerender(); toast('Saved. The app now goes by this gym');
};
window.equipRenameProfile = (id, name) => { if (renameGymProfile(id, String(name || '').trim())) rerender(); };
window.equipDeleteProfile = (id) => {
  const i = state.gymProfiles.findIndex((g) => g.id === id), g = state.gymProfiles[i], was = state.activeGymId; if (!g) return;
  window.closeSheet('eq-edit'); deleteGymProfile(id); rerender();
  toast(`${new DOMParser().parseFromString(g.name, 'text/html').body.textContent} deleted`, { action: { label: 'Undo', fn: () => { state.gymProfiles.splice(i, 0, g); state.activeGymId = was; save(); rerender(); } } });
};

// ── CHOOSING ────────────────────────────────────────────────────────────────
window.equipPreset = (id) => { const l = LOCATION_PRESETS.find((x) => x.id === id); if (!l) return; tryKit(l.items.slice()); cue('select'); rerender(); };
// The gym picked now is newer than a place chosen for today.
window.equipLoadProfile = (id) => { if (!state.gymProfiles.some((g) => g.id === id)) return; _try = null; if (todayMods().items) setTodayMods({ place: null, items: null }); setActiveGym(id); cue('select'); rerender(); };
