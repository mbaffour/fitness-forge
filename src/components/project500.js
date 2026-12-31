// ═══════════════════════════════════════════
//   FITNESS FORGE — Project 500 (Train → Project 500)
// ═══════════════════════════════════════════
//
// A 52-week Army Fitness Test program built on the app's existing pieces: the
// logger runs every strength session (with the prescription beside each lift),
// runs, swims and matches are ordinary activities and count by themselves
// (syncLog() on every save), weight and waist go into Body & Metrics. What it
// keeps for itself is what nothing else holds: the schedule, test results, how
// a day felt and a compact log of what was done.
//
// One page: the week, a day of it, the five events, and a row for everything
// else, each in a sheet. The same day card is on Today when this leads.
//
// All maths lives in engine/project500.js (unit-tested); this file renders it.

import { state, save, formatWeight, toStoredWeight, toDisplayWeight, weightUnitLabel, weightInputStep,
         addBodyCheckIn, addMetricDef, addMetricEntry, localDateStr,
         distUnitLabel, toDisplayDist, everyCardio, everyMove } from '../store.js';
import * as E from '../engine/project500.js';
import { deliver } from './photo-share.js';
import { P500, DAY_TEMPLATES, CFT, RUN_LEVELS } from '../data/project500.js';
import { AFT, bandForAge, scoreTest, scoreEvent, validateRows, eventDef } from '../data/aft-standards.js';
import { EXERCISES } from '../data/exercises.js';
import { suggestNextSet } from '../engine/overload.js';
import { programProfile } from './program-coach.js';
import { pageHeader, toast, sure, sheet, icon } from './ui.js';
import { estMinutes, setsOf } from '../engine/session-fit.js';
import { presetIntervals } from './run-tracker.js';
import { exThumbHTML } from './modal.js';
import { sessionBriefHTML, sessionStatsHTML, exRowsHTML, fitToday, fitNoteHTML, perHand } from './session-view.js';
import { insigniaSVG } from './achievements.js';
import { cue } from './feedback.js';
import { initMetricChart } from './charts.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const P = () => state.p500;
const today = () => localDateStr();
const fmtDate = (d, o = { weekday: 'short', month: 'short', day: 'numeric' }) => (E.isYMD(d) ? E.parseYMD(d).toLocaleDateString('en-US', o) : '—');

let _day = null;            // the day looked at, when it is not today

function rerender() { window.refreshCurrentPage?.(); }

// ── UNITS ────────────────────────────────────────────────────────────────────
function fmtEvent(id, raw) {
  if (raw == null) return '—';
  if (id === 'mdl') return formatWeight(raw);
  if (id === 'hrp') return `${raw} reps`;
  return E.fmtTime(raw);
}
function parseEvent(id, v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (id === 'mdl') { const n = Number(s); return n > 0 ? Math.round(toStoredWeight(n) * 10) / 10 : NaN; }
  if (id === 'hrp') { const n = Number(s); return Number.isInteger(n) && n >= 0 && n <= 300 ? n : NaN; }
  const t = E.parseTime(s);
  return t == null ? NaN : t;
}

// ── SCORING CONTEXT ──────────────────────────────────────────────────────────
const activeTable = (p = P()) => E.activeTable(p);
function scoreOf(results, p = P()) { return scoreTest(results, activeTable(p).table, p.standard.std); }

// ── LOG HOOK: sessions saved by the live logger ──────────────────────────────
window.addEventListener('forge:session-saved', (e) => {
  const s = e.detail?.session;
  const p = P();
  if (!s?.p500 || !p || !E.isYMD(s.p500.date)) return;
  const { date, tpl, week } = s.p500;
  const working = (s.exercises || []).flatMap((x) => (x.sets || []).filter((st) => st.completed && !st.warmup));
  p.log.push({ date, block: s.workoutType === 'mobility' ? 'any' : 'lift', tpl: DAY_TEMPLATES[tpl] ? tpl : null, week, at: s.date, ref: s.id,
    prescribed: (s.exercises || []).map((x) => ({ exId: x.exId, sets: x.prescribed?.sets ?? x.targetSets, reps: x.prescribed?.reps ?? x.targetReps, weight: x.prescribed?.weight ?? null, sub: !!x.prescribed?.sub })),
    actual: { sets: working.length, volume: Math.round(s.totalVolume || 0), min: s.durationMinutes || 0 } });
  // Monday's heavy deadlift drives the working weight.
  const dl = (s.exercises || []).find((x) => x.exId === 'trap_dl' || x.exId === 'deadlift');
  if (tpl === 'lower' && dl) {
    const plan = E.dayPlan(p, date) || {};
    const lift = (p.lifts.trap_dl = p.lifts.trap_dl || { work: null, hist: [] });
    lift.hist = lift.hist || [];
    const ready = (p.readiness || []).find((r) => r.date === date);
    const rs = E.readinessScore(ready);
    const sets = (dl.sets || []).filter((st) => st.completed && !st.warmup);
    if (!lift.work) {
      const reps = Number(dl.prescribed?.reps) || 5;
      const top = Math.max(0, ...sets.filter((st) => Number(st.reps) >= reps).map((st) => Number(st.weight) || 0));
      if (top > 0) { lift.hist.push({ date, from: null, to: top, change: 0, reason: 'The first weight you logged. The program goes on from it.' }); lift.work = top; }
    } else {
      const r = E.progressDeadlift({ work: lift.work, prescribedSets: dl.prescribed?.sets || dl.targetSets, targetReps: dl.prescribed?.reps || 5, sets,
        plan, flags: { pain: !!ready?.pain, ill: !!ready?.ill, poorRecovery: rs?.level === 'red' } });
      lift.hist.push({ date, from: lift.work, to: r.next, change: r.change, reason: r.reason });
      lift.work = r.next;
      setTimeout(() => toast(`Deadlift ${r.change ? stepSay(r.change) : 'stays'}: ${formatWeight(real(r.next))} on the next heavy day`, { type: r.change >= 0 ? 'green' : 'fire', ms: 5000 }), 1800);
    }
  }
  save();
});

function bad(id, msg) { const el = document.getElementById(id), shut = el?.closest('details:not([open])'); if (shut) shut.open = true; el?.scrollIntoView?.({ block: 'center' }); el?.classList.add('input-error'); setTimeout(() => el?.classList.remove('input-error'), 500); toast(msg, { type: 'danger' }); cue('error'); }

// ── PAGE ─────────────────────────────────────────────────────────────────────
export function renderProject500() {
  const p = P();
  if (!p || p.status === 'setup') return `${pageHeader('Project 500', { sub: 'A year of training towards the Army Fitness Test' })}\n${introHTML()}${setupHTML(true)}`;
  const wi = E.weekInfo(p, today()) || {}, d = shown();
  if (wi.done) return `${pageHeader('Project 500', { sub: 'All 52 weeks are done' })}<div class="p5-cols"><div>${overHTML(p)}</div><div>${eventsHTML(p)}${moreHTML(p, wi)}</div></div>`;
  return `${pageHeader('Project 500', { sub: headerSub(p, wi) })}
<div class="p5-cols"><div>${p.status === 'paused' ? '<section class="card p5-pause"><h2>Paused</h2><p class="pg-lead">Nothing is due and nothing counts as missed. After ten days or more, the first week back is a lighter one.</p><button class="btn btn-fire btn-lg w100" onclick="p5Resume()">Carry on</button></section>' : `${weekHTML(p, d)}${p5DayHTML(d, { page: true })}${d === today() ? p5FeelHTML() : ''}`}</div>
<div>${eventsHTML(p)}${moreHTML(p, wi)}</div></div>`;
}
const shown = () => { const t = today(), p = P(); if (E.isYMD(_day)) return _day; return t < p.startDate ? p.startDate : t; };
function headerSub(p, wi) {
  if (wi.pre) { const n = E.daysBetween(today(), p.startDate); return `Starts ${n === 1 ? 'tomorrow' : `on ${fmtDate(p.startDate, LONG)}`}`; }
  if (!wi.week) return 'Paused this week';
  return `Week ${wi.week} of 52, ${esc(P500.phases[wi.phase - 1].name.replace('&', 'and')).toLowerCase()}`;
}
const LONG = { weekday: 'long', month: 'long', day: 'numeric' }, DAY = { weekday: 'long' };
const dayWord = (d) => { const n = E.daysBetween(today(), d); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 1 && n < 7 ? `on ${fmtDate(d, DAY)}` : `on ${fmtDate(d, { month: 'long', day: 'numeric' })}`; };

function introHTML() {
  return `
<div class="card p5-intro">
  <div class="card-head"><h2>Four phases, 52 weeks</h2><span>Score to reach</span></div>
  <ol class="p5-road">${P500.phases.map((ph) => `<li><i>${ph.n}</i><span><b>${esc(ph.name)}</b><small>Weeks ${ph.weeks[0]}–${ph.weeks[1]}</small></span><em>${ph.score}${ph.n === 4 ? '' : '+'}</em></li>`).join('')}</ol>
  <details class="p5-how"><summary>How it works</summary>
    <p>Five training days, an easy day and a rest day each week. Every fourth week is lighter and has a few checks in it, with a full practice test every twelve weeks. Weights, paces and holds come from <b>your</b> results, not from the calendar.</p>
    ${P500.phases.map((ph) => `<p><b>${esc(ph.name)}.</b> ${esc(ph.focus)}</p>`).join('')}
  </details>
</div>`;
}

// ── THE WEEK ─────────────────────────────────────────────────────────────────
const SAY = { done: 'done', partial: 'half done', missed: 'not done', today: 'today', rest: 'rest day', moved: 'moved', paused: 'paused', upcoming: 'planned', pre: 'not started', none: '' };
const daysFrom = (p, mon) => Array.from({ length: 7 }, (_, i) => E.addDays(mon, i)).map((d) => ({ d, ...E.dayStatus(p, d, today()) }));
const needed = (s) => s.plan?.kind === 'plan' && E.REQUIRED_BLOCKS[s.plan.tpl]?.length > 0;
function weekHTML(p, d) {
  const mon = E.mondayOf(d), l = daysFrom(p, mon), wi = E.weekInfo(p, d) || {}, all = l.filter(needed), n = all.filter((s) => s.status === 'done').length, t = today();
  const cell = (s) => {
    const day = E.parseYMD(s.d), cls = s.status === 'done' && needed(s) ? 'on' : s.status === 'partial' ? 'part' : needed(s) && s.d >= t ? 'plan' : '';
    const say = `${fmtDate(s.d, LONG)}, ${s.plan?.name && s.plan.kind === 'plan' ? `${s.plan.name}, ` : ''}${SAY[s.status] || ''}`;
    return `<button class="wk-day ${cls} ${s.d === t ? 'today' : ''} ${s.d === d ? 'is-sel' : ''}" aria-pressed="${s.d === d}" aria-label="${esc(say)}" onclick="p5Open('${s.d}')"><span>${day.toLocaleDateString('en-US', { weekday: 'narrow' })}</span><i>${cls === 'on' ? '✓' : day.getDate()}</i></button>`;
  };
  const step = (k, icn, say, off) => `<button class="p5-step" aria-label="${say}" onclick="p5Open('${E.addDays(mon, k)}')" ${off ? 'disabled' : ''}>${icon(icn)}</button>`, end = E.programEndDate(p);
  return `<section class="card p5-week"><div class="card-head">${step(-7, 'chevron-left', 'The week before', mon <= p.startDate)}<h2>${wi.week ? `Week ${wi.week}` : wi.pre ? 'Before the start' : 'Paused'}</h2><span>${all.length ? `${n} of ${all.length} done` : ''}</span>${step(7, 'chevron-right', 'The week after', !end || E.addDays(mon, 7) > end)}</div><div class="wk-days">${l.map(cell).join('')}</div></section>`;
}
window.p5Open = (d) => {
  if (!E.isYMD(d)) return;
  _day = d === today() ? null : d; cue('select');
  if (!document.getElementById('page-project500')?.classList.contains('active')) return window.navigate('project500');
  rerender(); document.querySelector('#page-project500 .is-sel')?.focus({ preventScroll: true });
};

