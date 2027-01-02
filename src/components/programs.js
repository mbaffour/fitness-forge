// ═══════════════════════════════════════════
//   FITNESS FORGE — Programs
//   Train → Programs: the one you are on, or three that suit you, then all of
//   them as rows. One opens in a sheet: what it is for, its weeks, its sessions.
//   A person's own plans (my-plans.js) run through the same page.
// ═══════════════════════════════════════════

import { nowAt } from '../engine/zones.js';
import { state, save, clearMoves, setWhen, getOwnedItems, formatWeight, localDateStr } from '../store.js';
import { EXERCISES, EQUIP_ITEMS, goalsOf } from '../data/exercises.js';
import { PROGRAMS, PROGRAM_CATEGORIES, getProgram } from '../data/programs.js';
import { toast, pageHeader, sheet, icon, photoLayer } from './ui.js';
import { cue } from './feedback.js';
import { exThumbHTML, exPhotoURL } from './modal.js';
import { programProgress as progress, sessionKey, requiredItems, prescribedSession } from './program-tools.js';
import { plannedWorkload } from './program-visuals.js';
import { exListHTML, sessionStatsHTML, fitToday, fitNoteHTML, forLogger, load } from './session-view.js';
import { estMinutes } from '../engine/session-fit.js';
import { programProfile } from './program-coach.js';
import { WEEK, mondayOf, offOn, runDay, runDays } from '../engine/week-plan.js';
import { breakNow } from '../engine/checkin.js';
import { liftTrends } from '../engine/lifts.js';
import { dayChipsHTML } from './pages.js';
import { looseRow } from './when.js';

let _cats = new Set();        // categories, any number; none is all
let _query = '';
let _days = 'all';
let _available = false;
let _more = new Set();        // categories shown in full
let _view = null;             // the open sheet: { id, week, at }

const attr = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const FIRST = 5;
function trainingProfile() { return programProfile(state.profile || {}, state.bodyLog || []); }
// state.goalProgram = { id, startedAt, done: ['w1d0', 'w1d1', …], main }
function active() { return state.goalProgram || null; }

// Equipment the user is missing for a program.
function missingItems(prog) {
  const owned = new Set(getOwnedItems());
  return requiredItems(prog, EXERCISES).filter(i => !owned.has(i));
}
const ITEM_LABEL = Object.fromEntries(EQUIP_ITEMS.map((i) => [i.id, i.label.toLowerCase()]));
const needsText = (l) => (l.length ? `Needs ${l.slice(0, 2).map((i) => ITEM_LABEL[i] || i).join(l.length > 2 ? ', ' : ' and ')}${l.length > 2 ? ` and ${l.length - 2} more` : ''}` : '');
const minutesOf = (prog, week = 1) => { const l = prog.sessions.map((_, i) => estMinutes(prescribedSession(prog, i, week, trainingProfile()).exercises)); return Math.round(l.reduce((a, x) => a + x, 0) / Math.max(1, l.length) / 5) * 5; };
const factsOf = (prog) => `${plural(prog.weeks, 'week')}, ${prog.days} a week, ${minutesOf(prog)} min`;
// A movement of the program's own, with a photo: the one it is named after if
// there is one, else its first.
const stems = (t) => String(t).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !/^(the|and|day|first|base|builder|strength|week|for|your|full|body)$/.test(w)).map((w) => w.replace(/s$/, ''));
const coverOf = (prog) => {
  const ids = [...new Set(prog.sessions.flatMap((x) => x.exercises.map((e) => e.id)))].filter((k) => EXERCISES[k]), pics = ids.filter((k) => EXERCISES[k].imgKey), want = stems(prog.name);
  const hits = (k) => { const n = stems(EXERCISES[k].name); return want.filter((w) => n.includes(w)).length; };
  return pics.reduce((best, k) => (hits(k) > hits(best) ? k : best), pics[0]) || ids[0];
};
const thumb = (id) => (EXERCISES[id] ? exThumbHTML({ ...EXERCISES[id], id }) : `<span class="ex-thumb log-ic">${icon('calendar')}</span>`);

