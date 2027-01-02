// ═══════════════════════════════════════════
//   FITNESS FORGE — Every challenge there is
//   CHALLENGES: a little every day. FEATS: a few minutes, right now, with a
//   best to beat. TOTALS: a big number that fills from the log by itself.
//   Names, words and mixes are this app's own. How much each asks for is a
//   judgement. Ids are kept in saves and links: never change one.
// ═══════════════════════════════════════════

// ── EVERY DAY ───────────────────────────────────────────────────────────────
// A fixed number of days and an amount that climbs, sized to the person by engine/challenge.js.
export const CHALLENGES = [
  {
    id: 'pushup_30', name: '30-Day Push-Up', icon: '💥', days: 30, exId: 'pushup',
    blurb: 'Push-ups every day for a month, in small sets.',
    unit: 'reps', target: (d) => 10 + Math.floor(d * 1.6),
    reward: 'Iron Chest',
  },
  {
    id: 'plank_ladder', name: 'Plank Ladder', icon: '🪜', days: 21, exId: 'plank',
    blurb: 'Hold a plank a little longer each day for three weeks.',
    unit: 'seconds', target: (d) => 30 + d * 5,
    reward: 'Unbreakable Core',
  },
  {
    id: 'squat_century', name: 'Squat Fortnight', icon: '🦵', days: 14, exId: 'squat_bw',
    blurb: 'Bodyweight squats every day for two weeks, split however you like.',
    unit: 'reps', target: (d) => 30 + Math.round(d * 5.4),
    reward: 'Legs of Steel',
  },
  {
    id: 'burpee_blitz', name: 'Burpee Blitz', icon: '🔥', days: 10, exId: 'burpee',
    blurb: 'Ten days of burpees, a few more each day. Short and hard.',
    unit: 'reps', target: (d) => 10 + d * 5,
    reward: 'Furnace Lungs',
  },
  {
    id: 'pullup_grind', name: 'Pull-Up Grind', icon: '🎯', days: 21, exId: 'pullup',
    blurb: 'A few pull-ups at a time, well short of your limit, every day.',
    unit: 'reps', target: (d) => 5 + Math.floor(d * 0.9),
    reward: 'Bar Master',
  },
  {
    id: 'hollow_hold', name: 'Hollow Hold', icon: '🧊', days: 14, exId: 'hollow',
    blurb: 'Back flat, arms and legs off the floor, a little longer each day.',
    unit: 'seconds', target: (d) => 20 + Math.round(d * 2.9),
    reward: 'Iron Midsection',
  },
  {
    id: 'walk_streak', name: 'Daily Movement', icon: '🚶', days: 30, exId: null,
    blurb: 'Move on thirty days: a walk, a workout, a match, anything.',
    unit: 'days moved', target: () => 1,
    reward: 'Consistency Forged',
  },
  {
    id: 'carry_week', name: "Farmer's Week", icon: '🤝', days: 7, exId: 'farmer',
    blurb: 'Pick up something heavy and walk with it, every day for a week.',
    unit: 'seconds', target: (d) => 30 + d * 10,
    reward: 'Vice Grip',
  },
  {
    id: 'dip_dive', name: 'Dip Dive', icon: '⬇', days: 14, exId: 'dips',
    blurb: 'Dips every day for two weeks, in as many sets as you need.',
    unit: 'reps', target: (d) => 5 + Math.round(d * 1.9),
    reward: 'Locked Out',
  },
  {
    id: 'lunge_march', name: 'Lunge March', icon: '🚶', days: 21, exId: 'lunge_bw',
    blurb: 'Lunges every day for three weeks. Count both legs.',
    unit: 'reps', target: (d) => 20 + d * 2,
    reward: 'Ironclad Legs',
  },
  {
    id: 'row_streak', name: 'Row Streak', icon: '🚣', days: 14, exId: 'inverted_row',
    blurb: 'Rows every day, the pull that goes with all that pressing.',
    unit: 'reps', target: (d) => 12 + Math.round(d * 1.7),
    reward: 'Balanced Frame',
  },
  {
    id: 'calf_climb', name: 'Calf Climb', icon: '🐮', days: 21, exId: 'calfr_bw',
    blurb: 'Calf raises every day for three weeks. Count both legs.',
    unit: 'reps', target: (d) => 25 + d * 3,
    reward: 'No Skipped Days',
  },
  {
    id: 'core_28', name: 'Core 28', icon: '⚙', days: 28, exId: 'crunch',
    blurb: 'Four weeks of crunches in small doses.',
    unit: 'reps', target: (d) => 20 + Math.round(d * 2.1),
    reward: 'Solid Middle',
  },
  {
    id: 'kb_swing_14', name: 'Swing Fortnight', icon: '🔔', days: 14, exId: 'kb_swing',
    blurb: 'Kettlebell swings every day for two weeks, with a weight you can swing well.',
    unit: 'reps', target: (d) => 30 + Math.round(d * 5.4),
    reward: 'Hip Engine',
  },
  {
    id: 'mountain_10', name: 'Mountain Ten', icon: '⛰', days: 10, exId: 'mtn_climber',
    blurb: 'Ten days of mountain climbers. It will find your lungs.',
    unit: 'seconds', target: (d) => 30 + d * 8,
    reward: 'Engine Built',
  },
  {
    id: 'side_plank_14', name: 'Side Plank Fortnight', icon: '📐', days: 14, exId: 'side_plank',
    blurb: 'Both sides every day, a little longer each time.',
    unit: 'seconds per side', target: (d) => 20 + Math.round(d * 2.7),
    reward: 'Armoured Obliques',
  },
  {
    id: 'stretch_21', name: 'Daily Mobility', icon: '🧘', days: 21, exId: null,
    blurb: 'A few minutes of stretching on twenty-one days.',
    unit: 'session', target: () => 1,
    reward: 'Freed Up',
  },
  {
    id: 'wall_sit_14', name: 'Wall Sit', icon: '🧱', days: 14, exId: 'wg_wall_sit',
    blurb: 'Back to the wall, thighs level, a little longer each day.',
    unit: 'seconds', target: (d) => 30 + Math.round(d * 4.6),
    reward: 'Quads of Stone',
  },
  // v3.130
  { id: 'glute_21', name: 'Bridge Builder', icon: '🍑', days: 21, exId: 'hipthrust_bw', unit: 'reps', target: (d) => 20 + d * 3, reward: 'Keystone',
    blurb: 'Glute bridges on the floor, squeezing at the top of each.' },
  { id: 'jacks_30', name: 'A Month of Jacks', icon: '⭐', days: 30, exId: 'wg_jumping_jack', unit: 'reps', target: (d) => 25 + d * 4, reward: 'Lit Up',
    blurb: 'Jumping jacks every day. Good in the morning, before you have time to argue.' },
  { id: 'hang_21', name: 'Hang Time', icon: '🎯', days: 21, exId: 'wg_dead_hang', unit: 'seconds', target: (d) => 20 + Math.round(d * 2.5), reward: 'Still Hanging',
    blurb: 'Hang from a bar, a little longer each day. That is the whole thing.' },
  { id: 'rope_14', name: 'Skip to It', icon: '🔄', days: 14, exId: 'fx_Rope_Jumping', unit: 'seconds', target: (d) => 20 + d * 4, reward: 'Light Feet',
    blurb: 'Two weeks with a jump rope. Tripping counts as a breather.' },
  { id: 'situp_21', name: 'Up and At It', icon: '🌅', days: 21, exId: 'fx_Sit_Up', unit: 'reps', target: (d) => 15 + d * 2, reward: 'Early Riser',
    blurb: 'Sit-ups for three weeks, straight up and slowly down.' },
  { id: 'diamond_14', name: 'Diamond Fortnight', icon: '💍', days: 14, exId: 'diamond_pu', unit: 'reps', target: (d) => 6 + d, reward: 'Diamond Cut',
    blurb: 'Push-ups with the hands close together. Small numbers, honest ones.' },
  { id: 'pike_14', name: 'Hips High', icon: '🔺', days: 14, exId: 'pike_pu', unit: 'reps', target: (d) => 6 + d, reward: 'Peak Form',
    blurb: "Pike push-ups, the floor's answer to an overhead press." },
  { id: 'deadbug_14', name: 'Slow Bug', icon: '🐞', days: 14, exId: 'deadbug', unit: 'reps', target: (d) => 12 + d * 2, reward: 'Dead Calm',
    blurb: 'Dead bugs, done as slowly as you can stand. Count both sides.' },
  { id: 'skater_10', name: 'Ten Days on Ice', icon: '🧊', days: 10, exId: 'wg_skater_hop', unit: 'reps', target: (d) => 20 + d * 5, reward: 'Glider',
    blurb: 'Skater hops from side to side. No ice needed.' },
  { id: 'super_14', name: 'Take Off', icon: '🦸', days: 14, exId: 'wg_superman_hold', unit: 'seconds', target: (d) => 20 + d * 3, reward: 'Airborne',
    blurb: 'Lie on your front, lift arms and legs, and hold it there.' },
  { id: 'bear_10', name: 'Ten Days a Bear', icon: '🛡', days: 10, exId: 'wg_bear_plank', unit: 'seconds', target: (d) => 20 + d * 5, reward: 'Bear With Me',
    blurb: 'Hands and toes, knees just off the floor, and stay.' },
  { id: 'knees_10', name: 'Knees Up', icon: '🏃', days: 10, exId: 'wg_high_knees', unit: 'reps', target: (d) => 40 + d * 10, reward: 'High Stepper',
    blurb: 'High knees on the spot. Count both legs, and mind the neighbours.' },
  { id: 'step_21', name: 'Up the Step', icon: '🪜', days: 21, exId: 'stepup', unit: 'reps', target: (d) => 20 + d * 3, reward: 'One Step Ahead',
    blurb: 'One sturdy step, up and down, for three weeks. Count both legs.' },
  { id: 'curl_28', name: 'Sleeve Month', icon: '💪', days: 28, exId: 'curl_db', unit: 'reps', target: (d) => 15 + Math.round(d * 1.4), reward: 'Tight Sleeves',
    blurb: 'Dumbbell curls every day, with a weight you can lift cleanly.' },
  { id: 'apart_30', name: 'Pull Yourself Apart', icon: '🎗', days: 30, exId: 'band_pull_apart', unit: 'reps', target: (d) => 15 + Math.round(d * 1.5), reward: 'Opened Up',
    blurb: 'Thirty days of band pull-aparts, for a back that sits all day.' },
  { id: 'tap_14', name: 'Tap, Tap', icon: '🤛', days: 14, exId: 'wg_plank_shoulder_tap', unit: 'reps', target: (d) => 16 + d * 3, reward: 'Steady Hands',
    blurb: 'Shoulder taps in a plank, hips as still as you can. Count both hands.' },
  { id: 'bike_21', name: 'Ride Nowhere', icon: '🚴', days: 21, exId: 'wg_bicycle_crunch', unit: 'reps', target: (d) => 20 + d * 3, reward: 'Long Rider',
    blurb: 'Bicycle crunches for three weeks. You will not get anywhere.' },
  { id: 'side_14', name: 'Sideways', icon: '🔀', days: 14, exId: 'wg_lateral_lunge', unit: 'reps', target: (d) => 12 + d * 2, reward: 'Sidestepper',
    blurb: 'Lunges to the side, the way nobody walks. Count both legs.' },
  { id: 'lsit_21', name: 'Off the Floor', icon: '🪑', days: 21, exId: 'l_sit', unit: 'seconds', target: (d) => 8 + d, reward: 'Weightless',
    blurb: 'Press down, lift your seat, legs out in front. Seconds count, even two.' },
  { id: 'kneepush_21', name: 'From the Knees', icon: '🌱', days: 21, exId: 'wg_knee_push_up', unit: 'reps', target: (d) => 10 + d, reward: 'First Strike',
    blurb: 'Push-ups from the knees, for three weeks. A fine place to begin.' },
  { id: 'bird_10', name: 'Point the Way', icon: '🦩', days: 10, exId: 'wg_bird_dog', unit: 'reps', target: (d) => 12 + d * 2, reward: 'True North',
    blurb: 'Opposite arm and leg, slowly out and back. Count both sides.' },
  { id: 'kneeraise_14', name: 'Knees to the Bar', icon: '🧗', days: 14, exId: 'wg_hanging_knee_raise', unit: 'reps', target: (d) => 8 + Math.round(d * 1.4), reward: 'No Swinging',
    blurb: 'Hang from a bar and bring the knees up, without a swing.' },
  { id: 'wall_7', name: 'Wall Week', icon: '🧱', days: 7, exId: 'wg_wall_push_up', unit: 'reps', target: (d) => 15 + d * 5, reward: 'Wallflower',
    blurb: 'Seven days of push-ups against a wall. Any wall will do, even at work.' },
  { id: 'row_week', name: 'Seven Days of Rows', icon: '🚣', days: 7, exId: 'row_db', unit: 'reps', target: (d) => 20 + d * 4, reward: 'Well Pulled',
    blurb: 'A dumbbell, a week of rows. Count both arms.' },
];
export const getChallenge = (id) => CHALLENGES.find((c) => c.id === id) || null;

