// ═══════════════════════════════════════════
//   FITNESS FORGE — Log → Activities
//   Start one or log one, and look back at every one: the minutes this week, a
//   map of everywhere you have been, distance by week, bests, and a list of runs, walks, hikes, rides and sports, each opening on its own
//   map, splits and export. The tracker itself, the map and the numbers are
//   run-tracker.js; routes past the newest twenty come from vault.js.
// ═══════════════════════════════════════════
import { there } from '../engine/zones.js';
import { packSay } from './ruck.js';
import { state, everyMove, save, distUnitLabel, swimUnit, waterSay, waterRate, climbSay, cleanText, localDateStr, _calcActivityCalories } from '../store.js';
import { pastList, byMonth, byWeek, mostDone, bestsOf, areasOf, KINDS, HARD, hardWord, cleanGear, gearDist, isWater, waterUnit, cleanPool, scaleRoute, isClimb, isPedal } from '../engine/past.js';
import { splitsOf } from '../engine/health-import.js';
import { simplify, fitRoutes, bests, ALL_DISTANCES, activityOf, M_PER_MI } from '../engine/run-tracker.js';
import { trainingWeek } from '../engine/gamify.js';
import { initDistanceChart } from './charts.js';
import { unitM as U, opt, field, moreHTML, readMore, hardHTML } from './activity.js';
import { pageHeader, icon, toast, sheet, dayWord, spanWord } from './ui.js';
import { loadRoutes, routeOf, routesReady, dropRoute, putRoutes } from './vault.js';
import { startCardHTML, viewHTML, mapBlock, mountMaps, showEntry, rateText } from './run-tracker.js';
import { fmtTime, parseTime } from '../engine/project500.js';
import { cue } from './feedback.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PAGE = 40;
const MANY = 9;                    // kinds with a chip of their own
let _keys = ['all'], _weeks = null, _best = false, _kind = 'all', _shown = PAGE, _area = 0, _open = null, _next = null, _from = 'list', _y = 0;
const on = () => !!document.getElementById('page-past')?.classList.contains('active');
const dist = (m, dp = 2) => `${(m / (distUnitLabel() === 'km' ? 1000 : M_PER_MI)).toFixed(dp)} ${distUnitLabel()}`;
const farX = (x) => (isWater(x.key) ? waterSay(x.key, x.distM, x.entry) : dist(x.distM));
const whole = (m) => dist(m, m / M_PER_MI >= 100 ? 0 : 1);
const ICON = { run: '🏃', walk: '🚶', ruck: '🎒', hike: '🥾', ride: '🚴', push: '🦽', hand: '🚴', swim: '🏊', row: '🚣', Soccer: '⚽', Basketball: '🏀', Tennis: '🎾', Boxing: '🥊', Dancing: '💃', Yoga: '🧘', HIIT: '⚡', Weightlifting: '🏋️', '~climbing': '🧗', '~bouldering': '🧗', '~pilates': '🧘', '~skiing': '🎿' };
const iconOf = (x) => (Object.hasOwn(ICON, x.key) ? ICON[x.key] : '⚡');

