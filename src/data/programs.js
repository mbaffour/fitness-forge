import { EXTRA_PROGRAMS } from './programs-extra.js';

// ═══════════════════════════════════════════
//   FITNESS FORGE — Goal Programs
//   Curated, finite training plans for a specific target: a skill, a lift, a
//   look, an event you're prepping for, or getting back on your feet.
//   Distinct from `state.program` (the generated 16-week onboarding plan).
//   Every exercise id here must exist in EXERCISES — validated by the test in
//   the Programs page and at import time in dev.
// ═══════════════════════════════════════════

export const PROGRAM_CATEGORIES = [
  { id: 'routine', label: 'Routines', icon: '⚙', blurb: 'Repeatable weekly splits with progressive overload' },
  { id: 'skill',    label: 'Skills',        icon: '🤸', blurb: 'Unlock a movement you can\'t do yet' },
  { id: 'strength', label: 'Strength',      icon: '🏋', blurb: 'Add weight to the big lifts' },
  { id: 'physique', label: 'Physique',      icon: '💪', blurb: 'Target how you look' },
  { id: 'event',    label: 'Event Prep',    icon: '📅', blurb: 'Be ready for a date on the calendar' },
  { id: 'health',   label: 'Health',        icon: '🧘', blurb: 'Feel better, move better, stay injury-free' },
];

// `from` and `to` are the weeks an exercise is in, for one that leads to another.
const P = (id, sets, reps, from, to) => ({ id, sets, reps, ...(from ? { from } : {}), ...(to ? { to } : {}) });

