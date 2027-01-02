// ═══════════════════════════════════════════
//   FITNESS FORGE — App State
//   All user data comes from onboarding quiz
//   or manual builder. Zero hardcoded values.
// ═══════════════════════════════════════════

import { EXERCISES, upsertExercise, removeExercise, EQUIP_ITEMS, goalsOf, setExercisePrefs, setHurtTest, setSoft, regionOf, helpedMove, bandMove } from './data/exercises.js';
import { cleanHurts, hurtTest } from './engine/hurts.js';
import { babyAt, babyWhy, cleanBaby, keyPlus } from './engine/baby.js';
import { cleanHealth, bonesWhy, waitsFast } from './engine/health.js';
import { cleanHeart, cleanBins } from './engine/heart.js';
import { cleanSeated, seatedWhy, setSeat } from './engine/seated.js';
import { calcMacros, calcBMR, calcTDEE, whyNoDeficit, leastGoal, proteinFor, cleanOwn, leastKcal, withOwn, ownOn, meanGoal } from './engine/bmr.js';
import { learnBurn, stepBurn, useBurn, cleanBurn, BURN } from './engine/energy.js';
import { sanitizeP500, syncLog } from './engine/project500.js';
import { setOwnPlans } from './data/programs.js';
import { startWeek, phaseOfWeek, firstWeekOf, mondayOf, advance, arrange, moveWorkouts, cleanWhen, offOn, addOff } from './engine/week-plan.js';
import { setLoadUnit, setEased, setOwnRack, setBandsOwned, estimateOneRepMax } from './engine/overload.js';
import { recordFrom, recordsIn, liftLog, splitOff } from './engine/lifts.js';
import { newLifts } from './engine/csv-workouts.js';
import { cleanGear, cleanPool, gearFor, inWorkouts, kindOf, pastList, waterFar, waterPace } from './engine/past.js';
import { cleanCoach, cleanPast } from './engine/coach.js';
import { getFeat, setOwn } from './data/challenges.js';
import { cleanPlay, cleanPlayed } from './engine/games.js';
import { TRAILS } from './data/trails.js';
import { settlePairs } from './engine/session-fit.js';
import { cleanFeel } from './engine/checkin.js';
import { cleanMeet } from './engine/meet.js';
import { cleanCycle } from './engine/cycle.js';
import { cleanDawn, holds, quiet } from './engine/dawn.js';
import { cleanHabits } from './engine/habits.js';
import { cleanQuick } from './engine/arcade.js';
import { bestFrom, cleanBests, cleanDone, cleanOwnFeats, cleanTotals } from './engine/feats.js';
import { cleanPlates, cleanSizes, cleanWeights } from './engine/plates.js';
import { wasAt, here, cleanZones, noteZone, setZones, zoneNow, nowAt, startAt, cleanStarts, noteStart, setStarts } from './engine/zones.js';

const KEY = 'fitness_forge_v1';

// Declared up here, not beside the metric functions that use them: the boot
// scrub below runs at module evaluation and calls those (hoisted) functions,
// and a `const` declared further down is still in its temporal dead zone then.
// That exact ReferenceError once disabled the scrub silently (v3.35).
const METRIC_DIRS = new Set(['up', 'down', 'none']);
const METRIC_LOG_MAX = 5000;
const PLANS_MAX = 20;
const _idSeq = { n: 0 };

const defaultState = {
  onboarded:    false,
  profile:      null,   // set after quiz
  program:      null,   // generated or manual
  currentPhase: 1,
  currentWeek:  1,
  workoutLog:   [],     // [{ id, date, day, label, phase, week, completed, notes, sessionId?, totalVolume?, duration? }]
  sessions:     [],     // per-set workout logs
  cardioLog:    [],     // cardio entries
  nutritionLog: [],     // one object per day
  bodyLog:      [],     // weight + measurement check-ins
  achievements: [],     // unlocked achievements
  prs:          {},     // { exId: { weight, reps, date, e1rm } }
  streak:       { current: 0, longest: 0, lastSessionDate: null },
  settings:     { weightUnit: 'lbs', distanceUnit: 'miles', restSeconds: 90, theme: 'heat', sound: true, haptics: true, restNotify: false, tourDone: false, progression: 'double', autoWarmup: true },
  // ── v2.7 additions ──
  fastingLog:  [],      // [{ id, date, protocol, plannedHours, startTime, endTime, actualHours, completed }]
  activeFast:  null,    // { startTime: ISO, protocol: '16:8', plannedHours: 16 } | null
  sleepLog:    [],      // [{ id, date, bedtime, wakeTime, durationHours, quality, feeling, notes, score }]
  activityLog: [],      // [{ id, date, type, durationMin, intensity, met, calories, distance, hr, notes }]
  // ── v2.8 additions ──
  hiitState: {
    currentWeek:        0,
    completedWorkouts:  {},
    completedExercises: {},
    totalMins:          0,
    streak:             0,
    lastWorkoutDate:    null,
    logs:               [],
    migrated:           false,
  },
  // ── v2.9 additions ──
  overloadState: { nextVariant: 0 },   // rotating A(0) → B(1) → C(2) index for Overload mode
  // ── v3.0 additions ──
  gymProfiles:  [],     // [{ id, name, items:[itemId,...] }] — saved equipment setups
  activeGymId:  null,   // id of the active gym profile (Fitbod-style)
  // ── v3.4 additions ──
  customExercises: {},  // { id: {name, muscle, groups[], equip[], type, diff, requires[]} } — user-created
  // ── v3.8 additions ──
  bodyMapTray: [],      // exercises stacked from the Body Map trainer, pending "Start session"
  goalProgram: null,    // { id, startedAt, done:[], main, on:[0–6] days, back: ms it was taken up again, seen } — the program being followed
  heldProgram: null,    // the last one stopped or replaced before its end, to carry on with
  bodyMapSel:  [],      // muscle-group ids currently targeted on the Body Map
  challenge:   null,    // { id, startedAt, best, k, log, part }: the daily challenge being done (engine/challenge.js)
  challengesPast: [],   // the ones finished or stopped, newest first: { id, at, over, best, after, log }
  // ── v3.37 additions ──
  metricDefs:  {},      // { m_id: { name, unit, dir:'up'|'down'|'none', decimals } } — user-defined metrics
  metricLog:   [],      // [{ id, metric, value, date }] — values logged against metricDefs
  // ── v3.38 additions ──
  gamify:      { seen: null },  // what the celebration layer has already shown (XP itself is derived, never stored)
  // ── v3.42 additions ──
  // ── v3.57 additions ──
  exPrefs:     {},    // { exId: 'more'|'less'|'never' }, what the person wants suggested
  exRest:      {},    // { exId: seconds to rest after it }, when not the usual
  exNotes:     {},    // { exId: text }, shown every time that exercise comes up
  habits: [],         // [{ id, name, since, days: [ISO, newest first] }], 12 at most (engine/habits.js)
  cycle: null,        // periods: { log: [{ from, to? }], guess, told? } (engine/cycle.js)
  meet: null,         // a powerlifting meet being planned or under way (engine/meet.js)
  mates: [],          // [{ name, at, last: { exId: { w, r } | { s } } }], who they train with (mate.js)
  savedWorkouts: [],  // [{ id, name, exercises:[{ id, sets, reps }] }]
  meals:       [],    // [{ id, name, meal, items:[{ name, calories, protein, carbs, fat }], serves?, grams? }], foods logged together in one tap; with `serves` a recipe, logged as one portion
  burn:        null,  // { kcal|null, at, no }: what they burn in a day, learned from food and weight (engine/energy.js); read with burnNow()
  hurts:       {},    // { knee: { t, level: 1|2, ok: [exId] } }: what is sore, and what is left out for it (engine/hurts.js)
  eased:       {},    // { exId: ms }: a stuck lift started again 10% lighter, until it has been done since
  recoveryAdj: {},    // { muscle: { t: ms, to: 'sore'|'fresh' } }, the person's own word
  todayMods:   null,  // { date, minutes, place, items, supersets, pick, short, was }, for one day only
  // ── v3.91 ──
  when:        null,  // { weeks, off, loose, none }: weeks that differ, time away, no fixed days, no plan to lift; put right by cleanWhen() in engine/week-plan.js, written with setWhen()
  // ── v3.59 additions ──
  coach:       null,  // what the person is working towards: see engine/coach.js
  coachPast:   [],    // goals put aside or finished, 12 at most
  gear:        [],    // shoes and bikes: see cleanGear() in engine/past.js
  people:      [],   // [{ id, name, note, plan, log: [{ at, name, min, note?, feel?, ex: [{ id, name?, sets }] }] }], people they train (people.js)
  myPlans:     [],    // [{ id:'my_…', name, weeks, easyEvery, progress, rest, days:[{ label, exercises:[{ id, sets, reps, pair? }] }] }]
  play:        null,  // games, bingo and the long walk: cleanPlay() in engine/games.js
  dayStart:    [],    // when their day begins: [{ t, h }], from that day on (engine/zones.js)
  zones:       [],    // where the phone was, and since when: [{ t, z }] (engine/zones.js)
  dawn:        null,  // fasting from dawn to sunset: { from, to, t: { day: [dawn, sunset] }, skip, how } (engine/dawn.js)
  easyWeek:    null,  // { from, until } in ms: an easier week the person took
  p500:        null,  // Project 500 — program, tests, log, readiness (engine/project500.js; sanitised on load)
};

// A deep copy. `{ ...defaultState }` shared every array and nested object with
// defaultState itself, so a first-run user's workouts were pushed INTO the
// defaults — and "Reset All Data" then restored the same arrays, still full.
function freshState() { return JSON.parse(JSON.stringify(defaultState)); }

export const state = (() => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Merge with defaultState so new keys are always present
      // Coerce every collection to the shape the app expects. The merge below
      // fills in MISSING keys, but a key present with the wrong type sailed
      // through: a `nutritionLog` saved as an object threw
      // `.find is not a function` during shell construction, so whole pages
      // were never created at all — a blank app, not just a blank page.
      const arr = (v) => (Array.isArray(v) ? v.filter((x) => x != null) : []);
      const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
      for (const k of ['workoutLog', 'sessions', 'cardioLog', 'nutritionLog', 'bodyLog',
                       'achievements', 'fastingLog', 'sleepLog', 'activityLog',
                       'gymProfiles', 'bodyMapTray', 'bodyMapSel', 'metricLog', 'savedWorkouts', 'mates', 'people', 'myPlans', 'gear', 'meals', 'challengesPast', 'coachPast']) {
        parsed[k] = arr(parsed[k]);
      }
      for (const k of ['prs', 'customExercises', 'metricDefs', 'gamify', 'exPrefs', 'exNotes', 'exRest', 'recoveryAdj', 'eased', 'hurts']) parsed[k] = obj(parsed[k]);

      return {
        ...defaultState,
        ...parsed,
        streak:    { ...defaultState.streak,    ...(parsed.streak    || {}) },
        settings:  { ...defaultState.settings,  ...(parsed.settings  || {}) },
        prs:       parsed.prs,
        hiitState: { ...defaultState.hiitState, ...(parsed.hiitState || {}) },
        overloadState: { ...defaultState.overloadState, ...(parsed.overloadState || {}) },
        gymProfiles: parsed.gymProfiles,
        activeGymId: parsed.activeGymId ?? null,
        customExercises: parsed.customExercises,
        bodyMapTray: parsed.bodyMapTray,
        goalProgram: parsed.goalProgram ?? null,
        heldProgram: parsed.heldProgram ?? null,
        bodyMapSel: parsed.bodyMapSel,
        challenge: parsed.challenge ?? null,
        metricDefs: parsed.metricDefs,
        gamify: parsed.gamify,
        metricLog: parsed.metricLog,
        p500: sanitizeP500(parsed.p500),
      };
    }
    return freshState();
  } catch {
    return freshState();
  }
})();
state.dayStart = cleanStarts(state.dayStart); setStarts(state.dayStart);
// Before anything reads a date. `zones` only grows when the phone is somewhere
// with another clock.
let _moved = false; { const had = cleanZones(state.zones), l = noteZone(had, zoneNow(), Date.now()); _moved = had.length > 0 && l !== had; state.zones = l; setZones(l); }
/** Looked at whenever the app is opened: true when the phone has moved to another clock. */
export function noteWhere() {
  const l = noteZone(state.zones || [], zoneNow(), Date.now()); if (l === state.zones && !_moved) return false;
  _moved = false; state.zones = l; setZones(l); save(); return true;
}

/** The hour their day begins, 0 to 12. */
export const dayBegins = () => startAt(Date.now());
/** From today on. What was eaten since midnight goes along to the day it then is. → undo */
export function setDayBegins(h) {
  const was = state.dayStart, food = JSON.stringify(state.nutritionLog), old = localDateStr();
  state.dayStart = noteStart(was, h, Date.now()); setStarts(state.dayStart); const is = localDateStr();
  const from = is < old && state.nutritionLog.find((d) => d?.date === old);
  if (from) { for (const e of from.entries || []) _insertFood(is, e); const w = Number(from.water) || 0; if (w) _foodDay(is).water = (Number(_foodDay(is).water) || 0) + w; state.nutritionLog = state.nutritionLog.filter((d) => d !== from); }
  save(); return () => { state.dayStart = was; setStarts(was); state.nutritionLog = JSON.parse(food); save(); };
}

// Persist. Returns false when the write did not land.
//
// This used to be `try { ... } catch {}` — every failure swallowed. When
// localStorage is full the workout you just finished is silently dropped while
// the summary still reads "✓ SAVED TO YOUR LOG", and it is gone on reload.
// Silent data loss is the worst outcome this app can produce, so a failed
// write is now reported: callers get `false`, and a `forge:save-failed` event
// lets the shell warn the user without store.js having to import any UI.
let _lastSaveOk = true;

// Project 500 counts runs, swims and matches by itself, and waits while someone
// is away: done here, so it holds however they were logged, changed or deleted.
function _p500() {
  const p = state.p500; if (!p || !['active', 'paused'].includes(p.status)) return;
  p.away = (state.when?.off || []).filter((o) => !o.items).map((o) => ({ from: o.from, to: o.to }));
  syncLog(p, everyMove().slice(0, 80).map((x) => ({ log: x.log, id: x.id, kind: x.kind, key: x.key, sec: x.sec, distM: x.distM, hard: x.entry.intensity, day: localDateStr(new Date(x.t)) })), localDateStr());
}
// The weekly goal as it was: raising it must not judge the weeks behind it.
// Kept as [{ from: a Monday, g }], the first one for everything before.
function _weekGoals() {
  const g = Math.max(1, Math.min(7, Math.round(Number(state.settings?.weeklyGoal) || Number(state.profile?.daysPerWeek) || 3))), d = new Date(nowAt()); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const monday = localDateStr(d), was = Array.isArray(state.gamify?.goals) ? state.gamify.goals.filter((x) => x && typeof x.from === 'string' && x.g >= 1 && x.g <= 7) : [], l = was.filter((x) => x.from !== monday);
  if (l.at(-1)?.g !== g) l.push({ from: l.length ? monday : '2000-01-03', g });
  if (l.length !== was.length || l.some((x, i) => x.g !== was[i].g || x.from !== was[i].from)) state.gamify = { ...(state.gamify || {}), goals: l.slice(-100) };
}
// Goes up with every change, so what was worked out from the log is worked out
// once until then: `memo(fn)` keeps an answer until the next save or another `key`.
let _rev = 0, _held = 0, _owed = false;
if (typeof window !== 'undefined') window.addEventListener?.('forge:saved', () => { _rev++; });
export function memo(fn, key = () => '') {
  let rev = -1, at, v; return () => { const k = key(); if (rev !== _rev || at !== k) { const r = _rev; v = fn(); rev = r; at = k; } return v; };
}
/** Several changes that are one thing to the person, written once at the end. */
export function together(fn) {
  _held++; try { return fn(); } finally { if (!--_held && _owed) save(); }
}
export function save() {
  _rev++; if (_held) { _owed = true; return _lastSaveOk; } _owed = false;
  try { _weekGoals(); } catch (e) { console.error('Weekly goal:', e); }
  try { _p500(); } catch (e) { console.error('Project 500:', e); }   // it must never stop a save
  setLoadUnit(state.settings?.weightUnit); setSoft(!!state.profile?.baby || (state.profile?.level === 'beginner' && Number(state.profile?.age) >= 60));
  try {
    const text = JSON.stringify(state); savedChars = text.length; localStorage.setItem(KEY, text);
    window.dispatchEvent?.(new CustomEvent('forge:saved'));
    if (!_lastSaveOk) {
      _lastSaveOk = true;
      window.dispatchEvent?.(new CustomEvent('forge:save-recovered'));
    }
    return true;
  } catch (err) {
    _lastSaveOk = false;
    try {
      window.dispatchEvent?.(new CustomEvent('forge:save-failed', {
        detail: { name: err?.name || 'Error', message: err?.message || String(err) },
      }));
    } catch { /* dispatch must never mask the original failure */ }
    return false;
  }
}