// A route a few pixels wide needs few points, and is asked for on every draw.
const _small = new WeakMap();
const small = (r) => { if (!_small.has(r)) _small.set(r, simplify(r, 12, 60)); return _small.get(r); };
function thumb(x) {
  const r = routeOf(x.entry), P = r && fitRoutes([small(r)], 6, 6, 40, 40)[0];
  return `<span class="pa-pic" aria-hidden="true">${P ? `<svg viewBox="0 0 52 52"><path d="${P.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(' ')}"/></svg>` : iconOf(x)}</span>`;
}
export const activityRowHTML = (x) => rowHTML(x);
// One done in a workout opens that workout, which is where it is changed.
const openOf = (x) => (x.log === 'w' ? `workoutOpen(${x.within.t})` : `pastOpen('${x.log}', ${x.id})`);
const rowHTML = (x) => `<button class="ex-row" onclick="${openOf(x)}">${thumb(x)}<span class="ex-row-main"><span class="ex-row-name">${esc(x.name)}</span><span class="ex-row-sub">${dayWord(x.t)}${x.log === 'a' && hardWord(x.entry.intensity) ? ` · ${hardWord(x.entry.intensity)}` : ''}${x.log === 'w' ? ' · in a workout' : ''}</span></span>
  <span class="ex-row-n">${x.distM ? `<b>${farX(x)}</b><br>` : ''}${x.sec ? (x.exact ? fmtTime(x.sec) : spanWord(x.sec / 60)) : ''}${x.grade ? ` · ${x.grade.g}` : ''}${x.pack ? ` · ${packSay(x.pack)}` : ''}${x.distM && x.sec && isWater(x.key) ? ` · ${waterRate(x.key, x.sec / x.distM, x.entry).replace(/ .*/, '')}` : !x.distM && x.watts ? ` · ${x.watts} W` : x.distM && x.sec && x.kind !== 'other' ? ` · ${rateText(x.kind, x.sec / x.distM)}` : ''}</span></button>`;

export function renderPast() {
  // Opening the page from elsewhere starts at the list, unless one was asked for.
  if (_next) { _open = _next; _next = null; } else if (!on()) _open = null;
  if (!routesReady()) loadRoutes().then(() => { if (on()) redraw(); });
  const all = everyMove(), one = _open && all.find((x) => x.log === _open.log && x.id === _open.id);
  showEntry(one?.log === 'c' ? one.entry : null);
  if (one) return `<div id="past-root">${detailHTML(one)}</div>`;
  _open = null;
  const m = all.reduce((a, x) => a + x.distM, 0);
  return `${pageHeader('Activities', { sub: all.length ? `${all.length.toLocaleString()} ${all.length === 1 ? 'activity' : 'activities'}${m ? `, ${whole(m)}` : ''}` : 'Runs, walks, hikes, rides and sports' })}
<div id="past-root">${startCardHTML()}${weekHTML(all)}${listHTML(all)}${gearHTML()}${all.length ? '<button class="set-link pa-del" onclick="openImportDialog()">Import from other apps</button>' : ''}</div>`;
}
function redraw() {
  const el = document.getElementById('page-past'); if (!el) return;
  el.innerHTML = renderPast(); mount();
}
export const schedulePast = () => setTimeout(mount, 0);
window.pastRedraw = () => { if (!on()) return false; redraw(); return true; };

