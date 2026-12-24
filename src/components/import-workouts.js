// ═══════════════════════════════════════════
//   FITNESS FORGE — Import from other apps
//   Strong / Hevy / FitNotes CSV → sessions with
//   sets (weights normalized to lbs), and the
//   dialog for those plus Apple Health, Strava,
//   GPX and TCX (parsed in engine/health-import.js).
// ═══════════════════════════════════════════

import { state, save, recordPR, cleanText, clampWeight, clampReps, addImported, localDateStr, distUnitLabel } from '../store.js';
import { EXERCISES } from '../data/exercises.js';
import * as H from '../engine/health-import.js';
import { toast, leave } from './ui.js';
import { cue } from './feedback.js';
import { putRoutes, dropRoute } from './vault.js';

const LBS_PER_KG = 2.20462;

// ── CSV PARSER (quoted fields, comma or semicolon delimiter) ──
function _detectDelim(headerLine) {
  const c = (headerLine.match(/,/g) || []).length;
  const s = (headerLine.match(/;/g) || []).length;
  return s > c ? ';' : ',';
}

function _parseCSV(text) {
  const clean = text.replace(/^﻿/, '');           // strip BOM
  const firstLine = clean.slice(0, clean.indexOf('\n') < 0 ? clean.length : clean.indexOf('\n'));
  const delim = _detectDelim(firstLine);
  const rows = [];
  let row = [], field = '', inQ = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQ) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += ch;
    } else if (ch === '"') { inQ = true; }
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch === '\r') { /* skip */ }
    else field += ch;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

const _num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; };

// ── EXERCISE NAME MATCHING ──
let _nameIndex = null;
// Normalize a name for comparison: drop parenthetical equipment tags that other
// apps append ("Bench Press (Barbell)"), then reduce to significant word tokens.
const _STOP = new Set(['the', 'a', 'with', 'and', 'of']);
function _tokens(s) {
  return String(s).toLowerCase()
    .replace(/\([^)]*\)/g, ' ')                 // strip "(Barbell)" etc.
    .replace(/[^a-z0-9]+/g, ' ')
    .trim().split(/\s+/).filter(w => w && !_STOP.has(w));
}
function _buildNameIndex() {
  const flat = (s) => _tokens(s).join('');
  const idx = {};      // flattened-name -> id
  const tokMap = [];   // [{id, toks:Set}]
  for (const [id, ex] of Object.entries(EXERCISES)) {
    idx[flat(ex.name)] = id;
    tokMap.push({ id, toks: new Set(_tokens(ex.name)) });
  }
  return { idx, tokMap, flat };
}
function _matchExercise(name) {
  if (!_nameIndex) _nameIndex = _buildNameIndex();
  const { idx, tokMap, flat } = _nameIndex;
  const key = flat(name);
  if (idx[key]) return idx[key];
  for (const k in idx) if (k.includes(key) || key.includes(k)) return idx[k];
  // Token-overlap: best Jaccard over the incoming tokens (handles word order,
  // "Conventional Deadlift" vs "Deadlift (Barbell)").
  const inToks = new Set(_tokens(name));
  if (!inToks.size) return null;
  let best = null, bestScore = 0;
  for (const { id, toks } of tokMap) {
    let inter = 0; for (const t of inToks) if (toks.has(t)) inter++;
    const score = inter / (inToks.size + toks.size - inter);
    if (score > bestScore) { bestScore = score; best = id; }
  }
  return bestScore >= 0.5 ? best : null;   // require solid overlap, else keep by name
}

// ── FORMAT PARSERS → normalized session list ──
// Each returns { format, sourceUnit ('kg'|'lbs'|null), sessions:[{date,label,rows:[{exName,weight,reps,warmup}]}] }

function _col(header, ...names) {
  for (const n of names) { const i = header.indexOf(n); if (i >= 0) return i; }
  return -1;
}

