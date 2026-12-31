// A plan changed while it runs, and the sessions the app fills one with.
import { movedRun, programProgress as P } from '../src/components/program-tools.js';
import { buildDays } from '../src/engine/generator.js';
import { EXERCISES, exerciseAvailable, LOCATION_PRESETS, isStretch } from '../src/data/exercises.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const prog = (d, weeks = 8) => ({ weeks, sessions: Array.from({ length: d }, () => ({ exercises: [] })) }), week = (w, d) => Array.from({ length: d }, (_, i) => `w${w}d${i}`);
const run = { id: 'my_1', startedAt: 1, done: [...week(1, 3), ...week(2, 3), 'w3d0', 'w3d1'], main: true }, three = prog(3);
ok(P(run, three).week === 3 && P(run, three).done === 8, 'week 3');
{ const r = movedRun(run, three, [0, 1, 2, null]), x = P(r, prog(4)); ok(x.week === 3 && x.done === 8 && x.total === 6 + 24, `a day added: ${JSON.stringify(x)}`); ok(r.done.includes('w3d1') && !r.done.includes('w3d2'), 'what is done stays done'); }
{ const r = movedRun(run, three, [0, 2, 1]); ok(r.done.includes('w3d0') && r.done.includes('w3d2') && !r.done.includes('w3d1'), 'two swapped: the right one is left to do'); ok(P(r, three).week === 3, 'same week'); }
{ const r = movedRun(run, three, [0, 1]), x = P(r, prog(2)); ok(x.week === 4 && x.done === 8 && x.total === 6 + 12, `the last one taken out ends the week: ${JSON.stringify(x)}`); const z = P(movedRun(r, prog(2), [0, 1, null, null]), prog(4)); ok(z.week === 4 && z.done === 8, 'changed twice'); }
{ const r = movedRun({ ...run, done: [] }, three, [null, 0, 1, 2]); ok(P(r, prog(4)).week === 1 && !P(r, prog(4)).done, 'nothing done yet'); }
for (let d = 1; d <= 7; d++) for (let e = 1; e <= 7; e++) { let r = { ...run, done: [...week(1, d), ...week(2, d)] }; r = movedRun(r, prog(d), Array.from({ length: e }, (_, i) => (i < d ? i : null))); for (let w = P(r, prog(e)).week; w <= 8; w++) for (const k of week(w, e)) r.done.push(k); const x = P(r, prog(e)); ok(x.done === x.total && x.pct === 100, `${d} to ${e} days can be finished`); }
for (const at of ['x', -4, 99, 2.5, null, {}]) { const x = P({ ...run, at }, three); ok(x.week >= 1 && x.week <= 8 && Number.isFinite(x.pct), `a damaged week ${at}`); }
const kits = [...LOCATION_PRESETS.map((x) => [x.id, x.items]), ['kettlebell', ['kettlebell']], ['bands', ['resistance_bands']], ['cable', ['cable']], ['barbell', ['barbell', 'bench']]];
for (const [name, items] of kits) for (const level of ['beginner', 'intermediate', 'advanced']) for (const goals of [['build_muscle'], ['get_stronger'], ['lose_fat', 'athletic']]) {
  const labels = ['Full body A', 'Upper body A', 'Lower body A', 'Push', 'Pull', 'Legs'], have = new Set(items);
  buildDays(labels, items, level, goals).forEach((l, i) => { const w = `${name} ${level} ${goals} ${labels[i]}`; ok(l.length >= 3, `${w}: only ${l.length}`); ok(new Set(l.map((e) => e.id)).size === l.length, `${w}: twice`); ok(l.every((e) => EXERCISES[e.id] && !isStretch({ id: e.id, ...EXERCISES[e.id] }) && exerciseAvailable(EXERCISES[e.id], have, e.id)), `${w}: needs kit ${l.filter((e) => !exerciseAvailable(EXERCISES[e.id], have, e.id)).map((e) => e.id)}`); });
}
console.log(`plan-edit: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
