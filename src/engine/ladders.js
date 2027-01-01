// ═══════════════════════════════════════════
//   FITNESS FORGE — Ladders
//   With no weight to add, a move gets harder by becoming the next one. Which
//   follows which, when someone is past one, and when one is too much for now.
//   The order and the numbers are a judgement, not a measurement.
//   Pure (tools/test-ladders.mjs).
// ═══════════════════════════════════════════

import { EXERCISES, exerciseAvailable, isTimedMove, prefOf, hurtOf, isSoft } from '../data/exercises.js';

// Easiest first. [exercise, how many in every set mean it is time for the next]:
// reps, a side where it is one-sided, or seconds for a hold.
export const LADDERS = {
  push:     [['wg_wall_push_up', 20], ['fx_Incline_Push_Up', 15], ['wg_knee_push_up', 15], ['pushup', 15], ['fx_Decline_Push_Up', 15], ['wg_archer_push_up', 10], ['fx_Single_Arm_Push_Up', 8]],
  close:    [['fx_Incline_Push_Up_Close_Grip', 15], ['fx_Push_Ups___Close_Triceps_Position', 12], ['diamond_pu', 15]],
  overhead: [['wg_plank_shoulder_tap', 20], ['pike_pu', 12], ['wg_feet_elevated_pike_push_up', 10], ['wg_wall_handstand_push_up', 8], ['hspu', 8]],
  squat:    [['squat_bw', 20], ['lunge_bw', 15], ['bss', 15], ['wg_single_leg_box_squat', 12], ['wg_assisted_pistol_squat', 10], ['pistol_sq', 8]],
  hips:     [['hipthrust_bw', 20], ['fx_Single_Leg_Glute_Bridge', 15]],
  ham:      [['wg_lying_hamstring_walkout', 12], ['wg_towel_hamstring_curl', 12], ['nordic_curl', 8]],
  pull:     [['wg_doorway_row', 15], ['inverted_row', 15], ['wg_negative_pull_up', 6], ['chinup', 10], ['pullup', 12], ['wg_l_sit_pull_up', 8]],
  hold:     [['plank', 60], ['hollow', 40], ['l_sit', 20]],
  side:     [['side_plank', 45], ['wg_copenhagen_plank', 30]],
  core:     [['deadbug', 15], ['fx_Reverse_Crunch', 20], ['v_up', 15], ['dragon_flag', 8]],
};
// As hard as one that is on a ladder, so they lead to the same next one.
const BESIDE = { fx_Push_Up_Wide: 'pushup', wg_wide_push_up: 'pushup', hr_pushup: 'pushup', fx_Push_Ups_With_Feet_Elevated: 'fx_Decline_Push_Up', stepup: 'lunge_bw', wg_forward_lunge: 'lunge_bw', fx_Bodyweight_Walking_Lunge: 'lunge_bw', fx_Butt_Lift_Bridge: 'hipthrust_bw', fx_Chin_Up: 'chinup', wg_neutral_grip_pull_up: 'chinup' };

const AT = new Map();
for (const [name, steps] of Object.entries(LADDERS)) steps.forEach(([id, pass], at) => AT.set(id, { name, at, pass, steps }));
export const placeOf = (id) => AT.get(id) || (Object.hasOwn(BESIDE, id) ? AT.get(BESIDE[id]) : null) || null;

// For somebody of 60 or more who is new to it: shorter ones, that end before
// balance, a hang or the whole weight on one leg is asked for. A judgement too.
export const SOFT = { push: ['wg_wall_push_up', 'fx_Incline_Push_Up', 'wg_knee_push_up', 'pushup'], close: ['fx_Incline_Push_Up_Close_Grip', 'fx_Push_Ups___Close_Triceps_Position'], squat: ['squat_bw', 'stepup'], hips: ['hipthrust_bw'], pull: ['wg_doorway_row', 'inverted_row'], hold: ['plank'], core: ['deadbug', 'fx_Reverse_Crunch'] };
// From one that is not on it, only down: to the last of it that is easier.
function softSteps(id, p, by) {
  const l = SOFT[p.name] || [], i = l.indexOf(id); if (i >= 0) return by > 0 ? l.slice(i + 1) : l.slice(0, i).reverse();
  return by > 0 ? [] : l.filter((x) => (placeOf(x)?.at ?? p.at) < p.at).reverse();
}

// The nearest one up (by = 1) or down (-1) that can be done: with this kit, not
// ruled out, not on something sore. Without `owned`, only what needs no more
// than the one it follows. `skip` is what the session has already.
export function stepFrom(id, by, { owned = null, skip = [] } = {}) {
  const p = placeOf(id); if (!p) return null;
  const kit = new Set(owned || EXERCISES[id]?.requires || []);
  const way = isSoft() ? softSteps(id, p, by) : (by > 0 ? p.steps.slice(p.at + 1) : p.steps.slice(0, p.at).reverse()).map(([x]) => x);
  for (const to of way) {
    const x = EXERCISES[to];
    if (x && to !== id && exerciseAvailable(x, kit, to) && prefOf(to) !== 'never' && !hurtOf(to)) return skip.includes(to) ? null : to;
  }
  return null;
}
export const harder = (id, o) => stepFrom(id, 1, o), easier = (id, o) => stepFrom(id, -1, o);

// "8–15", "30–60s": the reps to work in, up to the number that ends it.
export function repsAt(id) {
  const p = placeOf(id); if (!p) return isTimedMove(id) ? '20–40s' : '8–15';
  const half = p.pass / 2;
  return `${isTimedMove(id) && p.pass >= 30 ? Math.floor(half / 5) * 5 : Math.max(1, Math.round(half))}–${p.pass}${isTimedMove(id) ? 's' : ''}`;
}

const doneOf = (e) => (e?.sets || []).filter((x) => x?.completed && !x.warmup && !x.drop);
const countOf = (x) => Number(x.timed ? x.seconds : x.reps) || 0;
// Too few to be training: three reps, or under eight seconds.
const tooFew = (x) => countOf(x) > 0 && countOf(x) <= (x.timed ? 7 : 3);

// What the last time says: every set at the number, or none of them more than a
// few. Two sets at least, and never with weight added: that is its own way up.
// → { from, to, dir: 1 | -1, did: [counts], timed, date } or null
export function moveFor(id, sessions, o = {}) {
  const p = placeOf(id); if (!p) return null;
  for (const s of sessions || []) {
    if (s?.game || s?.easy) continue;
    const sets = doneOf((s?.exercises || []).find((e) => e?.exId === id)); if (!sets.length) continue;
    if (sets.length < 2 || sets.some((x) => x.weight > 0)) return null;
    const dir = sets.every((x) => countOf(x) >= p.pass) ? 1 : p.pass > 4 && sets.every(tooFew) ? -1 : 0, to = dir && stepFrom(id, dir, o);
    return to ? { from: id, to, dir, did: sets.map(countOf), timed: !!sets[0].timed, date: s.date } : null;
  }
  return null;
}

// The first set of the day is enough to say so: { to, dir } or null.
export function firstSetSays(id, set, o = {}) {
  const p = placeOf(id); if (!p || !set || set.weight > 0) return null;
  const n = countOf(set), dir = p.pass > 4 && tooFew(set) ? -1 : n >= p.pass * 1.5 ? 1 : 0, to = dir && stepFrom(id, dir, o);
  return to ? { to, dir } : null;
}
