// ═══════════════════════════════════════════
//   FITNESS FORGE — Progressive Overload Engine
//   Pure functions — no side effects
// ═══════════════════════════════════════════

import { EXERCISES, cardioOf, helpedMove, bandMove, isTimedMove, forceOf, isStretch } from '../data/exercises.js';
import { harder } from './ladders.js';

// ── WEIGHTS THAT EXIST ──────────────────────────────────────────────────────
// Everything is stored in pounds, but a person picks up what is on the rack in
// their unit. A suggestion is always a rung of the right ladder: "add 2.5 lbs"
// to a 50 lb dumbbell, or a 5.5 kg one, is advice nobody can follow.
const LB_PER_KG = 2.20462;
let _kg = false;
// A stuck lift the person chose to start again lighter: { exId: ms }.
let _eased = () => null;
export function setEased(fn) { _eased = fn; }
export function setLoadUnit(unit) { _kg = unit === 'kg'; }
// The dumbbells or kettlebells someone has, as written on them, or null.
let _ownRack = () => null, _free = false;      // _free: what it would be with every size there is
export function setOwnRack(fn) { _ownRack = fn; }
// Bands: which of the five someone has (null: all), or false for one whose
// bands have a number on them, who logs them like any weight.
let _bands = () => null;
export function setBandsOwned(fn) { _bands = fn; }
export const namedBand = (id) => (_bands() === false ? 0 : bandMove(id));
export function nextBand(n, dir) { const l = _bands() || [1, 2, 3, 4, 5]; return (dir > 0 ? l.find((x) => x > n) : l.findLast((x) => x < n)) || n; }
const range = (a, b, step) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);
const RACK = {
  lbs: { dumbbell: [3, 5, 8, 10, 12, ...range(15, 200, 5)], kettlebell: range(10, 200, 5), other: range(5, 1500, 5) },
  kg:  { dumbbell: [...range(1, 10, 1), ...range(12.5, 100, 2.5)], kettlebell: [4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64], other: range(2.5, 700, 2.5) },
};
const shown = (lbs) => Math.round((_kg ? lbs / LB_PER_KG : lbs) * 20) / 20;
const stored = (v) => (_kg ? v * LB_PER_KG : v);
export const unitName = () => (_kg ? 'kg' : 'lbs');
// A gym with 12, 14 and 16 kg dumbbells is known by what was lifted there.
function rack(impl, last) {
  const own = _free ? null : _ownRack(impl); if (own?.length) return own;
  const list = RACK[_kg ? 'kg' : 'lbs'][impl] || RACK[_kg ? 'kg' : 'lbs'].other, v = last ? shown(last) : 0;
  if (!v || list.includes(v)) return list;
  // Lifted in the other unit (180 lbs is 81.65 kg): no gym has steps from there.
  if (v >= list[0] && Math.abs(v * 4 - Math.round(v * 4)) > 0.01) return list;
  if (_kg && impl === 'dumbbell' && v > 10 && v % 2 === 0) return [...range(1, 10, 1), ...range(12, 100, 2)];
  const step = _kg ? (v % 1.25 ? 1 : 1.25) : 2.5;                      // small plates, or a machine with its own steps
  return range(0, 60, 1).map((i) => Math.round((v + (i - 30) * step) * 100) / 100).filter((x) => x > 0);
}
const nearestOn = (lbs, impl, last) => { const v = shown(lbs); return stored(rack(impl, last).reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) - 1e-9 ? b : a))); };
const stepUp = (lbs, impl) => { const v = shown(lbs), n = rack(impl, lbs).find((x) => x > v + 1e-9); return stored(n == null ? v + (_kg ? 4 : 10) : n); };
const stepDown = (lbs, impl, to) => { const v = shown(lbs), t = shown(to), below = rack(impl, lbs).filter((x) => x < v - 1e-9); return below.length ? stored(below.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a))) : lbs; };
// The next weight there is, up or down, from one as it is shown to the person.
export function nextOnRack(v, impl, dir) {
  const list = rack(impl, v > 0 ? stored(v) : 0), x = Number(v) || 0;
  return (dir > 0 ? list.find((w) => w > x + 1e-9) : list.findLast((w) => w < x - 1e-9)) ?? (dir > 0 ? x : 0);
}
// ── SETS THAT ARE NOT ALL THE SAME ──────────────────────────────────────────
// `how` on an exercise of a plan. The weight worked out for a lift is always its
// heaviest set; the others are a tenth lighter a step. The tenth, and that it
// stops at four steps, are judgements.
export const SET_HOW = { up: 'Heavier each set', top: 'Heaviest set first', max: 'Last set, as many as you can' };
// What an exercise can have: a hold none of it, a bodyweight move only the last.
export const howsFor = (id) => (!EXERCISES[id] || isTimedMove(id, EXERCISES[id]) ? [] : isUnloaded(id) || namedBand(id) ? ['max'] : Object.keys(SET_HOW));
export const howOf = (id, how) => (howsFor(id).includes(how) ? how : '');
const part = (how, i, n) => (how === 'up' ? 1 - 0.1 * Math.min(4, Math.max(0, n - 1 - i)) : how === 'top' && i > 0 ? 0.9 : 1);
const nearest = (lbs, impl, like) => { const v = shown(lbs), l = rack(impl, like); return l.length ? stored(l.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))) : lbs; };
// The weight of set i (from 0) of n. `heavy` is the one worked out for the lift,
// `last` the set just done: another weight than was asked moves what follows.
export function setLoad(how, { heavy, i, n, impl, last = null }) {
  const bar = impl === 'barbell' ? stored(_kg ? 20 : 45) : 0;
  const at = (top, k) => { const f = part(how, k, n); return f === 1 ? top : Math.min(top, Math.max(stepDown(top, impl, top * f), bar)); };
  if (!(last > 0) || !i) return heavy > 0 ? at(heavy, i) : null;
  if (how === 'top') return i === 1 ? at(last, 1) : last;
  if (how !== 'up') return last;
  if (heavy > 0 && Math.abs(at(heavy, i - 1) - last) < 0.02) return at(heavy, i);
  const f = part(how, i - 1, n);
  return f === 1 ? last : Math.max(last, nearest(last / f * part(how, i, n), impl, last));
}
// The sets that say how a lift is going: the heaviest where the others are
// lighter on purpose, all but the last where that one had no number to reach.
export function toJudge(e, sets) {
  if (e?.how === 'max') return sets.length > 1 && sets.length >= (e.targetSets || 0) ? sets.slice(0, -1) : sets;
  if (e?.how !== 'up' && e?.how !== 'top') return sets;
  const top = Math.max(0, ...sets.map((x) => x.weight || 0)); return sets.filter((x) => (x.weight || 0) >= top - 0.01);
}
// Working up and stopped before the heaviest: that day says nothing about it.
export const cutShort = (e, sets) => e?.how === 'up' && sets.length < (e.targetSets || 0);

const more = (from, to) => { const by = Math.round((shown(to) - shown(from)) * 100) / 100, at = Math.round(shown(to) * 100) / 100; return by < 1 ? `go to ${at} ${unitName()}` : `add ${by} ${unitName()}`; };   // a weight logged in the other unit lands on the next one there is

// Bodyweight exercises — tracked by reps only
const BW_EXERCISES = new Set([
  'pullup','chinup','dips','pushup','squat_bw','lunge_bw',
  'plank','deadbug','hollow','russian','crunch','legraise',
  'hipthrust_bw','calfr_bw','stepup','boxjump',
  'side_plank','v_up',
]);

