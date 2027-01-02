// ═══════════════════════════════════════════
//   FITNESS FORGE — Food
//   Log → Nutrition: a day's calories, protein, carbs and fat against its goal,
//   what was eaten meal by meal, water, and the last two weeks. Food comes
//   from what this person has logged before, then from about 5,000 everyday foods
//   (data/foods.js, USDA), found and measured in engine/foods.js. All on the device.
// ═══════════════════════════════════════════

import { state, nutritionDay, addFoodEntry, addFoodEntries, removeFoodEntry, saveMeal, deleteMeal, updateFoodEntry, logWater, localDateStr, save, burnNow, burnFormula, burnRead, burnOffer, setBurn, burnLater, foodGoal, toDisplayWeight, weightUnitLabel, onGlp, glpProtein } from '../store.js';
import { initDailyChart } from './charts.js';
import { pageHeader, sheet, toast, icon, dayWord, clockWord, spanWord } from './ui.js';
import { fastAte } from './fasting.js';
import { dawnMeal } from './dawn.js';
import { littleFood } from '../engine/health.js';
import { cue } from './feedback.js';
import { plain, readFoods, readQuery, findFoods, partsOf, commonFor, unitsOf, usualAmount, amountFor, amountText, isWeight, stepOf, startIn, inGrams, timesFood, richFoods, cleanDiet, eats } from '../engine/foods.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Pre-Workout', 'Post-Workout'];
const mealWord = (m) => ({ 'Pre-Workout': 'Before training', 'Post-Workout': 'After training', Snack: 'Snacks' })[m] || m;
const KEYS = ['calories', 'protein', 'carbs', 'fat'], GLASSES = 8;
const FMT = [0, 1].map((dp) => new Intl.NumberFormat('en-US', { maximumFractionDigits: dp })), num = (v, dp = 0) => FMT[dp].format(Number(v) || 0);
const refresh = () => window.refreshCurrentPage?.();
const today = () => localDateStr();
const shift = (d, n) => { const x = new Date(`${d}T12:00`); x.setDate(x.getDate() + n); return localDateStr(x); };
const small = (w) => w.replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase());
let _day = null, _show = 'calories';        // a past day being looked at (null: today); what the chart draws
const day = () => _day || today();

// ── THE PAGE ────────────────────────────────────────────────────────────────
export function renderNutrition() {
  setTimeout(loadFoods, 400);      // so the first search does not wait for it
  if (!document.getElementById('page-nutrition')?.classList.contains('active') && !document.getElementById('food')) _day = null;
  const d = nutritionDay(day());
  return `${pageHeader('Nutrition')}
${dayBar()}
${day() === today() ? fastHTML() || littleHTML() || offerHTML() : ''}<div class="dy-cols"><div class="dy-col">${sumHTML(d)}${waterHTML(d)}</div>
<div class="dy-col">${mealsHTML(d)}${chartHTML()}</div></div>`;
}
const dayBar = () => `<div class="nu-day"><button class="nu-step" aria-label="The day before" onclick="nuDay('${shift(day(), -1)}')">${icon('chevron-left')}</button>
  <label><b>${dayWord(day())}</b><input type="date" id="nu-date" aria-label="Pick a day" max="${today()}" value="${day()}" onclick="this.showPicker?.()" onchange="nuDay(this.value)"></label>
  <button class="nu-step" aria-label="The day after" onclick="nuDay('${shift(day(), 1)}')" ${day() >= today() ? 'disabled' : ''}>${icon('chevron-right')}</button></div>`;
const left = (have, goal, unit) => { const n = Math.round(goal) - Math.round(have); return n > 0 ? `${num(n)}${unit} left` : n < 0 ? `${num(-n)}${unit} over` : 'Reached'; };
const bar = (have, goal, cls = '') => `<i class="nu-bar ${cls}" aria-hidden="true"><i style="width:${Math.min(100, (have / goal) * 100 || 0).toFixed(1)}%"></i></i>`;
// On weight loss medicine: a week with very little in it is said, never praised.
function littleHTML() {
  const l = onGlp() && littleFood(state.nutritionLog, today()); if (!l) return '';
  return `<section class="card nudge" id="nu-little"><div><h2>That is very little food</h2><p>About ${num(l.kcal)} kcal a day on the ${l.days} days you logged this week. Under 1,200 it is hard to get the vitamins, minerals and protein you need. If nothing is missing from your log, tell whoever prescribes your medicine.</p></div></section>`;
}
// Protein first, for somebody who cannot eat much: it is what keeps muscle.
function proteinHTML(d) {
  if (!onGlp()) return ''; const g = glpProtein();
  return `<div class="nu-cal"><span class="big-n">${num(d.protein)}<small>of ${num(g)} g protein</small></span><span>${left(d.protein, g, ' g').replace(/.* over$/, 'Reached')}</span></div>${bar(d.protein, g, 'is-protein')}`;
}
function sumHTML(d) {
  // Without a profile there is no goal to hold anyone to, only what was eaten.
  const goal = state.profile?.tdee ? d.target || {} : {}, has = (k) => Number(goal[k]) > 0;
  return `<section class="card nu-sum">${proteinHTML(d)}<div class="nu-cal"><span class="big-n">${num(d.calories)}<small>${has('calories') ? `of ${num(goal.calories)} kcal` : 'kcal'}</small></span>${has('calories') ? `<span>${left(d.calories, goal.calories, '')}</span>` : ''}</div>${has('calories') ? bar(d.calories, goal.calories, 'is-cal') : ''}
  ${goal.low ? '<p class="dim fs14 nu-low">A low day in your week.</p>' : ''}<div class="nu-macros${onGlp() ? ' is-two' : ''}">${[['Protein', 'protein'], ['Carbs', 'carbs'], ['Fat', 'fat']].filter(([, k]) => k !== 'protein' || !onGlp()).map(([l, k]) => `<div><span>${l}</span><b>${num(d[k])} g</b>${has(k) ? `${bar(d[k], goal[k], `is-${k}`)}<span>${left(d[k], goal[k], ' g')}</span>` : ''}</div>`).join('')}</div>
  <button class="btn btn-fire btn-lg w100" id="nu-log" onclick="foodOpen()">Log food</button>
  ${state.profile?.tdee ? '' : '<p class="dim fs14 nu-goal">Your height, age and how active you are give you a daily goal. <button class="sec-link" onclick="setOpen(\'about\')">Add them</button></p>'}
  ${has('calories') && day() === today() ? '<button class="sec-link nu-how" onclick="goalHow()">Where this goal comes from</button>' : ''}<button class="sec-link nu-rich" onclick="foodOpen(null, true)">Foods with a lot of protein</button></section>`;
}

// Food logged while a fast is running: one of the two is out of date.
function fastHTML() {
  const e = fastAte(); if (!e) return '';
  return `<section class="card nudge fast-ate"><div><h2>Your fast is still running</h2><p>You logged food at ${clockWord(e.t)}, ${spanWord((e.t - Date.parse(state.activeFast.startTime)) / 6e4)} into it.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="fastEndNow(${e.t})">End it at ${clockWord(e.t)}</button><button class="sec-link" onclick="fastKeep(${e.t})">Still fasting</button></div></section>`;
}

