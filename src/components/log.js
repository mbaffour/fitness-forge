// ═══════════════════════════════════════════
//   FITNESS FORGE — Log
//   One day on one page: what was eaten, drunk, slept, weighed, fasted and
//   trained, each written down from here. Below it, a row for every log there is.
// ═══════════════════════════════════════════

import { state, hasFoodGoal, waterGoal, nutritionDay, logWater, isLowDay, noLowDays, localDateStr, toDisplayWeight, weightUnitLabel, distUnitLabel, onGlp, glpProtein, save, dayBegins } from '../store.js';
import { pastList } from '../engine/past.js';
import { M_PER_MI } from '../engine/run-tracker.js';
import { weightSummary, seriesFor } from './body-stats.js';
import { fastLine, fastOn } from './fasting.js';
import { pageHeader, icon, sheet, toast, dayWord, clockWord, spanWord } from './ui.js';
import { habitsHTML } from './habits.js';
import { cycleLine, cycleNoteHTML } from './cycle.js';
import { cue } from './feedback.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n0 = (v) => Math.round(Number(v) || 0).toLocaleString('en-US'), n1 = (v, d = 1) => (+(Number(v) || 0).toFixed(d)).toLocaleString('en-US');
const today = () => localDateStr();
const shift = (d, n) => { const x = new Date(`${d}T12:00`); x.setDate(x.getDate() + n); return localDateStr(x); };
const keyOf = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : Number.isFinite(Date.parse(d)) ? localDateStr(d) : '');
const refresh = () => window.refreshCurrentPage?.();
const many = (n, w) => `${n0(n)} ${w}${n === 1 ? '' : 's'}`;
let _day = null;                       // a past day being looked at; null is today
const day = () => _day || today();

// ── WHAT A DAY HAS ──────────────────────────────────────────────────────────
const nightOf = (d) => state.sleepLog.find((e) => e.date === d && !e.nap && e.durationHours > 0) || null;
const napsOf = (d) => state.sleepLog.filter((e) => e.date === d && e.nap).reduce((a, e) => a + (Number(e.durationHours) || 0) * 60, 0);
const weighOf = (d) => state.bodyLog.find((b) => Number(b?.weight) > 0 && keyOf(b.date) === d) || null;
const ate = (d) => state.nutritionLog.some((x) => x?.date === d && x.calories > 0);
export function trainedOn(d) {
  const l = (state.workoutLog || []).filter((x) => x?.date && x.type !== 'rest' && keyOf(x.date) === d).map((x) => ({ name: x.label || 'Workout', min: Number(x.duration) || 0, open: `histDay('${d}')` }));
  const a = pastList(state).filter((x) => localDateStr(new Date(x.t)) === d).map((x) => ({ name: x.name, min: x.sec / 60, open: `pastOpen('${x.log}', ${x.id})` }));
  const h = (state.hiitState?.logs || []).filter((x) => keyOf(x?.date) === d).map((x) => ({ name: 'HIIT', min: Number(x.mins ?? x.duration) || 0, open: "navigate('hiit')" }));
  return [...l, ...a, ...h];
}
// Metrics of their own that they keep up: one logged in the last thirty days.
const kept = () => Object.keys(state.metricDefs || {}).filter((id) => state.metricLog.some((e) => e.metric === id && keyOf(e.date) >= shift(today(), -30))).slice(0, 8);

const mark = (ic) => `<span class="ex-thumb tr-mark" aria-hidden="true">${icon(ic)}</span>`;
// One row, one thing to press: + when there is nothing, else what there is.
const row = (id, ic, name, sub, val, call) => `<button class="ex-row" id="lg-${id}" onclick="${call}">${mark(ic)}<span class="ex-row-main"><span class="ex-row-name">${name}</span>${sub ? `<span class="ex-row-sub">${sub}</span>` : ''}</span>${val ? `<span class="ex-row-n"><b>${val}</b></span>` : `<span class="lg-add" aria-hidden="true">${icon('plus')}</span>`}</button>`;