// A movement carries no external load when the curated list says so, or when
// the exercise data itself asks for no equipment. Before this was data-driven,
// only the 18 ids above counted, so Bird Dog, Wall Sit, Bicycle Crunch and the
// rest of the bodyweight library were quoted a phantom barbell load.
const NO_LOAD_ITEMS = new Set(['bench', 'pull_up_bar', 'ab_wheel', 'rings_trx']);

function isUnloaded(exId, ex) {
  if (BW_EXERCISES.has(exId) || cardioOf(exId) || helpedMove(exId)) return true;
  const e = ex || EXERCISES[exId];
  if (!e) return false;
  if (isStretch({ id: exId, ...e })) return true;   // a ball to lie on is no load
  if (!Array.isArray(e.requires)) return false;
  if (e.requires.length === 0) return !/\bplate\b|weighted|medicine ball|sandbag/i.test(e.name || '');
  // A bench, pull-up bar, ab wheel or set of rings is a tool, not a load —
  // none of them has a weight to choose. Only barbell / dumbbells /
  // kettlebell / cable / machine / bands carry an adjustable resistance.
  return e.requires.every(r => NO_LOAD_ITEMS.has(r));
}

function classifyExercise(exId) {
  if (isUnloaded(exId)) return 'bodyweight';
  if (exId.endsWith('_db') || exId.includes('curl_db') || exId.includes('shrug_db') ||
      exId === 'lat_raise' || exId === 'front_raise' || exId === 'farmer' ||
      exId === 'ohp_db' || exId === 'bench_db' || exId === 'incline_db' ||
      exId === 'rdl_db' || exId === 'lunge_db' || exId === 'row_db') {
    return 'compound_db';
  }
  // Isolations
  if (['legcurl','legpress','cable_fly','db_fly','tri_push','tri_oh','skull',
       'lat_raise','front_raise','face_pull','shrug_bb','shrug_db',
       'curl_bb','curl_db','curl_hammer','curl_incline','str_pull',
       'russian','crunch','ab_wheel',
       'leg_ext','seated_calf','glute_kickback','hip_abduction','hip_adduction',
       'rear_delt_fly','upright_row','pullover','preacher_curl','cable_curl',
       'concentration_curl','reverse_curl','wrist_curl','rev_wrist_curl',
       'cable_crunch','wood_chop'].includes(exId)) {
    return 'isolation';
  }
  return 'compound_bb';
}

// Handles "10–12", "10-12", "10", "30–45s" (timed), and suffixed forms like
// "10–20 reps" or "8–12/side". Splitting on "-" after stripping a trailing "s"
// left "20 reps" as the second part, which is NaN, so every suffixed range
// silently collapsed to min === max and the rep-progression signal misfired.
function parseRepRange(repsStr) {
  const nums = String(repsStr ?? '').replace(/[–—]/g, '-').match(/\d+/g);
  if (!nums?.length) return { min: 8, max: 12 };
  const min = parseInt(nums[0], 10);
  const max = nums[1] != null ? parseInt(nums[1], 10) : min;
  return { min, max: Math.max(min, max) };
}

// ══ COLD START — first-ever load for an exercise ═══════════════════════════
// Nothing has been logged, so the load is estimated from the person: their
// bodyweight, training level, sex and age, against published strength
// standards for the movement pattern. It is deliberately conservative — this
// is the first set of a lift you have never done here, so it should be a
// weight you can own with clean technique, not a test.
//
// The previous model multiplied a per-exercise bodyweight fraction by a second
// level fraction, halving every number, and fell back to a flat 0.25 x for any
// exercise not in its 60-entry table — which is 950 of the 1057 in the library.
// That is why almost everything quoted the same generic load.

// Approximate 1RM as a multiple of bodyweight for an INTERMEDIATE MALE aged
// <= 35, expressed as total external load (both hands / the whole bar).
// These are ballpark strength-standard figures, not a medical prescription.
const PATTERN_1RM = {
  squat: 1.25, front_squat: 1.00, goblet: 0.55, leg_press: 2.30, lunge: 0.55,
  hinge: 1.50, hinge_light: 0.95, hip_thrust: 1.40,
  horiz_push: 1.00, incline_push: 0.80, vert_push: 0.62,
  horiz_pull: 0.90, vert_pull: 0.80, shrug: 1.30, carry: 1.00,
  curl: 0.35, tri_ext: 0.35, lat_raise: 0.22, rear_delt: 0.20,
  chest_fly: 0.55, pullover: 0.35,
  calf: 1.40, leg_ext: 0.55, leg_curl: 0.45, hip_iso: 0.50,
  core_loaded: 0.35, forearm: 0.18,
  other_compound: 0.50, other_iso: 0.25,
};

// Ceiling on a cold-start suggestion, as a multiple of bodyweight. A backstop
// against a nonsense profile producing a dangerous first set — never a target.
const PATTERN_CAP = {
  leg_press: 3.0, hinge: 2.0, squat: 1.75, hip_thrust: 2.0, calf: 2.0, shrug: 1.8,
  // A goblet squat is limited by holding one weight at the chest, not by the
  // legs — it never approaches a barbell squat load.
  goblet: 0.7,
};
const DEFAULT_CAP = 1.5;

// Movement pattern for the curated staples, where the name alone is ambiguous.
const PATTERN_BY_ID = {
  // squat_db is the Goblet Squat. It was mapped to the barbell back-squat
  // standard, so a 185 lb intermediate was handed a 115 lb goblet squat.
  squat_bb: 'squat', squat_front: 'front_squat', squat_db: 'goblet', kb_goblet: 'goblet', hack_squat: 'squat',
  legpress: 'leg_press', bss: 'lunge', lunge_db: 'lunge', lunge_bb: 'lunge', stepup: 'lunge',
  deadlift: 'hinge', trap_dl: 'hinge', sumo_dl: 'hinge', pendlay_row: 'horiz_pull',
  rdl_bb: 'hinge_light', rdl_db: 'hinge_light', good_morning: 'hinge_light',
  hipthrust: 'hip_thrust', glute_bridge: 'hip_thrust',
  bench_bb: 'horiz_push', bench_db: 'horiz_push', decline_bench: 'horiz_push',
  machine_press: 'horiz_push', cgbench: 'horiz_push',
  incline_bb: 'incline_push', incline_db: 'incline_push',
  ohp_bb: 'vert_push', ohp_db: 'vert_push', pushpress: 'vert_push', arnold_press: 'vert_push',
  row_bb: 'horiz_pull', row_db: 'horiz_pull', row_cable: 'horiz_pull',
  row_chest: 'horiz_pull', row_tbar: 'horiz_pull',
  lat_pull: 'vert_pull', str_pull: 'vert_pull',
  shrug_bb: 'shrug', shrug_db: 'shrug', farmer: 'carry',
  curl_bb: 'curl', curl_db: 'curl', curl_hammer: 'curl', curl_incline: 'curl',
  preacher_curl: 'curl', cable_curl: 'curl', concentration_curl: 'curl', reverse_curl: 'curl',
  tri_push: 'tri_ext', tri_oh: 'tri_ext', skull: 'tri_ext',
  lat_raise: 'lat_raise', front_raise: 'lat_raise', upright_row: 'lat_raise',
  rear_delt_fly: 'rear_delt', face_pull: 'rear_delt',
  cable_fly: 'chest_fly', db_fly: 'chest_fly', pullover: 'pullover',
  seated_calf: 'calf', calf_raise: 'calf',
  leg_ext: 'leg_ext', legcurl: 'leg_curl',
  hip_abduction: 'hip_iso', hip_adduction: 'hip_iso', glute_kickback: 'hip_iso',
  cable_crunch: 'core_loaded', wood_chop: 'core_loaded',
  wrist_curl: 'forearm', rev_wrist_curl: 'forearm',
};

