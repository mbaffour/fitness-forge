// ═══════════════════════════════════════════
//   FITNESS FORGE — Body & Metrics
//   Bodyweight with a smoothed trend + goal,
//   measurements, and any custom metric a person
//   wants to watch — all plotted on a time axis.
// ═══════════════════════════════════════════

import { here, there, nowAt } from '../engine/zones.js';
import { photosCardHTML } from './photos.js';
import {
  state, save, addBodyCheckIn, updateBodyCheckIn, deleteBodyCheckIn, setGoalWeight,
  addMetricDef, deleteMetricDef, addMetricEntry, deleteMetricEntry, weightUnitLabel, cleanText,
  goalFloor, noLowDays, babyNow,
} from '../store.js';
import { initMetricChart } from './charts.js';
import { pageHeader, sheet, toast, sure, dayWord } from './ui.js';
import { cue } from './feedback.js';
import { sayGap } from '../engine/checkin.js';

const LBS_PER_KG = 2.20462;
const DAY = 864e5;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ── UNITS ────────────────────────────────────────────────────────────────────
// Weight is stored in lbs and measurements in inches, always; only display
// converts. Measurements follow the weight unit: someone weighing in kg wants
// their waist in cm.
const kgMode   = () => state.settings?.weightUnit === 'kg';
const wUnit    = () => weightUnitLabel();
const dispW    = (lbs) => (kgMode() ? lbs / LBS_PER_KG : lbs);
const storeW   = (v) => (kgMode() ? v * LBS_PER_KG : v);
const lenUnit  = () => (kgMode() ? 'cm' : 'in');
const dispLen  = (inch) => (kgMode() ? inch * 2.54 : inch);
const storeLen = (v) => (kgMode() ? v / 2.54 : v);

export const MEASURES = [
  ['chest', 'Chest', 'up'], ['waist', 'Waist', 'down'], ['hips', 'Hips', 'none'],
  ['leftArm', 'Left arm', 'up'], ['rightArm', 'Right arm', 'up'],
  ['leftThigh', 'Left thigh', 'up'], ['neck', 'Neck', 'none'],
];

// Quick-add templates for custom metrics.
const PRESETS = [
  { name: 'Resting heart rate', unit: 'bpm',   dir: 'down', decimals: 0 },
  { name: 'Steps',              unit: 'steps', dir: 'up',   decimals: 0 },
  { name: 'HRV',                unit: 'ms',    dir: 'up',   decimals: 0 },
  { name: 'Blood pressure (upper)', unit: 'mmHg', dir: 'down', decimals: 0 },
  { name: 'Energy',             unit: '/10',   dir: 'up',   decimals: 0 },
  { name: 'Mood',               unit: '/10',   dir: 'up',   decimals: 0 },
  { name: 'Soreness',           unit: '/10',   dir: 'down', decimals: 0 },
  { name: 'Water',              unit: 'L',     dir: 'up',   decimals: 1 },
];

const RANGES = [
  { id: '1m', label: '1M', say: 'One month', in: 'in a month', days: 30 }, { id: '3m', label: '3M', say: 'Three months', in: 'in 3 months', days: 91 },
  { id: '6m', label: '6M', say: 'Six months', in: 'in 6 months', days: 182 }, { id: '1y', label: '1Y', say: 'One year', in: 'in a year', days: 365 },
  { id: 'all', label: 'All', say: 'All of it', in: 'in all', days: null },
];

// ── DATES ────────────────────────────────────────────────────────────────────
// A bare 'YYYY-MM-DD' (sleep, nutrition) must be read as a LOCAL date:
// Date.parse treats it as UTC midnight, which is the previous evening anywhere
// west of Greenwich and would file Tuesday's sleep under Monday.
function parseWhen(d) {
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split('-').map(Number);
    return new Date(y, m - 1, day, 12).getTime();
  }
  return here(d);
}
const localKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const noonOf = (key) => parseWhen(key);
const todayKey = () => localKey(nowAt());

// One point per local day. Several weigh-ins on one day average; training
// volume sums. Returns ascending [{x: local-noon ms, y}].
function daily(items, agg = 'avg') {
  const by = new Map();
  for (const { t, v } of items) {
    if (!Number.isFinite(t) || !Number.isFinite(v)) continue;
    const k = localKey(t);
    const b = by.get(k) || { s: 0, n: 0 };
    b.s += v; b.n += 1; by.set(k, b);
  }
  return [...by.entries()].map(([k, b]) => ({ x: noonOf(k), y: agg === 'sum' ? b.s : b.s / b.n }))
    .sort((a, b) => a.x - b.x);
}

// ── SERIES ───────────────────────────────────────────────────────────────────
// One below what is healthy, from before this was looked at, is no goal.
const goalLbs = () => { if (state.profile?.baby) return null; const g = state.settings?.goalWeight; return Number.isFinite(g) && g > 0 && !(g < (goalFloor()?.lbs || 0) - 0.5) ? g : null; };

// Which way is "better" for bodyweight: towards the goal. Judged from the
// TREND (what the goal card reports), not the last noisy scale reading — that
// flipped the colours on the day a reading dipped past a goal the trend had
// not reached. Within the "reached" tolerance neither way is better.
function weightDir(points) {
  const g = goalLbs();
  if (!g || !points.length) return 'none';
  const now = trendOf(points)[points.length - 1].y;
  const goal = dispW(g);
  if (Math.abs(goal - now) < (kgMode() ? 0.25 : 0.5)) return 'none';
  return goal < now ? 'down' : 'up';
}

