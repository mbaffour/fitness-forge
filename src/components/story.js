// ═══════════════════════════════════════════
//   FITNESS FORGE — A year (or a month) as a story
//   Full screen (#story-on), one thing at a time, from In review and from Today
//   in January. What there is to say is storyOf() in engine/review.js. It goes
//   on when the person does, never by itself, and each part can be shared.
// ═══════════════════════════════════════════

import { state, formatWeight, weightUnitLabel, toDisplayDist, distUnitLabel, waterSay, climbSay } from '../store.js';
import { isWater } from '../engine/past.js';
import { storyOf, periodOf } from '../engine/review.js';
import { likeOf } from '../engine/graphs.js';
import { EXERCISES } from '../data/exercises.js';
import { reviewOf } from './review.js';
import { getKind } from '../engine/fun.js';
import { muscleFigure } from './analytics.js';
import { exThumbHTML } from './modal.js';
import { setText } from './photo-share.js';
import { icon, spanWord } from './ui.js';
import { cue, countUp } from './feedback.js';
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let T = null;   // { id, l, at, back }
const box = () => document.getElementById('story-on');
const day = (k) => new Date(`${k}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
const far = (m) => { const v = toDisplayDist(m / 1609.344); return v >= 100 ? Math.round(v) : Math.round(v * 10) / 10; };
const setOf = (id, set) => setText({ id, ...EXERCISES[id] }, set);
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 15).toLocaleDateString('en-US', { month: 'long' }));
const big = (n, unit = '') => `<div class="sty-n"><b data-n="${n}">${Number(n).toLocaleString('en-US')}</b>${unit ? `<small>${unit}</small>` : ''}</div>`;

// Each: [a heading, what is under it, what Share opens]
const PART = {
  days: (x) => {
    const on = new Set(x.on), d = new Date(`${x.from}T12:00:00`), n = Math.min(366, x.span), cells = Array.from({ length: n }, (_, i) => { const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; d.setDate(d.getDate() + 1); return `<i class="${on.has(k) ? 'on' : ''}" style="--i:${i}"></i>`; });
    return [`${name()} had`, `${big(x.n, 'active days')}<div class="sty-dots${n < 40 ? ' few' : ''}" aria-hidden="true">${cells.join('')}</div><p>Every dot is a day.</p>`, "shareOpen('calendar')"];
  },
  time: (x) => {
    const h = x.minutes >= 120, peak = x.bars ? Math.max(1, ...x.bars.map((b) => b.n)) : 1, say = [x.workouts && `${x.workouts.toLocaleString('en-US')} workout${x.workouts === 1 ? '' : 's'}`, x.active && `${x.active.toLocaleString('en-US')} ${x.active === 1 ? 'activity' : 'activities'}`].filter(Boolean).join(' and ');
    return ['You were moving for', `${big(h ? Math.round(x.minutes / 60) : x.minutes, h ? 'hours' : 'minutes')}<p>${say}.</p>${x.bars && x.bars.filter((b) => b.n).length > 1 ? `<div class="sty-bars" aria-hidden="true">${x.bars.map((b, i) => `<span class="${i === x.best ? 'on' : ''}"><i style="height:${Math.round((b.n / peak) * 100)}%"></i>${b.label}</span>`).join('')}</div><p>${MONTHS[x.best]} was your busiest month, with ${x.bars[x.best].n} days.</p>` : ''}`];
  },
  lifted: (x) => [`You lifted`, `${big(Number(formatWeight(x.lbs, false).replace(/[^\d.]/g, '')), weightUnitLabel())}${likeOf(x.lbs) ? `<p class="sty-like">That is ${likeOf(x.lbs)}.</p>` : ''}${x.sets ? `<p>One set at a time, ${x.sets.toLocaleString('en-US')} of them.</p>` : ''}`],
  muscles: (x) => ['What you trained most', `<div class="sty-fig" aria-hidden="true">${muscleFigure(x.top[0].id, 'var(--fire)', true)}</div><ol class="sty-list">${x.top.map((m) => `<li><b>${m.label}</b><span>${m.sets.toLocaleString('en-US')} sets</span></li>`).join('')}</ol>`, null, 'muscles'],
  climb: (x) => ['The lift that went up most', `<div class="sty-pic" aria-hidden="true">${exThumbHTML({ id: x.id, ...EXERCISES[x.id] }, 96)}</div><h3>${x.name}</h3><div class="sty-two"><div><span>${day(x.from.date)}</span><b>${setOf(x.id, x.from.set)}</b></div><div class="now"><span>${day(x.to.date)}</span><b>${setOf(x.id, x.to.set)}</b></div></div>${x.records ? `<p>${x.records === 1 ? 'One record' : `${x.records} records`} in all.</p>` : ''}`, `shareOpen('lift','${x.id}')`],
  often: (x) => ['What you did most often', `<div class="sty-pic" aria-hidden="true">${exThumbHTML({ id: x.id, ...EXERCISES[x.id] }, 96)}</div><h3>${x.name}</h3>${big(x.times, 'times')}${x.others.length ? `<p>Then ${x.others.map((l) => l.name).join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p>` : ''}`, null, 'lifts'],
  count: (x) => { const k = getKind(x.kind); return [`You did`, `${big(x.n, k.name.toLowerCase())}${x.high ? `<p class="sty-like">${k.who || 'You'} went up ${climbSay(x.m)}, ${x.high}.</p>` : ''}<p>The most in a day was ${x.day.n.toLocaleString('en-US')}, on ${day(x.day.d)}.</p>`, `count:${x.kind}`]; },
  took: (x) => [x.n === 1 ? 'The challenge you took on' : 'Challenges you took on', `<ol class="sty-list">${x.l.map((c) => `<li><span class="sty-nm"><b>${c.name}</b><small>${c.sub}${c.ch ? `, ${c.ch}` : ''}</small></span><span>${c.val}</span></li>`).join('')}</ol>${x.more ? `<p>And ${x.more} more.</p>` : ''}`, null, 'took'],
  did: (x) => [x.lift ? 'Besides your workouts' : 'What you did', `<ol class="sty-list">${x.l.map((m) => `<li><b>${esc(m.what)}</b><span>${m.n === 1 ? 'once' : `${m.n} times`}${m.grade ? `, up to ${m.grade.g}` : ''}</span></li>`).join('')}</ol><p>${spanWord(x.l.reduce((a, m) => a + m.sec, 0) / 60)} in all${x.more ? `, and ${x.more} more thing${x.more === 1 ? '' : 's'}` : ''}.</p>`],
  moves: (x) => { const names = x.kinds.map((k) => ({ push: 'wheelchair pushes', hand: 'hand cycle rides' }[k] || `${k}s`)), wet = x.kinds.length === 1 && isWater(x.kinds[0]) ? x.kinds[0] : '', [n, u] = wet ? waterSay(wet, x.distM).split(' ') : [far(x.distM), distUnitLabel()], lk = x.long.kind; return ['You covered', `${big(wet ? Number(n.replace(/,/g, '')) : n, u)}<p>In ${x.n} ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}.</p><p>The longest was ${isWater(lk) ? waterSay(lk, x.long.distM) : `${far(x.long.distM)} ${distUnitLabel()}`} on ${day(x.long.day)}, in ${spanWord(x.long.sec / 60)}.</p>${x.climbM >= 300 ? `<p>With ${climbSay(x.climbM)} of climbing.</p>` : ''}`]; },
  end: () => { const r = reviewOf(T.id), n = r.now, li = (v, l) => (v ? `<li><b>${v}</b><span>${l}</span></li>` : ''); return [`That was ${name()}`, `<ul class="sty-list">${li(n.days, 'active days')}${li(n.workouts, 'workouts')}${li(n.minutes >= 120 ? Math.round(n.minutes / 60) : 0, 'hours moving')}${li(r.records.length, r.records.length === 1 ? 'record' : 'records')}${li(n.miles >= 1 ? far(n.miles * 1609.344) : 0, `${distUnitLabel()} covered`)}</ul>`]; },
};
const name = () => periodOf(T.id).name;

function draw() {
  const el = box(); if (!el) return; const x = T.l[T.at], [head, body, share, style] = PART[x.k](x), last = T.at === T.l.length - 1;
  T.share = share || null; T.style = style || 'numbers';
  el.querySelector('.sty-bar').innerHTML = T.l.map((_, i) => `<i class="${i <= T.at ? 'on' : ''}"></i>`).join('');
  el.querySelector('.sty-main').innerHTML = `<div class="sty-part is-${x.k}"><h2 tabindex="-1">${head}<span class="sr-only">, ${T.at + 1} of ${T.l.length}</span></h2>${body}</div>`;
  el.querySelector('.sty-foot').innerHTML = `<button class="btn btn-secondary btn-lg" onclick="storyBy(-1)" ${T.at ? '' : 'disabled'} aria-label="Back">${icon('chevron-left')}</button><button class="btn btn-secondary btn-lg" onclick="storyShare()">Share</button><button class="btn btn-fire btn-lg" onclick="${last ? 'storyShut()' : 'storyBy(1)'}">${last ? 'Done' : 'Next'}</button>`;
  const n = el.querySelector('[data-n]'); if (n) { const to = Number(n.dataset.n); n.dataset.countFrom = '0'; countUp(n, to, { ms: 900, format: (v) => (to % 1 && v === to ? to : Math.round(v)).toLocaleString('en-US') }); }
  el.querySelector('.sty-main').scrollTop = 0; el.querySelector('h2').focus({ preventScroll: true });
}
window.storyBy = (n) => { if (!T) return; const to = T.at + n; if (to < 0 || to >= T.l.length) return; T.at = to; cue('select'); draw(); };
window.storyShare = () => { if (!T) return; if (T.share?.startsWith('count:')) window.shareOpen('count', `${T.share.slice(6)}|${T.id}`); else if (T.share) (T.share.includes("'lift'") ? window.shareOpen('lift', T.l[T.at].id) : window.shareOpen('calendar')); else window.reviewPicture(T.id, T.style); };
window.storyShut = () => { const el = box(); if (!el) return; document.removeEventListener('keydown', keys, true); el.remove(); const b = T?.back; T = null; setTimeout(() => { if (b?.isConnected) b.focus({ preventScroll: true }); }, 0); };   // the page is let go of first
function keys(e) {
  if (document.querySelector('.modal-overlay')) return;   // the picture is on top
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); window.storyShut(); }
  else if (e.key === 'ArrowRight') window.storyBy(1); else if (e.key === 'ArrowLeft') window.storyBy(-1);
}
export const storyParts = (id) => { const r = reviewOf(id); return r ? storyOf(r, r.moves, r.did, r.took, r.counted) : []; };
window.storyOpen = (id) => {
  if (!periodOf(id) || box()) return; const l = storyParts(id); if (!l.length) return;
  T = { id: String(id), l, at: 0, back: document.activeElement };
  const el = document.createElement('div'); el.id = 'story-on'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', `${name()} in review`);
  el.innerHTML = `<div class="sty-top"><div class="sty-bar" aria-hidden="true"></div><button class="sty-x" onclick="storyShut()" aria-label="Close">✕</button></div><div class="sty-main"></div><div class="sty-foot"></div>`;
  document.body.append(el); document.addEventListener('keydown', keys, true);
  let from = null; const main = el.querySelector('.sty-main');
  main.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
  main.addEventListener('pointerup', (e) => { if (!from) return; const dx = e.clientX - from[0], dy = e.clientY - from[1]; from = null; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) window.storyBy(dx < 0 ? 1 : -1); });
  cue('start'); draw();
};