// Keyword fallback for the ~950 library exercises with no hand-written entry.
const PATTERN_BY_NAME = [
  [/leg press/i,                                  'leg_press'],
  [/hack squat/i,                                 'squat'],
  [/goblet/i,                                     'goblet'],
  [/front squat/i,                                'front_squat'],
  [/squat|belt squat|sissy/i,                      'squat'],
  [/lunge|split squat|step[- ]?up|bulgarian/i,     'lunge'],
  [/romanian|rdl|good ?morning|back extension|hyperextension/i, 'hinge_light'],
  [/deadlift|clean|snatch|swing|pull[- ]?through/i,'hinge'],
  [/hip thrust|glute bridge/i,                     'hip_thrust'],
  [/incline (bench|press|push)/i,                  'incline_push'],
  [/shoulder press|overhead press|military|push press|arnold|landmine press/i, 'vert_push'],
  [/bench press|chest press|floor press|board press|dip machine/i, 'horiz_push'],
  // Rear-delt work must be tested BEFORE the chest-fly rule: "Reverse Flyes"
  // and "Cable Rear Delt Fly" both contain "fly", and matching chest_fly first
  // loaded them against the chest standard — Cable Rear Delt Fly asked for
  // 50 lbs while the curated Rear Delt Fly, matched by id, asked for 11.
  [/rear delt|reverse fly|reverse flye|reverse pec/i, 'rear_delt'],
  [/fly|flye|pec deck|crossover/i,                 'chest_fly'],
  [/pullover/i,                                     'pullover'],
  [/pulldown|pull[- ]?down|pull[- ]?up|chin[- ]?up/i, 'vert_pull'],
  [/row|face pull/i,                                'horiz_pull'],
  [/shrug/i,                                        'shrug'],
  [/carry|farmer|suitcase|waiter/i,                 'carry'],
  [/lateral raise|side raise|front raise|upright row/i, 'lat_raise'],
  // Before the arm's curl: a seated leg curl was being given a biceps weight.
  [/leg curl|hamstring curl/i,                      'leg_curl'],
  [/curl/i,                                         'curl'],
  [/tricep|pushdown|push[- ]?down|skull ?crusher|extension.*tricep|kickback/i, 'tri_ext'],
  [/calf|heel raise/i,                              'calf'],
  [/leg extension|knee extension/i,                 'leg_ext'],
  [/abduction|adduction|clamshell|glute kick/i,     'hip_iso'],
  [/\bwrist\b|\bforearm\b|gripper|grip (?:strength|trainer|machine)|pinch|hand squeeze/i, 'forearm'],
  [/crunch|sit[- ]?up|twist|woodchop|wood chop|pallof|leg raise|plank/i, 'core_loaded'],
  [/press/i,                                        'horiz_push'],
];

// Last resort: the exercise's own muscle group + compound/isolation flag.
const PATTERN_BY_GROUP = {
  chest: 'horiz_push', shoulders: 'vert_push', back: 'horiz_pull',
  quads: 'squat', hamstrings: 'hinge_light', glutes: 'hip_thrust', calves: 'calf',
  biceps: 'curl', triceps: 'tri_ext', forearms: 'forearm', core: 'core_loaded',
};

const CARDIO_RE = /elliptical|treadmill|stationary bike|rowing machine|stair ?master|jacobs ladder|arc trainer|airdyne|ski ?erg|\bcycling\b|\bjogging\b|\brunning\b|\bwalking\b/i;
const isCardio = (name) => CARDIO_RE.test(name) && !/lunge/i.test(name);      // a walking lunge is a lift

// Explosive variants are trained well below the strength version of the lift.
const PLYO_RE = /\bjump|plyo|explosive|\bhop\b|bound|depth drop|clap/i;

export function movementPattern(exId, ex) {
  if (PATTERN_BY_ID[exId]) return PATTERN_BY_ID[exId];
  const name = ex?.name || '';
  for (const [re, pat] of PATTERN_BY_NAME) if (re.test(name)) return pat;
  const g = ex?.groups?.[0];
  if (g && PATTERN_BY_GROUP[g]) {
    const pat = PATTERN_BY_GROUP[g];
    // An isolation move on a compound pattern is much lighter than the pattern.
    return ex?.type === 'isolation' ? (pat === 'horiz_push' ? 'chest_fly' : pat) : pat;
  }
  return ex?.type === 'isolation' ? 'other_iso' : 'other_compound';
}

// ── PUSH / PULL ──────────────────────────────────────────────────────────────
// Direction of force for a movement pattern, checked against free-exercise-db's
// own tags pattern by pattern: a squat, lunge and hip thrust are push (12/12
// calf raises, 9/10 lunges, both hip thrusts and glute bridges), a hinge, row,
// curl, shrug and leg curl are pull. Where the source ITSELF is split the
// pattern stays unclassified — lateral raises are tagged 4 push / 4 pull — and
// so do patterns with no single direction (carries, loaded core, grip, hip
// isolation, the catch-alls). An honest "unclassified" beats a ratio built on
// a guess.
const PATTERN_FORCE = {
  squat: 'push', front_squat: 'push', goblet: 'push', leg_press: 'push', lunge: 'push',
  horiz_push: 'push', incline_push: 'push', vert_push: 'push', tri_ext: 'push',
  chest_fly: 'push', calf: 'push', leg_ext: 'push', hip_thrust: 'push',
  hinge: 'pull', hinge_light: 'pull', horiz_pull: 'pull',
  vert_pull: 'pull', shrug: 'pull', curl: 'pull', rear_delt: 'pull',
  pullover: 'pull', leg_curl: 'pull',
};

// push | pull | null. The source's own force tag when it has one — but that
// covers almost none of what people actually log: free-exercise-db names the
// staples differently ("Barbell Full Squat", "Pushups"), so the curated bench,
// squat, deadlift, overhead press and push-up all came through untagged, as did
// 153 of 157 workout-guide entries. The movement pattern the weight model
// already resolves for every exercise fills that in. 'static' (isometrics) is
// neither, and a stretch is not training.
export function pushPullOf(exId) {
  const ex = EXERCISES[exId];
  if (!ex || isStretch({ id: exId, ...ex })) return null;
  const f = forceOf(exId);
  if (f === 'push' || f === 'pull') return f;
  if (f === 'static') return null;
  return PATTERN_FORCE[movementPattern(exId, ex)] || null;
}

// Each standard above is quoted for the implement the movement is normally
// performed on — a lat pulldown's number is a cable stack, a lateral raise's
// is a pair of dumbbells. Only a SUBSTITUTION is discounted; scaling a
// natively-cable lift by a "cable factor" was double-counting and made
// pulldowns and raises read far too light.
const NATIVE_IMPLEMENT = {
  squat: 'barbell', front_squat: 'barbell', goblet: 'dumbbell', leg_press: 'machine', lunge: 'dumbbell',
  hinge: 'barbell', hinge_light: 'barbell', hip_thrust: 'barbell',
  horiz_push: 'barbell', incline_push: 'barbell', vert_push: 'barbell',
  horiz_pull: 'barbell', vert_pull: 'cable', shrug: 'barbell', carry: 'dumbbell',
  curl: 'barbell', tri_ext: 'cable', lat_raise: 'dumbbell', rear_delt: 'dumbbell',
  chest_fly: 'dumbbell', pullover: 'dumbbell',
  calf: 'machine', leg_ext: 'machine', leg_curl: 'machine', hip_iso: 'machine',
  core_loaded: 'cable', forearm: 'barbell',
  other_compound: 'barbell', other_iso: 'dumbbell',
};
const SUBSTITUTION = { barbell: 1.15, machine: 1.05, cable: 0.85, dumbbell: 0.75, kettlebell: 0.60, other: 0.80 };

