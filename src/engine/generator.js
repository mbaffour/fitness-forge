// ═══════════════════════════════════════════
//   FITNESS FORGE — Program Generation Engine
//   Builds a personalized plan from user profile
// ═══════════════════════════════════════════

import { seatNow, seatedSession, seatedLabels } from './seated.js';
import { EXERCISES, CARDIO_STRUCTURES, getExercisesForGroup, rankedForGroup, stapleRank, prefOf, calmly, goalsOf, exerciseAvailable, isTimedMove, toItemSet } from '../data/exercises.js';
import { calorieAdjust } from './bmr.js';
export { goalNotes } from './bmr.js';
import { fitWeek, fitPhases, cleanMinutes } from './session-fit.js';
import { LADDERS, placeOf, repsAt, harder, easier } from './ladders.js';

// ── PROGRESSIVE-OVERLOAD FULL-BODY VARIANTS ──
// Three full-body sessions: each has something for the front of the legs, the
// back of them, a press and a pull, and then two or three small ones. Any two of
// them are a week as well. Traps and forearms have their work from rows,
// deadlifts and what is held. Used by plans of two and three days and by Full body.
export const OVERLOAD_VARIANTS = [
  { key: 'A', label: 'Full Body A', groups: ['quads','chest','back','glutes','biceps','core'] },
  { key: 'B', label: 'Full Body B', groups: ['hamstrings','chest','back','quads','shoulders','triceps','calves'] },
  { key: 'C', label: 'Full Body C', groups: ['quads','shoulders','back','hamstrings','chest','calves','core'] },
];

// Helper: pick exercises by equipment availability + difficulty
function pick(pool, equip, level, count, late = null) {
  const diffMap = { beginner: ['beg'], intermediate: ['beg','int'], advanced: ['beg','int','adv'] };
  const allowed = diffMap[level] || ['beg','int'];
  const owned = toItemSet(equip);
  const filtered = pool.filter(id =>
    EXERCISES[id] &&
    (typeof equip !== 'string' || EXERCISES[id].equip.includes(equip)) &&   // a list of items is judged by what a lift needs, below
    allowed.includes(EXERCISES[id].diff) &&
    exerciseAvailable(EXERCISES[id], owned, id)   // the preset list and what a lift needs had drifted apart
  );
  // Never means never while there is anything else to give; liked ones go first
  // two times in three, so a plan still varies.
  const ok = filtered.filter((id) => prefOf(id) !== 'never');
  const w = (id) => Math.random() + (late?.has(id) ? 2 : 0) + (prefOf(id) === 'more' ? -0.67 : prefOf(id) === 'less' ? 0.67 : 0);
  return (ok.length ? ok : filtered).map((id) => [w(id), id]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, count);
}

// The main lift of a day: one with weight on it, if there is any to be had.
const pickMain = (pool, equip, level, late) => pick(pool.filter((id) => EXERCISES[id]?.requires?.length), equip, level, 1, late)[0] || pick(pool, equip, level, 1, late)[0];

// A day in its week: `n`, which one of its kind it is; `week`, what the days
// before it have, taken last; `keep`, its main lifts, the same in every phase so
// that there is something to get better at, while the small ones change.
const ALONE = () => ({ n: 0, week: new Set(), keep: {} });
// Where there is a bar, whoever wants to get stronger has their main lifts on it.
const onBar = (pool, equip, level, goal) => { const owned = toItemSet(equip), l = level === 'beginner' || !has(goal, 'get_stronger') ? [] : pool.filter((id) => barred(id) && exerciseAvailable(EXERCISES[id], owned, id)); return l.length ? l : pool; };
const kept = (at, slot, choose) => (at.keep[slot] !== undefined ? at.keep[slot] : (at.keep[slot] = choose() || null));
// Three to five reps are for a bar, or for someone's own weight on one. With
// dumbbells, a cable or a machine it is six to eight.
const barred = (id) => EXERCISES[id]?.requires?.includes('barbell');
const lowest = (id, s) => (EXERCISES[id]?.requires?.length && !barred(id) && !/^(pull|chin)up$/.test(id) && Number(/(\d+)\D*$/.exec(s.reps)?.[1]) < 8 ? { ...s, sets: '4', reps: '6–8' } : s);

// Held for time: a rep count makes no sense beside them.
const HOLDS = { plank: '30–45s', side_plank: '20–30s', hollow: '20–30s', wg_superman_hold: '20–30s', wg_wall_sit: '30–45s' };