// ── A DAY ────────────────────────────────────────────────────────────────────
// What today says about how much to do: 'amber' and 'red' take a set off.
const readyOn = (p, d) => (p.readiness || []).find((r) => r.date === d);
const levelOn = (p, d) => (d === today() ? E.readinessScore(readyOn(p, d))?.level : null) || 'green';
const inKg = () => weightUnitLabel() === 'kg';
// A weight there is, in the person's own unit: the program counts in pounds.
const real = (lb) => (lb > 0 && inKg() ? Math.round((Math.round(toDisplayWeight(lb) / 2.5) * 2.5) * 2.20462 * 10) / 10 : lb);
const stepSay = (c) => { const n = Math.abs(inKg() ? Math.round(toDisplayWeight(c) / 2.5) * 2.5 : c); return `${c > 0 ? '+' : '−'}${n} ${weightUnitLabel()}`; };

function liftItems(p, plan) {
  const prof = programProfile(state.profile || {}, state.bodyLog || []);
  return E.liftPrescription(p, plan).map((it) => {
    if (it.weight) return { ...it, weight: real(it.weight) };
    if (it.key !== 'dl' && !it.timed) {
      const s = suggestNextSet(it.exId, it.reps, state.sessions || [], prof, state.settings?.progression || 'double');
      if (s?.weight && !s.isBodyweight) return { ...it, weight: s.weight, auto: true };
    }
    return it;
  });
}
const MOBILE = ['recovery', 'recover', 'rest'];
// The exercises of a day as every other session in the app is made: what hurts,
// what is never wanted, and today's time and place all count.
function sessionOf(p, pl) {
  const now = pl.date === today(), low = levelOn(p, pl.date) !== 'green' && !MOBILE.includes(pl.tpl);
  const items = low ? E.easeSets(liftItems(p, pl)) : liftItems(p, pl);
  const list = items.map((it) => ({ id: it.exId, name: EXERCISES[it.exId]?.name, muscle: EXERCISES[it.exId]?.muscle || '', sets: it.sets, reps: String(it.reps), rx: it }));
  return !list.length || MOBILE.includes(pl.tpl) ? { list, swapped: [], cut: [], dropped: [], sets: [] } : fitToday(list, { plan: !now });
}
const rxOf = (e) => (e.rx && e.rx.exId === e.id ? e.rx : null);
const rowRight = (e) => { const r = rxOf(e); return { right: `${e.sets} × ${esc(e.reps)}`, below: r?.weight ? `${formatWeight(r.weight)}${perHand(EXERCISES[e.id]) ? ' each' : ''}` : '' }; };

function runOf(p, pl) {
  const r = E.runPrescription(p, pl); if (!r || levelOn(p, pl.date) === 'green') return r;
  return r.kind === 'intervals' ? { ...r, reps: Math.max(2, r.reps - 1) } : r.min ? { ...r, min: Math.round(r.min * 0.8) } : r;
}
const distWord = (m) => (m >= 1600 ? '1 mile' : `${m} m`);
const pace = (secPerMile) => `${E.fmtTime(distUnitLabel() === 'km' ? secPerMile / 1.609344 : secPerMile)} a ${distUnitLabel() === 'km' ? 'km' : 'mile'}`;
function runWords(r) {
  if (r.kind === 'trial') return { head: '2 miles, as fast as you can', rows: [['How', 'Hold back a little in the first mile']] };
  if (r.kind === 'intervals') return { head: `${r.reps} × ${distWord(r.dist)}${r.split ? ` in ${E.fmtTime(r.split)}` : ''}`, rows: [['Before', `${r.warmMin} minutes easy`], ['Between', `${E.fmtTime(r.rest)} of easy walking`], ['After', `${r.coolMin} minutes easy`], ['Effort', r.split ? `${r.paceLabel[0].toUpperCase()}${r.paceLabel.slice(1)}` : 'Hard, but you could do one more'], ...(r.alt ? [['Or', r.alt]] : [])] };
  return { head: `${r.min} minutes ${r.kind === 'tempo' ? 'at a steady, hard pace' : 'easy'}`, rows: [['Effort', r.kind === 'tempo' ? 'You can say a few words, not a sentence' : 'You can talk in full sentences'], ...(r.easyPace ? [['Pace', `About ${pace(r.easyPace)}`]] : []), ...(r.runWalk ? [['Or', r.runWalk]] : [])] };
}
const factsHTML = (rows) => `<ul class="pg-miles">${rows.map(([k, v]) => `<li><span>${k}</span>${esc(v)}</li>`).join('')}</ul>`;

const PART = { run: 'Run', lift: 'Strength', activity: 'Easy movement', mobility: 'Mobility', test: 'Test' };
// What was done for a part, as a row that opens it.
function doneRow(p, d, id, pl) {
  const block = id === 'mobility' ? 'any' : id, l = p.log.map((e, i) => ({ e, i })).filter(({ e }) => e.date === d);
  const hit = l.find(({ e }) => e.block === block) || (id === 'activity' ? l[0] : null), e = hit?.e, a = e?.actual || {};
  const s = e && !e.src && e.ref != null ? (state.sessions || []).find((x) => x.id === e.ref) : null, act = e?.src ? everyMove().find((x) => x.log === e.src && x.id === e.ref) : null;
  const test = id === 'test' ? p.tests.filter((t) => t.date === d).at(-1) : null;
  const say = test ? Object.entries(test.events).map(([k, v]) => `${eventDef(k).short} ${fmtEvent(k, v.raw)}`).join(', ') : [a.sets ? `${a.sets} sets` : '', a.volume ? formatWeight(a.volume) : '', a.miles ? `${toDisplayDist(a.miles)} ${distUnitLabel()}` : '', a.min ? `${Math.round(a.min)} min` : ''].filter(Boolean).join(', ');
  const call = test ? `p5Test(${test.id})` : s ? `workoutOpen(${Date.parse(s.date)})` : act ? (act.log === 'w' ? `workoutOpen(${act.within.t})` : `pastOpen('${act.log}', ${act.id})`) : '';
  const main = `<span class="pg-tick" aria-hidden="true">✓</span><span class="ex-row-main"><span class="ex-row-name">${act ? esc(act.name) : id === 'lift' && pl ? 'Strength' : PART[id]} done</span>${say ? `<span class="ex-row-sub">${esc(say)}</span>` : ''}</span>`;
  return `<div class="p5-done">${call ? `<button class="ex-row" onclick="${call}">${main}${icon('chevron-right')}</button>` : `<div class="ex-row">${main}</div>`}${hit ? `<button class="sec-link" aria-label="Do not count this ${PART[id].toLowerCase()}" onclick="p5Unlog(${hit.i})">Not this</button>` : ''}</div>`;
}

// The parts still to do, the first with the one main button.
function partsHTML(p, pl, parts, live) {
  let led = false; const d = pl.date, past = d < today(), can = live && !past;
  const btn = (label, call, lead) => { const fire = lead && !led; if (fire) led = true; return `<button class="btn ${fire ? 'btn-fire' : 'btn-secondary'} btn-lg w100" ${lead ? 'data-start' : ''} onclick="${call}">${label}</button>`; };
  const many = parts.length > 1, title = (id) => (many ? `<h2 class="brief-h">${PART[id]}</h2>` : ''), after = (key) => `<button class="sec-link p5-after" onclick="logActivity(${key ? `'${key}'` : 'null'}, '${d}')">I have already done it</button>`;
  return parts.map((x) => {
    if (x.done) return doneRow(p, d, x.id, pl);
    if (x.id === 'run') {
      const r = runOf(p, pl); if (!r) return '';
      const w = runWords(r);
      return `<div class="p5-part-do">${title('run')}<p class="p5-run">${w.head}</p>${factsHTML(w.rows)}${can ? `${btn(x.need ? 'Start the run' : 'Start with the run', `p5Run('${d}')`, x.need)}${after('run')}` : past ? after('run') : ''}</div>`;
    }
    if (x.id === 'lift') {
      const fit = sessionOf(p, pl), none = !fit.list.length;
      if (none) return `<div class="p5-part-do">${title('lift')}<p class="dim today-note">Everything in it leans on what hurts.</p>${fitNoteHTML(fit)}</div>`;
      return `<div class="p5-part-do">${title('lift')}${sessionStatsHTML(fit.list, { adjust: d === today() })}${d === today() ? fitNoteHTML(fit) : ''}${can ? btn(document.body.classList.contains('session-on') ? 'Back to your workout' : 'Start workout', document.body.classList.contains('session-on') ? 'openWorkout()' : `p5StartLift('${d}')`, true) : past ? `<button class="sec-link p5-after" onclick="p5Mark('${d}', 'lift')">I have already done it</button>` : ''}
      ${sessionBriefHTML(fit.list)}<h2 class="brief-h">Exercises</h2><div class="today-list">${exRowsHTML(fit.list, rowRight)}</div>${pl.tpl === 'lower' && !rxOf(fit.list[0] || {})?.weight ? `<p class="keep-note">For the deadlift, choose a weight you could lift seven or eight times. The program goes on from there.</p>` : ''}</div>`;
    }
    if (x.id === 'activity') {
      const rec = E.recoveryPrescription(pl, p), ball = pl.tpl === 'soccer';
      return `<div class="p5-part-do">${title('activity')}<p class="p5-run">${ball ? 'A match or a training session' : `${rec.min} minutes, easy`}</p><p class="pg-lead">${ball ? 'It is this week’s conditioning, not something extra.' : `${rec.options.join(', ').replace(/, ([^,]*)$/, ' or $1').replace(/^./, (c) => c.toUpperCase())}. You should finish fresher than you started.`}</p>${can && !ball ? `${btn('Start activity', "navigate('run')", true)}` : ''}${!live ? '' : can && ball ? btn('Log it', `logActivity('Soccer', '${d}')`, true) : after(ball ? 'Soccer' : '')}</div>`;
    }
    if (x.id === 'mobility') return can ? `<div class="p5-part-do">${title('mobility')}<p class="pg-lead">Hips, ankles and shoulders, about two minutes each.</p>${btn('Start mobility', `p5StartLift('${d}')`, false)}</div>` : '';
    const ids = pl.test || [];
    return `<div class="p5-part-do"><p class="pg-lead">${pl.tpl === 'aft' ? 'All five, in this order, with a full rest between them. Leave it for another day if you are ill or hurt.' : 'Warm up well, then one honest try.'}</p><ol class="p5-tests">${ids.map((id) => { const best = E.bestResults(p)[id]?.raw; return `<li><span>${esc(eventDef(id).name)}</span><b>${best ? `Best ${fmtEvent(id, best)}` : ''}</b></li>`; }).join('')}</ol>${live ? btn('Write down the results', `p5TestOpen('${d}')`, true) : ''}${can && ids.includes('tmr') ? btn('Track the 2 miles', `p5Run('${d}')`, false) : ''}</div>`;
  }).join('');
}

