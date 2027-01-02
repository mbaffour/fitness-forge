// ═══════════════════════════════════════════
//   FITNESS FORGE — Pictures to share
//   One dialog and one canvas for every picture the app makes. It goes on the
//   theme, on a photo of the person's own, or on nothing at all (a sticker to
//   lay over a story in another app). On a photo both the photo and what is
//   written on it can be moved and sized. Everything is drawn here: the photo
//   is read from the device and never leaves it.
//
//   The things there are to share are in share-center.js.
//
//   openPicture(spec):
//     name     goes into the file name ('workout')
//     title    of the dialog
//     opts     { key: starting value }
//     groups   (o) => [{ label, k, items: [[value, label], …] }]   one of each
//     checks   (o) => [[key, label], …]                            on or off
//     change   (o, k, v) => void      optional, after a choice
//     onPhoto  (o) => void            optional, when a photo is first chosen
//     draw     (p) => void            p from pen() below
//     ownPhoto false when draw() lays down photos itself: none to add, light type
//     sticker  (o) => height of a see-through one (1080 wide; default 1080)
//     text     (o) => the same thing in words, to copy
//     note     more to say about privacy
// ═══════════════════════════════════════════

import { wasAt } from '../engine/zones.js';
import { state, everySession, save, formatWeight, weightUnitLabel } from '../store.js';
import { EXERCISES, cardioOf, bandSay } from '../data/exercises.js';
import { coverCrop } from '../engine/run-tracker.js';
import { estimateOneRepMax, carriesOwnWeight } from '../engine/overload.js';
import { paintFigure } from './analytics.js';
import { musclesOf, perHand, cardioSay } from './session-view.js';
import { toast, leave } from './ui.js';
import { cue } from './feedback.js';

// `top` and `foot` are how far type stays from the edge. A story keeps clear of
// the bars Instagram and WhatsApp lay over the top and bottom of one.
export const FRAMES = [
  { id: 'portrait', label: 'Portrait 4:5', w: 1080, h: 1350, top: 72, foot: 72 },
  { id: 'square', label: 'Square 1:1', w: 1080, h: 1080, top: 72, foot: 72 },
  { id: 'story', label: 'Story 9:16', w: 1080, h: 1920, top: 210, foot: 250 },
];
const M = 72;   // side margin

// On a phone the share sheet is the useful route (Photos, Messages, another
// app); elsewhere, or if the platform will not share this file type, a plain
// download. Resolves to false when the person backed out.
const phoneShare = (file) => matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] });
export async function deliver(blob, name) {
  try {
    const file = new File([blob], name, { type: blob.type });
    if (phoneShare(file)) { await navigator.share({ files: [file] }); return true; }
  } catch (err) { if (err?.name === 'AbortError') return false; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(`Saved · ${name}`, { type: 'green' });
  return true;
}
// Rows as a spreadsheet. Quoting is not enough on its own: Excel and Sheets still
// work out a cell whose text begins with =, +, - or @, so a note could run when
// the file is opened. A quote in front makes it text. Numbers are left alone.
export function saveCSV(rows, name) {
  const cell = (c) => { const v = String(c ?? ''), safe = typeof c !== 'number' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; return `"${safe.replace(/"/g, '""')}"`; }, d = new Date(), n2 = (n) => String(n).padStart(2, '0');
  return deliver(new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }), `fitness-forge-${name}-${d.getFullYear()}-${n2(d.getMonth() + 1)}-${n2(d.getDate())}.csv`);
}
const sharesFiles = () => { try { return phoneShare(new File([''], 'a.jpg', { type: 'image/jpeg' })); } catch { return false; } };