// ── A PLAN WITH NO EQUIPMENT ────────────────────────────────────────────────
// Fewer reps only means more work when there is weight to add, so these stay in
// a range that is hard to finish, add sets, and move up a ladder (ladders.js)
// as the person does. Where each level starts on it: beginner, then the rest.
const START = { push: [1, 3, 4], close: [0, 1, 2], overhead: [0, 1, 2], squat: [0, 2, 4], hips: [0, 1, 1], ham: [0, 0, 1], hold: [0, 1, 1], side: [0, 0, 0], core: [0, 1, 2] };
const REST = { leg: ['lunge_bw', 'stepup', 'bss'], row: 'wg_doorway_row', towel: 'wg_towel_row', wide: ['wg_knee_push_up', 'fx_Push_Up_Wide', 'fx_Push_Up_Wide'], y: 'wg_prone_y_raise', t: 'wg_prone_t_raise', snow: 'wg_reverse_snow_angel', man: 'wg_superman_hold', calf: 'calfr_bw', kick: 'glute_kickback' };
const NO_KIT_DAYS = {
  full:  [['squat', 'push', 'row', 'hips', 'overhead', 'hold'], ['leg', 'close', 'towel', 'ham', 'y', 'core'], ['squat', 'push', 'row', 'overhead', 'calf', 'side']],
  upper: [['push', 'row', 'overhead', 'towel', 'close', 'y'], ['overhead', 'towel', 'wide', 'row', 'close', 'snow']],
  push:  [['push', 'overhead', 'close', 'wide'], ['overhead', 'push', 'wide', 'close']],
  pull:  [['row', 'towel', 'y', 'snow', 'man'], ['towel', 'row', 't', 'man', 'snow']],
  lower: [['squat', 'hips', 'leg', 'calf', 'hold'], ['leg', 'ham', 'squat', 'calf', 'side']],
};
// Bands and nothing else with weight on it: most of the day is bands, which get
// stronger, and what a band does badly stays with the ladders. First choice, then
// what takes its place for someone who never wants it.
const BAND = { bsquat: ['band_squat', 'fx_Squats___With_Bands'], hinge: ['ff_band_good_morning', 'fx_Band_Good_Morning'], press: ['band_press'], over: ['fx_Shoulder_Press___With_Bands'], brow: ['band_row', 'wg_banded_row'], down: ['wg_banded_lat_pulldown'], face: ['wg_banded_face_pull'], raise: ['band_lat_raise', 'fx_Lateral_Raise___With_Bands'], apart: ['band_pull_apart', 'fx_Back_Flyes___With_Bands'], curl: ['band_curl'], tri: ['band_tri'], bridge: ['wg_banded_glute_bridge', 'wg_banded_hip_thrust'], bcalf: ['fx_Calf_Raises___With_Bands', 'calfr_bw'], turn: ['wg_banded_pallof_press'] };
const BAND_DAYS = {
  full:  [['bsquat', 'press', 'brow', 'hinge', 'raise', 'hold'], ['leg', 'push', 'down', 'bridge', 'curl', 'turn'], ['bsquat', 'over', 'brow', 'hinge', 'tri', 'core']],
  upper: [['press', 'brow', 'over', 'down', 'curl', 'tri'], ['push', 'down', 'raise', 'brow', 'face', 'curl']],
  push:  [['press', 'over', 'push', 'raise', 'tri'], ['push', 'over', 'press', 'tri', 'raise']],
  pull:  [['brow', 'down', 'face', 'curl', 'man'], ['down', 'brow', 'apart', 'curl', 'snow']],
  lower: [['bsquat', 'hinge', 'leg', 'bcalf', 'turn'], ['leg', 'hinge', 'bsquat', 'bridge', 'hold']],
};
// The same for a kettlebell: squat, hinge, press and row with it, and what it is
// awkward for from bands or a bar if they are there, else from the ladders.
const BELL = { kgob: ['kb_goblet'], khinge: ['wg_kettlebell_romanian_deadlift', 'ff_kb_suitcase_deadlift'], swing: ['kb_swing', 'ff_kb_suitcase_deadlift'], floor: ['fx_One_Arm_Kettlebell_Floor_Press'], kover: ['fx_One_Arm_Kettlebell_Military_Press_To_The_Side'], krow: ['kb_row'], pulls: ['pullup', 'wg_banded_lat_pulldown', 'wg_doorway_row'], high: ['fx_Kettlebell_Sumo_High_Pull', 'wg_towel_row'], kcurl: ['wgr_975'], raise: ['band_lat_raise'], ktri: ['band_tri', 'wg_chair_dip'], back: ['wg_banded_face_pull', 'wg_prone_y_raise'], march: ['ff_front_rack_march', 'side_plank'] };
const BELL_DAYS = {
  full:  [['kgob', 'floor', 'krow', 'khinge', 'raise', 'hold'], ['leg', 'kover', 'pulls', 'swing', 'kcurl', 'march'], ['kgob', 'push', 'krow', 'khinge', 'ktri', 'core']],
  upper: [['kover', 'krow', 'floor', 'pulls', 'kcurl', 'ktri'], ['push', 'krow', 'raise', 'pulls', 'back', 'kcurl']],
  push:  [['kover', 'floor', 'push', 'raise', 'ktri'], ['push', 'kover', 'floor', 'ktri', 'raise']],
  pull:  [['krow', 'pulls', 'high', 'kcurl', 'man'], ['pulls', 'krow', 'back', 'kcurl', 'snow']],
  lower: [['kgob', 'khinge', 'leg', 'calf', 'march'], ['swing', 'leg', 'kgob', 'hips', 'hold']],
};
// Not for a first plan: a swing has to be learned, and a pull-up earned.
const LATER = ['kb_swing', 'pullup', 'ff_front_rack_march', 'fx_Kettlebell_Sumo_High_Pull'];
const HEAVY = ['barbell', 'dumbbells', 'kettlebell', 'machine', 'cable'];
/** What this kit makes of a plan: 'none', 'bands', 'kettlebell', or null when there is a choice of weights. */
export const lightKit = (equip) => { const s = toItemSet(equip), h = HEAVY.filter((x) => s.has(x)); return !s.size ? 'none' : h.join() === 'kettlebell' ? h[0] : s.has('resistance_bands') && !h.length ? 'bands' : null; };
function buildNoKit(kind, n, level, goal, phase, equip = null) {
  const kit = lightKit(equip), bell = kit === 'kettlebell', own = toItemSet(equip || []), bar = own.has('pull_up_bar'), list = bell ? BELL : kit === 'bands' ? BAND : {};
  const lv = Math.max(0, ['beginner', 'intermediate', 'advanced'].indexOf(level)), days = (bell ? BELL_DAYS : kit === 'bands' ? BAND_DAYS : NO_KIT_DAYS)[kind], out = [], legs = kind === 'lower' || kind === 'full';
  const idOf = (k) => { if (list[k]) { const l = k === 'down' && bar ? [lv ? 'pullup' : 'fx_Band_Assisted_Pull_Up', ...list[k]] : list[k]; return l.find((x) => prefOf(x) !== 'never' && exerciseAvailable(EXERCISES[x], own, x) && (lv || !LATER.includes(x))) || (bell && k === 'raise' ? idOf('overhead') : null); } const l = LADDERS[k], id = l ? l[START[k][lv]][0] : [].concat(REST[k]).at(Array.isArray(REST[k]) ? lv : 0); return prefOf(id) !== 'never' ? id : harder(id) || easier(id) || id; };
  if (has(goal, 'athletic') && legs && phase >= 3 && lv) out.push(exRow('jump_sq', '3', '5', '90s', 'As high as you can, and rest fully in between'));
  const keys = [...days[n % days.length], ...(has(goal, 'lose_fat') && kind === 'lower' ? ['kick'] : [])]; let main = 0;
  for (const k of keys) {
    const id = idOf(k); if (!id || out.some((e) => e.id === id)) continue; const first = main++ < 2;
    out.push(exRow(id, first ? ['3', '4', '4', '5'][phase - 1] : has(goal, 'build_muscle') && phase > 1 ? '4' : '3', EXERCISES[id].requires?.length ? bell ? (id === 'kb_swing' ? '12–20' : first && (phase > 2 || has(goal, 'get_stronger')) ? '6–10' : first ? '8–12' : '10–15') : (first && (phase > 2 || has(goal, 'get_stronger')) ? '8–12' : first ? '10–15' : '12–15') : repsAt(id), first ? '90s' : '60s', ''));
  }
  return finish(out, goal);
}

