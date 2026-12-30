// ═══════════════════════════════════════════
//   FITNESS FORGE — Gamification engine
//   XP, levels, streaks, quests and badges.
// ═══════════════════════════════════════════
//
// Everything here is DERIVED from the logs the app already keeps. Nothing is
// incremented and stored, for three reasons:
//   1. It cannot drift. Delete a typo set and its XP goes with it; restore a
//      backup and your rank comes back exactly; import a year of Strong
//      history and you land at the level that work deserves.
//   2. It cannot be farmed. Every source has a per-day cap, so logging the same
//      glass of water forty times earns what logging it once does.
//   3. It is the honest record. A badge says what you did, not what a counter
//      happened to reach.
//
// The design follows what the evidence supports rather than every mechanic
// available (see CLAUDE.md v3.38 for sources):
//   - Gamification helps physical activity modestly (meta-analyses: g ≈ 0.3–0.4)
//     and returns diminish as features pile up — so a few coherent mechanics.
//   - A DAILY workout streak fights recovery. The training streak here is
//     WEEKLY (hit your weekly goal, Apple Fitness-style); the daily streak
//     counts recovery work (stretching, a walk) as much as lifting, and
//     streak freezes (Duolingo) cover genuine rest days.
//   - Competition raised stress in a preregistered SDT trial; there are no
//     leagues and no invented rivals — the only opponent is last week's you.
//   - Autonomy: the weekly goal is yours to set, and the whole layer can be
//     switched off in Settings.

import { state, localDateStr } from '../store.js';
import { isResting, restDays } from './week-plan.js';
import { EXERCISES, targetsOf, isStretch } from '../data/exercises.js';
import { estimateOneRepMax } from './overload.js';
import { CHALLENGES } from '../data/programs.js';
import { objectivesMet, objectiveDates, missionWeeks } from './project500.js';


// ── LEVELS & RANKS ───────────────────────────────────────────────────────────
// Total XP to reach level L is 75·(L−1)². Measured on a seeded history, a
// committed 4-session week with sleep, food and weigh-ins logged earns
// ~1,000–1,200 XP: level 5 in a week or two, level 10 in about two months,
// level 30 after a year — early levels come fast (goal-gradient), later ones
// mean something.
export const MAX_LEVEL = 99;
export const xpForLevel = (L) => 75 * (L - 1) ** 2;
export function levelFor(xp) {
  const L = Math.min(MAX_LEVEL, Math.floor(1 + Math.sqrt(Math.max(0, xp) / 75)));
  const floor = xpForLevel(L), next = L >= MAX_LEVEL ? floor : xpForLevel(L + 1);
  return { level: L, floor, next, into: xp - floor, span: next - floor,
           pct: L >= MAX_LEVEL ? 1 : (xp - floor) / (next - floor) };
}

export const RANKS = [
  { min: 1,  name: 'Apprentice',    icon: '🔨', blurb: 'Learning the heat.' },
  { min: 5,  name: 'Striker',       icon: '⚒️', blurb: 'Swinging with purpose.' },
  { min: 10, name: 'Journeyman',    icon: '🛠️', blurb: 'Steady hands, steady work.' },
  { min: 15, name: 'Smith',         icon: '⚙️', blurb: 'Shaping your own steel.' },
  { min: 20, name: 'Master Smith',  icon: '🗡️', blurb: 'The forge answers to you.' },
  { min: 30, name: 'Forgemaster',   icon: '🔥', blurb: 'Others warm their hands at your fire.' },
  { min: 45, name: 'Steelheart',    icon: '🛡️', blurb: 'Tempered by years of heat.' },
  { min: 60, name: 'Anvil Legend',  icon: '👑', blurb: 'They will tell stories about this one.' },
];
export function rankFor(level) {
  let r = RANKS[0];
  for (const x of RANKS) if (level >= x.min) r = x;
  const i = RANKS.indexOf(r);
  return { ...r, index: i, next: RANKS[i + 1] || null };
}

// ── XP RULES ─────────────────────────────────────────────────────────────────
// [xp each, max per day]. Caps are what make this un-farmable.
export const XP = {
  workout:   [50, 2],    // a logged strength workout
  set:       [2, 40],    // each completed working set (warm-ups excluded)
  pr:        [15, 3],    // a personal record — progressive overload makes these common, so modest
  mobility:  [25, 2],    // a stretch / mobility session
  cardio:    [30, 2],
  hiit:      [40, 2],
  activity:  [20, 3],
  moveMin:   [0.5, 60],  // half an XP per active minute, up to 30 XP a day
  checkin:   [10, 1],
  sleep:     [10, 1],
  food:      [10, 1],    // a day with food logged
  protein:   [10, 1],    // protein target hit
  metric:    [5, 3],
  fast:      [20, 1],    // a completed fast
  challenge: [15, 1],    // a day of a daily challenge
  assess:    [40, 2],    // a Project 500 event check (one or more AFT events tested)
  aft:       [150, 1],   // a full simulated Army Fitness Test
  mission:   [75, 1],    // a Project 500 weekly mission (all scheduled sessions but one)
  objective: [50, 5],    // a Project 500 phase objective met, on the day of the result that met it
};
const WEEK_GOAL_XP = 100;
// Daily-streak milestones and their one-off bonus.
export const STREAK_MILESTONES = [[3, 20], [7, 50], [14, 75], [30, 150], [50, 200], [100, 400], [150, 500], [200, 600], [365, 1000]];
export const WEEK_MILESTONES = [4, 8, 12, 26, 52];

