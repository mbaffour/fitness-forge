// ═══════════════════════════════════════════
//   FITNESS FORGE — Logging an activity already done
//   One sheet for all of them: what it was, how long, how far and how hard,
//   and everything else under More, which the Edit sheet in past.js shares.
//   Runs, walks, hikes, rides, the elliptical and the like go to the cardio
//   log; swims, rowing, sports and anything named by hand to the activity log.
// ═══════════════════════════════════════════

import { state, save, addActivityEntry, addCardioEntry, localDateStr, distUnitLabel, cleanText } from '../store.js';
import { pastList, mostDone, gearFor, HARD } from '../engine/past.js';
import { M_PER_MI } from '../engine/run-tracker.js';
import { parseTime, fmtTime } from '../engine/project500.js';
import { rateText } from './run-tracker.js';
import { sheet, toast, dayWord, clockWord } from './ui.js';
import { cue } from './feedback.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const unitM = () => (distUnitLabel() === 'km' ? 1000 : M_PER_MI);
export const opt = (l, now) => l.map(([v, t]) => `<option value="${esc(v)}"${v === now ? ' selected' : ''}>${esc(t)}</option>`).join('');
export const field = (label, inner, cls = '') => `<label class="pa-f${cls}"><span>${label}</span>${inner}</label>`;

// key → which log, the type kept there, what it is called, whether distance is asked for
const T = [['run', 'c', 'run', 'Run', 1], ['walk', 'c', 'walk', 'Walk', 1], ['ride', 'c', 'bike', 'Ride', 1], ['hike', 'c', 'hike', 'Hike', 1], ['swim', 'a', 'Swimming', 'Swim', 1],
  ['Soccer', 'a', 'Soccer', 'Soccer'], ['Yoga', 'a', 'Yoga', 'Yoga'], ['Tennis', 'a', 'Tennis', 'Tennis'], ['Basketball', 'a', 'Basketball', 'Basketball'], ['Boxing', 'a', 'Boxing', 'Boxing'], ['Dancing', 'a', 'Dancing', 'Dancing'],
  ['row', 'a', 'Rowing', 'Row', 1], ['elliptical', 'c', 'elliptical', 'Elliptical', 1], ['jumprope', 'c', 'jumprope', 'Jump rope'], ['HIIT', 'a', 'HIIT', 'HIIT'], ['Weightlifting', 'a', 'Weightlifting', 'Weightlifting'], ['cardio', 'c', 'other', 'Other cardio', 1]]
  .map(([key, log, type, label, dist]) => ({ key, log, type, label, dist: !!dist }));
const FOOT = ['run', 'walk', 'hike', 'ride'];

// What this person does most comes first, their own named ones among them.
function choices(list) {
  const mine = mostDone(list).map((g) => ({ ...(T.find((t) => t.key === g.key) || (g.what === 'Activity' ? null : { key: g.key, log: 'a', type: 'Custom', label: g.what, own: true })), last: g.last })).filter((t) => t.key);
  return [...mine.slice(0, 24), ...T.filter((t) => !mine.some((m) => m.key === t.key)), { key: '', log: 'a', type: 'Custom', label: 'Something else', own: true, ask: true }];
}

