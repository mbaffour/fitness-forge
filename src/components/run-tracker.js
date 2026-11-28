// ═══════════════════════════════════════════
//   FITNESS FORGE — Run Tracker (Train → Run Tracker)
// ═══════════════════════════════════════════
//
// Pick what you are running — a distance (400 m … half marathon, or your own),
// a time, or an open run — and how it is measured: phone GPS outdoors, laps on
// a track, or a treadmill's belt speed. Start, and it shows distance, time and
// pace live, calls out splits, stops at the goal with the exact crossing time,
// and saves the run to the Cardio log with its splits and a route sketch.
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
  if (!SOURCES.some((s) => s.id === c.source)) c.source = 'gps';
  if (!GOALS.some((g) => g.id === c.goal)) c.goal = 'distance';
  if (!T.DISTANCES.some((d) => d.id === c.dist) && c.dist !== 'custom') c.dist = '1mi';
  if (!(c.customM > 50 && c.customM < 100000)) c.customM = 3000;
  if (!(c.timeSec >= 60 && c.timeSec <= 6 * 3600)) c.timeSec = 1200;
  if (!(c.lapM >= 100 && c.lapM <= 2000)) c.lapM = 400;
  if (!(c.speed > 0 && c.speed <= 12)) c.speed = 3.0;          // m/s, ≈ 6.7 mph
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
  const d = T.DISTANCES.find((x) => x.id === c.dist);
  return { kind: 'distance', m: d.m, id: d.id };
}
const goalLabel = (g) => (g.kind === 'time' ? `${Math.round(g.sec / 60)} min` : g.kind === 'open' ? 'Open run' : g.id ? T.DISTANCES.find((d) => d.id === g.id).label : `${fmtDist(g.m)} ${u()}`);
function bestsNow() { return T.bests(state.cardioLog); }