// How long the last write was. Safari's limit is about 2.6 million characters.
export let savedChars = 0;

// True when the most recent write failed — the UI uses this to avoid claiming
// something was saved when it was not.
export function saveOk() { return _lastSaveOk; }

// Rough size of what we are persisting, in bytes. Used to warn before the
// wall rather than at it.
export function stateBytes() {
  try { return JSON.stringify(state).length; } catch { return 0; }
}

function _deepClean(v, depth) {
  if (v == null || depth > 16) return v;
  if (typeof v === 'string') return /[<>"\u0000]/.test(v) ? cleanText(v, 100000) : v;
  if (typeof v === 'object') for (const k of Object.keys(v)) v[k] = _deepClean(v[k], depth + 1);
  return v;
}

// A workout's own fields: ids reach inline handlers, sets are read unguarded.
function _cleanSets(s) {
  if (s && 'feel' in s) { const f = cleanFeel(s.feel); if (f) s.feel = f; else delete s.feel; }
  if (s && 'prn' in s && !(s.prn >= 0 && s.prn <= 100)) delete s.prn;
  if (s && Array.isArray(s.exercises)) { s.exercises = s.exercises.filter((x) => x && isValidId(x.exId)); for (const x of s.exercises) if (x.sets) x.sets = Array.isArray(x.sets) ? x.sets.filter(Boolean) : [];
    for (const e of s.exercises) for (const x of e.sets || []) if ('band' in x && !(Number.isInteger(x.band) && x.band >= 1 && x.band <= 5)) delete x.band;
    // Before 3.121 the number on the assisted machine was kept as a weight.
    for (const e of s.exercises) for (const x of helpedMove(e.exId) && e.sets || []) { if (x.weight > 0 && x.help == null) x.help = x.weight; if ('help' in x) { x.weight = 0; const h = Number(x.help); if (h >= 0 && h <= 1500) x.help = h; else delete x.help; } } }
}
/** The challenges for right now someone made: the one place they are written. */
export function putOwn(list) { const l = cleanOwnFeats(list); setOwn(l); if (l.length) state.play.own = l; else delete state.play.own; return l; }
/** One set of someone else's: { w, r }, { h, r } (help), { b, r } (a band) or { s, w? }, or null. */
export function cleanMateSet(x) {
  const n = (v, hi) => { const k = Math.round(Number(v)); return k >= 1 && k <= hi ? k : 0; }; if (!x || typeof x !== 'object') return null;
  const lb = (v) => { const w = Number(v); return w > 0 && w <= 1500 ? Math.round(w * 1e4) / 1e4 : 0; };
  if (x.s != null) { const s = n(x.s, 14400), w = lb(x.w); return s ? { s, ...(w ? { w } : {}) } : null; }
  const r = n(x.r, 100); return !r ? null : x.b != null ? (n(x.b, 5) ? { b: n(x.b, 5), r } : { w: 0, r }) : x.h != null ? { h: lb(x.h), r } : { w: lb(x.w), r };
}
/** Workouts from a file or the second store, put right the way the boot scrub does. */
export function cleanSessions(list) {
  return (Array.isArray(list) ? list : []).slice(0, 5000).filter((s) => s && typeof s === 'object' && Array.isArray(s.exercises) && typeof s.date === 'string' && Number.isFinite(Date.parse(s.date))).map((s) => {
    _deepClean(s, 0); _cleanSets(s); if ('with' in s) s.with = cleanText(String(s.with), 130); if (!Number.isFinite(s.id)) s.id = Date.parse(s.date);
    for (const k of ['notes', 'workoutLabel', 'workoutType']) if (s[k] != null) s[k] = cleanText(String(s[k]), k === 'notes' ? 2000 : 120);
    if (s.game) { const g = cleanDone(s.game) || cleanPlayed(s.game); if (g) s.game = g; else delete s.game; }
    return s;
  });
}

// One-time sweep of free text already in storage. A payload that arrived via
// an imported backup before input cleaning existed would otherwise keep firing
// on every page load.
(function scrubExistingText() {
  try {
    // Every string, everywhere. The targeted passes below only ever covered
    // the fields a form writes, but a restored backup controls ALL of state —
    // `profile.goal`, a log entry's `phase`, a PR's `reps`, `streak.current`,
    // the program's day labels — and each of those is interpolated into
    // innerHTML somewhere. All of them executed. Nothing the app writes itself
    // contains `<`, `>` or `"`, so this is a no-op for honest data.
    _deepClean(state, 0);
    // An entry that is not one would stop everything below, and leave the rest
    // of the save uncleaned.
    for (const k of ['sessions', 'workoutLog', 'cardioLog', 'bodyLog', 'sleepLog', 'activityLog', 'nutritionLog']) {
      state[k] = (Array.isArray(state[k]) ? state[k] : []).filter((e) => e && typeof e === 'object' && !Array.isArray(e));
      for (const e of state[k]) if (k === 'sessions' ? !Array.isArray(e.exercises) : e.exercises != null && !Array.isArray(e.exercises)) e.exercises = [];
    }
    for (const k of ['profile', 'program']) if (!state[k] || typeof state[k] !== 'object' || Array.isArray(state[k])) state[k] = null;
    // Numbers that are rendered raw must be numbers.
    const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(Math.max(n, lo), hi) : d; };
    if (state.program) {
      const p = state.program; if (p.splitDays) p.splitDays = [].concat(p.splitDays).filter((d) => d && typeof d === 'object' && typeof d.day === 'string').map((d) => ({ ...d, type: String(d.type || 'rest'), label: String(d.label || 'Rest') }));
      if (typeof p.weekOf !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.weekOf)) delete p.weekOf;
      if (!Number.isFinite(p.since)) delete p.since;
      p.totalWeeks = int(p.totalWeeks, 4, 52, 16);
    }
    // Before 3.127 a plan could ask for a farmer carry in reps.
    const held = (l) => { for (const e of Array.isArray(l) ? l : []) if (e && typeof e.reps === 'string' && /^\d+(–\d+)?$/.test(e.reps) && /^(farmer|fx_Isometric_Neck_Exercise___\w+|wgr_1916)$/.test(e.id)) e.reps = e.id === 'farmer' ? '30–40s' : '20–30s'; };
    for (const ph of Object.values(state.program?.phaseWorkouts || {})) for (const d of Object.values(ph || {})) held(d?.exercises);
    for (const x of Array.isArray(state.myPlans) ? state.myPlans : []) for (const d of Array.isArray(x?.days) ? x.days : []) held(d?.exercises);
    state.currentPhase = int(state.currentPhase, 1, 4, 1);
    state.currentWeek  = int(state.currentWeek, 1, 52, 1);
    state.streak.current = int(state.streak.current, 0, 100000, 0);
    state.streak.longest = int(state.streak.longest, 0, 100000, 0);
    // Ids that reach single-quoted or unquoted inline handlers. Cleaning text
    // cannot help there — an apostrophe or a bracket is enough — so validate.
    state.sessions.forEach(_cleanSets);
    for (const l of state.workoutLog) if (l && 'sum' in l) { const x = l.sum, n = (v, hi) => Math.min(hi, Math.max(0, Number(v) || 0)); if (x && typeof x === 'object') l.sum = { n: Math.round(n(x.n, 500)), v: n(x.v, 1e7), pr: Math.round(n(x.pr, 100)), r: (Array.isArray(x.r) ? x.r : []).filter((g) => typeof g === 'string' && regionOf(g)).slice(0, 20) }; else delete l.sum; }
    state.bodyMapSel = state.bodyMapSel.filter(isValidId);
    state.gymProfiles = state.gymProfiles.filter((g) => g && Number.isFinite(g.id) && Array.isArray(g.items));
    if (state.activeGymId != null && !Number.isFinite(state.activeGymId)) state.activeGymId = null;
    if (state.profile) state.profile.name = cleanText(state.profile.name, 60);
    (state.gymProfiles || []).forEach((g) => { g.name = cleanText(g.name, 40); });
    // Keys first: these two maps are keyed by exercise id and those ids reach
    // inline handlers verbatim. Then each custom record is reduced to the
    // fields this app actually writes.
    state.prs = pruneIdMap(state.prs); for (const id of Object.keys(state.prs)) if (helpedMove(id)) delete state.prs[id];
    state.customExercises = pruneIdMap(state.customExercises);
    for (const [id, ex] of Object.entries(state.customExercises)) {
      const clean = cleanCustomExercise(ex);
      if (clean) state.customExercises[id] = clean; else delete state.customExercises[id];
    }
    for (const list of ['sessions', 'workoutLog', 'cardioLog', 'bodyLog', 'sleepLog', 'activityLog']) {
      (state[list] || []).forEach((e) => {
        if (!e || typeof e !== 'object') return;
        if (e.notes != null) e.notes = cleanText(e.notes, 2000);
        if (e.label != null) e.label = cleanText(e.label, 120);
        if (e.title != null) e.title = cleanText(e.title, 40);
        if (e.workoutLabel != null) e.workoutLabel = cleanText(e.workoutLabel, 120);
        if (e.type != null) e.type = cleanText(e.type, 60);
        (e.exercises || []).forEach((x) => { if (x?.exName != null) x.exName = cleanText(x.exName, 120); });
      });
    }
    // Food items live in `entries`. This used to clean `meals`, a key the app
    // never writes, so a food name like `<img onerror=…>` kept firing on every
    // load of the Nutrition page.
    (state.nutritionLog || []).forEach((d) => {
      for (const list of ['entries', 'meals']) {
        if (d?.[list] && !Array.isArray(d[list])) d[list] = [];
        (d?.[list] || []).forEach((m) => {
          if (m?.name != null) m.name = cleanText(m.name, 120);
          if (m?.meal != null) m.meal = cleanText(m.meal, 30);
        });
      }
    });
    // 5:2 used to store its weekly plan AS the active fast (plannedHours 0),
    // which hid the timer for every protocol with no way back. Move it out.
    if (state.activeFast?.protocol === '5:2') {
      state.settings.fasting52Days = Array.isArray(state.activeFast.fasting52Days) ? state.activeFast.fasting52Days : [];
      state.activeFast = null;
    }
    // v3.71: every entry of these logs can be edited and deleted, so its id
    // reaches an inline handler, and its numbers and times are drawn as they are.
    const things = (l) => (Array.isArray(l) ? l.filter((e) => e && typeof e === 'object' && !Array.isArray(e)) : []);
    const ownIds = (l) => { const had = new Set(); for (const e of l) { if (!Number.isFinite(e.id) || had.has(e.id)) { e.id = _uid(); while (had.has(e.id)) e.id++; } had.add(e.id); } return l; };
    const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v));
    const dayOf = (v) => (isDay(v) ? v : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && Number.isFinite(Date.parse(v)) ? localDateStr(v) : '');
    const amount = (v, max) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };
    state.sleepLog = ownIds(things(state.sleepLog));
    state.sleepLog.forEach((e) => {
      e.date = dayOf(e.date); if (Number.isFinite(e.score)) e.score = Math.min(100, Math.max(0, e.score));
      for (const k of ['bedtime', 'wakeTime']) if (k in e && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(e[k])) delete e[k];
      if ('durationHours' in e) { const n = Number(e.durationHours); if (n >= 0 && n <= 24) e.durationHours = n; else delete e.durationHours; }
      for (const k of ['quality', 'feeling']) if (e[k] != null && !(e[k] >= 1 && e[k] <= 5)) delete e[k];
      if ('nap' in e && e.nap !== true) delete e.nap;
    });
    const FAST_H = { '12:12': 12, '16:8': 16, '18:6': 18, '20:4': 20, OMAD: 23 };
    state.fastingLog = ownIds(things(state.fastingLog));
    state.fastingLog.forEach((f) => {
      f.protocol = cleanText(String(f.protocol ?? ''), 12); f.plannedHours = amount(f.plannedHours, 240); f.actualHours = amount(f.actualHours, 2400); f.completed = !!f.completed;
      f.date = dayOf(f.date);
      for (const k of ['startTime', 'endTime']) if (!Number.isFinite(Date.parse(f[k]))) f[k] = null;
    });
    if (state.activeFast && state.activeFast.protocol !== '5:2') {
      const f = state.activeFast, t = new Date(f.startTime).getTime(), protocol = Object.hasOwn(FAST_H, String(f.protocol)) ? f.protocol : '16:8';
      state.activeFast = f.startTime != null && Number.isFinite(t) && t > 0 && t < Date.now() + 6e4 ? { startTime: new Date(t).toISOString(), protocol, plannedHours: amount(f.plannedHours, 240) || FAST_H[protocol], ...(Number.isFinite(f.ok) ? { ok: f.ok } : {}) } : null;
    }
    if (state.settings.fasting52Days != null) state.settings.fasting52Days = [].concat(state.settings.fasting52Days).filter((d) => Number.isInteger(d) && d >= 0 && d < 7);
    state.nutritionLog = things(state.nutritionLog);
    state.nutritionLog.forEach((d) => {
      d.entries = ownIds(things(d.entries));
      for (const [k, max] of [['calories', 1e5], ['protein', 1e4], ['carbs', 1e4], ['fat', 1e4], ['water', 30]]) d[k] = amount(d[k], max);
      for (const e of d.entries) { e.name = cleanText(String(e.name ?? 'Food item'), 120); if (e.meal != null) e.meal = cleanText(String(e.meal), 30); for (const k of ['calories', 'protein', 'carbs', 'fat']) e[k] = amount(e[k], 10000); const amt = _cleanAmt(e.amt); if (amt) e.amt = amt; else delete e.amt; }
    });
    // A sleep entry from an import, an older build or a hand-edited backup can
    // lack its derived fields; the status bar then read "Sleep: undefined/100"
    // and the Sleep page printed "undefined" / "NaN". Re-derive what is missing.
    (state.sleepLog || []).forEach((e) => {
      if (!e || typeof e !== 'object') return;
      const hhmm = /^\d{1,2}:\d{2}$/;
      if (!Number.isFinite(e.durationHours)) {
        e.durationHours = hhmm.test(e.bedtime) && hhmm.test(e.wakeTime) ? _calcSleepDuration(e.bedtime, e.wakeTime) : 0;
      }
      if (!Number.isFinite(e.score)) e.score = e.durationHours > 0 ? _calcSleepScore(e.durationHours, e.quality) : 0;
    });
    // Newest first, by date — the order every reader assumes.
    const byDateDesc = (x, y) => String(y?.date || '').localeCompare(String(x?.date || ''));
    state.sleepLog?.sort(byDateDesc);
    state.activityLog?.sort(byDateDesc);
    state.nutritionLog.sort(byDateDesc);
    // Check-ins are edited and deleted by id, and the id reaches an inline
    // handler — a restored entry without a numeric one could not be touched.
    const seen = new Set();
    state.bodyLog.forEach((e) => {
      if (!e || typeof e !== 'object') return;
      if (!Number.isFinite(Number(e.id)) || seen.has(Number(e.id))) e.id = _uid();
      else e.id = Number(e.id);
      seen.add(e.id);
    });
    _sortBodyLog();
    // v3.57: every id reaches an inline handler, every value is one of a few.
    state.exPrefs = Object.fromEntries(Object.entries(pruneIdMap(state.exPrefs)).filter(([, v]) => ['more', 'less', 'never'].includes(v)));
    state.exRest = Object.fromEntries(Object.entries(pruneIdMap(state.exRest)).filter(([, v]) => Number.isFinite(v) && v >= 10 && v <= 900).map(([k, v]) => [k, Math.round(v)]));
    state.exNotes = Object.fromEntries(Object.entries(pruneIdMap(state.exNotes)).map(([k, v]) => [k, cleanText(v, 300)]).filter(([, v]) => v));
    state.eased = Object.fromEntries(Object.entries(pruneIdMap(state.eased)).filter(([, v]) => Number.isFinite(v) && v > 0 && v < Date.now() + 864e5));
    state.recoveryAdj = Object.fromEntries(Object.entries(pruneIdMap(state.recoveryAdj)).filter(([k, v]) => regionOf(k) && Number.isFinite(v?.t) && ['sore', 'fresh'].includes(v.to)));
    state.when = cleanWhen(state.when, new Set(EQUIP_ITEMS.map((i) => i.id)));
    state.todayMods = _cleanToday(state.todayMods);
    // The Body Map kept one unnamed session waiting; it is a saved workout now.
    if (state.bodyMapTray.length) { state.savedWorkouts.unshift({ id: _uid(), name: 'Body map session', exercises: state.bodyMapTray }); state.bodyMapTray = []; }
    state.meet = cleanMeet(state.meet); state.dawn = cleanDawn(state.dawn); state.cycle = cleanCycle(state.cycle, localDateStr(new Date(nowAt() + 864e5)));
    state.habits = cleanHabits(state.habits, localDateStr(new Date(nowAt() + 864e5)));
    state.mates = state.mates.filter((m) => typeof m?.name === 'string' && cleanText(m.name, 24).trim()).slice(0, 5).map((m) => ({ name: cleanText(m.name, 24).trim(), at: Number(m.at) || 0, last: Object.fromEntries(Object.entries(pruneIdMap(m.last)).slice(0, 150).map(([k, v]) => [k, cleanMateSet(v)]).filter(([, v]) => v)) }));
    for (const s of state.sessions) if (s && 'with' in s) { if (typeof s.with === 'string') s.with = cleanText(s.with, 130); else delete s.with; }
    state.savedWorkouts = state.savedWorkouts.map(_cleanSaved).filter(Boolean).slice(0, 50);
    // v3.59: plan ids and exercise ids reach inline handlers.
    state.myPlans = state.myPlans.map(_cleanPlan).filter(Boolean).slice(0, PLANS_MAX);
    state.people = cleanPeople(state.people);
    state.gear = cleanGear(state.gear);
    state.meals = state.meals.map(_cleanMeal).filter(Boolean).slice(0, 60);
    state.burn = cleanBurn(state.burn);
    state.coach = cleanCoach(state.coach);
    state.coachPast = cleanPast(state.coachPast, _cleanPlan);
    { const { quick, feats, totals, crew, own } = state.play || {}; state.play = cleanPlay(state.play, TRAILS, state.profile?.level); putOwn(own); if (quick) state.play.quick = cleanQuick(quick); state.play.feats = cleanBests(feats); state.play.totals = cleanTotals(totals, localDateStr()); state.play.crew = (Array.isArray(crew) ? crew : []).filter((x) => typeof x === 'string').map((x) => cleanText(x, 24).trim()).filter(Boolean).slice(0, 7); }
    for (const s of state.sessions) if (s?.game) { const g = cleanDone(s.game) || cleanPlayed(s.game); if (g) s.game = g; else delete s.game; }
    const ew = state.easyWeek;
    state.easyWeek = Number.isFinite(ew?.from) && Number.isFinite(ew?.until) && ew.until > ew.from && ew.until - ew.from < 15 * 864e5 ? { from: ew.from, until: ew.until } : null;
    for (const g of state.gymProfiles) { const w = cleanWeights(g.weights); if (w) g.weights = w; else delete g.weights; }
    for (const k of ['dumbbells', 'kettlebells']) if (state.settings[k]) state.settings[k] = { lbs: cleanSizes(state.settings[k].lbs), kg: cleanSizes(state.settings[k].kg) };
    if (state.settings.plates) state.settings.plates = { lbs: cleanPlates(state.settings.plates.lbs, 'lbs'), kg: cleanPlates(state.settings.plates.kg, 'kg') };
    if (state.goalProgram && !isValidId(state.goalProgram.id)) state.goalProgram = null;
    if (state.heldProgram && (!isValidId(state.heldProgram.id) || !Array.isArray(state.heldProgram.done))) state.heldProgram = null;
    // Metric ids reach inline handlers just as exercise ids do.
    state.metricDefs = cleanMetricDefs(state.metricDefs);
    state.metricLog = cleanMetricLog(state.metricLog, state.metricDefs);
  } catch (err) {
    // Never let a scrub failure stop the app booting — but never let one pass
    // unnoticed either. This catch previously hid a ReferenceError that
    // disabled the key sanitiser completely.
    console.error('[forge] boot scrub failed — stored data may not be sanitised:', err);
  }
})();

