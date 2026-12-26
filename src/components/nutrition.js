// ═══════════════════════════════════════════
//   FITNESS FORGE — Food
//   Log → Nutrition: a day's calories, protein, carbs and fat against its goal,
//   what was eaten meal by meal, water, and the last two weeks. Food is added
//   from what this person has logged before; there is no food database here.
// ═══════════════════════════════════════════

import { state, nutritionDay, addFoodEntry, addFoodEntries, removeFoodEntry, saveMeal, deleteMeal, updateFoodEntry, logWater, localDateStr, save, burnNow, burnFormula, burnRead, burnOffer, setBurn, burnLater, toDisplayWeight, weightUnitLabel } from '../store.js';
import { initDailyChart } from './charts.js';
import { pageHeader, sheet, toast, icon, dayWord } from './ui.js';
import { cue } from './feedback.js';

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
  if (!document.getElementById('page-nutrition')?.classList.contains('active') && !document.getElementById('food')) _day = null;
  const d = nutritionDay(day());
  return `${pageHeader('Nutrition')}
${dayBar()}
${day() === today() ? offerHTML() : ''}<div class="dy-cols"><div class="dy-col">${sumHTML(d)}${waterHTML(d)}</div>
<div class="dy-col">${mealsHTML(d)}${chartHTML()}</div></div>`;
}
const dayBar = () => `<div class="nu-day"><button class="nu-step" aria-label="The day before" onclick="nuDay('${shift(day(), -1)}')">${icon('chevron-left')}</button>
  <label><b>${dayWord(day())}</b><input type="date" id="nu-date" aria-label="Pick a day" max="${today()}" value="${day()}" onclick="this.showPicker?.()" onchange="nuDay(this.value)"></label>
  <button class="nu-step" aria-label="The day after" onclick="nuDay('${shift(day(), 1)}')" ${day() >= today() ? 'disabled' : ''}>${icon('chevron-right')}</button></div>`;
const left = (have, goal, unit) => { const n = Math.round(goal) - Math.round(have); return n > 0 ? `${num(n)}${unit} left` : n < 0 ? `${num(-n)}${unit} over` : 'Reached'; };
const bar = (have, goal, cls = '') => `<i class="nu-bar ${cls}" aria-hidden="true"><i style="width:${Math.min(100, (have / goal) * 100 || 0).toFixed(1)}%"></i></i>`;
function sumHTML(d) {
  // Without a profile there is no goal to hold anyone to, only what was eaten.
  const goal = state.profile?.tdee ? d.target || {} : {}, has = (k) => Number(goal[k]) > 0;
  return `<section class="card nu-sum"><div class="nu-cal"><span class="big-n">${num(d.calories)}<small>${has('calories') ? `of ${num(goal.calories)} kcal` : 'kcal'}</small></span>${has('calories') ? `<span>${left(d.calories, goal.calories, '')}</span>` : ''}</div>${has('calories') ? bar(d.calories, goal.calories, 'is-cal') : ''}
  <div class="nu-macros">${[['Protein', 'protein'], ['Carbs', 'carbs'], ['Fat', 'fat']].map(([l, k]) => `<div><span>${l}</span><b>${num(d[k])} g</b>${has(k) ? `${bar(d[k], goal[k], `is-${k}`)}<span>${left(d[k], goal[k], ' g')}</span>` : ''}</div>`).join('')}</div>
  <button class="btn btn-fire btn-lg w100" id="nu-log" onclick="foodOpen()">Log food</button>
  ${state.profile?.tdee ? '' : '<p class="dim fs14 nu-goal">Your height, age and how active you are give you a daily goal. <button class="sec-link" onclick="setOpen(\'about\')">Add them</button></p>'}
  ${has('calories') && day() === today() ? '<button class="sec-link nu-how" onclick="goalHow()">Where this goal comes from</button>' : ''}</section>`;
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
  const now = burnNow(), formula = burnFormula(), goal = nutritionDay().target.calories, r = burnRead(), o = burnOffer({ ask: true }), learned = !!state.burn?.kcal && now === state.burn.kcal, by = goal - now;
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
  toast(`Your goal is ${num(nutritionDay().target.calories)} kcal now`, { type: 'green', action: { label: 'Undo', fn: () => { undo(); redoHow(); } } });
};
window.goalLater = () => { burnLater(); cue('select'); refresh(); toast('Kept as it is. You can look again under Where this goal comes from.', { ms: 5000 }); };
window.goalFormula = () => { const undo = setBurn(null, { no: Date.now() }); cue('select'); redoHow(); toast('Back to the formula', { action: { label: 'Undo', fn: () => { undo(); redoHow(); } } }); };
window.goalAsk = () => { state.settings.foodGoal = state.settings.foodGoal === false; save(); cue('select'); redoHow(); document.querySelector('#goal-how .switch')?.focus({ preventScroll: true }); };
const waterHTML = (d) => `<section class="card nu-water"><div><h2>Water</h2><p>${num(d.water)} of ${GLASSES} glasses</p></div><div class="pl-step"><button aria-label="One glass less" onclick="waterBy(-1)" ${d.water > 0 ? '' : 'disabled'}>−</button><button aria-label="Add a glass" onclick="waterBy(1)" ${d.water < 30 ? '' : 'disabled'}>+</button></div>
  <div class="nu-glasses" aria-hidden="true">${Array.from({ length: GLASSES }, (_, i) => `<i class="${i < d.water ? 'on' : ''}"></i>`).join('')}</div></section>`;