function listHTML(all) {
  if (!all.length) return `<section class="card empty-next"><p>Everything you do outside lifting is kept here, from a run with its map to a game of soccer. What you have already done can come from Apple Health or Strava.</p><button class="btn btn-secondary" onclick="openImportDialog()">Import from other apps</button></section>`;
  // The things done most have a chip each; the rest share one.
  const did = mostDone(all), top = did.length > MANY ? did.slice(0, MANY - 1) : did; _keys = ['all', ...top.map((g) => g.key), ...(did.length > MANY ? ['rest'] : [])];
  if (!_keys.includes(_kind)) _kind = 'all';
  const list = _kind === 'all' ? all : all.filter((x) => (_kind === 'rest' ? !_keys.includes(x.key) : x.key === _kind)), shown = list.slice(0, _shown);
  const wet = isWater(_kind) ? _kind : '', months = byMonth(list), upto = byMonth(shown);
  return `${did.length > 1 ? `<div class="snd-chips pa-kinds" role="group" aria-label="Show">${_keys.map((k, i) => `<button class="seg-btn${k === _kind ? ' active' : ''}" aria-pressed="${k === _kind}" onclick="pastKind(${i})">${k === 'all' ? 'All' : k === 'rest' ? 'Other' : esc(top[i - 1].what)}</button>`).join('')}</div>` : ''}
${mapHTML(list)}${distHTML(list)}${bestHTML(list)}
${upto.map((g, i) => `<div class="card-head pa-month"><h2>${new Date(g.t).toLocaleDateString([], { month: 'long', year: 'numeric' })}</h2><span>${months[i].items.length} ${months[i].items.length === 1 ? 'activity' : 'activities'}${months[i].distM ? `, ${wet ? waterSay(wet, months[i].distM) : whole(months[i].distM)}` : ''}</span></div><section class="card pa-list">${g.items.map(rowHTML).join('')}</section>`).join('')}
${list.length > _shown ? `<button class="btn btn-secondary w100" onclick="pastMore()">Show more, ${(list.length - _shown).toLocaleString()} left</button>` : ''}`;
}
// Minutes of anything, lifting too: the number Today and Analytics use.
function weekHTML(all) {
  const m = trainingWeek().moveMin; if (!all.length && !m) return '';
  return `<section class="card pa-week"><p><b>${m.toLocaleString()}</b> ${m < 150 ? 'of 150 minutes' : m === 1 ? 'minute' : 'minutes'} this week</p><span class="pa-bar" aria-hidden="true"><i style="width:${Math.min(100, m / 1.5).toFixed(1)}%"></i></span><p class="dim fs13">Lifting counts too. 150 active minutes a week is the usual advice for adults.</p></section>`;
}
function distHTML(list) {
  _weeks = byWeek(list); if (_weeks.reduce((a, w) => a + w.count, 0) < 3) { _weeks = null; return ''; }
  return `<section class="card pa-far"><div class="card-head"><h2>Distance by week</h2></div><div class="chart-wrap"><canvas id="past-weeks" role="img" aria-label="Distance in each of the last ${_weeks.length} weeks"></canvas></div></section>`;
}
function mount() { mountMaps(); if (_weeks && document.getElementById('past-weeks')) initDistanceChart('past-weeks', _weeks, isWater(_kind) ? { toUnit: (m) => m / waterUnit(_kind, swimUnit()), unit: _kind === 'swim' ? swimUnit() : 'm', dec: 0 } : { toUnit: (m) => m / U(), unit: distUnitLabel() }); }
function bestHTML(list) {
  const fast = Object.entries(bests(list.filter((x) => x.log === 'c').map((x) => x.entry))).map(([k, b]) => { const [id, src, act] = k.split(':'), x = list.find((o) => o.log === 'c' && o.id === Number(b.id)); return x && { x, l: `Fastest ${ALL_DISTANCES.find((d) => d.id === id)?.label || id}${act ? `, ${activityOf(act).label.toLowerCase()}` : ''}`, by: { track: 'On a track', treadmill: 'On a treadmill' }[src] || 'By GPS', v: fmtTime(b.sec) }; }).filter(Boolean);
  const top = bestsOf(list).slice(0, 8).flatMap((g) => [g.far && { x: g.far, l: `${g.what}, farthest`, v: farX(g.far) }, g.grade && { x: g.grade, l: `${g.what}, hardest`, v: g.grade.grade.g }, g.fast && { x: g.fast, l: `${g.what}, fastest`, by: farX(g.fast), v: (isPedal(g.key) ? rateText : waterRate)(g.key, g.fast.sec / g.fast.distM, g.fast.entry) }, g.climb && { x: g.climb, l: `${g.what}, most climb`, v: climbSay(g.climb.climbM) }, g.watts && { x: g.watts, l: `${g.what}, most power`, by: `On average over ${spanWord(g.watts.sec / 60)}`, v: `${g.watts.watts} W` }, g.pack && { x: g.pack, l: `${g.what}, heaviest pack`, by: g.pack.distM ? farX(g.pack) : '', v: packSay(g.pack.pack) }, g.long && { x: g.long, l: `${g.what}, longest`, v: g.long.exact ? fmtTime(g.long.sec) : spanWord(g.long.sec / 60) }]).filter(Boolean);
  const rows = [...fast, ...top]; if (!rows.length) return '';
  return `<details class="card list-card hist-m pa-best" ${_best ? 'open' : ''} ontoggle="pastBests(this.open)"><summary><h2>Your bests</h2></summary><div>${rows.map((r) => `<button class="ex-row" onclick="${openOf(r.x)}"><span class="ex-row-main"><span class="ex-row-name">${esc(r.l)}</span><span class="ex-row-sub">${dayWord(r.x.t)}${r.by ? ` · ${r.by}` : ''}</span></span><span class="ex-row-n"><b>${r.v}</b></span></button>`).join('')}</div></details>`;
}
window.pastBests = (on) => { _best = on; };
function mapHTML(list) {
  const L = list.map((x) => ({ x, route: routeOf(x.entry) })).filter((o) => o.route);
  if (!L.length) return '';
  const areas = areasOf(L); if (_area >= areas.length) _area = 0;
  const here = areas[_area].items, many = here.length > 25;
  const chips = areas.length > 1 ? `<div class="snd-chips" role="group" aria-label="Place">${areas.slice(0, 6).map((a, i) => `<button class="seg-btn${i === _area ? ' active' : ''}" aria-pressed="${i === _area}" onclick="pastArea(${i})">${a.items.length} ${a.items.length === 1 ? 'route' : 'routes'}, ${new Date(a.items[0].x.t).toLocaleDateString([], { month: 'short', year: 'numeric' })}</button>`).join('')}</div><p class="dim fs13">You have been out in ${areas.length} places far apart. Pick one to see it.</p>` : '';
  const n = here.length;
  return `<section class="card pa-map"><div class="card-head"><h2>Where you have been</h2><span>${L.length} ${L.length === 1 ? 'route' : 'routes'}</span></div>
  ${chips}${mapBlock(here.map((o) => (many ? small(o.route) : o.route)), `${n} route${n === 1 ? '' : 's'}`, { heat: true, ids: here.map((o) => o.x.id) })}
  <div class="rt-heat-foot"><span class="dim fs13">${state.settings.run?.mapTiles === true ? 'Tap a route to open it' : ''}</span><button class="btn btn-secondary btn-sm" onclick="rtPhoto('heat')">Share a picture</button></div></section>`;
}

