// ═══════════════════════════════════════════
//   FITNESS FORGE — Fun numbers
//   Progress → Fun numbers: every push-up and squat there has been, what they
//   come to, and how far to the next round number. The sums are engine/fun.js.
// ═══════════════════════════════════════════
import { state, everySession, everyMove, localDateStr, formatWeight, toDisplayDist, distUnitLabel, waterSay, climbSay } from '../store.js';
import * as F from '../engine/fun.js';
import { getChallenge } from '../data/challenges.js';
import { EXERCISES } from '../data/exercises.js';
import { periodOf } from '../engine/review.js';
import { likeOf } from '../engine/graphs.js';
import { isWater } from '../engine/past.js';
import { _internals } from '../engine/gamify.js';
import { exThumbHTML } from './modal.js';
import { pageHeader, sheet, icon } from './ui.js';
import { cue, countUp } from './feedback.js';

const DAY_WORDS = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const today = () => localDateStr(), num = (n) => Math.round(n).toLocaleString('en-US'), pic = (id) => exThumbHTML({ ...EXERCISES[id], id });
const plural = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`, cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const day = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' }) });
const daily = () => [state.challenge, ...(Array.isArray(state.challengesPast) ? state.challengesPast : [])].flatMap((c) => { const d = getChallenge(c?.id); return d?.exId && Array.isArray(c.log) ? [...c.log, ...(c.part && Array.isArray(c.part.s) ? [{ d: c.part.d, n: c.part.s.reduce((a, x) => a + (Number(x) || 0), 0) }] : [])].map((l) => ({ d: l?.d, exId: d.exId, n: l?.n })) : []; });
const rows = () => F.repRows({ sessions: everySession(), daily: daily() });
const span = (id) => { const p = id && id !== 'all' ? periodOf(id) : null; return p ? { from: p.from, to: p.to, name: p.name, id: p.id } : { from: '', to: '9999', name: 'All time', id: 'all' }; };
/** One kind in a period, with what it comes to. Used by the sheet, the picture and the story. */
export function countOf(kind, id = 'all') {
  const k = F.getKind(kind), s = span(id), x = k && F.tell(rows(), kind, { ...s, today: s.id === 'all' ? today() : undefined }); if (!x) return null;
  const m = F.riseOf(kind, x.n, state.profile?.height); return { ...x, kind: k, m, high: F.asHigh(m), name: s.name, id: s.id };
}
export const countedIn = (from, to) => F.countedMost(rows(), from, to, state.profile?.height);
export const topKind = () => F.tellAll(rows()).find((x) => F.getKind(x.k).rise)?.k || F.tellAll(rows())[0]?.k || '';
export const countsIn = (from, to) => F.tellAll(rows(), { from, to });
const rowHTML = (x, id) => { const k = F.getKind(x.k), h = F.asHigh(F.riseOf(x.k, x.n, state.profile?.height)); return `<button class="ex-row" onclick="funOpen('${x.k}','${id}')">${pic(k.ex)}<span class="ex-row-main"><span class="ex-row-name">${k.name}</span><span class="ex-row-sub">${h ? cap(h.say) : `On ${plural(x.days, 'day')}`}</span></span><span class="ex-row-n fun-n">${num(x.n)}</span></button>`; };
export const countRowsHTML = (from, to, id, most = 4) => countsIn(from, to).slice(0, most).map((x) => rowHTML(x, id)).join('');

// ── THE PAGE ────────────────────────────────────────────────────────────────
let _id = 'all';
const stretch = (min) => { const h = Math.round(min / 60), d = Math.floor(h / 24); return d >= 1 ? `${plural(d, 'day')}${h % 24 ? ` and ${plural(h % 24, 'hour')}` : ''}, end to end` : ''; };
const long = (min) => (min >= 120 ? plural(min / 60, 'hour') : `${num(min)} min`);
function together(s, all) {
  const on = (d) => d >= s.from && d < s.to, days = [..._internals.collectDays()].filter(([d]) => on(d)).map(([, d]) => d), sum = (f) => days.reduce((a, d) => a + (Number(f(d)) || 0), 0), out = [];
  const put = (ic, name, val, like = '') => out.push(`<div class="log-row">${EXERCISES[ic] ? pic(ic) : `<span class="ex-thumb log-ic" aria-hidden="true">${icon(ic)}</span>`}<span class="ex-row-main"><span class="ex-row-name">${name}</span>${like ? `<span class="ex-row-sub">${cap(like)}</span>` : ''}</span><span class="ex-row-n fun-n">${val}</span></div>`);
  const up = F.tellAll(all, s).filter((x) => F.getKind(x.k).rise && !F.getKind(x.k).who).reduce((a, x) => a + F.riseOf(x.k, x.n, state.profile?.height), 0), h = F.asHigh(up); if (h) put('mountain-snow', 'Lifting yourself up', climbSay(up), h.say);
  const lbs = sum((d) => d.volume); if (lbs >= 500) put('dumbbell', 'Weight lifted', formatWeight(Math.round(lbs)), likeOf(lbs));
  const min = sum((d) => Math.min(1440, d.moveMin)); if (min >= 30) put('timer', 'Moving', long(min), stretch(min));
  const held = F.tell(all, 'holds', s); if (held && held.n >= 60) put('plank', 'Holding still', held.n >= 7200 ? plural(held.n / 3600, 'hour') : `${num(held.n / 60)} min`, F.asLong(held.n));
  const at = new Map(); for (const x of everyMove()) if (x.distM > 0 && on(localDateStr(new Date(x.t)))) { const g = isWater(x.key) ? x.key : ['run', 'walk', 'hike', 'ruck'].includes(x.key) ? 'foot' : ['ride', 'push', 'hand'].includes(x.key) ? 'wheel' : ''; if (g) at.set(g, (at.get(g) || 0) + x.distM); }
  const dist = (m) => { const v = toDisplayDist(m / 1609.344); return `${v >= 100 ? num(v) : Math.round(v * 10) / 10} ${distUnitLabel()}`; };
  for (const [g, ic, name] of [['foot', 'person-running', 'On foot'], ['wheel', 'person-cycling', 'On wheels'], ['swim', 'person-swimming', 'Swimming'], ['row', 'sailboat', 'Rowing']]) if (at.get(g) >= 100) put(ic, name, isWater(g) ? waterSay(g, at.get(g)) : dist(at.get(g)), F.asFar(at.get(g), g === 'swim'));
  return out.join('');
}
export function renderFun() {
  const t = today(), ids = [['all', 'All time'], [t.slice(0, 4), 'This year'], [t.slice(0, 7), 'This month']]; if (!ids.some(([k]) => k === _id)) _id = 'all';
  const s = span(_id), all = rows(), l = F.tellAll(all, s), sum = together(s, all), none = !l.length && !sum;
  return `${pageHeader('Fun numbers', { sub: 'What all those push-ups and squats come to' })}
  <div class="snd-chips fun-when" role="group" aria-label="Which time">${ids.map(([k, n]) => `<button class="seg-btn${k === _id ? ' active' : ''}" aria-pressed="${k === _id}" onclick="funShow('${k}')">${n}</button>`).join('')}</div>
  ${none ? `<section class="card"><p>${_id === 'all' ? 'Log a workout, and the counting starts. Ten push-ups will do.' : `Nothing to count ${_id.length === 4 ? 'this year' : 'this month'} yet.`}</p><button class="btn btn-fire" style="margin-top:14px" onclick="navigate('train')">See what there is to do</button></section>` : ''}
  ${l.length ? `<section class="card list-card" id="fun-kinds">${l.map((x) => rowHTML(x, _id)).join('')}</section>` : ''}
  ${sum ? `<h2 class="sec-head">All together</h2><section class="card list-card" id="fun-sum">${sum}</section>` : ''}
  ${none ? '' : '<p class="dim fs13 rv-than">Heights are worked out from how tall you are and are rough. Warm-up sets are not counted.</p>'}`;
}
window.funShow = (id) => { _id = id; cue('select'); const el = document.getElementById('page-fun'); if (el) { el.innerHTML = renderFun(); el.querySelector('.fun-when .active')?.focus({ preventScroll: true }); } };

// ── ONE OF THEM ─────────────────────────────────────────────────────────────
const bar = (pct, label) => `<div class="pg-bar" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>`;
const soon = (d) => (d <= 1 ? 'tomorrow, at this pace' : d < 14 ? `about ${d} days at this pace` : d < 60 ? `about ${Math.round(d / 7)} weeks at this pace` : `about ${Math.round(d / 30.4)} months at this pace`);
window.funOpen = (kind, id = 'all') => {
  const x = countOf(kind, id); if (!x) return; const k = x.kind, top = Math.max(...x.week), tile = (v, l) => `<div class="rv-tile"><div class="big-n">${v}</div><div class="big-sub">${l}</div></div>`;
  sheet({ id: 'fun', title: k.name, width: 520, body: `<p class="ch-target ft-sum"><b data-fun="${x.n}">${num(x.n)}</b><span>${x.id === 'all' ? 'in all' : x.name}, on ${plural(x.days, 'day')}</span></p>
    ${x.high ? `<h3 class="brief-h">How high</h3><p class="pg-say">${k.who || 'You'} went up ${climbSay(x.m)} in all, ${x.high.say}.</p>${x.high.next ? `${bar(x.high.next.pct, `On the way to ${x.high.next.name}`)}<p class="dim fs14">Next is ${x.high.next.name}, ${climbSay(x.high.next.left)} more${F.riseOf(kind, 1, state.profile?.height) ? `, or ${plural(Math.ceil(x.high.next.left / F.riseOf(kind, 1, state.profile?.height)), k.one)}` : ''}.</p>` : '<p class="dim fs14">There is nothing higher to stand beside.</p>'}` : ''}
    ${x.next ? `<h3 class="brief-h">${plural(x.next.left, k.one)} to ${num(x.next.goal)}</h3>${bar(x.next.pct, `On the way to ${num(x.next.goal)}`)}${x.next.days ? `<p class="dim fs14">${cap(soon(x.next.days))}.</p>` : ''}` : ''}
    <div class="rv-tiles fun-tiles">${tile(num(x.day.n), `most in a day, ${day(x.day.d)}`)}${x.set ? tile(num(x.set), 'most in one set') : ''}${x.days > 1 ? tile(num(x.n / x.days), 'on a usual day') : ''}</div>
    ${x.days >= 3 ? `<h3 class="brief-h">${x.fav >= 0 ? `${DAY_WORDS[x.fav]} are your day` : 'Day by day'}</h3><div class="sty-bars fun-week" role="img" aria-label="${x.week.map((n, i) => `${DAY_WORDS[i]} ${num(n)}`).join(', ')}">${x.week.map((n, i) => `<span class="${n === top ? 'on' : ''}"><i style="height:${Math.round((n / top) * 100)}%"></i>${'MTWTFSS'[i]}</span>`).join('')}</div>` : ''}`,
    foot: `<button class="btn btn-fire btn-lg w100" onclick="shareOpen('count','${kind}|${x.id}')">Share a picture</button>` });
  const b = document.querySelector('#fun [data-fun]'); if (b) { b.dataset.countFrom = '0'; countUp(b, x.n, { ms: 800, format: num }); }
};
/** On an exercise's page: how many of its kind there have been. */
export function kindRowHTML(id) { const k = F.kindFor(id), x = k && F.tell(rows(), k.id); return x ? `<button class="log-row fun-row" onclick="funOpen('${k.id}')"><span class="ex-row-main"><span class="ex-row-name">${k.name} so far</span><span class="ex-row-sub">Every kind of them together</span></span><span class="ex-row-n fun-n">${num(x.n)}</span>${icon('chevron-right')}</button>` : ''; }
/** At the end of a workout: a round number that was gone past in it. */
export function roundHTML(s) {
  const own = F.repRows({ sessions: [s] }), all = rows(), won = [];
  for (const k of new Set(own.map((r) => r.k))) { if (k === 'holds') continue; const now = F.tell(all, k)?.n || 0, r = F.passed(now - F.tell(own, k).n, now); if (r) won.push([F.getKind(k), r]); }
  const x = won.sort((a, b) => b[1] - a[1])[0]; return x ? `<button class="fun-round" onclick="funOpen('${x[0].id}')"><b>Your ${num(x[1])}th ${x[0].one}</b><span>It was in this one</span></button>` : '';
}
