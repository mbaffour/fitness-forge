// ═══════════════════════════════════════════
//   FITNESS FORGE — Training sitting down
//   For someone who uses a wheelchair, or trains in a
//   chair: what can be done from one, a plan made of it
//   with as much pulling as pushing or more, and how each is done
//   sitting. The amounts and the pulling follow what the
//   NHS, the CDC and the MSKTC publish (SOURCES); which
//   exercise works from a chair is a list by hand, and a
//   judgement. Pure (tools/test-seated.mjs).
// ═══════════════════════════════════════════

import { EXERCISES, isStretch, exerciseAvailable, prefOf, toItemSet } from '../data/exercises.js';

export const SOURCES = [
  ['NHS: fitness advice for wheelchair users', 'https://www.nhs.uk/live-well/exercise/wheelchair-users-fitness-advice/'],
  ['NHS: sitting exercises', 'https://www.nhs.uk/live-well/exercise/sitting-exercises/'],
  ['CDC: activity with a disability', 'https://www.cdc.gov/physical-activity-basics/guidelines/chronic-health-conditions-and-disabilities.html'],
  ['MSKTC: exercise after spinal cord injury', 'https://msktc.org/sci/factsheets/exercise-after-spinal-cord-injury'],
];

/** From a save: { chair, move (onto a bench or machine), legs, keep: [ids] }, or null. */
export function cleanSeated(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || v.on !== true) return null;
  return { on: true, chair: v.chair === true, move: v.move === true, legs: v.legs === true, keep: [...new Set((Array.isArray(v.keep) ? v.keep : []).filter((x) => typeof x === 'string' && Object.hasOwn(EXERCISES, x)))].slice(0, 200) };
}
// Who is asking now; set by store.js, as setSoft() is.
let _seat = null;
export const setSeat = (s) => { _seat = s || null; };
export const seatNow = () => _seat;

const UNDER = 'Pass the band under your chair, or sit on it, instead of standing on it.', ROLL = 'Do it from your chair, close to the cable, with the brakes on.', TALL = 'Do it sitting tall, feet or footplates steady.';
// What each slot of a session can be, best first. A: needs a bench or the seat of a machine.
export const SLOTS = {
  press:  ['machine_press', 'incline_db', 'fx_Standing_Cable_Chest_Press', 'band_press'],
  press2: ['wg_pec_deck', 'bench_db', 'cable_fly', 'band_press', 'fx_Standing_Cable_Chest_Press'],
  row:    ['wg_machine_row', 'row_cable', 'band_row'],
  row2:   ['fx_Seated_One_arm_Cable_Pulley_Rows', 'wg_banded_row', 'band_row'],
  down:   ['lat_pull', 'wg_banded_lat_pulldown', 'band_pulldown'],
  rear:   ['face_pull', 'wg_banded_face_pull', 'wg_reverse_pec_deck', 'band_pull_apart', 'fx_Seated_Bent_Over_Rear_Delt_Raise'],
  cuff:   ['fx_External_Rotation_with_Cable', 'fx_External_Rotation_with_Band', 'band_pull_apart'],
  over:   ['ohp_db', 'fx_Kettlebell_Seated_Press', 'wg_machine_shoulder_press', 'fx_Shoulder_Press___With_Bands'],
  raise:  ['fx_Seated_Side_Lateral_Raise', 'fx_Cable_Seated_Lateral_Raise', 'band_lat_raise', 'wg_machine_lateral_raise'],
  curl:   ['fx_Seated_Dumbbell_Curl', 'cable_curl', 'band_curl'],
  curl2:  ['curl_hammer', 'concentration_curl', 'cable_curl', 'band_curl'],
  tri:    ['tri_push', 'tri_oh', 'band_tri', 'fx_Machine_Triceps_Extension'],
  trap:   ['shrug_db', 'fx_Cable_Shrugs'],
  trunk:  ['pallof', 'wg_banded_pallof_press'],
  grip:   ['fx_Seated_Dumbbell_Palms_Up_Wrist_Curl'],
  quad:   ['leg_ext', 'legpress'],
  ham:    ['wg_seated_leg_curl', 'fx_Seated_Band_Hamstring_Curl'],
  hip:    ['hip_abduction', 'wg_banded_seated_hip_abduction'],
  calf:   ['seated_calf'],
};
const MORE = ['arnold_press', 'front_raise', 'wg_seated_dumbbell_press', 'fx_Seated_Dumbbell_Press', 'fx_Seated_Cable_Shoulder_Press', 'fx_Machine_Shoulder_Military_Press', 'fx_Internal_Rotation_with_Band', 'fx_Reverse_Machine_Flyes', 'fx_Seated_Dumbbell_Inner_Biceps_Curl', 'fx_Cable_Preacher_Curl', 'fx_Machine_Preacher_Curls', 'fx_Machine_Bicep_Curl', 'fx_One_Arm_Dumbbell_Preacher_Curl', 'preacher_curl', 'fx_Seated_Dumbbell_Palms_Down_Wrist_Curl', 'fx_Seated_Palm_Up_Barbell_Wrist_Curl', 'fx_Seated_Palms_Down_Barbell_Wrist_Curl', 'fx_V_Bar_Pulldown', 'fx_Underhand_Cable_Pulldowns', 'wg_close_grip_lat_pulldown', 'wg_wide_grip_lat_pulldown', 'fx_Full_Range_Of_Motion_Lat_Pulldown', 'fx_Dip_Machine', 'fx_Lateral_Raise___With_Bands', 'fx_Speed_Band_Overhead_Triceps'];
// Out of the chair first.
const BENCH = new Set(['machine_press', 'incline_db', 'wg_pec_deck', 'bench_db', 'wg_machine_row', 'row_cable', 'fx_Seated_One_arm_Cable_Pulley_Rows', 'lat_pull', 'wg_reverse_pec_deck', 'wg_machine_shoulder_press', 'wg_machine_lateral_raise', 'fx_Machine_Triceps_Extension', 'leg_ext', 'legpress', 'wg_seated_leg_curl', 'hip_abduction', 'seated_calf',
  'fx_Machine_Shoulder_Military_Press', 'fx_Reverse_Machine_Flyes', 'fx_Cable_Preacher_Curl', 'fx_Machine_Preacher_Curls', 'fx_Machine_Bicep_Curl', 'fx_One_Arm_Dumbbell_Preacher_Curl', 'preacher_curl', 'fx_V_Bar_Pulldown', 'fx_Underhand_Cable_Pulldowns', 'wg_close_grip_lat_pulldown', 'wg_wide_grip_lat_pulldown', 'fx_Full_Range_Of_Motion_Lat_Pulldown', 'fx_Dip_Machine']);
