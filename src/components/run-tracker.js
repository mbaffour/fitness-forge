// ═══════════════════════════════════════════
//   FITNESS FORGE — Activity Tracker (Train → Activity Tracker)
// ═══════════════════════════════════════════
//
// Pick the activity (run, walk, hike or ride) and the goal — a distance
// (400 m … half marathon, ride distances, or your own),
// a time, or an open run — and how it is measured: phone GPS outdoors, laps on
// a track, or a treadmill's belt speed. Start, and it shows distance, time and
// pace live, calls out splits, stops at the goal with the exact crossing time,
// and saves the run to the cardio log with its splits and route. A run can be
// shown on an OpenStreetMap map (opt-in: the tiles are third-party requests)
// and exported as GPX or TCX for Strava, Garmin Connect and the like.
//
// The maths (GPS filtering, crossings, laps, belt integration, bests) is in
// engine/run-tracker.js and unit-tested. This file is the screen and the
// device plumbing: geolocation, wake lock, voice, and a draft so a reload or a
// killed tab does not lose the run.

import { wasAt } from '../engine/zones.js';
import { state, save, addCardioEntry, distUnitLabel, weightUnitLabel, localDateStr, waterSay, waterRate, climbSay } from '../store.js';
import * as T from '../engine/run-tracker.js';
import { fmtTime, parseTime } from '../engine/project500.js';
import { pageHeader, segGroup, sectionHead, toast, tickMask, icon, spanWord, sure } from './ui.js';
import { routeOf, loadRoutes, shelveRoutes } from './vault.js';
import { routeAt, hardWord, HARD, gearFor, pastList, isWater, cleanPool, lengthsOf, climbOf, wattsOf, isPedal } from '../engine/past.js';
import { packOf } from '../engine/ruck.js';
import { ruckNoteHTML, packIn, packShown, packMost, packSay, lastPack } from './ruck.js';
import { openPicture, deliver, shade, heading, numbers } from './photo-share.js';
import { initRouteChart } from './charts.js';
import { heartSay, heartTimeHTML } from './heart.js';
import { healthOutHTML } from './health.js';
import { cue, showCue, acquireWakeLock, releaseWakeLock, reducedMotion } from './feedback.js';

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
const SOURCES = [{ id: 'gps', label: 'Outside' }, { id: 'treadmill', label: 'Treadmill' }, { id: 'track', label: 'Track' }, { id: 'indoor', label: 'Indoors' }];
const GOALS = [{ id: 'distance', label: 'Distance' }, { id: 'time', label: 'Time' }, { id: 'open', label: 'Open' }, { id: 'intervals', label: 'Intervals' }, { id: 'chase', label: 'Chase' }];
// Ready-made sets. The first is where someone new to it starts.
const min = (n) => ({ sec: n * 60 }), IV = (reps, work, rest, warm = 300, cool = 300) => ({ reps, work, rest, warm, cool });
const IV_SETS = {
  run: [['Run and walk', IV(8, min(1), min(2))], ['6 × 400 m', IV(6, { m: 400 }, { sec: 90 }, 600)], ['8 × 200 m', IV(8, { m: 200 }, { sec: 60 }, 600)], ['5 × 1 km', IV(5, { m: 1000 }, min(2), 600)], ['10 × 1 min', IV(10, min(1), min(1), 600)], ['3 × 1 mile', IV(3, { m: 1609 }, min(3), 600)]],
  walk: [['6 × 2 min brisk', IV(6, min(2), min(1))], ['10 × 1 min brisk', IV(10, min(1), min(1))]],
  ride: [['5 × 3 min', IV(5, min(3), min(2), 600)], ['8 × 30 sec', IV(8, { sec: 30 }, { sec: 90 }, 600)], ['4 × 8 min', IV(4, min(8), min(3), 600)]],
};
const ivSets = (act) => IV_SETS[act] || (act === 'push' ? IV_SETS.walk.map(([l, v]) => [l.replace('brisk', 'hard'), v]) : act === 'hand' ? IV_SETS.ride : IV_SETS.walk);
// A wheelchair push and a hand cycle come first for whoever uses a wheelchair,
// are there for whoever has done one, and are left out for everybody else.
const acts = () => { const ch = state.profile?.seated?.chair, now = state.settings.run?.activity, l = T.ACTIVITIES.filter((a) => !a.wheels || ch || a.id === now || (state.cardioLog || []).some((e) => e?.type === a.type)); return ch ? [...l.filter((a) => a.wheels), ...l.filter((a) => !a.wheels && (a.id !== 'ruck' || a.id === now))] : l; };
const timeTxt = (sec) => (sec % 60 ? (sec < 120 ? `${sec} sec` : fmtTime(sec)) : `${sec / 60} min`);
const sizeTxt = (x) => (x.m ? (x.m === 1609 ? '1 mile' : x.m >= 1000 && x.m % 500 === 0 ? `${x.m / 1000} km` : `${x.m} m`) : timeTxt(x.sec));
const ivText = (g) => `${g.warm ? `${timeTxt(g.warm)} warm-up, ` : ''}${g.reps} × ${sizeTxt(g.work)} with ${sizeTxt(g.rest)} easy between${g.cool ? `, ${timeTxt(g.cool)} cool-down` : ''}`;
const sameIv = (a, b) => JSON.stringify(T.cleanIntervals(a)) === JSON.stringify(T.cleanIntervals(b));
const farthest = (act) => (isPedal(act) ? 400000 : 100000);
function cfg() {
  const c = state.settings.run && typeof state.settings.run === 'object' ? state.settings.run : {};
  if (!T.ACTIVITIES.some((a) => a.id === c.activity)) c.activity = state.profile?.seated?.chair ? 'push' : 'run';
  const act = T.activityOf(c.activity);
  if (!act.sources.includes(c.source)) c.source = 'gps';
  if (!GOALS.some((g) => g.id === c.goal)) c.goal = 'distance';
  if (!T.distancesFor(c.activity).some((d) => d.id === c.dist) && c.dist !== 'custom') c.dist = c.activity === 'ride' ? 'r10mi' : c.activity === 'hand' ? 'r5mi' : '1mi';
  if (!(c.customM > 50 && c.customM <= farthest(c.activity))) c.customM = 3000;
  if (!(c.timeSec >= 60 && c.timeSec <= 6 * 3600)) c.timeSec = 1200;
  if (!(c.lapM >= 100 && c.lapM <= 2000)) c.lapM = 400;
  if (!(c.speed > 0 && c.speed <= 12)) c.speed = 3.0;          // m/s, ≈ 6.7 mph
  if (!(Number.isFinite(c.incline) && c.incline >= -3 && c.incline <= 40)) c.incline = 0;
  if (c.mapTiles !== true && c.mapTiles !== false) c.mapTiles = null;   // null = not asked yet
  if (!['none', 'pace', 'best'].includes(c.pacing)) c.pacing = 'none';
  if (!(c.paceSec > 60 && c.paceSec < 3600)) c.paceSec = null;  // per display unit
  c.pack = packOf(c) || (c.pack === 0 ? 0 : lastPack());        // lbs, for a walk with one
  c.voice = c.voice !== false;
  c.autoFinish = c.autoFinish !== false;
  c.autoPause = c.autoPause === true;
  c.iv = T.cleanIntervals(c.iv || IV_SETS.run[0][1]);
  if (!T.CHASE_MIN.includes(c.chaseMin)) c.chaseMin = 20;
  if (c.goal === 'chase' && c.source === 'track') c.goal = 'open';   // laps cannot tell who was quicker when
  // A bike that stands still has a clock and nothing else to go by.
  if (c.source === 'indoor') { if (!['time', 'open', 'intervals'].includes(c.goal)) c.goal = 'time'; if (c.iv.work.m || c.iv.rest.m) c.iv = T.cleanIntervals(ivSets(c.activity)[0][1]); }
  state.settings.run = c;
  return c;
}
function goalOf(c) {
  if (c.goal === 'time') return { kind: 'time', sec: c.timeSec };
  if (c.goal === 'open') return { kind: 'open' };
  if (c.goal === 'intervals') return T.cleanIntervals(c.iv);
  if (c.goal === 'chase') return T.cleanIntervals({ chase: true, mins: c.chaseMin, seed: 1 });
  if (c.dist === 'custom') return { kind: 'distance', m: c.customM, id: null };
  const d = T.distancesFor(c.activity).find((x) => x.id === c.dist);
  return { kind: 'distance', m: d.m, id: d.id };
}
const goalLabel = (g, act = 'run') => (g.chase ? `${g.mins} min chase` : g.kind === 'intervals' ? `${g.reps} × ${sizeTxt(g.work)}` : g.kind === 'time' ? `${Math.round(g.sec / 60)} min` : g.kind === 'open' ? `Open ${T.activityOf(act).label.toLowerCase()}` : g.id && T.ALL_DISTANCES.some((d) => d.id === g.id) ? T.ALL_DISTANCES.find((d) => d.id === g.id).label : `${fmtDist(g.m)} ${u()}`);
// Pace for feet, speed for wheels.
export const rateText = (act, secPerM) => rateOf(act, secPerM);
const rateOf = (act, secPerM) => (T.activityOf(act).show === 'speed' ? (secPerM > 0 && Number.isFinite(secPerM) ? `${fromMps(1 / secPerM).toFixed(1)} ${speedUnit()}` : '—') : fmtPace(secPerM));
const actOfEntry = (e) => T.activityOf(e?.activity || (e?.type === 'bike' ? 'ride' : e?.type)).id;
function bestsNow() { return T.bests(state.cardioLog); }

// ── RUN STATE ────────────────────────────────────────────────────────────────
let RUN = null;           // engine run
let META = null;          // { cfg snapshot, best, target secPerM, startedISO, hard, notes, gear }
let PHASE = 'setup';      // setup | locating | countdown | running | done
let GPS = { watch: null, acc: null, err: null, fixes: 0 };
let _iv = null, _cdEnd = 0, _lastDraft = 0;
let VIEW = null;          // the saved activity open on Activities
const DRAFT = 'fitness_forge_active_run';

