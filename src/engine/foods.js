// ═══════════════════════════════════════════
//   FITNESS FORGE — Finding a food, and how much of it
//   Reads src/data/foods.js, a search as someone types it ("2 eggs", "150g
//   chicken"), and turns an amount into numbers. Pure; tools/test-foods.mjs.
// ═══════════════════════════════════════════

export const KEYS = ['calories', 'protein', 'carbs', 'fat'];
export const plain = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();
const r1 = (v) => Math.round(v * 10) / 10;

/** The rows of the data file → [{ id, name, per: {…in 100 g}, units: [[word, grams]], meals, words }] in its order. */
// As it is bought: what goes into a pot, and what people call that.
const RAW = /(\braw|\buncooked|, dry)$/, callRaw = (name) => (!RAW.test(name) ? [] : [...(/raw$/.test(name) ? ['raw', 'uncooked'] : ['raw', 'uncooked', 'dry', 'dried']), ...(/\bground\b/.test(name) ? ['mince', 'minced'] : [])]);
export function readFoods(rows, portions) {
  return rows.map((row, at) => {
    const [id, name, n, p, meals = '', also = ''] = row.split('|'), v = n.split(' ').map(Number);
    return { id, name, at, per: { calories: v[0], protein: v[1], carbs: v[2], fat: v[3] }, common: row.split('|').length > 4, meals,
      units: p ? p.split(' ').map((x) => { const [i, g] = x.split(':'); return [portions[parseInt(i, 36)], Number(g)]; }) : [], words: plain(name).split(' '), also: [...plain(also).split(' ').filter(Boolean), ...callRaw(name)], raw: RAW.test(name) };
  });
}