// ── DATES ────────────────────────────────────────────────────────────────────
const isKey = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
function dayOf(v) {
  if (isKey(v)) return v;
  const t = Date.parse(v);
  return Number.isFinite(t) ? localDateStr(new Date(t)) : null;
}
const hourOf = (v) => { if (isKey(v)) return null; const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).getHours() : null; };
function keyToDate(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); }
function addDays(k, n) { const d = keyToDate(k); d.setDate(d.getDate() + n); return localDateStr(d); }
// Training weeks start on Monday.
export function weekOf(k) { const d = keyToDate(k); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return localDateStr(d); }

// Small, stable string hash → quests are the same for a given day on every
// device and every recomputation.
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// ── QUESTS ───────────────────────────────────────────────────────────────────
// Three a day — one to move, one to log, one stretch goal — chosen by the date
// alone, so a past day's quests never change after the fact. Every slot has
// rest-day-friendly options: a walk or a stretch completes the move quest.
const QUESTS = {
  train:   { slot: 'move',  icon: '⚡', label: 'Log a workout',            hint: 'Lifting, cardio, HIIT or a logged activity', xp: 20, test: (d) => d.strength + d.cardio + d.hiit + d.activity > 0 },
  move20:  { slot: 'move',  icon: '🚶', label: 'Move for 20 minutes',      hint: 'Any workout, cardio or activity counts',     xp: 20, test: (d) => d.moveMin >= 20, prog: (d) => [Math.min(20, Math.round(d.moveMin)), 20] },
  stretch: { slot: 'move',  icon: '🧘', label: 'Do a stretch routine',     hint: 'Body Map → Stretch, or after a workout',     xp: 15, test: (d) => d.mobility > 0 },
  sets12:  { slot: 'move',  icon: '🏋️', label: 'Complete 12 working sets', hint: 'Warm-ups don’t count',                        xp: 30, test: (d) => d.sets >= 12, prog: (d) => [Math.min(12, d.sets), 12] },
  checkin: { slot: 'log',   icon: '⚖️', label: 'Log a weigh-in',           hint: 'Body & Metrics',                              xp: 10, test: (d) => d.checkin },
  sleep:   { slot: 'log',   icon: '🌙', label: 'Log last night’s sleep',   hint: 'Sleep page',                                  xp: 10, test: (d) => d.sleep },
  food2:   { slot: 'log',   icon: '🥗', label: 'Log two meals or snacks',  hint: 'Nutrition page',                              xp: 15, test: (d) => d.food >= 2, prog: (d) => [Math.min(2, d.food), 2] },
  water:   { slot: 'log',   icon: '💧', label: 'Drink 6 glasses of water', hint: 'Tap the glasses on Nutrition',               xp: 10, test: (d) => d.water >= 6, prog: (d) => [Math.min(6, d.water), 6] },
  metric:  { slot: 'log',   icon: '📈', label: 'Log a measurement',           hint: 'Weight, measurements or a custom metric',    xp: 10, test: (d) => d.checkin || d.metrics > 0 },
  pr:      { slot: 'bonus', icon: '🏆', label: 'Set a personal record',    hint: 'Beat your best on any lift',                  xp: 40, test: (d) => d.prs > 0 },
  move45:  { slot: 'bonus', icon: '🔥', label: 'Move for 45 minutes',      hint: 'Add it up across the day',                    xp: 30, test: (d) => d.moveMin >= 45, prog: (d) => [Math.min(45, Math.round(d.moveMin)), 45] },
  protein: { slot: 'bonus', icon: '🍗', label: 'Hit your protein target',  hint: 'Nutrition page',                              xp: 25, test: (d) => d.protein },
  trifecta:{ slot: 'bonus', icon: '🎯', label: 'Log training, food and sleep', hint: 'A workout, food and sleep all logged',       xp: 35, test: (d) => (d.strength + d.cardio + d.hiit + d.activity + d.mobility > 0) && d.food > 0 && d.sleep, prog: (d) => [((d.strength + d.cardio + d.hiit + d.activity + d.mobility > 0) ? 1 : 0) + (d.food > 0 ? 1 : 0) + (d.sleep ? 1 : 0), 3] },
};
// From here on the three are picked from what a person does: nobody who never
// weighs in is asked to every third day, and a day after training is not asked
// for twelve sets. Days before keep the goals they had, so no one's level moves.
export const FITTED_FROM = '2026-12-31';
const SLOT_IDS = (slot) => Object.keys(QUESTS).filter((k) => QUESTS[k].slot === slot);
const pick = (slot, day, ids) => ids[hash(`${day}:${slot}`) % ids.length];
export function questsFor(day, days = new Map()) {
  if (day < FITTED_FROM) return ['move', 'log', 'bonus'].map((slot) => pick(slot, day, SLOT_IDS(slot)));
  const n = { food: 0, water: 0, sleep: 0, body: 0, metric: 0, stretch: 0, lift: 0, any: 0 };
  for (let i = 2; i <= 29; i++) {
    const d = days.get(addDays(day, -i)); if (!d) continue; if (isLit(d)) n.any++;
    if (d.food) n.food++; if (d.water) n.water++; if (d.sleep) n.sleep++; if (d.checkin) n.body++; if (d.metrics) n.metric++; if (d.mobility) n.stretch++; if (d.strength) n.lift++;
  }
  const fresh = n.any < 5, rest = isTraining(days.get(addDays(day, -1))), eats = n.food >= 6, sleeps = n.sleep >= 6;
  const move = rest ? ['move20', 'stretch'] : ['train', 'move20', ...(n.lift >= 3 ? ['sets12'] : []), ...(n.stretch ? ['stretch'] : [])];
  const log = fresh ? ['sleep', 'food2', 'checkin'] : [...(sleeps ? ['sleep'] : []), ...(eats ? ['food2'] : []), ...(n.water >= 6 ? ['water'] : []), ...(n.body >= 2 ? ['checkin'] : []), ...(n.metric >= 4 ? ['metric'] : [])];
  const bonus = [...(rest ? [] : ['move45']), ...(eats ? ['protein'] : []), ...(eats && sleeps ? ['trifecta'] : [])];
  return [['move', move], ['log', log], ['bonus', fresh ? [] : bonus]].filter(([, l]) => l.length).map(([s, l]) => pick(s, day, l));
}