// ── CUSTOM EXERCISES ──
// Merge any persisted custom exercises into the shared EXERCISES map at boot so
// they show up everywhere (library, generator, active workout) like built-ins.
for (const [id, ex] of Object.entries(state.customExercises || {})) upsertExercise(id, ex);
setExercisePrefs(state.exPrefs);
state.hurts = cleanHurts(state.hurts);
if (state.profile && 'baby' in state.profile) { const b = cleanBaby(state.profile.baby); if (b) state.profile.baby = b; else delete state.profile.baby; }
if (state.profile && 'health' in state.profile) { const h = cleanHealth(state.profile.health); if (h) state.profile.health = h; else delete state.profile.health; }
if (state.profile && 'seated' in state.profile) { const s = cleanSeated(state.profile.seated); if (s) state.profile.seated = s; else delete state.profile.seated; }
if (state.profile && 'heart' in state.profile) { const h = cleanHeart(state.profile.heart); if (h) state.profile.heart = h; else delete state.profile.heart; }
setSeat(state.profile?.seated);
_leaveOut();
setOwnPlans(state.myPlans);
setLoadUnit(state.settings?.weightUnit); setSoft(!!state.profile?.baby || (state.profile?.level === 'beginner' && Number(state.profile?.age) >= 60));
setEased(() => state.eased);

// ── WHAT THE PERSON WANTS SUGGESTED ──
export function setExRest(id, sec) { if (!isValidId(id)) return; if (sec >= 10 && sec <= 900) state.exRest[id] = Math.round(sec); else delete state.exRest[id]; save(); }
export function setExPref(id, pref) {
  if (!isValidId(id)) return;
  if (['more', 'less', 'never'].includes(pref)) state.exPrefs[id] = pref; else delete state.exPrefs[id];
  setExercisePrefs(state.exPrefs);
  return save();
}
/** Sore from now on, or (level 0) better. `ok` is one exercise that is fine after all. */
export function setHurt(area, level, { ok = null } = {}) {
  const next = { ...state.hurts }, h = next[area];
  if (!level && !ok) delete next[area]; else if (ok && h) next[area] = { ...h, ok: h.ok.includes(ok) ? h.ok.filter((x) => x !== ok) : [...h.ok, ok] }; else next[area] = { t: h?.t || Date.now(), level, ok: h?.ok || [] };
  return putHurts(next);
}
export function putHurts(v) { state.hurts = cleanHurts(v); _leaveOut(); return save(); }

// ── PREGNANT, OR A NEW BABY ──
// Kept in the profile, so whatever asks whyNoDeficit() about it knows.
export const babyNow = () => babyAt(state.profile?.baby, localDateStr());
/** How weights are suggested: theirs, or none of them going up. */
export const schemeNow = () => { const b = babyNow(); return b ? (state.settings?.progression === 'none' ? 'none' : b.pre ? 'hold' : 'light') : dawnHolds() && state.settings?.progression !== 'none' ? 'hold' : state.settings?.progression || 'double'; };
// What is left out of every session: for something sore first, then for a baby.
function _leaveOut() {
  const sore = hurtTest(state.hurts); let day = '', was = null, now = null, seen = new Map();
  setHurtTest((id) => {
    const s = sore(id), b = state.profile?.baby, h = state.profile?.health, seat = state.profile?.seated; if (s) return s;
    const bones = h?.bones && !h.keep.includes(id) && bonesWhy(id, h.bones) ? 'bones' : seat && !seat.keep.includes(id) && seatedWhy(id, seat) ? 'seated' : null; if (!b) return bones;
    const k = localDateStr(); if (k !== day || b !== was) { day = k; was = b; now = babyAt(b, k); seen = new Map(); }
    if (!seen.has(id)) seen.set(id, !b.keep.includes(id) && babyWhy(id, now) ? 'baby' : null);
    return seen.get(id) || bones;
  });
}
// ── TRAINING SITTING DOWN ── kept in the profile (engine/seated.js).
/** { on, chair, move, legs } or null. The plan itself is for the caller. */
export function putSeated(v) { if (!state.profile) return; const s = v ? cleanSeated({ keep: state.profile.seated?.keep, ...v }) : null; if (s) state.profile.seated = s; else delete state.profile.seated; setSeat(s); return save(); }
export function keepSeated(id) { const s = state.profile?.seated; if (!s || !EXERCISES[id]) return; state.profile.seated = { ...s, keep: s.keep.includes(id) ? s.keep.filter((x) => x !== id) : [...s.keep, id] }; setSeat(state.profile.seated); return save(); }
// ── FROM DAWN TO SUNSET ── (engine/dawn.js). putDawn() returns the undo.
export function putDawn(v) { const was = state.dawn || null; state.dawn = cleanDawn(v); save(); return () => { state.dawn = was; save(); }; }
/** There is one, and nothing says it should wait: too young, a baby, medicine for diabetes. */
export const dawnOn = () => !!state.dawn && !fastWaits() && !['young', 'baby'].includes(noLowDays());
/** Weights stay where they are on these days, unless they chose to go on as planned. */
export const dawnHolds = () => holds(state.dawn, localDateStr()) && dawnOn();
/** That, and the weeks after: no lift is called stuck for it. */
export const dawnQuiet = () => quiet(state.dawn, localDateStr());
// ── HABITS ── (engine/habits.js)
export function putHabits(v) { state.habits = cleanHabits(v, localDateStr()); return save(); }
// ── PERIODS ── (engine/cycle.js). Returns the undo.
export function putCycle(v) { const was = state.cycle || null; state.cycle = cleanCycle(v, localDateStr()); save(); return () => { state.cycle = was; save(); }; }
// ── HEALTH CONDITIONS ── kept in the profile (engine/health.js).
export function healthNow() { return state.profile?.health || null; }
/** Their highest heart rate and medicine that slows it, and an age that was not known. Returns the undo. */
export function setHeart(v, age = 0) {
  if (!state.profile) return () => {};
  const put = (o) => { for (const k of ['heart', 'age']) if (o[k]) state.profile[k] = o[k]; else delete state.profile[k]; save(); }, had = { heart: state.profile.heart, age: state.profile.age };
  put({ heart: cleanHeart(v), age: age || had.age });
  return () => put(had);
}
/** { pressure, sugar, asthma, bones, glp } or null. Returns the undo. */
export function setHealth(v) {
  if (!state.profile) return () => {};
  const had = state.profile.health, h = v ? cleanHealth({ keep: had?.keep, ...v }) : null;
  if (h) state.profile.health = h; else delete state.profile.health;
  save();
  return () => { if (had) state.profile.health = had; else delete state.profile.health; save(); };
}
/** One exercise that is fine after all, or not any more. */
export function keepHealth(id) { const h = state.profile?.health; if (!h || !EXERCISES[id]) return; state.profile.health = { ...h, keep: h.keep.includes(id) ? h.keep.filter((x) => x !== id) : [...h.keep, id] }; return save(); }
/** On insulin or the like, or weight loss medicine, and no word yet that a doctor agrees: no fasts, no low days. */
export const fastWaits = () => waitsFast(state.profile?.health) && !state.profile.health.fast;
/** On weight loss medicine, where food is about eating enough. A pregnancy goes first. */
export const onGlp = () => !!state.profile?.health?.glp && !state.profile.baby;
/** What they would do well to eat of protein on it, in grams a day. */
export const glpProtein = () => cleanOwn(state.settings.foodOwn)?.protein || proteinFor(Number(_foodProfile().weight));
/**
 * { on, due } while expecting, { born, ok } after, or null to end it. Until their
 * check after the birth nothing is planned, in the way of time away. Returns the undo.
 */
export function setBaby(v) {
  if (!state.profile) return () => {};
  const had = state.profile.baby, when = state.when, judged = state.coach?.judged, today = localDateStr(), b = v ? cleanBaby({ since: had?.since || Date.now(), keep: had?.keep, ...v }) : null;
  const off = (state.when?.off || []).filter((o) => o.place !== 'baby' || o.to < today).concat((state.when?.off || []).filter((o) => o.place === 'baby' && o.to >= today && o.from < today).map((o) => ({ ...o, to: keyPlus(today, -1) })));
  if (b) state.profile.baby = b; else delete state.profile.baby;
  if (b?.born && !b.ok) {
    const end = keyPlus(b.born, 26 * 7);   // ended by their answer, half a year at most
    if (end >= today) off.splice(0, off.length, ...addOff(off, { from: b.born > today ? b.born : today, to: end, items: null, place: 'baby' }));
  }
  if (when?.off?.length || off.length) setWhen({ off });
  // The weeks it took are not weeks the coach asks about.
  if (state.coach && !b) state.coach.judged = mondayOf(nowAt() - 7 * 864e5);
  save();
  return () => { if (had) state.profile.baby = had; else delete state.profile.baby; state.when = when; if (state.coach) { if (judged) state.coach.judged = judged; else delete state.coach.judged; } save(); };
}
/** One exercise that is fine after all, or not any more. */
export function keepBaby(id) { const b = state.profile?.baby; if (!b || !EXERCISES[id]) return; state.profile.baby = { ...b, keep: b.keep.includes(id) ? b.keep.filter((x) => x !== id) : [...b.keep, id] }; return save(); }
export function setExNote(id, text) {
  if (!isValidId(id)) return;
  const t = cleanText(text, 300);
  if (t) state.exNotes[id] = t; else delete state.exNotes[id];
  return save();
}
// One rest for everything, when someone chose it. 0: as the plan says for each
// exercise. The 90 every save began with is not a choice, unless it was made.
export const ownRest = () => { const r = Math.round(Number(state.settings?.restSeconds)); return r >= 15 && r <= 600 && (r !== 90 || state.settings.restSet === true) ? r : 0; };
export function setMuscleFeel(id, to) {
  if (!regionOf(id)) return;
  if (to === 'sore' || to === 'fresh') state.recoveryAdj[id] = { t: Date.now(), to }; else delete state.recoveryAdj[id];
  return save();
}

// ── SAVED WORKOUTS ──
function _how(e) { return ['up', 'top', 'max'].includes(e.how) ? { how: e.how } : {}; }   // how the sets differ (SET_HOW in engine/overload.js)
function _say(e) { const t = typeof e.say === 'string' ? cleanText(e.say, 140).trim() : ''; return t ? { say: t } : {}; }   // a word from whoever wrote it
function _cleanSaved(w) {
  if (!w || typeof w !== 'object' || !Array.isArray(w.exercises)) return null;
  const exercises = _pairsOf(w.exercises.filter((e) => isValidId(e?.id)).slice(0, 30).map((e) => ({
    id: e.id, sets: Math.min(10, Math.max(1, parseInt(e.sets) || 3)), reps: cleanText(e.reps, 20) || '8–12', ..._pair(e), ..._how(e), ..._say(e) })));
  if (!exercises.length) return null;
  return { id: Number.isFinite(w.id) ? w.id : _uid(), name: cleanText(w.name, 60) || 'My workout', exercises };
}
export function saveWorkoutAs(name, exercises) {
  const w = _cleanSaved({ id: _uid(), name, exercises });
  if (!w) return null;
  state.savedWorkouts = [w, ...state.savedWorkouts].slice(0, 50);
  return save() ? w : null;
}
export function renameSavedWorkout(id, name) { const w = state.savedWorkouts.find((x) => x.id === id); const n = cleanText(name, 60); if (w && n) { w.name = n; save(); } }
export function deleteSavedWorkout(id) {
  const i = state.savedWorkouts.findIndex((x) => x.id === id); if (i < 0) return null;
  const [w] = state.savedWorkouts.splice(i, 1); save();
  return () => { state.savedWorkouts.splice(Math.min(i, state.savedWorkouts.length), 0, w); save(); };
}

// ── PLANS OF YOUR OWN ──
// A function, not a const: the boot scrub above runs before this line does.
function _pairsOf(list) { return settlePairs(list); }
function _pair(e) { return Number.isInteger(e.pair) && e.pair > 0 ? { pair: e.pair } : {}; }
function _cleanPlan(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.days)) return null;
  const whole = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const days = p.days.filter((d) => d && typeof d === 'object').slice(0, 7).map((d, i) => ({ label: cleanText(d.label, 40) || `Day ${i + 1}`,
    exercises: _pairsOf((Array.isArray(d.exercises) ? d.exercises : []).filter((e) => isValidId(e?.id)).slice(0, 20).map((e) => ({
      id: e.id, sets: whole(e.sets, 1, 10, 3), reps: cleanText(e.reps, 20) || '8–12', ..._pair(e), ..._how(e), ..._say(e) }))) }));
  if (!days.length) return null;
  // Its weekdays, Monday 0: one for each day, in order.
  const on = Array.isArray(p.on) && p.on.length === days.length && new Set(p.on).size === days.length && p.on.every((d) => Number.isInteger(d) && d >= 0 && d < 7) ? [...p.on].sort((a, b) => a - b) : null;
  return { ...(on ? { on } : {}), ...(/^my_\d{1,20}$/.test(p.src) ? { src: p.src } : {}), id: /^my_\d{1,20}$/.test(p.id) ? p.id : `my_${_uid()}`, name: cleanText(p.name, 60) || 'My plan', weeks: whole(p.weeks, 1, 52, 8), easyEvery: whole(p.easyEvery, 0, 12, 0),
           progress: p.progress === 'linear' ? 'linear' : 'double', rest: whole(p.rest, 30, 300, 90), days };
}
// Add or replace one. Returns the plan as stored, or null when there is no room.
export function savePlan(plan) {
  const p = _cleanPlan(plan); if (!p) return null;
  const i = state.myPlans.findIndex((x) => x.id === p.id);
  if (i < 0 && state.myPlans.length >= PLANS_MAX) return null;
  if (i < 0) state.myPlans.unshift(p); else state.myPlans[i] = p;
  setOwnPlans(state.myPlans);
  return save() ? p : null;
}
// Returns a way back, with the run in progress if it was the one in use.
export function deletePlan(id) {
  const i = state.myPlans.findIndex((x) => x.id === id); if (i < 0) return null;
  const [p] = state.myPlans.splice(i, 1), run = state.goalProgram?.id === id ? state.goalProgram : null;
  if (run) state.goalProgram = null;
  setOwnPlans(state.myPlans); save();
  return () => { state.myPlans.splice(Math.min(i, state.myPlans.length), 0, p); if (run && !state.goalProgram) state.goalProgram = run; setOwnPlans(state.myPlans); save(); };
}

