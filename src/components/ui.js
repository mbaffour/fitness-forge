// ═══════════════════════════════════════════
//   FITNESS FORGE — Shared UI Helpers
//   Tiny pure-function render helpers so pages
//   stop hand-rolling markup + inline styles.
//   Import what you need; everything returns an
//   HTML string.
// ═══════════════════════════════════════════

import { MUSCLE_GROUPS } from '../data/exercises.js';
import { ICONS, EMOJI_ICON } from '../data/icons.js';
import { cue, reducedMotion } from './feedback.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Close a dialog the way it opened. It stops being the dialog at once (no id, not
// focusable), so nothing that asks "is it open?" has to know about the 160 ms.
export function leave(el) {
  if (!el) return;
  if (reducedMotion()) { el.remove(); return; }
  el.removeAttribute('id');
  el.inert = true;
  el.classList.add('is-leaving');
  setTimeout(() => el.remove(), 170);
}

// On a phone a sheet follows the finger down and closes when let go past a
// quarter of it, or on a flick. From its head, or from a body already at its top.
function _pull(el) {
  const card = el.querySelector('.sheet'), body = el.querySelector('.modal-body');
  let y0 = 0, x0 = 0, dy = 0, t0 = 0, on = null;     // null: not decided yet
  card.addEventListener('touchstart', (e) => {
    on = e.touches.length === 1 && matchMedia('(max-width: 768px)').matches && !e.target.closest('input, textarea, select, canvas, [data-hold], .rt-map') && (!body.contains(e.target) || body.scrollTop <= 0) ? null : false;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; t0 = e.timeStamp;
  }, { passive: true });
  card.addEventListener('touchmove', (e) => {
    if (on === false) return;
    const y = e.touches[0].clientY - y0;
    if (on === null) { if (Math.hypot(y, e.touches[0].clientX - x0) < 8) return; on = y > 0 && y > Math.abs(e.touches[0].clientX - x0); if (!on) return; y0 = e.touches[0].clientY; }
    dy = Math.max(0, e.touches[0].clientY - y0); if (e.cancelable) e.preventDefault();
    card.style.animation = 'none'; card.style.transition = 'none'; card.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  const end = (e) => {
    if (on !== true) return; on = false;
    if (e.type === 'touchend' && (dy > card.offsetHeight / 4 || (dy > 40 && dy / (e.timeStamp - t0) > 0.5))) { card.style.setProperty('--from', `${dy}px`); card.style.animation = ''; card.style.transform = ''; el._close(); return; }
    card.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)'; card.style.transform = '';
  };
  card.addEventListener('touchend', end); card.addEventListener('touchcancel', end);
}

// A dialog: a sheet from the bottom on a phone, a card on a desktop. Focus goes
// in, stays in, and returns to what opened it; Escape and the backdrop close it.
// `foot` stays in view under a body that scrolls.
export function sheet({ id, title, body = '', foot = '', width = 480, cls = '', onClose = null }) {
  document.getElementById(id)?._close?.();
  const el = document.createElement('div'), back = document.activeElement, overflow = document.body.style.overflow;
  el.id = id; el.className = `modal-overlay sheet-ov ${cls}`;
  el.innerHTML = `<div class="modal sheet" style="max-width:${width}px" role="dialog" aria-modal="true" aria-labelledby="${id}-t">
    <div class="modal-head"><h2 class="modal-title" id="${id}-t">${title}</h2><button class="modal-close" aria-label="Close" onclick="closeSheet('${id}')">✕</button></div>
    <div class="modal-body">${body}</div>${foot ? `<div class="sheet-foot">${foot}</div>` : ''}</div>`;
  el._close = () => {
    if (!el.id) return;
    document.removeEventListener('keydown', esc, true);
    leave(el); document.body.style.overflow = overflow; onClose?.();
    if (back?.isConnected) back.focus?.({ preventScroll: true });
  };
  el.addEventListener('click', (e) => { if (e.target === el) el._close(); });
  // On the document, because redrawing the body can take the focused button away
  // and leave the keys going nowhere. Only the dialog on top answers.
  const esc = (e) => {
    if (e.key !== 'Escape' || [...document.querySelectorAll('.modal-overlay:not(.is-leaving)')].at(-1) !== el) return;
    e.preventDefault(); e.stopPropagation(); el._close();
  };
  document.addEventListener('keydown', esc, true);
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...el.querySelectorAll('button, input, select, textarea, a[href], [tabindex]')].filter((x) => !x.disabled && !x.hidden && x.tabIndex >= 0 && x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  });
  _pull(el);
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  el.querySelector('.modal-close').focus({ preventScroll: true });
  return el;
}
// How much of the screen the keyboard covers. A phone lays it over the page, so
// anything resting on the bottom edge has to be told.
if (typeof window !== 'undefined' && window.visualViewport) {
  const fit = () => { const v = visualViewport, k = v.scale > 1.05 ? 0 : Math.max(0, innerHeight - v.height - v.offsetTop); document.documentElement.style.setProperty('--kb', `${k > 80 ? Math.round(k) : 0}px`); };
  visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit);
}
if (typeof window !== 'undefined') window.closeSheet = (id) => document.getElementById(id)?._close?.();