const macroText = (e) => [['protein', 'protein'], ['carbs', 'carbs'], ['fat', 'fat']].filter(([k]) => Number(e[k]) > 0).map(([k, l]) => `${num(e[k])} g ${l}`).join(' · ');
const sum = (l, k) => l.reduce((a, e) => a + (Number(e[k]) || 0), 0);
function mealsHTML(d) {
  if (!d.entries.length) {
    const was = nutritionDay(shift(day(), -1)).entries, n = was.length;
    return `<section class="card empty-next"><p>${d.calories > 0 ? 'Only the totals were kept for this day.' : `Nothing logged ${day() === today() ? 'yet today' : 'on this day'}. ${n > 1 ? `${day() === today() ? 'Yesterday' : 'The day before'} had ${n} foods, ${num(sum(was, 'calories'))} kcal.` : 'Log a food once and it is one tap the next time.'}`}</p>${n > 1 && !(d.calories > 0) ? `<button class="btn btn-secondary" onclick="dayCopy('${shift(day(), -1)}', '${day()}')">Copy ${day() === today() ? 'yesterday' : 'the day before'}</button>` : ''}</section>`;
  }
  const by = new Map(MEALS.map((m) => [m, []]));
  for (const e of [...d.entries].reverse()) { const m = e.meal || 'Snack'; if (!by.has(m)) by.set(m, []); by.get(m).push(e); }
  return [...by].filter(([, l]) => l.length).map(([m, l]) => `<section class="card list-card dy-list nu-meal"><div class="card-head"><h2>${esc(mealWord(m))}</h2><span>${num(sum(l, 'calories'))} kcal</span></div>${l.map((e) => `<button class="ex-row" onclick="foodEdit(${e.id})"><span class="ex-row-main"><span class="ex-row-name">${esc(e.name || 'Food item')}</span>${macroText(e) ? `<span class="ex-row-sub">${macroText(e)}</span>` : ''}</span><span class="ex-row-n"><b>${num(e.calories)}</b></span></button>`).join('')}${l.length > 1 && !mealLike(l) ? `<button class="sec-link nu-keep" onclick="mealKeep(${Number(l[0].id)})">Save as a meal</button>` : ''}</section>`).join('') + (day() === today() ? '' : `<button class="btn btn-secondary btn-lg w100" onclick="dayCopy('${day()}', '${today()}')">Copy this day to today</button>`);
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
const plain = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function foodsFrom(log, meal, now = Date.now()) {
  const by = new Map();
  for (const d of log) for (const e of d.entries || []) {
    const key = plain(e.name); if (!key || key === 'food item') continue;
    if (!by.has(key)) by.set(key, { key, name: e.name, ...Object.fromEntries(KEYS.map((k) => [k, Number(e[k]) || 0])), usual: 0, last: d.date });
    if (e.meal === meal) by.get(key).usual += 0.96 ** Math.max(0, (now - Date.parse(d.date)) / 864e5 || 0);
  }
  return [...by.values()];
}
const mealNow = () => { const d = new Date(), h = d.getHours() + d.getMinutes() / 60; return h >= 4 && h < 10.5 ? 'Breakfast' : h >= 11 && h < 15 ? 'Lunch' : h >= 17.5 && h < 22 ? 'Dinner' : 'Snack'; };
let F = null, _list = [];   // the sheet: { meal, x, q, did:{key:n}, form }
const el = (id) => document.getElementById(id);

window.foodOpen = () => {
  F = { meal: mealNow(), x: 1, q: '', did: {}, form: false };
  _list = foodsFrom(state.nutritionLog, F.meal); if (!_list.length) F.form = true;
  sheet({ id: 'food', title: 'Log food', width: 520, body: '<div id="fd-body"></div>', foot: '<div id="fd-foot"></div>', onClose: () => { F = null; setTimeout(() => el('nu-log')?.focus({ preventScroll: true }), 0); } });
  drawSheet();
  if (matchMedia('(hover: hover)').matches) el(F.form ? 'fd-name' : 'fd-q')?.focus();
};
const whereHTML = () => `<div class="pa-form dy-pair"><label class="pa-f"><span>Meal</span><select class="input" id="fd-meal" onchange="foodMeal(this.value)">${options(F.meal)}</select></label><label class="pa-f"><span>Day</span><input class="input" type="date" id="fd-day" max="${today()}" value="${day()}" onchange="foodDay(this.value)"></label></div>`;
const options = (now) => [...MEALS, ...(now && !MEALS.includes(now) ? [now] : [])].map((m) => `<option value="${esc(m)}"${m === now ? ' selected' : ''}>${esc(mealWord(m))}</option>`).join('');
function drawSheet() {
  if (!F || !el('fd-body')) return;
  el('fd-body').innerHTML = F.form ? `${whereHTML()}<div class="fd-new">${formHTML({ name: F.q })}</div>`
    : `<input type="search" class="lib-search" id="fd-q" placeholder="Search what you have logged" aria-label="Search what you have logged" value="${esc(F.q)}" autocomplete="off" autocapitalize="off" enterkeyhint="search" oninput="foodFind(this.value)">${whereHTML()}
      <div class="fd-x"><span id="fd-xl">Portion</span><div class="snd-chips" role="group" aria-labelledby="fd-xl">${[[0.5, '×½', 'Half'], [1, '×1', 'Same as last time'], [2, '×2', 'Double']].map(([x, l, say]) => `<button class="seg-btn${x === F.x ? ' active' : ''}" aria-pressed="${x === F.x}" aria-label="${say}" data-x="${x}" onclick="foodX(${x})">${l}</button>`).join('')}</div></div><div id="fd-list"></div>`;
  el('fd-foot').innerHTML = F.form ? `<div class="sure-acts">${_list.length ? '<button class="btn btn-secondary btn-lg" onclick="foodNew(false)">Back</button>' : '<button class="btn btn-secondary btn-lg" onclick="closeSheet(\'food\')">Done</button>'}<button class="btn btn-fire btn-lg" onclick="foodAddNew()">Add</button></div>`
    : '<div class="sure-acts"><button class="btn btn-secondary btn-lg" onclick="foodNew(true)">New food</button><button class="btn btn-fire btn-lg" onclick="closeSheet(\'food\')">Done</button></div>';
  drawList();
}
const times = (f, x) => ({ ...f, calories: Math.round(f.calories * x), ...Object.fromEntries(KEYS.slice(1).map((k) => [k, Math.round(f[k] * x * 10) / 10])) });
const pickHTML = (f) => { const e = times(f, F.x), n = F.did[f.key]; return `<button class="ex-row fd-row" onclick="foodAdd(${_list.indexOf(f)})" aria-label="Add ${esc(f.name)}, ${num(e.calories)} kcal"><span class="ex-row-main"><span class="ex-row-name">${esc(f.name)}</span><span class="ex-row-sub">${num(e.calories)} kcal${e.protein ? ` · ${num(e.protein)} g protein` : ''}</span></span><span class="fd-add${n ? ' is-on' : ''}" aria-hidden="true">${n ? (n > 1 ? `✓ ${n}` : '✓') : '+'}</span></button>`; };
function before() { return nutritionDay(shift(day(), -1)).entries.filter((e) => (e.meal || 'Snack') === F.meal); }
function drawList() {
  const box = el('fd-list'); if (!box || !F) return;
  const q = plain(F.q);
  if (q) {
    const w = q.split(' '), meals = byMeal().filter((m) => w.every((x) => plain(m.name).includes(x))), hits = _list.filter((f) => w.every((x) => f.key.includes(x))).sort((a, b) => b.key.startsWith(q) - a.key.startsWith(q) || b.usual - a.usual);
    box.innerHTML = `${meals.map(mealRow).join('')}${hits.slice(0, 40).map(pickHTML).join('')}<button class="ex-row fd-row" onclick="foodNew(true)"><span class="ex-row-main"><span class="ex-row-name">New food: ${esc(F.q.trim())}</span><span class="ex-row-sub">${hits.length ? 'Not one of these' : 'You have not logged this before'}</span></span><span class="fd-add" aria-hidden="true">+</span></button>`;
    return;
  }
  const usual = _list.filter((f) => f.usual > 0).sort((a, b) => b.usual - a.usual).slice(0, 8), rest = _list.filter((f) => !usual.includes(f)), copy = before(), has = nutritionDay(day()).entries.some((e) => (e.meal || 'Snack') === F.meal);
  const same = copy.length && !has && !mealLike(copy) ? `<button class="ex-row fd-row" onclick="foodSame()"><span class="ex-row-main"><span class="ex-row-name">Same as ${day() === today() ? 'yesterday' : 'the day before'}</span><span class="ex-row-sub">${num(sum(copy, 'calories'))} kcal · ${esc([...copy].reverse().map((e) => e.name).join(', '))}</span></span><span class="fd-add" aria-hidden="true">+</span></button>` : '';
  const more = rest.slice(0, 40);
  const kept = byMeal(), few = kept.slice(0, 4);
  box.innerHTML = `${same}${few.length ? `<div class="fd-h"><h3 class="brief-h">Your meals</h3><button class="sec-link" onclick="mealList()">${kept.length > few.length ? `All ${kept.length}` : 'Edit'}</button></div>${few.map(mealRow).join('')}` : ''}${usual.length ? `<h3 class="brief-h">${F.meal === 'Snack' ? 'Usual snacks' : ['Breakfast', 'Lunch', 'Dinner'].includes(F.meal) ? `Usual for ${F.meal.toLowerCase()}` : `Usual ${small(mealWord(F.meal)).toLowerCase()}`}</h3>${usual.map(pickHTML).join('')}` : ''}
    ${more.length ? `<h3 class="brief-h">${usual.length ? 'Everything else, newest first' : 'Logged before'}</h3>${more.map(pickHTML).join('')}` : ''}${rest.length > more.length ? `<p class="dim fs13">Search for the other ${rest.length - more.length}.</p>` : ''}`;
}
// Meals that were saved, the ones for this time of day first.
const byMeal = () => [...state.meals].sort((a, b) => (b.meal === F.meal) - (a.meal === F.meal));
const foodsOf = (l) => l.map((e) => e.name).join(', ');
const mealRow = (m) => { const n = F.did[`meal ${m.id}`]; return `<button class="ex-row fd-row" onclick="mealAdd(${m.id})" aria-label="Add ${esc(m.name)}, ${num(sum(m.items, 'calories') * F.x)} kcal"><span class="ex-row-main"><span class="ex-row-name">${esc(m.name)}</span><span class="ex-row-sub">${num(sum(m.items, 'calories') * F.x)} kcal · ${esc(foodsOf(m.items))}</span></span><span class="fd-add${n ? ' is-on' : ''}" aria-hidden="true">${n ? (n > 1 ? `✓ ${n}` : '✓') : '+'}</span></button>`; };
window.foodFind = (q) => { if (!F) return; F.q = String(q).slice(0, 60); drawList(); };
window.foodMeal = (m) => { if (!F) return; F.meal = m; _list = foodsFrom(state.nutritionLog, m); drawList(); };
window.foodDay = (d) => { if (!F || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d < '1990-01-01') return; _day = d >= today() ? null : d; el('fd-day').value = day(); refresh(); drawList(); };
window.foodX = (x) => { if (!F) return; F.x = x; cue('select'); document.querySelectorAll('.fd-x button').forEach((b) => { const on = Number(b.dataset.x) === x; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); }); drawList(); };
window.foodNew = (on) => { if (!F) return; F.form = on; drawSheet(); if (on) el(F.q.trim() ? 'fd-cal' : 'fd-name')?.focus(); };

