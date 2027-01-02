// node tools/test-energy.mjs
import { learnBurn, stepBurn, cleanBurn, useBurn, BURN } from '../src/engine/energy.js';
import { calcMacros, cleanOwn, meanGoal, ownOn, leastGoal, leastKcal, whyNoDeficit, withOwn } from '../src/engine/bmr.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const today = '2026-12-24', key = (i) => new Date(Date.parse(today) - i * 864e5).toISOString().slice(0, 10);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
// Someone who truly burns `burn`, eats `eat`, for `days`, weighed every `each`, logging a share of days.
const life = ({ burn, eat, days = 28, each = 1, logs = 1, noise = 1, w0 = 180, eatSd = 250 }) => { const food = [], weights = []; let w = w0; for (let i = days; i >= 0; i--) { if ((days - i) % each === 0) weights.push({ date: key(i), weight: w + gauss() * noise }); const k = eat + gauss() * eatSd; if (rnd() < logs) food.push({ date: key(i), calories: k }); w += (k - burn) / 3500; } return { food, weights, today }; };

// Straight case, by hand: 2000 eaten, one pound down a week, so 2500 burned.
const flat = { today, formula: 2500, food: Array.from({ length: 28 }, (_, i) => ({ date: key(i + 1), calories: 2000 })), weights: Array.from({ length: 29 }, (_, i) => ({ date: key(i), weight: 180 + i / 7 })) };
let r = learnBurn(flat); ok(r.status === 'ready' && r.raw === 2500 && r.burn === 2500 && Math.abs(r.perWeek + 1) < 1e-9, JSON.stringify(r));
r = learnBurn({ ...flat, formula: 2900 }); ok(r.raw === 2500 && r.burn >= 2500 && r.burn < 2560, `pulled little: ${r.burn}`);

// Many people: closer to the truth than the formula, on average, and inside its own margin most times.
let mine = 0, theirs = 0, inside = 0, ready = 0;
for (let i = 0; i < 3000; i++) { const burn = 1700 + rnd() * 1600, formula = burn + gauss() * 280, x = learnBurn({ ...life({ burn, eat: burn - 500 + rnd() * 700, each: 1 + Math.floor(rnd() * 4), logs: 0.7 + rnd() * 0.3, days: 18 + Math.floor(rnd() * 11), noise: 0.6 + rnd() }), formula }); if (x.status !== 'ready') continue; ready++; mine += (x.burn - burn) ** 2; theirs += (formula - burn) ** 2; if (Math.abs(x.raw - burn) <= 2 * x.margin) inside++; ok(Number.isFinite(x.burn) && x.burn > formula * 0.6 && x.burn < formula * 1.55, 'bounds'); }
ok(ready > 1800, `ready ${ready}`); ok(Math.sqrt(mine / ready) < 0.7 * Math.sqrt(theirs / ready), `error ${Math.sqrt(mine / ready) | 0} against ${Math.sqrt(theirs / ready) | 0}`); ok(inside / ready > 0.88, `inside ${inside / ready}`);
console.log(`typical error ${Math.sqrt(mine / ready) | 0} kcal, the formula ${Math.sqrt(theirs / ready) | 0}; within its margin ${(inside / ready * 100) | 0}%`);