// ── RIGHT NOW ───────────────────────────────────────────────────────────────
// kind  time    get through it all, quickest wins: `moves` for `rounds`, or `steps`, how many of each move every round
//       amrap   round and round for `mins`, most reps wins
//       max     one move, most in `sec` (0: no clock, one go without a rest)
//       hold    one position, longest wins
//       climb   minute by minute: `by` more each minute, until one is not done in time
//       every   only in one of their own: a move at the start of every minute, in turn, for `mins`
//       call    the phone says down and up, for `sec`; how long you last
export const FEATS = [
  { id: 'hundred_squats', name: 'The Hundred', kind: 'time', moves: [['squat_bw', 10]], rounds: 10, blurb: 'A hundred squats. Nothing else. See how long it takes.' },
  { id: 'ladder_down', name: 'Down the Ladder', kind: 'time', moves: [['pushup', 1], ['squat_bw', 1]], steps: [10, 9, 8, 7, 6, 5, 4, 3, 2, 1], blurb: 'Ten push-ups and ten squats, then nine and nine, all the way down to one.' },
  { id: 'quarters', name: 'Four Quarters', kind: 'time', moves: [['squat_bw', 25], ['fx_Sit_Up', 25], ['wg_jumping_jack', 25], ['lunge_bw', 25]], rounds: 1, blurb: 'Four moves, twenty-five of each, one time through.' },
  { id: 'three_hundred', name: 'Three Hundred', kind: 'time', moves: [['squat_bw', 50], ['wg_jumping_jack', 50], ['mtn_climber', 50], ['hipthrust_bw', 50], ['lunge_bw', 50], ['crunch', 50]], rounds: 1, blurb: 'Six moves, fifty of each. Break them up however you like.' },
  { id: 'fifty_burpees', name: 'Fifty, Sorry', kind: 'time', moves: [['burpee', 10]], rounds: 5, blurb: 'Fifty burpees. We did say sorry.' },
  { id: 'pile_up', name: 'Pile-Up', kind: 'time', moves: [['burpee', 2], ['pushup', 4], ['lunge_bw', 6], ['squat_bw', 8], ['mtn_climber', 10], ['wg_jumping_jack', 12]], pile: true, blurb: 'Round one is one move. Every round adds another, and you start from the top each time.' },
  { id: 'neighbours', name: 'Do Not Wake the Neighbours', kind: 'time', moves: [['hipthrust_bw', 20], ['deadbug', 16], ['crunch', 20], ['wg_bird_dog', 16]], rounds: 3, blurb: 'Three rounds on the floor, without a single thud.' },
  { id: 'hundred_steps', name: 'A Hundred Up', kind: 'time', moves: [['stepup', 20]], rounds: 5, blurb: 'One step, a hundred times. The view does not change.' },
  { id: 'five_by_five', name: 'High Five', kind: 'time', moves: [['pushup', 5], ['squat_bw', 5], ['burpee', 5], ['fx_Sit_Up', 5], ['jump_sq', 5]], rounds: 5, blurb: 'Five moves, five of each, five rounds. Easy to remember, at least.' },
  { id: 'up_and_down', name: 'There and Back', kind: 'time', moves: [['burpee', 1], ['wg_skater_hop', 2]], steps: [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1], blurb: 'Up to six and down again. The way back is always shorter.' },
  { id: 'swing_hundred', name: 'Swing a Hundred', kind: 'time', moves: [['kb_swing', 10]], rounds: 10, blurb: 'A hundred kettlebell swings, put down as often as you need.' },
  { id: 'two_bells', name: 'Pick It Up, Put It Down', kind: 'time', moves: [['squat_db', 8], ['row_db', 8], ['ohp_db', 8], ['rdl_db', 8]], rounds: 4, blurb: 'Four dumbbell moves, four rounds, one weight for all of it. Choose kindly.' },
  { id: 'thirty_pulls', name: 'Thirty, Somehow', kind: 'time', moves: [['pullup', 5]], rounds: 6, blurb: 'Thirty pull-ups, in as many bits as it takes.' },

  { id: 'lucky_seven', name: 'Lucky Seven', kind: 'amrap', mins: 7, moves: [['squat_bw', 7], ['pushup', 7], ['fx_Sit_Up', 7]], blurb: 'Seven minutes, seven of each, round and round.' },
  { id: 'four_eight', name: 'Four, Eight, Sixteen', kind: 'amrap', mins: 4, moves: [['burpee', 4], ['squat_bw', 8], ['wg_jumping_jack', 16]], blurb: 'Four minutes. It sounds short, and for the first one it is.' },
  { id: 'ad_break', name: 'Ad Break', kind: 'amrap', mins: 3, moves: [['wg_jumping_jack', 10], ['pushup', 5], ['lunge_bw', 10]], blurb: 'Three minutes, the length of the adverts. You will be back in time.' },
  { id: 'kettle_on', name: "While the Kettle Boils", kind: 'amrap', mins: 3, moves: [['squat_bw', 10], ['fx_Incline_Push_Up', 8], ['calfr_bw', 12]], blurb: 'Push-ups against the worktop, squats, calf raises. Then tea.' },
  { id: 'ten_tens', name: 'Ten Minutes of Tens', kind: 'amrap', mins: 10, moves: [['squat_bw', 10], ['fx_Sit_Up', 10], ['lunge_bw', 10], ['mtn_climber', 10]], blurb: 'Ten minutes, ten of each. Start slower than you want to.' },
  { id: 'bar_and_floor', name: 'Bar and Floor', kind: 'amrap', mins: 8, moves: [['pullup', 3], ['pushup', 6], ['squat_bw', 9]], blurb: 'Three pulls, six pushes, nine squats, for eight minutes.' },

  { id: 'nose_pushups', name: 'Nose to Phone', kind: 'max', id1: 'pushup', sec: 60, blurb: 'Phone flat on the floor under your face. Every push-up, touch it with your nose: that is how it counts.' },
  { id: 'minute_squats', name: 'Squat Minute', kind: 'max', id1: 'squat_bw', sec: 60, blurb: 'As many squats as fit in sixty seconds.' },
  { id: 'two_min_situps', name: 'Two Minutes Up', kind: 'max', id1: 'fx_Sit_Up', sec: 120, blurb: 'Sit-ups for two minutes. Everyone slows down in the second one.' },
  { id: 'jack_minute', name: 'Jack Attack', kind: 'max', id1: 'wg_jumping_jack', sec: 60, blurb: 'One minute of jumping jacks, flat out.' },
  { id: 'burpee_three', name: 'Three Long Minutes', kind: 'max', id1: 'burpee', sec: 180, blurb: 'Burpees for three minutes. Find a pace and keep it.' },
  { id: 'knees_thirty', name: 'Thirty-Second Sprint', kind: 'max', id1: 'wg_high_knees', sec: 30, blurb: 'High knees as fast as they go. Count one leg only, it is easier.' },
  { id: 'one_go_pushups', name: 'One Breathless Set', kind: 'max', id1: 'pushup', sec: 0, blurb: 'One set of push-ups. It ends when you do.' },
  { id: 'one_go_pullups', name: 'One Trip to the Bar', kind: 'max', id1: 'pullup', sec: 0, blurb: 'One set of pull-ups, from a hang each time.' },

  { id: 'plank_on', name: 'The Long Plank', kind: 'hold', id1: 'plank', blurb: 'The classic. Time slows down after one minute.' },
  { id: 'wall_on', name: 'Invisible Chair', kind: 'hold', id1: 'wg_wall_sit', blurb: 'Back to the wall, thighs level. Pretend there is a chair.' },
  { id: 'hang_on', name: 'Just Hang On', kind: 'hold', id1: 'wg_dead_hang', blurb: 'Hold on to a bar. Do not let go. That is all of it.' },
  { id: 'hollow_on', name: 'Banana', kind: 'hold', id1: 'hollow', blurb: 'Low back pressed down, arms and legs off the floor, shaped like a banana.' },
  { id: 'bear_on', name: 'Statue of a Bear', kind: 'hold', id1: 'wg_bear_plank', blurb: 'Knees a hand above the floor, and not a move.' },
  { id: 'lsit_on', name: 'Floating', kind: 'hold', id1: 'l_sit', blurb: 'Hands down, everything else up. Five seconds is a real score here.' },
  { id: 'super_on', name: 'In Flight', kind: 'hold', id1: 'wg_superman_hold', blurb: 'On your front, arms and legs off the floor. Mind the landing.' },

  { id: 'climb_burpee', name: 'One More Burpee', kind: 'climb', id1: 'burpee', by: 1, blurb: 'One in the first minute, two in the second, three in the third. Until a minute is too short.' },
  { id: 'climb_squat', name: 'Rising Water', kind: 'climb', id1: 'squat_bw', by: 3, blurb: 'Three squats, then six, then nine, one batch a minute. The rests shrink.' },
  { id: 'climb_pushup', name: 'Push Your Luck', kind: 'climb', id1: 'pushup', by: 2, blurb: 'Two push-ups, then four, then six, one batch a minute.' },
  { id: 'climb_pullup', name: 'Minute by Minute', kind: 'climb', id1: 'pullup', by: 1, blurb: 'One pull-up in the first minute, two in the second. You see where this goes.' },

  { id: 'call_squat', name: 'Simon Squats', kind: 'call', id1: 'squat_bw', sec: 150, blurb: 'The phone says down, and you stay there until it says up. It is in no hurry.' },
  { id: 'call_pushup', name: 'Down Means Down', kind: 'call', id1: 'pushup', sec: 90, blurb: 'Push-ups on command. Hold them just above the floor until it lets you up.' },
  { id: 'call_bridge', name: 'Drawbridge', kind: 'call', id1: 'hipthrust_bw', sec: 150, rest: 'down', blurb: 'The bridge goes up when the phone says so, and comes down when it feels like it.' },
];
// The ones someone made, kept in play.own; store.js puts them here (engine/feats.js cleans them).
let OWN = []; export const setOwn = (l) => { OWN = Array.isArray(l) ? l : []; }, ownFeats = () => OWN;
export const getFeat = (id) => FEATS.find((f) => f.id === id) || OWN.find((f) => f.id === id) || null;

