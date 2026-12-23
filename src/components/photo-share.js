// ═══════════════════════════════════════════
//   FITNESS FORGE — Pictures to share
//   One dialog and one canvas for every picture the app makes: a workout, a
//   run or walk, the heatmap. The person can put it on a photo of their own,
//   drag and zoom that photo, and save or share the result. Everything is
//   drawn here: the photo is read from the device and never leaves it.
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
//     note     more to say about privacy
// ═══════════════════════════════════════════

import { state, save, formatWeight, weightUnitLabel } from '../store.js';
import { EXERCISES } from '../data/exercises.js';
import { coverCrop } from '../engine/run-tracker.js';
import { estimateOneRepMax } from '../engine/overload.js';
import { paintFigure } from './analytics.js';
import { musclesOf, perHand } from './session-view.js';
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
const sharesFiles = () => { try { return phoneShare(new File([''], 'a.jpg', { type: 'image/jpeg' })); } catch { return false; } };

// ── THE CANVAS ──────────────────────────────────────────────────────────────
// What a draw() gets: the canvas, its size, the choices, the colours and a few
// ways to put type down.
function pen(cv, o, hasPhoto) {
  const f = FRAMES.find((x) => x.id === o.frame) || FRAMES[0], ctx = cv.getContext('2d');
  const css = getComputedStyle(document.documentElement), tok = (n, d) => css.getPropertyValue(n).trim() || d;
  const font = (w, px, wide) => `${w}${wide ? ' semi-expanded' : ''} ${px}px Archivo, system-ui, sans-serif`;
  const p = {
    ctx, o, font, W: f.w, H: f.h, M, top: f.top, bottom: f.h - f.foot, frame: f.id, hasPhoto,
    // Over a photo type is always light; on its own the picture is in the
    // colours of the theme the person chose.
    ...(hasPhoto ? { ink: tok('--photo-ink', 'white'), ink2: tok('--photo-ink-2', 'silver'), fire: tok('--photo-accent', '') || tok('--fire', 'orange'), green: tok('--photo-good', 'green') }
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
  const { ctx, W, H } = p;
  ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
  if (!photo) { if (S.scene) { const h = H * 0.62, w = h * 2.4; ctx.drawImage(S.scene, (W - w) / 2, 0, w, h); } return; }
  const c = coverCrop(photo.src.width, photo.src.height, W, H, photo);
  if (c) ctx.drawImage(photo.src, c.sx, c.sy, c.sw, c.sh, 0, 0, W, H);
}
// White type has to read on any photo: a band at each end, or the whole of it
// when something is drawn across the middle.
export function shade(p, { from = p.H - 520, all = 0 } = {}) {
  if (!p.hasPhoto) return;
  const { ctx, W, H } = p, black = (a) => `rgba(0,0,0,${a})`;
  if (all) { ctx.fillStyle = black(all); ctx.fillRect(0, 0, W, H); }
  const band = (y0, y1, a0, a1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, black(a0)); g.addColorStop(1, black(a1)); ctx.fillStyle = g; ctx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };
  band(0, p.top + 170, 0.6, 0);
  const y = Math.max(0, from - 160);
  band(y, y + 300, 0, 0.62); ctx.fillStyle = black(0.62); ctx.fillRect(0, y + 300, W, H - y - 300);
}
export function heading(p, right = '') {
  p.text('Fitness Forge', M, p.top + 30, { px: 34, w: 700, wide: true });
  if (right) p.text(right, p.W - M, p.top + 30, { px: 30, color: p.ink2, align: 'right', max: 460 });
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
let S = null;   // { spec, o, photo: {src, x, y, zoom} | null, scene, back, overflow }
const cvs = () => document.getElementById('pic-canvas');

function paint() {
  const cv = cvs(); if (!cv || !S) return;
  const p = pen(cv, S.o, !!S.photo || S.spec.ownPhoto === false);
  if (cv.width !== p.W || cv.height !== p.H) { cv.width = p.W; cv.height = p.H; }
  p.ctx.clearRect(0, 0, p.W, p.H);
  background(p, S.photo);
  S.spec.draw(p);
}
let _frame = 0;
const paintSoon = () => { cancelAnimationFrame(_frame); _frame = requestAnimationFrame(paint); };

function bodyHTML() {
  const { spec, o, photo } = S;
  const chip = (k, v, label) => `<button type="button" class="seg-btn${o[k] === v ? ' active' : ''}" aria-pressed="${o[k] === v}" onclick="picSet('${k}','${v}')">${label}</button>`;
  const groups = [...(spec.groups?.(o) || []), { label: 'Shape', k: 'frame', items: FRAMES.map((f) => [f.id, f.label]) }];
  return `${spec.ownPhoto === false ? '' : `
  <div class="pic-photo">
    <button type="button" class="btn btn-secondary pic-pick" onclick="this.nextElementSibling.click()">${photo ? 'Change photo' : 'Add your photo'}</button><input type="file" accept="image/*" onchange="picFile(this)" hidden aria-hidden="true" tabindex="-1">
    ${photo ? '<button type="button" class="sec-link" onclick="picNoPhoto()">Remove</button>' : ''}
  </div>`}
  ${photo ? `<label class="pic-zoom">Zoom<input type="range" min="1" max="3" step="0.02" value="${photo.zoom}" oninput="picZoom(this.value)"></label><p class="dim fs13 pic-hint">Drag the picture to move your photo.</p>` : ''}
  ${groups.map((g) => `<h3 class="brief-h">${g.label}</h3><div class="snd-chips" role="group" aria-label="${g.label}">${g.items.map(([v, l]) => chip(g.k, v, l)).join('')}</div>`).join('')}
  <div class="pic-checks">${(spec.checks?.(o) || []).map(([k, label]) => `<label class="p5-check"><input type="checkbox" ${o[k] ? 'checked' : ''} onchange="picSet('${k}', this.checked)"> ${label}</label>`).join('')}</div>
  <p class="dim fs13">${spec.ownPhoto === false ? 'Your photos stay on this device.' : photo ? 'Your photo stays on this device.' : 'A photo you add stays on this device.'} The picture is made here and nothing is uploaded.${spec.note ? ` ${spec.note}` : ''}</p>`;
}
// The controls are redrawn on every choice; keep the keyboard where it was.
function redraw() {
  const box = document.querySelector('#pic .pic-ctl'); if (!box || !S) return;
  const at = document.activeElement, key = box.contains(at) ? at.getAttribute('onclick') || at.getAttribute('onchange') : null;
  box.innerHTML = bodyHTML();
  if (key) [...box.querySelectorAll('[onclick],[onchange]')].find((x) => (x.getAttribute('onclick') || x.getAttribute('onchange')) === key)?.focus({ preventScroll: true });
  const cv = cvs(); cv.classList.toggle('can-move', !!S.photo);
  if (S.photo) cv.tabIndex = 0; else cv.removeAttribute('tabindex');
  paint();
}

export function openPicture(spec) {
  if (document.getElementById('pic')) closePicture();
  const kept = state.settings?.picture?.frame;
  S = { spec, o: { frame: FRAMES.some((f) => f.id === kept) ? kept : 'portrait', ...spec.opts }, photo: null, back: document.activeElement, overflow: document.body.style.overflow };
  const el = document.createElement('div');
  el.id = 'pic'; el.className = 'modal-overlay pic-ov';
  el.innerHTML = `<div class="modal pic" role="dialog" aria-modal="true" aria-labelledby="pic-title">
    <div class="modal-head"><h2 class="modal-title" id="pic-title">${spec.title}</h2><button class="modal-close" aria-label="Close" onclick="picClose()">✕</button></div>
    <div class="modal-body">
      <div class="pic-stage"><canvas id="pic-canvas" role="img" aria-label="Preview of the picture"></canvas></div>
      <div class="pic-ctl"></div>
    </div>
    <div class="pic-foot"><button class="btn btn-fire btn-lg w100" onclick="picSave()">${sharesFiles() ? 'Share picture' : 'Save picture'}</button></div>
  </div>`;
  el.addEventListener('click', (e) => { if (e.target === el) closePicture(); });
  el.addEventListener('keydown', onKey);
  document.body.appendChild(el);
  document.body.style.overflow = 'hidden';
  movable(cvs());
  redraw();
  el.querySelector('.modal-close').focus({ preventScroll: true });
  if (getComputedStyle(document.documentElement).getPropertyValue('--scene').trim()) {
    const img = new Image(), mine = S;
    img.onload = () => { if (S === mine) { S.scene = img; paint(); } };
    img.src = `src/scenes/${document.documentElement.dataset.theme}.svg`;
  }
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
  if (e.target === cvs() && S?.photo && /^Arrow/.test(e.key)) {
    e.preventDefault();
    nudge({ ArrowLeft: 0.04, ArrowRight: -0.04 }[e.key] || 0, { ArrowUp: 0.04, ArrowDown: -0.04 }[e.key] || 0);
  }
  if (e.key !== 'Tab') return;
  const f = [...e.currentTarget.querySelectorAll('button, input, [tabindex]')].filter((x) => !x.disabled && !x.hidden && x.offsetParent !== null);
  if (!f.length) return;
  if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
}
const clamp01 = (n) => Math.min(1, Math.max(0, n));
function nudge(dx, dy) { S.photo.x = clamp01(S.photo.x - dx); S.photo.y = clamp01(S.photo.y - dy); paintSoon(); }
// Drag moves the photo under the type. x and y are where the crop sits in the
// room there is, 0 to 1, so a photo with no room that way simply does not move.
function movable(cv) {
  let at = null;
  cv.addEventListener('pointerdown', (e) => { if (!S?.photo) return; at = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch { /* already gone */ } });
  cv.addEventListener('pointermove', (e) => {
    if (!at || !S?.photo) return;
    const { src } = S.photo, k = cv.width / cv.clientWidth, c = coverCrop(src.width, src.height, cv.width, cv.height, S.photo), s = cv.width / c.sw;
    const roomX = (src.width - c.sw) * s, roomY = (src.height - c.sh) * s;
    nudge(roomX > 1 ? (e.clientX - at[0]) * k / roomX : 0, roomY > 1 ? (e.clientY - at[1]) * k / roomY : 0);
    at = [e.clientX, e.clientY];
  });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { at = null; });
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
window.picNoPhoto = () => { if (S) { S.photo = null; redraw(); document.querySelector('#pic .pic-pick')?.focus({ preventScroll: true }); } };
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
    S.photo = { src, x: 0.5, y: 0.5, zoom: 1 };
    if (first) S.spec.onPhoto?.(S.o);
    redraw();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that photo. Try a JPEG or PNG.', { type: 'danger' }); };
  img.src = url;
};
window.picSave = () => {
  const cv = cvs(); if (!cv || !S) return;
  paint();
  const name = S.spec.name;
  cv.toBlob((blob) => {
    if (!blob) return toast('Could not make the picture.', { type: 'danger' });
    const d = new Date(), n2 = (n) => String(n).padStart(2, '0');
    deliver(blob, `fitness-forge-${name}-${d.getFullYear()}-${n2(d.getMonth() + 1)}-${n2(d.getDate())}.jpg`);
  }, 'image/jpeg', 0.92);
};
function keep(change) { state.settings = { ...state.settings, picture: { ...(state.settings?.picture || {}), ...change } }; save(); }

// ── A WORKOUT ───────────────────────────────────────────────────────────────
const working = (e) => (e?.sets || []).filter((x) => x?.completed && !x.warmup);
// The set worth showing: heaviest by estimated max, else longest, else most reps.
export function bestSet(sets) {
  const score = (x) => (x.timed ? x.seconds || 0 : x.weight > 0 ? 1e4 + (estimateOneRepMax(x.weight, x.reps) || x.weight) : x.reps || 0);
  return sets.reduce((a, x) => (!a || score(x) > score(a) ? x : a), null);
}
const clock = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.round(s)} s`);
export function setText(ex, x) {
  if (!x) return '';
  if (x.timed) return `${x.weight > 0 ? `${formatWeight(x.weight)} · ` : ''}${clock(x.seconds || 0)}`;
  return x.weight > 0 ? `${formatWeight(x.weight)}${ex && perHand(ex) ? '/hand' : ''} × ${x.reps}` : `${x.reps} reps`;
}

export function workoutFacts(s) {
  const prs = new Set(s.prExIds || []);
  const lifts = (s.exercises || []).map((e) => {
    const sets = working(e), ex = EXERCISES[e.exId] ? { id: e.exId, ...EXERCISES[e.exId] } : null;
    return { id: e.exId, name: ex?.name || e.exName || e.exId, n: sets.filter((x) => !x.drop).length || sets.length, reps: sets.reduce((a, x) => a + (x.timed ? 0 : x.reps || 0), 0), best: setText(ex, bestSet(sets)), pr: prs.has(e.exId) };
  }).filter((e) => e.n);
  const sum = (k) => lifts.reduce((a, e) => a + e[k], 0);
  const muscles = musclesOf(lifts.map((e) => ({ id: e.id, sets: e.n })));
  const F = { title: s.workoutLabel || 'Workout', when: new Date(s.date).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }), sub: muscles.slice(0, 4).map((m, i) => (i ? m.label.toLowerCase() : m.label)).join(', '), min: Number(s.durationMinutes) || 0, vol: Number(s.totalVolume) || 0,
           sets: sum('n'), reps: sum('reps'), lifts, prs: lifts.filter((e) => e.pr), muscles };
  F.stats = (o) => [o.weights && F.vol > 0 ? ['Lifted', formatWeight(F.vol, false), weightUnitLabel()] : F.reps > 0 ? ['Reps', F.reps.toLocaleString()] : null, [F.sets === 1 ? 'Set' : 'Sets', String(F.sets)], F.min > 0 ? ['Time', String(F.min), 'min'] : null].filter(Boolean);
  return F;
}

// Muscles, exercises or numbers, for anything with these facts: a workout, or
// a month of them.
//   F: { title, sub, when, stats: (opts) => [[label, value, unit]], muscles,
//        prs: [{ name, best }], lifts: [{ name, n, best, pr, unit? }] }
export function drawFacts(p, F) {
  const { ctx, W, o } = p, style = o.style, stats = F.stats(o), count = (e) => `${e.n} ${e.unit || 'set'}${e.n === 1 ? '' : 's'}`;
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
  const y0 = p.top + 90, room = y - y0;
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
export function shareWorkout(s) {
  const F = workoutFacts(s);
  if (!F.sets) return toast('Nothing was logged in that workout.', { type: 'danger' });
  const styles = STYLES.filter(([id]) => id !== 'muscles' || F.muscles.length), kept = state.settings?.picture || {};
  openPicture({
    name: 'workout', title: 'Share your workout',
    opts: { style: styles.some(([id]) => id === kept.style) ? kept.style : styles[0][0], weights: kept.weights !== false },
    groups: () => [{ label: 'Show', k: 'style', items: styles }],
    checks: () => (F.vol > 0 ? [['weights', 'Show the weights']] : []),
    change: (o, k) => { if (k === 'style' || k === 'weights') keep({ [k]: o[k] }); },
    // Numbers leave the most of a photo showing; a choice already made stands.
    onPhoto: (o) => { if (!state.settings?.picture?.style) o.style = 'numbers'; },
    draw: (p) => drawFacts(p, F),
  });
}
window.sessionPicture = (id) => {
  const s = (state.sessions || []).find((x) => x?.id === Number(id));
  if (s) shareWorkout(s);
};