// ── EVERYTHING THAT IS NOT ASKED FIRST ──────────────────────────────────────
// [id, what it is, where it is kept, lowest, highest]
const NUMS = {
  hr: ['Average heart rate', null, 30, 250], mhr: ['Highest heart rate', 'maxHR', 30, 250], cad: ['Steps a minute', 'cadence', 20, 250],
  elev: ['Climb', 'elevGainFt', 0, 30000], rpe: ['Effort, 1 to 10', 'rpe', 1, 10], cal: ['Calories', 'calories', 0, 20000],
};
const keyFor = (id, log) => (id === 'hr' ? (log === 'c' ? 'avgHR' : 'hr') : NUMS[id][1]);
const feet = () => (distUnitLabel() === 'km' ? 3.28084 : 1);
const shows = ({ log, kind }) => (log === 'c' ? ['hr', 'mhr', ...(FOOT.includes(kind) ? ['cad', 'elev'] : []), 'rpe'] : ['hr', 'rpe', 'cal']);
export function moreHTML(p, w, e = {}) {
  const put = (id) => { const v = Number(e[keyFor(id, w.log)]); return v > 0 ? Math.round(id === 'elev' ? v / feet() : v) : ''; };
  const name = (id) => (id === 'elev' ? `Climb (${distUnitLabel() === 'km' ? 'm' : 'ft'})` : id === 'cad' && w.kind === 'ride' ? 'Turns a minute' : NUMS[id][0]);
  const gear = FOOT.includes(w.kind) && w.log === 'c' ? (state.gear || []).filter((g) => (!g.done || g.id === e.gear) && (g.kind === 'bike') === (w.kind === 'ride')) : [];
  const places = [['Outdoor', 'Outside'], ...(w.kind === 'ride' ? [] : [['Treadmill', 'Treadmill'], ['Track', 'Track']]), ['Indoor', 'Indoors']];
  return `${w.log === 'c' && FOOT.includes(w.kind) && !w.tracked ? field('Where', `<select class="input" id="${p}-where">${opt([['', 'Not said'], ...places], places.some(([k]) => k === e.surface) ? e.surface : '')}</select>`) : ''}
    ${shows(w).map((id) => field(name(id), `<input class="input" id="${p}-${id}" type="number" inputmode="numeric" min="0" value="${put(id)}"${id === 'cal' && !put(id) ? ' placeholder="Worked out"' : ''}>`)).join('')}
    ${gear.length ? field(w.kind === 'ride' ? 'Bike' : 'Shoes', `<select class="input" id="${p}-gear">${opt([['', 'None'], ...gear.map((g) => [g.id, g.name])], e.gear || '')}</select>`) : ''}
    ${w.log === 'c' && !w.tracked ? field('Splits, with a space between', `<input class="input" id="${p}-splits" inputmode="text" autocomplete="off" placeholder="8:10 8:05 7:58" value="${(Array.isArray(e.splits) ? e.splits : []).map(Number).filter((v) => v > 0).map((v) => fmtTime(v)).join(' ')}">`, ' is-wide') : ''}
    ${field('Notes', `<textarea class="input" id="${p}-notes" rows="2" maxlength="500">${esc(e.notes || '')}</textarea>`, ' is-wide')}`;
}
/** What was typed under More, as the fields of an entry; or { bad, id }. */
export function readMore(p, w) {
  const out = {}, el = (id) => document.getElementById(`${p}-${id}`);
  for (const id of shows(w)) {
    const raw = el(id)?.value.trim(); if (raw === undefined) continue;
    const [name, , lo, hi] = NUMS[id], v = Number(raw), k = id === 'elev' ? feet() : 1;
    if (raw !== '' && !(v * k >= lo && v * k <= hi)) return { bad: id === 'elev' ? 'That is more climb than one activity can have.' : `${name.replace(', 1 to 10', '')} goes from ${lo.toLocaleString()} to ${hi.toLocaleString()}.`, id: `${p}-${id}` };
    out[keyFor(id, w.log)] = raw === '' ? null : Math.round(v * k);
  }
  if (el('where')) out.surface = el('where').value || null;
  if (el('gear')) out.gear = el('gear').value || null;
  if (el('splits')) {
    const bits = el('splits').value.trim().split(/[,\s]+/).filter(Boolean), t = bits.map(parseTime);
    if (t.length > 60 || t.some((v) => !(v > 0 && v < 86400))) return { bad: 'Write each split as minutes and seconds, like 8:10.', id: `${p}-splits` };
    out.splits = t;
  }
  out.notes = cleanText(el('notes')?.value || '', 500);
  return out;
}
export const hardHTML = (p, now, none = false) => `<select class="input" id="${p}-hard">${opt([...(none ? [['', 'Not said']] : []), ...HARD], now)}</select>`;

// ── THE SHEET ───────────────────────────────────────────────────────────────
let L = null;     // { list: choices, i, all: every type shown, v: typed or filled in, own: ids touched, more, when }
const cur = () => L.list[L.i];
const FEW = 5;

