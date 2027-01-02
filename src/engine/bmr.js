// ═══════════════════════════════════════════
//   FITNESS FORGE — BMR / TDEE / Macro Engine
//   Mifflin-St Jeor formula
// ═══════════════════════════════════════════

export const ACTIVITY_MULTIPLIERS = {
  sedentary:   { label: 'Sedentary',    desc: 'Desk job, little exercise', mult: 1.2  },
  light:       { label: 'Lightly Active', desc: '1–3 days/week exercise',  mult: 1.375 },
  moderate:    { label: 'Moderately Active', desc: '3–5 days/week exercise', mult: 1.55 },
  active:      { label: 'Very Active',  desc: '6–7 days/week hard exercise', mult: 1.725 },
  very_active: { label: 'Athlete',      desc: '2× per day training',       mult: 1.9  },
};

/**
 * Calculate Basal Metabolic Rate (Mifflin-St Jeor)
 * height in cm, weight in lbs, age in years, sex: 'male'|'female'
 */
export function calcBMR(profile) {
  const { height, age, sex, weight } = profile;
  if (!height || !age || !sex || !weight) return null;

  const kg = weight * 0.453592;
  const cm = height; // already in cm

  const base = (10 * kg) + (6.25 * cm) - (5 * age);
  return Math.round(sex === 'male' ? base + 5 : base - 161);
}

/**
 * Calculate Total Daily Energy Expenditure
 */
export function calcTDEE(bmr, activityLevel) {
  const mult = ACTIVITY_MULTIPLIERS[activityLevel]?.mult || 1.55;
  return bmr ? Math.round(bmr * mult) : null;
}

/**
 * Daily calories against maintenance for one or several goals.
 * Losing fat needs a deficit whatever else is chosen, but a smaller one beside
 * a goal that has to be trained for. Otherwise the largest surplus wins.
 */
export function calorieAdjust(goals) {
  const g = [].concat(goals);
  if (g.includes('lose_fat')) return g.some((x) => ['build_muscle', 'get_stronger', 'athletic'].includes(x)) ? -250 : -400;
  const up = { build_muscle: 250, get_stronger: 100, athletic: 200 };
  return Math.max(0, ...g.map((x) => up[x] || 0));
}

/**
 * Why this person should not be given fewer calories than they burn:
 * 'baby' (pregnant, or just had one), 'young' (under 18), 'light' (already near or
 * under a healthy weight), or null.
 */
// The least a goal weight can be, in lbs: for somebody under 18 what they weigh
// (less 2%, the noise of a scale), for an adult whose height is known a BMI of
// 18.5, where the World Health Organization draws the line for underweight.
export function leastGoal(p) {
  if (whyNoDeficit(p) === 'young') return Number(p.weight) > 0 ? { lbs: Number(p.weight) * 0.98, why: 'young' } : null;
  if (p?.baby) return null;   // no goal weight at all: goalLbs() in body-stats.js
  const m = Number(p?.height) / 100; return m > 1 && m < 2.6 ? { lbs: (18.5 * m * m) / 0.453592, why: 'light' } : null;
}
export function whyNoDeficit(p) {
  if (p?.baby) return 'baby';
  if (Number(p?.age) > 0 && p.age < 18) return 'young';
  const m = Number(p?.height) / 100, kg = Number(p?.weight) * 0.453592;
  return m > 1 && kg > 20 && kg / (m * m) < 20 ? 'light' : null;
}

// On weight loss medicine: 1.2 g of protein a day for each kilo, kept between the
// 80 and 120 g the joint advisory in engine/health.js calls a goal people can keep to.
export const proteinFor = (lbs) => (lbs > 0 ? Math.max(80, Math.min(120, Math.round((lbs * 0.453592 * 1.2) / 5) * 5)) : 100);

/**
 * Calculate macro targets from TDEE and one or several goals
 * Returns { calories, protein, carbs, fat }
 */
export function calcMacros(tdee, goals, weightLbs, profile = null) {
  if (!tdee) return null;
  const g = [].concat(goals);
  let by = calorieAdjust(g);
  if (by < 0 && profile && whyNoDeficit(profile)) by = 0;
  // Never under a floor that food can cover, unless they burn less than that.
  const floor = profile ? Math.min(tdee, profile.sex === 'female' ? 1200 : 1500) : 0;
  const calories = Math.round(Math.max(floor, tdee + by));

  // Protein: 0.85g per lb bodyweight, 1g when holding on to muscle in a deficit
  const keep = g.includes('lose_fat') && (g.includes('build_muscle') || g.includes('get_stronger'));
  // On weight loss medicine: as much as somebody with little appetite can eat.
  const protein = profile?.health?.glp && !profile.baby ? proteinFor(weightLbs) : Math.round((weightLbs || 160) * (keep ? 1 : 0.85));
  // Fat: 25-30% of calories
  const fat = Math.round(calories * 0.27 / 9);
  // Carbs: remainder
  const carbs = Math.max(Math.round((calories - protein * 4 - fat * 9) / 4), 50);

  return { calories, protein, carbs, fat };
}

