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

export const EQUIPMENT_OPTIONS = [
  { id: 'full_gym',   label: 'Full gym',      desc: 'Barbells, machines, cables', icon: '🏋️' },
  { id: 'dumbbells',  label: 'Dumbbells only', desc: 'With a bench or the floor',        icon: '💪' },
  { id: 'bodyweight', label: 'Bodyweight',     desc: 'No equipment needed',        icon: '🤸' },
  { id: 'home_basic', label: 'Home gym',       desc: 'Dumbbells, bands, pull-up bar',    icon: '🏠' },
];
export const GOAL_OPTIONS = [
  { id: 'build_muscle',    label: 'Build muscle',          desc: 'Size and strength',           icon: '💪' },
  { id: 'lose_fat',        label: 'Lose fat',               desc: 'Get leaner, keep your muscle',     icon: '🔥' },
  { id: 'get_stronger',    label: 'Get stronger',           desc: 'Lift heavier on the big lifts', icon: '⚡' },
  { id: 'general_fitness', label: 'General fitness',        desc: 'Health and stamina',       icon: '❤️' },
  { id: 'athletic',        label: 'Athletic performance',   desc: 'Faster and more powerful for sport',  icon: '⚽' },
];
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
export const LEVEL_OPTIONS = [
  { id: 'beginner',     label: 'Beginner',     desc: 'Less than 6 months training',       icon: '🌱' },
  { id: 'intermediate', label: 'Intermediate', desc: '6 months – 2 years',                icon: '📈' },
  { id: 'advanced',     label: 'Advanced',     desc: 'Over 2 years, at home with the big lifts', icon: '🏆' },
];
export const DAYS_OPTIONS = [
  { id: 2, label: '2 days', desc: 'Whole body both days' },
  { id: 3, label: '3 days', desc: 'Whole body each day' },
  { id: 4, label: '4 days', desc: 'Upper body two days, lower body two days' },
  { id: 5, label: '5 days', desc: 'A push, a pull and a leg day, then upper and lower' },
  { id: 6, label: '6 days', desc: 'Push, pull and legs, twice. For experienced lifters' },
];
export const CARDIO_OPTIONS = [
  { id: 'none',     label: 'None',     desc: 'Strength only' },
  { id: 'light',    label: 'Light',    desc: 'Once or twice a week, easy' },
  { id: 'moderate', label: 'Moderate', desc: 'Three times a week, easy and hard' },
  { id: 'heavy',    label: 'Heavy',    desc: 'Four or five times a week' },
];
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
  squat_bb:    { name:'Barbell Back Squat',       muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Barbell_Full_Squat',                                musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Adductors','Erector Spinae'],stabilizers:['Core','Upper Back','Calves']}, cues:['Bar on upper traps, feet shoulder-width, toes slightly out','Push knees out in line with toes throughout','Chest up, brace core hard before descending','Break at hips and knees simultaneously','Squat to parallel or below — hip crease below knee','Drive through full foot, not just heels'], commonErrors:['Knees caving inward (valgus collapse)','Heels rising — tight calves/ankles','Not reaching depth — work on ankle mobility'], youtubeId:'ultWZbUMPL8', exrxSlug:'WeightExercises/Quadriceps/BBSquat' },
  squat_front: { name:'Front Squat',              muscle:'Quads / Core',                groups:['quads','core'],            equip:['full_gym'],                              diff:'adv', type:'compound', imgKey:'Front_Barbell_Squat',                                musclesFull:{primary:['Quadriceps'],secondary:['Gluteus Maximus','Core'],stabilizers:['Upper Back','Shoulders']}, cues:['Bar rests on front delts — keep elbows HIGH throughout','More upright torso than back squat','Knees track aggressively over toes','Brace core extremely hard'], commonErrors:['Elbows dropping — bar slides off','Excessive forward lean — wrist/thoracic mobility issue'], youtubeId:'uYumuL_G_V0', exrxSlug:'WeightExercises/Quadriceps/BBFrontSquat' },
  squat_db:    { name:'Goblet Squat',             muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'',                              musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Core','Hamstrings'],stabilizers:['Shoulders']}, cues:['Hold dumbbell vertically at chest level','Elbows track inside knees at the bottom','Sit back and down — keep chest tall'], commonErrors:['Letting elbows flare out','Rising onto toes'], youtubeId:'MxsFDhcyFyE', exrxSlug:'WeightExercises/Quadriceps/DBGobletSquat' },
  squat_bw:    { name:'Bodyweight Squat',         muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:'Bodyweight_Squat',                           musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Core'],stabilizers:['Calves']}, cues:['Arms extended forward for balance','Sit back as if reaching for a chair','Drive knees out — don\'t let them cave','Stand tall at the top'], commonErrors:['Heels lifting','Knees collapsing inward'], youtubeId:'aclHkVaku9U', exrxSlug:'WeightExercises/Quadriceps/BWSquat' },
  rdl_bb:      { name:'Romanian Deadlift',        muscle:'Hamstrings / Glutes',         groups:['hamstrings','glutes'],     equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Romanian_Deadlift',                          musclesFull:{primary:['Hamstrings','Gluteus Maximus'],secondary:['Erector Spinae','Adductors'],stabilizers:['Core','Traps','Forearms']}, cues:['Hinge at hips — push them back, not down','Bar stays close to legs, skims thighs','Soft bend in knees throughout','Feel deep hamstring stretch at bottom','Drive hips forward — squeeze glutes at top'], commonErrors:['Bending knees too much (becomes a squat)','Rounding lower back','Bar drifting from body'], youtubeId:'JCXUYuzwNrM', exrxSlug:'WeightExercises/Hamstrings/BBRomanianDeadlift' },
  rdl_db:      { name:'Dumbbell RDL',             muscle:'Hamstrings / Glutes',         groups:['hamstrings','glutes'],     equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'',                         musclesFull:{primary:['Hamstrings','Gluteus Maximus'],secondary:['Erector Spinae'],stabilizers:['Core','Forearms']}, cues:['DBs hang in front of thighs','Hinge at hips, keep neutral spine','Lower until hamstring stretch','Drive hips forward to return'], commonErrors:['Squatting the weight down','Rounding upper back'], youtubeId:'', exrxSlug:'WeightExercises/Hamstrings/DBRomanianDeadlift' },
  deadlift:    { name:'Conventional Deadlift',    muscle:'Full Posterior Chain',        groups:['hamstrings','glutes','back'], equip:['full_gym'],                           diff:'int', type:'compound', imgKey:'Barbell_Deadlift',                                   musclesFull:{primary:['Hamstrings','Gluteus Maximus','Erector Spinae'],secondary:['Quadriceps','Trapezius','Rhomboids'],stabilizers:['Core','Lats','Forearms']}, cues:['Bar over mid-foot, feet hip-width','Leg press the floor away — don\'t think of it as a pull','Hips and shoulders rise at the same rate','Bar stays in contact with legs the entire lift','Lock out by squeezing glutes — don\'t hyperextend'], commonErrors:['Hips shooting up first','Bar drifting forward','Rounding lower back','Jerking the bar'], youtubeId:'op9kVnSso6Q', exrxSlug:'WeightExercises/GluteMaximus/BBDeadlift' },
  trap_dl:     { name:'Trap Bar Deadlift',        muscle:'Full Posterior Chain',        groups:['quads','hamstrings','glutes'], equip:['full_gym'],                          diff:'int', type:'compound', imgKey:'Trap_Bar_Deadlift',                                                 musclesFull:{primary:['Quadriceps','Gluteus Maximus','Hamstrings'],secondary:['Erector Spinae','Trapezius'],stabilizers:['Core','Forearms']}, cues:['Stand centered in the hex bar','More upright torso than conventional — more quad','Drive through floor, keep chest up'], commonErrors:['Standing too far forward/back in bar','Hips rising before bar breaks floor'], youtubeId:'', exrxSlug:'WeightExercises/GluteMaximus/HBDeadlift' },
  bss:         { name:'Bulgarian Split Squat',    muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym','dumbbells','home_basic','bodyweight'], diff:'int', type:'compound', imgKey:null,                                        musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Adductors'],stabilizers:['Core','Hip Stabilizers']}, cues:['Rear foot elevated on bench, laces down','Front foot far enough forward that shin stays vertical','Descend straight down — don\'t push hips back','Front knee tracks over toes throughout'], commonErrors:['Front foot too close','Twisting the torso'], youtubeId:'', exrxSlug:'WeightExercises/Quadriceps/DBBulgarianSplitSquat' },
  lunge_db:    { name:'Dumbbell Walking Lunge',   muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'Dumbbell_Lunges',                                    musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Calves'],stabilizers:['Core','Hip Stabilizers']}, cues:['Step forward, lower back knee toward floor','Front shin stays roughly vertical','Keep torso tall','Push through front heel to step forward'], commonErrors:['Knee caving inward','Short steps — knee over toe','Leaning forward'], youtubeId:'L8fvypPrzzs', exrxSlug:'WeightExercises/Quadriceps/DBLunge' },
  lunge_bw:    { name:'Reverse Lunge',            muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:null,                                        musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Core'],stabilizers:['Hip Stabilizers']}, cues:['Step back, lower back knee toward floor','More knee-friendly than forward lunge','Keep front shin vertical','Push through front foot to return'], commonErrors:['Front knee caving','Losing balance'], youtubeId:'xrPteyQLGAo', exrxSlug:'WeightExercises/Quadriceps/BWReverseLunge' },
  legpress:    { name:'Leg Press',                muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym'],                              diff:'beg', type:'compound', imgKey:'Leg_Press',                                          musclesFull:{primary:['Quadriceps'],secondary:['Gluteus Maximus','Hamstrings'],stabilizers:['Core']}, cues:['Feet high = more glute/hamstring; Feet low = more quad','Never lock knees out — keep slight bend','Lower until knees near 90°','Don\'t let lower back round off pad'], commonErrors:['Locking out knees','Lower back lifting off pad','Partial range of motion'], youtubeId:'IZxyjW7MPJQ', exrxSlug:'WeightExercises/Quadriceps/LegPress45' },
  legcurl:     { name:'Leg Curl',                 muscle:'Hamstrings',                  groups:['hamstrings'],             equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Seated_Leg_Curl',                                    musclesFull:{primary:['Hamstrings'],secondary:['Gastrocnemius'],stabilizers:[]}, cues:['Control the eccentric — don\'t drop the weight','Curl fully — aim to touch glutes','Avoid lifting hips off pad','Slow eccentric builds more strength'], commonErrors:['Hips rising','Using momentum','Short range of motion'], youtubeId:'', exrxSlug:'WeightExercises/Hamstrings/LegCurl' },
  hipthrust_bb:{ name:'Barbell Hip Thrust',       muscle:'Glutes',                      groups:['glutes'],                  equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Barbell_Hip_Thrust',                                 musclesFull:{primary:['Gluteus Maximus'],secondary:['Hamstrings','Quadriceps'],stabilizers:['Core','Adductors']}, cues:['Upper back on bench, bar over hip crease (use pad)','Feet flat, hip-width, shins vertical at top','Drive hips up — squeeze glutes hard','Pause 1 second at the top','Chin tucked throughout'], commonErrors:['Arching lower back at top','Feet too close or far','No pause at top'], youtubeId:'LM8XHLYJoYs', exrxSlug:'WeightExercises/GluteMaximus/BBHipThrust' },
  hipthrust_bw:{ name:'Glute Bridge',             muscle:'Glutes',                      groups:['glutes'],                  equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:'Butt_Lift_Bridge',                               musclesFull:{primary:['Gluteus Maximus'],secondary:['Hamstrings','Core'],stabilizers:[]}, cues:['Lie on back, feet flat, knees bent ~90°','Drive hips toward ceiling — squeeze glutes at top','Keep core braced throughout','Pause at the top before lowering'], commonErrors:['Pushing through toes instead of heels','Not fully extending hips'], youtubeId:'wPM8icPu6H8', exrxSlug:'WeightExercises/GluteMaximus/BWHipBridge' },
  calfr_bb:    { name:'Standing Calf Raises',     muscle:'Calves',                      groups:['calves'],                  equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Standing_Barbell_Calf_Raise',                              musclesFull:{primary:['Gastrocnemius'],secondary:['Soleus'],stabilizers:[]}, cues:['Full range of motion — deep stretch at bottom','Rise fully onto balls of feet','Pause at top, slow controlled descent','Calves respond well to high reps (15–25)'], commonErrors:['Partial range of motion','Bouncing at bottom','Using momentum'], youtubeId:'gwLzBJYoWlI', exrxSlug:'WeightExercises/Gastrocnemius/BBStandingCalfRaise' },
  calfr_bw:    { name:'Single-Leg Calf Raise',    muscle:'Calves',                      groups:['calves'],                  equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:null,                                        musclesFull:{primary:['Gastrocnemius','Soleus'],secondary:[],stabilizers:['Peroneals']}, cues:['Stand on edge of step, hold wall for balance only','Deep stretch at bottom — full extension at top','Significantly harder than bilateral'], commonErrors:['Using wall too much for support','Not getting full range'], youtubeId:'c5Kv6-fnTj8', exrxSlug:'WeightExercises/Gastrocnemius/BWOneLegCalfRaise' },
  stepup:      { name:'Step-Ups',                 muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:null,                                        musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Calves'],stabilizers:['Core']}, cues:['Step onto box, drive through the heel','Fully extend the hip at the top','Don\'t push off the trailing foot','Box height = roughly knee height'], commonErrors:['Pushing off back foot','Leaning too far forward'], youtubeId:'dQqApCGd5Ss', exrxSlug:'WeightExercises/Quadriceps/DBStepUp' },
  boxjump:     { name:'Box Jumps',                muscle:'Power / Legs',                groups:['quads','glutes'],          equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Front_Box_Jump',                                                 musclesFull:{primary:['Quadriceps','Gluteus Maximus','Calves'],secondary:['Hamstrings','Hip Flexors'],stabilizers:['Core']}, cues:['Swing arms aggressively to generate momentum','Land softly with bent knees — absorb the impact','STEP down — never jump down (joint stress)','Start with low box, build confidence first'], commonErrors:['Jumping down instead of stepping','Landing with straight legs','Box too high too soon'], youtubeId:'', exrxSlug:'WeightExercises/Quadriceps/BoxJump' },

  // ── PUSH ─────────────────────────────────────────────────────────────────
  bench_bb:    { name:'Barbell Bench Press',      muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Barbell_Bench_Press_-_Medium_Grip',                  musclesFull:{primary:['Pectoralis Major'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Rotator Cuff','Serratus Anterior','Core']}, cues:['Eyes under bar, grip slightly wider than shoulder-width','Retract and depress shoulder blades — pinch a pencil','Natural arch in lower back','Bar touches lower chest','Tuck elbows ~45–75° — not fully flared','Drive feet into floor'], commonErrors:['Flaring elbows 90° — shoulder impingement','Bouncing bar off chest','Lifting butt off bench'], youtubeId:'rT7DgCr-3pg', exrxSlug:'WeightExercises/PectoralMajorSternal/BBBenchPress' },
  bench_db:    { name:'Dumbbell Bench Press',     muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'Dumbbell_Bench_Press',                               musclesFull:{primary:['Pectoralis Major'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Rotator Cuff']}, cues:['Greater range of motion than barbell — use it','DBs at chest level, palms facing feet','Press and bring DBs slightly together at top'], commonErrors:['Not getting full stretch at bottom','Wrists bending back'], youtubeId:'QsYre__-aro', exrxSlug:'WeightExercises/PectoralMajorSternal/DBBenchPress' },
  incline_bb:  { name:'Incline Barbell Press',    muscle:'Upper Chest / Shoulders',     groups:['chest','shoulders'],       equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Barbell_Incline_Bench_Press_-_Medium_Grip',          musclesFull:{primary:['Pectoralis Major (Clavicular Head)'],secondary:['Anterior Deltoid','Triceps Brachii'],stabilizers:['Rotator Cuff']}, cues:['Bench at 30–45° — higher shifts too much to shoulders','Bar touches upper chest (below collarbone)','Same scapular retraction as flat bench'], commonErrors:['Bench angle too steep','Bar drifting toward neck','Elbows flaring'], youtubeId:'jPLdzuHckI8', exrxSlug:'WeightExercises/PectoralMajorClavicular/BBInclineBenchPress' },
  incline_db:  { name:'Incline DB Press',         muscle:'Upper Chest',                 groups:['chest'],                   equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'Incline_Dumbbell_Press',                       musclesFull:{primary:['Pectoralis Major (Clavicular Head)'],secondary:['Anterior Deltoid','Triceps Brachii'],stabilizers:['Rotator Cuff']}, cues:['30° bench angle is optimal','Bring DBs to upper chest, elbows slightly tucked'], commonErrors:['Too steep an angle','Wrists collapsing'], youtubeId:'IP4oeKh1Sd4', exrxSlug:'WeightExercises/PectoralMajorClavicular/DBInclineBenchPress' },
  ohp_bb:      { name:'Overhead Press (Barbell)', muscle:'Shoulders / Triceps',         groups:['shoulders','triceps'],     equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Barbell_Shoulder_Press',                             musclesFull:{primary:['Anterior Deltoid','Medial Deltoid'],secondary:['Triceps Brachii','Upper Trapezius'],stabilizers:['Core','Rotator Cuff','Serratus Anterior']}, cues:['Grip just outside shoulder-width','Brace core extremely hard — don\'t arch lower back','Press bar in straight line — move head back for path','Lock out fully overhead, shrug slightly at top'], commonErrors:['Excessive lower back arch','Bar drifting forward of midline','Not locking out'], youtubeId:'CnBmiBqp-AI', exrxSlug:'WeightExercises/DeltoidAnterior/BBMilitaryPress' },
  ohp_db:      { name:'Seated DB Shoulder Press', muscle:'Shoulders',                   groups:['shoulders','triceps'],     equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'Dumbbell_Shoulder_Press',                            musclesFull:{primary:['Anterior Deltoid','Medial Deltoid'],secondary:['Triceps Brachii','Upper Trapezius'],stabilizers:['Rotator Cuff']}, cues:['Seated isolates shoulders well','DBs at ear level, elbows at 90° at start','Press up and slightly in','Don\'t arch back — sit tall'], commonErrors:['Pressing behind the head','Wrists bending back'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidAnterior/DBSeatedPress' },
  pushup:      { name:'Push-Up',                  muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:'Pushups',                                   musclesFull:{primary:['Pectoralis Major'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Core','Serratus Anterior']}, cues:['Body in one straight line: head to heels','Hands slightly wider than shoulders','Lower chest to floor — touch but don\'t rest','Elbows track at 45° — not flared wide','Squeeze chest as you push back up'], commonErrors:['Sagging hips (weak core)','Flaring elbows','Not reaching full depth'], youtubeId:'0pkjOk0EiAk', exrxSlug:'WeightExercises/PectoralMajorSternal/PushUp' },
  dips:        { name:'Dips',                     muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['full_gym','home_basic'],                  diff:'int', type:'compound', imgKey:'Dips_-_Chest_Version',                               musclesFull:{primary:['Pectoralis Major','Triceps Brachii'],secondary:['Anterior Deltoid'],stabilizers:['Rotator Cuff','Core']}, cues:['Lean forward = more chest; Upright = more triceps','Lower until shoulders below elbow level','Don\'t let shoulders shrug up','Add weight belt once you can do 15+'], commonErrors:['Not going deep enough','Shoulders rising','Kipping/using momentum'], youtubeId:'', exrxSlug:'WeightExercises/PectoralMajorSternal/Dip' },
  cable_fly:   { name:'Cable Chest Flyes',        muscle:'Chest',                       groups:['chest'],                   equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Cable_Crossover',                                   musclesFull:{primary:['Pectoralis Major'],secondary:['Anterior Deltoid'],stabilizers:[]}, cues:['Slight bend in elbows — maintain it throughout','Think: hugging a tree — arc motion, not press','Squeeze chest hard at midpoint','Cable height determines which part of chest you train'], commonErrors:['Bending elbows too much (becomes a press)','Too much weight, losing form'], youtubeId:'Iwe6AmxVf7o', exrxSlug:'WeightExercises/PectoralMajorSternal/CableCrossover' },
  db_fly:      { name:'Dumbbell Chest Fly',       muscle:'Chest',                       groups:['chest'],                   equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Dumbbell_Flyes',                                     musclesFull:{primary:['Pectoralis Major'],secondary:['Anterior Deltoid'],stabilizers:['Biceps Brachii']}, cues:['Slight bend in elbows, fixed throughout','Lower DBs in wide arc — deep stretch at bottom','Reverse arc to bring DBs together at top','Use lighter weight — focus on stretch'], commonErrors:['Too heavy','Bending elbows (becomes a press)','Not getting full stretch'], youtubeId:'eozdVDA78K0', exrxSlug:'WeightExercises/PectoralMajorSternal/DBFly' },
  lat_raise:   { name:'Lateral Raises',           muscle:'Side Delts',                  groups:['shoulders'],               equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Side_Lateral_Raise',                                 musclesFull:{primary:['Deltoid (Medial)'],secondary:['Supraspinatus','Trapezius (Upper)'],stabilizers:[]}, cues:['Slight forward lean, slight bend in elbows','Lead with elbows — not wrists','Raise to shoulder height, not above','Use LIGHT weight — medial delt is a small muscle'], commonErrors:['Too heavy — trapezius takes over','Shrugging shoulders up','Swinging/using momentum'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidLateral/DBArkLateralRaise' },
  front_raise: { name:'Front Raises',             muscle:'Front Delts',                 groups:['shoulders'],               equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Front_Dumbbell_Raise',                               musclesFull:{primary:['Anterior Deltoid'],secondary:['Pectoralis Major (Clavicular)'],stabilizers:[]}, cues:['Arms straight, raise to shoulder height','Slight elbow bend is fine','Control the descent — don\'t drop','Front delts get a lot of work from pressing — use sparingly'], commonErrors:['Raising above shoulder height','Swinging body','Too much weight'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidAnterior/DBFrontRaise' },
  tri_push:    { name:'Tricep Pushdowns',         muscle:'Triceps',                     groups:['triceps'],                 equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Triceps_Pushdown',                                   musclesFull:{primary:['Triceps Brachii (Lateral & Medial Heads)'],secondary:[],stabilizers:[]}, cues:['Elbows pinned to sides — they should NOT move','Use rope for more rotation and contraction','Full extension — straighten arm completely','Control the return — don\'t let cable pull arms up'], commonErrors:['Elbows flaring out','Leaning too far forward','Partial range of motion'], youtubeId:'', exrxSlug:'WeightExercises/TricepsBrachii/CablePushdown' },
  tri_oh:      { name:'Overhead Tricep Extension',muscle:'Triceps',                     groups:['triceps'],                 equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Seated_Triceps_Press',                               musclesFull:{primary:['Triceps Brachii (Long Head)'],secondary:[],stabilizers:['Core']}, cues:['Arms overhead — elbows point straight up','Only forearms move — upper arms stay still','Full stretch at bottom, full extension at top','Targets the long head specifically'], commonErrors:['Elbows flaring wide','Upper arms moving','Not getting full stretch'], youtubeId:'YbX7Wd8jQ-Q', exrxSlug:'WeightExercises/TricepsBrachii/DBTricepsExtension' },
  skull:       { name:'Skull Crushers (EZ Bar)',  muscle:'Triceps',                     groups:['triceps'],                 equip:['full_gym'],                              diff:'int', type:'isolation', imgKey:'EZ-Bar_Skullcrusher',                               musclesFull:{primary:['Triceps Brachii (Long Head)'],secondary:[],stabilizers:[]}, cues:['Elbows stay pointed at ceiling — don\'t flare','Lower bar to forehead — with control','Extend fully at the top','EZ bar easier on wrists than straight bar'], commonErrors:['Elbows drifting backward during descent','Too much weight'], youtubeId:'ir5PsbniVSc', exrxSlug:'WeightExercises/TricepsBrachii/EZBarLyingTricepsExtension' },
  cgbench:     { name:'Close-Grip Bench Press',   muscle:'Triceps / Chest',             groups:['triceps','chest'],         equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Close-Grip_Barbell_Bench_Press',                     musclesFull:{primary:['Triceps Brachii'],secondary:['Pectoralis Major','Anterior Deltoid'],stabilizers:['Rotator Cuff']}, cues:['Grip shoulder-width or just inside — not too narrow','Elbows tuck close to body throughout','Lower to lower chest like regular bench','Best compound movement for tricep mass'], commonErrors:['Grip too narrow (wrist strain)','Elbows flaring out'], youtubeId:'', exrxSlug:'WeightExercises/TricepsBrachii/BBCloseGripBenchPress' },
  pushpress:   { name:'Push Press',               muscle:'Shoulders / Power',           groups:['shoulders','triceps'],     equip:['full_gym'],                              diff:'adv', type:'compound', imgKey:'Push_Press',                                                 musclesFull:{primary:['Deltoids','Triceps Brachii'],secondary:['Quadriceps','Gluteus Maximus','Upper Trapezius'],stabilizers:['Core','Rotator Cuff']}, cues:['Dip slightly — bend knees 2–3 inches','Drive explosively through legs to initiate press','The leg drive lets you press significantly more weight','Press bar in straight line overhead, lock out fully'], commonErrors:['Excessive dip (becomes a thruster)','Not locking out overhead'], youtubeId:'iaBVSJm78ko', exrxSlug:'WeightExercises/DeltoidAnterior/BBPushPress' },

  // ── PULL ─────────────────────────────────────────────────────────────────
  pullup:      { name:'Pull-Ups',                 muscle:'Lats / Biceps',               groups:['back','biceps'],           equip:['full_gym','home_basic','bodyweight'],     diff:'int', type:'compound', imgKey:'Pullups',                             musclesFull:{primary:['Latissimus Dorsi'],secondary:['Biceps Brachii','Rhomboids','Lower Trapezius'],stabilizers:['Core','Rear Deltoid']}, cues:['Overhand grip, slightly wider than shoulders','Dead hang at the bottom — full arm extension','Pull elbows down and back — think "elbows to hips"','Chest to bar at the top','Control the descent — no dropping'], commonErrors:['Partial range of motion (no dead hang)','Kipping excessively','Shrugging at the bottom'], youtubeId:'eGo4IYlbE5g', exrxSlug:'WeightExercises/LatissimusDorsi/PullUp' },
  chinup:      { name:'Chin-Ups',                 muscle:'Lats / Biceps',               groups:['back','biceps'],           equip:['full_gym','home_basic','bodyweight'],     diff:'int', type:'compound', imgKey:'Chin-Up',                      musclesFull:{primary:['Latissimus Dorsi','Biceps Brachii'],secondary:['Rhomboids','Lower Trapezius'],stabilizers:['Core']}, cues:['Underhand grip (supinated) — more bicep involvement','Same cues as pull-up — full ROM, chest to bar','Easier than pull-ups for most beginners'], commonErrors:['Not fully extending at bottom','Partial range of motion'], youtubeId:'brhRXlOhsAM', exrxSlug:'WeightExercises/LatissimusDorsi/ChinUp' },
  lat_pull:    { name:'Lat Pulldown',             muscle:'Lats',                        groups:['back','biceps'],           equip:['full_gym'],                              diff:'beg', type:'compound', imgKey:'Wide-Grip_Lat_Pulldown',                              musclesFull:{primary:['Latissimus Dorsi'],secondary:['Biceps Brachii','Rhomboids','Rear Deltoid'],stabilizers:['Core']}, cues:['Lean back 10–15° — slight angle','Pull bar to upper chest — NOT behind neck','Pull elbows down and back, not just down','Squeeze lats at bottom, control the return'], commonErrors:['Pulling behind the neck (cervical spine risk)','Body swing/momentum'], youtubeId:'JGeRYIZdojU', exrxSlug:'WeightExercises/LatissimusDorsi/CablePulldown' },
  row_bb:      { name:'Barbell Bent-Over Row',    muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Bent_Over_Barbell_Row',                              musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid','Erector Spinae'],stabilizers:['Core','Hamstrings']}, cues:['Hinge until torso ~45° or more parallel','Pull bar to lower abdomen — not chest','Lead with elbows, squeeze shoulder blades','Keep lower back straight — brace hard'], commonErrors:['Standing too upright','Rounding lower back','Bar touching chest'], youtubeId:'FWJR5Ve8bnQ', exrxSlug:'WeightExercises/LatissimusDorsi/BBBentOverRow' },
  row_db:      { name:'Dumbbell Row',             muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'One-Arm_Dumbbell_Row',                               musclesFull:{primary:['Latissimus Dorsi','Rhomboids'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core','Erector Spinae']}, cues:['Support with one hand on bench, neutral spine','Pull DB toward hip — not straight up to armpit','Let shoulder drop at bottom for full lat stretch','Don\'t rotate torso — keep hips square'], commonErrors:['Rotating torso','Pulling to chest instead of hip'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/DBOneArmBentOverRow' },
  row_cable:   { name:'Seated Cable Row',         muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['full_gym'],                              diff:'beg', type:'compound', imgKey:'Seated_Cable_Rows',                                  musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core','Erector Spinae']}, cues:['Sit tall — slight forward lean to start, row to vertical','Pull handle to lower abdomen','Squeeze shoulder blades at end position','Don\'t lean back excessively'], commonErrors:['Excessive body swing/layback','Not squeezing at end range'], youtubeId:'GZbfZ033f74', exrxSlug:'WeightExercises/LatissimusDorsi/CableSeatedRow' },
  row_chest:   { name:'Chest-Supported Row',      muscle:'Back',                        groups:['back'],                    equip:['full_gym'],                              diff:'beg', type:'compound', imgKey:'Dumbbell_Incline_Row',                                                 musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:[]}, cues:['Chest on incline bench eliminates body swing','Pure back isolation — can\'t cheat','Pull elbows back and squeeze shoulder blades','Great for feeling the back work without lower back fatigue'], commonErrors:['Chest leaving the pad','Only using biceps'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/DBInclinedRow' },
  row_tbar:    { name:'T-Bar Row',                muscle:'Back / Lats',                 groups:['back','biceps'],           equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'T-Bar_Row_with_Handle',                              musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Erector Spinae'],stabilizers:['Core','Hamstrings']}, cues:['Torso parallel or close to floor','Row to abdomen — not chest','Squeeze shoulder blades at top','Close-grip = more lat; Wide = more upper back'], commonErrors:['Standing too upright','Pulling with biceps only','Rounding back under heavy load'], youtubeId:'KDEl3AmZbVE', exrxSlug:'WeightExercises/LatissimusDorsi/TBarRow' },
  face_pull:   { name:'Face Pulls',               muscle:'Rear Delts / Rotator Cuff',  groups:['shoulders','back'],        equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Face_Pull',                                          musclesFull:{primary:['Posterior Deltoid','Infraspinatus','Teres Minor'],secondary:['Middle Trapezius','Rhomboids'],stabilizers:[]}, cues:['Cable at face height or above — pull toward nose/forehead','Hands finish beside ears — externally rotate at end','Think: pull thumbs toward ears','Use this EVERY session — essential for shoulder health'], commonErrors:['Pulling to neck instead of face','Not externally rotating','Too heavy'], youtubeId:'0Po47vvj9g4', exrxSlug:'WeightExercises/DeltoidPosterior/CableFacePull' },
  shrug_bb:    { name:'Barbell Shrugs',           muscle:'Traps',                       groups:['traps'],                   equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Barbell_Shrug',                                      musclesFull:{primary:['Upper Trapezius'],secondary:['Levator Scapulae'],stabilizers:[]}, cues:['Pull shoulders straight up — not forward or back','Hold at top for a count','No need to roll shoulders','Straps help with grip on heavy sets'], commonErrors:['Rolling shoulders forward/backward','Not holding at top','Too much weight with no ROM'], youtubeId:'', exrxSlug:'WeightExercises/TrapeziusUpper/BBShrug' },
  shrug_db:    { name:'Dumbbell Shrugs',          muscle:'Traps',                       groups:['traps'],                   equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Dumbbell_Shrug',                                     musclesFull:{primary:['Upper Trapezius'],secondary:['Levator Scapulae'],stabilizers:[]}, cues:['Same as barbell shrugs','DBs allow slightly more natural shoulder path'], commonErrors:['Rolling shoulders','No pause at top'], youtubeId:'g6qbq4Lf1FI', exrxSlug:'WeightExercises/TrapeziusUpper/DBShrug' },
  str_pull:    { name:'Straight-Arm Pulldown',    muscle:'Lats',                        groups:['back'],                    equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Straight-Arm_Pulldown',                                                 musclesFull:{primary:['Latissimus Dorsi'],secondary:['Teres Major','Long Head Triceps'],stabilizers:['Core']}, cues:['Arms stay straight throughout — pure lat isolation','Hinge slightly forward from hips','Pull rope/bar down to thighs in an arc','Great for learning to engage lats before heavy rows'], commonErrors:['Bending elbows (becomes a pulldown)','Too much weight'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/CableStraightArmPulldown' },

  // ── ARMS ─────────────────────────────────────────────────────────────────
  curl_bb:     { name:'Barbell Curls',            muscle:'Biceps',                      groups:['biceps'],                  equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Barbell_Curl',                                       musclesFull:{primary:['Biceps Brachii'],secondary:['Brachialis','Brachioradialis'],stabilizers:[]}, cues:['Elbows pinned to sides — don\'t let them swing','Curl through full range — near full extension at bottom','Supinate wrist as you curl for full contraction','EZ bar is easier on wrists if barbell hurts'], commonErrors:['Swinging torso/elbows','Partial range of motion','Lowering too fast'], youtubeId:'', exrxSlug:'WeightExercises/BicepsBrachii/BBCurl' },
  curl_db:     { name:'Dumbbell Bicep Curl',      muscle:'Biceps',                      groups:['biceps'],                  equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Dumbbell_Alternate_Bicep_Curl',                      musclesFull:{primary:['Biceps Brachii'],secondary:['Brachialis','Brachioradialis'],stabilizers:[]}, cues:['Alternate or simultaneous — both work','Supinate at the top for peak contraction','Control the descent — eccentric matters','Don\'t let dumbbells touch sides at bottom (lose tension)'], commonErrors:['Swinging','No supination','Rushing the eccentric'], youtubeId:'sAq_ocpRh_I', exrxSlug:'WeightExercises/BicepsBrachii/DBCurl' },
  curl_hammer: { name:'Hammer Curls',             muscle:'Brachialis / Forearms',       groups:['biceps','forearms'],       equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Hammer_Curls',                                       musclesFull:{primary:['Brachialis','Brachioradialis'],secondary:['Biceps Brachii'],stabilizers:[]}, cues:['Neutral grip (thumbs up) throughout — no supination','Targets the brachialis — gives arm thickness','Can do alternating or cross-body variation'], commonErrors:['Rotating wrist (becomes regular curl)','Swinging'], youtubeId:'TwD-YGVP4Bk', exrxSlug:'WeightExercises/BicepsBrachii/DBHammerCurl' },
  curl_incline:{ name:'Incline Dumbbell Curl',    muscle:'Biceps (Long Head)',           groups:['biceps'],                  equip:['full_gym','dumbbells'],                  diff:'int', type:'isolation', imgKey:'Incline_Dumbbell_Curl',                              musclesFull:{primary:['Biceps Brachii (Long Head)'],secondary:['Brachialis'],stabilizers:[]}, cues:['Incline creates greater stretch on long head','Arms hang behind torso — maximize stretch at bottom','Curl up slowly, squeeze at top','One of the best bicep exercises for development'], commonErrors:['Incline too steep','Not getting full stretch','Rushing eccentric'], youtubeId:'', exrxSlug:'WeightExercises/BicepsBrachii/DBInclineCurl' },
  farmer:      { name:'Farmer Carries',           muscle:'Grip / Full Body',            groups:['forearms','traps','core'],  equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'compound', imgKey:'Farmers_Walk',                                                 musclesFull:{primary:['Forearms','Upper Trapezius'],secondary:['Core','Quadriceps','Hamstrings'],stabilizers:['Erector Spinae','Shoulder Stabilizers']}, cues:['Stand tall — don\'t lean to one side','Shoulders packed down and back','Short quick steps, don\'t shuffle','Go heavy — builds total body density'], commonErrors:['Leaning to one side','Shoulders shrugging up','Slow shuffling gait'], youtubeId:'', exrxSlug:'WeightExercises/Forearm/DBFarmerWalk' },

  // ── ARMY FITNESS TEST (Project 500) ──────────────────────────────────────
  // No animation or still exists for these in any source this app licenses, so
  // they carry written steps and the tutorial search card — not a borrowed
  // picture of a different movement.
  hr_pushup:   { name:'Hand-Release Push-Up',     muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'int', type:'compound', imgKey:null, curated:true, musclesFull:{primary:['Pectoralis Major','Triceps Brachii'],secondary:['Anterior Deltoid'],stabilizers:['Core','Serratus Anterior']}, cues:['Start face down, hands flat beside your chest, feet together or up to a boot-width apart','Push up to a straight plank — the body rises as one unit, no sagging or piking','Lower until your chest is on the ground','At the bottom, lift your hands off the ground and move the arms out, then bring them back under the shoulders','Push up again to the plank — that completes one rep','Keep a steady rhythm; the AFT event is 2 minutes'], commonErrors:['Hips lifting first or sagging','Pausing in the down position to rest','Hands not fully leaving the ground'], youtubeId:'' },
  lat_shuffle: { name:'Lateral Shuffle',          muscle:'Conditioning / Agility',      groups:['quads','glutes'],          equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'compound', imgKey:null, curated:true, timed:true, musclesFull:{primary:['Gluteus Medius','Quadriceps'],secondary:['Adductors','Calves'],stabilizers:['Core']}, cues:['Athletic stance: hips back, chest up, weight on the balls of the feet','Push off the trailing leg and step sideways — feet never cross','Stay low; do not bob up and down','Face the same way on the way back so both sides lead'], commonErrors:['Crossing the feet','Standing up tall between steps'], youtubeId:'' },
  sdc:         { name:'Sprint-Drag-Carry',        muscle:'Conditioning (AFT event)',    groups:['quads','glutes','core'],   equip:['full_gym'],                              diff:'adv', type:'compound', imgKey:null, curated:true, timed:true, musclesFull:{primary:['Quadriceps','Gluteus Maximus','Hamstrings'],secondary:['Forearms','Trapezius','Core'],stabilizers:['Calves']}, cues:['Five 50 m shuttles back to back, 25 m out and 25 m back: sprint, sled drag, lateral shuffle, kettlebell carry, sprint','Drag the sled walking backwards, low and fast — keep the handles tight','Lateral: face one way out, the same way back, feet never cross','Carry: two kettlebells, short quick steps, shoulders packed','Touch the turn line every lap — a missed line is a missed lap'], commonErrors:['Going out too fast on the first sprint','Standing upright on the drag','Wide, slow steps on the carry'], youtubeId:'' },

  // ── CORE ─────────────────────────────────────────────────────────────────
  plank:       { name:'Plank',                    muscle:'Core',                        groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:'Plank',                                     musclesFull:{primary:['Rectus Abdominis','Transverse Abdominis'],secondary:['Obliques','Erector Spinae'],stabilizers:['Shoulders','Glutes']}, cues:['Body in one straight line: head to heels','Squeeze glutes hard — prevents hip sagging','Brace abs as if about to take a punch','Don\'t hold breath — breathe steadily','When form breaks, stop — quality over duration'], commonErrors:['Hips sagging','Hips piking up','Holding breath'], youtubeId:'pSHjTRCQxIw', exrxSlug:'WeightExercises/RectusAbdominis/Plank' },
  deadbug:     { name:'Dead Bug',                 muscle:'Core (Anti-Extension)',       groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:'Dead_Bug',                                        musclesFull:{primary:['Transverse Abdominis','Rectus Abdominis'],secondary:['Hip Flexors','Obliques'],stabilizers:[]}, cues:['Back FLAT on floor — no arch','Lower opposite arm & leg slowly, exhale','Goal: don\'t let your back arch — that IS the exercise','Move slower than you think you need to'], commonErrors:['Lower back arching off floor','Moving too fast','Holding breath'], youtubeId:'', exrxSlug:'WeightExercises/RectusAbdominis/DeadBug' },
  pallof:      { name:'Pallof Press',             muscle:'Core (Anti-Rotation)',        groups:['core'],                    equip:['full_gym','home_basic'],                  diff:'int', type:'isolation', imgKey:'Pallof_Press',                                                 musclesFull:{primary:['Obliques','Transverse Abdominis'],secondary:['Rectus Abdominis'],stabilizers:['Shoulders','Hip Stabilizers']}, cues:['Stand perpendicular to cable, feet shoulder-width','Press handle away from chest — resist rotation','The harder you resist, the more core works','Keep hips and shoulders square throughout'], commonErrors:['Allowing rotation','Standing too close to cable'], youtubeId:'', exrxSlug:'WeightExercises/Obliques/CablePallofPress' },
  hollow:      { name:'Hollow Body Hold',         muscle:'Core',                        groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'int', type:'isolation', imgKey:null,                                        musclesFull:{primary:['Rectus Abdominis','Transverse Abdominis'],secondary:['Hip Flexors','Obliques'],stabilizers:[]}, cues:['Lower back PRESSED into floor — not arched','Arms overhead, legs straight and elevated','If lower back arches: bend knees or bring arms to sides','Foundation of gymnastics — excellent strength builder'], commonErrors:['Lower back not pressing into floor','Form collapse — regress instead of holding longer'], youtubeId:'', exrxSlug:'WeightExercises/RectusAbdominis/HollowBodyHold' },
  legraise:    { name:'Hanging Leg Raises',       muscle:'Core / Hip Flexors',          groups:['core'],                    equip:['full_gym','home_basic'],                  diff:'int', type:'isolation', imgKey:'Hanging_Leg_Raise',                             musclesFull:{primary:['Rectus Abdominis','Hip Flexors'],secondary:['Obliques'],stabilizers:['Grip','Shoulders']}, cues:['Dead hang, then raise legs to 90° or higher','Don\'t swing — control the motion','Posterior pelvic tilt at top for max ab contraction','Bend knees to regress, straight legs to progress'], commonErrors:['Swinging/kipping','Not reaching 90°','Using momentum on way up'], youtubeId:'', exrxSlug:'WeightExercises/HipFlexors/HangingLegRaise' },
  russian:     { name:'Russian Twists',           muscle:'Obliques',                    groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:'Russian_Twist',                              musclesFull:{primary:['Obliques'],secondary:['Rectus Abdominis','Hip Flexors'],stabilizers:[]}, cues:['Lean back 45° — keep chest up','Feet can be planted (easier) or elevated (harder)','Rotate from the torso — not just arms','Touch floor or hold weight beside each hip'], commonErrors:['Only rotating arms, not torso','Collapsing posture'], youtubeId:'', exrxSlug:'WeightExercises/Obliques/RussianTwist' },
  ab_wheel:    { name:'Ab Wheel Rollout',         muscle:'Core',                        groups:['core'],                    equip:['full_gym','home_basic'],                  diff:'int', type:'isolation', imgKey:'Ab_Roller',                                          musclesFull:{primary:['Rectus Abdominis','Transverse Abdominis'],secondary:['Obliques','Lats','Shoulders'],stabilizers:[]}, cues:['Start from knees if floor version is too hard','Roll out until body is nearly parallel to floor','Pull back using abs — not arms or hips','Hardest core exercise for most people'], commonErrors:['Hips sagging on rollout','Using back/arms to pull back','Going too far too fast'], youtubeId:'', exrxSlug:'WeightExercises/RectusAbdominis/AbWheel' },
  crunch:      { name:'Crunches',                 muscle:'Core',                        groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:'Crunches',                                    musclesFull:{primary:['Rectus Abdominis'],secondary:['Obliques'],stabilizers:[]}, cues:['Hands behind head — elbows out, don\'t pull neck','Curl up through the spine','Exhale as you crunch up','Short movement — full sit-ups are not better'], commonErrors:['Pulling on neck','Using hip flexors only','No mind-muscle connection'], youtubeId:'Xyd_fa5zoEU', exrxSlug:'WeightExercises/RectusAbdominis/Crunch' },

  // ── CALISTHENICS ─────────────────────────────────────────────────────────
  diamond_pu:  { name:'Diamond Push-Up',          muscle:'Triceps / Chest',             groups:['triceps','chest'],         equip:['bodyweight','home_basic'],                diff:'int', type:'compound', imgKey:'Push-Ups_-_Close_Triceps_Position',                                    tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Triceps Brachii','Pectoralis Major (Sternal)'],secondary:['Anterior Deltoid'],stabilizers:['Core','Serratus Anterior']}, cues:['Hands form a diamond shape under chest','Elbows travel back along your sides — not out','Lower chest to hands, pause briefly','Excellent bodyweight tricep builder'], commonErrors:['Elbows flaring wide','Hands too far forward','Hips sagging'], youtubeId:'J0DnG1_S92I', exrxSlug:'WeightExercises/TricepsBrachii/DiamondPushUp' },
  pike_pu:     { name:'Pike Push-Up',             muscle:'Shoulders / Triceps',         groups:['shoulders','triceps'],     equip:['bodyweight','home_basic'],                diff:'int', type:'compound', imgKey:'',                                       tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Anterior Deltoid','Medial Deltoid'],secondary:['Triceps Brachii'],stabilizers:['Core','Upper Back']}, cues:['Start in downward-dog position — hips high','Lower crown of head toward floor between hands','Press back up to starting position','The more vertical your torso, the closer to a handstand push-up'], commonErrors:['Hips dropping too low','Short range of motion','Head not reaching near floor'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidAnterior/PikePushUp' },
  hspu:        { name:'Handstand Push-Up',        muscle:'Shoulders / Triceps',         groups:['shoulders','triceps'],     equip:['bodyweight','home_basic'],                diff:'adv', type:'compound', imgKey:'Handstand_Push-Ups',                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Anterior Deltoid','Medial Deltoid'],secondary:['Triceps Brachii','Upper Trapezius'],stabilizers:['Core','Wrist Flexors']}, cues:['Use wall for support — kick up into handstand','Lower until head touches floor or ab mat','Press up explosively — full elbow extension','Build with pike push-ups and elevated pike push-ups first'], commonErrors:['Kicking away from wall on descent','Head placement too far forward','Not achieving full lockout'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidAnterior/HandstandPushUp' },
  muscle_up:   { name:'Muscle-Up',                muscle:'Back / Chest / Triceps',      groups:['back','chest','triceps'],  equip:['bodyweight','home_basic'],                diff:'adv', type:'compound', imgKey:'Muscle_Up',                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Latissimus Dorsi','Pectoralis Major','Triceps Brachii'],secondary:['Biceps Brachii','Anterior Deltoid'],stabilizers:['Core','Rotator Cuff']}, cues:['Explosive pull-up with a false grip (wrists over bar)','At the top of the pull, push wrists over the bar','Transition into a dip to lock out fully','Learn the transition in separate segments first'], commonErrors:['No explosive pull','Missing the false grip','Weak transition at the bar'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/MuscleUp' },
  l_sit:       { name:'L-Sit',                    muscle:'Core / Hip Flexors',          groups:['core'],                    equip:['bodyweight','home_basic'],                diff:'adv', type:'isolation', imgKey:null,                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Rectus Abdominis','Hip Flexors','Iliacus'],secondary:['Triceps Brachii','Quadriceps'],stabilizers:['Shoulders','Forearms']}, cues:['Press into parallel bars or floor — fully depress shoulders','Legs parallel to ground, straight and together','Hold as long as form is maintained — no sagging hips','Progress: tuck → one leg → both legs extended'], commonErrors:['Bent knees','Hips dropping','Shoulders not depressed'], youtubeId:'', exrxSlug:'WeightExercises/HipFlexors/LSit' },
  dragon_flag: { name:'Dragon Flag',              muscle:'Core (Full)',                  groups:['core'],                    equip:['bodyweight','home_basic'],                diff:'adv', type:'isolation', imgKey:null,                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Rectus Abdominis','Transverse Abdominis'],secondary:['Obliques','Hip Flexors','Erector Spinae'],stabilizers:['Shoulders','Lats']}, cues:['Grip bench behind head, curl entire body up','Slowly lower body as one rigid plank — no bending','Lower until just above bench, then reverse','One of the hardest core exercises — use hollow body hold as prerequisite'], commonErrors:['Hips dropping / body bending','Lowering too fast','Not maintaining full body tension'], youtubeId:'', exrxSlug:'WeightExercises/RectusAbdominis/DragonFlag' },
  pistol_sq:   { name:'Pistol Squat',             muscle:'Quads / Glutes (Unilateral)', groups:['quads','glutes'],          equip:['bodyweight','home_basic'],                diff:'adv', type:'compound', imgKey:'',                                       tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Adductors'],stabilizers:['Core','Hip Stabilizers','Ankle Stabilizers']}, cues:['One leg extended forward throughout the squat','Sit all the way down — full depth required','Lean forward slightly to counterbalance','Progress: box pistol → partial → full ROM'], commonErrors:['Extended leg touching floor','Caving knee','Rounding lower back','Insufficient ankle mobility'], youtubeId:'vq5-vdgJc0I', exrxSlug:'WeightExercises/Quadriceps/PistolSquat' },
  burpee:      { name:'Burpee',                   muscle:'Full Body / Conditioning',    groups:['chest','quads','core'],    equip:['bodyweight','home_basic'],                diff:'beg', type:'compound', imgKey:'',                                            tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Quadriceps','Pectoralis Major','Deltoids'],secondary:['Core','Hamstrings','Calves'],stabilizers:['Triceps Brachii','Hip Flexors']}, cues:['Stand → squat → kick feet back to push-up → push-up → feet forward → jump up','Keep core tight throughout','Land softly from the jump with bent knees','Scale: remove push-up, or step feet back instead of jumping'], commonErrors:['Sagging hips in push-up position','Hard landing with locked knees','Rushing — lose form'], youtubeId:'dZgVxmf6jkA', exrxSlug:'WeightExercises/Quadriceps/Burpee' },
  mtn_climber: { name:'Mountain Climbers',        muscle:'Core / Conditioning',         groups:['core','quads'],            equip:['bodyweight','home_basic'],                diff:'beg', type:'compound', imgKey:'Mountain_Climbers',                                   tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Core','Hip Flexors'],secondary:['Quadriceps','Shoulders'],stabilizers:['Chest','Triceps']}, cues:['High plank position — shoulders over wrists','Drive knees toward chest alternately, fast','Keep hips level — don\'t pike or sag','Breathe rhythmically — great as a conditioning finisher'], commonErrors:['Hips rising too high','Slow shuffling instead of running','Shoulder position collapsing'], youtubeId:'nmwgirgXLYM', exrxSlug:'WeightExercises/HipFlexors/MountainClimber' },
  jump_sq:     { name:'Jump Squat',               muscle:'Power / Legs',                groups:['quads','glutes'],          equip:['bodyweight','home_basic'],                diff:'int', type:'compound', imgKey:'Freehand_Jump_Squat',                                        tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Quadriceps','Gluteus Maximus','Calves'],secondary:['Hamstrings','Hip Flexors'],stabilizers:['Core']}, cues:['Load the squat with a controlled descent','Explode upward — full triple extension (ankle, knee, hip)','Land softly, bend knees immediately — absorb the load','Great for developing lower-body power'], commonErrors:['Stiff landing','No arm swing to help lift','Only partial squat before jump'], youtubeId:'CVaEhXotL7M', exrxSlug:'WeightExercises/Quadriceps/JumpSquat' },
  nordic_curl: { name:'Nordic Hamstring Curl',    muscle:'Hamstrings',                  groups:['hamstrings'],              equip:['bodyweight','home_basic'],                diff:'adv', type:'isolation', imgKey:null,                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Hamstrings (Eccentric Focus)'],secondary:['Gluteus Maximus'],stabilizers:['Core','Calves']}, cues:['Kneel on pad, feet secured under bar or by partner','Lower body toward floor as slowly as possible','Catch yourself at the bottom, push back up','Arguably the best hamstring injury prevention exercise'], commonErrors:['Hips hinging (butt shoots back)','Lowering too fast','Ignoring this exercise — it prevents hamstring tears'], youtubeId:'1Tq3QdYUuHs', exrxSlug:'WeightExercises/Hamstrings/NordicHamstringCurl' },
  ring_dip:    { name:'Ring Dips',                muscle:'Chest / Triceps / Core',      groups:['chest','triceps'],         equip:['bodyweight','home_basic'],                diff:'adv', type:'compound', imgKey:'Ring_Dips',                                                 tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Pectoralis Major','Triceps Brachii'],secondary:['Anterior Deltoid'],stabilizers:['Rotator Cuff','Core','Forearms']}, cues:['Turn rings out at bottom for shoulder health','More challenging than bar dips due to instability','Keep rings close to body throughout','Master bar dips first (15+ reps) before attempting rings'], commonErrors:['Rings swinging out of control','Not turning rings out at top','Insufficient bar dip strength baseline'], youtubeId:'', exrxSlug:'WeightExercises/PectoralMajorSternal/RingDip' },
  inverted_row:{ name:'Inverted Row',             muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['bodyweight','home_basic'],                diff:'beg', type:'compound', imgKey:'Inverted_Row',                                       tags:['calisthenics'], caliOnly:true, musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core']}, cues:['Set bar at waist height, hang under it with straight body','Pull chest to bar — lead with elbows, squeeze shoulder blades','Body stays rigid like a plank throughout','Feet up on chair = harder; Bent knees = easier'], commonErrors:['Hips sagging','Partial range of motion','Shrugging shoulders'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/InvertedRow' },

  // ── LEGS (added v2.9) ──────────────────────────────────────────────────────
  hack_squat:  { name:'Hack Squat',               muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Hack_Squat',                                    musclesFull:{primary:['Quadriceps'],secondary:['Gluteus Maximus','Hamstrings'],stabilizers:['Core']}, cues:['Back and shoulders flat against the pad','Feet mid-platform, shoulder-width','Lower under control until knees ~90°','Drive through the whole foot — never lock out hard'], commonErrors:['Heels lifting off platform','Bouncing at the bottom','Locking knees aggressively'], youtubeId:'0tn5K9NlCfo', exrxSlug:'WeightExercises/Quadriceps/SledHackSquat' },
  leg_ext:     { name:'Leg Extension',            muscle:'Quads',                       groups:['quads'],                   equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Leg_Extensions',                                     musclesFull:{primary:['Quadriceps'],secondary:[],stabilizers:[]}, cues:['Pad sits on lower shin, not the ankle','Extend fully and squeeze the quad at the top','Lower slowly — resist the negative','Great pre-fatigue or finisher for the quads'], commonErrors:['Using momentum/swinging','Partial range of motion','Slamming the weight down'], youtubeId:'YyvSfVjQeL0', exrxSlug:'WeightExercises/Quadriceps/LVLegExtension' },
  good_morning:{ name:'Good Morning',             muscle:'Hamstrings / Lower Back',     groups:['hamstrings','glutes'],     equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Good_Morning',                                       musclesFull:{primary:['Hamstrings','Erector Spinae'],secondary:['Gluteus Maximus'],stabilizers:['Core']}, cues:['Bar on upper traps like a squat','Soft knees — hinge at the hips, push them back','Keep a flat, braced spine the whole way','Go only as low as you can stay neutral'], commonErrors:['Rounding the lower back','Turning it into a squat','Using too much weight too soon'], youtubeId:'', exrxSlug:'WeightExercises/Hamstrings/BBGoodMorning' },
  glute_kickback:{ name:'Glute Kickback',         muscle:'Glutes',                      groups:['glutes'],                  equip:['bodyweight','full_gym','home_basic'],     diff:'beg', type:'isolation', imgKey:'Glute_Kickback',                                     musclesFull:{primary:['Gluteus Maximus'],secondary:['Hamstrings'],stabilizers:['Core']}, cues:['On all fours or a cable/machine','Drive the heel up and back — squeeze the glute','Keep the lower back neutral — no arching','Pause at full hip extension'], commonErrors:['Arching the lower back','Swinging the leg with momentum','No squeeze at the top'], youtubeId:'', exrxSlug:'WeightExercises/GluteMaximus/CableHipExtension' },
  hip_abduction:{ name:'Hip Abduction',           muscle:'Glutes (Abductors)',          groups:['glutes'],                  equip:['full_gym','home_basic'],                  diff:'beg', type:'isolation', imgKey:'Thigh_Abductor',                                     musclesFull:{primary:['Gluteus Medius','Gluteus Minimus'],secondary:['Gluteus Maximus'],stabilizers:['Core']}, cues:['Press the knees/thighs outward against resistance','Slight forward lean hits the glutes harder','Control the return — don\'t let it snap back','Great for hip stability and glute shape'], commonErrors:['Using momentum','Leaning back and using the hip flexors','Too much weight, tiny range'], youtubeId:'', exrxSlug:'WeightExercises/GluteMedius/LVSeatedHipAbduction' },
  hip_adduction:{ name:'Hip Adduction',           muscle:'Adductors',                   groups:['quads'],                   equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Thigh_Adductor',                                     musclesFull:{primary:['Adductors'],secondary:[],stabilizers:['Core']}, cues:['Squeeze the thighs together against resistance','Full range — feel the stretch on the outside','Control both directions','Inner-thigh strength supports squats and lunges'], commonErrors:['Bouncing out of the stretch','Partial range of motion','Rushing the reps'], youtubeId:'', exrxSlug:'WeightExercises/HipAdductor/LVSeatedHipAdduction' },
  seated_calf: { name:'Seated Calf Raise',        muscle:'Calves (Soleus)',             groups:['calves'],                  equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Seated_Calf_Raise',                                  musclesFull:{primary:['Soleus'],secondary:['Gastrocnemius'],stabilizers:[]}, cues:['Knees bent 90° targets the soleus','Deep stretch at the bottom, full rise at the top','Pause briefly at both ends','High reps (15–25) work best'], commonErrors:['Bouncing','Cutting the range short','Rushing the reps'], youtubeId:'JbyjNymZOt0', exrxSlug:'WeightExercises/Soleus/LVSeatedCalfRaise' },

  // ── PUSH (added v2.9) ──────────────────────────────────────────────────────
  decline_bench:{ name:'Decline Bench Press',     muscle:'Lower Chest / Triceps',       groups:['chest','triceps'],         equip:['full_gym'],                              diff:'int', type:'compound', imgKey:'Decline_Barbell_Bench_Press',                        musclesFull:{primary:['Pectoralis Major (Sternal Head)'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Rotator Cuff']}, cues:['Secure your legs on the decline bench','Lower the bar to the lower chest','Same scapular retraction as flat bench','Emphasizes the lower pec fibres'], commonErrors:['Bouncing off the chest','Flaring the elbows wide','Short range of motion'], youtubeId:'LfyQBUKR8SE', exrxSlug:'WeightExercises/PectoralMajorSternal/BBDeclineBenchPress' },
  machine_press:{ name:'Machine Chest Press',     muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['full_gym'],                              diff:'beg', type:'compound', imgKey:'Machine_Bench_Press',                                musclesFull:{primary:['Pectoralis Major'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Rotator Cuff']}, cues:['Set the seat so handles line up with mid-chest','Press smoothly, stop just short of lockout','Keep shoulder blades down and back','Great for safe, controlled chest volume'], commonErrors:['Seat too high or too low','Flaring the elbows','Letting the shoulders roll forward'], youtubeId:'xUm0BiZCWlQ', exrxSlug:'WeightExercises/PectoralMajorSternal/LVChestPress' },
  arnold_press:{ name:'Arnold Press',             muscle:'Shoulders',                   groups:['shoulders','triceps'],     equip:['full_gym','dumbbells','home_basic'],      diff:'int', type:'compound', imgKey:'Arnold_Dumbbell_Press',                              musclesFull:{primary:['Anterior Deltoid','Medial Deltoid'],secondary:['Triceps Brachii','Upper Trapezius'],stabilizers:['Rotator Cuff','Core']}, cues:['Start with palms facing you at chest height','Rotate palms outward as you press overhead','Reverse the rotation on the way down','Hits all three delt heads through the rotation'], commonErrors:['Rushing the rotation','Arching the lower back','Pressing behind the head'], youtubeId:'6Z15_WdXmVw', exrxSlug:'WeightExercises/DeltoidAnterior/DBArnoldPress' },
  upright_row: { name:'Upright Row',              muscle:'Shoulders / Traps',           groups:['shoulders','traps'],       equip:['full_gym','dumbbells','home_basic'],      diff:'int', type:'compound', imgKey:'Upright_Barbell_Row',                                musclesFull:{primary:['Medial Deltoid','Upper Trapezius'],secondary:['Biceps Brachii'],stabilizers:['Core']}, cues:['Grip slightly wider than shoulder-width to spare the wrists','Lead with the elbows, pull to lower-chest height','Keep the bar close to the body','Stop if you feel shoulder pinching'], commonErrors:['Pulling too high (impingement)','Grip too narrow','Swinging the torso'], youtubeId:'amCU-ziHITM', exrxSlug:'WeightExercises/DeltoidLateral/BBUprightRow' },

  // ── PULL (added v2.9) ──────────────────────────────────────────────────────
  pullover:    { name:'Dumbbell Pullover',        muscle:'Lats / Chest',                groups:['back','chest'],            equip:['full_gym','dumbbells','home_basic'],      diff:'int', type:'isolation', imgKey:'Bent-Arm_Dumbbell_Pullover',                         musclesFull:{primary:['Latissimus Dorsi','Pectoralis Major'],secondary:['Triceps (Long Head)','Serratus Anterior'],stabilizers:['Core']}, cues:['Lie across or along a bench, hips slightly lower','Hold one dumbbell over the chest, slight elbow bend','Lower behind the head for a deep lat/chest stretch','Pull back over the chest — feel the lats'], commonErrors:['Bending the elbows too much','Flaring the ribcage/arching','Going too heavy and losing control'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/DBStraightArmPullover' },
  rear_delt_fly:{ name:'Rear Delt Fly',           muscle:'Rear Delts',                  groups:['shoulders','back'],        equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Reverse_Flyes',                                      musclesFull:{primary:['Posterior Deltoid'],secondary:['Rhomboids','Middle Trapezius'],stabilizers:[]}, cues:['Hinge forward, slight bend in the elbows','Raise the dumbbells out to the sides — lead with the elbows','Squeeze the shoulder blades at the top','Light weight, strict form — the rear delt is small'], commonErrors:['Using momentum/heaving','Turning it into a row','Shrugging the traps up'], youtubeId:'EA7u4Q_8HQ0', exrxSlug:'WeightExercises/DeltoidPosterior/DBSeatedRearLateralRaise' },
  pendlay_row: { name:'Pendlay Row',              muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['full_gym'],                              diff:'adv', type:'compound', imgKey:'Bent_Over_Barbell_Row',                              musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid','Erector Spinae'],stabilizers:['Core','Hamstrings']}, cues:['Torso stays parallel to the floor the whole set','Bar starts on the floor each rep — explosive pull to the sternum','Reset between reps — no bouncing','Builds a powerful, thick upper back'], commonErrors:['Torso rising during the pull','Using the hips to heave','Not resetting on the floor'], youtubeId:'ZlRrIsoDpKg', exrxSlug:'WeightExercises/LatissimusDorsi/BBPendlayRow' },
  preacher_curl:{ name:'Preacher Curl',           muscle:'Biceps',                      groups:['biceps'],                  equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Preacher_Curl',                                      musclesFull:{primary:['Biceps Brachii (Short Head)'],secondary:['Brachialis'],stabilizers:[]}, cues:['Upper arms flat on the pad','Curl through a full range — don\'t rest at the bottom','Control the negative — the stretch is where it grows','EZ bar spares the wrists'], commonErrors:['Bouncing out of the bottom stretch','Lifting the elbows off the pad','Half reps'], youtubeId:'fIWP-FRFNU0', exrxSlug:'WeightExercises/BicepsBrachii/BBPreacherCurl' },
  cable_curl:  { name:'Cable Curl',               muscle:'Biceps',                      groups:['biceps'],                  equip:['full_gym'],                              diff:'beg', type:'isolation', imgKey:'Standing_Biceps_Cable_Curl',                         musclesFull:{primary:['Biceps Brachii'],secondary:['Brachialis','Brachioradialis'],stabilizers:['Core']}, cues:['Constant cable tension — great for a strong contraction','Elbows pinned to your sides','Squeeze hard at the top, resist the return','Try a rope, bar, or single handle for variety'], commonErrors:['Elbows drifting forward','Leaning back to cheat','Rushing the eccentric'], youtubeId:'NFzTWp2qpiE', exrxSlug:'WeightExercises/BicepsBrachii/CableCurl' },
  concentration_curl:{ name:'Concentration Curl', muscle:'Biceps (Peak)',               groups:['biceps'],                  equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Concentration_Curls',                                musclesFull:{primary:['Biceps Brachii'],secondary:['Brachialis'],stabilizers:[]}, cues:['Seated, elbow braced against the inner thigh','Curl with zero body english — pure isolation','Supinate and squeeze the peak at the top','Slow, controlled negatives'], commonErrors:['Swinging the dumbbell','Moving the elbow off the thigh','Not fully extending'], youtubeId:'0AUGkch3tzc', exrxSlug:'WeightExercises/BicepsBrachii/DBConcentrationCurl' },
  reverse_curl:{ name:'Reverse Curl',             muscle:'Forearms / Biceps',           groups:['forearms','biceps'],       equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Reverse_Barbell_Curl',                               musclesFull:{primary:['Brachioradialis','Brachialis'],secondary:['Biceps Brachii','Wrist Extensors'],stabilizers:[]}, cues:['Overhand (pronated) grip throughout','Keep the wrists straight and firm','Curl under control — lighter than a normal curl','Builds forearm and elbow-flexor thickness'], commonErrors:['Letting the wrists bend','Using too much weight','Swinging the torso'], youtubeId:'nRgxYX2Ve9w', exrxSlug:'WeightExercises/Brachioradialis/BBReverseCurl' },

  // ── FOREARMS (added v2.9) ──────────────────────────────────────────────────
  wrist_curl:  { name:'Wrist Curl',               muscle:'Forearms (Flexors)',          groups:['forearms'],                equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench',           musclesFull:{primary:['Wrist Flexors'],secondary:[],stabilizers:[]}, cues:['Forearms on the bench, palms up, wrists off the edge','Let the weight roll to the fingertips, then curl up','Full range, pause at the top','High reps build grip and forearm size'], commonErrors:['Moving the whole forearm','Tiny range of motion','Going too heavy'], youtubeId:'', exrxSlug:'WeightExercises/WristFlexors/BBWristCurl' },
  rev_wrist_curl:{ name:'Reverse Wrist Curl',     muscle:'Forearms (Extensors)',        groups:['forearms'],                equip:['full_gym','dumbbells','home_basic'],      diff:'beg', type:'isolation', imgKey:'Palms-Down_Dumbbell_Wrist_Curl_Over_A_Bench',                 musclesFull:{primary:['Wrist Extensors'],secondary:[],stabilizers:[]}, cues:['Forearms on the bench, palms down, wrists off the edge','Raise the backs of the hands as high as possible','Use light weight — extensors are small','Balances the flexor work for healthy elbows'], commonErrors:['Too much weight','Lifting the forearms','Cutting the range short'], youtubeId:'', exrxSlug:'WeightExercises/WristExtensors/BBReverseWristCurl' },

  // ── CORE (added v2.9) ──────────────────────────────────────────────────────
  cable_crunch:{ name:'Cable Crunch',             muscle:'Core',                        groups:['core'],                    equip:['full_gym'],                              diff:'int', type:'isolation', imgKey:'Cable_Crunch',                                       musclesFull:{primary:['Rectus Abdominis'],secondary:['Obliques'],stabilizers:[]}, cues:['Kneel below a high pulley, rope by your head','Crunch down by flexing the spine — hips stay fixed','Pull with the abs, not the arms','Squeeze hard at the bottom'], commonErrors:['Hinging at the hips instead of crunching','Pulling with the arms','Using momentum'], youtubeId:'', exrxSlug:'WeightExercises/RectusAbdominis/CableKneelingCrunch' },
  side_plank:  { name:'Side Plank',               muscle:'Obliques / Core',             groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'beg', type:'isolation', imgKey:'Side_Bridge',                                musclesFull:{primary:['Obliques','Quadratus Lumborum'],secondary:['Transverse Abdominis','Gluteus Medius'],stabilizers:['Shoulders']}, cues:['Elbow under the shoulder, body in one straight line','Lift the hips and hold — squeeze the side abs','Don\'t let the hips sag toward the floor','Hold both sides equally'], commonErrors:['Hips dropping','Rolling forward or back','Holding your breath'], youtubeId:'K2VljzCC16g', exrxSlug:'WeightExercises/Obliques/SideBridge' },
  v_up:        { name:'V-Up',                     muscle:'Core',                        groups:['core'],                    equip:['bodyweight','full_gym','dumbbells','home_basic'], diff:'int', type:'isolation', imgKey:'Jackknife_Sit-Up',                                          musclesFull:{primary:['Rectus Abdominis'],secondary:['Hip Flexors','Obliques'],stabilizers:[]}, cues:['Lie flat, arms overhead, legs straight','Simultaneously lift the arms and legs to meet over the hips','Keep the legs straight and reach for the toes','Lower under control — don\'t crash down'], commonErrors:['Bending the knees','Using momentum to bounce up','Straining the neck'], youtubeId:'iP2fjvG0g3w', exrxSlug:'WeightExercises/RectusAbdominis/JackKnifeSitUp' },
  wood_chop:   { name:'Cable Wood Chop',          muscle:'Obliques / Core',             groups:['core'],                    equip:['full_gym','home_basic'],                  diff:'int', type:'isolation', imgKey:'Standing_Cable_Wood_Chop',                                         requires:['cable'], musclesFull:{primary:['Obliques','Transverse Abdominis'],secondary:['Rectus Abdominis','Shoulders'],stabilizers:['Hip Stabilizers']}, cues:['Set the cable high, pull diagonally across the body to the opposite hip','Rotate through the torso — pivot the back foot','Keep the arms fairly straight — power comes from the core','Control the return, work both directions'], commonErrors:['Bending the elbows and using the arms','No hip/foot pivot','Rushing the reps'], youtubeId:'', exrxSlug:'WeightExercises/Obliques/CableChop' },

  // ── KETTLEBELL (added v3.0) ────────────────────────────────────────────────
  kb_swing:    { name:'Kettlebell Swing',         muscle:'Hamstrings / Glutes',         groups:['hamstrings','glutes'],     equip:['full_gym','home_basic'],                  diff:'int', type:'compound', imgKey:'', requires:['kettlebell'], musclesFull:{primary:['Gluteus Maximus','Hamstrings'],secondary:['Erector Spinae','Core'],stabilizers:['Shoulders','Forearms']}, cues:['Hinge at the hips — this is a hinge, not a squat','Snap the hips to float the bell to chest height','Arms stay relaxed — power comes from the hips','Keep a flat, braced spine throughout'], commonErrors:['Squatting instead of hinging','Lifting with the arms/shoulders','Rounding the lower back'], youtubeId:'YSxHifyI6s8', exrxSlug:'WeightExercises/GluteMaximus/KBTwoArmSwing' },
  kb_goblet:   { name:'Kettlebell Goblet Squat',  muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['full_gym','home_basic'],                  diff:'beg', type:'compound', imgKey:'Goblet_Squat', requires:['kettlebell'], musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Core','Adductors'],stabilizers:['Shoulders']}, cues:['Hold the bell by the horns at chest height','Sit down between the hips, chest tall','Elbows track inside the knees at the bottom','Drive through the whole foot to stand'], commonErrors:['Rounding forward','Heels lifting','Partial depth'], youtubeId:'', exrxSlug:'WeightExercises/Quadriceps/KBGobletSquat' },
  kb_clean_press:{ name:'Kettlebell Clean & Press', muscle:'Shoulders / Full Body',     groups:['shoulders','triceps','quads'], equip:['full_gym','home_basic'],              diff:'adv', type:'compound', imgKey:'One-Arm_Kettlebell_Clean_and_Jerk', requires:['kettlebell'], musclesFull:{primary:['Deltoids','Triceps Brachii'],secondary:['Quadriceps','Gluteus Maximus','Core'],stabilizers:['Forearms','Upper Back']}, cues:['Clean the bell to the rack position in one smooth pull','Keep the wrist neutral — don\'t let the bell bang the forearm','Press overhead, brace the core hard','Lower under control back to the rack, then the floor'], commonErrors:['Banging the wrist on the clean','Arching the lower back on the press','Using a jerky, uncoordinated pull'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidAnterior/KBCleanAndPress' },
  kb_snatch:   { name:'Kettlebell Snatch',        muscle:'Shoulders / Posterior Chain', groups:['shoulders','hamstrings','glutes'], equip:['full_gym','home_basic'],           diff:'adv', type:'compound', imgKey:'One-Arm_Kettlebell_Snatch', requires:['kettlebell'], musclesFull:{primary:['Deltoids','Gluteus Maximus','Hamstrings'],secondary:['Trapezius','Core'],stabilizers:['Forearms','Rotator Cuff']}, cues:['Explosive hip hinge drives the bell overhead in one motion','Punch the hand through at the top to avoid banging the wrist','Lock out overhead with a stable shoulder','Guide the bell back down into the next hinge'], commonErrors:['Muscling it up with the arm','Banging the wrist at lockout','Losing the hinge pattern'], youtubeId:'xQqCyl-2ixQ', exrxSlug:'WeightExercises/DeltoidAnterior/KBSnatch' },
  kb_row:      { name:'Kettlebell Row',           muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['full_gym','home_basic'],                  diff:'beg', type:'compound', imgKey:'One-Arm_Kettlebell_Row', requires:['kettlebell'], musclesFull:{primary:['Latissimus Dorsi','Rhomboids'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core','Erector Spinae']}, cues:['Hinge forward with a flat back, bell hanging','Pull the bell to the hip — lead with the elbow','Squeeze the shoulder blade at the top','Control the descent for a full lat stretch'], commonErrors:['Rounding the back','Rowing to the chest instead of the hip','Twisting the torso'], youtubeId:'', exrxSlug:'WeightExercises/LatissimusDorsi/KBOneArmRow' },

  // ── RESISTANCE BANDS (added v3.0) ──────────────────────────────────────────
  band_pull_apart:{ name:'Band Pull-Apart',       muscle:'Rear Delts / Upper Back',     groups:['shoulders','back'],        equip:['home_basic'],                             diff:'beg', type:'isolation', imgKey:'Band_Pull_Apart', requires:['resistance_bands'], musclesFull:{primary:['Posterior Deltoid','Rhomboids'],secondary:['Middle Trapezius'],stabilizers:[]}, cues:['Hold the band at shoulder width, arms straight out','Pull the band apart to your chest, squeezing the shoulder blades','Keep the shoulders down — don\'t shrug','Slow, controlled return'], commonErrors:['Shrugging the traps','Bending the elbows','Snapping back on the return'], youtubeId:'LoBBo1dtY6I', exrxSlug:'WeightExercises/DeltoidPosterior/BandPullApart' },
  band_press: { name:'Band Chest Press',          muscle:'Chest / Triceps',             groups:['chest','triceps'],         equip:['home_basic'],                             diff:'beg', type:'compound', imgKey:null, requires:['resistance_bands'], musclesFull:{primary:['Pectoralis Major'],secondary:['Triceps Brachii','Anterior Deltoid'],stabilizers:['Core']}, cues:['Anchor the band behind you at chest height','Press forward and slightly together','Control the return against the band tension','Step further forward for more resistance'], commonErrors:['Letting the band snap you back','Flaring the elbows','Insufficient anchor'], youtubeId:'6-86jEAXA08', exrxSlug:'WeightExercises/PectoralMajorSternal/BandPress' },
  band_row:    { name:'Band Row',                 muscle:'Back / Biceps',               groups:['back','biceps'],           equip:['home_basic'],                             diff:'beg', type:'compound', imgKey:null, requires:['resistance_bands'], musclesFull:{primary:['Latissimus Dorsi','Rhomboids','Middle Trapezius'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core']}, cues:['Anchor the band in front at chest height (or loop around the feet, seated)','Pull the handles to your ribs, squeezing the shoulder blades','Keep the torso tall and still','Control the return'], commonErrors:['Leaning back to yank the band','Shrugging the shoulders','Not squeezing at the end'], youtubeId:'Y3H17rshgZE', exrxSlug:'WeightExercises/LatissimusDorsi/BandRow' },
  band_pulldown:{ name:'Band Lat Pulldown',       muscle:'Lats',                        groups:['back','biceps'],           equip:['home_basic'],                             diff:'beg', type:'compound', imgKey:null, requires:['resistance_bands','pull_up_bar'], musclesFull:{primary:['Latissimus Dorsi'],secondary:['Biceps Brachii','Rear Deltoid'],stabilizers:['Core']}, cues:['Anchor the band overhead (door or bar)','Pull the band down toward the upper chest','Drive the elbows down and back — squeeze the lats','Control the return, keep tension'], commonErrors:['Using only the arms','Leaning back excessively','Losing band tension at the top'], youtubeId:'84D8bVJWB3s', exrxSlug:'WeightExercises/LatissimusDorsi/BandPulldown' },
  band_squat:  { name:'Banded Squat',             muscle:'Quads / Glutes',              groups:['quads','glutes'],          equip:['home_basic'],                             diff:'beg', type:'compound', imgKey:null, requires:['resistance_bands'], musclesFull:{primary:['Quadriceps','Gluteus Maximus'],secondary:['Hamstrings','Core'],stabilizers:['Adductors']}, cues:['Stand on the band, hold the handles at the shoulders','Squat down keeping the chest tall','Drive up against the increasing band tension','Push the knees out throughout'], commonErrors:['Knees caving in','Heels lifting','Cutting the depth short'], youtubeId:'duP-UZsfOaQ', exrxSlug:'WeightExercises/Quadriceps/BandSquat' },
  band_lat_raise:{ name:'Band Lateral Raise',     muscle:'Side Delts',                  groups:['shoulders'],               equip:['home_basic'],                             diff:'beg', type:'isolation', imgKey:null, requires:['resistance_bands'], musclesFull:{primary:['Deltoid (Medial)'],secondary:['Upper Trapezius'],stabilizers:[]}, cues:['Stand on the band, handle in each hand','Raise the arms out to shoulder height, leading with the elbows','Slight forward lean, slight elbow bend','Control the descent against the band'], commonErrors:['Shrugging the traps','Raising above shoulder height','Using momentum'], youtubeId:'', exrxSlug:'WeightExercises/DeltoidLateral/BandLateralRaise' },
};

export const CARDIO_STRUCTURES = {
  zone2:      { name:'Zone 2 Easy Run',     desc:'Easy conversational pace. Heart rate 120–145 bpm.',                          begDuration:'20–25 min', intDuration:'30–35 min', advDuration:'40–45 min', zone:'Zone 2', hrRange:'120–145 bpm' },
  tempo:      { name:'Tempo Run',           desc:'Comfortably hard effort. 5 min easy → tempo → 5 min easy.',                  begDuration:'20 min',    intDuration:'25 min',    advDuration:'30 min',    zone:'Zone 3', hrRange:'146–165 bpm' },
  intervals:  { name:'VO2 Max Intervals',   desc:'5 min easy → 4–6 × 3 min hard (2 min jog recovery) → 5 min easy.',          begDuration:'25 min',    intDuration:'30 min',    advDuration:'35 min',    zone:'Zone 4', hrRange:'165–180 bpm' },
  hiit:       { name:'HIIT',                desc:'5 min warm-up → 8–10 × 30s sprint / 90s walk → 5 min cool-down.',           begDuration:'20 min',    intDuration:'25 min',    advDuration:'30 min',    zone:'Zone 4–5', hrRange:'165–195 bpm' },
  steadystate:{ name:'Steady-State Cardio', desc:'Sustained moderate effort. Bike, row, elliptical, or run.',                  begDuration:'20 min',    intDuration:'30 min',    advDuration:'45 min',    zone:'Zone 2–3', hrRange:'120–160 bpm' },
};

export const PHASE_NAMES = ['Foundation','Hypertrophy','Strength','Peak & Power'];
export const PHASE_DESCS = [
  'Learn movements, build work capacity. Moderate weights, higher reps, perfect form.',
  'Build muscle mass with increased volume. Weights increase, supersets introduced.',
  'Build peak strength. Lower reps, heavier weights. Focus on compound lifts.',
  'Test maxes, develop power, sport-specific conditioning. Explosive movements.',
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
  // ── GLUTES — the library had zero curated dumbbell options here ──
  wg_dumbbell_hip_thrust: {
    diff: 'beg',
    cues: [
      'Upper back on the bench, just under the shoulder blades — it should pivot, not slide.',
      'Dumbbell across the hip crease; a folded towel or pad under it saves your hip bones.',
      'Drive through the heels and squeeze the glutes until hips are level with knees and ribs.',
      'Chin tucked, ribs down — look forward, not at the ceiling.',
      'Pause a full second at the top. That pause is the exercise.',
    ],
    commonErrors: [
      'Hyperextending the lower back instead of finishing with the glutes',
      'Pushing through the toes, which turns it into a quad movement',
      'Letting the bench slide up toward the neck',
    ],
  },
  wg_dumbbell_glute_bridge: {
    diff: 'beg',
    cues: [
      'Floor version — shoulders stay down, only the hips travel.',
      'Heels close enough that your fingertips can brush them.',
      'Posterior tilt first (tuck the pelvis), then lift. Order matters.',
      'Squeeze hard at the top; lower under control rather than dropping.',
    ],
    commonErrors: [
      'Arching the lower back to fake extra height',
      'Feet too far out, which shifts the work to the hamstrings',
    ],
  },
  wg_dumbbell_curtsy_lunge: {
    diff: 'int',
    cues: [
      'Step the rear foot behind and across, as if curtsying.',
      'Keep the front shin vertical and both hips square to the front.',
      'Front knee tracks over the middle toes — it will want to cave in.',
      'Push back to the start through the front heel.',
    ],
    commonErrors: [
      'Rotating the hips open, which removes the glute-medius work that is the point',
      'Letting the front knee collapse inward',
    ],
  },
  wg_dumbbell_sumo_squat: {
    diff: 'beg',
    cues: [
      'Stance wide, toes turned out 30–45°, one dumbbell held between the legs.',
      'Knees track out over the toes the whole way down.',
      'Sit straight down between the hips, chest tall.',
      'Drive the floor apart with your feet as you stand.',
    ],
    commonErrors: [
      'Letting the knees fall inward at the bottom',
      'Leaning forward and turning it into a good morning',
    ],
  },
  wg_dumbbell_sumo_deadlift: {
    diff: 'int',
    cues: [
      'Wide stance, dumbbell on the floor between your feet.',
      'Hips lower than in a conventional pull, chest up, back flat.',
      'Push the floor away rather than yanking the weight up.',
      'Finish standing tall with the glutes, not by leaning back.',
    ],
    commonErrors: [
      'Rounding the lower back off the floor',
      'Hips shooting up first, leaving the back to do the lift',
    ],
  },
  // ── QUADS ──
  wg_heel_elevated_goblet_squat: {
    diff: 'beg',
    cues: [
      'Heels on a small plate or wedge — this lets you sit deeper with an upright torso.',
      'Dumbbell held vertically against the chest, elbows tucked in.',
      'Knees travel forward over the toes; that is the point of the elevation.',
      'Depth before load. Go as deep as you can hold the chest up.',
    ],
    commonErrors: [
      'Elevating so much that the heels roll off the edge',
      'Letting the elbows flare and the chest drop',
    ],
  },
  wg_dumbbell_lateral_lunge: {
    diff: 'int',
    cues: [
      'Step wide to the side, keeping the trailing leg straight.',
      'Sit the hips back over the stepping foot, that foot flat throughout.',
      'Chest up — the torso leans forward slightly, the back does not round.',
      'Push off the stepping leg to return to centre.',
    ],
    commonErrors: [
      'Letting the heel of the stepping foot lift',
      'Turning it into a forward lunge instead of a true sideways shift',
    ],
  },
  wg_front_foot_elevated_split_squat: {
    diff: 'int',
    cues: [
      'Front foot on a low step; the extra range is what loads the glute.',
      'Long stance — the knee should stay roughly over the mid-foot.',
      'Lower until the back knee is just off the floor.',
      'Weight through the front heel to stand.',
    ],
    commonErrors: [
      'Standing too short, which makes it all quad and jams the knee',
      'Bouncing the back knee off the floor',
    ],
  },
  wg_deficit_reverse_lunge: {
    diff: 'adv',
    cues: [
      'Stand on a low platform and step back off it — the deficit adds hip range.',
      'Lower with control; the back knee travels down, not backward.',
      'Front shin stays near vertical, torso leaning slightly forward to load the glute.',
      'Step back up to the platform under control.',
    ],
    commonErrors: [
      'Starting from a deficit that is too high before you own the flat version',
      'Pushing off the back foot instead of driving through the front heel',
    ],
  },
  // ── CHEST ──
  wg_decline_dumbbell_press: {
    diff: 'int',
    cues: [
      'Lock the legs in before you take the dumbbells — sliding head-down under load is how people get hurt.',
      'Lower to the lower chest with the elbows at roughly 45°.',
      'Press up and slightly back, following the line of the torso.',
      'Keep the shoulder blades pinned to the bench.',
    ],
    commonErrors: [
      'Flaring the elbows straight out to the sides',
      'Setting too steep a decline, which makes it a shoulder-unfriendly press',
    ],
  },
  wg_dumbbell_fly: {
    diff: 'int',
    cues: [
      'Soft, fixed elbow bend — set it at the top and do not change it.',
      'Open in a wide arc until you feel a stretch across the chest, no further.',
      'Shoulder blades stay retracted and down throughout.',
      'Hug the weights back together; think about the chest, not the hands.',
    ],
    commonErrors: [
      'Bending and straightening the elbows, which makes it a clumsy press',
      'Going so deep the shoulders roll forward under the stretch',
    ],
  },
  // ── BACK ──
  wg_one_arm_dumbbell_row: {
    diff: 'beg',
    cues: [
      'Hand and knee on the bench, back flat and roughly parallel to the floor.',
      'Let the shoulder blade stretch forward at the bottom, then pull it back first.',
      'Drive the elbow toward the hip, not out to the side.',
      'Hips stay square — no twisting to lift a heavier bell.',
    ],
    commonErrors: [
      'Rotating the torso to heave the weight up',
      'Pulling with the arm only and never moving the shoulder blade',
    ],
  },
  wg_dumbbell_bent_over_row: {
    diff: 'int',
    cues: [
      'Hinge at the hips to about 45°, back flat, knees softly bent.',
      'Both dumbbells pulled to the lower ribs, elbows close to the body.',
      'Squeeze the shoulder blades together at the top.',
      'Lower all the way; let the lats stretch before the next rep.',
    ],
    commonErrors: [
      'Standing more upright each rep as you fatigue',
      'Jerking with the lower back instead of rowing',
    ],
  },
  // ── TRICEPS — only one curated dumbbell option before this ──
  wg_dumbbell_skull_crusher: {
    diff: 'int',
    cues: [
      'Upper arms stay vertical and still — only the forearms move.',
      'Lower the dumbbells beside the ears, not to the forehead.',
      'Elbows stay pointed at the ceiling and tucked in.',
      'Stop just short of lockout to keep the tension on the triceps.',
    ],
    commonErrors: [
      'Letting the elbows drift back so the shoulders take over',
      'Flaring the elbows wide under load',
    ],
  },
  wg_tricep_kickback: {
    diff: 'beg',
    cues: [
      'Hinge forward until the torso is near parallel; upper arm pinned to your side.',
      'Straighten the elbow until the arm is in line with the torso.',
      'Squeeze at the top for a beat — this one is about the contraction, not the load.',
      'Lower slowly; no swinging.',
    ],
    commonErrors: [
      'Letting the upper arm drop, which turns it into a swing',
      'Using a weight heavy enough to need body english',
    ],
  },
  wg_dumbbell_overhead_tricep_extension: {
    diff: 'beg',
    cues: [
      'One dumbbell held in both hands, elbows pointing forward beside the head.',
      'Lower behind the head until you feel the stretch along the back of the arm.',
      'Keep the ribs down — the lower back wants to arch here.',
      'Extend to just short of lockout.',
    ],
    commonErrors: [
      'Elbows flaring out to the sides',
      'Arching the lower back to get more range',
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
      'Sit tall, lean back to roughly 45°, chest up and back flat.',
      'Rotate from the ribcage — the shoulders and the weight travel together.',
      'Touch the weight down beside the hip, not out in front.',
      'Feet can stay down until you own the movement.',
    ],
    commonErrors: [
      'Swinging the arms while the torso stays still',
      'Rounding the lower back and rocking rather than rotating',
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
  ex.curated = true;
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
  'fx_Forward_Drag_with_Press', 'fx_Yoke_Walk', 'fx_Hyperextensions_Back_Extensions', 'wg_weighted_push_up', 'wg_back_extension', 'wg_glute_focused_back_extension']);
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

export function isStrengthExercise(ex) {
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
  chest:      ['bench_bb', 'bench_db', 'machine_press', 'incline_db', 'incline_bb', 'cable_fly', 'pushup', 'dips', 'band_press'],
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
export const isTimedMove = (id, ex = EXERCISES[id]) => (ex?.timed != null ? !!ex.timed : HOLD_RE.test(ex?.name || '') && !COUNTED_RE.test(ex?.name || ''));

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