function detailHTML(x) {
  return `<button class="p5-link rt-back" onclick="pastBack(true)">${icon('chevron-left')} Activities</button>
${viewHTML(x)}
<div class="pa-acts"><button class="btn btn-secondary" onclick="pastEdit()">Edit</button><button class="set-link pa-del" onclick="pastRemove('${x.log}', ${x.id})">Delete this activity</button></div>`;
}

window.pastOpen = (log, id) => {
  const to = { log: log === 'a' ? 'a' : 'c', id: Number(id) };
  if (on()) { if (!_open) { _y = window.scrollY; _from = 'list'; } _open = to; redraw(); window.scrollTo({ top: 0, behavior: 'instant' }); window.syncLayers?.(); return; }
  _next = to; _from = 'page'; window.navigate?.('past');
};
// Back from one activity: to the list it came from, at the same place. Returns
// whether there was one to leave. pastInside() tells the history it is open.
window.pastInside = () => on() && !!_open && _from !== 'page';
window.pastBack = (link = false) => {
  if (!on() || !_open || (!link && _from === 'page')) return false;
  _open = null; redraw(); window.scrollTo({ top: _from === 'list' ? _y : 0, behavior: 'instant' }); window.syncLayers?.(); return true;
};
window.pastKind = (i) => { _kind = _keys[i] || 'all'; _shown = PAGE; _area = 0; cue('select'); redraw(); };
window.pastArea = (i) => { _area = Number(i) || 0; cue('select'); redraw(); };
window.pastMore = () => { _shown += PAGE * 2; redraw(); };
window.pastRemove = (log, id) => {
  const key = log === 'a' ? 'activityLog' : 'cardioLog', at = state[key].findIndex((e) => e && (Number(e.id) || 0) === id), e = state[key][at];
  if (!e) return;
  const route = e.routeKept ? routeOf(e) : null, again = () => { if (!on() || !window.pastBack(true)) window.refreshCurrentPage?.(); };
  state[key] = state[key].filter((x) => x !== e); save(); if (e.routeKept) dropRoute(id);
  again();
  toast('Activity deleted', { action: { label: 'Undo', fn: () => {
    const l = state[key].slice(); l.splice(at, 0, e); state[key] = l; save();
    if (route) putRoutes([{ id, date: e.date, route }]);
    window.refreshCurrentPage?.();
  } } });
};

