// ═══════════════════════════════════════════
//   FITNESS FORGE — Keeping what is yours
//   Everything lives in this browser, so this file does what a page can to
//   keep it there: asks the browser not to clear it, keeps a copy of each of
//   the last days in a second store, and makes backing up one tap. Progress
//   photos use the same store (photos.js), and so do the maps of all but the
//   newest activities. Nothing here talks to a server.
// ═══════════════════════════════════════════

import { state, save, savedChars, foldFood, moveOlder, everySession, setOlder, setShelf, cleanSessions, SESSIONS_HERE, ROUTES_HERE, pruneIdMap, cleanCustomExercise, cleanMetricDefs, cleanMetricLog, cleanText } from '../store.js';
import { readBackup, counts, inWords, total, onlyIn, together } from '../engine/backup.js';
import { cleanRoute } from '../engine/past.js';
import { splitOff } from '../engine/lifts.js';
import { sheet, toast, icon, sure } from './ui.js';
import { deliver } from './photo-share.js';

const KEY = 'fitness_forge_v1';

// ── THE SECOND STORE ────────────────────────────────────────────────────────
let _db = null;
function open() {
  if (_db) return _db;
  _db = new Promise((ok, no) => {
    const r = indexedDB.open('forge_vault', 3);
    r.onupgradeneeded = () => { for (const n of ['copies', 'photos', 'routes', 'sets']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); _db = null; }; ok(r.result); };
    r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
  });
  _db.catch(() => { _db = null; });
  return _db;
}
// One request. Rejects when the store is not to be had (private windows, full).
export async function vault(name, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction(name, mode), req = fn(tx.objectStore(name));
    tx.oncomplete = () => ok(req?.result); tx.onerror = tx.onabort = () => no(tx.error || new Error('not stored'));
  });
}
export const vaultAll = (name) => vault(name, 'readonly', (s) => s.getAll());
export async function emptyVault() { _routes = null; for (const n of ['copies', 'photos', 'routes', 'sets']) await vault(n, 'readwrite', (s) => s.clear()).catch(() => {}); window.dispatchEvent(new CustomEvent('forge:photos-gone')); }

// ── ROUTES ──────────────────────────────────────────────────────────────────
// The main store is a few megabytes and is written whole on every save, so it
// holds the newest routes and the rest are here, by the id of their activity.
// The day goes with each, so an id used again never shows another one's map.
let _routes = null;
export const routesReady = () => !!_routes || !(state.cardioLog || []).some((e) => e?.routeKept);
export async function loadRoutes() {
  if (_routes) return _routes;
  const m = new Map();
  try { for (const x of (await vaultAll('routes')) || []) { const route = cleanRoute(x?.route); if (route) m.set(x.id, { date: x.date, route }); } } catch { /* shown as not on this device */ }
  return (_routes ||= m);
}
const _seen = new WeakMap();
export function routeOf(e) {
  if (Array.isArray(e?.route)) { if (!_seen.has(e.route)) _seen.set(e.route, cleanRoute(e.route)); return _seen.get(e.route); }
  const x = e?.routeKept ? _routes?.get(e.id) : null;
  return x && x.date === e.date ? x.route : null;
}
export async function putRoutes(list) {
  if (!list.length) return true;
  try { await loadRoutes(); await vault('routes', 'readwrite', (s) => { for (const x of list) s.put({ id: x.id, date: x.date, route: x.route }); }); } catch { return false; }
  for (const x of list) _routes.set(x.id, { date: x.date, route: x.route });
  return true;
}
export async function dropRoute(...ids) { for (const id of ids) _routes?.delete(id); try { await vault('routes', 'readwrite', (s) => { for (const id of ids) s.delete(id); }); } catch { /* not there */ } }
// Moves routes past the newest over. One leaves the main store only once it is
// safely in the other; where there is no other, sixty stay.
export async function shelveRoutes() {
  const over = (state.cardioLog || []).filter((e) => e?.route).slice(ROUTES_HERE);
  if (!over.length) return;
  if (await putRoutes(over)) for (const e of over) { delete e.route; e.routeKept = true; }
  else if (over.length > 40) for (const e of over.slice(40)) delete e.route;
  else return;
  save();
}

