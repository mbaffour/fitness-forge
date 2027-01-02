// ═══════════════════════════════════════════
//   FITNESS FORGE — Interval Timer
//   Tabata · EMOM · AMRAP · Intervals ·
//   Stopwatch · Countdown
// ═══════════════════════════════════════════
//
// Time is read from timestamps, never counted in ticks. A phone that locks, or
// a tab the browser throttles to one tick a second, comes back to the right
// phase and the right second — `setInterval` counting would drift and stall.
// Everything is a list of phases worked out up front; where you are is just
// "how much running time has passed" looked up against that list.
//
// The timer keeps running when you leave the page: a small pill above the tab
// bar shows the phase and seconds and takes you back.

import { state, save, localDateStr } from '../store.js';
import { cue, ring, hush, queueCues, clearQueue, speak, acquireWakeLock, releaseWakeLock, reducedMotion } from './feedback.js';
import { pageHeader, segGroup, toast, tickMask, sure } from './ui.js';

const MODES = [
  { id: 'tabata',    label: 'Tabata' },
  { id: 'emom',      label: 'EMOM' },
  { id: 'amrap',     label: 'AMRAP' },
  { id: 'intervals', label: 'Intervals' },
  { id: 'stopwatch', label: 'Stopwatch' },
  { id: 'countdown', label: 'Countdown' },
];

const ABOUT = {
  tabata:    '20 seconds of hard work, 10 of rest, eight times. Just under four minutes.',
  emom:      'Every minute on the minute: do your reps when it starts, and rest for what is left of it.',
  amrap:     'As many rounds as you can before the time is up. Tap once for each round.',
  intervals: 'Your own work and rest, in one set or several.',
  stopwatch: 'Counts up, with laps.',
  countdown: 'Counts down, for a hold or a rest.',
};

// Field definitions per mode: [key, label, min, max, step, unit]
const FIELDS = {
  tabata:    [['work', 'Work', 5, 300, 5, 's'], ['rest', 'Rest', 0, 300, 5, 's'], ['rounds', 'Rounds', 1, 50, 1, ''], ['sets', 'Sets', 1, 10, 1, ''], ['setRest', 'Rest between sets', 0, 600, 15, 's']],
  emom:      [['every', 'Every', 15, 600, 15, 's'], ['rounds', 'Rounds', 1, 60, 1, '']],
  amrap:     [['duration', 'Time', 60, 7200, 60, 's']],
  intervals: [['work', 'Work', 5, 1800, 5, 's'], ['rest', 'Rest', 0, 900, 5, 's'], ['rounds', 'Rounds', 1, 60, 1, ''], ['sets', 'Sets', 1, 10, 1, ''], ['setRest', 'Rest between sets', 0, 900, 15, 's']],
  stopwatch: [['cap', 'Stop at', 0, 7200, 60, 's']],
  countdown: [['duration', 'Duration', 5, 7200, 5, 's']],
};

const DEFAULTS = {
  tabata:    { work: 20, rest: 10, rounds: 8, sets: 1, setRest: 60 },
  emom:      { every: 60, rounds: 10 },
  amrap:     { duration: 720 },
  intervals: { work: 40, rest: 20, rounds: 10, sets: 1, setRest: 60 },
  stopwatch: { cap: 0 },
  countdown: { duration: 60 },
};

const PRESETS = {
  tabata:    [['20/10 × 8', { work: 20, rest: 10, rounds: 8, sets: 1 }], ['2 sets', { work: 20, rest: 10, rounds: 8, sets: 2, setRest: 60 }], ['4 sets', { work: 20, rest: 10, rounds: 8, sets: 4, setRest: 60 }]],
  emom:      [['10 minutes', { every: 60, rounds: 10 }], ['20 minutes', { every: 60, rounds: 20 }], ['Every 2 minutes × 6', { every: 120, rounds: 6 }]],
  amrap:     [['8 minutes', { duration: 480 }], ['12 minutes', { duration: 720 }], ['20 minutes', { duration: 1200 }]],
  intervals: [['40/20 × 10', { work: 40, rest: 20, rounds: 10, sets: 1 }], ['30/30 × 12', { work: 30, rest: 30, rounds: 12, sets: 1 }], ['45 / 15 × 8 · 3 sets', { work: 45, rest: 15, rounds: 8, sets: 3, setRest: 90 }]],
  stopwatch: [['No limit', { cap: 0 }], ['20 minutes', { cap: 1200 }]],
  countdown: [['1 minute', { duration: 60 }], ['3 minutes', { duration: 180 }], ['10 minutes', { duration: 600 }]],
};