// A ring of 60 ticks, like a watch bezel: a quarter turn reads as fifteen
// without counting. The ticks are a mask, so the arc under it stays one stroke.
// "Are you sure?", in the app's own dialog. `text` starts with the question; what
// follows it is the small print. → a promise of true or false.
export function sure(text, yes = 'Delete') {
  return new Promise((done) => {
    const [, q, more] = /^(.*?\?)\s*(.*)$/s.exec(text) || [null, text, ''];
    let said = false;
    window._sureYes = () => { said = true; window.closeSheet('sure'); };
    sheet({ id: 'sure', title: esc(q), width: 400, body: more ? `<p>${esc(more)}</p>` : '', onClose: () => done(said),
      foot: `<div class="sure-acts"><button class="btn btn-secondary btn-lg" onclick="closeSheet('sure')">Cancel</button><button class="btn btn-danger btn-lg" onclick="_sureYes()">${esc(yes)}</button></div>` });
  });
}

export const tickMask = (id) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="240"><circle cx="120" cy="120" r="108" fill="none" stroke="#fff" stroke-width="24" pathLength="300" stroke-dasharray="1.8 3.2" stroke-dashoffset="0.9" transform="rotate(-90 120 120)"/></mask>`;

// Page header block (eyebrow label + title + optional subtitle).
export function pageHeader(title, { eyebrow = '', sub = '' } = {}) {
  return `
<div class="page-header">
  ${eyebrow ? `<div class="label mb-2">${esc(eyebrow)}</div>` : ''}
  <h1 class="display page-title">${esc(title)}</h1>
  ${sub ? `<div class="page-sub">${sub}</div>` : ''}
</div>`;
}

// Section header with the design-system underline rule (::after draws the line).
// A photographic backdrop layer. Absolutely positioned, so the element it is
// dropped into MUST be `position: relative` — without that every layer escapes
// to the page box and they stack over the whole screen. `onerror` strips the
// layer so an offline load or a blocked host falls back to the flat surface
// rather than a broken image.
export function photoLayer(src, alt = '') {
  if (!src) return '';
  return `<span class="fx-photo"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy"
    decoding="async" onerror="this.closest('.fx-photo')?.remove()"></span>`;
}

// ── A DAY AND A TIME, SAID ONE WAY ──
// Every list uses these: "Today", "Yesterday", "Tue, Dec 22" (with the year once
// it is another one), and the clock the phone itself uses. A date-only key is a
// local day, never midnight in London.
const _day = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d));
export function dayWord(d) {
  const x = _day(d); if (!Number.isFinite(x.getTime())) return '';
  const now = new Date(), mid = (t) => new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime(), ago = Math.round((mid(now) - mid(x)) / 864e5);
  if (ago === 0) return 'Today'; if (ago === 1) return 'Yesterday';
  return x.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', ...(x.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}
// "23:10" or a moment → "11:10 PM", or "23:10" where that is how it is written.
export function clockWord(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(typeof t === 'string' ? t : ''), x = m && !/T/.test(t) ? new Date(2020, 0, 1, +m[1], +m[2]) : new Date(t);
  return Number.isFinite(x.getTime()) ? x.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
}
// 455 → "7h 35m"
export const spanWord = (min) => { const m = Math.max(0, Math.round(min || 0)), h = Math.floor(m / 60); return h ? `${h}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m} min`; };

export function sectionHead(label, note = '') {
  return `<div class="sec-head">${esc(label)}${note ? `<i class="sec-note">${esc(note)}</i>` : ''}</div>`;
}

// Generic card. `accent` adds the fire left-border; `pad` overrides padding.
export function card(inner, { accent = false, cls = '', style = '' } = {}) {
  return `<div class="card${accent ? ' card--active' : ''} ${cls}" ${style ? `style="${style}"` : ''}>${inner}</div>`;
}

// Compact stat tile. tone: fire | green | steel | ember.
export function statTile(value, label, { tone = 'fire', onClick = '' } = {}) {
  return `
