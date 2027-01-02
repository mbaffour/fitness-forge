// ═══════════════════════════════════════════
//   FITNESS FORGE — What a session is made of
//   One answer, drawn one way, wherever a workout appears: which muscles it
//   trains and how recovered they are, what equipment it needs, and the
//   exercises themselves. Used by Today, Workout, Body Map, Programs,
//   Full body, Stations and the exercise page.
// ═══════════════════════════════════════════

import { wasAt, nowAt } from '../engine/zones.js';
import { coachGoal } from '../data/coach-goals.js';
import { state, memo, babyNow, dawnHolds, everySession, save, todayMods, setTodayMods, easyNow, setEasyWeek, setWeek, getOwnedItems, localDateStr, setExPref, setExNote, saveWorkoutAs, formatWeight, weightUnitLabel, toDisplayWeight, toDisplayDist, distUnitLabel } from '../store.js';
import { forWhat } from '../engine/hurts.js';
import { waterFar } from '../engine/past.js';
import { EXERCISES, EQUIP_ITEMS, LOCATION_PRESETS, ownPrefOf, equipTags, needsGym, regionOf, subOf, targetsOf, cardioOf, helpedMove, bandSay, BANDS, minSay } from '../data/exercises.js';
import { recovery, readyText, lastText, freshSplit } from '../engine/recovery.js';
import { LEG_GROUPS } from '../engine/seated.js';
import { PLAN_MINUTES, cleanMinutes, fitSession, estMinutes, setsOf, asCardio, blocksOf, turnWord } from '../engine/session-fit.js';
import { isResting } from '../engine/week-plan.js';
import { weekProgress } from '../engine/muscle-progress.js';
import { setChanges, wantsEasyWeek, breakNow, sayGap } from '../engine/checkin.js';
import { estimateOneRepMax, carriesOwnWeight, loadedHold, SET_HOW, howOf } from '../engine/overload.js';
import { weeklyGoal } from '../engine/gamify.js';
import { muscleFigure } from './analytics.js';
import { opensAt } from './active-workout.js';
import { exThumbHTML } from './modal.js';
import { icon, leave, toast, sheet, otherYear } from './ui.js';
import { cue } from './feedback.js';

const exOf = (id) => (EXERCISES[id] ? { id, ...EXERCISES[id] } : null);
// Dumbbell and kettlebell loads are per implement, except where one is held in
// both hands or worked one side at a time.
export const perHand = (ex) => (ex?.requires || []).some((r) => r === 'dumbbells' || r === 'kettlebell')
  && !/goblet|single[- ]?arm|one[- ]?arm|suitcase|swing|halo|kettlebell (romanian|sumo)/i.test(ex?.name || '');