// ── PUTTING ONE RIGHT ───────────────────────────────────────────────────────
const inUnit = (x) => { const u = cleanPool(x.entry.pool)?.unit || swimUnit(); return isWater(x.key) ? [waterUnit(x.key, u), x.key === 'swim' ? u : 'm'] : [U(), distUnitLabel()]; };
const asked = (x) => (!x.distM ? '' : isWater(x.key) ? waterSay(x.key, x.distM, x.entry).replace(/\D/g, '') : (x.distM / U()).toFixed(2));
// A thing of one's own keeps its name before the notes.
export const bareNotes = (e) => (e.type === 'Custom' ? String(e.notes || '').split(' · ').slice(1).join(' · ') : e.notes || '');
window.pastEdit = () => {
  const x = pastList(state).find((o) => o.log === _open?.log && o.id === _open?.id); if (!x) return;
  const e = x.entry, d = new Date(x.t), foot = x.log === 'c' && x.kind !== 'other', pad = (n) => String(n).padStart(2, '0');
  sheet({ id: 'pa-edit', title: 'Edit activity', body: `<div class="pa-form" oninput="document.getElementById('pe-bad').textContent = ''">
    ${field('Name', `<input class="input" id="pe-title" maxlength="40" value="${esc(e.title || '')}" placeholder="${esc(x.name)}">`)}
    ${foot ? field('This was a', `<select class="input" id="pe-kind">${opt([...KINDS.slice(0, 4), ['ruck', 'Ruck']], x.key === 'ruck' ? 'ruck' : x.kind)}</select>`) : ''}
    ${field('Day', `<input class="input" id="pe-day" type="date" max="${localDateStr()}" value="${localDateStr(d)}">`)}${field('Started', `<input class="input" id="pe-at" type="time" value="${x.timed ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : ''}">`)}
    ${field(`Distance (${inUnit(x)[1]})`, `<input class="input" id="pe-dist" type="number" inputmode="decimal" min="0" step="${isWater(x.key) ? 1 : 0.01}" value="${asked(x)}">`)}
    ${field(x.exact ? 'Time (h:mm:ss)' : 'Time (minutes, or h:mm:ss)', `<input class="input" id="pe-time" ${x.exact ? 'inputmode="numeric" data-mss' : 'inputmode="text"'} value="${x.sec ? (x.exact ? fmtTime(x.sec) : Math.round(x.sec / 60)) : ''}">`)}
    ${field('How hard it was', hardHTML('pe', HARD.some(([k]) => k === e.intensity) ? e.intensity : x.log === 'a' ? 'Moderate' : '', x.log === 'c'))}
    ${moreHTML('pe', { ...x, climb: isClimb(x.what) }, { ...e, notes: bareNotes(e) })}</div><p class="pa-bad" id="pe-bad" role="alert"></p>`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="pastEditSave()">Save</button>' });
};
window.pastEditSave = async () => {
  const x = pastList(state).find((o) => o.log === _open?.log && o.id === _open?.id); if (!x) return;
  const val = (id) => document.getElementById(id)?.value ?? null, bad = (t, id) => { document.getElementById('pe-bad').textContent = t; document.getElementById(id)?.focus(); };
  const day = val('pe-day'), raw = String(val('pe-time') || '').trim(), distM = Math.round((Number(val('pe-dist')) || 0) * inUnit(x)[0] * 10) / 10, wet = isWater(x.key);
  const sec = /^\d+([.]\d+)?$/.test(raw) ? Number(raw) * 60 : parseTime(raw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > localDateStr() || day < '1990-01-01') return bad('Pick a day up to today.', 'pe-day');
  if (!(sec > 0 && sec <= 86400)) return bad('Enter the time it took, up to 24 hours. For example 32:10.', 'pe-time');
  if (!(distM >= 0 && distM <= 1.6e6)) return bad('That distance is too long for one activity.', 'pe-dist');
  const e = { ...x.entry }, was = x.entry, title = cleanText(val('pe-title'), 40);
  if (title) e.title = title; else delete e.title;
  const more = readMore('pe', { ...x, climb: isClimb(x.what) }); if (more.bad) return bad(more.bad, more.id);
  if (e.type === 'Custom') more.notes = [String(was.notes || '').split(' · ')[0], more.notes].filter(Boolean).join(' · ');   // its name stays
  // Only what was changed is written, so an old entry gains no empty fields.
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null) || (Array.isArray(a) && !a.length && !b?.length), put = (k, v) => { if (!same(v, was[k])) e[k] = v; };
  for (const [k, v] of Object.entries(more)) if (k !== 'elevGainFt' || Math.abs((v || 0) - (Number(was[k]) || 0)) > 3) put(k, v);
  if (val('pe-hard') !== (was.intensity || '')) { if (val('pe-hard')) e.intensity = val('pe-hard'); else delete e.intensity; }
  const setD = wet ? String(val('pe-dist') || '') !== String(asked(x)) : Math.abs(distM - x.distM) > U() * 0.006, setT = Math.abs(sec - x.sec) >= (x.exact || wet ? 1 : 30);
  let shelf = null;
  if (x.log === 'a') {
    const at = /^\d{2}:\d{2}$/.test(val('pe-at') || '') ? new Date(`${day}T${val('pe-at')}`).getTime() : null;
    if (at > Date.now()) return bad('That time has not come yet.', 'pe-at');
    if (at !== null && (!x.timed || Math.abs(at - x.t) >= 6e4)) e.start = there(at); else if (at === null) delete e.start;
    e.date = day;
    if (setT) { e.durationMin = Math.max(1, Math.round(sec / 60)); if (wet && sec % 60) e.sec = Math.round(sec); else delete e.sec; }
    if (setD) { e.distance = distM ? Math.round(distM / 16.09344) / 100 : null; if (wet && distM) e.distM = distM; else delete e.distM; }
    // Calories the app worked out follow the time; ones typed in or measured stay.
    if (!was.from && (setT || e.intensity !== was.intensity) && more.calories === (was.calories ?? null) && Math.abs((was.calories || 0) - _calcActivityCalories(was)) < 2) e.calories = _calcActivityCalories(e);
    else if (more.calories === null) e.calories = _calcActivityCalories(e);
  } else {
    const at = new Date(`${day}T${/^\d{2}:\d{2}$/.test(val('pe-at')) ? val('pe-at') : '12:00'}`), kind = val('pe-kind');
    if (localDateStr(new Date(x.t)) !== day || Math.abs(at - x.t) >= 6e4) e.date = new Date(Math.min(there(+at), Date.now())).toISOString();
    if (kind && kind !== (x.key === 'ruck' ? 'ruck' : x.kind)) { e.type = kind === 'ride' ? 'bike' : kind === 'ruck' ? 'walk' : kind; e.activity = kind; if (kind !== 'ruck' && kind !== 'hike') delete e.pack; }
    if (setD || setT) {
      const route = routeOf(was);
      if (setD) { e.distM = distM; e.distanceMiles = distM ? Math.round((distM / M_PER_MI) * 1000) / 1000 : null; }
      if (setT) { if (e.timeSec) e.timeSec = sec; e.durationMinutes = Math.round(sec / 6) / 10; e.durationSeconds = Math.round(sec); }
      const r = route && x.distM && distM ? scaleRoute(route, distM / x.distM, sec / x.sec) : null;
      if (r) { shelf = r; if (e.route) e.route = r; e.splits = splitsOf(r, Number(e.splitM) || U()); e.splitM = Number(e.splitM) || U(); } else if (x.tracked) delete e.splits;
      delete e.reps; delete e.goalSec; if (e.goal?.kind === 'distance' && setD && distM < e.goal.m - 0.5) e.goalDone = false;       // a corrected mile that fell short is no mile
      else if (e.goal?.kind === 'distance') e.goalDone = false;
    }
  }
  const key = x.log === 'a' ? 'activityLog' : 'cardioLog', before = state[key];
  state[key] = before.map((o) => (o === was ? e : o)).sort((a, b) => (x.log === 'a' ? String(b?.date || '').localeCompare(String(a?.date || '')) : (Date.parse(b?.date) || 0) - (Date.parse(a?.date) || 0)));
  if (!save()) { state[key] = before; return bad('Not saved: storage is full.', 'pe-title'); }
  const old = was.routeKept ? routeOf(was) : null;
  if (was.routeKept && old) await putRoutes([{ id: e.id, date: e.date, route: shelf || old }]);       // it is found by its day
  window.closeSheet('pa-edit'); redraw();
  toast('Saved', { type: 'green', action: { label: 'Undo', fn: async () => { state[key] = before; save(); if (old) await putRoutes([{ id: was.id, date: was.date, route: old }]); window.refreshCurrentPage?.(); } } });
};

// ── SHOES AND BIKES ─────────────────────────────────────────────────────────
let _g = null;
function gearHTML() {
  const list = state.gear || [], far = gearDist(list, state.cardioLog), any = (state.cardioLog || []).some((e) => Number(e?.distM) > 0 || Number(e?.distanceMiles) > 0);
  if (!list.length && !any) return '';
  const row = (g) => {
    const m = far[g.id], k = g.limitM ? m / g.limitM : 0, use = g.use.map((x) => KINDS.find(([id]) => id === x)[1].toLowerCase() + 's').join(', ').replace('hikes', 'hikes');
    return `<button class="ex-row" onclick="gearOpen('${g.id}')"><span class="ex-row-main"><span class="ex-row-name">${esc(g.name)}</span><span class="ex-row-sub">${g.done ? 'No longer used' : k >= 1 ? 'Past the distance you set. Time to look at a new pair' : use ? `For ${use}` : 'Not in use for anything'}</span>${g.limitM && !g.done ? `<span class="pa-wear${k >= 0.9 ? ' is-worn' : ''}"><i style="width:${Math.min(100, k * 100).toFixed(1)}%"></i></span>` : ''}</span><span class="ex-row-n"><b>${whole(m)}</b>${g.limitM && !g.done ? `<br>of ${whole(g.limitM)}` : ''}</span></button>`;
  };
  return `<div class="card-head pa-month"><h2>Shoes and bikes</h2><button class="sec-link" onclick="gearOpen()">Add</button></div>
  <section class="card pa-list">${list.length ? [...list].sort((a, b) => !!a.done - !!b.done).map(row).join('') : '<p class="dim fs14" style="padding:10px 0;margin:0">Add the shoes you run in and each run counts toward their distance, so you know when they are worn.</p>'}</section>`;
}
window.gearOpen = (id = null) => {
  const g = (state.gear || []).find((x) => x.id === id); _g = g ? { ...g } : { kind: 'shoes', use: (state.gear || []).some((x) => x.use.includes('run')) ? [] : ['run'] };
  const km = distUnitLabel() === 'km', lim = g ? (g.limitM ? Math.round(g.limitM / U()) : '') : km ? 650 : 400;
  sheet({ id: 'gear', title: g ? g.name : 'Add shoes or a bike', body: `<div class="pa-form" oninput="document.getElementById('ge-bad').textContent = ''">
    ${field('Name', `<input class="input" id="ge-name" maxlength="40" value="${esc(g?.name || '')}" placeholder="Blue trainers">`)}
    ${field('What it is', `<select class="input" id="ge-kind" onchange="document.getElementById('ge-lim').value = this.value === 'bike' ? '' : '${lim || (km ? 650 : 400)}'">${opt([['shoes', 'Shoes'], ['bike', 'Bike']], _g.kind)}</select>`)}
    ${field(`Already done (${distUnitLabel()})`, `<input class="input" id="ge-start" type="number" inputmode="decimal" min="0" value="${g?.startM ? Math.round(g.startM / U()) : ''}" placeholder="0">`)}
    ${field(`Tell me at (${distUnitLabel()})`, `<input class="input" id="ge-lim" type="number" inputmode="decimal" min="0" value="${lim}" placeholder="Never">`)}</div>
    <h3 class="brief-h">Count it for every new</h3><div class="snd-chips" role="group" aria-label="Count it for every new">${KINDS.slice(0, 4).map(([k, l]) => `<button class="seg-btn${_g.use.includes(k) ? ' active' : ''}" aria-pressed="${_g.use.includes(k)}" onclick="gearUse('${k}', this)">${l}</button>`).join('')}</div>
    <p class="dim fs13" style="margin-top:12px">To change one activity, open it and choose Edit. Shoes are usually said to last 300 to 500 miles (500 to 800 km); how they feel matters more.</p>
    ${g ? `<div class="pa-acts"><button class="btn btn-secondary" onclick="gearSave(true)">${g.done ? 'Use again' : 'Stop using'}</button><button class="set-link" onclick="gearDrop()">Delete</button></div>` : ''}<p class="pa-bad" id="ge-bad" role="alert"></p>`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="gearSave()">Save</button>' });
};
window.gearUse = (k, b) => { _g.use = _g.use.includes(k) ? _g.use.filter((x) => x !== k) : [..._g.use, k]; b.classList.toggle('active', _g.use.includes(k)); b.setAttribute('aria-pressed', _g.use.includes(k)); cue('select'); };
window.gearSave = (flip = false) => {
  const v = (id) => document.getElementById(id).value, name = cleanText(v('ge-name'), 40);
  if (!name) { document.getElementById('ge-bad').textContent = 'Give it a name.'; document.getElementById('ge-name').focus(); return; }
  const g = { ..._g, id: _g.id || `g_${Date.now().toString(36)}`, name, kind: v('ge-kind'), startM: Number(v('ge-start')) * U(), limitM: Number(v('ge-lim')) * U() };
  if (flip) { if (g.done) delete g.done; else g.done = true; }
  // First in the list wins what it is used for, so the one just saved takes it over.
  const l = state.gear || [], i = l.findIndex((x) => x.id === g.id), rest = l.map((x) => (x.id === g.id ? g : { ...x, use: g.done ? x.use : x.use.filter((k) => !g.use.includes(k)) }));
  state.gear = cleanGear(i < 0 ? [...rest, g] : rest); save(); window.closeSheet('gear'); cue('select'); redraw();
};
window.gearDrop = () => {
  const before = state.gear, name = _g.name; state.gear = before.filter((x) => x.id !== _g.id); save(); window.closeSheet('gear'); redraw();
  toast(`${name} deleted`, { action: { label: 'Undo', fn: () => { state.gear = before; save(); window.refreshCurrentPage?.(); } } });
};
