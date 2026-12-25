// ═══════════════════════════════════════════
//   FITNESS FORGE — Program Generation Engine
//   Builds a personalized plan from user profile
// ═══════════════════════════════════════════

import { EXERCISES, CARDIO_STRUCTURES, getExercisesForGroup, rankedForGroup, stapleRank, prefOf, calmly, goalsOf, exerciseAvailable, toItemSet } from '../data/exercises.js';
import { calorieAdjust, whyNoDeficit } from './bmr.js';

// ── PROGRESSIVE-OVERLOAD FULL-BODY VARIANTS ──
// Three sessions whose muscle groups, unioned, cover every major group in
// MUSCLE_GROUPS at least once (most twice). Used by the guaranteed-coverage
// 3-day split and by the standalone Overload mode page.
export const OVERLOAD_VARIANTS = [
  { key: 'A', label: 'Full Body A', groups: ['quads','chest','shoulders','triceps','calves','core'] },
  { key: 'B', label: 'Full Body B', groups: ['hamstrings','glutes','back','biceps','traps','core'] },
  { key: 'C', label: 'Full Body C', groups: ['chest','back','quads','glutes','shoulders','forearms','core'] },
];

// Helper: pick exercises by equipment availability + difficulty
function pick(pool, equip, level, count) {
  const diffMap = { beginner: ['beg'], intermediate: ['beg','int'], advanced: ['beg','int','adv'] };
  const allowed = diffMap[level] || ['beg','int'];
  const owned = toItemSet(equip);
  const filtered = pool.filter(id =>
    EXERCISES[id] &&
    EXERCISES[id].equip.includes(equip) &&
    allowed.includes(EXERCISES[id].diff) &&
    exerciseAvailable(EXERCISES[id], owned, id)   // the preset list and what a lift needs had drifted apart
  );
  // Never means never while there is anything else to give; liked ones go first
  // two times in three, so a plan still varies.
  const ok = filtered.filter((id) => prefOf(id) !== 'never');
  const w = (id) => Math.random() + (prefOf(id) === 'more' ? -0.67 : prefOf(id) === 'less' ? 0.67 : 0);
  return (ok.length ? ok : filtered).map((id) => [w(id), id]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, count);
}

// Held for time: a rep count makes no sense beside them.
const HOLDS = { plank: '30–45s', side_plank: '20–30s', hollow: '20–30s', wg_superman_hold: '20–30s', wg_wall_sit: '30–45s' };

// What someone with no equipment can really do for the upper body, easiest
// first. The bulk libraries mark sled rows, strap rows and band-assisted
// pull-ups as needing nothing, so ranking them gave those to people with no kit,
// and the curated pools need at least a bar: a bodyweight Pull day was empty.
// Checked one by one: floor, wall, door frame or towel only.
const NO_KIT = {
  chest:     ['pushup', 'fx_Push_Up_Wide', 'fx_Decline_Push_Up'],
  shoulders: ['wg_plank_shoulder_tap', 'wg_feet_elevated_pike_push_up'],
  triceps:   ['fx_Incline_Push_Up_Close_Grip', 'fx_Push_Ups___Close_Triceps_Position'],
  back:      ['wg_doorway_row', 'wg_superman_hold', 'wg_reverse_snow_angel'],
  biceps:    ['wg_towel_row', 'wg_doorway_row'],
  traps:     ['wg_prone_y_raise', 'wg_prone_t_raise'],
  forearms:  ['wg_towel_row'],
};
// Too hard to hand a beginner, whatever the source library says.
const NOT_FIRST = ['wg_feet_elevated_pike_push_up', 'fx_Push_Ups___Close_Triceps_Position', 'fx_Decline_Push_Up'];
const noKit = (group, level) => (NO_KIT[group] || []).filter((id) => EXERCISES[id] && !(level === 'beginner' && NOT_FIRST.includes(id)));

// A session that came out thin is filled from a list of its own kind.
const FILL_PUSH = ['ohp_db', 'db_fly', 'front_raise', 'tri_oh'];
const FILL_PULL = ['row_db', 'row_chest', 'rear_delt_fly', 'shrug_db', 'curl_hammer', 'curl_db'];
function topUp(list, ids, equip, level, min = 4) {
  const out = list.filter(Boolean), owned = toItemSet(equip);
  const pool = owned.size ? ids.filter((id) => exerciseAvailable(EXERCISES[id], owned, id)) : ids === FILL_PUSH
    ? ['chest', 'shoulders', 'triceps'].flatMap((x) => noKit(x, level)) : ['back', 'biceps', 'traps'].flatMap((x) => noKit(x, level));
  for (const id of pool) if (out.length < min && !out.some((e) => e.id === id)) out.push(exRow(id, '3', '10–12', '60s', ''));
  return out;
}