<div class="stat s-${tone}" ${onClick ? `style="cursor:pointer" onclick="${onClick}"` : ''}>
  <div class="label">${esc(label)}</div>
  <div class="stat-val" style="font-size:1.75rem">${value}</div>
</div>`;
}

// Segmented control. items: [{id,label}], active id, and a JS onclick template
// where `%` is replaced by the item id (e.g. "window.setMode('%')").
export function segGroup(items, activeId, onClickTpl) {
  return `<div class="seg">${items.map(it => {
    const on = it.id === activeId ? ' active' : '';
    const oc = onClickTpl.replace(/%/g, it.id);
    return `<button class="seg-btn${on}" onclick="${oc}">${esc(it.label)}</button>`;
  }).join('')}</div>`;
}

// Hub sub-tabs (bottom-border style).
export function hubTabs(items, activeId, onClickTpl) {
  return `<div class="hub-tabs">${items.map(it => {
    const on = it.id === activeId ? ' active' : '';
    const oc = onClickTpl.replace(/%/g, it.id);
    return `<button class="hub-tab${on}" onclick="${oc}">${it.icon ? `<span>${it.icon}</span>` : ''}${esc(it.label)}</button>`;
  }).join('')}</div>`;
}

// Primary CTA.
export function primaryBtn(label, onClick, { size = 'lg', cls = '' } = {}) {
  return `<button class="btn btn-fire btn-${size} ${cls}" onclick="${onClick}">${label}</button>`;
}

// Single muscle-group color chip (consolidated helper — replaces the two
// near-identical copies previously in pages.js and overload-mode.js).
export function muscleChip(groupId) {
  const g = MUSCLE_GROUPS.find(m => m.id === groupId);
  if (!g) return '';
  return `<span class="muscle-chip" style="--chip:${g.color}">${esc(g.label)}</span>`;
}

export function chipRow(groupIds = []) {
  return `<div class="flex f-wrap gap-1">${groupIds.map(muscleChip).join('')}</div>`;
}

// Empty / zero-state block.
export function emptyState(icon, msg, cta = '') {
  return `<div class="card tc p-6"><div style="font-size:2.5rem;margin-bottom:12px">${icon}</div><div class="dim fs13">${msg}</div>${cta ? `<div class="mt-4">${cta}</div>` : ''}</div>`;
}

// ── SHARED TOAST ──
// One transient bottom toast for lightweight confirmations. Rich celebration
// cards (PR / session summary) stay bespoke; this replaces the ad-hoc inline
// toasts. type: 'fire' (default) | 'green' | 'danger'.
// `action: { label, fn }` adds one button (Undo, Finish…). Such a toast stays
// longer and takes taps; `focus` moves the keyboard to it when it is the
// answer to what the person just pressed.
export function toast(msg, { type = 'fire', ms, action = null, focus = false } = {}) {
  let t = document.getElementById('forge-toast');
  if (!t) { t = document.createElement('div'); t.id = 'forge-toast'; t.className = 'forge-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.dataset.type = type;
  t.textContent = msg;
  t.classList.toggle('has-action', !!action);
  if (action) {
    document.querySelectorAll('.pr-toast').forEach((x) => x.remove());   // same spot; the one with a button wins
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
    b.onclick = () => { hideToast(); action.fn(); };
    t.append(b);
    if (focus) b.focus({ preventScroll: true });
  }
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(t._hideTimer);
  t._hideTimer = setTimeout(hideToast, ms ?? (action ? 6000 : 3000));
}
// There before it has anything to say: a screen reader does not read out a
// message box that arrives with its message.
if (typeof document !== 'undefined' && document.body) { const t = document.createElement('div'); t.id = 'forge-toast'; t.className = 'forge-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
/** Take the message down now: whatever its button was about is over. */
export function hideToast() {
  const t = document.getElementById('forge-toast');
  if (!t) return;
  clearTimeout(t._hideTimer);
  t.classList.remove('show');
  const b = t.querySelector('button');
  if (b) { b.onclick = null; b.tabIndex = -1; }
}
if (typeof window !== 'undefined') window.forgeToast = toast;

// ── ICONS ────────────────────────────────────────────────────────────────────
// One monochrome icon language (Lucide, ISC — see src/data/icons.js) instead
// of colour emoji, which render differently on every platform, carry colour
// that means nothing in a one-accent design, and read as generated.
//
// The source keeps emoji as compact markers of meaning; the iconizer swaps
// each mapped one for its icon as content reaches the page — every page,
// overlay, toast and celebration, including ones written later — rather than
// editing ~650 call sites by hand. The original emoji stays inside the icon,
// hidden, so textContent comparisons (live counters re-check their text every
// tick) still match and nothing re-renders in a loop.
export function iconSVG(name) {
  const body = ICONS[name];
  return body ? `<svg class="ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>` : '';
}
export const icon = (name) => (ICONS[name] ? `<span class="ico" data-icon="${name}">${iconSVG(name)}</span>` : '');

