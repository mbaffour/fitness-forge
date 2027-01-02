// ═══════════════════════════════════════════
//   FITNESS FORGE — Fasting
//   Log → Fasting: one fast at a time against the clock, a weekly plan of low
//   days (5:2), and every fast there has been.
// ═══════════════════════════════════════════

import { there, nowAt, clockAt, onDay } from '../engine/zones.js';
import { state, save, startFast, endFast, cancelFast, moveFastStart, updateFast, removeFast, addFast, keepFast, noLowDays, fastWaits, healthNow, setHealth, LOW_KCAL, nutritionDay, localDateStr } from '../store.js';
import { initDailyChart } from './charts.js';
import { pageHeader, sheet, toast, sure, tickMask, dayWord, clockWord, spanWord } from './ui.js';
import { dawnPageHTML, dawnRing, dawnLine, dawnLinkHTML } from './dawn.js';
import { cue } from './feedback.js';

const PROTOCOLS = [
  { id: '12:12', fastHours: 12 },
  { id: '16:8',  fastHours: 16 },
  { id: '18:6',  fastHours: 18 },
  { id: '20:4',  fastHours: 20 },
  { id: 'OMAD',  fastHours: 23, name: 'One meal' },
  { id: '5:2',   fastHours: 0, weekly: true },
];
const R = 108, C = 2 * Math.PI * R, H = 36e5, HOLD = 'fastEndNow';
let _sel = null, _n = 20;
// For somebody light for their height only the shorter ones; under 18 none is started.
const young = () => ['young', 'baby'].includes(noLowDays()), mine = () => (noLowDays() ? PROTOCOLS.filter((p) => p.fastHours && p.fastHours <= 16) : PROTOCOLS);
const byId = (id) => PROTOCOLS.find((p) => p.id === id);
const nameOf = (id) => byId(id)?.name || id;
// The one used last, until another is picked.
const picked = () => { const p = _picked(), l = mine(); return l.includes(p) && (_sel || state.fastingLog.length || !noLowDays()) ? p : l[0]; };
const _picked = () => byId(_sel) || (!state.fastingLog.length && state.settings.fasting52Days?.length ? byId('5:2') : byId(state.fastingLog[0]?.protocol)) || byId('16:8');
const refresh = () => window.refreshCurrentPage?.();
const small = (w) => w.replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase());
// "today at 11:00 AM", "tomorrow at …", "Tue, Dec 22 at …"
const iso = (t) => new Date(t).toISOString();
const at = (t) => `${localDateStr(iso(t)) === localDateStr(new Date(nowAt() + 864e5)) ? 'tomorrow' : small(dayWord(iso(t)))} at ${clockWord(t)}`;
const hours = (f) => (Number(f.actualHours) || 0) * 60;

