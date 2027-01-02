// ═══════════════════════════════════════════
//   FITNESS FORGE — Coach
//   Pick a muscle, a look or something you want to be able to do. The app
//   writes a plan for the days, minutes and kit you have, says why each
//   exercise is in it, and changes it by what you do. The rules are
//   engine/coach.js, the goals data/coach-goals.js; the plan is an ordinary
//   one of your own (state.myPlans), so it runs, edits and shares like any.
// ═══════════════════════════════════════════

import { here } from '../engine/zones.js';
import { state, babyNow, dawnHolds, dawnQuiet, everyCardio, save, savePlan, deletePlan, getOwnedItems, setGoals, setEasyWeek, easeLift, formatWeight, distUnitLabel } from '../store.js';
import { EXERCISES, LOCATION_PRESETS, EQUIP_ITEMS, goalsOf, regionOf } from '../data/exercises.js';
import { COACH_GOALS, goalFits, SIT_LEGS, SOURCES, RUN_STEPS, PARQ, coachGoal } from '../data/coach-goals.js';
import { isLong, raceWeek, raceReach, daysTo, buildPlan, whyOf, stageOf, nextMark, markers, loggedTest, loggedSets, planSets, weekReview, applyReview, runStart, runText, runGoal, runsSince, stepsOf, weekStart, weekTicks, fastText, metresOf, secsOf, farthest, weeksDue, isReview, stalled, swapFor, runsInARow, stepBack, RUN_BREAK, DAY_CHOICES } from '../engine/coach.js';
import { weekSets } from '../engine/muscle-progress.js';
import { estMinutes, cleanMinutes } from '../engine/session-fit.js';
import { isResting, keyOf, mondayOf } from '../engine/week-plan.js';
import { recordsIn } from '../engine/lifts.js';
import { whyNoDeficit } from '../engine/bmr.js';
import { seatedWhy, sitKit, kitSays } from '../engine/seated.js';
import { getProgram, setOwnPlans } from '../data/programs.js';
import { keepHeld } from './programs.js';
import { programProgress, sessionKey } from './program-tools.js';
import { muscleFigure } from './analytics.js';
import { exRowsHTML } from './session-view.js';
import { exThumbHTML } from './modal.js';
import { presetIntervals } from './run-tracker.js';
import { icon, pageHeader, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const DAY = 864e5;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const list = (a) => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
const label = (g) => (regionOf(g)?.label || g).toLowerCase();
const planOf = (id) => (state.myPlans || []).find((p) => p.id === id) || null;
const cm = () => state.settings?.weightUnit === 'kg';
const lenOut = (v) => (cm() ? `${Math.round(v * 2.54 * 2) / 2} cm` : `${Math.round(v * 2) / 2} in`);
const distOut = (m) => (distUnitLabel() === 'km' ? `${(m / 1000).toFixed(1)} km` : `${(m / 1609.344).toFixed(1)} mi`);
const TARGET = { run5k: 5000, run10k: 10000, runhalf: 21097.5 };
const longWords = (id) => (id === 'runhalf' ? 'a half marathon' : '10K');
// This week's runs: the step's, or what a race that is close asks for.
const weekOf = (c) => raceWeek(c.goal, c.step, c.race, keyOf(Date.now()));
const rerender = () => { const el = document.getElementById('page-coach'); if (el) el.innerHTML = renderCoach(); };
const again = (top = true) => { rerender(); if (top) window.scrollTo(0, 0); };
const KINDS = [['muscle', 'A muscle'], ['look', 'A look'], ['ability', 'An ability']];
let _kind = null, _pick = null, _set = null, _redo = false;   // tab, goal being set up, its choices, going again

// ── WHERE THINGS STAND ──────────────────────────────────────────────────────
// Everything about the goal in progress, worked out from the logs. Small things
// (a better result, a week with nothing to change) are noted as they are found;
// what needs the person's yes comes back as `ask`.
function now_() {
  const c = state.coach, g = c && coachGoal(c.goal); if (!g) return null;
  let plan = planOf(c.planId);
  if (!plan) { state.coach = null; save(); return null; }
  const now = Date.now(), gp = state.goalProgram?.id === c.planId ? state.goalProgram : null, prog = getProgram(c.planId);
  const mine = (state.sessions || []).filter((s) => s?.programId === c.planId && new Date(s.date).getTime() >= c.startedAt - DAY).sort((a, b) => new Date(a.date) - new Date(b.date));
  const p = gp && prog ? programProgress(gp, prog) : null, done = !!p && p.done >= p.total;
  // For a run it is the runs that count: strength days beside them may lapse.
  const every = g.run ? runsSince(_cardio(), c.startedAt).map((e) => new Date(e.date).getTime()) : mine.map((s) => new Date(s.date).getTime()), last = every.length ? Math.max(...every) : 0;
  const planned = plan.days.filter((d) => d.exercises.length).length, gap = last ? Math.floor((now - last) / DAY) : 0;
  let ask = null, dirty = false;
  if (gp && ((gp.done || []).join() !== (c.done || []).join() || (gp.at || null) !== (c.at || null))) { c.done = [...gp.done || []]; if (gp.at) c.at = gp.at; else delete c.at; dirty = true; }
  // A better result than the one the plan was built on.
  const best = loggedTest(g, mine, c.startedAt);
  if (g.test && best && best > (c.test ?? 0)) {
    if (stageOf(g, best) !== stageOf(g, c.test)) ask = { type: 'stage', v: best };
    else { c.tests.push({ v: best, at: now }); c.test = best; plan = freshReps(g, c, plan) || plan; dirty = true; }
  }
  const away = gp && (!done || g.run) && last && gap >= (g.run ? RUN_BREAK : 10) && (c.back || 0) < last;
  if (!ask && away && !isResting(state.when, keyOf(now))) ask = { type: 'back', gap, ...(g.run ? { to: stepBack(g.id, c.step, gap, longestLately()) } : {}) };
  // Pregnant, or just after a birth: no week is judged and no lift has stopped.
  const baby = !!state.profile?.baby; if (baby && ['back', 'step', 'race'].includes(ask?.type)) ask = null;
  if (!ask && gp && !done && !g.run && !baby) ask = judge({ c, g, plan, planned, mine, now }, () => { dirty = true; });
  // A lift that has stopped, asked about once in five weeks, and not right
  // after sets were added for it.
  if (!ask && gp && !done && !baby && !dawnQuiet() && now - Math.max(0, ...c.log.filter((x) => x.by > 0).map((x) => x.at), ...Object.values(c.stuck || {})) >= 14 * DAY) {
    const t = stalled(g, plan.days, state.sessions, { now, skip: (id) => now - Math.max(c.stuck?.[id] || 0, state.eased?.[id] || 0) < 35 * DAY });
    if (t) ask = { type: 'stuck', t, to: swapFor(g, t.id, plan.days, itemsOf(c.kit), c.test) };
  }
  const wk = isLong(g.id) ? weekOf(c) : null, from = wk?.kind ? new Date(`${c.race}T00:00`).getTime() - (wk.kind === 'race' ? 6 : 13) * DAY : 0;
  const runs = g.run ? runsInARow(runsSince(_cardio(), Math.max(from, c.stepAt || c.startedAt))) : [];
  // Having run the distance is the goal reached, whatever week it is.
  const ran = g.run && farthest(runs.filter((e) => e.goal?.kind !== 'intervals'));
  // With a race ahead it is the race that counts; on the day a watch may stop a little short.
  const ahead = c.race && daysTo(c.race, keyOf(now)) > 0, onDay = ran && c.race && keyOf(ran.date) === c.race;
  if (ran && !ask && !ahead && metresOf(ran) >= TARGET[g.id] * (onDay ? 0.95 : 0.995)) ask = { type: 'ran', e: ran };
  if (!ask && gp && c.race && daysTo(c.race, keyOf(now)) < 0) ask = { type: 'race' };
  if (g.run && !ask && !wk?.kind && (wk ? Object.values(weekTicks(wk, runs)).every(Boolean) : runs.length >= 3)) ask = { type: 'step' };
  // The strength days beside the runs go on for as long as the runs do.
  if (done && g.run && !ask && plan.weeks < 49 && metresOf(farthest(runsSince(_cardio(), c.startedAt))) < TARGET[g.id] * 0.995) {
    savePlan({ ...plan, weeks: plan.weeks + 4 }); note(c, 0, 'The strength part goes on for four more weeks, beside your runs.'); save(); return now_();
  }
  if (done && !(g.run && ask)) ask = { type: 'done' };
  if (dirty) save();
  // This week of the plan, which is the one with the ticks.
  const week = p ? mine.filter((s) => s.programWeek === p.week && (gp.done || []).some((k) => k.startsWith(`w${p.week}d`))) : [];
  return { c, g, plan, gp, prog, p, week, mine, planned, gap, ask, runs, now };
}
const weekNo = (c, key) => 1 + Math.max(0, Math.round((new Date(`${key}T12:00`) - new Date(`${mondayOf(here(c.startedAt))}T12:00`)) / (7 * DAY)));
// Something that was changed, or with `of` a week that was looked at.
const note = (c, by, text, { missed, kept, of } = {}) => { c.log.push({ week: weekNo(c, of || mondayOf(Date.now())), by, text, at: Date.now(), ...(missed ? { missed: true } : {}), ...(kept ? { kept: true } : {}), ...(of ? { of } : {}) }); if (of) c.judged = of; };
// A run on the treadmill inside a workout is one of the runs, from ten minutes on: less is a warm-up.
const _cardio = () => everyCardio().filter((e) => !e.within || e.durationMinutes >= 10);
const longestLately = () => Math.max(0, ...runsSince(_cardio(), Date.now() - 30 * DAY).filter((e) => e.goal?.kind !== 'intervals').map((e) => Math.round(secsOf(e) / 60)));
// The weeks since the last one looked at. An older one nobody answered about is
// written down as it was; only the latest can ask.
// No sets are added while someone fasts from dawn to sunset.
const quietUp = (r) => (dawnHolds() && (r.by === 'all' || r.by > 0) ? { by: 0, text: 'Every session done. While you fast the plan stays as it is.' } : r);
function judge(s, dirty) {
  const { c, g, plan, planned, mine, now } = s; let ask = null;
  const due = weeksDue(c, mine, { now, planned, when: state.when });
  due.forEach((w, i) => {
    if (w.soft) { c.judged = w.monday; dirty(); return; }
    const r = quietUp(weekReview(g, plan.days, { monday: w.monday, planned, done: w.done }, { want: c.want, log: c.log })), shown = r.by ? applyReview(g, plan.days, r.by, c.minutes) : null, asks = r.fewer || shown?.did.length;
    if (asks && i === due.length - 1) { ask = { type: 'week', r, of: w.monday, over: w.over, did: shown?.did || [], days: shown?.days }; return; }
    note(c, 0, asks && r.by ? `${w.done.length} of ${planned} sessions. Nothing was changed.` : r.by < 0 ? 'It was a lot, but this is already a small amount. Sleep and food are the things to look at.' : r.by ? 'Every session done. There is no room for more sets in the time you have, so the weights go up instead.' : r.text, { missed: r.missed, of: w.monday }); dirty();
  });
  return ask;
}
// Same plan, new numbers: the reps that come from a test result.
function freshReps(g, c, plan) {
  const st = stageOf(g, c.test), keys = [...Object.keys(st?.reps || {}), ...(g.secs ? ['hold'] : [])]; if (!keys.length) return null;
  const to = Object.fromEntries(buildPlan(g, { ...optsOf(c), days: c.days }).days.flatMap((d) => d.exercises).filter((e) => keys.includes(e.slot)).map((e) => [e.id, e.reps]));
  return savePlan({ ...plan, days: plan.days.map((d) => ({ ...d, exercises: d.exercises.map((e) => (to[e.id] ? { ...e, reps: to[e.id] } : e)) })) });
}

// ── THE KIT AND THE CHOICES ─────────────────────────────────────────────────
const itemsOf = (kit) => (/^g\d+$/.test(kit) ? (state.gymProfiles || []).find((x) => `g${x.id}` === kit)?.items : LOCATION_PRESETS.find((x) => x.id === kit)?.items) || getOwnedItems();
const optsOf = (c) => ({ days: c.days, minutes: c.minutes, owned: new Set(itemsOf(c.kit)), level: state.profile?.level || 'intermediate', test: c.test, logged: loggedSets(state.sessions) });
function begin(id) {
  const g = coachGoal(id), choices = DAY_CHOICES(g, state.profile?.level), c = state.coach?.goal === id ? state.coach : null;
  const want = c?.days || (g.stretch ? 5 : g.run ? 2 : g.gentle ? state.profile?.daysPerWeek || 3 : Math.max(3, state.profile?.daysPerWeek || 3));
  const was = pastOf(id), test = c?.test ?? (g.lift ? null : loggedTest(g, state.sessions, Date.now() - 90 * DAY)) ?? (was && Date.now() - was.endedAt < 90 * DAY ? was.coach.test : null);
  _pick = id; _redo = false;
  _set = { race: c?.race || '', days: choices.reduce((a, d) => (Math.abs(d - want) < Math.abs(a - want) ? d : a)), minutes: c?.minutes || cleanMinutes(state.profile?.minutes) || 45, kit: c?.kit || 'mine', test, food: true };
}

// ── PICKING ─────────────────────────────────────────────────────────────────
export function renderCoach() {
  if (_pick && coachGoal(_pick)) return setupHTML(coachGoal(_pick));
  const s = now_();
  if (s && _kind == null) return activeHTML(s);
  return pickHTML(!!s);
}
// Lights the muscles a goal is about, or the whole body when it is all of it.
const figure = (g) => muscleFigure(g.focus.length ? g.focus : ['back', 'shoulders', 'glutes', 'hamstrings', 'triceps', 'calves', 'traps'], undefined, g.kind !== 'muscle');
const picture = (g) => { const id = g.ex || FIRST[g.id] || coachGoal(g.id).lead?.flat().map((k) => FIRST[k]).find((x) => EXERCISES[x]?.imgKey); return id && EXERCISES[id] ? exThumbHTML({ ...EXERCISES[id], id }) : `<span class="ex-thumb is-mus">${figure(g)}</span>`; };
const FIRST = { run5k: 'fx_Running_Treadmill', run10k: 'fx_Running_Treadmill', runhalf: 'fx_Running_Treadmill', swings: 'wgs_leg_swings_stretch', jump: 'boxjump', squat: 'squat_bb', sit: 'squat_db' };
function pickHTML(has) {
  const kind = _kind || 'muscle', goals = COACH_GOALS.filter((g) => g.kind === kind && goalFits(g, state.profile?.seated));
  const tabs = `<div class="gc-tabs seg-group" role="group" aria-label="Kind of goal">${KINDS.map(([id, l]) => `<button class="seg-btn${id === kind ? ' active' : ''}" aria-pressed="${id === kind}" onclick="coachKind('${id}')">${l}</button>`).join('')}</div>`;
  const cards = kind === 'muscle' ? `<div class="gc-mus">${goals.map((g) => `<button class="mt" onclick="coachPick('${g.id}')">${figure(g)}<span class="mt-name">${g.name}</span></button>`).join('')}</div>`
    : `<div class="card list-card">${goals.map((g) => `<button class="ex-row gc-row" onclick="coachPick('${g.id}')">${kind === 'look' ? `<span class="gc-fig">${figure(g)}</span>` : picture(g)}<span class="ex-row-main"><span class="ex-row-name">${g.name}</span><span class="ex-row-sub">${g.line}</span></span>${icon('chevron-right')}</button>`).join('')}</div>`;
  return `<div class="gc">${has ? `<button class="sec-link gc-back" onclick="coachBackTo()">${icon('chevron-left')} Your goal</button>` : ''}
  ${pageHeader('What do you want?', { sub: 'Pick one thing. You get a plan built around it, for the time and equipment you have.' })}
  ${tabs}${cards}${pastHTML()}</div>`;
}

// ── GOALS PUT ASIDE ─────────────────────────────────────────────────────────
// Kept whole, so a change of mind can be changed back.
const pastOf = (id) => state.coachPast.find((x) => x.coach.goal === id) || null;
const mon = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
function pastIs(x) {
  const g = coachGoal(x.coach.goal), days = x.plan.days.filter((d) => d.exercises.length), prog = { weeks: x.plan.weeks, sessions: days }, p = programProgress({ done: x.done, at: x.at }, prog);
  const mine = state.sessions.filter((s) => { const t = new Date(s?.date).getTime(); return s?.programId === x.coach.planId && t >= x.coach.startedAt - DAY && t <= x.endedAt + DAY; });
  return { g, p, prog, mine, open: p.done > 0 && p.done < p.total };
}
function pastHTML() {
  const l = state.coachPast.map((x, i) => ({ x, i, ...pastIs(x) })).filter((x) => x.g); if (!l.length) return '';
  return `<section class="gc-past"><h2 class="sec-head">Before</h2><div class="card list-card">${l.map(({ x, i, g, p, prog, open }) => `<button class="log-row" onclick="coachPastOpen(${i})"><span class="ex-row-main"><span class="ex-row-name">${g.name}</span><span class="ex-row-sub">${mon(x.coach.startedAt)} to ${mon(x.endedAt)} · ${open ? `week ${p.week} of ${prog.weeks}` : plural(p.done, 'session')}</span></span>${icon('chevron-right')}</button>`).join('')}</div></section>`;
}
window.coachPastOpen = (i) => {
  const x = state.coachPast[i], v = x && pastIs(x); if (!v?.g) return;
  const rows = marksHTML(rowsOf({ c: x.coach, g: v.g, plan: x.plan }, v.mine, x.endedAt));
  sheet({ id: 'coach-past', title: v.g.name, body: `<p>${plural(v.mine.length, 'session')}, ${mon(x.coach.startedAt)} to ${mon(x.endedAt)}.${v.open ? ` You were in week ${v.p.week} of ${v.prog.weeks}.` : ''}</p>${rows || ''}
    <button class="set-link" onclick="coachPastGone(${i})">Remove it from this list</button>`,
    foot: v.open ? `<button class="btn btn-fire btn-lg w100" onclick="coachCarryOn(${i})">Carry on from week ${v.p.week}</button>` : `<button class="btn btn-fire btn-lg w100" onclick="closeSheet('coach-past');coachPick('${v.g.id}')">Set it up again</button>` });
};
window.coachPastGone = (i) => { const b = all_(), [x] = state.coachPast.splice(i, 1); if (!x) return; save(); window.closeSheet('coach-past'); cue('select'); again(false); toast('Removed. Your workouts stay', { action: undoAll(b) }); };
// The goal in progress makes way, and is kept the same way.
function putAside() {
  const c = state.coach, plan = c && planOf(c.planId); if (!plan) return;
  const gp = state.goalProgram?.id === c.planId ? state.goalProgram : null;
  if ((gp?.done || c.done || []).length || c.log.length || c.tests.length > 1) state.coachPast = [{ coach: { ...c, done: [...(gp?.done || c.done || [])] }, plan, done: [...(gp?.done || c.done || [])], at: gp?.at || null, endedAt: Date.now() }, ...state.coachPast].slice(0, 12);
  deletePlan(c.planId); state.coach = null;
}
window.coachCarryOn = (i) => {
  const x = state.coachPast[i], v = x && pastIs(x); if (!v?.g) return; const b = all_(), other = state.goalProgram;
  state.coachPast = state.coachPast.filter((y) => y !== x);
  if (other && other.id !== state.coach?.planId) keepHeld(other); putAside();
  const plan = savePlan(x.plan); if (!plan) { undoAll(b).fn(); return toast('There is room for 20 plans. Delete one in My plans first.', { type: 'danger' }); }
  state.coach = { ...x.coach, judged: mondayOf(Date.now() - 7 * DAY), back: Date.now(), ...(v.g.run ? { stepAt: Date.now() } : {}) };
  state.goalProgram = { id: plan.id, startedAt: x.coach.startedAt, back: Date.now(), done: [...x.done], main: true, ...(x.at ? { at: x.at } : {}) };
  note(state.coach, 0, 'Picked up again.'); save(); window.closeSheet('coach-past'); _pick = null; _kind = null; cue('start'); again();
  toast(`${v.g.name}, week ${v.p.week}`, { action: undoAll(b) });
};
window.coachKind = (k) => { _kind = KINDS.some((x) => x[0] === k) ? k : 'muscle'; cue('select'); again(false); };
window.coachPick = (id) => { if (!coachGoal(id)) return; begin(id); cue('select'); window.navigate('coach'); again(); document.querySelector('#page-coach .gc-back')?.focus({ preventScroll: true }); };
window.coachBackTo = () => { if (_pick) { _kind = coachGoal(_pick).kind; if (state.coach?.goal === _pick) _kind = null; _pick = null; } else _kind = null; again(); };

// ── SETTING IT UP ───────────────────────────────────────────────────────────
const chips = (name, items, now, key) => `<h3 class="brief-h" id="gc-${key}">${name}</h3><div class="snd-chips" role="group" aria-labelledby="gc-${key}">${items.map(([v, l]) => `<button class="seg-btn${v === now ? ' active' : ''}" aria-pressed="${v === now}" onclick="coachSet('${key}', ${typeof v === 'number' ? v : `'${v}'`})">${l}</button>`).join('')}</div>`;
const srcLink = (id) => { const s = SOURCES[id]; return s ? `<li>${s.t} <a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.by} ↗</a></li>` : ''; };
const unitOf = (t) => ({ reps: 'reps', sec: 'seconds', min: 'minutes', len: cm() ? 'cm' : 'inches' }[t.unit]);
const testOut = (t, v) => (v == null ? '' : t.unit === 'len' && cm() ? Math.round(v * 2.54 * 2) / 2 : v);
function testRead(t, raw) { if (String(raw).trim() === '') return null; const n = Number(raw); return Number.isFinite(n) && n >= 0 ? Math.min(t.max, t.unit === 'len' && cm() ? n / 2.54 : Math.round(n)) : null; }
const seat = () => state.profile?.seated || null;
const missing = (g, owned) => (seat() && !sitKit(owned) ? 'resistance band' : g.needs && !owned.has(g.needs) ? EQUIP_ITEMS.find((x) => x.id === g.needs)?.label.toLowerCase() : null);

function setupHTML(g) {
  if (!goalFits(g, seat())) return `<div class="gc gc-setup"><button class="sec-link gc-back" onclick="coachBackTo()">${icon('chevron-left')} All goals</button><div class="gc-head"><div class="gc-hero">${g.kind === 'ability' ? picture(g) : figure(g)}</div><div><h1 class="page-title">${g.name}</h1><p class="page-sub">${g.line}</p></div></div>
  <section class="card"><p>${g.sit ? 'This one is made for training sitting down. Switch that on, and your plan is written for it.' : 'This one cannot be trained sitting down, and you train sitting down.'}</p><button class="btn btn-secondary btn-lg w100" onclick="seatedOpen()">Training sitting down</button></section></div>`;
  const o = { ..._set }, owned = new Set(itemsOf(o.kit)), need = missing(g, owned), t = g.test, opts = { ...optsOf({ ...o }), owned };
  const plan = need ? null : buildPlan(g, opts), logged = opts.logged, running = state.goalProgram && getProgram(state.goalProgram.id);
  const same = (k) => itemsOf(k).slice().sort().join() === getOwnedItems().sort().join();
  const places = [['mine', 'What I usually have']].concat(LOCATION_PRESETS.map((x) => [x.id, x.label]), (state.gymProfiles || []).filter((x) => Number.isFinite(x.id)).map((x) => [`g${x.id}`, x.name])).filter(([k]) => k === 'mine' || k === o.kit || !same(k));
  const waiting = t && !t.optional && o.test == null, soon = !!g.from && o.test != null && o.test < g.from, blocked = need || plan.none.length || soon, first10 = g.id === 'runhalf' && o.test >= 25;
  const time = plan && Math.max(...plan.days.map((d) => estMinutes(d.exercises)));
  const change = !_redo && state.coach?.goal === g.id && planOf(state.coach.planId);
  return `<div class="gc gc-setup"><button class="sec-link gc-back" onclick="coachBackTo()">${icon('chevron-left')} ${change ? 'Your goal' : 'All goals'}</button>
  <div class="gc-head"><div class="gc-hero">${g.kind === 'ability' ? picture(g) : figure(g)}</div><div><h1 class="page-title">${g.name}</h1><p class="page-sub">${g.line}</p></div></div>
  ${g.hope ? `<p class="gc-hope">${g.hope}</p>` : ''}
  <section class="card gc-ask">
    ${t ? `<label class="gc-test"><b>${t.ask}</b><span class="dim">${t.how}</span><span class="gc-in"><input class="input" id="gc-test" type="number" inputmode="${t.unit === 'len' ? 'decimal' : 'numeric'}" min="0" max="${t.max}" value="${testOut(t, o.test)}" onchange="coachSet('test', this.value)"> ${unitOf(t)}</span></label>` : ''}
    ${isLong(g.id) ? `<label class="gc-test"><b>Is there a race?</b><span class="dim">The day of it. The last two weeks get easier. Leave it out if there is none.</span><span class="gc-in"><input class="input" id="gc-race" type="date" min="${keyOf(Date.now())}" value="${o.race || ''}" onchange="coachSet('race', this.value)"></span></label>` : ''}
    ${chips(g.run ? 'Strength days a week' : 'Days a week', DAY_CHOICES(g, state.profile?.level).map((d) => [d, `${d}`]), o.days, 'days')}
    ${g.run ? '<p class="dim fs14 gc-note">Beside three runs. Two is enough to protect your legs.</p>' : ''}
    ${g.stretch ? '' : chips('Time for a session', [30, 45, 60, 75].map((m) => [m, `${m} min`]), o.minutes, 'minutes')}
    ${g.stretch ? '' : chips('Equipment', places, o.kit, 'kit')}
  </section>
  ${need ? `<section class="card"><p>This one needs a ${need}. Choose a place that has one${g.id === 'pullups' ? '; a bar in a park or a doorway counts' : ''}.</p></section>`
    : plan.none.length ? `<section class="card"><p>Nothing you have here trains your ${list(plan.none.map(label))} directly${seat() ? ' from a chair' : ''}. ${seat() ? (SIT_LEGS.includes(g.id) ? 'The seat of a leg machine' : g.focus.includes('back') ? 'A resistance band' : 'A pair of dumbbells') : 'A pair of dumbbells or a band'} is enough. Choose a place that has some.</p></section>`
    : waiting ? '<section class="card"><p>Answer the question above and your plan shows up here. A guess is fine; it corrects itself.</p></section>'
    : soon ? `<section class="card nudge"><div><h2>Start with ${first10 ? '10K' : '5K'}</h2><p>This one begins with a ${stepsOf(g.id)[0].long} minute run. The ${first10 ? '10K' : '5K'} plan takes you there, and leads on to this.</p></div><div class="nudge-acts"><button class="btn btn-fire" onclick="coachRunTo('${first10 ? 'run10k' : 'run5k'}', ${o.test})">See the ${first10 ? '10K' : '5K'} plan</button></div></section>`
    : previewHTML(g, plan, logged, time, o)}
  ${blocked || waiting ? '' : `${change ? '<p class="dim fs14 gc-safe">You stay in the week you are in. Exercises you swapped or added yourself are picked again.</p>' : ''}${foodHTML(g, o)}
  <p class="dim fs14 gc-safe">New to this, a while since you trained, pregnant, or living with a <button class="sec-link" onclick="healthOpen()">health condition</button>? ${state.profile?.baby || state.profile?.sex === 'male' ? '' : '<button class="sec-link" onclick="babyOpen()">Pregnant, or a new baby</button> makes your workouts fit. '}Go through the <a href="${PARQ}" target="_blank" rel="noopener noreferrer">PAR-Q+ self-check ↗</a> first, and ask a doctor if it says so.</p>
  ${running && (!change || state.goalProgram.id !== state.coach?.planId) && !_redo ? `<p class="dim fs14 gc-safe">You are on ${running.name}. Starting this takes its place on Today. It is kept, so you can go back to it.</p>` : ''}
  <button class="btn btn-fire btn-lg w100" onclick="coachStart()">${change ? 'Change my plan' : 'Start this plan'}</button>`}</div>`;
}
function previewHTML(g, plan, logged, time, o) {
  const st = plan.stage, first = plan.days[0], stretch = g.stretch;
  const focus = g.kind === 'ability' ? '' : g.focus.map((m) => { const n = Math.round(plan.sets[m] || 0), was = Math.round(logged[m] || 0); return `<li><b>${regionOf(m).label}: ${n} hard sets a week.</b> ${was ? `You have been doing about ${was}.` : 'That is a good place to start.'}</li>`; }).join('');
  const sit = seat() && !stretch ? [`Every exercise is done sitting${kitSays([...itemsOf(o.kit)]) ? '' : ', with at least as much pulling as pushing'}.`, kitSays([...itemsOf(o.kit)])].filter(Boolean).join(' ') : '';
  return `<section class="card gc-plan"><div class="card-head"><h2>Your plan</h2><span>${plural(plan.weeks, 'week')}</span></div>
  <div class="today-stats"><div><b>${plan.days.length}</b><span>days a week</span></div><div><b>${time}</b><span>min${stretch ? '' : ' at most'}</span></div>${g.run ? '<div><b>3</b><span>runs a week</span></div>' : ''}</div>
  ${st ? `<p class="gc-say">${st.say}</p>` : ''}${sit ? `<p class="gc-say">${sit}</p>` : ''}
  ${focus ? `<ul class="gc-list">${focus}</ul>` : ''}
  ${plan.thin ? `<p class="gc-say">This is on the light side for what you picked. ${o.days < (seat() ? 3 : 4) ? 'One more day' : 'Longer sessions'} would do more.</p>` : ''}
  ${isLong(g.id) ? (() => { const l = stepsOf(g.id), i = weekStart(o.test, g.id), w = raceWeek(g.id, i, o.race, keyOf(Date.now())), n = l.length - i; return `<p class="gc-say"><b>First week:</b> an easy ${w.easy} minutes, ${fastText(w.fast)} faster, ${w.kind === 'race' ? 'and the race' : `and a long run of ${w.long} minutes`}. ${raceHTML(g.id, i, o.race) || (n > 1 ? `Then the long run grows, to ${l.at(-1).long} minutes over ${n} weeks if every week goes well. You may be ready for ${longWords(g.id)} before that.` : '')}</p>`; })() : g.run ? `<p class="gc-say"><b>First run:</b> ${runText(RUN_STEPS[runStart(o.test)])}, with five minutes of walking on each side.</p>` : ''}
  ${stretch ? `<div class="ex-list">${exRowsHTML(first.exercises, (e) => ({ extra: whyOf(g, e.id)?.why || '' }))}</div>` : plan.days.map((d, i) => `<details class="gc-day"${i ? '' : ' open'}><summary><span><b>${d.label}</b><small>${plural(d.exercises.length, 'exercise')}, about ${estMinutes(d.exercises)} min</small></span>${icon('chevron-right')}</summary><div class="ex-list">${exRowsHTML(d.exercises, (e) => { const w = whyOf(g, e.id, o.test); return { extra: w?.first ? `<span class="gc-why">${w.why}.</span>` : '' }; })}</div></details>`).join('')}
  ${plan.light.length && !stretch ? `<p class="dim fs14">Light on purpose: ${list(plan.light.map(label))}. There is not room for everything.</p>` : ''}</section>`;
}
// What the time until a race allows, said as it is.
function raceHTML(id, step, race) {
  const r = raceReach(id, step, race, keyOf(Date.now())); if (!r) return '';
  const when = `${new Date(`${race}T12:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} is ${r.days < 1 ? 'today' : r.days < 14 ? `in ${plural(r.days, 'day')}` : `in ${r.weeks} weeks`}.`;
  if (r.days < 14) return `${when} ${r.short ? `There is no time left to build up: walk part of it, or pick a later one.` : 'From here it is about being rested.'}`;
  return `${when} If every week goes well, your longest run before it is ${r.long} minutes, and the last two weeks are easier.${r.short ? ` That is short for ${longWords(id)}: plan to walk part of it, or pick a later race.` : r.spare > 1 ? ` There are ${r.spare} weeks to spare, so repeat one whenever you are tired.` : ''}`;
}
// Fat loss is only ever offered to someone it would be right for.
function foodHTML(g, o) {
  if (!g.eat || goalsOf(state.profile).includes(g.eat)) return '';
  const no = g.eat === 'lose_fat' && whyNoDeficit(state.profile);
  if (no === 'baby') return '<section class="card"><p>No calorie deficit with this for now: eat at what you burn.</p></section>';
  if (no) return `<section class="card"><p>${no === 'young' ? 'Eat normally with this. While you are still growing, eating less is not a plan this app gives.' : 'You are already light for your height, so this comes with no calorie deficit: eat at maintenance and let the training do it.'}</p></section>`;
  const say = { lose_fat: ['Set my food for this', 'A small calorie deficit with enough protein to keep muscle. Not for you if you are pregnant, breastfeeding, or have had an eating disorder.'], build_muscle: ['Set my food for this', 'A little over what you burn, with enough protein to build on.'], athletic: ['Set my food for this', 'Enough fuel for the harder sessions.'] }[g.eat];
  return `<section class="card"><div class="snd-row"><div><div class="snd-name">${say[0]}</div><div class="snd-note">${say[1]}</div></div><button class="switch" role="switch" aria-checked="${o.food}" aria-label="${say[0]}" onclick="coachSet('food', ${!o.food})"><i></i></button></div></section>`;
}
window.coachSet = (k, v) => {
  if (!_set || !_pick) return;
  const g = coachGoal(_pick), at = document.activeElement?.closest?.('#page-coach') ? document.activeElement.getAttribute('onclick') : null, y = window.scrollY;
  _set[k] = k === 'test' ? testRead(g.test, v) : k === 'race' ? (daysTo(v, keyOf(Date.now())) >= 0 ? v : '') : v;
  if (k !== 'test') cue('select');
  rerender(); window.scrollTo(0, y);
  if (at) [...document.querySelectorAll('#page-coach [onclick]')].find((x) => x.getAttribute('onclick') === at)?.focus({ preventScroll: true });
};
// Everything a change of goal touches, and the way back.
const all_ = () => structuredClone({ coach: state.coach, coachPast: state.coachPast, goalProgram: state.goalProgram, heldProgram: state.heldProgram, myPlans: state.myPlans, easyWeek: state.easyWeek, eased: state.eased, profile: state.profile });
const undoAll = (b) => ({ label: 'Undo', fn: () => { Object.assign(state, structuredClone(b)); setOwnPlans(state.myPlans); save(); _pick = null; _kind = null; again(false); } });
window.coachStart = () => {
  const g = coachGoal(_pick); if (!g || !_set || !goalFits(g, seat())) return;
  const old = state.coach, same = !_redo && old?.goal === g.id && planOf(old.planId), b = all_(), owned = new Set(itemsOf(_set.kit)), now = Date.now();
  const built = missing(g, owned) ? null : buildPlan(g, { ...optsOf(_set), owned }); if (!built || built.none.length) return;
  // Changing days or time halfway: the same week, with what was done in it.
  const gp = state.goalProgram, run = same && gp?.id === old.planId ? gp : null, at = same ? programProgress(run || { done: old.done || [] }, getProgram(old.planId)) : null;
  if (gp && gp.id !== old?.planId) keepHeld(gp);
  if (!same) putAside();
  const plan = savePlan({ id: same ? old.planId : null, name: g.name, weeks: same ? planOf(old.planId).weeks : built.weeks, easyEvery: 0, progress: built.progress, rest: built.rest, days: built.days.map((d) => ({ label: d.label, exercises: d.exercises.map(({ id, sets, reps, pair }) => ({ id, sets, reps, ...(pair ? { pair } : {}) })) })) });
  if (!plan) { undoAll(b).fn(); return toast((state.myPlans || []).length >= 20 ? 'There is room for 20 plans. Delete one in My plans first.' : 'Not saved: storage is full', { type: 'danger' }); }
  const pre = at && `w${at.week}d`, was = run?.done || old?.done || [], did = at ? was.filter((k) => k.startsWith(pre)).length : 0;
  state.goalProgram = same ? { id: plan.id, startedAt: run?.startedAt || old.startedAt, at: at.week, done: [...was.filter((k) => !k.startsWith(pre)), ...plan.days.slice(0, did).map((_, i) => pre + i)], main: true, ...(run?.on?.length === plan.days.length ? { on: run.on } : {}), ...(run?.back ? { back: run.back } : {}) } : { id: plan.id, startedAt: now, done: [], main: true };
  state.coach = { ...(same ? old : { log: [], tests: [] }), goal: g.id, planId: plan.id, startedAt: same ? old.startedAt : now, days: _set.days, minutes: _set.minutes, kit: String(_set.kit), test: _set.test, ...(isLong(g.id) ? { race: _set.race || undefined } : {}), want: Object.fromEntries(Object.entries(built.want).map(([m, w]) => [m, { lo: w.lo, hi: w.hi }])) };
  if (_set.test != null && state.coach.tests.at(-1)?.v !== _set.test) state.coach.tests.push({ v: _set.test, at: now });
  if (same) { state.coach.judged = mondayOf(now - 7 * DAY); note(state.coach, 0, `Changed to ${plural(plan.days.length, 'day')} of about ${_set.minutes} minutes.`); }
  if (g.run) { state.coach.step = same && Number.isFinite(old.step) ? old.step : isLong(g.id) ? weekStart(_set.test, g.id) : runStart(_set.test); state.coach.stepAt = same && old.stepAt ? old.stepAt : now; }
  const goals = state.profile ? goalsOf(state.profile) : [], feed = g.eat && _set.food && state.profile && !goals.includes(g.eat) && !(g.eat === 'lose_fat' && whyNoDeficit(state.profile));
  if (feed) setGoals([...goals.filter((x) => x !== 'general_fitness'), g.eat]);
  if (!save()) { undoAll(b).fn(); return toast('Not saved: storage is full', { type: 'danger' }); }
  _pick = null; _kind = null; cue('start'); again();
  toast(same ? 'Your plan is changed' : `${g.name}: your first session is on Today`, { action: undoAll(b) });
};

// ── ON THE WAY ──────────────────────────────────────────────────────────────
const amount = (m, v) => (m.unit === 'lb' ? formatWeight(v) : m.unit === 'sec' ? `${v} sec` : plural(v, 'rep'));
function activeHTML(s) {
  const { c, g, plan, gp, prog, p, week, planned, ask } = s;
  const away = !gp, other = state.goalProgram && getProgram(state.goalProgram.id);
  const doneNow = gp ? plan.days.filter((d) => d.exercises.length).map((_, i) => (gp.done || []).includes(sessionKey(p.week, i))) : [], next = doneNow.indexOf(false);
  const got = weekSets(week, 0), aim = planSets(plan.days);
  const bars = g.kind === 'ability' ? '' : g.focus.map((m) => { const n = Math.floor(got[m] || 0), to = Math.max(1, Math.round(aim[m] || 0)); return `<div class="sets-row"><span>${regionOf(m).label}</span><i class="sets-bar"><u class="${n >= to ? 'full' : ''}" style="width:${Math.min(100, (n / to) * 100).toFixed(0)}%"></u></i><b>${n} <small>of ${to} sets</small></b></div>`; }).join('');
  const title = `<div class="gc-head"><div class="gc-hero">${g.kind === 'ability' ? picture(g) : figure(g)}</div><div class="gc-title"><h1 class="page-title">${g.name}</h1><p class="page-sub">${gp && !(ask?.type === 'done') ? `Week ${p.week} of ${prog.weeks} · ${plural(p.done, 'session')} done` : g.line}</p></div><button class="sx-more" aria-label="More for this goal" onclick="coachMenu()">${icon('ellipsis')}</button></div>`;
  if (away) return `<div class="gc">${title}<section class="card nudge"><div><h2>On hold</h2><p>${other ? `You are on ${other.name} now.` : 'This plan is stopped.'} What you did here is kept.</p></div><div class="nudge-acts"><button class="btn btn-fire" onclick="coachResume()">Go back to it</button><button class="sec-link" onclick="coachNew()">Pick another goal</button></div></section>${soFarHTML(s)}${whyHTML(s)}</div>`;
  // Written before someone began to train sitting down.
  const all = plan.days.flatMap((d) => d.exercises), stands = seat() && !g.run && !g.stretch && all.filter((e) => seatedWhy(e.id, seat()) && !seat().keep.includes(e.id)).length * 3 > all.length;
  return `<div class="gc">${title}
  ${stands ? `<section class="card nudge gc-asked"><div><h2>Written for standing</h2><p>${goalFits(g, seat()) ? 'Each workout is made to fit, but the plan itself is not one for a chair. Write it again and you stay in the week you are in.' : 'This goal cannot be trained sitting down. There are others that can.'}</p></div><div class="nudge-acts">${goalFits(g, seat()) ? `<button class="btn btn-fire" onclick="coachPick('${g.id}')">Write it for sitting</button>` : '<button class="btn btn-fire" onclick="coachNew()">Pick another goal</button>'}</div></section>` : askHTML(s)}
  ${ask?.type === 'done' ? '' : `${g.run && !(ask?.type === 'ran' && c.race) ? runCardHTML(s) : ''}
  <section class="card"><div class="card-head"><h2>${g.run ? 'Strength' : 'This week'}</h2><span>${doneNow.filter(Boolean).length} of ${planned}</span></div>
  ${ask ? '' : lastHTML(s)}
  ${bars ? `<div class="gc-bars">${bars}</div>` : ''}
  <div class="gc-days">${plan.days.filter((d) => d.exercises.length).map((d, i) => `<div class="gc-do${doneNow[i] ? ' is-done' : ''}"><div class="ex-row-main"><div class="ex-row-name">${doneNow[i] ? '✓ ' : ''}${d.label}</div><div class="ex-row-sub">${plural(d.exercises.length, g.stretch ? 'stretch' : 'exercise').replace('stretchs', 'stretches')}, about ${estMinutes(d.exercises)} min</div></div>${doneNow[i] ? '' : `<button class="btn ${i === next && !ask && !g.run ? 'btn-fire' : 'btn-secondary'}" onclick="programStartSession(${i}, ${p.week})" aria-label="Start ${d.label}">Start</button>`}</div>`).join('')}</div>
  <p class="dim fs14">${g.stretch ? 'Any day, any time. Little and often works best.' : 'Any order, any day. Leave a day between two that work the same muscles.'}</p></section>`}
  ${soFarHTML(s)}${whyHTML(s)}</div>`;
}
// What the coach made of the last week it looked at, while that is news.
function lastHTML({ c, g, mine, now }) {
  const x = c.log.filter(isReview).at(-1); if (!x?.of || now - x.at > 8 * DAY) return '';
  const end = keyOf(new Date(`${x.of}T12:00`).getTime() + 7 * DAY), did = mine.filter((s) => { const k = keyOf(s.date); return k >= x.of && k < end; }), best = g.stretch ? [] : [...new Set(did.flatMap((s) => recordsIn(s, state.sessions)))].filter((id) => EXERCISES[id]).slice(0, 3);
  return `<p class="gc-last"><b>${end > keyOf(now) ? 'So far this week' : 'Last week'}:</b> ${x.text}${best.length ? ` Your best yet on ${list(best.map((id) => EXERCISES[id].name))}.` : ''}</p>`;
}
const RUNS = [['easy', 'Easy run', (w) => `${w.easy} min, slow enough to talk`], ['fast', 'Faster run', (w) => `${fastText(w.fast)} hard but steady, ${w.fast[2]} min easy between`], ['long', 'Long run', (w) => `${w.long} min, as slow as you like`]];
function runCardHTML({ c, g, runs, ask }) {
  const baby = babyNow();
  if (baby && !baby.pre) return '<section class="card" id="gc-norun"><div class="card-head"><h2>Runs</h2></div><p>Running waits until about three months after the birth, and until you say so. Walks count as training until then, and the step you were on is kept.</p><button class="btn btn-secondary btn-lg w100" onclick="logActivity(\'walk\')">Log a walk</button></section>';
  if (isLong(g.id)) {
    const w = weekOf(c), t = weekTicks(w, runs), d = daysTo(c.race, keyOf(Date.now())), off = w.kind === 'race'; if (off) t.long = false; const next = RUNS.find(([k]) => !t[k])?.[0];
    return `<section class="card"><div class="card-head"><h2>${off ? 'Race week' : w.kind ? 'An easier week' : 'Runs'}</h2><span>${Object.values(t).filter(Boolean).length} of 3</span></div>
  ${d >= 0 && c.race ? `<p class="gc-step"><b>${d ? `${plural(d, 'day')} to go` : 'Race day'}</b><span class="dim">${off ? d ? 'Two short runs, and no strength in the last three days. Start it rested.' : 'You have done the work. Enjoy it.' : w.kind ? 'Shorter on purpose, so you start rested.' : raceHTML(g.id, c.step || 0, c.race)}</span></p>` : ''}
  <div class="gc-days">${(off ? [RUNS[0], ['fast', 'Short quick run', () => '4 × 1 min quick, 2 min easy between'], ['long', 'The race', () => 'Start slower than you want to. Walk when you need to.']] : RUNS).map(([k, n, say]) => `<div class="gc-do${t[k] ? ' is-done' : ''}"><div class="ex-row-main"><div class="ex-row-name">${t[k] ? '✓ ' : ''}${n}</div><div class="ex-row-sub">${say(w)}</div></div>${t[k] || (off && k === 'long' && d > 0) ? '' : `<button class="btn ${k === next && !ask ? 'btn-fire' : 'btn-secondary'}" onclick="coachRun('${k}')" aria-label="Start the ${n.toLowerCase().replace(/^the /, '')}">Start</button>`}</div>`).join('')}</div>
  ${w.kind ? '' : `<p class="dim fs14">Long run ${(c.step || 0) + 1} of ${stepsOf(g.id).length}. Any order, with a day between the faster one and the long one.</p>`}<button class="set-link" onclick="coachRace()">${c.race ? 'Change the race day' : 'Add a race day'}</button></section>`;
  }
  const step = RUN_STEPS[c.step || 0];
  return `<section class="card"><div class="card-head"><h2>Runs</h2><span>${Math.min(3, runs.length)} of 3</span></div>
  <p class="gc-step"><b>${runText(step)}</b><span class="dim">Step ${(c.step || 0) + 1} of ${RUN_STEPS.length}. Walk five minutes before and after. Slow enough to talk.</span></p>
  <button class="btn ${ask ? 'btn-secondary' : 'btn-fire'} btn-lg w100" onclick="coachRun()">Start this run</button></section>`;
}
// One thing at a time, each with a way to say no.
function askHTML(s) {
  const { ask, g, c } = s; if (!ask) return '';
  const card = (h, body, yes, no = '') => `<section class="card nudge gc-asked" aria-live="polite"><div><h2>${h}</h2>${body}</div><div class="nudge-acts">${yes}${no}</div></section>`;
  const fire = (l, fn) => `<button class="btn btn-fire" onclick="${fn}">${l}</button>`, link = (l, fn) => `<button class="sec-link" onclick="${fn}">${l}</button>`;
  if (ask.type === 'week') {
    const names = [...new Set(ask.did)].map((id) => { const n = ask.did.filter((x) => x === id).length; return `${EXERCISES[id]?.name}${n > 1 && ask.r.by !== 'all' ? ` on ${n} days` : ''}`; });
    if (ask.r.fewer) return card('Fewer days might fit better', `<p>${ask.r.text} The week before was short too. ${plural(ask.r.fewer, 'day')} you do beat ${s.planned} you do not. You stay in the week you are in.</p>`, fire(`Change to ${plural(ask.r.fewer, 'day')}`, `coachFewer(${ask.r.fewer})`), link('Keep it as it is', 'coachWeek(false)'));
    return card(ask.over ? 'After last week' : 'This week is done', `<p>${ask.r.text}</p>${names.length ? `<p>${ask.r.by === 'all' ? 'Goes up' : ask.r.by > 0 ? 'One more set' : 'One set less'}: ${list(names)}.</p>` : ''}`, fire('Use this', 'coachWeek(true)'), link('Keep it as it is', 'coachWeek(false)'));
  }
  if (ask.type === 'back' && g.run) { const same = ask.to === (c.step || 0); return card('Good to see you', `<p>Your last run was ${ask.gap} days ago. ${same ? 'You are at the first step, so nothing changes. Go slow and see how it feels.' : `Start a little easier: ${stepSay(g, ask.to).replace(/^(Jog|Long)/, (w) => w.toLowerCase())}. It comes back quicker than it came the first time.`}</p>`, fire(same ? 'Carry on' : 'Start easier', `coachAgain('${same ? 'on' : 'step'}')`), same ? '' : link('Carry on where I was', "coachAgain('on')")); }
  if (ask.type === 'stuck') {
    const { t, to } = ask, n = EXERCISES[t.id].name, load = t.by === 'load', cut = goalsOf(state.profile || {}).includes('lose_fat'), first = load ? fire('Go 10% lighter', "coachStuck('ease')") : fire('Take an easier week', "coachStuck('easy')");
    return card(`${n} has stopped`, `<p>No better for ${plural(t.stuck, 'week')}. ${cut ? 'While you eat less, holding it is already doing its job, so leaving it is fine. ' : ''}${load ? 'Go 10% lighter next time and build up again. That gives you good sets and a run-up.' : 'A week with fewer sets lets you try again rested.'}${to ? ` Or do ${EXERCISES[to].name} in its place for a while.` : ''}</p>`, first, (to ? link('Swap it', "coachStuck('swap')") : '') + link('Leave it', "coachStuck('leave')"));
  }
  if (ask.type === 'back') return card('Good to see you', `<p>It has been ${ask.gap} days. Nothing is lost that will not come back quickly. The weights start from what you last did.</p>`, fire('Ease in for a week', "coachAgain('easy')"), link('Carry on as before', "coachAgain('on')") + link('Start the plan over', "coachAgain('over')"));
  if (ask.type === 'stage') return card(`${g.test.unit === 'sec' ? `${ask.v} seconds` : `${ask.v} in a row`}`, `<p>That is past what this plan was built for. ${stageOf(g, ask.v).say} Changes you made to the plan yourself are replaced.</p>`, fire('Update my plan', 'coachStage(true)'), link('Not yet', 'coachStage(false)'));
  if (ask.type === 'race') return card('How was the race?', '<p>It was not in your log yet. Write it down and it counts.</p>', fire('Log it', `logActivity('run', '${c.race}')`), link('I did not run it', 'coachRaceOff()'));
  if (ask.type === 'ran') {
    const s = secsOf(ask.e), t = `${s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
    return g.id === 'run5k' ? card('You ran 5K', `<p>${distOut(metresOf(ask.e))}${s ? ` in ${t}` : ''}. From here a longer run each week takes you to 10K.</p>`, fire('Go on to 10K', "coachRunTo('run10k')"), link('Stay with this', "coachStep('same')"))
      : card(`You ran ${longWords(g.id)}`, `<p>${distOut(metresOf(ask.e))}${s ? ` in ${t}` : ''}. A long run most weeks and two shorter ones will keep it.</p>`, fire('Keep running', "coachStep('same')"), (g.id === 'run10k' ? link('Go on to a half marathon', "coachRunTo('runhalf')") : '') + link('Pick something else', 'coachNew()'));
  }
  if (ask.type === 'step' && isLong(g.id)) {
    const all = stepsOf(g.id), half = g.id === 'runhalf', i = c.step || 0, last = i >= all.length - 1, far = farthest(runsSince(_cardio(), s.now - 30 * DAY)), near = metresOf(far) >= (half ? 18000 : 9000), w = all[i + 1];
    if (c.race && last) return card('That was the longest one', '<p>Everything before the race is done. The same week again, as easy as you like, until it gets close.</p>', fire('Same again', "coachStep('same')"));
    if (!c.race && (near || last)) return card(near ? `${half ? 'The half marathon' : '10K'} is close` : 'All three runs done', `<p>${near ? `You have run ${distOut(metresOf(far))}.` : `You have run for ${all[i].long} minutes.`} Go slow, and walk for a minute whenever you want to.</p>`, fire(`Run ${half ? 'a half' : 'a 10K'}`, `coachStep('${half ? 'half' : '10k'}')`), last ? link('Same again', "coachStep('same')") : link('One more week first', "coachStep('next')"));
    return card('All three runs done', `<p>If they felt all right, the next long run is ${w.long} minutes. If you are tired or something is sore, the same week again is not a step back.</p>`, fire('Next week', "coachStep('next')"), link('Same again', "coachStep('same')"));
  }
  if (ask.type === 'step') {
    const last = (c.step || 0) >= RUN_STEPS.length - 1;
    return last ? card('Thirty minutes without stopping', '<p>For most people that is about 5K already, or close to it. Go slow and see.</p>', fire('Run a 5K', "coachStep('5k')"), link('Same again', "coachStep('same')") + link('Go on to 10K', "coachRunTo('run10k')"))
      : card('Three runs done', `<p>If they felt all right, next is ${runText(RUN_STEPS[(c.step || 0) + 1]).replace('Jog', 'jogging')}. If not, the same three again is not a step back.</p>`, fire('Next step', "coachStep('next')"), link('Same again', "coachStep('same')"));
  }
  const weeks = Math.max(1, Math.round((s.now - c.startedAt) / (7 * DAY)));
  const top = markers(g, s.plan.days, state.sessions, c.startedAt, 1).find((m) => m.to > m.from), t = g.test, a = c.tests[0]?.v, b = c.tests.at(-1)?.v, say = (v) => (t.unit === 'len' ? lenOut(v) : `${v} ${unitOf(t)}`);
  const got = t && c.tests.length > 1 && (t.dir === 'down' ? b < a : b > a) ? ` ${TESTED[g.id]} went from ${say(a)} to ${say(b)}.` : top ? ` ${EXERCISES[top.id].name} went from ${amount(top, top.from)} to ${amount(top, top.to)}${top.unit === 'lb' ? ', best single, estimated' : ''}.` : '';
  return card('You finished it', `<p>${plural(s.mine.length, 'session')} in ${plural(weeks, 'week')}.${got} ${g.stretch ? 'A few minutes, two or three times a week, keeps it.' : 'To go on growing, go again: it starts from what you lift now. To keep what you have, one or two sessions a week is enough as long as the weights stay up.'}</p>`, fire('Go again', 'coachRedo()'), (g.stretch ? '' : link('Keep it, two days a week', 'coachRedo(2)')) + link('Pick something else', 'coachNew()'));
}
const TESTED = { pullups: 'Pull-ups in a row', pushups: 'Push-ups in a row', plankhold: 'Plank', toes: 'Fingertips to floor', jumphigh: 'Jump', over60: 'Chair stands in 30 seconds', run5k: 'Jog without stopping', run10k: 'Longest run, in time', runhalf: 'Longest run, in time' };
// Start against now, from the logs. Only what was really done is shown.
function rowsOf({ c, g, plan }, sessions = state.sessions, end = Infinity) {
  const m = markers(g, plan.days, sessions, c.startedAt), t = g.test, rows = [], cardio = _cardio().filter((e) => new Date(e?.date).getTime() <= end);
  if (t && c.tests.length) {
    const a = c.tests[0].v, b = c.tests.at(-1).v, mark = nextMark(g, b), say = (v) => (t.unit === 'len' ? lenOut(v) : t.unit === 'reps' ? plural(v, 'rep') : `${v} ${unitOf(t)}`);
    rows.push([TESTED[g.id], say(a), say(b), c.tests.length > 1 && a !== b, mark != null ? (t.dir === 'down' ? 'Next: the floor' : `Next: ${say(mark)}`) : '']);
  }
  if (g.run) { const a = farthest(runsSince(_cardio(), c.startedAt - 60 * DAY).filter((e) => new Date(e.date).getTime() < c.startedAt)), b = farthest(runsSince(cardio, c.startedAt)); if (b) { const x = a ? distOut(metresOf(a)) : '', y = distOut(metresOf(b)); rows.push(['Farthest run', x, y, !!a && metresOf(b) > metresOf(a) && x !== y, a ? 'Beside the 60 days before' : '']); } }
  m.filter((x) => !(t && x.id === g.ex)).forEach((x) => rows.push([EXERCISES[x.id].name, amount(x, x.from), amount(x, x.to), x.times > 1 && x.from !== x.to, x.times < 2 ? 'Compared from the second time' : '', x.unit === 'lb']));
  // Tape measurements they already take, if they have one from about the start.
  for (const k of g.tape || []) {
    const v = (state.bodyLog || []).filter((e) => Number(e?.measurements?.[k]) > 1).map((e) => ({ t: new Date(e.date).getTime(), v: Number(e.measurements[k]) })).filter((x) => x.t <= end).sort((x, y) => x.t - y.t), a = v.filter((x) => x.t <= c.startedAt + 14 * DAY).at(-1), b = v.at(-1);
    if (a && b && b.t > a.t) rows.push([{ leftArm: 'Left arm', rightArm: 'Right arm', leftThigh: 'Thigh' }[k] || k[0].toUpperCase() + k.slice(1), lenOut(a.v), lenOut(b.v), a.v !== b.v, '']);
  }
  return rows;
}
const marksHTML = (rows) => (rows.length ? `<div class="gc-marks">${rows.map(([n, a, b, moved, extra, e1]) => `<div class="gc-mark"><span class="ex-row-main"><span class="ex-row-name">${n}</span>${extra || e1 ? `<span class="ex-row-sub">${extra || 'Best single, estimated'}</span>` : ''}</span><b>${moved ? `<small>${a} →</small> ` : ''}${b}</b></div>`).join('')}</div>` : '');
function soFarHTML({ c, g, plan }) {
  const rows = rowsOf({ c, g, plan }), t = g.test;
  const test = t ? `<button class="sec-link" onclick="coachTest()">Add a result</button>` : '';
  if (!rows.length) return `<section class="card"><div class="card-head"><h2>So far</h2>${test}</div><p class="dim">Your lifts show up here after the first session, and how they change after that.</p></section>`;
  return `<section class="card"><div class="card-head"><h2>So far</h2>${test}</div>${marksHTML(rows)}
  ${g.tape?.length ? `<p class="dim fs14">Want to measure it too? <button class="sec-link" onclick="navigate('body')">Add a tape measurement</button> now and again in a month. Day to day it only shows water.</p>` : ''}</section>`;
}
function whyHTML({ c, g, plan }) {
  const seen = new Set(), ids = plan.days.flatMap((d) => d.exercises.map((e) => e.id)).filter((id) => !seen.has(id) && seen.add(id) && whyOf(g, id, c.test)?.first);
  const src = [...new Set([...(g.src || []), ...ids.map((id) => whyOf(g, id, c.test)?.src).filter(Boolean), ...(g.kind === 'ability' ? [] : ['volume', 'frequency'])])];
  // Weeks that said the same thing are one line.
  const log = c.log.reduce((l, x) => { const at = x.of ? new Date(`${x.of}T12:00`).getTime() : x.at, same = l.at(-1); if (same && x.of && same.of && same.text === x.text) same.n++; else l.push({ ...x, from: at, n: 1 }); return l; }, []).reverse().slice(0, 12);
  return `<section class="card gc-more"><details><summary><b>Why these exercises</b>${icon('chevron-right')}</summary><div class="ex-list">${ids.map((id) => `<button class="ex-row" onclick="openExDetail('${id}')">${exThumbHTML({ ...EXERCISES[id], id })}<span class="ex-row-main"><span class="ex-row-name">${EXERCISES[id].name}</span><span class="ex-row-sub">${whyOf(g, id, c.test).why}.</span></span></button>`).join('')}</div></details>
  ${log.length ? `<details><summary><b>Week by week</b>${icon('chevron-right')}</summary><ul class="gc-log">${log.map((x) => `<li><b>${x.of ? 'Week of ' : ''}${mon(x.from)}</b> ${x.text}${x.n > 1 ? ` The same for ${x.n} weeks.` : ''}</li>`).join('')}</ul></details>` : ''}
  <details><summary><b>What to expect</b>${icon('chevron-right')}</summary>${g.hope ? `<p>${g.hope}</p>` : ''}<p>${g.stretch || g.run || g.kind === 'ability' ? 'Some weeks move and some do not. Look at a month, not a day.' : 'Strength moves first, often within a couple of weeks. Size takes longer: think in months, and expect a tape to move by a little, not a lot.'} How fast it goes differs a lot between people doing the same plan.</p><p>Stop an exercise that hurts, and swap it in the workout. Pain is not part of this.</p></details>
  ${src.length ? `<details><summary><b>Where this comes from</b>${icon('chevron-right')}</summary><ul class="gc-list gc-src">${src.map(srcLink).join('')}</ul><p class="dim fs14">The number of sets is a judgement built on these, not something any of them measured.</p></details>` : ''}</section>`;
}

