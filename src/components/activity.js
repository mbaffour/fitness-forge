// ═══════════════════════════════════════════
//   FITNESS FORGE — Logging an activity already done
//   One sheet for all of them: what it was, how long, how far and how hard,
//   and everything else under More, which the Edit sheet in past.js shares.
//   Runs, walks, hikes, rides, the elliptical and the like go to the cardio
//   log; swims, rowing, sports and anything named by hand to the activity log.
// ═══════════════════════════════════════════

import { there } from '../engine/zones.js';
import { state, save, addActivityEntry, addCardioEntry, localDateStr, distUnitLabel, weightUnitLabel, swimUnit, waterSay, waterRate, cleanText } from '../store.js';
import { pastList, mostDone, gearFor, HARD, isInside, wattsOf, isClimb, GRADES, cleanGrade, cleanPool, lengthsOf, isWater, waterUnit, isPedal } from '../engine/past.js';
import { M_PER_MI } from '../engine/run-tracker.js';
import { parseTime, fmtTime } from '../engine/project500.js';
import { rateText } from './run-tracker.js';
import { sheet, toast, dayWord, clockWord } from './ui.js';
import { cue } from './feedback.js';
import { ruckNoteHTML, packIn, packShown, packMost, lastPack } from './ruck.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const unitM = () => (distUnitLabel() === 'km' ? 1000 : M_PER_MI);
export const opt = (l, now) => l.map(([v, t]) => `<option value="${esc(v)}"${v === now ? ' selected' : ''}>${esc(t)}</option>`).join('');
export const field = (label, inner, cls = '') => `<label class="pa-f${cls}"><span>${label}</span>${inner}</label>`;

// key → which log, the type kept there, what it is called, whether distance is asked for
const T = [['run', 'c', 'run', 'Run', 1], ['walk', 'c', 'walk', 'Walk', 1], ['ride', 'c', 'bike', 'Ride', 1], ['hike', 'c', 'hike', 'Hike', 1], ['swim', 'a', 'Swimming', 'Swim', 1], ['ruck', 'c', 'walk', 'Ruck', 1],
  ['Soccer', 'a', 'Soccer', 'Soccer'], ['Yoga', 'a', 'Yoga', 'Yoga'], ['Tennis', 'a', 'Tennis', 'Tennis'], ['Basketball', 'a', 'Basketball', 'Basketball'], ['Boxing', 'a', 'Boxing', 'Boxing'], ['Dancing', 'a', 'Dancing', 'Dancing'],
  ['row', 'a', 'Rowing', 'Row', 1], ['elliptical', 'c', 'elliptical', 'Elliptical', 1], ['jumprope', 'c', 'jumprope', 'Jump rope'], ['HIIT', 'a', 'HIIT', 'HIIT'], ['Weightlifting', 'a', 'Weightlifting', 'Weightlifting'], ['cardio', 'c', 'other', 'Other cardio', 1], ['push', 'c', 'push', 'Wheelchair push', 1], ['hand', 'c', 'hand', 'Hand cycle ride', 1]]
  .map(([key, log, type, label, dist]) => ({ key, log, type, label, dist: !!dist }));
