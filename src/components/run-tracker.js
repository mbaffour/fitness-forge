// ═══════════════════════════════════════════
//   FITNESS FORGE — Activity Tracker (Train → Activity Tracker)
// ═══════════════════════════════════════════
//
// Pick the activity (run, walk, hike or ride) and the goal — a distance
// (400 m … half marathon, ride distances, or your own),
// a time, or an open run — and how it is measured: phone GPS outdoors, laps on
// a track, or a treadmill's belt speed. Start, and it shows distance, time and
// pace live, calls out splits, stops at the goal with the exact crossing time,
// and saves the run to the Cardio log with its splits and route. A run can be
// shown on an OpenStreetMap map (opt-in: the tiles are third-party requests)
// and exported as GPX or TCX for Strava, Garmin Connect and the like.
//
// The maths (GPS filtering, crossings, laps, belt integration, bests) is in
// engine/run-tracker.js and unit-tested. This file is the screen and the
// device plumbing: geolocation, wake lock, voice, and a draft so a reload or a
// killed tab does not lose the run.

import { state, save, addCardioEntry, distUnitLabel, localDateStr } from '../store.js';
import * as T from '../engine/run-tracker.js';
import { fmtTime, parseTime } from '../engine/project500.js';
import { pageHeader, segGroup, sectionHead, toast } from './ui.js';
import { cue, acquireWakeLock, releaseWakeLock, fxBurst, reducedMotion } from './feedback.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const KM = 1000, MI = T.M_PER_MI;
const imperial = () => distUnitLabel() !== 'km';
const unitM = () => (imperial() ? MI : KM);
const u = () => distUnitLabel();
const fmtDist = (m, dp = 2) => (m / unitM()).toFixed(dp);
const fmtPace = (secPerM) => (secPerM > 0 && Number.isFinite(secPerM) && secPerM * unitM() < 3600 ? `${fmtTime(secPerM * unitM())}/${u()}` : '—');
const speedUnit = () => (imperial() ? 'mph' : 'km/h');
const toMps = (v) => (Number(v) || 0) * unitM() / 3600;
const fromMps = (mps) => Math.round((mps * 3600 / unitM()) * 10) / 10;

// ── SETTINGS (persisted in settings.run) ─────────────────────────────────────
const SOURCES = [{ id: 'gps', label: '📍 GPS' }, { id: 'track', label: '🏟 Track laps' }, { id: 'treadmill', label: '🏃 Treadmill' }];
const GOALS = [{ id: 'distance', label: 'Distance' }, { id: 'time', label: 'Time' }, { id: 'open', label: 'Open run' }];
function cfg() {
  const c = state.settings.run && typeof state.settings.run === 'object' ? state.settings.run : {};
  if (!T.ACTIVITIES.some((a) => a.id === c.activity)) c.activity = 'run';
  const act = T.activityOf(c.activity);
  if (!act.sources.includes(c.source)) c.source = 'gps';
  if (!GOALS.some((g) => g.id === c.goal)) c.goal = 'distance';
  if (!T.distancesFor(c.activity).some((d) => d.id === c.dist) && c.dist !== 'custom') c.dist = c.activity === 'ride' ? 'r10mi' : '1mi';
  if (!(c.customM > 50 && c.customM < 100000)) c.customM = 3000;
  if (!(c.timeSec >= 60 && c.timeSec <= 6 * 3600)) c.timeSec = 1200;
  if (!(c.lapM >= 100 && c.lapM <= 2000)) c.lapM = 400;
  if (!(c.speed > 0 && c.speed <= 12)) c.speed = 3.0;          // m/s, ≈ 6.7 mph
  if (!(Number.isFinite(c.incline) && c.incline >= -3 && c.incline <= 40)) c.incline = 0;
  if (c.mapTiles !== true && c.mapTiles !== false) c.mapTiles = null;   // null = not asked yet
  if (!['none', 'pace', 'best'].includes(c.pacing)) c.pacing = 'none';
  if (!(c.paceSec > 60 && c.paceSec < 3600)) c.paceSec = null;  // per display unit
  c.voice = c.voice !== false;
  c.autoFinish = c.autoFinish !== false;
  state.settings.run = c;
  return c;
}
function goalOf(c) {
  if (c.goal === 'time') return { kind: 'time', sec: c.timeSec };
  if (c.goal === 'open') return { kind: 'open' };
  if (c.dist === 'custom') return { kind: 'distance', m: c.customM, id: null };
  const d = T.distancesFor(c.activity).find((x) => x.id === c.dist);
  return { kind: 'distance', m: d.m, id: d.id };
}
const goalLabel = (g, act = 'run') => (g.kind === 'time' ? `${Math.round(g.sec / 60)} min` : g.kind === 'open' ? `Open ${T.activityOf(act).label.toLowerCase()}` : g.id && T.ALL_DISTANCES.some((d) => d.id === g.id) ? T.ALL_DISTANCES.find((d) => d.id === g.id).label : `${fmtDist(g.m)} ${u()}`);
// Pace for feet, speed for wheels.
const rateOf = (act, secPerM) => (T.activityOf(act).show === 'speed' ? (secPerM > 0 && Number.isFinite(secPerM) ? `${fromMps(1 / secPerM).toFixed(1)} ${speedUnit()}` : '—') : fmtPace(secPerM));
const actOfEntry = (e) => T.activityOf(e?.activity || (e?.type === 'bike' ? 'ride' : e?.type)).id;
function bestsNow() { return T.bests(state.cardioLog); }

// ── RUN STATE ────────────────────────────────────────────────────────────────
let RUN = null;           // engine run
let META = null;          // { cfg snapshot, best, target secPerM, startedISO, saved }
let PHASE = 'setup';      // setup | locating | countdown | running | done
let GPS = { watch: null, acc: null, err: null, fixes: 0 };
let _iv = null, _cdEnd = 0, _lastDraft = 0;
let VIEW = null;          // id of a saved run being viewed (setup phase only)
const DRAFT = 'fitness_forge_active_run';

function saveDraft(force = false) {
  if (!RUN || (!force && Date.now() - _lastDraft < 5000)) return;
  _lastDraft = Date.now();
  try { localStorage.setItem(DRAFT, JSON.stringify({ v: 1, run: RUN, meta: META, phase: PHASE })); } catch { /* storage full — the save banner covers it */ }
}
function clearDraft() { try { localStorage.removeItem(DRAFT); } catch { /* nothing */ } }
(function restore() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch { d = null; }
  const r = d?.run;
  if (!r || typeof r !== 'object' || !Number.isFinite(r.t0) || Date.now() - r.t0 > 6 * 3600 * 1000 || !['gps', 'track', 'treadmill'].includes(r.source)) { clearDraft(); return; }
  if (!Array.isArray(r.route) || !Array.isArray(r.splits) || !Array.isArray(r.hist) || !Array.isArray(r.laps)) { clearDraft(); return; }
  // The goal drives labels: only accept one the engine could have made.
  const g = r.goal || {};
  r.goal = g.kind === 'time' && g.sec > 0 ? { kind: 'time', sec: +g.sec } : g.kind === 'distance' && g.m > 0 ? { kind: 'distance', m: +g.m, id: T.DISTANCES.some((x) => x.id === g.id) ? g.id : null } : { kind: 'open' };
  const m = d.meta && typeof d.meta === 'object' ? d.meta : {};
  RUN = r;
  if (!T.ACTIVITIES.some((a) => a.id === r.activity)) r.activity = 'run';
  META = { source: r.source, activity: r.activity, goal: r.goal, voice: !!m.voice, best: Number.isFinite(m.best) ? m.best : null, target: Number.isFinite(m.target) ? m.target : null,
           lapM: r.lapM, startedISO: Number.isFinite(Date.parse(m.startedISO)) ? m.startedISO : new Date(r.t0).toISOString(), saved: !!m.saved };
  PHASE = r.finish ? 'done' : 'running';
  if (PHASE === 'running') setTimeout(() => { startLoop(); if (RUN.source === 'gps') watchGPS(); acquireWakeLock(); }, 0);
})();