export function implementOf(exId, ex) {
  const req = ex?.requires || [];
  if (req.includes('resistance_bands')) return 'band';
  if (req.includes('barbell'))          return 'barbell';
  if (req.includes('machine'))          return 'machine';
  if (req.includes('cable'))            return 'cable';
  if (req.includes('kettlebell'))       return 'kettlebell';
  if (req.includes('dumbbells'))        return 'dumbbell';
  if (/\bplate\b/i.test(ex?.name || '')) return 'dumbbell';
  return 'other';
}

// Isolation work is done on EZ, fixed or light bars, so the 45 lb olympic bar
// is not its floor — forcing it handed a 140 lb beginner a 45 lb barbell curl.
const ISOLATION_PATTERNS = new Set(['curl', 'tri_ext', 'lat_raise', 'rear_delt', 'chest_fly',
  'pullover', 'forearm', 'core_loaded', 'leg_ext', 'leg_curl', 'hip_iso']);

// One implement held in both hands (goblet, swings, single-arm work) takes the
// whole load; a matched pair splits it, and the number the user types is the
// weight of ONE dumbbell.
const SINGLE_IMPLEMENT = /goblet|single[- ]?arm|one[- ]?arm|single[- ]?leg|suitcase|swing|halo|windmill|turkish|landmine|around the world|kettlebell (romanian|sumo)/i;

// Strength scales with bodyweight but not linearly — a 250 lb lifter is not
// 1.6x as strong as a 155 lb one at the same level. Allometric-style damping.
function bodyweightScale(bw) {
  const ref = 175;
  return Math.pow(bw / ref, 0.67) * ref;
}

const LEVEL_FACTOR = { beginner: 0.62, intermediate: 1.0, advanced: 1.35 };

// Upper-body strength relative to bodyweight differs more by sex than lower.
// When sex is unknown, take the lower of the two — starting light is the safe
// error, and one working set corrects it.
const UPPER = new Set(['horiz_push', 'incline_push', 'vert_push', 'horiz_pull', 'vert_pull',
  'curl', 'tri_ext', 'lat_raise', 'rear_delt', 'chest_fly', 'pullover', 'shrug', 'forearm']);
function sexFactor(sex, pattern) {
  const upper = UPPER.has(pattern);
  if (sex === 'male')   return 1.0;
  if (sex === 'female') return upper ? 0.60 : 0.72;
  return upper ? 0.68 : 0.78;   // unstated — conservative middle
}

// Peak roughly 20–35; taper after, and hold youth well back.
function ageFactor(age) {
  if (!age) return 1.0;
  if (age < 18) return 0.70;
  if (age <= 35) return 1.0;
  return Math.max(0.62, 1 - (age - 35) * 0.006);
}

// Inverse Epley: the load you can move for `reps` given a 1RM.
export const loadForReps = (oneRm, reps) => oneRm / (1 + Math.max(1, reps) / 30);

const barOf = () => stored(_kg ? 20 : 45);        // an empty olympic bar — you cannot load less
const lightBarOf = () => stored(_kg ? 7.5 : 15);   // lightest EZ / fixed / training bar

// 1RM estimate for this person on this pattern, as total external load.
function _oneRm(pattern, impl, profile, levelFactor) {
  let oneRm = bodyweightScale(profile.weight) * (PATTERN_1RM[pattern] ?? PATTERN_1RM.other_compound)
            * levelFactor * sexFactor(profile.sex, pattern) * ageFactor(profile.age);
  // A vertical pull already moves bodyweight; the stack only makes up the rest.
  if (pattern === 'vert_pull') oneRm *= 0.9;
  // Only discount when the implement differs from the one the standard assumes.
  // A goblet squat is one weight held at the chest, whichever kind it is.
  if (impl !== (NATIVE_IMPLEMENT[pattern] || 'barbell') && !(pattern === 'goblet' && impl === 'kettlebell')) oneRm *= SUBSTITUTION[impl] ?? 0.8;
  return oneRm;
}
const isPair = (impl, ex) => (impl === 'dumbbell' || impl === 'kettlebell') && !SINGLE_IMPLEMENT.test(ex?.name || '');

// What an intermediate lifter of this build would be expected to lift once, in
// the units the logger stores (one dumbbell of a pair). Null where a load says
// nothing about strength: bodyweight, bands, jumps, cardio machines.
export function standardOneRm(exId, profile) {
  const ex = EXERCISES[exId];
  if (!ex || !(profile?.weight > 0) || isUnloaded(exId, ex) || isCardio(ex.name || '') || PLYO_RE.test(ex.name || '')) return null;
  const impl = implementOf(exId, ex), pattern = movementPattern(exId, ex);
  if (impl === 'band' || pattern === 'carry' || pattern === 'core_loaded') return null;
  const v = _oneRm(pattern, impl, profile, 1);
  return isPair(impl, ex) ? v / 2 : v;
}

/**
 * coldStartWeight(exId, profile, reps)
 * Returns a starting load in canonical lbs, or null when the movement carries
 * no measurable external load (bodyweight, bands) or the profile has no
 * bodyweight to reason from.
 */
function coldStartWeight(exId, profile, reps = 8) {
  const bw = profile?.weight;
  if (!bw) return null;
  const ex = EXERCISES[exId];
  if (isUnloaded(exId, ex)) return null;

  if (isCardio(ex?.name || '')) return null;   // cardio machine, not a lift

  const impl = implementOf(exId, ex);
  if (impl === 'band') return null;               // bands are not measured in lbs

  const pattern = movementPattern(exId, ex);
  const level   = profile.level || 'intermediate';
  const oneRm   = _oneRm(pattern, impl, profile, LEVEL_FACTOR[level] ?? 1.0);

  // First session on this lift: leave headroom for technique.
  let load = loadForReps(oneRm, reps) * (level === 'beginner' ? 0.78 : 0.85);

  // A jump squat is not a squat — explosive work is loaded far lighter.
  if (PLYO_RE.test(ex?.name || '')) load *= 0.45;

  // Health backstop — never suggest an absurd first set.
  load = Math.min(load, bw * (PATTERN_CAP[pattern] ?? DEFAULT_CAP));

  // Per-implement, not total, for anything held in the hands.
  if (isPair(impl, ex)) {
    load /= 2;
  }
  // One hand holds a carry or a suitcase lift, and a hand holds about what it
  // would as one of a pair: the grip and the trunk are the limit, not the legs.
  if ((impl === 'dumbbell' || impl === 'kettlebell') && /suitcase|\bmarch\b/i.test(ex?.name || '') && pattern !== 'goblet') load *= 0.6;

  // A swing or a goblet squat is one bell: where a pair would be heavy, it is
  // the grip and the learning that limit it.
  if (impl === 'kettlebell' && pattern !== 'goblet' && !isPair(impl, ex)) load = Math.min(70, load * 0.6);

  if (load < 2) return null;                      // lighter than the smallest dumbbell — reps only
  load = nearestOn(load, impl);

  // Below the bar is not a weight you can load on a big barbell lift, and an
  // empty bar is the standard place to start one. Accessory barbell work is
  // exempt — EZ and fixed bars go lighter.
  if (impl === 'barbell') {
    return ISOLATION_PATTERNS.has(pattern)
      ? Math.max(lightBarOf(), load)   // EZ / fixed / training bar
      : Math.max(barOf(), load);
  }
  return load;
}