// ── THE PAGE ────────────────────────────────────────────────────────────────
export function renderFasting() {
  return `${pageHeader('Fasting')}<div class="dy-cols"><div class="dy-col">${state.activeFast ? ateHTML() + runningHTML() : young() ? youngHTML() : fastWaits() ? waitsHTML() : dawnPageHTML() || idleHTML()}${factsHTML()}</div><div class="dy-col">${chartHTML()}${historyHTML()}</div></div>
<p class="dim fs13 fa-care">Fasting is not for everyone. Under 18, pregnant, on medicine for diabetes, or if eating has ever been a struggle: ask a doctor first.</p>`;
}
// ── A FAST AND THE FOOD LOG ─────────────────────────────────────────────────
// Food logged while one is running ends it, or it was not a fast any more. A
// black coffee does not count, nor a dinner written down after the button was pressed.
const LITTLE = 50, AFTER = 36e5;
export const fastOn = () => state.activeFast;
export function fastAte() {
  const f = state.activeFast; if (!f) return null;
  const t0 = Date.parse(f.startTime), from = Math.max(t0 + AFTER, (f.ok || 0) + 6e4), first = localDateStr(iso(t0)); let at = null;
  for (const d of state.nutritionLog) if (d?.date >= first) for (const e of d.entries || []) {
    const m = /^(\d{1,2}):(\d{2})\s*([AP])M$/i.exec(e?.time || ''); if (!m || !(Number(e.calories) >= LITTLE)) continue;
    const t = onDay(d.date, `${String((+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0)).padStart(2, '0')}:${m[2]}`);
    if (t >= from && t <= Date.now() && (!at || t < at)) at = t;
  }
  return at && { t: at };
}
const ateHTML = () => { const e = fastAte(); return e ? `<section class="card nudge fast-ate"><div><h2>Did you stop at ${clockWord(e.t)}?</h2><p>You logged food then, ${spanWord((e.t - Date.parse(state.activeFast.startTime)) / 6e4)} into this fast.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="fastEndNow(${e.t})">End it at ${clockWord(e.t)}</button><button class="sec-link" onclick="fastKeep(${e.t})">Still fasting</button></div></section>` : ''; };
window.fastKeep = (t) => { keepFast(t); cue('select'); refresh(); };
// Until when to eat, after a fast that has ended: null once that has passed.
function eatUntil() { const l = state.fastingLog[0], p = l && byId(l.protocol); if (!l?.endTime || !p?.fastHours || state.activeFast) return null; const t = Date.parse(l.endTime) + (24 - p.fastHours) * H; return t > Date.now() && Date.parse(l.endTime) <= Date.now() ? t : null; }
/** The row on Log for a day, or null for someone who does not fast. */
export function fastLine(d) {
  const f = state.activeFast, open = "navigate('fasting')";
  if (d === localDateStr() && f) { const x = now(); return { name: 'Fasting', sub: fastAte() ? `You logged food at ${clockWord(fastAte().t)}` : x.done ? `Reached ${at(x.end)}` : `Ends ${at(x.end)}`, val: x.done ? x.big : `${x.big} left`, call: open }; }
  const dw = dawnLine(d); if (dw) return dw;
  const l = state.fastingLog.find((x) => x.endTime && localDateStr(x.endTime) === d);
  if (l) { const t = d === localDateStr() && eatUntil(); return { name: 'Fast', sub: t ? `Eat until ${clockWord(t)}` : `${clockWord(l.startTime)} to ${clockWord(l.endTime)}`, val: spanWord(hours(l)), call: t ? open : `fastEdit(${Number(l.id)})` }; }
  return state.fastingLog.some((x) => Date.parse(x.startTime) > Date.now() - 14 * 864e5) ? (d === localDateStr() ? { name: 'Fast', sub: 'Not started', val: '', call: open } : { name: 'Fast', sub: 'Nothing logged', val: '', call: `fastPast('${d}')` }) : null;
}