// A session that came out thin is filled from a list of its own kind.
const FILL_PUSH = ['ohp_db', 'db_fly', 'front_raise', 'tri_oh'];
const FILL_PULL = ['row_db', 'row_chest', 'rear_delt_fly', 'shrug_db', 'curl_hammer', 'curl_db'];
function topUp(list, ids, equip, level, min = 4) {
  const out = list.filter(Boolean), owned = toItemSet(equip);
  const pool = ids.filter((id) => exerciseAvailable(EXERCISES[id], owned, id));
  for (const id of pool) if (out.length < min && !out.some((e) => e.id === id)) out.push(exRow(id, '3', '10–12', '60s', ''));
  return out;
}

// Hints of plans made before v3.111, in the words used now.
const OLD_NOTES = {
  'Explosive, full rest between sets': 'As high as you can, and rest fully in between',
  'Explosive, step down carefully': 'Jump up, step down',
  'External rotation at top — shoulder health': 'Pull towards your face, elbows high',
  'Feel the hamstring stretch': 'Push your hips back until the backs of your legs pull',
  'Hold at top': 'Hold for a second at the top',
  'Light, strict form': 'Light, and no swinging',
  'Neutral spine': 'Keep your lower back still',
  'Squeeze contraction': 'Bring your hands together slowly',
  'Squeeze shoulder blades': 'Pull your shoulder blades together',
  'Strict form': 'No help from your legs',
  'Vary grip': 'Pull your elbows back, not your hands',
  'Full ROM': 'All the way down, all the way up',
  '30-degree angle': 'A bench at a low slope',
  'Progressive overload — beat last session': 'A little more than last time',
};
export const plainNote = (n) => (Object.hasOwn(OLD_NOTES, n) ? OLD_NOTES[n] : n || '');

function exRow(id, sets, reps, rest, note='') {
  const ex = EXERCISES[id];
  if (!ex) return null;
  if (isTimedMove(id) && !/s$/.test(reps)) reps = HOLDS[id] || (/carr(y|ies)/i.test(ex.name) ? '30–40s' : '20–30s');
  // Three to six push-ups are not heavy, only few.
  else if (!ex.requires?.length && placeOf(id) && Number(/(\d+)\D*$/.exec(reps)?.[1]) <= 8) reps = repsAt(id);
  return { id, name: ex.name, muscle: ex.muscle, sets, reps, rest, note };
}

// ── GOALS ──
// `goal` is one id or a list. Each goal changes something different, so several
// add up instead of one winning:
//   get_stronger  heavier, lower-rep main lifts from the start
//   build_muscle  extra arm and isolation work
//   lose_fat      more leg work, shorter rests between small exercises
//   athletic      single-leg work, and jumps from phase 3
//   general       the balanced base every plan starts from
const has = (goal, id) => [].concat(goal).includes(id);
const SINGLE_LEG = ['lunge_db', 'lunge_bw', 'stepup', 'bss'];

// The scheme for a main lift. Only a loaded one: five squats with no weight
// trains nothing.
function mainScheme(id, s, goal, phase) {
  if (!has(goal, 'get_stronger') || phase > 2 || !EXERCISES[id]?.requires?.length) return s;
  return { ...s, sets: '4', reps: phase === 1 ? '6–8' : '5–6', rest: '2.5 min' };
}
const finish = (list, goal) => list.filter(Boolean).map((e) => (has(goal, 'lose_fat') && e.rest === '60s' ? { ...e, rest: '45s' } : e));

// ── WORKOUT BUILDERS ──

function buildLower(equip, level, goal, phase, at = ALONE()) {
  const isFat = has(goal, 'lose_fat'), sporty = has(goal, 'athletic');

  // Phase determines set/rep scheme
  const schemes = [
    { sets: '3–4', reps: '10–12', rest: '90s' },  // foundation
    { sets: '4',   reps: '8–10',  rest: '2 min' }, // hypertrophy
    { sets: '5',   reps: '4–6',   rest: '3 min' }, // strength
    { sets: '5',   reps: '3–5',   rest: '3–4 min'},// peak
  ];
  const s = schemes[phase - 1] || schemes[0];

  const squatPool = ['squat_bb','squat_front','squat_bw','hack_squat', ...(level === 'beginner' ? ['legpress', 'squat_db'] : toItemSet(equip).has('barbell') ? [] : ['squat_db']), ...(at.n % 2 ? ['bss'] : [])];
  const hingPool  = ['rdl_bb','rdl_db','deadlift','trap_dl'];
  const accPool   = sporty ? SINGLE_LEG : ['legpress','lunge_db','lunge_bw','lunge_bb','stepup','leg_ext'];
  const hipPool   = ['hipthrust_bb','wg_dumbbell_hip_thrust','hipthrust_bw','hip_abduction','glute_kickback'];
  const calfPool  = ['calfr_bb','seated_calf','fx_Standing_Dumbbell_Calf_Raise','calfr_bw'];
  const corePool  = ['plank','deadbug','pallof','hollow','legraise'];

  const exercises = [];

  if (phase === 4 && level === 'advanced' && equip === 'full_gym') {
    exercises.push(exRow('boxjump', '3', '5', '90s', 'Jump up, step down'));
  } else if (sporty && phase >= 3 && level !== 'beginner') {
    exercises.push(exRow(equip === 'full_gym' ? 'boxjump' : 'jump_sq', '3', '5', '90s', 'As high as you can, and rest fully in between'));
  }

  const sq = kept(at, 'squat', () => pickMain(onBar(squatPool, equip, level, goal), equip, level, at.week));
  const hn = kept(at, 'hinge', () => pick(onBar(hingPool, equip, level, goal), equip, level, 1, at.week)[0]);
  const m1 = lowest(sq, mainScheme(sq, s, goal, phase)), m2 = lowest(hn, mainScheme(hn, s, goal, phase));
  const mains = [sq && exRow(sq, m1.sets, m1.reps, m1.rest, phase >= 3 ? 'Build toward 1× bodyweight' : 'Focus on depth and control'),
    hn && exRow(hn, m2.sets, m2.reps, m2.rest, 'Push your hips back until the backs of your legs pull')];
  // The second leg day of a week starts with the other one.
  exercises.push(...(at.n % 2 && hn ? mains.reverse() : mains));

  const acc = pick(accPool.filter((id) => id !== sq), equip, level, isFat ? 2 : 1, at.week);
  acc.forEach(id => exercises.push(exRow(id, '3', '10–12', '60s', 'Control throughout')));

  // Hamstrings one day and glutes the next, and calves on both.
  const back = (at.n % 2 ? null : pick(['legcurl'], equip, level, 1)[0]) || pickMain(hipPool, equip, level, at.week);
  for (const id of [back, pickMain(calfPool, equip, level, at.week)]) if (id) exercises.push(exRow(id, '3', '12–15', '60s', ''));

  const core = pick(corePool, equip, level, 1, at.week)[0];
  if (core) exercises.push(exRow(core, '3', core === 'plank' ? '30–45s' : '10–12', '45s', 'Keep your lower back still'));

  return finish(exercises, goal);
}