// One day, on Today and on the page of the program: the same card.
export function p5DayHTML(d = today(), { page = false, also = '', quiet = false } = {}) {
  const p = P(), st = E.dayStatus(p, d, today()), pl = st.plan, t = today(), H = page ? 'h2' : 'h1', isNow = d === t; if (!pl) return '';
  const wi = E.weekInfo(p, d) || {}, when = page ? (isNow ? 'Today' : fmtDate(d, LONG)) : `${fmtDate(d, DAY)} · Project 500, week ${wi.week} of 52`;
  const wrap = (title, body, done) => `<section class="card today-card p5-dayc"><div class="today-top"><div class="today-id"><div class="today-when">${done ? '<span class="today-done">✓ Completed</span>' : when}</div><${H} class="hero-title">${title}</${H}></div></div><div class="today-body">${body}${also}</div></section>`;
  const say = (s) => `<p class="dim today-note">${s}</p>`, alt = (s, b = '', call = '') => `<div class="today-alt"><p>${s}</p>${b ? `<button class="sec-link" onclick="${call}">${b}</button>` : ''}</div>`;
  if (pl.kind === 'pre') return wrap(isNow ? 'Not started yet' : fmtDate(d, DAY), `${say(`It starts on ${fmtDate(p.startDate, LONG)}. Until then, train as you do now.`)}<button class="btn btn-secondary btn-lg w100" onclick="p5Settings('p5p-now')">Say where you are now</button>`);
  if (pl.kind === 'paused') return wrap('Time off', say('Nothing is planned and nothing counts as missed. The weeks wait for you.'));
  if (pl.kind === 'done') return wrap('Finished', say('The 52 weeks are over.'));
  if (pl.kind === 'moved') return wrap('Rest day', `${say(`This session moved to ${fmtDate(pl.movedTo, DAY)}.`)}${alt('', 'Put it back', `p5ResetWeek('${d}')`)}`);
  const parts = E.dayParts(p, d, t), done = st.status === 'done' && parts.length, live = d <= t, r = isNow ? readyOn(p, d) : null, rs = E.readinessScore(r);
  const next = nextDay(p, d), nextSay = next ? `Next is ${next.name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())} ${dayWord(next.date)}.` : '';
  const late = isNow && !needed({ plan: pl }) || isNow && pl.load === 'easy' ? daysFrom(p, E.mondayOf(d)).find((x) => x.status === 'missed' && E.rescheduleOptions(p, x.d, t).includes(t)) : null;
  const notes = [];
  if (!done && live) {
    if (pl.ret) notes.push(alt('Your first week back, so everything is lighter.'));
    else if (pl.deload && !pl.test) notes.push(alt('A lighter week: fewer sets, and a little off the deadlift.'));
    if (rs && !quiet && parts.length) {
      if (rs.level === 'red') notes.push(alt(r.ill ? 'You are ill. Rest, or take an easy walk.' : r.pain ? 'Something hurts. Leave out what makes it worse, or rest.' : 'A rough day, so there is less to do.', pl.tpl === 'recover' ? '' : 'Make it a recovery day', `p5MakeRecovery('${d}')`));
      else if (rs.level === 'amber') notes.push(alt('Not your best day: one set less on each lift.', 'Change', 'p5FeelAgain()'));
    }
  }
  let body = notes.join('');
  if (st.status === 'missed') {
    const to = E.rescheduleOptions(p, d, t);
    body += to.length ? alt('Not done. It still fits this week.', to[0] === t ? 'Do it today' : `Move to ${fmtDate(to[0], DAY)}`, `p5Move('${d}','${to[0]}')`) : alt('Not done, and that is fine. The program goes on, and no weight goes up from a session that did not happen.');
  }
  if (!parts.length) body += `${say('Easy movement, sleep and food.')}${isNow ? '<button class="btn btn-secondary btn-lg w100" onclick="stretchFor([])">Stretch</button>' : ''}`;
  else body += partsHTML(p, pl, parts, live);
  if (late) body += alt(`${late.plan.name} from ${fmtDate(late.d, DAY)} is still to do.`, 'Do it today', `p5Move('${late.d}','${t}')`);
  else if (isNow && (done || !parts.length) && nextSay) body += alt(nextSay);
  const pic = done && isNow ? (state.sessions || []).find((s) => s.p500?.date === d && s.workoutType !== 'mobility') : null;
  if (pic) body += `<button class="btn btn-secondary btn-lg w100" onclick="sessionPicture(${Number(pic.id) || 0})">Share a picture</button>`;
  if (!done && parts.length && d >= t && E.dayPlan(p, d)?.kind === 'plan') body += `<button class="sec-link today-move" onclick="p5Change('${d}')">Change this day</button>`;
  return wrap(esc(pl.name), body, done && isNow && !page);
}
const nextDay = (p, d) => { for (let i = 1; i < 15; i++) { const s = E.dayStatus(p, E.addDays(d, i), today()); if (needed(s) && s.status !== 'done') return s.plan; } return null; };

// ── HOW DO YOU FEEL? ─────────────────────────────────────────────────────────
// One tap. It takes a set off, or offers less; it never adds.
let _again = false;
export function p5FeelHTML() {
  const p = P(), t = today(), s = E.dayStatus(p, t, t); if (!needed(s) || s.status === 'done' || (readyOn(p, t) && !_again)) return '';
  return `<section class="card p5-feel"><h2>How do you feel?</h2><p class="dim fs14">On a bad day there is less to do.</p><div class="snd-chips" role="group" aria-label="How do you feel?">${[['good', 'Good'], ['ok', 'So-so'], ['rough', 'Rough'], ['hurt', 'Something hurts'], ['ill', 'Ill']].map(([k, l]) => `<button class="seg-btn" onclick="p5Feel('${k}')">${l}</button>`).join('')}</div></section>`;
}
window.p5FeelAgain = () => { _again = true; if (!document.querySelector('.page.active .p5-feel')) rerender(); document.querySelector('.page.active .p5-feel button')?.focus(); document.querySelector('.page.active .p5-feel')?.scrollIntoView({ block: 'center' }); };
window.p5Feel = (k) => {
  const p = P(); if (!p) return; const was = p.readiness || [], t = today();
  p.readiness = [...was.filter((r) => r.date !== t), { date: t, sleepQ: null, soreness: null, energy: null, stress: null, pain: k === 'hurt', ill: k === 'ill', ...(E.FEELS[k] ? { feel: k } : {}), note: '' }];
  _again = false; save(); cue('select'); rerender();
  toast({ good: 'Good. Train as planned.', ok: 'One set less on each lift today', rough: 'Less to do today', hurt: 'Nothing gets heavier until you are right', ill: 'Rest first. Nothing gets heavier this week.' }[k], { type: k === 'good' ? 'green' : 'fire', action: { label: 'Undo', fn: () => { p.readiness = was; save(); rerender(); } } });
  if (k === 'hurt') window.hurtOpen?.();
};

// ── DOING IT ─────────────────────────────────────────────────────────────────
window.p5StartLift = (d) => {
  const p = P(), pl = E.dayPlan(p, d); if (!pl || pl.kind !== 'plan') return;
  const { list } = sessionOf(p, pl); if (!list.length) return;
  const exercises = list.map((e) => { const r = rxOf(e); return { id: e.id, name: EXERCISES[e.id]?.name, sets: e.sets, reps: e.reps, muscle: e.muscle, ...(e.pair ? { pair: e.pair } : {}),
    ...(e.rx ? { prescribed: { sets: e.sets, reps: e.reps, weight: r && !r.auto ? r.weight : null, rir: r?.rir || '', note: r?.note || '', sub: !r || !!r.sub } } : {}) }; });
  if (MOBILE.includes(pl.tpl)) { window.stretchRun(`p500-${d}`, pl.name, exercises, { p500: { date: d, tpl: pl.tpl, week: pl.week } }); return; }
  window.startActiveWorkout(`p500-${d}`, pl.name, exercises, 'strength', { p500: { date: d, tpl: pl.tpl, week: pl.week } });
};
window.p5Run = (d) => {
  const p = P(), pl = E.dayPlan(p, d), r = pl && runOf(p, pl); if (!r) return;
  if (r.kind === 'intervals') presetIntervals({ warm: r.warmMin * 60, work: { m: r.dist }, reps: r.reps, rest: { sec: r.rest }, cool: r.coolMin * 60 });
  else window.rtPreset(r.kind === 'trial' ? { goal: 'distance', dist: '2mi' } : { goal: 'time', timeSec: r.min * 60 });
};
window.p5Mark = (d, block) => {
  const p = P(), pl = E.dayPlan(p, d); if (pl?.kind !== 'plan') return; const was = [...p.log];
  p.log.push({ date: d, block, tpl: pl.tpl, week: pl.week, at: new Date().toISOString(), ref: null, prescribed: null, actual: null });
  save(); cue('setDone'); rerender(); toast('Counted', { type: 'green', action: { label: 'Undo', fn: () => { p.log = was; save(); rerender(); } } });
};
window.p5Unlog = (i) => {
  const p = P(), e = p?.log[i]; if (!e) return; const was = [...p.log], skip = [...(p.skip || [])];
  p.log.splice(i, 1); if (e.src) p.skip = [...skip, `${e.src}${e.ref}`];
  save(); rerender(); toast('Not counted. It stays in your history.', { action: { label: 'Undo', fn: () => { p.log = was; p.skip = skip; save(); rerender(); } } });
};
function changed(p, say, fn, to) {
  const was = structuredClone(p.overrides || {}), day = _day; fn(); save(); window.closeSheet('p5-change'); if (to !== undefined) _day = to === today() ? null : to; cue('select'); rerender();
  toast(say, { action: { label: 'Undo', fn: () => { p.overrides = was; _day = day; save(); rerender(); } } });
}
window.p5Move = (from, to) => {
  const p = P(); if (!p) return; const c = structuredClone(p); if (!E.moveSession(c, from, to).ok) return toast('That day is not free', { type: 'danger' });
  changed(p, to === today() ? 'It is today’s now' : `Moved to ${fmtDate(to, DAY)}`, () => E.moveSession(p, from, to), to);
};
window.p5MakeRecovery = (d) => { const p = P(); if (p) changed(p, 'A recovery day: easy movement only', () => { p.overrides[d] = { ...(p.overrides[d] || {}), tpl: 'recover', recovery: true }; }); };
window.p5SetTpl = (d, tpl) => { const p = P(); if (p && ['soccer', 'military'].includes(tpl)) changed(p, `${DAY_TEMPLATES[tpl].name} it is`, () => { p.overrides[d] = { ...(p.overrides[d] || {}), tpl }; }); };
window.p5ResetWeek = (d) => { const p = P(); if (p && E.isYMD(d)) changed(p, 'The week is as planned again', () => { const m = E.mondayOf(d); for (let i = 0; i < 7; i++) delete p.overrides[E.addDays(m, i)]; }); };
window.p5Change = (d) => {
  const p = P(), pl = E.dayPlan(p, d); if (pl?.kind !== 'plan') return; const mon = E.mondayOf(d), t = today();
  const to = daysFrom(p, mon).filter((x) => x.d !== d && x.d >= t && x.plan?.kind === 'plan' && !['done', 'partial'].includes(x.status));
  const row = (name, sub, call) => `<button class="ex-row" onclick="${call}"><span class="ex-row-main"><span class="ex-row-name">${name}</span>${sub ? `<span class="ex-row-sub">${sub}</span>` : ''}</span>${icon('chevron-right')}</button>`;
  sheet({ id: 'p5-change', title: 'Change this day', body: `${to.length ? `<h3 class="brief-h">Do it on another day</h3><div class="p5-rows">${to.map((x) => row(fmtDate(x.d, DAY), x.plan.load === 'rest' ? 'Free' : `Trades places with ${esc(x.plan.name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()))}`, `p5Move('${d}','${x.d}')`)).join('')}</div>` : ''}
    <h3 class="brief-h">Or something else</h3><div class="p5-rows">${pl.tpl === 'military' ? row('Soccer', 'A match or training counts as this one', `p5SetTpl('${d}','soccer')`) : pl.tpl === 'soccer' ? row('Military conditioning', 'Instead of soccer', `p5SetTpl('${d}','military')`) : ''}${pl.tpl !== 'recover' ? row('A recovery day', 'Easy movement only', `p5MakeRecovery('${d}')`) : ''}${Object.keys(p.overrides).some((k) => k >= mon && k <= E.addDays(mon, 6)) ? row('Back to the plan', 'Undo every change to this week', `p5ResetWeek('${d}')`) : ''}</div>` });
};