export const attr = (x) => String(x ?? '').replace(/[<>"&]/g, '');

// ── EQUIPMENT ───────────────────────────────────────────────────────────────
const ITEM = Object.fromEntries(EQUIP_ITEMS.map((i) => [i.id, { label: i.label, icon: i.icon }]));
ITEM.machine = { label: 'Weight machine', icon: 'ff-machine' };
ITEM.cable = { label: 'Cable machine', icon: 'ff-cable' };
ITEM.pull_up_bar = { label: 'Pull-up bar', icon: 'ff-pullup-bar' };
ITEM.resistance_bands = { label: 'Resistance band', icon: 'ff-band' };
ITEM.ab_wheel = { label: 'Ab wheel', icon: 'ff-ab-wheel' };
ITEM.medicine_ball = { label: 'Medicine ball', icon: 'ff-med-ball' };
ITEM.stability_ball = { label: 'Stability ball', icon: 'circle' };
// A named piece of kit stands in for the coarse item it is a kind of: a leg
// press is a leg press, not "weight machine". `for` is what it replaces, and
// the name is only trusted when the exercise does need that item.
const SPECIFIC = {
  smith:        { label: 'Smith machine',       icon: 'ff-machine', for: ['machine', 'barbell'] },
  leg_press:    { label: 'Leg press',           icon: 'ff-machine', for: ['machine'] },
  leg_ext_curl: { label: 'Leg extension / curl', icon: 'ff-machine', for: ['machine'] },
  hack_squat:   { label: 'Hack squat machine',  icon: 'ff-machine', for: ['machine'] },
  pec_deck:     { label: 'Pec deck',            icon: 'ff-machine', for: ['machine'] },
  lat_tower:    { label: 'Lat pulldown',        icon: 'ff-cable',   for: ['cable'] },
  ez_bar:       { label: 'EZ bar',              icon: 'ff-barbell', for: ['barbell'] },
  trap_bar:     { label: 'Trap bar',            icon: 'ff-barbell', for: ['barbell'] },
  tbar:         { label: 'T-bar',               icon: 'ff-barbell', for: ['barbell', 'machine'] },
  landmine:     { label: 'Landmine',            icon: 'ff-barbell', for: ['barbell'] },
  preacher:     { label: 'Preacher bench',      icon: 'ff-bench',   for: ['bench'], also: true },
};
const EXTRA = {
  plyo_box: { label: 'Box', icon: 'package' }, dip_station: { label: 'Dip bars', icon: 'ff-pullup-bar', alone: true },
  plate: { label: 'Weight plate', icon: 'disc' }, sled: { label: 'Sled', icon: 'package' }, battle_ropes: { label: 'Battle ropes', icon: 'link' },
  strongman: { label: 'Strongman kit', icon: 'mountain' }, towel: { label: 'Towel', icon: 'scroll-text' }, wall: { label: 'Wall', icon: 'brick-wall' },
  chair: { label: 'Chair', icon: 'armchair', alone: true }, doorway: { label: 'Doorway', icon: 'house' }, bosu: { label: 'Bosu', icon: 'circle' }, foam_roller: { label: 'Foam roller', icon: 'circle' },
};
const NONE = { label: 'No equipment', icon: 'person-standing' };

// What one exercise needs, as [{ label, icon }]. Never empty.
export function equipOf(id) {
  const ex = EXERCISES[id], c = cardioOf(id);
  if (!ex) return [];
  if (c) return [c.kit === 'No equipment' ? NONE : { label: c.kit, icon: c.as === 'bike' && c.kit !== 'Elliptical' ? 'bike' : 'timer' }];
  const req = new Set(ex.requires || []), tags = equipTags(id), out = [];
  for (const t of tags) {
    const s = SPECIFIC[t];
    if (!s || !(s.also || s.for.some((r) => req.has(r)))) continue;
    s.for.forEach((r) => req.delete(r));
    out.push(s);
  }
  for (const r of req) if (ITEM[r]) out.push(ITEM[r]);
  const any = out.length;
  for (const t of tags) if (EXTRA[t] && !(EXTRA[t].alone && any)) out.push(EXTRA[t]);
  return out.length ? out : [needsGym(id) ? { label: 'Gym equipment', icon: 'warehouse' } : NONE];
}
export const equipText = (id) => equipOf(id).map((e, i) => (i ? e.label.toLowerCase() : e.label)).join(' + ');

// ── MUSCLES ─────────────────────────────────────────────────────────────────
const muscleNames = (id, n = 2) => {
  const ex = exOf(id);
  return ex ? [...targetsOf(ex)].slice(0, n).map((g) => regionOf(g)?.label).filter(Boolean).map((l, i) => (i ? l.toLowerCase() : l)).join(', ') : '';
};
// "Chest, triceps · Barbell + bench": the one line under an exercise's name.
export const exFacts = (id) => [muscleNames(id), equipText(id)].filter(Boolean).join(' · ');

// HIIT and challenges, from where each keeps its log. Set by main.js, which
// loads both, so nothing here depends on their pages.
let extraLoads = () => [];
export const setExtraLoads = (fn) => { extraLoads = fn; };
const minute = () => Math.floor(Date.now() / 6e4);   // worked out once a minute, or after a change
export const recoveryNow = memo(() => recovery({ sessions: state.sessions, cardioLog: state.cardioLog, activityLog: state.activityLog, extra: extraLoads(), exercises: EXERCISES, adjust: state.recoveryAdj }), minute);

// This week's sets against a sensible range, furthest behind first.
export const weekNow = memo(() => {
  const m = new Date(nowAt()); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return weekProgress({ sessions: state.sessions, profile: state.profile || {}, days: weeklyGoal(), from: m.getTime() }).filter((w) => !noLegs() || !LEG_GROUPS.includes(w.id));
}, minute);
/** The muscles that are fresh together; no leg day for someone who does not train them. */
export const freshNow = (rec, need = needNow()) => freshSplit(noLegs() ? rec.map((r) => (LEG_GROUPS.includes(r.id) ? { ...r, pct: 0 } : r)) : rec, Date.now(), need);
export const noLegs = () => !!state.profile?.seated && !state.profile.seated.legs;
export const needNow = () => Object.fromEntries(weekNow().map((w) => [w.id, w.short]));

// Muscles a list of exercises trains, most sets first. A helper counts half,
// and one that only ever helps a little is left out rather than padding it.
export function musclesOf(list) {
  const sets = {};
  for (const e of list) {
    const ex = exOf(e.id); if (!ex) continue;
    const n = parseInt(e.sets) || 3, main = subOf(ex);
    if (main) sets[main] = (sets[main] || 0) + n;
    for (const g of targetsOf(ex)) if (g !== main) sets[g] = (sets[g] || 0) + n / 2;
  }
  const rows = Object.entries(sets).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, label: regionOf(id)?.label || id, sets: Math.round(n) }));
  return rows.filter((m) => m.sets >= 2 || rows.length <= 3);
}

const TONE = { fresh: 'var(--rec-fresh)', nearly: 'var(--rec-nearly)', tired: 'var(--rec-tired)' };

// A muscle as a picture with its recovery. `tap` makes it a button.
export function muscleTileHTML(m, r, { tap = '', on = false, note = '' } = {}) {
  const pct = r ? r.pct : 100, st = r?.status || 'fresh';
  const known = (state.sessions || []).length || (state.cardioLog || []).length;   // nothing logged, nothing estimated
  const inner = `${muscleFigure(m.id, TONE[st])}<span class="mt-name">${m.label}</span>${known ? `<span class="mt-pct is-${st}">${pct}%</span>` : ''}${note ? `<span class="mt-note">${note}</span>` : ''}`;
  const title = `${m.label}: ${pct}% recovered. ${lastText(r)}.`;
  return tap
    ? `<button class="mt ${on ? 'is-on' : ''}" onclick="${tap}('${m.id}')" aria-pressed="${on}" title="${title}" aria-label="${title}">${inner}</button>`
    : `<div class="mt" title="${title}"><span class="sr-only">${m.label}${note ? `, ${note}` : ''}${known ? `, ${pct}% recovered` : ''}</span><div class="mt-in" aria-hidden="true">${inner}</div></div>`;
}

export const recLegendHTML = () => `<div class="rec-legend"><span class="is-fresh">Fresh</span><span class="is-nearly">Nearly there</span><span class="is-tired">Recovering</span>${state.settings?.colors === 'apart' ? '' : '<button class="sec-link rec-cvd" onclick="setColors(true)">Hard to tell apart?</button>'}</div>`;

const equipChips = (list) => {
  const seen = new Map();
  for (const e of list) for (const k of equipOf(e.id)) if (k !== NONE) seen.set(k.label, k);
  return [...(seen.size ? seen.values() : [NONE])].map((k) => `<span class="eq-tag">${icon(k.icon)}${k.label}</span>`).join('');
};

