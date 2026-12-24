// node tools/test-loads.mjs — suggested weights are ones that exist, in the person's unit
import { suggestNextSet as next, setLoadUnit, implementOf, suggestAdded, carriesOwnWeight } from '../src/engine/overload.js';
import { EXERCISES as E, STAPLES } from '../src/data/exercises.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 20) console.log('FAIL', m); } };
const K = 2.20462, on = { kg: (v, i) => i === 'dumbbell' ? (v <= 10 ? v % 1 === 0 : v % 2.5 === 0) : i === 'kettlebell' ? v % 2 === 0 : v % 2.5 === 0, lbs: (v, i) => i === 'dumbbell' && v < 15 ? [3, 5, 8, 10, 12].includes(v) : v % 5 === 0 };
for (const unit of ['kg', 'lbs']) {
  setLoadUnit(unit); const d = unit === 'kg' ? K : 1, at = (w) => Math.round((w / d) * 100) / 100;
  for (const weight of [100, 135, 158.7, 185, 250]) for (const level of ['beginner', 'intermediate', 'advanced']) for (const sex of ['male', 'female', undefined]) for (const id of Object.values(STAPLES).flat()) {
    const imp = implementOf(id, E[id]), r = next(id, '8–12', [], { weight, level, sex }); if (r.weight == null) continue;
    ok(on[unit](at(r.weight), imp), `${unit} first ${id} ${at(r.weight)}`); ok(!/lb/.test(unit === 'kg' ? r.rationale : ''), `${id} says pounds: ${r.rationale}`);
    const log = (w, reps, k = 1) => Array.from({ length: k }, () => ({ exercises: [{ exId: id, sets: [{ completed: true, weight: w, reps }] }] }));
    for (const scheme of ['double', 'linear', 'greyskull']) { const up = next(id, '8–12', log(r.weight, 16), { weight, level }, scheme); ok(up.weight > r.weight && on[unit](at(up.weight), imp), `${unit} up ${id} ${at(r.weight)} → ${at(up.weight)}`); ok(!/undefined|NaN/.test(up.rationale) && (unit === 'kg') === /kg/.test(up.rationale), up.rationale);
      const down = next(id, '8–12', log(up.weight, 3, 2), { weight, level }, scheme); ok(down.weight < up.weight && down.weight > 0, `${unit} down ${id} ${at(up.weight)} → ${at(down.weight)}`); }
    ok(next(id, '8–12', log(r.weight, 9), { weight, level }).weight === r.weight, 'holds exactly what was lifted'); }
  // whatever was typed, going up goes up and going down goes down
  for (const w of [1.13, 7.3, 11, 13.75, 14, 33.3, 61.25, 142.5, 401]) for (const id of ['bench_bb', 'bench_db', 'kb_swing', 'legpress']) { const x = (reps, k) => next(id, '8–12', Array.from({ length: k }, () => ({ exercises: [{ exId: id, sets: [{ completed: true, weight: w * d, reps }] }] })), { weight: 180 }).weight; ok(x(14, 1) > w * d && x(14, 1) < w * d * 1.6 + 6 * d, `${unit} ${id} ${w} up ${at(x(14, 1))}`); ok(x(2, 2) <= w * d && x(2, 2) > 0, `${unit} ${id} ${w} down ${at(x(2, 2))}`); }
}
setLoadUnit('lbs'); ok(next('lunge_db', '10', [], { weight: 160, level: 'beginner' }).weight > 0, 'a walking lunge is a lift'); ok(next('bench_bb', '8', [], {}).weight === null, 'no bodyweight, no guess');
// weight added to a pull-up, and suggestions switched off
{ const log = (w, reps) => [{ exercises: [{ exId: 'pullup', sets: reps.map((r) => ({ completed: true, weight: w, reps: r })) }] }]; ok(carriesOwnWeight('pullup') && carriesOwnWeight('dips') && !carriesOwnWeight('bench_bb'), 'which carry their own');
  ok(suggestAdded('pullup', '5–8', log(0, [8, 8])) === null && suggestAdded('pullup', '5–8', []) === null, 'nothing added, nothing suggested'); let r = suggestAdded('pullup', '5–8', log(25, [8, 8, 8])); ok(r.weight === 30 && r.reps === 5 && r.added, 'top of the range earns five pounds'); r = suggestAdded('pullup', '5–8', log(25, [8, 6])); ok(r.weight === 25 && r.reps === 7, 'else the same and one more'); setLoadUnit('kg'); ok(Math.abs(suggestAdded('pullup', '5–8', log(10 * K, [8])).weight / K - 12.5) < 1e-6, 'or 2.5 kilos'); setLoadUnit('lbs');
  const b = [{ exercises: [{ exId: 'bench_bb', sets: [{ completed: true, weight: 150, reps: 12 }, { completed: true, weight: 150, reps: 12 }] }] }]; r = next('bench_bb', '8–12', b, { weight: 180 }, 'none'); ok(r.weight === 150 && r.reps === 12 && r.quiet, 'off means the same again'); ok(next('bench_bb', '8–12', b, { weight: 180 }).weight > 150, 'on still moves'); ok(suggestAdded('pullup', '5–8', log(25, [8]), 'none').weight === 25, 'off for added weight too'); }
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