// ── PEOPLE THEY TRAIN ──
/** Everybody they train, rebuilt field by field: 20 of them, the 40 newest workouts of each.
 *  The boot scrub runs before this line does, so nothing here may be a const outside. */
export function cleanPeople(list) {
  const ids = new Set(), names = new Set();
  return (Array.isArray(list) ? list : []).map((p) => {
    const name = typeof p?.name === 'string' ? cleanText(p.name, 24).trim() : ''; if (!name || names.has(name.toLowerCase())) return null; names.add(name.toLowerCase());
    let id = /^p_\d{1,20}$/.test(p.id) ? p.id : `p_${_uid()}`; while (ids.has(id)) id = `p_${_uid()}`; ids.add(id);
    const seen = new Set(), log = (Array.isArray(p.log) ? p.log : []).map((w) => {
      const at = Math.round(Number(w?.at)), feel = Number(w?.feel), note = typeof w?.note === 'string' ? cleanText(w.note, 400).trim() : '';
      const ex = (Array.isArray(w?.ex) ? w.ex : []).filter((e) => isValidId(e?.id)).slice(0, 30).map((e) => ({ id: e.id, ...(typeof e.name === 'string' && e.name ? { name: cleanText(e.name, 80) } : {}), sets: (Array.isArray(e.sets) ? e.sets : []).slice(0, 20).map(cleanMateSet).filter(Boolean) })).filter((e) => e.sets.length);
      if (!(at > 1.4e12 && at < Date.now() + 864e5) || !ex.length || seen.has(at)) return null; seen.add(at);
      return { at, name: cleanText(w.name, 60) || 'Workout', min: Math.min(600, Math.max(0, Math.round(Number(w.min)) || 0)), ...(note ? { note } : {}), ...(feel === 1 || feel === -1 ? { feel } : {}), ex };
    }).filter(Boolean).sort((a, b) => b.at - a.at).slice(0, 40);
    return { id, name, note: typeof p.note === 'string' ? cleanText(p.note, 600) : '', plan: /^my_\d{1,20}$/.test(p.plan) ? p.plan : null, log };
  }).filter(Boolean).slice(0, 20);
}
/** The one place they are written. Returns the way back, or null when it did not fit. */
export function putPeople(list) {
  const was = state.people; state.people = cleanPeople(list);
  if (!save()) { state.people = was; save(); return null; }
  return () => { state.people = was; save(); };
}

// ── AN EASIER WEEK ──
const _easyWeek = (now) => { const e = state.easyWeek; return e && now >= e.from && now < e.until ? e : null; };
/** An easier week, or days of fasting on which they chose to do less. */
export function easyNow(now = Date.now()) { return _easyWeek(now) || (state.dawn?.how === 'less' && dawnHolds() ? { dawn: true } : null); }
export function setEasyWeek(on) {
  const now = Date.now();
  if (on) state.easyWeek = { from: now, until: now + 7 * 864e5 }; else if (_easyWeek(now)) state.easyWeek = now - state.easyWeek.from < 864e5 ? null : { ...state.easyWeek, until: now };
  return save();
}

// How a workout went, on the session itself.
export function setFeel(sessionId, patch) {
  const s = state.sessions.find((x) => x?.id === sessionId); if (!s) return null;
  const f = cleanFeel({ load: null, sore: [], ...(s.feel || {}), ...patch });
  if (f) s.feel = f; else delete s.feel;
  save(); return f;
}

// ── JUST TODAY ──
// How long there is and where the person is, for one calendar day. Tomorrow it
// is gone, and the plan was never touched.
// { from: to }: one exercise for another, for today only.
function _cleanSwaps(o) {
  const l = o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).filter(([a, b]) => isValidId(a) && isValidId(b) && a !== b && Object.hasOwn(EXERCISES, a) && Object.hasOwn(EXERCISES, b)).slice(0, 20) : [];
  return l.length ? { swap: Object.fromEntries(l) } : {};
}
function _cleanToday(m) {
  if (!m || typeof m !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(m.date)) return null;
  const known = new Set(EQUIP_ITEMS.map((i) => i.id));
  return { date: m.date, minutes: Number.isFinite(m.minutes) && m.minutes >= 10 && m.minutes <= 180 ? Math.round(m.minutes) : null,
           place: cleanText(m.place, 40) || null, items: Array.isArray(m.items) ? m.items.filter((i) => known.has(i)) : null, supersets: m.supersets !== false, ...(m.home === true ? { home: true } : {}), ...(m.run === true ? { run: true } : {}), ..._cleanSwaps(m.swap),
           ...(/^[A-Z][a-z]{2,8}day$/.test(m.pick) ? { pick: m.pick, ...(m.short ? { short: true, was: Number.isFinite(m.was) ? m.was : null } : {}) } : {}) };   // a session from another day, taken today
}
export function todayMods() {
  const m = _modsOf(), trip = offOn(state.when, m.date);
  // Away with other kit: every day there starts from it, until they say otherwise.
  return trip?.items && !m.items && !m.home ? { ...m, items: trip.items, place: trip.place || 'Away' } : m;
}
const _modsOf = () => { const m = state.todayMods; return m && m.date === localDateStr() ? m : { date: localDateStr(), minutes: null, place: null, items: null, supersets: true }; };
// Weeks that differ, time away, and having no fixed days. Returns the undo.
export function setWhen(patch) {
  const was = state.when;
  state.when = cleanWhen({ weeks: {}, off: [], loose: false, ...(was || {}), ...patch }, new Set(EQUIP_ITEMS.map((i) => i.id))); save();
  return () => { state.when = was; save(); };
}
export const setWhenWeek = (monday, patch) => setWhen({ weeks: { ...(state.when?.weeks || {}), [monday]: { ...(state.when?.weeks?.[monday] || {}), ...patch } } });
// New days make what was moved this week meaningless. `keys`: order and skip, or on.
export function clearMoves(...keys) {
  if (!state.when) return;
  state.when = cleanWhen({ ...state.when, weeks: Object.fromEntries(Object.entries(state.when.weeks).map(([m, w]) => [m, Object.fromEntries(Object.entries(w).filter(([k]) => !keys.includes(k)))])) });
}
export function setTodayMods(patch) {
  const m = _cleanToday({ ..._modsOf(), ...patch, ...('items' in patch ? { home: !patch.items && !!offOn(state.when, localDateStr())?.items } : {}) });
  state.todayMods = m && (m.home || m.minutes || m.items || !m.supersets || m.pick || m.run || m.swap) ? m : null;
  return save();
}

export function addCustomExercise(ex) {
  const base = (ex.name || 'custom').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'exercise';
  let id = `custom_${base}`, n = 2;
  while (state.customExercises[id]) id = `custom_${base}_${n++}`;
  return _putCustom(id, ex);
}
// Its id stays, so what was logged with it stays too.
export function updateCustomExercise(id, patch) { return state.customExercises[id] ? _putCustom(id, { ...state.customExercises[id], ...patch }) : null; }
function _putCustom(id, ex) { const r = state.customExercises[id] = cleanCustomExercise(ex); upsertExercise(id, r); save(); return id; }

// Returns the way back.
export function deleteCustomExercise(id) {
  const was = state.customExercises[id]; if (!was) return null;
  delete state.customExercises[id];
  removeExercise(id);
  save();
  return () => { if (!state.customExercises[id]) _putCustom(id, was); };
}

// ── WEIGHT UNIT (display only) ──
// All weights are STORED in lbs. This is a display-layer preference so the
// existing data and overload engine (which compute in lbs) stay untouched.
const LBS_PER_KG = 2.20462;

export function weightUnitLabel() {
  return state.settings?.weightUnit === 'kg' ? 'kg' : 'lbs';
}

// Convert a lbs value to the user's chosen display unit and append the label.
// Returns e.g. "185 lbs" or "84 kg". Pass withLabel=false for the number only.
export function formatWeight(lbs, withLabel = true) {
  if (lbs == null || lbs === '' || isNaN(lbs)) return withLabel ? `– ${weightUnitLabel()}` : '–';
  const kg = state.settings?.weightUnit === 'kg';
  const v = kg ? lbs / LBS_PER_KG : Number(lbs);
  // Halves matter on the bar (62.5 kg, 137.5 lbs) and not in a week's total.
  const val = Math.abs(v) < 1000 ? Math.round(v * 2) / 2 : Math.round(v);
  const num = val.toLocaleString();
  return withLabel ? `${num} ${kg ? 'kg' : 'lbs'}` : num;
}

// Inverse of the display conversion: take a number the user TYPED in the current
// display unit and return the canonical lbs value to store. In lbs mode this is
// the identity; in kg mode it multiplies back up. Without this, a kg-mode user
// typing "60" would silently store 60 lbs and corrupt volume, PRs, and e1RM.
export function toStoredWeight(displayVal) {
  const n = parseFloat(displayVal);
  if (isNaN(n)) return NaN;
  return clampWeight(state.settings?.weightUnit === 'kg' ? n * LBS_PER_KG : n);
}

// ── FREE TEXT ────────────────────────────────────────────────────────────────
// Every page in this app builds its markup with template literals and assigns
// it via innerHTML, across ~93 interpolation sites. Any user string reaching
// one of those unescaped is an injection: a profile name of
// `<img src=x onerror=…>` executed on every page that greets you by name.
//
// That is not merely self-inflicted — the app imports JSON backups and
// third-party CSV (Strong / Hevy / FitNotes), so a tampered file would run
// script in this origin with access to every workout, measurement and note
// the user has stored.
//
// Escaping at 93 output sites is easy to regress the moment someone adds the
// 94th. Instead the handful of free-text fields are cleaned once, here, at the
// only doors they can enter through. Angle brackets cannot start a tag and
// double quotes cannot break out of an attribute; apostrophes, accents and
// everything else a real gym or exercise name needs are preserved.
export function cleanText(v, max = 200) {
  if (v == null) return v;
  return String(v)
    .replace(/[<>]/g, '')        // no tag can be formed
    .replace(/"/g, '\u2033')     // double prime — looks right, cannot close an attribute
    .replace(/\u0000/g, '')
    .slice(0, max);
}

// An exercise id, validated. Every one of the 1077 ids in the library is
// [A-Za-z0-9_] and at most 61 characters, and ids generated for custom
// exercises are forced into that shape — so anything else did not come from
// this app.
//
// This matters because `cleanText` cleans VALUES, and ids arrive as object
// KEYS: `prs` and `customExercises` are both maps keyed by exercise id, and
// those keys are interpolated straight into single-quoted inline handlers
// (`onclick="openExDetail('${id}')"`) on the Achievements, Analytics and
// Library pages. A key is not free text and is never cleaned, so a restored
// backup containing `prs: { "\"><img src=x onerror=…>": {…} }` executed on
// load. `cleanText` would not have saved it either: it deliberately keeps
// apostrophes, which is all you need to break out of a single-quoted handler.
// The pattern is inline rather than a module-level `const`: the boot scrub
// calls this through a hoisted function declaration long before a `const`
// further down the file has initialised, and the resulting TDZ ReferenceError
// was swallowed whole by the scrub's catch — the sanitiser silently did
// nothing while every test still passed.
export function isValidId(k) { return typeof k === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(k); }

// Drop every entry of an id-keyed map whose key is not a plausible id.
// Dropping rather than cleaning is deliberate: a mangled key would point at no
// exercise anyway, so there is nothing to preserve, and silently rewriting it
// could collide with a real entry.
export function pruneIdMap(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out = Object.create(null);
  for (const [k, v] of Object.entries(obj)) if (isValidId(k)) out[k] = v;
  return Object.assign({}, out);
}

// A custom exercise, reduced to the fields this app writes. An imported record
// is otherwise merged into the shared EXERCISES map wholesale, so a tampered
// backup could add an `imgKey` of `" onerror=…` — which lands inside the
// double-quoted `src` of every thumbnail built for it.
// Custom exercises created before the form asked for a piece of kit were all
// saved with `requires: []`, which the engine reads as bodyweight — no weight
// field in the logger. Recover a loaded default from the preset they picked.
function _customRequires(ex) {
  const req = Array.isArray(ex.requires) ? ex.requires.filter((x) => typeof x === 'string').slice(0, 20) : [];
  if (req.length) return req;
  const preset = Array.isArray(ex.equip) ? ex.equip[0] : null;
  if (preset === 'dumbbells' || preset === 'home_basic') return ['dumbbells'];
  if (preset === 'full_gym') return ['barbell'];
  return [];
}

export function cleanCustomExercise(ex) {
  if (!ex || typeof ex !== 'object') return null;
  const str = (v, n) => (v == null ? '' : cleanText(v, n));
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 20) : []);
  return {
    name:     str(ex.name, 80) || 'Custom Exercise',
    muscle:   str(ex.muscle, 60),
    groups:   arr(ex.groups),
    equip:    arr(ex.equip).length ? arr(ex.equip) : ['full_gym'],
    requires: _customRequires(ex),
    type:     ex.type === 'isolation' ? 'isolation' : 'compound',
    diff:     ['beg', 'int', 'adv'].includes(ex.diff) ? ex.diff : 'int',
    cues:     arr(ex.cues).map((c) => cleanText(c, 200)),
    ...(typeof ex.timed === 'boolean' ? { timed: ex.timed } : {}),
  };
}

// ── SANITISERS ───────────────────────────────────────────────────────────────
// A number input is not validation: `min="0"` does not stop a typed or pasted
// "-500", and nothing stopped "1e308". Both reached storage. The negative one
// produced negative volume; the huge one made session volume Infinity, which
// JSON.stringify writes as null — so the session's total volume was gone for
// good — and it registered a 1e308 PR that no future set could ever beat,
// permanently freezing progression for that lift.
//
// Every path that records a set funnels through these, so the logger, the
// edit-set form and the CSV importer are all covered.
export const MAX_WEIGHT_LB = 5000;    // ~2.3x the heaviest ratified deadlift
export const MAX_REPS      = 300;     // a very high bodyweight set; beyond this it is a typo
const MAX_SECONDS   = 24 * 3600;

export function clampWeight(lbs) {
  const n = Number(lbs);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(n, MAX_WEIGHT_LB);
}

export function clampReps(reps) {
  const n = Math.round(Number(reps));
  if (!Number.isFinite(n) || n < 1) return 0;   // 0 = reject, caller re-prompts
  return Math.min(n, MAX_REPS);
}

export function clampSeconds(sec) {
  const n = Math.round(Number(sec));
  if (!Number.isFinite(n) || n < 1) return 0;
  return Math.min(n, MAX_SECONDS);
}

// Convert a stored lbs value into a number to PREFILL a display-unit input with
// (rounded to the nearest loadable step, no unit label). Complements formatWeight.
export function toDisplayWeight(lbs) {
  if (lbs == null || lbs === '' || isNaN(lbs)) return '';
  const kg = state.settings?.weightUnit === 'kg';
  const val = kg ? lbs / LBS_PER_KG : lbs;
  return Math.round(val * 2) / 2;
}

