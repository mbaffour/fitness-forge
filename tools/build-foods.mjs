// Writes src/data/foods.js from USDA FoodData Central (public domain, CC0 1.0).
//   https://fdc.nal.usda.gov/download-datasets
//   node tools/build-foods.mjs <surveyDownload.json> <folder of the SR Legacy CSVs>
// Survey foods (FNDDS) are what people eat, with everyday portions. The few raw and
// dry foods people weigh come from SR Legacy, by id. What is common, and what else a
// food is called, is written by hand in tools/data/foods.json. No number is.
import fs from 'node:fs'; import path from 'node:path';
const root = path.join(import.meta.dirname, '..'), [survey, sr] = process.argv.slice(2);
if (!survey || !sr) { console.log('node tools/build-foods.mjs <surveyDownload.json> <SR Legacy folder>'); process.exit(1); }
const hand = JSON.parse(fs.readFileSync(path.join(root, 'tools/data/foods.json'), 'utf8'));
const r1 = (v) => Math.round(v * 10) / 10;

// ── NAMES ── a survey's wording, said the way a person would.
const SKIP = /^(Formula|Baby food|Baby|Human milk|Milk, human)|\b(infant|toddler|baby)\b|for use on a sandwich|for use with|as ingredient|industrial|(?<!^)margarine(?! *$)|NS as to fat type|^Breading|^Gerber|fat eaten, NS/i;
const SKIP_CAT = /formula|baby|human milk|not included/i;
const say = (t, code) => t
  .replace(code[0] === '6' ? /, raw$/ : /^$/, '')
  .replace(/,? ?\(?NS as to [^,)]*\)?/g, '').replace(/,? \(?NFS\)?/g, '')
  .replace(/, (from raw|no added fat|made with no added fat|fat not added)\b/g, '').replace(/ no added fat\b/g, '')
  .replace(/skin not eaten|skin \/ coating not eaten/g, 'no skin').replace(/skin eaten|skin \/ coating eaten/g, 'with skin').replace(/lean only eaten/g, 'lean only').replace(/lean and fat eaten/g, 'with fat')
  .replace(/^Fish, /, '').replace(/^Egg, whole, /, 'Egg, ')
  .replace(/^(Cheese|Soup|Cookies?), ([^,]+)(?=,|$)/, (_, a, b) => (/cheese|soup|cookie/i.test(b) ? b : `${b} ${a.toLowerCase().replace(/s$/, '')}`))
  .replace(/^(Nuts|Seeds), ([^,]+)$/, '$2').replace(/^(Cereal|Crackers|Candy), (\w[^,]*)$/, (_, a, b) => (/cereal|cracker|candy/i.test(b) ? b : `${b} (${a.toLowerCase()})`))
  .replace(/\s+(?:excluding|including)\s+car+o?r?r?o?ts,?\s+broccoli,?\s+(?:and\/or|and|or)\s+dark[- ]green\s+leafy(?:[;,]?\s+no potatoes)?/g, '').replace(/,?;\s*/g, ', ')
  .replace(/McDonalds/g, "McDonald's").replace(/Wendys/g, "Wendy's").replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/[|:~]/g, ' ').replace(/,\s*,/g, ',').replace(/\s+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase());

// ── PORTIONS ──
const NOT = /quantity not specified|guideline|cubic inch|surface inch|linear inch|yields\b|raw.*yield|dry.*yield|crust not eaten|^1\/|with ice\)|bone removed/i;
const portion = (t) => t.replace(/^1 (?=\S)/, '').replace(/ \([^)]*"[^)]*\)/g, '').replace(/ \(yield after cooking\)/g, '').replace(/, (any size|without shell|NS as to [^,]*)/g, '').replace(/MCD/g, 'McD').replace(/^item$/, 'whole').replace(/,? \(?NFS\)?/g, '').replace(/ \(no ice\)| \(8 fl oz\)/g, '').replace(/regular\/medium/g, 'medium').replace(/ ?\/ ?/g, ' or ').replace(/ or very thin/g, '').replace(/small or thin/g, 'small').replace(/large or thick/g, 'large').replace(/medium or regular/g, 'medium').replace(/small or regular/g, 'regular').replace(/(pieces?|chunk|strip) or slice|slice or (chunk|piece|section)|section or slice/, 'slice').replace(/regular or thin slice/, 'regular slice').replace(/pouch or regular size/, 'regular').replace(/miniature or bite size/, 'bite size').replace(/fun or snack size/, 'fun size').replace(/large or king size/, 'king size').replace(/can or bottle/, 'bottle').replace(/regular or 6" submarine/, '6" sub').replace(/single serving bag/, 'bag').replace(/individual container/, 'small container').replace(/individual packet/, 'packet').replace(/piece, NS as.*/, 'piece').replace(/child or senior drink/, "child's drink").replace(/^(cup|oz), (boneless, )?cooked/, '$1').replace(/^cup, diced, cooked/, 'cup, diced').replace(/^tablespoon/, 'tbsp').replace(/^teaspoon/, 'tsp').replace(/[|:;~]/g, ' ').trim();
const MAX = 8;
function portions(f) {
  const all = f.foodPortions || [], usual = all.find((p) => /quantity not specified/i.test(p.portionDescription))?.gramWeight || 0, by = new Map();
  for (const p of [...all].sort((a, b) => a.sequenceNumber - b.sequenceNumber)) {
    if (!(p.gramWeight >= 1) || NOT.test(p.portionDescription) || !/^1 /.test(p.portionDescription)) continue;
    const w = portion(p.portionDescription); if (w && !by.has(w) && w.length <= 44) by.set(w, r1(p.gramWeight));
  }
  // First, what the survey itself assumes when someone does not say how much.
  const l = [...by], near = l.length ? l.reduce((a, b) => (Math.abs(b[1] - usual) < Math.abs(a[1] - usual) ? b : a)) : null;
  if (!near || (usual && (near[1] > usual * 1.3 || near[1] < usual / 1.3))) { if (usual) l.unshift(['usual portion', r1(usual)]); }
  else { l.splice(l.indexOf(near), 1); l.unshift(near); }
  const fl = l.find(([w]) => w === 'fl oz'), rest = l.filter((x) => x !== fl).slice(0, fl ? MAX - 1 : MAX);
  return fl ? [...rest, fl] : rest;
}

