// node tools/test-past.mjs
import { pastList, mostDone, byWeek, bestsOf, byMonth, cleanRoute, areasOf, routeAt } from '../src/engine/past.js';
import { fitView, fitRoutes, toBox } from '../src/engine/run-tracker.js';
import { newWorkouts } from '../src/engine/health-import.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const L = pastList({ cardioLog: [
  { id: 1, date: '2026-12-20T18:00:00Z', type: 'bike', activity: 'ride', source: 'gps', timeSec: 3600, distM: 30000 },
  { id: 2, date: '2026-12-22T18:00:00Z', type: 'swim', durationMinutes: 30, distanceMiles: 1 }, null, { id: 3 }, { id: 4, date: 'x' }, { id: 5, date: '2026-11-02T10:00:00Z', type: 'constructor', timeSec: 'a', distM: -4 }],
  activityLog: [{ id: 6, date: '2026-12-21', type: 'Soccer', durationMin: 90 }, { id: 7, date: '2026-12-21', type: 'Walking', durationMin: 20, distance: 1 }, { id: 8, date: '2026-12-01', type: 'Custom', notes: 'Rugby · wet', durationMin: 80 }, { id: 9, date: 'bad' }] });
ok(L.map((x) => x.id).join() === '2,6,7,1,8,5', 'both logs, newest first, broken ones out: ' + L.map((x) => x.id)); const by = (id) => L.find((x) => x.id === id);
ok(by(1).kind === 'ride' && by(1).tracked && by(1).name === 'Ride' && by(1).distM === 30000, 'a tracked ride'); ok(by(2).kind === 'other' && by(2).name === 'Swim' && by(2).sec === 1800 && Math.round(by(2).distM) === 1609, 'a swim typed in');
ok(by(6).name === 'Soccer' && by(6).kind === 'other' && !by(6).timed && by(7).kind === 'walk' && by(8).name === 'Rugby', 'sports and custom'); ok(by(5).kind === 'other' && by(5).sec === 0 && by(5).distM === 0, 'odd values');
ok(pastList().length === 0 && pastList({ cardioLog: {}, activityLog: null }).length === 0, 'nothing'); const m = byMonth(L); ok(m.length === 2 && m[0].items.length === 5 && Math.round(m[0].distM) === 33219, 'months: ' + m.map((x) => x.distM));
ok(by(2).key === 'swim' && by(6).key === 'Soccer' && by(8).key === '~rugby' && by(7).key === 'walk' && by(5).key === '~constructor', 'what it was'); ok(!by(2).exact && pastList({ cardioLog: [{ id: 1, date: '2026-12-22T18:00:00Z', type: 'run', durationMinutes: 26.5 }] })[0].exact, 'half a minute is said');
const S7 = (id, date, type, o = {}) => ({ id, date, type, durationMin: 30, ...o }), Q = pastList({ activityLog: [S7(1, '2026-12-24', 'Yoga'), S7(2, '2026-12-20', 'Soccer', { durationMin: 90 }), S7(3, '2026-12-21', 'Running', { distance: 3 }), S7(4, '2026-12-13', 'Running', { distance: 5 }), S7(5, '2026-12-01', 'Soccer')] });
ok(mostDone(Q).map((g) => g.key).join() === 'run,Soccer,Yoga' && mostDone([]).length === 0, 'most often first, then the latest'); const wk = byWeek(Q, new Date('2026-12-24T15:00').getTime(), 4);
ok(new Date(wk[0].t).getDay() === 1 && wk.map((w) => w.count).join() === '0,1,0,1' && Math.round(wk[3].distM / 1609.344) === 3 && byWeek(Q, new Date('2026-12-27T23:00').getTime(), 4)[3].count === 1, 'weeks are Monday to Sunday: ' + wk.map((w) => w.count)); const bo = bestsOf(Q); ok(bo.length === 2 && bo[0].far.id === 4 && bo[1].long.id === 2 && !bo[1].far, 'bests');
const R = (la, lo, k = 40) => Array.from({ length: k }, (_, i) => [la + 0.01 * Math.sin(i / 6), lo + 0.01 * Math.cos(i / 6), i * 10, i * 30, 5]);
ok(cleanRoute(R(40, -75)).length === 40 && cleanRoute([[1, 2]]) === null && cleanRoute('x') === null && cleanRoute([['<img>', 1], [1, 2, '<b>', NaN], [91, 0], [3, 4]]).flat().every((v) => typeof v === 'number' && Number.isFinite(v)), 'routes rebuilt from numbers');
ok(cleanRoute(Array.from({ length: 9000 }, () => [1, 2])).length === 2000, 'bounded');
const A = areasOf([{ route: R(40, -75) }, { route: R(51.5, 0) }, { route: R(40.1, -75) }]); ok(A.length === 2 && A[0].items.length === 2, 'two places');
const rs = [R(40, -75), R(40.05, -75)], v = fitView(rs.flat(), 360, 280), p = toBox(v, 360, 280, ...rs[1][7]); ok(routeAt(rs, v, 360, 280, p[0] + 3, p[1]) === 1 && routeAt(rs, v, 360, 280, -500, -500) === -1, 'tap finds its line');
const many = Array.from({ length: 1200 }, (_, i) => R(40 + i / 9000, -75, 300)); ok(fitView(many.flat(), 360, 280).z > 5 && fitRoutes(many, 0, 0, 300, 150).length === 1200, 'years of routes fit without running out of room');
const W = { log: 'cardio', type: 'run', activity: 'run', start: Date.parse('2026-12-20T18:00:00Z'), sec: 1500, distM: 5000 }, E = { id: 77, date: '2026-12-20T18:00:10Z', type: 'run', source: 'gps', timeSec: 1490, distM: 5010 };
const hit = (e) => { const w = { ...W }, r = newWorkouts([w], { cardioLog: [e] }); return [r.fresh.length, r.dupes.length, w.hit]; };
ok(hit(E).join() === '0,1,77', 'one here without its map is named'); ok(hit({ ...E, route: R(1, 1) }).join() === '0,1,' && hit({ ...E, routeKept: true }).join() === '0,1,', 'one with its map is not');
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