// ── ANSWERS ─────────────────────────────────────────────────────────────────
const snap = () => ({ coach: JSON.parse(JSON.stringify(state.coach)), plan: JSON.parse(JSON.stringify(planOf(state.coach.planId))), gp: state.goalProgram && JSON.parse(JSON.stringify(state.goalProgram)), easy: state.easyWeek });
const undoTo = (b) => ({ label: 'Undo', fn: () => { state.coach = b.coach; state.goalProgram = b.gp; state.easyWeek = b.easy; savePlan(b.plan); save(); again(false); } });
window.coachWeek = (yes) => {
  const s = now_(); if (s?.ask?.type !== 'week') return again(false);
  const b = snap(), { c, plan, ask } = s;
  if (yes && ask.days) savePlan({ ...plan, days: ask.days });
  note(c, yes ? ask.r.by : 0, yes ? ask.r.text : 'You kept the plan as it was.', { missed: ask.r.missed, kept: !yes, of: ask.of }); save(); cue(yes ? 'milestone' : 'select'); again();
  toast(yes ? 'Your plan is updated' : 'Kept as it was', { action: undoTo(b) });
};
// What to do about a lift that has stopped. Asked again in five weeks at the soonest.
window.coachStuck = (how) => {
  const s = now_(); if (s?.ask?.type !== 'stuck') return again(false);
  const b = all_(), { c, plan, ask } = s, { t, to } = ask, n = EXERCISES[t.id].name; c.stuck = { ...c.stuck, [t.id]: Date.now() };
  if (how === 'ease') { easeLift(t.id); note(c, 0, `${n} starts lighter and builds up again.`); }
  if (how === 'easy') { setEasyWeek(true); note(c, 0, `An easier week, then ${n} again.`); }
  if (how === 'swap' && to) { savePlan({ ...plan, days: plan.days.map((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === t.id ? { ...e, id: to } : e)) })) }); note(c, 0, `${EXERCISES[to].name} instead of ${n}.`); }
  save(); cue('select'); again(); toast({ ease: `${n} starts lighter next time`, easy: 'Fewer sets for seven days', swap: `${EXERCISES[to]?.name} from now on` }[how] || 'Left as it is', { action: undoAll(b) });
};
window.coachFewer = (n) => { const s = now_(); if (!s) return; begin(s.c.goal); _set.days = n; window.coachStart(); };
window.coachAgain = (how) => {
  const s = now_(); if (!s) return; const b = snap(), { c, gap } = s;
  c.back = Date.now(); c.judged = mondayOf(Date.now() - 7 * DAY);
  if (s.g.run) c.stepAt = Date.now();
  if (how === 'step') { c.step = stepBack(s.g.id, c.step, gap, longestLately()); note(c, 0, `Back after ${gap} days. Runs: ${stepSay(s.g, c.step)}.`); save(); cue('start'); again(); return toast(stepSay(s.g, c.step), { action: undoTo(b) }); }
  if (how === 'over') { state.goalProgram = { id: c.planId, startedAt: Date.now(), done: [], main: true }; c.startedAt = Date.now(); c.log = []; delete c.judged; delete c.stuck; }
  else { note(c, 0, `Back after ${gap} days${how === 'easy' ? ', starting with an easier week' : ''}.`); if (how === 'easy') setEasyWeek(true); }
  save(); cue('start'); again(); toast(how === 'over' ? 'Back to week 1' : how === 'easy' ? 'Fewer sets for seven days' : 'Carrying on', { action: undoTo(b) });
};
window.coachStage = (yes) => {
  const s = now_(); if (s?.ask?.type !== 'stage') return again(false); const b = snap(), { c, g, ask, plan } = s;
  c.tests.push({ v: ask.v, at: Date.now() }); c.test = ask.v;
  if (yes) { const built = buildPlan(g, optsOf(c)); savePlan({ ...plan, days: built.days.map((d) => ({ label: d.label, exercises: d.exercises.map(({ id, sets, reps, pair }) => ({ id, sets, reps, ...(pair ? { pair } : {}) })) })) }); note(c, 0, `New stage: ${stageOf(g, ask.v).say}`); }
  save(); cue(yes ? 'milestone' : 'select'); again(); toast(yes ? 'On to the next stage' : 'Noted. The plan stays', { action: undoTo(b) });
};
const stepSay = (g, i) => (isLong(g.id) ? `Long run of ${stepsOf(g.id)[i].long} min` : runText(RUN_STEPS[i]));
window.coachStep = (how) => {
  const s = now_(); if (!s?.g.run) return; const b = snap(), { c } = s; c.stepAt = Date.now();
  // Three runs at a step say how long someone can jog.
  if (s.ask?.type === 'step' && s.g.id === 'run5k' && RUN_STEPS[c.step || 0][0] > (c.test || 0)) { c.test = RUN_STEPS[c.step || 0][0]; c.tests.push({ v: c.test, at: Date.now() }); }
  if (how === 'next') { c.step = Math.min(stepsOf(s.g.id).length - 1, (c.step || 0) + 1); note(c, 0, `Runs: ${stepSay(s.g, c.step)}.`); }
  save(); cue(how === 'next' ? 'milestone' : 'select');
  if (daysTo(c.race, keyOf(Date.now())) <= 0) { delete c.race; save(); }
  if (['5k', '10k', 'half'].includes(how)) return window.rtPreset({ goal: 'distance', dist: how });
  again(); toast(how === 'next' ? stepSay(s.g, c.step) : 'The same three again', { action: undoTo(b) });
};
window.coachRun = (kind) => {
  const c = state.coach, i = c?.step || 0; if (!isLong(c?.goal)) return presetIntervals(runGoal(RUN_STEPS[i]));
  const w = weekOf(c); if (w.kind === 'race' && kind === 'long') return window.rtPreset({ goal: 'distance', dist: c.goal === 'runhalf' ? 'half' : '10k' });
  if (kind === 'fast') return presetIntervals(runGoal([w.fast[1], w.fast[2], w.fast[0]]));
  window.rtPreset({ goal: 'time', timeSec: (kind === 'long' ? w.long : w.easy) * 60 });
};
// From one distance to the other, with the answers already given.
window.coachRunTo = (id, test = null) => {
  if (!TARGET[id]) return; const c = state.coach, was = _set || c;
  const done = Math.max(0, ...runsSince(_cardio(), Date.now() - 30 * DAY).filter((e) => e.goal?.kind !== 'intervals').map((e) => Math.round(secsOf(e) / 60)));
  begin(id); Object.assign(_set, { days: DAY_CHOICES(coachGoal(id)).includes(was?.days) ? was.days : _set.days, ...(was?.minutes ? { minutes: was.minutes, kit: was.kit } : {}), test: test ?? Math.min(coachGoal(id).test.max, Math.max(c?.goal === 'run5k' ? RUN_STEPS[c.step || 0][0] : 0, done)) });
  cue('select'); again();
};
window.coachRace = () => sheet({ id: 'coach-race', title: 'The race', body: `<label class="gc-test"><b>What day is it?</b><span class="dim">The last two weeks before it get easier.</span><span class="gc-in"><input class="input" id="gc-day" type="date" min="${keyOf(Date.now())}" value="${state.coach?.race || ''}"></span></label>${state.coach?.race ? '<button class="set-link" onclick="coachRaceOff()">There is no race</button>' : ''}`, foot: '<button class="btn btn-fire btn-lg w100" onclick="coachRaceSave()">Save</button>' });
window.coachRaceSave = () => {
  const c = state.coach, v = document.getElementById('gc-day')?.value; if (!isLong(c?.goal)) return;
  if (!(daysTo(v, keyOf(Date.now())) >= 0)) { cue('error'); return toast('Pick a day from today on', { type: 'danger' }); }
  const b = snap(); c.race = v; save(); window.closeSheet('coach-race'); cue('select'); again(false); toast('Race day set', { action: undoTo(b) });
};
window.coachRaceOff = () => { const c = state.coach; if (!c?.race) return; const b = snap(); delete c.race; c.stepAt = Date.now(); save(); window.closeSheet('coach-race'); cue('select'); again(false); toast('No race day', { action: undoTo(b) }); };
window.coachResume = () => { const c = state.coach; if (!c || !planOf(c.planId)) return; const b = all_(); if (state.goalProgram) keepHeld(state.goalProgram); state.goalProgram = { id: c.planId, startedAt: Date.now(), done: [...(c.done || [])], main: true, ...(c.at ? { at: c.at } : {}) }; c.judged = mondayOf(Date.now() - 7 * DAY); c.back = Date.now(); note(c, 0, 'Picked up again.'); save(); cue('start'); again(); toast('Back on Today', { action: undoAll(b) }); };
window.coachRedo = (days = null) => { const c = state.coach; if (!c) return; const id = c.goal, d = days || c.days, was = { ...c }; state.coach = null; begin(id); Object.assign(_set, { days: DAY_CHOICES(coachGoal(id)).includes(d) ? d : _set.days, minutes: was.minutes, kit: was.kit, test: was.test }); state.coach = was; _redo = true; again(); };
window.coachNew = () => { _pick = null; _kind = 'muscle'; again(); };
window.coachChange = () => { window.closeSheet('coach-menu'); begin(state.coach.goal); again(); };
window.coachMenu = () => {
  const row = (t, n, call) => `<button class="pl-from" onclick="${call}"><span><b>${t}</b><small>${n}</small></span>${icon('chevron-right')}</button>`;
  sheet({ id: 'coach-menu', title: coachGoal(state.coach.goal).name, body: `
  ${row('Change days, time or equipment', 'You stay in the week you are in', 'coachChange()')}
  ${row('Edit the plan yourself', 'Swap, add or remove exercises', `closeSheet('coach-menu');planEdit('${state.coach.planId}')`)}
  ${row('Pick another goal', 'This one is kept, to go back to', "closeSheet('coach-menu');coachNew()")}
  ${row('Stop', 'Your workouts stay in your history', 'coachStop()')}` });
};
window.coachStop = () => {
  const c = state.coach; if (!c) return; window.closeSheet('coach-menu');
  const b = all_(); putAside(); save(); _kind = null; again();
  toast('Stopped', { action: undoAll(b) });
};
window.coachTest = () => {
  const c = state.coach, t = coachGoal(c?.goal)?.test; if (!t) return;
  sheet({ id: 'coach-test', title: 'Add a result', body: `<label class="gc-test"><b>${t.ask}</b><span class="dim">${t.how}</span><span class="gc-in"><input class="input" id="gc-new" type="number" inputmode="${t.unit === 'len' ? 'decimal' : 'numeric'}" min="0" max="${t.max}"> ${unitOf(t)}</span></label>`, foot: '<button class="btn btn-fire btn-lg w100" onclick="coachTestSave()">Save</button>' });
  setTimeout(() => document.getElementById('gc-new')?.focus(), 60);
};
window.coachTestSave = () => {
  const c = state.coach, g = coachGoal(c.goal), el = document.getElementById('gc-new'), v = testRead(g.test, el.value);
  if (v == null) { el.focus(); cue('error'); return toast('Type a number first', { type: 'danger' }); }
  const b = snap(), first = c.tests.length === 0, was = stageOf(g, c.test), up = c.test == null || (g.test.dir === 'down' ? v < c.test : v > c.test);
  c.tests.push({ v, at: Date.now() }); c.test = v;
  if (g.stages && stageOf(g, v) !== was) { const built = buildPlan(g, optsOf(c)); savePlan({ ...planOf(c.planId), days: built.days.map((d) => ({ label: d.label, exercises: d.exercises.map(({ id, sets, reps, pair }) => ({ id, sets, reps, ...(pair ? { pair } : {}) })) })) }); note(c, 0, `New stage: ${stageOf(g, v).say}`); }
  else freshReps(g, c, planOf(c.planId));
  save(); window.closeSheet('coach-test'); cue(up && !first ? 'milestone' : 'setDone'); again(false);
  toast(up && !first ? 'Better than last time' : 'Saved', { action: undoTo(b) });
};