// ── HOW IT GOES ─────────────────────────────────────────────────────────────
const dayBack = (n) => { const d = new Date(nowAt()); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return localDateStr(d); };
// A fast belongs to the day it ended on: that is the day it was broken.
const fortnight = () => { const by = new Map(); for (const f of state.fastingLog) if (f.endTime && f.actualHours > 0) { const k = localDateStr(f.endTime); by.set(k, Math.max(by.get(k) || 0, f.actualHours)); } return Array.from({ length: 14 }, (_, i) => { const date = dayBack(13 - i); return { date, v: by.get(date) || null }; }); };
function factsHTML() {
  const l = state.fastingLog.filter((f) => f.actualHours > 0); if (l.length < 3) return '';
  const near = l.slice(0, 14).map((f) => f.actualHours).sort((a, b) => a - b), mon = dayBack((new Date(nowAt()).getDay() + 6) % 7), week = l.filter((f) => f.endTime && localDateStr(f.endTime) >= mon).length;
  return `<section class="card dy-facts"><div><b>${spanWord(near[Math.floor((near.length - 1) / 2)] * 60)}</b><span>Usual length</span></div><div><b>${week}</b><span>This week</span></div><div><b>${spanWord(Math.max(...l.map((f) => f.actualHours)) * 60)}</b><span>Longest</span></div></section>`;
}
const chartHTML = () => (fortnight().filter((d) => d.v).length < 3 ? '' : '<section class="card dy-chart"><div class="card-head"><h2>Fourteen days</h2></div><div class="chart-wrap"><canvas id="fast-chart" role="img" aria-label="Hours fasted, last fourteen days"></canvas></div></section>');
const waitsHTML = () => healthNow()?.sugar !== 2 ? '<section class="card fa-idle"><h2 class="ex-row-name">Ask whoever prescribes your medicine</h2><p class="fa-last">Weight loss medicine already has you eating much less. Two or three balanced meals a day and enough protein are the advice, and a fast makes both harder.</p><button class="btn btn-secondary btn-lg w100" onclick="fastAgreed()">We have agreed it</button><button class="sec-link dy-other" onclick="healthOpen()">Health conditions</button></section>' : '<section class="card fa-idle"><h2 class="ex-row-name">Ask your doctor first</h2><p class="fa-last">Insulin, and tablets that can make your blood sugar drop, usually need changing before a fast. Agree a plan with your doctor, and do not do it on your own.</p><button class="btn btn-secondary btn-lg w100" onclick="fastAgreed()">We have a plan</button><button class="sec-link dy-other" onclick="healthOpen()">Health conditions</button></section>';
window.fastAgreed = () => { const h = healthNow(); if (!h) return; const undo = setHealth({ ...h, fast: true }); cue('select'); refresh(); toast(h.sugar === 2 ? 'Fasting is open. Check your blood sugar often, and stop if it is low' : 'Fasting is open. Drink plenty, and eat enough protein when you do eat', { action: { label: 'Undo', fn: () => { undo(); refresh(); } } }); };
const youngHTML = () => noLowDays() === 'baby' ? '<section class="card fa-idle"><h2 class="ex-row-name">Not for now</h2><p class="fa-last">While you are pregnant, or soon after a birth, the app starts no fasts.</p><button class="btn btn-secondary btn-lg w100" onclick="foodOpen()">Log food</button></section>' : '<section class="card fa-idle"><h2 class="ex-row-name">Not before 18</h2><p class="fa-last">Growing and training both take food through the whole day, so the app starts no fasts for you. If you fast for your faith, train in the evening once you have eaten, drink plenty until dawn, and stop if you feel dizzy or weak.</p><button class="btn btn-secondary btn-lg w100" onclick="foodOpen()">Log food</button></section>';
function idleHTML() {
  const p = picked(), last = state.fastingLog[0];
  return `<section class="card fa-idle">${last ? `<p class="fa-last">Your last fast was <b>${spanWord(hours(last))}</b>${last.endTime ? `, ending ${at(last.endTime)}` : ''}.${eatUntil() ? ` Eat until ${clockWord(eatUntil())}.` : ''}</p>` : '<p class="fa-last">Start a fast and this counts down to its end, then keeps how long each one was.</p>'}
  <div class="snd-chips" role="group" aria-label="Protocol">${mine().map((x) => `<button class="seg-btn${x === p ? ' active' : ''}" aria-pressed="${x === p}" onclick="setFastProtocol('${x.id}')">${nameOf(x.id)}</button>`).join('')}</div>
  ${noLowDays() ? '<p class="fa-about">You are light for your height, so only the shorter fasts are here.</p>' : ''}${p.weekly ? weekHTML() : `<p class="fa-about">Fast for ${p.fastHours} hours, eat within ${24 - p.fastHours === 1 ? 'one' : 24 - p.fastHours}. Started now, it ends ${at(Date.now() + p.fastHours * H)}.</p><button class="btn btn-fire btn-lg w100" onclick="toggleFast()">Start fast</button><button class="sec-link dy-other" onclick="fastPast()">Log one you already did</button>`}${dawnLinkHTML()}</section>`;
}
// 5:2 is a week, not a clock: two days with little food, the rest as usual.
function weekHTML() {
  const on = state.settings.fasting52Days || [], D = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], now = (new Date(nowAt()).getDay() + 6) % 7, ate = Math.round(nutritionDay().calories);
  const went = on.filter((i) => i < now).map((i) => [D[i], Math.round(nutritionDay(dayBack(now - i)).calories)]).filter(([, k]) => k > 0);
  return `<p class="fa-about">Two days a week of about ${LOW_KCAL} kcal, the others as usual. Tap your low days.</p>
  <div class="fa-week" role="group" aria-label="Low days">${D.map((d, i) => `<button class="${on.includes(i) ? 'is-on' : ''}" aria-pressed="${on.includes(i)}" aria-label="${d}" onclick="toggle52Day(${i})">${d.slice(0, 3)}</button>`).join('')}</div>
  <p class="fa-today">${on.length ? (on.includes(now) ? `Today is a low day${ate ? `, with ${ate.toLocaleString()} kcal logged so far` : ''}.` : `Your next low day is ${D[[1, 2, 3, 4, 5, 6, 7].map((k) => (now + k) % 7).find((k) => on.includes(k))]}.`) : 'No low days picked yet.'}${went.length ? ` This week: ${went.map(([d, k]) => `${d} ${k.toLocaleString()} kcal`).join(', ')}.` : ''}</p>${on.length ? `<p class="fa-about">On a low day your food goal is ${LOW_KCAL} kcal.</p>` : ''}`;
}
function now() {
  const f = state.activeFast, t0 = Date.parse(f.startTime), plan = f.plannedHours * H, gone = Math.max(0, Date.now() - t0), done = gone >= plan;
  return { f, t0, end: t0 + plan, done, part: plan ? Math.min(1, gone / plan) : 1, big: spanWord(done ? Math.floor(gone / 6e4) : Math.ceil((plan - gone) / 6e4)) };
}
function runningHTML() {
  const x = now();
  return `${fastWaits() ? healthNow()?.sugar !== 2 ? '<p class="bb-stop">You eat much less on your medicine already. Unless you agreed this with whoever prescribes it, end it and eat.</p>' : '<p class="bb-stop">Your medicine can make your blood sugar drop while you fast. Unless you agreed this with your doctor, end it and eat.</p>' : ''}<section class="card fa-run${x.done ? ' is-done' : ''}" data-done="${x.done}"><div class="fa-ring"><svg viewBox="0 0 240 240" aria-hidden="true">${tickMask('fa-ticks')}<g mask="url(#fa-ticks)"><circle cx="120" cy="120" r="${R}" class="it-track"/><circle cx="120" cy="120" r="${R}" class="fa-arc" transform="rotate(-90 120 120)" style="stroke-dasharray:${C.toFixed(1)};stroke-dashoffset:${(C * (1 - x.part)).toFixed(1)}"/></g></svg>
    <div class="it-center" role="timer"><b class="big-n" id="fa-n">${x.big}</b><span>${x.done ? 'fasted' : 'left'}</span></div></div>
  <h2>${x.done ? `Reached ${at(x.end)}` : `Ends ${at(x.end)}`}</h2><p>${nameOf(x.f.protocol)}, started ${at(x.t0)}</p>
  ${x.done ? '<button class="btn btn-fire btn-lg w100" onclick="fastEndNow()">End fast</button>' : `<button class="btn btn-secondary btn-lg w100" data-hold="${HOLD}" data-hold-ask="End the fast early?" data-hold-yes="End it">Hold to end early</button>`}
  <div class="fa-links"><button class="sec-link" onclick="fastStartEdit()">Change start time</button><button class="sec-link" onclick="cancelActiveFast()">Discard</button></div></section>`;
}
function historyHTML() {
  const log = state.fastingLog; if (!log.length) return '';
  return `<section class="card list-card dy-list"><div class="card-head"><h2>Your fasts</h2><span>${log.length === 1 ? '1 fast' : `${log.filter((f) => f.completed).length} of ${log.length} reached`}</span></div>${log.slice(0, _n).map((f) => `<button class="ex-row" onclick="fastEdit(${f.id})"><span class="ex-row-main"><span class="ex-row-name">${dayWord(f.startTime || f.date) || 'No date'}</span><span class="ex-row-sub">${[f.startTime && f.endTime ? `${clockWord(f.startTime)} to ${clockWord(f.endTime)}` : '', nameOf(f.protocol)].filter(Boolean).join(' · ')}</span></span>
    <span class="ex-row-n"><b>${spanWord(hours(f))}</b></span><span class="fa-tick" ${f.completed ? 'role="img" aria-label="Goal reached">✓' : '>'}</span></button>`).join('')}
  ${log.length > _n ? `<button class="sec-link dy-other" onclick="fastMore()">Show ${Math.min(40, log.length - _n)} more</button>` : ''}</section>`;
}
window.fastMore = () => { _n += 40; refresh(); };