// ── THE ONE YOU ARE ON ──────────────────────────────────────────────────────
const isDone = (gp, w, i) => Array.isArray(gp?.done) && gp.done.includes(sessionKey(w, i));
const barHTML = (pct, label) => `<div class="pg-bar" role="progressbar" aria-label="${label}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>`;
function sessionToday(prog, i, week) {
  const s = prescribedSession(prog, i, week, trainingProfile());
  return { s, fit: fitToday(s.exercises, { grow: true, light: s.deload }) };
}
// ── ITS DAYS, AND HOW IT GOES ──
const startOf = (gp) => Number(gp?.startedAt) || Date.parse(gp?.startedAt) || 0;
export const daysOf = (gp, prog) => runDays(gp.on?.length === prog.sessions.length ? gp.on : prog.on, prog.sessions.length, (state.program?.splitDays || []).filter((d) => d?.type === 'strength').map((d) => WEEK.indexOf(d.day)), startOf(gp));
const runSessions = (gp) => (state.sessions || []).filter((s) => String(s?.workoutId || '').startsWith(`program-${gp.id}-`) && Date.parse(s.date) >= startOf(gp));
const dayWords = (gp, prog) => { const l = daysOf(gp, prog); return state.when?.loose ? `${l.length} a week, on any days` : l.length === 7 ? 'Every day' : l.map((d) => WEEK[d].slice(0, 3)).join(', '); };
const dateOf = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
// Each lift's best in the latest sessions of this run beside its first ones.
function soFarHTML(gp, title) {
  const say = (t) => { const s = t.diff > 0 ? '+' : t.diff < 0 ? '−' : '', v = Math.abs(t.diff); return !t.diff || (t.by === 'load' && !t.pct) ? 'Same' : t.by === 'band' ? ((t.diff > 0) === (t.now > 0) ? 'Stronger band' : 'Lighter band') : t.by === 'load' ? `${s}${Math.abs(t.pct)}%` : t.by === 'added' || t.by === 'carry' ? `${s}${formatWeight(v)}` : `${s}${Math.round(v)} ${t.by === 'sec' ? 's' : v === 1 ? 'rep' : 'reps'}`; };
  const l = liftTrends(runSessions(gp)).sort((a, b) => b.pct - a.pct).slice(0, 6); if (!l.length) return '';
  return `<h3 class="brief-h">${title}</h3><div class="pg-sofar">${l.map((t) => `<button class="log-row" onclick="openExDetail('${t.id}', null, 'yours')"><span class="ex-row-main"><span class="ex-row-name">${EXERCISES[t.id].name}</span><span class="ex-row-sub">Done ${t.times} times</span></span><span class="pg-up${t.diff > 0 && say(t) !== 'Same' ? ' is-up' : ''}">${say(t)}</span></button>`).join('')}</div><p class="dim fs13">Your latest sessions beside your first. A percentage is strength, worked out from weight and reps.</p>`;
}
// The run that was stopped or replaced before its end.
const held = () => { const h = state.heldProgram, prog = h && getProgram(h.id); if (!prog || h.id === active()?.id) return null; const p = progress(h, prog); return p.done && p.done < p.total ? { h, prog, p } : null; };
export const keepHeld = (gp) => { const prog = gp && getProgram(gp.id), p = prog && progress(gp, prog); if (p?.done && p.done < p.total && state.coach?.planId !== gp.id) state.heldProgram = gp; };
function heldHTML() {
  const x = held(); if (!x) return '';
  return `<section class="card list-card pg-held"><button class="log-row" onclick="programOpen('${x.prog.id}')">${thumb(coverOf(x.prog))}<span class="ex-row-main"><span class="ex-row-name">${x.prog.name}</span><span class="ex-row-sub">Stopped in week ${x.p.week} of ${x.prog.weeks}. Carry on when you like.</span></span>${icon('chevron-right')}</button></section>`;
}
const _snap = () => { const { goalProgram, heldProgram, when } = state; return () => { Object.assign(state, { goalProgram, heldProgram, when }); save(); rerender(); }; };
window.programCarryOn = () => {
  const x = held(), back = _snap(), was = active(); if (!x) return;
  window.closeSheet?.('program'); state.heldProgram = null; if (was) keepHeld(was);
  state.goalProgram = { ...x.h, main: true, back: Date.now() }; clearMoves('on'); save(); cue('start'); rerender(); window.scrollTo(0, 0);
  toast(`${x.prog.name}, week ${x.p.week}`, { action: { label: 'Undo', fn: back } });
};
let _on = null, _loose = false;
const daysBody = (n) => `${dayChipsHTML(_on.map((d) => WEEK[d]), 'runFlip')}<p class="keep-note" aria-live="polite">${_on.length === n ? 'Its sessions come in order, one on each of these days. One you miss waits for you.' : `Pick ${n} ${n === 1 ? 'day' : 'days'}. You have ${_on.length}.`}</p>${looseRow(_loose, 'runLoose()')}`;
window.runLoose = () => { _loose = !_loose; cue('select'); const n = getProgram(active()?.id)?.sessions.length, el = document.querySelector('#run-days .modal-body'); if (el && n) { el.innerHTML = daysBody(n); el.querySelector('.switch').focus({ preventScroll: true }); } };
window.runDaysSheet = () => {
  const gp = active(), prog = gp && getProgram(gp.id); if (!prog) return; _on = daysOf(gp, prog); _loose = !!state.when?.loose;
  sheet({ id: 'run-days', title: 'Days for this program', body: daysBody(prog.sessions.length), foot: '<button class="btn btn-fire btn-lg w100" onclick="runDaysSave()">Save</button>' });
};
window.runFlip = (name) => {
  const i = WEEK.indexOf(name), n = getProgram(active()?.id)?.sessions.length; if (i < 0 || !n) return;
  _on = _on.includes(i) ? _on.filter((d) => d !== i) : [..._on, i]; cue('select');
  const el = document.querySelector('#run-days .modal-body'); el.innerHTML = daysBody(n); el.querySelector(`[aria-label="${name}"]`).focus({ preventScroll: true });
  document.querySelector('#run-days .btn-fire').disabled = _on.length !== n;
};
window.runDaysSave = () => {
  const gp = active(), prog = gp && getProgram(gp.id); if (!prog || _on.length !== prog.sessions.length) return;
  const was = gp.on, when = state.when, same = daysOf(gp, prog).join() === [..._on].sort((a, b) => a - b).join(); if (!same) { gp.on = [..._on].sort((a, b) => a - b); clearMoves('on'); } setWhen({ loose: _loose }); window.closeSheet('run-days'); window.refreshCurrentPage?.();
  toast('Days changed', { action: { label: 'Undo', fn: () => { if (was) gp.on = was; else delete gp.on; state.when = when; save(); window.refreshCurrentPage?.(); } } });
};
// What finishing one, or a week of one, adds to the workout's summary.
export function runSayHTML(session) {
  const gp = active(), prog = gp && getProgram(gp.id), m = prog && String(session.workoutId || '').startsWith(`program-${prog.id}-`) && /-w(\d+)d\d+$/.exec(session.workoutId); if (!m) return '';
  const p = progress(gp, prog), w = Number(m[1]); if (!prog.sessions.every((_, i) => isDone(gp, w, i))) return '';
  return `<p class="sum-back">${p.done >= p.total ? `That was the last session of ${prog.name}. All ${p.total} are done.` : `Week ${w} of ${prog.weeks} of ${prog.name} is done.`}</p>`;
}
// Said once on Today when all of it is done. The coach says it for its own.
export function runDoneHTML() {
  const gp = active(), prog = gp?.main && !gp.seen && state.coach?.planId !== gp.id && getProgram(gp.id); if (!prog) return '';
  const p = progress(gp, prog); if (p.done < p.total) return '';
  return `<section class="card nudge" id="run-done"><div><h2>${prog.name} is done</h2><p>All ${p.total} sessions. Today is back to your weekly plan until you start something else.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="programSeen(true)">See how it went</button><button class="sec-link" onclick="programSeen()">Close</button></div></section>`;
}
window.programSeen = (go) => { const gp = active(); if (gp) { gp.seen = true; save(); } if (go) window.navigate('programs'); else window.refreshCurrentPage?.(); };
function activeHTML() {
  const gp = active(), prog = gp && getProgram(gp.id);
  if (!prog) return '';
  const p = progress(gp, prog), over = p.done >= p.total, next = over ? -1 : prog.sessions.findIndex((_, i) => !isDone(gp, p.week, i));
  const head = `<div class="pg-now-top"><div><h2>${prog.name}</h2><p>${over ? `All ${plural(p.total, 'session')} done` : `Week ${p.week} of ${prog.weeks}, ${plural(p.done, 'session')} done`}</p></div><button class="btn btn-secondary btn-sm" onclick="programOpen('${prog.id}')">See the plan</button></div>${barHTML(p.pct, 'Program completion')}${over ? '' : `<p class="pg-days">${dayWords(gp, prog)}<button class="sec-link" onclick="runDaysSheet()">Change days</button></p>`}`;
  const l = over ? runSessions(gp).map((s) => Date.parse(s.date)) : [];
  if (over) return `<section class="card pg-now">${head}<p class="pg-say">${l.length > 1 ? `From ${dateOf(Math.min(...l))} to ${dateOf(Math.max(...l))}. ` : ''}Go again from what you lift now, or pick something new below.</p>${soFarHTML(gp, 'How it went')}${prog.id === 'meet_prep' ? MEET_BTN : ''}<button class="btn btn-fire btn-lg w100" onclick="programStart('${prog.id}')">Start it again</button></section>`;
  const { s, fit } = sessionToday(prog, next, p.week), others = prog.sessions.map((x, i) => ({ x, i })).filter(({ i }) => i !== next);
  return `<section class="card pg-now">${head}
    <h3 class="pg-next">${s.label}<span>Next, session ${next + 1} of ${prog.sessions.length}${s.deload ? ', an easier week' : ''}</span></h3>
    ${sessionStatsHTML(fit.list)}${fitNoteHTML(fit)}
    ${window.document?.body.classList.contains('session-on') ? '<button class="btn btn-fire btn-lg w100" onclick="openWorkout()">Back to your workout</button>' : `<button class="btn btn-fire btn-lg w100" onclick="programStartSession(${next}, ${p.week})">Start workout</button>`}
    ${others.length ? `<div class="pg-week-list">${others.map(({ x, i }) => { const d = isDone(gp, p.week, i); return `<button class="log-row" onclick="programOpen('${prog.id}', ${i})"><span class="ex-row-main"><span class="ex-row-name">${x.label}</span><span class="ex-row-sub">${plural(prescribedSession(prog, i, p.week).exercises.length, 'exercise')}</span></span>${d ? '<span class="pg-tick" role="img" aria-label="Done">✓</span>' : icon('chevron-right')}</button>`; }).join('')}</div>` : ''}
  </section>`;
}