// ── AMOUNTS ─────────────────────────────────────────────────────────────────
const OZ = 28.3495, FLOZ = 29.5735;
/** What a food can be counted in: its own portions, then weight, and volume for a drink. [[word, grams], …] */
export function unitsOf(food, metric) {
  const own = food.units.filter(([w]) => w !== 'fl oz' && w !== 'oz'), fl = food.units.find(([w]) => w === 'fl oz');
  return [...own, ...(fl ? [metric ? ['ml', fl[1] / FLOZ] : fl] : []), ['g', 1], ...(metric ? [] : [['oz', OZ]])].filter(([w], i, l) => l.findIndex((x) => x[0] === w) === i);
}
export const isWeight = (u) => ['g', 'ml', 'oz', 'fl oz'].includes(u);
/** How far − and + move, and the least there can be. */
export const stepOf = (u) => (u === 'g' || u === 'ml' ? 10 : u === 'oz' || u === 'fl oz' ? 1 : 0.5);
/** What to start on when a unit is chosen: the weight there was, as a whole number of the new one. */
export function startIn([u, g], grams) {
  if (!isWeight(u)) return 1;
  const step = stepOf(u); return Math.max(step, Math.round((grams || 100) / g / step) * step);
}
/** The numbers of so many grams. */
export const inGrams = (per, grams) => Object.fromEntries(KEYS.map((k) => [k, k === 'calories' ? Math.round((per[k] * grams) / 100) : r1((per[k] * grams) / 100)]));
/** The same food, x times as much of it. */
export const timesFood = (f, x) => Object.fromEntries(KEYS.map((k) => { const v = (Number(f[k]) || 0) * x; return [k, k === 'calories' ? Math.round(v) : r1(v)]; }));
export const nText = (n) => { const w = Math.floor(n + 1e-6), f = n - w, s = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[Math.round(f * 100) / 100]; return s ? `${w || ''}${s}` : String(Math.round(n * 100) / 100); };
const SIZE = /^(small|medium|large|regular|miniature|mini|whole|extra large|thin|thick)( or [\w ]+)?$/;
/** "2 slices", "150 g", "1½ cups", "2 large" */
export function amountText(n, u) {
  if (isWeight(u)) return `${Math.round(n * 10) / 10} ${u}`;
  if (/^\d/.test(u)) return `${nText(n)} × ${u}`;
  const [, head, rest] = /^([^,(]*)(.*)$/.exec(u), word = head.trimEnd(), gap = head.slice(word.length);
  if (n <= 1 || SIZE.test(word) || /(^|\s)(oz|tbsp|tsp)$/.test(word)) return `${nText(n)} ${u}`;
  const many = /(s|x|ch|sh)$/.test(word) ? `${word}es` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : /(kni|lea|loa)f?fe?$/.test(word) ? word.replace(/fe?$/, 'ves') : `${word}s`;
  return `${nText(n)} ${/s$/.test(word) && !/ss$/.test(word) ? word : many}${gap}${rest}`;
}

// ── A SEARCH, READ ──────────────────────────────────────────────────────────
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, 'half a': 0.5, 'half an': 0.5, 'a half': 0.5, quarter: 0.25 };
const WEIGH = { g: 1, gr: 1, gram: 1, grams: 1, gramme: 1, grammes: 1, kg: 1000, kilo: 1000, kilos: 1000, ml: 'ml', cl: 'cl', l: 'l', litre: 'l', liter: 'l', oz: OZ, ounce: OZ, ounces: OZ, lb: 453.592, lbs: 453.592, pound: 453.592, pounds: 453.592 };
const UNIT = { cup: 'cup', cups: 'cup', slice: 'slice', slices: 'slice', piece: 'piece', pieces: 'piece', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', scoop: 'scoop', scoops: 'scoop', glass: 'glass', glasses: 'glass', can: 'can', cans: 'can', bottle: 'bottle', bottles: 'bottle', bowl: 'cup', bowls: 'cup', handful: 'handful', small: 'small', medium: 'medium', large: 'large', big: 'large', bar: 'bar', bars: 'bar', container: 'container', pot: 'container', pint: 'pint', pints: 'pint', packet: 'packet', bag: 'bag' };
/** "150g chicken" → { q: 'chicken', grams: 150 }; "2 slices of toast" → { q: 'toast', n: 2, unit: 'slice' }; "banana" → { q: 'banana' } */
export function readQuery(text) {
  const t = String(text ?? '').replace(/(\d)(?=[\u00bc-\u00be\u2153\u2154])/g, '$1 ').normalize('NFKC').replace(/⁄/g, '/').toLowerCase().trim().replace(/(\d),(\d)/g, '$1.$2');
  const m = /^(\d+)\s+(\d)\/(\d)\s*(.*)$/.exec(t), f = /^(\d+)\/(\d+)\s*(.*)$/.exec(t), d = /^(\d*\.?\d+)\s*(?:x\s+)?(.*)$/.exec(t);
  let n = null, rest = t;
  if (m && +m[3]) { n = +m[1] + m[2] / m[3]; rest = m[4]; } else if (f && +f[2]) { n = f[1] / f[2]; rest = f[3]; } else if (d && !/^%/.test(d[2])) { n = Number(d[1]); rest = d[2]; }
  else { const w = /^(half an?|a half|half|quarter|an?|one|two|three|four|five|six)\s+(.+)$/.exec(t); if (w) { n = NUM[w[1]]; rest = w[2]; } }
  // The weight can come last too: "chicken 150g".
  const end = n === null && /^(.+?)\s+(\d*\.?\d+)\s*(g|gr|grams?|kg|ml|cl|oz|lbs?)$/.exec(t);
  if (end) { n = Number(end[2]); rest = `${end[3]} ${end[1]}`; }
  if (n === null || !(n > 0)) { const u = /^(\w+) of (.+)$/.exec(t); return u && Object.hasOwn(UNIT, u[1]) ? { q: plain(u[2]), n: 1, unit: UNIT[u[1]] } : { q: plain(t) }; }
  const [, w = '', tail = ''] = /^([a-z]+)\.?(?:\s+(?:of\s+)?(.*))?$/.exec(rest) || [];
  if (tail && Object.hasOwn(WEIGH, w)) { const g = WEIGH[w]; return typeof g === 'number' ? { q: plain(tail), grams: n * g } : { q: plain(tail), ml: n * { ml: 1, cl: 10, l: 1000 }[g] }; }
  if (tail && Object.hasOwn(UNIT, w)) return { q: plain(tail), n, unit: UNIT[w] };
  return plain(rest) ? { q: plain(rest), n } : { q: plain(t) };
}

/** How much of this food a read search asks for → { n, u, g }, or null when it did not say (or the food has no such unit). */
export function amountFor(food, ask, metric) {
  const units = unitsOf(food, metric);
  if (ask.grams > 0) { const oz = !metric && Math.abs(ask.grams / OZ - Math.round(ask.grams / OZ)) < 0.01; return oz ? { n: Math.round(ask.grams / OZ), u: 'oz', g: OZ } : { n: r1(ask.grams), u: 'g', g: 1 }; }
  if (ask.ml > 0) { const fl = food.units.find(([w]) => w === 'fl oz'); return { n: r1(ask.ml), u: 'ml', g: fl ? fl[1] / FLOZ : 1 }; }
  if (!(ask.n > 0)) return null;
  if (ask.unit === 'pint') { const fl = food.units.find(([w]) => w === 'fl oz'), ml = metric ? 568 : 473; return fl ? { n: Math.round(ask.n * ml), u: 'ml', g: fl[1] / FLOZ } : null; }
  // "2 slices": the medium one when there are several, never the snack-size.
  const same = { slice: 'slice|piece', piece: 'piece|slice', can: 'can|bottle', bottle: 'bottle|can', glass: 'glass|cup' }[ask.unit] || ask.unit;
  const has = ask.unit ? units.filter(([w]) => new RegExp(`(^|\\s)(${same})\\b`).test(w)) : [], pick = ask.unit ? has.find(([w]) => w === ask.unit) || has.find(([w]) => /medium/.test(w)) || has.find(([w]) => !/snack|mini|small|raw|dry|mashed/.test(w)) || has[0] : null;
  // "2 eggs", "half an avocado": the whole thing, not a slice of one.
  if (!ask.unit && /^(cup|glass)$/.test(units[0][0])) return { n: ask.n, u: units[0][0], g: units[0][1] };
  const whole = (w) => food.words.includes(w) || food.words.some((x) => stem(x) === w) || /^(fruit|whole|medium|regular|sandwich|bar)$/.test(w);
  const u = pick || (ask.unit ? null : units.find(([w]) => whole(w)) || units.find(([w]) => !isWeight(w) && w !== 'usual portion' && !/^(cup|tbsp)\b/.test(w)) || units[0]);
  return u ? { n: ask.n, u: u[0], g: u[1] } : null;
}
/** The usual amount when nothing was said. */
export const usualAmount = (food, metric) => {
  if (food.units[0]?.[0] === 'oz') return metric ? { n: 30, u: 'g', g: 1 } : { n: 1, u: 'oz', g: OZ };
  const [u, g] = unitsOf(food, metric)[0]; return isWeight(u) ? { n: u === 'g' || u === 'ml' ? 100 : 4, u, g } : { n: 1, u, g };
};

// ── FINDING ─────────────────────────────────────────────────────────────────
const stem = (w) => (w.length > 4 && /ies$/.test(w) ? `${w.slice(0, -3)}y` : w.length > 4 && /(oes|ches|shes|sses)$/.test(w) ? w.slice(0, -2) : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
const hit = (w, words) => { const s = stem(w); let best = 0; for (let i = 0; i < words.length; i++) { const x = words[i]; if (x === w || stem(x) === s) return i ? 3 : 4; if (x.startsWith(s) && best < 2) best = i ? 1.5 : 2; } return best; };
const near = (a, b) => { // one slip: a letter wrong, missing, extra or swapped
  if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
};
const LINK = new Set(['and', 'with', 'of', 'the', 'in', 'on', 'a', 'my', 'some']);
/** The foods a search means, best first. Every word has to be there, in any order. */
export function findFoods(foods, q, max = 30, exact = false, cook = false) {     // cook: raw and dry ones first, as they go into a pot
  const all = plain(q).split(' ').filter(Boolean), w = all.filter((x) => !LINK.has(x)); if (!w.length) return [];
  const score = (f, close) => {
    let s = 0;
    for (const x of w) { let h = Math.max(hit(x, f.words), f.also.length ? hit(x, f.also) && Math.min(3.5, hit(x, f.also) + 0.5) : 0); if (!h && close && x.length > 3 && [...f.words, ...f.also].some((y) => near(x, y) || near(x, y.slice(0, x.length)))) h = 1; if (!h) return 0; s += h; }
    return s / w.length + (f.common && f.words.length === w.length && w.every((x) => hit(x, f.words) >= 3) ? 1.5 : 0) + (f.common ? 2.8 - f.at / 90 : 0) - (f.common ? 0 : Math.min(1.8, Math.max(0, f.words.length - w.length) * 0.16)) + (!cook ? 0 : f.raw ? 5 + f.words.includes('white') * 0.1 : f.words.includes('soup') && !w.includes('soup') ? -3 : 0);
  };
  const run = (close) => foods.map((f) => [score(f, close), f]).filter(([s]) => s !== 0).sort((a, b) => b[0] - a[0] || a[1].at - b[1].at).slice(0, max).map(([, f]) => f);
  const l = run(false); return l.length || exact ? l : run(true);
}
/** "2 eggs, toast and a coffee" → the parts of it, or null when it is one thing. */
export function partsOf(text, foods) {
  const t = String(text ?? ''), cut = (re) => t.split(re).map((x) => x.trim()).filter((x) => plain(x)), list = cut(/[,;\n+&]|(?<!\d)\.(?!\d)/);
  const best = findFoods(foods, readQuery(t).q, 1, true)[0], whole = best && (!/\s(and|with|plus|on)\s/i.test(t) || /\b(and|with|or|on)\b/i.test(best.name));
  // A comma means a list. "and" and "with" may be inside one name (gin and tonic), so only when no food is called that.
  const parts = list.length > 1 ? list.flatMap((x) => (/^and /i.test(x) ? [x.slice(4)] : x.split(/\s+and\s+/i).every((y) => findFoods(foods, readQuery(y).q, 1).length) ? x.split(/\s+and\s+/i) : [x])) : whole ? [] : cut(/\s+(?:and|with|plus|on)\s+/i);
  return parts.length > 1 ? parts.slice(0, 8) : null;
}
/** What many people have at a meal, for a list with nothing in it yet. */
export const commonFor = (foods, meal, max = 12) => { const k = { Breakfast: 'b', Lunch: 'l', Dinner: 'd' }[meal] || 's'; return foods.filter((f) => f.common && f.meals.includes(k)).slice(0, max); };

// ── A LOT OF PROTEIN ────────────────────────────────────────────────────────
// Foods worth knowing for it, by hand, and how much of one is a helping: 'm' has
// meat or fish in it, 'v' has milk or egg, 'p' is all plants. The numbers are the list's.
export const RICH = [
  ['24120120', 120, 'm'], ['r171496', 100, 'm'], ['26155110', 75, 'm'], ['26319110', 85, 'm'], ['26137120', 140, 'm'], ['26109120', 140, 'm'], ['26139180', 75, 'm'], ['21101000', 160, 'm'], ['21500100', 85, 'm'], ['22210300', 120, 'm'], ['21602100', 30, 'm'],
  ['11411420', 150, 'v'], ['14200100', 105, 'v'], ['95230030', 31, 'v'], ['31103010', 100, 'v'], ['31108110', 99, 'v'], ['11113000', 244, 'v'], ['11115400', 244, 'v'], ['14107030', 42, 'v'], ['14110050', 60, 'v'], ['41811890', 100, 'v'], ['41810600', 84, 'v'],
  ['r172475', 150, 'p'], ['r174272', 100, 'p'], ['95230010', 36, 'p'], ['41440000', 30, 'p'], ['41420020', 120, 'p'], ['r172424', 100, 'p'], ['41107010', 92, 'p'], ['11320100', 244, 'p'], ['41420380', 170, 'p'], ['41305000', 180, 'p'], ['41101180', 135, 'p'], ['41102080', 135, 'p'], ['41302080', 135, 'p'], ['41303000', 180, 'p'], ['43101050', 30, 'p'], ['r170148', 30, 'p'], ['42202000', 32, 'p'], ['42100100', 30, 'p'],
];
export const DIETS = ['all', 'veg', 'vegan'];
export const cleanDiet = (v) => (v === 'veg' || v === 'vegan' ? v : 'all');
/** → [{ food, grams, n, u, g }], the most protein for its calories first. */
export function richFoods(foods, diet, metric) {
  const by = new Map(foods.map((f) => [f.id, f])), no = { all: '', veg: 'm', vegan: 'mv' }[cleanDiet(diet)];
  return RICH.filter(([id, , k]) => by.has(id) && !no.includes(k)).map(([id, grams]) => {
    const food = by.get(id), own = food.units.find(([w, g]) => !isWeight(w) && w !== 'usual portion' && g > 0 && grams / g < 4.5 && Math.abs(grams / g - Math.round(grams / g)) < 0.02);
    const oz = Math.max(1, Math.round(grams / OZ));
    return { food, ...(own ? { n: Math.round(grams / own[1]), u: own[0], g: own[1] } : metric ? { n: grams, u: 'g', g: 1 } : { n: oz, u: 'oz', g: OZ }) };
  }).sort((a, b) => b.food.per.protein / b.food.per.calories - a.food.per.protein / a.food.per.calories);
}
// What is never offered unasked to somebody who does not eat it. By its name, so a guess; a search still finds everything.
const MEAT = /chicken|beef|steak|turkey|\bham|bacon|sausage|hot dog|pepperoni|\bmeat|tuna|shrimp|salmon|fish|pork|burger|big mac|whopper|burrito|taco|chili|gyro|cold cut|salami|kebab|wing|nugget|sushi|gumbo|jerky|caesar|bolognese|lasagna/i;
const DAIRY = /milk|cheese|yogurt|butter(?!nut)|cream|egg|omelet|pizza|pancake|waffle|croissant|muffin|doughnut|donut|cake|cookie|brownie|latte|cappuccino|chocolate|mayonnaise|honey|whey|protein powder|quesadilla|ranch|pudding|granola|mashed potato|fried rice|bagel with|nutrition bar|granola bar|french toast|alfredo|biscuit|smoothie/i, PLANT = /(almond|oat|soy|soya|coconut|rice) milk|peanut butter|almond butter|cashew butter|vegan/i;
export const eats = (diet, name) => { const d = cleanDiet(diet); return d === 'all' || ((!MEAT.test(name) || /meatless|veggie|vegetarian/i.test(name)) && (d !== 'vegan' || !DAIRY.test(name) || PLANT.test(name))); };