function saveDraft(force = false) {
  if (!RUN || (!force && Date.now() - _lastDraft < 5000)) return;
  _lastDraft = Date.now();
  try { localStorage.setItem(DRAFT, JSON.stringify({ v: 1, run: RUN, meta: META, phase: PHASE, at: Date.now() })); } catch { /* storage full — the save banner covers it */ }
}
// What an interval session came to, from a draft or a saved entry: numbers only.
function cleanReps(l) {
  return (Array.isArray(l) ? l : []).slice(0, 120).filter((x) => x && ['warm', 'work', 'rest', 'cool'].includes(x.k)).map((x) => ({ k: x.k, n: Math.round(Number(x.n)) || 0, sec: Math.max(0, Number(x.sec) || 0), m: Math.max(0, Number(x.m) || 0), ...(x.cut ? { cut: true } : {}) }));
}
function clearDraft() { try { localStorage.removeItem(DRAFT); } catch { /* nothing */ } }
(function restore() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch { d = null; }
  const raw = d?.run, r = T.cleanRun(raw, Date.now());
  if (!r) { clearDraft(); return; }
  // The goal drives labels: only accept one the engine could have made.
  const g = r.goal || {};
  r.goal = g.kind === 'intervals' ? T.cleanIntervals(g) : g.kind === 'time' && g.sec > 0 ? { kind: 'time', sec: +g.sec } : g.kind === 'distance' && g.m > 0 ? { kind: 'distance', m: +g.m, id: T.ALL_DISTANCES.some((x) => x.id === g.id) ? g.id : null } : { kind: 'open' };
  if (g.kind === 'intervals') { r.steps = T.planSteps(r.goal); if (!Array.isArray(r.segs) || !Number.isInteger(r.step) || r.step < 0 || !Number.isFinite(r.stepAt?.e) || !Number.isFinite(r.stepAt?.d)) { clearDraft(); return; } r.segs = cleanReps(r.segs); } else r.steps = null;
  const m = d.meta && typeof d.meta === 'object' ? d.meta : {};
  RUN = r;
  if (!T.ACTIVITIES.some((a) => a.id === r.activity)) r.activity = 'run';
  META = { source: r.source, activity: r.activity, goal: r.goal, voice: !!m.voice, best: Number.isFinite(m.best) ? m.best : null, target: Number.isFinite(m.target) ? m.target : null,
           lapM: r.lapM, startedISO: Number.isFinite(Date.parse(m.startedISO)) ? m.startedISO : new Date(r.t0).toISOString() };
  if (HARD.some(([k]) => k === m.hard)) META.hard = m.hard;
  if (typeof m.notes === 'string') META.notes = m.notes.replace(/[<>"]/g, '').slice(0, 300);
  if (m.gear === null || Number.isFinite(m.gear)) META.gear = m.gear;
  if (r.activity === 'ruck' && packOf(m)) META.pack = packOf(m);
  for (const k of ['farM', 'watts', 'hr']) if (Number.isFinite(m[k]) && m[k] > 0) META[k] = m[k];
  // Left alone for hours it is over: it ended when it was last heard from, and
  // waits to be saved. Nothing recorded is thrown away for being old.
  const at = Number.isFinite(d.at) ? d.at : r.t0 + r.pausedMs + ((r.hist.at(-1)?.e || r.laps.at(-1) || 0) * 1000);
  if (!r.finish && Date.now() - at > 2 * 3600 * 1000) { try { T.finishNow(r, Math.max(r.t0, at)); } catch { clearDraft(); RUN = META = null; return; } }
  PHASE = r.finish ? 'done' : 'running';
  if (PHASE === 'running') setTimeout(() => { startLoop(); if (RUN.source === 'gps') watchGPS(); acquireWakeLock(); }, 0);
  else setTimeout(paint, 0);
})();

// ── DEVICE: GPS, VOICE ───────────────────────────────────────────────────────
function watchGPS() {
  if (GPS.watch != null) return;
  if (!('geolocation' in navigator)) { GPS.err = 'This browser has no location access. Choose Treadmill or Track.'; return paint(); }
  GPS.err = null;
  GPS.watch = navigator.geolocation.watchPosition(onFix, (e) => {
    GPS.err = e.code === 1 ? 'Location is blocked for this site. Allow it in your browser settings, or choose Treadmill or Track.' : e.code === 3 ? 'Still looking for GPS — head outside, away from tall buildings.' : 'GPS is unavailable right now.';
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
  showCue('', text);
  if (!META?.voice || !('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); const s = new SpeechSynthesisUtterance(text); s.rate = 1.05; speechSynthesis.speak(s); } catch { /* no voice */ }
}
const spoken = (sec) => { const s = Math.round(sec), m = Math.floor(s / 60), r = s % 60; return [m && `${m} minute${m === 1 ? '' : 's'}`, (r || !m) && `${r} second${r === 1 ? '' : 's'}`].filter(Boolean).join(' '); };

// ── LIFECYCLE ────────────────────────────────────────────────────────────────
function begin() {
  const c = cfg();
  const goal = goalOf(c); if (goal.chase) Object.assign(goal, T.cleanIntervals({ ...goal, seed: Math.floor(Math.random() * 4294967296) }));
  const best = goal.kind === 'distance' && goal.id ? bestsNow()[T.bestKey(goal.id, c.source, c.activity)] : null;
  const target = T.activityOf(c.activity).show === 'speed' ? null : c.pacing === 'pace' && c.paceSec ? c.paceSec / unitM() : c.pacing === 'best' && best && goal.kind === 'distance' ? best.sec / goal.m : null;
  META = { source: c.source, activity: c.activity, goal, voice: c.voice, best: best ? best.sec : null, target, lapM: c.lapM, startedISO: null, ...(c.activity === 'ruck' && c.pack ? { pack: c.pack } : {}) };
  RUN = null;
  if (c.source === 'gps') { PHASE = 'locating'; watchGPS(); if (GPS.acc != null && GPS.acc <= 25) beginCountdown(); }
  else beginCountdown();
  acquireWakeLock(); _back = document.activeElement;
  say(' ');                     // unlock speech on this tap (iOS needs a gesture)
  render(); show();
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
  RUN.auto = c.autoPause;
  META.startedISO = new Date(now).toISOString();
  PHASE = 'running';
  cue('go'); say(RUN.steps ? stepSay(RUN.steps[0]) : 'Go');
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
    handle(T.checkStop(RUN, now));
    const left = T.stepLeft(RUN, now), n = left?.sec != null ? Math.ceil(left.sec) : 9;      // three, two, one before a change
    if (n !== tick._s) { tick._s = n; if (n > 0 && n <= 3 && RUN.pausedAt == null && PHASE === 'running' && !(RUN.goal.chase && left.st.k !== 'work')) cue('tick'); }
    saveDraft();
  }
  paint();
}
const distSay = (m) => { const v = Number(fmtDist(m)), w = imperial() ? 'mile' : 'kilometre'; return `${v} ${w}${v === 1 ? '' : 's'}`; };
// What the voice says in a chase, a different line each time round.
const CLOSE = ['Someone is behind you. Pick it up.', 'They are gaining. Go.', 'Footsteps. Faster.', 'Do not look back. Go.', 'Here they come. Move.'];
const chaseSay = (st, done) => {
  if (st.k === 'work') return CLOSE[(st.n - 1) % CLOSE.length];
  if (done?.k !== 'work') return 'Easy pace. Listen for them.';
  const ok = T.chaseScore(RUN.segs).each.at(-1); return ok === false ? 'That was close. Ease off.' : 'You lost them. Ease off.';
};
const stepSay = (st) => { const n = st.m ? (st.m === 1609 ? '1 mile' : st.m >= 1000 ? `${st.m / 1000} kilometres` : `${st.m} metres`) : spoken(st.sec); return st.k === 'warm' ? `Warm up. ${n}.` : st.k === 'cool' ? `Cool down. ${n}.` : st.k === 'rest' ? `Easy. ${n}.` : `${RUN.goal.reps > 1 ? `Rep ${st.n} of ${RUN.goal.reps}. ` : ''}${n}. Go.`; };
function handle(events) {
  // Back from a locked screen, several steps can have passed: say where it is now.
  const at = (events || []).filter((ev) => ev.type === 'step').at(-1);
  if (at?.next && !RUN.finish) { cue(at.next.k === 'work' ? 'go' : 'rest'); flash(); say(RUN.goal.chase ? chaseSay(at.next, at.done) : `${at.done.k === 'work' && at.done.m && RUN.goal.work.m ? `${spoken(at.done.sec)}. ` : ''}${stepSay(at.next)}`); saveDraft(true); }
  for (const ev of events || []) {
    if (ev.type === 'stopped') { cue('rest'); say('Paused'); saveDraft(true); }
    if (ev.type === 'moving') { cue('go'); say('Moving again'); saveDraft(true); }
    if (ev.type === 'gap' && ev.sec >= 60) toast(`GPS was off for ${spanWord(ev.sec / 60)}. That part is counted as a straight line.`);
    if (ev.type === 'split' && RUN.steps) continue;
    if (ev.type === 'split') {
      const st = T.splitTimes(RUN); const last = st[st.length - 1];
      cue('milestone');
      say(`${distSay(ev.d)}. ${spoken(ev.e)}. Split ${spoken(last)}.`);
      flash();
    }
    if (ev.type === 'finish') finish(true);
  }
}
function finish(auto, at = Date.now()) {
  if (!RUN) return;
  if (!auto) T.finishNow(RUN, at);
  PHASE = 'done'; window.rtUnlock(); show(); const at0 = document.querySelector('#run-on .ro-body');
  clearInterval(_iv); stopGPS(); releaseWakeLock(); titleMirror(null); mini(null);
  const r = T.result(RUN);
  const pr = isPR(r);
  cue(pr ? 'pr' : 'finish');
  say(`Finished. ${r.distM >= 100 ? `${distSay(r.distM)} in ` : ''}${spoken(r.sec)}.${pr ? ' A new best.' : ''}`);
  META.auto = !!auto; saveDraft(true); render(); if (at0) at0.scrollTop = 0;
}
function isPR(r) {
  if (!RUN || META.goal.kind !== 'distance' || !META.goal.id || !r.goalDone || r.stopSec > 0) return false;
  return META.best == null || (r.goalSec || r.sec) < META.best;
}
function reset() {
  window.rtUnlock?.();
  clearInterval(_iv); stopGPS(); releaseWakeLock(); titleMirror(null); mini(null);
  RUN = null; META = null; PHASE = 'setup'; VIEW = null; clearDraft(); hide(); mini(null);
}

// ── RENDER ───────────────────────────────────────────────────────────────────
export function renderRunTracker() {
  return `${pageHeader('Activity Tracker')}
<div id="rt-root">${rootHTML()}</div>`;
}
const rootHTML = () => (PHASE === 'setup' ? setupHTML() : `<div>${startCardHTML()}</div>`);
function render() {
  const el = document.getElementById('rt-root'), on = document.getElementById('run-on'); if (el) el.innerHTML = rootHTML();
  if (on) { const was = document.activeElement?.id; on.dataset.phase = PHASE; if (PHASE !== 'setup') on.innerHTML = PHASE === 'done' ? doneHTML() : runHTML(); if (was && on.querySelector(`#${was}`)) on.querySelector(`#${was}`).focus({ preventScroll: true }); else if (!on.contains(document.activeElement)) on.focus({ preventScroll: true }); }
  paint(); mountMaps();
}
// On its own page with one under way, the page is the run.
export function scheduleRunPage() { setTimeout(() => { if (PHASE !== 'setup' && document.getElementById('page-run')?.classList.contains('active')) show(); paint(); mountMaps(); chosen(); }, 0); }

// ── THE SCREEN ───────────────────────────────────────────────────────────────
// Over everything while it runs. Back or the arrow puts it away, still
// recording, and a pill brings it back.
let _back = null;
function show() {
  if (PHASE === 'setup' || document.getElementById('run-on')) return;
  const el = document.createElement('div'); el.id = 'run-on'; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Activity Tracker');
  document.body.append(el); document.body.style.overflow = 'hidden'; document.addEventListener('keydown', keys, true); hold(el); render(); window.syncLayers?.();
}
function hide() {
  const el = document.getElementById('run-on'); if (!el) return;
  document.removeEventListener('keydown', keys, true); document.body.style.overflow = ''; el.remove();
  if (_back?.isConnected) _back.focus?.({ preventScroll: true }); _back = null;
}
function keys(e) {
  const el = document.getElementById('run-on'); if (!el || document.querySelector('.modal-overlay:not(.is-leaving), #rt-lock')) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return window.rtAway(); }
  if (e.code === 'Space' && PHASE === 'running' && !/^(BUTTON|INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); return window.rtPause(); }
  if (e.key !== 'Tab') return;
  const f = [...el.querySelectorAll('button, input, select, textarea')].filter((x) => x.offsetParent && !x.disabled), a = document.activeElement; if (!f.length) return;
  if (!el.contains(a) || (e.shiftKey ? a === f[0] || a === el : a === f.at(-1))) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0]).focus(); }
}
window.rtAway = () => {
  if (PHASE === 'locating' || PHASE === 'countdown') return window.rtCancel();
  hide(); const el = document.getElementById('rt-root'); if (el) el.innerHTML = rootHTML(); window.pastRedraw?.(); paint(); mountMaps();
};
window.rtOpen = (page = false) => { if (PHASE === 'setup') { if (page) window.navigate?.('run'); return; } _back = document.activeElement; show(); };
// − and + on the belt run on while they are held.
function hold(el) {
  let h = 0, ran = false; const stop = () => { clearTimeout(h); clearInterval(h); };
  const go = (b) => (b.dataset.belt === 'speed' ? window.rtSpeed : window.rtIncline)(Number(b.dataset.by));
  el.addEventListener('pointerdown', (e) => { const b = e.target.closest?.('[data-belt]'); if (!b || e.button > 0) return; stop(); ran = false; h = setTimeout(() => { ran = true; go(b); h = setInterval(() => (b.isConnected ? go(b) : stop()), 110); }, 400); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, stop);
  el.addEventListener('contextmenu', (e) => { if (e.target.closest?.('[data-belt]')) e.preventDefault(); });
  el.addEventListener('click', (e) => { const b = e.target.closest?.('[data-belt]'); if (!b) return; if (!ran) go(b); ran = false; });
}
// The distance picked is in view in its row, which starts again on every redraw.
function chosen() { const c = document.querySelector('.rt-chips.is-row .is-on'), r = c?.parentElement; if (r) r.scrollLeft = c.offsetLeft - r.offsetLeft - (r.clientWidth - c.offsetWidth) / 2; }
// The saved activity open on Activities, which its picture and export are of.
export const showEntry = (e) => { VIEW = e; };
const viewEntry = () => (document.getElementById('page-past')?.classList.contains('active') ? VIEW : null);
// A change to the setup or the map setting shows on whichever page it was made.
const redraw = () => { if (!window.pastRedraw?.()) { render(); chosen(); } };

let _opts = false;   // whether Options is open, kept over a redraw
window.rtOpts = (v) => { _opts = !!v; };
function setupHTML() {
  const c = cfg();
  const goal = goalOf(c);
  const B = bestsNow();
  const act = T.activityOf(c.activity);
  const best = goal.kind === 'distance' && goal.id ? B[T.bestKey(goal.id, c.source, c.activity)] : null;
  const plan = c.source === 'track' && goal.kind === 'distance' ? T.trackPlan(goal.m, c.lapM) : null;
  const tracked = (state.cardioLog || []).filter((e) => e && ['gps', 'track', 'treadmill', 'indoor'].includes(e.source) && e.timeSec > 0);
  const recent = tracked.slice(0, 3);
  return `${healthOutHTML(c.source === 'treadmill' || c.source === 'indoor')}
<div class="card rt-setup">
  ${segGroup(acts().map((a) => ({ id: a.id, label: a.short || a.label })), c.activity, "rtSet('activity','%')")}
  ${act.sources.length > 1 ? segGroup(SOURCES.filter((x) => act.sources.includes(x.id)), c.source, "rtSet('source','%')") : ''}
  ${act.id === 'ruck' ? `<label class="rt-field rt-min">Weight of the pack (${weightUnitLabel()})<input class="p5-in" id="rt-pack" type="number" inputmode="decimal" min="0" step="0.5" placeholder="None" value="${packShown(c.pack)}" onchange="rtPack(this.value)"></label>` : ''}
  <div class="rt-goals">${segGroup(GOALS.filter((g) => (c.source === 'indoor' ? !['distance', 'chase'].includes(g.id) : g.id !== 'chase' || c.source !== 'track')).map((g) => (g.id === 'open' ? { ...g, label: 'No goal' } : g)), c.goal, "rtSet('goal','%')")}</div>
  ${c.goal === 'distance' ? `<div class="rt-chips is-row">${T.distancesFor(c.activity).map((d) => { const b = B[T.bestKey(d.id, c.source, c.activity)]; return `<button class="rt-chip ${c.dist === d.id ? 'is-on' : ''}" onclick="rtSet('dist','${d.id}')"><b>${esc(d.label)}</b>${b ? `<span class="mono fs10">best ${fmtTime(b.sec)}</span>` : ''}</button>`; }).join('')}
    <button class="rt-chip ${c.dist === 'custom' ? 'is-on' : ''}" onclick="rtSet('dist','custom')"><b>Custom</b></button></div>
    ${c.dist === 'custom' ? `<label class="rt-field">Distance (${u()})<input id="rt-custom" class="p5-in" type="number" inputmode="decimal" step="0.01" min="0.05" value="${fmtDist(c.customM)}" onchange="rtCustom(this.value)"></label>` : ''}` : ''}
  ${c.goal === 'time' ? `<div class="rt-chips is-row">${T.TIMES.map((s) => `<button class="rt-chip ${c.timeSec === s ? 'is-on' : ''}" onclick="rtSet('timeSec',${s})"><b>${s / 60} min</b></button>`).join('')}</div>
    <label class="rt-field rt-min">Or your own, in minutes<input class="p5-in" type="number" inputmode="numeric" min="1" max="360" value="${Math.round(c.timeSec / 60)}" onchange="rtSet('timeSec', Math.round(this.value*60))"></label>` : ''}
  ${c.goal === 'intervals' ? ivHTML(c) : ''}
  ${c.goal === 'chase' ? `<div class="rt-chips">${T.CHASE_MIN.map((m) => `<button class="rt-chip ${c.chaseMin === m ? 'is-on' : ''}" onclick="rtSet('chaseMin',${m})"><b>${m} min</b></button>`).join('')}</div>
    <p class="dim fs14">Go at an easy pace. Every so often someone comes up behind you: speed up for 20 to 60 seconds until they drop back. You are never told when the next one is. Warm up first, and if you cannot hear the road over your headphones, turn them down.</p>` : ''}
  ${c.source === 'track' ? `<label class="rt-field">Lap length (m)<input class="p5-in" type="number" inputmode="numeric" min="100" max="2000" value="${c.lapM}" onchange="rtSet('lapM', +this.value)"></label>
    ${plan ? `<p class="muted fs12">${plan.extra ? `${esc(goalLabel(goal))} = ${plan.laps} lap${plan.laps === 1 ? '' : 's'} + <b>${plan.extra} m</b> past the start line. Tap <b>Lap</b> each time you pass the line and <b>Finish</b> at the mark.` : `${esc(goalLabel(goal))} = exactly ${plan.laps} lap${plan.laps === 1 ? '' : 's'} — the last Lap tap finishes it.`}</p>` : c.goal === 'intervals' ? '<p class="muted fs12">Tap <b>Next</b> at the end of each rep. Rests in minutes end by themselves.</p>' : '<p class="muted fs12">Tap <b>Lap</b> each time you pass the line.</p>'}` : ''}
  ${c.source === 'treadmill' ? `<div class="rt-two"><label class="rt-field">Speed (${speedUnit()})<input class="p5-in" id="rt-s-speed" type="number" inputmode="decimal" min="0.5" max="30" step="0.1" value="${fromMps(c.speed)}" onchange="rtSpeedSet(this.value)"></label><label class="rt-field">Incline (%)<input class="p5-in" id="rt-s-incl" type="number" inputmode="decimal" min="-3" max="40" step="0.5" value="${c.incline}" onchange="rtInclineSet(this.value)"></label></div>` : ''}
  <button class="btn btn-fire btn-lg rt-start" onclick="rtStart()">Start ${esc(goal.kind === 'open' ? act.label.toLowerCase() : `${goalLabel(goal)} ${act.label.toLowerCase()}`)}</button>
  ${act.id === 'ruck' ? ruckNoteHTML() : ''}<p class="dim fs13 rt-note">${c.source === 'gps' ? 'Keep the screen on while you are out: a locked phone stops measuring.' : c.source === 'treadmill' ? 'Change the speed here when you change it on the machine. At the end you can enter what it showed.' : c.source === 'indoor' ? 'It goes by the clock. At the end you can enter the distance, and the power if the machine shows it.' : 'Tap once each time you pass the line.'}</p>
  ${(() => {
    const o = [['voice', c.goal === 'intervals' || c.goal === 'chase' ? 'Say each change' : 'Speak splits', c.source !== 'indoor' || c.goal === 'intervals'], ['autoFinish', 'Stop at the goal', c.goal === 'distance' || c.goal === 'time'], ['autoPause', 'Pause when I stop', c.source === 'gps' && c.goal !== 'intervals' && c.goal !== 'chase'], ['mapTiles', 'Show routes on a map', c.source === 'gps', 'From OpenStreetMap, which then sees the area you were in']].filter((x) => x[2]), on = o.filter(([k]) => c[k]).map(([, l]) => l.toLowerCase());
    return `<details class="rt-more"${_opts ? ' open' : ''} ontoggle="rtOpts(this.open)"><summary><span>Options</span><em>${c.goal === 'distance' && act.show === 'pace' && c.pacing === 'pace' && c.paceSec ? `${fmtTime(c.paceSec)}/${u()}, ` : ''}${on.length ? on.join(', ') : 'all off'}</em>${icon('chevron-right')}</summary>
  ${c.goal === 'distance' && act.show === 'pace' ? `<div class="snd-row rt-pacing"><div class="snd-name">Pacing</div>${segGroup([{ id: 'none', label: 'None' }, { id: 'pace', label: 'Target pace' }, ...(best ? [{ id: 'best', label: `Race my best (${fmtTime(best.sec)})` }] : [])], c.pacing === 'best' && !best ? 'none' : c.pacing, "rtSet('pacing','%')")}</div>
  ${c.pacing === 'pace' ? `<label class="rt-field">Target pace (m:ss per ${u()})<input class="p5-in" inputmode="numeric" data-mss placeholder="7:30" value="${c.paceSec ? fmtTime(c.paceSec) : ''}" onchange="rtPace(this.value)"></label>` : ''}` : ''}
${o.map(([k, l, , note]) => `<div class="snd-row"><div><div class="snd-name">${l}</div>${note ? `<div class="snd-note">${note}</div>` : ''}</div><button class="switch" role="switch" aria-checked="${!!c[k]}" aria-label="${l}" onclick="rtSet('${k}', ${!c[k]})"><i></i></button></div>`).join('')}
    ${c.source === 'gps' ? `<p class="dim fs13">GPS is usually within 1 to 3%.${c.autoPause && c.goal === 'distance' ? ' A run that was paused at a stop is not kept as a best.' : ''}${act.sources.includes('track') ? ' For an exact time, use a measured track.' : ''}</p>` : ''}</details>`;
  })()}
</div>
${Object.keys(B).length ? `${sectionHead('Your bests')}<div class="card rt-bests">${Object.entries(B).map(([k, b]) => { const [id, src, a] = k.split(':'); const A = T.activityOf(a || 'run'); return `<div><span class="label">${A.id === 'run' ? '' : `${A.label}, `}${esc(T.ALL_DISTANCES.find((d) => d.id === id)?.label || id)} · ${srcLabel(src)}</span><b class="mono">${fmtTime(b.sec)}</b></div>`; }).join('')}</div>` : ''}
${recent.length ? `${sectionHead('Recent')}<div class="card rt-recent">${recent.map((e) => `<button class="rt-recent-row" onclick="pastOpen('c', ${Number(e.id) || 0})"><span>${T.activityOf(actOfEntry(e)).icon} ${esc(wasAt(e.date).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }))}</span><span class="mono">${entryDistM(e) ? `${fmtDist(entryDistM(e))} ${u()}` : ''}</span><span class="mono">${fmtTime(e.timeSec)}</span><span class="muted fs11">${srcLabel(e.source)}</span></button>`).join('')}</div>` : ''}
<button class="btn btn-secondary w100" onclick="navigate('past')">All your activities and their map</button>`;
}

function ivHTML(c) {
  const g = c.iv, opt = (list, now) => `${list.some((x) => JSON.stringify(x) === JSON.stringify(now)) ? '' : `<option selected value='${JSON.stringify(now)}'>${sizeTxt(now)}</option>`}${list.map((x) => `<option value='${JSON.stringify(x)}'${JSON.stringify(x) === JSON.stringify(now) ? ' selected' : ''}>${sizeTxt(x)}</option>`).join('')}`;
  const S = (l) => l.map((sec) => ({ sec })), M = (l) => (c.source === 'indoor' ? [] : l).map((m) => ({ m })), easy = (k, l) => `<label class="rt-field">${l}<select class="input" onchange="rtIv('${k}', this.value)">${[...new Set([0, 180, 300, 600, 900, g[k]])].sort((a, b) => a - b).map((v) => `<option value="${v}"${v === g[k] ? ' selected' : ''}>${v ? timeTxt(v) : 'None'}</option>`).join('')}</select></label>`;
  return `<div class="rt-chips">${ivSets(c.activity).map(([l, v], i) => `<button class="rt-chip ${sameIv(v, g) ? 'is-on' : ''}" onclick="rtIv('set', ${i})"><b>${l}</b></button>`).join('')}</div>
  <div class="rt-iv"><div class="rt-field">Times<div class="pl-step"><button aria-label="Fewer" onclick="rtIv('reps', ${g.reps - 1})" ${g.reps <= 1 ? 'disabled' : ''}>−</button><b>${g.reps}</b><button aria-label="More" onclick="rtIv('reps', ${g.reps + 1})" ${g.reps >= 50 ? 'disabled' : ''}>+</button></div></div>
  <label class="rt-field">Hard<select class="input" onchange="rtIv('work', this.value)">${opt([...M([100, 200, 400, 600, 800, 1000, 1609, 2000]), ...S([20, 30, 45, 60, 90, 120, 180, 240, 300, 480, 600])], g.work)}</select></label>
  <label class="rt-field">Easy between<select class="input" onchange="rtIv('rest', this.value)">${opt([...S([15, 30, 45, 60, 90, 120, 180, 240, 300]), ...M([100, 200, 400])], g.rest)}</select></label>
  ${easy('warm', 'Warm-up')}${easy('cool', 'Cool-down')}</div>
  <p class="dim fs13">${ivText(g)}. ${c.voice ? 'A voice says when to go and when to ease off.' : 'A sound marks each change.'}</p>`;
}
window.rtIv = (k, v) => {
  const c = cfg(), g = { ...c.iv };
  if (k === 'set') Object.assign(g, ivSets(c.activity)[v]?.[1] || {});
  else if (k === 'work' || k === 'rest') { try { g[k] = JSON.parse(v); } catch { return; } } else if (['reps', 'warm', 'cool'].includes(k)) g[k] = Number(v); else return;
  c.iv = T.cleanIntervals(g); save(); cue('select'); redraw();
};

// The tracker in short, for Activities: pick, press, go. It uses the last
// setup, and says what that is.
export function startCardHTML() {
  if (PHASE !== 'setup') {
    const a = T.activityOf(META?.activity || 'run').label, over = PHASE === 'done';
    return `<section class="card pa-start"><div class="card-head"><h2>${over ? `${a} finished, not saved yet` : `${a} in progress`}</h2></div>${over ? `<p class="pg-lead">${RUN.source === 'indoor' ? '' : `${fmtDist(T.result(RUN).distM)} ${u()} in `}${fmtTime(T.result(RUN).sec)}</p>` : ''}<button class="btn btn-fire btn-lg w100" onclick="rtOpen()">${over ? 'Save it' : 'Back to it'}</button><button class="btn btn-secondary btn-lg w100" onclick="logActivity()">Log an activity</button></section>`;
  }
  const c = cfg(), goal = goalOf(c), act = T.activityOf(c.activity), how = { gps: 'GPS', indoor: 'Indoors, by the clock', track: `Laps of ${c.lapM} m`, treadmill: `Treadmill at ${fromMps(c.speed)} ${speedUnit()}` }[c.source];
  return `<section class="card pa-start"><div class="card-head"><h2>Start one now</h2><button class="sec-link" onclick="navigate('run')">Change goal</button></div>
  <div class="snd-chips" role="group" aria-label="Activity">${acts().map((a) => `<button class="seg-btn${a.id === c.activity ? ' active' : ''}" aria-pressed="${a.id === c.activity}" onclick="rtSet('activity','${a.id}')">${a.short || a.label}</button>`).join('')}</div>
  <p class="dim fs13">${how}${c.source === 'gps' ? '. Keep the screen on while you are out' : ''}</p>
  <div class="pa-two"><button class="btn btn-fire btn-lg" onclick="rtQuick()">Start ${esc(goal.kind === 'open' ? act.label.toLowerCase() : `${goalLabel(goal)} ${act.label.toLowerCase()}`)}</button><button class="btn btn-secondary btn-lg" onclick="logActivity()">Log an activity</button></div></section>`;
}
const entryDistM = (e) => (Number(e.distM) > 0 ? Number(e.distM) : (Number(e.distanceMiles) || 0) * MI);
const srcLabel = (s) => (s === 'gps' ? 'GPS' : s === 'indoor' ? 'indoors' : s === 'track' ? 'track' : 'treadmill');
const runName = (goal, source, act = 'run') => `${goal && goal.kind !== 'open' ? `${goalLabel(goal)} ` : ''}${T.activityOf(act).label.toLowerCase()}${source === 'treadmill' ? ' (treadmill)' : source === 'track' ? ' (track)' : source === 'indoor' ? ' (indoors)' : ''}`;
const climbTxt = climbSay;

const DOING = { run: 'Running', walk: 'Walking', hike: 'Hiking', ruck: 'Rucking', ride: 'Riding', push: 'Pushing', hand: 'Hand cycling' };
function runHTML() {
  const g = META?.goal || { kind: 'open' }, act = T.activityOf(META?.activity), live = PHASE === 'running', C = (2 * Math.PI * 108).toFixed(1);
  const track = META?.source === 'track', tread = META?.source === 'treadmill', inn = META?.source === 'indoor', steps = live && !!RUN?.steps && !g.chase;
  const vs = g.chase ? 'Got away' : steps ? 'Next' : RUN?.reached ? (g.kind === 'distance' ? goalLabel(g, act.id) : 'Goal') : META?.target ? 'Against target' : g.kind === 'distance' ? 'To go' : g.kind === 'time' ? 'Time left' : 'Last split';
  const belt = (k, less, more, id, by) => `<div class="ro-belt"><button data-belt="${k}" data-by="-${by}" aria-label="${less}">−</button><b id="${id}"></b><button data-belt="${k}" data-by="${by}" aria-label="${more}">+</button></div>`;
  return `<header class="ro-top"><button class="ro-btn" onclick="rtAway()" aria-label="${live ? 'Put away, still recording' : 'Cancel'}">${live ? icon('chevron-right') : '✕'}</button><span class="ro-name"><b>${esc(goalLabel(g, act.id).replace(/^Open /, '').replace(/^./, (x) => x.toUpperCase()))}</b><small id="rt-gps"></small></span>${live ? `<button class="ro-btn" id="rt-lock-btn" onclick="rtLock()" aria-label="Pocket screen: black, and takes no taps">${icon('lock')}</button>` : '<span class="ro-btn"></span>'}</header>
<div class="ro-body rt-run" id="rt-run">
  <div class="rt-dial">
    <svg viewBox="0 0 240 240" class="rt-ring" aria-hidden="true">${tickMask('rt-ticks')}<g mask="url(#rt-ticks)"><circle cx="120" cy="120" r="108" class="it-track"/><circle cx="120" cy="120" r="108" class="rt-arc" transform="rotate(-90 120 120)" style="stroke-dasharray:${C};stroke-dashoffset:${C}"/></g></svg>
    <div class="rt-dial-in"><div class="rt-state" id="rt-state"></div><div class="rt-dist" id="rt-dist">0.00</div><div class="rt-unit" id="rt-unit">${u()}</div><div class="rt-time" id="rt-time">0:00</div></div>
  </div>
  ${live && inn ? (steps || g.kind === 'time' && !RUN?.reached ? `<div class="ro-stats"><div><b id="rt-vs">—</b><span id="rt-vs-l">${vs}</span></div></div>` : '') : live ? `<div class="ro-stats"><div><b id="rt-pace">—</b><span>${act.show === 'speed' ? 'Speed now' : 'Pace now'}</span></div><div><b id="rt-avg">—</b><span>Average</span></div><div><b id="rt-vs">—</b><span id="rt-vs-l">${esc(vs)}</span></div></div>` : ''}
  ${live && tread ? `<div class="ro-belts">${belt('speed', 'Slower', 'Faster', 'rt-belt', 0.1)}${belt('incline', 'Less incline', 'More incline', 'rt-incl', 0.5)}</div><div class="snd-chips" id="rt-speeds" role="group" aria-label="Back to an earlier speed"></div>` : ''}
  <div id="rt-find"></div>
</div>
<footer class="ro-foot">${live && track ? (steps ? '' : '<button class="btn btn-fire btn-lg rt-lap" onclick="rtLap()">Lap</button>') : ''}${steps ? `<button class="btn ${track ? 'btn-fire rt-lap' : 'btn-secondary'} btn-lg" id="rt-next" onclick="rtNext()">Next</button>` : ''}
  ${live ? '<div class="ro-two"><button class="btn btn-secondary btn-lg" id="rt-pause" onclick="rtPause()">Pause</button><button class="btn btn-secondary btn-lg" data-hold="rtFinish" data-hold-ask="Finish now?" data-hold-yes="Finish">Hold to finish</button></div>' : '<button class="btn btn-secondary btn-lg w100" onclick="rtCancel()">Cancel</button>'}</footer>`;
}

// Live values — written into the existing nodes, never a re-render, so a
// tap on Lap never lands on a button that has just been replaced.
function paint() {
  const now = Date.now();
  if (PHASE === 'running' && RUN) {
    const e = T.elapsed(RUN, now);
    const paused = RUN.pausedAt != null;
    const g = RUN.goal;
    const inn = RUN.source === 'indoor', far = inn ? '' : `${fmtDist(RUN.dist)} ${u()} · `;
    titleMirror(`${far}${fmtTime(e)}`);
    mini({ txt: `${T.activityOf(RUN.activity).icon} ${far}${fmtTime(e)}` });
    if (document.getElementById('rt-lock')) {
      const l = T.stepLeft(RUN, now), put = (id, v) => { const el = document.getElementById(id); if (el.textContent !== v) el.textContent = v; };
      put('rt-lock-d', inn ? fmtTime(e) : `${fmtDist(RUN.dist)} ${u()}`); put('rt-lock-t', inn ? '' : fmtTime(e)); put('rt-lock-s', paused ? 'Paused' : l && RUN.goal.chase && l.st.k !== 'work' ? 'Easy, and listen' : l ? `${l.st.k === 'work' ? `Rep ${l.st.n} of ${RUN.goal.reps}` : { warm: 'Warm-up', rest: 'Easy', cool: 'Cool-down' }[l.st.k]}, ${l.sec != null ? fmtTime(Math.ceil(l.sec)) : `${Math.round(l.m)} m`}` : inn ? '' : rateOf(RUN.activity, T.currentPace(RUN, now)));
    }
    const root = document.getElementById('rt-run');
    if (!root) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; };
    const left = T.stepLeft(RUN, now);
    const calm = left && RUN.goal.chase && left.st.k !== 'work';      // when the next one comes is not said
    if (left && !calm) {
      const st = left.st;
      set('rt-dist', left.sec != null ? fmtTime(Math.ceil(left.sec)) : RUN.source === 'track' ? sizeTxt(st) : `${Math.round(left.m)}`); set('rt-unit', left.sec != null ? 'left' : RUN.source === 'track' ? 'tap Next at the line' : 'metres left');
      set('rt-time', `${far}${fmtTime(e)}${inn ? ' in all' : ''}`);
    } else if (inn) { set('rt-dist', fmtTime(e)); set('rt-unit', ''); set('rt-time', ''); }
    else { set('rt-dist', fmtDist(RUN.dist)); set('rt-unit', u()); set('rt-time', fmtTime(e)); }
    set('rt-state', paused ? (RUN.hold ? 'Waiting for you' : 'Paused') : calm ? 'Easy, and listen' : left && RUN.goal.chase ? 'They are behind you' : left ? { warm: 'Warm-up', cool: 'Cool-down', rest: 'Easy', work: `Rep ${left.st.n} of ${RUN.goal.reps}` }[left.st.k] : RUN.source === 'gps' && RUN.fixes.used === 0 ? 'Set off' : DOING[RUN.activity] || 'Running');
    set('rt-pace', rateOf(RUN.activity, T.currentPace(RUN, now)));
    set('rt-avg', RUN.dist > 20 ? rateOf(RUN.activity, e / RUN.dist) : '—');
    if (left && RUN.goal.chase) { const s = T.chaseScore(RUN.segs); set('rt-vs', `${s.away} of ${s.n}`); root.dataset.step = left.st.k; }
    else if (left) { const n = RUN.steps[RUN.step + 1]; set('rt-vs', !n ? 'Finish' : n.k === 'work' ? sizeTxt(n) : `${n.k === 'cool' ? 'Cool-down' : 'Easy'} ${sizeTxt(n)}`); root.dataset.step = left.st.k; }
    else if (META.target && !RUN.reached) { const v = T.vsTarget(RUN, now, META.target); set('rt-vs', v == null ? '—' : `${v >= 0 ? '+' : '−'}${fmtTime(Math.abs(v))} ${v >= 0 ? 'ahead' : 'behind'}`); root.dataset.vs = v == null ? '' : v >= 0 ? 'ahead' : 'behind'; }
    else if (RUN.reached) set('rt-vs', META.goal.kind === 'distance' ? fmtTime(RUN.reached.e) : 'Done');
    else if (g.kind === 'distance') set('rt-vs', `${fmtDist(Math.max(0, g.m - RUN.dist))} ${u()}`);
    else if (g.kind === 'time') set('rt-vs', fmtTime(Math.max(0, g.sec - e)));
    else set('rt-vs', RUN.splits.length ? fmtTime(T.splitTimes(RUN).at(-1)) : '—');
    const frac = calm ? e / (g.mins * 60) : left ? 1 - (left.sec ?? left.m) / (left.st.sec || left.st.m) : g.kind === 'distance' ? RUN.dist / g.m : g.kind === 'time' ? e / g.sec : inn ? (e % 60) / 60 : (RUN.dist % unitM()) / unitM();
    const arc = root.querySelector('.rt-arc'); const C = 2 * Math.PI * 108;
    if (arc) arc.style.strokeDashoffset = String(C * (1 - Math.max(0, Math.min(1, frac))));
    root.classList.toggle('is-paused', paused);
    const pb = document.getElementById('rt-pause'); if (pb) { const t = paused ? 'Resume' : 'Pause'; if (pb.textContent !== t) { pb.textContent = t; pb.classList.toggle('btn-fire', paused); pb.classList.toggle('btn-secondary', !paused); } }
    const gps = document.getElementById('rt-gps'); if (gps) set('rt-gps', RUN.source !== 'gps' ? { track: `Laps of ${RUN.lapM} m`, treadmill: 'Treadmill', indoor: 'Indoors' }[RUN.source] : GPS.err ? 'GPS lost' : GPS.acc == null ? 'Finding GPS' : `GPS ${GPS.acc <= 12 ? 'good' : GPS.acc <= 25 ? 'fair' : 'weak'}, ±${Math.round(GPS.acc)} m`);
    if (RUN.source === 'treadmill') {
      set('rt-belt', `${fromMps(RUN.speed.mps)} ${speedUnit()}`);
      const climb = T.beltAt(RUN, e).climb;
      set('rt-incl', `${(RUN.incline || 0).toFixed(1)}% incline`); if (climb >= 1) set('rt-gps', `Treadmill, ${climbTxt(climb)} climbed`);
      const l = T.beltSpeeds(RUN, now).map(fromMps), box = document.getElementById('rt-speeds'), k = l.join(); if (box && box.dataset.k !== k) { box.dataset.k = k; box.innerHTML = l.map((v) => `<button class="seg-btn" onclick="rtSpeedTo(${v})">${v} ${speedUnit()}</button>`).join(''); }
    }
    return;
  }
  if (PHASE === 'done') return mini({ txt: `${T.activityOf(RUN?.activity).label} not saved yet` });
  if (PHASE === 'locating' || PHASE === 'countdown') {
    const root = document.getElementById('rt-run'); if (!root) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; };
    if (PHASE === 'countdown') { set('rt-state', 'Get ready'); set('rt-dist', String(Math.max(1, Math.ceil((_cdEnd - Date.now()) / 1000)))); set('rt-unit', ''); set('rt-time', ''); const f = document.getElementById('rt-find'); if (f?.firstChild) f.innerHTML = ''; }
    else {
      set('rt-state', GPS.err ? 'No GPS' : 'Finding GPS'); set('rt-dist', GPS.acc != null ? `±${Math.round(GPS.acc)}` : '…'); set('rt-unit', GPS.acc != null ? 'metres' : ''); set('rt-time', '');
      // Written only when it changes, so a tap lands on the button it was meant for.
      const f = document.getElementById('rt-find'), k = `${GPS.err || ''}|${GPS.acc != null}`; if (f && f.dataset.k !== k) { f.dataset.k = k; f.innerHTML = GPS.err ? `<p class="p5-note is-red" role="alert">${esc(GPS.err)}</p>` : `<p class="dim fs14">It starts by itself once GPS is within 25 metres.</p>${GPS.acc != null ? '<button class="btn btn-secondary" onclick="rtGo()">Start anyway</button>' : ''}`; }
    }
  }
}
function splitsHTML(run) {
  const st = T.splitTimes(run);
  if (!st.length) return '';
  const best = Math.min(...st);
  // Mark the fastest split — once, and only when the splits actually differ.
  const bi = st.some((x) => x !== best) ? st.indexOf(best) : -1;
  return `<div class="label">Splits${!run.splitM ? '' : run.source === 'track' ? ` · per ${run.lapM} m lap` : ` · every ${fmtDist(run.splitM, run.splitM % unitM() ? 2 : 0)} ${u()}`}</div>${st.map((s, i) => `<div class="rt-split ${i === bi ? 'is-best' : ''}"><span class="mono">${i + 1}</span><span class="mono">${fmtTime(s)}</span><span class="mono muted">${fmtTime(run.splits[i].e)}</span><i style="width:${Math.min(100, (best / s) * 100).toFixed(0)}%"></i></div>`).join('')}`;
}