// Only the figure and the arc move, so nothing under a finger is replaced.
export function scheduleFastingTimer() {
  setTimeout(() => {
    if (!document.getElementById('fast-chart')) return;
    const days = fortnight(), last = days.findLast((d) => d.v);
    if (last) initDailyChart('fast-chart', days, { goal: byId(state.fastingLog[0]?.protocol)?.fastHours || null, fmt: (v) => spanWord(v * 60), tick: (v) => `${v}h`, note: dayWord(last.date) });
  }, 0);
  clearInterval(window._fastTimerInterval);
  if (!state.activeFast) {
    const r = dawnRing(); if (r) window._fastTimerInterval = setInterval(() => {
      const el = document.querySelector('#page-fasting.active #dawn'), x = dawnRing(), b = document.getElementById('fa-n'); if (!el || !b || state.activeFast) return clearInterval(window._fastTimerInterval);
      if ((x?.key || '') !== el.dataset.dawn) return refresh();
      if (b.textContent !== x.big) b.textContent = x.big; el.querySelector('.fa-arc').style.strokeDashoffset = (C * (1 - x.part)).toFixed(1);
    }, 1000);
    return;
  }
  window._fastTimerInterval = setInterval(() => {
    const el = document.querySelector('#page-fasting.active .fa-run');
    if (!el || !state.activeFast) return clearInterval(window._fastTimerInterval);
    const x = now(), n = document.getElementById('fa-n');
    if (String(x.done) !== el.dataset.done) return refresh();
    if (n.textContent !== x.big) n.textContent = x.big;
    el.querySelector('.fa-arc').style.strokeDashoffset = (C * (1 - x.part)).toFixed(1);
  }, 1000);
}