// ── A GOAL THAT FOLLOWS THE SCALES ──────────────────────────────────────────
// The formula is a first guess. Food logged and weigh-ins say what someone
// really burns (engine/energy.js); a better goal is offered, never just changed.
const perWeek = (lb) => { const v = Math.abs(toDisplayWeight(lb)); return v < 0.1 ? 'stayed level' : `went ${lb < 0 ? 'down' : 'up'} ${num(v, 1)} ${weightUnitLabel()} a week`; };
function offerHTML() {
  const o = state.profile?.tdee ? burnOffer() : null; if (!o) return '';
  const up = o.next.calories > o.now.calories;
  return `<section class="card nudge" id="burn-offer"><div><h2>${up ? 'You can eat a little more' : 'Your goal is a little high'}</h2><p>You ate about ${num(o.read.avg)} kcal a day and your weight ${perWeek(o.read.perWeek)}, so you burn ${up ? 'more' : 'less'} than the goal assumes. ${num(o.next.calories)} a day would fit better than ${num(o.now.calories)}.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="goalUse()">Use ${num(o.next.calories)}</button><button class="sec-link" onclick="goalHow()">See why</button><button class="sec-link" onclick="goalLater()">Not now</button></div></section>`;
}
const need = (n, w) => `${n} more ${w}${n === 1 ? '' : 's'}`;
function howBody() {
  const now = burnNow(), formula = burnFormula(), goal = foodGoal().calories, r = burnRead(), o = burnOffer({ ask: true }), learned = !!state.burn?.kcal && now === state.burn.kcal, by = goal - now;
  const row = (l, v) => `<li><span>${l}</span>${v}</li>`, wants = r?.status === 'short' ? [r.needFood && need(r.needFood, 'full day') + ' of food', r.needWeighs && need(r.needWeighs, 'weigh-in'), r.needDays && `${need(r.needDays, 'day')} between the first weigh-in and the last`].filter(Boolean) : [];
  const said = !r ? '' : r.status === 'short' ? `Log your food and weigh in now and then, and the app can work out what you really burn. Still needed, within four weeks: ${wants.length ? wants.join(', ') : 'fewer gaps in the food log'}.`
    : r.status === 'noisy' ? 'Your weigh-ins jump around too much to read yet. A few more, at the same time of day, will settle it.'
    : r.status === 'odd' ? (r.way === 'low' ? 'What you logged is far less than your weight says you ate. Most often some food is missing from the log, so nothing is changed.' : 'What you logged is far more than your weight says you ate, so nothing is changed. Check for a food that was logged with too much.')
    : `Over the last ${r.span} days you ate about ${num(r.avg)} kcal a day on the ${r.food} days you logged, and your weight ${perWeek(r.perWeek)}. That comes to about ${num(r.raw)} burned a day, give or take ${num(r.margin)}.`;
  return `<ul class="pg-miles nu-sums">${row('You burn about', `${num(now)} kcal a day`)}${row('For your goals', by ? `${num(Math.abs(by))} ${by < 0 ? 'under' : 'over'}` : 'as much as you burn')}${row('Your goal', `<b>${num(goal)} kcal</b>`)}</ul>
  <p class="nu-say">${learned ? `The first line comes from your own log. The formula alone says ${num(formula)}.` : 'The first line comes from a formula: your size, age, sex and how active your days are. For any one person it can be a few hundred off.'}</p>
  <h3 class="brief-h">What your log says</h3><p class="nu-say">${said}</p>
  ${o ? `<p class="nu-say">Going ${o.next.calories > o.now.calories ? 'up' : 'down'} to ${num(o.next.calories)} would fit it better.${Math.abs(o.read.burn - o.from) > 250 ? ' It moves in steps, so there may be another in a week.' : ''}</p><button class="btn btn-fire btn-lg w100" onclick="goalUse()">Use ${num(o.next.calories)} kcal</button>` : r?.status === 'ready' ? `<p class="nu-say">${Math.abs(r.burn - now) > 75 && learned ? 'Your goal changed in the last week. The next step, if one is still needed, comes after that.' : Math.abs(r.burn - now) > 75 ? 'Your goal stays where it is.' : 'Your goal already fits that, near enough.'}</p>` : ''}
  ${learned ? '<button class="btn btn-secondary btn-lg w100 nu-back" onclick="goalFormula()">Go back to the formula</button>' : ''}
  <div class="snd-row"><div><div class="snd-name">Suggest a better goal</div><div class="snd-note">When your log shows one. It is never changed without asking</div></div><button class="switch" role="switch" aria-checked="${state.settings.foodGoal !== false}" aria-label="Suggest a better goal" onclick="goalAsk()"><i></i></button></div>
  <p class="dim fs14">An estimate, not medical advice. A pound of body weight is counted as 3,500 kcal, and water can hide a week or two. If food or weight is hard for you, or you are pregnant or ill, ask a doctor or dietitian for a number instead.</p>`;
}
const redoHow = () => { const b = document.querySelector('#goal-how .modal-body'); if (b) b.innerHTML = howBody(); refresh(); };
window.goalHow = () => { if (state.profile?.tdee) sheet({ id: 'goal-how', title: 'Your calorie goal', width: 520, body: howBody() }); };
window.goalUse = () => {
  const o = burnOffer({ ask: true }); if (!o) return;
  const undo = setBurn(o.to); cue('setDone'); redoHow();
  toast(`Your goal is ${num(foodGoal().calories)} kcal now`, { type: 'green', action: { label: 'Undo', fn: () => { undo(); redoHow(); } } });
};
window.goalLater = () => { burnLater(); cue('select'); refresh(); toast('Kept as it is. You can look again under Where this goal comes from.', { ms: 5000 }); };
window.goalFormula = () => { const undo = setBurn(null, { no: Date.now() }); cue('select'); redoHow(); toast('Back to the formula', { action: { label: 'Undo', fn: () => { undo(); redoHow(); } } }); };
window.goalAsk = () => { state.settings.foodGoal = state.settings.foodGoal === false; save(); cue('select'); redoHow(); document.querySelector('#goal-how .switch')?.focus({ preventScroll: true }); };
const waterHTML = (d) => `<section class="card nu-water"><div><h2>Water</h2><p>${num(d.water)} of ${GLASSES} glasses</p></div><div class="pl-step"><button aria-label="One glass less" onclick="waterBy(-1)" ${d.water > 0 ? '' : 'disabled'}>−</button><button aria-label="Add a glass" onclick="waterBy(1)" ${d.water < 30 ? '' : 'disabled'}>+</button></div>
  <div class="nu-glasses" aria-hidden="true">${Array.from({ length: GLASSES }, (_, i) => `<i class="${i < d.water ? 'on' : ''}"></i>`).join('')}</div></section>`;