// ── THE FIVE EVENTS ──────────────────────────────────────────────────────────
const LOWER = { sdc: 1, tmr: 1 }, PIC = { mdl: 'trap_dl', hrp: 'pushup', sdc: 'fx_Sled_Drag___Harness', plk: 'plank', tmr: 'fx_Running_Treadmill' };
const goalSay = (id, v) => `${fmtEvent(id, v)}${LOWER[id] ? ' or less' : ''}`;
function eventsHTML(p) {
  const latest = E.latestResults(p), an = E.anchorsFor(p), tg = E.targetsFor(p), ph = (E.weekInfo(p, today())?.phase || 1) - 1, ms = E.milestonesFor(p)[ph], { table } = E.activeTable(p), sc = scoreOf(Object.fromEntries(Object.entries(latest).map(([k, v]) => [k, { raw: v.raw }])), p);
  const row = (ev) => {
    const id = ev.id, cur = latest[id]?.raw, met = cur && ms[id] && E.meets(id, cur, ms[id]), pct = E.progressTo(id, an[id], cur, tg[id]), pts = cur ? scoreEvent(id, cur, table) : null;
    const sub = !cur ? 'No result yet' : !tg[id] ? 'No goal set' : E.meets(id, cur, tg[id]) ? 'You have reached your goal' : met ? `This phase’s goal is met. By the end: ${goalSay(id, tg[id])}` : `This phase: ${goalSay(id, ms[id] ?? tg[id])}`;
    return `<button class="ex-row p5-ev" onclick="p5Event('${id}')">${exThumbHTML({ ...EXERCISES[PIC[id]], id: PIC[id] })}<span class="ex-row-main"><span class="ex-row-name">${esc(ev.short)}</span><span class="ex-row-sub">${sub}</span>${pct != null ? `<span class="p5-bar" aria-hidden="true"><i style="width:${(pct * 100).toFixed(0)}%"></i></span>` : ''}</span><span class="ex-row-n"><b>${cur ? fmtEvent(id, cur).replace(' reps', '') : ''}</b>${pts != null ? `<br>${pts} points` : ''}</span></button>`;
  };
  return `<section class="card list-card p5-evs"><div class="card-head"><h2>The five events</h2><span>${sc.total != null ? `${sc.total} of 500` : ''}</span></div>${AFT.events.map(row).join('')}</section>`;
}
let _ev = null;
window.p5Event = (id) => {
  const p = P(), ev = eventDef(id); if (!p || !ev) return; _ev = id;
  const cur = E.latestResults(p)[id], best = E.bestResults(p)[id], a = E.anchorsFor(p)[id], tg = E.targetsFor(p)[id], ms = E.milestonesFor(p), ph = E.weekInfo(p, today())?.phase || 1, pts = cur ? scoreEvent(id, cur.raw, E.activeTable(p).table) : null;
  const l = p.tests.filter((t) => t.events[id]).sort((x, y) => (x.date < y.date ? 1 : -1)), gain = cur && a ? (LOWER[id] ? a - cur.raw : cur.raw - a) : 0, tq = id === 'tmr' && cur ? E.twoMileEquivalents(cur.raw) : null, dl = id === 'mdl' ? p.lifts?.trap_dl : null;
  const facts = [[`Goal, phase ${ph}`, ms[ph - 1][id] ? `${goalSay(id, ms[ph - 1][id])}${cur && E.meets(id, cur.raw, ms[ph - 1][id]) ? ', met' : ''}` : ''], ['Goal, week 52', tg ? goalSay(id, tg) : ''], ['Started at', a ? fmtEvent(id, a) : ''], ['Best', best && cur && best.raw !== cur.raw ? `${fmtEvent(id, best.raw)}, ${fmtDate(best.date, { month: 'short', day: 'numeric' })}` : ''], ['Pace', tq ? pace(tq.pace) : ''], ['In training', dl?.work ? `${formatWeight(real(dl.work))} on heavy days` : '']].filter(([, v]) => v);
  sheet({ id: 'p5-event', title: esc(ev.short), width: 560, body: `${cur ? `<p class="big-n">${fmtEvent(id, cur.raw)}</p><p class="dim">${fmtDate(cur.date, { month: 'long', day: 'numeric' })}${pts != null ? `, ${pts} points` : ''}${gain > 0 ? `. ${id === 'mdl' ? formatWeight(gain) : id === 'hrp' ? `${gain} reps` : E.fmtTime(gain)} ${LOWER[id] ? 'faster' : 'more'} than at the start` : ''}</p>` : '<p class="pg-lead">No result yet. The first one sets where you start from.</p>'}
    ${l.length + (p.baseline?.[id] ? 1 : 0) > 1 ? '<div class="chart-wrap" style="height:220px"><canvas id="p5-chart" aria-label="Your results and the way to the goal"></canvas></div>' : ''}
    ${factsHTML(facts)}${!tg ? '<button class="btn btn-secondary w100" onclick="closeSheet(\'p5-event\');p5Settings(\'p5p-goal\')">Set a goal</button>' : ''}${dl?.hist?.length ? `<p class="keep-note">${esc(liftSay(dl.hist.at(-1)))}</p>` : ''}
    ${l.length ? `<h3 class="brief-h">Results</h3><div class="p5-rows">${l.map((t) => testRow(p, t, `${fmtEvent(id, t.events[id].raw)}${t.events[id].sub ? ', another movement' : ''}`)).join('')}</div>` : ''}
    ${EXERCISES[ev.exId] ? `<button class="sec-link p5-after" onclick="openExDetail('${ev.exId}')">How to do it</button>` : ''}`,
    foot: `<button class="btn btn-fire btn-lg w100" onclick="p5TestOpen(null, ['${id}'])">Add a result</button>` });
  requestAnimationFrame(eventChart);
};
// Older saves have pounds written into the reason, whatever the unit.
const liftSay = (h) => { const why = String(h.reason || '').replace(/\s*—\s*[+−-]?\d+ lb\.?|\s*\(\d+ lb\)/g, '').replace(/(\d+) lb/g, (_, n) => formatWeight(Number(n))); return `${h.change ? `${stepSay(h.change)} on ${fmtDate(h.date, { month: 'long', day: 'numeric' })}. ` : ''}${why}`; };
export function scheduleP500Page() { /* charts are drawn in the sheet that holds them */ }
function eventChart() {
  const p = P(), id = _ev; if (!p || !document.getElementById('p5-chart')) return;
  const toY = (raw) => (id === 'mdl' ? toDisplayWeight(raw) : id === 'hrp' ? raw : raw / 60), unit = id === 'mdl' ? weightUnitLabel() : id === 'hrp' ? 'reps' : 'min', ms = (d) => E.parseYMD(d).getTime();
  const base = p.baseline?.[id] > 0 && !p.baseline.sub?.[id] ? p.baseline[id] : null, a = E.anchorsFor(p)[id], mss = E.milestonesFor(p), path = [], act = [];
  if (a) path.push({ x: ms(base && p.baseline.date < p.startDate ? p.baseline.date : p.startDate), y: toY(a) });
  P500.phases.forEach((ph, i) => { const m = E.weekStartDate(p, ph.weeks[1]); if (m && mss[i][id] != null) path.push({ x: ms(E.addDays(m, 6)), y: toY(mss[i][id]) }); });
  if (base) act.push({ x: ms(p.baseline.date), y: toY(base) });
  for (const t of [...p.tests].sort((x, y) => (x.date < y.date ? -1 : 1))) { const r = t.events?.[id]; if (r && !r.sub) act.push({ x: ms(t.date), y: toY(r.raw) }); }
  const xs = [...path, ...act].map((q) => q.x); if (!xs.length) return;
  initMetricChart('p5-chart', { xMin: Math.min(...xs), xMax: Math.max(...xs), datasets: [{ label: 'You', points: act, color: '--fire', kind: 'line', unit, decimals: id === 'hrp' ? 0 : id === 'mdl' ? 0 : 1 }, { label: 'On course', points: path, color: '--text-3', kind: 'goal', unit, decimals: id === 'hrp' || id === 'mdl' ? 0 : 1 }] });
}

// ── EVERYTHING ELSE, ONE ROW EACH ────────────────────────────────────────────
const nextTest = (p) => { for (let d = today(), n = 0; n < 60; d = E.addDays(d, 1), n++) { const s = E.dayStatus(p, d, today()); if (s.plan?.test && s.status !== 'done') return s.plan; } return null; };
function moreHTML(p, wi) {
  const R = E.serviceRecord(p, today()), end = E.programEndDate(p), nt = nextTest(p), w = reviewWeek(p, wi), rv = w ? E.weekReview(p, w, today(), ctx()) : null;
  const row = (ic, name, sub, call) => `<button class="ex-row" onclick="${call}"><span class="ex-thumb tr-mark" aria-hidden="true">${ic}</span><span class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${sub}</span></span>${icon('chevron-right')}</button>`;
  return `<section class="card list-card p5-moreto">
    ${row(icon('calendar'), 'All 52 weeks', end ? `${wi.done ? 'Ended' : 'Ends'} ${fmtDate(end, { month: 'long', day: 'numeric' })}` : '', 'p5Calendar()')}
    ${row(icon('target'), 'Tests', nt && !wi.done ? `${esc(nt.name)} ${dayWord(nt.date)}` : `${p.tests.length} so far`, 'p5Tests()')}
    ${rv ? row(icon('chart-column'), wi.week === w ? 'This week in numbers' : 'Last week in numbers', `${rv.completed} of ${rv.scheduled} sessions done`, `p5Review(${w})`) : ''}
    ${row(insigniaSVG(R, { size: 30 }), 'Grade and goals', `${esc(R.name)}, ${R.obj} of 20 goals met`, 'p5Grade()')}
    ${row(icon('medal'), 'Combat Field Test', E.cftUnlocked(p, today()).unlocked ? 'Seven events on one clock' : 'For later in the year', 'p5Cft()')}
    ${row(icon('settings'), 'Settings', leads() ? 'Leads Today' : 'Not on Today', 'p5Settings()')}
  </section>`;
}
const reviewWeek = (p, wi) => { if (wi.done) return 52; if (!wi.week) return null; return weekdayOf(today()) < 3 && wi.week > 1 ? wi.week - 1 : wi.week; };
const weekdayOf = (d) => (E.parseYMD(d).getDay() + 6) % 7;
const ctx = () => ({ sessions: state.sessions, cardio: everyCardio(), activity: state.activityLog, sleep: state.sleepLog, prs: state.prs });