// Say what the number is based on, so a first-session load does not read as an
// arbitrary default. Also names the missing input when there isn't one.
function coldStartRationale(profile, weight, isBodyweight) {
  if (isBodyweight) return 'No weight needed. Go for clean reps.';
  if (!profile?.weight) {
    return 'Add your bodyweight in Profile and starting weights get estimated for you.';
  }
  if (weight == null) return 'No weight to set here. Go by the reps.';
  const from = [`weight (${Math.round(shown(profile.weight))} ${unitName()})`, profile.level && 'level', profile.age && 'age'].filter(Boolean);
  return `A first guess from your ${from.join(', ').replace(/, ([^,]*)$/, ' and $1')}, light on purpose. Your first set puts it right.`;
}

/**
 * suggestNextSet(exId, targetReps, sessions, profile)
 * Returns { weight, reps, rationale, isBodyweight }
 */
// Schemes that never ask for more.
const still = (s) => s === 'none' || s === 'hold' || s === 'light';
export function suggestNextSet(exId, targetRepsStr, sessions, profile, scheme = 'double', now = Date.now()) {
  const s = _next(exId, targetRepsStr, sessions, profile, scheme, now), impl = implementOf(exId, EXERCISES[exId]), own = s.isBodyweight || !(s.weight > 0) || scheme === 'none' || scheme === 'hold' ? null : _ownRack(impl);
  return own?.length ? _withOwn(s, own, exId, impl, targetRepsStr, sessions, profile) : s;
}
// With three pairs of dumbbells the next one can be half as heavy again. Reps
// fill the gap: by the usual formula, enough of them with this pair to do nearly
// the bottom of the range with the next. 25 at most, a judgement.
const GAP_REPS = 25;
function _withOwn(s, own, exId, impl, targetRepsStr, sessions, profile) {
  const u = unitName(), say = (v) => `${v} ${u}`, { min } = parseRepRange(targetRepsStr), lo = own[0], hi = own.at(-1), is = shown(s.weight);
  if (s.conv) { const v = own.reduce((a, b) => (Math.abs(b - is) < Math.abs(a - is) ? b : a)); return { ...s, weight: stored(v) }; }
  if (s.isColdStart) {
    _free = true; const want = shown(coldStartWeight(exId, profile, min) || 0); _free = false;
    return want && lo > want * 1.3 ? { ...s, own: 'heavy', rationale: `Your lightest is ${say(lo)}, which may be a lot for this one. Do what you can well, or swap it.` } : want && hi < want * 0.75 ? { ...s, own: 'light', rationale: `Your heaviest is ${say(hi)}. If it is easy, do more reps or lower it slowly.` } : s;
  }
  const last = (sessions || []).filter((x) => !x.game).map((x) => (x.exercises || []).filter((e) => e.exId === exId).flatMap((e) => (e.sets || []).filter((y) => y?.completed && !y.warmup && !y.drop && !y.timed && y.weight > 0))).find((l) => l.length); if (!last) return s;
  const w = shown(Math.max(...last.map((x) => x.weight))), best = Math.max(1, ...last.filter((x) => shown(x.weight) === w).map((x) => x.reps || 0)), max1 = w * (1 + best / 30);
  // Lifted where there was more to choose from.
  if (!own.includes(w)) { const to = own.includes(is) ? is : own.reduce((a, b) => (Math.abs(b - is) < Math.abs(a - is) ? b : a)), reps = Math.min(GAP_REPS, Math.max(1, Math.floor(30 * (max1 / to - 1)))); return { ...s, own: 'near', weight: stored(to), reps, rationale: `The closest you have to last time's ${say(w)}.` }; }
  if (is > w) {
    if (hi <= w) return { ...s, own: 'top', weight: stored(w), reps: Math.min(30, best + 1), rationale: best >= GAP_REPS ? `${say(hi)} is your heaviest. Lower it slowly, or pick a harder move.` : `${say(hi)} is your heaviest, so reps go up instead.` };
    const to = own.includes(is) ? is : own.find((v) => v > w), usual = RACK[_kg ? 'kg' : 'lbs'][impl]?.find((v) => v > w) || to, need = Math.min(GAP_REPS, Math.ceil(30 * ((to / w) * (1 + Math.max(1, min - 2) / 30) - 1)));
    if (to > usual && best < need) return { ...s, own: 'gap', weight: stored(w), reps: best + 1, rationale: `Your next is ${say(to)}. Get to ${need} reps with ${w} first.` };
    return { ...s, weight: stored(to) };
  }
  if (w === lo && is === w && s.down) return { ...s, own: 'low', reps: Math.max(1, best), rationale: `${say(lo)} is your lightest. Fewer reps, done well.` };
  return s;
}
// ── WHEN THE REPS CHANGE ──
// Tens last time and fives today (a new phase, another plan, a heavy and a light
// day of one lift) are not the same weight. The last day for about the same reps
// counts, if there is one in a month; else the weight is worked out from what
// was lifted by the usual formula, a rep or two short of the limit. Farther than
// a fifth heavier it does not go, and more than twelve reps say little about a
// heavy set. 8% between two ranges, and the month, are judgements.
const _mid = (r) => (r.min + r.max) / 2, _apart = (a, b) => { const q = (1 + a / 30) / (1 + b / 30); return Math.max(q, 1 / q); };
const _work = (e) => { const l = toJudge(e, e.sets.filter((x) => x.completed)), top = Math.max(0, ...l.map((x) => x.weight || 0)), at = l.filter((x) => (x.weight || 0) >= top * 0.98); return { top, reps: at.reduce((a, x) => a + (x.reps || 0), 0) / (at.length || 1) }; };
function _otherReps(e, want) {
  const { top, reps } = _work(e); if (!(top > 0) || !(reps > 0) || (reps >= want.min - 1 && reps <= want.max + 1)) return false;
  return /\d/.test(String(e.targetReps ?? '')) ? _apart(_mid(parseRepRange(e.targetReps)), _mid(want)) > 1.08 : _apart(reps, reps < want.min ? want.min : want.max) > 1.12;
}
function _convert(e, want, impl) {
  const { top, reps } = _work(e), one = top * (1 + Math.min(12, reps) / 30), up = reps > want.max, r = up ? want.max + 1 : want.min + 2, to = nearestOn(Math.min(top * 1.2, loadForReps(one, r)), impl, top);
  return (up ? to > top : to < top) ? { weight: to, up } : null;
}
function _next(exId, targetRepsStr, sessions, profile, scheme, now) {
  // A first guess for someone pregnant, or just after a birth, is a third less.
  const cold = () => { const w = coldStartWeight(exId, profile, targetMin); return w > 0 && (scheme === 'hold' || scheme === 'light') ? stepDown(w, implementOf(exId, EXERCISES[exId]), w * 0.67) : w; };
  const exType  = classifyExercise(exId);
  const isBodyweight = exType === 'bodyweight';
  const level   = profile?.level || 'intermediate';
  const { min: targetMin, max: targetMax } = parseRepRange(targetRepsStr);

  // Sessions with working sets of this exercise, most recent first. Warm-ups
  // and drop sets are left out: a warm-up at 70% for three reps used to count
  // as a working set that missed its target, and asked for a lighter weight.
  let relevant = sessions
    .filter(s => !s.game && s.exercises?.some(e => e.exId === exId))   // reps out of a deck of cards are no guide to a set
    .map(s => ({ ...s, exercises: s.exercises.filter(e => e.exId === exId).map(e => ({ ...e, sets: (e.sets || []).filter(x => x && !x.warmup && !x.drop && !x.timed) })) }))
    .filter(s => s.exercises.some(e => e.sets.some(x => x.completed) && !cutShort(e, e.sets.filter(x => x.completed))))
    .slice(0, 12);
  const want = { min: targetMin, max: targetMax }, other = (s) => _otherReps(s.exercises[0], want), alike = isBodyweight || scheme === 'none' ? relevant : relevant.filter((s) => !other(s));
  const swapped = relevant.length > 0 && alike[0] !== relevant[0] && !(alike.length && Date.parse(relevant[0].date) - Date.parse(alike[0].date) < 28 * 864e5);
  const conv = swapped ? _convert(relevant[0].exercises[0], want, implementOf(exId, EXERCISES[exId])) : null;
  relevant = (swapped ? relevant : alike).slice(0, 5);

  if (!relevant.length) {
    // Cold start
    const weight = isBodyweight ? null : cold();
    return {
      weight,
      reps: targetMin,
      rationale: coldStartRationale(profile, weight, isBodyweight),
      isBodyweight,
      isColdStart: true,
    };
  }

  const lastSession = relevant[0];
  const lastExData  = lastSession.exercises.find(e => e.exId === exId);
  if (!lastExData?.sets?.length) {
    const weight = isBodyweight ? null : cold();
    return { weight, reps: targetMin, rationale: coldStartRationale(profile, weight, isBodyweight), isBodyweight, isColdStart: true };
  }

  const completedSets = toJudge(lastExData, lastExData.sets.filter(s => s.completed));
  if (!completedSets.length) {
    const weight = isBodyweight ? null : cold();
    return { weight, reps: targetMin, rationale: coldStartRationale(profile, weight, isBodyweight), isBodyweight, isColdStart: true };
  }

  // Find "working sets" = sets at ≥60% of max weight for this exercise that session
  const maxWeight = Math.max(...completedSets.map(s => s.weight || 0));
  const workingSets = isBodyweight
    ? completedSets
    : completedSets.filter(s => (s.weight || 0) >= maxWeight * 0.6);

  const lastTopWeight = maxWeight;
  const avgReps = workingSets.reduce((sum, s) => sum + (s.reps || 0), 0) / workingSets.length;
  const rirValues = workingSets.filter(s => s.rir != null).map(s => s.rir);
  const avgRIR = rirValues.length ? rirValues.reduce((a, b) => a + b, 0) / rirValues.length : null;

  // Check if this is the 2nd consecutive miss
  const prevSession = relevant[1];
  let prevWasAlsoMiss = false;
  if (prevSession) {
    const prevExData = prevSession.exercises.find(e => e.exId === exId);
    if (prevExData?.sets?.length) {
      const prevCompleted = toJudge(prevExData, prevExData.sets.filter(s => s.completed));
      const prevMax = Math.max(...prevCompleted.map(s => s.weight || 0));
      const prevWorking = isBodyweight ? prevCompleted : prevCompleted.filter(s => (s.weight || 0) >= prevMax * 0.6);
      const prevAvgReps = prevWorking.reduce((sum, s) => sum + (s.reps || 0), 0) / (prevWorking.length || 1);
      const prevAvgRIR = prevWorking.filter(s => s.rir != null).length
        ? prevWorking.filter(s => s.rir != null).reduce((a, s) => a + s.rir, 0) / prevWorking.filter(s => s.rir != null).length
        : null;
      const prevSignal = classifySignal(prevAvgReps, prevAvgRIR, targetMin, targetMax);
      prevWasAlsoMiss = prevSignal === 'MISS';
    }
  }

  const signal = classifySignal(avgReps, avgRIR, targetMin, targetMax);
  const impl = implementOf(exId, EXERCISES[exId]);

  // Asked to be left alone: what was done last time, and no opinion. Pregnant, or
  // just after a birth, the same: 'hold', and 'light' starts well under it first.
  if (scheme === 'light' && !isBodyweight && lastTopWeight > 0 && now - Date.parse(lastSession.date) >= 3 * 6048e5) return { weight: stepDown(lastTopWeight, impl, lastTopWeight * 0.6), reps: targetMin, signal: 'BACK', rationale: 'Well under what you lifted before. Stay light for the first three months.' };
  if ((scheme === 'hold' || scheme === 'light') && !isBodyweight && lastTopWeight > 0) {
    const same = { reps: Math.min(targetMax, Math.max(targetMin, Math.round(avgReps))), isBodyweight: false };
    // More reps than last time, or too few done: lighter, and never the other way.
    if (conv && !conv.up) return { ...same, weight: Math.min(conv.weight, lastTopWeight), reps: targetMin, rationale: 'More reps than last time, so lighter.' };
    if (signal === 'MISS') return { ...same, weight: stepDown(lastTopWeight, impl, lastTopWeight * 0.9), reps: targetMin, rationale: 'A little lighter than last time.' };
    return { ...same, weight: lastTopWeight, rationale: 'Same as last time. Less is fine on any day.' };
  }
  if (still(scheme)) {
    const top = isBodyweight ? workingSets : workingSets.filter((x) => (x.weight || 0) === lastTopWeight), reps = Math.max(1, ...top.map((x) => x.reps || 0));
    return { weight: isBodyweight ? null : lastTopWeight, reps, rationale: 'Same as last time.', isBodyweight, quiet: true, ...(isBodyweight ? { bestReps: reps } : {}) };
  }

  const from = conv?.weight ?? lastTopWeight;

  // Chosen on a lift that had stopped moving: 10% down once, then the usual way
  // of adding brings it past where it was.
  if (_eased()?.[exId] > Date.parse(lastSession.date) && !isBodyweight && lastTopWeight > 0) return { weight: stepDown(from, impl, from * 0.9), reps: targetMin, signal: 'BACK', rationale: '10% lighter, as you chose, to build up past it.' };

  // Back after weeks away: a little under where it was left, whatever the last
  // session earned. Strength holds for about three weeks and then slips. How far
  // to go down is a judgement; doing the reps brings it back in a session or two.
  // Still training that muscle with something else is not being away.
  const WK = 6048e5, mus = EXERCISES[exId]?.muscle, near = sessions.find((s) => !s.game && s.workoutType !== 'mobility' && s.exercises?.some((e) => e.exId === exId || (mus && EXERCISES[e.exId]?.muscle === mus)));
  const away = Math.floor((now - Date.parse((near || lastSession).date)) / WK), cut = away >= 26 ? 0.7 : away >= 8 ? 0.8 : away >= 3 ? 0.9 : 1;
  if (cut < 1) {
    const say = `${away} weeks since last time, so a little ${isBodyweight ? 'less' : 'lighter'} to ease back in.`, best = Math.max(0, ...workingSets.map((x) => x.reps || 0));
    if (isBodyweight) return { weight: null, reps: Math.max(1, Math.round(best * cut)), bestReps: best, signal: 'BACK', rationale: say, isBodyweight: true };
    if (lastTopWeight > 0) return { weight: stepDown(from, impl, from * cut), reps: targetMin, signal: 'BACK', rationale: say };
  }

  if (conv) return { weight: conv.weight, reps: targetMin, conv: true, rationale: `${conv.up ? 'Fewer reps than last time, so heavier' : 'More reps than last time, so lighter'}. Worked out from your ${Math.round(shown(lastTopWeight) * 100) / 100} × ${Math.round(_work(lastExData).reps)}.` };

  // The lighter day after a break went well: back to where it was, or half way
  // there after a long one.
  const gap = prevSession ? Math.floor((Date.parse(lastSession.date) - Date.parse(prevSession.date)) / WK) : 0, before = gap >= 3 && !isBodyweight ? Math.max(0, ...prevSession.exercises.flatMap((e) => e.sets.filter((x) => x.completed).map((x) => x.weight || 0))) : 0;
  if (signal !== 'MISS' && before > lastTopWeight && lastTopWeight >= before * 0.6) return { weight: gap >= 8 ? stepDown(before, impl, (before + lastTopWeight) / 2) : before, reps: targetMin, signal: 'BACK', rationale: gap >= 8 ? 'That went well. Half way back to where you were.' : 'That went well. Back to where you were.' };

  if (isBodyweight) {
    const best = Math.max(0, ...workingSets.map(x => x.reps || 0));
    if (signal === 'HIT_UPPER') {
      // Fewer reps make sense with weight added; without any, the same again until
      // the next one on the ladder is taken.
      const up = harder(exId), canLoad = !!EXERCISES[exId]?.requires?.length;
      return { weight: null, reps: canLoad ? targetMin : best, bestReps: best, signal, isBodyweight: true,
               rationale: up ? `Ready for ${EXERCISES[up].name}.` : canLoad ? 'All of them. Time to add weight.' : 'All of them. Go slower, or add a rep.' };
    }
    if (signal === 'MISS' && prevWasAlsoMiss) {
      return { weight: null, reps: Math.max(targetMin - 2, 1), bestReps: best, signal,
               rationale: 'Short of the reps twice. A few less, done well, and up from there.', isBodyweight: true };
    }
    return { weight: null, reps: Math.min(Math.round(avgReps) + 1, targetMax + 2), bestReps: best, signal,
             rationale: 'Push for one more rep.', isBodyweight: true };
  }

  // ── Named progression schemes (weighted lifts) ──
  const topReps = Math.max(0, ...workingSets.map(s => s.reps || 0));
  if (scheme === 'linear') {
    if (signal === 'MISS' && prevWasAlsoMiss) {
      return { weight: stepDown(lastTopWeight, impl, lastTopWeight * 0.9), reps: targetMin, down: true, rationale: 'Short of the reps twice, so 10% lighter and up again from there.' };
    }
    if (signal === 'MISS') {
      return { weight: lastTopWeight, reps: targetMin, rationale: 'Short of the reps last time. The same weight once more.' };
    }
    const up = stepUp(lastTopWeight, impl);
    return { weight: up, reps: targetMin, rationale: `Every rep done, so ${more(lastTopWeight, up)}.` };
  }
  if (scheme === 'greyskull') {
    if (topReps >= targetMin * 2) {
      const up = stepUp(stepUp(lastTopWeight, impl), impl);
      return { weight: up, reps: targetMin, rationale: `${topReps} reps in the last set is a lot, so ${more(lastTopWeight, up)} this time.` };
    }
    if (signal === 'MISS') {
      return { weight: stepDown(lastTopWeight, impl, lastTopWeight * 0.9), reps: targetMin, down: true, rationale: 'Short of the reps last time, so 10% lighter and up again from there.' };
    }
    const up = stepUp(lastTopWeight, impl);
    return { weight: up, reps: targetMin, rationale: `Every rep done, so ${more(lastTopWeight, up)}. In the last set, do as many as you can.` };
  }

  // ── Default: double progression ──
  if (signal === 'HIT_UPPER') {
    const up = lastTopWeight > 0 ? stepUp(lastTopWeight, impl) : 0;
    if (!up) return { weight: coldStartWeight(exId, profile, targetMin), reps: targetMin, rationale: 'All the reps with no weight. Time to add some.' };
    return { weight: up, reps: targetMin, rationale: `All the reps last time, so ${more(lastTopWeight, up)}.` };
  }
  if (signal === 'HIT_LOWER') {
    return { weight: lastTopWeight, reps: Math.min(Math.round(avgReps) + 1, targetMax), rationale: 'Same weight. Try for one more rep.' };
  }
  if (signal === 'MISS' && prevWasAlsoMiss) {
    const deloadW = stepDown(lastTopWeight, impl, lastTopWeight * 0.9);
    return { weight: deloadW, reps: targetMax, down: true, rationale: 'Short of the reps twice, so 10% lighter and up again from there.' };
  }
  // Single miss — hold weight
  return { weight: lastTopWeight, reps: targetMin, rationale: `Same weight. Get ${targetMin} in every set first.` };
}

