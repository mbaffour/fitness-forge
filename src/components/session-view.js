// ═══════════════════════════════════════════
//   FITNESS FORGE — What a session is made of
//   One answer, drawn one way, wherever a workout appears: which muscles it
//   trains and how recovered they are, what equipment it needs, and the
//   exercises themselves. Used by Today, Workout, Body Map, Programs,
//   Freestyle, Overload, Equipment, Stations and the exercise page.
// ═══════════════════════════════════════════

import { state } from '../store.js';
import { EXERCISES, EQUIP_ITEMS, equipTags, regionOf, subOf, targetsOf } from '../data/exercises.js';
import { recovery, readyText, lastText } from '../engine/recovery.js';
import { muscleFigure } from './analytics.js';
import { exThumbHTML } from './modal.js';
import { icon } from './ui.js';

const exOf = (id) => (EXERCISES[id] ? { id, ...EXERCISES[id] } : null);
// Dumbbell and kettlebell loads are per implement, except where one is held in
// both hands or worked one side at a time.
export const perHand = (ex) => (ex?.requires || []).some((r) => r === 'dumbbells' || r === 'kettlebell')
  && !/goblet|single[- ]?arm|one[- ]?arm|suitcase|swing|halo/i.test(ex?.name || '');
const attr = (x) => String(x ?? '').replace(/[<>"&]/g, '');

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
  const ex = EXERCISES[id];
  if (!ex) return [];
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
  return out.length ? out : [NONE];
}
const equipText = (id) => equipOf(id).map((e, i) => (i ? e.label.toLowerCase() : e.label)).join(' + ');

// ── MUSCLES ─────────────────────────────────────────────────────────────────
const muscleNames = (id, n = 2) => {
  const ex = exOf(id);
  return ex ? [...targetsOf(ex)].slice(0, n).map((g) => regionOf(g)?.label).filter(Boolean).map((l, i) => (i ? l.toLowerCase() : l)).join(', ') : '';
};
// "Chest, triceps · Barbell + bench": the one line under an exercise's name.
export const exFacts = (id) => [muscleNames(id), equipText(id)].filter(Boolean).join(' · ');

export const recoveryNow = () => recovery({ sessions: state.sessions, cardioLog: state.cardioLog, exercises: EXERCISES });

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
  const inner = `${muscleFigure(m.id, TONE[st])}<span class="mt-name">${m.label}</span><span class="mt-pct is-${st}">${pct}%</span>${note ? `<span class="mt-note">${note}</span>` : ''}`;
  const title = `${m.label}: ${pct}% recovered. ${lastText(r)}.`;
  return tap
    ? `<button class="mt ${on ? 'is-on' : ''}" onclick="${tap}('${m.id}')" aria-pressed="${on}" title="${title}" aria-label="${title}">${inner}</button>`
    : `<div class="mt" title="${title}">${inner}</div>`;
}

export const recLegendHTML = () => `<div class="rec-legend"><span class="is-fresh">Fresh</span><span class="is-nearly">Nearly there</span><span class="is-tired">Recovering</span></div>`;

const equipChips = (list) => {
  const seen = new Map();
  for (const e of list) for (const k of equipOf(e.id)) if (k !== NONE) seen.set(k.label, k);
  return [...(seen.size ? seen.values() : [NONE])].map((k) => `<span class="eq-tag">${icon(k.icon)}${k.label}</span>`).join('');
};

// Target muscles and equipment for a session.
export function sessionBriefHTML(list, { rec = recoveryNow(), max = 6 } = {}) {
  if (!list?.length) return '';
  const by = Object.fromEntries(rec.map((r) => [r.id, r]));
  const muscles = musclesOf(list).slice(0, max);
  const tired = muscles.filter((m) => m.sets >= 3 && by[m.id]?.status === 'tired');
  return `
<div class="brief">
  <h3 class="brief-h">Target muscles</h3>
  <div class="mt-row">${muscles.map((m) => muscleTileHTML(m, by[m.id], { note: `${m.sets} set${m.sets === 1 ? '' : 's'}` })).join('')}</div>
  ${tired.length ? `<p class="brief-warn">${tired.map((m, i) => (i ? m.label.toLowerCase() : m.label)).join(' and ')} ${tired.length > 1 || /s$/.test(tired[0].label) ? 'are' : 'is'} still recovering. ${readyText(by[tired[0].id])}: go lighter, or train something fresh.</p>` : ''}
  <h3 class="brief-h">Equipment</h3>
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
export function exRowHTML(ex, { extra = '', right = `${ex.sets} × ${ex.reps}`, below = '' } = {}) {
  const facts = exFacts(ex.id) || attr(ex.muscle);
  return `
  <button class="ex-row" onclick="openExDetail('${ex.id}')">
    ${exThumbHTML({ ...(EXERCISES[ex.id] || {}), id: ex.id })}
    <span class="ex-row-main"><span class="ex-row-name">${ex.name || EXERCISES[ex.id]?.name || ''}</span><span class="ex-row-sub">${facts}</span>${extra ? `<span class="ex-row-sub">${extra}</span>` : ''}</span>
    <span class="ex-row-n">${right}${below ? `<br><span class="muted">${below}</span>` : ''}</span>
  </button>`;
}
export const exListHTML = (list, opt = () => ({})) => `<h3 class="brief-h">Exercises</h3><div class="ex-list">${list.map((e) => exRowHTML(e, opt(e))).join('')}</div>`;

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
  ${ids.length ? `<h3 class="brief-h">Target muscles</h3><div class="mt-row">${ids.map((g) => muscleTileHTML({ id: g, label: regionOf(g)?.label || g }, by[g], { note: g === main ? 'Main' : 'Helps' })).join('')}</div>` : ''}
  ${rows.length ? `<dl class="mus-list">${rows.map(([k, l]) => `<div><dt>${k}</dt><dd>${l.map((m) => m[0].toUpperCase() + m.slice(1)).join(', ')}</dd></div>`).join('')}</dl>` : ''}
  <h3 class="brief-h">Equipment</h3><div class="eq-tags">${equipChips([{ id }])}</div>
</div>`;
}
