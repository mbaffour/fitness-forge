// ═══════════════════════════════════════════
//   FITNESS FORGE — HIIT, the rules
//   The four weeks, how hard they are for one person, which days they fall on,
//   and what stands in for a jump or for something that hurts. Pure
//   (tools/test-hiit.mjs). The levels, days and stand-ins are a judgement.
// ═══════════════════════════════════════════

import { mondayOf } from './week-plan.js';
export const weekOf = (k) => mondayOf(`${k}T12:00:00`);      // the Monday of the week a day is in

// Every move is an exercise from the library: name, its id, seconds on and off.
export const MOVES = {
  burpees:          ['Burpees', 'burpee', 40, 20],
  mountainClimbers: ['Mountain climbers', 'mtn_climber', 40, 20],
  jumpingJacks:     ['Jumping jacks', 'wg_jumping_jack', 45, 15],
  highKnees:        ['High knees', 'wg_high_knees', 40, 20],
  squat:            ['Squat jumps', 'jump_sq', 35, 25],
  pushUps:          ['Push-ups', 'pushup', 40, 20],
  plank:            ['Plank', 'plank', 45, 15],
  jumpingLunges:    ['Jump lunges', 'fx_Scissors_Jump', 35, 25],
  bicycleCrunches:  ['Bicycle crunches', 'wg_bicycle_crunch', 40, 20],
  legRaises:        ['Leg raises', 'fx_Flat_Bench_Lying_Leg_Raise', 40, 20],
  supermanHold:     ['Superman hold', 'wg_superman_hold', 30, 10],
  inchWorms:        ['Inchworms', 'fx_Inchworm', 40, 20],
  sprintInPlace:    ['Sprint in place', 'wg_high_knees', 30, 30],
  lateralJumps:     ['Lateral jumps', 'wg_skater_hop', 40, 20],
  deadBugs:         ['Dead bugs', 'deadbug', 40, 20],
  starJumps:        ['Star jumps', 'fx_Star_Jump', 40, 20],
};
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const REST = null;
// Name, how many minutes it is meant to take, and the moves of one round. The
// place of a session in its week is its name in a save (w0d3), whatever day it
// is done on.
export const PROGRAM = [
  { theme: 'Foundation', days: [
    ['Full burn', 22, 'burpees mountainClimbers jumpingJacks highKnees squat pushUps'],
    ['Core blast', 20, 'plank bicycleCrunches legRaises deadBugs supermanHold mountainClimbers'],
    REST,
    ['Cardio', 25, 'highKnees jumpingJacks sprintInPlace lateralJumps inchWorms'],
    ['Power', 22, 'squat jumpingLunges burpees pushUps starJumps mountainClimbers'],
    ['Core and control', 18, 'deadBugs plank legRaises bicycleCrunches supermanHold'],
    REST] },
  { theme: 'Harder', days: [
    ['HIIT blast', 25, 'burpees sprintInPlace jumpingLunges highKnees starJumps pushUps'],
    ['Abs', 20, 'bicycleCrunches legRaises deadBugs mountainClimbers plank supermanHold'],
    ['Speed', 25, 'sprintInPlace lateralJumps highKnees jumpingJacks inchWorms starJumps'],
    REST,
    ['Lower power', 22, 'squat jumpingLunges lateralJumps highKnees starJumps'],
    ['Full burn', 28, 'burpees mountainClimbers pushUps squat jumpingJacks highKnees legRaises'],
    REST] },
  { theme: 'Longer', days: [
    ['Long burn', 26, 'jumpingJacks burpees mountainClimbers squat jumpingLunges starJumps highKnees'],
    ['Deep core', 20, 'plank deadBugs legRaises bicycleCrunches supermanHold'],
    ['Intervals', 25, 'sprintInPlace inchWorms lateralJumps highKnees jumpingJacks starJumps'],
    ['Power', 22, 'squat pushUps jumpingLunges burpees mountainClimbers'],
    REST,
    ['Weekend burn', 30, 'burpees highKnees pushUps squat starJumps jumpingLunges mountainClimbers jumpingJacks'],
    ['Easy core', 15, 'deadBugs plank supermanHold legRaises']] },
  { theme: 'Peak', days: [
    ['Peak burn', 28, 'burpees sprintInPlace jumpingLunges mountainClimbers highKnees starJumps pushUps'],
    ['Abs', 22, 'bicycleCrunches legRaises plank deadBugs mountainClimbers supermanHold'],
    ['Power', 25, 'squat jumpingLunges burpees lateralJumps starJumps pushUps'],
    REST,
    ['Sprints', 25, 'sprintInPlace highKnees lateralJumps jumpingJacks inchWorms starJumps'],
    ['The big one', 30, 'burpees mountainClimbers squat jumpingLunges pushUps highKnees bicycleCrunches starJumps'],
    REST] },
];