// ── THE CANVAS ──────────────────────────────────────────────────────────────
// What a draw() gets: the canvas, its size, the choices, the colours and a few
// ways to put type down.
function pen(ctx, base, o, { photo = false, clear = false, dark = false, dim = 1, h = 1080 } = {}) {
  const f = clear ? { id: 'sticker', w: 1080, h, top: 34, foot: 34 } : FRAMES.find((x) => x.id === o.frame) || FRAMES[0], hasPhoto = photo || clear;
  const css = getComputedStyle(document.documentElement), tok = (n, d) => css.getPropertyValue(n).trim() || d;
  const font = (w, px, wide) => `${w}${wide ? ' semi-expanded' : ''} ${px}px Archivo, system-ui, sans-serif`;
  const p = {
    ctx, base, o, font, W: f.w, H: f.h, M, top: f.top, bottom: f.h - f.foot, frame: f.id, hasPhoto, clear, dim, caption: o.caption || '',
    y0: f.top + 90 + (o.caption ? 66 : 0),   // where what is drawn may begin
    // Over a photo type is always light; on its own the picture is in the
    // colours of the theme the person chose.
    ...(clear && dark ? { ink: tok('--photo-dark', 'black'), ink2: tok('--photo-dark-2', 'dimgray'), fire: tok('--photo-accent', '') || tok('--fire', 'orange'), green: tok('--photo-good-dark', 'green') } : hasPhoto ? { ink: tok('--photo-ink', 'white'), ink2: tok('--photo-ink-2', 'silver'), fire: tok('--photo-accent', '') || tok('--fire', 'orange'), green: tok('--photo-good', 'green') }
      : { ink: tok('--text', 'white'), ink2: tok('--text-2', 'silver'), fire: tok('--fire', 'orange'), green: tok('--green', 'green') }),
    bg: tok('--bg', 'black'),
    // Type that fits: smaller down to `min`, then cut with an ellipsis.
    text(s, x, y, { px = 32, min = px, w = 400, wide = false, color = p.ink, align = 'left', max = f.w - M * 2 } = {}) {
      let t = String(s ?? ''), size = px;
      ctx.font = font(w, size, wide);
      while (size > min && ctx.measureText(t).width > max) { size -= 2; ctx.font = font(w, size, wide); }
      if (ctx.measureText(t).width > max) { while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1).trimEnd(); t += '…'; }
      ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
      ctx.fillText(t, x, y); ctx.textAlign = 'left';
      return ctx.measureText(t).width;
    },
    alpha(a, fn) { ctx.save(); ctx.globalAlpha = a; fn(); ctx.restore(); },
  };
  return p;
}

function background(p, photo) {
  const { base: ctx, W, H } = p;
  if (p.clear) return;
  ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
  if (!photo) { const sc = scene(); if (sc) { const h = H * 0.62, w = h * 2.4; ctx.drawImage(sc, (W - w) / 2, 0, w, h); } return; }
  const c = coverCrop(photo.src.width, photo.src.height, W, H, photo);
  if (c) ctx.drawImage(photo.src, c.sx, c.sy, c.sw, c.sh, 0, 0, W, H);
  if (photo.bw) { ctx.save(); ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = 'gray'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}
// White type has to read on any photo: a band at each end, or the whole of it
// when something is drawn across the middle.
export function shade(p, { from = p.H - 520, all = 0 } = {}) {
  if (!p.hasPhoto || p.clear) return;
  const { base: ctx, W, H, dim } = p, black = (a) => `rgba(0,0,0,${Math.min(0.95, a * dim)})`;
  if (all) { ctx.fillStyle = black(all); ctx.fillRect(0, 0, W, H); }
  const band = (y0, y1, a0, a1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, black(a0)); g.addColorStop(1, black(a1)); ctx.fillStyle = g; ctx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };
  band(0, p.top + 170, 0.6, 0);
  const y = Math.max(0, from - 160);
  band(y, y + 300, 0, 0.62); ctx.fillStyle = black(0.62); ctx.fillRect(0, y + 300, W, H - y - 300);
}
export function heading(p, right = '') {
  const own = p.o.brand !== false;
  if (own) p.text('Fitness Forge', M, p.top + 30, { px: 34, w: 700, wide: true });
  if (right) p.text(right, own ? p.W - M : M, p.top + 30, { px: 30, color: p.ink2, align: own ? 'right' : 'left', max: 460 });
  if (p.caption) p.text(p.caption, M, p.top + (own || right ? 100 : 44), { px: 46, min: 32, w: 600 });
}
// Title, a line under it, and up to four numbers, set up from the bottom edge.
// Returns the y of its top, so the rest can be fitted above it.
export function numbers(p, { title, sub, stats, foot = 0 }) {
  // One size for all of them, the largest at which they sit side by side.
  const base = p.bottom - foot, gap = 56, { ctx } = p, wide = p.W - M * 2;
  let px = 84, ws;
  const measure = () => stats.map(([label, value, unit = '']) => {
    ctx.font = p.font(700, px, true); const v = ctx.measureText(value).width;
    ctx.font = p.font(400, Math.round(px * 0.42)); const u = unit ? ctx.measureText(unit).width + 10 : 0;
    ctx.font = p.font(400, 30); return [v, Math.max(v + u, ctx.measureText(label).width)];
  });
  for (ws = measure(); px > 40 && ws.reduce((a, [, w]) => a + w + gap, -gap) > wide; ws = measure()) px -= 2;
  const spare = Math.min(60, (wide - ws.reduce((a, [, w]) => a + w + gap, -gap)) / Math.max(1, stats.length - 1));
  let x = M;
  stats.forEach(([label, value, unit = ''], i) => {
    p.text(value, x, base - 48, { px, w: 700, wide: true });
    if (unit) p.text(unit, x + ws[i][0] + 10, base - 48, { px: Math.round(px * 0.42), color: p.ink2 });
    p.text(label, x, base, { px: 30, color: p.ink2 });
    x += ws[i][1] + gap + Math.max(0, spare);
  });
  let y = base - (stats.length ? 172 : 0);
  if (sub) { p.text(sub, M, y, { px: 34, color: p.ink2 }); y -= 54; }
  p.text(title, M, y, { px: 68, min: 46, w: 700, wide: true });
  return y - 64;
}

