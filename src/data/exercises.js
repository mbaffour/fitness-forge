import { COACHED_EXERCISES } from './exercises-coached.js';
// ═══════════════════════════════════════════
//   FITNESS FORGE — Exercise Database v2.4
//   Muscles trained, coaching cues,
//   YouTube demo links, ExRx reference links,
//   free-exercise-db image keys (public domain)
// ═══════════════════════════════════════════

// Bulk-imported public-domain library (free-exercise-db), merged below.
import { LIBRARY_EXERCISES } from './exercises-library.js';
// Openly-licensed exercises derived from workout-guide (CC BY-SA 4.0 metadata +
// animations, © Bryl Lim / Everkinetic), each carrying a matched animation.
import { WG_EXERCISES } from './exercises-wg.js';
import { EX_EQUIP, EX_STRETCH, EX_FORCE, WG_STRETCHES, WG_STRETCH_ANIM } from './exercise-meta.js';
import { EXERCISE_ANIM } from './exercise-anim.js';
import { WGER_EXERCISES } from './exercises-wger.js';
import { EQUIPMENT_OPTIONS, GOAL_OPTIONS, LEVEL_OPTIONS, DAYS_OPTIONS, CARDIO_OPTIONS } from './options.js';
export { EQUIPMENT_OPTIONS, GOAL_OPTIONS, LEVEL_OPTIONS, DAYS_OPTIONS, CARDIO_OPTIONS };

// A person's goals, as valid ids. `profile.goals` is the list; `profile.goal`
// (its first entry) is what saves from before v3.52 hold, and is kept in step.
export function goalsOf(profile) {
  const ids = [].concat(profile?.goals?.length ? profile.goals : profile?.goal);
  const ok = GOAL_OPTIONS.map((g) => g.id).filter((id) => ids.includes(id));
  return ok.length ? ok : ['general_fitness'];
}
export const goalNames = (profile) => {
  const n = goalsOf(profile).map((id) => GOAL_OPTIONS.find((g) => g.id === id).label);
  return n.map((x, i) => (i ? x.toLowerCase() : x[0] + x.slice(1).toLowerCase())).join(', ');
};
export const MUSCLE_GROUPS = [
  { id: 'chest',      label: 'Chest',      icon: '🫁', color: '#ff6b1a' },
  { id: 'back',       label: 'Back',       icon: '🔙', color: '#4dffaa' },
  { id: 'shoulders',  label: 'Shoulders',  icon: '🙆', color: '#7ab3c8' },
  { id: 'biceps',     label: 'Biceps',     icon: '💪', color: '#ffb347' },
  { id: 'triceps',    label: 'Triceps',    icon: '💥', color: '#ff6b1a' },
  { id: 'quads',      label: 'Quads',      icon: '🦵', color: '#4dffaa' },
  { id: 'hamstrings', label: 'Hamstrings', icon: '🦿', color: '#7ab3c8' },
  { id: 'glutes',     label: 'Glutes',     icon: '🍑', color: '#ffb347' },
  { id: 'calves',     label: 'Calves',     icon: '🦶', color: '#ff6b1a' },
  { id: 'core',       label: 'Core',       icon: '⚙️', color: '#4dffaa' },
  { id: 'traps',      label: 'Traps',      icon: '🔺', color: '#7ab3c8' },
  { id: 'forearms',   label: 'Forearms',   icon: '🤛', color: '#ffb347' },
];

// ── FINER REGIONS ────────────────────────────────────────────────────────────
// Four muscles the anatomical figure draws separately but the 12-group model
// folded into a neighbour: lower back into Back, obliques into Core, adductors
// into Quads, neck into Traps (where it was drawn but not even tappable).
//
// These refine TARGETING and SHADING only. The 12 groups still drive programs,
// the Overload rotation and every generator — changing that taxonomy would
// ripple through all of them for no gain. Each split earns its place with
// real exercises behind it (lower back 28, adductors 15, obliques 26 by name,
// neck 8); tibialis (1) and abductors (1) did not, so they stay merged.
// `slug` is the body model's own region name, so the figure needs no new art.
export const SUB_REGIONS = [
  { id: 'lower_back', parent: 'back',  slug: 'lower-back', label: 'Lower Back', icon: '🧱' },
  { id: 'obliques',   parent: 'core',  slug: 'obliques',   label: 'Obliques',   icon: '🌀' },
  { id: 'adductors',  parent: 'quads', slug: 'adductors',  label: 'Adductors',  icon: '🦵' },
  { id: 'neck',       parent: 'traps', slug: 'neck',       label: 'Neck',       icon: '🦒' },
].map((r) => ({ ...r, color: MUSCLE_GROUPS.find((g) => g.id === r.parent).color }));

// Every tappable region: the 12 groups plus the four refinements.
export const REGIONS = [...MUSCLE_GROUPS, ...SUB_REGIONS];
export const regionOf = (id) => REGIONS.find((r) => r.id === id);
export const parentOf = (id) => SUB_REGIONS.find((r) => r.id === id)?.parent || id;

// Rotation and lateral flexion are what obliques do; these names say so. The
// sources file every one of them under plain "abdominals".
const OBLIQUE_RE = /oblique|side bend|russian twist|wood ?chop|side plank|windmill|pallof|landmine 180|saxon/i;

// The region an exercise primarily trains — a refinement where the source's
// own primary muscle says so (free-exercise-db / workout-guide `primary`),
// otherwise its group. A custom exercise with no source data stays on its group.
export function subOf(ex) {
  const g = ex?.groups?.[0];
  const p = String(ex?.musclesFull?.primary?.[0] || '').toLowerCase();
  if (g === 'back'  && /lower back|erector/.test(p)) return 'lower_back';
  if (g === 'quads' && /adductor|groin/.test(p))     return 'adductors';
  if (g === 'traps' && /\bneck\b/.test(p))          return 'neck';
  if (g === 'core'  && (/oblique/.test(p) || OBLIQUE_RE.test(ex?.name || ''))) return 'obliques';
  return g || null;
}

// Every region an exercise counts toward: its refined primary, plus its
// secondary groups as-is (the sources do not say which part of the back a
// secondary hits, so that is not guessed).
export function targetsOf(ex) {
  return new Set([subOf(ex), ...(ex?.groups || []).slice(1)].filter(Boolean));
}