function buildUpperPush(equip, level, goal, phase, at = ALONE()) {
  const schemes = [
    { sets: '3–4', reps: '10–12', rest: '90s' },
    { sets: '4',   reps: '8–10',  rest: '90s' },
    { sets: '5',   reps: '5–6',   rest: '2.5 min' },
    { sets: '5',   reps: '3–5',   rest: '3 min' },
  ];
  const s = schemes[phase - 1] || schemes[0];

  const chestPool = ['bench_bb','bench_db','incline_bb','incline_db','pushup','pushup_inc','machine_press', ...(toItemSet(equip).has('bench') ? [] : ['fx_Dumbbell_Floor_Press'])];
  const pressPool = ['ohp_bb','ohp_db','pushpress','arnold_press'];
  const fliesPool = ['cable_fly','db_fly'];
  const delt      = ['lat_raise','front_raise','rear_delt_fly','upright_row'];
  const triPool   = ['tri_push','tri_oh','skull','cgbench','dips'];

  const exercises = [];

  // Main chest
  const ch = kept(at, 'chest', () => pickMain(onBar(chestPool, equip, level, goal), equip, level, at.week));
  const m1 = lowest(ch, mainScheme(ch, s, goal, phase));
  if (ch) exercises.push(exRow(ch, m1.sets, m1.reps, m1.rest, phase >= 3 ? 'Build toward 0.85× bodyweight' : 'Control the descent'));

  // A second press at the other angle
  if (equip === 'full_gym' && level !== 'beginner') {
    const flat = /^incline/.test(ch), inc = pick(flat ? ['bench_db', 'machine_press', 'bench_bb'] : ['incline_bb', 'incline_db'], equip, level, 1, at.week)[0];
    if (inc) exercises.push(exRow(inc, '3', '8–10', '90s', flat ? 'Control the descent' : 'A bench at a low slope'));
  }

  // Shoulder press
  const pr = kept(at, 'press', () => pick(onBar(pressPool, equip, level, goal), equip, level, 1, at.week)[0]);
  if (pr) exercises.push(exRow(pr, '3', lowest(pr, s).reps, '90s', 'No help from your legs'));

  // Fly / isolation
  if (level !== 'beginner') {
    const fl = pick(fliesPool, equip, level, 1, at.week)[0];
    if (fl) exercises.push(exRow(fl, '3', '12–15', '60s', 'Bring your hands together slowly'));
  }

  // Delts
  if (exerciseAvailable(EXERCISES.lat_raise, toItemSet(equip))) exercises.push(exRow('lat_raise', '3', '12–15', '60s', 'Light, and no swinging'));

  // Tricep
  const tri = pick(triPool, equip, level, has(goal, 'build_muscle') ? 2 : 1, at.week);
  tri.forEach(id => exercises.push(exRow(id, '3', '10–12', '60s', '')));

  return finish(topUp(exercises, FILL_PUSH, equip, level), goal);
}

function buildUpperPull(equip, level, goal, phase, at = ALONE()) {
  const schemes = [
    { sets: '3–4', reps: '8–10', rest: '2 min' },
    { sets: '4',   reps: '6–8',  rest: '2 min' },
    { sets: '5',   reps: '5',    rest: '3 min'  },
    { sets: '5',   reps: '3–5',  rest: '3 min'  },
  ];
  const s = schemes[phase - 1] || schemes[0];

  const pullPool  = ['pullup','chinup','lat_pull'];
  const rowPool   = ['row_bb','row_db','row_cable','row_chest','row_tbar','pendlay_row'];
  const curlPool  = ['curl_bb','curl_db','curl_hammer','curl_incline','preacher_curl','cable_curl','concentration_curl','reverse_curl'];
  const shruPool  = ['shrug_bb','shrug_db'];

  const exercises = [];

  const pull = kept(at, 'pull', () => pick(pullPool, equip, level, 1, at.week)[0]);
  const row1 = kept(at, 'row', () => pick(rowPool, equip, level, 1, at.week)[0]);
  const m1 = lowest(pull, mainScheme(pull, s, goal, phase)), m2 = lowest(row1, mainScheme(row1, s, goal, phase));
  if (pull) exercises.push(exRow(pull, m1.sets, m1.reps, m1.rest, level === 'beginner' ? 'Use lat pulldown if needed' : 'All the way down, all the way up'));

  if (row1) exercises.push(exRow(row1, m2.sets, m2.reps, m2 === s ? '90s' : m2.rest, 'Pull your shoulder blades together'));

  if (level !== 'beginner') {
    const row2 = pick(rowPool.filter(r => r !== row1), equip, level, 1, at.week)[0];
    if (row2) exercises.push(exRow(row2, '3', '10–12', '90s', 'Pull your elbows back, not your hands'));
  }
  // Nothing to pull down from: across the chest is the nearest, and never heavy.
  if (!pull) { const o = pick(['pullover'], equip, level, 1)[0]; if (o) exercises.push(exRow(o, '3', '10–12', '60s', '')); }

  if (equip === 'full_gym') {
    exercises.push(exRow('face_pull', '3', '15–20', '60s', 'Pull towards your face, elbows high'));
  } else { const r = pick(['rear_delt_fly'], equip, level, 1)[0]; if (r) exercises.push(exRow(r, '3', '12–15', '60s', '')); }

  if (has(goal, 'build_muscle') || phase >= 2) {
    const sh = pick(shruPool, equip, level, 1, at.week)[0];
    if (sh) exercises.push(exRow(sh, '3', '12–15', '60s', 'Hold for a second at the top'));
  }

  const curl = pick(curlPool, equip, level, has(goal, 'build_muscle') ? 2 : 1, at.week);
  curl.forEach(id => exercises.push(exRow(id, '3', '10–12', '60s', 'No swinging')));

  return finish(topUp(exercises, FILL_PULL, equip, level), goal);
}