function exRow(id, sets, reps, rest, note='') {
  const ex = EXERCISES[id];
  if (!ex) return null;
  if (HOLDS[id] && !/s$/.test(reps)) reps = HOLDS[id];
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

/** What the chosen goals do to the plan, in words, for the quiz and Settings. */
export function goalNotes(goals, level, profile = null) {
  const by = calorieAdjust(goals), kcal = by < 0 && profile && whyNoDeficit(profile) ? 0 : by;
  return [
    has(goals, 'get_stronger') && 'heavier, lower-rep main lifts',
    has(goals, 'build_muscle') && 'extra arm and isolation work',
    has(goals, 'lose_fat') && 'shorter rests',
    has(goals, 'athletic') && (level === 'beginner' ? 'single-leg work' : 'single-leg work, and jumps from phase 3'),
    kcal ? `about ${Math.abs(kcal)} calories a day ${kcal < 0 ? 'under' : 'over'} maintenance` : 'calories at maintenance',
  ].filter(Boolean);
}

// ── WORKOUT BUILDERS ──

function buildLower(equip, level, goal, phase) {
  const isFat = has(goal, 'lose_fat'), sporty = has(goal, 'athletic');

  // Phase determines set/rep scheme
  const schemes = [
    { sets: '3–4', reps: '10–12', rest: '90s' },  // foundation
    { sets: '4',   reps: '8–10',  rest: '2 min' }, // hypertrophy
    { sets: '5',   reps: '4–6',   rest: '3 min' }, // strength
    { sets: '5',   reps: '3–5',   rest: '3–4 min'},// peak
  ];
  const s = schemes[phase - 1] || schemes[0];

  const squatPool = ['squat_bb','squat_front','squat_db','squat_bw','bss','hack_squat'];
  const hingPool  = ['rdl_bb','rdl_db','deadlift','trap_dl','good_morning'];
  const accPool   = sporty ? SINGLE_LEG : ['legpress','lunge_db','lunge_bw','lunge_bb','stepup','leg_ext'];
  const isoPool   = ['legcurl','hipthrust_bb','hipthrust_bw','calfr_bb','calfr_bw','seated_calf','glute_kickback','hip_abduction','hip_adduction'];
  const corePool  = ['plank','deadbug','pallof','hollow','legraise'];

  const exercises = [];

  if (phase === 4 && level === 'advanced' && equip === 'full_gym') {
    exercises.push(exRow('boxjump', '3', '5', '90s', 'Explosive, step down carefully'));
  } else if (sporty && phase >= 3 && level !== 'beginner') {
    exercises.push(exRow(equip === 'full_gym' ? 'boxjump' : 'jump_sq', '3', '5', '90s', 'Explosive, full rest between sets'));
  }

  const sq = pick(squatPool, equip, level, 1)[0];
  const m1 = mainScheme(sq, s, goal, phase);
  if (sq) exercises.push(exRow(sq, m1.sets, m1.reps, m1.rest, phase >= 3 ? 'Build toward 1× bodyweight' : 'Focus on depth and control'));

  const hn = pick(hingPool, equip, level, 1)[0];
  const m2 = mainScheme(hn, s, goal, phase);
  if (hn) exercises.push(exRow(hn, m2.sets, m2.reps, m2.rest, 'Feel the hamstring stretch'));

  const acc = pick(accPool.filter((id) => id !== sq), equip, level, isFat ? 2 : 1);
  acc.forEach(id => exercises.push(exRow(id, '3', '10–12', '60s', 'Control throughout')));

  const iso = pick(isoPool, equip, level, 2);
  iso.forEach(id => exercises.push(exRow(id, '3', '12–15', '60s', '')));

  const core = pick(corePool, equip, level, 1)[0];
  if (core) exercises.push(exRow(core, '3', core === 'plank' ? '30–45s' : '10–12', '45s', 'Neutral spine'));

  return finish(exercises, goal);
}

function buildUpperPush(equip, level, goal, phase) {
  const schemes = [
    { sets: '3–4', reps: '10–12', rest: '90s' },
    { sets: '4',   reps: '8–10',  rest: '90s' },
    { sets: '5',   reps: '5–6',   rest: '2.5 min' },
    { sets: '5',   reps: '3–5',   rest: '3 min' },
  ];
  const s = schemes[phase - 1] || schemes[0];

  const chestPool = ['bench_bb','bench_db','incline_bb','incline_db','pushup','pushup_inc','decline_bench','machine_press'];
  const pressPool = ['ohp_bb','ohp_db','pushpress','arnold_press'];
  const fliesPool = ['cable_fly','db_fly'];
  const delt      = ['lat_raise','front_raise','rear_delt_fly','upright_row'];
  const triPool   = ['tri_push','tri_oh','skull','cgbench','dips'];

  const exercises = [];

  // Main chest
  const ch = pick(chestPool, equip, level, 1)[0];
  const m1 = mainScheme(ch, s, goal, phase);
  if (ch) exercises.push(exRow(ch, m1.sets, m1.reps, m1.rest, phase >= 3 ? 'Build toward 0.85× bodyweight' : 'Control the descent'));

  // Incline if full gym
  if (equip === 'full_gym' && level !== 'beginner') {
    const inc = pick(['incline_bb','incline_db'].filter((id) => id !== ch), equip, level, 1)[0];
    if (inc) exercises.push(exRow(inc, '3', '8–10', '90s', '30-degree angle'));
  }

  // Shoulder press
  const pr = pick(pressPool, equip, level, 1)[0];
  if (pr) exercises.push(exRow(pr, '3', s.reps, '90s', 'Strict form'));

  // Fly / isolation
  if (level !== 'beginner') {
    const fl = pick(fliesPool, equip, level, 1)[0];
    if (fl) exercises.push(exRow(fl, '3', '12–15', '60s', 'Squeeze contraction'));
  }

  // Delts
  if (exerciseAvailable(EXERCISES.lat_raise, toItemSet(equip))) exercises.push(exRow('lat_raise', '3', '12–15', '60s', 'Light, strict form'));

  // Tricep
  const tri = pick(triPool, equip, level, has(goal, 'build_muscle') ? 2 : 1);
  tri.forEach(id => exercises.push(exRow(id, '3', '10–12', '60s', '')));

  return finish(topUp(exercises, FILL_PUSH, equip, level), goal);
}

function buildUpperPull(equip, level, goal, phase) {
  const schemes = [
    { sets: '3–4', reps: '8–10', rest: '2 min' },
    { sets: '4',   reps: '6–8',  rest: '2 min' },
    { sets: '5',   reps: '5',    rest: '3 min'  },
    { sets: '5',   reps: '3–5',  rest: '3 min'  },
  ];
  const s = schemes[phase - 1] || schemes[0];

  const pullPool  = ['pullup','chinup','lat_pull','pullover'];
  const rowPool   = ['row_bb','row_db','row_cable','row_chest','row_tbar','pendlay_row'];
  const rearPool  = ['face_pull','rear_delt_fly'];
  const curlPool  = ['curl_bb','curl_db','curl_hammer','curl_incline','preacher_curl','cable_curl','concentration_curl','reverse_curl'];
  const shruPool  = ['shrug_bb','shrug_db'];

  const exercises = [];

  const pull = pick(pullPool, equip, level, 1)[0];
  const row1 = pick(rowPool, equip, level, 1)[0];
  const m1 = mainScheme(pull, s, goal, phase), m2 = mainScheme(row1, s, goal, phase);
  if (pull) exercises.push(exRow(pull, m1.sets, m1.reps, m1.rest, level === 'beginner' ? 'Use lat pulldown if needed' : 'Full ROM'));

  if (row1) exercises.push(exRow(row1, m2.sets, m2.reps, m2 === s ? '90s' : m2.rest, 'Squeeze shoulder blades'));

  if (level !== 'beginner') {
    const row2 = pick(rowPool.filter(r => r !== row1), equip, level, 1)[0];
    if (row2) exercises.push(exRow(row2, '3', '10–12', '90s', 'Vary grip'));
  }

  if (equip === 'full_gym') {
    exercises.push(exRow('face_pull', '3', '15–20', '60s', 'External rotation at top — shoulder health'));
  }

  if (has(goal, 'build_muscle') || phase >= 2) {
    const sh = pick(shruPool, equip, level, 1)[0];
    if (sh) exercises.push(exRow(sh, '3', '12–15', '60s', 'Hold at top'));
  }

  const curl = pick(curlPool, equip, level, has(goal, 'build_muscle') ? 2 : 1);
  curl.forEach(id => exercises.push(exRow(id, '3', '10–12', '60s', 'No swinging')));

  return finish(topUp(exercises, FILL_PULL, equip, level), goal);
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
  if (!toItemSet(equip).size && NO_KIT[group]) {
    const left = noKit(group, level).filter((id) => !used.has(id));
    return left.length ? { id: left[0], ...EXERCISES[left[0]] } : null;
  }
  const all = rankedForGroup(getExercisesForGroup(group, equip, level), group);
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
    const free = top.filter((e) => !(e.requires || []).includes('resistance_bands')), list = free.length > 1 ? free : top, c = list.filter((e) => e.type === 'compound');
    src = (c.length && group !== 'hamstrings' ? c : list).slice(0, 3);
  }
  const liked = src.filter((e) => prefOf(e.id) === 'more');
  if (liked.length && Math.random() < 0.67) return liked[Math.floor(Math.random() * liked.length)];
  // Days of one plan take different ones; two plans need not start alike.
  return src[(turn + Math.floor(seed * src.length)) % src.length];
}