function dayHTML() {
  const d = day(), now = d === today(), f = nutritionDay(d), goal = hasFoodGoal() && Number(f.target?.calories) > 0 ? f.target.calories : 0, foods = f.entries?.length || 0;
  const night = nightOf(d), nap = napsOf(d), w = weighOf(d), last = !w && weighBefore(d), did = trainedOn(d), fast = fastLine(d);
  const cy = cycleLine(d), left = goal ? Math.round(goal) - Math.round(f.calories) : 0;
  const rows = [
    row('food', 'salad', 'Food', f.calories > 0 ? [foods && many(foods, 'food'), onGlp() ? `${n0(f.protein)} of ${glpProtein()} g protein` : goal && (left >= 0 ? `${n0(left)} left` : `${n0(-left)} over`)].filter(Boolean).join(' · ') : goal ? `${now && isLowDay(d) ? 'A low day, ' : 'Goal '}${n0(goal)} kcal` : '', f.calories > 0 ? `${n0(f.calories)} kcal` : '', `logFood('${d}')`),
    `<div class="ex-row lg-water" id="lg-water">${mark('droplet')}<span class="ex-row-main"><span class="ex-row-name">Water</span><span class="ex-row-sub">${n0(f.water)} of ${waterGoal()} glasses</span></span><div class="pl-step"><button aria-label="One glass less" onclick="logGlass(-1)" ${f.water > 0 ? '' : 'disabled'}>−</button><button aria-label="Add a glass" onclick="logGlass(1)" ${f.water < 30 ? '' : 'disabled'}>+</button></div></div>`,
    row('sleep', 'moon', 'Sleep', night ? [night.bedtime && night.wakeTime ? `${clockWord(night.bedtime)} to ${clockWord(night.wakeTime)}` : '', nap ? `${spanWord(nap)} nap` : ''].filter(Boolean).join(' · ') : nap ? `A nap of ${spanWord(nap)}` : now ? (dayBegins() >= 8 ? 'Your last sleep' : 'Last night') : 'The night before', night ? spanWord(night.durationHours * 60) : '', night ? `sleepEdit(${Number(night.id)})` : `sleepEdit(null, { day: '${d}' })`),
    row('weight', 'scale', 'Weight', w ? '' : last ? `${n1(toDisplayWeight(last.weight))} ${weightUnitLabel()}, ${dayWord(keyOf(last.date)).replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase())}` : '', w ? `${n1(toDisplayWeight(w.weight))} ${weightUnitLabel()}` : '', w ? `checkIn(${Number(w.id)})` : `checkIn(null, false, '${d}')`),
    ...kept().map((id) => { const e = state.metricLog.find((x) => x.metric === id && keyOf(x.date) === d), s = state.metricDefs[id], u = String(s.unit || ''); return row(`m-${id}`, 'trending-up', esc(s.name), '', e ? `${n1(e.value, s.decimals ?? 1)}${u ? `${u[0] === '/' || u === '%' ? '' : ' '}${esc(u)}` : ''}` : '', e ? `metricValue('${id}', ${Number(e.id)})` : `metricValue('${id}', null, '${d}')`); }),
    cy && row('cycle', 'calendar', 'Period', cy.sub, cy.val, `cycleOpen('${d}')`),
    fast && row('fast', 'timer', fast.name, fast.sub, fast.val, fast.call),
    row('train', 'dumbbell', 'Training', did.length ? did.map((x) => esc(x.name)).join(', ') : now ? 'Nothing done yet' : 'Nothing logged', did.length ? (did.reduce((a, x) => a + x.min, 0) >= 1 ? spanWord(did.reduce((a, x) => a + x.min, 0)) : '✓') : '', did.length === 1 ? did[0].open : `logTrain('${d}')`),
  ].filter(Boolean);
  return `<section class="card list-card lg-day" id="lg-day">${rows.join('')}</section>`;
}
const weighBefore = (d) => state.bodyLog.filter((b) => Number(b?.weight) > 0 && keyOf(b.date) && keyOf(b.date) < d).sort((a, b) => keyOf(b.date).localeCompare(keyOf(a.date)))[0] || null;

// Someone who logs most days and missed one yesterday can still put it in.
function missedHTML() {
  if (_day) return '';
  const y = shift(today(), -1), week = [2, 3, 4, 5, 6, 7].map((i) => shift(today(), -i)), often = (has) => !has(y) && week.filter(has).length >= 4;
  const miss = [often(ate) && 'food', often((d) => !!nightOf(d)) && 'sleep'].filter(Boolean); if (!miss.length) return '';
  return `<p class="lg-miss">Yesterday has no ${miss.join(' or ')} yet. <button class="sec-link" onclick="logDay('${y}')">Fill it in</button></p>`;
}

// Past midnight, for whoever never said when their day begins: offered where
// it is noticed, and gone once they chose or said no.
function lateHTML() {
  if (_day || new Date().getHours() >= 5 || (state.dayStart || []).length || state.settings.lateAsked) return '';
  return `<p class="lg-miss">It is past midnight, so this is a new day. <button class="sec-link" onclick="setOpen('day')">Still ${new Date(Date.now() - 864e5).toLocaleDateString([], { weekday: 'long' })} for you?</button><button class="sec-link lg-no" onclick="lateNo()">No</button></p>`;
}
window.lateNo = () => { state.settings.lateAsked = true; save(); cue('select'); refresh(); };