// What the logger is told about a session of a program, so that a page says the same weights.
export const runCtx = ({ prog, week, session }) => (prog.overload ? {
  programId: prog.id, programWeek: week, programDeload: session.deload, programProgression: prog.overload, programRestSeconds: prog.restSeconds,
} : null);
// ── FOR YOU ─────────────────────────────────────────────────────────────────
// The programs that serve each goal, best first. What someone has no kit for is
// passed over, and a beginner is only shown what a beginner can start.
const PICKS = {
  build_muscle: ['routine_upper_lower_4', 'routine_fullbody_3', 'routine_ppl_6', 'routine_db_4', 'bigger_legs', 'boulder_shoulders', 'personalized_home', 'foundation_db', 'bands_fullbody', 'foundation_floor'],
  lose_fat: ['lean_out', 'boxing_cond', 'kb_engine', 'routine_fullbody_3', 'routine_db_4', 'first_5k', 'hotel_20', 'lowimpact_floor', 'foundation_floor'],
  get_stronger: ['routine_strength_3', 'squat_5x5', 'bench_builder', 'deadlift_power', 'personalized_strength', 'kb_strength_base', 'foundation_db', 'first_pullup', 'first_pushup', 'foundation_floor'],
  general_fitness: ['routine_fullbody_3', 'first_5k', 'core_carry', 'kb_strength_base', 'routine_busy_2', 'foundation_db', 'foundation_floor', 'mobility_reset', 'hotel_20'],
  athletic: ['vertical_jump', 'sprint_speed', 'obstacle_race', 'boxing_cond', 'kb_engine', 'balance_floor', 'hotel_20', 'foundation_floor'],
};
const PICK_SAY = { build_muscle: 'Builds muscle', lose_fat: 'Keeps muscle while you lose fat', get_stronger: 'Builds strength', general_fitness: 'Good all-round training', athletic: 'For speed and power' };
const NEW_OK = new Set(['first_pullup', 'first_pushup', 'first_5k', 'hotel_20', 'foundation_floor', 'foundation_db', 'foundation_return']);
export function forYou(n = 3) {
  const pr = state.profile || {}, days = Number(pr.daysPerWeek) || 3, goals = goalsOf(pr).filter((g) => PICKS[g]), out = [], used = new Set();
  const can = (x) => x && !x.coach && x.id !== active()?.id && !used.has(x.id) && !missingItems(x).length && (pr.level !== 'beginner' || NEW_OK.has(x.id) || /^(beginner|adapts)/i.test(x.level || ''));
  const lists = (goals.length ? goals : ['general_fitness']).concat('general_fitness').map((g) => ({ g, l: PICKS[g].map((id, k) => ({ x: getProgram(id), at: k + Math.abs((getProgram(id)?.days || 3) - days) * 2 })).sort((a, b) => a.at - b.at) }));
  const mine = lists.slice(0, -1);
  for (let guard = 0; out.length < n && guard < 60; guard++) {
    const { g, l } = guard < 40 ? mine[guard % mine.length] : lists.at(-1), hit = l.find(({ x }) => can(x));
    if (!hit) continue;
    used.add(hit.x.id); out.push({ prog: hit.x, why: `${PICK_SAY[g]}${hit.x.days === days ? `, on your ${days} days a week` : getOwnedItems().length < 5 ? ', with the kit you have' : ''}` });
  }
  return out;
}
function forYouHTML() {
  const l = forYou(); if (!l.length) return '';
  return `<h2 class="sec-head">For you</h2><div class="pg-you">${l.map(({ prog, why }) => { const ex = EXERCISES[coverOf(prog)];
    return `<button class="pg-pick" onclick="programOpen('${prog.id}')"><span class="pg-pic">${ex?.imgKey ? photoLayer(exPhotoURL(ex)) : thumb(coverOf(prog))}</span><span class="pg-pick-b"><b>${prog.name}</b><span>${factsOf(prog)}</span><small>${why}</small></span></button>`; }).join('')}</div>`;
}

