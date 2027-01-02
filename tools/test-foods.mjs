// The food list, reading a search, amounts. node tools/test-foods.mjs
import { FOODS, PORTIONS } from '../src/data/foods.js';
import * as E from '../src/engine/foods.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 40) console.log('FAIL', m); } }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const L = E.readFoods(FOODS, PORTIONS), by = new Map(L.map((f) => [f.id, f]));

// ── the data ──
ok(L.length > 4500 && by.size === L.length, 'one id each'); ok(new Set(L.map((f) => f.name.toLowerCase())).size === L.length, 'one name each');
for (const f of L) {
  const { calories: k, protein: p, carbs: c, fat: t } = f.per;
  ok(/^r?\d{5,8}$/.test(f.id), f.id); ok(f.name.length > 1 && f.name.length <= 110 && !/[<>"|~]|NFS|NS as|undefined|  /.test(f.name.replace(/"/g, '')), f.name);
  ok([k, p, c, t].every((v) => Number.isFinite(v) && v >= 0) && k <= 905 && p + c + t <= 104, `${f.name}: ${[k, p, c, t]}`);
  // Alcohol, fibre and sugar alcohols aside, the calories are what the rest comes to.
  if (!/^9[23]/.test(f.id) && k > 60) ok(k < (p * 4 + c * 4 + t * 9) * 1.35 + 25, `${f.name}: ${k} from ${p * 4 + c * 4 + t * 9}`);
  ok(f.units.every(([u, g]) => u && g > 0 && g < 6000 && u.length <= 44 && !/NFS|NS as|not specified|guideline|undefined/i.test(u)), `${f.name}: ${JSON.stringify(f.units)}`);
  for (const metric of [true, false]) { const a = E.usualAmount(f, metric), e = E.inGrams(f.per, a.n * a.g), u = E.unitsOf(f, metric); ok(a.n > 0 && a.g > 0 && e.calories < 6000, `${f.name}: ${JSON.stringify(a)} ${e.calories}`); ok(u.some(([w]) => w === 'g') && new Set(u.map(([w]) => w)).size === u.length && !(metric && u.some(([w]) => /^(fl )?oz$/.test(w))), `${f.name} units`); ok(!/undefined|NaN/.test(E.amountText(a.n, a.u)), f.name); }
}
const kcal = (id, g) => E.inGrams(by.get(id).per, g).calories;
eq([kcal('63107010', 126), kcal('31103010', 100), kcal('r168877', 100)], [122, 143, 365], 'as USDA has them');

// ── reading ──
for (const [t, want] of [['2 eggs', { q: 'eggs', n: 2 }], ['two eggs', { q: 'eggs', n: 2 }], ['150g chicken', { q: 'chicken', grams: 150 }], ['150 g of chicken', { q: 'chicken', grams: 150 }], ['chicken 150g', { q: 'chicken', grams: 150 }], ['0.5 kg potatoes', { q: 'potatoes', grams: 500 }], ['0,5 kg potatoes', { q: 'potatoes', grams: 500 }], ['330ml cola', { q: 'cola', ml: 330 }], ['33cl beer', { q: 'beer', ml: 330 }], ['1/2 avocado', { q: 'avocado', n: 0.5 }], ['½ avocado', { q: 'avocado', n: 0.5 }], ['1½ cups rice', { q: 'rice', n: 1.5, unit: 'cup' }], ['1 1/2 cups of rice', { q: 'rice', n: 1.5, unit: 'cup' }], ['half an avocado', { q: 'avocado', n: 0.5 }], ['cup of tea', { q: 'tea', n: 1, unit: 'cup' }], ['a slice of pizza', { q: 'pizza', n: 1, unit: 'slice' }], ['banana', { q: 'banana' }], ['Crème brûlée', { q: 'creme brulee' }], ['', { q: '' }], ['2', { q: '2' }], ['0 eggs', { q: '0 eggs' }], ['1/0 eggs', { q: '0 eggs', n: 1 }], ['2% milk', { q: '2% milk' }], ['constructor of x', { q: 'constructor of x' }], ['2 constructor eggs', { q: 'constructor eggs', n: 2 }]]) { const got = E.readQuery(t); if (t !== '1/0 eggs') eq(got, want, t); else ok(!(got.n === Infinity), t); }
eq(Math.round(E.readQuery('8 oz steak').grams), 227, 'ounces');