// Target muscles and equipment for a session.
//   warn: false: the page says what is tired somewhere else, with tiredHTML().
export function tiredHTML(list, rec = recoveryNow(), max = 6) {
  const by = Object.fromEntries(rec.map((r) => [r.id, r])), tired = musclesOf(list || []).slice(0, max).filter((m) => m.sets >= 3 && by[m.id]?.status === 'tired');
  return tired.length ? `<p class="brief-warn">${tired.map((m, i) => (i ? m.label.toLowerCase() : m.label)).join(' and ')} ${tired.length > 1 || /s$/.test(tired[0].label) ? 'are' : 'is'} still recovering. ${readyText(by[tired[0].id])}: go lighter, or train something fresh.</p>` : '';
}
export function sessionBriefHTML(list, { rec = recoveryNow(), max = 6, warn = true } = {}) {
  if (!list?.length) return '';
  const by = Object.fromEntries(rec.map((r) => [r.id, r]));
  const muscles = musclesOf(list).slice(0, max);
  return `
<div class="brief">
  <h2 class="brief-h">Target muscles</h2>
  <div class="mt-row">${muscles.map((m) => muscleTileHTML(m, by[m.id], { note: `${m.sets} set${m.sets === 1 ? '' : 's'}` })).join('')}</div>
  ${warn ? tiredHTML(list, rec, max) : ''}
  <h2 class="brief-h">Equipment</h2>
  <div class="eq-tags">${equipChips(list)}</div>
</div>`;
}

// The short form, for lists of sessions: two lines, no pictures.
export function sessionFactsHTML(list) {
  if (!list?.length) return '';
  return `<div class="brief-line"><span>${musclesOf(list).slice(0, 5).map((m, i) => (i ? m.label.toLowerCase() : m.label)).join(', ')}</span><div class="eq-tags">${equipChips(list)}</div></div>`;
}

// One exercise in a session: photo, name, muscles and equipment, and what to do.
//   right — sets × reps by default; extra — anything the page adds to line two.
// '3 × 8–12', or for cardio '10 min'.
export const askText = (e) => { const x = asCardio(e), n = setsOf(x); return cardioOf(x.id) && n < 2 ? x.reps : `${n} × ${x.reps}`; };
export function exRowHTML(ex, { extra = '', right = askText(ex), below = '', load: kg = '', up = false } = {}) {
  const facts = exFacts(ex.id) || attr(ex.muscle);
  return `
  <button class="ex-row" onclick="openExDetail('${ex.id}')">
    ${exThumbHTML({ ...(EXERCISES[ex.id] || {}), id: ex.id })}
    <span class="ex-row-main"><span class="ex-row-name">${ex.name || EXERCISES[ex.id]?.name || ''}</span><span class="ex-row-sub">${facts}</span>${howOf(ex.id, ex.how) ? `<span class="ex-row-sub">${SET_HOW[ex.how]}</span>` : ''}${ex.say ? `<span class="ex-row-sub ex-say">${attr(ex.say)}</span>` : ''}${extra ? `<span class="ex-row-sub">${extra}</span>` : ''}</span>
    <span class="ex-row-n">${right}${kg ? `<br><b class="ex-load">${up ? '<i class="ex-up" aria-hidden="true">↑</i><span class="sr-only">up to </span>' : ''}${kg}</b>` : ''}${below ? `<br><span class="muted">${below}</span>` : ''}</span>
  </button>`;
}
// Those that share a pair are done back to back, so they are drawn as one block.
export function exRowsHTML(list, opt = () => ({})) {
  return blocksOf(list).map((g) => { const rows = g.map((e) => exRowHTML(e, opt(e))).join(''); return g.length > 1 ? `<div class="ex-pair"><span class="ex-pair-tag">${turnWord(g.length)}: one set of each, then rest</span>${rows}</div>` : rows; }).join('');
}
// What to put on the bar, beside the sets: `load(ctx)` is an option for a list
// that has not been done yet. An arrow means more than last time.
export const load = (ctx = null) => (e) => {
  const s = opensAt(e, ctx); if (!s) return {};
  if (s.body) return s.cold || !s.reps ? {} : { load: `try ${s.reps}` };
  if (s.help || s.band) return s.cold ? {} : { up: s.band && s.up, load: kindSay(s) };
  if (!s.w) return {};
  return { up: s.up, load: `${s.cold ? 'about ' : ''}${s.added ? '+' : ''}${s.top > s.w + 0.01 ? `${formatWeight(s.w, false)} to ${formatWeight(s.top)}` : formatWeight(s.w)}${perHand(EXERCISES[e.id]) ? ' each' : ''}` };
};
export const exHeadHTML = (list, opt = () => ({})) => `<h2 class="brief-h ex-h">Exercises${list.some((e) => opt(e).up) ? '<span class="ex-key"><i class="ex-up" aria-hidden="true">↑</i> more than last time</span>' : ''}</h2>`;
export const exListHTML = (list, opt = () => ({})) => `${exHeadHTML(list, opt)}<div class="ex-list">${exRowsHTML(list, opt)}</div>`;