// ── DEVICE: GPS, VOICE ───────────────────────────────────────────────────────
function watchGPS() {
  if (GPS.watch != null) return;
  if (!('geolocation' in navigator)) { GPS.err = 'This browser has no location access. Use Track laps or Treadmill.'; return paint(); }
  GPS.err = null;
  GPS.watch = navigator.geolocation.watchPosition(onFix, (e) => {
    GPS.err = e.code === 1 ? 'Location is blocked for this site. Allow it in your browser settings, or use Track laps.' : e.code === 3 ? 'Still looking for GPS — head outside, away from tall buildings.' : 'GPS is unavailable right now.';
    paint();
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
}
function stopGPS() { if (GPS.watch != null) { try { navigator.geolocation.clearWatch(GPS.watch); } catch { /* gone */ } } GPS.watch = null; }
function onFix(pos) {
  const c = pos?.coords; if (!c) return;
  GPS.acc = c.accuracy; GPS.fixes++; GPS.err = null;
  if (PHASE === 'locating' && c.accuracy <= 25) beginCountdown();
  if (PHASE === 'running' && RUN) handle(T.addFix(RUN, { lat: c.latitude, lon: c.longitude, acc: c.accuracy, alt: c.altitude ?? NaN, t: Date.now() }));
  paint();
}
function say(text) {
  if (!META?.voice || !('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); const s = new SpeechSynthesisUtterance(text); s.rate = 1.05; speechSynthesis.speak(s); } catch { /* no voice */ }
}
const spoken = (sec) => { const s = Math.round(sec), m = Math.floor(s / 60), r = s % 60; return `${m ? `${m} minute${m === 1 ? '' : 's'} ` : ''}${r} second${r === 1 ? '' : 's'}`; };

// ── LIFECYCLE ────────────────────────────────────────────────────────────────
function begin() {
  const c = cfg();
  const goal = goalOf(c);
  const best = goal.kind === 'distance' && goal.id ? bestsNow()[T.bestKey(goal.id, c.source, c.activity)] : null;
  const target = T.activityOf(c.activity).show === 'speed' ? null : c.pacing === 'pace' && c.paceSec ? c.paceSec / unitM() : c.pacing === 'best' && best && goal.kind === 'distance' ? best.sec / goal.m : null;
  META = { source: c.source, activity: c.activity, goal, voice: c.voice, best: best ? best.sec : null, target, lapM: c.lapM, startedISO: null, saved: false };
  RUN = null;
  if (c.source === 'gps') { PHASE = 'locating'; watchGPS(); if (GPS.acc != null && GPS.acc <= 25) beginCountdown(); }
  else beginCountdown();
  acquireWakeLock();
  say(' ');                     // unlock speech on this tap (iOS needs a gesture)
  render();
}
function beginCountdown() {
  if (PHASE === 'countdown' || PHASE === 'running') return;
  PHASE = 'countdown'; _cdEnd = Date.now() + 3000;
  cue('tick'); startLoop(); render();
}
function startRun() {
  const c = cfg();
  const now = Date.now();
  RUN = T.createRun({ source: META.source, activity: META.activity, goal: META.goal, splitM: META.source === 'track' ? META.lapM : T.splitFor(META.goal, imperial(), META.activity), lapM: META.lapM,
                      speedMps: META.source === 'treadmill' ? c.speed : 0, incline: META.source === 'treadmill' ? c.incline : 0, autoFinish: c.autoFinish, now });
  META.startedISO = new Date(now).toISOString();
  PHASE = 'running';
  cue('go'); say('Go');
  saveDraft(true); render();
}
function startLoop() {
  clearInterval(_iv);
  _iv = setInterval(tick, 250);
}
function tick() {
  if (PHASE === 'countdown' && Date.now() >= _cdEnd) startRun();
  if (PHASE === 'countdown') { const n = Math.ceil((_cdEnd - Date.now()) / 1000); if (n !== tick._n) { tick._n = n; if (n > 0) cue('tick'); } }
  if (PHASE === 'running' && RUN) {
    const now = Date.now();
    if (RUN.source === 'treadmill') handle(T.treadmillTick(RUN, now));
    handle(T.checkTime(RUN, now));
    saveDraft();
  }
  paint();
}
function handle(events) {
  for (const ev of events || []) {
    if (ev.type === 'split') {
      const st = T.splitTimes(RUN); const last = st[st.length - 1];
      cue('milestone');
      say(`${fmtDist(ev.d, ev.d % unitM() === 0 ? 0 : 2)} ${imperial() ? 'miles' : 'kilometres'}. ${spoken(ev.e)}. Split ${spoken(last)}.`);
      flash();
    }
    if (ev.type === 'finish') finish(true);
  }
}
function finish(auto, at = Date.now()) {
  if (!RUN) return;
  if (!auto) T.finishNow(RUN, at);
  PHASE = 'done';
  clearInterval(_iv); stopGPS(); releaseWakeLock(); titleMirror(null); mini(null);
  const r = T.result(RUN);
  const pr = isPR(r);
  cue(pr ? 'pr' : 'finish');
  say(`Finished. ${r.distM >= 100 ? `${fmtDist(r.distM)} ${imperial() ? 'miles' : 'kilometres'} in ` : ''}${spoken(r.sec)}.${pr ? ' A new best.' : ''}`);
  saveDraft(true); render();
  setTimeout(() => { const el = document.querySelector('.rt-done-time'); if (el && !reducedMotion()) fxBurst(el, { kind: pr ? 'confetti' : 'sparks', count: pr ? 80 : 30 }); }, 120);
}
function isPR(r) {
  if (!RUN || META.goal.kind !== 'distance' || !META.goal.id || !r.goalDone) return false;
  return META.best == null || r.sec < META.best;
}
function reset() {
  clearInterval(_iv); stopGPS(); releaseWakeLock(); titleMirror(null); mini(null);
  RUN = null; META = null; PHASE = 'setup'; VIEW = null; clearDraft();
}

// ── RENDER ───────────────────────────────────────────────────────────────────
export function renderRunTracker() {
  return `${pageHeader('Activity Tracker', { eyebrow: 'Train', sub: 'Run, walk, hike or ride — a distance, a time or open, measured by GPS, track laps or a treadmill' })}
<div id="rt-root">${rootHTML()}</div>`;
}
function rootHTML() {
  if (PHASE === 'setup') { const e = VIEW != null ? viewEntry() : null; if (VIEW != null && !e) VIEW = null; return e ? viewHTML(e) : setupHTML(); }
  return PHASE === 'done' ? doneHTML() : runHTML();
}
function render() { const el = document.getElementById('rt-root'); if (el) el.innerHTML = rootHTML(); paint(); mountMaps(); }
export function scheduleRunPage() { setTimeout(() => { mini(null); paint(); mountMaps(); }, 0); }
const viewEntry = () => (state.cardioLog || []).find((e) => e && e.id === VIEW && e.timeSec > 0) || null;

function setupHTML() {
  const c = cfg();
  const goal = goalOf(c);
  const B = bestsNow();
  const act = T.activityOf(c.activity);
  const best = goal.kind === 'distance' && goal.id ? B[T.bestKey(goal.id, c.source, c.activity)] : null;
  const plan = c.source === 'track' && goal.kind === 'distance' ? T.trackPlan(goal.m, c.lapM) : null;
  const tracked = (state.cardioLog || []).filter((e) => e && ['gps', 'track', 'treadmill'].includes(e.source) && e.timeSec > 0);
  const recent = tracked.slice(0, 6);
  const routes = tracked.filter((e) => Array.isArray(e.route) && e.route.length > 1);
  return `
<div class="card rt-setup">
  <div class="label">Activity</div>
  ${segGroup(T.ACTIVITIES.map((a) => ({ id: a.id, label: `${a.icon} ${a.label}` })), c.activity, "rtSet('activity','%')")}
  <div class="label">Measured by</div>
  ${segGroup(SOURCES.filter((x) => act.sources.includes(x.id)), c.source, "rtSet('source','%')")}
  <div class="label">Goal</div>
  ${segGroup(GOALS.map((g) => (g.id === 'open' ? { ...g, label: `Open ${act.label.toLowerCase()}` } : g)), c.goal, "rtSet('goal','%')")}
  ${c.goal === 'distance' ? `<div class="rt-chips">${T.distancesFor(c.activity).map((d) => { const b = B[T.bestKey(d.id, c.source, c.activity)]; return `<button class="rt-chip ${c.dist === d.id ? 'is-on' : ''}" onclick="rtSet('dist','${d.id}')"><b>${esc(d.label)}</b>${b ? `<span class="mono fs10">best ${fmtTime(b.sec)}</span>` : ''}</button>`; }).join('')}
    <button class="rt-chip ${c.dist === 'custom' ? 'is-on' : ''}" onclick="rtSet('dist','custom')"><b>Custom</b></button></div>
    ${c.dist === 'custom' ? `<label class="rt-field">Distance (${u()})<input id="rt-custom" class="p5-in" type="number" inputmode="decimal" step="0.01" min="0.05" value="${fmtDist(c.customM)}" onchange="rtCustom(this.value)"></label>` : ''}` : ''}
  ${c.goal === 'time' ? `<div class="rt-chips">${T.TIMES.map((s) => `<button class="rt-chip ${c.timeSec === s ? 'is-on' : ''}" onclick="rtSet('timeSec',${s})"><b>${s / 60} min</b></button>`).join('')}</div>
    <label class="rt-field">Or minutes<input class="p5-in" type="number" inputmode="numeric" min="1" max="360" value="${Math.round(c.timeSec / 60)}" onchange="rtSet('timeSec', Math.round(this.value*60))"></label>` : ''}
  ${c.source === 'track' ? `<label class="rt-field">Lap length (m)<input class="p5-in" type="number" inputmode="numeric" min="100" max="2000" value="${c.lapM}" onchange="rtSet('lapM', +this.value)"></label>
    ${plan ? `<p class="muted fs12">${plan.extra ? `${esc(goalLabel(goal))} = ${plan.laps} lap${plan.laps === 1 ? '' : 's'} + <b>${plan.extra} m</b> past the start line. Tap <b>Lap</b> each time you pass the line and <b>Finish</b> at the mark.` : `${esc(goalLabel(goal))} = exactly ${plan.laps} lap${plan.laps === 1 ? '' : 's'} — the last Lap tap finishes it.`}</p>` : '<p class="muted fs12">Tap <b>Lap</b> each time you pass the line.</p>'}` : ''}
  ${c.source === 'treadmill' ? `<div class="rt-speed"><span class="label">Belt speed</span><button class="btn btn-ghost btn-sm" onclick="rtSpeedSet(-0.1)" aria-label="Slower">−</button><b class="mono">${fromMps(c.speed)} ${speedUnit()}</b><button class="btn btn-ghost btn-sm" onclick="rtSpeedSet(0.1)" aria-label="Faster">＋</button></div>
    <div class="rt-speed"><span class="label">Incline</span><button class="btn btn-ghost btn-sm" onclick="rtInclineSet(-0.5)" aria-label="Less incline">−</button><b class="mono">${c.incline.toFixed(1)}%</b><button class="btn btn-ghost btn-sm" onclick="rtInclineSet(0.5)" aria-label="More incline">＋</button></div>
    <p class="muted fs12">Distance is worked out from the belt speed, so change speed and incline here whenever you change them on the machine. If the machine shows a different distance at the end, you can correct the run to match it.</p>` : ''}
  ${c.goal === 'distance' && act.show === 'pace' ? `<div class="label">Pacing</div>
  ${segGroup([{ id: 'none', label: 'None' }, { id: 'pace', label: 'Target pace' }, ...(best ? [{ id: 'best', label: `Race my best (${fmtTime(best.sec)})` }] : [])], c.pacing === 'best' && !best ? 'none' : c.pacing, "rtSet('pacing','%')")}
  ${c.pacing === 'pace' ? `<label class="rt-field">Target pace (m:ss per ${u()})<input class="p5-in" placeholder="7:30" value="${c.paceSec ? fmtTime(c.paceSec) : ''}" onchange="rtPace(this.value)"></label>` : ''}` : ''}
  <div class="rt-opts">
    <label class="p5-check"><input type="checkbox" ${c.voice ? 'checked' : ''} onchange="rtSet('voice', this.checked)"> Speak splits</label>
    ${c.goal !== 'open' ? `<label class="p5-check"><input type="checkbox" ${c.autoFinish ? 'checked' : ''} onchange="rtSet('autoFinish', this.checked)"> Stop at the goal</label>` : ''}
    ${c.source === 'gps' ? `<label class="p5-check"><input type="checkbox" ${c.mapTiles ? 'checked' : ''} onchange="rtSet('mapTiles', this.checked)"> Show routes on an OpenStreetMap map</label>` : ''}
  </div>
  <button class="btn btn-fire btn-lg rt-start" onclick="rtStart()">▶ Start ${esc(goal.kind === 'open' ? goalLabel(goal, c.activity) : `${goalLabel(goal)} ${act.label.toLowerCase()}`)}</button>
  ${c.source === 'gps' ? `<p class="muted fs11">GPS distance is an estimate — usually within 1–3%. Keep the app open with the screen on: phones pause GPS for web apps when the screen locks.${act.sources.includes('track') ? ' For an exact time, use a measured track and lap taps.' : ''}</p>` : ''}
</div>
${Object.keys(B).length ? `${sectionHead('Your bests')}<div class="card rt-bests">${Object.entries(B).map(([k, b]) => { const [id, src, a] = k.split(':'); const A = T.activityOf(a || 'run'); return `<div><span class="label">${A.icon} ${esc(T.ALL_DISTANCES.find((d) => d.id === id)?.label || id)} · ${srcLabel(src)}</span><b class="mono">${fmtTime(b.sec)}</b></div>`; }).join('')}</div>` : ''}
${routes.length ? `${sectionHead(routes.length > 1 ? 'Your heatmap' : 'Your route')}<div class="card rt-heat">${mapBlock(routes.map((e) => e.route), `${routes.length} route${routes.length === 1 ? '' : 's'}`, { heat: routes.length > 1 })}
  <div class="rt-heat-foot"><span class="muted fs12">${routes.length} route${routes.length === 1 ? '' : 's'} · the 20 most recent GPS activities keep theirs</span><button class="btn btn-secondary btn-sm" onclick="rtPhoto('heat')">📷 Put it on a photo</button></div></div>` : ''}
${recent.length ? `${sectionHead('Recent tracked runs')}<div class="card rt-recent">${recent.map((e) => `<button class="rt-recent-row" onclick="rtView(${Number(e.id) || 0})" aria-label="Open this activity: map, splits and export"><span>${T.activityOf(actOfEntry(e)).icon} ${esc(localDateStr(new Date(e.date)))}</span><span class="mono">${fmtDist(entryDistM(e))} ${u()}</span><span class="mono">${fmtTime(e.timeSec)}</span><span class="muted fs11">${e.source === 'gps' ? (e.route ? '🗺' : '📍') : e.source === 'track' ? '🏟' : '⚙'} ›</span></button>`).join('')}</div>` : ''}`;
}
const entryDistM = (e) => (Number(e.distM) > 0 ? Number(e.distM) : (Number(e.distanceMiles) || 0) * MI);
const srcLabel = (s) => (s === 'gps' ? 'GPS' : s === 'track' ? 'track' : 'treadmill');
const runName = (goal, source, act = 'run') => `${goal && goal.kind !== 'open' ? `${goalLabel(goal)} ` : ''}${T.activityOf(act).label.toLowerCase()}${source === 'treadmill' ? ' (treadmill)' : source === 'track' ? ' (track)' : ''}`;
const climbTxt = (m) => (imperial() ? `${Math.round(m * 3.28084)} ft` : `${Math.round(m)} m`);

function runHTML() {
  const g = META?.goal || { kind: 'open' };
  const track = META?.source === 'track', tread = META?.source === 'treadmill';
  return `
<div class="card rt-run" id="rt-run">
  <div class="rt-top"><span class="label">${T.activityOf(META?.activity).icon} ${esc(goalLabel(g, META?.activity))} · ${META?.source === 'gps' ? 'GPS' : track ? 'track' : 'treadmill'}</span><span class="rt-gps mono fs11" id="rt-gps"></span></div>
  <div class="rt-dial">
    <svg viewBox="0 0 240 240" class="rt-ring" aria-hidden="true"><circle cx="120" cy="120" r="108" class="it-track"/><circle cx="120" cy="120" r="108" class="rt-arc" transform="rotate(-90 120 120)" style="stroke-dasharray:${(2 * Math.PI * 108).toFixed(1)};stroke-dashoffset:${(2 * Math.PI * 108).toFixed(1)}"/></svg>
    <div class="rt-dial-in">
      <div class="rt-state label" id="rt-state"></div>
      <div class="rt-dist mono" id="rt-dist">0.00</div><div class="label">${u()}</div>
      <div class="rt-time mono" id="rt-time">0:00</div>
    </div>
  </div>
  <div class="rt-stats">
    <div><span class="label">${T.activityOf(META?.activity).show === 'speed' ? 'Speed now' : 'Pace now'}</span><b class="mono" id="rt-pace">—</b></div>
    <div><span class="label">Average</span><b class="mono" id="rt-avg">—</b></div>
    <div><span class="label" id="rt-vs-l">${META?.target ? 'Vs target' : g.kind === 'distance' ? 'To go' : g.kind === 'time' ? 'Time left' : 'Splits'}</span><b class="mono" id="rt-vs">—</b></div>
  </div>
  <div class="rt-controls">
    ${track ? '<button class="btn btn-fire btn-lg rt-lap" onclick="rtLap()">⟳ Lap</button>' : ''}
    ${tread ? `<div class="rt-speed"><button class="btn btn-ghost btn-sm" onclick="rtSpeed(-0.1)" aria-label="Slower">−</button><b class="mono" id="rt-belt">${fromMps(RUN?.speed?.mps || cfg().speed)} ${speedUnit()}</b><button class="btn btn-ghost btn-sm" onclick="rtSpeed(0.1)" aria-label="Faster">＋</button></div>
    <div class="rt-speed"><button class="btn btn-ghost btn-sm" onclick="rtIncline(-0.5)" aria-label="Less incline">−</button><b class="mono" id="rt-incl">${(RUN?.incline ?? cfg().incline).toFixed(1)}%</b><button class="btn btn-ghost btn-sm" onclick="rtIncline(0.5)" aria-label="More incline">＋</button></div>` : ''}
    <button class="btn btn-ghost" id="rt-pause" onclick="rtPause()">⏸ Pause</button>
    ${PHASE === 'running' ? `<button class="btn btn-secondary" data-hold="rtFinish" data-hold-ask="Finish now?" data-hold-yes="Finish">■ Hold to finish</button>
    <button class="btn btn-danger btn-sm" data-hold="rtDiscard" data-hold-ask="Discard without saving?" data-hold-yes="Discard">Hold to discard</button>` : '<button class="btn btn-secondary" onclick="rtCancel()">✕ Cancel</button>'}
  </div>
  <div class="rt-splits" id="rt-splits"></div>
</div>`;
}

// Live values — written into the existing nodes, never a re-render, so a
// tap on Lap never lands on a button that has just been replaced.
function paint() {
  const now = Date.now();
  if (PHASE === 'running' && RUN) {
    const e = T.elapsed(RUN, now);
    const paused = RUN.pausedAt != null;
    const g = RUN.goal;
    titleMirror(`${fmtDist(RUN.dist)} ${u()} · ${fmtTime(e)}`);
    mini({ txt: `${T.activityOf(RUN.activity).icon} ${fmtDist(RUN.dist)} ${u()} · ${fmtTime(e)}` });
    const root = document.getElementById('rt-run');
    if (!root) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; };
    set('rt-dist', fmtDist(RUN.dist));
    set('rt-time', fmtTime(e));
    set('rt-state', paused ? 'Paused' : RUN.source === 'gps' && RUN.fixes.used === 0 ? 'Move to start…' : 'Running');
    set('rt-pace', rateOf(RUN.activity, T.currentPace(RUN, now)));
    set('rt-avg', RUN.dist > 20 ? rateOf(RUN.activity, e / RUN.dist) : '—');
    if (META.target) { const v = T.vsTarget(RUN, now, META.target); set('rt-vs', v == null ? '—' : `${v >= 0 ? '+' : '−'}${fmtTime(Math.abs(v))} ${v >= 0 ? 'ahead' : 'behind'}`); root.dataset.vs = v == null ? '' : v >= 0 ? 'ahead' : 'behind'; }
    else if (g.kind === 'distance') set('rt-vs', `${fmtDist(Math.max(0, g.m - RUN.dist))} ${u()}`);
    else if (g.kind === 'time') set('rt-vs', fmtTime(Math.max(0, g.sec - e)));
    else set('rt-vs', String(RUN.splits.length));
    const frac = g.kind === 'distance' ? RUN.dist / g.m : g.kind === 'time' ? e / g.sec : (RUN.dist % unitM()) / unitM();
    const arc = root.querySelector('.rt-arc'); const C = 2 * Math.PI * 108;
    if (arc) arc.style.strokeDashoffset = String(C * (1 - Math.max(0, Math.min(1, frac))));
    root.classList.toggle('is-paused', paused);
    const pb = document.getElementById('rt-pause'); if (pb) { const t = paused ? '▶ Resume' : '⏸ Pause'; if (pb.textContent !== t) pb.textContent = t; }
    const gps = document.getElementById('rt-gps'); if (gps) gps.textContent = RUN.source === 'gps' ? (GPS.err ? '⚠ GPS' : GPS.acc != null ? `GPS ±${Math.round(GPS.acc)} m` : 'GPS…') : '';
    const sp = document.getElementById('rt-splits');
    if (sp && sp.dataset.n !== String(RUN.splits.length)) { sp.dataset.n = String(RUN.splits.length); sp.innerHTML = splitsHTML(RUN); }
    if (RUN.source === 'treadmill') {
      set('rt-belt', `${fromMps(RUN.speed.mps)} ${speedUnit()}`);
      const climb = T.beltAt(RUN, e).climb;
      set('rt-incl', `${(RUN.incline || 0).toFixed(1)}%${climb >= 1 ? ` · ↑${climbTxt(climb)}` : ''}`);
    }
    return;
  }
  if (PHASE === 'locating' || PHASE === 'countdown') {
    const root = document.getElementById('rt-run'); if (!root) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; };
    if (PHASE === 'countdown') { set('rt-state', 'Get ready'); set('rt-time', String(Math.max(1, Math.ceil((_cdEnd - Date.now()) / 1000)))); }
    else { set('rt-state', GPS.err ? 'GPS problem' : 'Finding GPS…'); set('rt-time', GPS.acc != null ? `±${Math.round(GPS.acc)} m` : '…');
      const sp = document.getElementById('rt-splits');
      if (sp) sp.innerHTML = GPS.err ? `<div class="p5-note is-red">${esc(GPS.err)}</div>` : `<div class="muted fs12">Waiting for a fix within 25 m. ${GPS.acc != null ? '<button class="p5-link" onclick="rtGo()">Start anyway</button>' : ''}</div>`; }
  }
}
function splitsHTML(run) {
  const st = T.splitTimes(run);
  if (!st.length) return '';
  const best = Math.min(...st);
  // Mark the fastest split — once, and only when the splits actually differ.
  const bi = st.some((x) => x !== best) ? st.indexOf(best) : -1;
  return `<div class="label">Splits · ${run.source === 'track' ? `per ${run.lapM} m lap` : `every ${fmtDist(run.splitM, run.splitM % unitM() ? 2 : 0)} ${u()}`}</div>${st.map((s, i) => `<div class="rt-split ${i === bi ? 'is-best' : ''}"><span class="mono">${i + 1}</span><span class="mono">${fmtTime(s)}</span><span class="mono muted">${fmtTime(run.splits[i].e)}</span><i style="width:${Math.min(100, (best / s) * 100).toFixed(0)}%"></i></div>`).join('')}`;
}

function doneHTML() {
  const r = T.result(RUN);
  const pr = isPR(r);
  const p500 = state.p500 && state.p500.status !== 'setup' && (RUN.activity || 'run') === 'run' && Math.abs(r.distM - 2 * MI) < 20 && r.goalDone && (META.goal.id === '2mi');
  const act = RUN.activity || 'run';
  const prev = META.best;
  return `
<div class="card rt-done ${pr ? 'is-pr' : ''}">
  <div class="label">${T.activityOf(act).icon} ${esc(goalLabel(META.goal, act))} · ${srcLabel(RUN.source)}${r.goalDone === false ? ' · stopped early' : ''}</div>
  <div class="rt-done-time mono">${fmtTime(r.sec)}</div>
  ${pr ? `<div class="rt-pr">★ New best${prev ? ` — ${fmtTime(prev - r.sec)} faster than ${fmtTime(prev)}` : ''}</div>` : prev && r.goalDone ? `<div class="muted fs12">Best ${fmtTime(prev)} · ${fmtTime(r.sec - prev)} off it</div>` : ''}
  <div class="rt-stats">
    <div><span class="label">Distance</span><b class="mono">${fmtDist(r.distM)} ${u()}</b></div>
    <div><span class="label">Avg pace</span><b class="mono">${fmtPace(r.paceSecPerM)}</b></div>
    <div><span class="label">Avg speed</span><b class="mono">${r.sec > 0 ? fromMps(r.distM / r.sec).toFixed(1) : '—'} ${speedUnit()}</b></div>
    ${r.climbM >= 1 ? `<div><span class="label">Climb</span><b class="mono">${climbTxt(r.climbM)}</b></div>` : ''}
  </div>
  ${RUN.source === 'gps' ? mapBlock([RUN.route], goalLabel(META.goal, act)) : ''}
  ${RUN.source === 'treadmill' && !META.saved ? calHTML() : ''}
  <div class="rt-splits">${splitsHTML(RUN)}</div>
  ${RUN.source === 'gps' && (RUN.fixes.jump || RUN.gaps) ? `<p class="muted fs11">GPS: ${RUN.fixes.jump ? `${RUN.fixes.jump} jumpy fix${RUN.fixes.jump === 1 ? '' : 'es'} ignored` : ''}${RUN.fixes.jump && RUN.gaps ? ' · ' : ''}${RUN.gaps ? `${RUN.gaps} gap${RUN.gaps === 1 ? '' : 's'} in signal, bridged in a straight line` : ''}.</p>` : ''}
  ${META.saved ? '<div class="rt-saved">✓ Saved to your Cardio log</div>' : `
  <label class="rt-field rt-wide">Notes<input id="rt-notes" class="p5-in" maxlength="300" placeholder="Route, weather, how it felt"></label>
  ${p500 ? `<label class="p5-check"><input type="checkbox" id="rt-p500" checked> Record as my Project 500 2-mile result${RUN.source === 'gps' ? ' (GPS-measured — an estimate, not an official course)' : ''}</label>` : ''}
  <div class="p5-btns"><button class="btn btn-fire" onclick="rtSave()">Save run</button><button class="btn btn-danger btn-sm" data-hold="rtDiscard" data-hold-ask="Discard without saving?" data-hold-yes="Discard">Hold to discard</button></div>`}
  ${META.saved ? '<div class="p5-btns"><button class="btn btn-fire" onclick="rtAgain()">Run again</button><button class="btn btn-ghost" onclick="navigate(\'cardio\')">Cardio log →</button></div>' : ''}
  ${exportHTML(RUN.source === 'gps' && RUN.route.length > 1)}
</div>`;
}
const photoBtn = () => '<button class="btn btn-secondary btn-sm" onclick="rtPhoto(\'one\')">📷 Photo overlay</button>';

// Treadmill: match the machine's own distance reading.
function calHTML() {
  const raw = T.beltAt(RUN, RUN.finish.e0 ?? RUN.finish.e, 1).d;
  const k = RUN.cal?.k;
  return `<div class="rt-cal">
  <label class="rt-field">Treadmill showed (${u()})<input id="rt-cal" class="p5-in" type="number" inputmode="decimal" step="0.01" min="0.01" value="${fmtDist(RUN.cal ? RUN.cal.m : raw)}"></label>
  <button class="btn btn-secondary btn-sm" onclick="rtCalibrate()">Match it</button>
  <p class="muted fs11">${k ? `Corrected to the machine — the belt speed read ${Math.abs((k - 1) * 100).toFixed(1)}% ${k > 1 ? 'low' : 'high'}, so distance, splits and climb were rescaled. Enter ${fmtDist(raw)} to undo.` : 'If the machine showed a different distance when the run finished, enter it: distance, splits, goal time and climb are rescaled to match.'}</p>
</div>`;
}

// A saved run, opened from Recent tracked runs or the Cardio log.
function viewHTML(e) {
  const distM = entryDistM(e), sec = Number(e.timeSec);
  const goal = e.goal && typeof e.goal === 'object' ? e.goal : { kind: 'open' };
  const splitM = Number(e.splitM) || 0;
  let acc = 0;
  const fake = { source: e.source, splitM, lapM: splitM, splits: (Array.isArray(e.splits) ? e.splits : []).map(Number).filter((x) => x > 0).map((x, i) => ({ n: i + 1, e: (acc += x) })) };
  const route = Array.isArray(e.route) ? e.route : [];
  const act = actOfEntry(e);
  return `
<button class="p5-link rt-back" onclick="rtBack()">‹ Activity Tracker</button>
<div class="card rt-done">
  <div class="label">${T.activityOf(act).icon} ${esc(goalLabel(goal, act))} · ${srcLabel(e.source)} · ${esc(new Date(e.date).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}${e.calibrated ? ' · matched to the machine' : ''}</div>
  <div class="rt-done-time mono">${fmtTime(sec)}</div>
  <div class="rt-stats">
    <div><span class="label">Distance</span><b class="mono">${fmtDist(distM)} ${u()}</b></div>
    <div><span class="label">Avg pace</span><b class="mono">${fmtPace(distM > 0 ? sec / distM : null)}</b></div>
    <div><span class="label">Avg speed</span><b class="mono">${sec > 0 ? fromMps(distM / sec).toFixed(1) : '—'} ${speedUnit()}</b></div>
    ${Number(e.climbM) >= 1 ? `<div><span class="label">Climb</span><b class="mono">${climbTxt(Number(e.climbM))}</b></div>` : ''}
  </div>
  ${route.length > 1 ? mapBlock([route], goalLabel(goal, act)) : e.source === 'gps' ? '<p class="muted fs11">No route kept for this one — routes are stored on the 20 most recent GPS activities.</p>' : ''}
  <div class="rt-splits">${splitsHTML(fake)}</div>
  ${e.notes ? `<p class="fs12">${esc(e.notes)}</p>` : ''}
  ${exportHTML(route.length > 1)}
</div>`;
}

function exportHTML(hasRoute) {
  return `<div class="rt-export">
  <div class="label">Export &amp; share</div>
  <div class="p5-btns">${hasRoute ? '<button class="btn btn-secondary btn-sm" onclick="rtExport(\'gpx\')">⇩ GPX</button>' : ''}<button class="btn btn-secondary btn-sm" onclick="rtExport('tcx')">⇩ TCX</button>${photoBtn()}</div>
  <p class="muted fs11">Upload to Strava at strava.com → ＋ → <i>Upload activity</i> → File (Garmin Connect, Runalyze and others take the same files). ${hasRoute ? 'TCX keeps this app’s distance and splits; with GPX, Strava measures the route itself. ' : 'TCX carries the distance and one lap per split. '}There is no direct sync: that needs a Strava login and a server, and this app has no server.</p>
</div>`;
}

// ── MAP ──────────────────────────────────────────────────────────────────────
// OpenStreetMap tiles drawn with plain <img>s and the route as SVG on top.
// Tiles are third-party requests — they show OSM's servers the area and the
// person's IP address — so the map is opt-in; until then the route is a
// self-drawn sketch with no network at all. Only tiles in view are fetched
// (the tile policy forbids prefetching), and the service worker leaves them
// alone, so nothing is stored for offline use.
const MAPS = new Map(); let _mapSeq = 0;
function sketchHTML(routes, heat = false) {
  const P = T.fitRoutes(routes, 10, 10, 280, 150);
  if (!P.length) return '';
  const d = (r) => r.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  if (heat) return `<svg class="rt-route" viewBox="0 0 300 170" role="img" aria-label="Heatmap sketch of ${P.length} routes">${P.map((r) => `<path d="${d(r)}" class="rt-route-line rt-heat-line"/>`).join('')}</svg>`;
  const r = P[0], a = r[0], b = r[r.length - 1];
  return `<svg class="rt-route" viewBox="0 0 300 170" role="img" aria-label="Route sketch"><path d="${d(r)}" class="rt-route-line"/><circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="4" class="rt-route-start"/><circle cx="${b[0].toFixed(1)}" cy="${b[1].toFixed(1)}" r="5" class="rt-route-end"/></svg>`;
}
// `routes` is a list of routes: one for a single activity, many for the
// heatmap, where overlapping lines add up and glow hotter.
function mapBlock(routes, label, { heat = false } = {}) {
  const rs = (Array.isArray(routes) ? routes : []).map((r) => (Array.isArray(r) ? r : []).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1]))).filter((r) => r.length > 1);
  if (!rs.length) return '';
  const pts = rs.flat();
  const c = cfg();
  if (c.mapTiles === true) {
    const key = `m${++_mapSeq}`;
    MAPS.set(key, { routes: rs, points: pts, heat });
    while (MAPS.size > 8) MAPS.delete(MAPS.keys().next().value);
    return `<div class="rt-map" data-map="${key}" role="img" aria-label="Map of the route — ${esc(label)}">
  <div class="rt-map-layer"></div>
  <div class="rt-map-ctl"><button type="button" onclick="rtMapZoom(this,1)" aria-label="Zoom in">＋</button><button type="button" onclick="rtMapZoom(this,-1)" aria-label="Zoom out">−</button><button type="button" onclick="rtMapZoom(this,0)" aria-label="Fit the route">⤢</button></div>
  <div class="rt-map-attr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</div>
</div>`;
  }
  if (c.mapTiles === false) return `${sketchHTML(rs, heat)}<button class="p5-link fs11 rt-map-on" onclick="rtMapOK(true)">Show on a map</button>`;
  return `${sketchHTML(rs, heat)}<div class="rt-map-ask"><b>Show your route on a map?</b><span class="muted fs12">Map images come from OpenStreetMap. Like any web map, their servers then see your IP address and which area the run was in. Nothing else about you or the run is sent.</span><div class="p5-btns"><button class="btn btn-fire btn-sm" onclick="rtMapOK(true)">Show maps</button><button class="btn btn-ghost btn-sm" onclick="rtMapOK(false)">Sketch only</button></div></div>`;
}
function mountMaps() {
  document.querySelectorAll('#rt-root .rt-map[data-map]').forEach((el) => { if (!el._view && drawMap(el, null)) bindPan(el); });
}
function drawMap(el, view) {
  const m = el._m || MAPS.get(el.dataset.map);
  if (!m) return false;
  el._m = m;
  const w = el.clientWidth, h = el.clientHeight;
  if (!w || !h) return false;                      // not on screen yet — mounted when the page shows
  const fit = view || T.fitView(m.points, w, h, 28);
  if (!fit) return false;
  const v = T.clampView(fit, h);
  el._view = v;
  const paths = m.routes.map((r) => T.viewPath(r, v, w, h)).filter(Boolean);
  const path = m.heat ? null : paths[0];
  const marks = m.heat ? [] : T.distanceMarks(m.routes[0], unitM()).map((k) => ({ n: k.n, p: T.toBox(v, w, h, k.lat, k.lon) }));
  const layer = el.querySelector('.rt-map-layer');
  layer.style.transform = '';
  layer.innerHTML = `<div class="rt-tiles">${T.tileGrid(v, w, h).map((t) => `<img class="rt-tile" src="${T.tileURL(t)}" alt="" width="256" height="256" draggable="false" style="left:${t.left}px;top:${t.top}px" onerror="this.classList.add('is-gone')">`).join('')}</div>
<svg class="rt-map-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${m.heat ? `${paths.map((p) => `<path d="${p.d}" class="rt-map-case rt-heat-case"/>`).join('')}<g class="rt-heat-g">${paths.map((p) => `<path d="${p.d}" class="rt-map-line rt-heat-line"/>`).join('')}</g>` : ''}${path ? `<path d="${path.d}" class="rt-map-case"/><path d="${path.d}" class="rt-map-line"/>` : ''}
${marks.map((k) => `<g class="rt-map-mark" transform="translate(${k.p[0].toFixed(1)} ${k.p[1].toFixed(1)})"><circle r="8"/><text dy="3.5">${k.n}</text></g>`).join('')}
${path ? `<circle cx="${path.start[0].toFixed(1)}" cy="${path.start[1].toFixed(1)}" r="6" class="rt-route-start rt-map-pin"/><circle cx="${path.end[0].toFixed(1)}" cy="${path.end[1].toFixed(1)}" r="6" class="rt-route-end rt-map-pin"/>` : ''}</svg>`;
  return true;
}
// Drag to pan: the layer follows the pointer, then the tiles for the new
// view are drawn once on release.
function bindPan(el) {
  if (el._bound) return;
  el._bound = true;
  let st = null;
  el.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('button, a') || !el._view) return;
    st = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, dx: 0, dy: 0 };
    try { el.setPointerCapture(ev.pointerId); } catch { /* not capturable */ }
    el.classList.add('is-drag');
  });
  el.addEventListener('pointermove', (ev) => {
    if (!st || ev.pointerId !== st.id) return;
    st.dx = ev.clientX - st.x; st.dy = ev.clientY - st.y;
    el.querySelector('.rt-map-layer').style.transform = `translate(${st.dx}px, ${st.dy}px)`;
  });
  const end = (ev) => {
    if (!st || ev.pointerId !== st.id) return;
    const { dx, dy } = st; st = null;
    el.classList.remove('is-drag');
    if (Math.abs(dx) + Math.abs(dy) > 2) drawMap(el, { ...el._view, cx: el._view.cx - dx, cy: el._view.cy - dy });
    else el.querySelector('.rt-map-layer').style.transform = '';
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

// ── TAB TITLE + FLOATING PILL (run continues off-page) ───────────────────────
let _baseTitle = null;
function titleMirror(txt) { if (_baseTitle == null) _baseTitle = document.title; document.title = txt ? `${txt} · Forge` : _baseTitle; }
function mini(info) {
  let el = document.getElementById('rt-mini');
  const onPage = document.getElementById('page-run')?.classList.contains('active');
  if (!info || onPage) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('button'); el.id = 'rt-mini'; el.className = 'it-mini rt-mini'; el.setAttribute('aria-label', 'Back to the run tracker'); el.onclick = () => window.navigate?.('run'); document.body.appendChild(el); }
  if (el.textContent !== info.txt) el.textContent = info.txt;
}
function flash() { const root = document.getElementById('rt-run'); if (!root || reducedMotion()) return; root.classList.remove('it-flash'); void root.offsetWidth; root.classList.add('it-flash'); }