// ── finding ── what a person means comes first
const first = (t) => E.findFoods(L, E.readQuery(t).q)[0]?.name || '';
for (const [t, re] of [['egg', /^Egg, boiled/], ['banana', /^Banana$/], ['bananna', /^Banana$/], ['chicken', /^Chicken breast/], ['chiken', /^Chicken breast/], ['rice', /^Rice, white, cooked/], ['coffee', /^Coffee, black/], ['latte', /^Latte/], ['toast', /toasted/], ['porridge', /^Oatmeal$/], ['oats', /^Oats, dry/], ['milk', /^Milk/], ['mince', /^Beef, ground/], ['prawns', /^Shrimp$/], ['crisps', /^Potato chips/], ['chips', /chips|fries/], ['spag bol', /meat sauce/], ['big mac', /^Big Mac/], ['coke', /^Cola$/], ['diet coke', /^Diet cola/], ['yoghurt', /^Yogurt/], ['tofu', /^Tofu$/], ['potatoes', /^Potato, /], ['strawberries', /^Strawberries$/], ['cheese', /^Cheese$/], ['ham', /^Ham$/], ['burger', /burger/i], ['fries', /^French fries$/], ['butter', /^Butter$/], ['peanut butter', /^Peanut butter$/], ['almonds', /^Almonds$/], ['raw chicken breast', /raw/], ['uncooked rice', /uncooked/], ['ham and cheese sandwich', /^Ham sandwich.*cheese/], ['protein shake', /^Protein powder/], ['wine', /^Wine/], ['salad', /^Salad/], ['apple', /^Apple$/], ['bread', /^Bread/], ['omelet', /omelette/], ['donut', /^Doughnut/]]) ok(re.test(first(t)), `${t} → ${first(t)}`);
for (const t of ['', ' ', '%%', 'zzzzqq', '<img src=x>', '.*', 'a'.repeat(5000)]) ok(Array.isArray(E.findFoods(L, t)), t.slice(0, 9)); eq(E.findFoods(L, 'zzzzqq').length, 0, 'nothing is nothing');
const t0 = performance.now(); for (let i = 0; i < 20; i++) E.findFoods(L, 'chicken bre'); ok((performance.now() - t0) / 20 < 60, 'quick enough to type');

// ── how much ──
// Cooking: what goes into the pot is raw, and a search says it the way people do.
const pot = (t) => E.findFoods(L, E.readQuery(t).q, 1, false, true)[0]?.name; for (const [q, n] of [['500 g mince', 'Beef, ground, raw'], ['300 g rice', 'Rice, white, uncooked'], ['pasta', 'Pasta, uncooked'], ['2 onions', 'Onions, raw'], ['lentils', 'Lentils, uncooked'], ['chicken breast', 'Chicken breast, no skin, raw'], ['potatoes', 'Potato, raw'], ['canned tomatoes', 'Tomatoes, canned, cooked'], ['olive oil', 'Olive oil'], ['dried apricots', 'Apricot, dried']]) eq(pot(q), n, `pot ${q}`);
eq(first('dry pasta'), 'Pasta, uncooked', 'dry pasta'); eq(first('300 g rice'), 'Rice, white, cooked', 'on a plate it is cooked'); eq(first('mince'), 'Beef, ground, cooked', 'and so is mince');
const got = (t, metric = true) => { const a = E.readQuery(t), f = E.findFoods(L, a.q)[0], x = E.amountFor(f, a, metric) || E.usualAmount(f, metric); return `${f.name} · ${E.amountText(x.n, x.u)} · ${E.inGrams(f.per, x.n * x.g).calories}`; };
for (const [t, want] of [['2 eggs', 'Egg, boiled or poached · 2 eggs · 143'], ['half avocado', 'Avocado · ½ fruit · 120'], ['an avocado', 'Avocado · 1 fruit · 240'], ['2 slices of toast', 'Bread, white, toasted · 2 medium slices · 147'], ['coffee', 'Coffee, black · 1 cup · 2'], ['2 coffees', 'Coffee, black · 2 cups · 5'], ['330ml cola', 'Cola · 330 ml · 145'], ['1.5 cups rice', 'Rice, white, cooked · 1½ cups · 315'], ['pint of beer', 'Beer · 568 ml · 248'], ['almonds', 'Almonds · 30 g · 179']]) eq(got(t), want, t);
eq([got('almonds', false), got('8 oz steak', false), got('pint of beer', false)], ['Almonds · 1 oz · 170', 'Steak, beef · 8 oz · 519', 'Beer · 473 ml · 206'], 'in ounces');
for (const [a, b] of [[[2, 'egg'], '2 eggs'], [[1, 'egg'], '1 egg'], [[0.5, 'cup'], '½ cup'], [[2, 'large'], '2 large'], [[2, 'cup, mashed'], '2 cups, mashed'], [[3, 'can (12 fl oz)'], '3 cans (12 fl oz)'], [[2, 'sandwich'], '2 sandwiches'], [[2, 'berry'], '2 berries'], [[2, 'tbsp'], '2 tbsp'], [[150, 'g'], '150 g'], [[2, '6 oz container'], '2 × 6 oz container'], [[1.25, 'glass'], '1¼ glasses']]) eq(E.amountText(...a), b, b);
eq([E.stepOf('g'), E.stepOf('egg'), E.stepOf('oz')], [10, 0.5, 1], 'steps'); eq([E.startIn(['g', 1], 126), E.startIn(['egg', 50], 126), E.startIn(['oz', 28.3495], 126), E.startIn(['g', 1], 0)], [130, 1, 4, 100], 'another unit');
eq(E.timesFood({ calories: 101, protein: 3.3, carbs: 0, fat: 'x' }, 0.5), { calories: 51, protein: 1.7, carbs: 0, fat: 0 }, 'half');