// ── WORKOUTS FROM YEARS AGO ─────────────────────────────────────────────────
// The same for sets: the newest workouts are in the main store, and what the
// others came to is in the log there. By their date, which is what a workout is
// known by. Read once, at start.
const putSets = async (list) => { try { await vault('sets', 'readwrite', (s) => { for (const x of list) s.put({ id: x.date, s: x }); }); return true; } catch { return false; } };
setShelf({ put: putSets, drop: (dates) => { if (dates.length) vault('sets', 'readwrite', (s) => { for (const d of dates) s.delete(d); }).catch(() => {}); }, clear: () => { vault('sets', 'readwrite', (s) => s.clear()).catch(() => {}); } });
export async function loadOlder() {
  if (!state.workoutLog.some((l) => l?.sum)) return;
  try { setOlder(cleanSessions(((await vaultAll('sets')) || []).map((x) => x?.s))); } catch { return; }
  if (['page-history', 'page-progress', 'page-review'].includes(document.querySelector('.page.active')?.id) && !document.querySelector('.modal-overlay')) window.refreshCurrentPage?.();
}
// Safari stops at about 2.6 million characters: well before that, less is kept near.
const TIGHT = 2.1e6;
let _moving = false;
async function tidy(slack = 20) {
  const tight = savedChars > TIGHT, max = tight ? SESSIONS_HERE / 2 : SESSIONS_HERE; if (_moving || state.sessions.length <= max + slack) return;
  _moving = true; try { if (tight) foldFood(150); await moveOlder(max); } finally { _moving = false; }
}
let _tidy = 0;
window.addEventListener('forge:saved', () => { if (_moving || state.sessions.length <= SESSIONS_HERE / 2) return; clearTimeout(_tidy); _tidy = setTimeout(tidy, 1500); });

// ── A COPY OF EACH DAY ──────────────────────────────────────────────────────
const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const count = (s) => (Array.isArray(s?.workoutLog) ? s.workoutLog.length : 0);
// `why` marks one made before something was replaced. Daily ones hold the day
// as it began, for a week; the others stay until three newer ones exist. One
// more, 'latest', is written over at each start, after a workout and when the
// app is put away.
export async function keepCopy(why = null) {
  try {
    const text = localStorage.getItem(KEY); if (!text) return false;
    // Only which ones there are: each holds the whole log, so none is read for this.
    const id = why === 'latest' ? 'latest' : why ? `before-${Date.now()}` : today(), all = why === 'latest' ? [] : (await vault('copies', 'readonly', (s) => s.getAllKeys())) || [];
    if (!why && all.includes(id)) return true;
    await vault('copies', 'readwrite', (s) => s.put({ id, at: Date.now(), why, workouts: count(state), text }));
    if (why === 'latest') return true;
    // Their names say when they were made: a day, or before- and the moment.
    const old = (re, n) => all.filter((k) => re.test(k)).sort().reverse().slice(n), drop = [...old(/^\d{4}-\d\d-\d\d$/, 6), ...old(/^before-/, 2)];
    for (const k of drop) await vault('copies', 'readwrite', (s) => s.delete(k));
    return true;
  } catch { return false; }
}
export const copies = async () => { try { return ((await vaultAll('copies')) || []).filter((c) => c && typeof c.text === 'string').sort((a, b) => b.at - a.at); } catch { return []; } };

// ── ASKING THE BROWSER TO KEEP IT ───────────────────────────────────────────
export async function isKept() { try { return navigator.storage?.persisted ? await navigator.storage.persisted() : null; } catch { return null; } }
// Chrome and Safari decide quietly; Firefox asks the person, so there it waits
// for a tap.
export async function askToKeep({ tapped = false } = {}) {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    if (!tapped && /firefox/i.test(navigator.userAgent)) return false;
    return await navigator.storage.persist();
  } catch { return null; }
}