// Both halves of an upper day, in turn, and the arms still on it. Two cut-off
// lists used to leave it with four presses and no curl.
const ARMS = { curl: /^(curl_|preacher_curl|cable_curl|concentration_curl|reverse_curl)/, tri: /^(tri_|skull$|cgbench$|dips$)/ };
function buildUpper(equip, level, goal, phase, at = ALONE()) {
  const push = buildUpperPush(equip, level, goal, phase, at).filter(Boolean), pull = buildUpperPull(equip, level, goal, phase, at).filter(Boolean);
  const arm = (l, re) => l.filter((e) => re.test(e.id)).slice(0, 1), rest = (l, re) => l.filter((e) => !re.test(e.id) && !/^shrug/.test(e.id));
  const tri = arm(push, ARMS.tri), curl = arm(pull, ARMS.curl), P = rest(push, ARMS.tri), Q = rest(pull, ARMS.curl), small = (e) => EXERCISES[e.id].type !== 'compound';
  // Two presses and two pulls, then one small thing for each side, another one the next time.
  const side = (l) => { const big = l.filter((e) => !small(e)), press = big.find((e) => e.id === at.keep.press), b = [big[0], press || big[1]].filter((e, i, a) => e && a.indexOf(e) === i), more = l.filter((e) => small(e) && !b.includes(e)); return [b, more[at.n % 2] || more[0] || l.find((e) => !b.includes(e))]; };
  const [p, ps] = side(P), [q, qs] = side(Q);
  return [p[0], q[0], p[1], q[1], ps, qs, ...curl, ...tri].filter(Boolean);
}

function buildFullBody(equip, level, goal, phase) {
  const lower = buildLower(equip, level, goal, phase).slice(0, 3);
  const push  = buildUpperPush(equip, level, goal, phase).slice(0, 2);
  const pull  = buildUpperPull(equip, level, goal, phase).slice(0, 2);
  const core  = [exRow('plank', '3', '30–45s', '45s', '')].filter(Boolean);
  return [...lower, ...push, ...pull, ...core];
}

// Pick one exercise for a muscle group, preferring compounds and avoiding
// exercises already used this session. Falls back to reuse, then null.
// Pick one recognizable exercise for this muscle. The ranking (primary-group
// first, curated staples above the bulk libraries, no cardio/SMR) lives in
// exercises.js so Overload, Freestyle and Body Map all agree; the choice stays
// random *within* the best tier so sessions still vary between shuffles.
function pickForGroup(group, equip, level, used, turn = 0, seed = Math.random()) {
  const bench = toItemSet(equip).has('bench'), all = rankedForGroup(getExercisesForGroup(group, equip, level), group).filter((e) => !bench || e.id !== 'fx_Dumbbell_Floor_Press');
  let pool = all.filter(e => !used.has(e.id));
  if (!pool.length) pool = all;
  if (!pool.length) return null;

  const best = stapleRank(pool[0], group);
  const top  = pool.filter(e => stapleRank(e, group) === best);
  const comp = top.filter(e => e.type === 'compound');
  let src = comp.length ? comp : top;
  if (best < 0) {
    // Of the staples, the first three that can be done; bands only where there
    // is little else. A leg curl is as good a hamstring day as a hinge.
    const free = top.filter((e) => !(e.requires || []).includes('resistance_bands')), some = free.length > 1 ? free : top, held = ['quads', 'hamstrings', 'glutes', 'chest'].includes(group) ? some.filter((e) => e.requires?.length) : [], list = held.length ? held : some, c = list.filter((e) => e.type === 'compound');
    src = (c.length && group !== 'hamstrings' && !SMALL.has(group) ? c : list).slice(0, 3);
  }
  const liked = src.filter((e) => prefOf(e.id) === 'more');
  if (liked.length && Math.random() < 0.67) return liked[Math.floor(Math.random() * liked.length)];
  // Days of one plan take different ones; two plans need not start alike.
  return src[(turn + Math.floor(seed * src.length)) % src.length];
}

const SMALL = new Set(['biceps', 'triceps', 'calves', 'core']);
// Guaranteed full-coverage full-body session for the given A/B/C variant.
// Compounds use the phase rep scheme; isolations use a hypertrophy scheme.
export function buildFullBodyOverload(equip, level, goal, phase, variant, seed = Math.random()) {
  if (seatNow()) return seatedSession('full', ((variant % 3) + 3) % 3, phase, equip).map((e) => exRow(e.id, e.sets, e.reps, e.rest, e.note));
  if (lightKit(equip)) return buildNoKit('full', ((variant % 3) + 3) % 3, level, goal, phase, equip);
  const schemes = [
    { sets: '3', reps: '10–12', rest: '90s' },
    { sets: '4', reps: '8–10',  rest: '90s' },
    { sets: '4', reps: '6–8',   rest: '2 min' },
    { sets: '5', reps: '5–6',   rest: '2.5 min' },
  ];
  const s = schemes[phase - 1] || schemes[0];
  const v = OVERLOAD_VARIANTS[((variant % 3) + 3) % 3];

  const used = new Set();
  const exercises = [];
  const legs = v.groups.includes('quads'), sporty = has(goal, 'athletic');
  if (sporty && legs && phase >= 3 && level !== 'beginner') { used.add('jump_sq'); exercises.push(exRow('jump_sq', '3', '5', '90s', 'As high as you can, and rest fully in between')); }
  let main = 0;
  v.groups.forEach(group => {
    const single = sporty && group === 'quads' && getExercisesForGroup(group, equip, level).filter((e) => SINGLE_LEG.includes(e.id) && !used.has(e.id));
    const ex = single?.length ? single[Math.floor(Math.random() * single.length)] : pickForGroup(group, equip, level, used, (variant % 3) + (SMALL.has(group) ? phase : 0), seed);
    if (!ex) return;
    used.add(ex.id);
    const isIso = ex.type === 'isolation';
    // The first two loaded compounds of the day are its main lifts.
    let m = !isIso && main < 2 && !SINGLE_LEG.includes(ex.id) ? mainScheme(ex.id, s, goal, phase) : s;
    if (m !== s) main++;
    if (!isIso) m = lowest(ex.id, m);
    exercises.push(exRow(
      ex.id,
      isIso ? (has(goal, 'build_muscle') && phase < 3 ? '4' : '3') : m.sets,
      isIso ? '12–15' : m.reps,
      isIso ? '60s' : m.rest,
      isIso ? 'Full range, squeeze the contraction' : 'A little more than last time'
    ));
  });
  return finish(exercises, goal);
}

function buildCardioSession(type, level) {
  const c = CARDIO_STRUCTURES[type];
  if (!c) return null;
  const dur = { beginner: c.begDuration, intermediate: c.intDuration, advanced: c.advDuration }[level] || c.intDuration;
  return { type: c.name, desc: c.desc, duration: dur, zone: c.zone, hrRange: c.hrRange };
}