export const PROGRAMS = [
  ...EXTRA_PROGRAMS,
  // ── SKILLS ────────────────────────────────────────────────────────────────
  {
    id: 'first_pullup', name: 'First Pull-Up', cat: 'skill', icon: '🎯',
    weeks: 6, days: 3, coach: 'pullups', requires: ['pull_up_bar'],
    blurb: 'Build the pull from the ground up, starting with the way down.',
    goal: 'One strict pull-up',
    sessions: [
      { label: 'Pull Strength', exercises: [P('inverted_row',4,'8-10'), P('lat_pull',4,'8-12'), P('curl_db',3,'10-12'), P('plank',3,'40s')] },
      { label: 'Push + Core',   exercises: [P('pushup',4,'8-12'), P('ohp_db',3,'8-10'), P('hollow',3,'30s'), P('deadbug',3,'10')] },
      { label: 'Pull Skill',    exercises: [P('wg_negative_pull_up',5,'3-5',1,3), P('pullup',4,'1-3',4), P('wg_negative_pull_up',2,'3-5',4), P('inverted_row',3,'10-12'), P('str_pull',3,'12-15'), P('farmer',3,'40s')] },
    ],
    progression: 'Weeks 1 to 3 use the way down only: step up to the top and lower for about five seconds. From week 4 you try full ones first, and lower yourself for the rest.',
    milestones: ['Week 3 — 3 sets of 5 slow ones on the way down', 'Week 6 — a full pull-up'],
  },
  {
    id: 'first_pushup', name: 'First Push-Up', cat: 'skill', icon: '🌱',
    weeks: 4, days: 3, coach: 'pushups', requires: [],
    blurb: 'From hands raised to a full push-up on the floor.',
    goal: 'One full push-up',
    sessions: [
      { label: 'Press A', exercises: [P('fx_Incline_Push_Up',4,'8-12',1,2), P('wg_knee_push_up',4,'6-10',3), P('plank',3,'30s'), P('deadbug',3,'10')] },
      { label: 'Full Body', exercises: [P('squat_bw',3,'12-15'), P('inverted_row',3,'8-10'), P('hipthrust_bw',3,'12-15')] },
      { label: 'Press B', exercises: [P('fx_Incline_Push_Up',4,'8-12',1,1), P('wg_knee_push_up',4,'6-10',2,3), P('pushup',4,'1-5',4), P('side_plank',3,'20s'), P('hollow',3,'20s')] },
    ],
    progression: 'Hands on something raised first, then on your knees, then on the floor. If a week is too hard, stay with the easier one: it is offered in the workout.',
    milestones: ['Week 2 — 3 sets of 10 with your hands raised', 'Week 4 — a full push-up'],
  },
  {
    id: 'handstand', name: 'Handstand & Core Control', cat: 'skill', icon: '🤸',
    weeks: 8, days: 3, requires: [],
    blurb: 'Overhead strength, a straight line and the middle to hold it.',
    goal: 'A 15-second hold against the wall',
    sessions: [
      { label: 'Overhead', exercises: [P('pike_pu',4,'6-10'), P('ohp_db',3,'8-10'), P('hollow',3,'30s')] },
      { label: 'Core Line', exercises: [P('l_sit',4,'15s'), P('plank',3,'45s'), P('side_plank',3,'30s'), P('deadbug',3,'12')] },
      { label: 'Skill', exercises: [P('wg_wall_walk',4,'3-5'), P('wg_wall_handstand_push_up',3,'2-5',6), P('pike_pu',3,'8-12'), P('hollow',4,'30s')] },
    ],
    progression: 'Walk your feet up the wall and hold the top for a few seconds longer each week. Stop while you can still come down under control.',
    milestones: ['Week 4 — a wall walk with a 5-second hold', 'Week 8 — a 15-second hold'],
  },

  // ── STRENGTH ──────────────────────────────────────────────────────────────
  {
    id: 'bench_builder', name: 'Bigger Bench', cat: 'strength', icon: '🏋',
    weeks: 8, days: 3, overload: 'lifts', restSeconds: 120, requires: ['barbell','bench'],
    blurb: 'One heavy day, one with more reps and one for the triceps that finish the press.',
    goal: 'A heavier bench press',
    sessions: [
      { label: 'Heavy Bench', exercises: [P('bench_bb',5,'5'), P('row_bb',4,'8-10'), P('tri_push',3,'10-12'), P('face_pull',3,'15')] },
      { label: 'Volume Push', exercises: [P('incline_db',4,'8-12'), P('dips',3,'8-10'), P('cable_fly',3,'12-15'), P('skull',3,'10-12')] },
      { label: 'Close Grip + Back', exercises: [P('cgbench',4,'6-8'), P('lat_pull',4,'10'), P('bench_db',3,'8-10'), P('rear_delt_fly',3,'15')] },
    ],
    progression: 'Add the smallest step when every set of five is done. Two misses in a row, and the app takes a tenth off so you can climb again.',
    milestones: ['Week 4 — five sets of five, heavier than week 1', 'Week 8 — a new best set'],
  },
  {
    id: 'squat_5x5', name: 'Squat Strength 5×5', cat: 'strength', icon: '🦵',
    weeks: 8, days: 3, overload: 'lifts', restSeconds: 120, requires: ['barbell'],
    blurb: 'Five sets of five, three times a week, around the back squat.',
    goal: 'A heavier squat',
    sessions: [
      { label: 'Squat Heavy', exercises: [P('squat_bb',5,'5'), P('rdl_bb',3,'8'), P('plank',3,'45s')] },
      { label: 'Squat + Press', exercises: [P('squat_bb',5,'5'), P('ohp_bb',3,'5'), P('row_bb',3,'8')] },
      { label: 'Squat + Pull', exercises: [P('squat_bb',5,'5'), P('deadlift',1,'5'), P('legcurl',3,'10-12')] },
    ],
    progression: 'Add the smallest step each time all five sets are done. Two misses in a row, and the app takes a tenth off so you can climb again.',
    milestones: ['Week 4 — every set as deep as the first', 'Week 8 — a new best set of five'],
  },
  {
    id: 'deadlift_power', name: 'Deadlift Power', cat: 'strength', icon: '⚡',
    weeks: 8, days: 3, overload: 'lifts', restSeconds: 120, requires: ['barbell'],
    blurb: 'One heavy day, and two that build the back and legs behind it.',
    goal: 'A heavier deadlift',
    sessions: [
      { label: 'Pull Heavy', exercises: [P('deadlift',5,'3'), P('row_bb',4,'8'), P('farmer',3,'40s')] },
      { label: 'Posterior', exercises: [P('rdl_bb',4,'8-10'), P('good_morning',3,'10-12'), P('legcurl',3,'12'), P('hipthrust_bb',3,'10')] },
      { label: 'Back + Grip', exercises: [P('pendlay_row',4,'6-8'), P('lat_pull',3,'10'), P('shrug_bb',3,'12-15'), P('wrist_curl',3,'15')] },
    ],
    progression: 'Heavy threes once a week. Go up when every one leaves the floor without a grind.',
    milestones: ['Week 4 — five sets of three, heavier than week 1', 'Week 8 — a new best set'],
  },

  // ── PHYSIQUE ──────────────────────────────────────────────────────────────
  {
    id: 'bigger_arms', name: 'Bigger Arms', cat: 'physique', icon: '💪',
    weeks: 6, days: 3, requires: ['dumbbells'],
    blurb: 'Biceps and triceps three times a week.',
    goal: 'More work for the arms than a usual week gives',
    sessions: [
      { label: 'Arms A', exercises: [P('curl_bb',4,'8-12'), P('skull',4,'10-12'), P('curl_hammer',3,'12'), P('tri_push',3,'12-15')] },
      { label: 'Push + Tris', exercises: [P('cgbench',4,'8-10'), P('dips',3,'8-12'), P('tri_oh',3,'12'), P('diamond_pu',3,'10-15')] },
      { label: 'Pull + Bis', exercises: [P('chinup',4,'6-10'), P('preacher_curl',3,'10-12'), P('curl_incline',3,'12'), P('concentration_curl',3,'12-15')] },
    ],
    progression: 'Add a rep each time and weight once you reach the top of the range. The last set can come close to your limit.',
    milestones: ['Week 3 — more reps than week 1 at the same weights', 'Week 6 — heavier curls and pushdowns than week 1'],
  },
  {
    id: 'glute_build', name: 'Glute Build', cat: 'physique', icon: '🍑',
    weeks: 8, days: 3, requires: ['dumbbells'],
    blurb: 'Hip thrusts first, then everything around them.',
    goal: 'Stronger glutes',
    sessions: [
      { label: 'Heavy Hips', exercises: [P('hipthrust_bb',4,'8-10'), P('rdl_db',4,'10-12'), P('bss',3,'10'), P('hip_abduction',3,'15-20')] },
      { label: 'Legs + Glutes', exercises: [P('squat_db',4,'10-12'), P('lunge_db',3,'12'), P('glute_kickback',3,'15'), P('calfr_bw',3,'20')] },
      { label: 'Pump', exercises: [P('hipthrust_bw',4,'20'), P('stepup',3,'12'), P('hip_abduction',4,'20'), P('side_plank',3,'30s')] },
    ],
    progression: 'Pause for a second at the top. Add weight on the heavy day and reps on the other two.',
    milestones: ['Week 4 — a hip thrust heavier than week 1', 'Week 8 — a new best set'],
  },
  {
    id: 'v_taper', name: 'V-Taper, Shoulders and Back', cat: 'physique', icon: '🔺',
    weeks: 8, days: 4, requires: [],
    blurb: 'Shoulders and upper back, four days a week.',
    goal: 'Wider shoulders and back',
    sessions: [
      { label: 'Width', exercises: [P('lat_pull',4,'10-12'), P('pullup',3,'6-10'), P('str_pull',3,'12-15'), P('lat_raise',4,'15')] },
      { label: 'Delts', exercises: [P('ohp_bb',4,'6-8'), P('lat_raise',4,'12-15'), P('rear_delt_fly',3,'15'), P('face_pull',3,'15')] },
      { label: 'Thickness', exercises: [P('row_bb',4,'8-10'), P('row_chest',3,'10-12'), P('shrug_db',3,'12-15'), P('band_pull_apart',3,'20')] },
      { label: 'Upper Mix', exercises: [P('arnold_press',3,'10-12'), P('row_cable',3,'12'), P('lat_raise',3,'15-20'), P('pullover',3,'12')] },
    ],
    progression: 'Keep the side raises light and strict. Add weight on the presses, rows and pulldowns.',
    milestones: ['Week 4 — strict raises with no swing', 'Week 8 — heavier rows and presses than week 1'],
  },
  {
    id: 'lean_out', name: 'Lean Out', cat: 'physique', icon: '🔥',
    weeks: 8, days: 4, requires: [],
    blurb: 'Full-body days and conditioning, to keep your muscle while you lose weight.',
    goal: 'Keep your strength while you lose fat',
    sessions: [
      { label: 'Full Body A', exercises: [P('squat_db',4,'12'), P('bench_db',4,'12'), P('row_db',4,'12'), P('plank',3,'45s')] },
      { label: 'Conditioning', exercises: [P('kb_swing',5,'20'), P('burpee',4,'10'), P('mtn_climber',4,'30s'), P('jump_sq',3,'15')] },
      { label: 'Full Body B', exercises: [P('rdl_db',4,'12'), P('ohp_db',4,'12'), P('lat_pull',4,'12'), P('russian',3,'20')] },
      { label: 'Circuit', exercises: [P('lunge_bw',3,'20'), P('pushup',3,'15'), P('inverted_row',3,'12'), P('hollow',3,'30s')] },
    ],
    progression: 'Try to hold your weights rather than raise them, and rest about a minute. Losing fat comes from what you eat: the food log helps with that part.',
    milestones: ['Week 4 — the same weights as week 1', 'Week 8 — still the same weights, at a lighter you'],
  },

  // ── EVENT PREP ────────────────────────────────────────────────────────────
  {
    id: 'ski_prep', name: 'Ski & Snowboard Prep', cat: 'event', icon: '🎿',
    weeks: 6, days: 3, requires: [],
    blurb: 'Legs that last the day: slow lowering, one leg at a time, and power.',
    goal: 'Legs ready for the slopes',
    sessions: [
      { label: 'Leg Strength', exercises: [P('squat_bb',4,'8-10'), P('bss',3,'10'), P('legcurl',3,'12'), P('calfr_bw',3,'20')] },
      { label: 'Power + Balance', exercises: [P('jump_sq',4,'10'), P('boxjump',4,'6'), P('lunge_bw',3,'16'), P('side_plank',3,'30s')] },
      { label: 'Endurance', exercises: [P('squat_bw',4,'25'), P('stepup',3,'15'), P('pallof',3,'12'), P('plank',3,'60s')] },
    ],
    progression: 'Take three seconds on the way down of every squat. That is the part a run asks for.',
    milestones: ['Week 3 — all 25 squats in every set', 'Week 6 — every session with no set cut short'],
  },
  {
    id: 'hike_prep', name: 'Hiking & Trek Prep', cat: 'event', icon: '🥾',
    weeks: 6, days: 3, requires: [],
    blurb: 'Step-ups, carries and calves for a day with a pack.',
    goal: 'A full day on the trail with a pack',
    sessions: [
      { label: 'Loaded Legs', exercises: [P('stepup',4,'12'), P('lunge_db',3,'12'), P('rdl_db',3,'10-12'), P('calfr_bb',4,'15')] },
      { label: 'Carry + Core', exercises: [P('farmer',5,'45s'), P('plank',3,'60s'), P('side_plank',3,'40s'), P('pallof',3,'12')] },
      { label: 'Descent', exercises: [P('squat_bw',4,'20'), P('bss',3,'10'), P('boxjump',3,'8'), P('calfr_bw',3,'25')] },
    ],
    progression: 'Add a little weight to the step-ups and carries each week. Go for one long walk a week with the pack you will use, ten minutes longer each time.',
    milestones: ['Week 4 — a two-hour walk with the pack', 'Week 6 — your longest walk, with the full pack'],
  },
  {
    id: 'beach_ready', name: 'Beach / Vacation Ready', cat: 'event', icon: '🏖',
    weeks: 8, days: 4, requires: ['dumbbells'],
    blurb: 'Upper body, legs and core, with some conditioning.',
    goal: 'Eight steady weeks before a trip',
    sessions: [
      { label: 'Push', exercises: [P('bench_db',4,'10-12'), P('ohp_db',3,'12'), P('lat_raise',3,'15'), P('tri_push',3,'15')] },
      { label: 'Pull', exercises: [P('lat_pull',4,'12'), P('row_db',4,'12'), P('curl_db',3,'12'), P('face_pull',3,'15')] },
      { label: 'Core + Cardio', exercises: [P('crunch',4,'20'), P('russian',3,'20'), P('mtn_climber',4,'30s'), P('burpee',3,'12')] },
      { label: 'Legs', exercises: [P('squat_db',4,'12'), P('lunge_db',3,'12'), P('hipthrust_bw',3,'20'), P('calfr_bw',3,'20')] },
    ],
    progression: 'Add reps, then weight. If you also want to lose fat, that part is decided by food.',
    milestones: ['Week 4 — no more than two sessions missed', 'Week 8 — heavier than week 1 on every main lift'],
  },
  {
    id: 'wedding_prep', name: 'Wedding Prep', cat: 'event', icon: '💍',
    weeks: 12, days: 4, requires: ['dumbbells'],
    blurb: 'Twelve weeks of steady training for one day.',
    goal: 'Strong and rested on the day',
    sessions: [
      { label: 'Upper Push', exercises: [P('bench_db',4,'10'), P('ohp_db',4,'10'), P('lat_raise',3,'15'), P('dips',3,'10')] },
      { label: 'Lower', exercises: [P('squat_db',4,'12'), P('rdl_db',4,'12'), P('bss',3,'10'), P('calfr_bw',4,'20')] },
      { label: 'Upper Pull', exercises: [P('lat_pull',4,'12'), P('row_db',4,'12'), P('curl_db',3,'12'), P('rear_delt_fly',3,'15')] },
      { label: 'Core + Conditioning', exercises: [P('plank',3,'60s'), P('russian',3,'20'), P('kb_swing',4,'20'), P('burpee',3,'12')] },
    ],
    progression: 'Add weight for the first eight weeks and hold it for the last four. Make the final week an easy one.',
    milestones: ['Week 8 — heavier than week 1 on every main lift', 'Week 12 — rested, with nothing sore'],
  },
  {
    id: 'military_prep', name: 'Fitness Test Prep', cat: 'event', icon: '🎖',
    weeks: 8, days: 4, requires: [],
    blurb: 'Push-ups, pull-ups and sit-ups, and a day that is the test.',
    goal: 'Pass a standard fitness test',
    sessions: [
      { label: 'Push Volume', exercises: [P('pushup',6,'15-25'), P('diamond_pu',3,'12'), P('dips',3,'10'), P('plank',3,'60s')] },
      { label: 'Pull Volume', exercises: [P('pullup',6,'5-10'), P('inverted_row',4,'12'), P('curl_db',3,'12'), P('farmer',3,'40s')] },
      { label: 'Core + Run', exercises: [P('crunch',5,'25'), P('russian',3,'20'), P('legraise',3,'15'), P('mtn_climber',4,'30s')] },
      { label: 'Test Sim', exercises: [P('pushup',3,'25'), P('pullup',3,'8'), P('crunch',3,'30'), P('burpee',3,'15')] },
    ],
    progression: 'The fourth day is the test itself: do it fresh and write down what you get. This has no running in it, so add two runs a week if your test has one.',
    milestones: ['Week 1 — your starting numbers', 'Week 8 — the test, with better ones'],
  },
  {
    id: 'first_5k', name: 'First 5K', cat: 'event', icon: '🏃',
    weeks: 6, days: 3, coach: 'run5k', requires: [],
    blurb: 'Strength for running. The runs themselves are with the coach.',
    goal: 'Run 5K without stopping',
    sessions: [
      { label: 'Run + Legs', exercises: [P('squat_bw',3,'20'), P('lunge_bw',3,'16'), P('calfr_bw',4,'20')] },
      { label: 'Strength Support', exercises: [P('rdl_db',3,'12'), P('stepup',3,'12'), P('plank',3,'45s'), P('side_plank',3,'30s')] },
      { label: 'Long Effort', exercises: [P('hipthrust_bw',3,'20'), P('deadbug',3,'12'), P('calfr_bw',3,'25')] },
    ],
    progression: 'These are the strength days only. Coach has the runs, three a week, and moves on when a step feels all right.',
    milestones: ['Week 6 — every strength session done'],
  },

  // ── HEALTH ────────────────────────────────────────────────────────────────
  {
    id: 'desk_reset', name: 'Desk-Job Posture Reset', cat: 'health', icon: '🪑',
    weeks: 4, days: 3, requires: [],
    blurb: 'Upper back, hips and middle, after a day of sitting.',
    goal: 'A stronger upper back and hips',
    sessions: [
      { label: 'Pull & Open', exercises: [P('face_pull',4,'15-20'), P('band_pull_apart',4,'20'), P('rear_delt_fly',3,'15'), P('inverted_row',3,'10')] },
      { label: 'Hips & Core', exercises: [P('hipthrust_bw',4,'15'), P('deadbug',3,'12'), P('side_plank',3,'30s'), P('pallof',3,'12')] },
      { label: 'Full Reset', exercises: [P('row_cable',3,'12'), P('plank',3,'45s'), P('glute_kickback',3,'15'), P('band_pull_apart',3,'20')] },
    ],
    progression: 'Light weights and clean reps. The band pull-aparts can be done on any day.',
    milestones: ['Week 2 — all three sessions', 'Week 4 — more reps than week 1 on every row'],
  },
  {
    id: 'strong_back', name: 'Stronger Lower Back', cat: 'health', icon: '🛡',
    weeks: 6, days: 3, requires: [],
    blurb: 'Bracing, hinging and carrying, a little more at a time.',
    goal: 'A stronger back and middle',
    sessions: [
      { label: 'Brace', exercises: [P('deadbug',4,'12'), P('plank',3,'45s'), P('side_plank',4,'30s'), P('pallof',3,'12')] },
      { label: 'Hinge', exercises: [P('hipthrust_bw',4,'15'), P('good_morning',3,'12'), P('rdl_db',3,'12'), P('wg_bird_dog',3,'10')] },
      { label: 'Endurance', exercises: [P('farmer',4,'40s'), P('plank',3,'60s'), P('glute_kickback',3,'15'), P('deadbug',3,'15')] },
    ],
    progression: 'Hold longer before you add weight. If something hurts, tell the app and it will leave it out. Pain that stays, or runs down a leg, is one for a doctor.',
    milestones: ['Week 3 — every hold for its full time', 'Week 6 — heavier carries than week 1'],
  },
  {
    id: 'comeback', name: 'Return to Training', cat: 'health', icon: '↩',
    weeks: 4, days: 3, requires: [],
    blurb: 'Back after time off, without paying for it.',
    goal: 'Three sessions a week again',
    sessions: [
      { label: 'Full Body A', exercises: [P('squat_bw',3,'12-15'), P('pushup',3,'8-12'), P('inverted_row',3,'8-10'), P('plank',3,'30s')] },
      { label: 'Full Body B', exercises: [P('lunge_bw',3,'12'), P('ohp_db',3,'10-12'), P('lat_pull',3,'12'), P('deadbug',3,'10')] },
      { label: 'Full Body C', exercises: [P('hipthrust_bw',3,'15'), P('bench_db',3,'10-12'), P('row_db',3,'12'), P('side_plank',3,'25s')] },
    ],
    progression: 'Leave two or three reps in every set for the first two weeks. Some soreness is normal; pain in a joint is not.',
    milestones: ['Week 1 — three sessions', 'Week 4 — twelve sessions'],
  },

  // ── SKILLS (more) ─────────────────────────────────────────────────────────
  {
    id: 'first_dip', name: 'First Dip', cat: 'skill', icon: '⬇',
    weeks: 4, days: 3, requires: [],
    blurb: 'From a bench to the bars.',
    goal: 'One full dip',
    sessions: [
      { label: 'Press Base', exercises: [P('pushup',4,'12-15'), P('cgbench',3,'8-10'), P('tri_push',3,'12'), P('plank',3,'40s')] },
      { label: 'Dip Skill', exercises: [P('fx_Bench_Dips',4,'8-12',1,2), P('dips',5,'1-5',3), P('diamond_pu',3,'10'), P('skull',3,'10-12')] },
      { label: 'Shoulders + Core', exercises: [P('ohp_db',4,'10'), P('lat_raise',3,'15'), P('hollow',3,'30s')] },
    ],
    progression: 'Weeks 1 and 2 are bench dips. After that, start at the top of the bars and lower for five seconds, until you can press back up.',
    milestones: ['Week 2 — 3 sets of 12 bench dips', 'Week 4 — a full dip'],
  },
  {
    id: 'pistol_squat', name: 'Pistol Squat', cat: 'skill', icon: '🦩',
    weeks: 8, days: 3, requires: [],
    blurb: 'A squat on one leg, by way of a box and a hand to hold.',
    goal: 'One pistol squat on each leg',
    sessions: [
      { label: 'Single Leg', exercises: [P('bss',4,'10'), P('stepup',3,'12'), P('calfr_bw',4,'20'), P('side_plank',3,'30s')] },
      { label: 'Pistol Skill', exercises: [P('wg_single_leg_box_squat',5,'5-8',1,3), P('wg_assisted_pistol_squat',5,'4-6',4,6), P('pistol_sq',5,'1-3',7), P('squat_bw',3,'20'), P('leg_ext',3,'15')] },
      { label: 'Strength', exercises: [P('squat_bb',4,'8'), P('legcurl',3,'12'), P('hipthrust_bw',3,'15')] },
    ],
    progression: 'Weeks 1 to 3 sit to a box or chair, weeks 4 to 6 hold on to something, and the last two are full ones. Stay longer on a step if you need to.',
    milestones: ['Week 3 — 8 on each leg to a box', 'Week 6 — 6 on each leg, holding on', 'Week 8 — a full one on each leg'],
  },
  {
    id: 'muscle_up_prog', name: 'Muscle-Up', cat: 'skill', icon: '🚀',
    weeks: 10, days: 3, requires: ['pull_up_bar'],
    blurb: 'A hard pull, a fast turn and a strong press at the top.',
    goal: 'One muscle-up on the bar',
    sessions: [
      { label: 'Explosive Pull', exercises: [P('pullup',5,'5-8'), P('inverted_row',3,'12'), P('str_pull',3,'12'), P('hollow',3,'30s')] },
      { label: 'Transition', exercises: [P('muscle_up',5,'1-3',7), P('dips',4,'8-10'), P('chinup',3,'6-8')] },
      { label: 'Lockout', exercises: [P('ring_dip',4,'6-8'), P('ohp_db',3,'10'), P('tri_oh',3,'12'), P('l_sit',3,'15s')] },
    ],
    progression: 'Start this when you can do about eight strict pull-ups and eight dips. Pull as high as you can on every rep. The full movement comes in at week 7.',
    milestones: ['Week 3 — a pull-up with your chest to the bar', 'Week 6 — 10 strict dips', 'Week 10 — a muscle-up'],
  },

  // ── STRENGTH (more) ───────────────────────────────────────────────────────
  {
    id: 'ohp_builder', name: 'Overhead Press Builder', cat: 'strength', icon: '🙌',
    weeks: 8, days: 3, overload: 'lifts', restSeconds: 120, requires: ['barbell'],
    blurb: 'Three days of pressing, with the back work to match.',
    goal: 'A heavier press',
    sessions: [
      { label: 'Press Heavy', exercises: [P('ohp_bb',5,'5'), P('lat_pull',4,'10'), P('lat_raise',3,'15'), P('face_pull',3,'15')] },
      { label: 'Push Volume', exercises: [P('ohp_db',4,'8-10'), P('arnold_press',3,'12'), P('pike_pu',3,'8-12'), P('tri_push',3,'12')] },
      { label: 'Power', exercises: [P('pushpress',5,'3'), P('row_bb',4,'8'), P('rear_delt_fly',3,'15'), P('plank',3,'45s')] },
    ],
    progression: 'The press moves slowly, so use the smallest step there is. Tighten your middle and glutes before every rep.',
    milestones: ['Week 4 — five sets of five, heavier than week 1', 'Week 8 — a new best set'],
  },
  {
    id: 'meet_prep', name: 'Powerlifting Meet Prep', cat: 'strength', icon: '🥇',
    weeks: 12, days: 4, overload: 'lifts', restSeconds: 120, requires: ['barbell','bench'],
    blurb: 'Twelve weeks to a day of three lifts.',
    goal: 'Your best squat, bench press and deadlift on one day',
    sessions: [
      { label: 'Squat', exercises: [P('squat_bb',5,'3-5',1,8), P('squat_bb',4,'2-3',9,11), P('squat_bb',3,'2',12), P('legpress',3,'10',1,8), P('good_morning',3,'10',1,11), P('plank',3,'45s')] },
      { label: 'Bench', exercises: [P('bench_bb',5,'3-5',1,8), P('bench_bb',4,'2-3',9,11), P('bench_bb',3,'2',12), P('cgbench',3,'8',1,8), P('row_bb',4,'8',1,11), P('row_bb',2,'8',12), P('tri_push',3,'12',1,11)] },
      { label: 'Deadlift', exercises: [P('deadlift',5,'3',1,8), P('deadlift',4,'2',9,11), P('deadlift',2,'2',12), P('rdl_bb',3,'8',1,8), P('pendlay_row',3,'8',1,11), P('farmer',3,'40s',1,11), P('plank',3,'45s',12)] },
      { label: 'Accessory', exercises: [P('incline_db',3,'10',1,11), P('lat_pull',4,'10',1,11), P('lat_pull',2,'10',12), P('legcurl',3,'12',1,11), P('curl_db',3,'12',1,11), P('curl_db',2,'12',12)] },
    ],
    progression: 'Weeks 1 to 8 build. Weeks 9 to 11 have fewer sets, for fewer and heavier reps. Week 12 is a few easy ones, so you arrive rested.',
    milestones: ['Week 8 — a heavier set of three than week 1 on each lift', 'Week 11 — two heavy reps with none missed', 'Week 12 — the day'],
  },
  {
    id: 'iron_grip', name: 'Iron Grip', cat: 'strength', icon: '🤝',
    weeks: 6, days: 3, requires: [],
    blurb: 'Carries, hangs and forearms.',
    goal: 'A grip that lasts',
    sessions: [
      { label: 'Carry', exercises: [P('farmer',5,'45s'), P('shrug_db',4,'12'), P('wrist_curl',3,'15-20'), P('rev_wrist_curl',3,'15')] },
      { label: 'Pull + Hold', exercises: [P('deadlift',4,'5'), P('row_db',4,'10'), P('reverse_curl',3,'12'), P('curl_hammer',3,'12')] },
      { label: 'Hang', exercises: [P('pullup',4,'6-10'), P('inverted_row',3,'12'), P('farmer',4,'60s'), P('wrist_curl',3,'20')] },
    ],
    progression: 'No straps. Carry or hang a little longer each week before you add weight.',
    milestones: ['Week 3 — every carry for its full time', 'Week 6 — heavier carries than week 1'],
  },

  // ── PHYSIQUE (more) ───────────────────────────────────────────────────────
  {
    id: 'thick_back', name: 'Thicker Back', cat: 'physique', icon: '🗿',
    weeks: 8, days: 3, requires: [],
    blurb: 'Rows first, pulldowns second.',
    goal: 'A stronger, thicker back',
    sessions: [
      { label: 'Heavy Row', exercises: [P('row_bb',5,'6-8'), P('lat_pull',4,'10'), P('shrug_bb',3,'12'), P('curl_bb',3,'10')] },
      { label: 'Width', exercises: [P('pullup',4,'6-10'), P('row_cable',4,'12'), P('str_pull',3,'15'), P('rear_delt_fly',3,'15')] },
      { label: 'Detail', exercises: [P('row_chest',4,'12'), P('row_tbar',3,'10'), P('pullover',3,'12'), P('face_pull',4,'15-20')] },
    ],
    progression: 'Pull with the elbows and pause at the end of every row. Add weight only while the pause holds.',
    milestones: ['Week 4 — heavier rows than week 1', 'Week 8 — a new best row'],
  },
  {
    id: 'chest_spec', name: 'Chest Specialization', cat: 'physique', icon: '🛡',
    weeks: 6, days: 3, requires: ['dumbbells'],
    blurb: 'Flat, incline and a day with more reps.',
    goal: 'More work for the chest than a usual week gives',
    sessions: [
      { label: 'Flat', exercises: [P('bench_db',4,'8-12'), P('cable_fly',3,'12-15'), P('pushup',3,'15'), P('tri_push',3,'12')] },
      { label: 'Incline', exercises: [P('incline_db',4,'10'), P('incline_bb',3,'8'), P('db_fly',3,'12'), P('dips',3,'10')] },
      { label: 'Volume', exercises: [P('machine_press',4,'12'), P('decline_bench',3,'10'), P('cable_fly',4,'15'), P('diamond_pu',3,'12')] },
    ],
    progression: 'Go all the way down on every press and fly. Add a rep before you add weight.',
    milestones: ['Week 3 — more reps than week 1 at the same weights', 'Week 6 — heavier presses than week 1'],
  },
  {
    id: 'stubborn_calves', name: 'Bigger Calves', cat: 'physique', icon: '🐮',
    weeks: 6, days: 3, requires: [],
    blurb: 'Three days a week, standing and seated.',
    goal: 'Stronger calves',
    sessions: [
      { label: 'Standing', exercises: [P('calfr_bb',5,'12-15'), P('calfr_bw',3,'25'), P('farmer',3,'40s')] },
      { label: 'Seated', exercises: [P('seated_calf',5,'15-20'), P('calfr_bw',4,'30'), P('boxjump',3,'8')] },
      { label: 'Mixed', exercises: [P('calfr_bb',4,'10'), P('seated_calf',4,'20'), P('jump_sq',3,'12'), P('calfr_bw',3,'30')] },
    ],
    progression: 'Two seconds down, a stretch at the bottom and a second at the top. Add weight only when every rep looks like that.',
    milestones: ['Week 3 — every rep all the way down', 'Week 6 — heavier raises than week 1'],
  },
  {
    id: 'visible_abs', name: 'Visible Abs', cat: 'physique', icon: '🧊',
    weeks: 8, days: 4, requires: [],
    blurb: 'The core trained like any other muscle, with two full-body days.',
    goal: 'A stronger middle',
    sessions: [
      { label: 'Core Strength', exercises: [P('ab_wheel',4,'10-12'), P('hollow',4,'30s'), P('legraise',4,'12-15'), P('pallof',3,'12')] },
      { label: 'Full Body', exercises: [P('squat_db',4,'12'), P('row_db',4,'12'), P('ohp_db',3,'12'), P('plank',3,'60s')] },
      { label: 'Obliques', exercises: [P('russian',4,'20'), P('side_plank',4,'40s'), P('wood_chop',3,'15'), P('v_up',3,'15')] },
      { label: 'Conditioning', exercises: [P('mtn_climber',4,'40s'), P('burpee',4,'12'), P('crunch',4,'25'), P('hollow',3,'40s')] },
    ],
    progression: 'Add reps, then weight or a harder version. Seeing your abs is mostly about body fat, which is decided by food, not by these exercises.',
    milestones: ['Week 4 — every hold for its full time', 'Week 8 — a harder version of at least one exercise'],
  },
  {
    id: 'bigger_legs', name: 'Bigger Legs', cat: 'physique', icon: '🦵',
    weeks: 8, days: 3, requires: ['dumbbells'],
    blurb: 'Mostly thighs, with dumbbells, and enough hamstring work beside them.',
    goal: 'Stronger, fuller thighs',
    sessions: [
      { label: 'Quad Strength', exercises: [P('squat_db',4,'8-10'), P('wg_front_foot_elevated_split_squat',3,'8-10/side'), P('rdl_db',3,'10'), P('calfr_bw',3,'12-15')] },
      { label: 'Quad Volume', exercises: [P('wg_heel_elevated_goblet_squat',4,'10-12'), P('bss',3,'10-12/side'), P('stepup',3,'12/side'), P('wg_wall_sit',3,'45s')] },
      { label: 'Legs + Posterior', exercises: [P('lunge_db',3,'12/side'), P('wg_dumbbell_lateral_lunge',3,'10/side'), P('nordic_curl',3,'4-6'), P('wg_cossack_squat',2,'8/side')] },
    ],
    progression: 'Raise your heels, sit all the way down and take three seconds doing it. Add a rep each time, and a dumbbell size when every set reaches the top.',
    milestones: ['Week 4 — more reps than week 1 at the same weights', 'Week 8 — heavier goblet squats than week 1'],
  },
  {
    id: 'boulder_shoulders', name: 'Boulder Shoulders', cat: 'physique', icon: '🪨',
    weeks: 6, days: 3, requires: ['dumbbells'],
    blurb: 'Presses, then a lot of light raises to the side and rear.',
    goal: 'Stronger, rounder shoulders',
    sessions: [
      { label: 'Press', exercises: [P('ohp_db',4,'6-10'), P('arnold_press',3,'10-12'), P('lat_raise',4,'12-15'), P('rear_delt_fly',3,'15')] },
      { label: 'Side Delts', exercises: [P('lat_raise',5,'15-20'), P('wgr_1227',3,'12'), P('pike_pu',3,'8-12'), P('front_raise',2,'12')] },
      { label: 'Rear + Health', exercises: [P('ohp_db',3,'10-12'), P('fx_Seated_Bent_Over_Rear_Delt_Raise',4,'15'), P('wg_prone_y_raise',3,'12'), P('lat_raise',3,'12')] },
    ],
    progression: 'Keep the raises strict and add reps to them. Add weight to the presses.',
    milestones: ['Week 3 — raises with no swing', 'Week 6 — a heavier press than week 1'],
  },

  // ── EVENT PREP (more) ─────────────────────────────────────────────────────
  {
    id: 'murph_prep', name: 'Murph Prep', cat: 'event', icon: '🇺🇸',
    weeks: 8, days: 4, requires: ['pull_up_bar'],
    blurb: 'One mile, 100 pull-ups, 200 push-ups, 300 squats, one more mile.',
    goal: 'Finish Murph',
    sessions: [
      { label: 'Pull Volume', exercises: [P('pullup',10,'5'), P('inverted_row',4,'12'), P('curl_db',3,'12')] },
      { label: 'Push Volume', exercises: [P('pushup',10,'15'), P('dips',4,'10'), P('tri_push',3,'15')] },
      { label: 'Squat Volume', exercises: [P('squat_bw',10,'25'), P('lunge_bw',4,'20'), P('calfr_bw',3,'25')] },
      { label: 'Partitioned Sim', exercises: [P('pullup',5,'5'), P('pushup',5,'10'), P('squat_bw',5,'15'), P('burpee',3,'10')] },
    ],
    progression: 'Break it up: 5 pull-ups, 10 push-ups, 15 squats, again and again. Stop each set with two left. There is no running here, so add two easy runs a week.',
    milestones: ['Week 4 — half of it', 'Week 8 — all of it'],
  },
  {
    id: 'obstacle_race', name: 'Obstacle Race Prep', cat: 'event', icon: '🧗',
    weeks: 8, days: 4, requires: [],
    blurb: 'Grip, carries, burpees and legs.',
    goal: 'Finish an obstacle race',
    sessions: [
      { label: 'Grip + Pull', exercises: [P('pullup',4,'6-10'), P('farmer',5,'45s'), P('inverted_row',3,'12'), P('wrist_curl',3,'15')] },
      { label: 'Carry + Legs', exercises: [P('stepup',4,'15'), P('lunge_db',3,'16'), P('kb_swing',4,'20'), P('calfr_bw',3,'25')] },
      { label: 'Conditioning', exercises: [P('burpee',6,'12'), P('mtn_climber',4,'40s'), P('jump_sq',4,'12'), P('plank',3,'60s')] },
      { label: 'Full Body', exercises: [P('squat_bw',4,'25'), P('pushup',4,'20'), P('row_db',3,'12'), P('hollow',3,'30s')] },
    ],
    progression: 'Get used to burpees in long sets, and train your grip when it is already tired. Add two runs a week, close to the length of your race by the end.',
    milestones: ['Week 4 — every carry for its full time', 'Week 8 — ready to race'],
  },
  {
    id: 'ruck_prep', name: 'Ruck March Prep', cat: 'event', icon: '🎒',
    weeks: 6, days: 3, requires: [],
    blurb: 'Legs, back and shoulders for carrying a load a long way.',
    goal: 'A long march with a load',
    sessions: [
      { label: 'Load Bearing', exercises: [P('farmer',5,'60s'), P('stepup',4,'15'), P('shrug_db',3,'15'), P('plank',3,'60s')] },
      { label: 'Legs', exercises: [P('squat_bb',4,'10'), P('lunge_db',4,'16'), P('calfr_bb',4,'20'), P('legcurl',3,'12')] },
      { label: 'Back + Core', exercises: [P('deadlift',4,'6'), P('row_bb',3,'10'), P('side_plank',3,'45s'), P('deadbug',3,'12')] },
    ],
    progression: 'Go for one march a week and add a little distance or a little weight, never both. Wear the boots you will use.',
    milestones: ['Week 3 — a march of one hour', 'Week 6 — your longest march yet'],
  },
  {
    id: 'vertical_jump', name: 'Vertical Jump', cat: 'event', icon: '🏀',
    weeks: 8, days: 3, requires: [],
    blurb: 'Strong legs first, then use them fast.',
    goal: 'A higher jump',
    sessions: [
      { label: 'Strength', exercises: [P('squat_bb',5,'5'), P('rdl_bb',3,'8'), P('calfr_bb',4,'12'), P('plank',3,'45s')] },
      { label: 'Plyometric', exercises: [P('boxjump',6,'5'), P('jump_sq',5,'8'), P('lunge_bw',3,'16'), P('hollow',3,'30s')] },
      { label: 'Single Leg', exercises: [P('bss',4,'10'), P('stepup',4,'12'), P('legcurl',3,'12'), P('calfr_bw',4,'25')] },
    ],
    progression: 'Jump when you are fresh and stop when the height drops. Land quietly. Measure against a wall in week 1 and week 8.',
    milestones: ['Week 1 — your starting height', 'Week 8 — measure again'],
  },
  {
    id: 'sprint_speed', name: 'Sprint Speed', cat: 'event', icon: '💨',
    weeks: 6, days: 3, requires: [],
    blurb: 'Hamstrings, hips and jumps, for a faster short run.',
    goal: 'A faster sprint',
    sessions: [
      { label: 'Posterior', exercises: [P('rdl_bb',4,'8'), P('nordic_curl',3,'6'), P('hipthrust_bb',4,'10'), P('calfr_bb',3,'15')] },
      { label: 'Power', exercises: [P('jump_sq',5,'6'), P('boxjump',5,'5'), P('bss',3,'10'), P('pallof',3,'12')] },
      { label: 'Core + Hips', exercises: [P('deadbug',4,'12'), P('side_plank',3,'40s'), P('glute_kickback',3,'15'), P('hip_abduction',3,'20')] },
    ],
    progression: 'Sprint on fresh legs before lifting, with a full rest between runs. The Nordic curls are there because strong hamstrings are hurt less often.',
    milestones: ['Week 1 — your starting time', 'Week 6 — time it again'],
  },
  {
    id: 'boxing_cond', name: 'Boxing Conditioning', cat: 'event', icon: '🥊',
    weeks: 6, days: 4, requires: [],
    blurb: 'Turning power, shoulders that last, and hard intervals.',
    goal: 'Strong to the last round',
    sessions: [
      { label: 'Power', exercises: [P('wood_chop',4,'15'), P('kb_swing',5,'20'), P('pushpress',4,'8'), P('russian',3,'20')] },
      { label: 'Shoulders', exercises: [P('lat_raise',5,'20'), P('front_raise',3,'15'), P('ohp_db',3,'12'), P('face_pull',3,'20')] },
      { label: 'Conditioning', exercises: [P('burpee',6,'10'), P('mtn_climber',5,'40s'), P('jump_sq',4,'15')] },
      { label: 'Core + Neck', exercises: [P('plank',4,'60s'), P('side_plank',3,'45s'), P('hollow',3,'40s'), P('shrug_db',3,'15')] },
    ],
    progression: 'Use the interval timer for rounds: three minutes on, one off. Add a round before you add speed.',
    milestones: ['Week 2 — 6 rounds', 'Week 6 — 9 rounds'],
  },

  // ── HEALTH (more) ─────────────────────────────────────────────────────────
  {
    id: 'over_50', name: 'Strong Over 50', cat: 'health', icon: '🌟',
    weeks: 8, days: 3, requires: ['dumbbells'],
    blurb: 'Strength and balance, two or three sets at a time.',
    goal: 'Stronger and steadier',
    sessions: [
      { label: 'Full Body A', exercises: [P('squat_db',3,'10-12'), P('bench_db',3,'10'), P('row_db',3,'12'), P('plank',3,'30s')] },
      { label: 'Balance + Hips', exercises: [P('stepup',3,'12'), P('hipthrust_bw',3,'15'), P('calfr_bw',3,'20'), P('side_plank',3,'25s')] },
      { label: 'Full Body B', exercises: [P('rdl_db',3,'10'), P('ohp_db',3,'10'), P('lat_pull',3,'12'), P('deadbug',3,'12')] },
    ],
    progression: 'Leave two reps in every set and add weight slowly. Practise standing on one leg on the days between.',
    milestones: ['Week 4 — all twelve sessions', 'Week 8 — heavier than week 1 on every main lift'],
  },
  {
    id: 'no_gym', name: 'No Gym, No Excuses', cat: 'health', icon: '🏠',
    weeks: 4, days: 4, requires: [],
    blurb: 'Four weeks at home. You need a bar or a sturdy table for the rows.',
    goal: 'Stay strong at home',
    sessions: [
      { label: 'Push', exercises: [P('pushup',4,'12-20'), P('pike_pu',3,'10'), P('diamond_pu',3,'10'), P('plank',3,'45s')] },
      { label: 'Legs', exercises: [P('squat_bw',4,'25'), P('lunge_bw',4,'20'), P('hipthrust_bw',3,'20'), P('calfr_bw',4,'25')] },
      { label: 'Pull + Core', exercises: [P('inverted_row',4,'10'), P('hollow',3,'30s'), P('v_up',3,'15'), P('side_plank',3,'30s')] },
      { label: 'Conditioning', exercises: [P('burpee',5,'12'), P('mtn_climber',4,'40s'), P('jump_sq',4,'15'), P('deadbug',3,'12')] },
    ],
    progression: 'When the reps get easy, take three seconds on the way down, or take the harder version the app offers.',
    milestones: ['Week 2 — eight sessions', 'Week 4 — more reps than week 1 on every exercise'],
  },
  {
    id: 'hotel_20', name: 'Hotel Room 20', cat: 'health', icon: '🧳',
    weeks: 4, days: 4, requires: [],
    blurb: 'Short sessions with no equipment, for weeks away.',
    goal: 'Keep training while you travel',
    sessions: [
      { label: 'Quick Push', exercises: [P('pushup',4,'15'), P('pike_pu',3,'10'), P('plank',3,'45s')] },
      { label: 'Quick Legs', exercises: [P('squat_bw',4,'25'), P('lunge_bw',3,'20'), P('calfr_bw',3,'25')] },
      { label: 'Quick Core', exercises: [P('hollow',4,'30s'), P('russian',3,'20'), P('side_plank',3,'30s'), P('deadbug',3,'12')] },
      { label: 'Quick Burn', exercises: [P('burpee',5,'10'), P('mtn_climber',4,'30s'), P('jump_sq',3,'15')] },
    ],
    progression: 'Keep moving and rest only as much as you need. If there is time for half of it, do half.',
    milestones: ['Week 1 — four sessions', 'Week 4 — sixteen sessions'],
  },
  {
    id: 'knee_friendly', name: 'Knee-Friendly Legs', cat: 'health', icon: '🦵',
    weeks: 6, days: 3, requires: [],
    blurb: 'Hips and hamstrings first, and knees that bend only as far as they like.',
    goal: 'Strong legs without deep knee bends',
    sessions: [
      { label: 'Hinge', exercises: [P('rdl_db',4,'12'), P('hipthrust_bw',4,'15'), P('legcurl',3,'12-15'), P('calfr_bw',3,'20')] },
      { label: 'Controlled', exercises: [P('legpress',4,'12'), P('leg_ext',3,'15'), P('glute_kickback',3,'15'), P('side_plank',3,'30s')] },
      { label: 'Stability', exercises: [P('stepup',3,'12'), P('hip_abduction',4,'20'), P('deadbug',3,'12'), P('calfr_bw',4,'25')] },
    ],
    progression: 'Stay in the range that does not hurt. If a knee is sore, tell the app and it will leave out what leans on it. One that swells or locks is for a doctor.',
    milestones: ['Week 3 — every session done in comfort', 'Week 6 — a heavier leg press than week 1'],
  },
  {
    id: 'shoulder_health', name: 'Shoulder Health', cat: 'health', icon: '🩹',
    weeks: 6, days: 3, requires: ['resistance_bands'],
    blurb: 'Rear shoulders, upper back and light presses.',
    goal: 'Stronger shoulders all the way round',
    sessions: [
      { label: 'Cuff', exercises: [P('face_pull',4,'20'), P('band_pull_apart',4,'20'), P('rear_delt_fly',3,'15'), P('band_lat_raise',3,'15')] },
      { label: 'Scapular', exercises: [P('inverted_row',4,'10'), P('str_pull',3,'15'), P('shrug_db',3,'15'), P('plank',3,'45s')] },
      { label: 'Overhead', exercises: [P('ohp_db',3,'12'), P('lat_raise',3,'15'), P('face_pull',3,'20'), P('band_pull_apart',3,'25')] },
    ],
    progression: 'Light weights and many reps. Leave out anything that pinches. Pain that stays for weeks is for a doctor or physio.',
    milestones: ['Week 3 — more reps than week 1 at the same weights', 'Week 6 — a heavier press than week 1'],
  },
];