const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A mapped base character, then any presentation selector, gender ZWJ suffix
// (🏋️‍♂️) or skin tone that belongs to it.
const EMO_SRC = `(?:${Object.keys(EMOJI_ICON).sort((a, b) => b.length - a.length).map(reEsc).join('|')})(?:️|‍[♀♂]️?|[\u{1F3FB}-\u{1F3FF}])*`;
const EMO_RE = new RegExp(EMO_SRC, 'gu');
const EMO_TEST = new RegExp(EMO_SRC, 'u');
const MODS = /[️‍♀♂\u{1F3FB}-\u{1F3FF}]/gu;
const SKIP = 'script,style,textarea,title,svg,.ico,[data-no-icons]';

function iconizeText(node) {
  const t = node.data;
  if (!t || !EMO_TEST.test(t)) return;
  const p = node.parentElement;
  if (!p || p.closest(SKIP)) return;
  // An <option> can only hold text: drop the emoji, keep the words.
  if (p.closest('option,select')) { node.data = t.replace(EMO_RE, '').replace(/^\s+/, ''); return; }
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const m of t.matchAll(EMO_RE)) {
    if (m.index > last) frag.append(t.slice(last, m.index));
    const name = EMOJI_ICON[m[0].replace(MODS, '')];
    const span = document.createElement('span');
    span.className = 'ico';
    span.dataset.icon = name;
    span.innerHTML = `${iconSVG(name)}<span class="ico-t">${m[0]}</span>`;
    frag.append(span);
    last = m.index + m[0].length;
  }
  if (last < t.length) frag.append(t.slice(last));
  node.replaceWith(frag);
}
export function iconize(root) {
  if (!root) return;
  if (root.nodeType === 3) return iconizeText(root);
  if (root.nodeType !== 1 || root.closest?.(SKIP)) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (EMO_TEST.test(n.data)) hits.push(n);
  hits.forEach(iconizeText);
}
let _iconObserver = null;
export function startIconizer() {
  if (_iconObserver || typeof MutationObserver === 'undefined') return;
  iconize(document.body);
  // Callbacks run as microtasks, before the browser paints, so an emoji is
  // never seen and then replaced.
  _iconObserver = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') iconizeText(r.target);
      else r.addedNodes.forEach((n) => (n.isConnected ? iconize(n) : null));
    }
  });
  _iconObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
}

