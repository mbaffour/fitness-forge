// ═══════════════════════════════════════════
//   FITNESS FORGE — Loading a bar with the plates you have
//   Which totals can be made, and the plates for one. Pure, and in the unit the
//   person uses (tools/test-plates.mjs).
// ═══════════════════════════════════════════

// Sizes offered in "Your plates", largest first, and what a full gym has.
export const PLATE_SIZES = { lbs: [55, 45, 35, 25, 15, 10, 5, 2.5, 1.25], kg: [25, 20, 15, 10, 5, 2.5, 1.25, 0.5] };
const FULL = { lbs: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };
export const BARS = { lbs: [45, 35, 15], kg: [20, 15, 10] };
const MANY = 12;   // pairs: more than a bar holds

// { size: pairs } from settings, or a full gym's when nothing was set.
export function plateSet(own, unit) {
  const set = {};
  for (const p of PLATE_SIZES[unit]) { const n = Math.floor(Number(own?.[p])); if (n > 0) set[p] = Math.min(MANY, n); }
  return own && typeof own === 'object' ? set : Object.fromEntries(FULL[unit].map((p) => [p, MANY]));
}
export const cleanPlates = (own, unit) => (own && typeof own === 'object' && !Array.isArray(own) ? plateSet(own, unit) : null);

// Dumbbells and kettlebells someone has, as the sizes written on them: null for
// a full rack. Halves are the finest step the app shows.
export const SIZES = { dumbbells: { lbs: [3, 5, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100], kg: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 12.5, 14, 15, 16, 17.5, 18, 20, 22, 22.5, 24, 25, 27.5, 30, 32.5, 35, 40] },
  kettlebells: { lbs: [10, 15, 18, 20, 25, 26, 30, 35, 40, 44, 45, 50, 53, 60, 62, 70, 80, 88], kg: [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40] } };
export const cleanSizes = (l) => (Array.isArray(l) ? [...new Set(l.map((v) => (typeof v === 'number' ? Math.round(v * 2) / 2 : NaN)).filter((v) => v >= 0.5 && v <= 300))].sort((a, b) => a - b).slice(0, 80) : null);
/** Adjustable ones: every size from one to another. Null when it makes no sense. */
export function sizesBetween(from, to, step) {
  const [a, b, s] = [from, to, step].map((v) => Math.round(Number(v) * 2) / 2); if (!(a >= 0.5 && b > a && b <= 300 && s >= 0.5) || (b - a) / s > 79) return null;
  const l = []; for (let v = a; v <= b + 1e-9; v += s) l.push(v); if (l.at(-1) < b) l.push(b); return cleanSizes(l);
}
const _each = (o, f) => ({ lbs: f(o?.lbs, 'lbs'), kg: f(o?.kg, 'kg') });
/** What a gym has: { plates, dumbbells, kettlebells }, each per unit, null for all there are. */
export const cleanWeights = (w) => (w && typeof w === 'object' && !Array.isArray(w) ? { plates: _each(w.plates, cleanPlates), dumbbells: _each(w.dumbbells, cleanSizes), kettlebells: _each(w.kettlebells, cleanSizes) } : null);

// Every load one side can carry up to `max`, each with the biggest plates that
// make it. Quarters of a unit keep it in whole numbers.
let _memo = { key: '', side: null };
function sides(set, max) {
  const top = Math.ceil(max * 4), key = `${JSON.stringify(set)}|${top}`;
  if (_memo.key === key) return _memo.side;
  const side = new Map([[0, []]]);          // quarter-units → plates
  for (const p of Object.keys(set).map(Number).sort((a, b) => b - a)) {
    for (const [w, used] of [...side]) for (let n = 1; n <= set[p]; n++) {
      const x = w + n * p * 4;
      if (x > top) break;
      const plates = used.concat(Array(n).fill(p));
      const old = side.get(x);
      // The biggest plates first, the way a bar is loaded.
      if (!old || (plates.find((q, i) => q !== old[i]) || 0) > (old.find((q, i) => q !== plates[i]) || 0)) side.set(x, plates);
    }
  }
  _memo = { key, side };
  return side;
}

// The closest total to `target` that can be loaded, the lighter of two equally
// close, and the plates for each side: { total, side: [45, 10] }.
export function loadFor(target, bar, set) {
  const want = Math.max(0, (Number(target) || 0) - bar) / 2, big = Math.max(0, ...Object.keys(set).map(Number));
  let best = 0;
  const all = sides(set, want + big);
  for (const x of all.keys()) { const d = Math.abs(x / 4 - want) - Math.abs(best / 4 - want); if (d < -1e-9 || (Math.abs(d) < 1e-9 && x < best)) best = x; }
  return { total: Math.round((bar + (best / 4) * 2) * 100) / 100, side: all.get(best).slice().sort((a, b) => b - a) };
}