// ── THE DIALOG ──────────────────────────────────────────────────────────────
let S = null;   // { spec, o, bg, photo: {src, x, y, zoom, bw} | null, at: {x, y, k}, grab, dim, dark, back, overflow }
const cvs = () => document.getElementById('pic-canvas');
// Where the writing sits once it is loose: from the middle, in parts of the picture.
const HOME = { free: false, x: 0, y: 0.2, k: 0.8 };

// The theme's drawing, once it has loaded.
let _scene = { id: '', img: null };
function scene() {
  if (!getComputedStyle(document.documentElement).getPropertyValue('--scene').trim()) return null;
  const id = document.documentElement.dataset.theme; if (_scene.id === id) return _scene.img;
  const img = new Image(), mine = _scene = { id, img: null };
  img.onload = () => { mine.img = img; paint(); }; img.src = `src/scenes/${id}.svg`;
  return null;
}
// Two layers: what is behind, and what is written. Laid out to fill the frame,
// or, once the person moves it, as one compact block over the photo.
function compose(cv, spec, o, { bg = 'theme', photo = null, at = HOME, dim = 1, dark = false } = {}) {
  const own = spec.ownPhoto === false, on = bg === 'photo' && !!photo, clear = bg === 'clear', loose = on && at.free, h = spec.sticker?.(o) || 1080, base = cv.getContext('2d'), layer = document.createElement('canvas'), top = layer.getContext('2d');
  const under = pen(base, base, o, { photo: on, clear, h }), p = pen(top, own ? top : base, o, { photo: own || on, clear: clear || loose, dark: dark && clear, dim, h });
  if (cv.width !== under.W || cv.height !== under.H) { cv.width = under.W; cv.height = under.H; }
  layer.width = p.W; layer.height = p.H;
  base.clearRect(0, 0, cv.width, cv.height);
  background(under, on ? photo : null);
  if (loose) { base.fillStyle = `rgba(0,0,0,${Math.min(0.9, 0.3 * dim)})`; base.fillRect(0, 0, cv.width, cv.height); }
  spec.draw(p);
  base.save();
  // With nothing dark behind it, light type gets a soft shadow of its own.
  if ((clear && !dark) || loose) { base.shadowColor = 'rgba(0,0,0,0.55)'; base.shadowBlur = 18; base.shadowOffsetY = 2; }
  if (loose) { base.translate((0.5 + at.x) * cv.width, (0.5 + at.y) * cv.height); base.scale(at.k, at.k); base.translate(-p.W / 2, -p.H / 2); }
  base.drawImage(layer, 0, 0);
  base.restore();
}
// A small one, for a list of what can be shared.
export function previewPicture(cv, spec) { compose(cv, spec, { frame: 'square', brand: true, ...spec.opts }, {}); }

function paint() {
  const cv = cvs(); if (!cv || !S) return;
  compose(cv, S.spec, S.o, S);
}
let _frame = 0;
const paintSoon = () => { cancelAnimationFrame(_frame); _frame = requestAnimationFrame(paint); };