// ── DISTANCE ──
// Stored canonically in MILES (cardioLog.distanceMiles, activityLog.distance);
// shown in the unit picked in Settings. `settings.distanceUnit` existed from the
// start but nothing read it and there was no control, so km users got miles.
const KM_PER_MILE = 1.609344;
const _km = () => state.settings?.distanceUnit === 'km';
export function distUnitLabel() { return _km() ? 'km' : 'mi'; }
// Runs, rides and sports, the ones in the middle of a workout too: for what
// asks how far, how fast or how often. For minutes the workout itself counts.
// Functions, not consts: saving may ask for them while the app is still starting.
export function everyCardio() { return [...(state.cardioLog || []), ...inWorkouts(state.sessions)].sort((a, b) => (Date.parse(b?.date) || 0) - (Date.parse(a?.date) || 0)); }
export function everyMove() { return pastList({ ...state, gym: inWorkouts(state.sessions) }); }
// How far and how fast a swim or a row was. `e` is the entry, if it is one: a
// swim is said in the unit of the pool it was done in.
export function swimUnit() { const u = state.settings?.swimUnit; return u === 'yd' || u === 'm' ? u : _km() ? 'm' : 'yd'; }
const _inPool = (e) => cleanPool(e?.pool)?.unit || swimUnit();
export function waterSay(key, m, e = null) { return waterFar(key, m, _inPool(e), !!e && !(Number(e.distM) > 0)); }
export function waterRate(key, secPerM, e = null) { return waterPace(key, secPerM, _inPool(e)); }
export function climbSay(m) { return _km() ? `${Math.round(m).toLocaleString('en-US')} m` : `${Math.round(m * 3.28084).toLocaleString('en-US')} ft`; }
export function toDisplayDist(mi) {
  const n = Number(mi);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round((_km() ? n * KM_PER_MILE : n) * 100) / 100;
}
export function toStoredDist(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return NaN;
  return _km() ? n / KM_PER_MILE : n;
}

// Sensible increment for a weight input in the current unit (kg plates are finer).
export function weightInputStep() {
  return state.settings?.weightUnit === 'kg' ? 2.5 : 5;
}

// ── EXISTING FUNCTIONS ──

export function setProfile(profile) {
  if (profile && typeof profile === 'object') { profile.name = cleanText(profile.name, 60); profile.goals = goalsOf(profile); profile.goal = profile.goals[0]; if (state.profile?.baby && !('baby' in profile)) profile.baby = state.profile.baby; if (state.profile?.health && !('health' in profile)) profile.health = state.profile.health; if (state.profile?.seated && !('seated' in profile)) profile.seated = state.profile.seated; if (state.profile?.heart && !('heart' in profile)) profile.heart = state.profile.heart; }
  state.profile = profile;
  save();
}

export function setProgram(program) {
  state.program = program;
  state.onboarded = true;
  state.currentPhase = 1;
  state.currentWeek = 1;
  if (program?.splitDays?.length) program.weekOf = startWeek(program.splitDays);
  save();
}

// The phase and the week are one place in the plan: moving either moves both.
export function setPhase(n) {
  const total = state.program?.totalWeeks || 16;
  state.currentPhase = n;
  if (phaseOfWeek(state.currentWeek, total) !== n) state.currentWeek = firstWeekOf(n, total);
  if (state.program) state.program.weekOf = mondayOf(nowAt());
  save();
}
// Called when the app opens, comes back or a new day starts. True if it moved.
export function rollWeek(now = nowAt()) {
  const p = state.program; if (!p?.splitDays?.length) return false;
  const total = p.totalWeeks || 16, r = advance({ week: state.currentWeek, weekOf: p.weekOf, total, split: p.splitDays, sessions: state.sessions, log: state.workoutLog, now });
  if (r.weekOf === p.weekOf && !r.ended) return false;
  const moved = r.week !== state.currentWeek, was = phaseOfWeek(state.currentWeek, total), is = phaseOfWeek(r.week, total);
  p.weekOf = r.weekOf; state.currentWeek = r.week; if (r.ended) p.ended = true;
  if (is > was) state.currentPhase = is;   // a phase picked by hand holds until the plan reaches the next one
  save(); return moved;
}
// Other days for the same workouts. `since` keeps what was never due from
// being called still to do.
export function setPlanDays(days, start = 0) {
  const p = state.program, a = p && arrange(p.splitDays || [], days, start); if (!a) return false;
  p.phaseWorkouts = moveWorkouts(p.phaseWorkouts, a.from); p.splitDays = a.split; p.since = Date.now(); clearMoves('order', 'skip');
  save(); return true;
}

export function setWeek(n) {
  state.currentWeek = n;
  state.currentPhase = phaseOfWeek(n, state.program?.totalWeeks || 16);
  if (state.program) { state.program.weekOf = mondayOf(nowAt()); delete state.program.ended; }
  save();
}

export function logWorkout(entry) {
  if (entry && typeof entry === 'object') {
    if (entry.notes != null) entry.notes = cleanText(entry.notes, 2000);
    if (entry.label != null) entry.label = cleanText(entry.label, 120);
    if (entry.type  != null) entry.type  = cleanText(entry.type, 60);
  }
  state.workoutLog.unshift({ id: Date.now(), ...entry });
  if (state.workoutLog.length > LOG_MAX) state.workoutLog.length = LOG_MAX;
  save();
}

// Every workout, with its sets and the records they set.
export function clearLog() {
  state.workoutLog = []; state.sessions = []; state.prs = {}; _older = []; _shelf.clear();
  save();
}

// ── WORKOUTS PAST THE NEWEST ──
// The main store is written whole on every save and has a hard limit, so it holds
// the newest workouts set by set, about two years. The older ones are in the second
// store and are read from there at start; vault.js moves them and says how.
export const SESSIONS_HERE = 400;
const LOG_MAX = 3000;
let _older = [], _shelf = { put: async () => false, drop() {}, clear() {} };
export const setShelf = (s) => { _shelf = s; };
export const setOlder = (l) => { const on = new Set(state.workoutLog.filter((x) => x?.sum).map((x) => x.date)), here = new Set(state.sessions.map((x) => x?.date)); _older = l.filter((s) => on.has(s.date) && !here.has(s.date)).sort(_late); };
/** Every workout there is, newest first, also those from years ago. What only needs the last months reads state.sessions. */
export const everySession = () => (_older.length ? [...state.sessions, ..._older].sort(_late) : state.sessions);
export const olderHere = () => _older.length;
/** Moves all but the newest out of the main store, once `kept` has them safely. */
export async function moveOlder(max = SESSIONS_HERE) {
  if (state.sessions.length <= max) return true;
  const { over } = splitOff(state.sessions, [], max), was = state.sessions, n = was.length;
  if (!await _shelf.put(over)) return false;
  if (state.sessions !== was || was.length !== n) return false;   // something was logged or changed meanwhile: next time
  const s = splitOff(state.sessions, state.workoutLog, max);
  state.sessions = s.here; state.workoutLog = s.log; _older = [...s.over, ..._older].sort(_late);
  return save();
}
/** One of the older ones back into the main store, where it can be changed. */
export function bringBack(date) {
  const i = _older.findIndex((s) => s.date === date); if (i < 0) return;
  state.sessions = [...state.sessions, ..._older.splice(i, 1)].sort(_late);
  for (const l of state.workoutLog) if (l.date === date) delete l.sum;
  // Only out of there once it is safely here.
  if (save()) _shelf.drop([date]);
}

// ── CHANGING WHAT WAS LOGGED ──
// A workout is known by its date in both lists. A record goes with the set that
// made it: the next best one takes its place, however long ago.
const _late = (a, b) => (Date.parse(b?.date) || 0) - (Date.parse(a?.date) || 0);
const _liftsOf = (...l) => [...new Set(l.flatMap((s) => (s?.exercises || []).map((e) => e?.exId)).filter((id) => typeof id === 'string' && Object.hasOwn(EXERCISES, id)))];
const _madeBy = (pr, s) => !!pr && Math.abs(Date.parse(pr.date) - Date.parse(s.date)) < 18 * 36e5 && (s.exercises || []).some((e) => state.prs[e.exId] === pr && (e.sets || []).some((x) => x?.weight === pr.weight && x?.reps === pr.reps));
function _settleRecords(ids, gone, from) {
  const every = everySession();
  for (const id of ids) {
    if (gone.has(id)) delete state.prs[id];
    const best = recordFrom(every, id); if (best && best.e1rm > (state.prs[id]?.e1rm || 0)) state.prs[id] = best;
  }
  // Later workouts were judged against the set that has changed.
  if (state.sessions.length >= 400) return;
  const set = new Set(ids);
  for (const s of state.sessions) if (Array.isArray(s.prExIds) && Date.parse(s.date) >= from && _liftsOf(s).some((id) => set.has(id))) s.prExIds = [...s.prExIds.filter((id) => !set.has(id)), ...recordsIn(s, state.sessions).filter((id) => set.has(id))];
}
const _keepOf = () => { const c = structuredClone; return { sessions: c(state.sessions), workoutLog: c(state.workoutLog), prs: c(state.prs), goalProgram: c(state.goalProgram), p500: c(state.p500) }; };
// Undo puts back this workout and what hung on it, and leaves alone anything
// logged since.
function _undoTo(was, date, next = null) {
  const s = was.sessions.find((x) => x.date === date), l = was.workoutLog.find((x) => x.date === date), here = (x) => x.date !== date && x.date !== next;
  return () => {
    const since = _liftsOf(s, state.sessions.find((x) => x.date === (next || date)));
    state.sessions = [...state.sessions.filter(here), ...(s ? [s] : [])].sort(_late); state.workoutLog = [...state.workoutLog.filter(here), ...(l ? [l] : [])].sort(_late);
    for (const id of since) if (was.prs[id]) state.prs[id] = was.prs[id]; else delete state.prs[id];
    _settleRecords(since, new Set(), Date.parse(date));
    if (was.goalProgram && state.goalProgram?.id === was.goalProgram.id) state.goalProgram.done = [...new Set([...(state.goalProgram.done || []), ...(was.goalProgram.done || [])])];
    if (was.p500 && state.p500) { state.p500.log = was.p500.log; state.p500.lifts = was.p500.lifts; }
    return save();
  };
}
/** Take one workout out of the history. Returns the way back, or null. */
export function deleteWorkout(date) {
  bringBack(date);
  const s = state.sessions.find((x) => x.date === date); if (!s && !state.workoutLog.some((l) => l.date === date)) return null;
  const was = _keepOf(), ids = _liftsOf(s), gone = new Set(s ? ids.filter((id) => _madeBy(state.prs[id], s)) : []);
  state.sessions = state.sessions.filter((x) => x !== s); state.workoutLog = state.workoutLog.filter((l) => l.date !== date);
  _settleRecords(ids, gone, Date.parse(date));
  // It was one of a plan's workouts, so that one is to do again.
  const gp = state.goalProgram, k = /^program-(.+)-(w\d+d\d+)$/.exec(s?.workoutId || '');
  if (gp && k && k[1] === gp.id && !state.sessions.some((x) => x.workoutId === s.workoutId && Date.parse(x.date) >= (Number(gp.startedAt) || Date.parse(gp.startedAt) || 0))) gp.done = (gp.done || []).filter((x) => x !== k[2]);
  if (s?.p500 && state.p500) {
    state.p500.log = (state.p500.log || []).filter((x) => x.ref !== s.id);
    const lift = state.p500.lifts?.trap_dl, h = lift?.hist?.at(-1); if (h && s.p500.tpl === 'lower' && h.date === s.p500.date) { lift.hist.pop(); lift.work = h.from; }
  }
  // The best of a challenge goes with the workout it was set in.
  const g = s?.game?.k === 'feat' && getFeat(s.game.id), feats = g && { ...(state.play?.feats || {}) };
  if (g && state.play) { const b = bestFrom(everySession(), g, s.game.lv); state.play.feats = { ...feats }; if (b) state.play.feats[`${g.id}.${s.game.lv}`] = b; else delete state.play.feats[`${g.id}.${s.game.lv}`]; }
  save(); const undo = _undoTo(was, date); return !g ? undo : () => { if (state.play) state.play.feats = feats; return undo(); };
}
/** Put a changed workout in place of the one logged on `date`. Returns the way back, or null. */
export function replaceWorkout(date, next) {
  bringBack(date);
  const i = state.sessions.findIndex((x) => x.date === date); if (i < 0) return null;
  const was = _keepOf(), old = state.sessions[i], ids = _liftsOf(old, next), gone = new Set(ids.filter((id) => _madeBy(state.prs[id], old)));
  const s = { ...old, ...next, id: old.id, workoutLabel: cleanText(next.workoutLabel ?? old.workoutLabel, 120), notes: cleanText(next.notes ?? old.notes, 2000), exercises: _cleanLogged(next.exercises || old.exercises) };
  if (!Array.isArray(s.prExIds)) s.prExIds = [];
  state.sessions[i] = s; state.sessions.sort(_late);
  const l = { ...(state.workoutLog.find((x) => x.date === date) || { id: old.id, type: s.workoutType || 'strength', phase: state.currentPhase, week: state.currentWeek }), date: s.date, label: s.workoutLabel, notes: s.notes, totalVolume: s.totalVolume, duration: s.durationMinutes };
  state.workoutLog = [...state.workoutLog.filter((x) => x.date !== date), l].sort(_late);
  _settleRecords(ids, gone, Math.min(Date.parse(date), Date.parse(s.date)));
  const p = s.p500 && state.p500?.log?.find((x) => x.ref === s.id); if (p?.actual) p.actual = { sets: s.exercises.flatMap((e) => e.sets.filter((x) => x.completed && !x.warmup)).length, volume: Math.round(s.totalVolume || 0), min: s.durationMinutes || 0 };
  save(); return _undoTo(was, date, s.date);
}
/** A new name for one. */
export function renameWorkout(date, name) {
  const n = cleanText(name, 120).trim(); if (!n) return false; bringBack(date);
  for (const s of state.sessions) if (s.date === date) s.workoutLabel = n;
  for (const l of state.workoutLog) if (l.date === date) l.label = n;
  return save();
}
export function easeLift(id) { if (!isValidId(id)) return null; const was = state.eased[id]; state.eased[id] = Date.now(); save(); return () => { if (was) state.eased[id] = was; else delete state.eased[id]; save(); }; }

export function resetAll() {
  for (const id of Object.keys(state.customExercises || {})) removeExercise(id);
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, freshState()); _older = [];
  setOwnPlans([]);
  try { localStorage.removeItem(KEY); } catch { /* storage blocked: state is reset in memory regardless */ }
}

// ── NEW: PROFILE ──

export function updateProfile(patches) {
  if (!state.profile) state.profile = {};
  Object.assign(state.profile, patches);
  save();
}

// Goals feed the calorie target, so today's is worked out again with them.
export function setGoals(goals) {
  if (!state.profile) return;
  state.profile.goals = goalsOf({ goals });
  state.profile.goal = state.profile.goals[0];
  if (state.profile.tdee) Object.assign(state.profile, calcMacros(burnNow(), state.profile.goals, _foodProfile().weight, state.profile));
  const today = state.nutritionLog.find((d) => d?.date === localDateStr());
  if (today) today.target = _goalOn(today.date);
  save();
}

// ── DISPLAY NAME (guest / free mode safe) ──
// Name is optional; default gracefully everywhere it's shown.
export function displayName() {
  const n = (state.profile?.name || '').trim();
  return n || 'Athlete';
}

// ── GYM / EQUIPMENT PROFILES (v3.0) ──

// The active owned-item list. Falls back to the profile's onboarding preset
// (mapped to items) so equipment works even before any profile is saved.
// full_gym is derived from EQUIP_ITEMS rather than listed again: this copy had
// already drifted from the one in exercises.js, so any item added there was
// silently missing from "full gym" here.
const _PRESET_ITEMS = {
  bodyweight: [],
  bands:      ['resistance_bands'],
  kettlebell: ['kettlebell'],
  dumbbells:  ['dumbbells','bench'],
  home_basic: ['dumbbells','resistance_bands','pull_up_bar','bench'],
  full_gym:   EQUIP_ITEMS.map(i => i.id),
};

export function getOwnedItems() {
  const active = state.gymProfiles.find(p => p.id === state.activeGymId);
  if (active) return active.items.slice();
  return (_PRESET_ITEMS[state.profile?.equipment] || _PRESET_ITEMS.full_gym).slice();
}

// What is within reach right now: today's place if one was chosen.
export function ownedToday() { return todayMods().items?.slice() || getOwnedItems(); }