// ── EVERY LOG THERE IS ──────────────────────────────────────────────────────
function allHTML() {
  const from = shift(today(), -14), food = state.nutritionLog.filter((d) => d?.date >= from && d.date < today() && d.calories > 0), W = weightSummary(), acts = pastList(state);
  const nights = seriesFor('sleep').points.filter((p) => localDateStr(new Date(p.x)) >= from), dist = acts.reduce((a, x) => a + x.distM, 0) / (distUnitLabel() === 'km' ? 1000 : M_PER_MI), avg = (l) => l.reduce((a, v) => a + v, 0) / l.length;
  const to = (id, ic, name, sub) => `<button class="ex-row" onclick="navigate('${id}')">${mark(ic)}<span class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${sub}</span></span>${icon('chevron-right')}</button>`;
  return `<section class="tr-sec"><h2 class="sec-head">Look back</h2><div class="card list-card">${[
    to('history', 'dumbbell', 'Workouts', state.workoutLog.length ? many(state.workoutLog.length, 'workout') : 'Every session you finish'),
    to('past', 'person-running', 'Activities', acts.length ? `${n0(acts.length)}${dist >= 0.1 ? `, ${n1(dist)} ${distUnitLabel()}` : ''}` : 'Runs, walks, rides and sports'),
    to('nutrition', 'salad', 'Nutrition', food.length >= 3 ? `About ${n0(avg(food.map((d) => d.calories)))} kcal a day` : 'What you eat, against a goal'),
    to('body', 'scale', 'Body & Metrics', W.now == null ? 'Weight, measurements, anything with a number' : `${n1(W.now)} ${weightUnitLabel()}${W.d30 != null && Math.abs(W.d30) >= 0.1 && Date.now() - W.lastAt < 14 * 864e5 ? `, ${W.d30 < 0 ? 'down' : 'up'} ${n1(Math.abs(W.d30))} in 30 days` : ''}`),
    to('sleep', 'moon', 'Sleep', nights.length >= 3 ? `${spanWord(avg(nights.map((p) => p.y)) * 60)} on average` : 'How long, and how well'),
    ['young', 'baby'].includes(noLowDays()) && !state.fastingLog.length && !fastOn() ? '' : to('fasting', 'timer', 'Fasting', state.fastingLog.length ? many(state.fastingLog.length, 'fast') : fastOn() ? 'Running now' : 'A clock for 16:8 and others, or two low days'),
  ].join('')}</div></section>`;
}

export function renderLog() {
  if (!document.getElementById('page-log')?.classList.contains('active') && !document.querySelector('.modal-overlay:not(.is-leaving)')) _day = null;
  const d = day();
  return `${pageHeader('Log')}
<div class="nu-day"><button class="nu-step" aria-label="The day before" onclick="logDay('${shift(d, -1)}')">${icon('chevron-left')}</button>
  <label><b>${dayWord(d)}</b><input type="date" id="lg-date" aria-label="Pick a day" max="${today()}" value="${d}" onclick="this.showPicker?.()" onchange="logDay(this.value)"></label>
  <button class="nu-step" aria-label="The day after" onclick="logDay('${shift(d, 1)}')" ${d >= today() ? 'disabled' : ''}>${icon('chevron-right')}</button></div>
<div class="train"><div>${lateHTML()}${dayHTML()}${missedHTML()}${_day ? '' : cycleNoteHTML()}${habitsHTML(d)}</div><div>${allHTML()}</div></div>`;
}

window.logDay = (d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < '1990-01-01') return refresh(); _day = d >= today() ? null : d; cue('select'); refresh(); };
window.logFood = (d) => window.foodOpen(d);
window.logGlass = (by) => {
  const d = day(), was = nutritionDay(d).water; logWater(was + by, d); cue('select'); refresh();
  const b = document.querySelectorAll('#lg-water button'); (b[by < 0 ? 0 : 1].disabled ? b[by < 0 ? 1 : 0] : b[by < 0 ? 0 : 1]).focus({ preventScroll: true });
  if (by > 0) toast('A glass of water added', { action: { label: 'Undo', fn: () => { logWater(Math.max(0, nutritionDay(d).water - 1), d); refresh(); } } });
};
// What was done on a day, and the two ways to put something in.
window.logTrain = (d) => {
  const did = trainedOn(d), go = (call, ic, name, note) => `<button class="set-go is-two" onclick="closeSheet('log-train');${call}">${icon(ic)}<span>${name}${note ? `<small>${note}</small>` : ''}</span></button>`;
  sheet({ id: 'log-train', title: did.length ? 'Training' : 'What did you do?', body: `<div class="add-list">${did.map((x) => go(x.open, 'dumbbell', esc(x.name), x.min >= 1 ? spanWord(x.min) : '')).join('')}
    ${go(`pastWorkout('${d}')`, 'clipboard-list', 'A workout', 'Lifting, or anything with sets')}${go(`logActivity(null, '${d}')`, 'person-running', 'An activity', 'A run, a match, a swim')}</div>` });
};