const attr = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
function bodyHTML() {
  const { spec, o, photo, bg } = S, own = spec.ownPhoto === false, on = bg === 'photo' && photo;
  const chip = (k, v, label) => `<button type="button" class="seg-btn${o[k] === v ? ' active' : ''}" aria-pressed="${o[k] === v}" onclick="picSet('${k}','${v}')">${label}</button>`;
  const row = (label, items) => `<h3 class="brief-h">${label}</h3><div class="snd-chips" role="group" aria-label="${label}">${items}</div>`;
  const pick = (v, now, label, fn) => `<button type="button" class="seg-btn${v === now ? ' active' : ''}" aria-pressed="${v === now}" onclick="${fn}('${v}')">${label}</button>`;
  const groups = [...(spec.groups?.(o) || []), ...(bg === 'clear' ? [] : [{ label: 'Shape', k: 'frame', items: FRAMES.map((f) => [f.id, f.label]) }])];
  const slide = (label, min, max, step, v, fn) => `<label class="pic-zoom"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" oninput="${fn}(this.value)"></label>`;
  return `${own ? '' : `${row('Background', pick('theme', bg, 'Theme', 'picBg') + pick('photo', bg, photo ? 'Your photo' : 'Add your photo', 'picBg') + pick('clear', bg, 'See-through', 'picBg'))}
  <input type="file" id="pic-file" accept="image/*" onchange="picFile(this)" hidden aria-hidden="true" tabindex="-1">`}
  ${on ? `<div class="pic-photo"><button type="button" class="sec-link pic-pick" onclick="document.getElementById('pic-file').click()">Change photo</button><button type="button" class="sec-link" onclick="picNoPhoto()">Remove it</button>${S.at.free ? '<button type="button" class="sec-link" onclick="picHome()">Text back in place</button>' : ''}</div>
  <div class="snd-chips pic-grab" role="group" aria-label="What a drag moves">${pick('photo', S.grab, 'Move the photo', 'picGrab')}${pick('type', S.grab, 'Move the text', 'picGrab')}</div>
  ${S.grab === 'photo' ? slide('Zoom', 1, 3, 0.02, photo.zoom, 'picZoom') : slide('Size', 0.3, 1.2, 0.02, S.at.k, 'picSize')}
  ${slide('Darken', 0, 2, 0.05, S.dim, 'picDim')}
  <p class="dim fs13 pic-hint">Drag the picture to move your ${S.grab === 'photo' ? 'photo' : 'text'}, pinch to size it.</p>` : ''}
  ${bg === 'clear' ? `<p class="dim fs14 pic-hint">A sticker with nothing behind it. Save it, then add it to a story as a photo sticker.</p>${row('Text', pick('light', S.dark ? 'dark' : 'light', 'Light', 'picInk') + pick('dark', S.dark ? 'dark' : 'light', 'Dark', 'picInk'))}` : ''}
  ${groups.map((g) => row(g.label, g.items.map(([v, l]) => chip(g.k, v, l)).join(''))).join('')}
  <label class="pic-say"><span class="brief-h">Your own words</span><input class="input" maxlength="60" value="${attr(o.caption)}" placeholder="Optional" oninput="picSay(this.value)"></label>
  <div class="pic-checks">${[...(spec.checks?.(o) || []), ...(on ? [['bw', 'Black and white photo']] : []), ['brand', 'Show the app’s name']].map(([k, label]) => `<label class="p5-check"><input type="checkbox" ${(k === 'bw' ? photo.bw : o[k]) ? 'checked' : ''} onchange="${k === 'bw' ? 'picBW(this.checked)' : `picSet('${k}', this.checked)`}"> ${label}</label>`).join('')}</div>
  ${spec.rows ? '<button type="button" class="sec-link pic-text" onclick="picRows()">Save the numbers as a spreadsheet</button>' : ''}${spec.text ? '<button type="button" class="sec-link pic-text" onclick="picText()">Copy it as text</button>' : ''}
  <p class="dim fs13">${own ? 'Your photos stay on this device.' : on ? 'Your photo stays on this device.' : 'A photo you add stays on this device.'} The picture is made here and nothing is uploaded.${spec.note ? ` ${spec.note}` : ''}</p>`;
}
// The controls are redrawn on every choice; keep the keyboard where it was.
function redraw() {
  const box = document.querySelector('#pic .pic-ctl'); if (!box || !S) return;
  const at = document.activeElement, key = box.contains(at) ? at.getAttribute('onclick') || at.getAttribute('onchange') || at.getAttribute('oninput') : null;
  box.innerHTML = bodyHTML();
  if (key) [...box.querySelectorAll('[onclick],[onchange],[oninput]')].find((x) => (x.getAttribute('onclick') || x.getAttribute('onchange') || x.getAttribute('oninput')) === key)?.focus({ preventScroll: true });
  const cv = cvs(); const free = S.bg === 'photo' && !!S.photo; cv.classList.toggle('can-move', free); cv.classList.toggle('is-clear', S.bg === 'clear');
  if (free) cv.tabIndex = 0; else cv.removeAttribute('tabindex');
  paint();
}