function _parseHevy(rows, header) {
  const ci = {
    title: _col(header, 'title'), date: _col(header, 'start_time'),
    ex: _col(header, 'exercise_title'), w: _col(header, 'weight_kg', 'weight'),
    reps: _col(header, 'reps'), type: _col(header, 'set_type'),
  };
  const out = {};
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const date = (r[ci.date] || '').slice(0, 10);
    const key = `${date}|${r[ci.title] || 'Workout'}`;
    (out[key] = out[key] || { date, label: r[ci.title] || 'Imported Workout', rows: [] }).rows.push({
      exName: r[ci.ex] || '', weight: _num(r[ci.w]), reps: Math.round(_num(r[ci.reps])),
      warmup: /warm/i.test(r[ci.type] || ''),
    });
  }
  return { format: 'Hevy', sourceUnit: 'kg', sessions: Object.values(out) };
}

function _parseStrong(rows, header) {
  const ci = {
    date: _col(header, 'date'), name: _col(header, 'workout name', 'workout_name'),
    ex: _col(header, 'exercise name', 'exercise_name'), w: _col(header, 'weight', 'weight_kg', 'weight_lb'),
    reps: _col(header, 'reps'),
  };
  const out = {};
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const date = (r[ci.date] || '').slice(0, 10);
    const key = `${date}|${r[ci.name] || 'Workout'}`;
    (out[key] = out[key] || { date, label: r[ci.name] || 'Imported Workout', rows: [] }).rows.push({
      exName: r[ci.ex] || '', weight: _num(r[ci.w]), reps: Math.round(_num(r[ci.reps])), warmup: false,
    });
  }
  return { format: 'Strong', sourceUnit: null, sessions: Object.values(out) };
}

function _parseFitNotes(rows, header) {
  const ci = { date: _col(header, 'date'), ex: _col(header, 'exercise'), w: _col(header, 'weight'), reps: _col(header, 'reps') };
  const out = {};
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const date = (r[ci.date] || '').slice(0, 10);
    (out[date] = out[date] || { date, label: 'Imported Workout', rows: [] }).rows.push({
      exName: r[ci.ex] || '', weight: _num(r[ci.w]), reps: Math.round(_num(r[ci.reps])), warmup: false,
    });
  }
  return { format: 'FitNotes', sourceUnit: null, sessions: Object.values(out) };
}

export function parseWorkoutCSV(text) {
  const rows = _parseCSV(text);
  if (rows.length < 2) return { format: 'unknown', sessions: [] };
  const header = rows[0].map(h => h.trim().toLowerCase());
  if (header.includes('exercise_title') || header.includes('start_time')) return _parseHevy(rows, header);
  if (header.includes('set order') || header.includes('workout name') || header.includes('workout_name')) return _parseStrong(rows, header);
  if (header.includes('exercise') && header.includes('reps')) return _parseFitNotes(rows, header);
  return { format: 'unknown', sessions: [] };
}