window.p5Calendar = () => {
  const p = P(), t = today(), now = E.weekInfo(p, t) || {}, rows = []; if (!p) return;
  for (let w = 1; w <= P500.weeks; w++) {
    const mon = E.weekStartDate(p, w); if (!mon) break;
    const ph = P500.phases.find((x) => x.weeks[0] === w); if (ph) rows.push(`<h3 class="brief-h">Phase ${ph.n}, ${esc(ph.name.replace('&', 'and')).toLowerCase()}</h3>`);
    rows.push(`<div class="p5-cal-row${w === now.week ? ' is-now' : ''}"><span class="p5-cal-wk"><b>${w}</b>${fmtDate(mon, { month: 'short', day: 'numeric' })}</span>${daysFrom(p, mon).map((s) => {
      const c = s.plan?.test ? 'test' : '', k = s.status === 'done' && needed(s) ? 'done' : s.status === 'partial' ? 'part' : needed(s) ? (s.d < t ? 'missed' : 'plan') : 'rest';
      return `<button class="p5-cell is-${k}${s.d === t ? ' is-today' : ''}" onclick="closeSheet('p5-cal');p5Open('${s.d}')" aria-label="${esc(`${fmtDate(s.d, LONG)}, ${s.plan?.kind === 'plan' ? s.plan.name : ''} ${SAY[s.status] || ''}`)}">${k === 'done' ? '✓' : c ? 'T' : ''}</button>`;
    }).join('')}</div>`);
  }
  sheet({ id: 'p5-cal', title: 'All 52 weeks', width: 560, body: `<div class="p5-key" aria-hidden="true"><span><i class="p5-cell is-done">✓</i>Done</span><span><i class="p5-cell is-plan"></i>To do</span><span><i class="p5-cell is-plan">T</i>Test</span><span><i class="p5-cell is-missed"></i>Not done</span></div>${rows.join('')}`,
    foot: `<div class="today-two"><button class="btn btn-secondary btn-lg" onclick="p5ExportICS()">Add to calendar</button>${p.status === 'paused' ? '<button class="btn btn-secondary btn-lg" onclick="closeSheet(\'p5-cal\');p5Resume()">Carry on</button>' : now.done ? '' : '<button class="btn btn-secondary btn-lg" onclick="closeSheet(\'p5-cal\');p5Pause()">Pause</button>'}</div>` });
  document.querySelector('#p5-cal .p5-cal-row.is-now')?.scrollIntoView({ block: 'center' });
};
window.p5Pause = () => {
  const p = P(); if (!p || p.status === 'paused') return; const was = structuredClone(p.pauses);
  p.status = 'paused'; p.pauses.push({ from: today(), to: null }); save(); rerender();
  toast('Paused. The weeks wait for you.', { action: { label: 'Undo', fn: () => { p.status = 'active'; p.pauses = was; save(); rerender(); } } });
};
window.p5Resume = () => {
  const p = P(); if (!p) return;
  const open = p.pauses.find((x) => x.to == null);
  if (open) { const end = E.addDays(today(), -1); if (end < open.from) p.pauses = p.pauses.filter((x) => x !== open); else open.to = end; }
  p.status = 'active'; _day = null; save(); toast('Welcome back', { type: 'green' }); rerender();
};
window.p5ExportICS = () => { const p = P(); if (p) deliver(new Blob([E.toICS(p, today() > p.startDate ? today() : p.startDate)], { type: 'text/calendar' }), 'project-500.ics'); };