// ── HOW HARD ────────────────────────────────────────────────────────────────
// Work and rest always add up to what the move had, so a minute stays a minute.
export const LEVELS = [
  { id: 1, name: 'Easier', say: 'about 20 seconds on, 40 off' },
  { id: 2, name: 'Usual', say: 'about 40 seconds on, 20 off' },
  { id: 3, name: 'Harder', say: 'about 50 seconds on, 10 off' },
];
export function timesAt(on, off, lv) {
  const all = on + off, five = (n) => Math.round(n / 5) * 5;
  const work = lv === 1 ? Math.max(15, five(on * 0.55)) : lv === 3 ? Math.max(on, Math.min(all - 10, on + 10)) : on;
  return [work, all - work];
}
const LENGTH = { 1: 0.7, 2: 1, 3: 1 };

// ── WHAT STANDS IN ──────────────────────────────────────────────────────────
const JUMPS = new Set(['burpee', 'wg_jumping_jack', 'wg_high_knees', 'jump_sq', 'fx_Scissors_Jump', 'wg_skater_hop', 'fx_Star_Jump']);
export const isJump = (id) => JUMPS.has(id);
const INSTEAD = {
  burpee: ['fx_Inchworm', 'wg_bear_plank'], wg_jumping_jack: ['ff_lateral_step_reach', 'wg_glute_bridge_march'], wg_high_knees: ['mtn_climber', 'wg_glute_bridge_march'],
  jump_sq: ['squat_bw', 'hipthrust_bw'], fx_Scissors_Jump: ['lunge_bw', 'fx_Single_Leg_Glute_Bridge'], wg_skater_hop: ['side_plank', 'fx_Alternate_Heel_Touchers'], fx_Star_Jump: ['wg_plank_shoulder_tap', 'wg_heel_tap'],
  pushup: ['wg_knee_push_up', 'wg_plank_shoulder_tap'], mtn_climber: ['wg_bicycle_crunch', 'wg_heel_tap'], fx_Flat_Bench_Lying_Leg_Raise: ['fx_Reverse_Crunch', 'wg_heel_tap'], wg_superman_hold: ['wg_bird_dog', 'hipthrust_bw'],
};
const ANY = ['hipthrust_bw', 'deadbug', 'wg_bird_dog', 'wg_bicycle_crunch', 'plank', 'side_plank', 'fx_Alternate_Heel_Touchers', 'wg_plank_shoulder_tap', 'squat_bw'];

/**
 * One session for one person: { name, moves: [{ id, from?, why?, work, rest, name? }], out: [ids], rounds }.
 * `no(id)` says why a move is not for them ('never', or what hurts), or null.
 */
export function sessionAt(w, d, { lv = 2, low = false, no = () => null, known = () => true } = {}) {
  const day = PROGRAM[w]?.days[d]; if (!day) return null;
  const all = day[2].split(' ').map((k) => ({ name: MOVES[k][0], id: MOVES[k][1], on: MOVES[k][2], off: MOVES[k][3] })), used = new Set(), moves = [], out = [];
  const why = (m) => no(m.id) || (low && isJump(m.id) ? 'jump' : lv === 1 && m.id === 'pushup' ? 'level' : null);
  // What stays keeps its place, so nothing that stands in is done twice.
  const plan = all.map((m) => ({ m, why: why(m) })); for (const { m, why: y } of plan) if (!y) used.add(m.id);
  const legs = (y) => /hip|knee|ankle/.test(y);
  for (const { m, why: y } of plan) {
    const [work, rest] = timesAt(m.on, m.off, lv); if (!y) { moves.push({ id: m.id, name: m.name, work, rest }); continue; }
    const to = [...(INSTEAD[m.id] || []), ...ANY].find((id) => known(id) && !used.has(id) && !no(id) && !(low && isJump(id)) && !(legs(y) && id === 'ff_lateral_step_reach') && !(lv === 1 && id === 'pushup'));
    if (!to) { out.push(m.id); continue; } used.add(to); moves.push({ id: to, from: m.id, why: y, work, rest });
  }
  // One or two moves over and over is not the session, so there is none.
  if (out.length && moves.length < 3) { out.push(...moves.splice(0).map((m) => m.from || m.id)); }
  const one = all.reduce((a, m) => a + m.on + m.off, 0) + 60;
  return { name: day[0], moves, out, rounds: Math.max(1, Math.round((day[1] * LENGTH[lv] * 60) / one)) };
}