// ── SPLIT BUILDERS ──

function build2DaySplit() {
  return [
    { day: 'Monday',    type: 'strength', label: 'Full Body A' },
    { day: 'Tuesday',   type: 'cardio',   label: 'Cardio or Rest' },
    { day: 'Wednesday', type: 'rest',     label: 'Rest' },
    { day: 'Thursday',  type: 'strength', label: 'Full Body B' },
    { day: 'Friday',    type: 'rest',     label: 'Rest' },
    { day: 'Saturday',  type: 'cardio',   label: 'Cardio or Rest' },
    { day: 'Sunday',    type: 'rest',     label: 'Rest' },
  ];
}
function build3DaySplit(equip, level, goal, totalWeeks) {
  const days = [];
  const daysOfWeek = [
    { day: 'Monday',    type: 'strength', label: 'Full Body A' },
    { day: 'Wednesday', type: 'strength', label: 'Full Body B' },
    { day: 'Friday',    type: 'strength', label: 'Full Body C' },
  ];
  const rest = [
    { day: 'Tuesday',  type: 'cardio',   label: 'Cardio or Rest' },
    { day: 'Thursday', type: 'cardio',   label: 'Cardio or Rest' },
    { day: 'Saturday', type: 'rest',     label: 'Active Recovery' },
    { day: 'Sunday',   type: 'rest',     label: 'Rest' },
  ];
  return [...daysOfWeek, ...rest].sort((a,b) =>
    ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].indexOf(a.day) -
    ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].indexOf(b.day)
  );
}

function build4DaySplit() {
  return [
    { day: 'Monday',    type: 'strength', label: 'Upper Body A' },
    { day: 'Tuesday',   type: 'strength', label: 'Lower Body A' },
    { day: 'Wednesday', type: 'cardio',   label: 'Zone 2 + Core' },
    { day: 'Thursday',  type: 'strength', label: 'Upper Body B' },
    { day: 'Friday',    type: 'strength', label: 'Lower Body B' },
    { day: 'Saturday',  type: 'cardio',   label: 'Long Run / Sport' },
    { day: 'Sunday',    type: 'rest',     label: 'Active Recovery' },
  ];
}

// Five lifting days, as the question says. It used to be three and two of cardio.
function build5DaySplit() {
  return [
    { day: 'Monday',    type: 'strength', label: 'Push' },
    { day: 'Tuesday',   type: 'strength', label: 'Pull' },
    { day: 'Wednesday', type: 'strength', label: 'Legs' },
    { day: 'Thursday',  type: 'cardio',   label: 'Zone 2 + Core' },
    { day: 'Friday',    type: 'strength', label: 'Upper Body' },
    { day: 'Saturday',  type: 'strength', label: 'Lower Body' },
    { day: 'Sunday',    type: 'rest',     label: 'Active Recovery' },
  ];
}

function build6DaySplit() {
  return [
    { day: 'Monday',    type: 'strength', label: 'Push A' },
    { day: 'Tuesday',   type: 'strength', label: 'Pull A' },
    { day: 'Wednesday', type: 'strength', label: 'Legs A' },
    { day: 'Thursday',  type: 'strength', label: 'Push B' },
    { day: 'Friday',    type: 'strength', label: 'Pull B' },
    { day: 'Saturday',  type: 'strength', label: 'Legs B' },
    { day: 'Sunday',    type: 'rest',     label: 'Full Rest' },
  ];
}

// ── PHASE WORKOUT TABLES ──

