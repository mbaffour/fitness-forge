// A meet: what to open with, what comes next, the total.
import * as M from '../src/engine/meet.js';
let n = 0, bad = 0; const ok = (x, m) => { n++; if (!x) { bad++; if (bad < 30) console.log('✗', m); } };
const NOW = Date.parse('2026-12-24T15:00Z'), D = 864e5, s = (ago, id, sets, o = {}) => ({ date: new Date(NOW - ago * D).toISOString(), exercises: [{ exId: id, sets: sets.map(([weight, reps, x]) => ({ weight, reps, completed: true, ...x })) }], ...o });
for (const u of ['kg', 'lbs']) for (let w = 20; w < 1200; w += 7) {
  const p = M.planFor(w, u), st = M.stepOf(u); ok(p.every((x) => Math.abs(x / st - Math.round(x / st)) < 1e-9 && x >= M.barOf(u)) && p[0] < p[1] && p[1] < p[2], `${w} ${u}: ${p}`);
  if (w > 200) ok(M.toLbs(p[0], u) <= w * 0.9 + 1e-6 && Math.abs(M.toLbs(p[2], u) - w) < w * 0.05, `${w} ${u} near: ${p}`);
  // every way a lift can go: never lighter, the same after a miss, heavier after a good one
  for (let k = 0; k < 8; k++) { const t = []; for (let i = 0; i < 3; i++) { const x = M.nextTry(t, p[0], u), last = t.at(-1); ok(x > 0 && (!last || (last.ok ? x > last.w : x === last.w)), `${w} ${u} ${k}`); t.push({ w: x, ok: !!(k >> i & 1) }); } ok(M.nextTry(t, p[0], u) === null && (k === 0) === M.isOut(t), 'three, then over'); if (k === 7) ok(t.map((x) => x.w).join() === p.join(), 'all good is the plan'); }
}
ok(M.planFor(0, 'kg') === null && M.fit(1e9, 'kg') === 600, 'limits');
ok(M.maxOf([s(3, 'deadlift', [[400, 1]]), s(5, 'deadlift', [[300, 12]])], 'deadlift', NOW) === 400, 'few reps before many'); ok(Math.round(M.maxOf([s(3, 'deadlift', [[300, 10]])], 'deadlift', NOW)) === 400, 'many when there is nothing else');
ok(M.maxOf([s(300, 'deadlift', [[500, 1]]), s(3, 'deadlift', [[300, 5]])], 'deadlift', NOW) === 350, 'not from last year'); ok(M.maxOf([s(300, 'deadlift', [[500, 1]])], 'deadlift', NOW) === 500, 'unless that is all there is');
ok(M.maxOf([s(1, 'deadlift', [[500, 1, { warmup: true }], [500, 1, { completed: false }], [500, 1, { drop: true }], [500, 30]]), s(1, 'deadlift', [[500, 1]], { game: {} }), null, { date: 'x' }], 'deadlift', NOW) === 0, 'what does not count');
const m = { u: 'kg', lifts: M.LIFTS, open: { squat_bb: 150, bench_bb: 90, deadlift: 180 }, tries: { squat_bb: [{ w: 150, ok: true }, { w: 160, ok: false }, { w: 160, ok: true }], bench_bb: [{ w: 90, ok: true }], deadlift: [] }, at: 5 };
let r = M.resultOf(m); ok(r.total === 250 && !r.done && !r.out && !r.whole && r.any && M.upNow(m) === 'bench_bb', JSON.stringify(r)); m.tries.bench_bb = [1, 2, 3].map(() => ({ w: 90, ok: false })); r = M.resultOf(m); ok(r.out && !r.done && M.upNow(m) === 'deadlift', 'a lift with none');
ok(JSON.stringify(M.cleanMeet(m)) === JSON.stringify(m), JSON.stringify(M.cleanMeet(m)));
for (const x of [null, 5, [], 'x', {}, { lifts: ['x'] }, { lifts: 5 }]) ok(M.cleanMeet(x) === null, JSON.stringify(x));
const j = M.cleanMeet({ u: '"><img>', lifts: ['deadlift', '__proto__', 'deadlift'], open: { deadlift: 'abc' }, tries: { deadlift: [{ w: 100, ok: 1 }, null, { w: 1e9, ok: true }, { w: 90, ok: true }, {}, {}] }, at: 'x', w: -3 }); ok(j.u === 'lbs' && j.lifts.length === 1 && j.open.deadlift === 0 && j.tries.deadlift.length === 1 && j.tries.deadlift[0].ok === false && j.at === 0 && !('w' in j), JSON.stringify(j));
console.log(`${n - bad}/${n} checks`); process.exit(bad ? 1 : 0);