// ── TODAY'S VERSION OF A SESSION ────────────────────────────────────────────
// Every page that starts a workout runs its list through this, so "30 minutes
// at a hotel" and "never suggest this" mean the same thing everywhere.
//   place: false — the page has its own kit (Equipment); plan: true — ignore
//   today's changes and only honour "never" (the week ahead); grow: true — a
//   planned session, so check-ins may move its sets; light: true — the plan
//   already has an easier week, so nothing more comes off.
export function fitToday(list, { place = true, plan = false, grow = false, light = false, have = null, own = false, there = null } = {}) {
  const m = todayMods(), auto = grow && !light && state.settings?.autoSets !== false;
  return fitSession(list, { changes: auto ? feelChanges() : null, room: auto ? roomNow(list) : null, easy: !plan && !light && !!easyNow(), owned: there || plan || !place ? there : m.items || (own ? getOwnedItems() : null), have: have || there || (m.items && place && !plan ? m.items : getOwnedItems()),
    swap: plan ? null : m.swap, minutes: plan ? null : m.minutes, supersets: m.supersets, gentle: !!state.profile?.health?.pressure, level: state.profile?.level || 'intermediate' });
}
// Sets to add or take from check-ins, starting again after an easier week.
// What the coach is building up is left to its own weekly review.
export const feelChanges = () => {
  const e = state.easyWeek, ch = setChanges(state.sessions, { since: e && e.until <= Date.now() ? e.until : 0 }), c = state.coach;
  if (c && state.goalProgram?.id === c.planId) for (const g of coachGoal(c.goal)?.focus || []) delete ch[g];
  // Pregnant, or just after: a set fewer is heard, a set more waits.
  // So it does while fasting from dawn to sunset.
  if (babyNow() || dawnHolds()) for (const g of Object.keys(ch)) if (ch[g] > 0) delete ch[g];
  return ch;
};
// How many more sets each muscle can take, after these, before the top of its
// weekly range.
const roomNow = (list) => Object.fromEntries(weekNow().map((x) => [x.id, x.hi - x.done - (list || []).reduce((a, e) => a + (EXERCISES[e.id]?.groups?.[0] === x.id ? setsOf(e) : 0), 0)]));
// What the logger needs from it.
export const forLogger = (list) => list.map((e) => ({ id: e.id, name: e.name || EXERCISES[e.id]?.name, sets: e.sets, reps: e.reps, muscle: e.muscle || EXERCISES[e.id]?.muscle || '', ...(e.pair ? { pair: e.pair } : {}), ...(e.how ? { how: e.how } : {}), ...(e.say ? { say: e.say } : {}), ...(e.rest ? { rest: e.rest } : {}) }));

// Exercises, sets, minutes, and the way to change them for today.
export function sessionStatsHTML(list, { adjust = true } = {}) {
  const m = todayMods(), on = !!(m.minutes || m.items), n = list.reduce((a, e) => a + setsOf(e), 0);
  const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  return `<div class="stats-row"><span class="sr-only">${list.length} exercise${list.length === 1 ? '' : 's'}, ${n} sets, about ${estMinutes(list)} minutes</span><div class="today-stats" aria-hidden="true">${stat(list.length, list.length === 1 ? 'exercise' : 'exercises')}${stat(n, 'sets')}${stat(estMinutes(list), 'min')}</div>${adjust
    ? `<button class="adj-btn ${on ? 'is-on' : ''}" onclick="openAdjustToday()">${icon('sliders-horizontal')}<span>Adjust</span></button>` : ''}</div>`;
}

const nameOf = (id) => EXERCISES[id]?.name || 'An exercise';
// What was changed for today, in words. Nothing changed, nothing said.
export function fitNoteHTML(fit) {
  const m = todayMods(), own = fit.swapped.some((x) => x.why === 'own'), head = [m.minutes ? `${m.minutes} minutes` : '', m.items ? m.place || 'different equipment' : '', own ? `${fit.swapped.filter((x) => x.why === 'own').length} swapped` : ''].filter(Boolean).join(', ');
  // A swap that was then left out for time is only "left out", by its own name.
  const out = new Set(fit.cut), was = Object.fromEntries(fit.swapped.map((x) => [x.to, x.from]));
  const s = fit.swapped.filter((x) => !out.has(x.to)).map((x) => `<li><b>${nameOf(x.to)}</b> for ${nameOf(x.from)}${x.why === 'never' ? ', which you never want' : x.why === 'hurt' ? `, ${forWhat(x.area, babyNow()?.pre)}` : ''}</li>`)
    .concat(fit.dropped.map((x) => `<li>${nameOf(x.id)} left out${x.why === 'hurt' ? ` ${forWhat(x.area, babyNow()?.pre)}` : ''}: nothing ${x.why === 'kit' ? 'here' : 'else'} does the same job</li>`))
    .concat(fit.cut.length ? [`<li>Left out for time: ${fit.cut.map((id) => nameOf(was[id] || id)).join(', ')}</li>`] : [])
    .concat((fit.sets || []).map((x) => `<li>${Math.abs(x.by)} ${x.by > 0 ? 'more' : 'fewer'} set${Math.abs(x.by) === 1 ? '' : 's'} for ${regionOf(x.id)?.label.toLowerCase()}, from how your last workouts felt</li>`))
    .concat(fit.eased ? ['<li>Eight reps or more and a lighter weight where it was heavy, for your blood pressure</li>'] : [])
    .concat(fit.added.length ? [`<li>Added: ${fit.added.map(nameOf).join(', ')}</li>`] : []);
  const br = fit.easy && breakNow(state.sessions), back = br && (br.away || Date.now() - br.since < 8 * 864e5);
  const easy = fit.easy && easyNow()?.dawn ? '<p class="easy-note"><b>Less while you fast.</b> Fewer sets, the same weights. Stop with 3 or 4 reps left. <button class="sec-link" onclick="dawnOpen()">Change</button></p>' : fit.easy ? `<p class="easy-note">${back ? `<b>Easing back in.</b> Fewer sets this week${br.days >= 21 ? ', and lighter weights' : ''}.` : '<b>Easier week.</b> Fewer sets, the same weights.'} Stop with 3 or 4 reps left. <button class="sec-link" onclick="easyWeek(false)">End it</button></p>` : '';
  if (!s.length && !head) return easy;
  const words = [fit.swapped.length ? `${fit.swapped.length} swapped to suit you` : '', fit.sets?.length ? 'Sets changed by your check-ins' : ''].filter(Boolean).join('. ');
  return `${easy}<details class="fit-note"><summary>${head ? `Changed for today: ${head}` : words || `${s.length} changed to suit you`}</summary>${s.length ? `<ul>${s.join('')}</ul>` : '<p>It already fits, so nothing was changed.</p>'}${head ? '<button class="sec-link" onclick="adjustToday({})">Back to the plan</button>' : ''}</details>`;
}