// ── BACKING UP ──────────────────────────────────────────────────────────────
const lastBackup = () => { try { return parseInt(localStorage.getItem('forge_last_export')) || 0; } catch { return 0; } };
const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
// Everything as one file. The photos are written after the rest, one at a time.
async function fileOf(withPhotos) {
  const far = (state.cardioLog || []).filter((e) => e?.routeKept);
  if (far.length) await loadRoutes();
  const near = new Set(state.sessions), older = everySession().filter((s) => !near.has(s));
  const routes = far.map((e) => ({ id: e.id, date: e.date, route: routeOf(e) })).filter((x) => x.route), parts = [JSON.stringify({ ...state, madeAt: Date.now(), ...(routes.length ? { routes } : {}), ...(older.length ? { older } : {}) }).slice(0, -1)];
  if (withPhotos) {
    parts.push(',"photos":[');
    for (const [i, p] of ((await vaultAll('photos')) || []).filter((x) => x?.blob instanceof Blob).entries()) { const { id, date, view, w, h, blob } = p; parts.push(`${i ? ',' : ''}${JSON.stringify({ id, date, view, w, h, data: await base64(blob) })}`); }
    parts.push(']');
  }
  parts.push('}');
  return { blob: new Blob(parts, { type: 'application/json' }), lost: far.length - routes.length };
}
async function hand({ blob, lost }) {
  if (!await deliver(blob, `fitness-forge-backup-${today()}.json`)) return false;
  if (lost) toast(`Backed up without ${lost} older map${lost === 1 ? '' : 's'}, which this browser no longer has.`, { type: 'danger', ms: 6000 });
  try { localStorage.setItem('forge_last_export', Date.now()); } catch { /* the file is what matters */ }
  window.refreshCurrentPage?.();
  return true;
}
const photosHere = async () => { try { return (await vault('photos', 'readonly', (s) => s.count())) || 0; } catch { return 0; } };
// One tap, unless there are photos: whether they go along is asked each time,
// because the file can be read by anyone who has it. It is made while the sheet
// is open, since a phone only shares a file straight after a tap.
let _bk = null;
window.exportData = async (moving = false) => {
  const n = await photosHere();
  if (!n) return hand(await fileOf(false));
  _bk = { n, on: moving === true, file: null, turn: 0 };
  sheet({ id: 'bk', title: 'Back up', body: `<p class="dim fs14">One file with ${inWords(counts(state)) || 'your plan and settings'}, your plans and your settings.</p>
    <div class="snd-row"><div><div class="snd-name">Progress photos</div><div class="snd-note">${n} photo${n === 1 ? '' : 's'}. Anyone who has the file can see them</div></div><button class="switch" role="switch" id="bk-ph" aria-checked="${_bk.on}" aria-label="Progress photos" onclick="bkPhotos()"><i></i></button></div>`,
    foot: '<button class="btn btn-fire btn-lg w100" id="bk-go" onclick="bkGo()" disabled>Getting it ready</button>', onClose: () => { _bk = null; } });
  bkMake();
};
async function bkMake() {
  const me = _bk, turn = ++me.turn, btn = document.getElementById('bk-go'); me.file = null; btn.disabled = true; btn.textContent = 'Getting it ready';
  try { const f = await fileOf(me.on); if (_bk !== me || me.turn !== turn) return; me.file = f; btn.disabled = false; btn.textContent = f.blob.size > 1e6 ? `Back up, ${Math.round(f.blob.size / 1e6)} MB` : 'Back up'; }
  catch { if (_bk === me && me.turn === turn) { btn.textContent = 'Back up'; toast('The photos could not be read. Switch them off to back up the rest.', { type: 'danger' }); } }
}
window.bkPhotos = () => { if (!_bk) return; _bk.on = !_bk.on; document.getElementById('bk-ph').setAttribute('aria-checked', _bk.on); bkMake(); };
window.bkGo = async () => { if (_bk?.file && await hand(_bk.file)) window.closeSheet('bk'); };

// ── A NEW PHONE ─────────────────────────────────────────────────────────────
const address = () => location.origin + location.pathname.replace(/index\.html$/, '');
window.newPhone = () => { const ios = window.isIOS?.(), c = counts(state); sheet({ id: 'new-phone', title: 'Move to a new phone', body: `
  <ol class="np">
    <li><b>Here, back up</b><p>${ios ? 'Choose AirDrop to send it straight to the new phone, or Save to Files to keep it in iCloud.' : 'Send the file to yourself, or keep it in a cloud folder both phones can open.'}</p><button class="btn btn-secondary" onclick="exportData(true)">Back up</button></li>
    <li><b>On the new phone, open the app</b><p class="np-at">${address().replace(/^https?:\/\//, '')}</p><p>On an iPhone, open it in Safari, add it to the Home Screen and go on from there. What you do in Safari stays in Safari.</p><button class="btn btn-secondary" onclick="newPhoneCopy()">Copy the address</button></li>
    <li><b>Tap “I have a backup”</b><p>It is below the first question. Choose the file, and ${inWords(c, 2) ? `${inWords(c, 2)} should be there` : 'everything is there'}.</p></li>
  </ol>
  <p class="dim fs13">The two phones do not keep each other up to date, so log on one of them from then on. Nothing is deleted here.</p>` }); };