// Not enough, and what is missing.
r = learnBurn({ today, formula: 2500 }); ok(r.status === 'short' && r.needFood === 10 && r.needWeighs === 4 && r.needDays === 14, JSON.stringify(r));
r = learnBurn({ ...flat, food: flat.food.slice(0, 6) }); ok(r.status === 'short' && r.needFood === 11 && !r.needWeighs, JSON.stringify(r));
r = learnBurn({ ...flat, weights: flat.weights.slice(0, 3) }); ok(r.status === 'short' && r.needWeighs === 1 && r.needDays === 12 && !r.needFood, JSON.stringify(r));
r = learnBurn({ ...flat, food: flat.food.slice(0, 13) }); ok(r.status === 'short', 'half the days missing');
// Today and half-logged days are left out; a fasting day is not.
r = learnBurn({ ...flat, food: [...flat.food.slice(1), { date: today, calories: 300 }, { date: key(1), calories: 300 }] }); ok(r.avg === 2000 && r.food === 27, JSON.stringify(r));
r = learnBurn({ ...flat, low: [0, 3], food: flat.food.map((f) => ([0, 3].includes((new Date(f.date).getUTCDay() + 6) % 7) ? { ...f, calories: 500 } : f)) }); ok(r.food === 28 && r.avg < 1600, JSON.stringify(r));
// Two weigh-ins a day count once; old ones do not count.
r = learnBurn({ ...flat, weights: [...flat.weights, ...flat.weights, { date: '2026-01-01', weight: 300 }] }); ok(r.weighs === 29 && r.raw === 2500, 'doubles');
// Numbers that cannot be right are said to be odd, not used.
r = learnBurn({ ...flat, formula: 2600, food: flat.food.map((f) => ({ ...f, calories: 1100 })) }); ok(r.status === 'odd' && r.way === 'low' && !r.burn, JSON.stringify(r));
r = learnBurn({ ...flat, formula: 2000, food: flat.food.map((f) => ({ ...f, calories: 3200 })) }); ok(r.status === 'odd' && r.way === 'high', JSON.stringify(r));
r = learnBurn({ ...flat, weights: [0, 5, 10, 14].map((i, k) => ({ date: key(i), weight: k % 2 ? 176 : 184 })) }); ok(r.status === 'noisy', JSON.stringify(r));
// Rubbish in.
for (const x of [{}, { today: 'x', formula: 1 }, { today, formula: NaN }]) ok(learnBurn(x) === null, 'null');
r = learnBurn({ today, formula: 2500, food: [null, { date: 'x' }, { date: key(1), calories: Infinity }, { date: key(2), calories: 'a' }], weights: [null, { date: key(1), weight: '1e9' }, { date: 3 }] }); ok(r.status === 'short' && r.food === 0 && r.weighs === 0, JSON.stringify(r));

ok(stepBurn(2500, 1900) === 2250 && stepBurn(2500, 3000) === 2750 && stepBurn(2500, 2430) === 2430, 'steps');
ok(cleanBurn({ kcal: '<img>', at: 1 }) === null && cleanBurn('x') === null && cleanBurn({ kcal: 1e9, no: 5 }).kcal === null && cleanBurn({ kcal: 2400.4, at: 5, no: 1e99 }).kcal === 2400, 'clean');
ok(useBurn({ kcal: 2400 }, 2600) === 2400 && useBurn({ kcal: 900 }, 2600) === 2600 && useBurn(null, 2600) === 2600 && useBurn({ kcal: 2400 }, null) === null, 'use');
// However low it goes, the floor holds, and the young and light get no deficit.
for (let f = 1500; f < 3600; f += 100) for (const sex of ['male', 'female']) { const b = useBurn({ kcal: Math.round(f * 0.61) }, f), m = calcMacros(b, ['lose_fat'], 160, { sex, age: 30, height: 175, weight: 160 }); ok(m.calories >= Math.min(b, sex === 'female' ? 1200 : 1500), `floor ${f}`); ok(calcMacros(b, ['lose_fat'], 100, { sex, age: 16, height: 175, weight: 100 }).calories >= b, 'young'); }
// The least a goal weight can be.
{ const a = leastGoal({ age: 28, height: 170, weight: 122 }); ok(a.why === 'light' && Math.abs(a.lbs - 117.87) < 0.05, `170 cm: ${a.lbs}`); const y = leastGoal({ age: 15, height: 165, weight: 125 }); ok(y.why === 'young' && y.lbs === 122.5, 'fifteen'); for (const p of [null, {}, { age: 30 }, { height: 'x' }, { age: 15 }, { height: 1700 }]) ok(leastGoal(p) === null, `nothing to go by: ${JSON.stringify(p)}`);
  for (let h = 140; h <= 210; h += 5) { const g = leastGoal({ age: 40, height: h, weight: 400 }); ok(whyNoDeficit({ age: 40, height: h, weight: g.lbs }) === 'light' && g.lbs > 75 && g.lbs < 185, `${h} cm: ${g.lbs}`); } }