const PREP = 10;   // seconds of "get ready" before the first work phase
const fmt = (sec) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
const clampNum = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));

// ── CONFIG (persisted per mode in settings.timer) ───────────────────────────
function store() {
  const t = state.settings.timer && typeof state.settings.timer === 'object' ? state.settings.timer : {};
  if (!MODES.some((m) => m.id === t.mode)) t.mode = 'tabata';
  if (!t.cfg || typeof t.cfg !== 'object') t.cfg = {};
  state.settings.timer = t;
  return t;
}
function cfgFor(mode) {
  const saved = store().cfg[mode] || {};
  const out = { ...DEFAULTS[mode] };
  for (const [k, , min, max] of FIELDS[mode]) if (saved[k] != null) out[k] = clampNum(saved[k], min, max);
  return out;
}

// ── PHASES ──────────────────────────────────────────────────────────────────
function buildPhases(mode, c) {
  const P = [];
  if (mode !== 'stopwatch') P.push({ kind: 'prep', dur: PREP });
  if (mode === 'tabata' || mode === 'intervals') {
    for (let s = 1; s <= c.sets; s++) {
      for (let r = 1; r <= c.rounds; r++) {
        P.push({ kind: 'work', dur: c.work, round: r, rounds: c.rounds, set: s, sets: c.sets });
        const lastInSet = r === c.rounds;
        if (!lastInSet && c.rest > 0) P.push({ kind: 'rest', dur: c.rest, round: r, rounds: c.rounds, set: s, sets: c.sets });
      }
      if (s < c.sets && c.setRest > 0) P.push({ kind: 'setrest', dur: c.setRest, set: s, sets: c.sets });
    }
  } else if (mode === 'emom') {
    for (let r = 1; r <= c.rounds; r++) P.push({ kind: 'work', dur: c.every, round: r, rounds: c.rounds });
  } else if (mode === 'amrap' || mode === 'countdown') {
    P.push({ kind: 'work', dur: c.duration });
  }
  let t = 0;
  for (const p of P) { p.start = t; t += p.dur; }
  return P;
}
const totalOf = (P) => (P.length ? P[P.length - 1].start + P[P.length - 1].dur : 0);

// ── RUN STATE ───────────────────────────────────────────────────────────────
// Module-level so the timer survives navigating away and back.
let R = null;   // { mode, cfg, phases, total, t0, pausedAt, pausedMs, idx, beeped, rounds, laps, done, stopped }
let _raf = 0, _iv = 0;

// Kept beside the app's data while it runs, so a reload or a phone that threw the
// page away comes back to the right second.
const KEEP = 'fitness_forge_active_timer';
function keep() {
  try {
    if (!R || R.done) { localStorage.removeItem(KEEP); return; }
    localStorage.setItem(KEEP, JSON.stringify({ mode: R.mode, cfg: R.cfg, t0: R.t0, pausedAt: R.pausedAt, pausedMs: R.pausedMs, rounds: R.rounds, laps: R.laps, startedWall: R.startedWall }));
  } catch { /* it still runs */ }
}
export function resumeTimer() {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEEP) || 'null'); } catch { /* nothing to go back to */ }
  if (R || !d || !MODES.some((m) => m.id === d.mode)) return;
  const num = (v) => (Number.isFinite(v) ? v : null), cfg = { ...DEFAULTS[d.mode] };
  for (const [k, , min, max] of FIELDS[d.mode]) if (num(d.cfg?.[k]) != null) cfg[k] = clampNum(d.cfg[k], min, max);
  const phases = buildPhases(d.mode, cfg);
  R = { mode: d.mode, cfg, phases, total: totalOf(phases), t0: num(d.t0) ?? 0, pausedAt: num(d.pausedAt), pausedMs: num(d.pausedMs) ?? 0, idx: -1, beeped: {}, rounds: clampNum(d.rounds, 0, 999),
    laps: (Array.isArray(d.laps) ? d.laps : []).filter((l) => num(l?.at) != null && num(l?.split) != null).slice(0, 200).map((l) => ({ at: l.at, split: l.split })), done: false, startedWall: num(d.startedWall) ?? Date.now() };
  // Long over, or not from this app: let it go.
  if (Date.now() - R.t0 > 6 * 3600e3 || R.t0 > Date.now() || (d.mode !== 'stopwatch' && elapsed() > R.total + 600)) { R = null; keep(); return; }
  if (R.pausedAt == null) acquireWakeLock();
  loop();
}