export function openPicture(spec) {
  if (document.getElementById('pic')) closePicture();
  const kept = state.settings?.picture?.frame;
  S = { spec, o: { frame: FRAMES.some((f) => f.id === kept) ? kept : 'portrait', brand: true, caption: '', ...spec.opts }, bg: 'theme', photo: null, at: { ...HOME }, grab: 'photo', dim: 1, dark: false, back: document.activeElement, overflow: document.body.style.overflow };
  const el = document.createElement('div');
  el.id = 'pic'; el.className = 'modal-overlay pic-ov';
  el.innerHTML = `<div class="modal pic" role="dialog" aria-modal="true" aria-labelledby="pic-title">
    <div class="modal-head"><h2 class="modal-title" id="pic-title">${spec.title}</h2><button class="modal-close" aria-label="Close" onclick="picClose()">✕</button></div>
    <div class="modal-body">
      <div class="pic-stage"><canvas id="pic-canvas" role="img" aria-label="Preview of the picture"></canvas></div>
      <div class="pic-ctl"></div>
    </div>
    <div class="pic-foot">${canCopy() ? '<button class="btn btn-secondary btn-lg" onclick="picCopy()">Copy</button>' : ''}<button class="btn btn-fire btn-lg" onclick="picSave()">${sharesFiles() ? 'Share picture' : 'Save picture'}</button></div>
  </div>`;
  el.addEventListener('click', (e) => { if (e.target === el) closePicture(); });
  el.addEventListener('keydown', onKey);
  document.body.appendChild(el);
  document.body.style.overflow = 'hidden';
  movable(cvs());
  redraw();
  el.querySelector('.modal-close').focus({ preventScroll: true });
  // The first paint may use a fallback face; paint again once Archivo is in.
  Promise.all([document.fonts?.load?.('700 semi-expanded 64px Archivo'), document.fonts?.load?.('400 32px Archivo')]).then(paint, () => {});
}
function closePicture() {
  const el = document.getElementById('pic'); if (!el) return;
  leave(el);
  document.body.style.overflow = S?.overflow || '';
  const back = S?.back; S = null;
  if (back?.isConnected) back.focus?.({ preventScroll: true });
}
function onKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePicture(); return; }
  if (e.target === cvs() && S?.photo && S.bg === 'photo' && /^Arrow/.test(e.key)) {
    e.preventDefault();
    nudge({ ArrowLeft: 0.04, ArrowRight: -0.04 }[e.key] || 0, { ArrowUp: 0.04, ArrowDown: -0.04 }[e.key] || 0);
  }
  if (e.key !== 'Tab') return;
  const f = [...e.currentTarget.querySelectorAll('button, input, [tabindex]')].filter((x) => !x.disabled && !x.hidden && x.tabIndex >= 0 && x.offsetParent !== null);
  if (!f.length) return;
  if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
}
const clamp01 = (n) => Math.min(1, Math.max(0, n));
function nudge(dx, dy) {
  if (S.grab === 'type') { S.at.x = Math.min(0.6, Math.max(-0.6, S.at.x + dx)); S.at.y = Math.min(0.6, Math.max(-0.6, S.at.y + dy)); }
  else { S.photo.x = clamp01(S.photo.x - dx); S.photo.y = clamp01(S.photo.y - dy); }
  paintSoon();
}
// Drag moves the photo under the type, or the type over the photo; two fingers
// size whichever it is. x and y of the photo are where the crop sits in the
// room there is, 0 to 1, so one with no room that way simply does not move.
function movable(cv) {
  const at = new Map(); let gap = 0;
  const apart = () => { const [a, b] = [...at.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, free = () => S?.photo && S.bg === 'photo';
  cv.addEventListener('pointerdown', (e) => { if (!free()) return; at.set(e.pointerId, [e.clientX, e.clientY]); if (at.size === 2) gap = apart(); try { cv.setPointerCapture(e.pointerId); } catch { /* already gone */ } });
  cv.addEventListener('pointermove', (e) => {
    const was = at.get(e.pointerId); if (!was || !free()) return;
    at.set(e.pointerId, [e.clientX, e.clientY]);
    if (at.size > 1) { const g = apart(); if (gap > 0) { const k = g / gap; if (S.grab === 'type') window.picSize(S.at.k * k); else window.picZoom(S.photo.zoom * k); } gap = g; return; }
    const dx = e.clientX - was[0], dy = e.clientY - was[1];
    if (S.grab === 'type') return nudge(dx / cv.clientWidth, dy / cv.clientHeight);
    const { src } = S.photo, k = cv.width / cv.clientWidth, c = coverCrop(src.width, src.height, cv.width, cv.height, S.photo), s = cv.width / c.sw;
    const roomX = (src.width - c.sw) * s, roomY = (src.height - c.sh) * s;
    nudge(roomX > 1 ? dx * k / roomX : 0, roomY > 1 ? dy * k / roomY : 0);
  });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, (e) => { const had = at.size; at.delete(e.pointerId); gap = 0; if (had && !at.size && S) redraw(); });
}

window.picClose = () => closePicture();
window.picSet = (k, v) => {
  if (!S || !Object.hasOwn(S.o, k)) return;
  if (typeof S.o[k] === 'boolean') S.o[k] = !!v;
  else {
    const g = k === 'frame' ? FRAMES.map((f) => f.id) : (S.spec.groups?.(S.o) || []).find((x) => x.k === k)?.items.map(([id]) => id);
    if (!g?.includes(v)) return;
    S.o[k] = v;
  }
  cue('select');
  if (k === 'frame') keep({ frame: v });
  S.spec.change?.(S.o, k, v);
  redraw();
};
window.picZoom = (v) => { if (S?.photo) { S.photo.zoom = Math.min(3, Math.max(1, Number(v) || 1)); paintSoon(); } };
window.picSize = (v) => { if (S) { S.at.k = Math.min(1.2, Math.max(0.3, Number(v) || 0.8)); paintSoon(); } };
window.picDim = (v) => { if (S) { S.dim = Math.min(2, Math.max(0, Number(v))); paintSoon(); } };
window.picGrab = (v) => { if (S) { S.grab = v === 'type' ? 'type' : 'photo'; if (v === 'type') S.at.free = true; cue('select'); redraw(); } };
window.picHome = () => { if (S) { S.at = { ...HOME }; S.grab = 'photo'; redraw(); document.querySelector('#pic .pic-pick')?.focus({ preventScroll: true }); } };
window.picBW = (v) => { if (S?.photo) { S.photo.bw = !!v; redraw(); } };
window.picInk = (v) => { if (S) { S.dark = v === 'dark'; cue('select'); redraw(); } };
window.picSay = (v) => { if (S) { S.o.caption = String(v || '').slice(0, 60); paintSoon(); } };
window.picBg = (v) => {
  if (!S || !['theme', 'photo', 'clear'].includes(v)) return;
  if (v === 'photo' && !S.photo) return document.getElementById('pic-file').click();
  S.bg = v; cue('select'); redraw();
};
window.picNoPhoto = () => { if (S) { S.photo = null; S.bg = 'theme'; S.at = { ...HOME }; redraw(); document.querySelector('#pic .seg-btn')?.focus({ preventScroll: true }); } };
window.picFile = (input) => {
  const file = input?.files?.[0];
  if (!file || !S) return;
  if (file.type && !/^image\//.test(file.type)) return toast('That file is not a photo.', { type: 'danger' });
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    if (!S || !(img.naturalWidth > 0)) return;
    // A phone photo is 12 to 48 megapixels; keep what the picture can use, so
    // dragging stays smooth and memory stays small.
    const k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight)), src = document.createElement('canvas');
    src.width = Math.max(1, Math.round(img.naturalWidth * k)); src.height = Math.max(1, Math.round(img.naturalHeight * k));
    src.getContext('2d').drawImage(img, 0, 0, src.width, src.height);
    const first = !S.photo;
    S.photo = { src, x: 0.5, y: 0.5, zoom: 1, bw: false }; S.bg = 'photo';
    if (first) S.spec.onPhoto?.(S.o);
    redraw();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that photo. Try a JPEG or PNG.', { type: 'danger' }); };
  img.src = url;
};
// The finished picture: a JPEG, or for a sticker a PNG cut to what is on it.
function finished() {
  paint();
  let cv = cvs(); const clear = S.bg === 'clear';
  if (clear) {
    const { width: w, height: h } = cv, d = cv.getContext('2d').getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    if (x1 >= 0) { x0 = Math.max(0, x0 - 6); y0 = Math.max(0, y0 - 6); const cut = document.createElement('canvas'); cut.width = Math.min(w, x1 + 8) - x0; cut.height = Math.min(h, y1 + 8) - y0; cut.getContext('2d').drawImage(cv, -x0, -y0); cv = cut; }
  }
  return { cv, type: clear ? 'image/png' : 'image/jpeg', ext: clear ? 'png' : 'jpg' };
}
const blobOf = (cv, type) => new Promise((done, no) => { cv.toBlob((b) => (b ? done(b) : no(new Error('no picture'))), type, 0.92); });
window.picSave = async () => {
  if (!cvs() || !S) return;
  const name = S.spec.name, { cv, type, ext } = finished(), d = new Date(), n2 = (n) => String(n).padStart(2, '0');
  let blob; try { blob = await blobOf(cv, type); } catch { return toast('Could not make the picture.', { type: 'danger' }); }
  deliver(blob, `fitness-forge-${name}-${d.getFullYear()}-${n2(d.getMonth() + 1)}-${n2(d.getDate())}.${ext}`);
};
// Straight into a message or a story, where the browser can. Clipboards take
// PNG only, and Safari wants the promise, not the picture, inside the tap.
const canCopy = () => typeof ClipboardItem === 'function' && !!navigator.clipboard?.write;
window.picCopy = async () => {
  if (!cvs() || !S) return;
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobOf(finished().cv, 'image/png') })]); cue('setDone'); toast('Picture copied. Paste it where you like', { type: 'green' }); }
  catch { toast('This browser would not copy it. Save it instead.', { type: 'danger' }); }
};
window.picRows = () => { const l = S?.spec.rows?.(); if (l?.length > 1) saveCSV(l, S.spec.name); else toast('Nothing to save yet.', { type: 'danger' }); };
window.picText = async () => {
  const t = S?.spec.text?.(S.o); if (!t) return;
  try { await navigator.clipboard.writeText(t); cue('setDone'); toast('Copied as text', { type: 'green' }); } catch { toast('This browser would not copy it.', { type: 'danger' }); }
};
function keep(change) { state.settings = { ...state.settings, picture: { ...(state.settings?.picture || {}), ...change } }; save(); }