// ── COMMIT PARSED DATA INTO STATE ──
// unit: the unit the source weights are in ('kg' | 'lbs').
export function importParsed(parsed, unit) {
  const toLbs = (w) => unit === 'kg' ? w * LBS_PER_KG : w;
  let sessCount = 0, setCount = 0, prCount = 0, matched = 0, unmatched = 0, skipped = 0;
  // Re-importing the same export (or a newer one that overlaps it) used to
  // double every session. An imported session is identified by day + label.
  const seen = new Set(state.sessions.filter(x => x?.imported).map(x => `${String(x.date).slice(0, 10)}|${x.workoutLabel}`));
  const usedIds = new Set([...state.sessions, ...state.workoutLog].map(x => x?.id));

  for (const s of parsed.sessions) {
    const byEx = {};
    // A third-party file is untrusted input: names reach innerHTML, and the
    // numbers reach volume and PRs (1e308 made volume Infinity, -500 negative).
    const label = cleanText(s.label, 120) || 'Imported Workout';
    for (const row of s.rows) {
      row.exName = cleanText(String(row.exName || '').trim(), 120);
      if (!row.exName) continue;
      const reps = clampReps(row.reps);
      const lbs = toLbs(row.weight);
      // Drop, rather than clamp, a set no one lifted: "1e308" would otherwise
      // become a 5000 lb PR that nothing could ever beat, "-500" a 0 lb set.
      if (!reps || !Number.isFinite(lbs) || lbs < 0 || lbs > 2000) { skipped++; continue; }
      const exId = _matchExercise(row.exName) || `imp_${row.exName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24)}`;
      exId.startsWith('imp_') ? unmatched++ : matched++;
      (byEx[exId] = byEx[exId] || { exId, exName: EXERCISES[exId]?.name || row.exName, sets: [] }).sets.push({
        weight: Math.round(clampWeight(lbs)), reps, warmup: !!row.warmup, completed: true, rir: null,
      });
      setCount++;
    }
    const exercises = Object.values(byEx);
    if (!exercises.length) continue;
    let vol = 0;
    for (const ex of exercises) for (const st of ex.sets) if (!st.warmup) vol += st.weight * st.reps;
    // Local noon of the workout's day: Date.parse('YYYY-MM-DD') is UTC
    // midnight, which west of UTC displayed as the previous day.
    const day = Date.parse(s.date + 'T12:00:00');
    if (!Number.isFinite(day)) { skipped++; continue; }
    const dateIso = new Date(day).toISOString();
    if (seen.has(`${dateIso.slice(0, 10)}|${label}`)) { skipped++; continue; }
    seen.add(`${dateIso.slice(0, 10)}|${label}`);
    // Two workouts on one day shared an id, so sessionId links were ambiguous.
    let id = day;
    while (usedIds.has(id)) id++;
    usedIds.add(id);
    state.sessions.unshift({
      id, date: dateIso,
      workoutLabel: label, workoutType: 'strength', exercises,
      totalVolume: vol, durationMinutes: 0, notes: `Imported from ${parsed.format}`, imported: true,
    });
    state.workoutLog.unshift({
      id, date: dateIso,
      label, type: 'strength', phase: state.currentPhase, week: state.currentWeek,
      sessionId: id, totalVolume: vol, duration: 0, notes: `Imported from ${parsed.format}`,
    });
    // Record PRs from the best working set per exercise.
    for (const ex of exercises) {
      const best = ex.sets.filter(st => !st.warmup && st.weight > 0 && st.reps > 0).sort((a, b) => (b.weight * (1 + b.reps / 30)) - (a.weight * (1 + a.reps / 30)))[0];
      if (best && recordPR(ex.exId, best.weight, best.reps, dateIso)) prCount++;
    }
    sessCount++;
  }
  // Everything reads these newest-first (recent sessions, "last time" ghost
  // values, progression). Imported history was unshifted in file order, so an
  // old Strong export landed in front of this week's training.
  const byDateDesc = (a, b) => new Date(b.date) - new Date(a.date);
  state.sessions.sort(byDateDesc);
  state.workoutLog.sort(byDateDesc);
  if (state.sessions.length > 400) state.sessions.length = 400;
  if (state.workoutLog.length > 500) state.workoutLog.length = 500;
  save();
  return { sessCount, setCount, prCount, matched, unmatched, skipped };
}

// ── UI ──
// One Import for everything: the file says what it is.
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
let _pendingParsed = null, _found = null, _run = 0, _undo = null, _busy = false, _prevFocus = null;

window.closeImportDialog = () => {
  _run++; _found = _pendingParsed = _undo = null;      // a scan in progress stops at its next chunk
  document.getElementById('imp-body')?.removeAttribute('id');   // still fading out if it is opened again at once
  leave(document.getElementById('import-modal')); document.body.style.overflow = '';
  if (_prevFocus?.isConnected) _prevFocus.focus({ preventScroll: true });
};

