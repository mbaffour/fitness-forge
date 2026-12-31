// ═══════════════════════════════════════════
//   FITNESS FORGE — Progress photos
//   Front, side and back over time, two of them side by side. They are kept in
//   the second store on this device (vault.js), at a size a phone screen needs,
//   go in a backup only when asked for, and are in no request; the page says both.
// ═══════════════════════════════════════════

import { state, localDateStr, toDisplayWeight, weightUnitLabel } from '../store.js';
import { vault, vaultAll } from './vault.js';
import { sheet, toast, icon } from './ui.js';
import { openPicture, deliver, shade, heading } from './photo-share.js';
import { coverCrop } from '../engine/run-tracker.js';
import { cue } from './feedback.js';

const VIEWS = [['front', 'Front'], ['side', 'Side'], ['back', 'Back']];
const viewName = (v) => VIEWS.find(([id]) => id === v)?.[1] || 'Front';
let _list = null, _err = false, _view = 'front', _a = null, _b = null, _new = null;   // _a and _b are the two compared
const _urls = new Map();
const urlOf = (p) => { if (!_urls.has(p.id)) _urls.set(p.id, URL.createObjectURL(p.blob)); return _urls.get(p.id); };
const forget = () => { for (const u of _urls.values()) URL.revokeObjectURL(u); _urls.clear(); };
const day = (d, o = { month: 'short', day: 'numeric', year: 'numeric' }) => new Date(`${d}T12:00:00`).toLocaleDateString([], o);
const ok = (p) => p && /^ph_\d+_\d+$/.test(p.id) && /^\d{4}-\d{2}-\d{2}$/.test(p.date) && VIEWS.some(([v]) => v === p.view) && p.blob instanceof Blob;
const order = (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);

async function load() {
  try { _list = ((await vaultAll('photos')) || []).filter(ok).sort(order); _err = false; } catch { _list = []; _err = true; }
  redraw();
}
const redraw = () => { const el = document.getElementById('ph-card'); if (el) el.outerHTML = photosCardHTML(); };

// The weigh-in nearest a photo's day, within a week of it.
function weightOn(d) {
  const t = new Date(`${d}T12:00:00`).getTime();
  const near = (state.bodyLog || []).filter((b) => Number(b?.weight) > 0).map((b) => [Math.abs(new Date(b.date).getTime() - t), Number(b.weight)]).filter(([x]) => x <= 7 * 864e5).sort((x, y) => x[0] - y[0])[0];
  return near ? `${Math.round(toDisplayWeight(near[1]) * 10) / 10} ${weightUnitLabel()}` : '';
}
function pair() {
  const l = _list.filter((p) => p.view === _view), at = (id) => l.find((p) => p.id === id);
  return { l, a: at(_a) || l[0] || null, b: at(_b) || l.at(-1) || null };
}

export function photosCardHTML() {
  if (!_list) { load(); return '<section class="card" id="ph-card"><div class="card-head"><h2>Progress photos</h2></div><p class="dim">Loading</p></section>'; }
  const { l, a, b } = pair(), add = `<button class="btn btn-secondary" onclick="phAdd()">${icon('camera')} Add a photo</button>`;
  const chips = `<div class="snd-chips" role="group" aria-label="View">${VIEWS.map(([v, n]) => `<button class="seg-btn${v === _view ? ' active' : ''}" aria-pressed="${v === _view}" onclick="phView('${v}')">${n}</button>`).join('')}</div>`;
  const keep = '<p class="dim fs13">Only on this device and never uploaded. They go in a backup file only when you switch them on there. Deleting the app’s data deletes them.</p>';
  if (_err) return '<section class="card" id="ph-card"><div class="card-head"><h2>Progress photos</h2></div><p class="dim">This browser window does not allow photos to be kept, which is usual in private browsing.</p></section>';
  if (!_list.length) return `<section class="card" id="ph-card"><div class="card-head"><h2>Progress photos</h2></div><p>The mirror changes too slowly to notice. A photo every few weeks, same place and same light, shows what the scale does not.</p><div style="margin:14px 0">${add}</div>${keep}</section>`;
  const side = (p, k, other) => `<figure class="ph-side"><button class="ph-img" onclick="phOpen('${p.id}')" aria-label="${viewName(p.view)}, ${day(p.date)}. Open"><img src="${urlOf(p)}" alt=""></button>
    <figcaption><select aria-label="${k === 'a' ? 'First photo' : 'Second photo'}" onchange="phPick('${k}', this.value)">${l.map((x) => `<option value="${x.id}"${x.id === p.id ? ' selected' : ''}${x.id === other?.id ? ' disabled' : ''}>${day(x.date)}</option>`).join('')}</select>${weightOn(p.date) ? `<span>${weightOn(p.date)}</span>` : ''}</figcaption></figure>`;
  const apart = a && b && a !== b ? Math.round((new Date(b.date) - new Date(a.date)) / 864e5) : 0;
  const span = apart >= 14 ? `${Math.round(apart / 7)} weeks apart` : apart ? `${apart} day${apart === 1 ? '' : 's'} apart` : '';
  return `<section class="card" id="ph-card"><div class="card-head"><h2>Progress photos</h2><span>${span || `${_list.length} photo${_list.length === 1 ? '' : 's'}`}</span></div>
  ${chips}
  ${!l.length ? `<p class="dim" style="margin:16px 0">No ${viewName(_view).toLowerCase()} photos yet.</p>` : a === b ? `<div class="ph-pair is-one">${side(a, 'a')}</div><p class="dim fs14">Add another in a few weeks to compare.</p>` : `<div class="ph-pair">${side(a, 'a', b)}${side(b, 'b', a)}</div>`}
  <div class="ph-acts">${add}${a !== b && a ? '<button class="btn btn-secondary" onclick="phShare()">Make a picture</button>' : ''}<button class="sec-link" onclick="phSaveAll()">Save all to your device</button></div>
  ${keep}</section>`;
}