window.newPhoneCopy = async () => { try { await navigator.clipboard.writeText(address()); toast('Address copied', { type: 'green' }); } catch { toast(address(), { ms: 8000 }); } };

const ago = (t) => { const n = Math.floor((Date.now() - t) / 864e5); return n < 1 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
const inSafariTab = () => window.isIOS?.() && !window.isStandalone?.();
// On Today, when there is something to lose and no recent copy of it.
export function backupNudgeHTML() {
  if ((state.sessions || []).length < 5 || Date.now() - lastBackup() < 30 * 864e5) return '';
  let later = 0; try { later = parseInt(localStorage.getItem('forge_backup_later')) || 0; } catch { /* ask */ }
  if (Date.now() - later < 14 * 864e5) return '';
  return `<section class="card nudge" id="backup-nudge"><div><h2>Keep a copy of your training</h2><p>${lastBackup() ? `The last backup was ${ago(lastBackup())}.` : `Your ${count(state)} workouts are only in this browser.`}${inSafariTab() ? ' Safari can clear a site you have not opened for a week.' : ''}</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="exportData()">Back up</button><button class="sec-link" onclick="backupLater()">Later</button></div></section>`;
}
window.backupLater = () => { try { localStorage.setItem('forge_backup_later', Date.now()); } catch { /* shown again next time */ } document.getElementById('backup-nudge')?.remove(); };

// ── THE SETTINGS CARD ───────────────────────────────────────────────────────
let _kept;      // undefined until asked
export function keepCardHTML(more = '') {
  const last = lastBackup();
  if (_kept === undefined) isKept().then((k) => { _kept = k; const el = document.getElementById('kept-row'); if (el) el.innerHTML = keptHTML(); });
  return `
<div class="card" id="keep-card">
  <p class="dim fs13">It lives only in this browser. There is no account and no copy anywhere else unless you make one.</p>
  <div class="snd-row" id="kept-row">${keptHTML()}</div>
  <div class="snd-row"><div><div class="snd-name">Backup file</div><div class="snd-note" id="last-export-label">${last ? `Last made ${ago(last)}` : 'None made yet'}${window.isIOS?.() ? '. Choose Save to Files to keep it in iCloud' : ''}</div></div><button class="btn btn-secondary btn-sm" onclick="exportData()">Back up</button></div>
  <div class="snd-row"><div><div class="snd-name">Restore</div><div class="snd-note">From a backup file, or an earlier day kept on this device</div></div><button class="btn btn-secondary btn-sm" onclick="openRestore()">Choose</button></div>
  <button class="set-go" data-row="move" onclick="newPhone()"><span>Move to a new phone</span><em></em>${icon('chevron-right')}</button>
  ${more}
  <input type="file" id="import-file" accept=".json,application/json" hidden onchange="importData(event)">
  ${inSafariTab() ? '<p class="keep-note">Safari can clear a site you have not opened for a week. Adding the app to your Home Screen avoids that, but it starts empty there: back up first, then open it from the Home Screen and tap “I have a backup”.</p>' : ''}
</div>`;
}
const keptHTML = () => `<div><div class="snd-name">Kept by the browser</div><div class="snd-note">${_kept === true ? 'Yes. It will not be cleared to make room' : _kept === false ? 'Not promised. It could be cleared if this device runs out of room' : _kept === null ? 'This browser does not say' : 'Checking'}</div></div>${_kept === false ? '<button class="btn btn-secondary btn-sm" onclick="keepAsk()">Ask</button>' : ''}`;
window.keepAsk = async () => {
  _kept = await askToKeep({ tapped: true });
  const el = document.getElementById('kept-row'); if (el) el.innerHTML = keptHTML();
  if (_kept !== true) toast(window.isStandalone?.() ? 'The browser said no for now. It decides by how often you use the app.' : 'The browser said no for now. Installing the app usually changes that.');
};

window.openRestore = async () => {
  const list = await copies();
  sheet({ id: 'restore-sheet', title: 'Restore', body: `
  <p class="dim fs14">You see what is in it before anything changes. What you have now is kept as a copy, so you can come back to it here.</p>
  <button class="btn btn-secondary btn-lg w100" style="margin:14px 0 4px" onclick="document.getElementById('import-file').click()">Choose a backup file</button>
  <h3 class="brief-h">On this device</h3>
  ${list.length ? `<div class="copy-list">${list.map((c) => `<div class="snd-row"><div><div class="snd-name">${c.id === 'latest' ? 'Latest' : c.why ? new Date(c.at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : `Start of ${new Date(c.at).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}`}</div><div class="snd-note">${Number(c.workouts) || 0} workouts${c.id === 'latest' ? `. ${new Date(c.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : c.why ? '. Before you restored' : ''}</div></div><button class="btn btn-secondary btn-sm" onclick="restoreCopy('${/^[\w-]+$/.test(c.id) ? c.id : ''}')">Go back</button></div>`).join('')}</div>` : '<p class="dim fs14">None yet. One is kept at the start of each day you open the app, for a week.</p>'}` });
};
window.restoreCopy = async (id) => {
  const c = (await copies()).find((x) => x.id === id);
  if (!c) return;
  if (state.onboarded) ask(c.text); else window.restoreText(c.text);
};

// Reduce a restored backup to the shape this app writes. Unknown top-level
// keys are dropped rather than carried along: `__proto__`, `constructor` and
// `prototype` among them, so nothing in a backup can reach Object.prototype
// even if a future loader stops using spread.
const BACKUP_KEYS = [
  'onboarded', 'profile', 'program', 'currentPhase', 'currentWeek',
  'workoutLog', 'sessions', 'cardioLog', 'nutritionLog', 'bodyLog', 'sleepLog',
  'activityLog', 'achievements', 'prs', 'customExercises', 'streak', 'settings',
  'gymProfiles', 'activeGymId', 'goalProgram', 'heldProgram', 'challenge', 'challengesPast', 'bodyMapTray',
  'bodyMapSel', 'metricDefs', 'metricLog', 'gamify', 'p500',
  // These four were missing — the list said 'fasting', a key the app never
  // writes — so restoring a backup silently dropped the whole fasting history,
  // any fast in progress, HIIT progress and the Overload rotation.
  'fastingLog', 'activeFast', 'hiitState', 'overloadState',
  'exPrefs', 'exNotes', 'exRest', 'savedWorkouts', 'mates', 'people', 'meet', 'recoveryAdj', 'eased', 'hurts', 'burn', 'meals', 'myPlans', 'easyWeek', 'dawn', 'zones', 'dayStart', 'gear', 'coach', 'coachPast', 'play', 'when', 'cycle', 'habits',
];
function sanitizeBackup(parsed) {
  const out = {};
  for (const k of BACKUP_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(parsed, k)) continue;
    out[k] = parsed[k];
  }
  out.prs = pruneIdMap(out.prs);
  out.customExercises = pruneIdMap(out.customExercises);
  for (const [id, ex] of Object.entries(out.customExercises)) {
    const clean = cleanCustomExercise(ex);
    if (clean) out.customExercises[id] = clean; else delete out.customExercises[id];
  }
  out.metricDefs = cleanMetricDefs(out.metricDefs);
  out.metricLog = cleanMetricLog(out.metricLog, out.metricDefs);
  return out;
}

const NOT_OURS = 'That is not a Fitness Forge backup.';
const running = () => ['fitness_forge_active_session', 'fitness_forge_active_run'].some((k) => { try { return !!localStorage.getItem(k); } catch { return false; } });
const when = (t) => new Date(t).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });

// Before anything is replaced: what is in the file, and what is only here.
let _ask = null;
function ask(text) {
  const f = readBackup(text); if (!f) return toast(NOT_OURS, { type: 'danger' });
  const here = counts(state), mine = onlyIn(state, f.state), theirs = onlyIn(f.state, state), both = total(mine) > 0 && total(theirs) > 0, date = f.at || f.last;
  _ask = { text, join: both };
  const lost = inWords(mine, 4), it = Object.values(mine).reduce((a, n) => a + n, 0) === 1 ? 'it' : 'them';
  const say = !total(here) ? 'The app has nothing logged yet.' : !total(mine) ? 'Everything you have here is in it too.' : both ? '' : `It is from before ${lost}. Going back takes ${it} away.`;
  const opt = (v, l, note) => `<button role="radio" aria-checked="${_ask.join === v}" onclick="restoreHow(${v})"><span>${l}<small>${note}</small></span>${_ask.join === v ? '<b aria-hidden="true">✓</b>' : ''}</button>`;
  _ask.pick = () => `<div class="set-pick" role="radiogroup" aria-label="What to keep">${opt(true, 'Bring both together', `Keeps ${lost} from here as well. Plan and settings come from ${mostly(f.state) ? 'the backup' : 'here'}`)}${opt(false, 'Only what is in the backup', `${lost} from here would go`)}</div>`;
  sheet({ id: 'restore-ask', title: 'Restore this backup?', body: `
    <div class="rs-file">${icon('package')}<div><b>${inWords(f.counts, 4) || 'A plan and settings'}</b><span>${[cleanText(f.name, 40), date ? `${f.at ? 'Made' : 'Last workout'} ${when(date)}` : '', f.photos ? `${f.photos} photo${f.photos === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')}</span></div></div>
    ${say ? `<p>${say}</p>` : ''}<div id="rs-how">${both ? _ask.pick() : ''}</div>
    ${total(here) ? '<p class="dim fs13">What you have now is kept as a copy on this device, so you can come back to it.</p>' : ''}`,
    foot: '<button class="btn btn-fire btn-lg w100" id="rs-go" onclick="restoreGo()">Restore</button>', onClose: () => { _ask = null; } });
}
// The plan and settings of whoever has done more with theirs.
const mostly = (other) => (counts(other).workoutLog || 0) >= (counts(state).workoutLog || 0);
window.restoreHow = (v) => { if (!_ask) return; _ask.join = v; document.getElementById('rs-how').innerHTML = _ask.pick(); document.querySelector('#rs-how [aria-checked="true"]')?.focus({ preventScroll: true }); };
window.restoreGo = async () => {
  if (!_ask) return; const { text, join } = _ask, b = document.getElementById('rs-go'); b.disabled = true; b.textContent = 'Restoring';
  if (!await window.restoreText(text, { join }) && b.isConnected) { b.disabled = false; b.textContent = 'Restore'; }
};
window.importData = async (evt) => {
  const file = evt.target.files?.[0];
  let text = ''; try { text = file ? await file.text() : ''; } catch { /* said below */ }
  // Clear the picker, or choosing the same file again fires no change event.
  evt.target.value = '';
  if (file) ask(text);
};

const photoOf = (p) => {
  if (!p || !/^ph_\d{1,16}_\d{1,4}$/.test(p.id) || !/^\d{4}-\d{2}-\d{2}$/.test(p.date) || !['front', 'side', 'back'].includes(p.view) || typeof p.data !== 'string' || p.data.length > 12e6) return null;
  try { const s = atob(p.data); if (!s.startsWith('\xff\xd8\xff')) return null; return { id: p.id, date: p.date, view: p.view, w: Math.min(9999, Math.max(1, Number(p.w) || 1)), h: Math.min(9999, Math.max(1, Number(p.h) || 1)), blob: new Blob([Uint8Array.from(s, (c) => c.charCodeAt(0))], { type: 'image/jpeg' }) }; } catch { return null; }
};
// What is here now is copied first, so a wrong file is not the end of it. True
// when the app is about to start again on it.
window.restoreText = async (text, { join = false } = {}) => {
  const f = readBackup(text); if (!f) { toast(NOT_OURS, { type: 'danger' }); return false; }
  if (running()) { toast('Something is still running. Finish it first, then restore.', { type: 'danger', ms: 6000 }); return false; }
  // A backup is an UNTRUSTED file: it is a thing a user can be sent. Reducing
  // it here means a hostile one is defused before it is stored; the boot scrub
  // in store.js then catches anything an older build left in storage.
  // Workouts from years ago go along with the others, and are parted again below.
  const theirs = sanitizeBackup(f.state), mine = join ? { ...sanitizeBackup(state), sessions: everySession() } : null;
  if (Array.isArray(f.state.older)) { const has = new Set((Array.isArray(theirs.sessions) ? theirs.sessions : []).map((s) => s?.date)); theirs.sessions = [...(Array.isArray(theirs.sessions) ? theirs.sessions : []), ...cleanSessions(f.state.older).filter((s) => !has.has(s.date))]; }
  const next = !join ? theirs : mostly(theirs) ? together(theirs, mine) : together(mine, theirs), cut = Array.isArray(next.sessions) && next.sessions.length > SESSIONS_HERE ? splitOff(next.sessions.filter((s) => s && typeof s === 'object'), Array.isArray(next.workoutLog) ? next.workoutLog : [], SESSIONS_HERE) : null;
  if (cut) { next.sessions = cut.here; next.workoutLog = cut.log; }
  // Notifications are allowed for each phone, so the switch cannot come along.
  if (next.settings && typeof next.settings === 'object') next.settings = { ...next.settings, restNotify: !!next.settings.restNotify && globalThis.Notification?.permission === 'granted' };
  if (state.onboarded && !await keepCopy('restore') && total(counts(state)) && !await sure('This browser cannot keep a copy of what is here now, so this cannot be undone. Restore anyway?', 'Restore')) return false;
  const known = new Map((Array.isArray(next.cardioLog) ? next.cardioLog : []).map((e) => [e?.id, e?.date]));
  const routes = (Array.isArray(f.state.routes) ? f.state.routes : []).slice(0, 3000).map((x) => ({ id: Number(x?.id), date: String(x?.date || '').slice(0, 40), route: cleanRoute(x?.route) })).filter((x) => Number.isFinite(x.id) && x.route && known.get(x.id) === x.date);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { toast('There is not enough room to restore that.', { type: 'danger' }); return false; }
  await putRoutes(routes);
  let lost = 0; const sets = cut && !await putSets(cut.over) ? cut.over.length : 0;
  if (f.photos) {
    let have = new Set(); try { have = new Set(await vault('photos', 'readonly', (s) => s.getAllKeys())); } catch { /* counted below */ }
    for (const x of f.state.photos.slice(0, 1000)) { if (have.has(x?.id)) continue; const p = photoOf(x); try { if (!p) throw 0; await vault('photos', 'readwrite', (s) => s.put(p)); } catch { lost++; } }
  }
  try { sessionStorage.setItem('forge_back', JSON.stringify({ lost, sets })); if (f.at && !join) localStorage.setItem('forge_last_export', Math.min(f.at, Date.now())); } catch { /* only said */ }
  window.location.reload();
  return true;
};
// Said once the app has started on it.
function sayBack() {
  let b = null; try { b = JSON.parse(sessionStorage.getItem('forge_back')); sessionStorage.removeItem('forge_back'); } catch { return; }
  if (!b) return;
  const n = Number(b.lost) || 0; toast(`${inWords(counts(state), 2) || 'Your plan'} ${total(counts(state)) === 1 ? 'is' : 'are'} here${n ? `. ${n} photo${n === 1 ? '' : 's'} could not be kept` : ''}`.replace(/^Your plan are/, 'Your plan is'), { type: n ? 'danger' : 'green', ms: 6000 });
  if (Number(b.sets) > 0) toast(`The sets of ${Number(b.sets)} older workouts could not be kept in this browser. Their totals are here.`, { type: 'danger', ms: 8000 });
}

// ── AT START ────────────────────────────────────────────────────────────────
// Called once the app knows whether it has anyone's data. Data gone but a copy
// still here means the main store was lost, not that someone is new.
export async function guard() {
  if (state.onboarded) sayBack();
  if (state.onboarded) { shelveRoutes(); loadOlder().then(() => tidy(0)); askToKeep().then((k) => { _kept = k; }); await keepCopy(); await keepCopy('latest'); return; }
  const c = (await copies())[0];
  if (!c || localStorage.getItem(KEY)) return;
  sheet({ id: 'rescue-sheet', title: 'Your training is still here', body: `<p>This browser lost the app’s main data, but a copy from ${ago(c.at)} with ${Number(c.workouts) || 0} workouts was kept.</p>`, foot: `<button class="btn btn-fire btn-lg w100" onclick="restoreCopy('${/^[\w-]+$/.test(c.id) ? c.id : ''}')">Bring it back</button>` });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && state.onboarded) keepCopy('latest'); });
window.addEventListener('forge:session-saved', () => { keepCopy('latest'); });
