// ═══════════════════════════════════════════
//   FITNESS FORGE — Keeping what is yours
//   Everything lives in this browser, so this file does what a page can to
//   keep it there: asks the browser not to clear it, keeps a copy of each of
//   the last days in a second store, and makes backing up one tap. Progress
//   photos use the same store (photos.js), and so do the maps of all but the
//   newest activities. Nothing here talks to a server.
// ═══════════════════════════════════════════

import { state, save, ROUTES_HERE } from '../store.js';
import { cleanRoute } from '../engine/past.js';
import { sheet, toast } from './ui.js';
import { deliver } from './photo-share.js';

const KEY = 'fitness_forge_v1';

// ── THE SECOND STORE ────────────────────────────────────────────────────────
let _db = null;
function open() {
  if (_db) return _db;
  _db = new Promise((ok, no) => {
    const r = indexedDB.open('forge_vault', 2);
    r.onupgradeneeded = () => { for (const n of ['copies', 'photos', 'routes']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); };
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
export async function emptyVault() { _routes = null; for (const n of ['copies', 'photos', 'routes']) await vault(n, 'readwrite', (s) => s.clear()).catch(() => {}); window.dispatchEvent(new CustomEvent('forge:photos-gone')); }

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
    const all = ((await vaultAll('copies')) || []).filter((c) => c.id !== 'latest'), id = why === 'latest' ? 'latest' : why ? `before-${Date.now()}` : today();
    if (!why && all.some((c) => c.id === id)) return true;
    await vault('copies', 'readwrite', (s) => s.put({ id, at: Date.now(), why, workouts: count(state), text }));
    if (why === 'latest') return true;
    const old = (l, n) => l.sort((a, b) => b.at - a.at).slice(n), drop = [...old(all.filter((c) => !c.why), 6), ...old(all.filter((c) => c.why), 2)];
    for (const c of drop) await vault('copies', 'readwrite', (s) => s.delete(c.id));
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
export async function backUp() {
  const far = (state.cardioLog || []).filter((e) => e?.routeKept);
  if (far.length) await loadRoutes();
  const routes = far.map((e) => ({ id: e.id, date: e.date, route: routeOf(e) })).filter((x) => x.route);
  const ok = await deliver(new Blob([JSON.stringify(routes.length ? { ...state, routes } : state)], { type: 'application/json' }), `fitness-forge-backup-${today()}.json`);
  if (!ok) return false;
  if (routes.length < far.length) toast(`Backed up without ${far.length - routes.length} older map${far.length - routes.length === 1 ? '' : 's'}, which this browser no longer has.`, { type: 'danger', ms: 6000 });
  try { localStorage.setItem('forge_last_export', Date.now()); } catch { /* the file is what matters */ }
  window.refreshCurrentPage?.();
  return true;
}
window.exportData = backUp;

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
export function keepCardHTML() {
  const last = lastBackup();
  if (_kept === undefined) isKept().then((k) => { _kept = k; const el = document.getElementById('kept-row'); if (el) el.innerHTML = keptHTML(); });
  return `
<div class="card mb24" id="keep-card" style="margin-bottom:24px">
  <div class="sec-head" style="margin-bottom:6px">Your data</div>
  <p class="dim fs13">It lives only in this browser. There is no account and no copy anywhere else unless you make one.</p>
  <div class="snd-row" id="kept-row">${keptHTML()}</div>
  <div class="snd-row"><div><div class="snd-name">Backup file</div><div class="snd-note" id="last-export-label">${last ? `Last made ${ago(last)}` : 'None made yet'}${window.isIOS?.() ? '. Choose Save to Files to keep it in iCloud' : ''}</div></div><button class="btn btn-secondary btn-sm" onclick="exportData()">Back up</button></div>
  <div class="snd-row"><div><div class="snd-name">Go back</div><div class="snd-note">From a backup file, or to an earlier day kept on this device</div></div><button class="btn btn-secondary btn-sm" onclick="openRestore()">Restore</button></div>
  <input type="file" id="import-file" accept=".json,application/json" hidden onchange="importData(event)">
  ${inSafariTab() ? '<p class="keep-note">Safari can clear a site you have not opened for a week. Adding the app to your Home Screen avoids that, but it starts empty there: back up first, then open it from the Home Screen and restore the file.</p>' : ''}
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
  <p class="dim fs14">Restoring replaces everything in the app. What you have now is kept as a copy first, so you can come back to it here.</p>
  <button class="btn btn-secondary btn-lg w100" style="margin:14px 0 4px" onclick="document.getElementById('import-file').click()">Choose a backup file</button>
  <h3 class="brief-h">On this device</h3>
  ${list.length ? `<div class="copy-list">${list.map((c) => `<div class="snd-row"><div><div class="snd-name">${c.id === 'latest' ? 'Latest' : c.why ? new Date(c.at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : `Start of ${new Date(c.at).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}`}</div><div class="snd-note">${Number(c.workouts) || 0} workouts${c.id === 'latest' ? `. ${new Date(c.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : c.why ? '. Before you restored' : ''}</div></div><button class="btn btn-secondary btn-sm" onclick="restoreCopy('${/^[\w-]+$/.test(c.id) ? c.id : ''}')">Go back</button></div>`).join('')}</div>` : '<p class="dim fs14">None yet. One is kept at the start of each day you open the app, for a week.</p>'}` });
};
window.restoreCopy = async (id) => {
  const c = (await copies()).find((x) => x.id === id);
  if (c) window.restoreText?.(c.text);
};

// ── AT START ────────────────────────────────────────────────────────────────
// Called once the app knows whether it has anyone's data. Data gone but a copy
// still here means the main store was lost, not that someone is new.
export async function guard() {
  if (state.onboarded) { shelveRoutes(); askToKeep().then((k) => { _kept = k; }); await keepCopy(); await keepCopy('latest'); return; }
  const c = (await copies())[0];
  if (!c || localStorage.getItem(KEY)) return;
  sheet({ id: 'rescue-sheet', title: 'Your training is still here', body: `<p>This browser lost the app’s main data, but a copy from ${ago(c.at)} with ${Number(c.workouts) || 0} workouts was kept.</p>`, foot: `<button class="btn btn-fire btn-lg w100" onclick="restoreCopy('${/^[\w-]+$/.test(c.id) ? c.id : ''}')">Bring it back</button>` });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && state.onboarded) keepCopy('latest'); });
window.addEventListener('forge:session-saved', () => { keepCopy('latest'); });