// ── A GOAL OF ONE'S OWN ─────────────────────────────────────────────────────
// Numbers from a dietitian, a doctor, a coach or themselves. Any of the four may be
// left out. What is given is kept as it was typed; what is allowed is asked here.
export const OWN_MAX = { calories: 8000, protein: 500, carbs: 1200, fat: 400 };
export function cleanOwn(v) {
  const o = {}; if (!v || typeof v !== 'object') return null;
  for (const [k, max] of Object.entries(OWN_MAX)) { const n = Math.round(Number(v[k])); if (v[k] !== null && v[k] !== '' && typeof v[k] !== 'boolean' && n > 0 && n <= max) o[k] = n; }
  if (!o.calories && o.protein && o.carbs && o.fat) o.calories = Math.min(OWN_MAX.calories, macroKcal(o));
  const r = v.rest && !Array.isArray(v.rest) ? cleanOwn({ ...v.rest, rest: null }) : null; if (r) o.rest = r;
  return Object.keys(o).length ? o : null;
}
/** What holds on a day without training: the numbers for it, the protein of the others when none is given for it. */
export const ownOn = (own, kind) => { if (!own?.rest) return own; const { rest, ...day } = own; return kind === 'rest' ? { ...(day.protein ? { protein: day.protein } : {}), ...rest } : Object.keys(day).length ? day : null; };
export const macroKcal = (o) => Math.round((o.protein || 0) * 4 + (o.carbs || 0) * 4 + (o.fat || 0) * 9);
/** The least calories the app holds anyone to → { kcal, why }: what they burn for whoever should not be in a deficit. */
export function leastKcal(p, burn) {
  const why = whyNoDeficit(p), low = p?.sex === 'male' ? 1500 : 1200;
  return why && burn > 0 ? { kcal: Math.floor(burn / 50) * 50, why } : { kcal: burn > 0 ? Math.min(low, burn) : low, why };
}
/** A day somewhere between two kinds: what someone is held to on average, `n` of seven days training. */
export const meanGoal = (a, b, n) => Object.fromEntries(Object.keys(OWN_MAX).map((k) => [k, Math.round(((a?.[k] || 0) * n + (b?.[k] || 0) * (7 - n)) / 7)]));
/** The app's goal with their own numbers in it. `goal` may be null: then only theirs count. */
export function withOwn(goal, own, least = 0) {
  if (!own) return goal;
  const calories = own.calories ? Math.max(own.calories, least) : goal?.calories || 0, protein = own.protein || goal?.protein || 0;
  const fat = own.fat || (calories ? Math.round((calories * 0.27) / 9) : 0), rest = Math.round((calories - protein * 4 - fat * 9) / 4);
  return { calories, protein, fat, carbs: own.carbs || (calories && protein ? Math.max(rest, 0) : 0) };
}

/**
 * Format height from cm to ft/in display
 */
export function cmToFtIn(cm) {
  const totalInches = cm / 2.54;
  const ft = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches % 12);
  return `${ft}'${inches}"`;
}

/**
 * Convert ft and inches to cm
 */
export function ftInToCm(ft, inches) {
  return Math.round((ft * 12 + inches) * 2.54);
}

/** What the chosen goals do to the plan, in words, for the quiz and Settings. */
export function goalNotes(goals, level, profile = null) {
  const has = (goal, id) => [].concat(goal).includes(id);
  const by = calorieAdjust(goals), kcal = by < 0 && profile && whyNoDeficit(profile) ? 0 : by;
  return [
    has(goals, 'get_stronger') && 'heavier, lower-rep main lifts',
    has(goals, 'build_muscle') && 'extra arm and isolation work',
    has(goals, 'lose_fat') && 'shorter rests',
    has(goals, 'athletic') && (level === 'beginner' ? 'single-leg work' : 'single-leg work, and jumps from phase 3'),
    kcal ? `about ${Math.abs(kcal)} calories a day ${kcal < 0 ? 'under' : 'over'} maintenance` : 'calories at maintenance',
  ].filter(Boolean);
}
