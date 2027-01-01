// ═══════════════════════════════════════════
//   FITNESS FORGE — Train → HIIT
//   Four weeks of short, hard sessions with nothing but a floor, as hard and on
//   as many days as someone wants (engine/hiit.js), and circuits of your own.
//   Today's is at the top, the week under it, and a session runs on one full
//   screen read from the clock, like the interval timer.
// ═══════════════════════════════════════════

import { state, save, cleanText, localDateStr, getOwnedItems } from '../store.js';
import { EXERCISES, ownPrefOf, hurtOf } from '../data/exercises.js';
import * as Q from '../engine/hiit.js';
import { hurtLabel } from '../engine/hurts.js';
import { babyHardHTML } from './baby.js';
import { healthHardHTML } from './health.js';
import { dayChipsHTML } from './pages.js';
import { cue, ring, hush, queueCues, clearQueue, speak, acquireWakeLock, releaseWakeLock } from './feedback.js';
import { exThumbHTML, exPhotoURL } from './modal.js';
import { exRowHTML } from './session-view.js';
import { openPicker } from './picker.js';
import { loopHTML } from './games.js';
import { presetIntervals } from './run-tracker.js';
import { icon, toast, sure, sheet, pageHeader, photoLayer, tickMask, dayWord } from './ui.js';

const { PROGRAM, DAYS, weekOf } = Q;
const PREP = 10, GAP = 60;      // seconds to get ready, and between rounds

// ── WHAT IS KEPT ────────────────────────────────────────────────────────────
// hiitState: currentWeek 0–3, completedWorkouts { w0d1: true }, doneOn { w0d1:
// the day }, weekOf (the Monday the week number is for), logs [{ date, type,
// mins, cals, weight, energy, effort, notes, ts, moves?, n?, lv? }], mine [own
// circuits], set { lv, low, on: [days, Monday 0] | null }, since (the four weeks
// were begun), over, asked. Older saves have none of the later ones; a backup can hold anything.
const isId = (id) => typeof id === 'string' && Object.hasOwn(EXERCISES, id);
const num = (v, lo, hi, d = lo) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const int = (...a) => Math.round(num(...a));
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const KEY_RE = /^w[0-3]d[0-6]$/, DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const cleanMoves = (l) => (Array.isArray(l) ? l.filter(isId).slice(0, 20) : []);
const cleanOwn = (o) => { const moves = cleanMoves(o?.moves); return moves.length ? { id: int(o.id, 1, 1e15, 0), name: cleanText(String(o.name ?? ''), 40) || 'My circuit', moves: [...new Set(moves)], work: int(o.work, 10, 120, 40), rest: int(o.rest, 0, 120, 20), rounds: int(o.rounds, 1, 10, 3) } : null; };
let _ts = 0;
const stamp = () => (_ts = Math.max(Date.now(), _ts + 1));
function clean() {
  const h = state.hiitState = obj(state.hiitState), seen = new Set();
  h.currentWeek = int(h.currentWeek, 0, 3, 0);
  for (const k of ['completedWorkouts', 'doneOn', 'completedExercises']) h[k] = obj(h[k]);
  h.completedWorkouts = Object.fromEntries(Object.entries(h.completedWorkouts).filter(([k, v]) => KEY_RE.test(k) && v).map(([k]) => [k, true]));
  h.doneOn = Object.fromEntries(Object.entries(h.doneOn).filter(([k, v]) => KEY_RE.test(k) && DAY_RE.test(v)));
  h.totalMins = num(h.totalMins, 0, 1e6);
  h.logs = (Array.isArray(h.logs) ? h.logs : []).filter((l) => l && typeof l === 'object');
  for (const l of h.logs) {
    l.date = typeof l.date === 'string' ? l.date.slice(0, 10) : ''; l.type = cleanText(String(l.type ?? ''), 60) || 'HIIT'; l.notes = cleanText(String(l.notes ?? ''), 500);
    l.mins = int(l.mins, 0, 600); l.cals = int(l.cals, 0, 20000); l.energy = int(l.energy, 0, 5); l.effort = int(l.effort, 0, 5); l.weight = num(l.weight, 0, 2000, 0) || null;
    if (l.moves) { l.moves = cleanMoves(l.moves); if (!l.moves.length) delete l.moves; }
    if (![1, 2, 3].includes(l.lv)) delete l.lv; if (l.n != null) l.n = int(l.n, 0, 400);
    l.ts = int(l.ts, 1, 1e14, 1); while (seen.has(l.ts)) l.ts++; seen.add(l.ts);     // edited and deleted by it
  }
  const own = new Set(); h.mine = (Array.isArray(h.mine) ? h.mine : []).map(cleanOwn).filter((o) => o && o.id && !own.has(o.id) && own.add(o.id)).slice(0, 20);
  // Ticks from before days were kept belong to the week they were shown under.
  const mon = weekOf(localDateStr()); if (!DAY_RE.test(h.weekOf)) h.weekOf = mon;
  for (const k of Object.keys(h.completedWorkouts)) h.doneOn[k] ||= h.weekOf;
  h.set = Q.cleanSet(h.set); h.over = h.over === true; h.since = num(h.since, 0, 1e14, 0); h.asked = num(h.asked, 0, 1e14, 0);
  return h;
}
const H = () => state.hiitState;
// The older tracker this page grew from kept its own store.
function migrate() {
  try {
    const raw = localStorage.getItem('hiit_v3'); if (!raw || state.hiitState?.migrated) return;
    const d = JSON.parse(raw); state.hiitState = { ...obj(state.hiitState), currentWeek: d.currentWeek, completedWorkouts: d.completedWorkouts, completedExercises: d.completedExercises, totalMins: d.totalMins, streak: d.streak || 0, lastWorkoutDate: d.lastWorkoutDate || null, logs: d.logs, migrated: true };
    clean(); save();
  } catch { /* nothing to bring over */ }
}
migrate(); clean();