// ── NEW TO IT, AND SIXTY OR MORE ────────────────────────────────────────────
// The same plan, without what asks for balance under a weight, a hang on one
// arm or a barbell, and no fewer than eight reps. What takes the place of what,
// and the age, are judgements; someone past beginner chose more, and gets it.
export const isGentle = (level, age) => !seatNow() && level === 'beginner' && Number(age) >= 60;
export const STEADY = {
  lunge_db: ['stepup', 'squat_db', 'legpress'], lunge_bw: ['stepup', 'squat_bw'], side_plank: ['wg_bird_dog', 'deadbug'], wg_plank_shoulder_tap: ['ff_wall_slide', 'wg_bird_dog'],
  wg_lying_hamstring_walkout: ['hipthrust_bw', 'wg_bird_dog'], wg_superman_hold: ['wg_bird_dog', 'deadbug'], wg_chair_dip: ['wg_wall_push_up', 'fx_Incline_Push_Up'], wg_knee_push_up: ['fx_Incline_Push_Up', 'wg_wall_push_up'],
  calfr_bw: ['fx_Standing_Dumbbell_Calf_Raise', 'seated_calf', 'calfr_bw'], calfr_bb: ['seated_calf', 'fx_Standing_Dumbbell_Calf_Raise'], curl_bb: ['curl_db', 'cable_curl', 'curl_hammer'], reverse_curl: ['curl_hammer', 'cable_curl', 'curl_db'], preacher_curl: ['cable_curl', 'curl_db', 'curl_hammer'], shrug_bb: ['shrug_db'],
  squat_bb: ['legpress', 'squat_db'], deadlift: ['rdl_db'], rdl_bb: ['rdl_db'], bench_bb: ['machine_press', 'bench_db'], ohp_bb: ['ohp_db'], row_bb: ['row_db', 'row_cable'],
};
const STEADY_SAY = { stepup: 'Hold a rail if you want to', calfr_bw: 'Hold on to something steady. Both feet if one is too much' };
// A plan from before that, or from before the age was known, asks for some of it.
export const askedTooMuch = (program) => Object.values(program?.phaseWorkouts || {}).some((w) => Object.values(w || {}).some((d) => (d?.exercises || []).some((e) => e && e.id !== 'calfr_bw' && Object.hasOwn(STEADY, e.id))));
export function gentled(list, equip) {
  const have = toItemSet(equip), used = new Set((list || []).filter((e) => e && !STEADY[e.id]).map((e) => e.id));
  return (list || []).map((e) => {
    if (!e) return e; const to = STEADY[e.id]?.find((id) => !used.has(id) && EXERCISES[id] && exerciseAvailable(EXERCISES[id], have, id) && prefOf(id) !== 'never'), id = to || (STEADY[e.id] && e.id !== 'calfr_bw' ? null : e.id);
    if (!id) return null; used.add(id);
    const sets = String(Math.min(4, parseInt(e.sets, 10) || 3)), low = Number(/\d+/.exec(e.reps)?.[0]), few = !isTimedMove(id) && (isTimedMove(e.id) || (EXERCISES[id].requires?.length && low < 8)), note = STEADY_SAY[id] || (id === e.id ? e.note : '');
    return { ...(id === e.id ? e : { ...e, ...exRow(id, sets, e.reps, e.rest) }), sets, ...(few || (id !== e.id && low < 8) ? { reps: placeOf(id) ? repsAt(id) : '8–10' } : {}), note };
  }).filter(Boolean);
}
// Training sitting down: the same days by other names, and back again.
export const relabel = (split) => { const s = (split || []).filter((d) => d.type === 'strength'), base = ({ 2: build2DaySplit, 3: build3DaySplit, 5: build5DaySplit, 6: build6DaySplit }[s.length] || build4DaySplit)().filter((d) => d.type === 'strength').map((d) => d.label), names = seatNow() ? seatedLabels(s.length) : base; let i = 0; return (split || []).map((d) => (d.type === 'strength' ? { ...d, label: names[i++] || d.label } : d)); };
export const buildPhaseWorkouts = (equip, level, goal, splitDays, minutes = null, age = 0) => fitPhases(_phases(equip, level, goal, splitDays, isGentle(level, age)), minutes);
function _phases(equip, level, goal, splitDays, soft = false) {
  const phases = {}, keeps = {}, seed = Math.random(), bare = !!lightKit(equip);
  for (let p = 1; p <= 4; p++) {
    const sessions = {};

    // Determine which sessions to build based on split structure
    const strengthDays = splitDays.filter(d => d.type === 'strength');

    const nth = {}, week = new Set();
    strengthDays.forEach((d, i) => {
      const label = d.label.toLowerCase();
      const kind = /push/.test(label) ? 'push' : /pull/.test(label) ? 'pull' : /lower|leg/.test(label) ? 'lower' : /upper/.test(label) ? 'upper' : 'full', n = nth[kind] = (nth[kind] ?? -1) + 1, at = { n, week, keep: (keeps[d.day] ||= {}) };
      let exercises;
      if (seatNow()) {
        exercises = seatedSession(kind, n, p, equip).map((e) => exRow(e.id, e.sets, e.reps, e.rest, e.note));
      } else if (bare) {
        exercises = buildNoKit(kind, n, level, goal, p, equip);
      } else if (label.includes('full body')) {
        // Guaranteed full-muscle coverage across the three weekly sessions.
        exercises = buildFullBodyOverload(equip, level, goal, p, i, seed);
      } else if (/lower|leg/.test(label)) {
        exercises = buildLower(equip, level, goal, p, at);
      } else if (label.includes('upper push') || label.includes('push')) {
        exercises = buildUpperPush(equip, level, goal, p, at);
      } else if (label.includes('upper pull') || label.includes('pull')) {
        exercises = buildUpperPull(equip, level, goal, p, at);
      } else if (label.includes('upper')) {
        exercises = buildUpper(equip, level, goal, p, at);
      } else {
        exercises = buildFullBody(equip, level, goal, p);
      }
      if (soft && !seatNow()) exercises = gentled(exercises, equip);
      for (const e of exercises) if (e) week.add(e.id);
      sessions[d.day] = { label: d.label, exercises };
    });

    phases[`phase${p}`] = sessions;
  }
  return phases;
}

// ── MAIN GENERATOR ──

// One session of a kind (Full body, Upper body, Push, Legs…), for a plan someone builds.
export const buildDays = (labels, items, level, goals, minutes = null, age = 0) => calmly(() => {
  const have = toItemSet(items), equip = ['barbell', 'machine', 'cable', 'dumbbells', 'bench'].every((x) => have.has(x)) ? 'full_gym' : [...have];
  const kinds = labels.map((label, i) => ({ day: String(i), type: 'strength', label }));
  const days = Object.values(buildPhaseWorkouts(equip, level, goals, kinds).phase1).map((d, n) => {
    // The lists above are for the usual places; one kettlebell or a cable needs more looking.
    const out = d.exercises.filter(Boolean), used = new Set(out.map((e) => e.id)), kind = /push|pull|lower|leg|upper/i.exec(d.label)?.[0].toLowerCase() || 'full';
    const groups = { push: ['chest', 'shoulders', 'triceps', 'chest', 'shoulders'], pull: ['back', 'biceps', 'back', 'traps', 'biceps'], upper: ['chest', 'back', 'shoulders', 'biceps', 'triceps'], full: ['quads', 'back', 'chest', 'hamstrings', 'core'] }[kind] || ['quads', 'hamstrings', 'glutes', 'calves', 'core'];
    if (have.size && out.length < 4 && !seatNow()) for (const [lv, need] of [[level, 5], ['intermediate', 4]]) for (const g of groups) { const e = out.length < need && pickForGroup(g, equip, lv, used, n); if (!e || used.has(e.id)) continue; used.add(e.id); out.push(exRow(e.id, '3', isTimedMove(e.id) ? '30s' : e.type === 'compound' ? '8–12' : '10–15', '60s', '')); }
    return out;
  });
  const out = isGentle(level, age) && !seatNow() ? days.map((d) => gentled(d, equip)) : days;
  return cleanMinutes(minutes) ? fitWeek(out, minutes) : out;
});
export const generateProgram = (profile) => calmly(() => _program(profile));
function _program(profile) {
  const { name, level, equipment, daysPerWeek, cardioLevel, weeks = 16 } = profile;

  const goal = goalsOf(profile);

  // Pick split structure
  const splitBuilders = { 2: build2DaySplit, 3: build3DaySplit, 4: build4DaySplit, 5: build5DaySplit, 6: build6DaySplit };
  // Someone who asked for no cardio was still told "Cardio or rest" twice a week.
  const split = (splitBuilders[daysPerWeek] || build4DaySplit)().map((d) => (cardioLevel === 'none' && d.type === 'cardio' ? { ...d, type: 'rest', label: 'Rest' } : d));

  const splitDays = seatNow() ? relabel(split) : split;
  // Build workouts for each phase
  const phaseWorkouts = buildPhaseWorkouts(equipment, level, goal, splitDays, profile.minutes, profile.age);

  // Cardio prescriptions
  const cardioPrescriptions = buildCardioPrescriptions(level, cardioLevel);

  // Strength benchmarks (generic, bodyweight-relative)
  const benchmarks = buildBenchmarks(equipment);

  // Targets
  const targets = buildTargets(goal);

  return {
    profile: { name, goal: goal[0], goals: goal, level, equipment, daysPerWeek, cardioLevel, weeks },
    splitDays,
    phaseWorkouts,
    cardioPrescriptions,
    benchmarks,
    targets,
    totalWeeks: weeks,
    createdAt: Date.now(),
  };
}