// ── HANDLERS ─────────────────────────────────────────────────────────────────
window.rtSet = (k, v) => {
  const c = cfg();
  if (k === 'activity' && T.ACTIVITIES.some((a) => a.id === v)) c.activity = v;
  else if (k === 'source' && SOURCES.some((s) => s.id === v)) c.source = v;
  else if (k === 'goal' && GOALS.some((g) => g.id === v)) c.goal = v;
  else if (k === 'dist' && (T.distancesFor(c.activity).some((d) => d.id === v) || v === 'custom')) c.dist = v;
  else if (k === 'timeSec' && Number(v) >= 60 && Number(v) <= 6 * 3600) c.timeSec = Math.round(Number(v));
  else if (k === 'lapM' && Number(v) >= 100 && Number(v) <= 2000) c.lapM = Math.round(Number(v));
  else if (k === 'pacing' && ['none', 'pace', 'best'].includes(v)) c.pacing = v;
  else if (k === 'voice' || k === 'autoFinish' || k === 'mapTiles') c[k] = !!v;
  else return;
  cfg(); save(); cue('select'); render();
};
window.rtCustom = (v) => { const n = Number(v); if (!(n > 0)) return; const m = n * unitM(); if (m < 50 || m > 100000) return toast('Pick a distance between 50 m and 100 km.', { type: 'danger' }); cfg().customM = Math.round(m); save(); render(); };
window.rtPace = (v) => { const s = parseTime(v); if (s == null || s < 120 || s > 1800) return toast('Pace as m:ss, e.g. 7:30', { type: 'danger' }); cfg().paceSec = s; save(); render(); };
window.rtSpeedSet = (d) => { const c = cfg(); c.speed = Math.max(toMps(1), Math.min(12, toMps(Math.round((fromMps(c.speed) + d) * 10) / 10))); save(); render(); };
window.rtInclineSet = (d) => { const c = cfg(); c.incline = Math.max(-3, Math.min(40, Math.round((c.incline + d) * 2) / 2)); save(); render(); };
window.rtIncline = (d) => {
  if (PHASE !== 'running' || !RUN || RUN.source !== 'treadmill') return;
  T.setIncline(RUN, (RUN.incline || 0) + d, Date.now()); cfg().incline = RUN.incline; save(); saveDraft(true); paint();
};
window.rtCalibrate = () => {
  if (PHASE !== 'done' || !RUN || RUN.source !== 'treadmill' || META.saved) return;
  const v = Number(document.getElementById('rt-cal')?.value);
  if (!(v > 0)) return toast(`Enter the distance the treadmill showed, in ${u()}.`, { type: 'danger' });
  if (!T.calibrate(RUN, v * unitM())) return toast('That is more than twice off what the belt measured — check the reading.', { type: 'danger' });
  cue('select'); saveDraft(true); render();
};
window.rtMapOK = (yes) => { cfg().mapTiles = !!yes; save(); render(); };
window.rtMapZoom = (btn, dz) => {
  const el = btn?.closest('.rt-map');
  if (!el || !el._view) return;
  drawMap(el, dz ? T.zoomView(el._view, dz) : null);
};
window.rtView = (id) => {
  if (PHASE === 'running' || PHASE === 'locating' || PHASE === 'countdown') return toast('Finish this run first.', { type: 'danger' });
  if (PHASE === 'done' && !META?.saved) return toast('Save or discard this run first.', { type: 'danger' });
  if (PHASE === 'done') reset();
  VIEW = Number(id);
  if (document.getElementById('page-run')?.classList.contains('active')) { render(); window.scrollTo?.(0, 0); }
  else window.navigate?.('run');
};
window.rtBack = () => { VIEW = null; render(); };
window.rtExport = async (fmt) => {
  let rec;
  if (PHASE === 'setup' && VIEW != null) { const e = viewEntry(); rec = e && T.recordFromEntry(e, runName(e.goal, e.source, actOfEntry(e))); }
  else if (PHASE === 'done' && RUN) {
    const r = T.result(RUN);
    rec = { name: runName(META.goal, RUN.source, RUN.activity), startMs: Date.parse(META.startedISO), sec: r.sec, distM: r.distM, source: RUN.source, activity: RUN.activity || 'run',
            route: RUN.source === 'gps' ? T.simplify(RUN.route, 3, 300) : [], splits: r.splits, splitM: RUN.splitM,
            notes: (document.getElementById('rt-notes')?.value || '').replace(/[<>"]/g, '').slice(0, 300) };
  }
  const text = rec && (fmt === 'gpx' ? T.toGPX(rec) : T.toTCX(rec));
  if (!text) return toast(fmt === 'gpx' ? 'GPX needs a GPS route — use TCX for this one.' : 'Nothing to export yet.', { type: 'danger' });
  deliver(new Blob([text], { type: fmt === 'gpx' ? 'application/gpx+xml' : 'application/vnd.garmin.tcx+xml' }), T.exportName(rec.startMs, fmt, rec.activity));
};
// On a phone the share sheet is the useful route (save to Files or Photos,
// send to another app); elsewhere, or if the platform will not share this
// file type, a plain download.
async function deliver(blob, name) {
  try {
    const file = new File([blob], name, { type: blob.type });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (err) { if (err?.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(`Saved · ${name}`, { type: 'green' });
}
window.rtStart = () => { if (PHASE !== 'setup') return; begin(); };
window.rtGo = () => { if (PHASE === 'locating') beginCountdown(); };
window.rtLap = () => { if (PHASE !== 'running' || !RUN) return; cue('setDone'); handle(T.lap(RUN, Date.now())); saveDraft(true); paint(); };
window.rtSpeed = (d) => {
  if (PHASE !== 'running' || !RUN || RUN.source !== 'treadmill') return;
  const mps = toMps(Math.max(1, Math.round((fromMps(RUN.speed.mps) + d) * 10) / 10));
  T.setSpeed(RUN, mps, Date.now()); cfg().speed = mps; save(); saveDraft(true); paint();
};
window.rtPause = () => {
  if (PHASE !== 'running' || !RUN) return;
  if (RUN.pausedAt == null) { T.pause(RUN, Date.now()); say('Paused'); } else { T.resume(RUN, Date.now()); say('Resumed'); }
  cue('select'); saveDraft(true); paint();
};
// Both are held, not tapped (ui.js), so a stray touch cannot end a run and no
// dialog box stops the clock. `t0` is when the press began: that is the finish.
window.rtFinish = (t0) => { if (PHASE === 'running' && RUN) finish(false, Number(t0) || Date.now()); };
window.rtDiscard = () => {
  if (PHASE !== 'running' && !(PHASE === 'done' && !META?.saved)) return;
  reset(); render();
};
window.rtCancel = () => { if (PHASE === 'locating' || PHASE === 'countdown') { reset(); render(); } };
window.rtAgain = () => { reset(); render(); };
window.rtSave = () => {
  if (PHASE !== 'done' || !RUN || META.saved) return;
  const r = T.result(RUN);
  if (!(r.sec > 0)) return toast('Nothing to save yet.', { type: 'danger' });
  const notes = (document.getElementById('rt-notes')?.value || '').replace(/[<>"]/g, '').slice(0, 300);
  const route = RUN.source === 'gps' ? T.simplify(RUN.route, 3, 300) : undefined;
  const tread = RUN.source === 'treadmill';
  const act = T.activityOf(RUN.activity || 'run');
  addCardioEntry({ date: META.startedISO || new Date().toISOString(), type: act.type, activity: act.id, distanceMiles: Math.round((r.distM / MI) * 1000) / 1000,
    distM: r.distM, durationMinutes: r.sec / 60, timeSec: r.sec, splits: r.splits, splitM: RUN.splitM, source: RUN.source,
    ...(tread && r.climbM >= 1 ? { climbM: r.climbM, elevGainFt: Math.round(r.climbM * 3.28084) } : {}),
    ...(tread && RUN.cal ? { calibrated: Math.round(RUN.cal.k * 10000) / 10000 } : {}),
    surface: RUN.source === 'gps' ? 'Outdoor' : RUN.source === 'track' ? 'Track' : 'Treadmill',
    goal: META.goal.kind === 'distance' ? { kind: 'distance', id: META.goal.id || null, m: Math.round(META.goal.m) } : META.goal.kind === 'time' ? { kind: 'time', sec: META.goal.sec } : { kind: 'open' },
    goalDone: r.goalDone, ...(route && route.length > 1 ? { route } : {}), notes });
  // Routes are the heavy part of a run; keep them on the 20 most recent.
  let kept = 0;
  for (const e of state.cardioLog) if (e?.route) { if (++kept > 20) delete e.route; }
  const p = state.p500;
  if (p && document.getElementById('rt-p500')?.checked) {
    const date = localDateStr(new Date(META.startedISO || Date.now()));
    p.tests.push({ id: Date.now(), date, kind: 'check', events: { tmr: { raw: Math.round(r.sec) } }, note: RUN.source === 'gps' ? 'GPS-measured' : RUN.source === 'track' ? 'Track' : 'Treadmill' });
  }
  META.saved = true;
  save(); clearDraft(); cue('setDone');
  toast(`${act.label} saved · ${fmtDist(r.distM)} ${u()} in ${fmtTime(r.sec)}`, { type: 'green' });
  render();
};
// Start the tracker pre-set (e.g. from a Project 500 session).
window.rtPreset = ({ goal = 'distance', dist = null, timeSec = null, source = null } = {}) => {
  const c = cfg();
  c.activity = 'run';                         // Project 500 sessions are runs
  if (!T.activityOf('run').sources.includes(c.source)) c.source = 'gps';
  if (GOALS.some((g) => g.id === goal)) c.goal = goal;
  if (dist && T.DISTANCES.some((d) => d.id === dist)) c.dist = dist;
  if (timeSec >= 60) c.timeSec = Math.round(timeSec);
  if (source && SOURCES.some((s) => s.id === source)) c.source = source;
  save();
  if (PHASE === 'done' && META?.saved) reset();
  window.navigate?.('run');
};

// ── PHOTO OVERLAY ────────────────────────────────────────────────────────────
// Put a route — or the heatmap of every kept route — and the numbers on a
// photo the person picks, and save it as an image to share. Everything is
// drawn on a canvas in this page: the photo is read from the device and never
// leaves it. Map tiles are deliberately not drawn in (they are someone else's
// images); the route is drawn as a line, like the sketch.
const FRAMES = [{ id: 'portrait', label: '4:5', w: 1080, h: 1350 }, { id: 'square', label: '1:1', w: 1080, h: 1080 }, { id: 'story', label: '9:16', w: 1080, h: 1920 }];
let PH = null;   // { mode, routes, title, sub, stats[[label, value]], img, url, frame, color, showStats, hideEnds }

function photoData(mode, kind = 'all') {
  const unitWord = imperial() ? 'mi' : 'km';
  if (mode === 'heat') {
    const every = (state.cardioLog || []).filter((e) => e && Array.isArray(e.route) && e.route.length > 1 && e.timeSec > 0);
    const kindsAll = [...new Set(every.map(actOfEntry))];
    const list = kind === 'all' ? every : every.filter((e) => actOfEntry(e) === kind);
    if (!list.length) return null;
    const totalM = list.reduce((a, e) => a + entryDistM(e), 0), sec = list.reduce((a, e) => a + Number(e.timeSec), 0);
    const kinds = [...new Set(list.map(actOfEntry))];
    const oldest = list.reduce((a, e) => (Date.parse(e.date) < a ? Date.parse(e.date) : a), Date.now());
    return { mode, kind, kindsAll, routes: list.map((e) => e.route), title: kinds.length === 1 ? `My ${T.activityOf(kinds[0]).label.toLowerCase()} heatmap` : 'My heatmap',
             sub: `${list.length} routes · since ${new Date(oldest).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`,
             stats: [[kind === 'all' ? 'Activities' : `${T.activityOf(kind).label}s`, String(list.length)], ['Distance', `${fmtDist(totalM, totalM / unitM() >= 100 ? 0 : 1)} ${unitWord}`], ['Time', fmtTime(sec)]] };
  }
  let act, goal, sec, distM, route, when, src;
  if (PHASE === 'done' && RUN) { const r = T.result(RUN); act = RUN.activity || 'run'; goal = META.goal; sec = r.sec; distM = r.distM; route = RUN.source === 'gps' ? RUN.route : []; when = META.startedISO; src = RUN.source; }
  else { const e = viewEntry(); if (!e) return null; act = actOfEntry(e); goal = e.goal || { kind: 'open' }; sec = Number(e.timeSec); distM = entryDistM(e); route = Array.isArray(e.route) ? e.route : []; when = e.date; src = e.source; }
  const A = T.activityOf(act);
  return { mode, routes: route.length > 1 ? [route] : [], title: `${goal.kind === 'distance' ? `${goalLabel(goal)} ` : ''}${A.label}${src === 'treadmill' ? ' · treadmill' : src === 'track' ? ' · track' : ''}`,
           sub: new Date(when).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
           stats: [['Distance', `${fmtDist(distM)} ${unitWord}`], ['Time', fmtTime(sec)], A.show === 'speed' ? ['Avg speed', distM > 0 && sec > 0 ? `${fromMps(distM / sec).toFixed(1)} ${speedUnit()}` : '—'] : ['Avg pace', fmtPace(distM > 0 ? sec / distM : null)]] };
}

function photoHTML() {
  const f = FRAMES.find((x) => x.id === PH.frame);
  const opt = (k, v, label) => `<button type="button" class="rt-chip ${PH[k] === v ? 'is-on' : ''}" onclick="rtPh('${k}','${v}')" aria-pressed="${PH[k] === v}"><b>${label}</b></button>`;
  return `<div class="rt-ph-card" role="dialog" aria-modal="true" aria-label="Photo overlay">
  <div class="rt-ph-head"><b>Photo overlay</b><button class="btn btn-ghost btn-sm" onclick="rtPhClose()" aria-label="Close">✕</button></div>
  <div class="rt-ph-stage"><canvas id="rt-ph-canvas" width="${f.w}" height="${f.h}" aria-label="Preview of the image"></canvas></div>
  <div class="rt-ph-ctl">
    <button type="button" class="btn btn-fire btn-sm rt-ph-pick" onclick="this.nextElementSibling.click()">🖼 ${PH.img ? 'Change photo' : 'Choose a photo'}</button><input type="file" accept="image/*" onchange="rtPhFile(this)" hidden aria-hidden="true" tabindex="-1">
    ${PH.img ? '<button class="btn btn-ghost btn-sm" onclick="rtPhNoPhoto()">No photo</button>' : ''}
  </div>
  ${PH.mode === 'heat' && PH.kindsAll?.length > 1 ? `<div class="label">Routes</div><div class="rt-chips">${opt('kind', 'all', 'All')}${PH.kindsAll.map((k) => opt('kind', k, `${T.activityOf(k).icon} ${T.activityOf(k).label}`)).join('')}</div>` : ''}
  <div class="label">Frame</div><div class="rt-chips rt-ph-row">${FRAMES.map((x) => opt('frame', x.id, x.label)).join('')}</div>
  <div class="label">Line</div><div class="rt-chips rt-ph-row">${opt('color', 'fire', 'Fire')}${opt('color', 'white', 'White')}</div>
  <div class="rt-opts">
    <label class="p5-check"><input type="checkbox" ${PH.showStats ? 'checked' : ''} onchange="rtPh('showStats', this.checked)"> Show stats</label>
    ${PH.routes.length ? `<label class="p5-check"><input type="checkbox" ${PH.hideEnds ? 'checked' : ''} onchange="rtPh('hideEnds', this.checked)"> Hide start &amp; finish (first and last 200 m)</label>` : ''}
  </div>
  <div class="p5-btns"><button class="btn btn-fire" onclick="rtPhSave()">⇩ Save image</button><button class="btn btn-ghost" onclick="rtPhClose()">Close</button></div>
  <p class="muted fs11">Your photo stays on this device — it is drawn here and never uploaded.${PH.routes.length ? ' Hiding the start and finish keeps your door off the picture.' : ''}</p>
</div>`;
}

function openPhoto(mode) {
  const d = photoData(mode);
  if (!d) return toast('Nothing to put on a photo yet.', { type: 'danger' });
  closePhoto();
  PH = { ...d, img: null, url: null, frame: 'portrait', color: 'fire', showStats: true, hideEnds: true, back: document.activeElement };
  const wrap = document.createElement('div');
  wrap.id = 'rt-photo'; wrap.className = 'rt-ph';
  wrap.addEventListener('click', (ev) => { if (ev.target === wrap) closePhoto(); });
  wrap.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); closePhoto(); }
    if (ev.key === 'Tab') {   // keep focus inside the dialog
      const f = [...wrap.querySelectorAll('button, input, [tabindex]')].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      if (ev.shiftKey && document.activeElement === f[0]) { ev.preventDefault(); f[f.length - 1].focus(); }
      else if (!ev.shiftKey && document.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
    }
  });
  document.body.appendChild(wrap);
  photoRender();
  wrap.querySelector('.rt-ph-pick')?.focus();
}
function photoRender() {
  const wrap = document.getElementById('rt-photo');
  if (!wrap || !PH) return;
  const focusKey = document.activeElement?.getAttribute?.('onclick') || document.activeElement?.getAttribute?.('onchange');
  wrap.innerHTML = photoHTML();
  if (focusKey) [...wrap.querySelectorAll('[onclick],[onchange]')].find((x) => (x.getAttribute('onclick') || x.getAttribute('onchange')) === focusKey)?.focus();
  drawPhoto();
}
function closePhoto() {
  document.getElementById('rt-photo')?.remove();
  if (PH?.url) URL.revokeObjectURL(PH.url);
  const back = PH?.back;
  PH = null;
  try { back?.focus?.(); } catch { /* gone */ }
}

async function drawPhoto() {
  const cv = document.getElementById('rt-photo')?.querySelector('canvas');
  if (!cv || !PH) return;
  const f = FRAMES.find((x) => x.id === PH.frame);
  const W = f.w, H = f.h, ctx = cv.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const tok = (n, d) => css.getPropertyValue(n).trim() || d;
  const ink = tok('--photo-ink', 'white'), ink2 = tok('--photo-ink-2', 'silver'), fire = tok('--fire', 'orange'), bg = tok('--photo-bg', 'black');
  try { await document.fonts?.load?.('700 64px "Fira Code"'); } catch { /* offline: monospace */ }
  const font = (w, px) => `${w} ${px}px "Fira Code", ui-monospace, monospace`;
  ctx.clearRect(0, 0, W, H);
  // Background: the photo, cropped to fill, or the forge's own panel colour.
  if (PH.img) {
    const c = T.coverCrop(PH.img.naturalWidth, PH.img.naturalHeight, W, H);
    ctx.drawImage(PH.img, c.sx, c.sy, c.sw, c.sh, 0, 0, W, H);
    // Darken the top and bottom bands so white type reads on any photo.
    const top = ctx.createLinearGradient(0, 0, 0, 220); top.addColorStop(0, 'rgba(0,0,0,0.55)'); top.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, 220);
    if (PH.showStats) { const b = ctx.createLinearGradient(0, H - 520, 0, H); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,0,0,0.78)'); ctx.fillStyle = b; ctx.fillRect(0, H - 520, W, 520); }
  } else { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
  // Wordmark.
  ctx.fillStyle = fire; ctx.font = font(700, 30); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
  ctx.fillText('FITNESS FORGE', 64, 96);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  // Route(s).
  const statsH = PH.showStats ? 380 : 0;
  const routes = PH.hideEnds ? PH.routes.map((r) => T.trimEnds(r, 200)).filter((r) => r.length > 1) : PH.routes;
  const P = T.fitRoutes(routes, 110, 170, W - 220, H - 170 - statsH - 90);
  const line = PH.color === 'white' ? ink : fire;
  const trace = (r) => { ctx.beginPath(); r.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (P.length > 1 || PH.mode === 'heat') {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 12; P.forEach(trace);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.strokeStyle = line; ctx.lineWidth = 6; P.forEach(trace); ctx.restore();
  } else if (P.length === 1) {
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 18; trace(P[0]);
    ctx.strokeStyle = line; ctx.lineWidth = 9; trace(P[0]);
    const r = P[0], dot = ([x, y], c) => { ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke(); };
    dot(r[0], ink); dot(r[r.length - 1], line);
  } else if (PH.routes.length && PH.hideEnds) {
    ctx.fillStyle = ink2; ctx.font = font(400, 30); ctx.textAlign = 'center';
    ctx.fillText('Route too short to show with its ends hidden', W / 2, (170 + H - statsH) / 2); ctx.textAlign = 'left';
  }
  // Stats.
  if (PH.showStats) {
    const y0 = H - statsH + 60;
    ctx.fillStyle = ink2; ctx.font = font(600, 30);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    ctx.fillText(`${PH.title}`.toUpperCase().slice(0, 40), 64, y0);
    ctx.font = font(400, 28); ctx.fillText(PH.sub.toUpperCase().slice(0, 48), 64, y0 + 46);
    const colW = (W - 128) / PH.stats.length;
    PH.stats.forEach(([label, value], i) => {
      const x = 64 + i * colW;
      ctx.fillStyle = ink2; ctx.font = font(600, 24); ctx.fillText(label.toUpperCase(), x, y0 + 140);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      ctx.fillStyle = ink; let px = 72; ctx.font = font(700, px);
      while (ctx.measureText(value).width > colW - 24 && px > 34) { px -= 4; ctx.font = font(700, px); }
      ctx.fillText(value, x, y0 + 140 + px + 12);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    });
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }
}

window.rtPhoto = (mode) => openPhoto(mode === 'heat' ? 'heat' : 'one');
window.rtPhClose = () => closePhoto();
window.rtPh = (k, v) => {
  if (!PH) return;
  if (k === 'frame' && FRAMES.some((x) => x.id === v)) PH.frame = v;
  else if (k === 'color' && (v === 'fire' || v === 'white')) PH.color = v;
  else if (k === 'showStats' || k === 'hideEnds') PH[k] = !!v;
  else if (k === 'kind' && PH.mode === 'heat' && (v === 'all' || PH.kindsAll.includes(v))) { const d = photoData('heat', v); if (!d) return; Object.assign(PH, d); }
  else return;
  photoRender();
};
window.rtPhNoPhoto = () => { if (!PH) return; if (PH.url) URL.revokeObjectURL(PH.url); PH.img = null; PH.url = null; photoRender(); };
window.rtPhFile = (input) => {
  const file = input?.files?.[0];
  if (!file || !PH) return;
  if (!/^image\//.test(file.type)) return toast('That file is not an image.', { type: 'danger' });
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => { if (!PH) return URL.revokeObjectURL(url); if (PH.url) URL.revokeObjectURL(PH.url); PH.img = img; PH.url = url; photoRender(); };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that photo — try a JPEG or PNG.', { type: 'danger' }); };
  img.src = url;
};
window.rtPhSave = async () => {
  const cv = document.getElementById('rt-ph-canvas');
  if (!cv || !PH) return;
  await drawPhoto();
  cv.toBlob((blob) => {
    if (!blob) return toast('Could not make the image.', { type: 'danger' });
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    deliver(blob, `fitness-forge-${PH.mode === 'heat' ? 'heatmap' : 'activity'}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.jpg`);
  }, 'image/jpeg', 0.9);
};