export const EXERCISES = {

  // ── LEGS ─────────────────────────────────────────────────────────────────
  squat_bb:    { name:'Barbell Back Squat',       muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Barbell_Full_Squat',                                musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Adductors','Erector Spinae'],stabilizers:['Core','Upper Back','Calves']}, cues:['Rest the bar on the muscle across your upper back, not on your neck. Feet about shoulder width, toes turned out a little.','Breathe in and tighten your stomach before you go down.','Bend your hips and knees at the same time and sit down between your legs.','Go as low as you can with your back flat and your heels down. Thighs level with the floor is a good aim.','Push the floor away with your whole foot, knees in line with your toes.'], commonErrors:['Knees falling inward. Push them out over your toes.','Heels lifting. Go less deep, or put small plates under them.','Lower back rounding at the bottom. Stop a little higher.'], youtubeId:'ultWZbUMPL8', exrxSlug:'WeightExercises/Quadriceps/BBSquat' },
  squat_front: { name:'Front Squat',              muscle:'Quads / Core',                groups:['quads','core'],            equip:['full_gym'],                              diff:'adv', type:'compound', imgKey:'Front_Barbell_Squat',                                musclesFull:{primary:['Quadriceps'],secondary:['Gluteus Maximus','Core'],stabilizers:['Upper Back','Shoulders']}, cues:['Rest the bar on the front of your shoulders, close to your neck, with your elbows pointing forward.','Breathe in and tighten your stomach. Feet about shoulder width.','Sit straight down with your chest up. Your knees may go past your toes.','Stand up by pushing your elbows up first, then your whole foot into the floor.'], commonErrors:['Elbows dropping, so the bar rolls forward','Leaning forward. Go lighter or less deep.'], youtubeId:'uYumuL_G_V0', exrxSlug:'WeightExercises/Quadriceps/BBFrontSquat' },
  squat_db:    { name:'Goblet Squat',             muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'',                              musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Core','Hamstrings'],stabilizers:['Shoulders']}, cues:['Hold one end of a dumbbell in both hands, upright against your chest.','Feet about shoulder width, toes turned out a little.','Sit down between your legs, chest up, until your elbows are between your knees.','Push through your whole foot to stand up.'], commonErrors:['Elbows moving away from your body','Coming up onto your toes'], youtubeId:'MxsFDhcyFyE', exrxSlug:'WeightExercises/Quadriceps/DBGobletSquat' },
  squat_bw:    { name:'Bodyweight Squat',         muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:'Bodyweight_Squat',                           musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Core'],stabilizers:['Calves']}, cues:['Stand with your feet about shoulder width, arms out in front for balance.','Sit back and down as if onto a chair.','Keep your knees in line with your toes and your heels on the floor.','Stand up tall at the top.'], commonErrors:['Heels lifting','Knees falling inward'], youtubeId:'aclHkVaku9U', exrxSlug:'WeightExercises/Quadriceps/BWSquat' },
  rdl_bb:      { name:'Romanian Deadlift',        muscle:'Hamstrings / Glutes',         groups:['hamstrings','glutes'],     equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Romanian_Deadlift',                          musclesFull:{primary:['Hamstrings','Gluteus Maximus'],secondary:['Erector Spinae','Adductors'],stabilizers:['Core','Traps','Forearms']}, cues:['Stand tall with the bar in your hands, against your thighs, knees a little bent.','Push your hips back and let the bar slide down your legs. Your knees stay as they are.','Go down until you feel a stretch in the back of your thighs, often just below the knee. Back flat all the way.','Push your hips forward to stand up, and squeeze your glutes at the top.'], commonErrors:['Bending your knees more and more, so it turns into a squat','Rounding your lower back','The bar moving away from your legs'], youtubeId:'JCXUYuzwNrM', exrxSlug:'WeightExercises/Hamstrings/BBRomanianDeadlift' },
  rdl_db:      { name:'Dumbbell RDL',             muscle:'Hamstrings / Glutes',         groups:['hamstrings','glutes'],     equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'',                         musclesFull:{primary:['Hamstrings','Gluteus Maximus'],secondary:['Erector Spinae'],stabilizers:['Core','Forearms']}, cues:['Stand tall with the dumbbells in front of your thighs, knees a little bent.','Push your hips back and let the dumbbells go down close to your legs.','Stop when you feel a stretch in the back of your thighs. Keep your back flat.','Push your hips forward to stand up.'], commonErrors:['Squatting down instead of pushing your hips back','Rounding your back'], youtubeId:'', exrxSlug:'WeightExercises/Hamstrings/DBRomanianDeadlift' },
  deadlift:    { name:'Conventional Deadlift',    muscle:'Full Posterior Chain',        groups:['hamstrings','glutes','back'], equip:['full_gym'],                           diff:'int', type:'compound', imgKey:'Barbell_Deadlift',                                   musclesFull:{primary:['Hamstrings','Gluteus Maximus','Erector Spinae'],secondary:['Quadriceps','Trapezius','Rhomboids'],stabilizers:['Core','Lats','Forearms']}, cues:['Stand with the bar over the middle of your feet, feet about hip width.','Bend down, take the bar just outside your legs, chest up and back flat.','Pull until your arms are tight, then push the floor away with your legs.','Hips and shoulders come up together, the bar touching your legs.','Stand tall at the top without leaning back, then lower it the same way.'], commonErrors:['Hips shooting up first','The bar swinging away from your legs','Rounding your lower back','Jerking the bar off the floor'], youtubeId:'op9kVnSso6Q', exrxSlug:'WeightExercises/GluteMaximus/BBDeadlift' },
  trap_dl:     { name:'Trap Bar Deadlift',        muscle:'Full Posterior Chain',        groups:['quads','hamstrings','glutes'], equip:['full_gym'],                          diff:'int', type:'compound', imgKey:'Trap_Bar_Deadlift',                                                 musclesFull:{primary:['Quadriceps','Gluteus Maximus','Hamstrings'],secondary:['Erector Spinae','Trapezius'],stabilizers:['Core','Forearms']}, cues:['Stand in the middle of the bar, feet about hip width.','Bend your hips and knees, take the handles, chest up and back flat.','Push the floor away until you stand tall.','Lower it under control, hips back, back flat.'], commonErrors:['Standing too far forward or back, so the bar tips','Hips coming up before the bar moves'], youtubeId:'', exrxSlug:'WeightExercises/GluteMaximus/HBDeadlift' },
  bss:         { name:'Bulgarian Split Squat',    muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym','dumbbells','home_basic','bodyweight'], diff:'int', type:'compound', imgKey:null,                                        musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Adductors'],stabilizers:['Core','Hip Stabilizers']}, cues:['Stand a long step in front of a bench and put the top of your back foot on it.','Lower yourself straight down until your front thigh is about level with the floor.','Keep your front knee in line with your toes.','Push through your front foot to come up. Do all reps, then the other leg.'], commonErrors:['Front foot too close to the bench','Turning your upper body to one side'], youtubeId:'', exrxSlug:'WeightExercises/Quadriceps/DBBulgarianSplitSquat' },
  lunge_db:    { name:'Dumbbell Walking Lunge',   muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'Dumbbell_Lunges',                                    musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Calves'],stabilizers:['Core','Hip Stabilizers']}, cues:['Stand tall with a dumbbell in each hand.','Take a long step forward and lower your back knee until it is just above the floor.','Push through your front foot and step straight into the next one.','Keep your upper body upright.'], commonErrors:['Front knee falling inward','Steps that are too short, so your heel lifts','Leaning forward'], youtubeId:'L8fvypPrzzs', exrxSlug:'WeightExercises/Quadriceps/DBLunge' },
  lunge_bw:    { name:'Reverse Lunge',            muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:null,                                        musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Core'],stabilizers:['Hip Stabilizers']}, cues:['Stand tall. Step back with one foot and lower that knee until it is just above the floor.','Keep most of your weight on your front foot, heel down.','Push through your front foot to come back.','Change legs, or do one side first.'], commonErrors:['Front knee falling inward','Losing balance. Put your feet a little wider apart, or hold on to something.'], youtubeId:'xrPteyQLGAo', exrxSlug:'WeightExercises/Quadriceps/BWReverseLunge' },
  legpress:    { name:'Leg Press',                muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym'],                              diff:'beg', type:'compound', imgKey:'Leg_Press',                                          musclesFull:{primary:['Quadriceps'],secondary:['Gluteus Maximus','Hamstrings'],stabilizers:['Core']}, cues:['Sit with your back and hips flat on the pad, feet about shoulder width on the plate.','Higher feet use your glutes and the back of your thighs more, lower feet the front.','Lower the weight until your knees are bent to about 90 degrees.','Push it back, and stop just before your knees are straight.'], commonErrors:['Snapping your knees straight','Your lower back lifting off the pad. Go less deep.','Only moving a few inches'], youtubeId:'IZxyjW7MPJQ', exrxSlug:'WeightExercises/Quadriceps/LegPress45' },
  legcurl:     { name:'Leg Curl',                 muscle:'Hamstrings',                  groups:['hamstrings'],             equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Seated_Leg_Curl',                                    musclesFull:{primary:['Hamstrings'],secondary:['Gastrocnemius'],stabilizers:[]}, cues:['Set the pad so it rests just above your heels.','Bend your knees and bring the pad as far as it goes.','Let it back slowly until your legs are almost straight.','Keep your hips on the pad.'], commonErrors:['Hips lifting','Swinging the weight up','Letting it drop on the way back'], youtubeId:'', exrxSlug:'WeightExercises/Hamstrings/LegCurl' },
  hipthrust_bb:{ name:'Barbell Hip Thrust',       muscle:'Glutes',                      groups:['glutes'],                  equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Barbell_Hip_Thrust',                                 musclesFull:{primary:['Gluteus Maximus'],secondary:['Hamstrings','Quadriceps'],stabilizers:['Core','Adductors']}, cues:['Sit on the floor with your upper back against a bench and a padded bar across your hips.','Feet flat, about hip width, so that your shins are upright at the top.','Push your hips up until your body is level from shoulders to knees.','Squeeze your glutes for a second, chin tucked, then lower.'], commonErrors:['Arching your lower back at the top','Feet too close or too far away','No pause at the top'], youtubeId:'LM8XHLYJoYs', exrxSlug:'WeightExercises/GluteMaximus/BBHipThrust' },
  hipthrust_bw:{ name:'Glute Bridge',             muscle:'Glutes',                      groups:['glutes'],                  equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:'Butt_Lift_Bridge',                               musclesFull:{primary:['Gluteus Maximus'],secondary:['Hamstrings','Core'],stabilizers:[]}, cues:['Lie on your back, knees bent, feet flat on the floor.','Tighten your stomach and push your hips up until your body is straight from shoulders to knees.','Squeeze your glutes for a second, then lower slowly.'], commonErrors:['Pushing through your toes instead of your heels','Stopping before your hips are all the way up'], youtubeId:'wPM8icPu6H8', exrxSlug:'WeightExercises/GluteMaximus/BWHipBridge' },
  calfr_bb:    { name:'Standing Calf Raises',     muscle:'Calves',                      groups:['calves'],                  equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Standing_Barbell_Calf_Raise',                              musclesFull:{primary:['Gastrocnemius'],secondary:['Soleus'],stabilizers:[]}, cues:['Stand with the balls of your feet on a step or a plate, heels hanging off.','Let your heels go down until you feel a stretch.','Push up as high as you can and hold for a second.','Lower slowly.'], commonErrors:['Only moving a little','Bouncing at the bottom'], youtubeId:'gwLzBJYoWlI', exrxSlug:'WeightExercises/Gastrocnemius/BBStandingCalfRaise' },
  calfr_bw:    { name:'Single-Leg Calf Raise',    muscle:'Calves',                      groups:['calves'],                  equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:null,                                        musclesFull:{primary:['Gastrocnemius','Soleus'],secondary:[],stabilizers:['Peroneals']}, cues:['Stand on one foot on the edge of a step, holding on only for balance.','Let your heel go down until you feel a stretch.','Push up as high as you can, hold for a second, lower slowly.','Do all reps, then the other foot.'], commonErrors:['Pulling yourself up with your hands','Only moving a little'], youtubeId:'c5Kv6-fnTj8', exrxSlug:'WeightExercises/Gastrocnemius/BWOneLegCalfRaise' },
  stepup:      { name:'Step-Ups',                 muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:null,                                        musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Calves'],stabilizers:['Core']}, cues:['Stand in front of a box about as high as your knee, or lower to begin with.','Put one whole foot on it and push through that foot until you stand on top.','Step down slowly with the other foot first.','Do all reps, then the other leg.'], commonErrors:['Pushing off with the foot on the floor','Leaning far forward'], youtubeId:'dQqApCGd5Ss', exrxSlug:'WeightExercises/Quadriceps/DBStepUp' },
  boxjump:     { name:'Box Jumps',                muscle:'Power / Legs',                groups:['quads','glutes'],          equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Front_Box_Jump',                                                 musclesFull:{primary:['Quadriceps','Gluteus Maximus','Calves'],secondary:['Hamstrings','Hip Flexors'],stabilizers:['Core']}, cues:['Start with a low box. Stand a short step in front of it.','Bend your knees, swing your arms back, then jump up with both feet.','Land softly with your whole foot on the box and your knees bent.','Stand up, then step down, one foot at a time.'], commonErrors:['Jumping back down','Landing with straight legs','A box that is too high'], youtubeId:'', exrxSlug:'WeightExercises/Quadriceps/BoxJump' },

  // ── PUSH ─────────────────────────────────────────────────────────────────
  bench_bb:    { name:'Barbell Bench Press',      muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Barbell_Bench_Press_-_Medium_Grip',                  musclesFull:{primary:['Pectoralis Major'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Rotator Cuff','Serratus Anterior','Core']}, cues:['Lie with your eyes under the bar. Hold it a little wider than your shoulders, feet flat on the floor.','Pull your shoulder blades together and down, and keep them there.','Lower the bar to your lower chest, elbows about halfway between your sides and straight out.','Push it up and slightly back, until it is over your shoulders.'], commonErrors:['Elbows straight out to the sides','Bouncing the bar off your chest','Lifting your hips off the bench'], youtubeId:'rT7DgCr-3pg', exrxSlug:'WeightExercises/PectoralMajorSternal/BBBenchPress' },
  bench_db:    { name:'Dumbbell Bench Press',     muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'Dumbbell_Bench_Press',                               musclesFull:{primary:['Pectoralis Major'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Rotator Cuff']}, cues:['Lie back with a dumbbell in each hand beside your chest, palms towards your feet.','Pull your shoulder blades together and keep them on the bench.','Press up until your arms are almost straight, the dumbbells coming a little closer.','Lower slowly until you feel a stretch in your chest.'], commonErrors:['Stopping halfway down','Wrists bending back'], youtubeId:'QsYre__-aro', exrxSlug:'WeightExercises/PectoralMajorSternal/DBBenchPress' },
  incline_bb:  { name:'Incline Barbell Press',    muscle:'Upper Chest / Shoulders',     groups:['chest','shoulders'],       equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Barbell_Incline_Bench_Press_-_Medium_Grip',          musclesFull:{primary:['Pectoralis Major (Clavicular Head)'],secondary:['Anterior Deltoid','Triceps Brachii'],stabilizers:['Rotator Cuff']}, cues:['Set the bench to a low slope, about 30 degrees. Steeper uses your shoulders more.','Hold the bar a little wider than your shoulders, shoulder blades pulled together.','Lower it to your upper chest, just below the collarbone.','Push up until your arms are almost straight.'], commonErrors:['A bench that is too steep','The bar drifting towards your neck','Elbows straight out to the sides'], youtubeId:'jPLdzuHckI8', exrxSlug:'WeightExercises/PectoralMajorClavicular/BBInclineBenchPress' },
  incline_db:  { name:'Incline DB Press',         muscle:'Upper Chest',                 groups:['chest'],                   equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'Incline_Dumbbell_Press',                       musclesFull:{primary:['Pectoralis Major (Clavicular Head)'],secondary:['Anterior Deltoid','Triceps Brachii'],stabilizers:['Rotator Cuff']}, cues:['Set the bench to a low slope, about 30 degrees.','Start with the dumbbells beside your upper chest, elbows a little tucked in.','Press up until your arms are almost straight, then lower slowly.'], commonErrors:['A bench that is too steep','Wrists bending back'], youtubeId:'IP4oeKh1Sd4', exrxSlug:'WeightExercises/PectoralMajorClavicular/DBInclineBenchPress' },
  ohp_bb:      { name:'Overhead Press (Barbell)', muscle:'Shoulders / Triceps',         groups:['shoulders','triceps'],     equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Standing_Military_Press',                             musclesFull:{primary:['Anterior Deltoid','Medial Deltoid'],secondary:['Triceps Brachii','Upper Trapezius'],stabilizers:['Core','Rotator Cuff','Serratus Anterior']}, cues:['Stand with the bar at your collarbone, hands just outside your shoulders.','Tighten your stomach and squeeze your glutes.','Move your head back a little and press the bar straight up past your face.','Finish with your arms straight and the bar over the middle of your feet, then lower it the same way.'], commonErrors:['Leaning back to get it up','Pressing the bar forward instead of straight up','Stopping before your arms are straight'], youtubeId:'CnBmiBqp-AI', exrxSlug:'WeightExercises/DeltoidAnterior/BBMilitaryPress' },
  ohp_db:      { name:'Seated DB Shoulder Press', muscle:'Shoulders',                   groups:['shoulders','triceps'],     equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'Dumbbell_Shoulder_Press',                            musclesFull:{primary:['Anterior Deltoid','Medial Deltoid'],secondary:['Triceps Brachii','Upper Trapezius'],stabilizers:['Rotator Cuff']}, cues:['Sit tall with a dumbbell on each side of your head, about ear height.','Press up and slightly together until your arms are almost straight.','Lower back to ear height under control.'], commonErrors:['Arching your back','Wrists bending back','The dumbbells drifting behind your head'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidAnterior/DBSeatedPress' },
  pushup:      { name:'Push-Up',                  muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:'Pushups',                                   musclesFull:{primary:['Pectoralis Major'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Core','Serratus Anterior']}, cues:['Hands a little wider than your shoulders, body in one straight line from head to heels.','Lower yourself until your chest almost touches the floor.','Elbows point back at an angle, not straight out.','Push up until your arms are straight.'], commonErrors:['Hips sagging. Tighten your stomach and glutes.','Elbows straight out to the sides','Stopping halfway down'], youtubeId:'0pkjOk0EiAk', exrxSlug:'WeightExercises/PectoralMajorSternal/PushUp' },
  dips:        { name:'Dips',                     muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['full_gym','home_basic'],                  diff:'int', type:'compound', imgKey:'Dips_-_Chest_Version',                               musclesFull:{primary:['Pectoralis Major','Triceps Brachii'],secondary:['Anterior Deltoid'],stabilizers:['Rotator Cuff','Core']}, cues:['Hold yourself up on straight arms, shoulders away from your ears.','Bend your elbows and lower until your upper arms are about level with the floor.','Push back up until your arms are straight.','Leaning forward uses your chest more, staying upright your triceps.'], commonErrors:['Shoulders creeping up to your ears','Swinging your legs to help','Going deeper than feels good in your shoulders'], youtubeId:'', exrxSlug:'WeightExercises/PectoralMajorSternal/Dip' },
  cable_fly:   { name:'Cable Chest Flyes',        muscle:'Chest',                       groups:['chest'],                   equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Cable_Crossover',                                   musclesFull:{primary:['Pectoralis Major'],secondary:['Anterior Deltoid'],stabilizers:[]}, cues:['Stand between the cables with a handle in each hand, arms out wide, elbows a little bent.','Bring your hands together in front of you in a wide arc, as if hugging a tree.','Squeeze for a second, then let your arms open slowly.','Keep the same bend in your elbows all the time.'], commonErrors:['Bending your elbows more, so it turns into a press','So heavy that you have to lean into it'], youtubeId:'Iwe6AmxVf7o', exrxSlug:'WeightExercises/PectoralMajorSternal/CableCrossover' },
  db_fly:      { name:'Dumbbell Chest Fly',       muscle:'Chest',                       groups:['chest'],                   equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Dumbbell_Flyes',                                     musclesFull:{primary:['Pectoralis Major'],secondary:['Anterior Deltoid'],stabilizers:['Biceps Brachii']}, cues:['Lie on a bench with the dumbbells above your chest, palms facing each other, elbows a little bent.','Open your arms in a wide arc until you feel a stretch in your chest.','Bring them back together the same way.','Go lighter than for a press.'], commonErrors:['Too heavy','Bending your elbows more, so it turns into a press','Dropping quickly into the stretch'], youtubeId:'eozdVDA78K0', exrxSlug:'WeightExercises/PectoralMajorSternal/DBFly' },
  lat_raise:   { name:'Lateral Raises',           muscle:'Side Delts',                  groups:['shoulders'],               equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Side_Lateral_Raise',                                 musclesFull:{primary:['Deltoid (Medial)'],secondary:['Supraspinatus','Trapezius (Upper)'],stabilizers:[]}, cues:['Stand with a light dumbbell in each hand, elbows a little bent.','Raise your arms out to the sides, elbows leading, up to shoulder height.','Lower slowly.'], commonErrors:['Too heavy, so you shrug or swing','Shoulders going up to your ears','Going higher than your shoulders'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidLateral/DBArkLateralRaise' },
  front_raise: { name:'Front Raises',             muscle:'Front Delts',                 groups:['shoulders'],               equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Front_Dumbbell_Raise',                               musclesFull:{primary:['Anterior Deltoid'],secondary:['Pectoralis Major (Clavicular)'],stabilizers:[]}, cues:['Stand with a light dumbbell in each hand in front of your thighs.','Raise your arms in front of you to shoulder height, elbows almost straight.','Lower slowly.'], commonErrors:['Swinging your body','Going higher than your shoulders'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidAnterior/DBFrontRaise' },
  tri_push:    { name:'Tricep Pushdowns',         muscle:'Triceps',                     groups:['triceps'],                 equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Triceps_Pushdown',                                   musclesFull:{primary:['Triceps Brachii (Lateral & Medial Heads)'],secondary:[],stabilizers:[]}, cues:['Stand close to the cable with your elbows at your sides.','Push down until your arms are straight.','Let the handle come up slowly. Only your forearms move.'], commonErrors:['Elbows moving out or forward','Leaning on the bar with your body','Stopping before your arms are straight'], youtubeId:'', exrxSlug:'WeightExercises/TricepsBrachii/CablePushdown' },
  tri_oh:      { name:'Overhead Tricep Extension',muscle:'Triceps',                     groups:['triceps'],                 equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Seated_Triceps_Press',                               musclesFull:{primary:['Triceps Brachii (Long Head)'],secondary:[],stabilizers:['Core']}, cues:['Hold the weight over your head with your elbows pointing up.','Bend your elbows and lower it behind your head until you feel a stretch.','Straighten your arms again. Your upper arms stay still.'], commonErrors:['Elbows drifting far apart','Upper arms moving','Arching your back'], youtubeId:'YbX7Wd8jQ-Q', exrxSlug:'WeightExercises/TricepsBrachii/DBTricepsExtension' },
  skull:       { name:'Skull Crushers (EZ Bar)',  muscle:'Triceps',                     groups:['triceps'],                 equip:['full_gym'],                              diff:'int', type:'isolation', imgKey:'EZ-Bar_Skullcrusher',                               musclesFull:{primary:['Triceps Brachii (Long Head)'],secondary:[],stabilizers:[]}, cues:['Lie on a bench with the bar over your chest, arms straight.','Bend only your elbows and lower the bar slowly towards your forehead.','Straighten your arms again. Your elbows keep pointing at the ceiling.'], commonErrors:['Elbows drifting apart','Too heavy to stop above your forehead'], youtubeId:'ir5PsbniVSc', exrxSlug:'WeightExercises/TricepsBrachii/EZBarLyingTricepsExtension' },
  cgbench:     { name:'Close-Grip Bench Press',   muscle:'Triceps / Chest',             groups:['triceps','chest'],         equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Close-Grip_Barbell_Bench_Press',                     musclesFull:{primary:['Triceps Brachii'],secondary:['Pectoralis Major','Anterior Deltoid'],stabilizers:['Rotator Cuff']}, cues:['Lie on a bench and hold the bar about shoulder width.','Lower it to your lower chest with your elbows close to your body.','Push up until your arms are straight.'], commonErrors:['Hands so close that your wrists hurt','Elbows moving out'], youtubeId:'', exrxSlug:'WeightExercises/TricepsBrachii/BBCloseGripBenchPress' },
  pushpress:   { name:'Push Press',               muscle:'Shoulders / Power',           groups:['shoulders','triceps'],     equip:['full_gym'],                              diff:'adv', type:'compound', imgKey:'Push_Press',                                                 musclesFull:{primary:['Deltoids','Triceps Brachii'],secondary:['Quadriceps','Gluteus Maximus','Upper Trapezius'],stabilizers:['Core','Rotator Cuff']}, cues:['Stand with the bar at your collarbone, hands just outside your shoulders.','Bend your knees a few inches, back upright.','Push up hard with your legs, and press the bar over your head as it rises.','Finish with straight arms, then bring it back to your shoulders.'], commonErrors:['Dipping too deep, or leaning forward as you dip','Pressing before your legs have done their part'], youtubeId:'iaBVSJm78ko', exrxSlug:'WeightExercises/DeltoidAnterior/BBPushPress' },

  // ── PULL ─────────────────────────────────────────────────────────────────
  pullup:      { name:'Pull-Ups',                 muscle:'Lats / Biceps',               groups:['back','biceps'],           equip:['full_gym','home_basic','bodyweight'],     diff:'int', type:'compound', imgKey:'Pullups',                             musclesFull:{primary:['Latissimus Dorsi'],secondary:['Biceps Brachii','Rhomboids','Lower Trapezius'],stabilizers:['Core','Rear Deltoid']}, cues:['Hang from the bar with straight arms, palms away from you, hands a little wider than your shoulders.','Pull your shoulders down, then your elbows towards your sides.','Pull until your chin is over the bar.','Lower slowly until your arms are straight.'], commonErrors:['Stopping before your arms are straight','Kicking with your legs'], youtubeId:'eGo4IYlbE5g', exrxSlug:'WeightExercises/LatissimusDorsi/PullUp' },
  chinup:      { name:'Chin-Ups',                 muscle:'Lats / Biceps',               groups:['back','biceps'],           equip:['full_gym','home_basic','bodyweight'],     diff:'int', type:'compound', imgKey:'Chin-Up',                      musclesFull:{primary:['Latissimus Dorsi','Biceps Brachii'],secondary:['Rhomboids','Lower Trapezius'],stabilizers:['Core']}, cues:['Hang from the bar with straight arms, palms towards you, hands about shoulder width.','Pull your elbows down to your sides until your chin is over the bar.','Lower slowly until your arms are straight.'], commonErrors:['Stopping before your arms are straight','Kicking with your legs'], youtubeId:'brhRXlOhsAM', exrxSlug:'WeightExercises/LatissimusDorsi/ChinUp' },
  lat_pull:    { name:'Lat Pulldown',             muscle:'Lats',                        groups:['back','biceps'],           equip:['full_gym'],                              diff:'beg', type:'compound', imgKey:'Wide-Grip_Lat_Pulldown',                              musclesFull:{primary:['Latissimus Dorsi'],secondary:['Biceps Brachii','Rhomboids','Rear Deltoid'],stabilizers:['Core']}, cues:['Sit with your thighs held under the pad and take the bar a little wider than your shoulders.','Lean back slightly and pull the bar to your upper chest, elbows going down.','Hold for a second, then let it up slowly until your arms are straight.'], commonErrors:['Pulling behind your neck','Swinging back and forth'], youtubeId:'JGeRYIZdojU', exrxSlug:'WeightExercises/LatissimusDorsi/CablePulldown' },
  row_bb:      { name:'Barbell Bent-Over Row',    muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Bent_Over_Barbell_Row',                              musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid','Erector Spinae'],stabilizers:['Core','Hamstrings']}, cues:['Hold the bar, push your hips back and lean forward until your upper body is about halfway to level. Back flat.','Pull the bar to your belly button, elbows leading.','Squeeze your shoulder blades together, then lower until your arms are straight.'], commonErrors:['Standing up a little more with every rep','Rounding your lower back'], youtubeId:'FWJR5Ve8bnQ', exrxSlug:'WeightExercises/LatissimusDorsi/BBBentOverRow' },
  row_db:      { name:'Dumbbell Row',             muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'One-Arm_Dumbbell_Row',                               musclesFull:{primary:['Latissimus Dorsi','Rhomboids'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core','Erector Spinae']}, cues:['Put one hand and one knee on a bench, back flat, the dumbbell hanging from the other arm.','Pull it towards your hip, elbow close to your body.','Lower until your arm is straight and you feel a stretch.','Do all reps, then the other side.'], commonErrors:['Turning your upper body to lift it','Pulling to your chest instead of your hip'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/DBOneArmBentOverRow' },
  row_cable:   { name:'Seated Cable Row',         muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['full_gym'],                              diff:'beg', type:'compound', imgKey:'Seated_Cable_Rows',                                  musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core','Erector Spinae']}, cues:['Sit tall with your knees a little bent and your arms straight.','Pull the handle to your stomach, elbows close to your body.','Squeeze your shoulder blades together, then let your arms go straight slowly.'], commonErrors:['Rocking back and forth','Rounding your back as the weight goes forward'], youtubeId:'GZbfZ033f74', exrxSlug:'WeightExercises/LatissimusDorsi/CableSeatedRow' },
  row_chest:   { name:'Chest-Supported Row',      muscle:'Back',                        groups:['back'],                    equip:['full_gym'],                              diff:'beg', type:'compound', imgKey:'Dumbbell_Incline_Row',                                                 musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:[]}, cues:['Lie face down on a sloped bench with a dumbbell in each hand.','Pull your elbows back until the dumbbells are beside your ribs.','Squeeze your shoulder blades together, then lower slowly.'], commonErrors:['Your chest leaving the bench','Lifting your shoulders to your ears'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/DBInclinedRow' },
  row_tbar:    { name:'T-Bar Row',                muscle:'Back / Lats',                 groups:['back','biceps'],           equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'T-Bar_Row_with_Handle',                              musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Erector Spinae'],stabilizers:['Core','Hamstrings']}, cues:['Stand over the bar, push your hips back and lean well forward, back flat.','Pull the handle to your stomach.','Squeeze your shoulder blades together, then lower until your arms are straight.'], commonErrors:['Standing up too much','Rounding your back'], youtubeId:'KDEl3AmZbVE', exrxSlug:'WeightExercises/LatissimusDorsi/TBarRow' },
  face_pull:   { name:'Face Pulls',               muscle:'Rear Delts / Rotator Cuff',  groups:['shoulders','back'],        equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Face_Pull',                                          musclesFull:{primary:['Posterior Deltoid','Infraspinatus','Teres Minor'],secondary:['Middle Trapezius','Rhomboids'],stabilizers:[]}, cues:['Set the cable to about the height of your face, with a rope.','Pull the rope towards your nose, elbows high and out.','Finish with your hands beside your ears, thumbs pointing back.','Let your arms go straight slowly.'], commonErrors:['Pulling to your neck or chest','Too heavy, so you lean back'], youtubeId:'0Po47vvj9g4', exrxSlug:'WeightExercises/DeltoidPosterior/CableFacePull' },
  shrug_bb:    { name:'Barbell Shrugs',           muscle:'Traps',                       groups:['traps'],                   equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Barbell_Shrug',                                      musclesFull:{primary:['Upper Trapezius'],secondary:['Levator Scapulae'],stabilizers:[]}, cues:['Stand tall with the bar in front of your thighs, arms straight.','Lift your shoulders straight up towards your ears.','Hold for a second, then lower slowly.'], commonErrors:['Rolling your shoulders','So heavy that they hardly move'], youtubeId:'', exrxSlug:'WeightExercises/TrapeziusUpper/BBShrug' },
  shrug_db:    { name:'Dumbbell Shrugs',          muscle:'Traps',                       groups:['traps'],                   equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Dumbbell_Shrug',                                     musclesFull:{primary:['Upper Trapezius'],secondary:['Levator Scapulae'],stabilizers:[]}, cues:['Stand tall with a dumbbell at each side, arms straight.','Lift your shoulders straight up towards your ears.','Hold for a second, then lower slowly.'], commonErrors:['Rolling your shoulders','No pause at the top'], youtubeId:'g6qbq4Lf1FI', exrxSlug:'WeightExercises/TrapeziusUpper/DBShrug' },
  str_pull:    { name:'Straight-Arm Pulldown',    muscle:'Lats',                        groups:['back'],                    equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Straight-Arm_Pulldown',                                                 musclesFull:{primary:['Latissimus Dorsi'],secondary:['Teres Major','Long Head Triceps'],stabilizers:['Core']}, cues:['Stand facing a high cable, lean forward a little, arms straight in front of you.','Push the bar down in an arc until it reaches your thighs.','Let it up slowly. Your arms stay almost straight.'], commonErrors:['Bending your elbows','Too heavy, so your whole body moves'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/CableStraightArmPulldown' },

  // ── ARMS ─────────────────────────────────────────────────────────────────
  curl_bb:     { name:'Barbell Curls',            muscle:'Biceps',                      groups:['biceps'],                  equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Barbell_Curl',                                       musclesFull:{primary:['Biceps Brachii'],secondary:['Brachialis','Brachioradialis'],stabilizers:[]}, cues:['Stand tall, arms straight, palms forward, elbows at your sides.','Curl the bar up to your shoulders.','Lower slowly until your arms are almost straight.','If a straight bar hurts your wrists, use an EZ bar.'], commonErrors:['Leaning back or swinging','Elbows moving forward','Dropping the bar on the way down'], youtubeId:'', exrxSlug:'WeightExercises/BicepsBrachii/BBCurl' },
  curl_db:     { name:'Dumbbell Bicep Curl',      muscle:'Biceps',                      groups:['biceps'],                  equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Dumbbell_Alternate_Bicep_Curl',                      musclesFull:{primary:['Biceps Brachii'],secondary:['Brachialis','Brachioradialis'],stabilizers:[]}, cues:['Stand tall with a dumbbell in each hand, elbows at your sides.','Curl up and turn your palms towards your shoulders. Both arms together or one at a time.','Lower slowly until your arms are straight.'], commonErrors:['Swinging','Rushing the way down'], youtubeId:'sAq_ocpRh_I', exrxSlug:'WeightExercises/BicepsBrachii/DBCurl' },
  curl_hammer: { name:'Hammer Curls',             muscle:'Brachialis / Forearms',       groups:['biceps','forearms'],       equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Hammer_Curls',                                       musclesFull:{primary:['Brachialis','Brachioradialis'],secondary:['Biceps Brachii'],stabilizers:[]}, cues:['Stand tall with a dumbbell in each hand, thumbs pointing forward.','Curl up to your shoulders with your thumbs still on top.','Lower slowly until your arms are straight.'], commonErrors:['Turning your wrists','Swinging'], youtubeId:'TwD-YGVP4Bk', exrxSlug:'WeightExercises/BicepsBrachii/DBHammerCurl' },
  curl_incline:{ name:'Incline Dumbbell Curl',    muscle:'Biceps (Long Head)',           groups:['biceps'],                  equip:['full_gym','dumbbells'],                  diff:'int', type:'isolation', imgKey:'Incline_Dumbbell_Curl',                              musclesFull:{primary:['Biceps Brachii (Long Head)'],secondary:['Brachialis'],stabilizers:[]}, cues:['Lie back on a bench at about 45 to 60 degrees and let your arms hang straight down.','Curl up without moving your elbows forward.','Lower slowly until your arms are straight and you feel a stretch.'], commonErrors:['Elbows moving forward','Rushing the way down','Lifting your head and shoulders off the bench'], youtubeId:'', exrxSlug:'WeightExercises/BicepsBrachii/DBInclineCurl' },
  farmer:      { name:'Farmer Carries',           muscle:'Grip / Full Body',            groups:['forearms','traps','core'],  equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'Farmers_Walk',                                                 musclesFull:{primary:['Forearms','Upper Trapezius'],secondary:['Core','Quadriceps','Hamstrings'],stabilizers:['Erector Spinae','Shoulder Stabilizers']}, cues:['Pick up a heavy weight in each hand with a flat back.','Stand tall, shoulders down.','Walk with short, quick steps.','Put them down the way you picked them up.'], commonErrors:['Leaning to one side','Shoulders creeping up'], youtubeId:'', exrxSlug:'WeightExercises/Forearm/DBFarmerWalk' },

  // ── ARMY FITNESS TEST (Project 500) ──────────────────────────────────────
  // No animation or still exists for these in any source this app licenses, so
  // they carry written steps and the tutorial search card — not a borrowed
  // picture of a different movement.
  hr_pushup:   { name:'Hand-Release Push-Up',     muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'int', type:'compound', imgKey:null, curated:true, musclesFull:{primary:['Pectoralis Major','Triceps Brachii'],secondary:['Anterior Deltoid'],stabilizers:['Core','Serratus Anterior']}, cues:['Lie face down, hands flat beside your chest, feet together or up to a boot\'s width apart.','Push up until your arms are straight, your whole body rising as one.','Lower until your chest is on the ground.','Lift your hands off the ground, move your arms out, and bring them back under your shoulders.','Push up again. That is one rep. The test is two minutes.'], commonErrors:['Hips lifting first, or sagging','Resting on the ground','Hands not leaving the ground'], youtubeId:'' },
  lat_shuffle: { name:'Lateral Shuffle',          muscle:'Conditioning / Agility',      groups:['quads','glutes'],          equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:null, curated:true, timed:true, musclesFull:{primary:['Gluteus Medius','Quadriceps'],secondary:['Adductors','Calves'],stabilizers:['Core']}, cues:['Stand with your hips back, knees bent, weight on the front of your feet.','Push off with one leg and step sideways. Your feet never cross.','Stay low, without bobbing up and down.','Face the same way on the way back, so that both sides lead.'], commonErrors:['Crossing your feet','Standing up between steps'], youtubeId:'' },
  sdc:         { name:'Sprint-Drag-Carry',        muscle:'Conditioning (AFT event)',    groups:['quads','glutes','core'],   equip:['full_gym'],                              diff:'adv', type:'compound', imgKey:null, curated:true, timed:true, musclesFull:{primary:['Quadriceps','Gluteus Maximus','Hamstrings'],secondary:['Forearms','Trapezius','Core'],stabilizers:['Calves']}, cues:['Five times 50 m, back to back, 25 m out and 25 m back: sprint, sled drag, sideways shuffle, kettlebell carry, sprint.','Drag the sled walking backwards, low, with straight arms.','Shuffle facing one way out and the same way back. Your feet never cross.','Carry the two kettlebells with short, quick steps and your shoulders down.','Touch the line at every turn. A lap without it does not count.'], commonErrors:['Going out too fast on the first sprint','Standing upright on the drag','Long, slow steps on the carry'], youtubeId:'' },

  // ── CORE ─────────────────────────────────────────────────────────────────
  plank:       { name:'Plank',                    muscle:'Core',                        groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:'Plank',                                     musclesFull:{primary:['Rectus Abdominis','Transverse Abdominis'],secondary:['Obliques','Erector Spinae'],stabilizers:['Shoulders','Glutes']}, cues:['Rest on your forearms and toes, elbows under your shoulders.','Make one straight line from head to heels.','Squeeze your glutes and tighten your stomach.','Keep breathing. Stop when your hips start to drop.'], commonErrors:['Hips sagging','Hips too high','Holding your breath'], youtubeId:'pSHjTRCQxIw', exrxSlug:'WeightExercises/RectusAbdominis/Plank' },
  deadbug:     { name:'Dead Bug',                 muscle:'Core (Anti-Extension)',       groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:'Dead_Bug',                                        musclesFull:{primary:['Transverse Abdominis','Rectus Abdominis'],secondary:['Hip Flexors','Obliques'],stabilizers:[]}, cues:['Lie on your back, arms up, knees bent over your hips.','Press your lower back into the floor.','Slowly lower one arm and the opposite leg while you breathe out.','Go only as far as your back stays flat, come back, and change sides.'], commonErrors:['Lower back lifting off the floor','Going too fast'], youtubeId:'', exrxSlug:'WeightExercises/RectusAbdominis/DeadBug' },
  pallof:      { name:'Pallof Press',             muscle:'Core (Anti-Rotation)',        groups:['core'],                    equip:['full_gym','home_basic'],                  diff:'int', type:'isolation', imgKey:'Pallof_Press',                                                 musclesFull:{primary:['Obliques','Transverse Abdominis'],secondary:['Rectus Abdominis'],stabilizers:['Shoulders','Hip Stabilizers']}, cues:['Stand sideways to the cable, holding the handle in both hands at your chest.','Step away until the cable pulls. Feet about shoulder width.','Push your hands straight out and do not let the cable turn you.','Hold for a second, then come back. Do both sides.'], commonErrors:['Your body turning towards the cable','Standing too close, so there is no pull'], youtubeId:'', exrxSlug:'WeightExercises/Obliques/CablePallofPress' },
  hollow:      { name:'Hollow Body Hold',         muscle:'Core',                        groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'int', type:'isolation', imgKey:null,                                        musclesFull:{primary:['Rectus Abdominis','Transverse Abdominis'],secondary:['Hip Flexors','Obliques'],stabilizers:[]}, cues:['Lie on your back and press your lower back into the floor.','Lift your shoulders and your straight legs a little, arms over your head.','Hold it, and keep breathing.','If your back lifts, bend your knees or bring your arms to your sides.'], commonErrors:['Lower back lifting off the floor','Holding on longer than you can stay flat'], youtubeId:'', exrxSlug:'WeightExercises/RectusAbdominis/HollowBodyHold' },
  legraise:    { name:'Hanging Leg Raises',       muscle:'Core / Hip Flexors',          groups:['core'],                    equip:['full_gym','home_basic'],                  diff:'int', type:'isolation', imgKey:'Hanging_Leg_Raise',                             musclesFull:{primary:['Rectus Abdominis','Hip Flexors'],secondary:['Obliques'],stabilizers:['Grip','Shoulders']}, cues:['Hang from a bar with straight arms.','Raise your legs in front of you to hip height or higher, without swinging.','Curl your hips up a little at the top, then lower slowly.','Bend your knees to make it easier.'], commonErrors:['Swinging','Dropping your legs'], youtubeId:'', exrxSlug:'WeightExercises/HipFlexors/HangingLegRaise' },
  russian:     { name:'Russian Twists',           muscle:'Obliques',                    groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:'Russian_Twist',                              musclesFull:{primary:['Obliques'],secondary:['Rectus Abdominis','Hip Flexors'],stabilizers:[]}, cues:['Sit on the floor, knees bent, and lean back about halfway with your chest up.','Turn your shoulders to one side, then to the other, your hands going beside your hip.','Lift your feet off the floor to make it harder.'], commonErrors:['Only moving your arms','Rounding your back'], youtubeId:'', exrxSlug:'WeightExercises/Obliques/RussianTwist' },
  ab_wheel:    { name:'Ab Wheel Rollout',         muscle:'Core',                        groups:['core'],                    equip:['full_gym','home_basic'],                  diff:'int', type:'isolation', imgKey:'Ab_Roller',                                          musclesFull:{primary:['Rectus Abdominis','Transverse Abdominis'],secondary:['Obliques','Lats','Shoulders'],stabilizers:[]}, cues:['Kneel with your hands on the wheel, under your shoulders.','Tighten your stomach and roll forward slowly.','Go only as far as your back stays flat, then pull yourself back with your stomach.'], commonErrors:['Hips sagging','Going further than you can come back from'], youtubeId:'', exrxSlug:'WeightExercises/RectusAbdominis/AbWheel' },
  crunch:      { name:'Crunches',                 muscle:'Core',                        groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:'Crunches',                                    musclesFull:{primary:['Rectus Abdominis'],secondary:['Obliques'],stabilizers:[]}, cues:['Lie on your back, knees bent, hands lightly behind your head.','Curl your shoulders off the floor as you breathe out. Your lower back stays down.','Lower slowly. It is a short movement.'], commonErrors:['Pulling on your neck','Sitting all the way up'], youtubeId:'Xyd_fa5zoEU', exrxSlug:'WeightExercises/RectusAbdominis/Crunch' },

  // ── CALISTHENICS ─────────────────────────────────────────────────────────
  diamond_pu:  { name:'Diamond Push-Up',          muscle:'Triceps / Chest',             groups:['triceps','chest'],         equip:['bodyweight','home_basic'],                diff:'int', type:'compound', imgKey:'Push-Ups_-_Close_Triceps_Position',                                    tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Triceps Brachii','Pectoralis Major (Sternal)'],secondary:['Anterior Deltoid'],stabilizers:['Core','Serratus Anterior']}, cues:['Make a diamond with your thumbs and first fingers on the floor, under your chest.','Body in one straight line. Lower your chest to your hands, elbows close to your sides.','Push up until your arms are straight.'], commonErrors:['Elbows moving out','Hands too far forward','Hips sagging'], youtubeId:'J0DnG1_S92I', exrxSlug:'WeightExercises/TricepsBrachii/DiamondPushUp' },
  pike_pu:     { name:'Pike Push-Up',             muscle:'Shoulders / Triceps',         groups:['shoulders','triceps'],     equip:['bodyweight','home_basic'],                diff:'int', type:'compound', imgKey:'',                                       tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Anterior Deltoid','Medial Deltoid'],secondary:['Triceps Brachii'],stabilizers:['Core','Upper Back']}, cues:['Put your hands and feet on the floor with your hips high, like an upside-down V.','Bend your elbows and lower the top of your head towards the floor.','Push back up until your arms are straight.'], commonErrors:['Hips dropping, so it turns into a push-up','Stopping halfway down'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidAnterior/PikePushUp' },
  hspu:        { name:'Handstand Push-Up',        muscle:'Shoulders / Triceps',         groups:['shoulders','triceps'],     equip:['bodyweight','home_basic'],                diff:'adv', type:'compound', imgKey:'Handstand_Push-Ups',                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Anterior Deltoid','Medial Deltoid'],secondary:['Triceps Brachii','Upper Trapezius'],stabilizers:['Core','Wrist Flexors']}, cues:['Get used to pike push-ups first, then with your feet raised.','Kick up into a handstand with your heels on a wall, hands about shoulder width.','Lower slowly until your head just touches the floor or a mat.','Press up until your arms are straight.'], commonErrors:['Dropping onto your head','Arching your back'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidAnterior/HandstandPushUp' },
  muscle_up:   { name:'Muscle-Up',                muscle:'Back / Chest / Triceps',      groups:['back','chest','triceps'],  equip:['bodyweight','home_basic'],                diff:'adv', type:'compound', imgKey:'Muscle_Up',                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Latissimus Dorsi','Pectoralis Major','Triceps Brachii'],secondary:['Biceps Brachii','Anterior Deltoid'],stabilizers:['Core','Rotator Cuff']}, cues:['Hold the bar with your wrists already over it.','Pull up as fast as you can, the bar towards your lower chest.','At the top, lean your chest over the bar.','Push up until your arms are straight.','Practise the pull and the turn over the bar separately first.'], commonErrors:['Pulling too slowly to get over the bar','One arm going over before the other'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/MuscleUp' },
  l_sit:       { name:'L-Sit',                    muscle:'Core / Hip Flexors',          groups:['core'],                    equip:['bodyweight','home_basic'],                diff:'adv', type:'isolation', imgKey:null,                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Rectus Abdominis','Hip Flexors','Iliacus'],secondary:['Triceps Brachii','Quadriceps'],stabilizers:['Shoulders','Forearms']}, cues:['Put your hands beside your hips on two bars or on the floor.','Push down until your arms are straight and your hips lift.','Hold your legs straight out in front of you.','Easier: knees bent, then one leg straight.'], commonErrors:['Shoulders creeping up to your ears','Hips dropping'], youtubeId:'', exrxSlug:'WeightExercises/HipFlexors/LSit' },
  dragon_flag: { name:'Dragon Flag',              muscle:'Core (Full)',                  groups:['core'],                    equip:['bodyweight','home_basic'],                diff:'adv', type:'isolation', imgKey:null,                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Rectus Abdominis','Transverse Abdominis'],secondary:['Obliques','Hip Flexors','Erector Spinae'],stabilizers:['Shoulders','Lats']}, cues:['Learn the hollow body hold first. This one is very hard.','Lie on a bench and hold it behind your head.','Lift your whole body until only your shoulders touch the bench.','Lower slowly in one straight line, and come back up before you touch it.'], commonErrors:['Bending at the hips','Dropping too fast'], youtubeId:'', exrxSlug:'WeightExercises/RectusAbdominis/DragonFlag' },
  pistol_sq:   { name:'Pistol Squat',             muscle:'Quads / Glutes (Unilateral)', groups:['quads','glutes'],          equip:['bodyweight','home_basic'],                diff:'adv', type:'compound', imgKey:'',                                       tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Adductors'],stabilizers:['Core','Hip Stabilizers','Ankle Stabilizers']}, cues:['Stand on one leg, the other one straight out in front of you, arms forward.','Sit down as far as you can with your heel on the floor.','Push through your whole foot to stand up.','Easier: sit down onto a box or chair, or hold on to something.'], commonErrors:['Knee falling inward','Heel lifting','Dropping into the bottom'], youtubeId:'vq5-vdgJc0I', exrxSlug:'WeightExercises/Quadriceps/PistolSquat' },
  burpee:      { name:'Burpee',                   muscle:'Full Body / Conditioning',    groups:['chest','quads','core'],    equip:['bodyweight','home_basic'],                diff:'beg', type:'compound', imgKey:'',                                            tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Quadriceps','Pectoralis Major','Deltoids'],secondary:['Core','Hamstrings','Calves'],stabilizers:['Triceps Brachii','Hip Flexors']}, cues:['From standing, squat down and put your hands on the floor.','Jump or step your feet back and do a push-up.','Bring your feet back to your hands and jump up.','Easier: leave out the push-up, or step instead of jumping.'], commonErrors:['Hips sagging as your feet go back','Landing with straight legs'], youtubeId:'dZgVxmf6jkA', exrxSlug:'WeightExercises/Quadriceps/Burpee' },
  mtn_climber: { name:'Mountain Climbers',        muscle:'Core / Conditioning',         groups:['core','quads'],            equip:['bodyweight','home_basic'],                diff:'beg', type:'compound', imgKey:'Mountain_Climbers',                                   tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Core','Hip Flexors'],secondary:['Quadriceps','Shoulders'],stabilizers:['Chest','Triceps']}, cues:['Start at the top of a push-up, hands under your shoulders.','Bring one knee towards your chest, then change legs quickly.','Keep your hips level and keep breathing.'], commonErrors:['Hips going up','Shoulders moving back behind your hands'], youtubeId:'nmwgirgXLYM', exrxSlug:'WeightExercises/HipFlexors/MountainClimber' },
  jump_sq:     { name:'Jump Squat',               muscle:'Power / Legs',                groups:['quads','glutes'],          equip:['bodyweight','home_basic'],                diff:'int', type:'compound', imgKey:'Freehand_Jump_Squat',                                        tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Quadriceps','Gluteus Maximus','Calves'],secondary:['Hamstrings','Hip Flexors'],stabilizers:['Core']}, cues:['Stand with your feet about shoulder width and squat down under control.','Jump up as high as you can, arms swinging up.','Land softly with bent knees and go into the next one.'], commonErrors:['Landing with straight legs','Knees falling inward as you land'], youtubeId:'CVaEhXotL7M', exrxSlug:'WeightExercises/Quadriceps/JumpSquat' },
  nordic_curl: { name:'Nordic Hamstring Curl',    muscle:'Hamstrings',                  groups:['hamstrings'],              equip:['bodyweight','home_basic'],                diff:'adv', type:'isolation', imgKey:null,                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Hamstrings (Eccentric Focus)'],secondary:['Gluteus Maximus'],stabilizers:['Core','Calves']}, cues:['Kneel on something soft with your feet held down firmly.','Keep a straight line from knees to head and lower yourself forward as slowly as you can.','Catch yourself with your hands and push back up.'], commonErrors:['Bending at the hips','Dropping too fast'], youtubeId:'1Tq3QdYUuHs', exrxSlug:'WeightExercises/Hamstrings/NordicHamstringCurl' },
  ring_dip:    { name:'Ring Dips',                muscle:'Chest / Triceps / Core',      groups:['chest','triceps'],         equip:['bodyweight','home_basic'],                diff:'adv', type:'compound', imgKey:'Ring_Dips',                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Pectoralis Major','Triceps Brachii'],secondary:['Anterior Deltoid'],stabilizers:['Rotator Cuff','Core','Forearms']}, cues:['Be able to do 15 dips on bars first. Rings move.','Hold yourself up on straight arms, the rings close to your body, palms turned slightly forward.','Lower until your upper arms are about level with the floor.','Push back up until your arms are straight.'], commonErrors:['Rings drifting away from your body','Going deeper than feels good in your shoulders'], youtubeId:'', exrxSlug:'WeightExercises/PectoralMajorSternal/RingDip' },
  inverted_row:{ name:'Inverted Row',             muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['bodyweight','home_basic'],                diff:'beg', type:'compound', imgKey:'Inverted_Row',                                       tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core']}, cues:['Set a bar at about waist height and hang under it, body straight, heels on the floor.','Pull your chest to the bar, elbows leading.','Lower slowly until your arms are straight.','Easier: bend your knees. Harder: put your feet on a chair.'], commonErrors:['Hips sagging','Only going halfway'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/InvertedRow' },

  // ── LEGS (added v2.9) ──────────────────────────────────────────────────────
  hack_squat:  { name:'Hack Squat',               muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Hack_Squat',                                    musclesFull:{primary:['Quadriceps'],secondary:['Gluteus Maximus','Hamstrings'],stabilizers:['Core']}, cues:['Stand with your back and shoulders flat against the pad, feet in the middle of the plate, shoulder width.','Lower slowly until your knees are bent to about 90 degrees.','Push through your whole foot, and stop just before your knees are straight.'], commonErrors:['Heels lifting','Bouncing at the bottom','Snapping your knees straight'], youtubeId:'0tn5K9NlCfo', exrxSlug:'WeightExercises/Quadriceps/SledHackSquat' },
  leg_ext:     { name:'Leg Extension',            muscle:'Quads',                       groups:['quads'],                   equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Leg_Extensions',                                     musclesFull:{primary:['Quadriceps'],secondary:[],stabilizers:[]}, cues:['Set the pad so it rests on your lower shins, your knees level with the hinge of the machine.','Straighten your legs and hold for a second.','Lower slowly.'], commonErrors:['Kicking the weight up','Letting it drop'], youtubeId:'YyvSfVjQeL0', exrxSlug:'WeightExercises/Quadriceps/LVLegExtension' },
  good_morning:{ name:'Good Morning',             muscle:'Hamstrings / Lower Back',     groups:['hamstrings','glutes'],     equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Good_Morning',                                       musclesFull:{primary:['Hamstrings','Erector Spinae'],secondary:['Gluteus Maximus'],stabilizers:['Core']}, cues:['Rest the bar on your upper back as for a squat, knees a little bent.','Push your hips back and lean forward with a flat back.','Go as low as your back stays flat, then push your hips forward to stand up.','Start very light.'], commonErrors:['Rounding your lower back','Bending your knees, so it turns into a squat'], youtubeId:'', exrxSlug:'WeightExercises/Hamstrings/BBGoodMorning' },
  glute_kickback:{ name:'Glute Kickback',         muscle:'Glutes',                      groups:['glutes'],                  equip:['bodyweight','full_gym','home_basic'],     diff:'beg', type:'isolation', imgKey:'Glute_Kickback',                                     musclesFull:{primary:['Gluteus Maximus'],secondary:['Hamstrings'],stabilizers:['Core']}, cues:['Get on your hands and knees, or hold on to the machine.','Push one heel back and up until your thigh is in line with your body.','Squeeze your glutes for a second, then lower slowly.'], commonErrors:['Arching your lower back to get higher','Swinging your leg'], youtubeId:'', exrxSlug:'WeightExercises/GluteMaximus/CableHipExtension' },
  hip_abduction:{ name:'Hip Abduction',           muscle:'Glutes (Abductors)',          groups:['glutes'],                  equip:['full_gym','home_basic'],                  diff:'beg', type:'isolation', imgKey:'Thigh_Abductor',                                     musclesFull:{primary:['Gluteus Medius','Gluteus Minimus'],secondary:['Gluteus Maximus'],stabilizers:['Core']}, cues:['Sit with your back against the pad and your knees inside the pads.','Push your knees apart as far as you can.','Hold for a second, then come back slowly.'], commonErrors:['Bouncing','Too heavy to open far'], youtubeId:'', exrxSlug:'WeightExercises/GluteMedius/LVSeatedHipAbduction' },
  hip_adduction:{ name:'Hip Adduction',           muscle:'Adductors',                   groups:['quads'],                   equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Thigh_Adductor',                                     musclesFull:{primary:['Adductors'],secondary:[],stabilizers:['Core']}, cues:['Sit with your back against the pad and your legs apart.','Squeeze your thighs together.','Hold for a second, then open slowly until you feel a stretch.'], commonErrors:['Bouncing out of the stretch','Letting the weight pull your legs open'], youtubeId:'', exrxSlug:'WeightExercises/HipAdductor/LVSeatedHipAdduction' },
  seated_calf: { name:'Seated Calf Raise',        muscle:'Calves (Soleus)',             groups:['calves'],                  equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Seated_Calf_Raise',                                  musclesFull:{primary:['Soleus'],secondary:['Gastrocnemius'],stabilizers:[]}, cues:['Sit with the pad on your thighs and the balls of your feet on the step.','Let your heels go down until you feel a stretch.','Push up as high as you can, hold for a second, lower slowly.'], commonErrors:['Bouncing','Only moving a little'], youtubeId:'JbyjNymZOt0', exrxSlug:'WeightExercises/Soleus/LVSeatedCalfRaise' },

  // ── PUSH (added v2.9) ──────────────────────────────────────────────────────
  decline_bench:{ name:'Decline Bench Press',     muscle:'Lower Chest / Triceps',       groups:['chest','triceps'],         equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Decline_Barbell_Bench_Press',                        musclesFull:{primary:['Pectoralis Major (Sternal Head)'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Rotator Cuff']}, cues:['Lock your legs in before you take the bar.','Pull your shoulder blades together and keep them there.','Lower the bar slowly to your lower chest.','Push up until your arms are almost straight.'], commonErrors:['Bouncing the bar off your chest','Elbows straight out to the sides'], youtubeId:'LfyQBUKR8SE', exrxSlug:'WeightExercises/PectoralMajorSternal/BBDeclineBenchPress' },
  machine_press:{ name:'Machine Chest Press',     muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['full_gym'],                              diff:'beg', type:'compound', imgKey:'Machine_Bench_Press',                                musclesFull:{primary:['Pectoralis Major'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Rotator Cuff']}, cues:['Set the seat so that the handles are level with the middle of your chest.','Keep your shoulders back against the pad and push the handles forward.','Stop just before your arms are straight, then come back slowly.'], commonErrors:['Seat too high or too low','Shoulders rolling forward'], youtubeId:'xUm0BiZCWlQ', exrxSlug:'WeightExercises/PectoralMajorSternal/LVChestPress' },
  arnold_press:{ name:'Arnold Press',             muscle:'Shoulders',                   groups:['shoulders','triceps'],     equip:['full_gym','dumbbells','home_basic'],      diff:'int', type:'compound', imgKey:'Arnold_Dumbbell_Press',                              musclesFull:{primary:['Anterior Deltoid','Medial Deltoid'],secondary:['Triceps Brachii','Upper Trapezius'],stabilizers:['Rotator Cuff','Core']}, cues:['Hold the dumbbells in front of your shoulders, palms towards you.','Press up and turn your palms forward on the way.','Turn them back as you lower.'], commonErrors:['Rushing the turn','Arching your lower back'], youtubeId:'6Z15_WdXmVw', exrxSlug:'WeightExercises/DeltoidAnterior/DBArnoldPress' },
  upright_row: { name:'Upright Row',              muscle:'Shoulders / Traps',           groups:['shoulders','traps'],       equip:['full_gym','dumbbells','home_basic'],      diff:'int', type:'compound', imgKey:'Upright_Barbell_Row',                                musclesFull:{primary:['Medial Deltoid','Upper Trapezius'],secondary:['Biceps Brachii'],stabilizers:['Core']}, cues:['Hold the bar a little wider than your shoulders, in front of your thighs.','Pull it up along your body, elbows leading, to the lower part of your chest.','Lower slowly. If it pinches in your shoulder, choose another exercise.'], commonErrors:['Pulling higher than your chest','Swinging'], youtubeId:'amCU-ziHITM', exrxSlug:'WeightExercises/DeltoidLateral/BBUprightRow' },

  // ── PULL (added v2.9) ──────────────────────────────────────────────────────
  pullover:    { name:'Dumbbell Pullover',        muscle:'Lats / Chest',                groups:['back','chest'],            equip:['full_gym','dumbbells','home_basic'],      diff:'int', type:'isolation', imgKey:'Bent-Arm_Dumbbell_Pullover',                         musclesFull:{primary:['Latissimus Dorsi','Pectoralis Major'],secondary:['Triceps (Long Head)','Serratus Anterior'],stabilizers:['Core']}, cues:['Lie on a bench and hold one dumbbell over your chest in both hands, elbows a little bent.','Lower it behind your head in an arc until you feel a stretch.','Bring it back over your chest the same way.'], commonErrors:['Bending your elbows more and more','Arching your back off the bench'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/DBStraightArmPullover' },
  rear_delt_fly:{ name:'Rear Delt Fly',           muscle:'Rear Delts',                  groups:['shoulders','back'],        equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Reverse_Flyes',                                      musclesFull:{primary:['Posterior Deltoid'],secondary:['Rhomboids','Middle Trapezius'],stabilizers:[]}, cues:['Push your hips back and lean well forward, back flat, a light dumbbell in each hand.','Raise your arms out to the sides, elbows a little bent.','Squeeze your shoulder blades together, then lower slowly.'], commonErrors:['Swinging','Pulling your elbows back, so it turns into a row'], youtubeId:'EA7u4Q_8HQ0', exrxSlug:'WeightExercises/DeltoidPosterior/DBSeatedRearLateralRaise' },
  pendlay_row: { name:'Pendlay Row',              muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['full_gym'],                              diff:'adv', type:'compound', imgKey:'Bent_Over_Barbell_Row',                              musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid','Erector Spinae'],stabilizers:['Core','Hamstrings']}, cues:['Start with the bar on the floor, your upper body level with the floor, back flat.','Pull the bar fast to the bottom of your chest.','Put it back on the floor and begin again from still.'], commonErrors:['Your upper body coming up as you pull','Bouncing the bar'], youtubeId:'ZlRrIsoDpKg', exrxSlug:'WeightExercises/LatissimusDorsi/BBPendlayRow' },
  preacher_curl:{ name:'Preacher Curl',           muscle:'Biceps',                      groups:['biceps'],                  equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Preacher_Curl',                                      musclesFull:{primary:['Biceps Brachii (Short Head)'],secondary:['Brachialis'],stabilizers:[]}, cues:['Sit with your upper arms flat on the pad.','Curl the bar up without lifting your elbows.','Lower slowly until your arms are almost straight.'], commonErrors:['Bouncing at the bottom','Elbows lifting off the pad'], youtubeId:'fIWP-FRFNU0', exrxSlug:'WeightExercises/BicepsBrachii/BBPreacherCurl' },
  cable_curl:  { name:'Cable Curl',               muscle:'Biceps',                      groups:['biceps'],                  equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Standing_Biceps_Cable_Curl',                         musclesFull:{primary:['Biceps Brachii'],secondary:['Brachialis','Brachioradialis'],stabilizers:['Core']}, cues:['Stand facing a low cable, elbows at your sides.','Curl the handle up to your shoulders and squeeze.','Lower slowly until your arms are straight.'], commonErrors:['Elbows moving forward','Leaning back'], youtubeId:'NFzTWp2qpiE', exrxSlug:'WeightExercises/BicepsBrachii/CableCurl' },
  concentration_curl:{ name:'Concentration Curl', muscle:'Biceps (Peak)',               groups:['biceps'],                  equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Concentration_Curls',                                musclesFull:{primary:['Biceps Brachii'],secondary:['Brachialis'],stabilizers:[]}, cues:['Sit and rest the back of your upper arm against the inside of your thigh.','Curl the dumbbell up to your shoulder.','Lower slowly until your arm is straight. Do all reps, then the other arm.'], commonErrors:['Swinging the dumbbell','Your arm leaving your thigh'], youtubeId:'0AUGkch3tzc', exrxSlug:'WeightExercises/BicepsBrachii/DBConcentrationCurl' },
  reverse_curl:{ name:'Reverse Curl',             muscle:'Forearms / Biceps',           groups:['forearms','biceps'],       equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Reverse_Barbell_Curl',                               musclesFull:{primary:['Brachioradialis','Brachialis'],secondary:['Biceps Brachii','Wrist Extensors'],stabilizers:[]}, cues:['Stand tall with your palms facing back, elbows at your sides.','Curl the bar up with your wrists straight.','Lower slowly. Go lighter than for a normal curl.'], commonErrors:['Wrists bending','Swinging'], youtubeId:'nRgxYX2Ve9w', exrxSlug:'WeightExercises/Brachioradialis/BBReverseCurl' },

  // ── FOREARMS (added v2.9) ──────────────────────────────────────────────────
  wrist_curl:  { name:'Wrist Curl',               muscle:'Forearms (Flexors)',          groups:['forearms'],                equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench',           musclesFull:{primary:['Wrist Flexors'],secondary:[],stabilizers:[]}, cues:['Rest your forearms on a bench or your thighs, palms up, hands over the edge.','Let the weight roll down to your fingertips.','Close your hands and curl your wrists up, hold for a second.'], commonErrors:['Lifting your forearms','Too heavy to move far'], youtubeId:'', exrxSlug:'WeightExercises/WristFlexors/BBWristCurl' },
  rev_wrist_curl:{ name:'Reverse Wrist Curl',     muscle:'Forearms (Extensors)',        groups:['forearms'],                equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Palms-Down_Dumbbell_Wrist_Curl_Over_A_Bench',                 musclesFull:{primary:['Wrist Extensors'],secondary:[],stabilizers:[]}, cues:['Rest your forearms on a bench or your thighs, palms down, hands over the edge.','Raise the backs of your hands as high as you can.','Lower slowly. Use a light weight.'], commonErrors:['Lifting your forearms','Too heavy to move far'], youtubeId:'', exrxSlug:'WeightExercises/WristExtensors/BBReverseWristCurl' },

  // ── CORE (added v2.9) ──────────────────────────────────────────────────────
  cable_crunch:{ name:'Cable Crunch',             muscle:'Core',                        groups:['core'],                    equip:['full_gym'],                              diff:'int', type:'isolation', imgKey:'Cable_Crunch',                                       musclesFull:{primary:['Rectus Abdominis'],secondary:['Obliques'],stabilizers:[]}, cues:['Kneel in front of a high cable and hold the rope beside your head.','Curl your chest down towards your hips. Your hips stay where they are.','Hold for a second, then come up slowly.'], commonErrors:['Bowing from the hips instead of curling','Pulling with your arms'], youtubeId:'', exrxSlug:'WeightExercises/RectusAbdominis/CableKneelingCrunch' },
  side_plank:  { name:'Side Plank',               muscle:'Obliques / Core',             groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:'Side_Bridge',                                musclesFull:{primary:['Obliques','Quadratus Lumborum'],secondary:['Transverse Abdominis','Gluteus Medius'],stabilizers:['Shoulders']}, cues:['Lie on your side, your elbow under your shoulder, legs straight.','Lift your hips until your body is one straight line.','Hold and keep breathing. Do the same on the other side.'], commonErrors:['Hips dropping','Rolling forward or back'], youtubeId:'K2VljzCC16g', exrxSlug:'WeightExercises/Obliques/SideBridge' },
  v_up:        { name:'V-Up',                     muscle:'Core',                        groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'int', type:'isolation', imgKey:'Jackknife_Sit-Up',                                          musclesFull:{primary:['Rectus Abdominis'],secondary:['Hip Flexors','Obliques'],stabilizers:[]}, cues:['Lie flat with your arms over your head and your legs straight.','Lift your arms and legs together and reach for your toes.','Lower slowly. Bend your knees to make it easier.'], commonErrors:['Throwing yourself up','Pulling with your neck'], youtubeId:'iP2fjvG0g3w', exrxSlug:'WeightExercises/RectusAbdominis/JackKnifeSitUp' },
  wood_chop:   { name:'Cable Wood Chop',          muscle:'Obliques / Core',             groups:['core'],                    equip:['full_gym','home_basic'],                  diff:'int', type:'isolation', imgKey:'Standing_Cable_Wood_Chop',                                         requires:['cable'], musclesFull:{primary:['Obliques','Transverse Abdominis'],secondary:['Rectus Abdominis','Shoulders'],stabilizers:['Hip Stabilizers']}, cues:['Set the cable high and stand sideways to it, both hands on the handle.','Pull it down across your body to the opposite hip, turning your shoulders and your back foot.','Come back slowly. Do both sides.'], commonErrors:['Only pulling with your arms','Keeping your feet and hips still'], youtubeId:'', exrxSlug:'WeightExercises/Obliques/CableChop' },

  // ── KETTLEBELL (added v3.0) ────────────────────────────────────────────────
  kb_swing:    { name:'Kettlebell Swing',         muscle:'Hamstrings / Glutes',         groups:['hamstrings','glutes'],     equip:['full_gym','home_basic'],                  diff:'int', type:'compound', imgKey:'', requires:['kettlebell'], musclesFull:{primary:['Gluteus Maximus','Hamstrings'],secondary:['Erector Spinae','Core'],stabilizers:['Shoulders','Forearms']}, cues:['Stand with the kettlebell a step in front of you, push your hips back and take it with both hands.','Swing it back between your legs, back flat.','Push your hips forward hard so that it floats up to chest height. Your arms only hold on.','Let it swing back between your legs and go again.'], commonErrors:['Squatting instead of pushing your hips back','Lifting with your arms','Rounding your lower back'], youtubeId:'YSxHifyI6s8', exrxSlug:'WeightExercises/GluteMaximus/KBTwoArmSwing' },
  kb_goblet:   { name:'Kettlebell Goblet Squat',  muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym','home_basic'],                  diff:'beg', type:'compound', imgKey:'Goblet_Squat', requires:['kettlebell'], musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Core','Adductors'],stabilizers:['Shoulders']}, cues:['Hold the kettlebell by the sides of its handle, close to your chest.','Feet about shoulder width. Sit down between your legs with your chest up.','Go down until your elbows are between your knees.','Push through your whole foot to stand up.'], commonErrors:['Leaning or rounding forward','Heels lifting'], youtubeId:'', exrxSlug:'WeightExercises/Quadriceps/KBGobletSquat' },
  kb_clean_press:{ name:'Kettlebell Clean & Press', muscle:'Shoulders / Full Body',     groups:['shoulders','triceps','quads'], equip:['full_gym','home_basic'],              diff:'adv', type:'compound', imgKey:'One-Arm_Kettlebell_Clean_and_Jerk', requires:['kettlebell'], musclesFull:{primary:['Deltoids','Triceps Brachii'],secondary:['Quadriceps','Gluteus Maximus','Core'],stabilizers:['Forearms','Upper Back']}, cues:['Swing the kettlebell up close to your body and let it land softly on your forearm, at your shoulder.','Keep your wrist straight and tighten your stomach.','Press it over your head until your arm is straight.','Lower it to your shoulder, then back down.'], commonErrors:['The kettlebell flipping over and hitting your forearm','Arching your lower back as you press'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidAnterior/KBCleanAndPress' },
  kb_snatch:   { name:'Kettlebell Snatch',        muscle:'Shoulders / Posterior Chain', groups:['shoulders','hamstrings','glutes'], equip:['full_gym','home_basic'],           diff:'adv', type:'compound', imgKey:'One-Arm_Kettlebell_Snatch', requires:['kettlebell'], musclesFull:{primary:['Deltoids','Gluteus Maximus','Hamstrings'],secondary:['Trapezius','Core'],stabilizers:['Forearms','Rotator Cuff']}, cues:['Get good at swings and presses first.','Swing the kettlebell back between your legs, then push your hips forward hard.','Pull it up close to your body and push your hand through at the top.','Finish with your arm straight over your head, then let it swing back down.'], commonErrors:['Lifting with your arm instead of your hips','The kettlebell flipping over and hitting your forearm'], youtubeId:'xQqCyl-2ixQ', exrxSlug:'WeightExercises/DeltoidAnterior/KBSnatch' },
  kb_row:      { name:'Kettlebell Row',           muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['full_gym','home_basic'],                  diff:'beg', type:'compound', imgKey:'One-Arm_Kettlebell_Row', requires:['kettlebell'], musclesFull:{primary:['Latissimus Dorsi','Rhomboids'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core','Erector Spinae']}, cues:['Push your hips back and lean forward, back flat, one hand on a bench or your thigh.','Pull the kettlebell to your hip, elbow leading.','Lower until your arm is straight. Do all reps, then the other side.'], commonErrors:['Rounding your back','Turning your upper body'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/KBOneArmRow' },

  // ── RESISTANCE BANDS (added v3.0) ──────────────────────────────────────────
  band_pull_apart:{ name:'Band Pull-Apart',       muscle:'Rear Delts / Upper Back',     groups:['shoulders','back'],        equip:['home_basic'],                             diff:'beg', type:'isolation', imgKey:'Band_Pull_Apart', requires:['resistance_bands'], musclesFull:{primary:['Posterior Deltoid','Rhomboids'],secondary:['Middle Trapezius'],stabilizers:[]}, cues:['Hold the band in front of you at shoulder height, arms straight.','Pull it apart until it touches your chest.','Squeeze your shoulder blades together, then come back slowly.'], commonErrors:['Shoulders creeping up','Bending your elbows'], youtubeId:'LoBBo1dtY6I', exrxSlug:'WeightExercises/DeltoidPosterior/BandPullApart' },
  band_press: { name:'Band Chest Press',          muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['home_basic'],                             diff:'beg', type:'compound', imgKey:null, requires:['resistance_bands'], musclesFull:{primary:['Pectoralis Major'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Core']}, cues:['Fix the band behind you at chest height and hold one end in each hand.','Push forward until your arms are straight.','Come back slowly. Step further forward to make it harder.'], commonErrors:['Letting the band snap back','A band that is not fixed firmly'], youtubeId:'6-86jEAXA08', exrxSlug:'WeightExercises/PectoralMajorSternal/BandPress' },
  band_row:    { name:'Band Row',                 muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['home_basic'],                             diff:'beg', type:'compound', imgKey:null, requires:['resistance_bands'], musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core']}, cues:['Fix the band in front of you at chest height, or sit and loop it around your feet.','Pull your hands to your ribs and squeeze your shoulder blades together.','Let your arms go straight slowly.'], commonErrors:['Leaning back','Shoulders creeping up'], youtubeId:'Y3H17rshgZE', exrxSlug:'WeightExercises/LatissimusDorsi/BandRow' },
  band_pulldown:{ name:'Band Lat Pulldown',       muscle:'Lats',                        groups:['back','biceps'],           equip:['home_basic'],                             diff:'beg', type:'compound', imgKey:null, requires:['resistance_bands','pull_up_bar'], musclesFull:{primary:['Latissimus Dorsi'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core']}, cues:['Fix the band over your head, on a bar or over a door.','Pull it down to your upper chest, elbows going down to your sides.','Let it up slowly until your arms are straight.'], commonErrors:['Leaning back','A band that is not fixed firmly'], youtubeId:'84D8bVJWB3s', exrxSlug:'WeightExercises/LatissimusDorsi/BandPulldown' },
  band_squat:  { name:'Banded Squat',             muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['home_basic'],                             diff:'beg', type:'compound', imgKey:null, requires:['resistance_bands'], musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Core'],stabilizers:['Adductors']}, cues:['Stand on the band and hold the ends at your shoulders.','Sit down between your legs with your chest up.','Stand up against the band, knees in line with your toes.'], commonErrors:['Knees falling inward','Heels lifting'], youtubeId:'duP-UZsfOaQ', exrxSlug:'WeightExercises/Quadriceps/BandSquat' },
  band_curl:   { name:'Band Biceps Curl',         muscle:'Biceps',                      groups:['biceps','forearms'],       equip:['home_basic'],                             diff:'beg', type:'isolation', imgKey:null, requires:['resistance_bands'], musclesFull:{primary:['Biceps Brachii'],secondary:['Brachialis','Forearms'],stabilizers:['Core']}, cues:['Stand on the middle of the band and hold an end in each hand, palms forward.','Keep your elbows at your sides and curl your hands up to your shoulders.','Go down slowly until your arms are straight.','Stand with your feet further apart to make it harder.'], commonErrors:['Elbows drifting forward','Leaning back to finish the rep','Letting the band pull your arms down fast'] },
  band_tri:    { name:'Band Overhead Triceps Extension', muscle:'Triceps',              groups:['triceps'],                 equip:['home_basic'],                             diff:'beg', type:'isolation', imgKey:null, requires:['resistance_bands'], musclesFull:{primary:['Triceps Brachii'],secondary:[],stabilizers:['Core','Shoulders']}, cues:['Stand on one end of the band and hold the other end behind your head with both hands.','Keep your elbows pointing up and close to your ears.','Straighten your arms over your head.','Bend them slowly until your hands are behind your neck again.'], commonErrors:['Elbows spreading wide','Arching your lower back','A band that can slip out from under your foot'] },
  band_lat_raise:{ name:'Band Lateral Raise',     muscle:'Side Delts',                  groups:['shoulders'],               equip:['home_basic'],                             diff:'beg', type:'isolation', imgKey:null, requires:['resistance_bands'], musclesFull:{primary:['Deltoid (Medial)'],secondary:['Upper Trapezius'],stabilizers:[]}, cues:['Stand on the band with one end in each hand, elbows a little bent.','Raise your arms out to the sides to shoulder height.','Lower slowly.'], commonErrors:['Shoulders creeping up','Swinging'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidLateral/BandLateralRaise' },
};

export const CARDIO_STRUCTURES = {
  zone2:      { name:'Zone 2 Easy Run',     desc:'Easy conversational pace. Heart rate 120–145 bpm.',                          begDuration:'20–25 min', intDuration:'30–35 min', advDuration:'40–45 min', zone:'Zone 2', hrRange:'120–145 bpm' },
  tempo:      { name:'Tempo Run',           desc:'Comfortably hard effort. 5 min easy → tempo → 5 min easy.',                  begDuration:'20 min',    intDuration:'25 min',    advDuration:'30 min',    zone:'Zone 3', hrRange:'146–165 bpm' },
  intervals:  { name:'VO2 Max Intervals',   desc:'5 min easy → 4–6 × 3 min hard (2 min jog recovery) → 5 min easy.',          begDuration:'25 min',    intDuration:'30 min',    advDuration:'35 min',    zone:'Zone 4', hrRange:'165–180 bpm' },
  hiit:       { name:'HIIT',                desc:'5 min warm-up → 8–10 × 30s sprint / 90s walk → 5 min cool-down.',           begDuration:'20 min',    intDuration:'25 min',    advDuration:'30 min',    zone:'Zone 4–5', hrRange:'165–195 bpm' },
  steadystate:{ name:'Steady-State Cardio', desc:'Sustained moderate effort. Bike, row, elliptical, or run.',                  begDuration:'20 min',    intDuration:'30 min',    advDuration:'45 min',    zone:'Zone 2–3', hrRange:'120–160 bpm' },
};

export const PHASE_NAMES = ['Foundation','Muscle','Strength','Peak & Power'];
export const PHASE_DESCS = [
  'Learn the lifts. Moderate weights, more reps, done well.',
  'Build muscle. More sets, and weights that go up.',
  'Get stronger. Fewer reps with heavier weights, mostly the big lifts.',
  'The heaviest weeks, and see how much you can lift now.',
];

// ═══════════════════════════════════════════
//   EQUIPMENT ITEM MODEL (v3.0)
//   Item-level requirements + subset matching,
//   layered on top of the legacy `equip[]` presets.
// ═══════════════════════════════════════════

// The individual equipment items a user can own. `bodyweight` is implicit
// (an exercise with requires:[] needs nothing) and never shown as a chip.
// `icon` is a name for ui.js icon(), not an emoji.
export const EQUIP_ITEMS = [
  { id:'dumbbells',       label:'Dumbbells',      icon:'dumbbell' },
  { id:'barbell',         label:'Barbell',        icon:'ff-barbell' },
  { id:'bench',           label:'Bench',          icon:'ff-bench' },
  { id:'kettlebell',      label:'Kettlebell',     icon:'ff-kettlebell' },
  { id:'resistance_bands',label:'Resistance Bands',icon:'ff-band' },
  { id:'cable',           label:'Cable Machine',  icon:'ff-cable' },
  { id:'pull_up_bar',     label:'Pull-Up Bar',    icon:'ff-pullup-bar' },
  { id:'machine',         label:'Weight Machines',icon:'ff-machine' },
  { id:'rings_trx',       label:'Rings / TRX',    icon:'ff-rings' },
  { id:'ab_wheel',        label:'Ab Wheel',       icon:'ff-ab-wheel' },
  { id:'medicine_ball',   label:'Medicine Ball',  icon:'ff-med-ball' },
  { id:'stability_ball',  label:'Stability Ball', icon:'circle' },
];
const ALL_ITEMS = EQUIP_ITEMS.map(i => i.id);

// One-tap location presets → owned-item sets (Fitbod-style).
export const LOCATION_PRESETS = [
  { id:'bodyweight', label:'Bodyweight',   icon:'person-standing', items:[] },
  { id:'home_basic', label:'Home Gym',     icon:'house', items:['dumbbells','resistance_bands','pull_up_bar','bench'] },
  { id:'dumbbells',  label:'Dumbbells',    icon:'dumbbell', items:['dumbbells','bench'] },
  { id:'kettlebell', label:'Kettlebell',   icon:'ff-kettlebell', items:['kettlebell'] },
  { id:'bands',      label:'Bands Only',   icon:'ff-band', items:['resistance_bands'] },
  { id:'full_gym',   label:'Full Gym',     icon:'warehouse', items:[...ALL_ITEMS] },
];

// Legacy preset string → owned-item set (keeps getExercisesForGroup callers working).
const PRESET_ITEMS = {
  bodyweight: [],
  bands:      ['resistance_bands'],
  kettlebell: ['kettlebell'],
  dumbbells:  ['dumbbells','bench'],
  home_basic: ['dumbbells','resistance_bands','pull_up_bar','bench'],
  full_gym:   [...ALL_ITEMS],
};

// Actual items each exercise needs. Empty array = bodyweight-anywhere.
// New (v3.0) exercises declare `requires` inline; this backfills the rest.
const REQUIRES = {
  // legs
  squat_bb:['barbell'], squat_front:['barbell'], squat_db:['dumbbells'], squat_bw:[],
  rdl_bb:['barbell'], rdl_db:['dumbbells'], deadlift:['barbell'], trap_dl:['barbell'],
  bss:[], lunge_db:['dumbbells'], lunge_bw:[], legpress:['machine'], legcurl:['machine'],
  hipthrust_bb:['barbell','bench'], hipthrust_bw:[], calfr_bb:['barbell'], calfr_bw:[],
  stepup:[], boxjump:[], hack_squat:['machine'], leg_ext:['machine'], good_morning:['barbell'],
  glute_kickback:[], hip_abduction:['machine'], hip_adduction:['machine'], seated_calf:['machine'],
  // push
  bench_bb:['barbell','bench'], bench_db:['dumbbells','bench'], incline_bb:['barbell','bench'],
  incline_db:['dumbbells','bench'], ohp_bb:['barbell'], ohp_db:['dumbbells'], pushup:[], dips:[],
  cable_fly:['cable'], db_fly:['dumbbells','bench'], lat_raise:['dumbbells'], front_raise:['dumbbells'],
  tri_push:['cable'], tri_oh:['dumbbells'], skull:['barbell','bench'], cgbench:['barbell','bench'],
  pushpress:['barbell'], decline_bench:['barbell','bench'], machine_press:['machine'],
  arnold_press:['dumbbells'], upright_row:['barbell'],
  // pull
  pullup:['pull_up_bar'], chinup:['pull_up_bar'], lat_pull:['cable'], row_bb:['barbell'],
  row_db:['dumbbells'], row_cable:['cable'], row_chest:['dumbbells','bench'], row_tbar:['barbell'],
  face_pull:['cable'], shrug_bb:['barbell'], shrug_db:['dumbbells'], str_pull:['cable'],
  pullover:['dumbbells','bench'], rear_delt_fly:['dumbbells'], pendlay_row:['barbell'],
  // arms
  curl_bb:['barbell'], curl_db:['dumbbells'], curl_hammer:['dumbbells'], curl_incline:['dumbbells','bench'],
  preacher_curl:['barbell','bench'], cable_curl:['cable'], concentration_curl:['dumbbells'],
  reverse_curl:['barbell'], wrist_curl:['dumbbells'], rev_wrist_curl:['dumbbells'], farmer:['dumbbells'],
  // core
  plank:[], deadbug:[], pallof:['cable'], hr_pushup:[], lat_shuffle:[], sdc:[], hollow:[], legraise:['pull_up_bar'], russian:[],
  ab_wheel:['ab_wheel'], crunch:[], cable_crunch:['cable'], side_plank:[], v_up:[], wood_chop:['cable'],
  // calisthenics
  diamond_pu:[], pike_pu:[], hspu:[], muscle_up:['pull_up_bar'], l_sit:[], dragon_flag:[],
  pistol_sq:[], burpee:[], mtn_climber:[], jump_sq:[], nordic_curl:[], ring_dip:['rings_trx'],
  inverted_row:['pull_up_bar'],
};

// Merge the imported public-domain library WITHOUT overriding curated entries —
// the hand-authored exercises have richer cues/PRs, so they win on any key clash.
for (const [k, v] of Object.entries(LIBRARY_EXERCISES)) {
  if (!(k in EXERCISES)) EXERCISES[k] = v;
}

// Merge workout-guide-derived exercises (net-new, animated) — same guard, so
// curated + library entries always win on any key clash.
for (const [k, v] of Object.entries(WG_EXERCISES)) {
  if (!(k in EXERCISES)) EXERCISES[k] = v;
}

// Original coached movements, guarded against existing ids.
for (const [id, ex] of Object.entries(COACHED_EXERCISES)) {
  if (!(id in EXERCISES)) EXERCISES[id] = ex;
}

// ── DUMBBELL COACHING OVERLAY ────────────────────────────────────────────────
// The library already holds 153 dumbbell movements, but most arrived from the
// bulk imports with no form cues and no staple ranking, so a dumbbell-only
// lifter was served obscure entries that taught nothing. These are the ones
// worth putting in front of someone, with real coaching attached.
//
// Applied as an overlay rather than edited into exercises-wg.js, which is
// generated — a re-run of tools/import-workout-guide.mjs would wipe anything
// written there. Ids are left alone on purpose: renaming wg_* to a curated id
// would orphan every logged set and PR already recorded against it.
//
// `curated: true` is what promotes them; see stapleRank().
const DB_COACHING = {
  // ── KETTLEBELL — the same, for a plan with only that ──
  wg_kettlebell_romanian_deadlift: { diff: 'beg', listed: false, cues: ["Stand tall with the kettlebell in both hands in front of your legs, knees slightly bent.", "Push your hips back and let the kettlebell slide down close to your legs, back flat.", "Stop when you feel the backs of your legs pull.", "Push your hips forward to stand up."], commonErrors: ["Rounding your back", "Bending your knees instead of pushing your hips back", "The weight drifting away from your legs"] },
  fx_One_Arm_Kettlebell_Floor_Press: { diff: 'beg', listed: false, cues: ["Lie on your back with your knees bent, the kettlebell in one hand and resting on your forearm.", "Start with your upper arm on the floor, a little away from your side.", "Push the kettlebell straight up until your arm is straight.", "Lower until your upper arm touches the floor. Do all reps, then the other side."], commonErrors: ["A wrist that bends back", "Bouncing your elbow off the floor"] },
  fx_Dumbbell_Floor_Press: { groups: ['chest', 'triceps', 'shoulders'], muscle: 'Chest', listed: false, cues: ["Lie on your back with your knees bent, a dumbbell in each hand.", "Start with your upper arms on the floor, a little away from your sides, forearms straight up.", "Push both dumbbells up until your arms are straight.", "Lower until your upper arms touch the floor, stop for a moment, and push again."], commonErrors: ["Bouncing your elbows off the floor", "Elbows straight out to the sides"] },
  fx_One_Arm_Kettlebell_Military_Press_To_The_Side: { diff: 'beg', listed: false, cues: ["Stand with the kettlebell at one shoulder, resting on your forearm, wrist straight.", "Tighten your stomach and squeeze your glutes.", "Push it up until your arm is straight beside your head.", "Lower it slowly to your shoulder. Do all reps, then the other side."], commonErrors: ["Leaning to the other side", "Pushing with your legs", "A wrist that bends back"] },
  fx_Kettlebell_Sumo_High_Pull: { diff: 'beg', listed: false, cues: ["Stand with your feet wide and the kettlebell on the floor between them.", "Push your hips back, back flat, and take it with both hands.", "Stand up fast and let your elbows follow, up and out, until it is at your chest.", "Lower it the same way."], commonErrors: ["Pulling with your arms before you stand", "Rounding your back", "Hands higher than your elbows"] },
  // ── BANDS — the steps of the ones a plan with only bands is made of. `listed: false`:
  //    they do not come before dumbbells for someone who has both. ──
  fx_Shoulder_Press___With_Bands: { diff: 'beg', listed: false, cues: ["Stand on the band with your feet at hip width and hold the ends at your shoulders.", "Tighten your stomach and push your hands up until your arms are straight.", "Come back down slowly to your shoulders."], commonErrors: ["Leaning back as you push", "Letting the band pull your hands down fast"] },
  wg_banded_lat_pulldown: { diff: 'beg', listed: false, cues: ["Fix the band above you, over a closed door or a bar, and pull on it once to test that it holds.", "Kneel or sit facing it, arms straight up, a hand on each side of the band.", "Pull your elbows down to your sides until your hands reach your chest.", "Let your arms go back up slowly."], commonErrors: ["A band that is not fixed firmly", "Leaning far back", "Shoulders creeping up to your ears"] },
  wg_banded_face_pull: { diff: 'beg', listed: false, cues: ["Fix the band in front of you at the height of your face and step back until it is tight.", "Pull it towards your forehead, elbows high and out to the sides.", "Hold for a second, then let your arms go straight slowly."], commonErrors: ["Elbows dropping", "Leaning back instead of pulling", "A band that is too strong"] },
  wg_banded_glute_bridge: { diff: 'beg', listed: false, cues: ["Lie on your back with your knees bent and a short band just above them. With a long one, lay it over your hips and hold it down on both sides.", "Push through your heels until your body is level from shoulders to knees.", "Hold for a second and keep your knees apart.", "Lower slowly."], commonErrors: ["Knees falling inward", "Arching your lower back at the top"] },
  fx_Calf_Raises___With_Bands: { diff: 'beg', listed: false, cues: ["Stand on the band with the front of your feet and hold the ends beside your hips.", "Rise onto your toes as high as you can.", "Hold for a second, then lower your heels slowly."], commonErrors: ["Bouncing", "Bending your knees to help"] },
  wg_banded_pallof_press: { diff: 'beg', listed: false, cues: ["Fix the band beside you at chest height and hold it with both hands at your chest.", "Step to the side until it is tight, feet at shoulder width.", "Push your hands straight out in front of you and do not let the band turn you.", "Hold for two seconds and bring them back. Do both sides."], commonErrors: ["Turning towards the band", "Standing too close, so that it is slack"] },
  // ── GLUTES — the library had zero curated dumbbell options here ──
  wg_dumbbell_hip_thrust: {
    diff: 'beg',
    cues: [
      'Sit with your upper back against a bench, a dumbbell across your hips with a folded towel under it.',
      'Feet flat, so that your shins are upright at the top.',
      'Push through your heels until your body is level from shoulders to knees, chin tucked.',
      'Squeeze your glutes for a full second, then lower.',
    ],
    commonErrors: [
      'Arching your lower back at the top',
      'Pushing through your toes',
      'The bench sliding. Put it against a wall.',
    ],
  },
  wg_dumbbell_glute_bridge: {
    diff: 'beg',
    cues: [
      'Lie on your back, knees bent, heels close to you, a dumbbell across your hips.',
      'Flatten your lower back into the floor first, then lift your hips.',
      'Squeeze your glutes for a second at the top, then lower slowly.',
    ],
    commonErrors: [
      'Arching your lower back to get higher',
      'Feet too far away, so the back of your thighs does the work',
    ],
  },
  wg_dumbbell_curtsy_lunge: {
    diff: 'int',
    cues: [
      'Stand tall. Step one foot behind and across the other, as in a curtsy.',
      'Lower until your back knee is close to the floor, hips facing forward.',
      'Push through your front foot to come back.',
    ],
    commonErrors: [
      'Hips turning',
      'Front knee falling inward',
    ],
  },
  wg_dumbbell_sumo_squat: {
    diff: 'beg',
    cues: [
      'Stand wide with your toes turned out, one dumbbell hanging between your legs.',
      'Sit straight down with your chest up, knees in line with your toes.',
      'Push through your whole feet to stand up.',
    ],
    commonErrors: [
      'Knees falling inward',
      'Leaning forward',
    ],
  },
  wg_dumbbell_sumo_deadlift: {
    diff: 'int',
    cues: [
      'Stand wide with your toes turned out, a dumbbell on the floor between your feet.',
      'Bend your hips and knees and take it, chest up, back flat.',
      'Push the floor away until you stand tall.',
      'Lower it the same way.',
    ],
    commonErrors: [
      'Rounding your lower back',
      'Hips shooting up first',
      'Leaning back at the top',
    ],
  },
  // ── QUADS ──
  wg_heel_elevated_goblet_squat: {
    diff: 'beg',
    cues: [
      'Put your heels on a small plate or a wedge. It lets you sit deeper with your chest up.',
      'Hold a dumbbell upright against your chest, elbows in.',
      'Sit straight down. Your knees go forward over your toes, and that is fine here.',
      'Go as deep as your chest stays up, then stand.',
    ],
    commonErrors: [
      'Heels rolling off the edge',
      'Your chest dropping',
    ],
  },
  wg_dumbbell_lateral_lunge: {
    diff: 'int',
    cues: [
      'Stand tall and take a wide step to the side. The other leg stays straight.',
      'Push your hips back over the foot that stepped, that foot flat.',
      'Push off it to come back to the middle.',
    ],
    commonErrors: [
      'Heel lifting',
      'Turning to the side, so it becomes a forward lunge',
    ],
  },
  wg_front_foot_elevated_split_squat: {
    diff: 'int',
    cues: [
      'Put your front foot on a low step and take a long step back with the other.',
      'Lower straight down until your back knee is just above the floor.',
      'Push through your front foot to come up. Do all reps, then the other leg.',
    ],
    commonErrors: [
      'Standing too short',
      'Bouncing your back knee off the floor',
    ],
  },
  wg_deficit_reverse_lunge: {
    diff: 'adv',
    cues: [
      'Stand on a low, steady platform with a dumbbell in each hand.',
      'Step back off it and lower that knee straight down until it is just above the floor.',
      'Push through your front foot to come back up.',
    ],
    commonErrors: [
      'A platform that is too high to begin with',
      'Pushing off with your back foot',
    ],
  },
  // ── CHEST ──
  wg_decline_dumbbell_press: {
    diff: 'int',
    cues: [
      'Lock your legs in before you take the dumbbells, so that you cannot slide.',
      'Keep your shoulder blades pulled together on the bench.',
      'Lower to your lower chest, elbows about halfway between your sides and straight out.',
      'Press up until your arms are almost straight.',
    ],
    commonErrors: [
      'Elbows straight out to the sides',
      'A bench that slopes too much',
    ],
  },
  wg_dumbbell_fly: {
    diff: 'int',
    cues: [
      'Lie on a bench with the dumbbells above your chest, palms facing each other, elbows a little bent.',
      'Pull your shoulder blades together and keep them there.',
      'Open your arms in a wide arc until you feel a stretch in your chest, no further.',
      'Bring them back together the same way, as if hugging a tree.',
    ],
    commonErrors: [
      'Bending and straightening your elbows, so it turns into a press',
      'Going so deep that your shoulders roll forward',
    ],
  },
  // ── BACK ──
  wg_one_arm_dumbbell_row: {
    diff: 'beg',
    cues: [
      'Put one hand and one knee on a bench, back flat, the dumbbell hanging from the other arm.',
      'Let that shoulder reach towards the floor, then pull it back first.',
      'Pull your elbow towards your hip, not out to the side.',
      'Lower slowly. Do all reps, then the other side.',
    ],
    commonErrors: [
      'Turning your body to lift a heavier weight',
      'Pulling with your arm only',
    ],
  },
  wg_dumbbell_bent_over_row: {
    diff: 'int',
    cues: [
      'Hold a dumbbell in each hand, push your hips back and lean forward about halfway to level, back flat, knees a little bent.',
      'Pull both dumbbells to your lower ribs, elbows close to your body.',
      'Squeeze your shoulder blades together, then lower until your arms are straight.',
    ],
    commonErrors: [
      'Standing up a little more with every rep',
      'Jerking with your lower back',
    ],
  },
  // ── TRICEPS — only one curated dumbbell option before this ──
  wg_dumbbell_skull_crusher: {
    diff: 'int',
    cues: [
      'Lie on a bench with a dumbbell in each hand over your chest, arms straight.',
      'Bend only your elbows and lower the dumbbells beside your ears.',
      'Straighten your arms again. Your elbows keep pointing at the ceiling.',
    ],
    commonErrors: [
      'Elbows drifting back',
      'Elbows moving far apart',
    ],
  },
  wg_tricep_kickback: {
    diff: 'beg',
    cues: [
      'Push your hips back and lean well forward. Hold your upper arm level at your side.',
      'Straighten your elbow until your whole arm is in one line.',
      'Hold for a second, then come back slowly.',
    ],
    commonErrors: [
      'Your upper arm dropping',
      'Swinging, because it is too heavy',
    ],
  },
  wg_dumbbell_overhead_tricep_extension: {
    diff: 'beg',
    cues: [
      'Hold one dumbbell in both hands over your head.',
      'Bend your elbows and lower it behind your head until you feel a stretch.',
      'Straighten your arms again. Keep your stomach tight so that your back does not arch.',
    ],
    commonErrors: [
      'Elbows moving far apart',
      'Arching your lower back',
    ],
  },
  // ── CORE ──
  // ── CALVES — no curated dumbbell option existed, so a mobility drill with no
  // demo was outranking three perfectly good loaded calf raises. These already
  // carry cues and a GIF from the library import; they only needed promoting.
  fx_Standing_Dumbbell_Calf_Raise: { diff: 'beg' },
  fx_Dumbbell_Seated_One_Leg_Calf_Raise: { diff: 'beg' },
  fx_Calf_Raise_On_A_Dumbbell: { diff: 'beg' },

  wg_weighted_russian_twist: {
    diff: 'int',
    cues: [
      'Sit on the floor with a weight in both hands and lean back about halfway, chest up.',
      'Turn your shoulders and the weight together to one side, and touch the floor beside your hip.',
      'Turn to the other side. Keep your feet down until it feels steady.',
    ],
    commonErrors: [
      'Only swinging your arms',
      'Rounding your lower back',
    ],
  },
};

// ── TYPE CORRECTIONS ─────────────────────────────────────────────────────────
// The workout-guide importer decides compound-vs-isolation with
// ISO_RE = /curl|raise|extension|fly|kickback|pushdown|shrug/i, which does not
// match "adduction", "pec deck", "crunch" or "sit-up" — so those generated
// entries defaulted to `compound`. Every generator prefers compounds, so a
// mistyped hip-adduction machine could displace a squat: a cable session
// opened with Cable Standing Hip Adduction while the lat pulldown missed out.
//
// Listed explicitly rather than matched by pattern, because the obvious regex
// also catches hip thrusts, glute bridges and lateral lunges — those really
// are primary movements and demoting them would make the picks worse, not
// better. ISO_RE in the generator is widened to match, so a re-run agrees.
const TYPE_FIXES = {
  isolation: [
    'wg_pec_deck',
    'wg_hip_abduction_machine', 'wg_hip_adduction_machine',
    'wg_cable_standing_hip_abduction', 'wg_cable_standing_hip_adduction',
    'wg_side_lying_hip_abduction', 'wg_banded_standing_hip_abduction',
    'wg_banded_seated_hip_abduction', 'wg_clamshell', 'wg_banded_clamshell',
    'wg_bicycle_crunch', 'wg_decline_sit_up', 'wg_weighted_russian_twist',
    'wg_banded_face_pull',
  ],
};
for (const [type, ids] of Object.entries(TYPE_FIXES)) {
  for (const id of ids) if (EXERCISES[id]) EXERCISES[id].type = type;
}

// Apply coaching + staple promotion to entries that already exist. Never
// creates an exercise: if an id is gone the entry is simply skipped.
for (const [id, patch] of Object.entries(DB_COACHING)) {
  const ex = EXERCISES[id];
  if (!ex) continue;
  if (patch.cues?.length && !ex.cues?.length) ex.cues = patch.cues;
  if (patch.commonErrors?.length && !ex.commonErrors?.length) ex.commonErrors = patch.commonErrors;
  if (patch.diff) ex.diff = patch.diff;
  if (patch.groups) Object.assign(ex, { groups: patch.groups, muscle: patch.muscle });
  if (patch.listed !== false) ex.curated = true;
}

// Animated workout-guide stretches the strength importer skipped. Added only
// where the id is free, so nothing curated or imported is ever overwritten;
// their animation joins EXERCISE_ANIM so the modal, the walkthrough phase
// strip and every thumbnail pick it up without knowing they are special.
for (const [id, ex] of Object.entries(WG_STRETCHES)) {
  if (!EXERCISES[id]) EXERCISES[id] = ex;
}
// Reviewed imports from wger (CC BY-SA 4.0, credited per entry in img.credit).
for (const [id, ex] of Object.entries(WGER_EXERCISES)) {
  if (!EXERCISES[id]) EXERCISES[id] = ex;
}
for (const [id, anim] of Object.entries(WG_STRETCH_ANIM)) {
  if (!EXERCISE_ANIM[id]) EXERCISE_ANIM[id] = anim;
}

// Held or moved: the source's force field decides. A static stretch is a hold
// and opens the logger's timer; a push/pull one (arm circles, leg swings) is
// counted in reps. Generated stretches carry no force, so their names decide.
const DYNAMIC_STRETCH_RE = /circle|swing|twist|cat[- ]?cow|march|kick|rotation|roll(?!er)|walkout|inchworm/i;
for (const id of EX_STRETCH) {
  const ex = EXERCISES[id];
  if (!ex || ex.timed != null) continue;
  const f = EX_FORCE[id];
  ex.timed = f ? f === 'static' : !DYNAMIC_STRETCH_RE.test(ex.name || '');
}

// Assign `requires` to every exercise (inline value wins; else map; else []).
for (const [id, ex] of Object.entries(EXERCISES)) {
  if (!Array.isArray(ex.requires)) ex.requires = REQUIRES[id] || [];
}

// The free-exercise-db importer mapped `medicine ball` and `exercise ball` to
// `[]` — the same value as "body only" — so 31 movements that genuinely need a
// ball were being offered to someone with no equipment at all, and counted in
// the Bodyweight station's total. The generated equipment map remembers what
// the original data said, so the requirement is restored from there rather
// than from a hand-kept list that would drift.
const BALL_ITEMS = ['medicine_ball', 'stability_ball'];
for (const [id, tags] of Object.entries(EX_EQUIP)) {
  const ex = EXERCISES[id];
  if (!ex) continue;
  for (const item of BALL_ITEMS) {
    if (tags.includes(item) && !ex.requires.includes(item)) ex.requires = [...ex.requires, item];
  }
}

// The bulk libraries file pull-ups, strap rows and sled work under "body only",
// so they were offered to people with no bar, no straps and no sled. Checked
// one by one. Where the kit is something a person can own, it is required.
const KIT_FIXES = {
  pull_up_bar: ['fx_Chin_Up', 'fx_Gironda_Sternum_Chins', 'fx_Gorilla_Chin_Crunch', 'fx_Hanging_Leg_Raise', 'fx_Hanging_Pike', 'fx_Kipping_Muscle_Up', 'fx_Mixed_Grip_Chin',
    'fx_One_Arm_Chin_Up', 'fx_Rocky_Pull_Ups_Pulldowns', 'fx_Scapular_Pull_Up', 'fx_Side_To_Side_Chins', 'fx_V_Bar_Pullup', 'fx_Weighted_Pull_Ups', 'fx_Wide_Grip_Rear_Pull_Up',
    'fx_Band_Assisted_Pull_Up', 'fx_One_Handed_Hang', 'wg_neutral_grip_pull_up', 'wg_weighted_chin_up', 'wg_towel_pull_up'],
  rings_trx: ['fx_Inverted_Row_with_Straps', 'fx_Suspended_Fallout', 'fx_Suspended_Push_Up', 'fx_Suspended_Reverse_Crunch', 'fx_Suspended_Row', 'fx_Suspended_Split_Squat'],
  resistance_bands: ['fx_Band_Assisted_Pull_Up', 'fx_Seated_Band_Hamstring_Curl', 'fx_Weighted_Sit_Ups___With_Bands'],
};
for (const [item, ids] of Object.entries(KIT_FIXES)) for (const id of ids) {
  const ex = EXERCISES[id];
  if (ex && !ex.requires.includes(item)) ex.requires = [...ex.requires, item];
}
// Kit that only a gym has and no equipment chip covers: sleds, stones, dip
// bars, loose plates, a back-extension bench. Someone with a barbell or
// machines is taken to have a gym around them; nobody else is offered these.
const GYM_ONLY = new Set(['fx_Crucifix', 'wgr_915', 'fx_Rickshaw_Carry', 'fx_Rickshaw_Deadlift', 'fx_Rope_Climb', 'fx_Sledgehammer_Swings', 'fx_Weighted_Squat', 'fx_Bodyweight_Mid_Row', 'fx_Body_Tricep_Press', 'fx_Svend_Press',
  'fx_Forward_Drag_with_Press', 'fx_Yoke_Walk', 'fx_Hyperextensions_Back_Extensions', 'wg_weighted_push_up', 'wg_back_extension', 'wg_glute_focused_back_extension',
  'fx_Circus_Bell', 'fx_Conans_Wheel', 'fx_Log_Lift', 'fx_London_Bridges', 'fx_Power_Stairs', 'fx_Heavy_Bag_Thrust', 'fx_Knee_Hip_Raise_On_Parallel_Bars', 'fx_Seated_Head_Harness_Neck_Resistance', 'fx_Wrist_Roller', 'fx_Backward_Drag']);
const GYM_TAGS = ['sled', 'strongman', 'battle_ropes', 'dip_station', 'plate'];
const NOT_GYM = new Set(['fx_Bench_Dips', 'wg_chair_dip']);       // any chair will do
export function needsGym(id) {
  const ex = EXERCISES[id];
  if (!id || !ex || ex.requires?.length || NOT_GYM.has(id)) return false;
  return GYM_ONLY.has(id) || (EX_EQUIP[id] || []).some((t) => GYM_TAGS.includes(t));
}

// The specific kit an exercise uses, past the ten coarse `requires` buckets:
// 'smith', 'preacher', 'leg_press', 'landmine'… See tools/import-exercise-meta.mjs.
export function equipTags(id) { return EX_EQUIP[id] || []; }

// ── CUSTOM (user-created) EXERCISES ──
// Merged into EXERCISES at boot from persisted state (store.js). Kept here so
// every lookup (`EXERCISES[id]`, `Object.entries(EXERCISES)`) sees them for free.
export function upsertExercise(id, ex) {
  const e = { ...ex, custom: true };
  if (!Array.isArray(e.requires)) e.requires = ex.requires || [];
  if (!Array.isArray(e.groups))   e.groups = [];
  if (!Array.isArray(e.equip))    e.equip = ['full_gym'];
  EXERCISES[id] = e;
  return id;
}
export function removeExercise(id) { delete EXERCISES[id]; }

// Normalize an equip argument that may be a legacy preset string, an array, or
// a Set of item ids, into a Set of owned item ids.
export function toItemSet(equipOrItems) {
  if (equipOrItems instanceof Set) return equipOrItems;
  if (Array.isArray(equipOrItems)) return new Set(equipOrItems);
  return new Set(PRESET_ITEMS[equipOrItems] || []);  // legacy preset string
}

// An exercise is available iff every item it requires is owned.
export function exerciseAvailable(ex, ownedSet, id = ex?.id) {
  if (id && needsGym(id) && !ownedSet.has('barbell') && !ownedSet.has('machine')) return false;
  return (ex.requires || []).every(i => ownedSet.has(i));
}

// Item-level version of getExercisesForGroup — pass an owned-item Set/array.
// ── WHAT THE PERSON LIKES ────────────────────────────────────────────────────
// 'more' | 'less' | 'never' by exercise id. store.js hands the saved choices
// over at boot, so every generator follows them without reading app state.
let _prefs = {};
export function setExercisePrefs(map) { _prefs = map || {}; }
// What hurts, by the same door (engine/hurts.js): id → the sore area it leans on.
// It counts as 'never' for as long as it lasts, so everything that suggests or
// swaps follows it. The person's own choice alone is ownPrefOf().
let _hurt = () => null;
export function setHurtTest(fn) { _hurt = fn; }
export const hurtOf = (id) => _hurt(id);
// A plan is for months and a sore knee is not: plans are written as if nothing
// hurt, and each day is fitted to it afterwards.
export function calmly(fn) { const was = _hurt; _hurt = () => null; try { return fn(); } finally { _hurt = was; } }
// Somebody of 60 or more who is new to this (isGentle() in the generator): what
// asks for balance, a jump or a hang is never what comes next, and the last
// thing offered in place of another. They can still pick it themselves.
const UNSTEADY = /lunge|split squat|pistol|jump|\bhop|bound|sprint|burpee|(single|one)[- ]leg|cossack|curtsy|snatch|handstand|pike|nordic|dragon|v-up|l-sit|side plank|get.?up|muscle.?up|archer|(single|one)[- ]arm push/i;
let _soft = false;
export function setSoft(on) { _soft = !!on; }
export const isSoft = () => _soft;
export const tooWild = (x) => _soft && UNSTEADY.test(x?.name || '');
export const ownPrefOf = (id) => (Object.hasOwn(_prefs, id) ? _prefs[id] : null);
export const prefOf = (id) => (_hurt(id) ? 'never' : ownPrefOf(id));

export function getExercisesForItems(groupId, ownedItems, level) {
  const diffMap = { beginner:['beg'], intermediate:['beg','int'], advanced:['beg','int','adv'] };
  const allowed = diffMap[level] || ['beg','int'];
  const owned = toItemSet(ownedItems);
  return Object.entries(EXERCISES)
    .filter(([id, ex]) =>
      !ex.caliOnly &&
      ex.groups?.includes(groupId) &&
      allowed.includes(ex.diff) &&
      prefOf(id) !== 'never' &&
      exerciseAvailable(ex, owned, id)
    )
    .map(([id,ex]) => ({ id, ...ex }));
}

// Backward-compatible: accepts a legacy preset string OR an item set/array.
// Existing callers pass a preset string and keep working unchanged.
export function getExercisesForGroup(groupId, equip, level) {
  return getExercisesForItems(groupId, toItemSet(equip), level);
}

// ── PICKING A RECOGNIZABLE EXERCISE FOR A MUSCLE ────────────────────────────
// Shared by every generator (Overload, Freestyle, Body Map) so all three agree
// on what a staple is. Each used to carry its own rule, and they disagreed:
// Overload picked uniformly at random from several hundred entries and served
// up "Jogging, Treadmill" for quads, while Freestyle offered Pull-Ups for a
// biceps session because it never checked which muscle was primary.

// Cardio machines, stretches, mobility drills and SMR (foam-rolling) entries
// arrived with the public-domain library. They are not strength movements and
// must never fill a slot in a generated strength session.
const NOT_STRENGTH_RE = /elliptical|treadmill|stationary bike|rowing machine|stair ?master|jacobs ladder|arc trainer|airdyne|ski ?erg|stretch|mobility|foam roll|\byoga\b|\bpose\b|-smr\b|\bsmr\b|balance board|bosu|\bwarm[- ]?up\b/i;
// Gait entries are cardio, but "Walking Lunge" and "Farmer's Walk" are lifts —
// so these only match when the whole name IS the activity, not when the word
// appears inside a movement name.
const CARDIO_GAIT_RE = /^(?:\w+ )?(?:walking|running|jogging|cycling|sprinting|rowing|swimming|hiking|stair climbing|skipping)(?:,.*)?$/i;

// Ids the SOURCE classifies as a stretch. Matching on the name alone missed 57
// of free-exercise-db's 123 stretches — 90/90 Hamstring, Knee Circles, Ankle
// On The Knee never say "stretch" — so they were filed as strength work and
// turned up in strength pools (Knee Circles ranked #17 for calves).
const STRETCH_IDS = new Set(EX_STRETCH);

export function isStretch(ex) {
  if (!ex) return false;
  if (ex.trainingType === 'mobility') return true;
  return !!(ex.id && STRETCH_IDS.has(ex.id));
}

// push | pull | static, from the source's own `force` field — or null.
export function forceOf(id) { return EX_FORCE[id] || null; }

// Cardio that can be part of a workout: what it is done on, which activity it
// asks the same of the legs as, and whether it goes any distance. Counted in
// minutes, with no weight, and never a set for a muscle or a record.
export const CARDIO_MOVES = {
  fx_Running_Treadmill: ['Treadmill', 'run', true], fx_Jogging_Treadmill: ['Treadmill', 'run', true], fx_Walking_Treadmill: ['Treadmill', 'walk', true],
  fx_Bicycling_Stationary: ['Exercise bike', 'bike', true], fx_Rowing_Stationary: ['Rowing machine', 'row', true], fx_Elliptical_Trainer: ['Elliptical', 'bike', true],
  fx_Stairmaster: ['Stair machine', 'stair', false], fx_Step_Mill: ['Stair machine', 'stair', false], fx_Rope_Jumping: ['Jump rope', 'run', false],
  fx_Bicycling: ['Bike', 'bike', true], fx_Trail_Running_Walking: ['No equipment', 'run', true], fx_Skating: ['Skates', 'run', true],
};
// Resistance bands: said by how strong they are, since few have a number on them
// and the colours differ from maker to maker. A set keeps it as `band`, 1 to 5.
export const BANDS = ['', 'X-light', 'Light', 'Medium', 'Heavy', 'X-heavy'];
export const bandSay = (n) => (BANDS[n] ? `${BANDS[n].toLowerCase().replace('x-', 'extra ')} band` : 'no band');
/** 1 for a move done against a band, -1 where the band helps (a lighter one is better), else 0. */
export const bandMove = (id) => (!EXERCISES[id]?.requires?.includes('resistance_bands') || isStretch({ id, ...EXERCISES[id] }) || isTimedMove(id) ? 0 : /assisted/i.test(EXERCISES[id].name || '') ? -1 : 1);
// Machines that take weight off: the number on them is help, so less is better.
// A set keeps it as `help`, never as `weight`. The move it leads to stands beside it.
export const HELPED_MOVES = { wg_assisted_chin_up: 'chinup', wg_assisted_dip: 'dips' };
export const helpedMove = (id) => (Object.hasOwn(HELPED_MOVES, id) ? HELPED_MOVES[id] : null);
export const cardioOf = (id) => (Object.hasOwn(CARDIO_MOVES, id) ? { kit: CARDIO_MOVES[id][0], as: CARDIO_MOVES[id][1], far: CARDIO_MOVES[id][2] } : null);
// '10 min', '30s', '30–45s' or '2 min' as seconds, the first number of a range.
export const secsOf = (reps) => { const t = String(reps ?? ''), n = parseFloat(t.replace(',', '.')); return n > 0 ? Math.round(/min/i.test(t) ? n * 60 : n) : 0; };
// Seconds the way cardio is said: '10 min', '9:30'.
export const minSay = (s) => { const n = Math.round(s) || 0; return n % 60 || !n ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : `${n / 60} min`; };

export function isStrengthExercise(ex) {
  if (ex?.id && cardioOf(ex.id)) return false;
  if (ex?.trainingType === 'mobility') return false;
  if (ex?.id && STRETCH_IDS.has(ex.id)) return false;
  // Anything performed on a foam roller is self-myofascial release, not a
  // lift. The name filter catches the ones suffixed "-SMR" but not "Adductor",
  // which was sitting in the quads pool; the generated equipment map knows
  // what the source data said it needs.
  if (ex?.id && EX_EQUIP[ex.id]?.includes('foam_roller')) return false;
  const name = ex?.name || '';
  return !NOT_STRENGTH_RE.test(name) && !CARDIO_GAIT_RE.test(name.trim());
}

// Sprints and shuffles are conditioning. They stay in the library and in
// Stations, but are never the pick for a set of eight.
const DRILL_RE = /\bsprints?\b|sprint-|shuffle\b|\bdrill\b|\bhops?\b|\bbound(?:ing)?\b|\bleap\b|\bskip(?:ping)?\b|\bjumps?\b|butt kick|push-off|start technique|claw series|carioca|\bmanual\b/i;
// The lifts a coach would reach for first, in that order, whatever the kit.
// Everything that picks for a person starts here, and goes to the rest of the
// library only when none of these can be done. Sorting by name put Arnold
// presses before shoulder presses and drills before squats.
export const STAPLES = {
  quads:      ['squat_bb', 'legpress', 'squat_db', 'hack_squat', 'lunge_db', 'bss', 'squat_front', 'kb_goblet', 'leg_ext', 'squat_bw', 'lunge_bw'],
  hamstrings: ['rdl_bb', 'legcurl', 'rdl_db', 'deadlift', 'trap_dl', 'kb_swing', 'ff_band_good_morning', 'fx_Single_Leg_Glute_Bridge'],
  glutes:     ['hipthrust_bb', 'wg_dumbbell_hip_thrust', 'hipthrust_bw', 'hip_abduction', 'fx_Single_Leg_Glute_Bridge', 'glute_kickback'],
  calves:     ['calfr_bb', 'seated_calf', 'fx_Standing_Dumbbell_Calf_Raise', 'calfr_bw'],
  core:       ['plank', 'cable_crunch', 'legraise', 'deadbug', 'ab_wheel', 'pallof', 'side_plank', 'russian', 'crunch'],
  chest:      ['bench_bb', 'bench_db', 'machine_press', 'incline_db', 'incline_bb', 'cable_fly', 'pushup', 'fx_Dumbbell_Floor_Press', 'dips', 'band_press'],
  back:       ['lat_pull', 'row_bb', 'row_db', 'pullup', 'row_cable', 'row_chest', 'chinup', 'row_tbar', 'inverted_row', 'kb_row', 'band_row', 'band_pulldown'],
  shoulders:  ['ohp_db', 'ohp_bb', 'lat_raise', 'arnold_press', 'rear_delt_fly', 'face_pull', 'pike_pu', 'band_lat_raise', 'band_pull_apart'],
  triceps:    ['tri_push', 'tri_oh', 'skull', 'cgbench', 'dips', 'diamond_pu'],
  biceps:     ['curl_db', 'curl_bb', 'curl_hammer', 'cable_curl', 'preacher_curl', 'curl_incline'],
  traps:      ['shrug_db', 'shrug_bb'],
  forearms:   ['farmer', 'wrist_curl', 'reverse_curl'],
};
const stapleAt = (id, g) => { const i = STAPLES[g]?.indexOf(id) ?? -1; return i < 0 ? 99 : i; };

// Done for time, not reps. Going by "hang" or "plank" anywhere in the name put
// hanging leg raises, hang cleans and plank jacks on the clock.
const HOLD_RE = /\bplank\b|\bhold\b|\bholds\b|(?:dead|active|handed) hang\b|\bcarr(?:y|ies)\b|\bfarmer|wall ?sit|\bl-?sit\b|isometric/i;
const COUNTED_RE = /\b(?:tap|jack|dip|raise|clean|snatch|pull[- ]?up|chin[- ]?up|push[- ]?up|press|row|curl)s?\b/i;
export const isTimedMove = (id, ex = EXERCISES[id]) => (cardioOf(id) ? true : ex?.timed != null ? !!ex.timed : HOLD_RE.test(ex?.name || '') && !COUNTED_RE.test(ex?.name || ''));

// Lower is better. Movements that train this group as their PRIMARY target
// rank above ones that only hit it as a secondary, and hand-authored entries
// (short curated ids, with form cues) above the bulk-imported workout-guide
// (wg_) and free-exercise-db (fx_) libraries.
export function stapleRank(ex, groupId) {
  if (stapleAt(ex.id, groupId) < 99) return prefOf(ex.id) === 'less' ? 3 : -1;
  const primary = (ex.groups?.[0] === groupId || subOf(ex) === groupId) ? 0 : 4;
  // `curated` is an explicit promotion, used by the dumbbell coaching overlay:
  // those entries keep their generated wg_ ids (renaming would orphan every
  // logged set and PR against them) but rank as the staples they are.
  const source  = DRILL_RE.test(ex.name || '') ? 3
                : ex.curated ? 0
                : /^fx_/.test(ex.id) ? 2
                : /^wg_/.test(ex.id) ? 1
                : 0;
  // A liked lift joins the staples of its muscle; one shown less waits behind.
  const pref = prefOf(ex.id);
  return primary + (pref === 'more' ? 0 : pref === 'less' ? 3 : source);
}

// Within a tier, a band version is the last resort — it only reaches a full-gym
// user's list because it is available everywhere, and sorting by name alone put
// "Band Chest Press" and "Banded Squat" ahead of the barbell lifts.
function implementRank(ex) {
  const req = ex.requires || [];
  if (req.includes('resistance_bands')) return 2;
  if (req.length === 0) return 1;          // bodyweight — good, but not the default pick
  return 0;
}

// Every strength exercise for a group, best-known first. Callers slice off as
// many as they need, or read the top rank to randomise within the best tier.
export function rankedForGroup(list, groupId) {
  return list
    .filter((ex) => isStrengthExercise(ex) && prefOf(ex.id) !== 'never')
    .sort((a, b) =>
      tooWild(a) - tooWild(b) ||
      stapleRank(a, groupId) - stapleRank(b, groupId) ||
      (prefOf(a.id) === 'more' ? 0 : 1) - (prefOf(b.id) === 'more' ? 0 : 1) ||
      stapleAt(a.id, groupId) - stapleAt(b.id, groupId) ||
      implementRank(a) - implementRank(b) ||
      (a.type === 'compound' ? 0 : 1) - (b.type === 'compound' ? 0 : 1) ||
      (a.name || '').localeCompare(b.name || ''));
}

// Returns all exercises appropriate for the calisthenics page:
// — caliOnly exercises (skill-based, tagged exclusively for this page)
// — general bodyweight exercises (pushup, pullup, squat_bw, etc.)
export function getCalisthenicsExercises(level) {
  const diffMap = { beginner:['beg'], intermediate:['beg','int'], advanced:['beg','int','adv'] };
  const allowed = diffMap[level] || ['beg','int'];
  return Object.entries(EXERCISES)
    .filter(([,ex]) =>
      allowed.includes(ex.diff) &&
      (ex.caliOnly || ex.equip?.includes('bodyweight'))
    )
    .map(([id,ex]) => ({ id, ...ex }));
}

// ── THE WRITTEN STEPS ────────────────────────────────────────────────────────
// Four fifths of the library's size, and read only on an exercise's own page, so
// they come once the app is up. Steps written for this app are never replaced.
let _cues = null, _cuesIn = false;
export const cuesMissing = (id) => !_cuesIn && EXERCISES[id]?.source === 'free-exercise-db' && !EXERCISES[id].cues?.length;
export const loadCues = () => (_cues ||= import('./exercises-library-cues.js').then(({ LIBRARY_CUES }) => {
  for (const [id, cues] of Object.entries(LIBRARY_CUES)) { const ex = EXERCISES[id]; if (ex?.source === 'free-exercise-db' && !ex.cues?.length) ex.cues = cues; }
  return (_cuesIn = true);
}).catch(() => { _cues = null; return false; }));          // offline on a first visit: asked for again
