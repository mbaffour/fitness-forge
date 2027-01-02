// node tools/test-arcade-words.mjs — the word games
import * as A from '../src/engine/arcade-words.js'; import { rng } from '../src/engine/games.js'; import { WORDS } from '../src/engine/arcade.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } }, key = (w) => [...w].sort().join('');
ok(A.LONG.every((x) => /^[a-z]{5,14}$/.test(x.w)) && new Set(A.LONG.map((x) => x.w)).size === A.LONG.length && A.LONG.length > 70, `long: ${A.LONG.length}`);
ok(A.FOURS.every((w) => /^[a-z]{4}$/.test(w)) && new Set(A.FOURS).size === A.FOURS.length, `fours: ${A.FOURS.filter((w, i) => w.length !== 4 || A.FOURS.indexOf(w) !== i)}`);
const every = [...WORDS, ...A.FOURS, ...A.LONG.map((x) => x.w), ...A.MIX]; ok(new Set(A.MIX).size === A.MIX.length, 'mixed once'); for (const w of A.MIX) ok(!every.some((x) => x !== w && key(x) === key(w)), `${w} makes another word`);
for (let s = 0; s < 300; s++) { const r = rng(s), g = A.newMixed(r); ok(g.m !== g.w && key(g.m) === key(g.w), 'mixed'); const q = A.newInk(r), p = A.newInk(r, q); ok(q.ink < 4 && q.word < 4 && (p.ink !== q.ink || p.word !== q.word), 'ink'); }
for (const steps of [3, 4, 5]) for (let s = 0; s < 60; s++) { const g = A.newLadder(steps, rng(s * 7 + steps)), w = A.way(g.from, g.to); ok(w.length === steps + 1 && w.every((x, i) => A.isFour(x) && (!i || A.apart(x, w[i - 1]) === 1)), `${g.from} to ${g.to}: ${w}`); }
ok(A.way('cold', 'warm')?.length === 5 && !A.isFour('zzzz') && A.way('cold', 'cold').length === 1, 'cold to warm');
{ let g = { w: 'bench', kind: '', got: [], miss: 0 }; g = A.guess(g, 'e'); ok(!g.miss && A.guess(g, 'e') === g, 'once'); for (const c of 'zxvwyq') g = A.guess(g, c); ok(g.miss === A.TRIES && A.guess(g, 'b') === g && !A.lettersDone(g), 'out'); g = { w: 'bench', kind: '', got: [...'bench'], miss: 0 }; ok(A.lettersDone(g) && A.guess(g, 'x') === g, 'found'); const seen = []; for (let i = 0; i < A.LONG.length; i++) { const x = A.newLetters(rng(i), seen); ok(!seen.includes(x.w), 'none twice'); seen.push(x.w); } ok(A.newLetters(rng(1), seen).w, 'and round again'); }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