function buildCardioPrescriptions(level, cardioLevel) {
  if (cardioLevel === 'none') return [];

  const prescriptions = [];

  if (cardioLevel === 'light' || cardioLevel === 'moderate' || cardioLevel === 'heavy') {
    prescriptions.push({
      label: 'Easy Aerobic Session',
      frequency: cardioLevel === 'light' ? '1–2×/week' : '2–3×/week',
      ...buildCardioSession('zone2', level),
    });
  }

  if (cardioLevel === 'moderate' || cardioLevel === 'heavy') {
    prescriptions.push({
      label: 'Tempo / Intervals',
      frequency: '1–2×/week',
      ...buildCardioSession(level === 'beginner' ? 'tempo' : 'intervals', level),
    });
  }

  if (cardioLevel === 'heavy') {
    prescriptions.push({
      label: 'Long Steady-State',
      frequency: '1×/week',
      ...buildCardioSession('steadystate', level),
    });
  }

  return prescriptions;
}

function buildBenchmarks(equipment) {
  if (['bodyweight', 'bands', 'kettlebell'].includes(equipment)) {
    return [
      { lift: 'Push-Ups',      w1: '3×10', w4: '4×15', w8: '4×20', w12: '3×30', goal: 'Max reps clean form' },
      { lift: 'Pull-Ups',      w1: '3×3',  w4: '3×6',  w8: '3×10', w12: '3×15', goal: 'Unassisted × 15' },
      { lift: 'Bodyweight Squat', w1: '3×15', w4: '3×20', w8: '3×30', w12: '2×50', goal: 'Single-leg squat' },
      { lift: 'Plank',         w1: '30s',  w4: '60s',  w8: '90s',  w12: '2 min', goal: '2 min solid' },
    ];
  }

  return [
    { lift: 'Back Squat',   w1: 'BW×0.5', w4: 'BW×0.6', w8: 'BW×0.8', w12: 'BW×0.9',  goal: '1× bodyweight' },
    { lift: 'Deadlift',     w1: 'BW×0.6', w4: 'BW×0.8', w8: 'BW×1.0', w12: 'BW×1.1',  goal: '1.25× bodyweight' },
    { lift: 'Bench Press',  w1: 'BW×0.4', w4: 'BW×0.5', w8: 'BW×0.6', w12: 'BW×0.7',  goal: '0.85× bodyweight' },
    { lift: 'Pull-Ups',     w1: 'BW×5',   w4: 'BW×8',   w8: '+10 lbs×5', w12: '+25 lbs×5', goal: '+35 lbs × 5' },
    { lift: 'OHP',          w1: 'BW×0.3', w4: 'BW×0.35',w8: 'BW×0.4', w12: 'BW×0.5',  goal: '0.55× bodyweight' },
  ];
}

// What to aim for. Each line has a topic, so two goals that both have something
// to say about protein or sleep say it once.
export function buildTargets(goals) {
  const g = goalsOf({ goals: [].concat(goals) });
  const map = {
    lose_fat: [
      ['kcal', g.length > 1 && calorieAdjust(g) === -250 ? 'Stay about 250 kcal under maintenance, so training does not suffer' : 'Stay in 300–500 kcal daily deficit'],
      ['protein', 'Maintain protein at 0.8–1g per lb bodyweight'],
      ['keep', 'Preserve muscle while in a calorie deficit'],
      ['order', 'Prioritize strength sessions over cardio'],
    ],
    build_muscle: [
      ['overload', 'Add weight or reps each week to compounds'],
      ['protein', 'Hit 0.7–1g protein per lb bodyweight daily'],
      ['muscle', 'Increase muscle mass via progressive overload'],
      ['sleep', 'Sleep 7–9 hrs/night for optimal recovery'],
    ],
    get_stronger: [
      ['lifts', 'Build to 1× BW squat, 1.25× BW deadlift'],
      ['reps', 'Keep reps low (3–6) with heavy loads on key lifts'],
      ['freq', 'Train the main compounds 2–3× per week'],
      ['sleep', 'Sleep 8–9 hrs — strength gains happen at rest'],
    ],
    athletic: [
      ['power', 'Improve power and rate of force development'],
      ['single', 'Prioritize unilateral leg work for sport balance'],
      ['jumps', 'Add plyometrics and explosive lifts in Phase 3–4'],
      ['zone2', 'Zone 2 cardio 2–3×/week for aerobic base'],
    ],
    general_fitness: [
      ['habit', 'Build a consistent training habit'],
      ['steps', 'Increase weekly step count to 8,000+ / day'],
      ['mix', 'Mix strength, cardio, and mobility each week'],
      ['hr', 'Reduce resting heart rate over 12 weeks'],
    ],
  };
  const each = g.length === 1 ? 4 : g.length === 2 ? 3 : 2, seen = new Set(), out = [];
  for (const id of Object.keys(map)) if (g.includes(id)) {
    let n = 0;
    for (const [topic, text] of map[id]) if (n < each && !seen.has(topic)) { seen.add(topic); out.push(text); n++; }
  }
  return out;
}

// A plan made before v3.85 for someone with no equipment: a few reps of the same
// easy moves, copied from a barbell plan.
export const fewReps = (program) => Object.values(program?.phaseWorkouts || {}).some((ph) => Object.values(ph || {}).some((d) => Array.isArray(d?.exercises) && d.exercises.some((e) => {
  const p = placeOf(e?.id), top = Number(/(\d+)\D*$/.exec(String(e?.reps))?.[1]);
  return p && p.pass > 8 && !EXERCISES[e.id]?.requires?.length && !isTimedMove(e.id) && top > 0 && top <= 6;
})));

// What the week of a plan made before v3.128 leaves out altogether: small
// exercises were drawn by lot, and four days or more could go without calves.
const GAPS = { calves: 'calves', biceps: 'biceps', triceps: 'triceps', hamstrings: 'the backs of your legs' }, GAPS_UNTIL = Date.UTC(2027, 0, 2);
export function planGaps(program, phase = 1) {
  const days = Object.values(program?.phaseWorkouts?.[`phase${phase}`] || {}).filter((d) => Array.isArray(d?.exercises) && d.exercises.length);
  if (seatNow() || days.length < 4 || !(program.createdAt < GAPS_UNTIL) || lightKit(program.profile?.equipment || 'full_gym')) return [];
  return Object.keys(GAPS).filter((m) => !days.some((d) => d.exercises.some((e) => EXERCISES[e?.id]?.groups?.[0] === m))).map((m) => GAPS[m]);
}