// ── TESTS ────────────────────────────────────────────────────────────────────
const testName = (t) => (t.kind === 'aft' ? 'Full test' : Object.keys(t.events).length === 1 ? eventDef(Object.keys(t.events)[0]).short : 'Check');
const testRow = (p, t, say) => `<button class="ex-row" onclick="p5Test(${t.id})"><span class="ex-row-main"><span class="ex-row-name">${fmtDate(t.date, { month: 'long', day: 'numeric', year: 'numeric' })}</span><span class="ex-row-sub">${esc(say)}</span></span>${icon('chevron-right')}</button>`;
window.p5Tests = () => {
  const p = P(); if (!p) return; const l = [...p.tests].sort((a, b) => (a.date < b.date ? 1 : -1)), nt = nextTest(p), { key, table } = E.activeTable(p);
  sheet({ id: 'p5-tests', title: 'Tests', width: 560, body: `${nt ? `<p class="pg-lead">Next: ${esc(nt.name)} ${dayWord(nt.date)}.</p>` : ''}<div class="p5-rows"><button class="ex-row" onclick="p5Scoring()"><span class="ex-row-main"><span class="ex-row-name">Scoring</span><span class="ex-row-sub">${table ? `Points for ${esc(catSay(p))}` : key ? `${esc(catSay(p))}, without a points table` : 'Say your category to see points'}</span></span>${icon('chevron-right')}</button></div>
    <h3 class="brief-h">Results</h3>${l.length ? `<div class="p5-rows">${l.map((t) => testRow(p, t, `${testName(t)}${Object.keys(t.events).length > 1 ? `, ${Object.keys(t.events).length} events` : `, ${Object.entries(t.events).map(([k, v]) => fmtEvent(k, v.raw)).join('')}`}`)).join('')}</div>` : '<p class="dim">Nothing yet. The first checks are in week 4.</p>'}`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="p5TestOpen()">Add a result</button>' });
};
window.p5Test = (id) => {
  const p = P(), t = p?.tests.find((x) => x.id === id); if (!t) return;
  const sc = scoreOf(t.events, p), before = [...p.tests].filter((x) => x.id !== t.id && x.date <= t.date).sort((a, b) => (a.date < b.date ? 1 : -1));
  const rows = AFT.events.filter((e) => t.events[e.id]).map((e) => {
    const r = t.events[e.id], pv = before.find((x) => x.events[e.id] && !x.events[e.id].sub)?.events[e.id], d = pv && !r.sub ? (LOWER[e.id] ? pv.raw - r.raw : r.raw - pv.raw) : 0, pts = sc.events.find((x) => x.id === e.id)?.points;
    return `<div class="ex-row"><span class="ex-row-main"><span class="ex-row-name">${esc(e.short)}</span><span class="ex-row-sub">${r.sub ? 'Another movement, so not scored' : d ? `${e.id === 'mdl' ? formatWeight(Math.abs(d)) : e.id === 'hrp' ? `${Math.abs(d)} reps` : E.fmtTime(Math.abs(d))} ${d > 0 ? 'better' : 'behind'} the time before`.replace('better the', 'better than the') : pv ? 'Same as the time before' : 'The first one'}</span></span><span class="ex-row-n"><b>${fmtEvent(e.id, r.raw)}</b>${pts != null ? `<br>${pts} points` : ''}</span></div>`;
  });
  sheet({ id: 'p5-test', title: testName(t), width: 520, body: `<p class="wk-when">${fmtDate(t.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>${sc.total != null ? `<p class="big-n">${sc.total}<small> of 500</small></p><p class="dim">${sc.pass === true ? 'A pass.' : sc.pass === false ? 'Below the standard to pass.' : ''}</p>` : ''}<div class="p5-rows">${rows.join('')}</div>${t.note ? `<p class="keep-note">${esc(t.note)}</p>` : ''}`,
    foot: `<button class="btn btn-danger btn-lg w100" onclick="p5DelTest(${t.id})">Delete</button>` });
};
let _kind = 'check', _pick = null;
window.p5TestOpen = (d = null, ids = null) => {
  const p = P(); if (!p) return; const pl = d ? E.dayPlan(p, d) : null;
  _kind = pl?.tpl === 'aft' ? 'aft' : 'check'; _pick = pl?.test || ids; for (const x of ['p5-event', 'p5-tests']) window.closeSheet(x);
  sheet({ id: 'p5-new', title: _kind === 'aft' ? 'The full test' : 'Add a result', body: testFormHTML(d || today()), foot: '<button class="btn btn-fire btn-lg w100" onclick="p5SaveTest()">Save</button>' });
};
function testFormHTML(date) {
  const first = AFT.events.filter((e) => !_pick || _pick.includes(e.id)), rest = AFT.events.filter((e) => !first.includes(e));
  const row = (e) => `<div class="p5-test-row"><label for="p5t-${e.id}">${esc(e.short)}<small>${e.id === 'mdl' ? `Three reps, ${weightUnitLabel()}` : e.id === 'hrp' ? 'Hand-release, in 2 minutes' : e.id === 'plk' ? 'How long you held it' : 'Your time'}</small></label><input id="p5t-${e.id}" class="p5-in" ${e.id === 'mdl' || e.id === 'hrp' ? `type="number" inputmode="${e.id === 'mdl' ? 'decimal' : 'numeric'}" min="0"` : 'placeholder="0:00" inputmode="numeric" data-mss'} enterkeyhint="next"></div>`;
  return `${first.map(row).join('')}${rest.length ? `<details class="p5-part"><summary><span>Other events</span><em></em>${icon('chevron-right')}</summary>${rest.map(row).join('')}</details>` : ''}
    <details class="p5-part"><summary><span>Day and notes</span><em>${date === today() ? 'Today' : fmtDate(date)}</em>${icon('chevron-right')}</summary><div class="p5-fields"><label>Day<input type="date" id="p5t-date" class="p5-in" max="${today()}" value="${date}"></label><label class="p5-wide">Notes<input id="p5t-note" class="p5-in" maxlength="300"></label></div>
    <fieldset class="p5-subs"><legend>Did you use another movement for one?</legend><p class="dim fs14">Ordinary push-ups, or a straight bar for the deadlift. It is kept, but not scored.</p><div class="snd-chips">${AFT.events.map((e) => `<button type="button" class="seg-btn" aria-pressed="false" id="p5t-${e.id}-sub" onclick="p5Sub(this)">${esc(e.short)}</button>`).join('')}</div></fieldset></details>`;
}
window.p5Sub = (b) => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.classList.toggle('active', on); cue('select'); };
window.p5SaveTest = () => {
  const p = P(); if (!p) return; const el = (id) => document.getElementById(id), date = el('p5t-date')?.value, events = {};
  if (!E.isYMD(date) || date > today()) return bad('p5t-date', 'Pick a day that has been.');
  for (const ev of AFT.events) {
    const raw = parseEvent(ev.id, el(`p5t-${ev.id}`)?.value); if (raw == null) continue;
    const [lo, hi] = E.EVENT_MAX[ev.id]; if (!(raw >= lo && raw <= hi)) return bad(`p5t-${ev.id}`, `Check the ${ev.short.toLowerCase()}.`);
    events[ev.id] = { raw, sub: el(`p5t-${ev.id}-sub`)?.getAttribute('aria-pressed') === 'true' };
  }
  const n = Object.keys(events).length; if (!n) return bad(`p5t-${(_pick || ['mdl'])[0]}`, 'Write down at least one.');
  const t = { id: Date.now(), date, kind: _kind === 'aft' && n === 5 ? 'aft' : 'check', events, note: (el('p5t-note')?.value || '').replace(/[<>"]/g, '').slice(0, 300) };
  p.tests.push(t); save(); cue(t.kind === 'aft' ? 'achievement' : 'setDone'); window.closeSheet('p5-new'); rerender(); window.p5Test(t.id);
};
window.p5DelTest = (id) => {
  const p = P(), t = p?.tests.find((x) => x.id === id); if (!t) return; const log = p.log;
  p.tests = p.tests.filter((x) => x !== t); if (!p.tests.some((x) => x.date === t.date)) p.log = log.filter((e) => !(e.block === 'test' && e.date === t.date));
  save(); for (const x of ['p5-test', 'p5-event', 'p5-tests']) window.closeSheet(x); rerender();
  toast('Result deleted', { action: { label: 'Undo', fn: () => { p.tests.push(t); p.log = log; save(); rerender(); } } });
};

const catSay = (p) => `${AFT.standards[p.standard.std].label.toLowerCase()} standard, ${p.standard.std === 'combat' ? '' : `${p.standard.sex}, `}${p.standard.band}`;
window.p5Scoring = () => {
  const p = P(); if (!p) return; const { key, table } = E.activeTable(p), s = p.standard, sel = (id, l, opts, now, off) => `<label>${l}<select id="${id}" class="p5-in" onchange="p5SetStd()" ${off ? 'disabled' : ''}>${opts.map(([v, x]) => `<option value="${v}" ${now === v ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`;
  sheet({ id: 'p5-score', title: 'Scoring', width: 560, body: `<div class="p5-fields">${sel('p5s-std', 'Standard', Object.entries(AFT.standards).map(([k, x]) => [k, x.label]), s.std)}${sel('p5s-sex', 'Sex', [['', 'Not set'], ['male', 'Male'], ['female', 'Female']], s.sex || '', s.std === 'combat')}${sel('p5s-band', 'Age', [['', 'Not set'], ...AFT.ageBands.map((b) => [b, b])], s.band || '')}</div>
    <p class="pg-lead">${!key ? 'Points depend on age, and on sex in the general standard.' : table ? `There is a points table for this category, ${Object.keys(table).length} of 5 events.` : 'There is no points table for this category in the app, so results are set against your own goals.'}</p>
    <p class="dim fs14">To pass: 60 points in every event, and 350 in all for the combat standard. <a href="${AFT.sources[0].url}" target="_blank" rel="noopener noreferrer">The Army’s rules</a></p>
    <details class="p5-part"><summary><span>Add a points table</span><em></em>${icon('chevron-right')}</summary><p class="dim fs14">Points come from the Army’s own tables, not from a formula, and the app does not have them. Paste the rows for your category from the <a href="${AFT.sources[1].url}" target="_blank" rel="noopener noreferrer">official scales</a>, one line for each score: points, deadlift in pounds, push-ups, sprint-drag-carry, plank, 2-mile. Leave out what has no entry.</p>
    <textarea id="p5-tbl" class="p5-in p5-tbl" rows="5" aria-label="The rows of the table"></textarea><div class="p5-btns"><button class="btn btn-secondary" onclick="p5ImportTable()">Check and save</button>${key && p.tables?.[key] ? '<button class="sec-link is-danger" onclick="p5DropTable()">Remove the table</button>' : ''}</div></details>` });
};
window.p5SetStd = () => {
  const p = P(), v = (id) => document.getElementById(id)?.value;
  if (AFT.standards[v('p5s-std')]) p.standard.std = v('p5s-std');
  p.standard.sex = ['male', 'female'].includes(v('p5s-sex')) ? v('p5s-sex') : null; p.standard.band = AFT.ageBands.includes(v('p5s-band')) ? v('p5s-band') : null;
  save(); rerender(); window.p5Scoring();
};
window.p5ImportTable = () => {
  const p = P(); if (!p) return;
  const txt = document.getElementById('p5-tbl')?.value || '';
  const cols = ['mdl', 'hrp', 'sdc', 'plk', 'tmr'];
  const rows = Object.fromEntries(cols.map((c) => [c, []]));
  let lines = 0;
  for (const line of txt.split(/\n+/)) {
    const cells = line.split(/[,\t;]/).map((x) => x.trim());
    if (!cells[0] || !/^\d{1,3}$/.test(cells[0])) continue;
    lines++;
    const pts = Number(cells[0]);
    cols.forEach((c, i) => {
      const v = cells[i + 1];
      if (!v) return;
      const raw = c === 'mdl' || c === 'hrp' ? Number(v) : E.parseTime(v);
      if (raw != null && Number.isFinite(raw)) rows[c].push([pts, raw]);
    });
  }
  if (!lines) return bad('p5-tbl', 'No rows found. Each line starts with the points.');
  const { key } = activeTable(p);
  if (!key) return bad('p5-tbl', 'Choose your category first.');
  const clean = {}, rejected = [];
  for (const c of cols) { if (!rows[c].length) continue; const v = validateRows(c, rows[c]); if (v) clean[c] = v; else rejected.push(eventDef(c).short); }
  if (rejected.length) return bad('p5-tbl', `These do not add up: ${rejected.join(', ')}. Results have to get better as the points go up.`);
  if (!Object.keys(clean).length) return bad('p5-tbl', 'No usable rows.');
  p.tables[key] = { ...(p.tables[key] || {}), ...clean };
  save(); toast(`Points for ${Object.keys(clean).length} event${Object.keys(clean).length === 1 ? '' : 's'}`, { type: 'green' }); rerender(); window.p5Scoring();
};
window.p5DropTable = async () => { const p = P(); const { key } = activeTable(p); if (!key) return; if (!await sure(`Remove this points table?`, 'Remove')) return; delete p.tables[key]; save(); rerender(); window.p5Scoring(); };

// ── COMBAT FIELD TEST (optional) ─────────────────────────────────────────────
window.p5Cft = () => {
  const p = P(); if (!p) return; const u = E.cftUnlocked(p, today()), l = [...p.cft].sort((a, b) => (a.date < b.date ? 1 : -1)), best = Math.min(...l.map((c) => c.totalSec));
  sheet({ id: 'p5-cft', title: 'Combat Field Test', width: 520, body: `<p class="pg-lead">Seven events on one clock, in under ${Math.round(CFT.limitSec / 60)} minutes${p.prefs.cftGoal ? `. Your goal is ${E.fmtTime(p.prefs.cftGoal)}` : ''}.</p><ol class="p5-tests">${CFT.events.map((e) => `<li><span>${esc(e.name.replace(' — ', ', '))}</span></li>`).join('')}</ol>
    <p class="dim fs14">As announced in April 2026. <a href="${CFT.source.url}" target="_blank" rel="noopener noreferrer">Check for changes</a> before you train for it.</p>
    ${u.unlocked ? `<div class="p5-fields"><label>Your time<input id="p5c-total" class="p5-in" placeholder="0:00" inputmode="numeric" data-mss></label><label>Day<input type="date" id="p5c-date" class="p5-in" max="${today()}" value="${today()}"></label></div>${l.length ? `<h3 class="brief-h">Results</h3><div class="p5-rows">${l.map((c) => `<div class="ex-row"><span class="ex-row-main"><span class="ex-row-name">${fmtDate(c.date, { month: 'long', day: 'numeric', year: 'numeric' })}</span>${c.totalSec === best && l.length > 1 ? '<span class="ex-row-sub">Your best</span>' : ''}</span><span class="ex-row-n"><b>${E.fmtTime(c.totalSec)}</b></span></div>`).join('')}</div>` : ''}` : `<p class="keep-note">It is hard, so get these first: ${u.need.map((x) => esc(x.replace('Phase 1 complete', 'the first phase'))).join(', ')}.</p>`}`,
    foot: u.unlocked ? '<button class="btn btn-fire btn-lg w100" onclick="p5SaveCft()">Save</button>' : '' });
};
window.p5SaveCft = () => {
  const p = P(); if (!p || !E.cftUnlocked(p, today()).unlocked) return;
  const date = document.getElementById('p5c-date')?.value, total = E.parseTime(document.getElementById('p5c-total')?.value);
  if (!E.isYMD(date)) return bad('p5c-date', 'Pick a day.');
  if (!(total >= 60) || total > 7200) return bad('p5c-total', 'Write the time as minutes and seconds.');
  p.cft.push({ id: Date.now(), date, totalSec: total, splits: {}, note: '' }); save(); const goal = p.prefs.cftGoal || 0; cue(total <= goal ? 'achievement' : 'setDone'); window.p5Cft();
  toast(total <= goal ? 'Your goal is met' : total <= CFT.limitSec ? 'Inside the limit' : 'Saved', { type: 'green' });
};

// ── A WEEK IN NUMBERS ────────────────────────────────────────────────────────
window.p5Review = (w) => {
  const p = P(), t = today(), wi = E.weekInfo(p, t) || {}; if (!p) return; const top = wi.done ? 52 : wi.week || 1, n = Math.max(1, Math.min(top, w)), rv = E.weekReview(p, n, t, ctx()); if (!rv) return;
  const u = distUnitLabel(), facts = [['Sessions', `${rv.completed} of ${rv.scheduled} done${rv.partial ? `, ${rv.partial} half done` : ''}`], ['Time', rv.minutes ? `${Math.round(rv.minutes)} minutes` : ''], ['Lifted', rv.volume ? formatWeight(rv.volume) : ''], ['Running', rv.runMiles ? `${toDisplayDist(rv.runMiles)} ${u}${rv.runPace ? `, ${pace(rv.runPace)}` : ''}` : ''], ['Swimming', rv.swimMin ? `${Math.round(rv.swimMin)} minutes` : ''], ['Records', rv.prs.length ? String(rv.prs.length) : ''], ['Sleep', rv.avgSleep != null ? `${rv.avgSleep.toFixed(1)} hours a night` : ''],
    ...rv.tests.flatMap((x) => Object.entries(x.events).map(([k, v]) => [eventDef(k).short, fmtEvent(k, v.raw)]))].filter(([, v]) => v);
  const rec = (x) => `<li class="is-${x.level}">${x.lift ? `Deadlift ${x.lift.change ? stepSay(x.lift.change) : 'stays'}: ${formatWeight(real(x.lift.to))} on the next heavy day.` : esc(x.text)}${x.move ? ` <button class="sec-link" onclick="closeSheet('p5-week');p5Move('${x.move.from}','${x.move.to}')">Move it</button>` : ''}</li>`;
  const step = (k, icn, say) => `<button class="p5-step" aria-label="${say}" onclick="p5Review(${n + k})" ${n + k < 1 || n + k > top ? 'disabled' : ''}>${icon(icn)}</button>`;
  sheet({ id: 'p5-week', title: `Week ${n}`, width: 520, body: `<div class="p5-weeknav">${step(-1, 'chevron-left', 'The week before')}<span>${fmtDate(rv.mon, { month: 'long', day: 'numeric' })} to ${fmtDate(rv.sun, { month: 'long', day: 'numeric' })}${rv.sun >= t ? ', so far' : ''}</span>${step(1, 'chevron-right', 'The week after')}</div>${factsHTML(facts)}${rv.recs.length ? `<h3 class="brief-h">What it means</h3><ul class="p5-recs">${rv.recs.map(rec).join('')}</ul>` : ''}` });
};

// ── GRADE AND GOALS ──────────────────────────────────────────────────────────
window.p5Grade = () => {
  const p = P(); if (!p) return; const R = E.serviceRecord(p, today()), now = E.weekInfo(p, today()) || {}, l = now.week ? daysFrom(p, E.weekStartDate(p, now.week)).filter(needed) : [], done = l.filter((s) => s.status === 'done').length, need = l.length ? Math.min(l.length, Math.max(4, l.length - 1)) : 0;
  sheet({ id: 'p5-grade', title: 'Grade and goals', width: 560, body: `<div class="p5-rank"><span aria-hidden="true">${insigniaSVG(R, { size: 72 })}</span><div><b>${esc(R.name)}</b><span class="p5-bar" aria-hidden="true"><i style="width:${(R.pct * 100).toFixed(0)}%"></i></span><small>${R.next ? `${R.next.min - R.points} point${R.next.min - R.points === 1 ? '' : 's'} to ${esc(R.next.name)}` : 'The highest there is'}</small></div></div>
    ${factsHTML([['Points', `${R.points}. A goal is 4, a week 2, a full test 3 and a check 1`], ['This week', need ? (done >= need ? 'Done, it counts' : `${done} of the ${need} sessions that make it count`) : ''], ['Weeks', `${R.missions} so far${R.streak > 1 ? `, the last ${R.streak} in a row` : ''}`]].filter(([, v]) => v))}
    ${E.objectives(p).map((ph) => `<h3 class="brief-h">Phase ${ph.phase}, ${ph.items.filter((i) => i.met).length} of 5</h3><ul class="p5-goals">${ph.items.map((i) => `<li class="${i.met ? 'is-met' : ''}"><span>${esc(eventDef(i.id).short)}</span><b>${i.target == null ? 'No goal set' : goalSay(i.id, i.target)}</b><i>${i.met ? '<span class="sr-only">Met</span>✓' : ''}</i></li>`).join('')}</ul>`).join('')}
    <details class="p5-part"><summary><span>Every grade</span><em></em>${icon('chevron-right')}</summary><ul class="p5-ranks">${E.GRADES.map((g, i) => `<li class="${i <= R.index ? 'is-met' : ''}"><span aria-hidden="true">${insigniaSVG({ ...g, index: i }, { size: 34 })}</span><b>${esc(g.name)}</b><small>${g.min} points</small></li>`).join('')}</ul></details>` });
};

// ── THE END ──────────────────────────────────────────────────────────────────
function overHTML(p) {
  const an = E.anchorsFor(p), best = E.bestResults(p), R = E.serviceRecord(p, today());
  return `<section class="card"><h2>You have done it</h2><p class="pg-lead">52 weeks and ${new Set(p.log.map((e) => e.date)).size} training days. You finish as ${esc(R.name)}.</p>${factsHTML(AFT.events.filter((e) => best[e.id]).map((e) => [e.short, an[e.id] && an[e.id] !== best[e.id].raw ? `${fmtEvent(e.id, an[e.id])}, then ${fmtEvent(e.id, best[e.id].raw)}` : fmtEvent(e.id, best[e.id].raw)]))}
  <h3 class="brief-h">What is next</h3><div class="today-two"><button class="btn btn-secondary btn-lg" onclick="navigate('coach')">Pick a goal</button><button class="btn btn-secondary btn-lg" onclick="navigate('programs')">See programs</button></div></section>`;
}

// ── TODAY AND THE REST OF THE APP ────────────────────────────────────────────
// It leads Today unless another plan was put first after it, or it was asked not to.
export const leads = () => { const p = P(); return !!p && p.status === 'active' && p.main !== false && !state.goalProgram?.main; };
export function p5Today() {
  const p = P(), t = today(); if (!leads()) return null;
  const s = E.dayStatus(p, t, t), pl = s.plan; if (!pl || !['plan', 'moved'].includes(pl.kind)) return null;
  const need = needed(s), parts = pl.kind === 'plan' ? E.dayParts(p, t, t) : [], done = need && s.status === 'done', up = parts.find((x) => x.need && !x.done), fit = !done && parts.some((x) => x.id === 'lift' && !x.done) ? sessionOf(p, pl) : null;
  const r = up?.id === 'run' ? runWords(runOf(p, pl)) : null, sets = fit ? fit.list.reduce((a, e) => a + setsOf(e), 0) : 0, facts = done ? '✓ Done today' : !need ? 'Nothing planned today' : [r?.head, fit?.list.length ? `${fit.list.length} exercises, ${sets} sets, ${estMinutes(fit.list)} min` : '', up?.id === 'activity' ? 'Easy movement' : up?.id === 'test' ? 'Results to write down' : ''].filter(Boolean).join('. ');
  const start = !up ? '' : { run: `p5Run('${t}')`, lift: `p5StartLift('${t}')`, activity: pl.tpl === 'soccer' ? `logActivity('Soccer')` : "navigate('run')", test: `p5TestOpen('${t}')` }[up.id];
  const ids = new Set(p.log.filter((e) => e.date === t).map((e) => `${e.src || 's'}${e.ref}`));
  return { need, done, open: need && !done, name: pl.kind === 'moved' ? 'Rest day' : pl.name, week: E.weekInfo(p, t).week, facts, start, label: up?.id === 'run' ? 'Start the run' : up?.id === 'test' ? 'Write down the results' : up?.id === 'activity' ? (pl.tpl === 'soccer' ? 'Log it' : 'Start activity') : 'Start workout', list: fit?.list || [], counted: (k, id) => ids.has(k + id) };
}
// The days of a week, for the week on Today and for Schedule.
export function p5Week(mon) {
  const p = P(), t = today(), wi = E.weekInfo(p, E.addDays(mon, 6)) || {};
  return { week: wi.week || null, days: daysFrom(p, mon).map((s) => ({ key: s.d, name: s.plan?.kind === 'plan' ? s.plan.name : s.plan?.kind === 'paused' ? 'Away' : 'Rest day', need: needed(s), done: s.status === 'done' && needed(s), open: needed(s) && s.d >= t && s.status !== 'done', late: s.status === 'missed', half: s.status === 'partial' })) };
}
// Running, but another plan leads: a row beside the plan.
export function p5RowHTML() {
  const p = P(), t = today(); if (!p || !['active', 'paused'].includes(p.status) || p5Today()) return '';
  const s = E.dayStatus(p, t, t), k = p.status === 'paused' ? 'paused' : s.plan?.kind, sub = k === 'paused' ? 'Paused' : k === 'pre' ? `Starts ${dayWord(p.startDate)}` : k === 'plan' && needed(s) ? `${s.plan.name}${s.status === 'done' ? ', done' : ''}` : ''; if (!sub) return '';
  return `<button class="ex-row" onclick="navigate('project500')"><span class="ex-thumb tr-mark" aria-hidden="true">${icon('medal')}</span><span class="ex-row-main"><span class="ex-row-name">Project 500</span><span class="ex-row-sub">${esc(sub)}</span></span>${icon('chevron-right')}</button>`;
}
window.p5Main = (on) => { const p = P(); if (!p) return; p.main = !!on; if (on && state.goalProgram?.main) state.goalProgram.main = false; save(); cue('select'); };

// ── SETTINGS ─────────────────────────────────────────────────────────────────
window.p5Settings = (part = '') => {
  const p = P(); if (!p) return;
  sheet({ id: 'p5-set', title: 'Project 500 settings', width: 600, body: `<div class="snd-row"><div><div class="snd-name">Leads Today</div><div class="snd-note">Its sessions are what Today, Train and Schedule show.</div></div><button class="switch" role="switch" aria-checked="${leads()}" aria-label="Leads Today" onclick="p5Main(this.getAttribute('aria-checked') !== 'true');this.setAttribute('aria-checked', this.getAttribute('aria-checked') !== 'true')"><i></i></button></div>${setupHTML(false)}`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="p5SaveSetup(0)">Save</button>', onClose: () => rerender() });
  const el = part && document.getElementById(part); if (el) { el.open = true; el.scrollIntoView({ block: 'start' }); }
};

window.p5TargetsFromTable = () => {
  const { table } = activeTable(); if (!table) return;
  const fill = (id, v, fmt) => { const el = document.getElementById(id); if (el && !el.value && v != null) el.value = fmt(v); };
  fill('p5u-t-mdl', E.table100(table, 'mdl'), (x) => toDisplayWeight(x));
  fill('p5u-t-hrp', E.table100(table, 'hrp'), (x) => x);
  for (const id of ['sdc', 'plk', 'tmr']) fill(`p5u-t-${id}`, E.table100(table, id), E.fmtTime);
  toast('Filled in. Save to keep them', { type: 'green' });
};

// ── SETUP / BASELINE ─────────────────────────────────────────────────────────
function setupHTML(first) {
  const p = P() || E.newProgram();
  const b = p.baseline || {};
  const prof = state.profile || {};
  const lastW = (state.bodyLog || []).find((e) => Number(e.weight) > 0);
  const band = p.standard.band || bandForAge(prof.age);
  const sex = p.standard.sex || (['male', 'female'].includes(prof.sex) ? prof.sex : null);
  const tg = p.targets || {};
  const { table } = activeTable(p);
  const eq = p.prefs.equip || {};
  const chk = (k, l) => `<button type="button" class="seg-btn${eq[k] !== false ? ' active' : ''}" aria-pressed="${eq[k] !== false}" id="p5e-${k}" onclick="p5Kit(this)">${l}</button>`;
  const numIn = (id, v, attrs = '') => `<input id="${id}" class="p5-in" type="number" inputmode="decimal" ${attrs} value="${v ?? ''}">`;
  const time = (id, v, ph = 'm:ss') => `<input id="${id}" class="p5-in" placeholder="${ph}" inputmode="numeric" data-mss value="${v ? E.fmtTime(v) : ''}">`;
  const cm = b.height ?? (prof.height >= 100 && prof.height <= 250 ? Math.round(prof.height) : '');
  const has = (n) => (n ? `${n} filled in` : 'Optional');
  const part = (id, title, n, note, inner) => `<details class="p5-part" id="${id}"><summary><span>${title}</span><em>${has(n)}</em>${icon('chevron-right')}</summary>${note ? `<p class="dim fs14">${note}</p>` : ''}${inner}</details>`;
  return `
<div class="${first ? 'card ' : ''}p5-setup">
  ${first ? '<h2>Set it up</h2>' : ''}
  <div class="p5-fields">
    <label>Starts on<input type="date" id="p5u-start" class="p5-in" value="${p.startDate}"></label>
    <label>Usual time<input type="time" id="p5u-time" class="p5-in" value="${esc(p.prefs.time)}"></label>
    <label>Saturdays<select id="p5u-sat" class="p5-in"><option value="military" ${p.prefs.sat !== 'soccer' ? 'selected' : ''}>Military conditioning</option><option value="soccer" ${p.prefs.sat === 'soccer' ? 'selected' : ''}>Soccer</option></select></label>
  </div>
  <div class="p5-equip"><span>What you can use</span><div class="snd-chips" role="group" aria-label="What you can use">${chk('trapbar', 'Trap bar')}${chk('sled', 'Sled')}${chk('pool', 'Pool')}${chk('dumbbells', 'Dumbbells')}</div></div>
  ${part('p5p-now', 'Where you are now', [b.dl3, b.hrp, b.plk, b.tmr, b.sdc].filter(Boolean).length, 'Leave out what you have not measured. The program starts gently and the first tests fill it in. For the deadlift, give a weight you can lift <b>safely for 3 good reps</b>, not a true max.', `<div class="p5-fields">
    <label>Trap-bar deadlift, 3 safe reps (${weightUnitLabel()})${numIn('p5u-dl3', b.dl3 ? toDisplayWeight(b.dl3) : '', `min="0" step="${weightInputStep()}"`)}</label>
    <label>Hand-release push-ups in 2 minutes${numIn('p5u-hrp', b.hrp, 'min="0" max="300" inputmode="numeric"')}</label>
    <label>Longest plank (m:ss)${time('p5u-plk', b.plk, '2:00')}</label>
    <label>2-mile run (m:ss)${time('p5u-tmr', b.tmr, '18:30')}</label>
    <label>Sprint-drag-carry (m:ss)${time('p5u-sdc', b.sdc, '2:20')}</label>
    <label>Running at the moment<select id="p5u-run" class="p5-in"><option value="">Not set</option>${RUN_LEVELS.map((r) => `<option value="${r.id}" ${b.runLevel === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select></label>
    <label class="p5-wide">Injuries or limits<input id="p5u-inj" class="p5-in" maxlength="500" value="${esc(b.injuries || '')}"></label>
  </div>`)}
  ${part('p5p-goal', 'Where you want to be', Object.values(tg).filter(Boolean).length, 'The finish line for the year. Each phase closes a quarter of the gap from where you started. A blank one uses the 100-point value of a scoring table, if you have added one.', `<div class="p5-fields">
    <label>Deadlift, 3 reps (${weightUnitLabel()})${numIn('p5u-t-mdl', tg.mdl ? toDisplayWeight(tg.mdl) : '', `min="0" step="${weightInputStep()}"`)}</label>
    <label>Hand-release push-ups${numIn('p5u-t-hrp', tg.hrp, 'min="1" max="300" inputmode="numeric"')}</label>
    <label>Sprint-drag-carry (m:ss)${time('p5u-t-sdc', tg.sdc)}</label>
    <label>Plank (m:ss)${time('p5u-t-plk', tg.plk)}</label>
    <label>2-mile run (m:ss)${time('p5u-t-tmr', tg.tmr)}</label>
    <label>Combat Field Test (m:ss)${time('p5u-cft', p.prefs.cftGoal)}</label>
  </div>${table ? `<button class="btn btn-secondary" onclick="p5TargetsFromTable()">Fill the blanks with the table’s 100-point values</button>` : ''}`)}
  ${part('p5p-body', 'Body and scoring', [b.weight, b.waist, b.rhr, b.maxHr, p.standard.sex, p.standard.band].filter(Boolean).length, 'Sex and age pick the row of the general scoring table. The combat standard uses neither.', `<div class="p5-fields">
    <label>Scoring standard<select id="p5u-std" class="p5-in">${Object.entries(AFT.standards).map(([k, s]) => `<option value="${k}" ${p.standard.std === k ? 'selected' : ''}>${s.label}</option>`).join('')}</select></label>
    <label>Sex<select id="p5u-sex" class="p5-in"><option value="">Not set</option><option value="male" ${sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${sex === 'female' ? 'selected' : ''}>Female</option></select></label>
    <label>Age group<select id="p5u-band" class="p5-in"><option value="">Not set</option>${AFT.ageBands.map((x) => `<option ${band === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label>Bodyweight (${weightUnitLabel()})${numIn('p5u-weight', b.weight ? toDisplayWeight(b.weight) : lastW ? toDisplayWeight(lastW.weight) : '', 'min="1" step="0.1"')}</label>
    <label>Height (${kg() ? 'cm' : 'in'})${numIn('p5u-height', cm && !kg() ? Math.round(cm / 2.54) : cm)}</label>
    <label>Waist (in)${numIn('p5u-waist', b.waist, 'min="15" max="100" step="0.1"')}</label>
    <label>Resting heart rate${numIn('p5u-rhr', b.rhr, 'min="25" max="150"')}</label>
    <label>Highest heart rate, if you know it${numIn('p5u-mhr', b.maxHr, 'min="100" max="230"')}</label>
  </div>`)}
  ${first ? '<div class="p5-btns"><button class="btn btn-fire btn-lg w100" onclick="p5SaveSetup(1)">Start Project 500</button></div>' : ''}
  ${!first ? `<div class="p5-more"><button class="sec-link" onclick="p5SetDlWork()">Set the deadlift weight</button><button class="sec-link is-danger" onclick="p5Reset()">Remove Project 500</button></div>` : ''}
</div>`;
}
const kg = () => weightUnitLabel() === 'kg';
window.p5Kit = (b) => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.classList.toggle('active', on); cue('select'); };

window.p5SaveSetup = (first) => {
  const p = state.p500 || E.newProgram();
  const v = (id) => document.getElementById(id)?.value?.trim() ?? '';
  const start = v('p5u-start');
  if (!E.isYMD(start)) return bad('p5u-start', 'Pick a start date.');
  const b0 = p.baseline;
  const num = (id, lo, hi) => { const s = v(id); if (s === '') return null; const n = Number(s); return n >= lo && n <= hi ? n : NaN; };
  const time = (id, lo, hi) => { const s = v(id); if (s === '') return null; const n = E.parseTime(s); return n != null && n >= lo && n <= hi ? n : NaN; };
  const f = {
    weight: num('p5u-weight', 1, 2000), height: kg() ? num('p5u-height', 100, 250) : (() => { const n = num('p5u-height', 39, 99); return n ? (b0?.height && Math.round(b0.height / 2.54) === n ? b0.height : Math.round(n * 2.54)) : n; })(), waist: num('p5u-waist', 15, 100), rhr: num('p5u-rhr', 25, 150),
    maxHr: num('p5u-mhr', 100, 230), dl3: num('p5u-dl3', 1, 3000), hrp: num('p5u-hrp', 0, 300),
    plk: time('p5u-plk', 1, 3600), tmr: time('p5u-tmr', 300, 7200), sdc: time('p5u-sdc', 20, 1800),
    tmdl: num('p5u-t-mdl', 1, 3000), thrp: num('p5u-t-hrp', 1, 300), tsdc: time('p5u-t-sdc', 20, 1800), tplk: time('p5u-t-plk', 1, 3600),
    ttmr: time('p5u-t-tmr', 300, 7200), cft: time('p5u-cft', 300, 3600),
  };
  const ids = { tmdl: 'p5u-t-mdl', thrp: 'p5u-t-hrp', tsdc: 'p5u-t-sdc', tplk: 'p5u-t-plk', ttmr: 'p5u-t-tmr', cft: 'p5u-cft', weight: 'p5u-weight', height: 'p5u-height', waist: 'p5u-waist', rhr: 'p5u-rhr', maxHr: 'p5u-mhr', dl3: 'p5u-dl3', hrp: 'p5u-hrp', plk: 'p5u-plk', tmr: 'p5u-tmr', sdc: 'p5u-sdc' };
  for (const [k, x] of Object.entries(f)) if (Number.isNaN(x)) return bad(ids[k], 'That does not look right. Check it, or leave it empty.');
  const weightLb = f.weight != null ? Math.round(toStoredWeight(f.weight) * 10) / 10 : null;
  const dl3Lb = f.dl3 != null ? Math.round(toStoredWeight(f.dl3) * 10) / 10 : null;
  p.startDate = start;
  p.prefs.time = /^([01]\d|2[0-3]):[0-5]\d$/.test(v('p5u-time')) ? v('p5u-time') : p.prefs.time;
  p.prefs.sat = v('p5u-sat') === 'soccer' ? 'soccer' : 'military';
  p.prefs.equip = Object.fromEntries(['trapbar', 'sled', 'pool', 'dumbbells'].map((k) => [k, document.getElementById(`p5e-${k}`)?.getAttribute('aria-pressed') === 'true']));
  if (AFT.standards[v('p5u-std')]) p.standard.std = v('p5u-std');
  p.standard.sex = ['male', 'female'].includes(v('p5u-sex')) ? v('p5u-sex') : null;
  p.standard.band = AFT.ageBands.includes(v('p5u-band')) ? v('p5u-band') : null;
  p.targets = Object.fromEntries([['mdl', f.tmdl != null ? Math.round(toStoredWeight(f.tmdl)) : null], ['hrp', f.thrp], ['sdc', f.tsdc], ['plk', f.tplk], ['tmr', f.ttmr]].filter(([, x]) => x != null));
  p.prefs.cftGoal = f.cft;
  const prevB = p.baseline || {};
  const b = { date: prevB.date || today() };
  if (weightLb) b.weight = weightLb;
  for (const k of ['height', 'waist', 'rhr', 'maxHr', 'hrp', 'plk', 'tmr', 'sdc']) if (f[k] != null) b[k] = f[k];
  if (dl3Lb) b.dl3 = dl3Lb;
  if (RUN_LEVELS.some((r) => r.id === v('p5u-run'))) b.runLevel = v('p5u-run');
  if (v('p5u-inj')) b.injuries = v('p5u-inj').replace(/[<>"]/g, '').slice(0, 500);
  p.baseline = b;
  // The deadlift starts from the safe 3-rep weight unless one is already set.
  p.lifts.trap_dl = p.lifts.trap_dl || { work: null, hist: [] };
  if (!p.lifts.trap_dl.work && b.dl3) {
    p.lifts.trap_dl.work = E.deadliftStart(b);
    p.lifts.trap_dl.hist.push({ date: today(), from: null, to: p.lifts.trap_dl.work, change: 0, reason: 'A little under what you can lift three times, to start with.' });
  }
  // Body data goes where the rest of the app reads it — once, and only what
  // was actually entered (and changed).
  const waistChanged = f.waist != null && f.waist !== prevB.waist;
  const weightChanged = weightLb != null && weightLb !== prevB.weight && !(state.bodyLog || []).some((e) => e.date?.slice(0, 10) === today() && Number(e.weight) === weightLb);
  if (weightChanged || waistChanged) addBodyCheckIn({ date: new Date().toISOString(), ...(weightChanged ? { weight: weightLb } : {}), ...(waistChanged ? { measurements: { waist: f.waist } } : {}), notes: 'Project 500 baseline', source: 'manual' });
  if (f.rhr != null && f.rhr !== prevB.rhr) {
    let id = Object.entries(state.metricDefs || {}).find(([, d]) => d.name.toLowerCase() === 'resting heart rate')?.[0];
    if (!id) id = addMetricDef({ name: 'Resting heart rate', unit: 'bpm', dir: 'down', decimals: 0 });
    if (id) addMetricEntry(id, f.rhr, new Date().toISOString());
  }
  if (b.height && state.profile && !(state.profile.height > 0)) state.profile.height = b.height;
  if (first) { p.status = 'active'; p.main = true; if (state.goalProgram?.main) state.goalProgram.main = false; }
  state.p500 = p;
  save(); cue(first ? 'start' : 'select');
  if (first) _day = null; else window.closeSheet('p5-set');
  toast(first ? `Ready. It starts ${dayWord(start)}.` : 'Saved', { type: 'green' });
  rerender();
};
window.p5SetDlWork = () => {
  const cur = P()?.lifts?.trap_dl?.work;
  sheet({ id: 'p5-dl', title: 'Deadlift on heavy days', body: `<p class="dim fs14" style="margin-bottom:12px">The program goes up or down from here.</p><label class="set-f" for="p5-dl-w"><span>Weight (${weightUnitLabel()})</span><input id="p5-dl-w" class="form-input" type="number" inputmode="decimal" step="any" value="${cur ? toDisplayWeight(cur) : ''}"></label>`, foot: '<button class="btn btn-fire btn-lg w100" onclick="p5DlSave()">Save</button>' });
};
window.p5DlSave = () => {
  const p = P(), n = Number(document.getElementById('p5-dl-w')?.value); if (!p) return;
  if (!(n > 0) || n > 1500) return bad('p5-dl-w', 'Enter a weight.');
  const cur = p.lifts?.trap_dl?.work, lb = Math.round(toStoredWeight(n) / 5) * 5;
  p.lifts.trap_dl = p.lifts.trap_dl || { hist: [] };
  p.lifts.trap_dl.hist = p.lifts.trap_dl.hist || [];
  p.lifts.trap_dl.hist.push({ date: today(), from: cur || null, to: lb, change: cur ? lb - cur : 0, reason: 'Set by hand.' });
  p.lifts.trap_dl.work = lb; p.lifts.trap_dl.manual = true;
  save(); window.closeSheet('p5-dl'); toast(`Working weight ${formatWeight(lb)}`, { type: 'green' }); rerender();
};
window.p5Reset = async () => {
  if (!await sure('Remove Project 500? Its weeks and test results go. Your workouts and runs stay.', 'Remove')) return;
  const was = state.p500; state.p500 = null; _day = null; save(); window.closeSheet('p5-set'); rerender();
  toast('Project 500 removed', { action: { label: 'Undo', fn: () => { state.p500 = was; save(); rerender(); } } });
};