const LEGS = new Set([...SLOTS.quad, ...SLOTS.ham, ...SLOTS.hip, ...SLOTS.calf]);
const ALL = new Set([...Object.values(SLOTS).flat(), ...MORE].filter((id) => Object.hasOwn(EXERCISES, id)));
// Stretches that are the same sitting as standing.
const REACH = new Set(['fx_Arm_Circles', 'fx_Dynamic_Chest_Stretch', 'fx_Shoulder_Circles', 'fx_Side_Neck_Stretch', 'fx_Triceps_Stretch', 'fx_Upper_Back_Stretch', 'fx_Wrist_Circles', 'wgs_cross_body_shoulder_stretch', 'wgr_1007', 'wgr_1018', 'fx_Standing_Lateral_Stretch', 'fx_Standing_Biceps_Stretch', 'fx_Seated_Front_Deltoid', 'fx_Seated_Biceps', 'fx_Seated_Overhead_Stretch', 'fx_Chair_Upper_Body_Stretch', 'fx_Elbow_Circles', 'fx_Shoulder_Stretch', 'fx_Chin_To_Chest_Stretch', 'fx_Overhead_Triceps', 'fx_Upward_Stretch', 'fx_Shoulder_Raise', 'fx_Tricep_Side_Stretch', 'fx_Behind_Head_Chest_Stretch']);

/** Why this one is left out for someone sitting: 'stand', 'bench', 'legs', or null. Their own are theirs to judge. */
export function seatedWhy(id, s, ex = EXERCISES[id]) {
  if (!s || !ex || String(id).startsWith('custom_')) return null;
  if (isStretch({ id, ...ex })) return REACH.has(id) ? null : 'stand';
  if (!ALL.has(id)) return 'stand';
  return LEGS.has(id) && !s.legs ? 'legs' : BENCH.has(id) && !s.move ? 'bench' : null;
}
export const WHY = { stand: 'it is not one for a chair', bench: 'it needs a move onto a bench or a machine', legs: 'it trains the legs' };
/** How it is done sitting, where its steps say to stand. */
export const sitSay = (id) => (/^(band_curl|band_lat_raise|band_tri|fx_Shoulder_Press___With_Bands|fx_Lateral_Raise___With_Bands|fx_Speed_Band_Overhead_Triceps)$/.test(id) ? UNDER : /^(fx_Standing_Cable_Chest_Press|cable_fly|face_pull|fx_External_Rotation_with_Cable|cable_curl|tri_push|pallof|fx_Cable_Shrugs|fx_Cable_Seated_Lateral_Raise|fx_Seated_Cable_Shoulder_Press)$/.test(id) ? ROLL : id === 'band_press' ? 'Fix the band behind you, or pass it round the back of your chair.' : /^(wg_banded_lat_pulldown|band_pulldown|band_row|wg_banded_row|wg_banded_face_pull|wg_banded_pallof_press)$/.test(id) ? 'Fix the band well and do it from your chair, with the brakes on.' : /^(curl_hammer|arnold_press|front_raise|tri_oh|shrug_db|band_pull_apart|fx_External_Rotation_with_Band|fx_Internal_Rotation_with_Band)$/.test(id) || REACH.has(id) ? TALL : '');