const HOW = [
  ['Apple Health', 'On your iPhone, open <b>Health</b>, tap your picture, then <b>Export All Health Data</b>. Save the file, then choose it here. Brings workouts, weight, body fat, sleep and resting heart rate.'],
  ['Strava', 'On strava.com: <b>Settings</b>, <b>My Account</b>, <b>Download or Delete Your Account</b>, then <b>Request Your Archive</b>. Choose the zip that is emailed to you. Stop there; you do not need to delete anything. For one activity, use <b>Export GPX</b> from its menu.'],
  ['Strong, Hevy or FitNotes', 'Export a CSV from that app. Brings your sets, reps and weights.'],
  ['Garmin and others', 'Export one activity as <b>GPX</b> or <b>TCX</b>. Coros, Komoot, Polar and most others can do the same.'],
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
const _body = (html) => { const b = document.getElementById('imp-body'); if (b) b.innerHTML = html; };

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
  'no-times': 'That activity has no start time or duration, so it cannot be logged. A planned route looks like this.',
  'strava-columns': 'The activity list in that Strava file could not be read. Strava writes it in your account language; set Strava to English and request the archive again.',
  'too-big': 'A file in there is too big to read safely.',
  fit: 'FIT files cannot be read yet. In Strava or Garmin, use Export GPX or Export TCX instead.',
  csv: 'That CSV was not recognized. It should come from Strong, Hevy, FitNotes or Strava.',
  old: 'This browser is too old to open zip files. Unzip it in the Files app first, then choose <b>export.xml</b>.',
  other: 'That file was not recognized. Choose an Apple Health or Strava zip, a GPX or TCX activity, or a CSV.',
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
    else if (/\.fit(\.gz)?$/.test(name)) throw new Error('fit');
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
    const rows = _parseCSV(await H.textOf(await z.stream(strava, progress(strava.csize))));
    const text = async (name) => { const e = z.entries.find((x) => x.name === name || x.name.endsWith(`/${name}`)); if (!e) return null; const s = await z.stream(e); return H.textOf(/\.gz$/i.test(name) ? s.pipeThrough(new DecompressionStream('gzip')) : s); };
    const workouts = await H.parseStrava(rows, async (n) => { const x = await text(n); const m = x && /<(?:\w+:)?(?:trkpt|Trackpoint)\b[\s\S]*?<(?:\w+:)?[tT]ime>([^<]+)</.exec(x); return m ? Date.parse(m[1]) : null; });
    return { from: 'Strava', workouts, body: [], sleep: [], rhr: [], text };
  }
  // The main file is named in the phone's language. It is the biggest XML that
  // is not the clinical copy beside it.
  const xml = z.entries.filter((e) => /\.xml$/i.test(e.name) && !/cda\.xml$/i.test(e.name)).sort((a, b) => b.size - a.size)[0];
  if (xml) {
    const text = async (p) => { const n = String(p).split('/').pop(); const e = z.entries.find((x) => x.name.endsWith(`/${n}`)); return e ? H.textOf(await z.stream(e)) : null; };
    return { ...(await _apple(H.scanApple(await z.stream(xml, progress(xml.csize)), gone))), text };
  }
  const one = z.entries.filter((e) => /\.(gpx|tcx)$/i.test(e.name));
  if (one.length === 1) return _track(await H.textOf(await z.stream(one[0])));
  throw new Error('nothing-inside');
}
const _apple = async (scan) => ({ from: 'Apple Health', ...(await scan) });
function _track(text) {
  const t = H.parseTrack(text);
  return { from: 'File', workouts: [t.workout], one: t, body: [], sleep: [], rhr: [], text: async () => text };
}
async function _csv(text) {
  const rows = _parseCSV(text), head = (rows[0] || []).map((h) => h.trim().toLowerCase());
  if (head.includes('activity id') || head.includes('activity type')) return { from: 'Strava', workouts: await H.parseStrava(rows), body: [], sleep: [], rhr: [] };
  const p = parseWorkoutCSV(text);
  if (p.format === 'unknown' || !p.sessions.length) throw new Error(rows.length > 1 && head.length > 2 ? 'csv' : 'other');
  return { csv: p };
}