// They were all written for standing: followed from a chair, half of one or more is swapped.
const sitHTML = () => `<section class="card nudge" id="pg-sit"><div><h2>Written for standing</h2><p>These swap what does not fit a chair, often more than half of a workout. The coach writes plans for a chair from the start.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="navigate('coach')">See what the coach has</button></div></section>`;

// ── ALL OF THEM ─────────────────────────────────────────────────────────────
const rowHTML = (prog) => { if (prog.coach && active()?.id !== prog.id && held()?.prog.id !== prog.id) return `<button class="log-row" onclick="coachPick('${prog.coach}')">${thumb(coverOf(prog))}<span class="ex-row-main"><span class="ex-row-name">${prog.name}</span><span class="ex-row-sub">With the coach, from what you can do now</span></span>${icon('chevron-right')}</button>`; const miss = needsText(missingItems(prog));
  return `<button class="log-row" onclick="programOpen('${prog.id}')">${thumb(coverOf(prog))}<span class="ex-row-main"><span class="ex-row-name">${prog.name}</span><span class="ex-row-sub">${factsOf(prog)}</span>${miss ? `<span class="ex-row-sub">${miss}</span>` : ''}</span>${active()?.id === prog.id ? '<span class="tag">Yours now</span>' : icon('chevron-right')}</button>`; };