const TIMES = [20, 30, 45, 60, 75];
function adjustBody() {
  const m = todayMods(), mine = getOwnedItems().slice().sort().join();
  const chip = (on, label, call) => `<button class="seg-btn${on ? ' active' : ''}" aria-pressed="${on}" onclick="${call}">${label}</button>`;
  const spots = LOCATION_PRESETS.map((l) => [l.label, l.id]).concat((state.gymProfiles || []).map((g) => [g.name, Number(g.id)]));
  return `
  <h2 class="brief-h">Time</h3>
  <div class="snd-chips" role="group" aria-label="Time">${chip(!m.minutes, 'As planned', 'adjustToday({ minutes: null })')}${TIMES.map((t) => chip(m.minutes === t, `${t} min`, `adjustToday({ minutes: ${t} })`)).join('')}</div>
  ${PLAN_MINUTES.includes(m.minutes) && m.minutes !== cleanMinutes(state.profile?.minutes) && state.program && !state.goalProgram?.main && !state.when?.none ? `<button class="set-link" onclick="planTime(${m.minutes})">Always ${m.minutes} minutes</button>` : ''}
  <h2 class="brief-h">Where</h3>
  <div class="snd-chips" role="group" aria-label="Where">${chip(!m.items, 'My usual gym', 'adjustToday({ items: null })')}${spots.filter(([l, id]) => itemsFor(id)?.slice().sort().join() !== mine).map(([l, id]) => chip(!!m.items && m.place === l, l, `adjustToday({ at: ${typeof id === 'number' ? id : `'${id}'`} })`)).join('')}</div>
  <div class="snd-row adj-ss"><div><div class="snd-name">Supersets to save time</div><div class="snd-note">Pairs small exercises that use different muscles</div></div><button class="switch" role="switch" aria-checked="${m.supersets}" aria-label="Supersets to save time" onclick="adjustToday({ supersets: ${!m.supersets} })"><i></i></button></div>
  <p class="dim fs13">This is for today only. Your plan stays as it is.</p>
  <div class="mv-more"><button class="set-link" onclick="closeAdjustToday();hurtOpen()">Something hurts</button><button class="set-link" onclick="closeAdjustToday();offOpen()">Away for more than today</button></div>`;
}
function itemsFor(at) {
  return typeof at === 'number' ? (state.gymProfiles || []).find((g) => g.id === at)?.items : LOCATION_PRESETS.find((l) => l.id === at)?.items;
}
window.adjustToday = (p) => {
  cue('select');
  if (!Object.keys(p).length) p = { swap: null, minutes: null, items: null, place: null, supersets: true };
  if ('at' in p) { const items = itemsFor(p.at); if (!items) return; p = { ...p, items, place: typeof p.at === 'number' ? state.gymProfiles.find((g) => g.id === p.at).name : LOCATION_PRESETS.find((l) => l.id === p.at).label }; }
  if ('minutes' in p) p.short = false;   // their own choice of time now
  setTodayMods(p);
  window.refreshCurrentPage?.();
  const b = document.querySelector('#adjust-modal .modal-body');
  if (b) b.innerHTML = adjustBody() + adjustDone;
};
const adjustDone = '<button class="btn btn-fire btn-lg w100" style="margin-top:16px" onclick="closeAdjustToday()">Done</button>';
let _adjBack = null;
window.openAdjustToday = () => {
  document.getElementById('adjust-modal')?.remove();
  _adjBack = document.activeElement;
  const o = document.createElement('div');
  o.className = 'modal-overlay'; o.id = 'adjust-modal';
  o.innerHTML = `<div class="modal" style="max-width:480px" role="dialog" aria-modal="true" aria-labelledby="adj-title" onclick="event.stopPropagation()">
    <div class="modal-head"><h2 class="modal-title" id="adj-title">Adjust today</h2><button class="modal-close" aria-label="Close" onclick="closeAdjustToday()">✕</button></div>
    <div class="modal-body">${adjustBody()}${adjustDone}</div></div>`;
  o.addEventListener('click', () => window.closeAdjustToday());
  document.body.appendChild(o);
  document.body.style.overflow = 'hidden';
  o.querySelector('.modal-close').focus({ preventScroll: true });
};
// One exercise for another, for today. `from` is what is on the list now, which
// may itself have been swapped in.
window.todaySwap = (from, to) => {
  if (!EXERCISES[from] || !EXERCISES[to] || from === to) return;
  const was = todayMods().swap || {}, src = Object.keys(was).find((k) => was[k] === from) || from, next = { ...was };
  if (src === to) delete next[src]; else next[src] = to;
  setTodayMods({ swap: next }); cue('select'); window.refreshCurrentPage?.();
  toast(`${EXERCISES[to].name} today`, { action: { label: 'Undo', fn: () => { setTodayMods({ swap: was }); window.refreshCurrentPage?.(); } } });
};
window.closeAdjustToday = () => {
  const o = document.getElementById('adjust-modal'); if (!o) return;
  leave(o); document.body.style.overflow = '';
  (_adjBack?.isConnected ? _adjBack : document.querySelector('.page.active .adj-btn'))?.focus({ preventScroll: true });
};