// ── BADGES ───────────────────────────────────────────────────────────────────
// Tiered tracks: bronze → silver → gold → platinum. Each tier is a real
// milestone, not a participation sticker.
export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum'];
// unit: [one, many]
const BADGES = [
  { id: 'sessions', icon: '🏋️', name: 'Iron Habit',     unit: ['workout', 'workouts'],                 th: [10, 50, 150, 500],       desc: 'Workouts done: lifting, cardio, HIIT and stretching' },
  { id: 'tonnage',  icon: '🏗️', name: 'Tonnage',        unit: ['lb', 'lbs'],                           th: [50000, 250000, 1000000, 5000000], desc: 'Everything lifted, added up, without warm-ups', weight: true },
  { id: 'prs',      icon: '🏆', name: 'Record Breaker', unit: ['record', 'records'],                   th: [5, 25, 75, 200],         desc: 'Personal records' },
  { id: 'daily',    icon: '🔥', name: 'Eternal Flame',  unit: ['day in a row', 'days in a row'],       th: [7, 30, 100, 365],        desc: 'Days in a row with anything logged' },
  { id: 'weekly',   icon: '🗓️', name: 'Clockwork',      unit: ['week in a row', 'weeks in a row'],     th: [4, 12, 26, 52],          desc: 'Weeks in a row that met your weekly goal' },
  { id: 'stretch',  icon: '🧘', name: 'Supple Steel',   unit: ['stretch session', 'stretch sessions'], th: [5, 25, 75, 200],         desc: 'Stretch and mobility sessions' },
  { id: 'engine',   icon: '🫀', name: 'Engine Room',    unit: ['minute', 'minutes'],                   th: [300, 1500, 5000, 15000], desc: 'Minutes of cardio, HIIT and sport' },
  { id: 'coverage', icon: '🗺️', name: 'Full Spectrum',  unit: ['muscle in a week', 'muscles in a week'], th: [8, 12, 14, 16],        desc: 'Most muscles trained in one week, of 16' },
  { id: 'quests',   icon: '📜', name: 'Goal Getter',    unit: ['daily goal', 'daily goals'],           th: [10, 50, 200, 750],       desc: 'Daily goals met' },
  { id: 'measured', icon: '📏', name: 'Measured',       unit: ['check-in', 'check-ins'],               th: [5, 30, 100, 365],        desc: 'Days with a weigh-in or a measurement' },
  { id: 'fueled',   icon: '🥗', name: 'Well Fueled',    unit: ['day', 'days'],                         th: [7, 30, 100, 365],        desc: 'Days with food logged' },
  { id: 'rested',   icon: '🌙', name: 'Well Rested',    unit: ['night', 'nights'],                     th: [7, 30, 100, 365],        desc: 'Nights of sleep logged' },
  { id: 'early',    icon: '🌅', name: 'Early Bird',     unit: ['early workout', 'early workouts'],     th: [1, 10, 30, 100],         desc: 'Workouts started before 7 in the morning' },
  { id: 'owl',      icon: '🦉', name: 'Night Shift',    unit: ['late workout', 'late workouts'],       th: [1, 10, 30, 100],         desc: 'Workouts started after 9 at night' },
  { id: 'p500',     icon: '🎖️', name: 'Project 500',    unit: ['goal', 'goals'],                       th: [5, 10, 15, 20],          desc: 'Goals met in Project 500, five in each phase' },
  { id: 'missions', icon: '🎯', name: 'Mission Ready',  unit: ['week', 'weeks'],                       th: [4, 12, 26, 48],          desc: 'Weeks of Project 500 with every session but one done' },
];
export const BADGE_DEFS = BADGES;