// Plausible stored values (canonical lbs / % / inches) — a little wider than
// the form accepts. A restored or hand-edited save can hold anything, and one
// 1e308 "weigh-in" turned the trend into a 300-digit number and flattened the
// chart; such a value is shown as missing rather than plotted.
const okW   = (v) => Number(v) >= 20 && Number(v) <= 1500;
const okBF  = (v) => Number(v) >= 1 && Number(v) <= 80;
const okLen = (v) => Number(v) >= 1 && Number(v) <= 150;
const validWeight = (e) => e && okW(e.weight) && Number.isFinite(parseWhen(e.date));

// key → { key, name, unit, dir, decimals, points, custom? }
export function seriesFor(key) {
  if (key === 'weight') {
    const points = daily(state.bodyLog.filter(validWeight).map((e) => ({ t: parseWhen(e.date), v: dispW(Number(e.weight)) })));
    return { key, name: 'Bodyweight', unit: wUnit(), dir: weightDir(points), decimals: 1, points };
  }
  if (key === 'bodyfat') {
    return { key, name: 'Body fat', unit: '%', dir: 'down', decimals: 1,
      points: daily(state.bodyLog.filter((e) => okBF(e?.bodyFatPct)).map((e) => ({ t: parseWhen(e.date), v: Number(e.bodyFatPct) }))) };
  }
  if (key.startsWith('m:')) {
    const id = key.slice(2);
    const m = MEASURES.find(([mid]) => mid === id);
    if (!m) return null;
    return { key, name: m[1], unit: lenUnit(), dir: m[2], decimals: 1,
      points: daily(state.bodyLog.filter((e) => okLen(e?.measurements?.[id]))
        .map((e) => ({ t: parseWhen(e.date), v: dispLen(Number(e.measurements[id])) }))) };
  }
  if (key === 'sleep') {
    return { key, name: 'Sleep', unit: 'h', dir: 'up', decimals: 1,
      points: daily((state.sleepLog || []).filter((e, _, l) => Number(e?.durationHours) > 0 && (!e.nap || l.some((x) => x?.date === e.date && !x.nap)))
        .map((e) => ({ t: parseWhen(e.date), v: Number(e.durationHours) })), 'sum') };     // a nap adds to its night
  }
  if (key === 'calories' || key === 'protein') {
    return { key, name: key === 'calories' ? 'Calories' : 'Protein', unit: key === 'calories' ? 'kcal' : 'g',
      dir: key === 'protein' ? 'up' : 'none', decimals: 0,
      points: daily((state.nutritionLog || []).filter((d) => Number(d?.[key]) > 0)
        .map((d) => ({ t: parseWhen(d.date), v: Number(d[key]) }))) };
  }
  if (key === 'volume') {
    return { key, name: 'Training volume', unit: wUnit(), dir: 'up', decimals: 0,
      points: daily((state.sessions || []).filter((s) => Number(s?.totalVolume) > 0)
        .map((s) => ({ t: parseWhen(s.date), v: dispW(Number(s.totalVolume)) })), 'sum') };
  }
  if (key.startsWith('c:')) {
    const id = key.slice(2);
    const d = Object.prototype.hasOwnProperty.call(state.metricDefs || {}, id) ? state.metricDefs[id] : null;
    if (!d) return null;
    return { key, name: d.name, unit: d.unit, dir: d.dir, decimals: d.decimals, custom: id,
      points: daily((state.metricLog || []).filter((e) => e.metric === id)
        .map((e) => ({ t: parseWhen(e.date), v: Number(e.value) }))) };
  }
  return null;
}

// Every series that has something to show, plus every custom metric (which
// may be empty — it was just created and is waiting for its first value).
export function seriesCatalog() {
  const keys = ['weight', 'bodyfat', ...MEASURES.map(([id]) => `m:${id}`), 'sleep', 'calories', 'protein', 'volume'];
  const builtins = keys.map(seriesFor).filter((s) => s && s.points.length);
  const custom = Object.keys(state.metricDefs || {}).map((id) => seriesFor(`c:${id}`)).filter(Boolean);
  return [...builtins, ...custom];
}

// ── MATHS ────────────────────────────────────────────────────────────────────
// Scale weight swings 1–2% day to day with water and food in the gut, so the
// number that means something is a smoothed trend. Exponential smoothing with
// a 10%-per-day weight (the Hacker's Diet method), made time-aware so a
// three-day gap counts as three days of decay rather than one.
export function trendOf(points) {
  let tr = null, prev = null;
  return points.map((p) => {
    if (tr == null) tr = p.y;
    else {
      const days = Math.max(1, (p.x - prev) / DAY);
      tr += (1 - Math.pow(0.9, days)) * (p.y - tr);
    }
    prev = p.x;
    return { x: p.x, y: tr };
  });
}

// Value of a step series at time t (last point at or before t).
function valueAt(points, t) {
  let v = null;
  for (const p of points) { if (p.x <= t) v = p.y; else break; }
  return v;
}

// Least-squares slope, per week, over the trend points in the last `days`.
// Needs a real span — two weigh-ins a day apart say nothing about a rate.
export function weeklyRate(trend, days = 28) {
  if (!trend.length) return null;
  const end = trend[trend.length - 1].x;
  const pts = trend.filter((p) => p.x >= end - days * DAY);
  if (pts.length < 3 || pts[pts.length - 1].x - pts[0].x < 6 * DAY) return null;
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  let num = 0, den = 0;
  for (const p of pts) { num += (p.x - mx) * (p.y - my); den += (p.x - mx) ** 2; }
  return den ? (num / den) * 7 * DAY : null;
}