function filteredPrograms() {
  return PROGRAMS.filter(p => (!_cats.size || _cats.has(p.cat)) &&
    (_days === 'all' || p.days === Number(_days)) &&
    (!_available || missingItems(p).length === 0) &&
    (!_query || _query.split(/\s+/).every((w) => hay(p).includes(w))));
}
const _hay = new Map(), plain = (t) => String(t).toLowerCase().replace(/[-–/]/g, ' ');
const hay = (p) => { if (!_hay.has(p.id)) { const t = `${p.name} ${p.blurb} ${p.goal} ${p.cat} ${PROGRAM_CATEGORIES.find((c) => c.id === p.cat)?.label || ''}`; _hay.set(p.id, `${t.toLowerCase()} ${plain(t)} ${t.toLowerCase().replace(/[-\s]/g, '')}`); } return _hay.get(p.id); };
const narrowed = () => (_days !== 'all') + _available;
function catalogHTML() {
  const list = filteredPrograms(), whole = _query || _cats.size || narrowed();
  if (!list.length) return `<section class="card empty-next"><h2 class="ex-row-name">Nothing matches that</h2><p class="fs14">Try another word, or fewer filters.</p><button class="btn btn-secondary" onclick="programResetFilters()">Show every program</button></section>`;
  return `${whole ? `<p class="dim fs14 hist-count" role="status">${plural(list.length, 'program')}</p>` : ''}${PROGRAM_CATEGORIES.map((c) => {
    const l = list.filter((p) => p.cat === c.id).map((p) => [missingItems(p).length ? 1 : 0, p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p); if (!l.length) return '';
    const all = _query || _cats.has(c.id) || _more.has(c.id) || l.length <= FIRST;
    return `<section class="card list-card pg-cat"><h2>${c.label}</h2>${(all ? l : l.slice(0, FIRST)).map(rowHTML).join('')}${all ? '' : `<button class="pg-all" onclick="programMore('${c.id}')">See all ${l.length}</button>`}</section>`; }).join('')}`;
}
const filterBtn = () => `${icon('sliders-horizontal')}<span>Filters</span>${narrowed() ? `<b>${narrowed()}</b>` : ''}`;
const chosen = () => [_days !== 'all' && [`${_days} days a week`, "programDays('all')"], _available && ['Kit I have', 'programAvailable(false)']].filter(Boolean).map(([l, fn]) => `<button class="lib-on" onclick="${fn}" aria-label="Remove filter: ${l}">${l} ✕</button>`).join('');
const catChips = () => [{ id: 'all', label: 'All' }, ...PROGRAM_CATEGORIES].map((c) => { const on = c.id === 'all' ? !_cats.size : _cats.has(c.id); return `<button class="seg-btn${on ? ' active' : ''}" aria-pressed="${on}" onclick="programFilter('${c.id}')">${c.label}</button>`; }).join('');

const following = () => { const gp = active(), prog = gp && getProgram(gp.id), p = prog && progress(gp, prog); return !!p && p.done < p.total; };
export function renderPrograms() {
  return `${pageHeader('Programs')}
  ${activeHTML()}${heldHTML()}${state.profile?.seated ? sitHTML() : following() ? '' : forYouHTML()}
  <h2 class="sec-head">All programs</h2>
  <div class="lib-top"><input type="search" class="lib-search" id="pg-search" value="${attr(_query)}" placeholder="Search, like pull-up or 5K" aria-label="Search programs" autocomplete="off" autocapitalize="off" autocorrect="off" enterkeyhint="search" oninput="programSearch(this.value)"><button class="btn btn-secondary lib-filter-btn" id="pg-filter-btn" aria-haspopup="dialog" onclick="programFilters()">${filterBtn()}</button></div>
  <div class="chip-line" id="pg-cats" role="group" aria-label="Kind of program">${catChips()}</div>
  <div class="pg-on" id="pg-on">${chosen()}</div>
  <div id="pg-results">${catalogHTML()}</div>`;
}
function rerender() {
  const el = document.getElementById('page-programs');
  if (el) el.innerHTML = renderPrograms();
}
// The list alone, so the search box keeps the keyboard and the page its place.
function redrawList() {
  const put = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; }, row = document.getElementById('pg-cats'), x = row?.scrollLeft || 0;
  put('pg-results', catalogHTML()); put('pg-on', chosen()); put('pg-filter-btn', filterBtn()); put('pg-cats', catChips()); if (row) row.scrollLeft = x;
  const go = document.getElementById('pg-go'); if (go) go.textContent = showText();
  const b = document.querySelector('#pg-filters .modal-body'); if (b) b.innerHTML = filtersBody();
}
const showText = () => { const n = filteredPrograms().length; return n ? `Show ${plural(n, 'program')}` : 'Nothing matches'; };
const filtersBody = () => `<h3 class="brief-h">Days a week</h3><div class="snd-chips" role="group" aria-label="Days a week">${['all', '2', '3', '4', '6'].map((d) => `<button class="seg-btn${_days === d ? ' active' : ''}" aria-pressed="${_days === d}" onclick="programDays('${d}')">${d === 'all' ? 'Any' : d}</button>`).join('')}</div>
  <div class="snd-row pg-kit"><div><div class="snd-name">Only what I have kit for</div><div class="snd-note">Goes by the gym picked in Settings, under Equipment</div></div><button class="switch" role="switch" aria-checked="${_available}" aria-label="Only what I have kit for" onclick="programAvailable(${!_available})"><i></i></button></div>`;
