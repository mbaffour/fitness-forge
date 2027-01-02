// ═══════════════════════════════════════════
//   FITNESS FORGE — Health conditions
//   High blood pressure, diabetes, asthma, fragile bones:
//   what a workout does differently, and what to say before
//   one. Every rule rests on a page that was opened and
//   read (SOURCES); which exercise falls under it is a
//   judgement from its name, and the app says so.
//   Pure (tools/test-health.mjs).
// ═══════════════════════════════════════════

import { EXERCISES, isTimedMove, cardioOf } from '../data/exercises.js';
import { HARD, FALL, ABS, RUN } from './baby.js';

// What someone can say, and the second question where there is one.
export const CONDITIONS = [
  { id: 'pressure', name: 'High blood pressure' },
  { id: 'sugar', name: 'Diabetes', ask: 'Do you take insulin, or tablets that can make your sugar drop too low?', opts: ['No', 'Yes'] },
  { id: 'asthma', name: 'Asthma' },
  { id: 'bones', name: 'Osteoporosis', ask: 'Have you broken a bone in your spine, or several bones?', opts: ['No', 'Yes'] },
  { id: 'glp', name: 'Weight loss medicine' },
];
export const SOURCES = {
  pressure: [['Harvard Health: strength training and blood pressure', 'https://www.harvardhealth.org/heart-health/strength-training-and-blood-pressure'], ['Mass General Brigham: strength training and blood pressure', 'https://www.massgeneralbrigham.org/en/health-wellness/strength-training-and-blood-pressure'], ['NHS: high blood pressure', 'https://www.nhs.uk/conditions/high-blood-pressure/']],
  sugar: [['American Diabetes Association: blood glucose and exercise', 'https://diabetes.org/health-wellness/fitness/blood-glucose-and-exercise'], ['NIDDK: healthy living with diabetes', 'https://www.niddk.nih.gov/health-information/diabetes/overview/healthy-living-with-diabetes'], ['NIDDK: fasting safely with diabetes', 'https://www.niddk.nih.gov/health-information/professionals/diabetes-discoveries-practice/fasting-safely-with-diabetes']],
  asthma: [['Better Health Channel: asthma and exercise', 'https://www.betterhealth.vic.gov.au/health/conditionsandtreatments/asthma-and-exercise'], ['MedlinePlus: exercising and asthma', 'https://medlineplus.gov/ency/patientinstructions/000036.htm'], ['NHS: asthma', 'https://www.nhs.uk/conditions/asthma/']],
  bones: [['Royal Osteoporosis Society: how to exercise safely', 'https://theros.org.uk/information-and-support/exercise/how-to-exercise-safely-for-bones/'], ['Royal Osteoporosis Society: exercise for bones', 'https://theros.org.uk/information-and-support/bone-health/exercise-for-bones/'], ['NHS: osteoporosis', 'https://www.nhs.uk/conditions/osteoporosis/']],
  glp: [['Joint advisory of four American societies: food on GLP-1 medicine', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12125019/'], ['Guy’s and St Thomas’ NHS: staying active on weight loss medicine', 'https://www.guysandstthomas.nhs.uk/health-information/lifestyle-advice-people-taking-weight-loss-medicines/staying-active-when-taking'], ['British Nutrition Foundation: weight loss medications', 'https://www.nutrition.org.uk/health-conditions/weight-loss-medications/'], ['NHS: semaglutide', 'https://www.nhs.uk/medicines/semaglutide/']],
};

/** Whose fasts wait for a word from whoever prescribes. */
export const waitsFast = (h) => h?.sugar === 2 || !!h?.glp;
// Under this much a day vitamins run short (the advisory, and the British Nutrition
// Foundation). At least four days logged of the last seven; today is not over.
export const LITTLE = 1200;
export function littleFood(log, today) {
  const from = new Date(Date.parse(today) - 7 * 864e5).toISOString().slice(0, 10), l = (log || []).filter((d) => d?.date >= from && d.date < today && Number(d.calories) > 0), avg = l.reduce((a, d) => a + Number(d.calories), 0) / l.length;
  return l.length >= 4 && avg < LITTLE ? { days: l.length, kcal: Math.round(avg / 10) * 10 } : null;
}

/** From a save: { pressure: 1, sugar: 1|2, asthma: 1, bones: 1|2, glp: 1, fast: true, keep: [ids] }, or null. 2 is a yes to its question. */
export function cleanHealth(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out = {}; for (const c of CONDITIONS) { const n = Object.hasOwn(v, c.id) ? v[c.id] : 0; if (n === 1 || n === 2) out[c.id] = c.ask ? n : 1; }
  if (!Object.keys(out).length) return null;
  if (waitsFast(out) && v.fast === true) out.fast = true;
  out.keep = [...new Set((Array.isArray(v.keep) ? v.keep : []).filter((x) => typeof x === 'string' && Object.hasOwn(EXERCISES, x)))].slice(0, 200);
  return out;
}

// Rounding the back under a load or to its end: sit-ups, toe touches, rolling up and
// down. Raising the legs with the back flat on the floor is not that.
const BEND = /toe touch|forward fold|knees? to chest|hug a ball|cat[- ](cow|stretch)|child's pose|inchworm|windmill|seated (floor )?hamstring|standing hamstring and calf|roll[- ]?(down|up|over)|plow|pelvic tilt into bridge|seated good morning|rope crunch|sit up|leg pull-in|leg tuck/i;
const FLATBACK = /hollow|ab wheel|rollout|flutter|scissor|heel (tap|touch)|leg raise|knee raise/i;
/** Why this exercise is left out for someone's bones: 'bend', 'jump', 'fall', or null. */
export function bonesWhy(id, level, ex = EXERCISES[id]) {
  if (!level || !ex) return null; const n = ex.name || '';
  if (BEND.test(n) || (ABS.test(n) && !FLATBACK.test(n) && !/side[- ]lying|step-up/i.test(n))) return 'bend';
  return level < 2 ? null : HARD.test(n) || RUN.test(n) ? 'jump' : FALL.test(n) ? 'fall' : null;
}
export const WHY = { bend: 'it rounds your back hard', jump: 'it has jumps or running', fall: 'it risks a fall' };

// With high blood pressure: no very heavy sets. Eight reps at least for anything
// with a weight, four sets at most of those that were heavy, and no last set to the
// limit. The weight follows the reps by itself (overload.js).
export const LEAST = 8;
const UNLOADED = new Set(['bench', 'pull_up_bar', 'ab_wheel', 'rings_trx', 'dip_station']);
export function lighter(e) {
  const ex = EXERCISES[e?.id]; if (!ex || e.rx || cardioOf(e.id) || isTimedMove(e.id, ex) || !(ex.requires || []).some((i) => !UNLOADED.has(i))) return e;
  const s = String(e.reps ?? ''), m = s.match(/^(\D*)(\d+)(?:\s*[-–—]\s*(\d+))?(.*)$/s); if (!m) return e;
  const lo = Number(m[2]), hi = Number(m[3] || m[2]), how = e.how === 'max' || e.how === 'top';
  if (lo >= LEAST && !how) return e;
  const out = { ...e }; if (how) delete out.how;
  if (lo < LEAST) { out.reps = `${m[1]}${LEAST}–${Math.max(10, hi)}${m[4]}`; if (parseInt(String(e.sets), 10) > 4) out.sets = typeof e.sets === 'string' ? '4' : 4; }
  return out;
}

/** What to say before something is done: a line for each condition. `hard`: fast, all-out work. */
export function before(h, { hard = false, out = false } = {}) {
  if (!h) return []; const l = [];
  if (h.sugar === 2) l.push(['droplet', 'Check your blood sugar first. At 100 mg/dL (5.6 mmol/L) or lower, have 15 to 20 g of carbohydrate, and start once it is back above that.']);
  else if (h.sugar) l.push(['droplet', 'Have water with you, and wear shoes that do not rub.']);
  if (h.asthma) l.push(['wind', `Have your reliever with you, warm up for longer${hard ? ' before this' : ''}, and stop and take it if your symptoms come.${out ? ' In cold or dry air, breathe through your nose or wear a scarf.' : ''}`]);
  if (h.pressure) l.push(['heart-pulse', hard ? 'All-out work raises blood pressure the most. If yours has been 180 or higher, or you have had a heart attack, ask your doctor before doing this.' : out ? '' : 'Breathe out as you lift and in as you lower. Do not hold your breath.']);
  if (h.bones) l.push(['bone', hard && h.bones === 2 ? 'Keep to what has no jumps in it.' : out ? '' : 'Bend from your hips with your back straight, and put a weight down if you feel it in your back.']);
  if (h.glp) l.push(['droplet', `Drink before and during this.${hard ? ' On a day you feel sick, leave it for another one.' : ' If you feel sick or have eaten very little, do less today.'}`]);
  return l.filter(([, t]) => t);
}