// Kept, said, and one tap from being taken back. The sheet stays for the next one.
function kept(ids, words, key = null) {
  const d = day(); cue('select'); refresh(); drawList();
  toast(words, { type: 'green', action: { label: 'Undo', fn: () => { ids.forEach((id) => removeFoodEntry(id, d)); if (F && key) F.did[key] = Math.max(0, (F.did[key] || 0) - 1); refresh(); if (F && !F.form) { _list = foodsFrom(state.nutritionLog, F.meal); drawList(); } } } });
}
window.foodAdd = (i) => {
  const f = F && _list[i]; if (!f) return;
  const e = addFoodEntry({ ...times(f, F.x), meal: F.meal }, day()); F.did[f.key] = (F.did[f.key] || 0) + 1;
  const at = el('food').querySelector('.modal-body'), y = at.scrollTop, x = F.x; F.x = 1; if (x !== 1) window.foodX(1);
  kept([e.id], `${f.name} added${small(dayWord(day())) === 'today' ? '' : `, ${small(dayWord(day()))}`}`, f.key);
  at.scrollTop = y; el('fd-list').querySelector(`[onclick="foodAdd(${i})"]`)?.focus({ preventScroll: true });
};
window.foodSame = () => {
  if (!F) return; const l = before(); if (!l.length) return;
  kept(addFoodEntries([...l].reverse().map((e) => ({ ...e, meal: F.meal })), day()).map((e) => e.id), `${mealWord(F.meal)} added, ${l.length} ${l.length === 1 ? 'food' : 'foods'}`);
};