// Each rep with its time and pace, the quickest marked when they differ.
function repsHTML(segs, act, chase = false) {
  const w = segs.filter((x) => x.k === 'work'); if (!w.length) return '';
  const got = chase && T.chaseScore(segs);
  const rate = (x) => (x.m > 0 ? x.sec / x.m : Infinity), full = w.filter((x) => !x.cut), best = full.length > 1 && full.some((x) => Math.abs(rate(x) - rate(full[0])) > 0.004) ? full.reduce((a, b) => (rate(b) < rate(a) ? b : a)) : null;
  const m = w.reduce((a, x) => a + x.m, 0);
  return `<div class="label">${got ? (got.n ? `Got away ${got.away} of ${got.n} time${got.n === 1 ? '' : 's'}` : `${w.length} chase${w.length === 1 ? '' : 's'}`) : `${w.length} rep${w.length === 1 ? '' : 's'}`}${m ? ` · ${fmtDist(m)} ${u()} hard` : ''}</div>${w.map((x, i) => `<div class="rt-split ${x === best ? 'is-best' : ''}"><i style="width:${x.m && Number.isFinite(rate(x)) ? Math.max(8, Math.min(100, 100 * Math.min(...w.map(rate)) / rate(x))).toFixed(0) : 100}%"></i><span class="mono">${i + 1}${x.cut ? ' (cut short)' : ''}${got && got.each[i] != null ? (got.each[i] ? ' away' : ' caught') : ''}</span><span class="mono">${fmtTime(x.sec)}${x.m ? ` · ${x.m >= 1000 ? `${fmtDist(x.m)} ${u()}` : `${x.m} m`}` : ''}</span><span class="mono">${x.m ? rateOf(act, rate(x)) : ''}</span></div>`).join('')}`;
}
// Pace and height along the way, drawn once the page is up (mountMaps).
let _prof = null;
function chartsHTML(route, act) {
  const p = route && T.profile(route); _prof = p && { p, act };
  if (!p) return '';
  const speed = T.activityOf(act).show === 'speed', high = p[0].alt != null && Math.max(...p.map((x) => x.alt)) - Math.min(...p.map((x) => x.alt)) >= 5;
  return `<div class="rt-charts"><h3 class="brief-h">${speed ? 'Speed' : 'Pace'}</h3><div class="chart-wrap" style="height:150px"><canvas id="rt-c-pace" role="img" aria-label="${speed ? 'Speed' : 'Pace'} along the way"></canvas></div>${high ? '<h3 class="brief-h">Height</h3><div class="chart-wrap" style="height:110px"><canvas id="rt-c-alt" role="img" aria-label="Height along the way"></canvas></div>' : ''}</div>`;
}
function mountCharts() {
  if (!_prof || !document.querySelector('.page.active #rt-c-pace')) return;
  const { p, act } = _prof, speed = T.activityOf(act).show === 'speed', U = unitM(), labels = p.map((x) => `${(x.d / U).toFixed(x.d ? 1 : 0)} ${u()}`), total = p.at(-1).d;
  const mid = [...p].sort((a, b) => a.pace - b.pace)[p.length >> 1].pace, avg = p.reduce((a, x) => a + x.pace, 0) / p.length;
  const pace = p.map((x) => (speed ? 3600 / (x.pace * U) : Math.min(x.pace, mid * 2) * U / 60));
  initRouteChart('rt-c-pace', labels, pace, { reverse: !speed, color: 'fire', fmt: speed ? (v) => `${v.toFixed(1)}<span> ${speedUnit()}</span>` : (v) => `${fmtTime(v * 60)}<span>/${u()}</span>`, tick: speed ? (v) => Math.round(v) : (v) => fmtTime(v * 60), rest: speed ? (3600 / (avg * U)) : avg * U / 60, note: `average over ${(total / U).toFixed(1)} ${u()}` });
  if (document.getElementById('rt-c-alt')) { const k = imperial() ? 3.28084 : 1, l = p.map((x) => x.alt * k), un = imperial() ? 'ft' : 'm'; initRouteChart('rt-c-alt', labels, l, { color: 'steel', fmt: (v) => `${Math.round(v)}<span> ${un}</span>`, tick: (v) => Math.round(v), rest: Math.max(...l), note: 'highest point' }); }
}