function elapsed() {
  if (!R) return 0;
  const now = R.pausedAt ?? Date.now();
  return Math.max(0, (now - R.t0 - R.pausedMs) / 1000);
}

function phaseAt(t) {
  const P = R.phases;
  for (let i = 0; i < P.length; i++) if (t < P[i].start + P[i].dur) return i;
  return P.length;   // finished
}

const LABEL = { prep: 'Get ready', work: 'Work', rest: 'Rest', setrest: 'Rest between sets' };
function phaseLabel(p) {
  if (!p) return 'Done';
  if (R.mode === 'emom' && p.kind === 'work') return `Minute ${p.round}`;
  if (R.mode === 'amrap' && p.kind === 'work') return 'AMRAP';
  if (R.mode === 'countdown' && p.kind === 'work') return 'Go';
  return LABEL[p.kind];
}

function start() {
  const t = store();
  const mode = t.mode;
  const c = cfgFor(mode);
  const phases = buildPhases(mode, c);
  R = { mode, cfg: c, phases, total: totalOf(phases), t0: Date.now(), pausedAt: null, pausedMs: 0,
        idx: -1, beeped: {}, rounds: 0, laps: [], done: false, startedWall: Date.now() };
  acquireWakeLock();
  cue('start'); keep();
  loop();
  render(); window.scrollTo(0, 0);
}

function stop(finished = false) {
  if (!R) return;
  R.done = true;
  R.finished = finished;
  // A session that ended while the screen was off is noticed late; it still
  // lasted exactly as long as its plan, not until the phone was picked up.
  R.endElapsed = finished && R.mode !== 'stopwatch' ? Math.min(elapsed(), R.total)
    : finished && R.cfg.cap ? Math.min(elapsed(), R.cfg.cap) : elapsed();
  R.pausedAt = R.pausedAt ?? Date.now();
  cancelAnimationFrame(_raf); clearInterval(_iv); _raf = 0; _iv = 0;
  clearQueue();
  if (!finished) hush();
  releaseWakeLock();
  _title(null);
  _mini(null); keep();
  render();
}

function togglePause() {
  if (!R || R.done) return;
  if (R.pausedAt == null) { R.pausedAt = Date.now(); cue('select'); }
  else { R.pausedMs += Date.now() - R.pausedAt; R.pausedAt = null; cue('select'); }
  keep();
  render();
}

// Skip to the start of the next phase by moving the clock, not the index — so
// everything downstream (beeps, rounds, totals) stays consistent.
function skip() {
  if (!R || R.done || R.mode === 'stopwatch') return;
  const i = phaseAt(elapsed());
  const p = R.phases[i];
  if (!p) return;
  R.t0 -= (p.start + p.dur - elapsed()) * 1000 + 1; keep();
  cue('select');
}