// ── THE WEIGHTS THERE ARE ──
// Kept with the saved gym in use, else in the settings. Somewhere else for today,
// or away, nobody knows what is there, so nothing is held back.
const _weightKey = () => (state.settings?.weightUnit === 'kg' ? 'kg' : 'lbs');
const _homeGym = () => state.gymProfiles.find((p) => p.id === state.activeGymId);
export function elsewhere() { const it = todayMods().items; if (!it) return false; const here = new Set(getOwnedItems()); return it.length !== here.size || it.some((i) => !here.has(i)); }
/** 'plates' | 'dumbbells' | 'kettlebells': what there is, in the unit used, or null for all there are. */
export function weightsAt(kind) { const g = _homeGym(), v = (g?.weights || state.settings || {})[kind]?.[_weightKey()]; return v || null; }
export function weightsHere(kind) { const v = elsewhere() ? null : weightsAt(kind); return Array.isArray(v) && !v.length ? null : v; }
export function setWeights(kind, v) {
  if (!['plates', 'dumbbells', 'kettlebells'].includes(kind)) return; const g = _homeGym(), s = state.settings, u = _weightKey();
  if (g && !g.weights) g.weights = cleanWeights({ plates: s.plates, dumbbells: s.dumbbells, kettlebells: s.kettlebells });
  const to = g ? g.weights : s; to[kind] = { lbs: null, kg: null, ...(to[kind] || {}), [u]: kind === 'plates' ? cleanPlates(v, u) : cleanSizes(v) }; save();
}
// Bands: { by: 'name' | 'number', have: [1–5] | null }. Whoever wrote numbers
// down before there was a choice goes on with numbers.
let _bandBy = null;
export function bandsNow() {
  const b = state.settings?.bands, l = Array.isArray(b?.have) ? [1, 2, 3, 4, 5].filter((n) => b.have.includes(n)) : [];
  if (!_bandBy) { let num = false, named = false; for (const s of state.sessions) for (const e of s?.exercises || []) if (bandMove(e?.exId)) for (const x of e.sets || []) { if (x?.band) named = true; else if (x?.weight > 0) num = true; } _bandBy = num && !named ? 'number' : 'name'; }
  return { by: b?.by === 'number' || b?.by === 'name' ? b.by : _bandBy, have: l.length ? l : null };
}
export function setBandsNow(v) { state.settings = { ...state.settings, bands: { ...bandsNow(), ...v } }; save(); }
setBandsOwned(() => { const b = bandsNow(); return b.by === 'number' ? false : elsewhere() ? null : b.have; });
setOwnRack((impl) => (impl === 'dumbbell' ? weightsHere('dumbbells') : impl === 'kettlebell' ? weightsHere('kettlebells') : null));

export function saveGymProfile(name, items) {
  const id = Date.now();
  const label = cleanText(name, 40) || `Setup ${state.gymProfiles.length + 1}`;
  state.gymProfiles.push({ id, name: label, items: items.slice() });
  state.activeGymId = id;
  save();
  return id;
}

export function setActiveGym(id) {
  state.activeGymId = id;
  save();
}

export function renameGymProfile(id, name) {
  const gp = state.gymProfiles.find(p => p.id === id);
  const label = cleanText(name, 40);
  if (!gp || !label) return false;
  gp.name = label;
  save();
  return true;
}

export function deleteGymProfile(id) {
  state.gymProfiles = state.gymProfiles.filter(p => p.id !== id);
  if (state.activeGymId === id) state.activeGymId = state.gymProfiles[0]?.id ?? null;
  save();
}

// ── OVERLOAD MODE (rotating A/B/C variant) ──

export function getOverloadVariant() {
  const n = Math.trunc(Number(state.overloadState?.nextVariant)); return Number.isFinite(n) ? ((n % 3) + 3) % 3 : 0;
}

export function advanceOverloadVariant() {
  if (!state.overloadState) state.overloadState = { nextVariant: 0 };
  state.overloadState.nextVariant = (getOverloadVariant() + 1) % 3;
  save();
}

// ── NEW: SESSIONS (per-set workout logs) ──

// Returns false if the session did not reach storage, so the caller can say so
// instead of showing a success summary for data that was dropped.
function _cleanLogged(list) { return (list || []).map((e) => ({ ...e, exName: cleanText(e.exName, 120), sets: (e.sets || []).map((x) => (x?.note != null ? { ...x, note: cleanText(x.note, 120) } : x)) })); }
export function logSession(session) {
  const safe = {
    ...session,
    workoutLabel: cleanText(session.workoutLabel, 120),
    notes: cleanText(session.notes, 2000),
    exercises: _cleanLogged(session.exercises),
  };
  state.sessions.unshift({ id: Date.now(), ...safe });
  // Also create a workoutLog entry
  logWorkout({
    date: session.date,
    label: safe.workoutLabel,
    type: session.workoutType || 'strength',
    phase: state.currentPhase,
    week: state.currentWeek,
    sessionId: session.id,
    totalVolume: session.totalVolume,
    duration: session.durationMinutes,
    notes: cleanText(session.notes, 2000) || '',
  });
  // One for an earlier day goes where that day is: every reader takes these
  // lists as newest first.
  const late = (a, b) => (Date.parse(b?.date) || 0) - (Date.parse(a?.date) || 0);
  if (session.past) { state.sessions.sort(late); state.workoutLog.sort(late); }
  // Only where there is no second store to move them to.
  if (state.sessions.length > SESSIONS_HERE + 80) { const s = splitOff(state.sessions, state.workoutLog, SESSIONS_HERE); state.sessions = s.here; state.workoutLog = s.log; }
  save();
}

export function getSessionsForExercise(exId, limit = 10) {
  return state.sessions
    .filter(s => !s.game && s.exercises?.some(e => e.exId === exId))   // reps out of a deck of cards are no guide to a set
    .slice(0, limit);
}

// ── NEW: CARDIO LOG ──

// Years of imported history has to fit; an entry is 150 to 300 bytes.
export const ROUTES_HERE = 20;
const CARDIO_MAX = 2500, ACTIVITY_MAX = 2500, SLEEP_MAX = 2500;

/**
 * Add imported history in one save (see engine/health-import.js, which has
 * already bounded the numbers and dropped what the log holds). Returns
 * { ok, undo, spare }: if storage is full nothing is kept, and undo() puts back
 * exactly what was there. `maps` gives entries already here the route they lack.
 * `spare` is the routes past the 20 newest, for the second store (vault.js).
 */
export function addImported({ workouts = [], body = [], sleep = [], rhr = [], maps = [] }) {
  const KEYS = ['cardioLog', 'activityLog', 'bodyLog', 'sleepLog', 'metricDefs', 'metricLog'];
  const before = Object.fromEntries(KEYS.map((k) => [k, state[k]]));
  const restore = () => { Object.assign(state, before); return save(); };
  const cardio = [], activity = [];
  for (const w of workouts) {
    const name = cleanText(w.name, 120) || '';
    if (w.log === 'cardio') {
      const route = Array.isArray(w.route) && w.route.length > 1 ? w.route : null;
      cardio.push({ id: _uid(), date: new Date(w.start).toISOString(), type: w.type, ...(w.activity ? { activity: w.activity } : {}),
        distanceMiles: w.distM ? Math.round((w.distM / 1609.344) * 1000) / 1000 : null, distM: w.distM || 0,
        durationMinutes: Math.round(w.sec / 6) / 10, durationSeconds: w.sec, timeSec: w.sec, avgHR: w.hr || null, ...(w.maxHR ? { maxHR: w.maxHR } : {}), ...(cleanBins(w.hrBins) ? { hrBins: cleanBins(w.hrBins) } : {}), from: w.from,
        ...(w.indoor && w.activity ? { surface: 'Indoor' } : {}), ...(w.climbM ? { elevGainFt: Math.round(w.climbM * 3.28084) } : {}), ...(w.watts && w.activity === 'ride' ? { watts: w.watts } : {}),
        ...(route ? { source: 'gps', surface: 'Outdoor', route, splits: w.splits || [], splitM: w.splitM || 0 } : {}), notes: name });
    } else {
      const e = { type: w.type, durationMin: Math.round(w.sec / 60), date: localDateStr(new Date(here(w.start))), start: w.start, distance: w.distM ? Math.round(w.distM / 16.09344) / 100 : null,
        hr: w.hr || null, notes: [cleanText(w.label, 60), name].filter(Boolean).join(' · '), from: w.from };
      activity.push({ id: _uid(), ...e, calories: w.kcal || _calcActivityCalories(e) });
    }
  }
  const newest = (key) => (a, b) => String(b?.[key] || '').localeCompare(String(a?.[key] || ''));
  state.cardioLog = [...cardio, ...before.cardioLog].sort((a, b) => (Date.parse(b?.date) || 0) - (Date.parse(a?.date) || 0)).slice(0, CARDIO_MAX);
  const lost = new Map(maps.map((m) => [m.id, m]));
  if (lost.size) state.cardioLog = state.cardioLog.map((e) => {
    const m = lost.get(e?.id);
    if (!m) return e;
    if (m.hr && !(Number(e.avgHR) > 0)) e = { ...e, avgHR: m.hr, ...(m.maxHR ? { maxHR: m.maxHR } : {}), ...(cleanBins(m.hrBins) ? { hrBins: cleanBins(m.hrBins) } : {}) };
    return m.route && !e.route && !e.routeKept ? { ...e, source: 'gps', surface: 'Outdoor', route: m.route, timeSec: e.timeSec || Math.round((e.durationMinutes || 0) * 60), ...(e.splits?.length ? {} : { splits: m.splits, splitM: m.splitM }) } : e;
  });
  // Routes are the heavy part: the 20 newest stay here, the rest go beside.
  let kept = 0; const spare = [];
  state.cardioLog = state.cardioLog.map((e) => { if (!e?.route || ++kept <= ROUTES_HERE) return e; const { route, ...rest } = e; spare.push({ id: e.id, date: e.date, route }); return { ...rest, routeKept: true }; });
  state.activityLog = [...activity, ...before.activityLog].sort(newest('date')).slice(0, ACTIVITY_MAX);
  state.bodyLog = [...body.map((b) => ({ id: _uid(), date: new Date(b.ms).toISOString(), weight: b.weight, bodyFatPct: b.fat, measurements: {}, notes: '', from: 'apple' })), ...before.bodyLog];
  _sortBodyLog();
  state.bodyLog = state.bodyLog.slice(0, BODY_LOG_MAX);
  // Quality is not something a watch can say, so it is left out of the entry
  // and counted as average in the score.
  state.sleepLog = [...sleep.map((n) => ({ id: _uid(), date: n.day, bedtime: n.bed, wakeTime: n.wake, durationHours: n.hours, score: _calcSleepScore(n.hours, 3), notes: '', from: 'apple' })), ...before.sleepLog].sort(newest('date')).slice(0, SLEEP_MAX);
  if (rhr.length) {
    state.metricDefs = { ...before.metricDefs };
    let id = Object.keys(state.metricDefs).find((k) => state.metricDefs[k]?.name?.toLowerCase() === 'resting heart rate');
    if (!id) { id = 'm_resting_heart_rate'; state.metricDefs[id] = _cleanMetricDef({ name: 'Resting heart rate', unit: 'bpm', dir: 'down', decimals: 0 }); }
    const have = new Set(before.metricLog.filter((e) => e.metric === id).map((e) => localDateStr(e.date)));
    state.metricLog = [...rhr.filter((r) => !have.has(r.day)).map((r) => ({ id: _uid(), metric: id, value: r.v, date: new Date(r.ms).toISOString() })), ...before.metricLog]
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, METRIC_LOG_MAX);
  }
  if (!save()) { restore(); return { ok: false, undo: () => {}, spare: [] }; }
  return { ok: true, undo: restore, spare };
}

/**
 * Years of sets from another app, in one save (read by engine/csv-workouts.js,
 * named and given in lbs by the import dialog). A workout already here is left
 * alone; one brought in before v3.86, which lost its time, its warm-ups and
 * some of its lifts, is put right. `own` is { name: exercise } to make, and an
 * exercise in a session names one of those with `own` in place of `exId`.
 * → { ok, added, better, here, old, records, undo }
 */
export function addLifts({ sessions, own = {}, runs = [] }) {
  const KEYS = ['sessions', 'workoutLog', 'prs', 'customExercises', 'cardioLog', 'activityLog', 'bodyLog', 'sleepLog'], before = Object.fromEntries(KEYS.map((k) => [k, state[k]])), made = {};
  const restore = () => { Object.assign(state, before); if (_older !== wasOlder) { const had = new Set(wasOlder.map((x) => x.date)); _shelf.drop(_older.map((x) => x.date).filter((d) => !had.has(d))); if (had.size) _shelf.put(wasOlder); _older = wasOlder; } for (const id of Object.values(made)) removeExercise(id); return save(); };
  const all = everySession(), wasOlder = _older, { fresh, old, here } = newLifts(sessions, all, before.workoutLog);
  state.customExercises = { ...before.customExercises };
  const idOf = (name) => made[name] ||= (() => { const base = `custom_${cleanText(name, 80).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'exercise'}`; let id = base, n = 2; while (state.customExercises[id]) id = `${base}_${n++}`; state.customExercises[id] = cleanCustomExercise(own[name]); upsertExercise(id, state.customExercises[id]); return id; })();
  const taken = new Set([...all, ...before.workoutLog].map((x) => x?.id)), gone = new Set(old), dates = new Set(old.map((x) => x.date)), drop = (x) => gone.has(x) || (dates.has(x?.date) && old.some((o) => o.date === x.date && o.workoutLabel === x.label));
  const list = fresh.map((s) => {
    let id = s.start; while (taken.has(id)) id++; taken.add(id);
    const by = new Map(), turn = {};
    for (const e of s.exercises) { const ex = e.exId || (own[e.own] ? idOf(e.own) : null); if (!isValidId(ex)) continue; if (!by.has(ex)) { by.set(ex, []); if (e.turn) turn[ex] = `turn_${cleanText(e.turn, 12)}`; } by.get(ex).push(...e.sets); }
    const exercises = _cleanLogged([...by].map(([exId, sets]) => ({ exId, exName: EXERCISES[exId]?.name || exId, ...(turn[exId] ? { groupId: turn[exId] } : {}), sets: sets.map((x, i) => ({ setNum: i + 1, ...x })) })));
    return { id, date: new Date(id).toISOString(), workoutLabel: cleanText(s.label, 120) || 'Workout', workoutType: 'strength', exercises, totalVolume: Math.round(exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + (x.warmup ? 0 : x.weight * x.reps), 0), 0)), durationMinutes: s.min || 0, notes: cleanText(s.notes, 2000) || '', imported: true, from: cleanText(s.from, 20), ...(s.with ? { with: cleanText(s.with, 24) } : {}) };
  }).filter((s) => s.exercises.length);
  const every = [...list, ...all.filter((x) => !drop(x))].sort(_late);
  // The records of all of it, also of what is too old to keep set by set.
  state.prs = { ...before.prs }; let records = 0;
  for (const x of old) for (const e of x.exercises || []) if (/^imp_/.test(e.exId) || _madeBy(state.prs[e.exId], x)) delete state.prs[e.exId];
  for (const [id, log] of liftLog(every)) { const best = log.reduce((a, b) => (b.load > (a?.load || 0) ? b : a), null); if (best?.set && Math.round(best.load) > (state.prs[id]?.e1rm || 0)) { state.prs[id] = { weight: best.set.weight, reps: best.set.reps, date: best.date, e1rm: Math.round(best.load) }; records++; } }
  state.workoutLog = [...list.map((s) => ({ id: s.id, date: s.date, label: s.workoutLabel, type: 'strength', sessionId: s.id, totalVolume: s.totalVolume, duration: s.durationMinutes, notes: s.notes })), ...before.workoutLog.filter((x) => !drop(x))].sort(_late).slice(0, LOG_MAX);
  const cut = splitOff(every, state.workoutLog, SESSIONS_HERE); state.sessions = cut.here; state.workoutLog = cut.log;
  const said = { added: list.length - old.length, better: old.length, here, records, brief: cut.over.length, lost: Math.max(0, before.workoutLog.length + list.length - old.length - LOG_MAX), first: list.at(-1)?.date };
  if (runs.length ? !addImported({ workouts: runs }).ok : !save()) { restore(); return { ok: false }; }
  if (cut.over.length || wasOlder.length) _older = cut.over;
  // The second store may refuse; then the older ones are what they came to.
  const kept = cut.over.length ? _shelf.put(cut.over).then((ok) => { if (!ok && _older === cut.over) _older = wasOlder; return ok; }) : Promise.resolve(true);
  return { ok: true, ...said, kept, ids: made, undo: restore };
}

export function addCardioEntry(entry) {
  if (entry && typeof entry === 'object') {
    if (entry.notes != null) entry.notes = cleanText(entry.notes, 2000);
    if (entry.type  != null) entry.type  = cleanText(entry.type, 60);
    if (entry.distanceMiles != null) entry.distanceMiles = clampAmount(entry.distanceMiles, 1000, 2) || null;
    if (entry.durationMinutes != null) {
      entry.durationMinutes = clampAmount(entry.durationMinutes, 1440, 1);
      entry.durationSeconds = Math.round(entry.durationMinutes * 60);
    }
    if (entry.avgHR != null) entry.avgHR = clampAmount(entry.avgHR, 250, 0) || null;
    const g = entry.gear === undefined && gearFor(state.gear, kindOf(entry)); if (g) entry.gear = g.id;
  }
  state.cardioLog.unshift({ id: _uniqueId(state.cardioLog), ...entry });
  if (state.cardioLog.length > CARDIO_MAX) state.cardioLog.length = CARDIO_MAX;
  updateStreak();
  save();
}