// ── BIG TOTALS ──────────────────────────────────────────────────────────────
// `of` is what is counted (engine/feats.js), `sizes` a smaller, a usual and a
// bigger goal. Distances have their own in kilometres.
export const TOTALS = [
  { id: 't_pushups', name: 'A Thousand Push-Ups', of: 'pushups', unit: 'push-ups', days: 30, sizes: [300, 1000, 2000], names: ['Three Hundred Push-Ups', 'A Thousand Push-Ups', 'Two Thousand Push-Ups'], ex: 'pushup', reward: 'Floor Shaker', blurb: 'Any kind counts, in workouts, challenges and games.' },
  { id: 't_squats', name: 'A Thousand Squats', of: 'squats', unit: 'squats', days: 30, sizes: [400, 1000, 2500], names: ['Four Hundred Squats', 'A Thousand Squats', '2,500 Squats'], ex: 'squat_bw', reward: 'Thousand Yard Squat', blurb: 'With a bar, a dumbbell or nothing at all.' },
  { id: 't_pulls', name: 'Two Hundred Pull-Ups', of: 'pulls', unit: 'pull-ups', days: 30, sizes: [50, 200, 400], names: ['Fifty Pull-Ups', 'Two Hundred Pull-Ups', 'Four Hundred Pull-Ups'], ex: 'pullup', reward: 'Chin Over Bar', blurb: 'Pull-ups and chin-ups, helped or not.' },
  { id: 't_lunges', name: 'The Long Lunge', of: 'lunges', unit: 'lunges', days: 30, sizes: [200, 500, 1000], ex: 'lunge_bw', reward: 'Long Strider', blurb: 'Lunges and split squats of any kind.' },
  { id: 't_swings', name: 'Swing Month', of: 'swings', unit: 'swings', days: 30, sizes: [500, 1000, 3000], ex: 'kb_swing', reward: 'Pendulum', blurb: 'Kettlebell swings, a few sets at a time.' },
  { id: 't_holds', name: 'Holding Still for an Hour', of: 'holds', unit: 'minutes', days: 30, sizes: [15, 30, 60], names: ['Fifteen Minutes of Holding Still', 'Half an Hour of Holding Still', 'An Hour of Holding Still'], ex: 'plank', reward: 'Immovable', blurb: 'Planks, hangs, wall sits and every other hold, added up.' },
  { id: 't_volume', name: 'Move a Mountain of Iron', of: 'volume', unit: 'weight', days: 30, sizes: [50000, 100000, 200000], kg: [25000, 50000, 100000], ex: 'deadlift', reward: 'Freight Mover', blurb: 'Everything you lift in a month, weight times reps.' },
  { id: 't_sets', name: 'Count the Sets', of: 'sets', unit: 'sets', days: 30, sizes: [100, 200, 320], ex: 'bench_bb', reward: 'Set for Life', blurb: 'Working sets of anything. Warm-ups do not count.' },
  { id: 't_run', name: 'Run the Month', of: 'run', unit: 'dist', days: 30, sizes: [10, 30, 60], km: [15, 50, 100], icon: 'person-running', reward: 'Road Warrior', blurb: 'Every run counts, outside or on a belt.' },
  { id: 't_walk', name: 'Walk It', of: 'walk', unit: 'dist', days: 30, sizes: [15, 40, 80], km: [25, 60, 120], icon: 'person-walking', reward: 'Wanderer', blurb: 'Walks, hikes and wheelchair pushes, near or far.' },
  { id: 't_ride', name: 'Two Wheels', of: 'ride', unit: 'dist', days: 30, sizes: [50, 120, 300], km: [80, 200, 500], icon: 'person-cycling', reward: 'Free Wheeler', blurb: 'Outside or indoors, all of it adds up.' },
  { id: 't_climb', name: 'Up and Up', of: 'climb', unit: 'height', days: 30, sizes: [3000, 10000, 29032], m: [1000, 3000, 8849], icon: 'mountain-snow', reward: 'Head in the Clouds', blurb: 'The climbing in every ride, run, walk and hike. The biggest one is as high as Everest.' },
  { id: 't_swim', name: 'Lane Month', of: 'swim', unit: 'water', days: 30, sizes: [2000, 6000, 15000], icon: 'person-swimming', reward: 'Amphibian', blurb: 'Every swim you log with its distance, in a pool or out of one.' },
  { id: 't_row', name: 'The Long Pull', of: 'row', unit: 'water', days: 30, sizes: [10000, 30000, 75000], icon: 'sailboat', reward: 'Oarsome', blurb: 'On a rowing machine or on the water, in a workout or on its own.' },
  { id: 't_minutes', name: 'A Thousand Minutes', of: 'minutes', unit: 'minutes', days: 30, sizes: [300, 600, 1000], names: ['Three Hundred Minutes', 'Six Hundred Minutes', 'A Thousand Minutes'], icon: 'timer', reward: 'Time Well Spent', blurb: 'Workouts, runs, matches, walks: every minute you move and log.' },
  { id: 't_days', name: 'Show Up', of: 'days', unit: 'days', days: 30, sizes: [8, 12, 20], icon: 'calendar', reward: 'Present', blurb: 'Days with something on them, however small.' },
  { id: 't_muscles', name: 'Leave Nothing Out', of: 'muscles', unit: 'muscles', days: 7, sizes: [8, 10, 12], icon: 'target', reward: 'Head to Toe', blurb: 'Train that many of the twelve muscles in one week.' },
  { id: 't_new', name: 'Never Done That', of: 'fresh', unit: 'new exercises', days: 30, sizes: [3, 6, 12], icon: 'rocket', reward: 'First Timer', blurb: 'Exercises you have never logged before. Games and stations are full of them.' },
  { id: 't_kinds', name: 'Mixed Bag', of: 'kinds', unit: 'kinds', days: 14, sizes: [3, 4, 5], icon: 'shuffle', reward: 'Jack of All Trades', blurb: 'Different ways to move in two weeks: lifting, running, a walk, a stretch, a match.' },
  { id: 't_early', name: 'Before Eight', of: 'early', unit: 'early workouts', days: 30, sizes: [3, 6, 12], icon: 'sunrise', reward: 'Dawn Breaker', blurb: 'Workouts begun before eight in the morning.' },
  { id: 't_weekends', name: 'Weekend Shift', of: 'weekends', unit: 'weekends', days: 30, sizes: [2, 3, 4], icon: 'calendar', reward: 'Weekender', blurb: 'Weekends with something on them, Saturday or Sunday.' },
  { id: 't_stretch', name: 'Bend, Do Not Break', of: 'stretch', unit: 'stretches', days: 30, sizes: [6, 12, 20], ex: 'fx_Runners_Stretch', reward: 'Bamboo', blurb: 'Stretch routines, from five minutes up.' },
  { id: 't_nights', name: 'Lights Out', of: 'nights', unit: 'nights', days: 14, sizes: [5, 8, 12], icon: 'moon', reward: 'Well Rested', blurb: 'Nights of seven hours or more, over two weeks. The easiest training there is.' },
];
export const getTotal = (id) => TOTALS.find((t) => t.id === id) || null;