// Finished, not saved yet. Everything typed here is kept in the draft at once.
function doneHTML() {
  const r = T.result(RUN), pr = isPR(r), act = T.activityOf(RUN.activity), prev = META.best, goal = r.goalSec || r.sec, name = act.label.toLowerCase(), tread = RUN.source === 'treadmill', inn = RUN.source === 'indoor';
  const p500 = state.p500 && state.p500.status !== 'setup' && act.id === 'run' && META.goal.id === '2mi' && r.goalDone;
  const climb = r.climbM >= 1 ? r.climbM : T.routeClimb(RUN.route), shoes = (state.gear || []).filter((g) => !g.done && g.use.includes(act.id === 'ruck' ? 'walk' : act.id)), worn = META.gear === undefined ? gearFor(state.gear, act.id === 'ruck' ? 'walk' : act.id)?.id : META.gear;
  const line = pr ? `<p class="rt-pr">New best: ${esc(goalLabel(META.goal, act.id))} in ${fmtTime(goal)}${prev ? `, ${fmtTime(prev - goal)} faster` : ''}</p>` : META.goal.kind === 'distance' && r.goalDone ? `<p class="dim fs14">${esc(goalLabel(META.goal, act.id))} in ${fmtTime(goal)}${prev ? `. Your best is ${fmtTime(prev)}` : ''}</p>` : '';
  const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  return `<header class="ro-top"><button class="ro-btn" onclick="rtAway()" aria-label="Save it later">${icon('chevron-right')}</button><span class="ro-name"><b>${act.label} finished</b><small>Not saved yet</small></span><button class="btn btn-ghost btn-sm" onclick="rtThrow()">Discard</button></header>
<div class="ro-body ro-done${pr ? ' is-pr' : ''}">
  <div class="ro-sum">${inn ? '' : `<p class="big-n">${fmtDist(r.distM)}<small>${u()}</small></p>`}<p class="big-n">${fmtTime(r.sec)}</p></div>
  ${line}${RUN.source === 'gps' && r.distM < 30 ? `<p class="dim fs14">GPS measured no distance. Once it is saved you can type it in with Edit.</p>` : ''}
  <div class="ro-stats">${inn ? '' : stat(rateOf(act.id, r.paceSecPerM), act.show === 'speed' ? 'Average speed' : 'Average pace')}${META.pack ? stat(packSay(META.pack), 'In the pack') : ''}${climb ? stat(climbTxt(climb), 'Climbed') : ''}${r.stopSec ? stat(fmtTime(r.stopSec), 'Standing still') : ''}</div>
  ${tread ? `<label class="rt-field rt-wide">What the treadmill showed (${u()})<input id="rt-cal" class="p5-in" type="number" inputmode="decimal" step="0.01" min="0.01" value="${fmtDist(r.distM)}" onchange="rtCalibrate()"></label>` : ''}
  ${inn ? `<h3 class="brief-h">${act.id === 'push' ? 'How far it was, if you know' : act.id === 'hand' ? 'What the machine showed, if you like' : 'What the bike showed, if you like'}</h3><div class="rt-two"><label class="rt-field">Distance (${u()})<input id="rt-far" class="p5-in" type="number" inputmode="decimal" step="0.01" min="0" placeholder="Not needed" value="${Number(META.farM) > 0 ? fmtDist(META.farM) : ''}" oninput="rtNote('farM', this.value)"></label>${act.id === 'push' ? '' : `<label class="rt-field">Average power (watts)<input id="rt-watts" class="p5-in" type="number" inputmode="numeric" min="0" placeholder="Not needed" value="${Number(META.watts) > 0 ? Number(META.watts) : ''}" oninput="rtNote('watts', this.value)"></label>`}</div>` : ''}
  <label class="rt-field rt-wide">Average heart rate, if you wore something that counts it<input id="rt-hr" class="p5-in" type="number" inputmode="numeric" min="30" max="250" placeholder="Not needed" value="${Number(META.hr) > 0 ? Number(META.hr) : ''}" oninput="rtNote('hr', this.value)"></label>
  <h3 class="brief-h">How hard was it?</h3><div class="snd-chips" role="group" aria-label="How hard was it?">${HARD.map(([k, l]) => `<button class="seg-btn${META.hard === k ? ' active' : ''}" aria-pressed="${META.hard === k}" onclick="rtHard('${k}')">${l}</button>`).join('')}</div>
  ${shoes.length ? `<label class="rt-field rt-wide">${act.id === 'ride' ? 'Bike' : 'Shoes'}<select class="input" id="rt-gear" onchange="rtNote('gear', this.value)">${shoes.map((g) => `<option value="${Number(g.id)}"${g.id === worn ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}<option value=""${worn ? '' : ' selected'}>None</option></select></label>` : ''}
  <label class="rt-field rt-wide">Notes<input id="rt-notes" class="p5-in" maxlength="300" placeholder="Route, weather, how it felt" value="${esc(META.notes || '')}" oninput="rtNote('notes', this.value)"></label>
  ${p500 ? `<label class="p5-check"><input type="checkbox" id="rt-p500" checked> Record as my Project 500 2-mile result${RUN.source === 'gps' ? ' (measured by GPS, so an estimate)' : ''}</label>` : ''}
  ${RUN.source === 'gps' && RUN.route.length > 1 ? sketchHTML([RUN.route]) : ''}
  <div class="rt-splits">${r.reps?.length ? repsHTML(r.reps, act.id, META.goal.chase) : splitsHTML(RUN)}</div>
  ${RUN.source === 'gps' && RUN.gaps ? `<p class="dim fs13">GPS dropped out ${RUN.gaps === 1 ? 'once' : `${RUN.gaps} times`}${RUN.gapSec >= 60 ? `, for ${spanWord(RUN.gapSec / 60)}` : ''}. That part is counted in a straight line.</p>` : ''}
</div>
<footer class="ro-foot"><div class="ro-two"><button class="btn btn-secondary btn-lg" onclick="rtOn()">Keep going</button><button class="btn btn-fire btn-lg" onclick="rtSave()">Save ${name}</button></div></footer>`;
}
const photoBtn = () => '<button class="btn btn-secondary btn-sm" onclick="rtPhoto(\'one\')">Share a picture</button>';

// A saved activity from Activities (one row of engine/past.js): what was
// recorded for it, whether it was tracked here, imported or typed in.
export function viewHTML(x) {
  const e = x.entry, { distM, sec } = x, act = x.kind;
  const splitM = Number(e.splitM) || 0, route = routeOf(e) || [];
  let acc = 0;
  const splits = (Array.isArray(e.splits) ? e.splits : []).map(Number).filter((v) => v > 0).map((v, i) => ({ n: i + 1, e: (acc += v) }));
  const g = e.goal, goal = g?.kind === 'intervals' ? T.cleanIntervals(g) : (g?.kind === 'distance' && Number(g.m) > 0) || (g?.kind === 'time' && Number(g.sec) > 0) ? g : { kind: 'open' }, reps = cleanReps(e.reps);
  const stat = (l, v) => (v ? `<div><b>${esc(v)}</b><span>${l}</span></div>` : '');
  const n = (v) => (Number(v) > 0 ? Math.round(Number(v)) : 0), feet = act !== 'other', wet = isWater(x.key), pool = x.key === 'swim' ? cleanPool(e.pool) : null, climb = climbOf(e);
  return `
<div class="card rt-done">
  <div class="label">${esc(e.title ? x.name : goal.kind === 'open' || e.goalSec ? x.name : `${goalLabel(goal, act)} ${x.name.toLowerCase()}`)}${x.tracked ? ` · ${srcLabel(e.source)}` : ''} · ${esc(new Date(x.t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', ...(x.timed ? { hour: 'numeric', minute: '2-digit' } : {}) }))}${e.calibrated ? ' · matched to the machine' : ''}</div>
  <div class="ro-sum">${distM ? `<p class="big-n">${wet ? waterSay(x.key, distM, e).replace(/ (.*)/, '<small>$1</small>') : `${fmtDist(distM)}<small>${u()}</small>`}</p>` : ''}${sec || !distM ? `<p class="big-n">${sec ? (x.exact ? fmtTime(sec) : spanWord(sec / 60)) : '—'}</p>` : ''}</div>
  <div class="ro-stats">
    ${wet && distM && sec ? stat(...waterRate(x.key, sec / distM, e).split('/').reverse().map((v, i) => (i ? v : `Each ${v}`))) : ''}${pool && distM ? stat('Lengths', `${lengthsOf(distM, pool)} of ${pool.len} ${pool.unit}`) : ''}${feet && distM && sec ? (T.activityOf(act).show === 'speed' ? '' : stat('Average pace', fmtPace(sec / distM))) + stat('Average speed', `${fromMps(distM / sec).toFixed(1)} ${speedUnit()}`) : ''}${Number(e.goalSec) > 0 && goal.kind === 'distance' ? stat(goalLabel(goal, act), fmtTime(Number(e.goalSec))) : ''}
    ${stat('In the pack', x.pack && packSay(x.pack))}${stat('Hardest climb', x.grade?.g)}${stat('Average power', wattsOf(e) && `${wattsOf(e)} W`)}${stat('Climb', climb >= 1 && climbTxt(climb))}${stat('Stopped', Number(e.stopSec) > 0 && fmtTime(Number(e.stopSec)))}${stat(`Average heart rate${heartSay(n(e.avgHR || e.hr))}`, n(e.avgHR || e.hr) && `${n(e.avgHR || e.hr)} bpm`)}${stat('Highest heart rate', n(e.maxHR) && `${n(e.maxHR)} bpm`)}${stat('Cadence', n(e.cadence) && `${n(e.cadence)} a minute`)}${stat('Energy', n(e.calories) && `${n(e.calories)} kcal`)}${stat(act === 'ride' ? 'Bike' : 'Shoes', gearName(e.gear))}${stat('How hard', hardWord(e.intensity))}${stat('Effort', n(e.rpe) && `${Math.min(10, n(e.rpe))} of 10`)}${stat('Where', !x.tracked && feet && ['Outdoor', 'Treadmill', 'Track', 'Indoor'].includes(e.surface) && e.surface)}
  </div>
  ${heartTimeHTML(e.hrBins)}
  ${route.length > 1 ? mapBlock([route], x.name) : !x.tracked ? '' : `<p class="muted fs12">${e.source === 'gps' ? (e.routeKept ? 'Its map is not on this device.' : 'Its map was not kept. If it is on Strava or in a GPX file, importing that adds the map back.') : `No map: ${e.source === 'indoor' ? 'this was indoors' : e.source === 'treadmill' ? 'this was on a treadmill' : e.source === 'track' ? 'this was counted in laps' : 'only activities recorded with GPS have one'}.`}</p>`}
  ${chartsHTML(route, act)}
  ${reps.length ? `<div class="rt-splits">${repsHTML(reps, act, goal.chase)}</div>` : splits.length ? `<div class="rt-splits">${splitsHTML({ source: e.source, splitM, lapM: splitM, splits })}</div>` : ''}
  ${e.type === 'Custom' ? (String(e.notes || '').includes(' · ') ? `<p class="fs13">${esc(e.notes.split(' · ').slice(1).join(' · '))}</p>` : '') : e.notes ? `<p class="fs13">${esc(e.notes)}</p>` : ''}
  ${x.tracked ? exportHTML(route.length > 1) : sec ? `<div class="rt-export"><div class="p5-btns"><button class="btn btn-secondary btn-sm" onclick="movePhoto('${x.log === 'a' ? 'a' : 'c'}', ${x.id})">Share a picture</button></div></div>` : ''}
</div>`;
}

const gearName = (id) => (id && (state.gear || []).find((g) => g.id === id)?.name) || '';
function exportHTML(hasRoute) {
  return `<div class="rt-export">
  <div class="label">Export &amp; share</div>
  <div class="p5-btns">${hasRoute ? '<button class="btn btn-secondary btn-sm" onclick="rtExport(\'gpx\')">⇩ GPX</button>' : ''}<button class="btn btn-secondary btn-sm" onclick="rtExport('tcx')">⇩ TCX</button>${photoBtn()}</div>
  <details class="rt-how"><summary>How to put it on Strava</summary><p class="dim fs13">On strava.com choose +, Upload activity, File. Garmin Connect and others take the same files. ${hasRoute ? 'TCX keeps this app’s distance and splits; with GPX, Strava measures the route itself.' : 'TCX has the distance and a lap for each split.'} It cannot be sent by itself: that needs a server, and this app has none.</p></details>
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
export function mapBlock(routes, label, { heat = false, ids = null } = {}) {
  const rs = (Array.isArray(routes) ? routes : []).map((r) => (Array.isArray(r) ? r : []).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1]))).filter((r) => r.length > 1);
  if (!rs.length) return '';
  const pts = rs.flat();
  const c = cfg();
  if (c.mapTiles === true) {
    const key = `m${++_mapSeq}`;
    MAPS.set(key, { routes: rs, points: pts, heat, ids: ids?.length === rs.length ? ids : null });
    while (MAPS.size > 8) MAPS.delete(MAPS.keys().next().value);
    return `<div class="rt-map" data-map="${key}" role="img" aria-label="Map of the route — ${esc(label)}">
  <div class="rt-map-layer"></div>
  <div class="rt-map-ctl"><button type="button" onclick="rtMapZoom(this,1)" aria-label="Zoom in">＋</button><button type="button" onclick="rtMapZoom(this,-1)" aria-label="Zoom out">−</button><button type="button" onclick="rtMapZoom(this,0)" aria-label="Fit the route">⤢</button></div>
  <div class="rt-map-attr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</div>
</div>`;
  }
  if (c.mapTiles === false) return `${sketchHTML(rs, heat)}<button class="p5-link fs11 rt-map-on" onclick="rtMapOK(true)">Show on a map</button>`;
  return `${sketchHTML(rs, heat)}<div class="rt-map-ask"><b>Show your route${heat ? 's' : ''} on a map?</b><span class="muted fs12">Map images come from OpenStreetMap. Like any web map, their servers then see your IP address and which area the run was in. Nothing else about you or the run is sent.</span><div class="p5-btns"><button class="btn ${heat ? 'btn-secondary' : 'btn-fire'} btn-sm" onclick="rtMapOK(true)">Show maps</button><button class="btn btn-ghost btn-sm" onclick="rtMapOK(false)">Sketch only</button></div></div>`;
}
export function mountMaps() {
  document.querySelectorAll('.page.active .rt-map[data-map]').forEach((el) => { if (!el._view && drawMap(el, null)) bindPan(el); });
  mountCharts();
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
    else {
      el.querySelector('.rt-map-layer').style.transform = '';
      const b = el.getBoundingClientRect(), i = el._m.ids && ev.type === 'pointerup' ? routeAt(el._m.routes, el._view, el.clientWidth, el.clientHeight, ev.clientX - b.left, ev.clientY - b.top) : -1;
      if (i >= 0) window.pastOpen?.('c', el._m.ids[i]);
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

// ── TAB TITLE + FLOATING PILL (run continues off-page) ───────────────────────
let _baseTitle = null;
function titleMirror(txt) { if (_baseTitle == null) _baseTitle = document.title; document.title = txt ? `${txt} · Forge` : _baseTitle; }
function mini(info) {
  let el = document.getElementById('rt-mini');
  if (!info || document.getElementById('run-on')) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('button'); el.id = 'rt-mini'; el.className = 'it-mini rt-mini'; el.onclick = () => window.rtOpen(); document.body.appendChild(el); }
  if (el.textContent !== info.txt) el.textContent = info.txt;
}
function flash() { const root = document.getElementById('rt-run'); if (!root || reducedMotion()) return; root.classList.remove('it-flash'); void root.offsetWidth; root.classList.add('it-flash'); }

// ── HANDLERS ─────────────────────────────────────────────────────────────────
window.rtSet = (k, v) => {
  const c = cfg();
  if (k === 'activity' && T.ACTIVITIES.some((a) => a.id === v)) { if (ivSets(c.activity).some(([, x]) => sameIv(x, c.iv))) c.iv = T.cleanIntervals(ivSets(v)[0][1]); c.activity = v; }
  else if (k === 'source' && SOURCES.some((s) => s.id === v)) c.source = v;
  else if (k === 'goal' && GOALS.some((g) => g.id === v)) c.goal = v;
  else if (k === 'dist' && (T.distancesFor(c.activity).some((d) => d.id === v) || v === 'custom')) c.dist = v;
  else if (k === 'timeSec' && Number(v) >= 60 && Number(v) <= 6 * 3600) c.timeSec = Math.round(Number(v));
  else if (k === 'chaseMin' && T.CHASE_MIN.includes(Number(v))) c.chaseMin = Number(v);
  else if (k === 'lapM' && Number(v) >= 100 && Number(v) <= 2000) c.lapM = Math.round(Number(v));
  else if (k === 'pacing' && ['none', 'pace', 'best'].includes(v)) c.pacing = v;
  else if (k === 'voice' || k === 'autoFinish' || k === 'autoPause' || k === 'mapTiles') c[k] = !!v;
  else return;
  cfg(); save(); cue('select'); redraw();
};
window.rtPack = (v) => { const n = packIn(v); if (Number.isNaN(n)) return toast(packMost(), { type: 'danger' }); cfg().pack = n; save(); redraw(); };
window.rtCustom = (v) => { const n = Number(v); if (!(n > 0)) return; const m = n * unitM(); if (m < 50 || m > farthest(cfg().activity)) return toast(`Pick a distance between 50 m and ${farthest(cfg().activity) / 1000} km.`, { type: 'danger' }); cfg().customM = Math.round(m); save(); render(); };
window.rtPace = (v) => { const s = parseTime(v); if (s == null || s < 120 || s > 1800) return toast('Pace as m:ss, e.g. 7:30', { type: 'danger' }); cfg().paceSec = s; save(); render(); };
window.rtSpeedSet = (v) => { const c = cfg(), n = Number(v); if (n > 0) c.speed = Math.max(toMps(0.5), Math.min(12, toMps(Math.round(n * 10) / 10))); save(); render(); };
window.rtInclineSet = (v) => { const c = cfg(), n = Number(v); if (v !== '' && Number.isFinite(n)) c.incline = Math.max(-3, Math.min(40, Math.round(n * 2) / 2)); save(); render(); };
window.rtIncline = (d) => {
  if (PHASE !== 'running' || !RUN || RUN.source !== 'treadmill') return;
  T.setIncline(RUN, (RUN.incline || 0) + d, Date.now()); cfg().incline = RUN.incline; save(); saveDraft(true); paint();
};
window.rtCalibrate = () => {
  if (PHASE !== 'done' || !RUN || RUN.source !== 'treadmill') return true;
  const el = document.getElementById('rt-cal'), v = Number(el?.value), now = fmtDist(T.result(RUN).distM); if (el && !el.value) el.value = now; if (!el || !v || fmtDist(v * unitM()) === now) return true;
  if (!(v > 0) || !T.calibrate(RUN, v * unitM())) { toast(`That is more than twice off the ${now} ${u()} measured. Check the number.`, { type: 'danger' }); return false; }
  cue('select'); saveDraft(true);
  // The buttons stay: this is often the tap on Save, leaving the box.
  const on = document.getElementById('run-on'), t = document.createElement('div'); t.innerHTML = doneHTML(); for (const q of ['.ro-sum', '.ro-stats', '.rt-splits']) { const a = on?.querySelector(q), b = t.querySelector(q); if (a && b) a.replaceWith(b); }
  return true;
};
window.rtMapOK = (yes) => { cfg().mapTiles = !!yes; save(); redraw(); };
window.rtMapZoom = (btn, dz) => {
  const el = btn?.closest('.rt-map');
  if (!el || !el._view) return;
  drawMap(el, dz ? T.zoomView(el._view, dz) : null);
};
window.rtExport = async (fmt) => {
  let rec;
  const e = viewEntry();
  if (e) rec = T.recordFromEntry({ ...e, route: routeOf(e) || undefined }, runName(e.goal, e.source, actOfEntry(e)));
  else if (PHASE === 'done' && RUN) {
    const r = T.result(RUN);
    rec = { name: runName(META.goal, RUN.source, RUN.activity), startMs: Date.parse(META.startedISO), sec: r.sec, distM: r.distM, source: RUN.source, activity: RUN.activity || 'run',
            route: RUN.source === 'gps' ? T.simplify(RUN.route, 3, 300, T.chartEvery(RUN.dist)) : [], splits: r.splits, splitM: RUN.splitM,
            notes: META.notes || '' };
  }
  const text = rec && (fmt === 'gpx' ? T.toGPX(rec) : T.toTCX(rec));
  if (!text) return toast(fmt === 'gpx' ? 'GPX needs a GPS route — use TCX for this one.' : 'Nothing to export yet.', { type: 'danger' });
  deliver(new Blob([text], { type: fmt === 'gpx' ? 'application/gpx+xml' : 'application/vnd.garmin.tcx+xml' }), T.exportName(rec.startMs, fmt, rec.activity));
};
window.rtQuick = () => { if (PHASE === 'setup') begin(); else window.rtOpen(); };
window.rtStart = () => { if (PHASE !== 'setup') return; begin(); };
window.rtGo = () => { if (PHASE === 'locating') beginCountdown(); };
window.rtNext = () => { if (PHASE !== 'running' || !RUN?.steps) return; handle(T.nextStep(RUN, Date.now())); if (PHASE === 'running') { saveDraft(true); paint(); } };
// A black screen that takes no taps, for a pocket or an armband. The screen has
// to stay on for a website to keep GPS, and black costs an OLED one little.
window.rtLock = () => {
  if (PHASE !== 'running' || document.getElementById('rt-lock')) return;
  const el = document.createElement('div'); el.id = 'rt-lock'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Screen locked');
  el.innerHTML = '<div class="rt-lock-in"><b id="rt-lock-d"></b><span id="rt-lock-t"></span><small id="rt-lock-s"></small></div><button class="btn" data-hold="rtUnlock" data-hold-ask="Unlock?" data-hold-yes="Unlock">Hold to unlock</button>';
  document.body.append(el); el.querySelector('button').focus({ preventScroll: true }); cue('select'); paint();
};
window.rtUnlock = () => { document.getElementById('rt-lock')?.remove(); document.getElementById('rt-lock-btn')?.focus({ preventScroll: true }); };
window.rtLap = () => { if (PHASE !== 'running' || !RUN) return; cue('setDone'); handle(T.lap(RUN, Date.now())); saveDraft(true); paint(); };
window.rtSpeed = (d) => {
  if (PHASE !== 'running' || !RUN || RUN.source !== 'treadmill') return;
  const mps = toMps(Math.max(1, Math.round((fromMps(RUN.speed.mps) + d) * 10) / 10));
  T.setSpeed(RUN, mps, Date.now()); cfg().speed = mps; save(); saveDraft(true); paint();
};
window.rtSpeedTo = (v) => { if (PHASE === 'running' && RUN) window.rtSpeed(v - fromMps(RUN.speed.mps)); cue('select'); };
window.rtPause = () => {
  if (PHASE !== 'running' || !RUN) return;
  if (RUN.pausedAt == null) { T.pause(RUN, Date.now()); say('Paused'); } else { T.resume(RUN, Date.now()); say('Resumed'); }
  cue('select'); saveDraft(true); paint();
};
// Both are held, not tapped (ui.js), so a stray touch cannot end a run and no
// dialog box stops the clock. `t0` is when the press began: that is the finish.
window.rtFinish = (t0) => { if (PHASE === 'running' && RUN) finish(false, Number(t0) || Date.now()); };
// Not over after all: what was between is a pause.
window.rtOn = () => {
  if (PHASE !== 'done' || !RUN || !T.keepGoing(RUN, Date.now())) return;
  PHASE = 'running'; if (RUN.source === 'gps') watchGPS(); acquireWakeLock(); startLoop(); cue('go'); say('Carry on'); saveDraft(true); render();
};
window.rtHard = (k) => { if (!META || !HARD.some(([x]) => x === k)) return; META.hard = META.hard === k ? null : k; cue('select'); document.querySelectorAll('#run-on .snd-chips .seg-btn').forEach((b, i) => { const on = HARD[i]?.[0] === META.hard; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); }); saveDraft(true); };
window.rtNote = (k, v) => { if (!META) return; if (k === 'gear') META.gear = v ? Number(v) : null; else if (k === 'farM') META.farM = Math.max(0, Number(v) || 0) * unitM(); else if (k === 'hr') META.hr = Math.max(0, Math.round(Number(v) || 0)); else if (k === 'watts') META.watts = Math.max(0, Math.round(Number(v) || 0)); else META.notes = String(v).replace(/[<>"]/g, '').slice(0, 300); saveDraft(true); };
window.rtThrow = async () => { const was = RUN; if (PHASE !== 'done') return; if (await sure(`Discard this ${T.activityOf(RUN.activity).label.toLowerCase()}? It is not kept anywhere.`, 'Discard') && RUN === was) window.rtDiscard(); };
window.rtDiscard = () => {
  if (PHASE !== 'running' && PHASE !== 'done') return;
  reset(); render(); window.pastRedraw?.();
};
window.rtCancel = () => { if (PHASE === 'locating' || PHASE === 'countdown') { reset(); render(); } };
window.rtSave = () => {
  if (PHASE !== 'done' || !RUN || !window.rtCalibrate()) return;
  const r = T.result(RUN), inn = RUN.source === 'indoor';
  if (!(r.sec > 0)) return toast('Nothing to save yet.', { type: 'danger' });
  const say = (t, id) => { toast(t, { type: 'danger' }); document.getElementById(id)?.focus(); };
  if (META.hr && (META.hr < 30 || META.hr > 250)) return say('A heart rate is between 30 and 250.', 'rt-hr');
  if (inn) {
    if (META.farM / r.sec > 40) return say('That is too far for the time. Check the distance.', 'rt-far');
    if (META.watts > 2000) return say('Average power goes up to 2,000 watts.', 'rt-watts');
    if (META.farM > 0) r.distM = Math.round(META.farM * 10) / 10;
  }
  const notes = META.notes || '';
  const route = RUN.source === 'gps' ? T.simplify(RUN.route, 3, 300, T.chartEvery(RUN.dist)) : undefined;
  const tread = RUN.source === 'treadmill';
  const act = T.activityOf(RUN.activity || 'run');
  addCardioEntry({ date: META.startedISO || new Date().toISOString(), type: act.type, activity: act.id, distanceMiles: Math.round((r.distM / MI) * 1000) / 1000,
    distM: r.distM, durationMinutes: r.sec / 60, timeSec: r.sec, splits: r.splits, splitM: RUN.splitM, source: RUN.source,
    ...(tread && r.climbM >= 1 ? { climbM: r.climbM, elevGainFt: Math.round(r.climbM * 3.28084) } : {}),
    ...(tread && RUN.cal ? { calibrated: Math.round(RUN.cal.k * 10000) / 10000 } : {}),
    surface: RUN.source === 'gps' ? 'Outdoor' : RUN.source === 'track' ? 'Track' : inn ? 'Indoor' : 'Treadmill', ...(inn && META.watts > 0 ? { watts: META.watts } : {}),
    ...(META.pack ? { pack: META.pack } : {}), ...(META.hr > 0 ? { avgHR: META.hr } : {}), goal: META.goal.kind === 'distance' ? { kind: 'distance', id: META.goal.id || null, m: Math.round(META.goal.m) } : META.goal.kind === 'time' ? { kind: 'time', sec: META.goal.sec } : META.goal.kind === 'intervals' ? META.goal : { kind: 'open' },
    goalDone: r.goalDone, ...(r.goalSec ? { goalSec: r.goalSec } : {}), ...(META.hard ? { intensity: META.hard } : {}), ...(META.gear !== undefined ? { gear: META.gear } : {}), ...(r.reps?.length ? { reps: r.reps } : {}), ...(r.stopSec ? { stopSec: r.stopSec } : {}), ...(!tread && T.routeClimb(route) ? { climbM: T.routeClimb(route), elevGainFt: Math.round(T.routeClimb(route) * 3.28084) } : {}), ...(route && route.length > 1 ? { route } : {}), notes });
  const p = state.p500;
  const rec = p && document.getElementById('rt-p500')?.checked;
  if (rec) {
    const date = localDateStr(new Date(META.startedISO || Date.now()).toISOString());
    p.tests.push({ id: Date.now(), date, kind: 'check', events: { tmr: { raw: Math.round(r.goalSec || r.sec) } }, note: RUN.source === 'gps' ? 'GPS-measured' : RUN.source === 'track' ? 'Track' : 'Treadmill' });
  }
  // Saved, it is an activity like any other: open it there, with its map.
  const id = state.cardioLog[0].id; if (!save()) { state.cardioLog.shift(); if (rec) p.tests.pop(); return; }        // the banner says why, and the draft stays
  reset(); cue('setDone'); shelveRoutes(); render();
  window.pastOpen('c', id); toast(`${act.label} saved`, { type: 'green' });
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
  window.navigate?.('run');
};

// The same, for a run made of intervals (the coach's 5K steps), or a push on wheels.
export function presetIntervals(iv, act = 'run') {
  const c = cfg();
  c.activity = act; c.goal = 'intervals'; c.iv = T.cleanIntervals(iv);
  if (!T.activityOf(act).sources.includes(c.source) || c.source === 'track') c.source = 'gps';
  save();
  window.navigate?.('run');
}

// ── A PICTURE TO SHARE ───────────────────────────────────────────────────────
// A route, or the heatmap of every kept route, with its numbers, on a photo the
// person picks. The dialog and canvas are photo-share.js. Map tiles are
// deliberately not drawn in (they are someone else's images); the route is a
// line, like the sketch.
function photoData(mode, kind = 'all', entry = null) {
  const unitWord = imperial() ? 'mi' : 'km';
  if (mode === 'heat') {
    const every = (state.cardioLog || []).filter((e) => e?.timeSec > 0 && routeOf(e));
    const kindsAll = [...new Set(every.map(actOfEntry))];
    const list = kind === 'all' ? every : every.filter((e) => actOfEntry(e) === kind);
    if (!list.length) return null;
    const totalM = list.reduce((a, e) => a + entryDistM(e), 0), sec = list.reduce((a, e) => a + Number(e.timeSec), 0);
    const kinds = [...new Set(list.map(actOfEntry))];
    const oldest = list.reduce((a, e) => (Date.parse(e.date) < a ? Date.parse(e.date) : a), Date.now());
    return { mode, kind, kindsAll, routes: list.map(routeOf), title: kinds.length === 1 ? `My ${T.activityOf(kinds[0]).label.toLowerCase()} heatmap` : 'My heatmap',
             sub: `${list.length} route${list.length === 1 ? '' : 's'} · since ${new Date(oldest).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`,
             stats: [[kind === 'all' ? 'Activities' : `${T.activityOf(kind).label}${kind === 'push' ? 'es' : 's'}`, String(list.length)], ['Distance', `${fmtDist(totalM, totalM / unitM() >= 100 ? 0 : 1)} ${unitWord}`], ['Time', fmtTime(sec)]] };
  }
  let act, goal, sec, distM, route, when, src;
  const e = entry || viewEntry();
  if (!e && PHASE === 'done' && RUN) { const r = T.result(RUN); act = RUN.activity || 'run'; goal = META.goal; sec = r.sec; distM = r.distM; route = RUN.source === 'gps' ? RUN.route : []; when = META.startedISO; src = RUN.source; }
  else { if (!e) return null; act = actOfEntry(e); goal = e.goal || { kind: 'open' }; sec = Number(e.timeSec); distM = entryDistM(e); route = routeOf(e) || []; when = e.date; src = e.source; }
  const A = T.activityOf(act);
  return { mode, routes: route.length > 1 ? [route] : [], title: `${goal.kind === 'distance' ? `${goalLabel(goal)} ` : ''}${A.label}${src === 'treadmill' ? ' · treadmill' : src === 'track' ? ' · track' : src === 'indoor' ? ' · indoors' : ''}`,
           when: wasAt(when).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }), sub: '',
           stats: !distM ? [['Time', fmtTime(sec)], ...(wattsOf(e) ? [['Avg power', `${wattsOf(e)} W`]] : [])] : [['Distance', `${fmtDist(distM)} ${unitWord}`], ['Time', fmtTime(sec)], A.show === 'speed' ? ['Avg speed', distM > 0 && sec > 0 ? `${fromMps(distM / sec).toFixed(1)} ${speedUnit()}` : '—'] : ['Avg pace', fmtPace(distM > 0 ? sec / distM : null)], ...(act === 'ruck' && (e ? packOf(e) : META?.pack) ? [['Pack', packSay(e ? packOf(e) : META.pack)]] : [])] };
}

function drawRoutes(p, d) {
  const { ctx, o, W } = p, line = o.color === 'white' ? p.ink : p.fire;
  shade(p, { from: o.stats ? p.bottom - 330 : p.H });
  heading(p, d.mode === 'heat' ? '' : d.when);
  const y = o.stats ? numbers(p, { title: d.title, sub: d.sub, stats: d.stats.map(([l, v]) => [l, ...v.split(/ (?=\D+$)/)]) }) : p.bottom;
  const routes = o.hideEnds ? d.routes.map((r) => T.trimEnds(r, 200)).filter((r) => r.length > 1) : d.routes;
  const y0 = p.y0, P = T.fitRoutes(routes, 110, y0, W - 220, y - y0 - 30);
  const trace = (r) => { ctx.beginPath(); r.forEach(([x, y1], i) => (i ? ctx.lineTo(x, y1) : ctx.moveTo(x, y1))); ctx.stroke(); };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (P.length > 1 || (d.mode === 'heat' && P.length)) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 12; P.forEach(trace);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.strokeStyle = line; ctx.lineWidth = 6; P.forEach(trace); ctx.restore();
  } else if (P.length === 1) {
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 18; trace(P[0]);
    ctx.strokeStyle = line; ctx.lineWidth = 9; trace(P[0]);
    const r = P[0], dot = ([x, y1], c) => { ctx.beginPath(); ctx.arc(x, y1, 13, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke(); };
    dot(r[0], p.ink); dot(r[r.length - 1], line);
  } else if (d.routes.length && o.hideEnds) p.text('Route too short to show with its ends hidden', W / 2, (y0 + y) / 2, { px: 30, color: p.ink2, align: 'center' });
}
window.rtPhoto = async (mode) => {
  if (mode === 'heat') await loadRoutes();
  const spec = routeSpec(mode); if (!spec) return toast('Nothing to put in a picture yet.', { type: 'danger' });
  openPicture(spec);
};
// Anything logged by hand, a swim or a match: its numbers.
window.movePhoto = (log, id) => {
  const x = pastList(state).find((o) => o.log === log && o.id === id); if (!x) return;
  const wet = isWater(x.key), pace = x.distM && x.sec ? (wet ? waterRate(x.key, x.sec / x.distM, x.entry) : x.kind !== 'other' ? rateOf(x.kind, x.sec / x.distM) : '') : '';
  openPicture(routeSpec('one', null, { mode: 'one', routes: [], title: x.name, when: new Date(x.t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }), sub: '',
    stats: [x.distM && ['Distance', wet ? waterSay(x.key, x.distM, x.entry) : `${fmtDist(x.distM)} ${u()}`], ['Time', x.exact || x.sec < 3600 ? (x.exact ? fmtTime(x.sec) : `${Math.round(x.sec / 60)} min`) : fmtTime(x.sec)], pace && ['Avg pace', pace], x.pack && ['Pack', packSay(x.pack)], !pace && hardWord(x.entry.intensity) && ['Effort', hardWord(x.entry.intensity)]].filter(Boolean) }));
};
// The heatmap, one activity, or whichever is open in the tracker.
export function routeSpec(mode, entry = null, data = null) {
  let d = data || photoData(mode === 'heat' ? 'heat' : 'one', 'all', entry); if (!d) return null;
  const kinds = d.mode === 'heat' && d.kindsAll.length > 1 ? d.kindsAll : null, has = d.routes.length > 0;
  return {
    name: d.mode === 'heat' ? 'heatmap' : 'activity', title: d.mode === 'heat' ? 'Share your heatmap' : 'Share your activity',
    opts: { kind: 'all', color: 'fire', stats: true, hideEnds: true },
    groups: () => [
      ...(kinds ? [{ label: 'Routes', k: 'kind', items: [['all', 'All'], ...kinds.map((k) => [k, T.activityOf(k).label])] }] : []),
      ...(has ? [{ label: 'Line', k: 'color', items: [['fire', 'Colour'], ['white', 'White']] }] : []),
    ],
    checks: () => [...(has ? [['stats', 'Show the numbers'], ['hideEnds', 'Hide the first and last 200 m']] : [])],
    change: (o, k) => { if (k === 'kind') d = photoData('heat', o.kind) || d; },
    sticker: (o) => (has ? 1080 : 400) - (o.stats ? 0 : 150), text: () => `${d.title}${d.when ? `, ${d.when}` : ''}\n${d.stats.map(([l, v]) => `${l} ${v}`).join(' · ')}`,
    note: has ? 'Hiding the start and finish keeps your door off it.' : '',
    draw: (p) => drawRoutes(p, d),
  };
}