window.programFilters = () => sheet({ id: 'pg-filters', title: 'Filters', body: filtersBody(), foot: `<button class="btn btn-fire btn-lg w100" id="pg-go" onclick="closeSheet('pg-filters')">${showText()}</button>` });
const keepFocus = (fn) => { const at = document.activeElement?.getAttribute?.('onclick'); fn(); if (at) [...document.querySelectorAll('.sheet button, #page-programs button')].find((x) => x.getAttribute('onclick') === at)?.focus({ preventScroll: true }); };
window.programSearch = (value) => { _query = String(value || '').slice(0, 60).trim().toLowerCase(); redrawList(); };
window.programDays = (value) => { _days = value; cue('select'); keepFocus(redrawList); };
window.programAvailable = (value) => { _available = !!value; cue('select'); redrawList(); document.querySelector('#pg-filters .switch')?.focus({ preventScroll: true }); };
window.programFilter = (cat) => { if (cat === 'all') _cats.clear(); else if (!_cats.delete(cat)) _cats.add(cat); keepFocus(redrawList); };
window.programMore = (cat) => { _more.add(cat); redrawList(); };
window.programResetFilters = () => { _query = ''; _days = 'all'; _available = false; _cats.clear(); rerender(); };

// ── ONE PROGRAM ─────────────────────────────────────────────────────────────
const easyWeeks = (prog) => Array.from({ length: prog.weeks }, (_, i) => i + 1).filter((w) => prescribedSession(prog, 0, w).deload);
const andList = (l) => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
function weekSay(prog, w) {
  const sets = plannedWorkload(prog, EXERCISES, trainingProfile(), w).sets, easy = easyWeeks(prog);
  return `Week ${w}: ${plural(sets, 'set')}${easy.includes(w) ? '. An easier week: about half the sets, the same weights' : ''}.${!easy.length || easy.includes(w) ? '' : ` ${easy.length > 1 ? 'Weeks' : 'Week'} ${andList(easy)} ${easy.length > 1 ? 'are' : 'is'} easier.`}`;
}
const MEET_BTN = '<button class="btn btn-secondary w100 pg-meet" onclick="meetOpen()">Plan the meet day</button>';
function programBody(prog) {
  const gp = active()?.id === prog.id ? active() : null, p = gp && progress(gp, prog), w = _view.week, miss = missingItems(prog), pr = trainingProfile();
  const sess = prog.sessions.map((_, i) => {
    const now = gp && w === p.week, { s, fit } = now ? sessionToday(prog, i, w) : (() => { const x = prescribedSession(prog, i, w, pr); return { s: x, fit: fitToday(x.exercises, { plan: true }) }; })();
    const done = gp && isDone(gp, w, i);
    return `<details class="gc-day" ${_view.at === i ? 'open' : ''} ontoggle="programAt(${i}, this.open)"><summary><span><b>${done ? '<span class="pg-tick">✓</span> ' : ''}${s.label}</b><small>${plural(fit.list.length, 'exercise')}, ${estMinutes(fit.list)} min</small></span>${icon('chevron-right')}</summary>
      ${done ? `<div class="saved-acts"><button class="sec-link" onclick="programUndoSession(${i}, ${w})">Mark as not done</button></div>` : gp && w <= p.week ? `<button class="btn btn-secondary w100" onclick="programStartSession(${i}, ${w})">Start ${s.label}</button>` : ''}
      ${now && !done ? fitNoteHTML(fit) : ''}${exListHTML(fit.list, done ? undefined : load(runCtx({ prog, week: w, session: s })))}</details>`; }).join('');
  const other = !gp && active() && getProgram(active().id), op = other && progress(active(), other);
  const miles = (prog.milestones || []).map((m, i) => {
    const [, wk, text] = /^\s*Week\s+(\d+)\s*[—–:-]\s*(.*)$/i.exec(m) || [null, Math.round(((i + 1) / prog.milestones.length) * prog.weeks), m];
    return `<li><span>Week ${wk}</span>${text ? text[0].toUpperCase() + text.slice(1) : ''}</li>`; }).join('');
  const est = prog.personalized ? (pr.weight ? `First weights come from your bodyweight, ${formatWeight(pr.weight)}, and are light on purpose. Put them right after your first set.` : 'Add your weight on Body & Metrics and the app can suggest a first load. Until then, start comfortably light.') : '';
  return `${op && op.done < op.total ? `<p class="keep-note pg-other">You are in week ${op.week} of ${other.name}. Starting this takes its place on Today. You can carry on with it later.</p>` : ''}${prog.blurb ? `<p class="pg-lead">${prog.blurb}</p>` : ''}
  ${prog.goal ? `<p class="pg-aim"><b>What it is for</b>${prog.goal}</p>` : ''}
  <p class="pg-aim"><b>What it takes</b>${factsOf(prog)}${miss.length ? `. ${needsText(miss)}, which you have not listed` : ''}</p>
  ${prog.id === 'meet_prep' ? MEET_BTN : ''}${gp ? soFarHTML(gp, 'Since you started') : ''}
  <h3 class="brief-h">Weeks</h3><div class="chip-line pg-weeks" role="group" aria-label="Weeks">${Array.from({ length: prog.weeks }, (_, i) => i + 1).map((n) => { const past = gp && (n < p.week || p.done >= p.total); return `<button class="seg-btn${n === w ? ' active' : ''}" aria-pressed="${n === w}" aria-label="Week ${n}${past ? ', done' : ''}" onclick="programViewWeek(${n})">${past ? '✓ ' : ''}${n}</button>`; }).join('')}</div>
  <p class="dim fs14 pg-week-say">${weekSay(prog, w)}</p>
  <h3 class="brief-h">Sessions</h3><div class="pg-sessions">${sess}</div>
  ${miles ? `<h3 class="brief-h">What to aim for</h3><ul class="pg-miles">${miles}</ul>` : ''}
  <h3 class="brief-h">How it progresses</h3><div class="pg-how">${[prog.progression, prog.schedule, est, 'Warm up for five minutes and with lighter sets. Stop with about two reps left, and leave a rest day between hard sessions.'].filter(Boolean).map((t) => `<p>${t}</p>`).join('')}</div>
  ${gp ? `<div class="snd-row pg-lead-on"><div><div class="snd-name">Lead with this on Today</div><div class="snd-note">Its next session, in place of your weekly schedule</div></div><button class="switch" role="switch" aria-checked="${!!gp.main}" aria-label="Lead with this on Today" onclick="programMain()"><i></i></button></div>${p.done < p.total ? '<button class="btn btn-secondary btn-lg w100 pg-cal" onclick="calOpen(\'program\')">Add to calendar</button>' : ''}<button class="quiet-danger" onclick="programQuit()">Stop this program</button>` : ''}`;
}
function programFoot(prog) {
  const gp = active()?.id === prog.id ? active() : null, p = gp && progress(gp, prog), next = gp && p.done < p.total ? prog.sessions.findIndex((_, i) => !isDone(gp, p.week, i)) : -1;
  const own = prog.own ? `<button class="btn btn-secondary btn-lg" onclick="programMine('${prog.id}')">Edit</button>` : `<button class="btn btn-secondary btn-lg" onclick="programMine('${prog.id}')">Make it mine</button>`;
  const h = !gp && held(); if (h && h.prog.id === prog.id) return `<div class="sure-acts"><button class="btn btn-secondary btn-lg" onclick="programStart('${prog.id}')">Start again</button><button class="btn btn-fire btn-lg" onclick="programCarryOn()">Carry on, week ${h.p.week}</button></div>`;
  return `<div class="sure-acts">${own}<button class="btn btn-fire btn-lg" onclick="${next >= 0 ? `programStartSession(${next}, ${p.week})` : `programStart('${prog.id}')`}">${next >= 0 ? 'Start workout' : gp ? 'Start again' : 'Start program'}</button></div>`;
}
window.programOpen = (id, at = null, week = 0) => {
  const prog = getProgram(id); if (!prog) return;
  const gp = active()?.id === id ? active() : null;
  _view = { id, week: week >= 1 && week <= prog.weeks ? week : gp ? progress(gp, prog).week : 1, at };
  const el = sheet({ id: 'program', title: prog.name, width: 620, body: programBody(prog), foot: programFoot(prog), onClose: () => { _view = null; } });
  const on = el.querySelector('.pg-weeks .active'); if (on) on.parentElement.scrollLeft = on.offsetLeft - on.parentElement.clientWidth / 2;
  if (at != null) el.querySelectorAll('.gc-day')[at]?.scrollIntoView({ block: 'start' });
};
function redrawSheet() {
  const el = document.getElementById('program'), prog = _view && getProgram(_view.id); if (!el || !prog) return;
  const b = el.querySelector('.modal-body'), y = b.scrollTop, x = el.querySelector('.pg-weeks')?.scrollLeft || 0;
  keepFocus(() => { b.innerHTML = programBody(prog); el.querySelector('.sheet-foot').innerHTML = programFoot(prog); });
  b.scrollTop = y; el.querySelector('.pg-weeks').scrollLeft = x;
}
window.programAt = (i, on) => { if (_view) { if (on) _view.at = i; else if (_view.at === i) _view.at = null; } };
window.programViewWeek = (week) => { if (!_view) return; _view.week = week; cue('select'); redrawSheet(); };
window.programMine = (id) => { window.closeSheet('program'); if (getProgram(id)?.own) window.planEdit(id); else window.planFrom(id); };