// ── STARTING AND ENDING ─────────────────────────────────────────────────────
window.setFastProtocol = (id) => { if (!byId(id) || state.activeFast) return; _sel = id; cue('select'); refresh(); };
window.fastEndNow = (t) => {
  const was = state.activeFast && { ...state.activeFast }, e = endFast(Number.isFinite(t) ? t : Date.now()); if (!e) return;
  cue(e.completed ? 'milestone' : 'select'); refresh();
  toast(`Fast of ${spanWord(hours(e))} kept`, { type: 'green', action: { label: 'Undo', fn: () => { removeFast(e.id); state.activeFast = was; save(); refresh(); } } });
};
window.toggleFast = () => {
  if (state.activeFast) return window.fastEndNow();
  const p = picked(); if (p.weekly || young() || fastWaits()) return;
  startFast(p.id, p.fastHours); cue('start'); refresh();
};
window.cancelActiveFast = async () => {
  if (!state.activeFast) return;
  if (!await sure('Discard this fast? It will not be added to your history.', 'Discard')) return;
  cancelFast(); refresh();
};
window.toggle52Day = (i) => {
  const d = state.settings.fasting52Days || [];
  state.settings.fasting52Days = d.includes(i) ? d.filter((x) => x !== i) : [...d, i].sort();
  save(); cue('select'); refresh();
  document.querySelectorAll('.fa-week button')[i]?.focus({ preventScroll: true });
};