// ── TITLES ───────────────────────────────────────────────────────────────────
// Cosmetic, earned, and chosen: every rank reached, and silver / gold /
// platinum in any badge track, unlocks a title the person can show under their
// name. Derived like everything else — restore a backup and they come back.
const BADGE_TITLES = {
  sessions: ['Regular', 'Gym Rat', 'Iron Devotee'],
  tonnage:  ['Heavy Lifter', 'Ton Mover', 'Mountain Mover'],
  prs:      ['Record Setter', 'Record Breaker', 'Limit Breaker'],
  daily:    ['Torchbearer', 'Firekeeper', 'Eternal Flame'],
  weekly:   ['Clockwork', 'Metronome', 'Unbroken'],
  stretch:  ['Supple', 'Elastic', 'Rubber Steel'],
  engine:   ['Engine', 'Diesel', 'Perpetual Motion'],
  coverage: ['Well-Rounded', 'Full Spectrum', 'Complete Athlete'],
  quests:   ['On It', 'Goal Getter', 'Never Idle'],
  measured: ['Measured', 'Data-Driven', 'Self-Scientist'],
  fueled:   ['Well Fed', 'Fuel Master', 'Kitchen Smith'],
  rested:   ['Well Rested', 'Sleep Smith', 'Dream Forged'],
  early:    ['Early Bird', 'Dawn Patrol', 'Sunrise Smith'],
  owl:      ['Night Owl', 'Night Shift', 'Midnight Smith'],
  p500:     ['Squared Away', 'Hard Charger', 'Five Hundred'],
  missions: ['On Task', 'Mission First', 'Never Out of Step'],
};
export const TITLE_ID_RE = /^(rank:[0-7]|badge:[a-z]+:[234]|challenge:[a-z0-9_]{1,40})$/;
export function titleFor(id) {
  if (typeof id !== 'string' || !TITLE_ID_RE.test(id)) return null;
  const [kind, a, t] = id.split(':');
  if (kind === 'rank') return RANKS[Number(a)]?.name || null;
  if (kind === 'challenge') return CHALLENGES.find((c) => c.id === a)?.reward || null;
  return BADGE_TITLES[a]?.[Number(t) - 2] || null;
}
function titlesList(rankIndex, badges) {
  const out = RANKS.map((r, i) => ({ id: `rank:${i}`, name: r.name, unlocked: i <= rankIndex, req: `Reach level ${r.min}`, icon: r.icon }));
  for (const b of badges) {
    (BADGE_TITLES[b.id] || []).forEach((name, k) => {
      const tier = k + 2;
      out.push({ id: `badge:${b.id}:${tier}`, name, unlocked: b.tier >= tier, req: `${TIERS[tier - 1]} ${b.name}, ${n0(b.th[tier - 1])} ${b.unit[1]}`, icon: b.icon });
    });
  }
  // A daily challenge finished, all its days, is worth the title it promised.
  const won = new Set((Array.isArray(state.challengesPast) ? state.challengesPast : []).filter((x) => x?.over === true).map((x) => x.id));
  for (const c of CHALLENGES) { const now = state.challenge?.id === c.id && state.challenge.log?.length >= c.days; out.push({ id: `challenge:${c.id}`, name: c.reward, unlocked: won.has(c.id) || !!now, req: `Finish ${c.name}`, icon: c.icon }); }
  return out;
}
const n0 = (v) => Math.round(v).toLocaleString();

// ── FLAME ────────────────────────────────────────────────────────────────────
// The flame changes colour as the days add up.
export const FLAME_TIERS = [
  { min: 0,   id: 'kindled', name: 'Kindled' },
  { min: 7,   id: 'roaring', name: 'Roaring' },
  { min: 30,  id: 'blue',    name: 'Blue flame' },
  { min: 100, id: 'eternal', name: 'Eternal' },
];
export function flameTier(days) {
  let t = FLAME_TIERS[0];
  for (const x of FLAME_TIERS) if (days >= x.min) t = x;
  const i = FLAME_TIERS.indexOf(t);
  return { ...t, index: i, next: FLAME_TIERS[i + 1] || null };
}

// ── DAY FACTS ────────────────────────────────────────────────────────────────
function blankDay() {
  return { strength: 0, mobility: 0, cardio: 0, hiit: 0, activity: 0, sets: 0, prs: 0, moveMin: 0, cardioMin: 0, volume: 0,
           checkin: false, sleep: false, food: 0, foodDay: false, protein: false, water: 0, metrics: 0, fast: false, challenge: 0,
           early: 0, late: 0, regions: new Set(), assess: 0, aft: 0, mission: 0, objective: 0 };
}

