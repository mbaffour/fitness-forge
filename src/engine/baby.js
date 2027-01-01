// ═══════════════════════════════════════════
//   FITNESS FORGE — Pregnant, or a new baby
//   What changes while someone is expecting and in the
//   first months after: what is left out, when, and for
//   how long. The rules follow what the NHS, the CDC and
//   Pregnancy, Birth and Baby (Australia) publish, read at
//   the source (SOURCES); which exercise falls under which
//   rule is a judgement from its name, and the app says so.
//   Pure (tools/test-baby.mjs).
// ═══════════════════════════════════════════

import { EXERCISES, isStretch } from '../data/exercises.js';
import { movementPattern } from './overload.js';
import { atOf } from './stretch.js';

const isDay = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(`${s}T12:00`));
const at = (k) => Date.parse(`${k}T12:00`), DAY = 864e5;
export const keyPlus = (k, n) => { const d = new Date(`${k}T12:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const between = (a, b) => Math.round((at(b) - at(a)) / DAY);

// Weeks: after the first trimester nothing is done lying flat (CDC); the check is
// about six weeks after the birth (NHS); running, jumps, sit-ups and heavy weights
// wait three months (Pregnancy, Birth and Baby).
export const LATE = 13, CHECK = 6, QUIET = 13;
export const SOURCES = [
  ['NHS: exercise in pregnancy', 'https://www.nhs.uk/pregnancy/keeping-well/exercise/'],
  ['CDC: pregnant and postpartum activity', 'https://www.cdc.gov/physical-activity-basics/guidelines/healthy-pregnant-or-postpartum-women.html'],
  ['Pregnancy, Birth and Baby: exercising during pregnancy', 'https://www.pregnancybirthbaby.org.au/exercising-during-pregnancy'],
  ['Pregnancy, Birth and Baby: returning to exercise after pregnancy', 'https://www.pregnancybirthbaby.org.au/safe-return-to-exercise-after-pregnancy'],
  ['NHS: keeping fit and healthy with a baby', 'https://www.nhs.uk/baby/support-and-services/keeping-fit-and-healthy-with-a-baby/'],
];

/** From a save: { due|null } while expecting, { born, ok } after. `keep`: exercises that are fine after all. */
export function cleanBaby(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const since = Number(v.since) > 0 ? Number(v.since) : 1, keep = [...new Set((Array.isArray(v.keep) ? v.keep : []).filter((x) => typeof x === 'string' && Object.hasOwn(EXERCISES, x)))].slice(0, 200);
  const later = isDay(v.later) ? { later: v.later } : {};
  if (isDay(v.born)) return { born: v.born, ok: v.ok === true, since, keep, ...later };
  return v.on === true || isDay(v.due) ? { on: true, due: isDay(v.due) ? v.due : null, since, keep, ...later } : null;
}
/**
 * Where someone is today, or null:
 * { pre: true, week|null, late, over (the day has gone by) }
 * { pre: false, weeks (since the birth), ok (had their check), early (no check yet), done (three months: they can be asked) }
 * What is left out after a birth stays out until they say so, never by a date alone.
 * With no due date it goes by the more careful half.
 */
export function babyAt(b, today) {
  if (!b || !isDay(today)) return null;
  if (b.born) { const weeks = Math.max(0, Math.floor(between(b.born, today) / 7)); return { pre: false, weeks, ok: b.ok, early: !b.ok, done: b.ok && weeks >= QUIET }; }
  const left = b.due ? between(today, b.due) : null, week = left == null ? null : Math.max(0, Math.floor((280 - left) / 7));
  return { pre: true, week, late: week == null || week >= LATE, over: left != null && left < 0 };
}

export const HARD = /\bjump|plyo|\bhops?\b|\bskater|bound|depth drop|box (skip|jump)|burpee|skipping|sprint|high knees|double under|rocket|star jump|\bskip\b|tuck\b.*jump|slam|scissors jump|sprawl|explosive|plank jack|seal jack|squat thrust|speed (box )?squat|leap|drop push|fast feet|butt kick|devil|push-off|start technique|acceleration|multiple response|run release|quick step|throw/i;
// A fall, a knock, or hanging upside down.
export const FALL = /handstand|headstand|muscle[- ]?up|kipping|pistol|snatch|\bclean\b|\bjerk\b|flag|rope climb|get.?up|backflip|wall walk|(single|one)[- ]leg (squat|deadlift|hop)|bosu|stability ball.*(push|pike)|balance board|tire flip|log lift|keg|atlas|yoke|pike|planche|circus|conan|car d|sledgehammer|feet on an exercise ball|skating|balance$/i;
export const ABS = /crunch|sit[- ]?ups?\b|v-up|leg raise|knee raise|toes to bar|flutter|scissor|jackknife|hollow|russian twist|bicycle|dragon|ab wheel|rollout|l-sit|windshield|air bike|cocoon|leg pull|janda|roll[- ]?up|plate twist|otis|tuck crunch|heel (tap|touch)|elbow to knee|leg tuck|butt-up|bottoms up$|knee tuck|pull-in/i;
const FLAT = /bench press|floor press|board press|pin press|skull|lying|supine|dead ?bug|glute bridge|hip thrust|butt lift|hip lift|pullover|\bfl(y|ye|yes|ies)\b|bridge|decline|guillotine|neck press|dumbbell press\b|press.*floor|close[- ]grip.*(bench|press)|hip raise|svend|jm press|tate press|hamstring walkout|floor wiper|around the world|frog pump|(ball|towel).*(hamstring|leg) curl|hamstring slide|tricep extension -pronated|chain press|hammer grip bench/i;
const UPRIGHT = /standing|seated|incline|(?<!smith )machine|leverage chest|pec deck|cable (chest|cross)|overhead|shoulder|low[- ]to[- ]high|high[- ]to[- ]low|side[- ]lying|svend|reverse (fl|machine|cable|barbell)|rear|bent[- ]over|band (chest|press)/i;
const PRONE = /superman|prone|lying leg curl|lying.*(row|t-bar)|swimmer|cobra|back extension|hyperextension|lying face down|chest[- ]supported|incline.*row|lying rear|reverse hyper|snow angel|anti-gravity|incline bench (pull|reverse)|spider curl|bench mid row|curls lying|copenhagen/i;
// Squats and hinges with a bar.
const HEAVY = ['hinge', 'hinge_light', 'squat', 'front_squat'];
export const RUN = /\brun(ning)?\b|jog/i;

/** Why this exercise is left out now: 'jump', 'fall', 'flat', 'belly', 'abs', or null. */
export function babyWhy(id, now, ex = EXERCISES[id]) {
  if (!now || !ex) return null; const n = ex.name || '', p = movementPattern(id, ex);
  if (isStretch({ id, ...ex })) return !now.pre || !now.late || /side|open book/i.test(n) ? null : PRONE.test(n) ? 'belly' : atOf(id) === 'lie' || /lying|supine/i.test(n) ? 'flat' : null;
  if (!now.pre) return HARD.test(n) || RUN.test(n) ? 'jump' : ABS.test(n) && !/side[- ]lying|step-up/i.test(n) ? 'abs' : HEAVY.includes(p) && ex.requires?.includes('barbell') ? 'heavy' : null;
  if (HARD.test(n)) return 'jump';
  if (FALL.test(n)) return 'fall';
  if (!now.late) return null;
  if (PRONE.test(n) || /^Dumbbell Lying One-Arm Rear/.test(n)) return 'belly';
  if (ABS.test(n) && !/side[- ]lying|step-up/i.test(n)) return /hanging|standing|cable|captain/i.test(n) ? 'abs' : 'flat';
  return FLAT.test(n) && !UPRIGHT.test(n) ? 'flat' : null;
}

export const WHY = { jump: 'it is fast or has jumps', fall: 'it risks a fall or a knock', flat: 'it is done lying flat', belly: 'it is done on your belly', abs: 'it bends your belly hard', heavy: 'it is a heavy lift with a bar' };

// What to do instead, chosen by hand, the best first: sitting, standing or on
// hands and knees.
const INSTEAD = {
  chest: ['machine_press', 'incline_db', 'fx_Standing_Cable_Chest_Press', 'band_press', 'wg_pec_deck', 'fx_Incline_Push_Up', 'wg_wall_push_up'], triceps: ['tri_push', 'tri_oh', 'band_tri', 'wg_tricep_kickback', 'fx_Incline_Push_Up_Close_Grip'],
  back: ['row_cable', 'lat_pull', 'row_db', 'kb_row', 'band_row', 'wg_doorway_row'], shoulders: ['ohp_db', 'lat_raise', 'face_pull', 'rear_delt_fly', 'band_lat_raise'], biceps: ['curl_db', 'cable_curl', 'band_curl'], traps: ['face_pull', 'wg_banded_face_pull'],
  quads: ['legpress', 'squat_db', 'leg_ext', 'kb_goblet', 'band_squat', 'squat_bw', 'stepup'], hamstrings: ['legcurl', 'wg_seated_leg_curl', 'rdl_db', 'wg_kettlebell_romanian_deadlift', 'fx_Seated_Band_Hamstring_Curl', 'ff_band_good_morning', 'wg_donkey_kick'],
  glutes: ['wg_cable_pull_through', 'hip_abduction', 'wg_banded_standing_hip_abduction', 'wg_donkey_kick', 'wg_clamshell', 'wg_fire_hydrant'], calves: ['seated_calf', 'calfr_bw'], forearms: [], core: ['pallof', 'wg_banded_pallof_press', 'wg_bird_dog', 'side_plank', 'ff_seated_hip_lift'],
};
// With no equipment little is left for the back: then the hips and the trunk.
const ELSE = ['wg_bird_dog', 'wg_donkey_kick', 'wg_clamshell', 'wg_fire_hydrant'];
export const insteadOf = (id) => { const l = INSTEAD[EXERCISES[id]?.groups?.[0]]; return l ? [...new Set([...l, ...ELSE])] : []; };