// ── PUTTING ONE RIGHT ───────────────────────────────────────────────────────
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const when = (id, label, t) => { const d = t ? clockAt(t) : null; return `<div class="pa-form dy-pair"><label class="pa-f"><span>${label}</span><input class="input" type="date" id="${id}-d" max="${localDateStr(new Date())}" value="${d ? localDateStr(d) : ''}"></label><label class="pa-f"><span>At</span><input class="input" type="time" id="${id}-t" aria-label="${label} at" value="${d ? hm(d) : ''}"></label></div>`; };
const read = (id) => { const d = document.getElementById(`${id}-d`).value, t = document.getElementById(`${id}-t`).value; return d && t ? there(new Date(`${d}T${t}`).getTime()) : NaN; };
const bad = (t, id) => { document.getElementById('fa-bad').textContent = t; document.getElementById(id)?.focus(); cue('error'); };
const BAD = '<p class="pa-bad" id="fa-bad" role="alert"></p>';
window.fastStartEdit = () => { if (state.activeFast) sheet({ id: 'fast-start', title: 'When did it start?', width: 420, body: when('fs', 'Started', state.activeFast.startTime) + BAD, foot: '<button class="btn btn-fire btn-lg w100" onclick="fastStartSave()">Save</button>' }); };
window.fastStartSave = () => {
  const t = read('fs');
  if (!(t <= Date.now())) return bad('Pick a time that has already been.', 'fs-t');
  if (t < Date.now() - 10 * 864e5) return bad('That is more than ten days ago.', 'fs-d');
  moveFastStart(t); window.closeSheet('fast-start'); cue('select'); refresh();
};
let _id = null;
window.fastEdit = (id) => {
  const f = state.fastingLog.find((x) => x.id === id); if (!f) return; _id = id;
  sheet({ id: 'fast-one', title: 'Edit this fast', width: 420, body: `<p class="dim fs14">${nameOf(f.protocol)}${f.plannedHours ? `, a goal of ${spanWord(f.plannedHours * 60)}` : ''}</p>${when('fb', 'Started', f.startTime)}${when('fe', 'Ended', f.endTime)}${BAD}<button class="set-link pa-del" onclick="fastDelete()">Delete this fast</button>`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="fastSave()">Save</button>' });
};
// One nobody timed: the clock times of the last one, or eight to noon, on the latest day they fit.
window.fastPast = (d = localDateStr()) => {
  if (young()) return window.navigate('fasting');
  const l = state.fastingLog[0], p = picked().fastHours ? picked() : byId('16:8'), end = new Date(`${d}T12:00`);
  if (l?.endTime) { const e = clockAt(l.endTime); end.setHours(e.getHours(), e.getMinutes()); }
  if (end > Date.now()) end.setDate(end.getDate() - 1);
  const start = end - (l?.startTime && l?.endTime ? Date.parse(l.endTime) - Date.parse(l.startTime) : p.fastHours * H); _id = null;
  sheet({ id: 'fast-one', title: 'Log a fast', width: 420, body: `<label class="pa-f"><span>Goal</span><select class="input" id="fa-goal">${PROTOCOLS.filter((x) => !x.weekly).map((x) => `<option value="${x.id}"${x.id === p.id ? ' selected' : ''}>${x.name || x.id}, ${x.fastHours} hours</option>`).join('')}</select></label><div class="fa-when">${when('fb', 'Started', start)}${when('fe', 'Ended', +end)}</div>${BAD}`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="fastSave()">Save</button>' });
};
window.fastSave = () => {
  const start = read('fb'), end = read('fe');
  if (!Number.isFinite(start)) return bad('Enter when it started.', 'fb-t');
  if (!(end <= Date.now())) return bad('Enter an end that has already been.', 'fe-t');
  if (end <= start) return bad('It has to end after it started.', 'fe-t');
  if (end - start > 10 * 864e5) return bad('That is longer than ten days. Check the dates.', 'fb-d');
  if (state.fastingLog.some((f) => f.id !== _id && f.startTime && f.endTime && Date.parse(f.startTime) < end && Date.parse(f.endTime) > start) || (state.activeFast && Date.parse(state.activeFast.startTime) < end)) return bad('There is a fast at that time already.', 'fb-t');
  if (_id == null) {
    const p = byId(document.getElementById('fa-goal').value) || byId('16:8'), e = addFast({ start, end, protocol: p.id, plannedHours: p.fastHours }); window.closeSheet('fast-one'); cue('select'); refresh();
    return toast(`Fast of ${spanWord(hours(e))} logged`, { type: 'green', action: { label: 'Undo', fn: () => { removeFast(e.id); refresh(); } } });
  }
  const undo = updateFast(_id, { start, end }); window.closeSheet('fast-one'); cue('select'); refresh();
  toast('Fast changed', { type: 'green', action: { label: 'Undo', fn: () => { undo?.(); refresh(); } } });
};
window.fastDelete = () => {
  const undo = removeFast(_id); if (!undo) return;
  window.closeSheet('fast-one'); cue('select'); refresh();
  toast('Fast deleted', { action: { label: 'Undo', fn: () => { undo(); refresh(); } } });
};