// ── HANDLERS ─────────────────────────────────────────────────────────────────
window.programStart = (id) => {
  const prog = getProgram(id), was = state.goalProgram, back = _snap();
  if (!prog) return;
  window.closeSheet?.('program');
  if (state.heldProgram?.id === id) state.heldProgram = null;
  if (was && was.id !== id) keepHeld(was);
  state.goalProgram = { id, startedAt: Date.now(), done: [], main: true }; clearMoves('on');
  save(); cue('start');
  rerender(); window.scrollTo(0, 0);
  const old = was && getProgram(was.id);
  toast(`${prog.name} started`, old ? { action: { label: 'Undo', fn: back } } : {});
};
window.programQuit = () => {
  const was = state.goalProgram, back = _snap(); if (!was) return;
  keepHeld(was);
  window.closeSheet?.('program');
  state.goalProgram = null;
  save(); rerender();
  toast('Program stopped', { action: { label: 'Undo', fn: back } });
};
window.programMain = () => { const gp = active(); if (!gp) return; gp.main = !gp.main; save(); cue('select'); redrawSheet(); };
// The last three days before a race (`coach.race`), and the day itself, are for
// resting: the strength days beside the runs wait, and owe nothing.
const _race = (gp) => { const c = state.coach, d = c?.race && c.planId === gp.id ? Math.round((Date.parse(`${c.race}T12:00Z`) - Date.parse(`${localDateStr()}T12:00Z`)) / 864e5) : -1; return d >= 0 ? d : null; };
const _whenOf = (gp) => { const d = _race(gp); if (d == null) return state.when; const a = new Date(`${state.coach.race}T12:00:00`); a.setDate(a.getDate() - 3); return { ...(state.when || {}), off: [...(state.when?.off || []), { from: localDateStr(a), to: state.coach.race, items: null }] }; };
// The next session to do, for Today.
export function nextSession() {
  const gp = active(), prog = gp?.main && getProgram(gp.id); if (!prog) return null;
  const p = progress(gp, prog); if (p.done >= p.total) return null;
  const i = prog.sessions.findIndex((_, k) => !isDone(gp, p.week, k)); if (i < 0) return null;
  const s = prescribedSession(prog, i, p.week, trainingProfile());
  const on = daysOf(gp, prog), since = Math.max(startOf(gp), Number(gp.back) || 0, breakNow(state.sessions)?.since || 0);
  const day = runDay({ on, since, when: _whenOf(gp), done: runSessions(gp).map((x) => localDateStr(x.date)) }), d = _race(gp); if (!offOn(state.when, localDateStr())) { delete day.off; delete day.away; }
  return { ...day, ...(d != null && d <= 3 ? { race: d } : {}), on, prog, week: p.week, index: i, of: prog.sessions.length, session: s, fit: fitToday(s.exercises, { grow: true, light: s.deload }) };
}