function tick() {
  if (!R || R.done) return;
  const t = elapsed();
  if (R.mode === 'stopwatch') {
    if (R.cfg.cap && t >= R.cfg.cap) { ring(); stop(true); return; }
    _paint(t); return;
  }
  const i = phaseAt(t);
  if (i >= R.phases.length) {
    ring();
    stop(true); return;
  }
  const p = R.phases[i];
  if (i !== R.idx) {
    // Phase boundary. If several passed while the screen was off, only the
    // current one is announced.
    R.idx = i;
    if (R.pausedAt == null) {
      if (p.kind === 'work') { cue('go'); speak(R.mode === 'emom' ? phaseLabel(p) : p.round ? `Work. Round ${p.round}` : 'Go'); }
      else if (p.kind === 'rest' || p.kind === 'setrest') { cue('rest'); speak(phaseLabel(p)); }
    }
    _flash(p.kind);
  }
  // 3-2-1 before every phase change, once each.
  const left = p.start + p.dur - t;
  const sec = Math.ceil(left);
  const k = `${i}:${sec}`;
  if (sec <= 3 && sec >= 1 && !R.beeped[k] && R.pausedAt == null && p.dur > 4) { R.beeped[k] = true; cue('tick'); }
  // EMOM / long work: a halfway nudge on work phases of a minute or more.
  if (p.kind === 'work' && p.dur >= 60 && R.mode !== 'amrap' && R.mode !== 'countdown') {
    const hk = `${i}:half`;
    if (!R.beeped[hk] && t - p.start >= p.dur / 2 && R.pausedAt == null) { R.beeped[hk] = true; cue('warmup'); }
  }
  // AMRAP: a minute-left warning.
  if (R.mode === 'amrap' && p.kind === 'work' && left <= 60 && !R.beeped.min && p.dur > 90) { R.beeped.min = true; cue('transition'); }
  _paint(t);
}

// Everything still due, for the audio clock to play while the app is hidden.
document.addEventListener('visibilitychange', () => {
  if (!R || R.done) return;
  if (!document.hidden || R.pausedAt != null) { clearQueue(); return; }
  const t = elapsed(), due = [];
  const at = (c, s) => { if (s > t) due.push([c, s - t]); };
  R.phases.forEach((p, i) => {
    const end = p.start + p.dur, next = R.phases[i + 1];
    if (p.dur > 4) [3, 2, 1].forEach((n) => at('tick', end - n));
    at(!next ? 'alarm' : next.kind === 'work' ? 'go' : 'rest', end);
  });
  if (R.mode === 'stopwatch' && R.cfg.cap) at('alarm', R.cfg.cap);
  queueCues(due);
});

function loop() {
  cancelAnimationFrame(_raf); clearInterval(_iv);
  const f = () => { tick(); if (R && !R.done) _raf = requestAnimationFrame(f); };
  _raf = requestAnimationFrame(f);
  // rAF stops when the tab is hidden; this keeps beeps and the title going.
  _iv = setInterval(tick, 250);
}

// ── VIEW ────────────────────────────────────────────────────────────────────
const RING_R = 108, RING_C = 2 * Math.PI * RING_R;

function _paint(t) {
  const root = document.getElementById('it-run');
  const isStop = R.mode === 'stopwatch';
  // From the clock, not R.idx: the first paint happens before the first tick.
  const i = isStop ? 0 : Math.min(phaseAt(t), R.phases.length - 1);
  const p = isStop ? { kind: 'work', dur: R.cfg.cap || 60, start: 0 } : R.phases[i];
  const left = isStop ? t : p.start + p.dur - t;
  const frac = isStop ? (R.cfg.cap ? t / R.cfg.cap : (t % 60) / 60) : 1 - (left / p.dur);
  const label = isStop ? (R.pausedAt != null ? 'Paused' : 'Running') : (R.pausedAt != null ? 'Paused' : phaseLabel(p));
  _title(`${fmt(isStop ? t : left)} ${label}`);
  _mini({ time: fmt(isStop ? t : left), label, kind: isStop ? 'work' : p.kind });
  if (!root) return;
  root.dataset.kind = isStop ? 'work' : p.kind;
  root.classList.toggle('is-paused', R.pausedAt != null);
  const set = (sel, v) => { const el = root.querySelector(sel); if (el && el.textContent !== v) el.textContent = v; };
  set('.it-time', fmt(isStop ? t : left));
  set('.it-phase', label);
  const arc = root.querySelector('.it-arc');
  if (arc) arc.style.strokeDashoffset = String(RING_C * (1 - Math.max(0, Math.min(1, frac))));
  if (!isStop) {
    const sub = p.round ? `Round ${p.round} of ${p.rounds}${p.sets > 1 ? `, set ${p.set} of ${p.sets}` : ''}`
      : p.kind === 'setrest' ? `${p.sets - p.set} ${p.sets - p.set === 1 ? 'set' : 'sets'} to go` : '';
    set('.it-sub', sub);
    const nx = R.phases[i + 1];
    set('.it-next', nx ? `Next: ${phaseLabel(nx)} ${fmt(nx.dur)}` : R.phases.filter((x) => x.kind === 'work').length > 1 ? 'The last one' : '');
    const tot = root.querySelector('.it-total i');
    if (tot) tot.style.width = `${Math.min(100, (t / R.total) * 100).toFixed(1)}%`;
    set('.it-remaining', `${fmt(Math.max(0, R.total - t))} left`);
  } else {
    set('.it-sub', R.laps.length ? `Lap ${R.laps.length + 1}` : '');
    set('.it-next', R.cfg.cap ? `Stops at ${fmt(R.cfg.cap)}` : '');
  }
}