// ── What was found, and what to add ──
const _span = (ms) => { if (!ms.length) return ''; const f = (t) => new Date(t).toLocaleDateString([], { month: 'short', year: 'numeric' }); const a = f(Math.min(...ms)), b = f(Math.max(...ms)); return a === b ? a : `${a} to ${b}`; };
const range = (l, k) => { let a = Infinity, b = -Infinity; for (const x of l) { if (x[k] < a) a = x[k]; if (x[k] > b) b = x[k]; } return l.length ? _span([a, b]) : ''; };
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
  const mapped = (w) => w.activity && (F.one ? F.one.route.length > 1 : /\.(gpx|tcx)(\.gz)?$/i.test(w.file || ''));
  const lost = F.groups.maps = F.text ? dupes.filter((w) => w.hit && mapped(w)) : [];
  if (F.one) return fresh[0] || !lost.length ? _oneView(fresh[0]) : _body(`<div class="imp-from">Already in your log</div><p>You have this activity, but without its map. This file has it.</p><button class="btn btn-fire btn-lg w100" id="imp-go" onclick="importAdd()">Add the map</button><button class="btn btn-ghost w100" onclick="importCancel()">Choose another file</button>`);
  const row = (id, label, list, all, when) => (all ? `<label class="imp-row ${list.length ? '' : 'is-off'}"><input type="checkbox" data-g="${id}" ${list.length ? 'checked' : 'disabled'} onchange="importCount()"><span><b>${label}</b><small>${list.length ? when : 'All already here'}</small></span><em>${list.length.toLocaleString()}</em></label>` : '');
  const kinds = (l) => { const c = {}; for (const w of l) { const k = w.label || w.type; c[k] = (c[k] || 0) + 1; } const N = { run: 'run', bike: 'ride', swim: 'swim', hike: 'hike', row: 'row' }, M = { jumprope: 'jump rope', other: 'stairs and mixed', Weightlifting: 'lifting', Custom: 'other' }; return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => (N[k] ? plural(n, N[k]) : `${n.toLocaleString()} ${M[k] || k.toLowerCase()}`)).join(', '); };
  const any = (f) => F.workouts.some(f);
  const rows = [
    row('moves', 'Runs, rides and cardio', moves, any((w) => w.log === 'cardio' && w.type !== 'walk'), kinds(moves)),
    row('walks', 'Walks', walks, any((w) => w.type === 'walk'), range(walks, 'start')),
    row('other', 'Other workouts', other, any((w) => w.log !== 'cardio'), kinds(other)),
    row('maps', 'Maps for activities already here', lost, lost.length, range(lost, 'start')),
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
  <div class="label" id="imp-k">This was a ${F.one.sure ? '' : '(check this, the file does not say)'}</div>
  <div class="seg imp-kind" role="group" aria-labelledby="imp-k">${KINDS.map(([id, l]) => `<button class="seg-btn ${w.activity === id ? 'active' : ''}" aria-pressed="${w.activity === id}" onclick="importKind('${id}')">${l}</button>`).join('')}</div>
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
      const t = H.parseTrack(await F.text(w.file)), all = H.buildRoute(t.pts, w.distM);
      if (t.route.length > 1) return { route: all.route, splitM: distUnitLabel() === 'km' ? 1000 : 1609.344, splits: H.splitsOf(all.raw, distUnitLabel() === 'km' ? 1000 : 1609.344) };
    } catch { /* the workout is still worth adding without its map */ }
    return null;
  };
  const maps = [], todo = F.text ? [...workouts.filter((x) => x.activity && (F.one || /\.(gpx|tcx)(\.gz)?$/i.test(x.file || ''))), ...g.maps] : [];
  for (const [i, w] of todo.entries()) {
    if (b?.isConnected && todo.length > 5) b.textContent = `Reading map ${i + 1} of ${todo.length}`;
    const t = await read(w);
    if (run !== _run) return;
    if (i % 10 === 9) await new Promise((ok) => setTimeout(ok));
    if (t && w.hit) maps.push({ id: w.hit, ...t }); else if (t) Object.assign(w, t);
  }
  if (run !== _run) return;
  const r = addImported({ workouts, body: g.body, sleep: g.sleep, rhr: g.rhr, maps });
  if (!r.ok) return _pickView('There is not enough storage left on this device for all of that. Nothing was added. Try again with fewer boxes ticked.');
  const shelved = await putRoutes(r.spare);
  if (!shelved) { const ids = new Set(r.spare.map((x) => x.id)); for (const e of state.cardioLog) if (ids.has(e.id)) delete e.routeKept; save(); }
  _undo = () => { r.undo(); if (r.spare.length) dropRoute(...r.spare.map((x) => x.id).filter((id) => !state.cardioLog.some((e) => e?.id === id && e.routeKept))); }; cue('achievement');
  const said = [[g.moves.length + g.walks.length + g.other.length, 'workout'], [g.body.length, 'weigh-in'], [g.sleep.length, 'night'], [g.rhr.length, 'heart rate reading'], [maps.length, 'map']].filter(([n]) => n).map(([n, w]) => plural(n, w)).join(', ');
  _body(`
  <div class="sum-ok">✓ Added</div><div class="imp-name">${said}</div>
  ${shelved ? '' : '<p class="imp-note">This browser has no room for older maps, so only the 20 newest were kept.</p>'}
  <p class="imp-note">Import a newer export any time. Only what is new will be added.</p>
  <button class="btn btn-fire btn-lg w100" onclick="closeImportDialog();navigate('${workouts.length ? 'past' : maps.length ? 'past' : g.body.length || g.rhr.length ? 'body' : 'sleep'}')">See it</button>
  <button class="btn btn-ghost w100" onclick="importUndo()">Undo</button>`);
  window.refreshCurrentPage?.();
};
window.importUndo = () => { _undo?.(); _undo = null; _pickView(); toast('Import undone.'); window.refreshCurrentPage?.(); };