// ── A WORKOUT ───────────────────────────────────────────────────────────────
const working = (e) => (e?.sets || []).filter((x) => x?.completed && !x.warmup);
// The set worth showing: heaviest by estimated max, else longest, else most reps.
export function bestSet(sets) {
  const score = (x) => (x.band ? 1e3 * x.band + (x.reps || 0) : Number.isFinite(x.help) ? 1e4 - x.help * 100 + (x.reps || 0) : x.timed ? (x.weight > 0 ? x.weight * 1e4 : 0) + (x.seconds || 0) : x.weight > 0 ? 1e4 + (estimateOneRepMax(x.weight, x.reps) || x.weight) : x.reps || 0);
  return sets.reduce((a, x) => (!a || score(x) > score(a) ? x : a), null);
}
const clock = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.round(s)} s`);
export function setText(ex, x) {
  if (!x) return '';
  if (x.timed && ex && cardioOf(ex.id)) return cardioSay(x, true, ex.id);
  if (x.timed) return `${x.weight > 0 ? `${formatWeight(x.weight)} · ` : ''}${clock(x.seconds || 0)}`;
  if (x.band) return `${x.reps} reps, ${bandSay(x.band)}`;
  if (Number.isFinite(x.help)) return `${x.reps} reps${x.help > 0 ? `, ${formatWeight(x.help)} help` : ', no help'}`;
  return x.weight > 0 ? `${ex && carriesOwnWeight(ex.id) ? '+' : ''}${formatWeight(x.weight)}${ex && perHand(ex) ? '/hand' : ''} × ${x.reps}` : `${x.reps} reps`;
}

export function workoutFacts(s) {
  const prs = new Set(s.prExIds || []);
  const lifts = (s.exercises || []).map((e) => {
    const sets = working(e), ex = EXERCISES[e.exId] ? { id: e.exId, ...EXERCISES[e.exId] } : null;
    return { id: e.exId, name: ex?.name || e.exName || e.exId, n: sets.filter((x) => !x.drop).length || sets.length, reps: sets.reduce((a, x) => a + (x.timed ? 0 : x.reps || 0), 0), best: setText(ex, bestSet(sets)), pr: prs.has(e.exId) };
  }).filter((e) => e.n);
  const sum = (k) => lifts.reduce((a, e) => a + e[k], 0);
  const muscles = musclesOf(lifts.map((e) => ({ id: e.id, sets: e.n })));
  const F = { title: s.workoutLabel || 'Workout', when: wasAt(s.date).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }), sub: muscles.slice(0, 4).map((m, i) => (i ? m.label.toLowerCase() : m.label)).join(', '), min: Number(s.durationMinutes) || 0, vol: Number(s.totalVolume) || 0,
           sets: sum('n'), reps: sum('reps'), lifts, prs: lifts.filter((e) => e.pr), muscles };
  F.stats = (o) => [o.weights && F.vol > 0 ? ['Lifted', formatWeight(F.vol, false), weightUnitLabel()] : F.reps > 0 ? ['Reps', F.reps.toLocaleString()] : null, [F.sets === 1 ? 'Set' : 'Sets', String(F.sets)], F.min > 0 ? ['Time', String(F.min), 'min'] : null].filter(Boolean);
  return F;
}

// Muscles, exercises or numbers, for anything with these facts: a workout, or
// a month of them.
//   F: { title, sub, when, stats: (opts) => [[label, value, unit]], muscles,
//        prs: [{ name, best }], lifts: [{ name, n, best, pr, unit? }] }
export function drawFacts(p, F) {
  const { ctx, W, o } = p, style = o.style, stats = F.stats(o), count = (e) => e.note ?? `${e.n} ${e.unit || 'set'}${e.n === 1 ? '' : 's'}`;
  const head = { title: F.title, sub: F.sub };
  const recs = style === 'lifts' ? [] : F.prs.slice(0, 3);
  const foot = recs.length ? recs.length * 62 + 34 : 0;

  // Numbers on their own fill the frame; on a photo they stay at its foot.
  const poster = style === 'numbers' && !p.hasPhoto;
  const blockH = 330 + foot;
  shade(p, { from: p.bottom - blockH, all: style === 'numbers' ? 0 : 0.5 });
  heading(p, F.when);
  const y = numbers(p, { ...head, stats: poster ? [] : stats, foot });
  recs.forEach((r, i) => {
    const ry = p.bottom - (recs.length - 1 - i) * 62;
    const lw = p.text('Record', M, ry, { px: 34, w: 650, color: p.green });
    const bw = o.weights ? p.text(r.best, W - M, ry, { px: 34, w: 650, align: 'right', max: 380 }) : 0;
    p.text(r.name, M + lw + 22, ry, { px: 34, max: W - M * 2 - lw - bw - 56 });
  });
  const y0 = p.y0, room = y - y0;
  if (poster) {
    const each = Math.min(300, (room - 30) / stats.length), px = Math.min(230, each * 0.72);
    stats.forEach(([label, v, unit], i) => {
      const by = y0 + (room - 30 - each * stats.length) / 2 + each * (i + 1) - each * 0.22;
      const w = p.text(v, M - 6, by, { px, min: 90, w: 700, wide: true, max: W - M * 2 - 280, color: i ? p.ink : p.fire });
      p.text(unit || label.toLowerCase(), M + w + 18, by, { px: Math.round(px * 0.32), min: 40, color: p.ink2, max: W - M * 2 - w - 18 });
    });
  } else if (style === 'muscles') {
    const h = Math.min(room - 44, 1180), w = h * (638 / 1266), gap = 60, k = Math.min(1, (W - M * 2) / (w * 2 + gap));
    const fh = h * k, fw = w * k, x0 = (W - fw * 2 - gap) / 2, fy = y0 + (room - 34 - fh) / 2, most = Math.max(1, ...F.muscles.map((m) => m.sets));
    const lit = Object.fromEntries(F.muscles.map((m) => [m.id, m.sets >= most * 0.5 ? 1 : 0.55]));
    for (const [side, x] of [['Front', x0], ['Back', x0 + fw + gap]]) paintFigure(ctx, side, x, fy, fh, { ink: p.ink, color: p.fire, lit, body: p.hasPhoto ? 1.7 : 1 });
  } else if (style === 'lifts') {
    const space = room - 30, least = 112, fits = Math.max(1, Math.floor(space / least)), over = F.lifts.length > fits, show = F.lifts.slice(0, over ? fits - 1 : fits);
    const rows = show.length + (over ? 1 : 0), k = Math.min(1.35, Math.max(1, space / (rows * least))), row = least * k, z = (n) => Math.round(n * k);
    let ly = y0 + Math.max(0, (space - row * rows) / 2);
    const line = () => p.alpha(0.18, () => { ctx.fillStyle = p.ink; ctx.fillRect(M, ly, W - M * 2, 2); });
    show.forEach((e, i) => {
      if (i) line();
      const right = o.weights ? e.best : count(e);
      const bw = p.text(right, W - M, ly + z(52), { px: z(38), min: 34, w: 650, align: 'right', max: 440 });
      p.text(e.name, M, ly + z(52), { px: z(38), min: 32, w: 600, max: W - M * 2 - bw - 36 });
      if (o.weights) p.text(count(e), M, ly + z(91), { px: z(28), color: p.ink2 });
      if (e.pr) p.text('Record', W - M, ly + z(91), { px: z(28), w: 650, color: p.green, align: 'right' });
      ly += row;
    });
    if (over) { line(); p.text(`${F.lifts.length - show.length} more`, M, ly + z(58), { px: z(32), color: p.ink2 }); }
  }
}

const STYLES = [['muscles', 'Muscles'], ['lifts', 'Exercises'], ['numbers', 'Numbers']];
// In words, the way people write a workout down. My plans can read it back.
export const workoutText = (s, F = workoutFacts(s), weights = true) => [`${F.title}, ${F.when}`, ...(s.exercises || []).map((e) => { const l = working(e), ex = { id: e.exId, ...EXERCISES[e.exId] }; return l.length ? `${ex.name || e.exName}: ${l.map((x) => (weights || cardioOf(e.exId) ? setText(ex, x) : x.timed ? clock(x.seconds || 0) : `${x.reps} reps`)).join(', ')}` : ''; }).filter(Boolean), F.stats({ weights }).map(([l, v, u]) => `${l} ${v}${u ? ` ${u}` : ''}`).join(' · ')].join('\n');
// How tall a sticker each way of showing it needs.
export const factsHeight = (o, F) => (o.style === 'numbers' ? 470 + Math.min(3, F.prs.length) * 62 : o.style === 'lifts' ? Math.min(1500, 420 + F.lifts.length * 118) : 1180);
export function shareWorkout(s) {
  const spec = workoutSpec(s);
  return spec ? openPicture(spec) : toast('Nothing was logged in that workout.', { type: 'danger' });
}
export function workoutSpec(s) {
  const F = workoutFacts(s); if (!F.sets) return null;
  const styles = STYLES.filter(([id]) => id !== 'muscles' || F.muscles.length), kept = state.settings?.picture || {};
  return {
    name: 'workout', title: 'Share your workout', sticker: (o) => factsHeight(o, F), text: (o) => workoutText(s, F, o.weights),
    opts: { style: styles.some(([id]) => id === kept.style) ? kept.style : styles[0][0], weights: kept.weights !== false },
    groups: () => [{ label: 'Show', k: 'style', items: styles }],
    checks: () => (F.vol > 0 ? [['weights', 'Show the weights']] : []),
    change: (o, k) => { if (k === 'style' || k === 'weights') keep({ [k]: o[k] }); },
    // Numbers leave the most of a photo showing; a choice already made stands.
    onPhoto: (o) => { if (!state.settings?.picture?.style) o.style = 'numbers'; },
    draw: (p) => drawFacts(p, F),
  };
}
window.sessionPicture = (id) => {
  const s = everySession().find((x) => x?.id === Number(id));
  if (s) shareWorkout(s);
};