const can = (id, s, have) => !seatedWhy(id, s) && Object.hasOwn(EXERCISES, id) && prefOf(id) !== 'never' && (!have || exerciseAvailable(EXERCISES[id], have, id));
// What stands in for something that cannot be done: the same job first, then a pull.
const BY = { chest: ['press', 'press2'], back: ['row', 'down', 'row2', 'rear'], shoulders: ['over', 'raise', 'rear', 'cuff'], biceps: ['curl', 'curl2'], triceps: ['tri'], traps: ['trap', 'rear'], forearms: ['grip', 'curl2'], core: ['trunk'], quads: ['quad', 'ham'], hamstrings: ['ham', 'quad'], glutes: ['hip', 'ham'], calves: ['calf'] };
export const sitInstead = (id, s = _seat) => { const g = EXERCISES[id]?.groups?.[0]; return [...new Set((BY[g] || []).flatMap((k) => SLOTS[k]))].filter((x) => can(x, s)); };

const DAYS = {
  full: [['row', 'press', 'down', 'over', 'curl', 'trunk'], ['down', 'press2', 'row2', 'raise', 'rear', 'tri'], ['row', 'over', 'rear', 'press', 'cuff', 'curl2']],
  pull: [['row', 'down', 'rear', 'curl', 'trunk'], ['down', 'row2', 'rear', 'cuff', 'curl2']],
  push: [['press', 'over', 'raise', 'tri', 'cuff'], ['over', 'press2', 'tri', 'raise', 'trunk']],
  legs: [['quad', 'ham', 'hip', 'calf', 'trunk', 'rear'], ['ham', 'quad', 'calf', 'hip', 'trunk', 'row']],
};
const WITH = [['quad', 'ham'], ['hip', 'calf'], ['ham', 'quad']];
/**
 * One session, as [{ id, sets, reps, rest, note }]: three sets, eight reps or more.
 * With nothing to lift it is written for a band, and the page says so.
 */
export function seatedSession(kind, n, phase, equip, s = _seat) {
  const own = toItemSet(equip), have = ['dumbbells', 'cable', 'machine', 'resistance_bands'].some((x) => own.has(x)) ? own : new Set([...own, 'resistance_bands']);
  const k = kind === 'lower' ? (s.legs ? 'legs' : n % 2 ? 'push' : 'pull') : kind === 'upper' ? 'full' : kind, list = DAYS[k] || DAYS.full, i = n % list.length, out = [];
  const add = (slot) => { const id = SLOTS[slot].find((x) => !out.some((e) => e.id === x) && can(x, s, have)); if (!id) return; const main = out.length < 3 && EXERCISES[id].type === 'compound'; out.push({ id, sets: main && phase > 2 && (EXERCISES[id].groups[0] === 'back' || LEGS.has(id)) ? '4' : '3', reps: main ? (phase === 1 ? '10–12' : phase === 2 ? '8–12' : '8–10') : '10–15', rest: main ? '90s' : '60s', note: sitSay(id) }); };
  list[i].forEach(add); if (s.legs) (k === 'full' ? WITH[i % 3] : k === 'pull' ? ['ham', 'hip'] : k === 'push' ? ['quad', 'calf'] : []).forEach(add);
  // Dumbbells alone train few muscles from a chair: then the small ones fill it up.
  for (const slot of ['rear', 'over', 'raise', 'curl', 'tri', 'trap', 'curl2', 'grip', 'cuff']) if (out.length < 5) add(slot);
  return out;
}
/** What to say about a kit that leaves something out. */
export const kitSays = (equip) => { const o = toItemSet(equip); return ['cable', 'machine', 'resistance_bands'].some((x) => o.has(x)) ? '' : o.has('dumbbells') ? 'With dumbbells alone there is little to pull with, and pulling is what balances pushing. A resistance band would add it.' : 'Your plan is written for a resistance band: from a chair there is little to do without one.'; };
/** What the days of a plan are called: the whole upper body on two or three, a pull and a push in turn from four on, so nothing is trained two days running. */
export const seatedLabels = (n, s = _seat) => Array.from({ length: n }, (_, i) => (n <= 3 ? `${s?.legs ? 'Full Body' : 'Upper Body'} ${'ABC'[i]}` : `${i % 2 ? 'Push' : 'Pull'} ${'ABC'[i >> 1]}`));
// What pulls and what pushes, to weigh one against the other.
const PULLS = new Set(['row', 'row2', 'down', 'rear', 'cuff', 'curl', 'curl2', 'trap'].flatMap((k) => SLOTS[k])), PUSHES = new Set(['press', 'press2', 'over', 'raise', 'tri'].flatMap((k) => SLOTS[k]));
export const sitPull = (id) => PULLS.has(id), sitPush = (id) => PUSHES.has(id);
/** Whether there is anything here to train with from a chair. */
export const sitKit = (own, s = _seat) => ['dumbbells', 'cable', 'resistance_bands'].some((x) => own.has(x)) || (!!s?.move && own.has('machine'));
export const LEG_GROUPS = ['quads', 'hamstrings', 'glutes', 'calves', 'adductors'];