// ── Strong, Hevy, FitNotes: sets, reps and weights ──
function _csvView(parsed) {
  _pendingParsed = parsed;
  const sets = parsed.sessions.reduce((n, s) => n + s.rows.length, 0);
  _body(`
  <div class="imp-from">${parsed.format}</div>
  <div class="imp-name">${plural(parsed.sessions.length, 'session')}, ${plural(sets, 'set')}</div>
  <label class="label" for="import-unit">Weights in this file are in</label>
  <select id="import-unit" class="form-input" style="width:100%;margin:6px 0 16px"><option value="lbs">Pounds (lbs)</option><option value="kg" ${parsed.sourceUnit === 'kg' ? 'selected' : ''}>Kilograms (kg)</option></select>
  <button class="btn btn-fire btn-lg w100" onclick="confirmImport()">Add ${plural(parsed.sessions.length, 'session')}</button>
  <button class="btn btn-ghost w100" onclick="importCancel()">Choose another file</button>`);
}
window.confirmImport = () => {
  if (!_pendingParsed) return;
  const r = importParsed(_pendingParsed, document.getElementById('import-unit')?.value || 'lbs');
  _pendingParsed = null;
  _body(`
  <div class="sum-ok">✓ Added</div><div class="imp-name">${plural(r.sessCount, 'session')}, ${plural(r.setCount, 'set')}</div>
  <p class="imp-note">${plural(r.prCount, 'record')} found. ${plural(r.matched, 'exercise entry').replace('entrys', 'entries')} matched${r.unmatched ? `, ${r.unmatched} kept by name` : ''}.${r.skipped ? ` ${r.skipped} skipped: already here, undated or impossible numbers.` : ''}</p>
  <button class="btn btn-fire btn-lg w100" onclick="closeImportDialog();navigate('progress')">See progress</button>`);
};