// ── ON TODAY ────────────────────────────────────────────────────────────────
export function coachTodayHTML() {
  const s = now_();
  if (!s) {
    if (state.settings?.coachHint === false || state.goalProgram || state.p500?.status === 'active') return '';
    return `<section class="card nudge gc-hint"><div><h2>Working towards something?</h2><p>A muscle, a look, a first pull-up, a 5K. Pick one and get a plan built around it.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="navigate('coach')">See the goals</button><button class="sec-link" onclick="coachHide()">Not now</button></div></section>`;
  }
  const { g, c, gp, p, prog, week, planned, ask, runs, plan } = s, did = plan.days.filter((_, i) => (gp?.done || []).includes(sessionKey(p?.week, i))).length; if (!gp) return '';
  const got = weekSets(week, 0), aim = planSets(plan.days), m = g.kind !== 'ability' && g.focus[0];
  const nb = babyNow(), say = g.run && nb && !nb.pre ? 'Runs wait for now. Walks are plenty' : ask ? { week: 'Your week is done. See what changes', back: 'Welcome back. Choose how to start', stuck: 'One lift has stopped. See what to do', stage: 'You are past this stage', race: 'How was the race?', step: 'Three runs done. What next?', ran: `You ran ${g.name.slice(4)}`, done: 'You finished it' }[ask.type]
    : isLong(g.id) ? `${c.race ? (daysTo(c.race, keyOf(s.now)) ? `${plural(daysTo(c.race, keyOf(s.now)), 'day')} to the race` : 'Race day') : stepSay(g, c.step || 0)} · ${Object.values(weekTicks(weekOf(c), runs)).filter(Boolean).length} of 3 runs` : g.run ? `${runText(RUN_STEPS[c.step || 0])} · ${Math.min(3, runs.length)} of 3 runs` : `Week ${p.week} of ${prog.weeks} · ${did} of ${planned} sessions${m ? ` · ${Math.floor(got[m] || 0)} of ${Math.round(aim[m] || 0)} sets` : ''}`;
  return `<button class="card gc-today${ask ? ' is-ask' : ''}" onclick="navigate('coach')"><span class="gc-fig">${g.kind === 'ability' ? picture(g) : figure(g)}</span><span class="ex-row-main"><span class="ex-row-name">${g.name}</span><span class="ex-row-sub">${say}</span></span>${icon('chevron-right')}</button>`;
}
window.coachHide = () => { state.settings.coachHint = false; save(); window.refreshCurrentPage?.(); };