function collectDays() {
  const days = new Map();
  const at = (k) => { if (!days.has(k)) days.set(k, blankDay()); return days.get(k); };
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

  // Workouts. Every logged session also writes a workoutLog entry, and a
  // workout marked complete without the live logger writes only that — so
  // workoutLog is the list of workouts, and sessions add the set detail.
  for (const w of state.workoutLog || []) {
    const k = dayOf(w?.date); if (!k) continue;
    const d = at(k);
    if (w.type === 'mobility') d.mobility++;
    else if (w.type === 'cardio') d.cardio++;
    else d.strength++;
    d.moveMin += Math.min(240, Math.max(0, num(w.duration)));
    const h = hourOf(w.date);
    if (w.type !== 'mobility' && h != null) { if (h < 7) d.early++; else if (h >= 21) d.late++; }
  }

  // Sets, volume, PRs and regions from per-set sessions, replayed oldest first
  // so a PR is judged against the best that existed AT THE TIME. Sessions
  // logged since v3.37 carry the logger's own verdict (prExIds); older ones
  // are replayed by the same rule the logger uses.
  const best = {};
  const sessions = [...(state.sessions || [])].filter((s) => dayOf(s?.date))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  for (const s of sessions) {
    const k = dayOf(s.date); const d = at(k);
    const mobility = s.workoutType === 'mobility';
    let prs = 0;
    const replay = !Array.isArray(s.prExIds);
    for (const ex of s.exercises || []) {
      const def = EXERCISES[ex?.exId];
      let worked = false;
      for (const st of ex?.sets || []) {
        if (!st?.completed || st.warmup) continue;
        worked = true;
        if (mobility) continue;
        d.sets++;
        const w = num(st.weight), r = num(st.reps);
        if (w > 0 && r > 0 && !st.timed) {
          d.volume += w * r;
          const e = estimateOneRepMax(w, r);
          if (e && r <= 30) {
            if (replay && (best[ex.exId] == null || e > best[ex.exId])) prs++;
            if (best[ex.exId] == null || e > best[ex.exId]) best[ex.exId] = e;
          }
        }
      }
      if (worked && !mobility && def && !isStretch(ex.exId)) for (const r of targetsOf(def)) d.regions.add(r);
    }
    // One PR per lift per session, as the logger counts them.
    if (!replay) prs = new Set(s.prExIds).size;
    else prs = Math.min(prs, (s.exercises || []).length);
    d.prs += prs;
  }

  for (const c of state.cardioLog || []) {
    const k = dayOf(c?.date); if (!k) continue;
    const d = at(k); const m = Math.min(600, Math.max(0, num(c.durationMinutes))); d.cardio++; d.moveMin += m; d.cardioMin += m;
  }
  for (const a of state.activityLog || []) {
    const k = dayOf(a?.date); if (!k) continue;
    const d = at(k); const m = Math.min(600, Math.max(0, num(a.durationMin))); d.activity++; d.moveMin += m; d.cardioMin += m;
  }
  for (const h of state.hiitState?.logs || []) {
    const k = dayOf(h?.date); if (!k) continue;
    const d = at(k); const m = Math.min(240, Math.max(0, num(h.mins))); d.hiit++; d.moveMin += m; d.cardioMin += m;
  }
  // Project 500 tests. A full simulated AFT and an event check are training.
  for (const t of state.p500?.tests || []) {
    const k = dayOf(t?.date); if (!k) continue;
    if (t.kind === 'aft') at(k).aft++; else at(k).assess++;
  }
  if (state.p500 && state.p500.status !== 'setup') {
    for (const o of objectiveDates(state.p500)) { const k = dayOf(o.date); if (k) at(k).objective++; }
    for (const m of missionWeeks(state.p500, localDateStr())) if (m.met && m.metOn) at(m.metOn).mission++;
  }
  for (const b of state.bodyLog || []) { const k = dayOf(b?.date); if (k) at(k).checkin = true; }
  for (const s of state.sleepLog || []) { const k = dayOf(s?.date); if (k && num(s.durationHours) > 0) at(k).sleep = true; }
  for (const n of state.nutritionLog || []) {
    const k = dayOf(n?.date); if (!k) continue;
    const entries = Array.isArray(n.entries) ? n.entries.length : 0;
    const d = at(k);
    d.food += entries;
    if (entries > 0 || num(n.calories) > 0) d.foodDay = true;
    d.water = Math.max(d.water, num(n.water));
    const tp = num(n.target?.protein);
    if (tp > 0 && num(n.protein) >= tp * 0.95) d.protein = true;
  }
  const metricSeen = new Map();
  for (const m of state.metricLog || []) {
    const k = dayOf(m?.date); if (!k) continue;
    const s = metricSeen.get(k) || new Set(); s.add(m.metric); metricSeen.set(k, s);
  }
  for (const [k, s] of metricSeen) at(k).metrics = s.size;
  for (const f of state.fastingLog || []) { const k = dayOf(f?.date); if (k && f.completed) at(k).fast = true; }
  for (const ch of [state.challenge, ...(Array.isArray(state.challengesPast) ? state.challengesPast : [])]) for (const x of Array.isArray(ch?.log) ? ch.log : []) { const k = dayOf(x?.d); if (k) at(k).challenge++; }
  return days;
}