// ── AN EASIER WEEK ──────────────────────────────────────────────────────────
// Offered on Today only when the numbers or the person say so.
export function easyOfferHTML() {
  if (easyNow() || state.when?.none || Date.now() - (Number(state.settings?.easyAsked) || 0) < 14 * 864e5) return '';
  const w = wantsEasyWeek(state.sessions, { since: state.easyWeek?.until || 0 }); if (!w) return '';
  const why = w.why === 'drop' ? `${w.lifts.slice(0, 2).map((l) => nameOf(l.id)).join(' and ')}${w.lifts.length > 2 ? ` and ${w.lifts.length - 2} more` : ''} ${w.lifts.length > 1 ? 'have' : 'has'} been below your best twice in a row.` : `You said it was too much in ${w.n} of your last four workouts.`;
  return `<section class="card nudge" id="easy-offer"><div><h2>Time for an easier week?</h2><p>${why} Tiredness can hide strength. For seven days: the same lifts and weights, about four sets in ten fewer.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="easyWeek(true)">Take it easier</button><button class="sec-link" onclick="easyLater()">Not now</button></div></section>`;
}
window.easyWeek = (on) => { setEasyWeek(on); cue('select'); window.refreshCurrentPage?.(); toast(on ? 'Easier week on until ' + new Date(state.easyWeek.until).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) : 'Back to full sessions'); };
window.easyLater = () => { state.settings.easyAsked = Date.now(); save(); window.refreshCurrentPage?.(); };

// ── BACK AFTER A BREAK ──────────────────────────────────────────────────────
// Asked once, on Today, until they answer or train. The coach asks about its
// own plan, and Project 500 has a return week of its own.
export function backNow() {
  const b = breakNow(state.sessions), c = state.coach; if (!b?.away || state.when?.none || easyNow() || isResting(state.when, localDateStr())) return null;
  if (state.p500?.status === 'active' || (c && state.goalProgram?.id === c.planId)) return null;
  return Date.now() - (Number(state.settings?.backAsked) || 0) < 7 * 864e5 ? null : b;
}
export function backHTML(waited = '') {
  const b = backNow(); if (!b) return '';
  return `<section class="card nudge" id="back"><div><h2>Welcome back</h2><p>Your last workout was ${sayGap(b.away)} ago. ${waited} A first week with fewer sets${b.away >= 21 ? ' and lighter weights' : ''} keeps the soreness down, and then it builds up again as usual.</p></div>
  <div class="nudge-acts"><button class="btn btn-fire" onclick="backAs('easy')">Ease in for a week</button><button class="sec-link" onclick="backAs('on')">Full sessions</button></div><button class="set-link back-more" onclick="backMore()">Things have changed</button></section>`;
}
const answered = () => { state.settings.backAsked = Date.now(); save(); };
window.backAs = (how) => {
  const was = [state.settings.backAsked, state.easyWeek]; answered(); if (how === 'easy') setEasyWeek(true);
  cue('select'); window.refreshCurrentPage?.(); window.scrollTo({ top: 0 }); document.querySelector('.page.active .today-card [data-start]')?.focus({ preventScroll: true });
  toast(how === 'easy' ? 'Shorter sessions for seven days' : 'Full sessions, as planned', { action: { label: 'Undo', fn: () => { [state.settings.backAsked, state.easyWeek] = was; save(); window.refreshCurrentPage?.(); } } });
};
window.backMore = () => {
  const row = (h, p, btn, call) => `<div class="stk"><div><h3>${h}</h3><p>${p}</p></div><button class="btn btn-secondary" onclick="closeSheet('back-more');${call}">${btn}</button></div>`, own = state.goalProgram?.main;
  sheet({ id: 'back-more', title: 'What has changed?', body: `${own ? '' : row('Less time, or other days', 'The same workouts on the days you have now.', 'Change days', 'daysSheet()')}
    ${!own && state.currentWeek > 1 ? row('Start again', 'From week 1. What you logged stays.', 'Week 1', 'backStart()') : ''}
    ${row('Something hurts', 'Workouts leave out what leans on it.', 'Say where', 'hurtOpen()')}
    ${row('I want something else', 'A muscle, a look or an ability, with a plan for it.', 'See the goals', "navigate('coach')")}` });
};
window.backStart = () => {
  const p = state.program, was = [state.currentWeek, state.currentPhase, p?.weekOf, p?.ended]; setWeek(1); cue('select'); window.refreshCurrentPage?.();
  toast('Back to week 1', { action: { label: 'Undo', fn: () => { [state.currentWeek, state.currentPhase] = was; if (p) { p.weekOf = was[2]; if (was[3]) p.ended = was[3]; } save(); window.refreshCurrentPage?.(); } } });
};

// ── SAVED WORKOUTS ──────────────────────────────────────────────────────────
export function saveSession(name, list, { quiet = false } = {}) {
  const w = saveWorkoutAs(name, list);
  window.refreshCurrentPage?.();
  if (!quiet) toast(w ? `Saved as ${w.name}` : 'Not saved: storage is full', { type: w ? 'fire' : 'danger', action: w ? { label: 'See it', fn: () => { window.navigate('train'); setTimeout(() => document.getElementById('saved-workouts')?.scrollIntoView({ block: 'start' }), 60); } } : null });
  return w;
}