function _flash(kind) {
  const root = document.getElementById('it-run');
  if (!root || reducedMotion()) return;
  root.classList.remove('it-flash'); void root.offsetWidth; root.classList.add('it-flash');
}

let _baseTitle = null;
function _title(txt) {
  if (_baseTitle == null) _baseTitle = document.title;
  document.title = txt ? `${txt} · Forge` : _baseTitle;
}

// Floating pill while the timer runs and you are on another page.
function _mini(info) {
  let el = document.getElementById('it-mini');
  const onPage = document.getElementById('page-timer')?.classList.contains('active');
  if (!info || onPage) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('button');
    el.id = 'it-mini';
    el.className = 'it-mini';
    el.setAttribute('aria-label', 'Back to the timer');
    el.onclick = () => window.navigate?.('timer');
    document.body.appendChild(el);
  }
  el.dataset.kind = info.kind;
  const txt = `⏱ ${info.time} ${info.label}`;
  if (el.textContent !== txt) el.textContent = txt;
}

const valOf = (k, unit, v) => (unit === 's' ? (v === 0 && k === 'cap' ? 'No limit' : fmt(v)) : v);
// The rest between sets is nothing to ask about with one set.
const fieldsOf = (mode, c) => FIELDS[mode].filter(([k]) => k !== 'setRest' || c.sets > 1);
function fieldHTML(mode, c) {
  return fieldsOf(mode, c).map(([k, label, min, max, , unit]) => `
    <div class="it-field" data-k="${k}">
      <span class="label">${label}</span>
      <div class="it-stepper">
        <button class="it-step" data-it="${k}:-1" aria-label="Less, ${label.toLowerCase()}" ${c[k] <= min ? 'disabled' : ''}>−</button>
        <span class="it-val">${valOf(k, unit, c[k])}</span>
        <button class="it-step" data-it="${k}:1" aria-label="More, ${label.toLowerCase()}" ${c[k] >= max ? 'disabled' : ''}>+</button>
      </div>
    </div>`).join('');
}
// Tapped once, or held to run: the numbers change where they stand.
{
  let h = 0, ran = false; const stop = () => { clearTimeout(h); clearInterval(h); h = 0; }, go = (b) => { const [k, d] = b.dataset.it.split(':'); window.itStep(k, Number(d)); };
  document.addEventListener('pointerdown', (e) => { const b = e.target.closest?.('[data-it]'); if (!b || e.button > 0) return; stop(); ran = false; h = setTimeout(() => { ran = true; go(b); h = setInterval(() => (b.isConnected && !b.disabled ? go(b) : stop()), 110); }, 420); });
  for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, stop);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest?.('[data-it]')) e.preventDefault(); });
  document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-it]'); if (!b) return; if (ran) { ran = false; return; } go(b); });
}

