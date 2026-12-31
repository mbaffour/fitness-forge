// The stretch routines: every one real, moving, fitting its minutes, down to the floor once.
import * as R from '../src/engine/stretch.js';
import { EXERCISES, isStretch, isTimedMove, MUSCLE_GROUPS, loadCues } from '../src/data/exercises.js';
import { EXERCISE_LOOPS, EXERCISE_NEAR } from '../src/data/exercise-media.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗', m); } };
await loadCues();
const GROUPS = new Set(MUSCLE_GROUPS.map((g) => g.id));
for (const [id, [sides, at, ms]] of Object.entries(R.POOL)) {
  const e = EXERCISES[id]; ok(e && isStretch({ id, ...e }), `${id} is a stretch`); if (!e) continue;
  ok(EXERCISE_LOOPS[id] || EXERCISE_NEAR[id], `${id} has a moving picture`); ok([1, 2].includes(sides) && R.AT[at] && ms.length && ms.every((m) => GROUPS.has(m)), `${id} is filled in`);
  const c = (e.cues || []).join(' '); ok(!/partner/i.test(c), `${id} needs nobody else`);
  if (R.POOL[id][3] !== 'm' && /switch sides|other side|other arm|switch legs/i.test(c)) ok(sides === 2, `${id} has two sides`);
  ok(!(e.requires || []).length, `${id} needs no equipment: ${e.requires}`);
}
for (const m of GROUPS) { const l = R.forMuscles([m]); ok(l.length >= (['biceps', 'triceps'].includes(m) ? 1 : 2) && new Set(l).size === l.length, `${m}: ${l.length}`); }
const downOnce = (l, up) => { const o = up ? ['lie', 'sit', 'kneel', 'stand'] : ['stand', 'kneel', 'sit', 'lie'], at = l.map((m) => o.indexOf(R.atOf(m.id))); return at.every((v, i) => !i || v >= at[i - 1]); };
for (const r of R.ROUTINES) {
  ok(new Set(r.l).size === r.l.length && r.l.every((id) => R.POOL[id]), `${r.id}: known, once each`);
  if (r.id === 'before') ok(r.l.every((id) => R.POOL[id][3] === 'm'), 'before a workout nothing is held'); if (r.id === 'desk') ok(r.l.every((id) => R.atOf(id) === 'stand'), 'at a desk nobody lies down'); if (r.id === 'bed') ok(r.l.every((id) => R.atOf(id) !== 'stand'), 'in bed nobody stands');
  let was = 0; for (const m of R.LENGTHS) { const l = R.fit(r.l, m, { up: r.up }), sec = R.lengthOf(l), P = R.phases(l); ok(sec <= m * 60 + 20 && sec >= m * 60 * 0.75, `${r.id} ${m}: ${sec}s, ${l.length}`); ok(l.length >= was, `${r.id} ${m}: no fewer than the shorter one`); was = l.length; ok(downOnce(l, r.up), `${r.id} ${m}: down once`); ok(R.totalOf(P) === sec, `${r.id} ${m}: the clock agrees`); ok(l.every((x) => x.sec >= 25 && x.sec <= 60), `${r.id}: holds`); }
}
for (const a of GROUPS) for (const b of GROUPS) for (const m of R.LENGTHS) { const l = R.fit(R.forMuscles(a === b ? [a] : [a, b]), m); ok(l.length && R.lengthOf(l) <= m * 60 + 20 && downOnce(l), `${a} ${b} ${m}`); if (a !== b) ok([a, b].every((g) => l.some((x) => R.POOL[x.id][2].includes(g))), `${a} and ${b} are both in ${m}`); }
{ const l = R.fit(R.ROUTINES[0].l, 10, { skip: (id) => !!R.soreFor(id, { knee: { t: 1, level: 1 } }) }); ok(l.length && l.every((m) => R.atOf(m.id) !== 'kneel'), 'a sore knee is not knelt on'); ok(!R.fit(['nope'], 5).length && R.soreFor('wgr_1872', { constructor: 1 }) === null, 'odd input'); }
{ const l = [{ id: 'wgr_1869', sides: 2, sec: 30 }, { id: 'fx_Childs_Pose', sides: 1, sec: 40 }], P = R.phases(l); ok(P.map((p) => p.kind).join() === 'prep,hold,switch,hold,prep,hold', 'the phases'); ok(R.phaseAt(P, 0) === 0 && R.phaseAt(P, 10) === 1 && R.phaseAt(P, 40) === 2 && R.phaseAt(P, 1e6) === 6, 'where the clock is');
  ok(!R.doneIn(P, l, 39).length && R.doneIn(P, l, 40)[0].secs.length === 1 && R.doneIn(P, l, 500).length === 2 && R.doneIn(P, l, 500, [5]).length === 1, 'what was held to its end'); }
{ const l = R.fromList([{ id: 'wgr_1869', sets: '2', reps: '30s' }, { id: 'ff_ankle_rock', sets: '2', reps: '8' }, { id: 'fx_Childs_Pose', sets: '2', reps: '30–45s' }], isTimedMove); ok(l[0].sides === 2 && l[0].sec === 30 && l[1].sec === 25 && l[1].mv && l[2].sec === 60 && l[2].sides === 1, JSON.stringify(l)); }
console.log(bad ? `${bad} of ${n} failed` : `${n} checks passed`); process.exit(bad ? 1 : 0);