window.mealAdd = (id) => {
  const m = F && state.meals.find((x) => x.id === id); if (!m) return;
  const key = `meal ${id}`, ids = addFoodEntries(m.items.map((f) => ({ ...times(f, F.x), meal: F.meal })), day()).map((e) => e.id), at = el('food').querySelector('.modal-body'), y = at.scrollTop;
  F.did[key] = (F.did[key] || 0) + 1; if (F.x !== 1) window.foodX(1);
  kept(ids, `${m.name} added, ${ids.length} ${ids.length === 1 ? 'food' : 'foods'}`, key);
  at.scrollTop = y; el('fd-list').querySelector(`[onclick="mealAdd(${id})"]`)?.focus({ preventScroll: true });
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
const mealItems = () => { el('ml-items').innerHTML = K.items.map((e, i) => `<div class="log-row"><span class="ex-row-main"><span class="ex-row-name">${esc(e.name)}</span><span class="ex-row-sub">${num(e.calories)} kcal${macroText(e) ? ` · ${macroText(e)}` : ''}</span></span>${K.items.length > 1 ? `<button class="bs-x" aria-label="Leave out ${esc(e.name)}" onclick="mealOut(${i})">✕</button>` : ''}</div>`).join(''); };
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
const cell = (id, label, v, max) => `<label class="pa-f"><span>${label}</span><input class="input" id="${id}" type="number" inputmode="decimal" min="0" max="${max}" step="any" value="${v ? Number(v) : ''}"></label>`;
const formHTML = (e) => `<div class="pa-form" oninput="document.getElementById('fd-bad').textContent = ''"><label class="pa-f"><span>Food</span><input class="input" id="fd-name" maxlength="120" value="${esc(e.name || '')}" placeholder="Oats with milk" autocomplete="off"></label>
  <label class="pa-f is-wide"><span>Calories</span><input class="input" id="fd-cal" type="number" inputmode="numeric" min="0" max="10000" step="any" value="${e.calories ? Number(e.calories) : ''}"></label></div><div class="fd-macros">${cell('fd-pro', 'Protein (g)', e.protein, 1000)}${cell('fd-car', 'Carbs (g)', e.carbs, 1000)}${cell('fd-fat', 'Fat (g)', e.fat, 1000)}</div><p class="dim fs13 fd-hint">Protein, carbs and fat are optional.</p><p class="pa-bad" id="fd-bad" role="alert"></p>`;
function readForm() {
  const bad = (t, id) => { el('fd-bad').textContent = t; el(id)?.focus(); cue('error'); return null; };
  const v = (id) => Number(el(id).value) || 0, name = el('fd-name').value.trim(), wrong = [['fd-cal', 10000], ['fd-pro', 1000], ['fd-car', 1000], ['fd-fat', 1000]];
  for (const [id, max] of wrong) { if (el(id).validity?.badInput || v(id) < 0) return bad('Numbers from zero up, please.', id); if (v(id) > max) return bad('That is too much for one food. Check the number.', id); }
  const e = { name, calories: v('fd-cal'), protein: v('fd-pro'), carbs: v('fd-car'), fat: v('fd-fat') };
  if (!el('fd-cal').value.trim()) e.calories = Math.round(e.protein * 4 + e.carbs * 4 + e.fat * 9);     // worked out from the rest
  if (!plain(name)) return bad('Give it a name, so you can find it next time.', 'fd-name');
  if (!el('fd-cal').value.trim() && !e.calories) return bad('Enter the calories.', 'fd-cal');
  return e;
}
window.foodAddNew = () => {
  const f = F && readForm(); if (!f) return;
  const e = addFoodEntry({ ...f, meal: F.meal }, day()); F.form = false; F.q = ''; _list = foodsFrom(state.nutritionLog, F.meal);
  const key = plain(e.name); F.did[key] = (F.did[key] || 0) + 1; drawSheet(); el('food').querySelector('.modal-body').scrollTop = 0;
  kept([e.id], `${e.name} added`, key);
};

// ── ONE ALREADY LOGGED ──────────────────────────────────────────────────────
let E = null;   // { id, date }
window.foodEdit = (id) => {
  const date = day(), e = nutritionDay(date).entries.find((x) => x.id === id); if (!e) return; E = { id, date };
  sheet({ id: 'food-one', title: 'Edit food', width: 520, body: `${formHTML(e)}<div class="pa-form dy-pair fd-where"><label class="pa-f"><span>Meal</span><select class="input" id="fe-meal">${options(e.meal || 'Snack')}</select></label><label class="pa-f"><span>Day</span><input class="input" type="date" id="fe-day" max="${today()}" value="${date}"></label></div><button class="set-link pa-del" onclick="foodDelete()">Delete this food</button>`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="foodSave()">Save</button>', onClose: () => { E = null; } });
};
window.foodSave = () => {
  const f = E && readForm(), to = el('fe-day')?.value; if (!f) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(to) || to > today() || to < '1990-01-01') { el('fd-bad').textContent = 'Pick a day up to today.'; return el('fe-day').focus(); }
  const from = E.date, undo = updateFoodEntry(E.id, from, { ...f, meal: el('fe-meal').value }, to); window.closeSheet('food-one'); cue('select'); refresh();
  toast(to === from ? 'Food changed' : `Moved to ${small(dayWord(to))}`, { type: 'green', action: { label: 'Undo', fn: () => { undo?.(); refresh(); } } });
};
window.foodDelete = () => {
  const undo = E && removeFoodEntry(E.id, E.date); if (!undo) return;
  window.closeSheet('food-one'); cue('select'); refresh();
  toast('Food deleted', { action: { label: 'Undo', fn: () => { undo(); refresh(); } } });
};