// Timers someone keeps, beside the usual ones.
const mine = () => (Array.isArray(store().mine) ? store().mine : []).filter((x) => x && MODES.some((m) => m.id === x.mode) && x.cfg && typeof x.cfg === 'object').slice(0, 20);
const tidy = (mode, cfg) => Object.fromEntries(FIELDS[mode].map(([k, , min, max]) => [k, clampNum(cfg[k] ?? DEFAULTS[mode][k], min, max)]));
const same = (mode, a, b) => fieldsOf(mode, a).every(([k]) => a[k] === b[k]);
const say = (mode, c) => (mode === 'emom' ? `Every ${fmt(c.every)} × ${c.rounds}` : mode === 'amrap' || mode === 'countdown' ? fmt(c.duration) : mode === 'stopwatch' ? (c.cap ? `Stops at ${fmt(c.cap)}` : 'No limit') : `${fmt(c.work)} and ${fmt(c.rest)} × ${c.rounds}${c.sets > 1 ? `, ${c.sets} sets` : ''}`);
function presetsHTML(mode, c) {
  const own = mine().filter((x) => x.mode === mode).map((x) => tidy(mode, x.cfg)), usual = PRESETS[mode].map(([name, x]) => [name, { ...DEFAULTS[mode], ...x }]), kept = own.findIndex((x) => same(mode, x, c)), known = usual.some(([, x]) => same(mode, x, c));
  const chip = (name, x, call) => { const on = same(mode, x, c); return `<button class="seg-btn${on ? ' active' : ''}" aria-pressed="${on}" onclick="${call}">${name}</button>`; };
  return `<div class="it-presets">${own.map((x, i) => chip(say(mode, x), x, `itMine(${i})`)).join('')}${usual.map(([name, x], i) => chip(name, x, `itPreset(${i})`)).join('')}</div>${kept >= 0 ? `<button class="sec-link it-keep" onclick="itForget(${kept})">Forget this timer</button>` : known ? '' : '<button class="sec-link it-keep" onclick="itKeep()">Keep this timer</button>'}`;
}
const startSay = (mode, c) => `Start${mode === 'stopwatch' ? '' : `, ${fmt(totalOf(buildPhases(mode, c)) - PREP)}`}`;

function setupHTML() {
  const mode = store().mode, c = cfgFor(mode);
  return `
<div class="card it-setup">
  ${segGroup(MODES, mode, "itMode('%')")}
  <p class="it-about">${ABOUT[mode]}</p>
  <div class="it-pre">${presetsHTML(mode, c)}</div>
  <div class="it-fields">${fieldHTML(mode, c)}</div>
  <button class="btn btn-fire btn-lg w100 it-start" onclick="itStart()">${startSay(mode, c)}</button>
  ${mode === 'amrap' || mode === 'emom' ? `<button class="sec-link it-own" onclick="ownFeatOf('${mode === 'emom' ? 'every' : 'amrap'}')">Put exercises in it</button>` : ''}
</div>`;
}

function runHTML() {
  const amrap = R.mode === 'amrap', sw = R.mode === 'stopwatch';
  return `
<div class="card it-runcard" id="it-run" data-kind="prep">
  <div class="it-ring-wrap">
    <svg class="it-ring" viewBox="0 0 240 240" aria-hidden="true">${tickMask('it-ticks')}<g mask="url(#it-ticks)">
      <circle cx="120" cy="120" r="${RING_R}" class="it-track"/>
      <circle cx="120" cy="120" r="${RING_R}" class="it-arc" style="stroke-dasharray:${RING_C.toFixed(1)};stroke-dashoffset:${RING_C.toFixed(1)}"/>
    </g></svg>
    <div class="it-center" role="timer" aria-live="off">
      <div class="it-phase">Get ready</div>
      <div class="it-time">0:00</div>
      <div class="it-sub"></div>
    </div>
  </div>
  <div class="it-next"></div>
  ${sw ? '' : '<div class="gm-bar it-total"><i style="width:0%"></i></div><div class="it-remaining"></div>'}
  ${amrap ? `<button class="btn btn-fire btn-lg it-round" onclick="itRound()">Round done <span id="it-rounds">${R.rounds}</span></button>` : ''}
  ${sw ? `<button class="btn btn-fire btn-lg it-round" onclick="itLap()">Lap</button><div class="it-laps" id="it-laps">${_lapsHTML()}</div>` : ''}
  <div class="it-controls">
    <button class="btn btn-secondary btn-lg" onclick="itPause()">${R.pausedAt != null ? 'Carry on' : 'Pause'}</button>
    ${sw ? '' : '<button class="btn btn-secondary btn-lg" onclick="itSkip()">Skip</button>'}
    <button class="btn btn-danger btn-lg" onclick="itStop()">Stop</button>
  </div>
  <p class="it-hint">It goes on if you leave this page.</p>
</div>`;
}