const macroText = (e) => [['protein', 'protein'], ['carbs', 'carbs'], ['fat', 'fat']].filter(([k]) => Number(e[k]) > 0).map(([k, l]) => `${num(e[k])} g ${l}`).join(' · ');
const said = (a) => (a ? (a.u === 'usual portion' && a.g && a.n === 1 ? `${num(a.g)} g` : amountText(a.n, a.u)) : '');
const rowSub = (e) => [esc(said(e.amt)), macroText(e)].filter(Boolean).join(' · ');
const sum = (l, k) => l.reduce((a, e) => a + (Number(e[k]) || 0), 0);
function mealsHTML(d) {
  if (!d.entries.length) {
    const was = nutritionDay(shift(day(), -1)).entries, n = was.length;
    return `<section class="card empty-next"><p>${d.calories > 0 ? 'Only the totals were kept for this day.' : `Nothing logged ${day() === today() ? 'yet today' : 'on this day'}. ${n > 1 ? `${day() === today() ? 'Yesterday' : 'The day before'} had ${n} foods, ${num(sum(was, 'calories'))} kcal.` : 'Type it the way you would say it: 2 eggs and toast.'}`}</p>${n > 1 && !(d.calories > 0) ? `<button class="btn btn-secondary" onclick="dayCopy('${shift(day(), -1)}', '${day()}')">Copy ${day() === today() ? 'yesterday' : 'the day before'}</button>` : ''}</section>`;
  }
  const by = new Map(MEALS.map((m) => [m, []]));
  for (const e of [...d.entries].reverse()) { const m = e.meal || 'Snack'; if (!by.has(m)) by.set(m, []); by.get(m).push(e); }
  return [...by].filter(([, l]) => l.length).map(([m, l]) => `<section class="card list-card dy-list nu-meal"><div class="card-head"><h2>${esc(mealWord(m))}</h2><span>${num(sum(l, 'calories'))} kcal</span></div>${l.map((e) => `<button class="ex-row" onclick="foodEdit(${e.id})"><span class="ex-row-main"><span class="ex-row-name">${esc(e.name || 'Food item')}</span>${rowSub(e) ? `<span class="ex-row-sub">${rowSub(e)}</span>` : ''}</span><span class="ex-row-n"><b>${num(e.calories)}</b></span></button>`).join('')}${l.length > 1 && !mealLike(l) ? `<button class="sec-link nu-keep" onclick="mealKeep(${Number(l[0].id)})">Save as a meal</button>` : ''}</section>`).join('') + (day() === today() ? '' : `<button class="btn btn-secondary btn-lg w100" onclick="dayCopy('${day()}', '${today()}')">Copy this day to today</button>`);
}

// Two weeks up to today, one thing at a time.
const TREND = { calories: ['Calories', 'kcal', 'fire'], protein: ['Protein', 'g', 'fire'], carbs: ['Carbs', 'g', 'steel'], fat: ['Fat', 'g', 'ember'] };
function trend() { const by = new Map(state.nutritionLog.map((d) => [d.date, d])); return Array.from({ length: 14 }, (_, i) => { const date = shift(today(), i - 13), d = by.get(date), v = d?.[_show]; return { date, v: v > 0 ? v : null, goal: state.profile?.tdee ? Number((date === today() ? nutritionDay() : d)?.target?.[_show]) || null : null }; }); }
function chartHTML() {
  const from = shift(today(), -13);
  if (state.nutritionLog.filter((d) => d.date >= from && d.date <= today() && d.calories > 0).length < 3) return '';
  return `<section class="card dy-chart"><div class="card-head"><h2>Two weeks</h2></div><div class="snd-chips" role="group" aria-label="Show">${Object.entries(TREND).map(([k, [l]]) => `<button class="seg-btn${k === _show ? ' active' : ''}" aria-pressed="${k === _show}" onclick="nuShow('${k}')">${l}</button>`).join('')}</div><div class="chart-wrap"><canvas id="food-chart" role="img" aria-label="${TREND[_show][0]} a day, last two weeks"></canvas></div></section>`;
}
export function scheduleNutritionCharts() {
  setTimeout(() => {
    if (!document.getElementById('food-chart')) return;
    const days = trend(), at = days.findLast((d) => d.v), [, unit, color] = TREND[_show];
    initDailyChart('food-chart', days, { color, fmt: (v) => `${num(v)}<span> ${unit}</span>`, tick: (v) => (unit === 'g' ? `${v} g` : num(v)), note: at ? (at.date === today() ? 'Today so far' : dayWord(at.date)) : '' });
  }, 0);
}
window.nuShow = (k) => { if (!Object.hasOwn(TREND, k)) return; _show = k; cue('select'); refresh(); };
window.nuDay = (d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < '1990-01-01') return refresh(); _day = d >= today() ? null : d; cue('select'); refresh(); };
window.waterBy = (n) => {
  const d = day(), was = nutritionDay(d).water; logWater(was + n, d); cue('select'); refresh();
  document.querySelectorAll('.nu-water button')[n < 0 ? 0 : 1]?.focus({ preventScroll: true });
  if (n > 0) toast('A glass of water added', { action: { label: 'Undo', fn: () => { logWater(Math.max(0, nutritionDay(d).water - n), d); refresh(); } } });
};

// ── LOGGING FOOD ────────────────────────────────────────────────────────────
// Everything ever logged, once each, with the amounts it had the last time.
// `usual` is how often it was in this meal, newer days counting for more.
export function foodsFrom(log, meal, now = Date.now()) {
  const by = new Map();
  for (const d of log) for (const e of d.entries || []) {
    if (e.sum) continue;   // a whole day, from long ago
    const key = plain(e.name); if (!key || key === 'food item') continue;
    if (!by.has(key)) by.set(key, { key, name: e.name, ...Object.fromEntries(KEYS.map((k) => [k, Number(e[k]) || 0])), usual: 0, last: d.date, amt: e.amt || null });
    if (e.meal === meal) by.get(key).usual += 0.96 ** Math.max(0, (now - Date.parse(d.date)) / 864e5 || 0);
  }
  return [...by.values()];
}
const mealNow = () => dawnMeal() || _mealNow();
const _mealNow = () => { const d = new Date(), h = d.getHours() + d.getMinutes() / 60; return h >= 4 && h < 10.5 ? 'Breakfast' : h >= 11 && h < 15 ? 'Lunch' : h >= 17.5 && h < 22 ? 'Dinner' : 'Snack'; };
let F = null, _list = [], _rows = [];   // the sheet: { meal, q, view: 'list' | 'amount' | 'form', did: {key: n}, pick, turn }; what was logged before; the rows on screen
const el = (id) => document.getElementById(id);
const metric = () => weightUnitLabel() === 'kg';

let _foods = null, _byId = new Map(), _asked = null;
function loadFoods() {
  return _asked ||= import('../data/foods.js').then(({ FOODS, PORTIONS }) => { _foods = readFoods(FOODS, PORTIONS); _byId = new Map(_foods.map((f) => [f.id, f])); drawList(); })
    .catch(() => { _asked = null; });   // offline before it was ever kept: what they logged themselves still works
}