// Pearson r over days both series have a value. n < 5 is noise, not signal.
export function correlate(a, b) {
  const bm = new Map(b.map((p) => [localKey(p.x), p.y]));
  const pairs = a.map((p) => [p.y, bm.get(localKey(p.x))]).filter(([, y]) => y != null);
  const n = pairs.length;
  if (n < 5) return { n, r: null };
  const mx = pairs.reduce((s, [x]) => s + x, 0) / n;
  const my = pairs.reduce((s, [, y]) => s + y, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of pairs) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  return { n, r: sxx && syy ? sxy / Math.sqrt(sxx * syy) : null };
}

const fmt = (v, dec = 1) => (v == null || !Number.isFinite(v) ? '—'
  : v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }));
// A change that rounds to zero at the precision shown IS zero: printing 0.004
// as "+0.0" in a good/bad colour reports a move nobody can see.
const atDec = (v, dec) => Math.round(v * 10 ** dec) / 10 ** dec;
const signed = (v, dec = 1) => {
  if (v == null || !Number.isFinite(v)) return '—';
  const r = atDec(v, dec);
  return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${fmt(Math.abs(r), dec)}`;
};

// Good / bad / neutral colouring for a change, given which way is better.
function toneOf(delta, dir, dec = 1) {
  if (delta == null || !Number.isFinite(delta) || atDec(delta, dec) === 0 || dir === 'none') return 'var(--text-2)';
  return (delta < 0) === (dir === 'down') ? 'var(--green)' : 'var(--ember)';
}

function rangeDays() { return (RANGES.find((r) => r.id === state.settings?.metricsRange) || RANGES[1]).days; }
function rangeId()   { return (RANGES.find((r) => r.id === state.settings?.metricsRange) || RANGES[1]).id; }
function inRange(points) {
  const d = rangeDays();
  if (d == null) return points;
  const from = Date.now() - d * DAY;
  return points.filter((p) => p.x >= from);
}


// ── WEIGHT SUMMARY ───────────────────────────────────────────────────────────
export function weightSummary() {
  const s = seriesFor('weight');
  const trend = trendOf(s.points);
  if (!trend.length) return { s, trend, now: null };
  const last = trend[trend.length - 1];
  const now = last.y;
  const at = (days) => {
    const t = last.x - days * DAY;
    if (s.points[0].x > t) return null;          // no data that far back
    return now - valueAt(trend, t);
  };
  const rate = weeklyRate(trend);
  const g = goalLbs() != null ? dispW(goalLbs()) : null;
  let eta = null, toGo = null, progress = null;
  if (g != null) {
    toGo = g - now;
    const start = s.points[0].y;
    if (Math.abs(start - g) > 0.05) progress = Math.max(0, Math.min(1, (start - now) / (start - g)));
    if (Math.abs(toGo) < (kgMode() ? 0.25 : 0.5)) eta = 'reached';
    else if (rate != null && Math.abs(rate) < (kgMode() ? 0.025 : 0.05)) eta = 'flat';
    else if (rate != null && Math.sign(rate) === Math.sign(toGo)) {
      // The trend is as of the last weigh-in, so the projection starts there.
      const days = (toGo / rate) * 7;
      eta = days < 3 * 365 ? new Date(last.x + days * DAY) : 'far';
    } else if (rate != null) eta = 'away';
  }
  return { s, trend, now, scale: s.points[s.points.length - 1].y, lastAt: last.x,
           d7: at(7), d30: at(30), rate, goal: g, toGo, eta, progress };
}

// ── THE PAGE ─────────────────────────────────────────────────────────────────
let _all = false;                                   // every check-in, not the newest eight
const refresh = () => { window.refreshCurrentPage?.(); metricBody(); };       // and the open sheet, if there is one
const el = (id) => document.getElementById(id);
const when = (t) => { const w = dayWord(localKey(t)); return w === 'Today' || w === 'Yesterday' ? w.toLowerCase() : w; };
const checkIns = () => state.bodyLog.filter((e) => e && Number.isFinite(parseWhen(e.date)));

export function renderBodyStats() {
  const W = weightSummary();
  return `${pageHeader('Body & Metrics')}
<div class="dy-cols"><div class="dy-col">${weightHTML(W)}${followHTML()}</div><div class="dy-col">${historyHTML()}${photosCardHTML()}</div></div>`;
}

const rangeHTML = (fn) => `<div class="snd-chips bs-range" role="group" aria-label="How far back">${RANGES.map((r) => `<button class="seg-btn${r.id === rangeId() ? ' active' : ''}" aria-pressed="${r.id === rangeId()}" aria-label="${r.say}" onclick="${fn}('${r.id}')">${r.label}</button>`).join('')}</div>`;
const factsHTML = (l) => `<div class="dy-facts bs-facts">${l.map(([v, t, tone]) => `<div><b${tone ? ` style="color:${tone}"` : ''}>${v}</b><span>${t}</span></div>`).join('')}</div>`;

function weightHTML(W) {
  const u = wUnit(), log = `<button class="btn btn-fire btn-lg w100" id="bs-log" onclick="checkIn()">Log weight</button>`;
  const goal = state.profile?.baby ? '' : `<button class="sec-link" onclick="weightGoal()">${W.goal == null ? 'Set a goal' : `Goal ${fmt(W.goal, 1)} ${u}`}</button>`;
  if (W.now == null) {
    const p = Number(state.profile?.weight) > 0 ? fmt(dispW(Number(state.profile.weight)), 1) : null;
    return `<section class="card bs-w"><div class="card-head"><h2>Weight</h2>${goal}</div>${p ? `<div class="big-n">${p}<small>${u}</small></div>` : ''}<p>${p ? 'From your profile. ' : ''}Weigh in now and then, and this shows the trend under the daily ups and downs.</p>${log}</section>`;
  }
  const pts = inRange(W.s.points), dec = kgMode() ? 2 : 1;
  const old = Date.now() - W.lastAt >= 14 * DAY;   // what it did in a week back then says nothing about now
  const facts = old ? [] : [[W.d7, '7 days', 1], [W.d30, '30 days', 1], [W.rate, 'Average a week', dec]].filter(([v]) => v != null).map(([v, t, d]) => [signed(v, d), t, toneOf(v, W.s.dir, d)]);
  return `<section class="card bs-w"><div class="card-head"><h2>Weight</h2>${goal}</div>
  <div class="big-n">${fmt(W.now, 1)}<small>${u}</small></div><p>${old ? `From ${sayGap((Date.now() - W.lastAt) / DAY)} ago, so it may have moved. The scale said ${fmt(W.scale, 1)} ${when(W.lastAt)}.` : `The trend. The scale said ${fmt(W.scale, 1)} ${when(W.lastAt)}.`}</p>
  ${goalHTML(W)}${careSay(W) ? `<p class="bs-care">${careSay(W)}</p>` : ''}${log}
  ${W.s.points.length > 1 ? `${rangeHTML('bodyRange')}${pts.length ? '<div class="chart-wrap"><canvas id="bs-chart" role="img" aria-label="Weight and its trend"></canvas></div>' : '<p class="dim fs14">No weigh-ins this far back. Try a longer time.</p>'}` : ''}
  ${facts.length ? factsHTML(facts) : ''}</section>`;
}
// Somebody the app never tells to lose, and who is losing: said once, calmly.
export function careSay(W) {
  const why = noLowDays(); if (!why || !(W?.now > 0) || Date.now() - W.lastAt >= 14 * DAY || !(W.d30 <= -0.02 * W.now)) return '';
  if (why === 'baby') return babyNow()?.pre ? 'Your weight is going down while you are pregnant. Tell your midwife or doctor.' : '';
  return why === 'young' ? 'Your weight is going down while you may still be growing. Talk it over with a doctor, or an adult you trust.' : 'You are light for your height and still losing. If you do not mean to, or if eating is hard at the moment, talk to a doctor.';
}
function goalHTML(W) {
  if (W.goal == null) return '';
  const near = Date.now() - W.lastAt >= 14 * DAY ? '' : W.eta instanceof Date ? `, around ${W.eta.toLocaleDateString([], { month: 'long', ...(W.eta - Date.now() > 300 * DAY ? { year: 'numeric' } : { day: 'numeric' }) })} at this pace` : W.eta === 'away' ? ', and moving away from it' : W.eta === 'flat' ? ', and holding level' : W.eta === 'far' ? ', a long way off at this pace' : '';
  return `<div class="bs-to"><i class="nu-bar" aria-hidden="true"><i style="width:${Math.round((W.eta === 'reached' ? 1 : W.progress ?? 0) * 100)}%"></i></i><p>${W.eta === 'reached' ? '<span class="bs-good">You are at your goal</span>' : `${fmt(Math.abs(W.toGo), 1)} ${wUnit()} to go${near}`}</p></div>`;
}

// Everything else with a number and a date. A row opens on its chart and entries.
function followHTML() {
  const cat = seriesCatalog().filter((s) => s.key !== 'weight');
  const row = (s) => {
    const last = s.points.at(-1), pts = inRange(s.points), days = Object.hasOwn(HOME, s.key), d = pts.length > 1 ? pts.at(-1).y - pts[0].y : null;
    return `<button class="ex-row" onclick="metricOpen('${s.key}')"><span class="ex-row-main"><span class="ex-row-name">${esc(s.name)}</span><span class="ex-row-sub">${last ? `${dayWord(localKey(last.x))}${d == null ? '' : days ? ` · ${fmt(pts.reduce((a, p) => a + p.y, 0) / pts.length, s.decimals)} on average` : ` · <span style="color:${toneOf(d, s.dir, s.decimals)}">${signed(d, s.decimals)}</span> ${RANGES.find((r) => r.id === rangeId()).in}`}` : 'Nothing logged yet'}</span></span>${spark(pts)}<span class="ex-row-n"><b>${last ? fmt(last.y, s.decimals) : '–'}</b>${last && s.unit ? `<small>${esc(s.unit)}</small>` : ''}</span></button>`;
  };
  return `<section class="card list-card dy-list bs-follow"><div class="card-head"><h2>Also following</h2><button class="sec-link" onclick="metricNew()">Add</button></div>${cat.length ? cat.map(row).join('') : '<p class="dim fs14 bs-none">Waist, body fat, resting heart rate, mood: anything with a number. Add one, or put a measurement in with your weight.</p>'}</section>`;
}
function spark(points) {
  const pts = points.slice(-40); if (pts.length < 2) return '';
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const at = (p) => `${(x1 === x0 ? 50 : ((p.x - x0) / (x1 - x0)) * 100).toFixed(1)},${(y1 === y0 ? 14 : 26 - ((p.y - y0) / (y1 - y0)) * 24).toFixed(1)}`;
  return `<svg class="bs-spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map(at).join(' ')}"/></svg>`;
}

function historyHTML() {
  const log = checkIns(); if (!log.length) return '';
  const row = (e) => {
    const m = MEASURES.filter(([id]) => okLen(e.measurements?.[id])).map(([id, l]) => `${l} ${fmt(dispLen(Number(e.measurements[id])), 1)} ${lenUnit()}`);
    const sub = [okBF(e.bodyFatPct) ? `Body fat ${fmt(Number(e.bodyFatPct), 1)}%` : '', ...m].filter(Boolean).join(' · ');
    return `<button class="ex-row" onclick="checkIn(${Number(e.id)})"><span class="ex-row-main"><span class="ex-row-name">${dayWord(localKey(parseWhen(e.date)))}</span>${sub ? `<span class="ex-row-sub">${sub}</span>` : ''}${e.notes ? `<span class="ex-row-sub log-note">${esc(e.notes)}</span>` : ''}</span><span class="ex-row-n"><b>${okW(e.weight) ? fmt(dispW(Number(e.weight)), 1) : '–'}</b>${okW(e.weight) ? `<small>${wUnit()}</small>` : ''}</span></button>`;
  };
  return `<section class="card list-card dy-list bs-hist"><div class="card-head"><h2>Check-ins</h2><span>${log.length}</span></div>${(_all ? log : log.slice(0, 8)).map(row).join('')}${log.length > 8 ? `<button class="sec-link dy-other" onclick="bodyAll()">${_all ? 'Show fewer' : `Show all ${log.length}`}</button>` : ''}</section>`;
}
window.bodyAll = () => { _all = !_all; cue('select'); refresh(); };
window.bodyRange = (r) => { if (!RANGES.some((x) => x.id === r)) return; state.settings.metricsRange = r; save(); cue('select'); refresh(); document.querySelector('.bs-w .bs-range .active')?.focus({ preventScroll: true }); };

// ── CHART DRAWING ────────────────────────────────────────────────────────────
function _drawSeries(canvasId, primaryKey, compareKey, { range = true } = {}) {
  const P = seriesFor(primaryKey);
  if (!P) return;
  const pick = range ? inRange : (x) => x;
  const datasets = [];
  let pts = pick(P.points);
  if (!pts.length) return;
  if (primaryKey === 'weight') {
    // Trend over the FULL history, then clipped — smoothing restarted at the
    // range edge would snap to whatever that day's reading happened to be.
    const tr = pick(trendOf(P.points));
    datasets.push({ label: 'Scale', points: pts, color: '--fire', kind: 'raw', unit: P.unit, decimals: 1 });
    datasets.push({ label: 'Trend', points: tr, color: '--fire', kind: 'trend', unit: P.unit, decimals: 1 });
  } else {
    datasets.push({ label: P.name, points: pts, color: '--fire', kind: 'line', unit: P.unit, decimals: P.decimals });
  }
  let xMin = pts[0].x, xMax = pts[pts.length - 1].x;
  const d = range ? rangeDays() : null;
  // The whole of the time asked for, unless the log is younger than that.
  if (d != null) { xMin = Math.max(Date.now() - d * DAY, P.points[0].x); xMax = Math.max(xMax, Date.now()); }
  if (xMax - xMin < DAY) { xMin -= DAY; xMax += DAY; }
  if (primaryKey === 'weight' && goalLbs() != null) {
    const g = dispW(goalLbs());
    datasets.push({ label: 'Goal', points: [{ x: xMin, y: g }, { x: xMax, y: g }], color: '--green', kind: 'goal', unit: P.unit, decimals: 1 });
  }
  if (compareKey) {
    const C = seriesFor(compareKey);
    const cp = C ? pick(compareKey === 'weight' ? trendOf(C.points) : C.points) : [];
    if (cp.length) datasets.push({ label: C.name, points: cp, color: _compareColor(), kind: 'line', axis: 'y2', unit: C.unit, decimals: C.decimals });
  }
  initMetricChart(canvasId, { datasets, xMin, xMax, own: true });
}

// The compared series must not wear the primary's colour. Some themes alias
// tokens (instrument sets --steel to its --fire cyan), which drew both lines
// identically and made a two-series chart unreadable.
function _compareColor() {
  const cv = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toLowerCase();
  // …nor the goal line's (steel sets --steel to its --green).
  const taken = new Set([cv('--fire'), cv('--green')]);
  return ['--steel', '--ember', '--text-2'].find((t) => cv(t) && !taken.has(cv(t))) || '--text-2';
}

// Used by Analytics for its bodyweight panel.

export function scheduleBodyCharts() {
  setTimeout(() => { if (el('bs-chart')) _drawSeries('bs-chart', 'weight', ''); }, 0);
}

// ── A CHECK-IN ───────────────────────────────────────────────────────────────
let C = null;                                       // the one in the sheet: { id }
const bad = (id, t) => { const f = el(id); f?.closest('details')?.setAttribute('open', ''); el('ck-bad').textContent = t; f?.focus(); cue('error'); };
const numIn = (id) => { const f = el(id); return f?.validity?.badInput ? NaN : f?.value === '' || f == null ? null : parseFloat(f.value); };
const field = (id, label, value, hint = '') => `<label class="pa-f"><span>${label}</span><input class="input" id="${id}" type="number" inputmode="decimal" step="any" min="0" value="${value ?? ''}" placeholder="${hint}"></label>`;
const shown = (v, conv = (x) => x) => (Number(v) > 0 ? +conv(Number(v)).toFixed(1) : null);
const dateIn = (id, day = todayKey()) => `<label class="pa-f"><span>Day</span><input class="input" type="date" id="${id}" max="${todayKey()}" value="${day}"></label>`;
const dayOf = (id) => { const d = el(id)?.value || ''; return /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= todayKey() && d >= '1990-01-01' ? d : null; };
// Today keeps its time of day; another day is filed at its noon, so no time zone moves it.
const stamp = (d) => (d === todayKey() ? new Date().toISOString() : new Date(there(noonOf(d))).toISOString());

window.checkIn = (id = null, more = false, on = todayKey()) => {
  const e = checkIns().find((x) => x.id === id) || null, last = checkIns().find((x) => okW(x.weight)), had = checkIns().find((x) => localKey(parseWhen(x.date)) === on);
  C = { id: e?.id ?? null };
  sheet({ id: 'check-in', title: e ? 'Edit check-in' : more ? 'Log measurements' : 'Log weight', onClose: () => { C = null; }, body: `<div oninput="document.getElementById('ck-bad').textContent = ''"><div class="pa-form dy-pair">${field('ck-w', `Weight (${wUnit()})`, shown(e?.weight, dispW), last && !e ? fmt(dispW(Number(last.weight)), 1) : '')}${dateIn('ck-day', e ? localKey(parseWhen(e.date)) : on)}</div>
    <p class="pa-bad" id="ck-bad" role="alert"></p>
    <details class="dy-more" ${more || e ? 'open' : ''}><summary>More: body fat, measurements, a note</summary>
      <div class="pa-form dy-pair">${field('ck-bf', 'Body fat (%)', shown(e?.bodyFatPct))}${MEASURES.map(([m, l]) => field(`ck-${m}`, `${l} (${lenUnit()})`, shown(e?.measurements?.[m], dispLen))).join('')}</div>
      <label class="pa-f bs-notes"><span>Note</span><input class="input" id="ck-note" maxlength="200" value="${esc(e?.notes || '')}" placeholder="Morning, before breakfast"></label></details></div>
    ${!e && had ? '<p class="dim fs13">There is a check-in on this day already. What you fill in here is changed in it.</p>' : ''}${e ? '<button class="set-link pa-del" onclick="checkDelete()">Delete this check-in</button>' : ''}`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="checkSave()">Save</button>' });
  if (!e) el(more ? 'ck-waist' : 'ck-w')?.focus();
};
// What the log was, to go back to.
const before = () => { const log = JSON.stringify(state.bodyLog); return () => { state.bodyLog = JSON.parse(log); save(); refresh(); }; };
window.checkSave = () => {
  if (!C) return;
  const was = state.bodyLog.find((x) => x?.id === C.id) || null, day = dayOf('ck-day'), wIn = numIn('ck-w'), bf = numIn('ck-bf');
  // A field left as it was keeps the number stored, not the rounded one shown.
  let weight = null; const measurements = {};
  if (wIn != null) {
    const lbs = storeW(wIn);
    if (!(lbs >= 50 && lbs <= 1000)) return bad('ck-w', kgMode() ? 'Weight should be between 23 and 450 kg.' : 'Weight should be between 50 and 1,000 lbs.');
    weight = was && wIn === shown(was.weight, dispW) ? Number(was.weight) : Math.round(lbs * 100) / 100;
  }
  if (!day) return bad('ck-day', 'Pick a day up to today.');
  if (bf != null && !(bf >= 2 && bf <= 75)) return bad('ck-bf', 'Body fat should be between 2 and 75%.');
  for (const [m, l] of MEASURES) {
    const v = numIn(`ck-${m}`); if (v == null) continue;
    const inch = storeLen(v); if (!(inch >= 2 && inch <= 100)) return bad(`ck-${m}`, `Check the ${l.toLowerCase()}: that is not a likely number.`);
    measurements[m] = was && v === shown(was.measurements?.[m], dispLen) ? Number(was.measurements[m]) : Math.round(inch * 100) / 100;
  }
  if (weight == null && bf == null && !Object.keys(measurements).length) return bad('ck-w', 'Enter a weight, or a measurement under More.');
  const notes = el('ck-note').value.trim(), back = before(), same = was ? null : checkIns().find((x) => localKey(parseWhen(x.date)) === day);
  const good = was ? updateBodyCheckIn(was.id, { date: localKey(parseWhen(was.date)) === day ? was.date : stamp(day), weight, bodyFatPct: bf, measurements, notes })
    : same ? updateBodyCheckIn(same.id, { ...(weight != null && { weight }), ...(bf != null && { bodyFatPct: bf }), measurements: { ...same.measurements, ...measurements }, ...(notes && { notes }) })
      : addBodyCheckIn({ date: stamp(day), weight, bodyFatPct: bf, measurements, notes });
  window.closeSheet('check-in'); cue(good === false ? 'error' : 'select'); refresh();
  toast(good === false ? 'Not saved: storage is full' : was || same ? 'Check-in changed' : 'Check-in saved', { type: good === false ? 'danger' : 'green', action: { label: 'Undo', fn: back } });
};
window.checkDelete = () => {
  if (!C) return; const back = before(); deleteBodyCheckIn(C.id);
  window.closeSheet('check-in'); cue('select'); refresh(); toast('Check-in deleted', { action: { label: 'Undo', fn: back } });
};

// ── THE GOAL ─────────────────────────────────────────────────────────────────
window.weightGoal = () => {
  if (state.profile?.baby) return toast('No goal weight while you are pregnant or soon after a birth');
  const g = goalLbs();
  sheet({ id: 'weight-goal', title: 'Goal weight', width: 420, body: `<label class="pa-f"><span>Goal (${wUnit()})</span><input class="input" id="wg" type="number" inputmode="decimal" step="any" min="0" value="${g ? shown(g, dispW) : ''}" oninput="document.getElementById('ck-bad').textContent = ''"></label><p class="pa-bad" id="ck-bad" role="alert"></p><p class="dim fs14">A line on the chart, and how far there is to go. It changes no workout and no calorie goal.</p>${g ? '<button class="set-link pa-del" onclick="weightGoalSave(true)">Remove the goal</button>' : ''}`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="weightGoalSave()">Save</button>' });
  el('wg').focus();
};
window.weightGoalSave = (off = false) => {
  const was = goalLbs(), v = numIn('wg'), lbs = off ? null : storeW(v);
  if (!off && !(v != null && lbs >= 50 && lbs <= 1000)) return bad('wg', `Enter a weight in ${wUnit()}.`);
  const least = off ? null : goalFloor();
  if (least && lbs < least.lbs - 0.5) return bad('wg', least.why === 'young' ? 'Under 18 the app sets no goal below what you weigh. If your weight worries you, a doctor is the one to ask.' : `That is underweight for your height. The lowest the app will set is ${fmt(Math.ceil(dispW(least.lbs)), 0)} ${wUnit()}.`);
  setGoalWeight(lbs); window.closeSheet('weight-goal'); cue('select'); refresh();
  toast(off ? 'Goal removed' : 'Goal set', { type: off ? undefined : 'green', action: { label: 'Undo', fn: () => { setGoalWeight(was); refresh(); } } });
};

// ── ONE THING FOLLOWED ───────────────────────────────────────────────────────
let M = null;                                       // the sheet: { key, all }
const HOME = { sleep: ['Sleep', 'sleep'], calories: ['Nutrition', 'nutrition'], protein: ['Nutrition', 'nutrition'], volume: ['Workouts', 'history'] };
const beside = () => { const [k, c] = state.settings?.metricsPlot || []; return M && k === M.key && c && c !== k && seriesFor(String(c))?.points.length ? c : ''; };
window.metricOpen = (key) => {
  const s = seriesFor(String(key)); if (!s) return; M = { key: s.key, all: false };
  const home = HOME[s.key], foot = s.custom ? `<button class="btn btn-fire btn-lg w100" onclick="metricValue('${s.custom}')">Log a value</button>`
    : home ? `<button class="btn btn-secondary btn-lg w100" onclick="closeSheet('metric'); navigate('${home[1]}')">Open ${home[0]}</button>` : '<button class="btn btn-fire btn-lg w100" onclick="checkIn(null, true)">Log a measurement</button>';
  sheet({ id: 'metric', title: esc(s.name), width: 560, body: '<div id="mt-body"></div>', foot, onClose: () => { M = null; } });
  metricBody();
};
function metricBody() {
  const s = M && seriesFor(M.key), box = el('mt-body'); if (!s || !box) return;
  const pts = inRange(s.points), ys = pts.map((p) => p.y), last = s.points.at(-1), d = s.decimals, cmp = beside(), others = seriesCatalog().filter((x) => x.key !== s.key && x.points.length);
  const facts = pts.length > 1 ? [...(Object.hasOwn(HOME, s.key) ? [] : [[signed(ys.at(-1) - ys[0], d), 'Change', toneOf(ys.at(-1) - ys[0], s.dir, d)]]), [fmt(ys.reduce((a, b) => a + b, 0) / ys.length, d), 'Average'], [fmt(Math.min(...ys), d), 'Lowest'], [fmt(Math.max(...ys), d), 'Highest']] : [];
  box.innerHTML = `${last ? `<div class="big-n">${fmt(last.y, d)}<small>${esc(s.unit)}</small></div><p class="dim fs14">${dayWord(localKey(last.x))}</p>` : `<p class="dim">Nothing yet. Log the first one, and after a few there is a line to look at.</p>`}
  ${s.points.length > 1 ? `${rangeHTML('metricRange')}${pts.length ? `<div class="chart-wrap"><canvas id="mt-chart" role="img" aria-label="${esc(s.name)} over time"></canvas></div>` : '<p class="dim fs14">Nothing in this time. Try a longer one.</p>'}${facts.length ? factsHTML(facts) : ''}
  ${others.length ? `<label class="pa-f bs-beside"><span>Compare with</span><select class="input" id="mt-with" onchange="metricBeside(this.value)"><option value="">Nothing</option>${others.map((o) => `<option value="${o.key}"${o.key === cmp ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>${cmp ? sideBySide(s, seriesFor(cmp)) : ''}` : ''}` : ''}
  ${s.custom ? entriesHTML(s) : ''}`;
  drawMetric();
}
const drawMetric = () => { if (M && el('mt-chart')) _drawSeries('mt-chart', M.key, beside()); };
function sideBySide(a, b) {
  const { n, r } = correlate(inRange(a.points), inRange(b.points)), x = r == null ? 0 : Math.abs(+r.toFixed(2));
  return `<p class="fs14 bs-corr">${r == null ? `They share ${n} ${n === 1 ? 'day' : 'days'} in this time, and it takes five to compare them.` : `${x < 0.2 ? 'No clear link' : `${x >= 0.7 ? 'Strong' : x >= 0.4 ? 'Moderate' : 'Weak'} link: ${r > 0 ? 'they tend to rise together' : 'when one rises, the other tends to fall'}`}, over ${n} days (r = ${r.toFixed(2)}). That does not say one causes the other.`}</p>`;
}
function entriesHTML(s) {
  const l = state.metricLog.filter((e) => e.metric === s.custom), some = M.all ? l : l.slice(0, 6);
  return `${l.length ? `<h3 class="brief-h">Entries</h3><div class="dy-list">${some.map((e) => `<button class="ex-row" onclick="metricValue('${s.custom}', ${Number(e.id)})"><span class="ex-row-main"><span class="ex-row-name">${dayWord(localKey(parseWhen(e.date)))}</span></span><span class="ex-row-n"><b>${fmt(e.value, s.decimals)}</b><small>${esc(s.unit)}</small></span></button>`).join('')}${l.length > some.length ? `<button class="sec-link dy-other" onclick="metricAll()">Show all ${l.length}</button>` : ''}</div>` : ''}<button class="set-link pa-del" onclick="metricDrop('${s.custom}')">Stop following this</button>`;
}
window.metricAll = () => { if (M) { M.all = true; metricBody(); } };
window.metricRange = (r) => { window.bodyRange(r); document.querySelector('#metric .bs-range .active')?.focus({ preventScroll: true }); };
window.metricBeside = (k) => { if (!M) return; state.settings.metricsPlot = [M.key, k && seriesFor(String(k)) ? k : '']; save(); cue('select'); metricBody(); el('mt-with')?.focus({ preventScroll: true }); };
const values = () => { const log = JSON.stringify(state.metricLog), defs = JSON.stringify(state.metricDefs); return () => { state.metricDefs = JSON.parse(defs); state.metricLog = JSON.parse(log); save(); refresh(); }; };

let V = null;                                       // a value being written: { id, metric }
window.metricValue = (metric, id = null, on = todayKey()) => {
  const s = seriesFor(`c:${metric}`), e = state.metricLog.find((x) => x.id === id && x.metric === metric) || null; if (!s) return; V = { id: e?.id ?? null, metric };
  sheet({ id: 'metric-one', title: e ? 'Edit this entry' : esc(s.name), width: 420, onClose: () => { V = null; }, body: `<div oninput="document.getElementById('ck-bad').textContent = ''"><div class="pa-form dy-pair"><label class="pa-f"><span>${esc(s.unit || 'Value')}</span><input class="input" id="mv" type="number" inputmode="decimal" step="any" value="${e ? Number(e.value) : ''}"></label>${dateIn('mv-day', e ? localKey(parseWhen(e.date)) : on)}</div><p class="pa-bad" id="ck-bad" role="alert"></p></div>${e ? '<button class="set-link pa-del" onclick="metricValueSave(true)">Delete this entry</button>' : ''}`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="metricValueSave()">Save</button>' });
  el('mv').focus();
};
window.metricValueSave = (off = false) => {
  if (!V) return; const v = numIn('mv'), day = dayOf('mv-day'), was = state.metricLog.find((x) => x.id === V.id);
  if (!off) { if (v == null || !(Math.abs(v) < 1e7)) return bad('mv', 'Enter a number.'); if (!day) return bad('mv-day', 'Pick a day up to today.'); }
  const back = values(); if (was) deleteMetricEntry(was.id);
  const good = off || addMetricEntry(V.metric, v, was && localKey(parseWhen(was.date)) === day ? was.date : stamp(day));
  window.closeSheet('metric-one'); cue('select'); refresh();
  toast(good === false ? 'Not saved: storage is full' : off ? 'Entry deleted' : was ? 'Entry changed' : 'Logged', { type: good === false ? 'danger' : off ? undefined : 'green', action: { label: 'Undo', fn: back } });
};
window.metricDrop = async (id) => {
  const d = Object.hasOwn(state.metricDefs, id) && state.metricDefs[id]; if (!d) return;
  const n = state.metricLog.filter((e) => e.metric === id).length;
  if (n && !await sure(`Stop following ${esc(d.name)}? Its ${n} ${n === 1 ? 'entry is' : 'entries are'} deleted too.`, 'Delete')) return;
  const back = values(); deleteMetricDef(id); window.closeSheet('metric'); cue('select'); refresh(); toast(`${d.name} removed`, { action: { label: 'Undo', fn: back } });
};

// ── SOMETHING NEW TO FOLLOW ──────────────────────────────────────────────────
const taken = (name) => Object.values(state.metricDefs).some((d) => d.name.toLowerCase() === cleanText(name, 40).toLowerCase());
window.metricNew = () => sheet({ id: 'metric-new', title: 'Follow something', width: 480, body: `
  <button class="ex-row" onclick="closeSheet('metric-new'); checkIn(null, true)"><span class="ex-row-main"><span class="ex-row-name">Body measurements</span><span class="ex-row-sub">Body fat, chest, waist, hips, arms, thigh, neck</span></span></button>
  ${PRESETS.map((p, i) => (taken(p.name) ? '' : `<button class="ex-row" onclick="metricPreset(${i})"><span class="ex-row-main"><span class="ex-row-name">${p.name}</span></span><span class="ex-row-n">${p.unit}</span></button>`)).join('')}
  <details class="dy-more"><summary>Something else</summary><div oninput="document.getElementById('ck-bad').textContent = ''"><label class="pa-f"><span>Name</span><input class="input" id="mn" maxlength="40" placeholder="Grip strength" autocomplete="off"></label><div class="pa-form dy-pair bs-own"><label class="pa-f"><span>Unit</span><input class="input" id="mn-unit" maxlength="12" placeholder="kg" autocapitalize="off" autocomplete="off"></label><label class="pa-f"><span>Better when it is</span><select class="input" id="mn-dir"><option value="up">Higher</option><option value="down">Lower</option><option value="none">Neither</option></select></label></div><p class="pa-bad" id="ck-bad" role="alert"></p><button class="btn btn-secondary btn-lg w100" onclick="metricOwn()">Add it</button></div></details>` });
const made = (id) => { if (!id) return; window.closeSheet('metric-new'); cue('select'); refresh(); window.metricOpen(`c:${id}`); window.metricValue(id); };
window.metricPreset = (i) => { const p = PRESETS[i]; if (p && !taken(p.name)) made(addMetricDef(p)); };
window.metricOwn = () => {
  const name = el('mn').value.trim(); if (!cleanText(name, 40).trim()) return bad('mn', 'Give it a name.');
  if (taken(name)) return bad('mn', 'You already follow something with that name.');
  made(addMetricDef({ name, unit: el('mn-unit').value.trim(), dir: el('mn-dir').value, decimals: 1 }));
};