// Things without a log of their own, kept by their name as if someone had typed it.
const NAMED = ['Climbing', 'Pilates', 'Martial arts', 'Volleyball', 'Badminton', 'Golf', 'Skiing', 'Skating', 'Gym class'].map((label) => ({ key: `~${label.toLowerCase()}`, log: 'a', type: 'Custom', label, own: true }));
// The pool, as the chips say it. Without one it was open water.
const POOLS = [['m25', '25 m', { len: 25, unit: 'm' }], ['yd25', '25 yd', { len: 25, unit: 'yd' }], ['m50', '50 m', { len: 50, unit: 'm' }], ['own', 'Another length'], ['open', 'Open water']];
const poolKey = (p) => (p ? POOLS.find(([, , q]) => q && q.len === p.len && q.unit === p.unit)?.[0] || 'own' : 'open');
const poolOf = (v) => (v.pool === 'own' ? cleanPool({ len: v.plen, unit: v.punit }) : POOLS.find(([k]) => k === v.pool)?.[2] || null);
// Metres in one of what the distance is asked in, and what that is called.
const unitOf = (t, v) => { const u = t.key === 'swim' ? (v.pool === 'own' ? v.punit : poolOf(v)?.unit) || swimUnit() : 'm'; return isWater(t.key) ? [waterUnit(t.key, u), u] : [unitM(), distUnitLabel()]; };
const FOOT = ['run', 'walk', 'hike', 'ride', 'ruck', 'push', 'hand'];
// What someone may carry, and the walk that is about carrying it.
const isRuck = (w) => w.kind === 'ruck' || w.key === 'ruck', packs = (w) => isRuck(w) || (w.kind === 'hike' && w.log === 'c');
const packField = (p, v, big = '') => field(`Weight of the pack (${weightUnitLabel()})`, `<input class="input${big ? ' la-big' : ''}" id="${p}-pack" type="number" inputmode="decimal" min="0" step="0.5" placeholder="${big ? 'Not needed' : ''}" value="${esc(v)}">`, big);

// What this person does most comes first, their own named ones among them.
function choices(list) {
  const mine = mostDone(list).map((g) => ({ ...(T.find((t) => t.key === g.key) || (g.what === 'Activity' ? null : { key: g.key, log: 'a', type: 'Custom', label: g.what, own: true })), last: g.last })).filter((t) => t.key);
  const wheel = state.profile?.seated?.chair ? T.filter((t) => t.key === 'push' || t.key === 'hand') : [];
  return [...mine.slice(0, 24), ...[...wheel, ...T.filter((t) => !wheel.includes(t)), ...NAMED].filter((t) => !mine.some((m) => m.key === t.key)), { key: '', log: 'a', type: 'Custom', label: 'Something else', own: true, ask: true }];
}

