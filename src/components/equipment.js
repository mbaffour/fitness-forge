// ═══════════════════════════════════════════
//   FITNESS FORGE — Equipment
//   Where someone trains and what is there: the row of places on Full body, and
//   the sheet to change a kit, which Settings opens too. Saved gyms are kept
//   here and used all over the app.
// ═══════════════════════════════════════════

import { state, save, getOwnedItems, ownedToday, todayMods, setTodayMods, saveGymProfile, setActiveGym, deleteGymProfile, renameGymProfile, weightsAt, setWeights, bandsNow, setBandsNow, elsewhere, weightUnitLabel } from '../store.js';
import { SIZES, sizesBetween } from '../engine/plates.js';
import { EQUIP_ITEMS, LOCATION_PRESETS, BANDS } from '../data/exercises.js';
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

// ── THE WEIGHTS THERE ARE ───────────────────────────────────────────────────
// Kept with the saved gym in use, so a full gym elsewhere is not held back.
const NAMES = { dumbbells: 'Dumbbells', kettlebells: 'Kettlebells' };
const sizeText = (l) => { const u = weightUnitLabel(), step = l.length > 3 && l.every((v, i) => !i || Math.abs(v - l[i - 1] - (l[1] - l[0])) < 1e-9); return !l.length ? 'None picked yet' : l.length === 1 ? `Only ${l[0]} ${u}` : step || l.length > 5 ? `${l[0]} to ${l.at(-1)} ${u}, ${l.length} sizes` : `${andList(l.map(String))} ${u}`; };
function weightRows(own) {
  if (trying() || elsewhere()) return '';
  const row = (name, say, call) => `<button class="snd-row wt-row" onclick="${call}"><span class="snd-name">${name}</span><span class="snd-note">${say}</span></button>`;
  const l = ['dumbbells', 'kettlebells'].filter((k) => own.has(k === 'dumbbells' ? k : 'kettlebell')).map((k) => { const v = weightsAt(k); return row(NAMES[k], v ? sizeText(v) : 'Every size', `weightsOpen('${k}')`); });
  if (own.has('barbell')) { const p = weightsAt('plates'); l.push(row('Plates', p ? `${Object.values(p).reduce((a, n) => a + n, 0)} pairs` : 'Every size', 'platesOpen()')); }
  if (own.has('resistance_bands')) { const b = bandsNow(); l.push(row('Bands', b.by === 'number' ? `Marked in ${weightUnitLabel()}` : b.have ? andList(b.have.map((n) => BANDS[n])) : 'Any of five', 'bandsOpen()')); }
  return l.length ? `<h3 class="brief-h">Weights</h3><p class="dim fs14">Say which you have, and the app only suggests those.</p>${l.join('')}` : '';
}
let _w = null;
const weightsBody = () => { const k = _w.kind, u = weightUnitLabel(), l = weightsAt(k), one = NAMES[k].toLowerCase(), all = l && [...new Set([...SIZES[k][u], ...l])].sort((a, b) => a - b);
  return `<div class="snd-row"><div><div class="snd-name">Only the ones I have</div><div class="snd-note">${l ? sizeText(l) : `Off: any size a gym has`}</div></div><button class="switch" role="switch" aria-checked="${!!l}" aria-label="Only the ones I have" onclick="weightsOn(${!l})"><i></i></button></div>
  ${l ? `<h3 class="brief-h">${NAMES[k]}, ${u}${k === 'dumbbells' ? ' each' : ''}</h3><div class="snd-chips wt-chips" role="group" aria-label="${NAMES[k]} you have">${all.map((v) => `<button class="seg-btn${l.includes(v) ? ' active' : ''}" aria-pressed="${l.includes(v)}" onclick="weightsFlip(${v})">${v}</button>`).join('')}</div>
  <form class="wt-range" onsubmit="event.preventDefault();weightsFill(this)"><h3 class="brief-h">Adjustable ones</h3><div><label>From<input class="input" name="a" inputmode="decimal" placeholder="${u === 'kg' ? 2 : 5}"></label><label>To<input class="input" name="b" inputmode="decimal" placeholder="${u === 'kg' ? 24 : 50}"></label><label>Step<input class="input" name="s" inputmode="decimal" placeholder="${u === 'kg' ? 2 : 5}"></label></div><button class="btn btn-secondary">Add these</button></form>
  <p class="dim fs14">${k === 'dumbbells' ? 'When the next pair is a big step, the app has you add reps first, and says how many.' : 'When the next one is a big step, the app has you add reps first, and says how many.'}</p>` : `<p class="dim fs14">For a home with a few ${one}, or adjustable ones. ${activeName()}</p>`}`; };