// From another page it opens on the day given, today if none is.
window.foodOpen = (d = null, rich = false) => {
  if (d || !el('page-nutrition')?.classList.contains('active')) _day = d && d < today() ? d : null;
  F = { meal: mealNow(), q: '', did: {}, view: 'list', pick: null, turn: {}, rich }; loadFoods();
  _list = foodsFrom(state.nutritionLog, F.meal);
  sheet({ id: 'food', title: 'Log food', width: 520, body: '<div id="fd-body"></div>', foot: '<div id="fd-foot"></div>', onClose: () => { F = null; setTimeout(() => el('nu-log')?.focus({ preventScroll: true }), 0); } });
  drawSheet();
  if (matchMedia('(hover: hover)').matches) el('fd-q')?.focus();
};
const whereHTML = () => `<div class="fd-at"><select class="input" id="fd-meal" aria-label="Meal" onchange="foodMeal(this.value)">${options(F.meal)}</select><input class="input" type="date" id="fd-day" aria-label="Day" max="${today()}" value="${day()}" onchange="foodDay(this.value)"></div>`;
const options = (now) => [...MEALS, ...(now && !MEALS.includes(now) ? [now] : [])].map((m) => `<option value="${esc(m)}"${m === now ? ' selected' : ''}>${esc(mealWord(m))}</option>`).join('');
function drawSheet() {
  if (!F || !el('fd-body')) return;
  const back = '<button class="btn btn-secondary btn-lg" onclick="foodBack()">Back</button>'; el('food').classList.remove('is-finding');
  if (F.view === 'amount') { el('fd-body').innerHTML = amountHTML(F.pick); el('fd-foot').innerHTML = `<div class="sure-acts">${back}<button class="btn btn-fire btn-lg" onclick="foodAddPick()">Add</button></div>`; return showAmount(F.pick); }
  if (F.view === 'form') { el('fd-body').innerHTML = `${whereHTML()}<div class="fd-new">${formHTML({ name: F.q }, true)}</div>`; el('fd-foot').innerHTML = `<div class="sure-acts">${back}<button class="btn btn-fire btn-lg" onclick="foodAddNew()">Add</button></div>`; return; }
  el('fd-body').innerHTML = `<input type="search" class="lib-search" id="fd-q" placeholder="Food, or 2 eggs and toast" aria-label="Search foods" value="${esc(F.q)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search" oninput="foodFind(this.value)">${whereHTML()}<div id="fd-list"></div>`;
  el('fd-foot').innerHTML = '<p class="fd-sum" id="fd-sum"></p><div class="sure-acts"><button class="btn btn-secondary btn-lg" onclick="foodNew()">Enter calories</button><button class="btn btn-fire btn-lg" onclick="closeSheet(\'food\')">Done</button></div>';
  drawList();
}

// ── ONE FOOD, SO MUCH OF IT ─────────────────────────────────────────────────
// Every row is the same thing, wherever it came from: { key, name, amt, calories, protein, carbs, fat }.
const dbRow = (f, ask) => { const a = (ask && amountFor(f, ask, metric())) || usualAmount(f, metric()); return { key: plain(f.name), name: f.name, amt: { ...a, id: f.id }, ...inGrams(f.per, a.n * a.g) }; };
/** One they logged before, at the amount asked for, or else as it was last time. */
function ownRow(f, ask) {
  const db = _byId.get(f.amt?.id), want = db && ask && amountFor(db, ask, metric()); if (want) return { ...f, amt: { ...want, id: db.id }, ...inGrams(db.per, want.n * want.g) };
  const was = f.amt ? f.amt.n * f.amt.g : 0; if (ask?.grams && was) return { ...f, amt: { n: ask.grams, u: 'g', g: 1 }, ...timesFood(f, ask.grams / was) };
  if (ask?.n > 0 && !ask.unit && !(f.amt && isWeight(f.amt.u))) { const n = f.amt?.n || 1; return { ...f, amt: { n: ask.n, u: 'portion', g: 0, ...f.amt, ...(f.amt ? { n: ask.n } : {}) }, ...timesFood(f, ask.n / n) }; }
  return f;
}
/** What the amount can be changed in, and the numbers at any amount. */
function pickOf(row) {
  const db = _byId.get(row.amt?.id), a = row.amt || { n: 1, u: 'portion', g: 0 }, base = { calories: row.calories, protein: row.protein, carbs: row.carbs, fat: row.fat };
  const units = db ? unitsOf(db, metric()) : [[a.u, a.g], ...(a.g && a.u !== 'g' ? [['g', 1]] : [])];
  if (!units.some(([u]) => u === a.u)) units.unshift([a.u, a.g]);
  return { row, units, n: a.n, u: a.u, g: a.g, at: (p) => (db ? inGrams(db.per, p.n * p.g) : timesFood(base, a.g ? (p.n * p.g) / (a.n * a.g) : p.n / a.n)), id: db?.id };
}
const amtOf = (p) => ({ n: p.n, u: p.u, g: p.g, ...(p.id ? { id: p.id } : {}) });
const stepHTML = (p) => `<div class="fd-step"><button type="button" aria-label="Less" onclick="foodStep(-1)">−</button><label><input type="number" id="fd-n" inputmode="decimal" min="0" max="10000" step="any" value="${p.n}" aria-label="How much" oninput="foodN(this.value)"><span id="fd-u"></span></label><button type="button" aria-label="More" onclick="foodStep(1)">+</button></div>
  ${p.units.length > 1 ? `<div class="snd-chips fd-units" role="group" aria-label="Measured in">${p.units.map(([u, g], i) => `<button type="button" class="seg-btn${u === p.u ? ' active' : ''}" aria-pressed="${u === p.u}" onclick="foodUnit(${i})">${esc(u.replace(/^./, (c) => (isWeight(u) ? c : c.toUpperCase())))}${isWeight(u) || !g ? '' : ` <small>${num(g)} g</small>`}</button>`).join('')}</div>` : ''}`;