function classifySignal(avgReps, avgRIR, targetMin, targetMax) {
  if (avgReps >= targetMax && (avgRIR == null || avgRIR >= 1)) return 'HIT_UPPER';
  if (avgReps >= targetMin) return 'HIT_LOWER';
  return 'MISS';
}


/**
 * Epley formula for estimated 1-rep max
 */
// Weight hung on a pull-up, a dip or a push-up: only what was added is written
// down. All sets at the top of the range earn the smallest plate; otherwise the
// same again. Null until some has been added once.
export function suggestAdded(exId, targetRepsStr, sessions, scheme = 'double', easy = false) {
  const { min, max } = parseRepRange(targetRepsStr), last = (sessions || []).filter((s) => !s.game).map((s) => (s.exercises || []).filter((e) => e.exId === exId).flatMap((e) => (e.sets || []).filter((x) => x?.completed && !x.warmup && !x.drop && !x.timed))).find((l) => l.length);
  const w = Math.max(0, ...(last || []).map((x) => x.weight || 0)); if (!w) return null;
  if (easy && scheme !== 'none') return { weight: w, reps: min, rationale: 'An easier week: the same weight, and stop early.', added: true, isBodyweight: false };
  const top = last.filter((x) => x.weight === w), least = Math.min(...top.map((x) => x.reps || 0)), up = !still(scheme) && least >= max;
  return { weight: up ? w + (_kg ? 2.5 * LB_PER_KG : 5) : w, reps: up ? Math.max(1, parseRepRange(targetRepsStr).min) : still(scheme) ? least : Math.min(least + 1, max), rationale: still(scheme) ? '' : up ? 'Every set at the top. A little more on the belt.' : 'Same weight, one more rep.', added: true, isBodyweight: false };
}
// The machine that takes weight off (`help` on a set): every set at the top of
// the range earns a little less of it, none within it a little more. The steps,
// 10 lbs or 5 kg, are a judgement: about one plate of the stack.
export function suggestHelp(exId, targetRepsStr, sessions, scheme = 'double', easy = false) {
  const { min, max } = parseRepRange(targetRepsStr), base = { help: true, isBodyweight: false };
  const last = (sessions || []).filter((s) => !s.game).map((s) => (s.exercises || []).filter((e) => e.exId === exId).flatMap((e) => (e.sets || []).filter((x) => x?.completed && !x.warmup && !x.drop && !x.timed && Number.isFinite(x.help)))).find((l) => l.length);
  if (!last) return { ...base, weight: null, reps: min, rationale: '', isColdStart: true };
  const h = Math.min(...last.map((x) => x.help)), at = last.filter((x) => x.help <= h + 0.01).map((x) => x.reps || 0), least = Math.min(...at), step = _kg ? 5 * LB_PER_KG : 10;
  if (still(scheme)) return { ...base, weight: h, reps: least, rationale: '', quiet: true };
  if (easy) return { ...base, weight: h, reps: min, rationale: h ? 'An easier week: the same help, and stop early.' : 'An easier week, so stop early.' };
  if (least >= max && h > 0) { const to = h - step > 0.5 ? h - step : 0; return { ...base, weight: to, reps: min, better: true, rationale: to ? 'Every set at the top, so a little less help.' : 'Every set at the top. Try it without help.' }; }
  if (least >= max) return { ...base, weight: 0, reps: max, better: true, rationale: 'All of it without help.' };
  if (h > 0 && Math.max(...at) < min) return { ...base, weight: h + step, reps: min, rationale: 'Short of the reps, so a little more help.' };
  return { ...base, weight: h, reps: Math.min(least + 1, max), rationale: h ? 'The same help, one more rep.' : 'One more rep.' };
}
// With bands: every set at the top of the range, then the next one up. From one
// band to the next is a big step, so nothing less will do. Where the band helps
// (an assisted pull-up) the next one is the lighter.
export function suggestBand(exId, targetRepsStr, sessions, scheme = 'double', easy = false) {
  const { min, max } = parseRepRange(targetRepsStr), dir = bandMove(exId) || 1, base = { band: true, isBodyweight: false };
  const last = (sessions || []).filter((s) => !s.game).map((s) => (s.exercises || []).filter((e) => e.exId === exId).flatMap((e) => (e.sets || []).filter((x) => x?.completed && !x.warmup && !x.drop && x.band))).find((l) => l.length);
  if (!last) return { ...base, weight: null, reps: min, rationale: '', isColdStart: true };
  const b = last.reduce((a, x) => ((x.band - a) * dir > 0 ? x.band : a), last[0].band), at = last.filter((x) => x.band === b).map((x) => x.reps || 0), least = Math.min(...at), same = { ...base, weight: b };
  if (still(scheme)) return { ...same, reps: least, rationale: '', quiet: true };
  if (easy) return { ...same, reps: min, rationale: 'An easier week: the same band, and stop early.' };
  if (least >= max) {
    const to = nextBand(b, dir); if (to !== b) return { ...same, weight: to, reps: min, better: true, rationale: `Every set at the top, so the next ${dir > 0 ? 'stronger' : 'lighter'} one.` };
    return { ...same, reps: Math.min(30, least + 1), rationale: dir > 0 ? 'Your strongest, so more reps, or slower ones.' : 'Your lightest. Try a set without it.' };
  }
  if (Math.max(...at) < min - 2) { const to = nextBand(b, -dir); if (to !== b) return { ...same, weight: to, reps: min, rationale: `Short of the reps, so a ${dir > 0 ? 'lighter' : 'stronger'} one.` }; }
  return { ...same, reps: Math.min(least + 1, max), rationale: 'The same band, one more rep.' };
}
// A hold or a carry with a weight in the hands (a farmer carry): held for the
// whole time in every set it gets heavier, else five seconds longer.
export const loadedHold = (id) => isTimedMove(id) && !cardioOf(id) && !isUnloaded(id);
export function suggestCarry(exId, targetRepsStr, sessions, profile, scheme = 'double', easy = false) {
  const mins = /min/i.test(String(targetRepsStr)) ? 60 : 1, r = parseRepRange(targetRepsStr), min = r.min * mins, max = r.max * mins, base = { hold: true, isBodyweight: false }, impl = implementOf(exId, EXERCISES[exId]);
  const last = (sessions || []).filter((s) => !s.game).map((s) => (s.exercises || []).filter((e) => e.exId === exId).flatMap((e) => (e.sets || []).filter((x) => x?.completed && !x.warmup && !x.drop && x.timed && x.weight > 0 && x.seconds > 0))).find((l) => l.length);
  if (!last) { const s = suggestNextSet(exId, '12', [], profile, scheme); return { ...base, weight: s.weight, reps: min, rationale: s.rationale, isColdStart: true }; }
  const w = Math.max(...last.map((x) => x.weight)), at = last.filter((x) => x.weight >= w - 0.01).map((x) => x.seconds), least = Math.min(...at), same = { ...base, weight: w };
  if (still(scheme)) return { ...same, reps: least, rationale: '', quiet: true };
  if (easy) return { ...same, reps: min, rationale: 'An easier week: the same weight, and stop before your grip goes.' };
  if (least >= max) {
    const to = stored(nextOnRack(shown(w), impl, 1)); if (to > w + 0.01) return { ...same, weight: to, reps: min, rationale: 'Held to the end every time, so a little heavier.' };
    return { ...same, reps: least + 5, rationale: 'The heaviest there is, so longer instead.' };
  }
  if (Math.max(...at) < min * 0.6) { const to = stored(nextOnRack(shown(w), impl, -1)); if (to > 0 && to < w) return { ...same, weight: to, reps: min, rationale: 'Well short of the time, so a little lighter.' }; }
  return { ...same, reps: Math.max(1, Math.min(least + 5, max)), rationale: 'The same weight, a little longer.' };
}
// The first time a lift is done its weight is a guess, so the first sets correct
// it: a step up with four left, two with five or more, a step down when the
// reps were not there. Null when it was about right.
export function correctStart(exId, set, targetRepsStr) {
  const w = set?.weight, impl = implementOf(exId, EXERCISES[exId]), own = _ownRack(impl), most = own?.length ? stored(own.at(-1)) + 0.01 : Infinity; if (!(w > 0)) return null;
  const { min } = parseRepRange(targetRepsStr);
  if (set.rir >= 4 && set.reps >= min) { const up = Math.min(most, stepUp(w, impl)), two = set.rir >= 5 ? stepUp(up, impl) : up, to = two > most || (own?.length && two > w * 1.4) ? up : two; return to > w + 0.02 && to < w * (own?.length ? 1.6 : Infinity) ? { weight: to, say: `You had ${set.rir >= 5 ? 'five or more' : 'four'} left, so a little heavier.` } : null; }
  if (set.reps < min) { const to = stepDown(w, impl, w * 0.9); return to < w ? { weight: to, say: 'Short of the reps, so a little lighter.' } : null; }
  return null;
}
// What one good set says about others: for each number of reps, the nearest
// weight there is for it, and its part of the max.
export const MAX_REPS = [1, 2, 3, 4, 5, 6, 8, 10, 12];
export function repTable(weight, reps, impl = 'barbell') {
  const one = weight * (reps > 1 ? 1 + reps / 30 : 1); if (!(one > 0) || !(reps >= 1 && reps <= 20)) return null;
  return { one, rows: MAX_REPS.map((r) => { const w = r === 1 ? one : loadForReps(one, r); return { reps: r, weight: nearestOn(w, impl), part: Math.round((w / one) * 100) }; }) };
}
export const carriesOwnWeight = (exId) => isUnloaded(exId);

