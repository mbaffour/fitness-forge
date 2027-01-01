// ═══════════════════════════════════════════
//   FITNESS FORGE — Something hurts
//   Which movements to leave out while a joint or
//   the back is sore. `a bit` leaves out the ones
//   that ask most of it, `a lot` everything that
//   leans on it. These lists are a judgement about
//   what a movement loads, not a diagnosis, and the
//   app says so. Pure (tools/test-hurts.mjs).
// ═══════════════════════════════════════════

import { EXERCISES, isStretch, isTimedMove, subOf, cardioOf } from '../data/exercises.js';
import { movementPattern } from './overload.js';

const JUMP = /\bjump|plyo|\bhops?\b|\bskater|bound|depth (drop|jump)|box (skip|jump)|burpee|skipping|sprint|high knees|jumping jack|double under/i;
const PRESS = ['horiz_push', 'incline_push', 'vert_push'], SQUATS = ['squat', 'front_squat', 'goblet', 'leg_press', 'lunge'];
// Held up by a pad or a seat, so the back is not what holds the weight.
const PROPPED = /chest[- ]supported|seated|(?<!smith )machine|lying|incline|bench press|floor press|preacher|leg press|cable row|bird dog|dead bug/i;
// pat, re: a bit. more, reMore: added when it is a lot.
const AREAS = {
  neck: { label: 'Neck', pat: ['shrug'], re: /behind (the )?(neck|head)|handstand|headstand|neck (curl|extension|flexion|bridge)|upright row|sit[- ]?ups?\b/i, more: ['vert_push', 'carry', 'squat'], reMore: /crunch|clean|snatch|jerk/i, sub: ['neck'] },
  shoulder: { label: 'Shoulder', pat: ['vert_push', 'pullover'], re: /\bdips?\b|upright row|handstand|pike push|overhead|snatch|jerk|thruster|behind (the )?neck|kipping|muscle[- ]?up|\bfly(e?s)?\b|lateral raise|side raise|front raise/i, more: [...PRESS, 'chest_fly', 'lat_raise', 'rear_delt', 'vert_pull', 'horiz_pull'], reMore: /plank|push[- ]?up|burpee|mountain climber|clean|swing|battl/i },
  elbow: { label: 'Elbow', pat: ['tri_ext', 'forearm'], re: /\bdips?\b|chin[- ]?up|close[- ]grip|skull|curl(?!.*(leg|hamstring|nordic))|tricep/i, more: [...PRESS, 'curl', 'vert_pull', 'horiz_pull', 'carry'], reMore: /push[- ]?up|clean|snatch|handstand/i, not: ['leg_curl'], fine: ['str_pull'] },
  wrist: { label: 'Wrist or hand', pat: ['forearm', 'front_squat'], re: /push[- ]?up|handstand|burpee|mountain climber|clean|snatch|planche|l-sit|bear crawl|barbell curl|crow/i, more: [...PRESS, 'curl', 'carry', 'hinge', 'tri_ext', 'vert_pull', 'horiz_pull'], reMore: /plank|kettlebell/i, not: ['leg_curl'] },
  back: { label: 'Lower back', pat: ['hinge', 'hinge_light', 'squat', 'carry'], re: /bent[- ]?over|pendlay|t-bar|barbell row|sit[- ]?ups?\b|russian twist|superman|good ?morning|toes to bar|v-up|side bend|hanging leg|leg raise/i, more: ['front_squat', 'goblet', 'lunge', 'horiz_pull', 'vert_push', 'shrug', 'core_loaded', 'leg_press', 'hip_thrust'], reMore: JUMP, sub: ['lower_back'], prop: true },
  hip: { label: 'Hip or groin', pat: ['squat', 'hinge', 'lunge', 'hip_iso'], re: /leg raise|knee raise|cossack|sumo|pistol|hip flex|copenhagen|v-up|toes to bar|wall sit/i, jump: true, more: ['front_squat', 'goblet', 'leg_press', 'hinge_light', 'hip_thrust', 'leg_curl', 'leg_ext', 'carry'], reMore: /step-and-reach|mountain climber|sit[- ]?ups?\b|bicycle|flutter|scissor/i, sub: ['adductors'] },
  knee: { label: 'Knee', pat: ['squat', 'front_squat', 'lunge', 'leg_ext'], re: /sissy|pistol|wall sit|cossack|nordic|duck walk|thruster/i, jump: true, more: ['goblet', 'leg_press', 'leg_curl', 'hinge', 'carry'], reMore: /step-and-reach|mountain climber|sled|calf|kneel/i },
  ankle: { label: 'Ankle or foot', pat: ['calf', 'lunge'], re: /calf|heel raise|\bskip|\brun(ning)?\b|jog|pistol|tibialis|cossack|lateral shuffle/i, jump: true, more: ['squat', 'front_squat', 'goblet', 'carry', 'hinge'], reMore: /step-and-reach|sled|clean|snatch|mountain climber|step/i },
};
// One arm or one leg that is not to be used at all: after an operation, in a cast
// or a sling. Here the list says what is left, by hand: the legs on a seat or the
// floor and the good arm, or everything done sitting or lying and the good leg.
// For each muscle the best first; it is also what stands in. A judgement, and the
// sheet says to ask whoever treats it.
const OUT = {
  arm: { label: 'One arm', why: 'to rest one arm', good: 'arm', can: {
    quads: ['legpress', 'leg_ext', 'squat_bw'], hamstrings: ['legcurl', 'wg_seated_leg_curl', 'fx_Single_Leg_Glute_Bridge', 'hipthrust_bw'], glutes: ['hip_abduction', 'hipthrust_bw', 'wg_side_lying_hip_abduction', 'wg_banded_seated_hip_abduction', 'wg_hip_abduction_machine', 'hip_adduction', 'wg_hip_adduction_machine', 'ff_bridge_squeeze'], calves: ['seated_calf', 'wg_leg_press_calf_raise', 'calfr_bw'],
    chest: ['fx_Single_Arm_Cable_Crossover', 'fx_One_Arm_Dumbbell_Bench_Press', 'fx_One_Arm_Kettlebell_Floor_Press', 'band_press'], back: ['wg_single_arm_cable_row', 'fx_One_Arm_Lat_Pulldown', 'fx_Seated_One_arm_Cable_Pulley_Rows', 'band_row'], shoulders: ['fx_Dumbbell_One_Arm_Shoulder_Press', 'fx_One_Arm_Side_Laterals', 'band_lat_raise'],
    traps: [], triceps: ['fx_Cable_One_Arm_Tricep_Extension', 'fx_Dumbbell_One_Arm_Triceps_Extension'], biceps: ['curl_hammer', 'concentration_curl', 'fx_Standing_One_Arm_Cable_Curl', 'fx_One_Arm_Dumbbell_Preacher_Curl', 'band_curl'], forearms: ['fx_Seated_One_Arm_Dumbbell_Palms_Up_Wrist_Curl', 'fx_Seated_One_Arm_Dumbbell_Palms_Down_Wrist_Curl', 'ff_suitcase_march'], core: ['deadbug', 'crunch'], cardio: ['fx_Bicycling_Stationary', 'fx_Walking_Treadmill'] } },
  leg: { label: 'One leg', why: 'to rest one leg', good: 'leg', can: {
    quads: ['leg_ext', 'fx_Single_Leg_Leg_Extension'], hamstrings: ['wg_seated_leg_curl', 'legcurl'], glutes: [], calves: [],
    chest: ['machine_press', 'bench_db', 'wg_pec_deck', 'incline_db', 'db_fly', 'band_press'], back: ['lat_pull', 'wg_machine_row', 'band_row', 'wg_banded_lat_pulldown', 'wg_close_grip_lat_pulldown', 'wg_wide_grip_lat_pulldown', 'fx_One_Arm_Lat_Pulldown'], shoulders: ['ohp_db', 'wg_machine_shoulder_press', 'fx_Seated_Side_Lateral_Raise', 'wg_reverse_pec_deck', 'fx_Seated_Bent_Over_Rear_Delt_Raise', 'wg_machine_lateral_raise', 'fx_Cable_Seated_Lateral_Raise', 'fx_Kettlebell_Seated_Press', 'wg_seated_dumbbell_press', 'fx_Seated_Dumbbell_Press', 'band_pull_apart', 'fx_Shoulder_Press___With_Bands', 'band_lat_raise'],
    traps: ['band_pull_apart'], triceps: ['tri_oh', 'fx_Machine_Triceps_Extension', 'band_tri'], biceps: ['fx_Seated_Dumbbell_Curl', 'concentration_curl', 'preacher_curl', 'fx_Machine_Bicep_Curl', 'band_curl'], forearms: ['fx_Seated_Dumbbell_Palms_Up_Wrist_Curl', 'fx_Seated_Dumbbell_Palms_Down_Wrist_Curl'], core: ['crunch'], cardio: [] } },
};
for (const o of Object.values(OUT)) o.only = new Set(Object.values(o.can).flat());
export const OUT_AREAS = Object.entries(OUT).map(([id, a]) => ({ id, label: a.label }));
export const isOut = (area) => Object.hasOwn(OUT, area);
/** Left out, and not because it hurts: no sentence with *your … hurts* for these. */
export const notSore = (area) => ['baby', 'bones', 'seated'].includes(area) || isOut(area);
const LEGS_OF = new Set(['quads', 'hamstrings', 'glutes', 'calves', 'adductors']);
/** Done with the good side alone just now? 'arm' | 'leg' | ''. */
export function goodSide(id, hurts) { const leg = LEGS_OF.has(EXERCISES[id]?.groups?.[0]); return hurts?.arm && !leg && OUT.arm.only.has(id) && !OUT.arm.can.core.includes(id) && !OUT.arm.can.cardio.includes(id) ? 'arm' : hurts?.leg && leg && OUT.leg.only.has(id) ? 'leg' : ''; }
/** The page that was read for what the sheet says, each opened. */
export const OUT_SOURCES = [['NHS: broken arm or wrist', 'https://www.nhs.uk/conditions/broken-arm-or-wrist/'], ['NHS: broken leg', 'https://www.nhs.uk/conditions/broken-leg/'], ['Training the other side, a review', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9987463']];
export const HURT_AREAS = Object.entries(AREAS).map(([id, a]) => ({ id, label: a.label }));
/** Why something is left out, to go after its name: sore, or a baby (engine/baby.js). */
export const forWhat = (area, pre = true) => (area === 'baby' ? (pre ? 'while you are pregnant' : 'this soon after the birth') : area === 'bones' ? 'to go easy on your bones' : area === 'seated' ? 'to do it sitting down' : isOut(area) ? OUT[area].why : `for your ${hurtLabel(area).toLowerCase()}`);
export const hurtLabel = (id) => (Object.hasOwn(AREAS, id) ? AREAS[id].label : isOut(id) ? OUT[id].label : '');

/** Does this movement lean on that area? level 1 a bit, 2 a lot. */
export function loads(area, id, level = 1, ex = EXERCISES[id]) {
  if (isOut(area) && ex) return !isStretch({ id, ...ex }) && !OUT[area].only.has(id);
  const a = Object.hasOwn(AREAS, area) ? AREAS[area] : null; if (!a || !ex || (isStretch({ id, ...ex }) && !/step-and-reach/i.test(ex.name))) return false;   // that one is a lunge on one leg, not a stretch
  const p = movementPattern(id, ex), n = ex.name || '', no = a.not?.includes(p) || a.fine?.includes(id);
  if (no) return false;
  if (a.sub?.includes(subOf({ id, ...ex }))) return true;
  const propped = a.prop && PROPPED.test(n) && !['hinge', 'hinge_light', 'squat', 'carry'].includes(p);
  if (!propped && (a.pat.includes(p) || a.re.test(n) || (a.jump && JUMP.test(n)))) return true;
  return level > 1 && !propped && (a.more.includes(p) || a.reMore.test(n));
}

// What to do instead, chosen by hand and the best first: a machine or a pad
// before something free, and a neighbour of the muscle where the muscle itself
// cannot be trained without the joint. What leans on the sore place is passed
// over; with nothing left the exercise is left out, and the session says so.
const LEGS = ['hipthrust_bb', 'hipthrust_bw', 'legcurl', 'rdl_db', 'wg_lying_hamstring_walkout'];
const STAND_IN = {
  quads: ['legpress', 'squat_db', 'leg_ext', ...LEGS], hamstrings: ['legcurl', 'rdl_db', ...LEGS], glutes: [...LEGS, 'hip_abduction', 'glute_kickback'], calves: ['seated_calf', 'calfr_bw'],
  chest: ['machine_press', 'bench_db', 'cable_fly', 'db_fly', 'band_press', 'pushup'], back: ['row_chest', 'row_cable', 'lat_pull', 'row_db', 'band_row', 'str_pull', 'wg_superman_hold'], shoulders: ['ohp_db', 'lat_raise', 'band_lat_raise', 'face_pull', 'rear_delt_fly'],
  traps: ['face_pull', 'wg_banded_face_pull', 'wg_prone_y_raise'], triceps: ['tri_push', 'cgbench'], biceps: ['curl_hammer', 'cable_curl', 'curl_db'], forearms: [], core: ['deadbug', 'pallof', 'wg_bird_dog', 'plank', 'hollow'],
};
export const standIns = (id, area = '') => (isOut(area) ? OUT[area].can : STAND_IN)[EXERCISES[id]?.groups?.[0]] || [];
/** Reps that suit the stand-in: nobody does leg curls in fives. */
export function repsFor(id, from, reps) {
  if (cardioOf(id)) return /min/.test(String(reps)) ? reps : '10 min';
  const timed = isTimedMove(id, EXERCISES[id]); if (timed) return isTimedMove(from, EXERCISES[from]) ? reps : '30s';
  const top = Math.max(0, ...(String(reps ?? '').match(/\d+/g) || []).map(Number)), light = EXERCISES[id]?.type === 'isolation' || !EXERCISES[id]?.requires?.length;
  return isTimedMove(from, EXERCISES[from]) || !top || (light && top < 10) ? '10–15' : reps;
}

/** The areas a movement leans on, those that most first. */
export const areasOf = (id) => HURT_AREAS.map((a) => [a.id, loads(a.id, id, 1) ? 2 : loads(a.id, id, 2) ? 1 : 0]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([k]) => k);

/** From a save or a backup, which can hold anything: { knee: { t, level, ok:[id] } } */
export function cleanHurts(v, now = Date.now()) {
  const out = {}; if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const { id } of [...HURT_AREAS, ...OUT_AREAS]) {
    const h = Object.hasOwn(v, id) ? v[id] : null; if (!h || typeof h !== 'object') continue;
    const t = Number(h.t); if (!Number.isFinite(t) || t <= 0) continue;
    out[id] = { t: Math.min(t, now), level: h.level === 2 ? 2 : 1, ok: [...new Set((Array.isArray(h.ok) ? h.ok : []).filter((x) => typeof x === 'string' && Object.hasOwn(EXERCISES, x)))].slice(0, 200) };
  }
  return out;
}

/** The area this exercise is left out for just now, or null. */
export function hurtTest(hurts) {
  const on = Object.entries(hurts || {}), seen = new Map();
  if (!on.length) return () => null;
  return (id) => {
    if (!seen.has(id)) seen.set(id, on.find(([k, h]) => !h.ok.includes(id) && loads(k, id, h.level))?.[0] || null);
    return seen.get(id);
  };
}