const isActive = (d) => d && (d.strength + d.mobility + d.cardio + d.hiit + d.activity + d.assess + d.aft > 0);
// What keeps the DAILY fire lit: any workout or recovery, or looking after
// yourself on a rest day — a weigh-in, a sleep or food log, a metric, a fast.
// Lifting every day is not the goal; showing up every day is. A daily streak
// that only training could feed would push people to train through recovery.
const isLit = (d) => d && (isActive(d) || d.checkin || d.sleep || d.foodDay || d.metrics > 0 || d.fast || d.challenge > 0);
// A training day for the weekly goal: a workout, or a real block of activity.
// A stretch alone keeps the daily fire lit but is not a training day.
const isTraining = (d) => d && (d.strength + d.cardio + d.hiit + d.assess + d.aft > 0 || (d.activity > 0 && d.moveMin >= 20));

function dayXP(d) {
  const c = (key, n) => Math.min(n, XP[key][1]) * XP[key][0];
  return Math.round(c('workout', d.strength) + c('set', d.sets) + c('pr', d.prs) + c('mobility', d.mobility)
    + c('cardio', d.cardio) + c('hiit', d.hiit) + c('activity', d.activity) + c('moveMin', d.moveMin)
    + c('checkin', d.checkin ? 1 : 0) + c('sleep', d.sleep ? 1 : 0) + c('food', d.foodDay ? 1 : 0)
    + c('protein', d.protein ? 1 : 0) + c('metric', d.metrics) + c('fast', d.fast ? 1 : 0) + c('challenge', d.challenge)
    + c('assess', d.assess) + c('aft', d.aft) + c('mission', d.mission) + c('objective', d.objective));
}

// ── STREAKS ──────────────────────────────────────────────────────────────────
// Daily fire: consecutive days with any training, recovery or self-care log
// (see isLit). Every 7 lit days banks a streak freeze
// (max 2, as Duolingo settled on); a missed day spends one automatically. Today
// never breaks the streak — it is not over yet.
function dailyStreak(days, today) {
  const active = [...days.keys()].filter((k) => isLit(days.get(k))).sort();
  const out = { current: 0, longest: 0, bank: 0, frozen: new Set(), milestones: [], at: {}, todayDone: !!isLit(days.get(today)), start: null };
  if (!active.length) return out;
  let streak = 0, since = 0, bank = 0, start = null;
  for (let k = active[0]; k <= today; k = addDays(k, 1)) {
    if (isLit(days.get(k))) {
      if (streak === 0) start = k;
      streak++; since++;
      if (since === 7) { bank = Math.min(2, bank + 1); since = 0; }
      // Three days in a row is news once, not every week of the year.
      const first = streak > out.longest;
      for (const [n, xp] of STREAK_MILESTONES) if (streak === n && (first || n >= 30 || k < FITTED_FROM)) out.milestones.push({ n, xp, day: k, first });
      if (first) out.at[streak] = k;
      out.longest = Math.max(out.longest, streak);
    } else if (k === today || isResting(state.when, k)) {   // time away they said beforehand: it waits
      // pending
    } else if (streak > 0 && bank > 0) {
      bank--; out.frozen.add(k);
    } else { streak = 0; since = 0; start = null; }
  }
  return { ...out, current: streak, bank, start };
}

// Weekly training streak: consecutive Monday-to-Sunday weeks with at least
// the goal of that week in training days. The week in progress only counts once
// it is met, and never breaks the run before it is over. Four weeks met earn one
// that is let go: an illness should not undo a year.
const awayWeek = (w, goal) => { const n = restDays(state.when, w, 7); return n >= 4 || 7 - n < goal; };
const isWeek = (x) => x && isKey(x.from) && x.g >= 1 && x.g <= 7;
export function goalAt(w, now = weeklyGoal()) { const l = (Array.isArray(state.gamify?.goals) ? state.gamify.goals : []).filter(isWeek); return l.filter((x) => x.from <= w).at(-1)?.g ?? l[0]?.g ?? now; }
function weeklyStreak(days, today, goal) {
  const perWeek = new Map();
  for (const [k, d] of days) if (isTraining(d)) perWeek.set(weekOf(k), (perWeek.get(weekOf(k)) || 0) + 1);
  const thisWeek = weekOf(today);
  const out = { goal, current: 0, longest: 0, thisWeek: perWeek.get(thisWeek) || 0, metWeeks: [], weekStart: thisWeek, at: {}, spare: false, letGo: [], toSpare: 4 };
  const weeks = [...perWeek.keys()].sort();
  if (!weeks.length) return out;
  let run = 0, good = 0;
  for (let w = weeks[0]; w <= thisWeek; w = addDays(w, 7)) {
    const g = w === thisWeek ? goal : goalAt(w, goal), met = (perWeek.get(w) || 0) >= g;
    if (met) { run++; if (!out.spare && ++good >= 4) { out.spare = true; good = 0; } out.metWeeks.push(w); if (run > out.longest) { out.longest = run; out.at[run] = w; } }
    else if (w !== thisWeek && !awayWeek(w, g)) { if (run && out.spare) { out.spare = false; out.letGo.push(w); } else { run = 0; good = 0; out.spare = false; } }
  }
  return { ...out, current: run, toSpare: 4 - good };
}