// ── LOG-HUB HELPERS ──

// The calendar day in the user's own timezone. `toISOString().slice(0,10)` is
// the UTC day: in Los Angeles everything logged after 4pm landed on tomorrow
// (and today's food log emptied itself mid-afternoon); in Tokyo breakfast was
// filed under yesterday.
export function localDateStr(d = new Date(nowAt())) {
  const dt = d instanceof Date ? d : wasAt(d);
  return `${String(dt.getFullYear()).padStart(4, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

// A finite number in [0, max], rounded to `dp` decimals; anything else is 0.
// `min="0"` on an input stops neither a typed "-500" nor "1e308".
export function clampAmount(v, max, dp = 1) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const f = 10 ** dp;
  return Math.round(Math.min(n, max) * f) / f;
}

// Date.now() collides when two entries are written in the same millisecond
// (a double-tapped button), and then deleting one deletes both.
function _uniqueId(list) {
  let id = Date.now();
  while (list.some(e => e?.id === id)) id++;
  return id;
}

// ── NEW: NUTRITION ──

// Streak days are LOCAL calendar days, like every log page. They used to be
// UTC days, so in Los Angeles an evening session counted toward tomorrow and
// the streak disagreed with the 7-day strip for a third of every day.
function todayStr() {
  return localDateStr();
}

const NUTRITION_MAX = 2000, FOOD_DAYS = 400;   // days in all, and those with every food; what someone usually eats is read from these
/** Older days keep what they came to, as one entry. */
export function foldFood(max = FOOD_DAYS) {
  for (const d of state.nutritionLog.slice(max)) if (!d.had && d.entries?.length) {
    const t = Object.fromEntries(_MACROS.map((k) => [k, Number(d[k]) || 0]));
    d.had = d.entries.length; d.entries = [{ id: 1, name: 'Everything that day', meal: 'Snack', sum: true, ...t }]; delete d.totals;
  }
}
const _emptyFoodDay = (date) => ({ date, calories: 0, protein: 0, carbs: 0, fat: 0, entries: [], water: 0, target: _goalOn(date) });

/** One day as it stands, to look at. Never makes one: a page that is only read writes nothing. */
export function nutritionDay(date = localDateStr()) {
  const day = state.nutritionLog.find((d) => d?.date === date) || _emptyFoodDay(date);
  // Today's goal follows the profile, which may have been filled in since breakfast.
  // A day that is over keeps its own, unless it turned out a training day after the last meal.
  const late = day.target?.kind === 'rest' && !day.as && ownFood()?.rest && date < localDateStr() && dayKind(date) === 'train';
  return (date === localDateStr() || late) && hasFoodGoal() ? { ...day, target: _goalOn(date) } : day;
}

// The same day, to write to: made, in its place by date, when there is none.
function _foodDay(date = localDateStr()) {
  if (!Array.isArray(state.nutritionLog)) state.nutritionLog = [];
  let day = state.nutritionLog.find((d) => d?.date === date);
  // A day that came from an older save or a restored backup may be missing
  // fields the page reads unguarded — `today.entries.length` threw and blanked
  // the whole Nutrition page. Normalise whatever we found, not just new days.
  if (day) {
    if (!Array.isArray(day.entries)) day.entries = [];
    for (const k of ['calories', 'protein', 'carbs', 'fat', 'water']) {
      if (!Number.isFinite(day[k])) day[k] = 0;
    }
    if (!day.target) day.target = _goalOn(date);
  } else {
    day = _emptyFoodDay(date);
    const at = state.nutritionLog.findIndex((d) => !(String(d?.date || '') > date));
    state.nutritionLog.splice(at < 0 ? state.nutritionLog.length : at, 0, day);
    if (state.nutritionLog.length > NUTRITION_MAX) state.nutritionLog.length = NUTRITION_MAX;
    if (state.nutritionLog.length > FOOD_DAYS) foldFood();
  }
  if (date === localDateStr() && hasFoodGoal()) day.target = _goalOn(date);
  return day;
}
export function getTodayNutrition() { return _foodDay(); }

// 5:2 is two days a week with little food. On one of those the day's goal is that,
// and nothing else; someone young, or light already, is never given one.
export const LOW_KCAL = 500;
export const noLowDays = () => (state.profile ? whyNoDeficit(_foodProfile()) : null);
export const goalFloor = () => (state.profile ? leastGoal(_foodProfile()) : null);
export const isLowDay = (date = localDateStr()) => (state.settings?.fasting52Days || []).includes((new Date(`${date}T12:00`).getDay() + 6) % 7) && !noLowDays() && !fastWaits();
const _goalOn = (date) => { if (isLowDay(date)) return { calories: LOW_KCAL, low: true }; const kind = dayKind(date); return kind ? { ..._calcNutritionTarget(kind), kind } : _calcNutritionTarget(); };
/** The usual goal, whatever kind of day it is: with two of them, what they come to on average over a week. */
export const foodGoal = () => { if (!ownFood()?.rest) return _calcNutritionTarget(); const n = Math.max(0, Math.min(7, Math.round(Number(state.profile?.daysPerWeek) || 3))); return meanGoal(_calcNutritionTarget('train'), _calcNutritionTarget('rest'), n); };
// Other numbers on rest days (`rest` in their own goal). Which kind a day is comes from
// the plan and the log (pages.js says it), unless they said so themselves for that day.
let _trains = () => false;
export const setTrainDays = (fn) => { _trains = fn; };
export function dayKind(date = localDateStr()) {
  if (!ownFood()?.rest) return ''; const said = state.nutritionLog.find((d) => d?.date === date)?.as;
  return said === 'train' || said === 'rest' ? said : _trains(date) ? 'train' : 'rest';
}
/** → undo */
export function setDayKind(date, kind) {
  const d = _foodDay(date), was = d.as, put = (k) => { if (k) d.as = k; else delete d.as; d.target = _goalOn(date); save(); };
  put(kind); return () => put(was);
}
function _calcNutritionTarget(kind = '') {
  if (!state.profile?.tdee && ownFood()) return withOwn(null, ownOn(ownFood(), kind), leastFood().kcal) || withOwn(null, {});
  if (!state.profile?.tdee) return { calories: 2000, protein: 150, carbs: 200, fat: 67 };
  return _goalAt(burnNow(), kind);
}
const _goalAt = (kcal, kind = '') => { const p = _foodProfile(); return withOwn(calcMacros(kcal, goalsOf(p), p.weight, p), ownOn(ownFood(), kind), leastFood().kcal); };
// Numbers of their own (engine/bmr.js), never held under what is safe for them: that is asked each time, since it can change.
export const ownFood = () => cleanOwn(state.settings?.foodOwn), hasFoodGoal = () => !!(state.profile?.tdee || ownFood());
export const leastFood = () => leastKcal(_foodProfile(), state.profile?.tdee ? burnNow() : 0);
/** What the app itself would say, without them; null when it does not know enough. */
export const appFoodGoal = () => { const p = _foodProfile(); return state.profile?.tdee ? calcMacros(burnNow(), goalsOf(p), p.weight, p) : null; };
/** → undo */
export function setOwnFood(v) {
  const was = state.settings.foodOwn, put = (x) => { if (x) state.settings.foodOwn = x; else delete state.settings.foodOwn; const d = state.nutritionLog.find((y) => y?.date === localDateStr()); if (d) d.target = _goalOn(d.date); save(); };
  put(cleanOwn(v)); return () => put(was);
}
export const waterGoal = () => { const n = Number(state.settings?.waterGoal); return Number.isInteger(n) && n >= 1 && n <= 20 ? n : 8; };
export function setWaterGoal(n) { const was = state.settings.waterGoal; state.settings.waterGoal = Math.min(20, Math.max(1, Math.round(Number(n)) || 8)); save(); return () => { if (was === undefined) delete state.settings.waterGoal; else state.settings.waterGoal = was; save(); }; }

// ── WHAT SOMEONE BURNS IN A DAY ─────────────────────────────────────────────
// The formula, from their latest weight, until food and weigh-ins say better.
const _dayOf = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : Number.isFinite(Date.parse(d)) ? localDateStr(d) : '');
const _weighs = () => (state.bodyLog || []).filter((b) => Number(b?.weight) > 0).map((b) => ({ date: _dayOf(b.date), weight: Number(b.weight) }));
function _foodProfile() {
  const p = state.profile || {}, from = localDateStr(new Date(nowAt() - 60 * 864e5));
  const w = _weighs().filter((x) => x.date >= from).sort((a, b) => b.date.localeCompare(a.date))[0];
  return w ? { ...p, weight: w.weight } : p;
}
export function burnFormula() { const p = _foodProfile(); return p.tdee ? calcTDEE(calcBMR(p), p.activityLevel) || p.tdee : null; }
export const burnNow = () => useBurn(state.burn, burnFormula());
export function burnRead() {
  const formula = burnFormula(); if (!formula) return null;
  return learnBurn({ food: state.nutritionLog, weights: _weighs(), today: localDateStr(), formula, low: state.settings?.fasting52Days || [] });
}
/** A new goal worth offering today, or null: { read, from, to, now, next }. `ask` ignores a recent no. */
export function burnOffer({ ask = false } = {}) {
  if (state.profile?.baby || ownFood()?.calories || ownFood()?.rest) return null;     // a number they were given is not argued with
  const read = burnRead(), from = burnNow(); if (read?.status !== 'ready') return null;
  // A step is given a week before the next one, however it is asked for.
  if (Date.now() - (state.burn?.at || 0) < BURN.wait * 864e5 || (!ask && (state.settings.foodGoal === false || Date.now() - (state.burn?.no || 0) < BURN.no * 864e5))) return null;
  const to = stepBurn(from, read.burn);
  // Someone young, or light already, is never moved to less food by a log that may be missing some.
  if (to < from && (whyNoDeficit(_foodProfile()) || onGlp())) return null;
  const now = _goalAt(from), next = _goalAt(to);
  return Math.abs(next.calories - now.calories) < BURN.worth ? null : { read, from, to, now, next };
}
/** Use this many kcal a day, or null for the formula. Returns an undo. */
export function setBurn(kcal, { no = 0 } = {}) {
  const was = state.burn; state.burn = cleanBurn({ kcal, at: kcal ? Date.now() : 0, no }); save();
  return () => { state.burn = was; save(); };
}
export const burnLater = () => { state.burn = cleanBurn({ kcal: state.burn?.kcal, at: state.burn?.at, no: Date.now() }); return save(); };

const _MACROS = ['calories', 'protein', 'carbs', 'fat'];

// Totals are re-derived and rounded rather than accumulated: repeated
// `+= 3.3` / `-= 8` left fat at 0.30000000000000007g after a delete.
function _addMacros(day, item, sign) {
  for (const k of _MACROS) {
    const v = (Number(day[k]) || 0) + sign * (Number(item[k]) || 0);
    day[k] = Math.max(0, Math.round(v * 10) / 10);
  }
}

// How much it was: so many of a unit, the grams in one (0: not known), and which food in data/foods.js.
function _cleanAmt(a) {
  if (!a || typeof a !== 'object') return null;
  const n = Number(a.n), g = Number(a.g), u = typeof a.u === 'string' ? cleanText(a.u, 44).trim() : '';
  if (!(n > 0 && n <= 10000) || !u) return null;
  return { n: Math.round(n * 100) / 100, u, g: g > 0 && g <= 10000 ? Math.round(g * 1000) / 1000 : 0, ...(/^r?\d{5,8}$/.test(a.id) ? { id: String(a.id) } : {}) };
}
// A function with its own limits: the boot scrub cleans saved meals with it before the lines above have run.
function _foodItem(entry) {
  const item = { name: cleanText(entry.name || 'Food item', 120), meal: cleanText(entry.meal || 'Snack', 30) };
  for (const [k, max] of Object.entries({ calories: 10000, protein: 1000, carbs: 1000, fat: 1000 })) item[k] = clampAmount(entry[k], max, k === 'calories' ? 0 : 1);
  const amt = _cleanAmt(entry.amt); if (amt) item.amt = amt;
  return item;
}
const _insertFood = (date, item, at = 0) => {
  const day = _foodDay(date);
  if (day.entries.some((e) => e.id === item.id)) item.id = _uniqueId(day.entries);
  day.entries.splice(at, 0, item); _addMacros(day, item, 1);
};
const _takeFood = (date, id) => {
  const day = state.nutritionLog.find((d) => d?.date === date), at = day ? day.entries.findIndex((e) => e.id === id) : -1;
  if (at < 0) return null;
  const [item] = day.entries.splice(at, 1); _addMacros(day, item, -1);
  return { item, at };
};

/** Food on a day, today unless told otherwise. → the entry */
export function addFoodEntry(entry, date = localDateStr()) {
  const day = _foodDay(date);
  const item = { id: _uniqueId(day.entries), time: date === localDateStr() ? new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '', ..._foodItem(entry) };
  _insertFood(date, item);
  save();
  return item;
}

/** → a function that puts it back where it was, or null when there was nothing. */
export function removeFoodEntry(entryId, date = localDateStr()) {
  const was = _takeFood(date, entryId); if (!was) return null;
  save();
  return () => { _insertFood(date, was.item, was.at); save(); };
}

/** Changes one entry, and moves it when `to` is another day. → undo, or null. */
export function updateFoodEntry(entryId, date, entry, to = date) {
  const was = _takeFood(date, entryId); if (!was) return null;
  const now = { ...was.item, amt: undefined, ..._foodItem(entry) };
  _insertFood(to, now, to === date ? was.at : 0);
  save();
  return () => { _takeFood(to, now.id); _insertFood(date, was.item, was.at); save(); };
}

/** Several foods at once, in the order given. → their entries */
export function addFoodEntries(list, date = localDateStr()) {
  const day = _foodDay(date), time = date === localDateStr() ? new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '';
  const items = list.map((e) => { const item = { id: _uniqueId(day.entries), time, ..._foodItem(e) }; _insertFood(date, item); return item; });
  save();
  return items;
}

// ── MEALS SAVED ──
// A function, not a const: the boot scrub runs before this line does.
function _cleanMeal(m) {
  if (!m || typeof m !== 'object' || !Array.isArray(m.items)) return null;
  const items = m.items.filter((e) => e && typeof e === 'object' && cleanText(e.name, 120).trim()).slice(0, 30).map((e) => { const { meal, ...item } = _foodItem(e); return item; });
  if (!items.length) return null;
  const many = Number.isInteger(m.serves) && m.serves > 1 && m.serves <= 50 ? m.serves : 0;     // a recipe: what goes in, for so many portions
  return { id: Number.isSafeInteger(m.id) ? m.id : _uid(), name: cleanText(m.name, 60).trim() || 'My meal', meal: cleanText(m.meal, 40) || 'Snack', items, ...(many ? { serves: many, ...(Number(m.grams) >= 1 && Number(m.grams) <= 50000 ? { grams: Math.round(Number(m.grams)) } : {}) } : {}) };
}
/** Keeps a meal, or replaces the one with its id. → undo, or null when there is nothing to keep. */
export function saveMeal(meal) {
  const m = _cleanMeal(meal), was = state.meals; if (!m) return null;
  state.meals = was.some((x) => x.id === m.id) ? was.map((x) => (x.id === m.id ? m : x)) : [m, ...was].slice(0, 60);
  save(); return () => { state.meals = was; save(); };
}
export function deleteMeal(id) { const was = state.meals; state.meals = was.filter((x) => x.id !== id); save(); return () => { state.meals = was; save(); }; }

export function logWater(glasses, date = localDateStr()) {
  const day = _foodDay(date);
  day.water = Math.max(0, Math.min(Math.round(Number(glasses) || 0), 30));
  save();
}

// ── NEW: BODY LOG ──

// Newest first, by the date the check-in is FOR — not when it was typed. A
// check-in can be back-dated ("I weighed in yesterday"), so insertion order is
// no longer date order and everything reading bodyLog[0] as "latest" would lie.
function _sortBodyLog() {
  state.bodyLog.sort((a, b) => (Date.parse(b?.date) || 0) - (Date.parse(a?.date) || 0));
}

const BODY_LOG_MAX = 2500;   // ~7 years of daily weigh-ins; entries are ~100 bytes

export function addBodyCheckIn(entry) {
  if (entry && typeof entry === 'object') {
    if (entry.notes != null) entry.notes = cleanText(entry.notes, 2000);
    if (entry.label != null) entry.label = cleanText(entry.label, 120);
    if (entry.type  != null) entry.type  = cleanText(entry.type, 60);
  }
  state.bodyLog.unshift({ id: _uid(), ...entry });
  _sortBodyLog();
  if (state.bodyLog.length > BODY_LOG_MAX) state.bodyLog.length = BODY_LOG_MAX;
  return save();
}

export function updateBodyCheckIn(id, patch) {
  const e = state.bodyLog.find((x) => x?.id === id);
  if (!e) return false;
  if (patch.notes != null) patch.notes = cleanText(patch.notes, 2000);
  Object.assign(e, patch);
  _sortBodyLog();
  return save();
}

export function deleteBodyCheckIn(id) {
  const n = state.bodyLog.length;
  state.bodyLog = state.bodyLog.filter((x) => x?.id !== id);
  if (state.bodyLog.length === n) return false;
  return save();
}

// Goal bodyweight, canonical lbs (or null to clear).
export function setGoalWeight(lbs) {
  const n = Number(lbs);
  state.settings.goalWeight = Number.isFinite(n) && n > 0 ? Math.min(n, 1500) : null;
  return save();
}

// ── CUSTOM METRICS (v3.37) ──
// Anything a person wants to watch over time that the app does not already
// track: resting heart rate, steps, HRV, blood pressure, energy, mood. Each is a
// definition plus a flat log of dated values, plotted on the Body & Metrics page.

function _uid() { return Date.now() * 100 + (_idSeq.n++ % 100); }

function _cleanMetricDef(d) {
  if (!d || typeof d !== 'object') return null;
  const name = cleanText(String(d.name ?? '').trim(), 40);
  if (!name) return null;
  const dec = Number(d.decimals);
  return {
    name,
    unit: cleanText(String(d.unit ?? '').trim(), 12) || '',
    dir: METRIC_DIRS.has(d.dir) ? d.dir : 'none',
    decimals: Number.isInteger(dec) && dec >= 0 && dec <= 2 ? dec : 1,
  };
}

export function cleanMetricDefs(defs) {
  const out = {};
  for (const [id, d] of Object.entries(pruneIdMap(defs))) {
    if (!id.startsWith('m_')) continue;
    const c = _cleanMetricDef(d);
    if (c) out[id] = c;
  }
  return out;
}

export function cleanMetricLog(log, defs) {
  if (!Array.isArray(log)) return [];
  return log.filter((e) => e && typeof e === 'object'
      && Object.prototype.hasOwnProperty.call(defs, e.metric)
      && Number.isFinite(Number(e.value)) && Math.abs(Number(e.value)) < 1e7
      && Number.isFinite(Date.parse(e.date)))
    .map((e) => ({ id: Number.isFinite(Number(e.id)) ? Number(e.id) : _uid(),
                   metric: e.metric, value: Number(e.value), date: String(e.date) }));
}

export function addMetricDef(def) {
  const clean = _cleanMetricDef(def);
  if (!clean) return null;
  const base = clean.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'metric';
  let id = `m_${base}`, n = 2;
  while (state.metricDefs[id]) id = `m_${base}_${n++}`;
  state.metricDefs[id] = clean;
  save();
  return id;
}

export function deleteMetricDef(id) {
  if (!Object.prototype.hasOwnProperty.call(state.metricDefs, id)) return false;
  delete state.metricDefs[id];
  state.metricLog = state.metricLog.filter((e) => e.metric !== id);
  return save();
}

export function addMetricEntry(metric, value, date) {
  const v = Number(value);
  if (!Object.prototype.hasOwnProperty.call(state.metricDefs, metric)) return false;
  if (!Number.isFinite(v) || Math.abs(v) >= 1e7) return false;
  if (!Number.isFinite(Date.parse(date))) return false;
  state.metricLog.unshift({ id: _uid(), metric, value: v, date });
  state.metricLog.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  if (state.metricLog.length > METRIC_LOG_MAX) state.metricLog.length = METRIC_LOG_MAX;
  return save();
}

export function deleteMetricEntry(id) {
  const n = state.metricLog.length;
  state.metricLog = state.metricLog.filter((e) => e.id !== id);
  return state.metricLog.length !== n && save();
}

// ── NEW: PERSONAL RECORDS ──

export function recordPR(exId, weight, reps, date) {
  const e1rm = estimateOneRepMax(weight, reps);   // a single is worth what it weighed
  const prev = state.prs[exId];
  if (!prev || e1rm > prev.e1rm) {
    state.prs[exId] = { weight, reps, date: date || new Date().toISOString(), e1rm };   // date: imported history keeps its own
    // Store the description unit-neutrally (no frozen 'lbs') so it stays correct
    // if the user later switches display units. The unit-aware weight is shown
    // from state.prs via formatWeight() at display time.
    awardAchievement(`pr_${exId}`, `New PR: ${exId.replace(/_/g,' ')}`, `${weight} × ${reps} reps`);
    save();
    return true;
  }
  return false;
}

// ── NEW: ACHIEVEMENTS ──

export function awardAchievement(id, label, desc) {
  if (state.achievements.find(a => a.id === id)) return false;
  state.achievements.push({ id, label, desc, unlockedAt: new Date().toISOString() });
  save();
  return true;
}

// ── NEW: STREAKS ──

// The day is the one it began on: one that runs past midnight is the evening's.
export function updateStreak(today = todayStr()) {
  const last  = state.streak.lastSessionDate;
  if (last && last >= today) return; // already counted

  const y = new Date(`${today}T12:00:00`); y.setDate(y.getDate() - 1); const yesterday = localDateStr(y);
  if (last === yesterday) {
    state.streak.current += 1;
  } else if (last !== today) {
    state.streak.current = 1;
  }
  if (state.streak.current > state.streak.longest) {
    state.streak.longest = state.streak.current;
  }
  state.streak.lastSessionDate = today;

  // Award streak achievements
  if (state.streak.current === 3)  awardAchievement('streak_3',  '3-Day Streak',  'Train 3 days in a row');
  if (state.streak.current === 7)  awardAchievement('streak_7',  'Week Warrior',  '7-day streak');
  if (state.streak.current === 30) awardAchievement('streak_30', 'Iron Will',     '30-day streak');

  save();
}

// The streak as it stands TODAY. `streak.current` only changes when a session
// is logged, so after a week off it still read "5 days" on the dashboard. A
// streak is alive only if the last session was today or yesterday (local days,
// same convention as updateStreak).
// Calendar arithmetic, not `now - 24h`: across a DST change 24 hours back can
// land on the same local day (or skip one).
function _localYesterday() {
  const d = new Date(nowAt()); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 1);
  return localDateStr(d);
}

export function currentStreak() {
  const s = state.streak || {};
  const last = s.lastSessionDate;
  if (!last) return 0;
  return last === todayStr() || last === _localYesterday() ? (Number(s.current) || 0) : 0;
}

export function checkFirstSession() {
  if (state.sessions.length === 1) awardAchievement('first_session', 'First Rep', 'Log your first workout session');
  if (state.sessions.length === 10) awardAchievement('ten_sessions', 'Ten Down', 'Log 10 workout sessions');
  if (state.sessions.length === 50) awardAchievement('fifty_sessions', 'Half Century', 'Log 50 workout sessions');
}

// ── FASTING ──

export function startFast(protocol, plannedHours) {
  state.activeFast = { startTime: new Date().toISOString(), protocol, plannedHours };
  save();
}

/** Ends the running fast, now or at a moment since it began. → the entry */
export function endFast(ms = Date.now()) {
  if (!state.activeFast) return null;
  const start  = new Date(state.activeFast.startTime);
  const end    = new Date(ms > start.getTime() && ms < Date.now() ? ms : Date.now());
  const actual = Math.max(0, parseFloat(((end - start) / 3600000).toFixed(2)));
  const entry  = {
    id: _uniqueId(state.fastingLog),
    date: localDateStr(start),
    protocol: state.activeFast.protocol,
    plannedHours: state.activeFast.plannedHours,
    startTime: state.activeFast.startTime,
    endTime: end.toISOString(),
    actualHours: actual,
    completed: actual >= state.activeFast.plannedHours * 0.9,
  };
  state.fastingLog.unshift(entry); _sortFasts();
  if (state.fastingLog.length > 1500) state.fastingLog.length = 1500;
  state.activeFast = null;
  save();
  return entry;
}

/** One nobody timed. → the entry, or null. */
export function addFast({ start, end, protocol, plannedHours }) {
  if (!(end > start) || end > Date.now()) return null;
  const actual = parseFloat(((end - start) / 3600000).toFixed(2));
  const entry = { id: _uniqueId(state.fastingLog), date: localDateStr(new Date(here(start))), protocol, plannedHours, startTime: new Date(start).toISOString(), endTime: new Date(end).toISOString(), actualHours: actual, completed: actual >= plannedHours * 0.9 };
  state.fastingLog.push(entry); _sortFasts(); state.fastingLog.length = Math.min(1500, state.fastingLog.length); save();
  return entry;
}

/** "Still fasting": what was logged up to then did not end it. */
export function keepFast(ms) { if (state.activeFast) { state.activeFast.ok = ms; save(); } }

// Abandon the running fast without logging it — a mis-tap on Start otherwise
// leaves a permanent 0h "Partial" row in the history.
export function cancelFast() {
  state.activeFast = null;
  save();
}

/** The running fast began at another time than the button was pressed. */
export function moveFastStart(ms) {
  if (!state.activeFast || !(ms > 0) || ms > Date.now()) return false;
  state.activeFast.startTime = new Date(ms).toISOString();
  return save();
}

/** Puts a finished fast right. → undo, or null. */
export function updateFast(id, { start, end }) {
  const i = state.fastingLog.findIndex((f) => f.id === id), was = state.fastingLog[i];
  if (!was || !(end > start)) return null;
  const actual = parseFloat(((end - start) / 3600000).toFixed(2));
  state.fastingLog[i] = { ...was, date: localDateStr(new Date(here(start))), startTime: new Date(start).toISOString(), endTime: new Date(end).toISOString(), actualHours: actual, completed: actual >= was.plannedHours * 0.9 };
  _sortFasts(); save();
  return () => { state.fastingLog = state.fastingLog.map((f) => (f.id === id ? was : f)); _sortFasts(); save(); };
}
const _sortFasts = () => state.fastingLog.sort((a, b) => (Date.parse(b.startTime || b.date) || 0) - (Date.parse(a.startTime || a.date) || 0));

/** → undo, or null. */
export function removeFast(id) {
  const i = state.fastingLog.findIndex((f) => f.id === id), was = state.fastingLog[i];
  if (!was) return null;
  state.fastingLog.splice(i, 1); save();
  return () => { state.fastingLog.splice(i, 0, was); save(); };
}

export function getActiveFast() {
  return state.activeFast;
}

// ── SLEEP ──

export function addSleepEntry(entry) {
  if (entry && typeof entry === 'object') {
    if (entry.notes != null) entry.notes = cleanText(entry.notes, 2000);
    if (entry.label != null) entry.label = cleanText(entry.label, 120);
    if (entry.type  != null) entry.type  = cleanText(entry.type, 60);
  }
  const dur   = _calcSleepDuration(entry.bedtime, entry.wakeTime);
  // A nap has a length and no score: half an hour is not a bad night.
  const full  = { id: _uniqueId(state.sleepLog), ...entry, durationHours: dur, ...(entry.nap ? { nap: true } : { score: _calcSleepScore(dur, _sleptWell(entry)) }) };
  // Keep newest night first. A back-dated entry used to be unshifted to the
  // front, so the chart ran out of order and the status bar's "last sleep"
  // was whichever entry was typed last, not the latest night.
  // A nap goes after the night of its day, so the first entry of a day is its night.
  const at = state.sleepLog.findIndex(e => (String(e?.date || '') < String(full.date || '')) || (!full.nap && e?.date === full.date));
  state.sleepLog.splice(at < 0 ? state.sleepLog.length : at, 0, full);
  if (state.sleepLog.length > SLEEP_MAX) state.sleepLog.length = SLEEP_MAX;
  save();
  return full;
}

// How well they say they slept; how they felt on waking stands in when they do not.
const _sleptWell = (e) => e.quality || e.feeling || 3;
const _sortSleep = () => state.sleepLog.sort((a, b) => String(b?.date || '').localeCompare(String(a?.date || '')) || !!a?.nap - !!b?.nap);

/** → undo, or null. */
export function removeSleepEntry(id) {
  const i = state.sleepLog.findIndex((e) => e.id === id), was = state.sleepLog[i];
  if (!was) return null;
  state.sleepLog = state.sleepLog.filter((e) => e !== was);
  save();
  return () => { state.sleepLog.splice(i, 0, was); save(); };
}

/** Changes one night. A length that was measured (an import) stays while its times do. → undo, or null. */
export function updateSleepEntry(id, patch) {
  const was = state.sleepLog.find((e) => e.id === id); if (!was) return null;
  const now = { ...was, ...patch };
  if (now.notes != null) now.notes = cleanText(now.notes, 2000);
  const moved = (now.bedtime || '') !== (was.bedtime || '') || (now.wakeTime || '') !== (was.wakeTime || '');
  const rest = state.sleepLog.filter((e) => e !== was);
  if (moved && now.bedtime && now.wakeTime) now.durationHours = _calcSleepDuration(now.bedtime, now.wakeTime);
  if (!now.nap && (moved || _sleptWell(now) !== _sleptWell(was))) { state.sleepLog = rest; now.score = _calcSleepScore(now.durationHours, _sleptWell(now)); }
  state.sleepLog = [...rest, now]; _sortSleep(); save();
  return () => { state.sleepLog = state.sleepLog.map((e) => (e.id === id ? was : e)); _sortSleep(); save(); };
}

function _calcSleepDuration(bedtime, wakeTime) {
  const [bh, bm] = bedtime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  let mins = (wh * 60 + wm) - (bh * 60 + bm);
  if (mins < 0) mins += 1440; // midnight crossing
  return parseFloat((mins / 60).toFixed(2));
}

function _calcSleepScore(durationHours, quality) {
  const durPts  = Math.min(Math.round((durationHours / 7) * 40), 40);
  const qualPts = Math.round(((quality || 3) / 5) * 40);
  const consPts = _calcSleepConsistency(durationHours);
  return Math.min(durPts + qualPts + consPts, 100);
}

// Consistency (0–10 pts): rewards a stable sleep duration versus recent nights.
// Compares this night to the mean of the last few logged durations — the closer
// it is, the more points. With fewer than 2 prior entries there is no baseline,
// so award the full 10 to avoid penalising new users.
function _calcSleepConsistency(durationHours) {
  const recent = state.sleepLog.filter(e => !e?.nap).slice(0, 6).map(e => e.durationHours).filter(h => typeof h === 'number');
  if (recent.length < 2) return 10;
  const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
  const deviation = Math.abs(durationHours - mean);
  // 0h off → 10 pts, 2h+ off → 0 pts (linear in between).
  return Math.max(0, Math.round(10 - (deviation / 2) * 10));
}

// ── ACTIVITY ──

const _MET_VALUES = {
  Walking: 3.5, Running: 9.8, Cycling: 6.8, Soccer: 7.0, Basketball: 6.5,
  Swimming: 7.0, Weightlifting: 3.5, HIIT: 8.0, Yoga: 2.5, Hiking: 5.3,
};
const _INTENSITY_MUL = { Low: 0.8, Moderate: 1.0, High: 1.2, Max: 1.4 };

export function addActivityEntry(entry) {
  if (entry && typeof entry === 'object') {
    if (entry.notes != null) entry.notes = cleanText(entry.notes, 2000);
    if (entry.label != null) entry.label = cleanText(entry.label, 120);
    if (entry.type  != null) entry.type  = cleanText(entry.type, 60);
  }
  entry.durationMin = clampAmount(entry.durationMin, 1440, 0);
  if (entry.distance != null) entry.distance = clampAmount(entry.distance, 1000, 2) || null;
  if (entry.hr != null) entry.hr = clampAmount(entry.hr, 250, 0) || null;
  const calories = entry.calories != null && entry.calories !== ''
    ? clampAmount(entry.calories, 20000, 0)
    : _calcActivityCalories(entry);
  const full = { id: _uniqueId(state.activityLog), ...entry, calories };
  // Newest day first, so back-dated entries group under their own date.
  const at = state.activityLog.findIndex(e => !(String(e?.date || '') > String(full.date || '')));
  state.activityLog.splice(at < 0 ? state.activityLog.length : at, 0, full);
  if (state.activityLog.length > ACTIVITY_MAX) state.activityLog.length = ACTIVITY_MAX;
  updateStreak();
  save();
  return full;
}

export function removeActivityEntry(id) {
  state.activityLog = state.activityLog.filter(e => e.id !== id);
  save();
}

export function _calcActivityCalories(entry) {
  const met    = _MET_VALUES[entry.type] || 5.0;
  const intMul = _INTENSITY_MUL[entry.intensity] || 1.0;
  const weightLbs = state.profile?.weight || 154;
  const weightKg  = weightLbs * 0.453592;
  return Math.round(met * intMul * weightKg * ((entry.durationMin || 30) / 60));
}