// ── several at once ──
const parts = (t) => E.partsOf(t, L);
for (const [t, want] of [['2 eggs, toast and a coffee', ['2 eggs', 'toast', 'a coffee']], ['burger and fries', ['burger', 'fries']], ['beans on toast', ['beans', 'toast']], ['40g oats, 200ml milk, banana', ['40g oats', '200ml milk', 'banana']], ['1.5 cups rice, 0.5 avocado', ['1.5 cups rice', '0.5 avocado']], ['gin and tonic', null], ['mac and cheese', null], ['ham and cheese sandwich', null], ['banana', null], ['', null], [',,,', null], ['3 pancakes with syrup', ['3 pancakes', 'syrup']]]) eq(parts(t), want, t);
ok(parts(Array(50).fill('egg').join(',')).length === 8, 'eight at most');
for (const m of ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Pre-Workout', 'x']) ok(E.commonFor(L, m).length === 12, m);
// ── a lot of protein ──
for (const [id] of E.RICH) ok(by.has(id), `rich ${id}`);
for (const m of [true, false]) { const all = E.richFoods(L, 'all', m), veg = E.richFoods(L, 'veg', m), vegan = E.richFoods(L, 'vegan', m);
  ok(all.length === E.RICH.length && veg.length < all.length && vegan.length < veg.length && vegan.length >= 15, 'each diet'); ok(!veg.some((r) => /chicken breast|turkey|tuna|shrimp|cod|salmon|beef|steak|pork|sardine/i.test(r.food.name)) && !vegan.some((r) => /^egg|skim|greek|cottage|kefir|paneer|mozz/i.test(r.food.name)), 'what is in them');
  for (const r of all) { const g = r.n * r.g, x = E.inGrams(r.food.per, g); ok(x.protein >= 6 && g >= 25 && g <= 260 && r.n > 0, `${r.food.name} ${g} ${x.protein}`); ok((m ? r.u !== 'oz' : r.u !== 'g'), r.u); } ok(all.every((r, i) => !i || all[i - 1].food.per.protein / all[i - 1].food.per.calories >= r.food.per.protein / r.food.per.calories), 'in order'); }
for (const [d, no, yes] of [['veg', ['Bacon', 'Tuna salad sandwich on white', 'Ham sandwich on wheat', 'Hot dog'], ['Cheddar cheese', 'Egg, fried']], ['vegan', ['Latte', 'Honey', 'Cheese', 'Milk, whole', 'Butter', 'Egg, fried', 'Fried rice'], ['Peanut butter', 'Oat milk', 'Tofu', 'Soy milk, unsweetened', 'Lentils']], ['x', [], ['Bacon']]]) { for (const f of no) ok(!E.eats(d, f), `${d} ${f}`); for (const f of yes) ok(E.eats(d, f), `${d} ${f}`); }
for (const q of ['tempeh', 'turkey breast', 'hemp seeds', 'firm tofu']) ok(E.findFoods(L, q, 1)[0]?.name.toLowerCase().includes(q.split(' ')[0]), q);
console.log(`foods: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
