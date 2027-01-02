// ═══════════════════════════════════════════
//   FITNESS FORGE — Import from other apps
//   One dialog for all of them: Strong, Hevy, FitNotes and Fitbod (read in
//   engine/csv-workouts.js), Apple Health, Strava, GPX and TCX (in
//   engine/health-import.js). What is in the file is shown before it is added.
// ═══════════════════════════════════════════

import { state, save, cleanText, addImported, addLifts, savePlan, localDateStr, distUnitLabel, formatWeight } from '../store.js';
import { EXERCISES, helpedMove } from '../data/exercises.js';
import * as H from '../engine/health-import.js';
import * as C from '../engine/csv-workouts.js';
import { toast, leave, sheet, icon } from './ui.js';
import { openPicker } from './picker.js';
import { exFacts } from './session-view.js';
import { cue } from './feedback.js';
import { putRoutes, dropRoute } from './vault.js';

// ── UI ──
// One Import for everything: the file says what it is.
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : w.endsWith('sh') ? 'es' : 's'}`;
let _sets = null, _found = null, _run = 0, _undo = null, _busy = false, _prevFocus = null;

window.closeImportDialog = () => {
  _run++; _found = _sets = _undo = null; window.closeSheet?.('imp-pick');      // a scan in progress stops at its next chunk
  document.getElementById('imp-body')?.removeAttribute('id');   // still fading out if it is opened again at once
  leave(document.getElementById('import-modal')); document.body.style.overflow = '';
  if (_prevFocus?.isConnected) _prevFocus.focus({ preventScroll: true });
};

const HOW = [
  ['Strong, Hevy, FitNotes or Fitbod', 'Look for <b>Export</b> in that app’s settings. It makes a CSV file: save it, then choose it here. Brings every workout with its sets, warm-ups and notes, your records, and the weights to carry on from.'],
  ['Apple Health', 'On your iPhone, open <b>Health</b>, tap your picture, then <b>Export All Health Data</b>. Save the file, then choose it here. Brings workouts, weight, body fat, sleep and resting heart rate.'],
  ['Strava', 'On strava.com: <b>Settings</b>, <b>My Account</b>, <b>Download or Delete Your Account</b>, then <b>Request Your Archive</b>. Choose the zip that is emailed to you. Stop there; you do not need to delete anything. For one activity, use <b>Export GPX</b> from its menu.'],
  ['Garmin and others', 'Export one activity as <b>FIT</b> (Garmin calls it the original), <b>TCX</b> or <b>GPX</b>. Coros, Wahoo, Suunto, Polar, Komoot and most others can do the same. Brings the map and the heart rate, also for an activity you recorded here.'],
];
window.openImportDialog = () => {
  window.closeImportDialog();
  _prevFocus = document.activeElement;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'import-modal';
  overlay.innerHTML = `
<div class="modal imp" role="dialog" aria-modal="true" aria-labelledby="imp-t" onclick="event.stopPropagation()">
  <div class="modal-head">
    <div class="modal-title" id="imp-t">Import your history</div>
    <button class="modal-close" onclick="closeImportDialog()" aria-label="Close">✕</button>
  </div>
  <div class="modal-body" id="imp-body"></div>