window.logActivity = (key = null) => {
  if (!document.getElementById('page-past')?.classList.contains('active')) window.navigate?.('past');
  const list = choices(pastList(state)), at = list.findIndex((t) => t.key === key);
  L = { list, i: Math.max(0, at), all: at >= FEW, v: { hard: 'Moderate' }, own: new Set(), more: false };
  fill();
  sheet({ id: 'act-log', title: 'Log an activity', body: '<div id="la-root"></div>', foot: '<button class="btn btn-fire btn-lg w100" id="la-save" onclick="logActivitySave()"></button>', onClose: () => { L = null; } });
  draw();
};
// The last one like it fills in what has not been typed over.
function fill() {
  const t = cur(), x = t.last, e = x?.entry || {}, was = { min: x?.sec ? Math.round(x.sec / 60) : '', dist: x?.distM && t.dist ? +(x.distM / unitM()).toFixed(2) : '', hard: HARD.some(([k]) => k === e.intensity) ? e.intensity : 'Moderate', where: x && !x.tracked ? e.surface || '' : '' };
  for (const [k, v] of Object.entries(was)) if (!L.own.has(k)) L.v[k] = v;
}
function draw() {
  const t = cur(), v = L.v, today = localDateStr(), n = L.all ? L.list.length : Math.min(L.list.length, Math.max(FEW, L.i + 1));
  const w = { log: t.log, kind: t.key }, x = t.last;
  document.getElementById('la-root').innerHTML = `<div class="la-form" oninput="logTouch(event)" onchange="logTouch(event)">
    <div class="snd-chips" role="group" aria-label="What it was">${L.list.slice(0, n).map((c, i) => `<button class="seg-btn${i === L.i ? ' active' : ''}" aria-pressed="${i === L.i}" onclick="logType(${i})">${esc(c.label)}</button>`).join('')}${n < L.list.length ? '<button class="sec-link la-all" onclick="logTypes()">More kinds</button>' : ''}</div>
    <div class="pa-form la-main">
    ${t.ask ? field('What it was', `<input class="input" id="la-name" maxlength="40" value="${esc(v.name || '')}" placeholder="Climbing" enterkeyhint="next">`, ' is-wide') : ''}
    ${field('Minutes', `<input class="input la-big" id="la-min" type="number" inputmode="decimal" min="1" placeholder="30" value="${esc(v.min)}">`)}
    ${t.dist ? field(`Distance (${distUnitLabel()})`, `<input class="input la-big" id="la-dist" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Not needed" value="${esc(v.dist)}">`) : ''}</div>
    <p class="dim fs13 la-pace" id="la-pace"></p>
    <h3 class="brief-h">How hard it was</h3>
    <div class="snd-chips la-hard" role="group" aria-label="How hard it was">${HARD.map(([k, l], i) => `<button class="seg-btn${k === v.hard ? ' active' : ''}" aria-pressed="${k === v.hard}" onclick="logHard(${i})">${l}</button>`).join('')}</div>
    <details class="la-more" ${L.more ? 'open' : ''} ontoggle="logMore(this.open)"><summary><span>More</span><small id="la-when"></small></summary><div class="pa-form">
      ${field('Day', `<input class="input" id="la-day" type="date" max="${today}" value="${esc(v.day || today)}">`)}${field('Started', `<input class="input" id="la-at" type="time" value="${esc(v.at || '')}">`)}
      ${FOOT.includes(t.key) ? field('And seconds', `<input class="input" id="la-sec" type="number" inputmode="numeric" min="0" max="59" placeholder="0" value="${esc(v.sec || '')}">`) : ''}
      ${t.dist ? '' : field(`Distance (${distUnitLabel()})`, `<input class="input" id="la-dist" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(v.dist || '')}">`)}
      ${moreHTML('la', w, { surface: v.where, gear: gearFor(state.gear, t.key)?.id })}</div></details>
    <p class="pa-bad" id="la-bad" role="alert"></p></div>`;
  // What was typed under More stays when the kind is changed.
  for (const k of L.own) { const el = document.getElementById(`la-${k}`); if (el && v[k] !== undefined) el.value = v[k]; }
  document.getElementById('la-save').textContent = `Save ${t.ask ? 'it' : t.own || /^[A-Z]{2}/.test(t.label) ? t.label : t.label.toLowerCase()}`;
  says(x);
}
function says(x = cur().last) {
  const v = L.v, t = cur(), min = Number(v.min) || 0, sec = min * 60 + (Number(v.sec) || 0), m = (Number(v.dist) || 0) * unitM(), filled = x && ['min', 'dist'].some((k) => v[k] && !L.own.has(k));
  const pace = FOOT.includes(t.key) && m > 0 && sec > 0 ? rateText(t.key, sec / m) : '';
  document.getElementById('la-pace').textContent = [pace && `That is ${pace}`, filled && `Filled in from last time, ${/^(Today|Yesterday)$/.test(dayWord(x.t)) ? dayWord(x.t).toLowerCase() : dayWord(x.t)}`].filter(Boolean).join('. ');
  document.getElementById('la-when').textContent = `${dayWord(v.day || localDateStr())}${v.at ? `, ${clockWord(v.at)}` : ''}. Heart rate, notes and the rest`;
}
window.logTouch = (ev) => {
  const k = ev.target?.id?.startsWith('la-') ? ev.target.id.slice(3) : ''; if (!k || !L) return;
  L.v[k] = ev.target.value; L.own.add(k); document.getElementById('la-bad').textContent = ''; says();
};
window.logType = (i) => { if (!L?.list[i]) return; L.i = i; if (!cur().dist) for (const k of ['dist', 'sec']) { L.own.delete(k); delete L.v[k]; } fill(); cue('select'); draw(); document.querySelector('#la-root .seg-btn.active')?.focus({ preventScroll: true }); if (cur().ask) document.getElementById('la-name').focus(); };
window.logTypes = () => { L.all = true; draw(); document.querySelectorAll('#la-root .snd-chips:first-child .seg-btn')[FEW]?.focus({ preventScroll: true }); };
window.logHard = (i) => { L.v.hard = HARD[i][0]; L.own.add('hard'); cue('select'); document.querySelectorAll('.la-hard .seg-btn').forEach((b, k) => { b.classList.toggle('active', k === i); b.setAttribute('aria-pressed', k === i); }); };
window.logMore = (on) => { if (L) L.more = on; };

window.logActivitySave = () => {
  const t = cur(), v = L.v, today = localDateStr(), now = Date.now();
  const bad = (text, id) => { const el = document.getElementById(id); if (el?.closest('details')) el.closest('details').open = true; document.getElementById('la-bad').textContent = text; el?.focus(); cue('error'); };
  const name = t.ask ? cleanText(v.name || '', 40).trim() : t.label, min = Number(v.min), day = v.day || today, extra = Number(v.sec) || 0, distM = (Number(v.dist) || 0) * unitM();
  if (!name) return bad('Say what it was.', 'la-name');
  if (!(min >= 0 && min * 60 + extra > 0 && min <= 1440)) return bad('Enter how many minutes it took, up to 24 hours.', 'la-min');
  if (!(distM >= 0 && distM <= 1.6e6)) return bad(distM < 0 ? 'A distance cannot be less than nothing.' : 'That distance is too long for one activity.', 'la-dist');
  if (!(extra >= 0 && extra < 60)) return bad('Seconds go from 0 to 59.', 'la-sec');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today || day < '1990-01-01') return bad('Pick a day up to today.', 'la-day');
  const more = readMore('la', { log: t.log, kind: t.key }); if (more.bad) return bad(more.bad, more.id);
  const at = /^\d{2}:\d{2}$/.test(v.at || '') ? new Date(`${day}T${v.at}`).getTime() : null, miles = distM ? Math.round((distM / M_PER_MI) * 1000) / 1000 : null;
  if (at > now) return bad('That time has not come yet.', 'la-at');
  const key = t.log === 'a' ? 'activityLog' : 'cardioLog', had = new Set(state[key]);
  // Fields nobody filled in are left out, as they always were.
  const said = Object.fromEntries(Object.entries(more).filter(([k, x]) => k === 'notes' || k === 'gear' || (x !== null && x !== undefined && (!Array.isArray(x) || x.length))));
  if (t.log === 'a') {
    addActivityEntry({ type: t.type, durationMin: Math.max(1, Math.round(min)), intensity: v.hard, date: day, distance: miles, hr: null, calories: null, ...said, source: 'manual', ...(at ? { start: at } : {}), notes: t.type === 'Custom' ? [name.replace(/ · /g, ' '), more.notes].filter(Boolean).join(' · ') : more.notes });
  } else {
    const sec = Math.round(min * 60 + extra), when = at ?? (day === today ? now : new Date(`${day}T12:00`).getTime());
    addCardioEntry({ date: new Date(when).toISOString(), type: t.type, ...(FOOT.includes(t.key) ? { activity: t.key } : {}), distanceMiles: miles, ...(distM ? { distM: Math.round(distM * 10) / 10 } : {}), durationMinutes: sec / 60, durationSeconds: sec, timeSec: sec, avgHR: null, ...said, intensity: v.hard, source: 'manual' });
    state.cardioLog.sort((a, b) => (Date.parse(b?.date) || 0) - (Date.parse(a?.date) || 0)); save();
  }
  const added = state[key].find((e) => !had.has(e));
  window.closeSheet('act-log'); cue('setDone'); window.refreshCurrentPage?.();
  toast(`${name} saved`, { type: 'green', action: { label: 'Undo', fn: () => { state[key] = state[key].filter((e) => e !== added); save(); window.refreshCurrentPage?.(); } } });
};