// Its days for the sheet that moves one.
export const runNow = () => { const n = nextSession(); return n && { on: n.on, doneToday: runSessions(active()).some((x) => localDateStr(x.date) === localDateStr()) }; };
// This week and the next as they will fall: sessions in order on the days left.
export function runWeeks() {
  const nx = nextSession(); if (!nx) return null;
  const gp = active(), { prog } = nx, when = state.when, mon = mondayOf(nowAt()), by = new Map(runSessions(gp).map((s) => [localDateStr(s.date), s])), queue = [];
  for (let w = nx.week; w <= prog.weeks; w++) prog.sessions.forEach((_, i) => { if (!isDone(gp, w, i)) queue.push({ w, i }); });
  const key = (m, i) => { const d = new Date(`${m}T12:00:00`); d.setDate(d.getDate() + i); return localDateStr(d); }, m2 = key(mon, 7);
  const item = (k) => { const q = queue.shift(); if (!q) return null; const s = prescribedSession(prog, q.i, q.w, trainingProfile()), there = k ? offOn(when, k)?.items || null : null, list = fitToday(s.exercises, { plan: true, there }).list; return { ...q, label: s.label, facts: `${plural(list.length, 'exercise')}, ${estMinutes(list)} min` }; };
  if (nx.loose) return { nx, loose: true, weeks: [[...[...by].filter(([k]) => k >= mon).map(([k, s]) => ({ key: k, done: s })), ...Array.from({ length: nx.left }, () => ({ item: item() })).filter((x) => x.item)], Array.from({ length: nx.on.length }, () => ({ item: item() })).filter((x) => x.item)] };
  const far = _whenOf(gp), on2 = when?.weeks?.[m2]?.on || nx.on, week = (m, days) => WEEK.map((_, i) => { const k = key(m, i), done = by.get(k); return { key: k, done, off: offOn(when, k), item: !done && days(k, i) ? item(k) : null }; });
  return { nx, weeks: [week(mon, (k) => nx.days.includes(k)), week(m2, (k, i) => on2.includes(i) && !(offOn(far, k) && !offOn(far, k).items))] };
}

window.programStartSession = (idx, week = null) => {
  const gp = active();
  const prog = gp && getProgram(gp.id);
  if (!prog) return;
  const p = progress(gp, prog);
  if (p.done >= p.total) return;
  const viewWeek = Math.min(p.week, Math.max(1, Number(week) || p.week));
  const sess = prescribedSession(prog, idx, viewWeek, trainingProfile());
  if (!sess) return;
  const exercises = forLogger(fitToday(sess.exercises, { grow: true, light: sess.deload }).list);
  window.closeSheet?.('program');
  // Progress is earned only when working sets are saved.
  const key = sessionKey(viewWeek, idx);
  window.startActiveWorkout(`program-${prog.id}-${key}`, `${prog.name} · ${sess.label}`, exercises, 'strength', runCtx({ prog, week: viewWeek, session: sess }));
};

window.programUndoSession = (idx, week = null) => {
  const gp = active();
  const prog = gp && getProgram(gp.id);
  if (!prog) return;
  const p = progress(gp, prog);
  const key = sessionKey(Number(week) || p.week, idx);
  const was = Array.isArray(gp.done) ? gp.done : [];
  gp.done = was.filter(k => k !== key);
  save(); rerender(); redrawSheet();
  toast('Marked as not done', { action: { label: 'Undo', fn: () => { gp.done = was; save(); rerender(); redrawSheet(); } } });
};