</div>`;
  overlay.addEventListener('click', () => { if (!_busy) window.closeImportDialog(); });
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') window.closeImportDialog();
    if (e.key !== 'Tab') return;
    const f = [...overlay.querySelectorAll('button, input:not([hidden]), select, summary')].filter((x) => x.offsetParent && !x.disabled);
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey ? document.activeElement === a : document.activeElement === z) { e.preventDefault(); (e.shiftKey ? z : a)?.focus(); }
  });
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
  _pickView();
  overlay.querySelector('.modal-close').focus({ preventScroll: true });
};
const _body = (html) => { const b = document.getElementById('imp-body'); if (b) { b.innerHTML = html; for (const x of [b, b.parentElement]) x.scrollTop = 0; } };

function _pickView(error = '') {
  _busy = false;
  _body(`
  ${error ? `<div class="imp-err" role="alert">${error}</div>` : ''}
  <button class="btn btn-fire btn-lg w100" onclick="document.getElementById('imp-file').click()">Choose a file</button>
  <input type="file" id="imp-file" hidden aria-label="File to import" onchange="importFile(this.files[0])">
  <p class="imp-note">The file is read on this device and is not sent anywhere. You see what is in it before anything is added.</p>
  <div class="imp-how">${HOW.map(([t, d]) => `<details><summary>${t}</summary><p>${d}</p></details>`).join('')}</div>`);
}

const ERR = {
  'not-a-zip': 'That zip could not be opened. It may not have finished downloading.',
  'zip-unsupported': 'That zip is protected or packed in a way this app cannot read. Unzip it first, then choose the file inside.',
  'not-health': 'No Apple Health data was found in that file.',
  'nothing-inside': 'That zip has no Apple Health or Strava data in it.',
  'not-a-track': 'That file is not a GPX or TCX activity.',
  'not-fit': 'That FIT file could not be read. Try TCX or GPX instead.',
  'fit-cut': 'That FIT file is not whole. Save it again, or try TCX or GPX instead.',
  'fit-odd': 'What is in that FIT file does not add up, so nothing was read from it. Try TCX or GPX instead.',
  'fit-other': 'That FIT file is not an activity. Watches use the same kind of file for settings and daily steps too.',
  'no-times': 'That activity has no start time or duration, so it cannot be logged. A planned route looks like this.',
  'strava-columns': 'The activity list in that Strava file could not be read. Strava writes it in your account language; set Strava to English and request the archive again.',
  'too-big': 'A file in there is too big to read safely.',
  csv: 'That CSV was not recognized. It should come from Strong, Hevy, FitNotes, Fitbod or Strava.',
  old: 'This browser is too old to open zip files. Unzip it in the Files app first, then choose <b>export.xml</b>.',
  other: 'That file was not recognized. Choose an Apple Health or Strava zip, a FIT, TCX or GPX activity, or a CSV.',
};

window.importFile = async (file) => {
  if (!file) return;
  const run = ++_run, gone = () => run !== _run;
  const name = file.name.toLowerCase();
  _busy = true;
  _body(`<div class="imp-prog"><div class="imp-prog-t" id="imp-pt">Reading ${esc(file.name)}</div><div class="imp-bar" role="progressbar" aria-label="Reading the file" aria-valuemin="0" aria-valuemax="100"><i id="imp-pb"></i></div>
    <p class="imp-note">A long health history can take a minute or two. Keep the app open.</p><button class="btn btn-secondary" onclick="importCancel()">Cancel</button></div>`);
  let shown = -1;
  const progress = (total) => (n) => {
    const pct = Math.min(99, Math.round((n / total) * 100));
    if (pct === shown || gone()) return;
    shown = pct;
    const b = document.getElementById('imp-pb'); if (b) { b.style.width = `${pct}%`; b.parentElement.setAttribute('aria-valuenow', pct); }
  };
  try {
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    const zip = head[0] === 0x50 && head[1] === 0x4b, gz = head[0] === 0x1f && head[1] === 0x8b;
    if ((zip || gz) && !_canInflate()) throw new Error('old');
    let r;
    if (zip) r = await _readZip(file, progress, gone);
    else if (/\.fit(\.gz)?$/.test(name) || H.isFit(new Uint8Array(await file.slice(0, 14).arrayBuffer()))) r = _fit(await H.bytesOf(gz ? H.gunzip(file, progress(file.size)) : file.stream()));
    else {
      const start = await H.textOf(file.slice(0, 4096).stream()).catch(() => '');
      if (!gz && /<HealthData|<!DOCTYPE HealthData/.test(start)) r = await _apple(H.scanApple(_counted(file, progress(file.size)), gone));
      else {
        if (file.size > 60e6) throw new Error('too-big');
        const text = await H.textOf(gz ? H.gunzip(file, progress(file.size)) : file.stream());
        if (/^\s*(?:\ufeff)?\s*</.test(text)) r = _track(text);
        else r = await _csv(text);
      }
    }
    if (gone()) return;
    _busy = false;
    if (r.csv) return _csvView(r.csv);
    _found = r; _foundView();
  } catch (e) {
    if (gone() || e?.message === 'cancelled') return;
    if (!ERR[e?.message]) console.error('[forge] import failed:', e);
    _pickView(ERR[e?.message] || ERR.other);
  }
};
window.importCancel = () => { _run++; _pickView(); };
const _canInflate = () => { try { return !!new DecompressionStream('deflate-raw'); } catch { return false; } };
const _counted = (file, on) => { let n = 0; return file.stream().pipeThrough(new TransformStream({ transform(c, k) { n += c.byteLength; on(n); k.enqueue(c); } })); };

async function _readZip(file, progress, gone) {
  const z = await H.openZip(file);
  const find = (re) => z.entries.find((e) => re.test(e.name));
  const strava = find(/(^|\/)activities\.csv$/i);
  if (strava) {
    const rows = C.parseCSV(await H.textOf(await z.stream(strava, progress(strava.csize))));
    const open = async (name) => { const e = z.entries.find((x) => x.name === name || x.name.endsWith(`/${name}`)); if (!e) return null; const s = await z.stream(e); return /\.gz$/i.test(name) ? s.pipeThrough(new DecompressionStream('gzip')) : s; }, text = async (n) => { const s = await open(n); return s && H.textOf(s); };
    const track = async (w) => (isFitName(w.file) ? H.parseFit(await H.bytesOf(await open(w.file)))[0] : H.parseTrack(await text(w.file)));
    const workouts = await H.parseStrava(rows, async (n) => { if (isFitName(n)) { const s = await open(n); return s ? H.parseFit(await H.bytesOf(s))[0].workout.start : null; } const x = await text(n); const m = x && /<(?:\w+:)?(?:trkpt|Trackpoint)\b[\s\S]*?<(?:\w+:)?[tT]ime>([^<]+)</.exec(x); return m ? Date.parse(m[1]) : null; });
    return { from: 'Strava', workouts, body: [], sleep: [], rhr: [], track };
  }
  // The main file is named in the phone's language. It is the biggest XML that
  // is not the clinical copy beside it.
  const xml = z.entries.filter((e) => /\.xml$/i.test(e.name) && !/cda\.xml$/i.test(e.name)).sort((a, b) => b.size - a.size)[0];
  if (xml) {
    const text = async (p) => { const n = String(p).split('/').pop(); const e = z.entries.find((x) => x.name.endsWith(`/${n}`)); return e ? H.textOf(await z.stream(e)) : null; };
    return { ...(await _apple(H.scanApple(await z.stream(xml, progress(xml.csize)), gone))), track: async (w) => H.parseTrack(await text(w.file)) };
  }
  const one = z.entries.filter((e) => /\.(gpx|tcx|fit)$/i.test(e.name));
  // Garmin packs the original of one activity in a zip.
  if (one.length === 1 && isFitName(one[0].name)) return _fit(await H.bytesOf(await z.stream(one[0])));
  if (one.length === 1) return _track(await H.textOf(await z.stream(one[0])));
  throw new Error('nothing-inside');
}
const _apple = async (scan) => ({ from: 'Apple Health', ...(await scan) });
const isFitName = (n) => /\.fit(\.gz)?$/i.test(n || ''), hasFile = (w) => /\.(gpx|tcx|fit)(\.gz)?$/i.test(w.file || '');
const _one = (t) => ({ from: 'File', workouts: [t.workout], one: t, body: [], sleep: [], rhr: [], track: async () => t });
const _track = (text) => _one(H.parseTrack(text));
// Most hold one activity; a triathlon holds three.
function _fit(u8) {
  const l = H.parseFit(u8); if (l.length === 1) return _one(l[0]);
  l.forEach((t, i) => { t.workout.file = `${i}.fit`; });
  return { from: 'File', workouts: l.map((t) => t.workout), body: [], sleep: [], rhr: [], track: async (w) => l[parseInt(w.file, 10)] };
}
async function _csv(text) {
  const rows = C.parseCSV(text), head = (rows[0] || []).map((h) => h.trim().toLowerCase());
  if (head.includes('activity id') || head.includes('activity type')) return { from: 'Strava', workouts: await H.parseStrava(rows), body: [], sleep: [], rhr: [] };
  const p = C.readWorkouts(text, { us: distUnitLabel() !== 'km' });
  if (p.format === 'unknown' || !(p.sessions.length || p.runs.length)) throw new Error(rows.length > 1 && head.length > 2 ? 'csv' : 'other');
  return { csv: p };
}

// ── What was found, and what to add ──
const _span = (ms) => { if (!ms.length) return ''; const f = (t) => new Date(t).toLocaleDateString([], { month: 'short', year: 'numeric' }); const a = f(Math.min(...ms)), b = f(Math.max(...ms)); return a === b ? a : `${a} to ${b}`; };
const range = (l, k) => { let a = Infinity, b = -Infinity; for (const x of l) { if (x[k] < a) a = x[k]; if (x[k] > b) b = x[k]; } return l.length ? _span([a, b]) : ''; };
const lacks = (w) => (w.needs.map && _found.one?.route.length > 1 ? (w.needs.heart ? 'map and heart rate' : 'map') : 'heart rate');
const ONES = { swim: 'Swim', row: 'Row', elliptical: 'Elliptical', other: 'Cardio', hand: 'Hand cycling', push: 'Wheelchair push' };
const KINDS = [['run', 'Run'], ['walk', 'Walk'], ['hike', 'Hike'], ['ride', 'Ride']];

function _foundView() {
  const F = _found;
  const { fresh, dupes } = H.newWorkouts(F.workouts, state);
  const days = (l) => new Set(l.map((e) => localDateStr(new Date(e.date))));
  const body = H.newDays(F.body, days(state.bodyLog.filter((e) => Number(e?.weight) > 0 || Number(e?.bodyFatPct) > 0)));
  const sleep = H.newDays(F.sleep, new Set(state.sleepLog.map((e) => e?.date)));
  const rid = Object.keys(state.metricDefs).find((k) => state.metricDefs[k]?.name?.toLowerCase() === 'resting heart rate');
  const rhr = H.newDays(F.rhr, days(state.metricLog.filter((e) => e.metric === rid)));
  const cardio = fresh.filter((w) => w.log === 'cardio'), walks = cardio.filter((w) => w.type === 'walk'), moves = cardio.filter((w) => w.type !== 'walk'), other = fresh.filter((w) => w.log !== 'cardio');
  Object.assign(F, { groups: { moves, walks, other, body, sleep, rhr }, dupes: dupes.length });
  const mapped = (w) => w.activity && (F.one ? F.one.route.length > 1 : hasFile(w));
  const lost = F.groups.maps = dupes.filter((w) => w.hit && ((w.needs.map && F.track && mapped(w)) || w.needs.heart));
  if (F.one) return fresh[0] || !lost.length ? _oneView(fresh[0]) : _body(`<div class="imp-from">Already in your log</div><p>You have this activity, but without its ${lacks(lost[0])}. This file has it.</p><button class="btn btn-fire btn-lg w100" id="imp-go" onclick="importAdd()">Add the ${lacks(lost[0])}</button><button class="btn btn-ghost w100" onclick="importCancel()">Choose another file</button>`);
  const row = (id, label, list, all, when) => (all ? `<label class="imp-row ${list.length ? '' : 'is-off'}"><input type="checkbox" data-g="${id}" ${list.length ? 'checked' : 'disabled'} onchange="importCount()"><span><b>${label}</b><small>${list.length ? when : 'All already here'}</small></span><em>${list.length.toLocaleString()}</em></label>` : '');
  const kinds = (l) => { const c = {}; for (const w of l) { const k = w.label || w.type; c[k] = (c[k] || 0) + 1; } const N = { run: 'run', bike: 'ride', push: 'wheelchair push', hand: 'hand cycle ride', swim: 'swim', hike: 'hike', row: 'row' }, M = { jumprope: 'jump rope', other: 'stairs and mixed', Weightlifting: 'lifting', Custom: 'other' }; return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => (N[k] ? plural(n, N[k]) : `${n.toLocaleString()} ${M[k] || k.toLowerCase()}`)).join(', '); };
  const any = (f) => F.workouts.some(f);
  const rows = [
    row('moves', 'Runs, rides and cardio', moves, any((w) => w.log === 'cardio' && w.type !== 'walk'), kinds(moves)),
    row('walks', 'Walks', walks, any((w) => w.type === 'walk'), range(walks, 'start')),
    row('other', 'Other workouts', other, any((w) => w.log !== 'cardio'), kinds(other)),
    row('maps', 'Maps and heart rate for activities already here', lost, lost.length, range(lost, 'start')),
    row('body', 'Weight and body fat', body, F.body.length, range(body, 'ms')),
    row('sleep', 'Nights of sleep', sleep, F.sleep.length, sleep.length ? _span([Date.parse(`${sleep[0].day}T12:00`), Date.parse(`${sleep[sleep.length - 1].day}T12:00`)]) : ''),
    row('rhr', 'Resting heart rate', rhr, F.rhr.length, range(rhr, 'ms')),
  ].join('');
  if (!rows) return _pickView('That file has nothing this app can use.');
  _body(`
  <div class="imp-from">${esc(F.from)}</div>
  <div class="imp-rows">${rows}</div>
  ${dupes.length ? `<p class="imp-note">${plural(dupes.length, 'workout')} left out because ${dupes.length === 1 ? 'it is' : 'they are'} already in your log.</p>` : ''}
  ${other.some((w) => w.type === 'Weightlifting') ? '<p class="imp-note">Lifting comes in as time only. Sets and weights are not in this file.</p>' : ''}
  <button class="btn btn-fire btn-lg w100" id="imp-go" onclick="importAdd()"></button>
  <button class="btn btn-ghost w100" onclick="importCancel()">Choose another file</button>`);
  window.importCount();
}
function _oneView(w) {
  if (!w) return _pickView('That activity is already in your log.');
  const F = _found, km = distUnitLabel() === 'km';
  _body(`
  <div class="imp-from">${new Date(w.start).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</div>
  ${w.name ? `<div class="imp-name">${esc(w.name)}</div>` : ''}
  <div class="sum-stats"><div><b>${w.distM ? (w.distM / (km ? 1000 : 1609.344)).toFixed(2) : '–'}</b><span>${km ? 'km' : 'mi'}</span></div><div><b>${Math.floor(w.sec / 60)}:${String(w.sec % 60).padStart(2, '0')}</b><span>time</span></div></div>
  ${w.hr ? `<p class="imp-note">Average heart rate ${w.hr} bpm${w.maxHR ? `, highest ${w.maxHR}` : ''}</p>` : ''}
  ${F.one.sure && !KINDS.some(([id]) => id === w.activity) ? `<p class="imp-note">${esc(w.label || ONES[w.type] || w.type)}</p>` : `<div class="label" id="imp-k">This was a ${F.one.sure ? '' : '(check this, the file does not say)'}</div>
  <div class="seg imp-kind" role="group" aria-labelledby="imp-k">${KINDS.map(([id, l]) => `<button class="seg-btn ${w.activity === id ? 'active' : ''}" aria-pressed="${w.activity === id}" onclick="importKind('${id}')">${l}</button>`).join('')}</div>`}
  <button class="btn btn-fire btn-lg w100" id="imp-go" onclick="importAdd()">Add to my log</button>
  <button class="btn btn-ghost w100" onclick="importCancel()">Choose another file</button>`);
}
window.importKind = (id) => { const w = _found?.one?.workout; if (!w || !KINDS.some(([k]) => k === id)) return; Object.assign(w, { log: 'cardio', type: id === 'ride' ? 'bike' : id, activity: id, label: undefined }); _foundView(); };
const _chosen = () => { const g = {}; for (const [k, l] of Object.entries(_found.groups)) g[k] = _found.one || document.querySelector(`#imp-body [data-g="${k}"]`)?.checked ? l : []; return g; };
window.importCount = () => {
  const n = Object.values(_chosen()).reduce((t, l) => t + l.length, 0), b = document.getElementById('imp-go');
  if (b) { b.disabled = !n; b.textContent = n ? `Add ${plural(n, 'item')}` : 'Nothing new to add'; }
};
window.importAdd = async () => {
  if (!_found) return;
  const F = _found, g = _chosen(), run = ++_run, b = document.getElementById('imp-go');
  if (b) { b.disabled = true; b.textContent = 'Adding…'; }
  const workouts = [...g.moves, ...g.walks, ...g.other];
  // Every route in the file. A long history is hundreds of small files, so it
  // says how far it is, and closing the dialog stops it with nothing added.
  const read = async (w) => {
    try {
      const t = await F.track(w), beat = { ...(t.workout.hr ? { hr: t.workout.hr } : {}), ...(t.workout.maxHR ? { maxHR: t.workout.maxHR } : {}), ...(t.workout.hrBins ? { hrBins: t.workout.hrBins } : {}) }, all = H.buildRoute(t.pts, w.distM);
      if (t.route.length > 1) return { ...beat, route: all.route, splitM: distUnitLabel() === 'km' ? 1000 : 1609.344, splits: H.splitsOf(all.raw, distUnitLabel() === 'km' ? 1000 : 1609.344) };
      return beat;
    } catch { /* the workout is still worth adding without its map */ }
    return null;
  };
  const maps = [], todo = F.track ? [...workouts.filter((x) => x.activity && (F.one || hasFile(x))), ...g.maps.filter((x) => F.one || hasFile(x))] : [];
  for (const w of g.maps) if (!todo.includes(w)) maps.push({ id: w.hit, hr: w.hr, maxHR: w.maxHR });
  for (const [i, w] of todo.entries()) {
    if (b?.isConnected && todo.length > 5) b.textContent = `Reading map ${i + 1} of ${todo.length}`;
    const t = await read(w);
    if (run !== _run) return;
    if (i % 10 === 9) await new Promise((ok) => setTimeout(ok));
    if (w.hit) maps.push({ id: w.hit, hr: w.hr, maxHR: w.maxHR, ...t, ...(w.needs.map ? {} : { route: undefined }) }); else if (t) Object.assign(w, t);
  }
  if (run !== _run) return;
  const r = addImported({ workouts, body: g.body, sleep: g.sleep, rhr: g.rhr, maps });
  if (!r.ok) return _pickView('There is not enough storage left on this device for all of that. Nothing was added. Try again with fewer boxes ticked.');
  const shelved = await putRoutes(r.spare);
  if (!shelved) { const ids = new Set(r.spare.map((x) => x.id)); for (const e of state.cardioLog) if (ids.has(e.id)) delete e.routeKept; save(); }
  _undo = () => { r.undo(); if (r.spare.length) dropRoute(...r.spare.map((x) => x.id).filter((id) => !state.cardioLog.some((e) => e?.id === id && e.routeKept))); }; cue('achievement');
  const beats = maps.filter((m) => m.hr && !m.route).length, said = [[g.moves.length + g.walks.length + g.other.length, 'workout'], [g.body.length, 'weigh-in'], [g.sleep.length, 'night'], [g.rhr.length, 'heart rate reading'], [maps.filter((m) => m.route).length, 'map']].filter(([n]) => n).map(([n, w]) => plural(n, w)).concat(beats ? `heart rate for ${beats} you had` : []).join(', ');
  _body(`
  <div class="sum-ok">✓ Added</div><div class="imp-name">${said}</div>
  ${shelved ? '' : '<p class="imp-note">This browser has no room for older maps, so only the 20 newest were kept.</p>'}
  <p class="imp-note">Import a newer export any time. Only what is new will be added.</p>
  <button class="btn btn-fire btn-lg w100" onclick="closeImportDialog();navigate('${workouts.length ? 'past' : maps.length ? 'past' : g.body.length || g.rhr.length ? 'body' : 'sleep'}')">See it</button>
  <button class="btn btn-ghost w100" onclick="importUndo()">Undo</button>`);
  window.refreshCurrentPage?.();
};
window.importUndo = () => { _undo?.(); _undo = null; _pickView(); toast('Import undone.'); window.refreshCurrentPage?.(); };

// ── Strong, Hevy, FitNotes, Fitbod: every set ──
// Names are shown beside what they were taken for. One nobody knows comes in as
// an exercise of their own, so nothing is lost and nothing is guessed.
const OWN = 'own', attrOf = (t) => esc(cleanText(t, 90));
const inApp = () => (state.settings.weightUnit === 'kg' ? 'kg' : 'lbs'), kgs = (u) => (u === 'kg' ? 'kilos' : 'pounds');
function _csvView(p) {
  _sets = { ...p, use: p.unit || inApp(), is: Object.fromEntries(p.names.map((n) => { const m = C.matchName(n.name, EXERCISES); return [n.name, { ...n, id: m.id, near: m.near, about: m.about, sure: m.sure }]; })) };
  _setsView();
}
// In lbs, as everything is kept. More than 2,000 lbs is a slip, not a set.
const lbsOf = (w, u) => (u === 'kg' ? w * 2.20462 : w);
function _build() {
  const p = _sets, own = {}; let sets = 0, odd = 0;
  const sessions = p.sessions.map((s) => {
    const by = new Map();
    for (const r of s.rows) {
      const it = p.is[r.name], k = it.id || `${OWN}:${r.name}`, help = C.assisted(r.name) && r.w > 0, w = help ? 0 : Math.round(lbsOf(r.w, r.u || p.use) * 1000) / 1000;
      if (!(w <= 2000)) { odd++; continue; }
      if (!it.id) own[r.name] ||= C.ownFrom({ ...it, name: cleanText(r.name, 80), loaded: it.loaded && !C.assisted(r.name) }, EXERCISES[it.about]);
      if (!by.has(k)) by.set(k, { ...(it.id ? { exId: it.id } : { own: r.name }), ...(r.turn ? { turn: r.turn } : {}), sets: [] });
      const takes = help && !!helpedMove(it.id), note = [help && !takes ? `${r.w} ${r.u || p.use} of help` : '', cleanText(r.note, 100)].filter(Boolean).join(' · ');
      by.get(k).sets.push({ weight: w, reps: r.reps, ...(r.reps ? {} : { seconds: r.sec, timed: true }), warmup: r.warm, ...(r.drop ? { drop: true } : {}), ...(takes ? { help: Math.round(lbsOf(r.w, r.u || p.use) * 1000) / 1000 } : {}), rir: r.rir, completed: true, ...(note ? { note } : {}) }); sets++;
    }
    return { start: s.start, label: s.label, min: s.min, notes: s.notes, from: p.format, exercises: [...by.values()] };
  }).filter((s) => s.exercises.length);
  // Cardio done between the weights belongs with the runs.
  const last = {}, runs = p.runs.map((r) => { const start = Math.max(r.start, last[r.start] || 0); last[r.start] = start + r.sec * 1000; return { log: 'cardio', type: r.type, ...(r.activity ? { activity: r.activity } : {}), indoor: /treadmill|indoor|machine|stationary/i.test(r.name), start, sec: Math.min(r.sec, 86400), distM: Math.min(r.distM ?? r.dist * (distUnitLabel() === 'km' ? 1000 : 1609.344), 1e6), name: cleanText(r.name, 80), from: 'file' }; });
  return { sessions, own, runs: H.newWorkouts(runs, state).fresh, sets, odd };
}
const nameRow = (n, i) => { const e = n.id && EXERCISES[n.id]; return `<button class="imp-n" onclick="importName(${i})"><span><b>${attrOf(n.name)}</b><small>${e ? (e.custom && e.name === n.name ? 'Your own exercise' : e.name) : 'Your own exercise'} · ${plural(n.sets, 'set')}</small></span>${icon('chevron-right')}</button>`; };
function _setsView() {
  const p = _sets, b = _build(), split = newLiftsOf(b), names = p.names.map((n) => p.is[n.name]), ask = names.filter((n) => !n.sure), known = names.filter((n) => n.sure), n = split.fresh.length, top = p.unit ? null : names.filter((x) => x.loaded).map((x) => ({ x, w: Math.max(...p.sessions.flatMap((s) => s.rows.filter((r) => r.name === x.name).map((r) => r.w))) })).sort((a, c) => c.w - a.w)[0];
  const open = document.querySelector('#imp-body .imp-known')?.open, better = split.old.length, add = n - better, all = n + b.runs.length;
  _body(`
  <div class="imp-from">${p.format}${p.sessions.length ? `, ${range(p.sessions, 'start')}` : ''}</div>
  <div class="imp-name">${p.sessions.length ? `${plural(p.sessions.length, 'workout')}, ${plural(b.sets, 'set')}` : plural(p.runs.length, 'activity').replace('ys', 'ies')}</div>
  ${split.here ? `<p class="imp-note">${split.here === p.sessions.length ? 'All of them are already here.' : `${split.here.toLocaleString()} already here, so ${add.toLocaleString()} ${add === 1 ? 'is' : 'are'} new.`}</p>` : ''}
  ${better ? `<p class="imp-note">${plural(better, 'workout')} you brought in before will be put right: time of day, warm-ups, and lifts that were left out.</p>` : ''}
  ${b.runs.length && p.sessions.length ? `<p class="imp-note">Also ${b.runs.length.toLocaleString()} of cardio, which goes to Activities.</p>` : ''}
  ${top ? `<div class="label" id="imp-u">The file does not say which unit it uses. Your heaviest ${attrOf(top.x.name)} was</div><div class="seg imp-kind" role="group" aria-labelledby="imp-u">${['kg', 'lbs'].map((u) => `<button class="seg-btn ${p.use === u ? 'active' : ''}" aria-pressed="${p.use === u}" onclick="importUnit('${u}')">${top.w.toLocaleString()} ${u}</button>`).join('')}</div>` : ''}
  ${ask.length ? `<h3 class="imp-h">${ask.length === 1 ? 'One name' : `${ask.length} names`} to check</h3><p class="imp-note">Not in this app by that name. Leave ${ask.length === 1 ? 'it and it comes' : 'them and they come'} in as your own, or tap to choose what it is.</p><div class="imp-names">${ask.map((x) => nameRow(x, p.names.findIndex((y) => y.name === x.name))).join('')}</div>` : ''}
  ${known.length ? `<div class="imp-how"><details class="imp-known"${open ? ' open' : ''}><summary>${plural(known.length, 'exercise')} recognised</summary><div class="imp-names">${known.map((x) => nameRow(x, p.names.findIndex((y) => y.name === x.name))).join('')}</div></details></div>` : ''}
  <div class="imp-end"><button class="btn btn-fire btn-lg w100" id="imp-go" onclick="importSets()" ${all ? '' : 'disabled'}>${all ? (add ? `Add ${plural(add, 'workout')}` : better ? `Put ${plural(better, 'workout')} right` : `Add ${b.runs.length} of cardio`) : 'Nothing new to add'}</button>
  <button class="btn btn-ghost w100" onclick="importCancel()">Choose another file</button></div>`);
}
const newLiftsOf = (b) => C.newLifts(b.sessions, state.sessions, state.workoutLog);
window.importUnit = (u) => { if (!_sets) return; _sets.use = u === 'kg' ? 'kg' : 'lbs'; _setsView(); document.querySelector('#imp-body .imp-kind .active')?.focus({ preventScroll: true }); };
// One name: the closest there are, any other, or their own.
window.importName = (i) => {
  const n = _sets?.is[_sets.names[i]?.name]; if (!n) return;
  const row = (id, t, sub, on) => `<button class="imp-n" aria-pressed="${on}" onclick="importIs(${i}, '${id}')"><span><b>${t}</b><small>${sub}</small></span>${on ? icon('check') : ''}</button>`;
  sheet({ id: 'imp-pick', title: attrOf(n.name), body: `<p class="dim fs14">${plural(n.sets, 'set')} in ${plural(n.times, 'workout')}. Which exercise is it?</p><div class="imp-names">${[...new Set([...(n.id ? [n.id] : []), ...n.near])].map((id) => row(id, EXERCISES[id].name, exFacts(id), id === n.id)).join('')}${row(OWN, 'None of these', 'Keep it as my own exercise', !n.id)}</div>`,
    foot: `<button class="btn btn-secondary btn-lg w100" onclick="importFind(${i})">Search every exercise</button>` });
};
window.importIs = (i, id) => {
  const n = _sets?.is[_sets.names[i]?.name]; if (!n) return;
  if (id !== OWN && !Object.hasOwn(EXERCISES, id)) return;
  n.id = id === OWN ? null : id; cue('select'); window.closeSheet('imp-pick');
  const b = document.getElementById('imp-body'), y = [b, b?.parentElement].map((x) => x?.scrollTop); _setsView(); [b, b?.parentElement].forEach((x, k) => { if (x) x.scrollTop = y[k]; });
};
window.importFind = (i) => openPicker({ title: 'Which exercise is it?', one: true, on: () => new Set(), pick: (id) => { window.closeSheet('exercise-picker'); window.importIs(i, id); } });

window.importSets = async () => {
  if (!_sets) return;
  const b = _build(), p = _sets, r = addLifts(b); if (!r.ok) return _pickView('There is not enough storage left on this device for all of that. Nothing was added.');
  _undo = r.undo; const kept = await r.kept; cue('achievement');
  // The biggest lifts, to see at a glance that it is right.
  const idOf = (n) => p.is[n]?.id || r.ids[n], ids = Object.fromEntries(p.names.map((n) => [n.name, idOf(n.name)]));
  const best = [...new Set(p.names.map((n) => ids[n.name]))].filter((id) => state.prs[id]).slice(0, 3), days = C.routinesFrom(p.sessions, ids), swap = p.use !== inApp() && p.names.some((n) => p.is[n.name].loaded);
  Object.assign(_sets, { days, shown: best });
  const n = r.added + r.better;
  _body(`
  <div class="sum-ok">✓ Added</div><div class="imp-name">${n ? plural(n, 'workout') : `${b.runs.length} of cardio`}</div>
  ${best.length ? `<div class="imp-best">${best.map((id) => `<div><span>${EXERCISES[id].name}</span><b>${formatWeight(state.prs[id].weight)} × ${state.prs[id].reps}</b></div>`).join('')}</div><p class="imp-note">Your best sets. The weights you are given next carry on from your last workouts.</p>` : ''}
  ${swap ? `<div class="imp-swap"><span>That file was in ${kgs(p.use)}. This app shows ${kgs(inApp())}.</span><button class="btn btn-secondary" onclick="importShow('${p.use}')">Show ${kgs(p.use)}</button></div>` : ''}
  ${r.brief && !kept ? `<p class="imp-note">This browser has no room for every set. Your 400 newest workouts have theirs. The ${r.brief.toLocaleString()} before that keep their date, name and total, and count for your records.</p>` : ''}
  ${b.odd + p.skipped ? `<p class="imp-note">${plural(b.odd + p.skipped, 'line')} left out: no date, or no reps or time.</p>` : ''}
  ${days.length ? `<h3 class="imp-h">Carry on where you were</h3><p class="imp-note">You keep coming back to ${days.length === 1 ? 'this workout' : `these ${days.length} workouts`}. Make a plan of ${days.length === 1 ? 'it' : 'them'} and the next one is on Today, with its weights.</p><div class="imp-best">${days.map((d) => `<div><span>${attrOf(d.label)}</span><em>${plural(d.exercises.length, 'exercise')}</em></div>`).join('')}</div>` : ''}
  <div class="imp-end">${days.length ? '<button class="btn btn-fire btn-lg w100" onclick="importPlan()">Make it my plan</button>' : ''}
  <button class="btn ${days.length ? 'btn-secondary' : 'btn-fire'} btn-lg w100" onclick="closeImportDialog();navigate('${n ? 'history' : 'past'}')">See ${n ? 'my workouts' : 'my activities'}</button>
  <button class="btn btn-ghost w100" onclick="importUndo()">Undo</button></div>`);
  window.refreshCurrentPage?.();
};
window.importShow = (u) => { state.settings.weightUnit = u === 'kg' ? 'kg' : 'lbs'; save(); const x = document.querySelector('#imp-body .imp-swap'); if (x) x.outerHTML = `<p class="imp-note">The app shows ${kgs(u)} now. You can change it in Settings.</p>`; document.querySelectorAll('#imp-body .imp-best b').forEach((b, i) => { const id = _sets?.shown?.[i]; if (id) b.textContent = `${formatWeight(state.prs[id].weight)} × ${state.prs[id].reps}`; }); window.refreshCurrentPage?.(); };
window.importPlan = () => {
  const p = _sets; if (!p?.days?.length) return;
  const plan = savePlan({ name: `My ${p.format} workouts`, weeks: 12, easyEvery: 0, progress: 'double', rest: 120, days: p.days });
  if (!plan) return toast('There is room for 20 plans. Delete one you no longer use.', { type: 'danger' });
  window.closeImportDialog(); window.planStart(plan.id);
};