// ── WHICH DAYS ──────────────────────────────────────────────────────────────
export const MIN = 2, MAX = 5;
const isCore = (d) => /core|abs/i.test(d[0]);
/** The sessions of a week for n days: the ones for the core go first. */
export function sessionsFor(w, n) {
  const days = PROGRAM[w].days; let l = days.map((d, i) => i).filter((i) => days[i]);
  while (l.length > n) { const at = l.map((i) => isCore(days[i])).lastIndexOf(true); l = l.filter((_, i) => i !== (at < 0 ? l.length - 1 : at)); }
  return l;
}
/** Days for n sessions, away from lifting days and from each other. */
export function pickDays(n, lifting = []) {
  let best = null, low = Infinity;
  for (let m = 0; m < 128; m++) {
    const l = [0, 1, 2, 3, 4, 5, 6].filter((i) => m & (1 << i)); if (l.length !== n) continue;
    const near = l.filter((d) => l.includes((d + 1) % 7)).length, cost = l.filter((d) => lifting.includes(d)).length * 3 + near * 2 + (l.includes(6) ? 0.5 : 0) + l[0] * 0.01;
    if (cost < low) { low = cost; best = l; }
  }
  return best;
}
/** [{ day 0–6, d: which session }], or as the weeks were first written when no days were chosen. */
export function weekAt(w, on) {
  if (!on) return PROGRAM[w].days.map((d, i) => (d ? { day: i, d: i } : null)).filter(Boolean);
  const l = sessionsFor(w, on.length); return on.slice(0, l.length).map((day, i) => ({ day, d: l[i] }));
}

export function cleanSet(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const on = Array.isArray(v.on) ? [...new Set(v.on.filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort((a, b) => a - b).slice(0, MAX) : null;
  return { lv: [1, 2, 3].includes(v.lv) ? v.lv : 2, low: v.low === true, on: on && on.length >= MIN ? on : null };
}
/** What someone new is given, and what someone who was here before keeps. */
export function firstSet(profile, lifting, before) {
  if (before) return { lv: 2, low: false, on: null };
  const lv = profile?.level === 'beginner' || !profile?.level ? 1 : 2; return { lv, low: lv === 1 || profile?.age >= 60, on: pickDays(lifting.length >= 5 ? 2 : 3, lifting) };
}

// ── HOW IT WENT ─────────────────────────────────────────────────────────────
/** -1 when the last two were all out, 1 when the last two were easy, else 0. */
export function offer(logs, lv, since = 0) {
  const l = (logs || []).filter((x) => x.lv === lv && x.effort && x.ts > since).slice(0, 2); if (l.length < 2) return 0;
  return lv > 1 && l.every((x) => x.effort === 5) ? -1 : lv < 3 && l.every((x) => x.effort <= 2) ? 1 : 0;
}
/** A week that is over: on to the next once half of it was done, and the end after the fourth. */
export function rollWeek({ week, weekOf: was, doneOn, on, today }) {
  const mon = weekOf(today); if (!was || was >= mon) return { week, weekOf: mon, over: false };
  const all = weekAt(week, on).map((x) => `w${week}d${x.d}`), n = all.filter((k) => doneOn[k] && weekOf(doneOn[k]) === was).length;
  return n * 2 < all.length ? { week, weekOf: mon, over: false } : week === 3 ? { week, weekOf: mon, over: true } : { week: week + 1, weekOf: mon, over: false };
}
// What a session asked of the muscles, for recovery: { id: hard sets }. Half a
// minute of a bodyweight move is about a third of a hard set.
export function setsOf(log) {
  const m = Array.isArray(log?.moves) ? log.moves : []; if (!m.length) return null;
  const n = Math.min(200, Number(log.n) || Math.round((Number(log.mins) || 0) * 0.8)), k = [1, 0.6, 0.8, 1, 1.2, 1.3][log.effort] || 1;
  return Object.fromEntries(m.map((id) => [id, (n / m.length) * 0.35 * k]));
}