// Plans a person made (state.myPlans), in the shape of the ones here, so they
// run through the same page, logger and progress.
let OWN = [];
const asProgram = (p) => ({ id: p.id, own: true, name: p.name, cat: 'own', icon: '📋', weeks: p.weeks, days: p.days.length, requires: [], blurb: '', goal: '',
  sessions: p.days.map((d) => ({ label: d.label, exercises: d.exercises.map((e) => ({ ...e })) })).filter((d) => d.exercises.length), overload: p.progress, deloadEvery: p.easyEvery || 0, restSeconds: p.rest,
  schedule: '', progression: p.progress === 'linear' ? 'Add weight each time you hit your reps.' : 'Add reps until you reach the top of the range, then add weight.', milestones: [] });
export const setOwnPlans = (plans) => { OWN = (plans || []).map(asProgram).filter((p) => p.sessions.length); };
export const getProgram = (id) => OWN.find(p => p.id === id) || PROGRAMS.find(p => p.id === id) || null;
export const programsByCategory = (cat) => PROGRAMS.filter(p => p.cat === cat);

// ═══════════════════════════════════════════
//   CHALLENGES — short, daily, tick-off-able. The fun end of training.
//   Each has a fixed number of days and a target that escalates.
// ═══════════════════════════════════════════
export const CHALLENGES = [
  {
    id: 'pushup_30', name: '30-Day Push-Up', icon: '💥', days: 30, exId: 'pushup',
    blurb: 'Every day, one set to near-failure. Watch the number climb.',
    unit: 'reps', target: (d) => 10 + Math.floor(d * 1.6),
    reward: 'Iron Chest',
  },
  {
    id: 'plank_ladder', name: 'Plank Ladder', icon: '🪜', days: 21, exId: 'plank',
    blurb: 'Hold a plank a little longer every single day for three weeks.',
    unit: 'seconds', target: (d) => 30 + d * 5,
    reward: 'Unbreakable Core',
  },
  {
    id: 'squat_century', name: 'Squat Century', icon: '🦵', days: 14, exId: 'squat_bw',
    blurb: 'Build to 100 bodyweight squats in a day. Split them however you like.',
    unit: 'reps', target: (d) => 30 + Math.round(d * 5.4),
    reward: 'Legs of Steel',
  },
  {
    id: 'burpee_blitz', name: 'Burpee Blitz', icon: '🔥', days: 10, exId: 'burpee',
    blurb: 'Ten days, ten more burpees each day. Brutal and brief.',
    unit: 'reps', target: (d) => 10 + d * 5,
    reward: 'Furnace Lungs',
  },
  {
    id: 'pullup_grind', name: 'Pull-Up Grind', icon: '🎯', days: 21, exId: 'pullup',
    blurb: 'Greasing the groove — daily submaximal pull-up volume.',
    unit: 'reps', target: (d) => 5 + Math.floor(d * 0.9),
    reward: 'Bar Master',
  },
  {
    id: 'hollow_hold', name: 'Hollow Hold', icon: '🧊', days: 14, exId: 'hollow',
    blurb: 'The hardest 60 seconds in calisthenics, built one day at a time.',
    unit: 'seconds', target: (d) => 20 + Math.round(d * 2.9),
    reward: 'Iron Midsection',
  },
  {
    id: 'walk_streak', name: 'Daily Movement', icon: '🚶', days: 30, exId: null,
    blurb: 'Move every day — a walk, a session, anything. Just do not break it.',
    unit: 'days moved', target: () => 1,
    reward: 'Consistency Forged',
  },
  {
    id: 'carry_week', name: "Farmer's Week", icon: '🤝', days: 7, exId: 'farmer',
    blurb: 'Heavy carries daily. Your grip will hate you, then thank you.',
    unit: 'seconds', target: (d) => 30 + d * 10,
    reward: 'Vice Grip',
  },
  {
    id: 'dip_dive', name: 'Dip Dive', icon: '⬇', days: 14, exId: 'dips',
    blurb: 'Daily dips, climbing steadily. Triceps and chest, no equipment fuss.',
    unit: 'reps', target: (d) => 5 + Math.round(d * 1.9),
    reward: 'Locked Out',
  },
  {
    id: 'lunge_march', name: 'Lunge March', icon: '🚶', days: 21, exId: 'lunge_bw',
    blurb: 'Walking lunges every day — legs and balance, one step at a time.',
    unit: 'reps', target: (d) => 20 + d * 2,
    reward: 'Ironclad Legs',
  },
  {
    id: 'row_streak', name: 'Row Streak', icon: '🚣', days: 14, exId: 'inverted_row',
    blurb: 'Daily rows to balance out all that pressing. Your posture will thank you.',
    unit: 'reps', target: (d) => 12 + Math.round(d * 1.7),
    reward: 'Balanced Frame',
  },
  {
    id: 'calf_climb', name: 'Calf Climb', icon: '🐮', days: 21, exId: 'calfr_bw',
    blurb: 'The muscle everyone skips, trained every single day for three weeks.',
    unit: 'reps', target: (d) => 25 + d * 3,
    reward: 'No Skipped Days',
  },
  {
    id: 'core_28', name: 'Core 28', icon: '⚙', days: 28, exId: 'crunch',
    blurb: 'Four weeks of daily core work. Small doses, big compound effect.',
    unit: 'reps', target: (d) => 20 + Math.round(d * 2.1),
    reward: 'Solid Middle',
  },
  {
    id: 'kb_swing_14', name: 'Swing Fortnight', icon: '🔔', days: 14, exId: 'kb_swing',
    blurb: 'Kettlebell swings daily — the most efficient posterior-chain hit there is.',
    unit: 'reps', target: (d) => 30 + Math.round(d * 5.4),
    reward: 'Hip Engine',
  },
  {
    id: 'mountain_10', name: 'Mountain Ten', icon: '⛰', days: 10, exId: 'mtn_climber',
    blurb: 'Ten days of mountain climbers. Short, sharp, and it will find your lungs.',
    unit: 'seconds', target: (d) => 30 + d * 8,
    reward: 'Engine Built',
  },
  {
    id: 'side_plank_14', name: 'Side Plank Duel', icon: '📐', days: 14, exId: 'side_plank',
    blurb: 'Both sides, every day. The obliques nobody trains until their back hurts.',
    unit: 'seconds per side', target: (d) => 20 + Math.round(d * 2.7),
    reward: 'Armoured Obliques',
  },
  {
    id: 'stretch_21', name: 'Daily Mobility', icon: '🧘', days: 21, exId: null,
    blurb: 'Five minutes of stretching a day. The least glamorous habit that changes most.',
    unit: 'session', target: () => 1,
    reward: 'Freed Up',
  },
  {
    id: 'wall_sit_14', name: 'Wall Sit Wager', icon: '🧱', days: 14, exId: 'wg_wall_sit',
    blurb: 'One wall sit a day, longer each time. Simple, and it burns.',
    unit: 'seconds', target: (d) => 30 + Math.round(d * 4.6),
    reward: 'Quads of Stone',
  },
];

export const getChallenge = (id) => CHALLENGES.find(c => c.id === id) || null;
