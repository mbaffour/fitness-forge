// Sets that differ on purpose: what each one weighs, and what next time is judged by.
import assert from 'node:assert/strict';
import { setLoad, toJudge, cutShort, howsFor, howOf, suggestNextSet, setLoadUnit, setOwnRack, SET_HOW } from '../src/engine/overload.js';
import { programSuggestion } from '../src/components/program-coach.js';
import { encodeShare, decodeShare } from '../src/engine/share-link.js';
let n = 0; const is = (a, b, w) => { assert.deepEqual(a, b, w); n++; }, ok = (x, w) => { assert.ok(x, w); n++; };
const L = 2.2046226218, run = (how, heavy, sets, impl = 'barbell') => { const out = []; for (let i = 0, last = null; i < sets; i++) { last = setLoad(how, { heavy, i, n: sets, impl, last }); out.push(last); } return out; };
is(run('up', 200, 3), [160, 180, 200], 'up'); is(run('up', 200, 1), [200], 'one set is the heavy one'); is(run('top', 200, 4), [200, 180, 180, 180], 'top'); is(run('', 200, 3), [200, 200, 200]); is(run('max', 200, 2), [200, 200]);
is(run('up', 50, 5), [45, 45, 45, 45, 50], 'never under the bar'); is(run('up', null, 3), [null, null, null], 'nothing made up');
// Every weight, in both units: it climbs, ends on the heaviest, and exists.
for (const kg of [false, true]) { setLoadUnit(kg ? 'kg' : 'lbs'); for (const impl of ['barbell', 'dumbbell', 'kettlebell', 'machine']) for (let v = kg ? 20 : 45; v < (kg ? 100 : 200); v += kg ? 2.5 : 5) { const h = kg ? v * L : v; for (const c of [2, 3, 4, 5, 8]) { const u = run('up', h, c, impl), t = run('top', h, c, impl);
  ok(u.every((x, i) => x > 0 && (!i || x >= u[i - 1] - 1e-6)) && Math.abs(u.at(-1) - h) < 1e-6, `up ${impl} ${v} ${c}: ${u}`); ok(t[0] === h && t.slice(1).every((x) => x === t[1] && x <= h), `top ${impl} ${v}: ${t}`); } } }
setLoadUnit('lbs');
// Another weight than was asked moves what follows, and never back down.
const after = (last, i) => setLoad('up', { heavy: 200, i, n: 3, impl: 'barbell', last }); is(after(160, 1), 180); is(after(130, 1), 145); is(after(190, 1), 215); ok(after(185, 2) >= 200); is(setLoad('top', { heavy: 200, i: 1, n: 3, impl: 'barbell', last: 150 }), 135); is(setLoad('top', { heavy: 200, i: 2, n: 3, impl: 'barbell', last: 140 }), 140, 'the lighter ones follow the last');
setOwnRack((i) => (i === 'dumbbell' ? [10, 20, 30] : null)); is(run('up', 30, 3, 'dumbbell').every((x) => [10, 20, 30].includes(x)), true, 'only what they own'); setOwnRack(() => null);
// What each kind of exercise can have.
is(howsFor('bench_bb'), Object.keys(SET_HOW)); is(howsFor('pushup'), ['max']); is(howsFor('plank'), []); is(howsFor('nope'), []); is(howOf('pushup', 'up'), ''); is(howOf('bench_bb', 'constructor'), ''); is(howOf('bench_bb', undefined), '');
// Next time comes from the sets that count.
const P = { weight: 180, level: 'intermediate' }, now = Date.parse('2026-12-24'), S = (how, sets, target = sets.length, days = 3) => ({ date: new Date(now - days * 864e5).toISOString(), exercises: [{ exId: 'bench_bb', how, targetSets: target, sets: sets.map(([weight, reps]) => ({ weight, reps, completed: true })) }] }), next = (l, r = '8–12') => suggestNextSet('bench_bb', r, l, P, 'double', now);
is(next([S('up', [[160, 8], [180, 8], [200, 12]])]).weight, 205, 'the top set reached the top'); is(next([S('up', [[160, 12], [180, 12], [200, 8]])]).weight, 200, 'the lighter ones earn nothing'); is(next([S('up', [[160, 12], [180, 12], [200, 8]])]).reps, 9);
is(next([S('top', [[200, 8], [180, 14], [180, 14]])]).weight, 200); is(next([S('top', [[200, 12], [180, 8], [180, 8]])]).weight, 205);
is(next([S('max', [[200, 8], [200, 8], [200, 25]])]).weight, 200, 'one long last set is not every set'); is(next([S('max', [[200, 12], [200, 12], [200, 6]])]).weight, 205); is(next([S('max', [[200, 12], [200, 12]], 3)]).weight, 205, 'the last one not done');
const short = S('up', [[160, 8]], 3, 1), full = S('up', [[160, 8], [180, 8], [200, 9]], 3, 4); ok(cutShort(short.exercises[0], short.exercises[0].sets)); is(next([short, full]).weight, 200, 'one cut short is not a lighter lift');
is(toJudge({}, [1, 2]), [1, 2]); is(toJudge({ how: 'max', targetSets: 3 }, []), []); is(toJudge({ how: 'up' }, []), []);
// In a program too.
const prog = (l, m) => programSuggestion('bench_bb', '5', l, P, { programProgression: m, targetSets: 3 }).weight; const near = (d, how, s, t) => { const x = S(how, s, t); x.date = new Date(Date.now() - d * 864e5).toISOString(); return x; };
is(prog([near(3, 'up', [[160, 3], [180, 5], [200, 5]])], 'linear'), 205); is(prog([near(3, 'top', [[200, 5], [180, 4], [180, 4]])], 'linear'), 205); is(prog([near(1, 'up', [[160, 5]], 3), near(4, 'up', [[160, 5], [180, 5], [200, 5]])], 'linear'), 205);
// Sent as a link: with it, without it, and something that is not one.
const back = async (exercises) => (await decodeShare(await encodeShare({ kind: 'workout', name: 'x', exercises }))).exercises, e = (o) => ({ id: 'bench_bb', sets: 3, reps: '5', ...o });
is(await back([e({ how: 'up' }), e({ id: 'row_bb' })]), [e({ how: 'up' }), e({ id: 'row_bb' })]); is(await back([e({ how: 'top', pair: 2 }), e({ id: 'row_bb', pair: 2 })]), [e({ how: 'top', pair: 2 }), e({ id: 'row_bb', pair: 2 })]); is(await back([e({ how: '<b>' })]), [e({})]);
console.log(`${n} checks passed`);