// ── THE WEEK ────────────────────────────────────────────────────────────────
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const wk = (w, d) => `w${w}d${d}`;
const isDone = (k) => H().doneOn[k] >= weekOf(localDateStr());
const attr = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/[<>]/g, '').replace(/"/g, '&quot;');
// What someone chose, or what suits them until they do. Whoever was here before
// there was a choice keeps the week as it was.
const liftDays = () => (state.program?.splitDays || []).filter((d) => d?.type === 'strength').map((d) => DAYS.indexOf(d.day));
const setNow = () => H().set || Q.firstSet(state.profile, liftDays(), Object.keys(H().doneOn).length > 0);
const weekNow = (w = H().currentWeek) => Q.weekAt(w, setNow().on);
// A week that is over moves on once half its sessions were done, else it is
// offered again. Weeks off are not counted, and the fourth is the last.
function roll() {
  const h = H(), day = localDateStr(), r = Q.rollWeek({ week: h.currentWeek, weekOf: h.weekOf, doneOn: h.doneOn, on: setNow().on, today: day }); if (h.weekOf === r.weekOf) return;
  h.currentWeek = r.week; h.weekOf = r.weekOf; if (r.over) h.over = true; save();
}
const isOver = () => H().over || (H().currentWeek === 3 && weekNow().every((x) => isDone(wk(3, x.d))));
const noOf = (id) => (ownPrefOf(id) === 'never' ? 'never' : hurtOf(id));
const _rounds = {};      // rounds changed for one session, for as long as the app is open
function sessionOf(w, d) {
  const set = setNow(), s = Q.sessionAt(w, d, { lv: set.lv, low: set.low || !!state.profile?.baby || state.profile?.health?.bones === 2, no: noOf, known: isId }); if (!s) return null; const k = wk(w, d);
  return { key: k, name: s.name, lv: set.lv, moves: s.moves.map((m) => ({ ...m, name: m.name || EXERCISES[m.id].name })), out: s.out, gap: GAP, rounds: _rounds[k] || s.rounds };
}
// What is not as it was written, and why.
function changedHTML(s) {
  const l = s.moves.filter((m) => m.why && m.why !== 'jump' && m.why !== 'level'), baby = l.some((m) => ['baby', 'bones', 'seated'].includes(m.why)) || s.out.some((id) => ['baby', 'bones', 'seated'].includes(noOf(id))), hurt = [...new Set([...l.map((m) => m.why), ...s.out.map(noOf)].filter((x) => x && x !== 'never' && x !== 'baby' && x !== 'bones' && x !== 'seated'))].map((x) => hurtLabel(x).toLowerCase()), never = l.some((m) => m.why === 'never') || s.out.some((id) => noOf(id) === 'never');
  if (!l.length && !s.out.length) return '';
  return `<p class="dim fs13 hiit-chg">${[l.length ? `${plural(l.length, 'move')} changed` : '', s.out.length ? `${s.out.length} left out` : ''].filter(Boolean).join(' and ')} ${[baby ? 'to suit you now' : '', hurt.length ? `because your ${hurt.join(' and ')} hurt${hurt.length > 1 ? '' : 's'}` : '', never ? `${hurt.length ? '' : 'because '}you never want ${l.length + s.out.length > 1 ? 'some of them' : 'it'}` : ''].filter(Boolean).join(', and ')}.</p>`;
}
const ownSession = (o) => ({ key: null, own: o.id, name: o.name, moves: o.moves.map((id) => ({ id, name: EXERCISES[id].name, work: o.work, rest: o.rest })), out: [], gap: o.rest, rounds: o.rounds });
const phasesOf = (s) => {
  const P = [{ kind: 'prep', dur: PREP, move: 0, round: 1 }], n = s.moves.length;
  for (let r = 1; r <= s.rounds; r++) s.moves.forEach((m, i) => {
    P.push({ kind: 'work', dur: m.work, move: i, round: r });
    const last = i === n - 1, dur = last ? s.gap : m.rest;
    if (dur > 0 && !(last && r === s.rounds)) P.push({ kind: last && s.gap > m.rest ? 'setrest' : 'rest', dur, move: (i + 1) % n, round: last ? r + 1 : r });
  });
  let t = 0; for (const p of P) { p.start = t; t += p.dur; }
  return P;
};
const totalOf = (P) => P.at(-1).start + P.at(-1).dur;
const minsOf = (s) => Math.max(1, Math.round((totalOf(phasesOf(s)) - PREP) / 60));
const factsOf = (s) => `${minsOf(s)} min, ${plural(s.moves.length, 'move')}`;
const photoOf = (s) => s.moves.map((m) => EXERCISES[m.id]).find((e) => e?.imgKey) || null;

// ── THE PAGE ────────────────────────────────────────────────────────────────
export function renderHIIT() { clean(); roll(); return `<div id="hiit-root" class="hiit">${pageHTML()}</div>`; }
// main.js calls this after a page is drawn; there is nothing left to draw late.
export function scheduleHIITCharts() {}
const redraw = () => { const el = document.getElementById('hiit-root'); if (el) el.innerHTML = pageHTML(); };
const today = () => (new Date().getDay() + 6) % 7;

function pageHTML() {
  const h = H(), w = h.currentWeek, t = today(), week = PROGRAM[w], set = setNow(), plan = new Map(weekNow().map((x) => [x.day, x.d]));
  const logs = h.logs.length, mine = h.mine, over = isOver();
  return `${babyHardHTML()}${healthHardHTML()}${waitingHTML()}${sitting() ? sitHTML() : over ? endHTML() : `${heroHTML(w, t)}${offerHTML(set)}
  <section class="card list-card"><div class="card-head hiit-h"><h2>This week</h2><button class="sec-link hiit-wk" onclick="hiitWeeks()">Week ${w + 1} of ${PROGRAM.length}, ${week.theme}</button></div>
    ${DAYS.map((_, i) => dayRow(w, i, plan.get(i), i === t)).join('')}</section>`}
  ${sitting() ? '' : `<section class="card list-card"><button class="pl-from" onclick="hiitSet()"><span><b>How hard, and which days</b><small>${setText(set)}</small></span>${icon('chevron-right')}</button></section>`}
  ${mine.length ? `<section class="card list-card"><div class="card-head hiit-h"><h2>Your own</h2></div>${mine.map((o) => { const s = ownSession(o); return `<button class="ex-row" onclick="hiitOwn(${o.id})">${exThumbHTML({ ...EXERCISES[o.moves[0]], id: o.moves[0] })}<span class="ex-row-main"><span class="ex-row-name">${o.name}</span><span class="ex-row-sub">${factsOf(s)}, ${o.work}s on, ${o.rest}s off</span></span>${icon('chevron-right')}</button>`; }).join('')}</section>` : ''}
  <section class="card list-card"><button class="pl-from" onclick="hiitOwn()"><span><b>Build your own</b><small>Any exercises, your own work, rest and rounds</small></span>${icon('chevron-right')}</button>
    <button class="pl-from" onclick="hiitPast()"><span><b>Past sessions</b><small>${logs ? `${plural(logs, 'session')}, ${last()}` : 'Each one you finish is kept here'}</small></span>${icon('chevron-right')}</button></section>`;
}
// ── SITTING DOWN ────────────────────────────────────────────────────────────
// The four weeks are floor moves, so someone who trains sitting down has other
// ways to do the same: hard and easy on wheels, by the tracker, and a circuit
// with a band, two pulls or rear-shoulder moves to every press. A judgement.
const sitting = () => !!state.profile?.seated && PROGRAM.every((_, w) => weekNow(w).every((x) => !sessionOf(w, x.d)?.moves.length));
const WHEELS = [['Start here', 6, 30, 90], ['Usual', 8, 60, 90], ['Longer', 6, 120, 120]].map(([name, reps, on, off]) => ({ name, iv: { warm: 300, reps, work: { sec: on }, rest: { sec: off }, cool: 300 }, say: `${reps} × ${on < 60 ? `${on} sec` : `${on / 60} min`} hard, ${off < 120 ? `${off} sec` : `${off / 60} min`} easy`, mins: Math.round((600 + reps * on + (reps - 1) * off) / 60) }));
const SIT = ['band_row', 'band_press', 'wg_banded_face_pull', 'band_lat_raise', 'band_pull_apart', 'band_curl'];
const sitMoves = () => SIT.filter((id) => EXERCISES[id] && !noOf(id)), sitSession = () => ownSession({ id: 0, name: 'Band circuit', moves: sitMoves(), work: 30, rest: 30, rounds: 2 });
function sitHTML() {
  const wheels = state.profile.seated.chair, moves = sitMoves(), band = getOwnedItems().includes('resistance_bands'), s = moves.length > 2 ? sitSession() : null;
  return `${pageHeader('HIIT')}${wheels ? `<section class="card list-card" id="sit-wheels"><div class="card-head"><h2>On wheels</h2></div><p class="dim fs14">Push hard, then easy, and the tracker says when to change. Five easy minutes before and after.</p>${WHEELS.map((x, i) => `<button class="pl-from" onclick="hiitWheels(${i})"><span><b>${x.name}</b><small>${x.say}, ${x.mins} min</small></span>${icon('chevron-right')}</button>`).join('')}</section>` : ''}
  ${s ? `<section class="card" id="sit-band"><div class="card-head"><h2>Band circuit</h2></div><p class="dim fs14">${factsOf(s)}, all from your chair. ${band ? 'Pick a band you can move quickly for 30 seconds.' : 'For a resistance band, which is not in your equipment.'}</p>
    <div class="ex-list">${s.moves.map((m) => exRowHTML({ id: m.id, name: m.name }, { right: `${m.work}s` })).join('')}</div>${band ? `<button class="btn ${NOW ? 'btn-secondary' : 'btn-fire'} btn-lg w100" onclick="hiitSit()">Start</button>` : '<button class="btn btn-secondary btn-lg w100" onclick="equipEdit()">Change your equipment</button>'}</section>` : ''}
  ${s || wheels ? '<p class="dim fs14 sit-note">Once or twice a week is plenty beside your workouts. Your shoulders do all of it, so stop if they hurt.</p>' : '<section class="card"><p>The sessions here are floor moves, so none fits a chair. Build one below from exercises that do.</p></section>'}`;
}
window.hiitWheels = (i) => { const x = WHEELS[i]; if (!x) return; cue('select'); presetIntervals(x.iv, state.settings.run?.activity === 'hand' ? 'hand' : 'push'); };
window.hiitSit = () => { if (sitMoves().length > 2) begin(sitSession()); };
const setText = (s) => `${Q.LEVELS[s.lv - 1].name}, ${s.on ? s.on.map((d) => DAYS[d].slice(0, 3)).join(', ') : 'five or six days a week'}${s.low ? ', no jumping' : ''}`;
// Two in a row that were all out, or easy, are worth a question. It is never changed by itself.
function offerHTML(set) {
  const h = H(), by = Q.offer(h.logs, set.lv, h.asked); if (!by) return ''; const to = Q.LEVELS[set.lv - 1 + by];
  return `<section class="card nudge" id="hiit-offer"><div><h2>${by > 0 ? 'Ready for harder?' : 'A bit less?'}</h2><p>${by > 0 ? 'The last two were easy.' : 'The last two took everything.'} ${to.name} is ${to.say}.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="hiitMove(${by})">Change to ${to.name.toLowerCase()}</button><button class="sec-link" onclick="hiitMove(0)">Keep it</button></div></section>`;
}
const snap = () => JSON.parse(JSON.stringify((({ currentWeek, completedWorkouts, doneOn, weekOf: m, set, since, over, asked }) => ({ currentWeek, completedWorkouts, doneOn, weekOf: m, set, since, over, asked }))(H())));
const back = (b) => ({ label: 'Undo', fn: () => { Object.assign(H(), b); save(); redraw(); } });
window.hiitMove = (by) => { const h = H(), b = snap(), s = setNow(); h.asked = Date.now(); if (by) h.set = { ...s, lv: int(s.lv + by, 1, 3) }; save(); cue('select'); redraw(); if (by) toast(`Now ${Q.LEVELS[h.set.lv - 1].name.toLowerCase()}`, { action: back(b) }); };
// All four weeks: what they came to, and going again.
function endHTML() {
  const h = H(), from = h.since || 0, l = h.logs.filter((x) => x.ts >= from && x.lv), lv = setNow().lv, up = lv < 3, fire = NOW ? 'btn-secondary' : 'btn-fire';
  return `<section class="card today-card" id="hiit-end"><div class="today-top"><div class="today-id"><div class="today-when"><span class="today-done">✓ Completed</span></div><h1 class="hero-title">All four weeks</h1></div></div><div class="today-body">${l.length ? `<div class="today-stats"><div><b>${l.length}</b><span>${l.length === 1 ? 'session' : 'sessions'}</span></div><div><b>${l.reduce((a, x) => a + x.mins, 0)}</b><span>min</span></div></div>` : ''}
    <button class="btn ${fire} btn-lg w100" onclick="hiitAgain(${up ? 1 : 0})">Go again${up ? `, ${Q.LEVELS[lv].name.toLowerCase()}` : ''}</button>${up ? '<div class="hiit-under"><button class="sec-link" onclick="hiitAgain(0)">Go again as it was</button></div>' : ''}</div></section>`;
}
window.hiitAgain = (by) => { const h = H(), b = snap(), s = setNow(); Object.assign(h, { currentWeek: 0, completedWorkouts: {}, doneOn: {}, weekOf: weekOf(localDateStr()), over: false, since: Date.now(), asked: Date.now(), set: { ...s, on: s.on || Q.pickDays(5, []), lv: int(s.lv + by, 1, 3) } }); save(); cue('start'); redraw(); window.scrollTo(0, 0); toast('Week 1 again', { action: back(b) }); };

// ── HOW HARD, AND WHICH DAYS ────────────────────────────────────────────────
let C = null;
function setBody() {
  const n = C.on.length, ok = n >= Q.MIN && n <= Q.MAX;
  return `<h3 class="brief-h">How hard</h3><div class="snd-chips" role="group" aria-label="How hard">${Q.LEVELS.map((l) => `<button class="seg-btn${C.lv === l.id ? ' active' : ''}" aria-pressed="${C.lv === l.id}" onclick="hiitLv(${l.id})">${l.name}</button>`).join('')}</div><p class="dim fs14 ch-note">${Q.LEVELS[C.lv - 1].say[0].toUpperCase() + Q.LEVELS[C.lv - 1].say.slice(1)}${C.lv === 1 ? ', shorter sessions, and push-ups from the knees' : ''}.</p>
  <div class="snd-row"><div><div class="snd-name">No jumping</div><div class="snd-note">Quieter, and kinder to knees and neighbours</div></div><button class="switch" role="switch" aria-checked="${C.low}" aria-label="No jumping" onclick="hiitLow()"><i></i></button></div>
  <h3 class="brief-h">Which days</h3>${dayChipsHTML(C.on.map((d) => DAYS[d]), 'hiitOn7')}<p class="keep-note" aria-live="polite">${ok ? `${n} sessions a week.${n > 3 ? ' That is a lot of hard work beside lifting. Three is plenty for most people.' : ''}` : `Pick ${Q.MIN} to ${Q.MAX} days.`}</p>`;
}
const setDraw = () => { redrawBody('hiit-set', setBody()); const b = document.querySelector('#hiit-set .sheet-foot .btn'); if (b) b.disabled = C.on.length < Q.MIN || C.on.length > Q.MAX; };
window.hiitSet = () => { const s = setNow(); C = { lv: s.lv, low: s.low, on: s.on ? [...s.on] : weekNow().map((x) => x.day).slice(0, Q.MAX) }; sheet({ id: 'hiit-set', title: 'How hard, and which days', body: setBody(), onClose: () => { C = null; }, foot: '<button class="btn btn-fire btn-lg w100" onclick="hiitSetSave()">Save</button>' }); };
window.hiitLv = (n) => { if (!C) return; C.lv = n; cue('select'); redrawBody('hiit-set', setBody(), `[onclick="hiitLv(${n})"]`); };
window.hiitLow = () => { if (!C) return; C.low = !C.low; cue('select'); setDraw(); };
window.hiitOn7 = (d) => { if (!C) return; const i = DAYS.indexOf(d); C.on = (C.on.includes(i) ? C.on.filter((x) => x !== i) : [...C.on, i]).sort((a, b) => a - b); cue('select'); setDraw(); };
window.hiitSetSave = () => { if (!C) return; const b = snap(), s = Q.cleanSet(C); if (!s.on) return; H().set = s; H().asked = Date.now(); for (const k of Object.keys(_rounds)) delete _rounds[k]; save(); window.closeSheet('hiit-set'); redraw(); window.refreshCurrentPage?.(); toast('Changed', { action: back(b) }); };

/** For Today: the session due now, or done, once someone has begun. */
export function hiitRowHTML() {
  if (state.profile?.baby) return '';
  const h = clean(); roll(); const lately = h.logs.some((l) => l.lv && Date.now() - l.ts < 14 * 864e5); if (!lately || isOver()) return '';
  const x = weekNow().find((y) => y.day === today()), s = x && sessionOf(h.currentWeek, x.d); if (!s?.moves.length || isDone(s.key)) return '';
  return `<button class="ex-row" onclick="hiitDay(${h.currentWeek}, ${x.d})">${exThumbHTML({ ...EXERCISES[s.moves[0].id], id: s.moves[0].id })}<span class="ex-row-main"><span class="ex-row-name">HIIT, ${s.name.toLowerCase()}</span><span class="ex-row-sub">${factsOf(s)}</span></span>${icon('chevron-right')}</button>`;
}
/** What sessions asked of the muscles, for recovery. */
export const hiitLoads = () => (Array.isArray(H()?.logs) ? H().logs : []).slice(0, 12).map((l) => ({ date: l?.date, sets: Q.setsOf(l) })).filter((x) => x.sets);
const sorted = () => [...H().logs].sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
const last = () => { const d = dayWord(sorted()[0]?.date); return d ? `last ${/^(Today|Yesterday)$/.test(d) ? d.toLowerCase() : `on ${d}`}` : 'no date'; };

function heroHTML(w, t) {
  // The very first is there whatever day it is. After that, today's; else the
  // next one still to do, or one from earlier this week.
  const h = H(), plan = weekNow(w), new_ = w === 0 && !Object.keys(h.doneOn).length, at = new_ ? plan[0] : plan.find((x) => x.day === t), s = at ? sessionOf(w, at.d) : null, done = s && isDone(s.key);
  const left = plan.filter((x) => !isDone(wk(w, x.d))), other = left.find((x) => x.day > t) ?? left.find((x) => x.day < t), none = s && !s.moves.length;
  const show = s && !done && !none ? s : null, pic = s && !none ? photoOf(s) : null, start = NOW ? 'btn-secondary' : 'btn-fire';
  const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  const alt = other && !new_ && !none ? sessionOf(w, other.d) : null, late = other && other.day < t;
  const l = done ? h.logs.find((x) => x.date === localDateStr() && x.type === s.name) : null;
  return `<section class="card today-card${pic ? ' has-photo' : ''}"><div class="today-top">${pic ? photoLayer(exPhotoURL(pic), pic.name) : ''}
    <div class="today-id"><div class="today-when">${done ? '<span class="today-done">✓ Completed</span>' : new_ ? 'HIIT, your first session' : `HIIT, ${DAYS[t]}`}</div><h1 class="hero-title">${s ? s.name : 'Rest day'}</h1></div></div>
  <div class="today-body">${show ? `<div class="today-stats">${stat(minsOf(show), 'min')}${stat(show.moves.length, 'moves')}${stat(show.rounds, show.rounds === 1 ? 'round' : 'rounds')}</div>${changedHTML(show)}
    <button class="btn ${start} btn-lg w100" onclick="hiitStart(${w}, ${at.d})">Start</button><div class="hiit-under"><button class="sec-link" onclick="hiitDay(${w}, ${at.d})">See the moves</button></div>`
    : `<p class="dim today-note">${none ? state.profile?.seated ? 'These are done on the floor or standing, so none of this one fits a chair. Build your own below from exercises that do.' : 'Everything here leans on what hurts, or is something you never want.' : done ? `${l ? `${l.mins} min done. ` : ''}${alt ? '' : 'That was the last one this week.'}` : `Easy movement and sleep today.${alt ? '' : ' Every session this week is done.'}`}</p>${none ? '<button class="btn btn-secondary btn-lg w100" onclick="stretchFor([])">Stretch instead</button>' : ''}
    ${alt ? `<div class="today-alt"><p>${late ? `${alt.name} from ${DAYS[other.day]} is still to do.` : `Next is ${alt.name} on ${DAYS[other.day]}.`}</p><button class="btn btn-secondary" onclick="hiitDay(${w}, ${other.d})">${late ? 'Do it today' : 'Do it now'}</button></div>` : ''}`}</div></section>`;
}
function dayRow(w, i, d, now) {
  const s = d == null ? null : sessionOf(w, d), day = `<span class="hiit-dn${now ? ' is-now' : ''}">${DAYS[i].slice(0, 3)}</span>`;
  if (!s) return `<div class="hiit-day is-rest">${day}<span class="ex-row-main"><span class="ex-row-name">Rest</span></span></div>`;
  const done = isDone(s.key);
  return `<button class="hiit-day" onclick="hiitDay(${w}, ${d})">${day}<span class="ex-row-main"><span class="ex-row-name">${s.name}</span><span class="ex-row-sub">${s.moves.length ? factsOf(s) : state.profile?.seated ? 'Not for a chair' : 'Nothing to do while it hurts'}</span></span>${done ? `<span class="hiit-tick" role="img" aria-label="Done">✓</span>` : icon('chevron-right')}</button>`;
}

// ── ONE DAY, AND WHICH WEEK ─────────────────────────────────────────────────
const step = (v, lo, hi, call, name, unit = '') => `<span class="pl-step"><button aria-label="Less ${name}" onclick="${call}(-1)" ${v <= lo ? 'disabled' : ''}>−</button><b>${v}${unit}</b><button aria-label="More ${name}" onclick="${call}(1)" ${v >= hi ? 'disabled' : ''}>+</button></span>`;
let D = null;       // the day that is open
function dayBody() {
  const s = sessionOf(...D);
  return `<p class="dim hiit-lead">${minsOf(s)} minutes. Each move for its seconds, a short rest, and a minute between rounds.</p>
  <div class="pl-row"><span>Rounds</span>${step(s.rounds, 1, 8, 'hiitRounds', 'rounds')}</div>
  ${changedHTML(s)}
  <div class="ex-list">${s.moves.map((m) => exRowHTML({ id: m.id, name: m.name }, { right: `${m.work}s`, below: m.rest ? `rest ${m.rest}s` : '' })).join('')}</div>`;
}
window.hiitDay = (w, d) => {
  const s = sessionOf(w, d); if (!s?.moves.length) return; D = [w, d];
  sheet({ id: 'hiit-day', title: s.name, width: 560, body: dayBody(), onClose: () => { D = null; },
    foot: `<button class="btn btn-fire btn-lg w100" onclick="hiitStart(${w}, ${d})">${isDone(s.key) ? 'Do it again' : 'Start'}</button>` });
};
const redrawBody = (id, html, at = '') => { const b = document.querySelector(`#${id} .modal-body`); if (b && at) { b.innerHTML = html; b.querySelector(at)?.focus({ preventScroll: true }); return; } if (b) { const f = document.activeElement?.getAttribute?.('aria-label'); b.innerHTML = html; if (f) b.querySelector(`[aria-label="${CSS.escape(f)}"]:not(:disabled)`)?.focus({ preventScroll: true }); } };
window.hiitRounds = (by) => { if (!D) return; const s = sessionOf(...D); _rounds[s.key] = int(s.rounds + by, 1, 8); cue('select'); redrawBody('hiit-day', dayBody()); redraw(); };
window.hiitWeeks = () => sheet({ id: 'hiit-weeks', title: 'Which week', body: `<p class="dim hiit-lead">It moves on by itself once you have done half of a week.</p><div>${PROGRAM.map((p, i) => { const on = H().currentWeek === i, l = weekNow(i).map((x) => p.days[x.d]); return `<button class="pl-from" aria-pressed="${on}" onclick="hiitWeek(${i})"><span><b>Week ${i + 1}, ${p.theme}</b><small>${l.length} sessions: ${l.map((d) => d[0].toLowerCase()).join(', ')}</small></span>${on ? `<span class="hiit-on-wk">✓</span>` : ''}</button>`; }).join('')}</div>` });
window.hiitWeek = (i) => { H().currentWeek = int(i, 0, 3); H().over = false; save(); cue('select'); window.closeSheet('hiit-weeks'); redraw(); };

// ── YOUR OWN ────────────────────────────────────────────────────────────────
let B = null;       // the circuit being built
function ownBody() {
  const s = B.moves.length ? ownSession(B) : null;
  return `<label class="hiit-f">Name<input class="input" id="hiit-name" maxlength="40" value="${attr(B.name)}" placeholder="My circuit" oninput="hiitName(this.value)"></label>
  <div class="hiit-steps"><div class="pl-row"><span>Work</span>${step(B.work, 10, 120, 'hiitWork', 'work', 's')}</div><div class="pl-row"><span>Rest</span>${step(B.rest, 0, 120, 'hiitOff', 'rest', 's')}</div><div class="pl-row"><span>Rounds</span>${step(B.rounds, 1, 10, 'hiitTimes', 'rounds')}</div></div>
  ${s ? `<h3 class="brief-h">${factsOf(s)}</h3><div>${s.moves.map((m) => `<div class="hiit-own-row">${exRowHTML({ id: m.id, name: m.name }, { right: '' })}<button class="bs-x" aria-label="Take out ${attr(m.name)}" onclick="hiitTake('${m.id}')">✕</button></div>`).join('')}</div>` : '<p class="dim hiit-lead">Pick a few moves. They run in this order, once a round.</p>'}
  <button class="btn btn-secondary w100 hiit-add" onclick="hiitPick()">${icon('plus')} Add moves</button>
  ${B.id ? '<button class="quiet-danger" onclick="hiitDrop()">Delete this circuit</button>' : ''}`;
}
const ownDraw = () => { redrawBody('hiit-own', ownBody()); document.querySelectorAll('#hiit-own .sheet-foot .btn').forEach((b) => { b.disabled = !B?.moves.length; }); };
window.hiitOwn = (id = null) => {
  const o = H().mine.find((x) => x.id === id); B = o ? { ...o, moves: [...o.moves] } : { id: null, name: '', moves: [], work: 40, rest: 20, rounds: 3 };
  const off = B.moves.length ? '' : 'disabled';
  sheet({ id: 'hiit-own', title: o ? 'Your circuit' : 'Build your own', width: 560, body: ownBody(), onClose: () => { B = null; }, foot: `<div class="sure-acts"><button class="btn btn-secondary btn-lg" onclick="hiitKeep()" ${off}>Save</button><button class="btn btn-fire btn-lg" onclick="hiitGo()" ${off}>Start</button></div>` });
};
window.hiitName = (v) => { if (B) B.name = v; };
const bump = (k, by, lo, hi) => { if (!B) return; B[k] = int(B[k] + by, lo, hi); cue('select'); ownDraw(); };
window.hiitWork = (d) => bump('work', d * 5, 10, 120);
window.hiitOff = (d) => bump('rest', d * 5, 0, 120);
window.hiitTimes = (d) => bump('rounds', d, 1, 10);
window.hiitTake = (id) => { if (!B) return; const was = B.moves, c = B; B.moves = was.filter((x) => x !== id); ownDraw(); toast(`${EXERCISES[id].name} taken out`, { action: { label: 'Undo', fn: () => { if (B === c) { B.moves = was; ownDraw(); } } } }); };
window.hiitPick = () => {
  if (!B) return;
  openPicker({ title: 'Add moves', owned: getOwnedItems(), on: () => new Set(B?.moves), onClose: ownDraw, done: () => (B?.moves.length ? `Done, ${plural(B.moves.length, 'move')}` : 'Done'),
    pick: (id) => { if (!B || !isId(id)) return; if (B.moves.includes(id)) B.moves = B.moves.filter((x) => x !== id); else if (B.moves.length < 20) B.moves.push(id); else toast('Twenty moves is the most'); } });
};
function keepOwn() {
  const o = cleanOwn({ ...B, id: B.id || stamp() }), l = H().mine, at = l.findIndex((x) => x.id === o.id);
  if (at >= 0) l[at] = o; else if (l.length >= 20) { toast('Twenty circuits is the most. Delete one first.', { type: 'danger' }); return null; } else l.unshift(o);
  B.id = o.id; if (!save()) toast('Not saved: storage is full', { type: 'danger' });
  redraw(); return o;
}
window.hiitKeep = () => { if (!B?.moves.length) return; const o = keepOwn(); if (!o) return; window.closeSheet('hiit-own'); toast(`${o.name} saved`); };
window.hiitGo = () => { if (!B?.moves.length) return; const o = keepOwn(); if (o) begin(ownSession(o)); };
window.hiitDrop = () => { const was = H().mine; H().mine = was.filter((x) => x.id !== B?.id); save(); window.closeSheet('hiit-own'); redraw(); toast('Circuit deleted', { action: { label: 'Undo', fn: () => { H().mine = was; save(); redraw(); } } }); };

// ── PAST SESSIONS ───────────────────────────────────────────────────────────
let _n = 40, L = null;       // how many are listed, and the one being written
const EFFORT = ['', 'Easy', 'Fine', 'Hard', 'Very hard', 'All out'];
function pastBody() {
  const l = sorted();
  if (!l.length) return '<p class="dim hiit-lead">Finish a session and it is kept here, and counts for your week and your streak.</p>';
  return `<div>${l.slice(0, _n).map((x) => `<button class="log-row" onclick="hiitLog(${x.ts})">${x.moves?.[0] ? exThumbHTML({ ...EXERCISES[x.moves[0]], id: x.moves[0] }) : `<span class="ex-thumb log-ic">${icon('timer')}</span>`}<span class="ex-row-main"><span class="ex-row-name">${x.type}</span><span class="ex-row-sub">${[`${x.mins} min`, x.effort ? EFFORT[x.effort].toLowerCase() : ''].filter(Boolean).join(' · ')}</span>${x.notes ? `<span class="ex-row-sub log-note">${x.notes}</span>` : ''}</span><span class="ex-row-n">${dayWord(x.date) || 'No date'}</span></button>`).join('')}</div>
  ${l.length > _n ? `<button class="btn btn-secondary w100 hist-more" onclick="hiitMore()">Show ${Math.min(40, l.length - _n)} more</button>` : ''}`;
}
window.hiitPast = () => { _n = 40; sheet({ id: 'hiit-past', title: 'Past sessions', width: 560, body: pastBody(), foot: '<button class="btn btn-secondary btn-lg w100" onclick="hiitLog()">Log one you already did</button>' }); };
window.hiitMore = () => { _n += 40; redrawBody('hiit-past', pastBody()); };
const listed = () => { save(); redrawBody('hiit-past', pastBody()); redraw(); };
window.hiitLog = (ts = null) => {
  const x = H().logs.find((l) => l.ts === ts); if (ts != null && !x) return; L = { ts, effort: x?.effort || 0 };
  sheet({ id: 'hiit-log', title: x ? 'Edit session' : 'Log a session', onClose: () => { L = null; },
    body: `<div class="hiit-form"><label class="hiit-f">Name<input class="input" id="hl-type" maxlength="60" value="${attr(x?.type || '')}" placeholder="HIIT"></label>
      <div class="hiit-two"><label class="hiit-f">Day<input type="date" class="input" id="hl-date" max="${localDateStr()}" value="${x ? attr(x.date) : localDateStr()}"></label><label class="hiit-f">Minutes<input type="number" inputmode="numeric" class="input" id="hl-mins" min="1" max="600" value="${x?.mins || ''}" placeholder="20"></label></div>
      <div class="hiit-f"><span>How hard was it</span><div class="snd-chips" role="group" aria-label="How hard was it" id="hl-effort">${effortHTML()}</div></div>
      ${x?.weight ? `<label class="hiit-f">Weight that day<input type="number" inputmode="decimal" step="any" class="input" id="hl-weight" value="${x.weight}"></label>` : ''}
      <label class="hiit-f">Note<textarea class="input" id="hl-notes" rows="2" maxlength="500">${attr(x?.notes || '')}</textarea></label></div>
      ${x ? '<button class="quiet-danger" onclick="hiitDelete()">Delete</button>' : ''}`,
    foot: `<button class="btn btn-fire btn-lg w100" onclick="hiitLogSave()">${x ? 'Save' : 'Add'}</button>` });
};
const effortHTML = () => [1, 2, 3, 4, 5].map((n) => `<button class="seg-btn${L.effort === n ? ' active' : ''}" aria-pressed="${L.effort === n}" onclick="hiitEffort(${n})">${EFFORT[n]}</button>`).join('');
window.hiitEffort = (n) => { if (!L) return; L.effort = L.effort === n ? 0 : n; cue('select'); document.getElementById('hl-effort').innerHTML = effortHTML(); };
window.hiitLogSave = () => {
  if (!L) return; const v = (id) => document.getElementById(id)?.value ?? '', mins = int(v('hl-mins'), 0, 600), date = v('hl-date'), h = H();
  const bad = !mins ? 'hl-mins' : !DAY_RE.test(date) || date > localDateStr() ? 'hl-date' : null;
  if (bad) { const el = document.getElementById(bad); el.classList.add('is-bad'); el.focus(); cue('error'); toast(bad === 'hl-mins' ? 'How many minutes was it?' : 'Pick a day, today or earlier', { type: 'danger' }); return; }
  const x = h.logs.find((l) => l.ts === L.ts), e = { type: cleanText(v('hl-type'), 60) || 'HIIT', date, mins, effort: L.effort, notes: cleanText(v('hl-notes'), 500) };
  if (x) { if (x.mins !== mins && Math.abs(x.cals - x.mins * 8.5) < 2) x.cals = Math.round(mins * 8.5); Object.assign(x, e); if (document.getElementById('hl-weight')) x.weight = num(v('hl-weight'), 0, 2000, 0) || null; }
  else h.logs.unshift({ ...e, cals: Math.round(mins * 8.5), weight: null, energy: 0, ts: stamp() });
  window.closeSheet('hiit-log'); listed(); toast(x ? 'Saved' : 'Session added');
};
window.hiitDelete = () => {
  const h = H(), was = h.logs; if (!L) return; h.logs = was.filter((l) => l.ts !== L.ts); window.closeSheet('hiit-log'); listed();
  toast('Session deleted', { action: { label: 'Undo', fn: () => { h.logs = was; listed(); } } });
};

// ── RUNNING ─────────────────────────────────────────────────────────────────
// Read off the clock, never counted, so a locked phone comes back to the right
// second. Kept beside the app's data, so a reload carries on.
const KEEP = 'fitness_forge_active_hiit';
let NOW = null, OVER = null, _iv = 0;     // the session in hand, the one just finished
const spent = (r = NOW) => Math.max(0, ((r.pausedAt ?? Date.now()) - r.t0 - r.pausedMs) / 1000);
const phaseAt = (r, t) => { const i = r.P.findIndex((p) => t < p.start + p.dur); return i < 0 ? r.P.length : i; };
function keep() {
  try {
    if (!NOW) { localStorage.removeItem(KEEP); return; }
    const { s, t0, pausedAt, pausedMs, skipped, skips } = NOW; localStorage.setItem(KEEP, JSON.stringify({ s, t0, pausedAt, pausedMs, skipped, skips, seen: spent() }));
  } catch { /* it still runs */ }
}
function readDraft() {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEEP) || 'null'); } catch { /* nothing to go back to */ }
  const s = obj(d?.s), fin = (v) => Number.isFinite(v), moves = (Array.isArray(s.moves) ? s.moves : []).filter((m) => isId(m?.id)).slice(0, 20).map((m) => ({ id: m.id, name: cleanText(String(m.name ?? ''), 60) || EXERCISES[m.id].name, work: int(m.work, 10, 120, 40), rest: int(m.rest, 0, 120, 20) }));
  if (!moves.length || !fin(d.t0) || d.t0 > Date.now()) return null;
  const c = { key: KEY_RE.test(s.key) ? s.key : null, name: cleanText(String(s.name ?? ''), 40) || 'HIIT', moves, gap: int(s.gap, 0, 300, GAP), ...([1, 2, 3].includes(s.lv) ? { lv: s.lv } : {}), rounds: int(s.rounds, 1, 10, 1), out: [] };
  const P = phasesOf(c), r = { s: c, P, total: totalOf(P), t0: d.t0, pausedAt: fin(d.pausedAt) ? d.pausedAt : null, pausedMs: num(d.pausedMs, 0, 1e12), skipped: num(d.skipped, 0, 36000), skips: (Array.isArray(d.skips) ? d.skips : []).filter((n) => Number.isInteger(n) && n >= 0 && n < P.length), idx: -1, beeped: {} };
  if (Date.now() - r.t0 > 24 * 3600e3) return null;
  // It would have ended long ago: nobody can say it was done, so it waits,
  // paused, at the last second it was seen.
  if (r.pausedAt == null && spent(r) > r.total + 600) { r.pausedAt = r.t0 + r.pausedMs + num(d.seen, 0, r.total - 1) * 1000; }
  if (spent(r) >= r.total && r.pausedAt != null) return null;
  return r;
}
function waitingHTML() {
  if (!NOW) return ''; const i = Math.min(phaseAt(NOW, spent()), NOW.P.length - 1), p = NOW.P[i];
  return `<section class="card nudge"><div><h2>${NOW.s.name}, paused</h2><p>Round ${p.round} of ${NOW.s.rounds}, ${mmss(NOW.total - spent())} left. It is waiting where you left it.</p></div><div class="nudge-acts"><button class="btn btn-fire" onclick="hiitOn()">Carry on</button><button class="btn btn-ghost" onclick="hiitAway()">Throw away</button></div></section>`;
}
const mmss = (s) => { const v = Math.max(0, Math.ceil(s)); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
async function begin(s) {
  if (document.body.classList.contains('session-on')) { toast('Finish your workout first'); return; }
  if (NOW && !await sure(`Throw away the one you paused? ${NOW.s.name}, ${mmss(NOW.total - spent())} left.`, 'Throw away')) return;
  for (const id of ['hiit-day', 'hiit-own']) window.closeSheet(id);
  const P = phasesOf(s); NOW = { s, P, total: totalOf(P), t0: Date.now(), pausedAt: null, pausedMs: 0, skipped: 0, skips: [], idx: -1, beeped: {} };
  OVER = null; cue('start'); keep(); show();
}
window.hiitStart = (w, d) => { const s = sessionOf(w, d); if (s?.moves.length) begin(s); };
window.hiitAway = async () => { if (!NOW || !await sure('Throw this session away? Nothing from it is kept.', 'Throw away')) return; NOW = null; keep(); redraw(); };
window.hiitOn = () => { if (!NOW) return; if (document.body.classList.contains('session-on')) { toast('Finish your workout first'); return; } if (NOW.pausedAt != null) resume(); show(); };
function resume() { NOW.pausedMs += Date.now() - NOW.pausedAt; NOW.pausedAt = null; acquireWakeLock(); keep(); }

function show() {
  if (document.getElementById('hiit-on')) return;
  const el = document.createElement('div'); el.id = 'hiit-on'; el.className = 'ho-on'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', NOW.s.name); el._back = document.activeElement; el._title = document.title;
  el.innerHTML = `<header class="gp-top"><button class="btn btn-ghost" onclick="hiitPause()">Leave</button><span class="ho-at"></span><button class="btn btn-ghost" onclick="hiitFinish()">Finish</button></header><div class="gp-bar"><i></i></div>
    <div class="ho-main"><button class="ho-pic" aria-label="How to do it"></button><div class="ho-say"><h2></h2><p class="ho-next"></p></div>
      <div class="it-ring-wrap"><svg class="it-ring" viewBox="0 0 240 240" aria-hidden="true">${tickMask('ho-ticks')}<g mask="url(#ho-ticks)"><circle cx="120" cy="120" r="108" class="it-track"/><circle cx="120" cy="120" r="108" class="it-arc" pathLength="1" stroke-dasharray="1"/></g></svg><div class="it-center" role="timer" aria-live="off"><div class="it-phase label"></div><div class="it-time display"></div><div class="ho-left"></div></div></div></div>
    <footer class="gp-foot"><button class="btn btn-secondary btn-lg" onclick="hiitSkip()">Skip</button><button class="btn btn-secondary btn-lg" id="ho-hold" onclick="hiitHold()">Pause</button></footer>`;
  document.body.append(el); document.body.style.overflow = 'hidden'; if (NOW.pausedAt == null) acquireWakeLock();
  NOW.idx = -1; document.addEventListener('keydown', keys, true); clearInterval(_iv); _iv = setInterval(tick, 100); tick(); el.querySelector('#ho-hold').focus({ preventScroll: true });
}
function shut() {
  const el = document.getElementById('hiit-on'); clearInterval(_iv); if (!el) return;
  clearQueue(); releaseWakeLock(); document.removeEventListener('keydown', keys, true); document.body.style.overflow = ''; document.title = el._title; el.remove(); redraw();
  if (el._back?.isConnected) el._back.focus?.({ preventScroll: true });
}
function keys(e) {
  if (document.querySelector('.modal-overlay:not(.is-leaving)')) return; const el = document.getElementById('hiit-on'); if (!el) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (OVER) window.hiitClose(); else window.hiitPause(); return; }
  if (e.code === 'Space' && !OVER && e.target.tagName !== 'BUTTON') { e.preventDefault(); window.hiitHold(); }
  if (e.key !== 'Tab') return;
  const f = [...el.querySelectorAll('button')].filter((b) => b.offsetParent), at = f.indexOf(document.activeElement); if (!f.length) return;
  if (at < 0 || (e.shiftKey ? at === 0 : at === f.length - 1)) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); }
}
const WORD = { prep: 'Get ready', work: 'Work', rest: 'Rest', setrest: 'Rest between rounds' };
function tick() {
  if (!NOW || OVER) return;
  const el = document.getElementById('hiit-on'), t = spent(), i = phaseAt(NOW, t); if (!el) return;
  if (i >= NOW.P.length) { finish(true); return; }
  const p = NOW.P[i], m = NOW.s.moves[p.move], held = NOW.pausedAt != null, left = p.start + p.dur - t, sec = Math.ceil(left), set = (sel, v) => { const x = el.querySelector(sel); if (x.textContent !== v) x.textContent = v; };
  if (i !== NOW.idx) {                 // if several went by while the phone was locked, only this one is announced
    const first = NOW.idx < 0 && i > 0; NOW.idx = i;
    if (!held && !first) { if (p.kind === 'work') { cue('go'); speak(m.name); } else if (p.kind === 'prep') speak(`Get ready. First, ${m.name}`); else { cue('rest'); speak(`Rest. Next, ${m.name}`); } }
    el.dataset.kind = p.kind;
    const pic = el.querySelector('.ho-pic'); if (pic.dataset.id !== m.id) { pic.dataset.id = m.id; pic.innerHTML = loopHTML(m.id); pic.classList.toggle('is-photo', !pic.querySelector('video')); pic.setAttribute('aria-label', `How to do ${m.name.toLowerCase()}`); pic.onclick = () => window.openExDetail(m.id); }
    set('h2', m.name);
    const nx = NOW.P.slice(i + 1).find((x) => x.kind === 'work');
    set('.ho-next', p.kind !== 'work' ? (p.kind === 'prep' ? 'First' : 'Next') : nx ? `Then ${NOW.s.moves[nx.move].name.toLowerCase()}` : 'The last one');
    set('.ho-at', `Round ${p.round} of ${NOW.s.rounds} · ${p.move + 1} of ${NOW.s.moves.length}`);
  }
  if (!held && sec <= 3 && sec >= 1 && !NOW.beeped[`${i}:${sec}`]) { NOW.beeped[`${i}:${sec}`] = 1; cue('tick'); }
  const word = held ? 'Paused' : WORD[p.kind]; set('.it-phase', word); set('.it-time', mmss(left)); set('.ho-left', `${mmss(NOW.total - t)} left`); el.classList.toggle('is-paused', held);
  el.querySelector('.it-arc').style.strokeDashoffset = String(Math.min(1, left / p.dur)); el.querySelector('.gp-bar i').style.width = `${((100 * t) / NOW.total).toFixed(1)}%`;
  const b = el.querySelector('#ho-hold'), say = held ? 'Resume' : 'Pause'; if (b.textContent !== say) { b.textContent = say; b.classList.toggle('btn-fire', held); b.classList.toggle('btn-secondary', !held); }
  const title = `${mmss(left)} ${held ? 'Paused' : p.kind === 'work' ? m.name : 'Rest'} · Forge`; if (document.title !== title) document.title = title;
  if (Date.now() - (NOW.kept || 0) > 5000) { NOW.kept = Date.now(); keep(); }
}
window.hiitHold = () => { if (!NOW || OVER) return; cue('select'); if (NOW.pausedAt == null) { NOW.pausedAt = Date.now(); releaseWakeLock(); keep(); } else resume(); tick(); };
/** Leave it waiting on the page. */
window.hiitPause = () => { if (OVER) { window.hiitClose(); return; } if (NOW && NOW.pausedAt == null) NOW.pausedAt = Date.now(); keep(); shut(); };
// The clock is moved, not the place in the list, so everything stays in step.
window.hiitSkip = () => { if (!NOW || OVER) return; const t = spent(), i = phaseAt(NOW, t), p = NOW.P[i]; if (!p) return; const by = p.start + p.dur - t; NOW.t0 -= by * 1000 + 1; NOW.skipped += by; NOW.skips.push(i); cue('select'); keep(); tick(); };
window.hiitFinish = async () => {
  if (!NOW || OVER) return; const was = NOW; if (!did(NOW).n) { if (await sure('Stop here? Nothing has been done yet, so nothing is kept.', 'Stop') && NOW === was) { NOW = null; keep(); shut(); } return; }
  if (await sure('Finish here? What you have done is kept.', 'Finish') && NOW === was && !OVER) finish(false);
};
// Moves worked through, and the seconds that took: what was skipped is neither.
function did(r) { const t = Math.min(spent(r), r.total), w = r.P.map((p, i) => [p, i]).filter(([p, i]) => p.kind === 'work' && p.start + p.dur <= t + 0.5 && !r.skips.includes(i)); return { n: w.length, of: r.P.filter((p) => p.kind === 'work').length, sec: Math.max(0, t - Math.min(PREP, t) - r.skipped), ids: [...new Set(w.map(([p]) => r.s.moves[p.move].id))] }; }
const was = (k) => ({ logs: H().logs, total: H().totalMins, on: H().doneOn[k] });
const put = (b, k) => { const h = H(); h.logs = b.logs; h.totalMins = b.total; if (!k) return; if (b.on) { h.doneOn[k] = b.on; h.completedWorkouts[k] = true; } else { delete h.doneOn[k]; delete h.completedWorkouts[k]; } };
function finish(all) {
  const r = NOW, d = did(r), h = H(); clearQueue(); clearInterval(_iv); releaseWakeLock();
  if (!d.n) { NOW = null; keep(); hush(); shut(); toast('Every move was skipped, so nothing was saved'); return; }
  const mins = Math.max(1, Math.round(d.sec / 60)), ended = Math.min(Date.now(), r.t0 + r.pausedMs + r.total * 1000), date = localDateStr(new Date(ended));
  const log = { date, type: r.s.name, mins, cals: Math.round(mins * 8.5), weight: null, notes: '', energy: 0, effort: 0, ts: stamp(), moves: d.ids, n: d.n, ...(r.s.lv ? { lv: r.s.lv } : {}) }, k = r.s.key, tick_ = k && d.n * 2 >= d.of, before = was(k);
  if (k && !h.set) h.set = setNow(); if (k && !h.since) h.since = r.t0;
  h.logs = [log, ...h.logs]; h.totalMins += mins; if (tick_) { h.completedWorkouts[k] = true; h.doneOn[k] = date; }
  const ok = save(); OVER = { ts: log.ts, before, k, r };
  if (ok) { NOW = null; keep(); } else { put(before, k); NOW.pausedAt ??= Math.min(Date.now(), ended - 1000); keep(); }
  if (!all) cue('finish'); else if (Date.now() - ended < 15000) ring(); document.title = document.getElementById('hiit-on')?._title || document.title; L = { effort: 0 }; overHTML(all, d, mins, ok);
}
function overHTML(all, d, mins, ok) {
  const el = document.getElementById('hiit-on'); if (!el) return; delete el.dataset.kind;
  el.innerHTML = `<div class="gp-main gp-over"><p class="dim">${OVER.r.s.name}</p><h2 tabindex="-1">${mins} min</h2><p>${all && d.n === d.of ? `All ${plural(d.of, 'interval')} done` : `${d.n} of ${plural(d.of, 'interval')} done`}</p>
    ${ok ? `<div class="ho-eff"><h3 class="brief-h">How hard was it</h3><div class="snd-chips" role="group" aria-label="How hard was it" id="ho-effort">${effHTML()}</div></div>` : ''}
    <p class="dim fs13" role="status">${ok ? 'Saved to your past sessions.' : 'Not saved: storage is full. Back up in Settings, then finish again.'}</p>${ok ? '<div class="gp-links"><button class="sec-link" onclick="hiitUnsave()">Do not keep it</button></div>' : ''}</div>
    <footer class="gp-foot"><button class="btn btn-fire btn-lg" onclick="hiitClose()">Done</button></footer>`;
  el.querySelector('h2').focus({ preventScroll: true });
}
const effHTML = () => { const e = H().logs.find((l) => l.ts === OVER.ts)?.effort; return [1, 2, 3, 4, 5].map((n) => `<button class="seg-btn${e === n ? ' active' : ''}" aria-pressed="${e === n}" onclick="hiitFelt(${n})">${EFFORT[n]}</button>`).join(''); };
window.hiitFelt = (n) => { const l = H().logs.find((x) => x.ts === OVER?.ts); if (!l) return; l.effort = l.effort === n ? 0 : n; save(); cue('select'); document.getElementById('ho-effort').innerHTML = effHTML(); };
window.hiitClose = () => { hush(); shut(); OVER = null; };
window.hiitUnsave = () => {
  const o = OVER, now = o && was(o.k); if (!o) return;
  put(o.before, o.k); save(); window.hiitClose(); toast('Not kept', { action: { label: 'Undo', fn: () => { put(now, o.k); save(); redraw(); } } });
};
// Everything still due, on the audio clock, for as long as the app is hidden.
document.addEventListener('visibilitychange', () => {
  if (!NOW || OVER || !document.getElementById('hiit-on')) return;
  keep(); if (!document.hidden || NOW.pausedAt != null) { clearQueue(); if (!document.hidden) tick(); return; }
  const t = spent(), due = [], at = (c, s) => { if (s > t) due.push([c, s - t]); };
  NOW.P.forEach((p, i) => { const end = p.start + p.dur, nx = NOW.P[i + 1]; [3, 2, 1].forEach((n) => at('tick', end - n)); at(!nx ? 'alarm' : nx.kind === 'work' ? 'go' : 'rest', end); });
  queueCues(due);
});
addEventListener('pagehide', () => { if (NOW) keep(); });

// A reload in the middle: one that was running goes straight on.
NOW = readDraft();
if (NOW && NOW.pausedAt == null) setTimeout(() => { if (!NOW) return; if (state.onboarded && state.program && !document.body.classList.contains('session-on')) show(); else window.hiitPause(); }, 0);
else if (!NOW) keep();
window.hiitForget = () => { NOW = null; };      // everything deleted