// ── YOURS ON THE EXERCISE PAGE ──────────────────────────────────────────────
const PREFS = [['more', 'More'], ['', 'Normal'], ['less', 'Less'], ['never', 'Never']];
const PREF_SAY = { more: 'Suggested more often in new sessions.', less: 'Only suggested when little else fits.', never: 'Never suggested. If a plan has it, a similar one takes its place.' };
const prefHTML = (id) => `<div class="snd-chips" role="group" aria-label="How often to suggest this">${PREFS.map(([v, l]) => { const on = (ownPrefOf(id) || '') === v; return `<button class="seg-btn${on ? ' active' : ''}" aria-pressed="${on}" onclick="exPref('${id}','${v}')">${l}</button>`; }).join('')}</div>${ownPrefOf(id) ? `<p class="dim fs13" style="margin-top:8px">${PREF_SAY[ownPrefOf(id)]}</p>` : ''}`;
window.exPref = (id, v) => {
  cue('select');
  setExPref(id, v || null);
  const el = document.getElementById('ex-pref'); if (el) el.innerHTML = prefHTML(id);
  window.refreshCurrentPage?.();
};
window.exNote = (id, el) => { setExNote(id, el.value); };

// "135 × 10, 135 × 9", or "60s, 45s": the sets that were done, warm-ups left out.
// Cardio in minutes, with how far when it was written down.
export const cardioSay = (x, far = true, id = '') => `${minSay(x.seconds || 0)}${far && x.dist > 0 ? `, ${cardioOf(id)?.as === 'row' ? waterFar('row', x.dist * 1609.344) : `${toDisplayDist(x.dist)} ${distUnitLabel()}`}` : ''}`;
// The help of an assisted machine: "40 lbs help", or that there was none.
export const helpSay = (lbs, unit = true) => (lbs > 0 ? `${formatWeight(lbs, unit)} help` : 'no help');
/** What opensAt() answers where it is not a weight: help, or a band. */
export const kindSay = (s) => (s.band ? bandSay(s.w) : helpSay(s.w));
const helped = (x) => Number.isFinite(x.help);
const oneSet = (id) => (x) => (x.drop ? '↓ ' : '') + (x.band ? `${BANDS[x.band]} × ${x.reps}` : helped(x) ? `${x.reps} (${helpSay(x.help, false)})` : x.timed && cardioOf(id) ? cardioSay(x, true, id) : x.timed ? `${x.weight > 0 ? `${carriesOwnWeight(id) ? '+' : ''}${formatWeight(x.weight, false)} × ` : ''}${x.seconds || 0}s` : x.weight > 0 ? `${carriesOwnWeight(id) ? '+' : ''}${formatWeight(x.weight, false)} × ${x.reps}` : `${x.reps}`);
export const setsText = (id, sets, max = 6) => {
  const l = (sets || []).filter((x) => x?.completed && !x.warmup), t = l.slice(0, max).map(oneSet(id)).join(', '), more = l.length > max ? `, +${l.length - max}` : '';
  return !l.length ? 'Warm-up only' : l.some((x) => x.weight > 0 || x.timed || x.band) ? t + more : `${t}${more} rep${l.length === 1 && Number(l[0].reps) === 1 ? '' : 's'}`;
};

// The last time it was done: { date, sets }, or null.
export function lastOf(id) {
  for (const s of everySession()) { if (s.game) continue; const sets = (s.exercises || []).filter((e) => e.exId === id).flatMap((e) => (e.sets || []).filter((x) => x?.completed && !x.warmup)); if (sets.length) return { date: s.date, sets }; }
  return null;
}

// The same in as few words as it can be: "3 × 9 at 205", "205 × 9, 9, 8".
export function setsShort(id, sets) {
  const l = (sets || []).filter((x) => x?.completed && !x.warmup && !x.drop), a = l[0]; if (!a) return setsText(id, sets, 2);
  if (cardioOf(id) && a.timed) return setsText(id, sets, 3);
  if (a.band && l.every((x) => x.band === a.band)) { const n = l.map((x) => x.reps); return `${n.every((v) => v === n[0]) && n.length > 1 ? `${n.length} × ${n[0]}` : n.slice(0, 4).join(', ')}, ${bandSay(a.band)}`; }
  if (l.every(helped) && l.every((x) => x.help === a.help)) { const n = l.map((x) => x.reps); return `${n.every((v) => v === n[0]) && n.length > 1 ? `${n.length} × ${n[0]}` : n.slice(0, 4).join(', ')}, ${helpSay(a.help)}`; }
  const w = (x) => (x.weight > 0 ? x.weight : 0); if (l.some((x) => helped(x) || x.band) || l.some((x) => !!x.timed !== !!a.timed || w(x) !== w(a))) return setsText(id, sets, 2);
  const n = l.map((x) => (a.timed ? x.seconds || 0 : x.reps)), one = n.every((v) => v === n[0]), u = a.timed ? 's' : '';
  if (one && l.length > 1) return `${l.length} × ${n[0]}${u}${w(a) ? ` at ${carriesOwnWeight(id) ? '+' : ''}${formatWeight(a.weight)}` : a.timed ? '' : ' reps'}`;
  const r = n.slice(0, 4).map((v) => v + u).join(', ') + (n.length > 4 ? `, +${n.length - 4}` : '');
  return w(a) ? `${carriesOwnWeight(id) ? '+' : ''}${formatWeight(a.weight)} × ${r}` : a.timed ? r : `${r} reps`;
}