// The week containing `k` (a local day), as every page reports it: which days
// were trained, the person's goal, and minutes moved. Today, Analytics and the
// training-week streak each used to count this their own way and disagreed.
export function trainingWeek(k = localDateStr()) {
  const days = collectDays(), start = weekOf(k);
  const trained = new Set(); let moveMin = 0;
  for (let i = 0, d = start; i < 7; i++, d = addDays(d, 1)) {
    const f = days.get(d); if (!f) continue;
    if (isTraining(f)) trained.add(d);
    moveMin += f.moveMin;
  }
  return { start, trained, count: trained.size, goal: weeklyGoal(), moveMin: Math.round(moveMin) };
}

export function weeklyGoal() {
  const g = Number(state.settings?.weeklyGoal) || Number(state.profile?.daysPerWeek) || 3;
  return Math.max(1, Math.min(7, Math.round(g)));
}

export function enabled() { return state.settings?.gamify !== false; }

// ── SUMMARY ──────────────────────────────────────────────────────────────────
let _cache = null, _cacheKey = '';
if (typeof window !== 'undefined') window.addEventListener('forge:saved', () => { _cache = null; });

export function summary() {
  const today = localDateStr();
  const key = `${today}|${weeklyGoal()}`;
  if (_cache && _cacheKey === key) return _cache;

  const days = collectDays();
  const goal = weeklyGoal();
  const daily = dailyStreak(days, today);
  const weekly = weeklyStreak(days, today, goal);

  // XP ledger, per day.
  const xpByDay = new Map();
  let questsDone = 0;
  const add = (k, n) => xpByDay.set(k, (xpByDay.get(k) || 0) + n);
  for (const [k, d] of days) {
    add(k, dayXP(d));
    for (const id of questsFor(k, days)) if (QUESTS[id].test(d)) { add(k, QUESTS[id].xp); questsDone++; }
  }
  for (const m of daily.milestones) add(m.day, m.xp);
  const metOn = {};
  for (const w of weekly.metWeeks) {
    const goal = w === weekOf(today) ? weekly.goal : goalAt(w, weekly.goal);
    // The bonus lands on the day the goal was reached.
    let n = 0;
    for (let k = w; k < addDays(w, 7); k = addDays(k, 1)) if (isTraining(days.get(k)) && ++n === goal) { add(k, WEEK_GOAL_XP); metOn[w] = k; break; }
  }
  const xp = [...xpByDay.values()].reduce((a, b) => a + b, 0);
  const lv = levelFor(xp);

  // Today's quests.
  const td = days.get(today) || blankDay();
  const quests = isResting(state.when, today) ? [] : questsFor(today, days).map((id) => {
    const q = QUESTS[id];
    return { id, key: `${today}:${id}`, ...q, done: q.test(td), progress: q.prog ? q.prog(td) : null };
  });

  // Weekly XP (this week vs last), and the last 8 weeks for the chart.
  const thisWeek = weekOf(today);
  const weeksXP = [];
  for (let i = 7; i >= 0; i--) {
    const w = addDays(thisWeek, -7 * i);
    let sum = 0;
    for (let k = w; k < addDays(w, 7); k = addDays(k, 1)) sum += xpByDay.get(k) || 0;
    weeksXP.push({ week: w, xp: sum });
  }
  // Same point in last week, so Monday morning is not "behind" all of Sunday.
  const dow = (keyToDate(today).getDay() + 6) % 7;
  let lastWeekSoFar = 0;
  for (let i = 0; i <= dow; i++) lastWeekSoFar += xpByDay.get(addDays(thisWeek, -7 + i)) || 0;

  // Badge values.
  let sessions = 0, tonnage = 0, prs = 0, stretch = 0, engine = 0, measured = 0, fueled = 0, rested = 0, early = 0, late = 0;
  const regionsByWeek = new Map(), at = Object.fromEntries(BADGES.map((b) => [b.id, []]));
  const mark = (id, v, k) => { const b = BADGES.find((x) => x.id === id); while (at[id].length < 4 && v >= b.th[at[id].length]) at[id].push(k); };
  let goals = 0, objectives = 0, missions = 0;
  for (const [k, d] of [...days].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    sessions += d.strength + d.mobility + d.cardio + d.hiit;
    tonnage += d.volume; prs += d.prs; stretch += d.mobility;
    engine += d.cardioMin;
    if (d.checkin || d.metrics) measured++;
    if (d.foodDay) fueled++;
    if (d.sleep) rested++;
    early += d.early; late += d.late;
    if (d.regions.size) { const w = weekOf(k); const s = regionsByWeek.get(w) || new Set(); d.regions.forEach((r) => s.add(r)); regionsByWeek.set(w, s); mark('coverage', s.size, k); }
    for (const id of questsFor(k, days)) if (QUESTS[id].test(d)) goals++;
    objectives += d.objective; missions += d.mission;
    for (const [id, v] of [['sessions', sessions], ['tonnage', tonnage], ['prs', prs], ['stretch', stretch], ['engine', engine], ['quests', goals], ['measured', measured], ['fueled', fueled], ['rested', rested], ['early', early], ['owl', late], ['p500', objectives], ['missions', missions]]) mark(id, v, k);
  }
  const coverage = Math.max(0, ...[...regionsByWeek.values()].map((s) => s.size));
  const values = { sessions, tonnage: Math.round(tonnage), prs, daily: daily.longest, weekly: weekly.longest, stretch,
                   engine: Math.round(engine), coverage, quests: questsDone, measured, fueled, rested, early, owl: late,
                   p500: state.p500 ? objectivesMet(state.p500) : 0,
                   missions: [...days.values()].reduce((a, d) => a + d.mission, 0) };
  for (const b of BADGES) { if (b.id === 'daily') at.daily = b.th.map((n) => daily.at[n]).filter(Boolean); if (b.id === 'weekly') at.weekly = b.th.map((n) => metOn[weekly.at[n]]).filter(Boolean); }
  const badges = BADGES.map((b) => {
    const v = values[b.id] || 0;
    const tier = b.th.filter((t) => v >= t).length;           // 0 = none yet … 4 = platinum
    const nextT = b.th[tier] ?? null;
    const prevT = tier ? b.th[tier - 1] : 0;
    return { ...b, value: v, tier, at: at[b.id], next: nextT, pct: nextT == null ? 1 : Math.max(0, Math.min(1, (v - prevT) / (nextT - prevT))) };
  });

  _cache = {
    today, xp, todayXP: xpByDay.get(today) || 0, ...lv, rank: rankFor(lv.level),
    daily: { ...daily, frozen: [...daily.frozen] }, weekly, quests, questsDone,
    weeksXP, thisWeekXP: weeksXP[weeksXP.length - 1].xp, lastWeekSoFar,
    badges, values, xpByDay, days,
    titles: titlesList(rankFor(lv.level).index, badges),
    flame: flameTier(daily.current),
    rankXPToNext: rankFor(lv.level).next ? Math.max(0, xpForLevel(rankFor(lv.level).next.min) - xp) : 0,
  };
  _cacheKey = key;
  return _cache;
}