window.phView = (v) => { if (VIEWS.some(([id]) => id === v)) { _view = v; cue('select'); redraw(); } };
window.phPick = (k, id) => { if (k === 'a') _a = id; else _b = id; const { a, b } = pair(); if (a && b && order(a, b) > 0) { _a = b.id; _b = a.id; } redraw(); };

// ── ADDING ──────────────────────────────────────────────────────────────────
window.phAdd = () => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, id: 'ph-file', hidden: true }); i.onchange = () => { take([...i.files]); i.remove(); }; document.getElementById('ph-file')?.remove(); document.body.appendChild(i); i.click(); };
// Decoded, turned the right way up and made at most 1600 px tall, which also
// drops the place and time a camera writes into the file.
const shrink = (file) => new Promise((done, no) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((b) => (b ? done({ blob: b, w: c.width, h: c.height }) : no(new Error('blob'))), 'image/jpeg', 0.86);
  };
  img.onerror = () => { URL.revokeObjectURL(url); no(new Error('image')); };
  img.src = url;
});
async function take(files) {
  _new = [];
  for (const f of files.slice(0, 12)) {
    try {
      const p = await shrink(f), named = /(\d{4}-\d{2}-\d{2})(?:-(front|side|back))?/.exec(f.name), when = f.lastModified ? localDateStr(new Date(f.lastModified)) : localDateStr();
      const date = named && !Number.isNaN(Date.parse(named[1])) ? named[1] : when;
      _new.push({ ...p, date: date > localDateStr() ? localDateStr() : date, view: named?.[2] || _view });
    } catch { /* counted below */ }
  }
  const lost = Math.min(12, files.length) - _new.length;
  if (!_new.length) return toast('That file is not a photo this browser can read.', { type: 'danger' });
  if (lost) toast(`${lost} could not be read`);
  const urls = _new.map((p) => URL.createObjectURL(p.blob));
  sheet({ id: 'ph-add', title: _new.length === 1 ? 'Add this photo' : `Add ${_new.length} photos`, onClose: () => { urls.forEach((u) => URL.revokeObjectURL(u)); _new = null; },
    body: _new.map((p, i) => `<div class="ph-new"><img src="${urls[i]}" alt=""><div><label class="ph-date">Taken on<input type="date" class="input" value="${p.date}" max="${localDateStr()}" onchange="phNew(${i}, 'date', this.value)"></label><div class="snd-chips" role="group" aria-label="View" id="ph-v${i}">${newChips(i)}</div></div></div>`).join(''),
    foot: '<button class="btn btn-fire btn-lg w100" onclick="phKeep()">Keep on this device</button>' });
}
const newChips = (i) => VIEWS.map(([v, n]) => `<button type="button" class="seg-btn${_new[i].view === v ? ' active' : ''}" aria-pressed="${_new[i].view === v}" onclick="phNew(${i}, 'view', '${v}')">${n}</button>`).join('');
window.phNew = (i, k, v) => {
  if (!_new?.[i]) return;
  if (k === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v <= localDateStr()) _new[i].date = v;
  if (k === 'view' && VIEWS.some(([id]) => id === v)) { _new[i].view = v; document.getElementById(`ph-v${i}`).innerHTML = newChips(i); }
};
window.phKeep = async () => {
  if (!_new) return;
  const list = _new, t = Date.now();
  try {
    for (const [i, p] of list.entries()) await vault('photos', 'readwrite', (s) => s.put({ id: `ph_${t}_${i}`, date: p.date, view: p.view, w: p.w, h: p.h, blob: p.blob }));
    cue('setDone');
  } catch { toast('There is no room left on this device for photos.', { type: 'danger' }); }
  _view = list[0].view; _a = _b = null;
  window.closeSheet('ph-add');
  await load();
};