// Guaranteed full-coverage full-body session for the given A/B/C variant.
// Compounds use the phase rep scheme; isolations use a hypertrophy scheme.
export function buildFullBodyOverload(equip, level, goal, phase, variant, seed = Math.random()) {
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
  if (sporty && legs && phase >= 3 && level !== 'beginner') { used.add('jump_sq'); exercises.push(exRow('jump_sq', '3', '5', '90s', 'Explosive, full rest between sets')); }
  let main = 0;
  v.groups.forEach(group => {
    const single = sporty && group === 'quads' && getExercisesForGroup(group, equip, level).filter((e) => SINGLE_LEG.includes(e.id) && !used.has(e.id));
    const ex = single?.length ? single[Math.floor(Math.random() * single.length)] : pickForGroup(group, equip, level, used, (variant % 3) + phase, seed);
    if (!ex) return;
    used.add(ex.id);
    const isIso = ex.type === 'isolation';
    // The first two loaded compounds of the day are its main lifts.
    const m = !isIso && main < 2 && !SINGLE_LEG.includes(ex.id) ? mainScheme(ex.id, s, goal, phase) : s;
    if (m !== s) main++;
    exercises.push(exRow(
      ex.id,
      isIso ? (has(goal, 'build_muscle') ? '4' : '3') : m.sets,
      isIso ? '12–15' : m.reps,
      isIso ? '60s' : m.rest,
      isIso ? 'Full range, squeeze the contraction' : 'Progressive overload — beat last session'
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

export function buildPhaseWorkouts(equip, level, goal, splitDays) {
  const phases = {}, seed = Math.random();
  for (let p = 1; p <= 4; p++) {
    const sessions = {};

    // Determine which sessions to build based on split structure
    const strengthDays = splitDays.filter(d => d.type === 'strength');

    strengthDays.forEach((d, i) => {
      const label = d.label.toLowerCase();
      let exercises;
      if (label.includes('full body')) {
        // Guaranteed full-muscle coverage across the three weekly sessions.
        exercises = buildFullBodyOverload(equip, level, goal, p, i, seed);
      } else if (/lower|leg/.test(label)) {
        exercises = buildLower(equip, level, goal, p);
      } else if (label.includes('upper push') || label.includes('push')) {
        exercises = buildUpperPush(equip, level, goal, p);
      } else if (label.includes('upper pull') || label.includes('pull')) {
        exercises = buildUpperPull(equip, level, goal, p);
      } else if (label.includes('upper')) {
        // Generic upper: mix push + pull
        exercises = [...buildUpperPush(equip, level, goal, p).slice(0,4),
                     ...buildUpperPull(equip, level, goal, p).slice(0,4)];
      } else {
        exercises = buildFullBody(equip, level, goal, p);
      }
      sessions[d.day] = { label: d.label, exercises };
    });

    phases[`phase${p}`] = sessions;
  }
  return phases;
}

// ── MAIN GENERATOR ──

export const generateProgram = (profile) => calmly(() => _program(profile));
function _program(profile) {
  const { name, level, equipment, daysPerWeek, cardioLevel, weeks = 16 } = profile;

  const goal = goalsOf(profile);

  // Pick split structure
  const splitBuilders = { 2: build2DaySplit, 3: build3DaySplit, 4: build4DaySplit, 5: build5DaySplit, 6: build6DaySplit };
  // Someone who asked for no cardio was still told "Cardio or rest" twice a week.
  const splitDays = (splitBuilders[daysPerWeek] || build4DaySplit)().map((d) => (cardioLevel === 'none' && d.type === 'cardio' ? { ...d, type: 'rest', label: 'Rest' } : d));

  // Build workouts for each phase
  const phaseWorkouts = buildPhaseWorkouts(equipment, level, goal, splitDays);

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
  if (equipment === 'bodyweight') {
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