// Numbers of their own: what is kept, what is worked out, and never under what is safe.
{ const app = { calories: 2400, protein: 160, carbs: 280, fat: 72 }, x = { sex: 'male', age: 35, height: 180, weight: 190 }, same = (a, b, w) => ok(JSON.stringify(a) === JSON.stringify(b), `${w}: ${JSON.stringify(a)}`);
  for (const v of [null, 7, 'x', [], {}, { calories: 0 }, { calories: -5, protein: 'x', fat: true }, { carbs: 1e9 }, { calories: Infinity }, { protein: null }, { fat: '' }]) same(cleanOwn(v), null, 'junk'); same(cleanOwn({ calories: '2200', protein: 160.4, other: 3 }), { calories: 2200, protein: 160 }, 'kept'); same(cleanOwn({ protein: 160, carbs: 200, fat: 70 }), { protein: 160, carbs: 200, fat: 70, calories: 2070 }, 'added up');
  ok(withOwn(app, null) === app, 'none'); same(withOwn(app, { calories: 2200, protein: 150, carbs: 200, fat: 80 }, 1500), { calories: 2200, protein: 150, fat: 80, carbs: 200 }, 'all four'); same(withOwn(null, { protein: 150 }), { calories: 0, protein: 150, fat: 0, carbs: 0 }, 'protein only'); same(withOwn(null, { calories: 2000 }, 1200), { calories: 2000, protein: 0, fat: 60, carbs: 0 }, 'calories only');
  const two = cleanOwn({ calories: 2600, protein: 170, rest: { calories: 2100, rest: { calories: 9 }, fat: 'x' } }); same(two, { calories: 2600, protein: 170, rest: { calories: 2100 } }, 'two kinds of day'); same(ownOn(two, 'train'), { calories: 2600, protein: 170 }, 'training'); same(ownOn(two, 'rest'), { protein: 170, calories: 2100 }, 'rest keeps the protein'); ok(ownOn({ rest: { fat: 60 } }, 'train') === null && ownOn(null, 'rest') === null, 'none for it'); for (const r of [7, 'x', [], {}, null, { fat: -1 }]) ok(!('rest' in cleanOwn({ fat: 60, rest: r })), 'junk for rest days');
  ok(meanGoal({ calories: 2800 }, { calories: 2100 }, 3).calories === 2400 && meanGoal(null, null, 3).fat === 0, 'on average');
  for (let kcal = 1500; kcal <= 5000; kcal += 250) for (const protein of [undefined, 100, 220]) { const g = withOwn(app, { calories: kcal, ...(protein ? { protein } : {}) }, 1500); ok(g.calories === kcal && g.carbs >= 0 && Object.values(g).every(Number.isFinite) && (g.carbs === 0 || Math.abs(g.protein * 4 + g.carbs * 4 + g.fat * 9 - kcal) < 8), `${kcal} ${protein}: ${JSON.stringify(g)}`); }
  same(leastKcal(x, 2850), { kcal: 1500, why: null }, 'a man'); same(leastKcal({ ...x, sex: 'female' }, 1900), { kcal: 1200, why: null }, 'a woman'); ok(leastKcal({ sex: 'male' }, 1400).kcal === 1400, 'who burns less'); ok(leastKcal(null, 0).kcal === 1200, 'nobody known'); same(leastKcal({ ...x, age: 15 }, 2780), { kcal: 2750, why: 'young' }, 'fifteen'); ok(leastKcal({ ...x, baby: {} }, 2400).kcal === 2400 && leastKcal({ ...x, weight: 130 }, 2000).why === 'light', 'who should not eat less'); ok(withOwn(app, { calories: 1400 }, 2400).calories === 2400, 'held up'); }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