const foods = [], seen = new Map();
const add = (id, name, n, ps) => { const k = name.toLowerCase(); if (seen.has(k) || name.length > 110) return; const f = { id, name, n, ps }; seen.set(k, f); foods.push(f); };
const L = JSON.parse(fs.readFileSync(survey, 'utf8')).SurveyFoods, nut = (f, no) => f.foodNutrients.find((x) => x.nutrient.number === no)?.amount;
// A food that was not described further is the plain one, so it is met first and keeps the short name.
const vague = (f) => (/NFS|NS as to/.test(f.description) ? 0 : 1);
for (const f of [...L].sort((a, b) => vague(a) - vague(b) || a.foodCode.localeCompare(b.foodCode))) {
  if (hand.drop.includes(f.foodCode) || SKIP.test(f.description) || SKIP_CAT.test(f.wweiaFoodCategory?.wweiaFoodCategoryDescription || '')) continue;
  const n = ['208', '203', '205', '204'].map((k) => nut(f, k)); if (n.some((v) => !Number.isFinite(v))) continue;
  add(f.foodCode, hand.say[f.foodCode] || say(f.description, f.foodCode), n, portions(f));
}
// ── RAW AND DRY ──
const csv = (file) => fs.readFileSync(path.join(sr, file), 'utf8').split('\n').slice(1).filter(Boolean).map((l) => [...l.matchAll(/"((?:[^"]|"")*)"(?:,|\r?$)/g)].map((m) => m[1]));
const raw = new Map(Object.entries(hand.raw).map(([id, name]) => [id, { name, n: [], ps: [] }])), at = { 1008: 0, 1003: 1, 1005: 2, 1004: 3 };
for (const [, food, nutrient, amount] of csv('food_nutrient.csv')) if (raw.has(food) && nutrient in at) raw.get(food).n[at[nutrient]] = Number(amount);
for (const [, food, , amount, , desc, mod, grams] of csv('food_portion.csv')) { const f = raw.get(food); if (!f || !/^1(\.0)?$/.test(amount)) continue; const w = portion(`1 ${mod || desc}`); if (w && !/NLEA|yield|serving|lb\b|package|^oz/i.test(w) && Number(grams) <= 600 && f.ps.length < 4) f.ps.push([w, r1(Number(grams))]); }
for (const [id, f] of raw) { if (f.n.filter(Number.isFinite).length !== 4) throw new Error(`${id} ${f.name}: a number is missing`); add(`r${id}`, f.name, f.n, f.ps); }

// ── COMMON ── in the order they are offered, with other names and the meals they belong to.
const by = new Map(foods.map((f) => [f.id, f])), missing = [];
const common = hand.common.map((r) => r.split('|'));
common.forEach(([id, meals = '', also = '', first = '']) => { const f = by.get(id); if (!f) return missing.push(id);
  if (first) { const i = f.ps.findIndex(([w]) => w === first); if (i < 0) missing.push(`${id} has no ${first}: ${f.ps.map(([w]) => w).join(', ')}`); else f.ps.unshift(...f.ps.splice(i, 1)); }
  f.rank = (f.rank || 0) + 1; f.meals = meals; f.also = also; });
if (missing.length) { console.log('common, but not there:', missing.join(' ')); process.exitCode = 1; }
const order = [...common.map(([id]) => by.get(id)).filter(Boolean), ...foods.filter((f) => !f.rank).sort((a, b) => a.name.localeCompare(b.name))];

const count = new Map(); for (const f of order) for (const [w] of f.ps) count.set(w, (count.get(w) || 0) + 1);
const words = [...count].sort((a, b) => b[1] - a[1]).map(([w]) => w), idx = new Map(words.map((w, i) => [w, i.toString(36)]));
const rows = order.map((f) => [f.id, f.name, f.n.map((v, i) => (i ? r1(v) : Math.round(v))).join(' '), f.ps.map(([w, g]) => `${idx.get(w)}:${g}`).join(' '), ...(f.rank ? [f.meals, f.also] : [])].join('|'));
const out = `// GENERATED by tools/build-foods.mjs. Do not edit: names and order are in tools/data/foods.json.
// USDA FoodData Central: FNDDS 2021-2023 and SR Legacy. Public domain (CC0 1.0).
// id | name | kcal, protein, carbs, fat in 100 g | portion:grams, the usual one first | meals | other names
export const PORTIONS = ${JSON.stringify(words.join('~'))}.split('~');
export const FOODS = ${JSON.stringify(rows.join('\n')).replace(/\\n/g, '\\n\\\n')}.split('\\n');
`;
fs.writeFileSync(path.join(root, 'src/data/foods.js'), out);
console.log(`${order.length} foods, ${words.length} portions, ${(out.length / 1024).toFixed(0)} KB, ${hand.common.length} common`);