function _lapsHTML() {
  if (!R?.laps.length) return '';
  return R.laps.map((l, i) => `<div class="it-lap"><span class="muted">Lap ${i + 1}</span><span class="mono">${fmt(l.split)}</span><span class="mono muted">${fmt(l.at)}</span></div>`).reverse().join('');
}

// Time in the session itself, without the ten seconds to get ready.
const worked = () => Math.max(0, (R.endElapsed || 0) - (R.mode === 'stopwatch' ? 0 : PREP));
function doneHTML() {
  const name = MODES.find((m) => m.id === R.mode).label, sec = worked(), works = R.phases.filter((p) => p.kind === 'work'), n = works.filter((p) => p.start + p.dur <= (R.endElapsed || 0) + 0.5).length, s = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  const what = R.mode === 'amrap' ? s(R.rounds, 'round') : R.mode === 'stopwatch' ? (R.laps.length ? s(R.laps.length, 'lap') : '') : R.mode === 'countdown' ? '' : R.finished ? `All ${s(works.length, 'round')}` : `${n} of ${s(works.length, 'round')}`;
  const train = !['stopwatch', 'countdown'].includes(R.mode), mins = Math.max(1, Math.round(sec / 60));
  return `
<div class="card it-done">
  <h2>${name}, ${R.finished ? 'done' : 'stopped'}</h2>
  <p class="big-n">${fmt(sec)}</p>
  ${what ? `<p class="it-what">${what}</p>` : ''}
  ${R.mode === 'stopwatch' && R.laps.length ? `<div class="it-laps">${_lapsHTML()}</div>` : ''}
  ${R.logged ? '<p class="it-ok">✓ In your log</p>' : sec < 30 ? '' : train ? `<button class="btn btn-fire btn-lg w100" onclick="itLog()">Log it, ${mins} min</button>` : R.mode === 'stopwatch' ? '<button class="btn btn-secondary btn-lg w100" onclick="logActivity()">Log it as an activity</button>' : ''}
  <div class="today-two">
    <button class="btn btn-secondary btn-lg" onclick="itAgain()">Again</button>
    <button class="btn btn-secondary btn-lg" onclick="itReset()">Change it</button>
  </div>
</div>`;
}

export function renderTimer() {
  return `
${pageHeader('Timer')}
<div id="it-root">${!R ? setupHTML() : R.done ? doneHTML() : runHTML()}</div>`;
}

function render() {
  const root = document.getElementById('it-root');
  if (root) root.innerHTML = !R ? setupHTML() : R.done ? doneHTML() : runHTML();
  if (R && !R.done) _paint(elapsed());
}

// Called after the page renders (main.js CHART_PAGES hook).
export function scheduleTimerPage() {
  setTimeout(() => { _mini(null); if (R && !R.done) _paint(elapsed()); }, 0);
}

