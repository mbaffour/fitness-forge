// ═══════════════════════════════════════════
//   FITNESS FORGE — Log → Past activities
//   Start one, and look back at every one: a map of everywhere you have been,
//   and a list of runs, walks, hikes, rides and sports, each opening on its own
//   map, splits and export. The tracker itself, the map and the numbers are
//   run-tracker.js; routes past the newest twenty come from vault.js.
// ═══════════════════════════════════════════
import { state, save, distUnitLabel } from '../store.js';
import { pastList, byMonth, areasOf, KINDS } from '../engine/past.js';
import { simplify, fitRoutes, M_PER_MI } from '../engine/run-tracker.js';
import { pageHeader, icon, toast } from './ui.js';
import { loadRoutes, routeOf, routesReady, dropRoute, putRoutes } from './vault.js';
import { startCardHTML, viewHTML, mapBlock, mountMaps, showEntry, rateText } from './run-tracker.js';
import { fmtTime } from '../engine/project500.js';
import { cue } from './feedback.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PAGE = 40;
let _kind = 'all', _shown = PAGE, _area = 0, _open = null, _next = null, _from = 'list', _y = 0;
const on = () => !!document.getElementById('page-past')?.classList.contains('active');
const dist = (m, dp = 2) => `${(m / (distUnitLabel() === 'km' ? 1000 : M_PER_MI)).toFixed(dp)} ${distUnitLabel()}`;
const whole = (m) => dist(m, m / M_PER_MI >= 100 ? 0 : 1);
const day = (t, o) => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }), ...o });
const ICON = { run: '🏃', walk: '🚶', hike: '🥾', ride: '🚴', Swim: '🏊', Row: '🚣', Soccer: '⚽', Basketball: '🏀', Tennis: '🎾', Boxing: '🥊', Dancing: '💃', Yoga: '🧘', HIIT: '⚡', Weightlifting: '🏋️' };
const iconOf = (x) => ICON[x.kind] || (Object.hasOwn(ICON, x.name) ? ICON[x.name] : '⚡');

// A route a few pixels wide needs few points, and is asked for on every draw.
const _small = new WeakMap();
const small = (r) => { if (!_small.has(r)) _small.set(r, simplify(r, 12, 60)); return _small.get(r); };
function thumb(x) {
  const r = routeOf(x.entry), P = r && fitRoutes([small(r)], 6, 6, 40, 40)[0];
  return `<span class="pa-pic" aria-hidden="true">${P ? `<svg viewBox="0 0 52 52"><path d="${P.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(' ')}"/></svg>` : iconOf(x)}</span>`;
}
const rowHTML = (x) => `<button class="ex-row" onclick="pastOpen('${x.log}', ${x.id})">${thumb(x)}<span class="ex-row-main"><span class="ex-row-name">${esc(x.name)}</span><span class="ex-row-sub">${day(x.t)}</span></span>
  <span class="ex-row-n">${x.distM ? `<b>${dist(x.distM)}</b><br>` : ''}${x.sec ? (x.tracked ? fmtTime(x.sec) : `${Math.round(x.sec / 60)} min`) : ''}${x.distM && x.sec && x.kind !== 'other' ? ` · ${rateText(x.kind, x.sec / x.distM)}` : ''}</span></button>`;

export function renderPast() {
  // Opening the page from elsewhere starts at the list, unless one was asked for.
  if (_next) { _open = _next; _next = null; } else if (!on()) _open = null;
  if (!routesReady()) loadRoutes().then(() => { if (on()) redraw(); });
  const all = pastList(state), one = _open && all.find((x) => x.log === _open.log && x.id === _open.id);
  showEntry(one?.log === 'c' ? one.entry : null);
  if (one) return `<div id="past-root">${detailHTML(one)}</div>`;
  _open = null;
  const m = all.reduce((a, x) => a + x.distM, 0);
  return `${pageHeader('Past activities', { sub: all.length ? `${all.length.toLocaleString()} ${all.length === 1 ? 'activity' : 'activities'}${m ? `, ${whole(m)}` : ''}` : 'Runs, walks, hikes, rides and sports' })}
<div id="past-root">${startCardHTML()}${listHTML(all)}</div>`;
}
function redraw() {
  const el = document.getElementById('page-past'); if (!el) return;
  el.innerHTML = renderPast(); mountMaps();
}
export const schedulePast = () => setTimeout(() => { mountMaps(); }, 0);
window.pastRedraw = () => { if (!on()) return false; redraw(); return true; };

function listHTML(all) {
  if (!all.length) return `<section class="card empty-next"><p>Nothing here yet. Record one above and it is kept here with its map, or bring in what you have already done from Apple Health or Strava.</p><button class="btn btn-secondary" onclick="openImportDialog()">Import from other apps</button></section>`;
  const kinds = KINDS.filter(([k]) => all.some((x) => x.kind === k));
  if (_kind !== 'all' && !kinds.some(([k]) => k === _kind)) _kind = 'all';
  const list = _kind === 'all' ? all : all.filter((x) => x.kind === _kind), shown = list.slice(0, _shown);
  const months = byMonth(list), upto = byMonth(shown);
  return `${kinds.length > 1 ? `<div class="snd-chips pa-kinds" role="group" aria-label="Show">${[['all', 'All'], ...kinds].map(([k, l]) => `<button class="seg-btn${k === _kind ? ' active' : ''}" aria-pressed="${k === _kind}" onclick="pastKind('${k}')">${l}</button>`).join('')}</div>` : ''}
${mapHTML(list)}
${upto.map((g, i) => `<div class="card-head pa-month"><h2>${new Date(g.t).toLocaleDateString([], { month: 'long', year: 'numeric' })}</h2><span>${months[i].items.length}${months[i].distM ? `, ${whole(months[i].distM)}` : ''}</span></div><section class="card pa-list">${g.items.map(rowHTML).join('')}</section>`).join('')}
${list.length > _shown ? `<button class="btn btn-secondary w100" onclick="pastMore()">Show more, ${(list.length - _shown).toLocaleString()} left</button>` : ''}`;
}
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
  return `<button class="p5-link rt-back" onclick="pastBack(true)">${icon('chevron-left')} Past activities</button>
${viewHTML(x)}
<button class="set-link pa-del" onclick="pastRemove('${x.log}', ${x.id})">Delete this activity</button>`;
}

window.pastOpen = (log, id) => {
  const to = { log: log === 'a' ? 'a' : 'c', id: Number(id) };
  if (on()) { if (!_open) { _y = window.scrollY; _from = 'list'; } _open = to; redraw(); window.scrollTo({ top: 0, behavior: 'instant' }); return; }
  _next = to; _from = 'page'; window.navigate?.('past');
};
// Back from one activity: to the list it came from, at the same place. Returns
// whether there was one to leave, so the app's own back button can use it.
window.pastBack = (link = false) => {
  if (!on() || !_open || (!link && _from === 'page')) return false;
  _open = null; redraw(); window.scrollTo({ top: _from === 'list' ? _y : 0, behavior: 'instant' }); return true;
};
window.pastKind = (k) => { _kind = k; _shown = PAGE; _area = 0; cue('select'); redraw(); };
window.pastArea = (i) => { _area = Number(i) || 0; cue('select'); redraw(); };
window.pastMore = () => { _shown += PAGE * 2; redraw(); };
window.pastRemove = (log, id) => {
  const key = log === 'a' ? 'activityLog' : 'cardioLog', at = state[key].findIndex((e) => e?.id === id), e = state[key][at];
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