const amountHTML = (p) => `<h3 class="fd-name">${esc(p.row.name)}</h3>${p.row.items ? `<p class="dim fs14">${esc(foodsOf(p.row.items))}</p>` : ''}<p class="big-n fd-kcal"><span id="fd-kcal"></span><small>kcal</small></p><p class="fd-mac" id="fd-mac"></p>${stepHTML(p)}<p class="pa-bad" id="fd-bad" role="alert"></p>`;
function showAmount(p) {
  if (!p) return; const e = p.at(p);
  if (el('fd-u')) el('fd-u').textContent = isWeight(p.u) ? p.u : amountText(p.n || 1, p.u).replace(/^[\d.¼½¾]+ (× )?/, '');
  document.querySelectorAll('.fd-units button').forEach((b, i) => { const on = p.units[i][0] === p.u; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  if (el('fd-kcal')) { el('fd-kcal').textContent = num(e.calories); el('fd-mac').textContent = macroText(e); return; }
  for (const [id, k] of [['fd-cal', 'calories'], ['fd-pro', 'protein'], ['fd-car', 'carbs'], ['fd-fat', 'fat']]) if (el(id)) el(id).value = e[k] || '';     // the edit sheet: its fields follow
}
const thePick = () => (E ? E.pick : F?.pick);
const setN = (p, n) => { p.n = Math.round(Math.max(0, Math.min(10000, n)) * 100) / 100; };
window.foodN = (v) => { const p = thePick(); if (!p) return; setN(p, Number(v) || 0); el('fd-bad').textContent = ''; showAmount(p); };
window.foodStep = (d) => { const p = thePick(); if (!p) return; const s = stepOf(p.u), n = d > 0 ? Math.floor(p.n / s + 1.001) * s : Math.ceil(p.n / s - 1.001) * s; setN(p, Math.max(s, n)); el('fd-n').value = p.n; el('fd-bad').textContent = ''; cue('select'); showAmount(p); };
window.foodUnit = (i) => { const p = thePick(), un = p?.units[i]; if (!un || un[0] === p.u) return; const grams = p.n * p.g; [p.u, p.g] = un; setN(p, startIn(un, grams)); el('fd-n').value = p.n; cue('select'); showAmount(p); };
window.foodPick = (i) => { const row = F && _rows[i]; if (!row) return; F.pick = row.items ? { row, units: [['meal', 0]], n: 1, u: 'meal', g: 0, at: (p) => Object.fromEntries(KEYS.map((k) => [k, sum(row.items, k) * p.n])) } : pickOf(row); F.view = 'amount'; F.y = el('food').querySelector('.modal-body').scrollTop; drawSheet(); el('food').querySelector('.modal-body').scrollTop = 0; el('food').querySelector('.fd-step button:last-child').focus({ preventScroll: true }); };
window.foodBack = () => { if (!F) return; F.view = 'list'; F.pick = null; drawSheet(); el('food').querySelector('.modal-body').scrollTop = F.y || 0; };
window.foodAddPick = () => {
  const p = F?.pick; if (!p) return; if (!(p.n > 0)) { el('fd-bad').textContent = 'How much was it?'; el('fd-n').focus(); return cue('error'); }
  const row = p.row.items ? { ...p.row, x: p.n } : { ...p.row, ...p.at(p), amt: p.row.amt || p.n !== 1 ? amtOf(p) : null };
  F.view = 'list'; F.pick = null; F.q = ''; drawSheet(); addRow(row); el('food').querySelector('.modal-body').scrollTop = 0;
};

// ── THE LIST ────────────────────────────────────────────────────────────────
const tick = (n, i, name, kcal) => `<button class="fd-hit" onclick="foodAdd(${i})" aria-label="Add ${esc(name)}, ${num(kcal)} kcal"><span class="fd-add${n ? ' is-on' : ''}" aria-hidden="true">${n ? (n > 1 ? `✓ ${n}` : '✓') : '+'}</span></button>`;
const keyOf = (r) => (r.items ? `meal ${r.id}` : r.key);
function rowHTML(r, part = -1) {
  const i = _rows.push(r) - 1, kcal = r.items ? sum(r.items, 'calories') : r.calories, sub = r.items ? `${num(kcal)} kcal · ${esc(foodsOf(r.items))}` : [esc(said(r.amt)), `${num(kcal)} kcal`, r.protein >= 1 ? `${num(r.protein)} g protein` : ''].filter(Boolean).join(' · ');
  return `<div class="ex-row fd-row"><button class="fd-pick" onclick="foodPick(${i})" aria-label="${esc(r.name)}, ${esc(said(r.amt))}, change the amount"><span class="ex-row-name">${esc(r.name)}</span><span class="ex-row-sub">${sub}</span></button>${part >= 0 ? `<button class="fd-turn" onclick="foodTurn(${part})" aria-label="Not ${esc(r.name)}: show another">${icon('refresh-cw')}</button>` : ''}${tick(F.did[keyOf(r)], i, r.name, kcal)}</div>`;
}
const lineHTML = (call, name, sub, sign = '+') => `<button class="ex-row fd-row fd-line" onclick="${call}"><span class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${sub}</span></span><span class="fd-add" aria-hidden="true">${sign}</span></button>`;
function before() { return nutritionDay(shift(day(), -1)).entries.filter((e) => (e.meal || 'Snack') === F.meal); }
const ownHits = (q) => { const w = q.split(' ').filter(Boolean); return w.length ? _list.filter((f) => w.every((x) => f.key.includes(x))).sort((a, b) => b.key.startsWith(q) - a.key.startsWith(q) || b.usual - a.usual) : []; };
/** Everything a search could mean, theirs first. */
function matches(text, max = 30) {
  const ask = readQuery(text), q = plain(text), own = ownHits(q), theirs = own.length ? own : ownHits(ask.q).map((f) => ownRow(f, ask)), had = new Set(theirs.map((f) => f.key));
  return [...theirs.slice(0, max), ...findFoods(_foods || [], ask.q, max).map((f) => dbRow(f, ask)).filter((r) => !had.has(r.key))];
}
let _parts = [];
function drawList() {
  if (!F || F.view !== 'list') return; const box = el('fd-list'); if (!box) return;
  const q = plain(F.q), have = nutritionDay(day()), now = have.entries.filter((e) => (e.meal || 'Snack') === F.meal), goal = state.profile?.tdee ? have.target?.calories : 0;
  _rows = []; _parts = []; el('food').classList.toggle('is-finding', !!q);
  el('fd-sum').textContent = have.entries.length ? `${mealWord(F.meal)} ${num(sum(now, 'calories'))} kcal${goal ? ` · ${left(have.calories, goal, '').toLowerCase()} ${day() === today() ? 'today' : 'that day'}` : ` · ${num(have.calories)} ${day() === today() ? 'today' : 'that day'}`}` : '';
  if (q) {
    const w = q.split(' '), kept = byMeal().filter((m) => w.every((x) => plain(m.name).includes(x))), several = !kept.length && !ownHits(q).length && _foods ? partsOf(F.q, _foods) : null;
    if (several) {
      _parts = several.map((t) => { const l = matches(t, 6); return { t, l, r: l.length ? l[(F.turn[t] || 0) % l.length] : null }; });
      const all = _parts.filter((p) => p.r);
      box.innerHTML = `${all.length > 1 ? lineHTML('foodAll()', `Add all ${all.length}`, `${num(all.reduce((a, p) => a + p.r.calories, 0))} kcal`) : ''}${_parts.map((p, i) => (p.r ? rowHTML(p.r, p.l.length > 1 ? i : -1) : lineHTML(`foodNew(${i})`, `New food: ${esc(p.t)}`, 'Not found. Write it in yourself'))).join('')}`; return;
    }
    const l = matches(F.q);
    box.innerHTML = `${kept.map((m) => rowHTML(m)).join('')}${l.map((r) => rowHTML(r)).join('')}${lineHTML('foodNew()', `New food: ${esc(F.q.trim())}`, l.length ? 'Not one of these? Write it in yourself' : _foods ? 'Not found. Write it in yourself' : 'Write it in yourself')}`; return;
  }
  if (F.rich) { box.innerHTML = richHTML(); return; }
  const usual = _list.filter((f) => f.usual > 0).sort((a, b) => b.usual - a.usual).slice(0, 8), rest = _list.filter((f) => !usual.includes(f)), copy = before(), here = F.meal === 'Snack' ? 'as a snack' : ['Breakfast', 'Lunch', 'Dinner'].includes(F.meal) ? `at ${F.meal.toLowerCase()}` : small(mealWord(F.meal)).toLowerCase();
  const same = copy.length && !now.length && !mealLike(copy) ? lineHTML('foodSame()', `Same as ${day() === today() ? 'yesterday' : 'the day before'}`, `${num(sum(copy, 'calories'))} kcal · ${esc([...copy].reverse().map((e) => e.name).join(', '))}`) : '';
  const more = rest.slice(0, 40), kept = byMeal(), few = kept.slice(0, 4), had = new Set(_list.map((f) => f.key)), common = usual.length < 5 && _foods ? commonFor(_foods, F.meal, 90).filter((f) => eats(state.settings.diet, f.name)).map((f) => dbRow(f)).filter((r) => !had.has(r.key)).slice(0, 12) : [];
  box.innerHTML = `${same}${lineHTML('foodRich()', 'A lot of protein', cleanDiet(state.settings.diet) === 'all' ? 'What to pick when you need more of it' : `${DIET[state.settings.diet]} foods that have it`, '›')}${few.length ? `<div class="fd-h"><h3 class="brief-h">Your meals</h3><button class="sec-link" onclick="mealList()">${kept.length > few.length ? `All ${kept.length}` : 'Edit'}</button></div>${few.map((m) => rowHTML(m)).join('')}` : ''}${usual.length ? `<h3 class="brief-h">${F.meal === 'Snack' ? 'Usual snacks' : ['Breakfast', 'Lunch', 'Dinner'].includes(F.meal) ? `Usual for ${F.meal.toLowerCase()}` : `Usual ${small(mealWord(F.meal)).toLowerCase()}`}</h3>${usual.map((r) => rowHTML(r)).join('')}` : ''}
    ${common.length ? `<h3 class="brief-h">Common ${here}</h3>${common.map((r) => rowHTML(r)).join('')}` : ''}${more.length ? `<h3 class="brief-h">${usual.length ? 'Everything else, newest first' : 'Logged before'}</h3>${more.map((r) => rowHTML(r)).join('')}` : ''}${rest.length > more.length ? `<p class="dim fs13">Search for the other ${rest.length - more.length}.</p>` : ''}
    <p class="dim fs13 fd-src">${_foods ? 'Foods you have not logged before are averages from USDA FoodData Central. When there is a label, the label is right.' : ''}</p>`;
}
// Foods with a lot of protein, for what somebody eats.
const DIET = { all: 'Everything', veg: 'Vegetarian', vegan: 'Vegan' };
function richHTML() {
  const diet = cleanDiet(state.settings.diet), l = _foods ? richFoods(_foods, diet, metric()) : [];
  return `<div class="fd-h"><h3 class="brief-h">A lot of protein</h3><button class="sec-link" onclick="foodRich(false)">Back to all foods</button></div>
  <div class="snd-chips" role="group" aria-label="What you eat">${Object.entries(DIET).map(([k, w]) => `<button class="seg-btn${k === diet ? ' active' : ''}" aria-pressed="${k === diet}" onclick="foodDiet('${k}')">${w}</button>`).join('')}</div>
  ${l.length ? `<p class="dim fs14 fd-rich">The most protein for the calories first.</p>${l.map(({ food, n, u, g }) => rowHTML({ key: plain(food.name), name: food.name, amt: { n, u, g, id: food.id }, ...inGrams(food.per, n * g) })).join('')}` : '<p class="dim fs14 fd-rich">The list has not loaded yet. It needs a connection the first time.</p>'}
  ${diet === 'vegan' ? '<p class="dim fs14 fd-rich">Few plant foods have vitamin B12. Fortified foods or a supplement cover it: <a href="https://www.nhs.uk/live-well/eat-well/how-to-eat-a-balanced-diet/the-vegan-diet/" target="_blank" rel="noopener noreferrer">NHS, the vegan diet ↗</a></p>' : ''}
  <p class="dim fs13 fd-src">Averages from USDA FoodData Central. When there is a label, the label is right.</p>`;
}
window.foodRich = (on = true) => { if (!F) return window.foodOpen(null, true); F.rich = !!on; F.q = ''; if (el('fd-q')) el('fd-q').value = ''; cue('select'); drawList(); el('food').querySelector('.modal-body').scrollTop = 0; el('fd-list').querySelector('button')?.focus({ preventScroll: true }); };
window.foodDiet = (k) => { if (!Object.hasOwn(DIET, k)) return; if (k === 'all') delete state.settings.diet; else state.settings.diet = k; save(); cue('select'); drawList(); el('fd-list')?.querySelector('[aria-label="What you eat"] .active')?.focus({ preventScroll: true }); };
// Meals that were saved, the ones for this time of day first.
const byMeal = () => [...state.meals].sort((a, b) => (b.meal === F.meal) - (a.meal === F.meal));
const foodsOf = (l) => l.map((e) => e.name).join(', ');
window.foodFind = (q) => { if (!F) return; F.q = String(q).slice(0, 120); F.turn = {}; drawList(); el('food').querySelector('.modal-body').scrollTop = 0; };
window.foodMeal = (m) => { if (!F) return; F.meal = m; _list = foodsFrom(state.nutritionLog, m); drawList(); };
window.foodDay = (d) => { if (!F || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d < '1990-01-01') return; _day = d >= today() ? null : d; el('fd-day').value = day(); refresh(); drawList(); };
window.foodNew = (part = -1) => { if (!F) return; const t = _parts[part]?.t; F.view = 'form'; const q = F.q; if (t) F.q = t; drawSheet(); F.q = q; F.part = t || null; el('food').querySelector('.modal-body').scrollTop = 0; el('fd-cal')?.focus(); };
window.foodTurn = (i) => { const t = F && _parts[i]?.t; if (!t) return; F.turn[t] = (F.turn[t] || 0) + 1; cue('select'); drawList(); el('fd-list').querySelector(`[onclick="foodTurn(${i})"]`)?.focus({ preventScroll: true }); };

// Kept, said, and one tap from being taken back. The sheet stays for the next one.
function kept(ids, words, keys = []) {
  const d = day(); cue('select'); refresh(); drawList();
  toast(words, { type: 'green', action: { label: 'Undo', fn: () => { ids.forEach((id) => removeFoodEntry(id, d)); if (F) for (const k of keys) F.did[k] = Math.max(0, (F.did[k] || 0) - 1); refresh(); if (F?.view === 'list') { _list = foodsFrom(state.nutritionLog, F.meal); drawList(); } } } });
}
const on = () => (small(dayWord(day())) === 'today' ? '' : `, ${small(dayWord(day()))}`);
function addRow(r) {
  const key = keyOf(r), l = r.items ? r.items.map((f) => (r.x && r.x !== 1 ? { ...f, ...timesFood(f, r.x), amt: f.amt ? { ...f.amt, n: f.amt.n * r.x } : null } : f)) : [r];
  const ids = addFoodEntries(l.map((f) => ({ ...f, meal: F.meal })), day()).map((e) => e.id); F.did[key] = (F.did[key] || 0) + 1; F.turn = {};
  if (F.q || !_list.length) _list = foodsFrom(state.nutritionLog, F.meal);
  kept(ids, r.items ? `${r.name} added, ${ids.length} ${ids.length === 1 ? 'food' : 'foods'}${on()}` : `${r.name} added${on()}`, [key]);
}
// Found by typing: the search empties for the next food, with the keyboard still there.
const nextFind = () => { const typing = document.activeElement === el('fd-q') || !!F.q; F.q = ''; if (el('fd-q')) el('fd-q').value = ''; return typing; };
window.foodAdd = (i) => {
  const r = F && _rows[i]; if (!r) return; const at = el('food').querySelector('.modal-body'), y = at.scrollTop;
  if (F.q && _parts.length > 1) { const p = _parts.find((x) => x.r === r); if (p) { const left = _parts.filter((x) => x !== p).map((x) => x.t); addRow(r); F.q = left.join(', '); el('fd-q').value = F.q; return drawList(); } }
  const typed = F.q && nextFind(); addRow(r); at.scrollTop = typed ? 0 : y;
  if (typed) el('fd-q').focus({ preventScroll: true }); else el('fd-list').querySelector(`[onclick="foodAdd(${i})"]`)?.focus({ preventScroll: true });
};
window.foodAll = () => {
  const l = F && _parts.filter((p) => p.r); if (!l?.length) return; const lost = _parts.filter((p) => !p.r).map((p) => p.t);
  const ids = addFoodEntries(l.map((p) => ({ ...p.r, meal: F.meal })), day()).map((e) => e.id), keys = l.map((p) => p.r.key); for (const k of keys) F.did[k] = (F.did[k] || 0) + 1;
  F.q = lost.join(', '); el('fd-q').value = F.q; F.turn = {}; _list = foodsFrom(state.nutritionLog, F.meal);
  kept(ids, `${ids.length} foods added${on()}`, keys); el('food').querySelector('.modal-body').scrollTop = 0; el('fd-q').focus({ preventScroll: true });
};
window.foodSame = () => {
  if (!F) return; const l = before(); if (!l.length) return;
  kept(addFoodEntries([...l].reverse().map((e) => ({ ...e, meal: F.meal })), day()).map((e) => e.id), `${mealWord(F.meal)} added, ${l.length} ${l.length === 1 ? 'food' : 'foods'}`);
};
// A whole day again, each food at its own meal.
window.dayCopy = (from, to) => {
  const l = nutritionDay(from).entries; if (!l.length) return;
  const had = nutritionDay(to).entries.length, items = addFoodEntries([...l].reverse(), to), on = day(); if (to !== on) _day = to === today() ? null : to;
  cue('select'); refresh(); window.scrollTo(0, 0);
  toast(`${items.length} foods copied${to === today() ? ' to today' : ''}${had ? ', beside what was there' : ''}`, { type: 'green', action: { label: 'Undo', fn: () => { items.forEach((e) => removeFoodEntry(e.id, to)); _day = on === today() ? null : on; refresh(); } } });
};

// ── MEALS, SAVED ────────────────────────────────────────────────────────────
// The same foods, whatever their order: already kept, so it is not offered again.
const sig = (l) => l.map((e) => `${plain(e.name)} ${Math.round(e.calories)}`).sort().join('|');
const mealLike = (l) => state.meals.some((m) => sig(m.items) === sig(l));
let K = null;   // the meal in the sheet: { id, meal, items }
function mealSheet(name) {
  sheet({ id: 'meal-one', title: K.id ? 'Edit meal' : 'Save as a meal', width: 480, onClose: () => { K = null; }, body: `<label class="pa-f"><span>Name</span><input class="input" id="ml-name" maxlength="60" value="${esc(name)}" autocomplete="off" oninput="document.getElementById('fd-bad').textContent = ''"></label><p class="pa-bad" id="fd-bad" role="alert"></p><div id="ml-items"></div>${K.id ? '<button class="set-link pa-del" onclick="mealDelete()">Delete this meal</button>' : '<p class="dim fs14">It goes to the top when you log food, and adds everything in one tap.</p>'}`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="mealSave()">Save</button>' });
  mealItems();
}
const mealItems = () => { el('ml-items').innerHTML = K.items.map((e, i) => `<div class="log-row"><span class="ex-row-main"><span class="ex-row-name">${esc(e.name)}</span><span class="ex-row-sub">${num(e.calories)} kcal${rowSub(e) ? ` · ${rowSub(e)}` : ''}</span></span>${K.items.length > 1 ? `<button class="bs-x" aria-label="Leave out ${esc(e.name)}" onclick="mealOut(${i})">✕</button>` : ''}</div>`).join(''); };
window.mealKeep = (id) => {
  const one = nutritionDay(day()).entries.find((e) => e.id === id); if (!one) return;
  const m = one.meal || 'Snack', items = nutritionDay(day()).entries.filter((e) => (e.meal || 'Snack') === m).reverse(); if (!items.length) return;
  K = { id: null, meal: m, items: items.map((e) => ({ ...e })) }; mealSheet(items.map((e) => e.name.split(/,| and | with /)[0]).slice(0, 2).map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x)).join(' and ').slice(0, 60)); el('ml-name').select?.();
};
window.mealEdit = (id) => { const m = state.meals.find((x) => x.id === id); if (!m) return; K = { id, meal: m.meal, items: m.items.map((e) => ({ ...e })) }; mealSheet(m.name); };
window.mealOut = (i) => { if (!K || K.items.length < 2) return; K.items.splice(i, 1); cue('select'); mealItems(); };
const mealsAgain = () => { refresh(); drawList(); if (el('meals')) el('ml-list').innerHTML = mealListHTML(); };
window.mealSave = () => {
  const name = K && el('ml-name').value.trim(); if (K && !plain(name)) { el('fd-bad').textContent = 'Give it a name.'; el('ml-name').focus(); return cue('error'); } if (!K) return;
  const was = K.id, undo = saveMeal({ ...K, name }); window.closeSheet('meal-one'); cue('select'); mealsAgain();
  toast(was ? 'Meal changed' : `${name} saved`, { type: 'green', action: { label: 'Undo', fn: () => { undo?.(); mealsAgain(); } } });
};
window.mealDelete = () => { if (!K?.id) return; const undo = deleteMeal(K.id); window.closeSheet('meal-one'); cue('select'); if (!state.meals.length) window.closeSheet('meals'); mealsAgain(); toast('Meal deleted', { action: { label: 'Undo', fn: () => { undo(); mealsAgain(); } } }); };
const mealListHTML = () => state.meals.map((m) => `<button class="ex-row" onclick="mealEdit(${m.id})"><span class="ex-row-main"><span class="ex-row-name">${esc(m.name)}</span><span class="ex-row-sub">${esc(foodsOf(m.items))}</span></span><span class="ex-row-n">${num(sum(m.items, 'calories'))} kcal</span></button>`).join('');
window.mealList = () => sheet({ id: 'meals', title: 'Your meals', width: 480, body: `<div id="ml-list">${mealListHTML()}</div>`, foot: '<button class="btn btn-secondary btn-lg w100" onclick="closeSheet(\'meals\')">Done</button>' });

// ── A FOOD, WRITTEN ─────────────────────────────────────────────────────────
// Only the calories are needed. A packet gives its numbers for 100 g: then how much there was.
const cell = (id, label, v, max) => `<label class="pa-f"><span>${label}</span><input class="input" id="${id}" type="number" inputmode="decimal" min="0" max="${max}" step="any" value="${v ? Number(v) : ''}"></label>`;
const formHTML = (e, fresh = false) => `${fresh ? `<div class="snd-chips fd-per" role="group" aria-label="These numbers are for">${[['', 'What I ate'], ['1', '100 g, from a label']].map(([k, l]) => `<button type="button" class="seg-btn${k ? '' : ' active'}" aria-pressed="${!k}" data-per="${k}" onclick="foodPer(this)">${l}</button>`).join('')}</div>` : ''}<div class="pa-form" oninput="document.getElementById('fd-bad').textContent = ''">
  <label class="pa-f is-wide"><span>Calories</span><input class="input" id="fd-cal" type="number" inputmode="numeric" min="0" max="10000" step="any" value="${e.calories ? Number(e.calories) : ''}"></label>${fresh ? '<label class="pa-f is-wide" id="fd-had" hidden><span>How much you had (g)</span><input class="input" id="fd-g" type="number" inputmode="decimal" min="0" max="10000" step="any"></label>' : ''}
  <label class="pa-f is-wide"><span>Name${fresh ? ' (optional)' : ''}</span><input class="input" id="fd-name" maxlength="120" value="${esc(e.name || '')}" autocomplete="off"></label></div>
  <div class="fd-macros" oninput="document.getElementById('fd-bad').textContent = ''">${cell('fd-pro', 'Protein (g)', e.protein, 1000)}${cell('fd-car', 'Carbs (g)', e.carbs, 1000)}${cell('fd-fat', 'Fat (g)', e.fat, 1000)}</div>${fresh ? '<p class="dim fs13 fd-hint">Only the calories are needed. With a name it is one tap next time.</p>' : ''}<p class="pa-bad" id="fd-bad" role="alert"></p>`;
window.foodPer = (b) => { document.querySelectorAll('.fd-per button').forEach((x) => { const yes = x === b; x.classList.toggle('active', yes); x.setAttribute('aria-pressed', yes); }); el('fd-had').hidden = !b.dataset.per; el('fd-bad').textContent = ''; cue('select'); };
function readForm() {
  const bad = (t, id) => { el('fd-bad').textContent = t; el(id)?.focus(); cue('error'); return null; };
  const v = (id) => Number(el(id).value) || 0, name = el('fd-name').value.trim(), per = el('fd-had') && !el('fd-had').hidden, wrong = [['fd-cal', 10000], ['fd-pro', 1000], ['fd-car', 1000], ['fd-fat', 1000], ...(per ? [['fd-g', 10000]] : [])];
  for (const [id, max] of wrong) { if (el(id).validity?.badInput || v(id) < 0) return bad('Numbers from zero up, please.', id); if (v(id) > max) return bad('That is too much for one food. Check the number.', id); }
  let e = { name: plain(name) ? name : 'Food item', calories: v('fd-cal'), protein: v('fd-pro'), carbs: v('fd-car'), fat: v('fd-fat') };
  if (!el('fd-cal').value.trim()) e.calories = Math.round(e.protein * 4 + e.carbs * 4 + e.fat * 9);     // worked out from the rest
  if (!el('fd-cal').value.trim() && !e.calories) return bad('Enter the calories.', 'fd-cal');
  if (per) { const g = v('fd-g'); if (e.calories > 905) return bad('100 g of anything has 900 kcal at most. Check the number.', 'fd-cal'); if (!(g > 0)) return bad('How much did you have, in grams?', 'fd-g'); e = { name: e.name, ...inGrams(e, g), amt: { n: g, u: 'g', g: 1 } }; if (e.calories > 10000) return bad('That is too much for one food. Check the number.', 'fd-g'); }
  return e;
}
window.foodAddNew = () => {
  const f = F && readForm(); if (!f) return;
  const e = addFoodEntry({ ...f, meal: F.meal }, day()), t = F.part, left = t ? _parts.map((p) => p.t).filter((x) => x !== t).join(', ') : ''; F.view = 'list'; F.part = null; F.q = left; _list = foodsFrom(state.nutritionLog, F.meal);
  const key = plain(e.name); F.did[key] = (F.did[key] || 0) + 1; drawSheet(); el('food').querySelector('.modal-body').scrollTop = 0;
  kept([e.id], e.name === 'Food item' ? `${num(e.calories)} kcal added${on()}` : `${e.name} added${on()}`, [key]);
};

// ── ONE ALREADY LOGGED ──────────────────────────────────────────────────────
let E = null;   // { id, date, pick }
window.foodEdit = (id) => {
  const date = day(), e = nutritionDay(date).entries.find((x) => x.id === id); if (!e) return; E = { id, date, pick: pickOf(e) };
  sheet({ id: 'food-one', title: 'Edit food', width: 520, body: `${stepHTML(E.pick)}${formHTML(e)}<div class="pa-form dy-pair fd-where"><label class="pa-f"><span>Meal</span><select class="input" id="fe-meal">${options(e.meal || 'Snack')}</select></label><label class="pa-f"><span>Day</span><input class="input" type="date" id="fe-day" max="${today()}" value="${date}"></label></div><button class="set-link pa-del" onclick="foodDelete()">Delete this food</button>`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="foodSave()">Save</button>', onClose: () => { E = null; } });
  el('fd-u').textContent = isWeight(E.pick.u) ? E.pick.u : amountText(E.pick.n, E.pick.u).replace(/^[\d.¼½¾]+ (× )?/, '');
};
window.foodSave = () => {
  const f = E && readForm(), to = el('fe-day')?.value; if (!f) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(to) || to > today() || to < '1990-01-01') { el('fd-bad').textContent = 'Pick a day up to today.'; return el('fe-day').focus(); }
  const p = E.pick; if (!(p.n > 0)) { el('fd-bad').textContent = 'How much was it?'; return el('fd-n').focus(); }
  // Numbers changed by hand are theirs: no longer the food in the list, so the list does not change them back.
  const at = p.at(p), same = KEYS.every((k) => Math.abs(at[k] - f[k]) < 0.11), had = p.row.amt || p.n !== 1; f.amt = had ? { ...amtOf(p), ...(same ? {} : { id: undefined }) } : null;
  const from = E.date, undo = updateFoodEntry(E.id, from, { ...f, meal: el('fe-meal').value }, to); window.closeSheet('food-one'); cue('select'); refresh();
  toast(to === from ? 'Food changed' : `Moved to ${small(dayWord(to))}`, { type: 'green', action: { label: 'Undo', fn: () => { undo?.(); refresh(); } } });
};
window.foodDelete = () => {
  const undo = E && removeFoodEntry(E.id, E.date); if (!undo) return;
  window.closeSheet('food-one'); cue('select'); refresh();
  toast('Food deleted', { action: { label: 'Undo', fn: () => { undo(); refresh(); } } });
};