// ── ONE PHOTO ───────────────────────────────────────────────────────────────
window.phOpen = (id) => {
  const p = _list?.find((x) => x.id === id); if (!p) return;
  sheet({ id: 'ph-one', title: `${viewName(p.view)}, ${day(p.date)}`, body: `<img class="ph-full" src="${urlOf(p)}" alt="${viewName(p.view)} photo from ${day(p.date)}">`,
    foot: `<div class="ph-foot"><button class="btn btn-secondary btn-lg" onclick="phSave('${id}')">Save a copy</button><button class="btn btn-danger btn-lg" onclick="phDelete('${id}')">Delete</button></div>` });
};
const fileName = (p) => `progress-${p.date}-${p.view}.jpg`;
window.phSave = (id) => { const p = _list?.find((x) => x.id === id); if (p) deliver(p.blob, fileName(p)); };
window.phDelete = async (id) => {
  const p = _list?.find((x) => x.id === id); if (!p) return;
  try { await vault('photos', 'readwrite', (s) => s.delete(id)); } catch { return toast('It could not be deleted just now.', { type: 'danger' }); }
  window.closeSheet('ph-one'); forget(); await load();
  toast('Photo deleted', { action: { label: 'Undo', fn: async () => { try { await vault('photos', 'readwrite', (s) => s.put(p)); } catch { /* gone */ } await load(); } } });
};
// Every photo at once: the share sheet on a phone, one download each elsewhere.
window.phSaveAll = async () => {
  const used = {}, files = (_list || []).map((p) => { const n = fileName(p), k = (used[n] = (used[n] || 0) + 1); return new File([p.blob], k > 1 ? n.replace('.jpg', `-${k}.jpg`) : n, { type: 'image/jpeg' }); });
  if (!files.length) return;
  try { if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) { await navigator.share({ files }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  for (const f of files) { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(f), download: f.name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); await new Promise((r) => setTimeout(r, 150)); }
  toast(`Saved ${files.length} photo${files.length === 1 ? '' : 's'}`);
};

// ── THE TWO AS ONE PICTURE ──────────────────────────────────────────────────
const image = (u) => new Promise((done, no) => { const i = new Image(); i.onload = () => done(i); i.onerror = no; i.src = u; });
window.phShare = async () => {
  const { a, b } = pair(); if (!a || !b || a === b) return;
  let A, B; try { [A, B] = await Promise.all([image(urlOf(a)), image(urlOf(b))]); } catch { return toast('Those photos could not be opened.', { type: 'danger' }); }
  const wa = weightOn(a.date), wb = weightOn(b.date);
  openPicture({ name: 'progress', title: 'Then and now', ownPhoto: false, opts: { weight: false }, groups: () => [], checks: () => (wa && wb ? [['weight', 'Show my weight']] : []),
    draw: (p) => {
      const { ctx, W, H } = p, half = W / 2;
      for (const [i, img] of [A, B].entries()) { const c = coverCrop(img.naturalWidth, img.naturalHeight, half - 3, H, { y: 0.3 }); ctx.drawImage(img, c.sx, c.sy, c.sw, c.sh, i * (half + 3), 0, half - 3, H); }
      shade(p, { from: p.bottom - 90 }); heading(p);
      [[a, wa], [b, wb]].forEach(([x, w], i) => {
        const at = i * (half + 3) + p.M * (i ? 0.6 : 1);
        if (p.o.weight) p.text(w, at, p.bottom - 52, { px: 44, w: 700, wide: true, max: half - 100 });
        p.text(day(x.date), at, p.bottom, { px: p.o.weight ? 32 : 40, w: p.o.weight ? 400 : 650, max: half - 100, color: p.o.weight ? p.ink2 : p.ink });
      });
    } });
};
if (typeof window !== 'undefined') window.addEventListener('forge:photos-gone', () => { forget(); _list = null; });