// ── EVERYTHING THAT IS NOT ASKED FIRST ──────────────────────────────────────
// [id, what it is, where it is kept, lowest, highest]
const NUMS = {
  hr: ['Average heart rate', null, 30, 250], mhr: ['Highest heart rate', 'maxHR', 30, 250], cad: ['Steps a minute', 'cadence', 20, 250],
  watts: ['Average power (watts)', 'watts', 1, 2000], elev: ['Climb', 'elevGainFt', 0, 30000], rpe: ['Effort, 1 to 10', 'rpe', 1, 10], cal: ['Calories', 'calories', 0, 20000],
};
const keyFor = (id, log) => (id === 'hr' ? (log === 'c' ? 'avgHR' : 'hr') : NUMS[id][1]);
const feet = () => (distUnitLabel() === 'km' ? 3.28084 : 1);
const shows = ({ log, kind }) => (log === 'c' ? ['hr', 'mhr', ...(FOOT.includes(kind) ? ['cad', 'elev'] : []), ...(isPedal(kind) ? ['watts'] : []), 'rpe'] : ['hr', 'rpe', 'cal']);
export function moreHTML(p, w, e = {}) {
  const put = (id) => { if (id === 'watts') return wattsOf(e) || ''; const v = Number(e[keyFor(id, w.log)]); return v > 0 ? Math.round(id === 'elev' ? v / feet() : v) : ''; };
  const name = (id) => (id === 'elev' ? `Climb (${distUnitLabel() === 'km' ? 'm' : 'ft'})` : id === 'cad' && isPedal(w.kind) ? 'Turns a minute' : id === 'cad' && w.kind === 'push' ? 'Pushes a minute' : NUMS[id][0]);
  const gear = FOOT.slice(0, 5).includes(w.kind) && w.log === 'c' ? (state.gear || []).filter((g) => (!g.done || g.id === e.gear) && (g.kind === 'bike') === (w.kind === 'ride')) : [];
  const places = [['Outdoor', 'Outside'], ...(isPedal(w.kind) ? [] : w.kind === 'push' ? [['Track', 'Track']] : [['Treadmill', 'Treadmill'], ['Track', 'Track']]), ['Indoor', 'Indoors']];
  const gr = cleanGrade(e.grade), sc = gr?.s || gradeScale();
  return `${w.climb && !w.main ? gradeHTML(p, sc, gr?.g || '') : ''}${w.log === 'c' && FOOT.includes(w.kind) && !w.tracked && !w.main?.includes('where') ? field('Where', `<select class="input" id="${p}-where">${opt([['', 'Not said'], ...places], places.some(([k]) => k === e.surface) ? e.surface : '')}</select>`) : ''}
    ${packs(w) && !w.main?.includes('pack') ? packField(p, packShown(Number(e.pack) || 0)) : ''}${shows(w).filter((id) => !w.main?.includes(id)).map((id) => field(name(id), `<input class="input" id="${p}-${id}" type="number" inputmode="numeric" min="0" value="${put(id)}"${id === 'cal' && !put(id) ? ' placeholder="Worked out"' : ''}>`)).join('')}
    ${gear.length ? field(w.kind === 'ride' ? 'Bike' : 'Shoes', `<select class="input" id="${p}-gear">${opt([['', 'None'], ...gear.map((g) => [g.id, g.name])], e.gear || '')}</select>`) : ''}
    ${w.log === 'c' && !w.tracked ? field('Splits, with a space between', `<input class="input" id="${p}-splits" inputmode="text" autocomplete="off" placeholder="8:10 8:05 7:58" value="${(Array.isArray(e.splits) ? e.splits : []).map(Number).filter((v) => v > 0).map((v) => fmtTime(v)).join(' ')}">`, ' is-wide') : ''}
    ${field('Notes', `<textarea class="input" id="${p}-notes" rows="2" maxlength="500">${esc(e.notes || '')}</textarea>`, ' is-wide')}`;
}
// The hardest one they got up, in the scale they used last.
const gradeScale = () => (state.activityLog || []).map((e) => (e?.type === 'Custom' && isClimb(String(e.notes || '').split(' · ')[0]) ? cleanGrade(e.grade) : null)).find(Boolean)?.s || (distUnitLabel() === 'km' ? 'font' : 'v');
const gradeHTML = (p, s, g) => `${field('Hardest one you got up', `<select class="input" id="${p}-grade">${opt([['', 'Not said'], ...GRADES[s][1].map((x) => [x, x])], g)}</select>`)}${field('Graded as', `<select class="input" id="${p}-scale" onchange="gradeBy('${p}', this.value)">${opt(Object.entries(GRADES).map(([k, [l]]) => [k, l]), s)}</select>`)}`;
window.gradeBy = (p, s) => { const el = document.getElementById(`${p}-grade`); if (el && Object.hasOwn(GRADES, s)) el.innerHTML = opt([['', 'Not said'], ...GRADES[s][1].map((x) => [x, x])], ''); if (L && p === 'la') L.v.grade = ''; };
const wattsField = (p, v) => field(NUMS.watts[0], `<input class="input la-big" id="${p}-watts" type="number" inputmode="numeric" min="0" placeholder="Not needed" value="${esc(v || '')}">`, ' is-wide');
/** What was typed under More, as the fields of an entry; or { bad, id }. */
export function readMore(p, w) {
  const out = {}, el = (id) => document.getElementById(`${p}-${id}`);
  for (const id of shows(w)) {
    const raw = el(id)?.value.trim(); if (raw === undefined) continue;
    const [name, , lo, hi] = NUMS[id], v = Number(raw), k = id === 'elev' ? feet() : 1;
    if (raw !== '' && !(v * k >= lo && v * k <= hi)) return { bad: id === 'elev' ? 'That is more climb than one activity can have.' : `${name.replace(/, 1 to 10| \(watts\)/, '')} goes from ${lo.toLocaleString()} to ${hi.toLocaleString()}.`, id: `${p}-${id}` };
    out[keyFor(id, w.log)] = raw === '' ? null : Math.round(v * k);
  }
  if (el('pack')) { const n = packIn(el('pack').value); if (Number.isNaN(n)) return { bad: packMost(), id: `${p}-pack` }; out.pack = n || null; }
  if (el('grade')) out.grade = cleanGrade({ s: el('scale').value, g: el('grade').value });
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

window.logActivity = (key = null, day = '') => {
  const did = pastList(state), list = choices(did), at = list.findIndex((t) => t.key === key);
  L = { list, rides: did.filter((x) => x.key === 'ride' && x.log === 'c'), i: Math.max(0, at), all: at >= FEW, v: { hard: 'Moderate', ...(day ? { day } : {}) }, own: new Set(), more: false };
  fill();
  sheet({ id: 'act-log', title: 'Log an activity', body: '<div id="la-root"></div>', foot: '<button class="btn btn-fire btn-lg w100" id="la-save" onclick="logActivitySave()"></button>', onClose: () => { L = null; } });
  draw();
};
// A ride on a trainer starts from the last one on a trainer, not from the road.
const lastOf = (t) => (t.key === 'ride' && t.last && L.own.has('where') ? L.rides.find((x) => x.inside === (L.v.where === 'Indoor')) : t.last);
// The last one like it fills in what has not been typed over.
function fill() {
  if (!L.own.has('where')) L.v.where = cur().last ? (isInside(cur().last.entry) ? 'Indoor' : cur().last.tracked ? 'Outdoor' : cur().last.entry.surface || '') : '';
  const t = cur(), x = lastOf(t), e = x?.entry || {}, wet = isWater(t.key);
  if (t.key === 'swim' && !L.own.has('pool')) { const p = x ? cleanPool(e.pool) : cleanPool({ len: 25, unit: swimUnit() }), known = !x || e.pool !== undefined; L.v.pool = known ? poolKey(p) : `${swimUnit()}25`; L.v.plen = p?.len || ''; L.v.punit = p?.unit || swimUnit(); }
  const d = x?.distM && t.dist ? x.distM / unitOf(t, L.v)[0] : 0, near = wet && !(Number(e.distM) > 0) ? 25 : 1;
  const was = { min: x?.sec ? (wet ? Math.floor(x.sec / 60) : Math.round(x.sec / 60)) : '', dist: !d ? '' : wet ? Math.round(d / near) * near : +d.toFixed(2), ...(wet ? { sec: x?.sec % 60 || '' } : {}), hard: HARD.some(([k]) => k === e.intensity) ? e.intensity : 'Moderate', pack: t.key === 'ruck' ? packShown(lastPack()) : '' };
  for (const [k, v] of Object.entries(was)) if (!L.own.has(k)) L.v[k] = v;
  laps();
}
// Lengths and distance are the same thing said twice: one follows the other.
function laps(from = 'dist') {
  const v = L.v, p = cur().key === 'swim' && poolOf(v); if (!p) { delete v.laps; return; }
  if (from === 'laps') v.dist = Number(v.laps) > 0 ? Math.round(Number(v.laps) * p.len) : ''; else { const n = Number(v.dist) > 0 ? lengthsOf(Number(v.dist) * waterUnit('swim', p.unit), p) : 0; v.laps = n || ''; }
  const el = document.getElementById(from === 'laps' ? 'la-dist' : 'la-laps'); if (el) el.value = from === 'laps' ? v.dist : v.laps;
}
function draw() {
  const t = cur(), v = L.v, today = localDateStr(), n = L.all ? L.list.length : Math.min(L.list.length, Math.max(FEW, L.i + 1));
  const ride = t.key === 'ride' && t.log === 'c', inn = ride && v.where === 'Indoor', w = { log: t.log, kind: t.key, ...(ride ? { main: ['where', ...(inn ? ['watts'] : [])] } : t.key === 'ruck' ? { main: ['pack'] } : {}) }, climb = !t.ask && isClimb(t.label), x = lastOf(t), swim = t.key === 'swim', wet = isWater(t.key), pool = swim && poolOf(v), far = unitOf(t, v)[1];
  const secs = `<input class="input${t.key === 'row' ? ' la-big' : ''}" id="la-sec" type="number" inputmode="numeric" min="0" max="59" placeholder="0" value="${esc(v.sec || '')}">`;
  document.getElementById('la-root').innerHTML = `<div class="la-form" oninput="logTouch(event)" onchange="logTouch(event)">
    <div class="snd-chips" role="group" aria-label="What it was">${L.list.slice(0, n).map((c, i) => `<button class="seg-btn${i === L.i ? ' active' : ''}" aria-pressed="${i === L.i}" onclick="logType(${i})">${esc(c.label)}</button>`).join('')}${n < L.list.length ? '<button class="sec-link la-all" onclick="logTypes()">More kinds</button>' : ''}</div>
    ${swim ? `<h3 class="brief-h">Where</h3><div class="snd-chips la-pool" role="group" aria-label="Where">${POOLS.map(([k, l]) => `<button class="seg-btn${k === v.pool ? ' active' : ''}" aria-pressed="${k === v.pool}" onclick="logPool('${k}')">${l}</button>`).join('')}</div>` : ''}
    ${ride ? `<h3 class="brief-h">Where</h3><div class="snd-chips la-where" role="group" aria-label="Where"><input type="hidden" id="la-where" value="${inn ? 'Indoor' : 'Outdoor'}">${[['Outdoor', 'Outside'], ['Indoor', 'Indoors']].map(([k, l]) => `<button class="seg-btn${inn === (k === 'Indoor') ? ' active' : ''}" aria-pressed="${inn === (k === 'Indoor')}" onclick="logWhere('${k}')">${l}</button>`).join('')}</div>` : ''}
    <div class="pa-form la-main">
    ${t.ask ? field('What it was', `<input class="input" id="la-name" maxlength="40" value="${esc(v.name || '')}" placeholder="Surfing" enterkeyhint="next">`, ' is-wide') : ''}
    ${swim && v.pool === 'own' ? field('Length of the pool', `<input class="input" id="la-plen" type="number" inputmode="decimal" min="5" max="200" placeholder="20" value="${esc(v.plen || '')}">`) + field('In', `<select class="input" id="la-punit">${opt([['m', 'Metres'], ['yd', 'Yards']], v.punit)}</select>`) : ''}
    ${field('Minutes', `<input class="input la-big" id="la-min" type="number" inputmode="decimal" min="1" placeholder="30" value="${esc(v.min)}">`, swim ? ' is-wide' : '')}${t.key === 'row' ? field('Seconds', secs) : ''}
    ${swim && v.pool !== 'open' ? field('Lengths', `<input class="input la-big" id="la-laps" type="number" inputmode="decimal" min="0" placeholder="40" value="${esc(v.laps || '')}">`) : ''}
    ${t.dist ? field(`Distance (${far})`, `<input class="input la-big" id="la-dist" type="number" inputmode="decimal" min="0" step="${wet ? 1 : 0.01}" placeholder="Not needed" value="${esc(v.dist)}">`, t.key === 'row' ? ' is-wide' : '') : ''}${inn ? wattsField('la', v.watts) : ''}${t.key === 'ruck' ? packField('la', v.pack ?? '', ' is-wide') : ''}${climb ? gradeHTML('la', GRADES[v.scale] ? v.scale : gradeScale(), v.grade || '') : ''}</div>
    <p class="dim fs13 la-pace" id="la-pace"></p>${t.key === 'ruck' ? ruckNoteHTML() : ''}
    <h3 class="brief-h">How hard it was</h3>
    <div class="snd-chips la-hard" role="group" aria-label="How hard it was">${HARD.map(([k, l], i) => `<button class="seg-btn${k === v.hard ? ' active' : ''}" aria-pressed="${k === v.hard}" onclick="logHard(${i})">${l}</button>`).join('')}</div>
    <details class="la-more" ${L.more ? 'open' : ''} ontoggle="logMore(this.open)"><summary><span>More</span><small id="la-when"></small></summary><div class="pa-form">
      ${field('Day', `<input class="input" id="la-day" type="date" max="${today}" value="${esc(v.day || today)}">`)}${field('Started', `<input class="input" id="la-at" type="time" value="${esc(v.at || '')}">`)}
      ${swim || FOOT.includes(t.key) ? field('And seconds', secs) : ''}
      ${t.dist ? '' : field(`Distance (${distUnitLabel()})`, `<input class="input" id="la-dist" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(v.dist || '')}">`)}
      ${moreHTML('la', w, { surface: v.where, gear: gearFor(state.gear, t.key === 'ruck' ? 'walk' : t.key)?.id })}</div></details>
    <p class="pa-bad" id="la-bad" role="alert"></p></div>`;
  // What was typed under More stays when the kind is changed.
  for (const k of L.own) { const el = document.getElementById(`la-${k}`); if (el && v[k] !== undefined) el.value = v[k]; }
  document.getElementById('la-save').textContent = `Save ${t.ask ? 'it' : t.own || /^[A-Z]{2}/.test(t.label) ? t.label : t.label.toLowerCase()}`;
  says(x);
}
function says(x = lastOf(cur())) {
  const v = L.v, t = cur(), min = Number(v.min) || 0, sec = min * 60 + (Number(v.sec) || 0), m = (Number(v.dist) || 0) * unitOf(t, v)[0], filled = x && ['min', 'dist'].some((k) => v[k] && !L.own.has(k));
  const pace = FOOT.includes(t.key) && m > 0 && sec > 0 ? rateText(t.key, sec / m) : isWater(t.key) && m > 0 && sec > 0 ? waterRate(t.key, sec / m, { pool: poolOf(v) }) : '';
  document.getElementById('la-pace').textContent = [pace && `That is ${pace}`, filled && `Filled in from last time, ${/^(Today|Yesterday)$/.test(dayWord(x.t)) ? dayWord(x.t).toLowerCase() : dayWord(x.t)}`].filter(Boolean).join('. ');
  document.getElementById('la-when').textContent = `${dayWord(v.day || localDateStr())}${v.at ? `, ${clockWord(v.at)}` : ''}. Heart rate, notes and the rest`;
}
window.logTouch = (ev) => {
  const k = ev.target?.id?.startsWith('la-') ? ev.target.id.slice(3) : ''; if (!k || !L) return;
  L.v[k] = ev.target.value; L.own.add(k);
  if (k === 'laps') { L.own.add('dist'); laps('laps'); } else if (k === 'dist') laps(); else if (k === 'plen' || k === 'punit') { L.own.add('pool'); laps(L.own.has('laps') ? 'laps' : 'dist'); if (ev.type === 'change' && k === 'punit') draw(); } document.getElementById('la-bad').textContent = ''; says();
};
window.logPool = (k) => { if (!L) return; L.v.pool = k; L.own.add('pool'); laps(L.own.has('laps') ? 'laps' : 'dist'); cue('select'); draw(); document.querySelector('.la-pool .active')?.focus({ preventScroll: true }); if (k === 'own' && !L.v.plen) document.getElementById('la-plen')?.focus(); };
window.logWhere = (k) => { if (!L) return; L.v.where = k; L.own.add('where'); fill(); cue('select'); draw(); document.querySelector('.la-where .active')?.focus({ preventScroll: true }); };
window.logType = (i) => { if (!L?.list[i]) return; const was = cur().key; L.i = i;
  // 1,500 m in the pool is not 1,500 miles on the road.
  if (was !== cur().key && (isWater(was) || isWater(cur().key))) for (const k of ['dist', 'laps', 'sec']) { L.own.delete(k); delete L.v[k]; }
  if (was !== cur().key && [was, cur().key].includes('ride')) L.own.delete('where');
  if (!cur().dist) for (const k of ['dist', 'sec']) { L.own.delete(k); delete L.v[k]; } fill(); cue('select'); draw(); document.querySelector('#la-root .seg-btn.active')?.focus({ preventScroll: true }); if (cur().ask) document.getElementById('la-name').focus(); };
window.logTypes = () => { L.all = true; draw(); document.querySelectorAll('#la-root .snd-chips:first-child .seg-btn')[FEW]?.focus({ preventScroll: true }); };
window.logHard = (i) => { L.v.hard = HARD[i][0]; L.own.add('hard'); cue('select'); document.querySelectorAll('.la-hard .seg-btn').forEach((b, k) => { b.classList.toggle('active', k === i); b.setAttribute('aria-pressed', k === i); }); };
window.logMore = (on) => { if (L) L.more = on; };

window.logActivitySave = () => {
  const t = cur(), v = L.v, today = localDateStr(), now = Date.now();
  const bad = (text, id) => { const el = document.getElementById(id); if (el?.closest('details')) el.closest('details').open = true; document.getElementById('la-bad').textContent = text; el?.focus(); cue('error'); };
  const name = t.ask ? cleanText(v.name || '', 40).trim() : t.label, min = Number(v.min), day = v.day || today, extra = Number(v.sec) || 0, pool = t.key === 'swim' ? poolOf(v) : null, distM = (Number(v.dist) || 0) * unitOf(t, v)[0];
  if (!name) return bad('Say what it was.', 'la-name');
  if (!(min >= 0 && min * 60 + extra > 0 && min <= 1440)) return bad('Enter how many minutes it took, up to 24 hours.', 'la-min');
  if (!(distM >= 0 && distM <= 1.6e6)) return bad(distM < 0 ? 'A distance cannot be less than nothing.' : 'That distance is too long for one activity.', 'la-dist');
  if (!(extra >= 0 && extra < 60)) return bad('Seconds go from 0 to 59.', 'la-sec');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today || day < '1990-01-01') return bad('Pick a day up to today.', 'la-day');
  if (t.key === 'swim' && v.pool === 'own' && !pool) return bad('A pool is 5 to 200 long.', 'la-plen');
  const more = readMore('la', { log: t.log, kind: t.key }); if (more.bad) return bad(more.bad, more.id);
  const at = /^\d{2}:\d{2}$/.test(v.at || '') ? new Date(`${day}T${v.at}`).getTime() : null, miles = distM ? Math.round((distM / M_PER_MI) * 1000) / 1000 : null;
  if (at > now) return bad('That time has not come yet.', 'la-at');
  const key = t.log === 'a' ? 'activityLog' : 'cardioLog', had = new Set(state[key]);
  // Fields nobody filled in are left out, as they always were.
  const said = Object.fromEntries(Object.entries(more).filter(([k, x]) => k === 'notes' || k === 'gear' || (x !== null && x !== undefined && (!Array.isArray(x) || x.length))));
  if (pool && !state.settings.swimUnit) state.settings.swimUnit = pool.unit;
  if (t.log === 'a') {
    addActivityEntry({ type: t.type, durationMin: Math.max(1, Math.round(min + extra / 60)), ...(isWater(t.key) ? { ...(extra || min % 1 ? { sec: Math.round(min * 60 + extra) } : {}), ...(distM ? { distM: Math.round(distM * 10) / 10 } : {}), ...(t.key === 'swim' ? { pool } : {}) } : {}), intensity: v.hard, date: day, distance: miles, hr: null, calories: null, ...said, source: 'manual', ...(at ? { start: there(at) } : {}), notes: t.type === 'Custom' ? [name.replace(/ · /g, ' '), more.notes].filter(Boolean).join(' · ') : more.notes });
  } else {
    const sec = Math.round(min * 60 + extra), when = at !== null ? there(at) : day === today ? now : there(new Date(`${day}T12:00`).getTime());
    addCardioEntry({ date: new Date(when).toISOString(), type: t.type, ...(FOOT.includes(t.key) ? { activity: t.key } : {}), distanceMiles: miles, ...(distM ? { distM: Math.round(distM * 10) / 10 } : {}), durationMinutes: sec / 60, durationSeconds: sec, timeSec: sec, avgHR: null, ...said, intensity: v.hard, source: 'manual' });
    state.cardioLog.sort((a, b) => (Date.parse(b?.date) || 0) - (Date.parse(a?.date) || 0)); save();
  }
  const added = state[key].find((e) => !had.has(e));
  window.closeSheet('act-log'); cue('setDone'); window.refreshCurrentPage?.();
  toast(`${name} saved`, { type: 'green', action: { label: 'Undo', fn: () => { state[key] = state[key].filter((e) => e !== added); save(); window.refreshCurrentPage?.(); } } });
};
