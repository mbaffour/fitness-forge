// ═══════════════════════════════════════════
//   FITNESS FORGE — Goals the coach can build for
//   What someone can pick, the movements that get them there in order, and why.
//   The plan itself is written by engine/coach.js. Every `src` was read at the
//   source; a reason without one is ordinary coaching sense and says no more.
// ═══════════════════════════════════════════

import { SLOTS as SIT } from '../engine/seated.js';

// One finding each, in plain words, with its size where there is one.
const pm = (id) => `https://pubmed.ncbi.nlm.nih.gov/${id}/`;
export const SOURCES = {
  volume:    { t: 'More weekly sets build more muscle, with less added by each extra one. Sets where a muscle only helps count for about half.', by: 'Review of 67 studies', url: pm(41343037) },
  frequency: { t: 'Training a muscle more often makes little difference when the weekly sets are the same.', by: 'Review of 25 studies', url: pm(30558493) },
  keep:      { t: 'Strength and size can be kept for months on about one session a week, as long as the weight stays up. Older adults may need two.', by: 'Review', url: pm(33629972) },
  regain:    { t: 'A ten-week break in the middle cost nothing in the end. What was lost came back quickly.', by: 'Trial, 42 beginners', url: pm(39364857) },
  arms:      { t: 'Upper arms measured about 5% more around after 10 to 12 weeks, on average.', by: 'Trial, 67 young men', url: pm(33426361) },
  thrust:    { t: 'Hip thrusts and squats grew the glutes about equally. Squats grew the thighs more.', by: 'Trial, 34 beginners', url: pm(37877099) },
  depth:     { t: 'Full squats grew the glutes by 6.7% and half squats by 2.2%. Neither did much for the hamstrings.', by: 'Trial, 17 young men', url: pm(31230110) },
  seated:    { t: 'Seated leg curls grew the hamstrings by 14%, lying ones by 9%.', by: 'Trial, 20 adults', url: pm(33009197) },
  overhead:  { t: 'Triceps grew by 20% from overhead extensions and 14% with the arms at the sides.', by: 'Trial, 21 adults', url: pm(35819335) },
  calves:    { t: 'The outer calf grew by 5.6% from standing raises and 2.1% from seated ones.', by: 'Trial, 14 beginners', url: pm(38156065) },
  lateral:   { t: 'Lateral raises with dumbbells or a cable grew the side of the shoulder equally well.', by: 'Trial, trained lifters', url: pm(40692697) },
  incline:   { t: 'Presses on an incline grew the upper chest most.', by: 'Trial, beginners', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7449336/' },
  spot:      { t: 'Training one area does not take fat off that area.', by: 'Review of 13 studies', url: 'https://doi.org/10.5114/hm.2022.110373' },
  jumps:     { t: 'Jump training raised jump height by about 7 to 9%.', by: 'Review of 26 studies', url: pm(17347316) },
  both:      { t: 'Running and lifting together do not cost size or strength. Explosive strength suffers a little, mostly when both are in one session.', by: 'Review of 43 studies', url: pm(34757594) },
  stretch:   { t: 'Stretching gives nearly all it can at about ten minutes a week for a muscle, and the stiffest people gain most.', by: 'Review of 189 studies', url: pm(39614059) },
  couch:     { t: 'Only about a quarter of people finished a nine-week couch to 5K on its fixed schedule.', by: 'Study of one programme', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10487403/' },
  chair:     { t: 'The muscles at the back of the shoulders and between the shoulder blades need work too, to balance all the pushing a chair asks for.', by: 'MSKTC, after spinal cord injury', url: 'https://msktc.org/sci/factsheets/exercise-after-spinal-cord-injury' },
  spike:     { t: 'A run more than 10% longer than the longest of the last month came with clearly more injuries.', by: 'Study of 5,205 runners', url: pm(40623829) },
};

// A place in a session: exercises that can fill it, best first, and why it is
// there. The first one the person has the kit for is used.
// `small` can close any day; `src` names the finding behind it.
const S = (why, reps, ids, more = {}) => ({ why, reps, ids, ...more });
export const SLOTS = {
  // glutes, hamstrings, quads, calves
  thrust:   S('Hardest at the top, and it leaves the thighs out of it', '8–12', ['hipthrust_bb', 'wg_dumbbell_hip_thrust', 'fx_Single_Leg_Glute_Bridge', 'hipthrust_bw'], { src: 'thrust' }),
  bridge1:  S('One side at a time, so neither hides behind the other', '10–15', ['fx_Single_Leg_Glute_Bridge', 'hipthrust_bw'], { small: true }),
  squat:    S('Go as deep as you can control. Depth is what grows the glutes', '6–10', ['squat_bb', 'legpress', 'squat_db', 'kb_goblet', 'band_squat', 'squat_bw'], { src: 'depth', easy: ['legpress', 'squat_db', 'kb_goblet', 'band_squat', 'squat_bw'] }),
  quadsq:   S('Heels raised, knees forward: more for the front of the thigh', '8–12', ['wg_heel_elevated_goblet_squat', 'hack_squat', 'legpress', 'kb_goblet', 'squat_bw']),
  split:    S('One leg at a time, and a long stretch for the glutes', '8–12', ['bss', 'fx_Split_Squats', 'lunge_db', 'lunge_bw'], { easy: ['fx_Split_Squats', 'lunge_bw', 'stepup'] }),
  legext:   S('Reaches the part of the thigh that squats leave behind', '10–15', ['leg_ext', 'wg_heel_elevated_goblet_squat', 'lunge_bw']),
  hinge:    S('Loads the back of the legs while they are long', '6–10', ['rdl_bb', 'rdl_db', 'ff_kb_suitcase_deadlift', 'ff_band_good_morning', 'fx_Single_Leg_Glute_Bridge'], { easy: ['rdl_db', 'rdl_bb', 'ff_kb_suitcase_deadlift', 'ff_band_good_morning', 'fx_Single_Leg_Glute_Bridge'] }),
  legcurl:  S('Bends the knee, which hip exercises do not train', '10–15', ['wg_seated_leg_curl', 'legcurl', 'fx_Ball_Leg_Curl', 'wg_towel_hamstring_curl', 'wg_lying_hamstring_walkout'], { src: 'seated' }),
  abduct:   S('The upper, outer part of the glutes', '12–20', ['hip_abduction', 'wg_cable_standing_hip_abduction', 'wg_banded_seated_hip_abduction', 'wg_side_lying_hip_abduction'], { small: true }),
  calfstand:S('Straight knees, for the part of the calf you can see', '8–12', ['calfr_bb', 'fx_Calf_Press_On_The_Leg_Press_Machine', 'fx_Standing_Dumbbell_Calf_Raise', 'calfr_bw'], { src: 'calves', small: true, easy: ['fx_Calf_Press_On_The_Leg_Press_Machine', 'fx_Standing_Dumbbell_Calf_Raise', 'calfr_bw'] }),
  calfone:  S('One leg at a time, with a pause at the bottom', '10–15', ['calfr_bw'], { small: true }),
  calfsit:  S('Bent knees, for the muscle underneath', '12–15', ['seated_calf', 'fx_Standing_Dumbbell_Calf_Raise', 'calfr_bw'], { small: true }),
  // chest and back
  press:    S('The most weight your chest can move', '6–10', ['bench_bb', 'bench_db', 'machine_press', 'band_press', 'pushup'], { easy: ['bench_db', 'machine_press', 'bench_bb', 'band_press', 'pushup', 'fx_Incline_Push_Up'] }),
  incline:  S('For the upper chest', '8–12', ['incline_db', 'incline_bb', 'fx_Push_Ups_With_Feet_Elevated', 'pushup'], { src: 'incline' }),
  fly:      S('Chest work without tired triceps ending the set', '12–15', ['cable_fly', 'db_fly', 'fx_Push_Up_Wide']),
  pushup:   S('Counts the same on a floor anywhere', '8–15', ['pushup', 'hr_pushup']),
  pulldown: S('Pulling down makes the back wider', '8–12', ['lat_pull', 'pullup', 'band_pulldown', 'wg_doorway_row'], { easy: ['lat_pull', 'fx_Band_Assisted_Pull_Up', 'band_pulldown', 'wg_negative_pull_up', 'wg_doorway_row'] }),
  row:      S('Pulling back makes it thicker', '8–12', ['row_cable', 'row_chest', 'row_bb', 'row_db', 'kb_row', 'band_row', 'inverted_row', 'wg_doorway_row']),
  rowheavy: S('The heavy pull of the week', '6–10', ['row_bb', 'row_tbar', 'row_db', 'row_cable', 'kb_row', 'band_row', 'inverted_row', 'wg_doorway_row'], { easy: ['row_db', 'row_cable', 'kb_row', 'band_row', 'inverted_row', 'wg_doorway_row'] }),
  pullarm:  S('The lats alone, without the arms giving out first', '12–15', ['str_pull', 'pullover', 'band_pulldown', 'wg_doorway_row']),
  // shoulders and traps
  ohp:      S('The heavy one for the front of the shoulder', '6–10', ['ohp_db', 'ohp_bb', 'arnold_press', 'kb_clean_press', 'pike_pu']),
  lateral:  S('The side of the shoulder, which is what makes it look wide', '12–20', ['lat_raise', 'wg_cable_lateral_raise', 'band_lat_raise', 'wg_prone_y_raise'], { src: 'lateral', small: true }),
  lateral2: S('The same muscle from another angle', '12–20', ['wg_cable_lateral_raise', 'lat_raise', 'band_lat_raise', 'wg_prone_y_raise'], { src: 'lateral', small: true }),
  reardelt: S('The back of the shoulder, which presses miss', '12–20', ['wg_reverse_pec_deck', 'rear_delt_fly', 'face_pull', 'band_pull_apart', 'wg_prone_t_raise'], { small: true }),
  facepull: S('Back of the shoulder and upper back together', '12–20', ['face_pull', 'band_pull_apart', 'rear_delt_fly', 'wg_prone_t_raise'], { small: true }),
  shrug:    S('The upper traps, through their whole range', '10–15', ['shrug_bb', 'shrug_db', 'wg_prone_y_raise'], { small: true }),
  yraise:   S('The lower traps, which hold the shoulder blades down', '12–15', ['wg_prone_y_raise', 'wg_prone_t_raise'], { small: true }),
  cuff:     S('The small muscles that hold the shoulder in its place', '12–15', ['fx_External_Rotation_with_Cable', 'fx_External_Rotation_with_Band', 'rear_delt_fly', 'wg_prone_t_raise'], { small: true }),
  // arms
  curlstretch: S('Curls with the arm behind you, the biceps at full stretch', '8–12', ['curl_incline', 'cable_curl', 'curl_db', 'wgr_975', 'curl_bb', 'wg_towel_row'], { small: true }),
  curl:     S('The straightforward heavy curl', '8–12', ['curl_bb', 'curl_db', 'cable_curl', 'wgr_975', 'wg_towel_row'], { small: true }),
  hammer:   S('The muscle under the biceps, and the top of the forearm', '10–15', ['curl_hammer', 'reverse_curl', 'cable_curl', 'wg_towel_row'], { small: true }),
  triover:  S('Arms overhead, where the long part of the triceps is stretched', '10–15', ['fx_Cable_Rope_Overhead_Triceps_Extension', 'tri_oh', 'fx_Push_Ups___Close_Triceps_Position', 'diamond_pu'], { src: 'overhead', small: true }),
  tripush:  S('An easy one on the elbows, so the sets add up', '10–15', ['tri_push', 'tri_oh', 'fx_Bench_Dips', 'diamond_pu'], { small: true }),
  triheavy: S('The most weight your triceps can press', '6–10', ['cgbench', 'fx_Push_Ups___Close_Triceps_Position', 'diamond_pu'], { easy: ['tri_push', 'fx_Bench_Dips', 'fx_Push_Ups___Close_Triceps_Position'] }),
  wrist:    S('Bending the wrist, the thick inner side of the forearm', '12–20', ['wrist_curl', 'wg_towel_row'], { small: true }),
  wristback:S('Lifting it back, the outer side', '12–20', ['rev_wrist_curl', 'wgr_2680'], { small: true }),
  revcurl:  S('Palms down, so the forearms do the work', '10–15', ['reverse_curl', 'curl_hammer', 'wg_towel_row'], { small: true }),
  carry:    S('Holding on is the exercise. Walk tall', '40s', ['farmer', 'ff_suitcase_march', 'wg_dead_hang', 'plank']),
  // middle
  absload:  S('Abs grow like any muscle, so they need weight', '10–15', ['cable_crunch', 'ab_wheel', 'legraise', 'fx_Reverse_Crunch', 'crunch'], { small: true, easy: ['cable_crunch', 'fx_Reverse_Crunch', 'crunch'] }),
  absleg:   S('Bringing the hips up works the lower half', '8–15', ['legraise', 'fx_Reverse_Crunch', 'wgr_1889'], { small: true, easy: ['fx_Reverse_Crunch', 'deadbug'] }),
  side:     S('The sides of the waist, held still', '30s', ['side_plank'], { small: true }),
  brace:    S('Resisting a twist, which is what the middle does all day', '10–12', ['pallof', 'deadbug'], { small: true }),
  hold:     S('The thing itself: a little under your best, more than once', '30s', ['plank'], { small: true }),
  hollow:   S('A harder hold, so the ordinary one gets easier', '20s', ['hollow'], { small: true }),
  // abilities
  pullmax:  S('Full pull-ups, stopping two short of failure so every set is a good one', '3–5', ['pullup'], { sets: 5 }),
  pullvol:  S('More full pull-ups on a second day, a little easier', '3–4', ['chinup', 'pullup'], { sets: 5 }),
  pullheavy:S('Add weight, and your own bodyweight gets light', '4–6', ['pullup']),
  pullhelp: S('The whole movement with some of your weight taken off', '5–8', ['fx_Band_Assisted_Pull_Up', 'wg_assisted_chin_up', 'lat_pull', 'wg_negative_pull_up']),
  pulldownslow: S('Start at the top and take five seconds to come down', '3–5', ['wg_negative_pull_up', 'lat_pull']),
  hang:     S('Grip and shoulders, so your hands are not what stops you', '20s', ['wg_dead_hang']),
  scap:     S('The first inch of a pull-up, on its own', '6–10', ['fx_Scapular_Pull_Up']),
  pushlow:  S('Hands up on something solid. Lower it as you get stronger', '6–12', ['fx_Incline_Push_Up', 'wg_knee_push_up']),
  pushknee: S('Slow on the way down, chest to the floor', '6–12', ['wg_knee_push_up', 'fx_Incline_Push_Up']),
  pushmax:  S('Two short of your limit, more than once', '6–12', ['pushup']),
  pushhard: S('Feet up, so the ordinary ones feel light', '6–10', ['fx_Push_Ups_With_Feet_Elevated', 'hr_pushup']),
  benchh:   S('Heavy, with long rests. Strength is practice at the lift itself', '3–5', ['bench_bb', 'bench_db']),
  benchv:   S('The same lift, lighter, for more good repetitions', '6–8', ['bench_bb', 'bench_db']),
  squath:   S('Heavy, with long rests. Strength is practice at the lift itself', '3–5', ['squat_bb', 'legpress', 'squat_db']),
  squatv:   S('The same pattern, lighter, for more good repetitions', '6–8', ['squat_bb', 'legpress', 'squat_db']),
  frontsq:  S('Keeps you upright, which is where squats fail', '5–8', ['squat_front', 'wg_heel_elevated_goblet_squat', 'legpress']),
  deadh:    S('Heavy, once a week. It takes the longest to recover from', '3–5', ['deadlift', 'trap_dl']),
  deadv:    S('Practice at a weight you can do well', '4–6', ['trap_dl', 'deadlift']),
  ohph:     S('Heavy, with long rests. Strength is practice at the lift itself', '3–5', ['ohp_bb', 'ohp_db']),
  ohpv:     S('The same lift, lighter, for more good repetitions', '6–8', ['ohp_bb', 'ohp_db']),
  jump:     S('First, while your legs are fresh. Land softly and rest until you are ready', '3–5', ['boxjump', 'jump_sq']),
  jump2:    S('Swing your arms and jump as high as you can, every time', '3–5', ['jump_sq', 'boxjump']),
  sit:      S('Out of a chair without your hands. Up fast, down slowly', '8–12', ['squat_db', 'squat_bw', 'legpress'], { easy: ['squat_bw', 'squat_db', 'legpress'] }),
  step:     S('Stairs, on purpose. Hold a rail if you want to', '8–10', ['stepup', 'lunge_bw']),
  reach:    S('Balance while something is moving', '8–10', ['ff_lateral_step_reach']),
  // stretches: held, close to every day
  fold:     S('Bend at the hips, not the back', '45s', ['wgs_seated_forward_fold_stretch']),
  ham1:     S('One leg at a time, so the tight one gets its turn', '45s', ['fx_Standing_Hamstring_and_Calf_Stretch', 'wgs_seated_forward_fold_stretch']),
  calfst:   S('Tight calves stop a toe touch as often as tight hamstrings', '45s', ['wgs_wall_calf_stretch']),
  swings:   S('To warm up', '10–12', ['wgs_leg_swings_stretch']),
};

// What else a session holds, so nothing is left untrained. By half of the body.
// The same places for a goal that is `steady`: nothing that needs a floor
// press, a hang, or getting under a bar. Only these are used, never the list
// above, and a place with none that can be done stays empty.
const G = (ids, why) => ({ ids, why });
export const SOFT = {
  press:    G(['machine_press', 'bench_db', 'band_press', 'fx_Incline_Push_Up', 'wg_wall_push_up'], 'Pushing yourself up, and doors open'),
  incline:  G(['fx_Incline_Push_Up', 'wg_wall_push_up', 'incline_db'], 'Hands up on something solid, so you choose how hard it is'),
  ohp:      G(['ohp_db', 'ff_wall_slide'], 'Reaching up to a shelf'),
  row:      G(['row_cable', 'row_chest', 'row_db', 'kb_row', 'band_row', 'wg_doorway_row'], 'Pulling towards you, for the back that holds you upright'),
  rowheavy: G(['row_db', 'row_cable', 'kb_row', 'band_row', 'wg_doorway_row'], 'Pulling towards you, for the back that holds you upright'),
  pulldown: G(['lat_pull', 'band_pulldown', 'wg_doorway_row'], 'Pulling down from above, for the back and the arms'),
  hinge:    G(['rdl_db', 'ff_kb_suitcase_deadlift', 'ff_band_good_morning', 'hipthrust_bw'], 'The back of the legs, which pick things up off the floor'),
  legcurl:  G(['wg_seated_leg_curl', 'legcurl', 'hipthrust_bw'], 'The back of the legs, sitting or lying down'),
  split:    G(['stepup', 'ff_lateral_step_reach'], 'One leg at a time, as on the stairs'),
  step:     G(['stepup'], 'Stairs, on purpose. Hold a rail if you want to'),
  absload:  G(['deadbug', 'wg_bird_dog'], 'The middle holds still while arms and legs move'),
  side:     G(['wg_bird_dog', 'deadbug'], 'The middle holds still while arms and legs move'),
  curl:     G(['curl_db', 'cable_curl', 'curl_hammer'], 'Carrying a bag with a bent arm'),
  triover:  G(['tri_push', 'tri_oh', 'wg_wall_push_up'], 'The arms that push you out of a chair'),
  carry:    G(['farmer', 'ff_suitcase_march'], 'Bags, on purpose. Walk tall'),
};

// The same places for someone who trains sitting down, from the list of what
// works there (engine/seated.js). A place that is not here stays empty.
const at = (keys, why) => G([...new Set(keys.flatMap((k) => SIT[k]))], why);
export const SEATED = {
  press:    at(['press'], 'The most weight your chest can move, sitting'),
  incline:  at(['press2', 'press'], 'Your chest from another angle'),
  fly:      at(['press2'], 'Chest work without tired triceps ending the set'),
  pulldown: at(['down'], 'Pulling down makes the back wider'),
  row:      at(['row'], 'Pulling back makes it thicker, and balances every push'),
  rowheavy: at(['row2', 'row'], 'Another way to pull, one side at a time where the kit allows'),
  pullarm:  at(['down', 'row2'], 'More for the back, which pushing leaves out'),
  ohp:      at(['over'], 'Reaching up, and lifting things over your head'),
  lateral:  at(['raise'], 'The side of the shoulder, which is what makes it look wide'),
  lateral2: at(['raise'], 'The side of the shoulder, which is what makes it look wide'),
  reardelt: at(['rear'], 'The back of the shoulder, which presses and pushing miss'),
  facepull: at(['rear'], 'Back of the shoulder and upper back together'),
  cuff:     at(['cuff'], 'The small muscles that hold the shoulder in its place'),
  shrug:    at(['trap'], 'The upper traps, through their whole range'),
  curlstretch: at(['curl'], 'The straightforward curl, sitting tall'),
  curl:     at(['curl', 'curl2'], 'The straightforward curl, sitting tall'),
  hammer:   at(['curl2'], 'The muscle under the biceps, and the top of the forearm'),
  triover:  G(['tri_oh', 'band_tri', 'tri_push'], 'The long part of the triceps, which lifts you over to another seat'),
  tripush:  at(['tri'], 'An easy one on the elbows, so the sets add up'),
  triheavy: at(['tri'], 'The arms that lift you over to another seat'),
  wrist:    at(['grip'], 'Bending the wrist, the thick inner side of the forearm'),
  wristback:G(['fx_Seated_Dumbbell_Palms_Down_Wrist_Curl', 'fx_Seated_Palms_Down_Barbell_Wrist_Curl'], 'Lifting it back, the outer side'),
  revcurl:  G(['curl_hammer'], 'Thumbs up, so the forearms do their part'),
  absload:  at(['trunk'], 'Resisting a twist, which is what keeps you steady'),
  side:     at(['trunk'], 'Resisting a twist, which is what keeps you steady'),
  absleg:   at(['trunk'], 'Resisting a twist, which is what keeps you steady'),
  brace:    at(['trunk'], 'Resisting a twist, which is what keeps you steady'),
  squat:    G(['legpress', 'leg_ext'], 'The front of the legs, without standing'),
  quadsq:   G(['legpress', 'leg_ext'], 'The front of the legs, without standing'),
  split:    G(['leg_ext', 'legpress'], 'The front of the legs, without standing'),
  legext:   G(['leg_ext', 'legpress'], 'The front of the legs, without standing'),
  hinge:    at(['ham'], 'The back of the legs, sitting'),
  legcurl:  at(['ham'], 'The back of the legs, sitting'),
  abduct:   at(['hip'], 'The outer part of the hips'),
  calfstand:at(['calf'], 'The calves, sitting'),
  calfsit:  at(['calf'], 'The calves, sitting'),
};
export const SEATED_BASE = [['row', 'press', 'pulldown', 'curl', 'brace'], ['pulldown', 'ohp', 'reardelt', 'triover', 'cuff'], ['rowheavy', 'incline', 'facepull', 'hammer', 'brace']], SEATED_LEGS = [['legext', 'legcurl'], ['abduct', 'calfsit'], ['legcurl', 'legext']];
// What makes sense from a chair; the second list only with the legs, on machines.
const SIT_GOALS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'core', 'traps', 'forearms', 'vtaper', 'arms', 'lean', 'recomp', 'sitstrong', 'comeback'];
export const SIT_LEGS = ['quads', 'hamstrings', 'calves'];
export const goalFits = (g, s) => (s ? SIT_GOALS.includes(g.id) || (s.legs && s.move && SIT_LEGS.includes(g.id)) : !g.sit);

export const BASE = {
  full: [['squat', 'press', 'row', 'absload', 'calfstand'], ['hinge', 'pulldown', 'ohp', 'side', 'curl'], ['split', 'incline', 'rowheavy', 'legcurl', 'triover']],
  upper: [['press', 'row', 'ohp', 'pulldown', 'triover'], ['pulldown', 'incline', 'rowheavy', 'lateral', 'curl']],
  lower: [['squat', 'legcurl', 'calfstand', 'absload'], ['hinge', 'split', 'calfsit', 'side']],
};

// focus: what it is judged by, one or more muscles.
// lead:  the slots that matter most, for a first, second and third day.
// tape:  measurements worth taking, if the person wants to (body log keys).
// hope:  what to expect, never a promise.
const EAT = { grow: 'Eat enough to grow: a little over what you burn, with protein at every meal.', lean: 'This one is mostly made in the kitchen: a small deficit, plenty of protein, and time.' };
export const COACH_GOALS = [
  // ── A MUSCLE ──
  { id: 'glutes', kind: 'muscle', name: 'Glutes', line: 'Rounder and stronger', focus: ['glutes'], tape: ['hips'], lead: [['thrust', 'squat', 'abduct'], ['hinge', 'bridge1', 'abduct'], ['thrust', 'split', 'abduct']], src: ['thrust', 'depth'] },
  { id: 'chest', kind: 'muscle', name: 'Chest', line: 'Fuller, top to bottom', focus: ['chest'], tape: ['chest'], lead: [['press', 'incline'], ['incline', 'fly'], ['press', 'fly']], src: ['incline'] },
  { id: 'back', kind: 'muscle', name: 'Back', line: 'Wider and thicker', focus: ['back'], tape: ['chest'], lead: [['pulldown', 'row'], ['rowheavy', 'pullarm'], ['pulldown', 'row']], src: [] },
  { id: 'shoulders', kind: 'muscle', name: 'Shoulders', line: 'Round from every side', focus: ['shoulders'], tape: [], lead: [['lateral', 'ohp'], ['reardelt', 'lateral2'], ['lateral', 'reardelt']], src: ['lateral'] },
  { id: 'biceps', kind: 'muscle', name: 'Biceps', line: 'More of a peak, and more under it', focus: ['biceps'], tape: ['rightArm', 'leftArm'], lead: [['curlstretch', 'hammer'], ['curl', 'curlstretch'], ['curlstretch', 'hammer']], src: ['arms'] },
  { id: 'triceps', kind: 'muscle', name: 'Triceps', line: 'Two thirds of your upper arm', focus: ['triceps'], tape: ['rightArm', 'leftArm'], lead: [['triover', 'triheavy'], ['triover', 'tripush'], ['triheavy', 'triover']], src: ['overhead', 'arms'] },
  { id: 'quads', kind: 'muscle', name: 'Thighs', line: 'The front of the leg', focus: ['quads'], tape: ['leftThigh'], lead: [['squat', 'legext'], ['quadsq', 'split'], ['squat', 'legext']], src: [] },
  { id: 'hamstrings', kind: 'muscle', name: 'Hamstrings', line: 'The back of the leg', focus: ['hamstrings'], tape: ['leftThigh'], lead: [['hinge', 'legcurl'], ['legcurl', 'hinge'], ['hinge', 'legcurl']], src: ['seated', 'depth'] },
  { id: 'calves', kind: 'muscle', name: 'Calves', line: 'Slow to grow, so they get priority', focus: ['calves'], tape: [], lead: [['calfstand', 'calfsit'], ['calfstand', 'calfone'], ['calfstand', 'calfsit']], src: ['calves'] },
  { id: 'core', kind: 'muscle', name: 'Core', line: 'Stronger through the middle', focus: ['core'], tape: ['waist'], lead: [['absload', 'side'], ['absleg', 'brace'], ['absload', 'side']], src: ['spot'] },
  { id: 'traps', kind: 'muscle', name: 'Traps', line: 'The slope from neck to shoulder', focus: ['traps'], tape: ['neck'], lead: [['shrug', 'carry'], ['shrug', 'yraise'], ['shrug', 'carry']], src: [] },
  { id: 'forearms', kind: 'muscle', name: 'Forearms', line: 'And a grip that lasts', focus: ['forearms'], tape: [], lead: [['wrist', 'carry'], ['revcurl', 'wristback'], ['wrist', 'carry']], src: [] },

  // ── A LOOK ──
  { id: 'vtaper', kind: 'look', name: 'V-taper', line: 'Wide shoulders and back, so the waist looks smaller', focus: ['shoulders', 'back'], tape: ['chest', 'waist'], lead: [['pulldown', 'lateral', 'reardelt'], ['ohp', 'lateral2', 'row'], ['pulldown', 'lateral', 'pullarm']], src: ['lateral', 'spot'], hope: 'The width comes from the side of the shoulders and the lats. Your collarbones and hips set the rest, and no exercise changes those.' },
  { id: 'hourglass', kind: 'look', name: 'Hourglass', line: 'Glutes, shoulders and upper back', focus: ['glutes', 'shoulders'], tape: ['hips', 'waist'], lead: [['thrust', 'lateral', 'abduct'], ['hinge', 'reardelt', 'pulldown'], ['split', 'lateral', 'abduct']], src: ['thrust', 'spot'], hope: 'More above and below the waist is what changes the shape. Waist exercises do not make a waist smaller, so there are few of them here.' },
  { id: 'arms', kind: 'look', name: 'Bigger arms', line: 'Biceps and triceps, twice or more a week', focus: ['biceps', 'triceps'], tape: ['rightArm', 'leftArm'], lead: [['curlstretch', 'triover', 'hammer'], ['curl', 'triheavy', 'curlstretch'], ['curlstretch', 'triover', 'tripush']], src: ['arms', 'overhead'], eat: 'build_muscle' },
  { id: 'lean', kind: 'look', name: 'Lean and defined', line: 'Lose fat, keep the muscle', focus: [], tape: ['waist'], lead: [['squat', 'press', 'row'], ['hinge', 'pulldown', 'ohp'], ['split', 'incline', 'rowheavy']], src: ['spot', 'keep'], eat: 'lose_fat', hope: 'Training decides what you keep while the weight comes down. Keep the weights on the bar up: that is what tells the body the muscle is still needed.' },
  { id: 'recomp', kind: 'look', name: 'Same weight, better shape', line: 'A little less fat, a little more muscle', focus: [], tape: ['waist', 'chest'], lead: [['squat', 'press', 'row'], ['hinge', 'pulldown', 'ohp'], ['split', 'incline', 'rowheavy']], src: ['volume'], hope: 'This works best for people who are new, coming back, or carrying extra. The scales will barely move, so watch the tape and the weights you lift.' },
  { id: 'visibleabs', kind: 'look', name: 'Visible abs', line: 'Build them, then uncover them', focus: ['core'], tape: ['waist'], lead: [['absload', 'squat'], ['absleg', 'hinge'], ['absload', 'side']], src: ['spot'], eat: 'lose_fat', hope: 'Everyone has abs. Seeing them is mostly about body fat, and how much you need to lose, and whether it is worth it, differs a lot between people.' },
  { id: 'athletic', kind: 'look', name: 'Athletic', line: 'Fast, springy, strong on one leg', focus: [], tape: [], lead: [['jump', 'squat', 'carry'], ['jump2', 'hinge', 'split'], ['jump', 'split', 'row']], src: ['jumps', 'both'], eat: 'athletic' },
  { id: 'powerful', kind: 'look', name: 'Thick and powerful', line: 'Back, traps, chest and legs, heavy', focus: ['back', 'chest'], tape: ['chest', 'neck'], lead: [['rowheavy', 'press', 'shrug'], ['deadv', 'incline', 'pulldown'], ['squat', 'press', 'row']], src: ['volume'], eat: 'build_muscle' },
  { id: 'posture', kind: 'look', name: 'Stand taller', line: 'Upper back, rear shoulders and middle', focus: ['back', 'shoulders'], tape: [], lead: [['row', 'facepull', 'yraise'], ['pulldown', 'reardelt', 'brace'], ['row', 'facepull', 'side']], src: [], hope: 'Stronger muscles make standing tall easier to hold. There is no one right posture, and moving often matters more than sitting perfectly.' },

  // ── AN ABILITY ── test: what is measured; the stage is chosen from it.
  { id: 'pullups', kind: 'ability', name: 'Pull-ups', line: 'Your first one, or your next ten', focus: ['back'], half: 'upper', ex: 'pullup', test: { unit: 'reps', max: 60, ask: 'How many full pull-ups can you do in a row?', how: 'From hanging still to chin over the bar.', marks: [1, 3, 5, 8, 12, 15, 20] }, needs: 'pull_up_bar',
    stages: [
      { to: 0, say: 'You train the whole movement with help, and the way down without it.', lead: [['pulldownslow', 'pulldown', 'hang'], ['pullhelp', 'row', 'scap'], ['pulldownslow', 'pullhelp', 'curl']] },
      { to: 4, say: 'Few at a time, often, and never to failure. Help from a band fills in the rest.', lead: [['pullmax', 'pullhelp', 'row'], ['pullvol', 'pulldown', 'curl'], ['pullmax', 'pullhelp', 'hang']], reps: { pullmax: (n) => (n < 3 ? '1' : `1–${n - 1}`), pullvol: (n) => (n < 3 ? '1' : `1–${n - 1}`) } },
      { to: 9, say: 'Sets at a little over half your best, so you can do a lot of them.', lead: [['pullmax', 'row', 'curl'], ['pullvol', 'pulldown', 'hang'], ['pullmax', 'row', 'pullarm']], reps: { pullmax: (n) => `${Math.round(n * 0.5)}–${Math.round(n * 0.75)}`, pullvol: (n) => `${Math.max(2, Math.round(n * 0.4))}–${Math.round(n * 0.6)}` } },
      { to: 99, say: 'Weight on one day, sets of your own bodyweight on the other.', lead: [['pullheavy', 'row', 'curl'], ['pullvol', 'pulldown', 'hang'], ['pullheavy', 'row', 'pullarm']], reps: { pullvol: (n) => `${Math.round(n * 0.5)}–${Math.round(n * 0.7)}` } } ] },
  { id: 'pushups', kind: 'ability', name: 'Push-ups', line: 'From the first to fifty', focus: ['chest'], half: 'upper', ex: 'pushup', test: { unit: 'reps', max: 200, ask: 'How many full push-ups can you do in a row?', how: 'Chest to the floor, body in one line.', marks: [1, 5, 10, 20, 30, 40, 50, 75] },
    stages: [
      { to: 4, say: 'Hands raised first. Each time it gets easy, find something lower.', lead: [['pushlow', 'press', 'hold'], ['pushknee', 'tripush'], ['pushlow', 'press', 'hold']] },
      { to: 19, say: 'Several sets, two short of your limit, on every training day.', lead: [['pushmax', 'press'], ['pushmax', 'triover'], ['pushmax', 'incline']], reps: { pushmax: (n) => `${Math.max(2, Math.round(n * 0.5))}–${Math.max(3, Math.round(n * 0.75))}` } },
      { to: 999, say: 'Harder ones on one day, a lot of ordinary ones on the other.', lead: [['pushhard', 'pushmax'], ['pushmax', 'triover'], ['pushhard', 'press']], reps: { pushmax: (n) => `${Math.round(n * 0.5)}–${Math.round(n * 0.7)}` } } ] },
  { id: 'bench', kind: 'ability', name: 'Bench press', line: 'More on the bar', focus: ['chest', 'triceps'], half: 'upper', ex: 'bench_bb', lift: true, needs: 'barbell', lead: [['benchh', 'row', 'triover'], ['benchv', 'ohp', 'pulldown'], ['benchv', 'incline', 'row']], rest: 150 },
  { id: 'squat', kind: 'ability', name: 'Squat', line: 'More on the bar', focus: ['quads', 'glutes'], half: 'lower', ex: 'squat_bb', lift: true, needs: 'barbell', lead: [['squath', 'legcurl', 'absload'], ['squatv', 'frontsq', 'side'], ['squatv', 'split', 'legcurl']], rest: 150, src: ['depth'] },
  { id: 'deadlift', kind: 'ability', name: 'Deadlift', line: 'More off the floor', focus: ['hamstrings', 'glutes', 'back'], half: 'lower', ex: 'deadlift', lift: true, needs: 'barbell', lead: [['deadh', 'squatv', 'absload'], ['hinge', 'rowheavy', 'side'], ['deadv', 'split', 'carry']], rest: 180 },
  { id: 'overhead', kind: 'ability', name: 'Overhead press', line: 'More over your head', focus: ['shoulders', 'triceps'], half: 'upper', ex: 'ohp_bb', lift: true, needs: 'barbell', lead: [['ohph', 'row', 'triover'], ['ohpv', 'press', 'lateral'], ['ohpv', 'pulldown', 'tripush']], rest: 150 },
  { id: 'run5k', kind: 'ability', name: 'Run 5K', line: 'Three runs a week, at your own speed', focus: [], run: true, test: { unit: 'min', max: 60, ask: 'How long can you jog without stopping?', how: 'In minutes, slow enough to talk. A guess is fine.', marks: [1, 3, 5, 8, 10, 15, 20, 30], step: 1 }, lead: [['squat', 'calfstand', 'row'], ['hinge', 'step', 'side'], ['split', 'press', 'calfone']], src: ['couch', 'both'], hope: 'There is no week you have to be on. A step repeats until it feels all right, then the next one opens.' },
  { id: 'run10k', kind: 'ability', name: 'Run 10K', line: 'One long run a week that grows a little at a time', focus: [], run: true, weeks: 12, from: 25, test: { unit: 'min', max: 120, ask: 'How long is your longest run lately?', how: 'In minutes, from the last month, without stopping.', marks: [30, 40, 50, 60, 72], step: 1 }, lead: [['squat', 'calfstand', 'row'], ['hinge', 'step', 'side'], ['split', 'press', 'calfone']], src: ['spike', 'both'], hope: 'The long run is what gets you there. It grows by a tenth at most, and a week repeats until it feels all right.' },
  { id: 'runhalf', kind: 'ability', name: 'Run a half marathon', line: 'From an easy hour to 21.1 km, or 13.1 miles', focus: [], run: true, weeks: 14, from: 46, test: { unit: 'min', max: 240, ask: 'How long is your longest run lately?', how: 'In minutes, from the last month, without stopping.', marks: [60, 72, 86, 103, 124, 136], step: 1 }, lead: [['squat', 'calfstand', 'row'], ['hinge', 'step', 'side'], ['split', 'press', 'calfone']], src: ['spike', 'both'], hope: 'The long run is what gets you there. It grows by a tenth at most, and a week repeats until it feels all right.' },
  { id: 'jumphigh', kind: 'ability', name: 'Jump higher', line: 'Strong legs, used fast', focus: ['quads', 'glutes'], half: 'lower', test: { unit: 'len', max: 60, ask: 'How high do you jump?', how: 'Reach up beside a wall and mark it, then jump and mark that. The gap is your jump. Leave it empty if you do not know.', optional: true, dir: 'up' }, lead: [['jump', 'squat', 'calfstand'], ['jump2', 'hinge', 'split'], ['jump', 'squat', 'calfstand']], src: ['jumps'], rest: 120 },
  { id: 'plankhold', kind: 'ability', name: 'Longer plank', line: 'And a middle that holds', focus: ['core'], ex: 'plank', test: { unit: 'sec', max: 900, ask: 'How long can you hold a plank?', how: 'In seconds, elbows under shoulders, until your hips drop.', marks: [30, 60, 90, 120, 180, 240, 300], step: 5 }, lead: [['hold', 'side'], ['hollow', 'brace'], ['hold', 'side']], secs: (n) => Math.max(10, Math.round((n * 0.65) / 5) * 5) },
  { id: 'toes', kind: 'ability', name: 'Touch your toes', line: 'About ten minutes, close to every day', focus: ['hamstrings'], stretch: true, tape: [], test: { unit: 'len', max: 40, ask: 'How far from the floor do your fingertips stop?', how: 'Knees straight, fold slowly. Nothing is zero; that is the goal reached.', dir: 'down', marks: [0] }, lead: [['swings', 'fold', 'ham1', 'calfst']], src: ['stretch'], weeks: 6, hope: 'Most of the change is getting used to the stretch, and it comes in the first weeks. Pull gently: it should never hurt.' },
  { id: 'sitstrong', kind: 'ability', sit: true, name: 'Strong for the chair', line: 'Shoulders that hold up, arms that lift you over', focus: ['back', 'shoulders'], lead: [['row', 'facepull', 'cuff'], ['pulldown', 'reardelt', 'triover'], ['rowheavy', 'facepull', 'cuff']], src: ['chair'], weeks: 8, hope: 'Wheeling and lifting yourself over work the front of the shoulders a lot. This trains the back of them most, so both sides are strong.' },
  { id: 'over60', kind: 'ability', name: 'Strong after 60', line: 'Stairs, chairs, bags and balance', focus: [], test: { unit: 'reps', max: 60, ask: 'How many times can you stand up from a chair in 30 seconds?', how: 'Arms crossed, all the way up, all the way down. Have someone near you.', optional: true, dir: 'up' }, lead: [['sit', 'row', 'step'], ['hinge', 'press', 'reach'], ['sit', 'pulldown', 'carry']], src: ['keep'], gentle: true, steady: true },
  { id: 'comeback', kind: 'ability', name: 'Back after a break', line: 'Pick it up again without paying for it', focus: [], lead: [['squat', 'press', 'row'], ['hinge', 'pulldown', 'ohp'], ['split', 'incline', 'rowheavy']], src: ['regain'], weeks: 4, gentle: true, hope: 'It comes back faster than it came the first time. Two sets of each is plenty for the first week, and the sets go up from there.' },
];
export const coachGoal = (id) => COACH_GOALS.find((g) => g.id === id) || null;
export const EAT_TEXT = EAT;

// Runs for the 5K, one step at a time: [run min, walk min, times]. A step is
// done three times before the next is offered.
export const RUN_STEPS = [[1, 1.5, 8], [1.5, 1.5, 8], [2, 1.5, 7], [3, 1.5, 6], [4, 2, 5], [5, 2, 4], [7, 2, 3], [9, 1.5, 3], [12, 1.5, 2], [15, 1, 2], [20, 0, 1], [25, 0, 1], [30, 0, 1]];
// The weeks towards 10K, in minutes: an easy run, a faster one as [times, on,
// off], and the long one, which is never more than a tenth longer than the last.
export const RUN_WEEKS = [[20, [4, 2, 2], 30], [20, [5, 2, 2], 33], [22, [4, 3, 2], 36], [24, [5, 3, 2], 39], [25, [4, 4, 2], 42], [28, [5, 4, 2], 46], [30, [4, 5, 2], 50], [32, [5, 5, 2], 55], [35, [4, 6, 2], 60], [38, [5, 5, 2], 66], [40, [4, 6, 2], 72]]
  .map(([easy, fast, long]) => ({ easy, fast, long }));
// And on to a half marathon. Where the long run tops out is a judgement.
export const HALF_WEEKS = [[30, [4, 5, 2], 50], [32, [5, 5, 2], 55], [35, [4, 6, 2], 60], [38, [5, 5, 2], 66], [40, [4, 6, 2], 72], [40, [5, 6, 2], 79], [42, [4, 8, 2], 86], [45, [4, 8, 2], 94], [45, [3, 10, 3], 103], [45, [5, 6, 2], 113], [50, [3, 10, 3], 124], [50, [4, 8, 2], 136]]
  .map(([easy, fast, long]) => ({ easy, fast, long }));

// The self-check doctors and trainers use before starting. Linked, not copied.
export const PARQ = 'https://southlake.ca/wp-content/uploads/2025/02/PARQPlus2025-Form-fillable.pdf';