// ── RUN STATE ────────────────────────────────────────────────────────────────
let RUN = null;           // engine run
let META = null;          // { cfg snapshot, best, target secPerM, startedISO, saved }
let PHASE = 'setup';      // setup | locating | countdown | running | done
let GPS = { watch: null, acc: null, err: null, fixes: 0 };
let _iv = null, _cdEnd = 0, _lastDraft = 0;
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
  META = { source: r.source, goal: r.goal, voice: !!m.voice, best: Number.isFinite(m.best) ? m.best : null, target: Number.isFinite(m.target) ? m.target : null,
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
  if (PHASE === 'running' && RUN) handle(T.addFix(RUN, { lat: c.latitude, lon: c.longitude, acc: c.accuracy, t: Date.now() }));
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
  const best = goal.kind === 'distance' && goal.id ? bestsNow()[`${goal.id}:${c.source}`] : null;
  const target = c.pacing === 'pace' && c.paceSec ? c.paceSec / unitM() : c.pacing === 'best' && best && goal.kind === 'distance' ? best.sec / goal.m : null;
  META = { source: c.source, goal, voice: c.voice, best: best ? best.sec : null, target, lapM: c.lapM, startedISO: null, saved: false };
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
  RUN = T.createRun({ source: META.source, goal: META.goal, splitM: META.source === 'track' ? META.lapM : T.splitFor(META.goal, imperial()), lapM: META.lapM,
                      speedMps: META.source === 'treadmill' ? c.speed : 0, autoFinish: c.autoFinish, now });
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
function finish(auto) {
  if (!RUN) return;
  if (!auto) T.finishNow(RUN, Date.now());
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
  RUN = null; META = null; PHASE = 'setup'; clearDraft();
}

// ── RENDER ───────────────────────────────────────────────────────────────────
export function renderRunTracker() {
  return `${pageHeader('Run Tracker', { eyebrow: 'Train', sub: 'Pick a distance, a time or an open run — measured by GPS, track laps or a treadmill' })}
<div id="rt-root">${PHASE === 'setup' ? setupHTML() : PHASE === 'done' ? doneHTML() : runHTML()}</div>`;
}
function render() { const el = document.getElementById('rt-root'); if (el) el.innerHTML = PHASE === 'setup' ? setupHTML() : PHASE === 'done' ? doneHTML() : runHTML(); paint(); }
export function scheduleRunPage() { setTimeout(() => { mini(null); paint(); }, 0); }

function setupHTML() {
  const c = cfg();
  const goal = goalOf(c);
  const B = bestsNow();
  const best = goal.kind === 'distance' && goal.id ? B[`${goal.id}:${c.source}`] : null;
  const plan = c.source === 'track' && goal.kind === 'distance' ? T.trackPlan(goal.m, c.lapM) : null;
  const recent = (state.cardioLog || []).filter((e) => e && ['gps', 'track', 'treadmill'].includes(e.source) && e.timeSec > 0).slice(0, 5);
  return `
<div class="card rt-setup">
  <div class="label">Measured by</div>
  ${segGroup(SOURCES, c.source, "rtSet('source','%')")}
  <div class="label">Goal</div>
  ${segGroup(GOALS, c.goal, "rtSet('goal','%')")}
  ${c.goal === 'distance' ? `<div class="rt-chips">${T.DISTANCES.map((d) => { const b = B[`${d.id}:${c.source}`]; return `<button class="rt-chip ${c.dist === d.id ? 'is-on' : ''}" onclick="rtSet('dist','${d.id}')"><b>${esc(d.label)}</b>${b ? `<span class="mono fs10">best ${fmtTime(b.sec)}</span>` : ''}</button>`; }).join('')}
    <button class="rt-chip ${c.dist === 'custom' ? 'is-on' : ''}" onclick="rtSet('dist','custom')"><b>Custom</b></button></div>
    ${c.dist === 'custom' ? `<label class="rt-field">Distance (${u()})<input id="rt-custom" class="p5-in" type="number" inputmode="decimal" step="0.01" min="0.05" value="${fmtDist(c.customM)}" onchange="rtCustom(this.value)"></label>` : ''}` : ''}
  ${c.goal === 'time' ? `<div class="rt-chips">${T.TIMES.map((s) => `<button class="rt-chip ${c.timeSec === s ? 'is-on' : ''}" onclick="rtSet('timeSec',${s})"><b>${s / 60} min</b></button>`).join('')}</div>
    <label class="rt-field">Or minutes<input class="p5-in" type="number" inputmode="numeric" min="1" max="360" value="${Math.round(c.timeSec / 60)}" onchange="rtSet('timeSec', Math.round(this.value*60))"></label>` : ''}
  ${c.source === 'track' ? `<label class="rt-field">Lap length (m)<input class="p5-in" type="number" inputmode="numeric" min="100" max="2000" value="${c.lapM}" onchange="rtSet('lapM', +this.value)"></label>
    ${plan ? `<p class="muted fs12">${plan.extra ? `${esc(goalLabel(goal))} = ${plan.laps} lap${plan.laps === 1 ? '' : 's'} + <b>${plan.extra} m</b> past the start line. Tap <b>Lap</b> each time you pass the line and <b>Finish</b> at the mark.` : `${esc(goalLabel(goal))} = exactly ${plan.laps} lap${plan.laps === 1 ? '' : 's'} — the last Lap tap finishes it.`}</p>` : '<p class="muted fs12">Tap <b>Lap</b> each time you pass the line.</p>'}` : ''}
  ${c.source === 'treadmill' ? `<div class="rt-speed"><span class="label">Belt speed</span><button class="btn btn-ghost btn-sm" onclick="rtSpeedSet(-0.1)" aria-label="Slower">−</button><b class="mono">${fromMps(c.speed)} ${speedUnit()}</b><button class="btn btn-ghost btn-sm" onclick="rtSpeedSet(0.1)" aria-label="Faster">＋</button></div>
    <p class="muted fs12">Distance is worked out from the belt speed, so change it here whenever you change it on the machine.</p>` : ''}
  ${c.goal === 'distance' ? `<div class="label">Pacing</div>
  ${segGroup([{ id: 'none', label: 'None' }, { id: 'pace', label: 'Target pace' }, ...(best ? [{ id: 'best', label: `Race my best (${fmtTime(best.sec)})` }] : [])], c.pacing === 'best' && !best ? 'none' : c.pacing, "rtSet('pacing','%')")}
  ${c.pacing === 'pace' ? `<label class="rt-field">Target pace (m:ss per ${u()})<input class="p5-in" placeholder="7:30" value="${c.paceSec ? fmtTime(c.paceSec) : ''}" onchange="rtPace(this.value)"></label>` : ''}` : ''}
  <div class="rt-opts">
    <label class="p5-check"><input type="checkbox" ${c.voice ? 'checked' : ''} onchange="rtSet('voice', this.checked)"> Speak splits</label>
    ${c.goal !== 'open' ? `<label class="p5-check"><input type="checkbox" ${c.autoFinish ? 'checked' : ''} onchange="rtSet('autoFinish', this.checked)"> Stop at the goal</label>` : ''}
  </div>
  <button class="btn btn-fire btn-lg rt-start" onclick="rtStart()">▶ Start ${esc(goalLabel(goal))}</button>
  ${c.source === 'gps' ? '<p class="muted fs11">GPS distance is an estimate — usually within 1–3%. Keep the app open with the screen on: phones pause GPS for web apps when the screen locks. For an exact time, run on a measured track with Track laps.</p>' : ''}
</div>
${Object.keys(B).length ? `${sectionHead('Your bests')}<div class="card rt-bests">${Object.entries(B).map(([k, b]) => { const [id, src] = k.split(':'); return `<div><span class="label">${esc(T.DISTANCES.find((d) => d.id === id)?.label || id)} · ${src === 'gps' ? 'GPS' : src === 'track' ? 'track' : 'treadmill'}</span><b class="mono">${fmtTime(b.sec)}</b></div>`; }).join('')}</div>` : ''}
${recent.length ? `${sectionHead('Recent tracked runs')}<div class="card rt-recent">${recent.map((e) => `<div class="rt-recent-row"><span>${esc(String(e.date || '').slice(0, 10))}</span><span class="mono">${(Number(e.distanceMiles) * MI / unitM()).toFixed(2)} ${u()}</span><span class="mono">${fmtTime(e.timeSec)}</span><span class="muted fs11">${e.source === 'gps' ? '📍' : e.source === 'track' ? '🏟' : '🏃'}</span></div>`).join('')}</div>` : ''}`;
}

function runHTML() {
  const g = META?.goal || { kind: 'open' };
  const track = META?.source === 'track', tread = META?.source === 'treadmill';
  return `
<div class="card rt-run" id="rt-run">
  <div class="rt-top"><span class="label">${esc(goalLabel(g))} · ${META?.source === 'gps' ? 'GPS' : track ? 'track' : 'treadmill'}</span><span class="rt-gps mono fs11" id="rt-gps"></span></div>
  <div class="rt-dial">
    <svg viewBox="0 0 240 240" class="rt-ring" aria-hidden="true"><circle cx="120" cy="120" r="108" class="it-track"/><circle cx="120" cy="120" r="108" class="rt-arc" transform="rotate(-90 120 120)" style="stroke-dasharray:${(2 * Math.PI * 108).toFixed(1)};stroke-dashoffset:${(2 * Math.PI * 108).toFixed(1)}"/></svg>
    <div class="rt-dial-in">
      <div class="rt-state label" id="rt-state"></div>
      <div class="rt-dist mono" id="rt-dist">0.00</div><div class="label">${u()}</div>
      <div class="rt-time mono" id="rt-time">0:00</div>
    </div>
  </div>
  <div class="rt-stats">
    <div><span class="label">Pace now</span><b class="mono" id="rt-pace">—</b></div>
    <div><span class="label">Average</span><b class="mono" id="rt-avg">—</b></div>
    <div><span class="label" id="rt-vs-l">${META?.target ? 'Vs target' : g.kind === 'distance' ? 'To go' : g.kind === 'time' ? 'Time left' : 'Splits'}</span><b class="mono" id="rt-vs">—</b></div>
  </div>
  <div class="rt-controls">
    ${track ? '<button class="btn btn-fire btn-lg rt-lap" onclick="rtLap()">⟳ Lap</button>' : ''}
    ${tread ? `<div class="rt-speed"><button class="btn btn-ghost btn-sm" onclick="rtSpeed(-0.1)" aria-label="Slower">−</button><b class="mono" id="rt-belt">${fromMps(RUN?.speed?.mps || cfg().speed)} ${speedUnit()}</b><button class="btn btn-ghost btn-sm" onclick="rtSpeed(0.1)" aria-label="Faster">＋</button></div>` : ''}
    <button class="btn btn-ghost" id="rt-pause" onclick="rtPause()">⏸ Pause</button>
    <button class="btn btn-secondary" onclick="rtFinish()">■ Finish</button>
    <button class="btn btn-danger btn-sm" onclick="rtDiscard()">Discard</button>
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
    mini({ txt: `📍 ${fmtDist(RUN.dist)} ${u()} · ${fmtTime(e)}` });
    const root = document.getElementById('rt-run');
    if (!root) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; };
    set('rt-dist', fmtDist(RUN.dist));
    set('rt-time', fmtTime(e));
    set('rt-state', paused ? 'Paused' : RUN.source === 'gps' && RUN.fixes.used === 0 ? 'Move to start…' : 'Running');
    set('rt-pace', fmtPace(T.currentPace(RUN, now)));
    set('rt-avg', RUN.dist > 20 ? fmtPace(e / RUN.dist) : '—');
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
    if (RUN.source === 'treadmill') set('rt-belt', `${fromMps(RUN.speed.mps)} ${speedUnit()}`);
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
  return `<div class="label">Splits · ${run.source === 'track' ? `per ${run.lapM} m lap` : `every ${fmtDist(run.splitM, run.splitM % unitM() ? 2 : 0)} ${u()}`}</div>${st.map((s, i) => `<div class="rt-split ${s === best && st.length > 1 ? 'is-best' : ''}"><span class="mono">${i + 1}</span><span class="mono">${fmtTime(s)}</span><span class="mono muted">${fmtTime(run.splits[i].e)}</span><i style="width:${Math.min(100, (best / s) * 100).toFixed(0)}%"></i></div>`).join('')}`;
}

function doneHTML() {
  const r = T.result(RUN);
  const pr = isPR(r);
  const path = RUN.source === 'gps' ? T.routePath(RUN.route, 300, 170) : null;
  const p500 = state.p500 && state.p500.status !== 'setup' && Math.abs(r.distM - 2 * MI) < 20 && r.goalDone && (META.goal.id === '2mi');
  const prev = META.best;
  return `
<div class="card rt-done ${pr ? 'is-pr' : ''}">
  <div class="label">${esc(goalLabel(META.goal))} · ${RUN.source === 'gps' ? 'GPS' : RUN.source === 'track' ? 'track' : 'treadmill'}${r.goalDone === false ? ' · stopped early' : ''}</div>
  <div class="rt-done-time mono">${fmtTime(r.sec)}</div>
  ${pr ? `<div class="rt-pr">★ New best${prev ? ` — ${fmtTime(prev - r.sec)} faster than ${fmtTime(prev)}` : ''}</div>` : prev && r.goalDone ? `<div class="muted fs12">Best ${fmtTime(prev)} · ${fmtTime(r.sec - prev)} off it</div>` : ''}
  <div class="rt-stats">
    <div><span class="label">Distance</span><b class="mono">${fmtDist(r.distM)} ${u()}</b></div>
    <div><span class="label">Avg pace</span><b class="mono">${fmtPace(r.paceSecPerM)}</b></div>
    <div><span class="label">Speed</span><b class="mono">${r.sec > 0 ? fromMps(r.distM / r.sec) : '—'} ${speedUnit()}</b></div>
  </div>
  ${path ? `<svg class="rt-route" viewBox="0 0 300 170" role="img" aria-label="Route"><path d="${path.d}" class="rt-route-line"/><circle cx="${path.start[0].toFixed(1)}" cy="${path.start[1].toFixed(1)}" r="4" class="rt-route-start"/><circle cx="${path.end[0].toFixed(1)}" cy="${path.end[1].toFixed(1)}" r="5" class="rt-route-end"/></svg>` : ''}
  <div class="rt-splits">${splitsHTML(RUN)}</div>
  ${RUN.source === 'gps' && (RUN.fixes.jump || RUN.gaps) ? `<p class="muted fs11">GPS: ${RUN.fixes.jump ? `${RUN.fixes.jump} jumpy fix${RUN.fixes.jump === 1 ? '' : 'es'} ignored` : ''}${RUN.fixes.jump && RUN.gaps ? ' · ' : ''}${RUN.gaps ? `${RUN.gaps} gap${RUN.gaps === 1 ? '' : 's'} in signal, bridged in a straight line` : ''}.</p>` : ''}
  ${META.saved ? '<div class="rt-saved">✓ Saved to your Cardio log</div>' : `
  <label class="rt-field rt-wide">Notes<input id="rt-notes" class="p5-in" maxlength="300" placeholder="Route, weather, how it felt"></label>
  ${p500 ? `<label class="p5-check"><input type="checkbox" id="rt-p500" checked> Record as my Project 500 2-mile result${RUN.source === 'gps' ? ' (GPS-measured — an estimate, not an official course)' : ''}</label>` : ''}
  <div class="p5-btns"><button class="btn btn-fire" onclick="rtSave()">Save run</button><button class="btn btn-danger btn-sm" onclick="rtDiscard()">Discard</button></div>`}
  ${META.saved ? '<div class="p5-btns"><button class="btn btn-fire" onclick="rtAgain()">Run again</button><button class="btn btn-ghost" onclick="navigate(\'cardio\')">Cardio log →</button></div>' : ''}
</div>`;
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
  if (k === 'source' && SOURCES.some((s) => s.id === v)) c.source = v;
  else if (k === 'goal' && GOALS.some((g) => g.id === v)) c.goal = v;
  else if (k === 'dist' && (T.DISTANCES.some((d) => d.id === v) || v === 'custom')) c.dist = v;
  else if (k === 'timeSec' && Number(v) >= 60 && Number(v) <= 6 * 3600) c.timeSec = Math.round(Number(v));
  else if (k === 'lapM' && Number(v) >= 100 && Number(v) <= 2000) c.lapM = Math.round(Number(v));
  else if (k === 'pacing' && ['none', 'pace', 'best'].includes(v)) c.pacing = v;
  else if (k === 'voice' || k === 'autoFinish') c[k] = !!v;
  else return;
  save(); cue('select'); render();
};
window.rtCustom = (v) => { const n = Number(v); if (!(n > 0)) return; const m = n * unitM(); if (m < 50 || m > 100000) return toast('Pick a distance between 50 m and 100 km.', { type: 'danger' }); cfg().customM = Math.round(m); save(); render(); };
window.rtPace = (v) => { const s = parseTime(v); if (s == null || s < 120 || s > 1800) return toast('Pace as m:ss, e.g. 7:30', { type: 'danger' }); cfg().paceSec = s; save(); render(); };
window.rtSpeedSet = (d) => { const c = cfg(); c.speed = Math.max(toMps(1), Math.min(12, toMps(Math.round((fromMps(c.speed) + d) * 10) / 10))); save(); render(); };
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
window.rtFinish = () => {
  if (PHASE === 'locating' || PHASE === 'countdown') { reset(); return render(); }
  if (PHASE !== 'running' || !RUN) return;
  const g = RUN.goal;
  const short = g.kind === 'distance' && RUN.source !== 'track' && RUN.dist < g.m * 0.98;
  if (short && !confirm(`Finish now at ${fmtDist(RUN.dist)} ${u()}? The goal was ${goalLabel(g)}.`)) return;
  finish(false);
};
window.rtDiscard = () => {
  if (PHASE === 'running' && !confirm('Discard this run? Nothing will be saved.')) return;
  if (PHASE === 'done' && !META?.saved && !confirm('Discard this run without saving?')) return;
  reset(); render();
};
window.rtAgain = () => { reset(); render(); };
window.rtSave = () => {
  if (PHASE !== 'done' || !RUN || META.saved) return;
  const r = T.result(RUN);
  if (!(r.sec > 0)) return toast('Nothing to save yet.', { type: 'danger' });
  const notes = (document.getElementById('rt-notes')?.value || '').replace(/[<>"]/g, '').slice(0, 300);
  const route = RUN.source === 'gps' ? T.simplify(RUN.route, 5, 250) : undefined;
  addCardioEntry({ date: META.startedISO || new Date().toISOString(), type: 'run', distanceMiles: Math.round((r.distM / MI) * 1000) / 1000,
    durationMinutes: r.sec / 60, timeSec: r.sec, splits: r.splits, splitM: RUN.splitM, source: RUN.source,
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
  toast(`Run saved · ${fmtDist(r.distM)} ${u()} in ${fmtTime(r.sec)}`, { type: 'green' });
  render();
};
// Start the tracker pre-set (e.g. from a Project 500 session).
window.rtPreset = ({ goal = 'distance', dist = null, timeSec = null, source = null } = {}) => {
  const c = cfg();
  if (GOALS.some((g) => g.id === goal)) c.goal = goal;
  if (dist && T.DISTANCES.some((d) => d.id === dist)) c.dist = dist;
  if (timeSec >= 60) c.timeSec = Math.round(timeSec);
  if (source && SOURCES.some((s) => s.id === source)) c.source = source;
  save();
  if (PHASE === 'done' && META?.saved) reset();
  window.navigate?.('run');
};
