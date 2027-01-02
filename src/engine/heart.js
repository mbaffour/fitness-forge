// ═══════════════════════════════════════════
//   FITNESS FORGE — Heart rate
//   How fast a heart goes at most, what easy and hard come to for one person,
//   and how many beats a distance takes. Pure (tools/test-heart.mjs).
// ═══════════════════════════════════════════

// Each opened and read.
export const SOURCES = [
  ['Lach and others, 2021: working out the highest heart rate, in 3,374 people', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8362801'],
  ['Shookster and others, 2020: how far off nine formulas are', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7523886'],
  ['Harvard Health: all about your heart rate', 'https://www.harvardhealth.org/heart-health/all-about-your-heart-rate'],
  ['MedlinePlus: give your heart a workout', 'https://medlineplus.gov/ency/patientinstructions/000763.htm'],
  ['CDC: how to measure how hard it is', 'https://www.cdc.gov/physical-activity-basics/measuring/index.html'],
];
// Parts of the highest heart rate, as Harvard Health gives them.
export const BANDS = { easy: [0.64, 0.76], hard: [0.77, 0.93] };
export const LEAST = 100, MOST = 230;

const whole = (v) => { const n = typeof v === 'number' || typeof v === 'string' ? Math.round(Number(v)) : NaN; return Number.isFinite(n) ? n : 0; };
/** { max?, slow? } from a save, or null: their own highest, and medicine that holds the heart back. */
export function cleanHeart(v) {
  if (!v || typeof v !== 'object') return null;
  const max = whole(v.max), out = { ...(max >= LEAST && max <= MOST ? { max } : {}), ...(v.slow === true ? { slow: true } : {}) };
  return Object.keys(out).length ? out : null;
}
/** The highest: theirs, else 208 − 0.7 × age, which was worked out from adults. Null where no number holds. */
export function topOf(heart, age) {
  const h = cleanHeart(heart); if (h?.slow) return null;
  if (h?.max) return { bpm: h.max, guess: false };
  const a = whole(age); return a >= 18 && a <= 100 ? { bpm: Math.round(208 - 0.7 * a), guess: true } : null;
}
export const rangeOf = (kind, top) => (top && Object.hasOwn(BANDS, kind) ? BANDS[kind].map((p) => Math.round(top.bpm * p)) : null);
/** How hard an average was, in a word. */
export function wordOf(bpm, top) {
  if (!top || !(bpm >= 30 && bpm <= 250)) return ''; const p = bpm / top.bpm;
  return p < 0.64 ? 'very easy' : p < 0.77 ? 'easy' : p <= 0.93 ? 'hard' : 'very hard';
}
/** Which of the two a day of cardio in the plan is. */
export const kindOfDay = (type) => (/zone 2|easy|steady/i.test(String(type || '')) ? 'easy' : 'hard');
export const beatsPerM = (x) => (x.hr >= 30 && x.hr <= 250 && x.sec > 0 && x.distM > 0 ? (x.hr / 60) * x.sec / x.distM : 0);
