import { ICONS, EMOJI_ICON } from '../data/icons.js';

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