// ── WHAT IT WAS ALL FOR ─────────────────────────────────────────────────────
// Everything earned, with the day it was, newest first: ranks, medals, first
// times and years. Worked out by going through the days in order, so it is there
// for training that was imported too.
const FIRSTS = [['strength', '🏋️', 'First workout'], ['cardio', '🏃', 'First run or ride'], ['prs', '🏆', 'First record'], ['hiit', '⚡', 'First HIIT'], ['mobility', '🧘', 'First stretch session'], ['aft', '🎖️', 'First full fitness test']];
export const firstDay = (days) => [...days].filter(([, d]) => isActive(d)).map(([k]) => k).sort()[0] || null;
export function yearsOn(first, today) { if (!first || first.slice(0, 4) >= today.slice(0, 4)) return 0; return +today.slice(0, 4) - +first.slice(0, 4) - (today.slice(5) < first.slice(5) ? 1 : 0); }
export function earned(G = summary()) {
  const out = [], keys = [...G.days.keys()].filter((k) => k <= G.today).sort();
  for (const [f, icon, name] of FIRSTS) { const k = keys.find((x) => G.days.get(x)[f] > 0); if (k) out.push({ day: k, kind: 'first', icon, name }); }
  let xp = 0, r = 0; for (const k of [...G.xpByDay.keys()].sort()) { xp += G.xpByDay.get(k); const i = rankFor(levelFor(xp).level).index; while (r < i) out.push({ day: k, kind: 'rank', rank: ++r, name: RANKS[r].name }); }
  for (const b of G.badges) for (let t = 1; t <= b.tier; t++) if (b.at[t - 1]) out.push({ day: b.at[t - 1], kind: 'medal', badge: { ...b, tier: t }, name: `${TIERS[t - 1]} ${b.name}` });
  for (const c of Array.isArray(state.challengesPast) ? state.challengesPast : []) { const def = CHALLENGES.find((x) => x.id === c?.id), k = c?.over === true && dayOf(c.log?.at?.(-1)?.d || c.at); if (def && k) out.push({ day: k, kind: 'first', icon: def.icon, name: `Finished ${def.name}` }); }
  const first = firstDay(G.days); for (let y = 1; y <= yearsOn(first, G.today); y++) { const day = `${+first.slice(0, 4) + y}${first.slice(4)}`; out.push({ day, kind: 'year', icon: '🗓️', name: y === 1 ? 'One year of training' : `${y} years of training` }); }
  const o = { rank: 0, year: 1, medal: 2, first: 3 };
  return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : o[a.kind] - o[b.kind]));
}
// The streak worth showing: days for someone who logs most days, weeks for
// someone who trains three times in one. A lone day is not a streak.
export function leadStreak(G = summary()) {
  const d = G.daily.current, w = G.weekly.current;
  return d >= 7 ? { kind: 'days', n: d } : w >= 1 ? { kind: 'weeks', n: w } : d >= 2 ? { kind: 'days', n: d } : null;
}

// Exposed for tests and for the celebration layer.
export const _internals = { collectDays, dailyStreak, weeklyStreak, dayXP, QUESTS, isActive, isLit, isTraining, addDays };
