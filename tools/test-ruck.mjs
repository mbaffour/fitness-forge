// Walking with a pack: what comes next, what is counted as what. node tools/test-ruck.mjs
import { packOf, nextRuck, SOURCES, MOST } from '../src/engine/ruck.js';
import { pastList, bestsOf, mostDone, kindOf } from '../src/engine/past.js';
import { runSignal } from '../src/engine/working.js';
import { loads } from '../src/engine/recovery.js';
import { bests, bestKey, activityOf } from '../src/engine/run-tracker.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const NOW = new Date(2026, 11, 24, 15).getTime(), D = 864e5, MI = 1609.344, near = (a, b, e = 0.01) => Math.abs(a - b) < e;
for (const [v, w] of [[20, 20], ['30', 30], [0, 0], [-5, 0], [1e9, 0], [MOST, MOST], [NaN, 0], [null, 0], ['<b>', 0], [22.046226, 22.05]]) ok(packOf({ pack: v }) === w, `pack ${v}`);
ok(packOf(null) === 0, 'nothing'); ok(SOURCES.every(([t, u]) => t && u.startsWith('https://')), 'sources');

const r = (ago, pack, mi, hard = false) => ({ t: NOW - ago * D, pack, distM: mi * MI, hard }), next = (l, o = {}) => nextRuck(l, { now: NOW, step: 2.5, ...o });
ok(next([]) === null && next([r(3, 0, 2)]) === null && nextRuck(null) === null, 'none yet');
let x = next([r(8, 20, 3)]); ok(x.next.how === 'more' && x.next.pack === 22.5 && near(x.next.distM / MI, 3.3) && !x.soon, JSON.stringify(x));
ok(next([r(8, 50, 3)]).next.pack === 55, 'a tenth of fifty'); ok(next([r(8, 10, 2)]).next.pack === 12.5, 'never less than a step');
ok(next([r(2, 20, 3)]).soon && !next([r(7, 20, 3)]).soon, 'a week between');
ok(next([r(8, 30, 5), r(16, 20, 3)]).both && next([r(8, 30, 5), r(16, 20, 3)]).next.how === 'same', 'both at once');
ok(!next([r(8, 30, 3), r(16, 20, 3)]).both && !next([r(8, 20, 5), r(16, 20, 3)]).both, 'one at a time is fine');
ok(next([r(8, 20, 3, true)]).next.how === 'same', 'hard'); ok(next([r(50, 20, 3)]).next.how === 'less', 'long ago');
ok(next([1, 8, 15, 22, 28].map((d) => r(d, 20, 3))).often && !next([1, 8, 15, 22].map((d) => r(d, 20, 3))).often, 'more than four in a month');
ok(next([r(-3, 50, 9), r(8, 20, 3)]).last.pack === 20, 'not one from the future'); ok(next([r(8, 20, 0)]).next.distM === 0, 'no distance');
// Never both, never more than a step or a tenth, whatever is there.
for (let i = 0; i < 400; i++) { const l = Array.from({ length: 1 + i % 5 }, (_, k) => r(1 + k * (3 + i % 9), 5 + (i * 7 + k * 13) % 80, 1 + (i + k) % 9)), y = next(l); ok(y.next.how !== 'more' || (y.next.pack - y.last.pack <= Math.max(2.5, y.last.pack * 0.1 + 1.25) + 0.01), `step ${i}`); }

// A walk where walks are counted, a thing of its own where they are compared.
const e = (i, ago, o = {}) => ({ id: i, date: new Date(NOW - ago * D).toISOString(), type: 'walk', activity: 'ruck', distM: 3 * MI, timeSec: 3000, source: 'gps', pack: 20, ...o });
const st = { cardioLog: [e(1, 3), e(2, 10, { pack: 35 }), e(3, 4, { activity: 'walk', pack: 99 }), e(4, 5, { activity: 'hike', type: 'hike', pack: 15 })], activityLog: [{ id: 9, date: '2026-12-01', type: 'Custom', notes: 'Rucking · hot', durationMin: 50 }, { id: 10, date: '2026-12-02', type: 'Custom', notes: 'Trucking', durationMin: 50 }] };
const l = pastList(st), by = (id) => l.find((q) => q.id === id);
ok(by(1).kind === 'walk' && by(1).key === 'ruck' && by(1).what === 'Ruck' && by(1).pack === 20, JSON.stringify(by(1)).slice(0, 200)); ok(by(3).key === 'walk' && by(3).pack === 0, 'a walk has none');
ok(by(4).key === 'hike' && by(4).pack === 15, 'a hike may have one'); ok(by(9).key === 'ruck' && by(9).what === 'Ruck', 'written down by name before'); ok(by(10).key === '~trucking', 'not that one');
ok(kindOf(st.cardioLog[0]) === 'walk' && mostDone(l)[0].key === 'ruck' && mostDone(l)[0].n === 3, 'kinds'); ok(bestsOf(l).find((g) => g.key === 'ruck').pack.pack === 35, 'heaviest');
const b = bests([e(1, 3, { goalDone: true, goal: { kind: 'distance', id: '1mi' }, timeSec: 900 })]); ok(b[bestKey('1mi', 'gps', 'ruck')]?.sec === 900 && !b[bestKey('1mi', 'gps', 'walk')], 'its own best'); ok(activityOf('ruck').type === 'walk', 'kept as a walk');

// Heavier is better, and pace is only held against the same weight.
const s = (ago, pack, pace = 0.6) => ({ t: NOW - ago * D, sec: 3 * MI * pace, distM: 3 * MI, pack });
let q = runSignal([...[56, 49, 42, 35].map((d) => s(d, 20, 0.55)), ...[28, 21, 14, 7].map((d) => s(d, 35, 0.7))], { now: NOW }); ok(q.better[0] === 'pack' && q.pack.was === 20 && q.pack.now === 35 && !q.better.includes('pace'), JSON.stringify(q.better)); ok(Math.abs(q.pace.now - q.pace.was) < 0.02, 'a slower heavy one is not a slower pace');
q = runSignal([56, 49, 42, 35, 28, 21, 14, 7].map((d, i) => s(d, 20, 0.6 - i * 0.01)), { now: NOW }); ok(q.better.includes('pace') && !q.better.includes('pack'), 'the same weight, faster');
q = runSignal([56, 42, 28, 14].map((d) => s(d, 0)), { now: NOW }); ok(q && q.pack === null, 'walks have none');

const load = (o) => loads({ cardioLog: [e(1, 1, { durationMinutes: 60, ...o })] })[0]?.load || {};
ok(load({}).quads > 0 && load({}).lower_back > 0 && !load({ activity: 'walk' }).quads, 'it tires what a walk does not'); ok(load({ pack: 50 }).quads > load({ pack: 10 }).quads, 'heavier, more'); ok(load({ pack: 1e6 }).quads === load({ pack: 0 }).quads, 'nonsense');
console.log(bad ? `${bad} of ${n} failed` : `${n}/${n} ok`); process.exit(bad ? 1 : 0);