// ── HOLD TO CONFIRM ──────────────────────────────────────────────────────────
// Ending a run or a workout is one tap away from a sweaty thumb, and the
// browser's confirm() box that guarded it froze the page (GPS and clock with
// it) and asked for aim. A button with data-hold="fn" fills while it is held
// and calls window.fn(t0) once full, where t0 is when the press BEGAN, so the
// hold never adds time to a finish. A plain tap, or Enter/Space, changes
// nothing: it offers the same action as a button in a toast, for anyone who
// cannot hold.
export const HOLD_MS = 650;
const HOLD_SEL = '[data-hold]';
let _hold = null;
function endHold() { if (!_hold) return; clearTimeout(_hold.t); _hold.b.classList.remove('is-holding'); _hold = null; }
export function startHolds() {
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.(HOLD_SEL);
    if (!b || e.button > 0 || b.disabled) return;
    endHold();
    const t0 = Date.now();
    b._held = false;
    b.classList.add('is-holding');
    _hold = { b, id: e.pointerId, t: setTimeout(() => { endHold(); if (!b.isConnected || b.dataset.hold == null) return; b._held = true; hideToast(); cue('select'); window[b.dataset.hold]?.(t0); }, HOLD_MS) };
  });
  const cancel = (e) => { if (_hold && e.pointerId === _hold.id) endHold(); };
  document.addEventListener('pointerup', cancel);
  document.addEventListener('pointercancel', cancel);
  document.addEventListener('pointermove', (e) => {
    if (!_hold || e.pointerId !== _hold.id) return;
    const r = _hold.b.getBoundingClientRect();          // sliding off lets go
    if (e.clientX < r.left - 12 || e.clientX > r.right + 12 || e.clientY < r.top - 12 || e.clientY > r.bottom + 12) endHold();
  });
  document.addEventListener('contextmenu', (e) => { if (e.target.closest?.(HOLD_SEL)) e.preventDefault(); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.(HOLD_SEL);
    if (!b) return;
    if (b._held) { b._held = false; return; }           // the click that ends a completed hold
    const fn = b.dataset.hold;
    toast(b.dataset.holdAsk || 'Hold the button to confirm', { action: { label: b.dataset.holdYes || 'Confirm', fn: () => { if (b.isConnected && b.dataset.hold === fn) window[fn]?.(Date.now()); } }, focus: e.detail === 0 });
  });
}

// ── SLIDING TAB INDICATOR ────────────────────────────────────────────────────
// The active mark travels from the old tab to the new one, so the eye follows
// the change. Pages re-render their tab rows from scratch, so the old position
// is measured on the tap and the new mark is animated from there (transform
// only). The selection itself is already committed: interrupting this changes
// nothing.
const SLIDE_SEL = '.hub-tab, .hub-group, .seg-btn';
const rowSig = (row) => [...row.children].map((c) => c.textContent.trim()).join('|');
export function startSliders() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.(SLIDE_SEL);
    const row = b?.parentElement, was = row?.querySelector(':scope > .active');
    if (!was || was === b || reducedMotion() || row.querySelectorAll(':scope > .active').length > 1) return;
    const at = (el, box) => { const r = el.getBoundingClientRect(), o = box.getBoundingClientRect(); return { x: r.left - o.left + box.scrollLeft, y: r.top - o.top, w: r.width }; };
    const from = at(was, row), sig = rowSig(row), cls = row.classList[0];
    requestAnimationFrame(() => {
      const next = [...document.getElementsByClassName(cls)].find((r) => r.offsetParent && rowSig(r) === sig);
      const now = next?.querySelector(':scope > .active');
      if (!now) return;
      const to = at(now, next);
      if (Math.abs(to.x - from.x) < 1 && Math.abs(to.y - from.y) < 1) return;
      try {
        now.animate([{ transformOrigin: '0 50%', transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scaleX(${from.w / to.w})` }, { transformOrigin: '0 50%', transform: 'none' }],
          { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::after' });
      } catch { /* no pseudo-element animation: it simply appears */ }
    });
  }, true);
}