const activeName = () => { const g = (state.gymProfiles || []).find((x) => x.id === state.activeGymId); return g ? `This is kept with ${attr(g.name)}.` : 'Save your home as a gym to keep it apart from where else you train.'; };
const redrawWeights = () => { const b = document.querySelector('#wt-own .modal-body'); if (!b) return; const at = document.activeElement?.getAttribute?.('onclick'), sw = document.activeElement?.classList?.contains('switch'), y = b.scrollTop; b.innerHTML = weightsBody(); b.scrollTop = y; (sw ? b.querySelector('.switch') : [...b.querySelectorAll('[onclick]')].find((x) => x.getAttribute('onclick') === at))?.focus({ preventScroll: true }); };
// Bands have no sizes, only how strong they are; some have a number on them.
const bandsBody = () => { const b = bandsNow(), num = b.by === 'number';
  return `<div class="snd-row"><div><div class="snd-name" id="bd-l">Mine have a number on them</div><div class="snd-note">Then you write down ${weightUnitLabel()}, as with any weight.</div></div><button class="switch" role="switch" aria-checked="${num}" aria-labelledby="bd-l" onclick="bandsBy(${!num})"><i></i></button></div>
  ${num ? '' : `<h3 class="brief-h">Which ones</h3><div class="snd-chips" role="group" aria-label="The bands you have">${BANDS.slice(1).map((n, i) => { const on = !!b.have?.includes(i + 1); return `<button class="seg-btn${on ? ' active' : ''}" aria-pressed="${on}" onclick="bandsFlip(${i + 1})">${n}</button>`; }).join('')}</div><p class="dim fs13 bd-note">${b.have ? 'You are only given these.' : 'None chosen: any of the five may come next.'} Colours differ from maker to maker, so go by how they feel beside each other.</p>`}`; };
const bandsDraw = () => { const x = document.querySelector('#bd-own .modal-body'); if (!x) return; const at = document.activeElement?.getAttribute?.('onclick') || '', sw = document.activeElement?.classList?.contains('switch'); x.innerHTML = bandsBody(); (sw ? x.querySelector('.switch') : [...x.querySelectorAll('[onclick]')].find((y) => y.getAttribute('onclick') === at))?.focus(); };
window.bandsOpen = () => { const was = JSON.stringify(bandsNow()); sheet({ id: 'bd-own', title: 'Your bands', body: bandsBody(), foot: '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'bd-own\')">Done</button>', onClose: () => { if (JSON.stringify(bandsNow()) !== was) { window.weightsMoved?.(); window.refreshCurrentPage?.(); } redrawEdit(); } }); };
window.bandsBy = (num) => { setBandsNow({ by: num ? 'number' : 'name' }); cue('select'); bandsDraw(); };
window.bandsFlip = (n) => { const l = bandsNow().have || []; setBandsNow({ by: 'name', have: l.includes(n) ? l.filter((x) => x !== n) : [...l, n].sort() }); cue('select'); bandsDraw(); };
window.weightsOpen = (kind) => {
  if (!Object.hasOwn(NAMES, kind)) return; if (elsewhere()) { toast('Today you train somewhere else. Change this when you are back'); return; }
  _w = { kind, was: JSON.stringify(weightsAt(kind)) };
  sheet({ id: 'wt-own', title: `Your ${kind}`, body: weightsBody(), foot: '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'wt-own\')">Done</button>', onClose: () => { if (_w && JSON.stringify(weightsAt(_w.kind)) !== _w.was) { window.weightsMoved?.(); window.refreshCurrentPage?.(); } _w = null; redrawEdit(); } });
};
window.weightsOn = (on) => { if (!_w) return; setWeights(_w.kind, on ? [] : null); cue('select'); redrawWeights(); };
window.weightsFlip = (v) => { const l = _w && weightsAt(_w.kind); if (!l || !Number.isFinite(v)) return; setWeights(_w.kind, l.includes(v) ? l.filter((x) => x !== v) : [...l, v]); cue('select'); redrawWeights(); };
window.weightsFill = (f) => { const n = (k) => String(f.elements[k].value).replace(',', '.'), l = _w && sizesBetween(n('a'), n('b'), n('s')); if (!l) { cue('error'); toast('That needs a lightest, a heaviest and the step between them'); return; } setWeights(_w.kind, [...(weightsAt(_w.kind) || []), ...l]); cue('select'); redrawWeights(); };
window.equipRedraw = () => redrawEdit();

// ── EDIT KIT ────────────────────────────────────────────────────────────────
// A saved gym changes as it is ticked; anything else can be kept as a new one.
const editBody = () => { const own = kitNow(), g = gym();
  return `<div class="snd-chips eq-places" role="group" aria-label="Where you train">${spotsHTML()}</div>${g ? `<label class="eq-name">Name<input class="input" id="eq-name" value="${attr(g.name)}" maxlength="40" onchange="equipRenameProfile(${Number(g.id)}, this.value)"></label>` : ''}
  <h3 class="brief-h">What you have</h3><div class="eq-kit" role="group" aria-label="What you have">${EQUIP_ITEMS.map((i) => { const on = own.has(i.id); return `<button class="eq-item${on ? ' is-on' : ''}" aria-pressed="${on}" onclick="equipToggle('${i.id}')">${icon(i.icon)}<span>${i.label}</span><i>${on ? '✓' : ''}</i></button>`; }).join('')}</div>
  ${weightRows(own)}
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