export function estimateOneRepMax(weight, reps) {
  const w = Number(weight), r = Number(reps);
  if (!Number.isFinite(w) || !Number.isFinite(r) || w <= 0 || r < 1) return 0;
  const e1rm = r === 1 ? w : Math.round(w * (1 + r / 30));
  return Number.isFinite(e1rm) ? e1rm : 0;
}

/**
 * Detect if a new weight+reps is a PR for this exercise.
 * Returns { isPR, previous, improvement }
 */
export function detectPR(exId, weight, reps, prs) {
  const e1rm = estimateOneRepMax(weight, reps);
  // A bogus lift must never become a PR: one 1e308 entry set a record nothing
  // could ever beat, freezing progression for that exercise permanently.
  // Epley also stops meaning anything much past ~20 reps, so a 1000-rep entry
  // is a typo, not a record.
  if (!e1rm || Number(reps) > 30) {
    return { isPR: false, previous: prs?.[exId] || null, improvement: null };
  }
  const prev = prs?.[exId];
  if (!prev) return { isPR: true, previous: null, improvement: null };
  if (e1rm > prev.e1rm) {
    return { isPR: true, previous: prev, improvement: e1rm - prev.e1rm };
  }
  return { isPR: false, previous: prev, improvement: null };
}

/**
 * Compute total volume for a session (sum of weight × reps across all completed sets)
 */
export function computeSessionVolume(session) {
  let total = 0;
  for (const ex of session.exercises || []) {
    for (const set of ex.sets || []) {
      // Warm-up sets are excluded from tonnage; unilateral sets logged per-side
      // count both limbs.
      if (set.completed && !set.warmup && set.weight > 0 && set.reps > 0) {
        const add = set.weight * set.reps * (set.perSide ? 2 : 1);
        if (Number.isFinite(add)) total += add;
      }
    }
  }
  // Never hand back a value JSON cannot represent — Infinity and NaN both
  // serialise to null, which would wipe the session's recorded volume.
  return Number.isFinite(total) && total >= 0 ? total : 0;
}