// Best set, the last few sessions, and which way it is going.
let _histAll = null;
window.exHistAll = (id) => { _histAll = id; const el = document.querySelector('.ex-yours .ex-hist'); if (!el) return; const t = document.createElement('template'); t.innerHTML = historyHTML(id); el.replaceWith(t.content.querySelector('.ex-hist')); document.getElementById('ex-hist-more')?.remove(); };
function historyHTML(id) {
  const ex = EXERCISES[id], hist = [], hold = loadedHold(id) && everySession().some((s) => (s.exercises || []).some((e) => e.exId === id && (e.sets || []).some((x) => x?.completed && x.weight > 0)));   // a carry goes by its weight
  for (const s of everySession()) {
    const sets = (s.exercises || []).filter((e) => e.exId === id).flatMap((e) => (e.sets || []).filter((x) => x.completed && !x.warmup));
    if (sets.length && Number.isFinite(new Date(s.date).getTime())) hist.push({ d: wasAt(s.date), t: new Date(s.date).getTime(), sets, help: helpedMove(id) && sets.some(helped) ? Math.min(...sets.filter(helped).map((x) => x.help)) : null, top: Math.max(0, ...sets.map((x) => (x.weight > 0 && (!x.timed || hold) ? (hold || carriesOwnWeight(id) ? x.weight : estimateOneRepMax(x.weight, x.reps)) : x.timed ? x.seconds || 0 : x.reps || 0))) });
  }
  hist.sort((a, b) => b.d - a.d);
  if (!hist.length) return '';
  const loaded = hist.some((h) => h.sets.some((x) => x.weight > 0 && (hold || !x.timed))), timed = !loaded && hist.some((h) => h.sets.some((x) => x.timed));
  const said = (h) => h.sets.filter((x) => x.note).map((x) => `<small>${attr(x.note)}</small>`).join('');
  const one = oneSet(id), all = _histAll === id; _histAll = null;
  const less = hist.every((h) => h.help != null), mins = timed && !!cardioOf(id), val = (v) => (loaded ? toDisplayWeight(v) : mins ? v / 60 : v);
  const of = (h) => (less ? 0 - toDisplayWeight(h.help) : val(h.top)) || 0, pts = hist.slice(0, 12).reverse().map(of), best = Math.max(...hist.map(of));
  const lo = Math.min(...pts), hi = Math.max(...pts), y = (v) => (hi === lo ? 20 : 36 - ((v - lo) / (hi - lo)) * 32);
  const line = pts.length > 1 ? `<svg class="ex-spark" viewBox="0 0 200 40" preserveAspectRatio="none" role="img" aria-label="Last ${pts.length} sessions, from ${Math.abs(Math.round(pts[0]))} to ${Math.abs(Math.round(pts.at(-1)))}"><polyline points="${pts.map((v, i) => `${(i / (pts.length - 1)) * 196 + 2},${y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--fire)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>` : '';
  const unit = loaded || less ? weightUnitLabel() : mins ? 'min' : timed ? 'sec' : 'reps';
  const now = new Date().getFullYear(), older = hist.some((h) => h.d.getFullYear() < now), yr = hist.filter((h) => h.d.getFullYear() === now).map(of);
  return `<h3 class="brief-h brief-act">Your history<button class="sec-link" onclick="shareOpen('lift','${id}')">Share</button></h3>
  <div class="ex-mine"><div><div class="big-n">${Math.abs(Math.round(best))}<small>${unit}</small></div><div class="big-sub">${less ? 'least help' : loaded ? `${hold ? 'heaviest' : carriesOwnWeight(id) ? 'most added' : 'best estimated max'}${perHand(ex) ? ', each hand' : ''}` : mins ? 'longest' : timed ? 'longest hold' : 'most in one set'}${older && yr.length ? `. ${Math.abs(Math.round(Math.max(...yr)))} this year` : ''}</div></div>${line}</div>
  <div class="ex-hist">${(all ? hist : hist.slice(0, 4)).map((h) => `<button onclick="workoutOpen(${h.t})" aria-label="Open the workout of ${h.d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}"><span>${h.d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(otherYear(h.d) ? { year: '2-digit' } : {}) })}</span><b>${h.sets.slice(0, 6).map(one).join(', ')}${said(h)}</b></button>`).join('')}</div>
  ${!all && hist.length > 4 ? `<button class="sec-link" id="ex-hist-more" onclick="exHistAll('${id}')">All ${hist.length} times</button>` : ''}`;
}
export function exerciseYoursHTML(ex) {
  const id = ex?.id; if (!id || !EXERCISES[id]) return '';
  return `<div class="ex-yours">${historyHTML(id)}
  <h2 class="brief-h"><label for="ex-note">Your note</label></h3>
  <textarea id="ex-note" class="ex-note" rows="2" maxlength="300" placeholder="Seat height, grip, what to watch for. It shows up in your workout." oninput="exNote('${id}', this)">${attr(state.exNotes?.[id] || '')}</textarea>
  <h2 class="brief-h">Suggest this</h3><div id="ex-pref">${prefHTML(id)}</div></div>`;
}

// The exercise page: each muscle it trains with its recovery, the anatomical
// names, and the kit. `named` is [heading, names[]] from the exercise's data.
export function exerciseBriefHTML(ex, named = []) {
  const id = ex?.id;
  if (!id || !EXERCISES[id]) return '';
  const by = Object.fromEntries(recoveryNow().map((r) => [r.id, r]));
  const main = subOf(exOf(id)), ids = [...targetsOf(exOf(id))];
  const rows = named.filter(([, l]) => l?.length);
  return `
<div class="ex-brief">
  ${ids.length ? `<h2 class="brief-h">Target muscles</h2><div class="mt-row">${ids.map((g) => muscleTileHTML({ id: g, label: regionOf(g)?.label || g }, by[g], { note: g === main ? 'Main' : 'Helps' })).join('')}</div>` : ''}
  ${rows.length ? `<dl class="mus-list">${rows.map(([k, l]) => `<div><dt>${k}</dt><dd>${l.map((m) => m[0].toUpperCase() + m.slice(1)).join(', ')}</dd></div>`).join('')}</dl>` : ''}
  <h2 class="brief-h">Equipment</h2><div class="eq-tags">${equipChips([{ id }])}</div>
</div>`;
}