// ── HANDLERS ────────────────────────────────────────────────────────────────
window.itMode = (m) => {
  if (!MODES.some((x) => x.id === m)) return;
  store().mode = m; save(); cue('select'); render();
};
window.itStep = (k, dir) => {
  const t = store(); const mode = t.mode;
  const f = FIELDS[mode].find((x) => x[0] === k);
  if (!f) return;
  const [, , min, max, step] = f;
  const c = cfgFor(mode);
  // Bigger jumps once the numbers get big, so a 20-minute AMRAP is not 20 taps.
  const big = f[5] === 's' && c[k] >= (dir > 0 ? 300 : 360) ? 60 : step;
  c[k] = clampNum(c[k] + dir * big, min, max);
  t.cfg[mode] = c; save(); cue('select'); _again(mode, c, k);
};
// The numbers change in place, so a held button stays under the finger.
function _again(mode, c, k) {
  const root = document.querySelector('.it-setup'); if (!root) return;
  if (root.querySelectorAll('.it-field').length !== fieldsOf(mode, c).length) { root.querySelector('.it-fields').innerHTML = fieldHTML(mode, c); root.querySelector(`[data-it="${k}:1"]`)?.focus(); }
  for (const [key, , min, max, , unit] of fieldsOf(mode, c)) { const el = root.querySelector(`[data-k="${key}"]`), b = el.querySelectorAll('button'); el.querySelector('.it-val').textContent = valOf(key, unit, c[key]); b[0].disabled = c[key] <= min; b[1].disabled = c[key] >= max; }
  root.querySelector('.it-pre').innerHTML = presetsHTML(mode, c); root.querySelector('.it-start').textContent = startSay(mode, c);
}
window.itKeep = () => {
  const t = store(), was = mine(); if (was.length >= 20) return toast('Twenty is as many as fit. Forget one first.', { type: 'danger' });
  t.mine = [{ mode: t.mode, cfg: cfgFor(t.mode) }, ...was]; save(); cue('setDone'); render(); document.querySelector('.it-keep')?.focus();
};
window.itMine = (i) => { const t = store(), x = mine().filter((y) => y.mode === t.mode)[i]; if (!x) return; t.cfg[t.mode] = tidy(t.mode, x.cfg); save(); cue('select'); render(); };
window.itForget = (i) => {
  const t = store(), was = mine(), x = was.filter((y) => y.mode === t.mode)[i]; if (!x) return;
  t.mine = was.filter((y) => y !== x); save(); render(); toast('Timer forgotten', { action: { label: 'Undo', fn: () => { store().mine = was; save(); render(); } } });
};
window.itPreset = (i) => {
  const t = store(); const mode = t.mode;
  const p = PRESETS[mode][i];
  if (!p) return;
  t.cfg[mode] = { ...cfgFor(mode), ...p[1] }; save(); cue('select'); render();
};
window.itStart = () => start();
window.itPause = () => togglePause();
window.itSkip = () => skip();
window.itStop = async () => {
  if (!R || R.done) return;
  if (elapsed() > 20 && !await sure('Stop the timer?', 'Stop')) return;
  if (!R || R.done) return;   // it ran out while the question was open
  stop(false);
};
window.itRound = () => {
  if (!R || R.done || R.pausedAt != null) return;
  R.rounds++; keep();
  const el = document.getElementById('it-rounds'); if (el) el.textContent = R.rounds;
  cue('setDone');
};
window.itLap = () => {
  if (!R || R.done) return;
  const t = elapsed();
  const prev = R.laps.length ? R.laps[R.laps.length - 1].at : 0;
  R.laps.push({ at: t, split: t - prev }); keep();
  const el = document.getElementById('it-laps'); if (el) el.innerHTML = _lapsHTML();
  cue('setDone');
};
window.itAgain = () => { R = null; start(); };
window.itReset = () => { R = null; render(); };
window.itLog = () => {
  if (!R || !R.done || R.logged) return;
  const mins = Math.max(1, Math.round(worked() / 60));
  const name = MODES.find((m) => m.id === R.mode).label;
  const notes = R.mode === 'amrap' ? `${R.rounds} round${R.rounds === 1 ? '' : 's'}` : R.mode === 'stopwatch' && R.laps.length ? `${R.laps.length} laps` : '';
  const h = state.hiitState;
  if (!Array.isArray(h.logs)) h.logs = [];
  // Logged as a HIIT session, so it shows in HIIT history and counts toward
  // the daily fire, active minutes and XP like any other workout.
  h.logs.unshift({ date: localDateStr(), type: `${name} (timer)`, mins, cals: Math.round(mins * 8.5), weight: null, notes, energy: 0, effort: 0, ts: Date.now() });
  const ok = save();
  R.logged = ok !== false;
  toast(R.logged ? `${name} logged, ${mins} min` : 'Not saved. There is no room left on this device.', { type: R.logged ? 'green' : 'danger' });
  render();
};

// Space toggles pause while the timer page is in front (not while typing).
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || !R || R.done) return;
  if (!document.getElementById('page-timer')?.classList.contains('active')) return;
  if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement?.tagName || '')) return;
  e.preventDefault(); togglePause();
});
