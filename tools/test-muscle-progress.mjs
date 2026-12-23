// node tools/test-muscle-progress.mjs — weekly sets, strength, "feels sore".
import { weekSets, setTargets, weekProgress, strength, TRACKED, bandOf } from '../src/engine/muscle-progress.js';
import { recovery, freshSplit } from '../src/engine/recovery.js';
import { standardOneRm } from '../src/engine/overload.js';
import { EXERCISES } from '../src/data/exercises.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const NOW = new Date(2026, 5, 17, 18).getTime(), D = 864e5;
const S = (d, ...ex) => ({ date: new Date(NOW - d * D).toISOString(), exercises: ex.map(([exId, k, w = 100, reps = 8, o = {}]) => ({ exId, sets: Array.from({ length: k }, () => ({ completed: true, weight: w, reps, ...o })) })) });
const me = { weight: 185, level: 'intermediate', age: 30, sex: 'male', goals: ['build_muscle'] };

let w = weekSets([S(1, ['bench_bb', 4]), S(9, ['bench_bb', 4])], NOW - 3 * D);
ok(w.chest === 4 && w.triceps === 2, 'this week only, helpers half');
ok(weekSets([S(1, ['bench_bb', 4, 100, 8, { rir: 0 }])], 0).chest === 4, 'a set is a set, however hard');
ok(weekSets([S(1, ['bench_bb', 4, 100, 8, { warmup: true }])], 0).chest === undefined, 'warm-ups are not');
const t = setTargets(me, 4);
ok(TRACKED.every((id) => t[id][0] < t[id][1] && t[id][0] >= 3), 'ranges');
ok(setTargets({ ...me, level: 'beginner' }, 4).chest[1] <= t.chest[0] && setTargets({ ...me, level: 'advanced' }, 4).chest[0] > t.chest[0], 'by level');
ok(setTargets(me, 2).chest[0] < t.chest[0] && setTargets({ ...me, goals: ['lose_fat'] }, 4).chest[0] < t.chest[0], 'by days and goal');
const p = weekProgress({ sessions: [S(1, ['bench_bb', 12])], profile: me, days: 4, from: NOW - 3 * D });
ok(p.length === 10 && p.at(-1).id === 'chest' && p.at(-1).short === 0 && p[0].short === 1, 'furthest behind first');
ok(weekProgress({ sessions: null, profile: null, days: 3, from: 0 }).every((x) => x.done === 0), 'no data');

// strength
const at = (r, id = 'bench_bb') => [S(2, [id, 3, standardOneRm(id, me) * r, 1])];
for (const r of [0.62, 1, 1.35]) ok(Math.abs(strength({ sessions: at(r), profile: me }, NOW).overall - r * 50) <= 1, `standard × ${r}`);
ok(bandOf(31) === 'Novice' && bandOf(50) === 'Intermediate' && bandOf(68) === 'Advanced' && bandOf(5) === 'Beginner', 'bands');
ok(strength({ sessions: at(1), profile: { ...me, weight: null } }, NOW) === null && strength({ sessions: [], profile: me }, NOW) === null, 'no bodyweight or no sets: nothing');
ok(strength({ sessions: [S(2, ['pushup', 3, 0, 20])], profile: me }, NOW) === null, 'bodyweight sets say nothing here');
ok(strength({ sessions: [S(80, ['bench_bb', 3, 200, 5])], profile: me }, NOW) === null, 'old work fades out');
ok(strength({ sessions: [S(2, ['bench_bb', 3, 100, 25])], profile: me }, NOW) === null, 'high reps are not a strength test');
let s = strength({ sessions: [S(2, ['bench_bb', 1, 220, 1]), S(35, ['bench_bb', 1, 200, 1])], profile: me }, NOW);
ok(s.change === s.muscles[0].score - Math.round(200 / standardOneRm('bench_bb', me) * 50) && s.change > 0, 'change over four weeks');
s = strength({ sessions: [S(2, ['bench_bb', 1, 220, 1], ['curl_bb', 1, 30, 1]), S(35, ['bench_bb', 1, 220, 1])], profile: me }, NOW);
ok(s.change === 0, 'a new weak muscle does not read as a loss');
s = strength({ sessions: [S(2, ['legpress', 1, 900, 1], ['squat_bb', 1, 200, 1])], profile: me }, NOW);
ok(s.muscles.find((m) => m.id === 'quads').from.join() === 'squat_bb', 'free weights before machines');
ok(strength({ sessions: at(1), profile: { ...me, sex: 'female' } }, NOW).overall > 50, 'the same lift scores higher against a lighter standard');
ok(strength({ sessions: [S(1, ['bench_bb', 1, 1e6, 1])], profile: me }, NOW).overall <= 120, 'capped');
for (const id of Object.keys(EXERCISES)) { const v = standardOneRm(id, me); ok(v === null || (v > 0 && v < 1000), `standard ${id} ${v}`); }

// the person's own word
const R = (sessions, adjust) => Object.fromEntries(recovery({ sessions, exercises: EXERCISES, adjust }, NOW).map((x) => [x.id, x]));
const hard = [S(0.2, ['bench_bb', 6])];
ok(R(hard, {}).chest.pct < 40 && R(hard, { chest: { t: NOW, to: 'fresh' } }).chest.pct === 100, 'feels fresh clears it');
ok(R([], { chest: { t: NOW, to: 'sore' } }).chest.pct < 40 && R([], { chest: { t: NOW - 6 * D, to: 'sore' } }).chest.pct === 100, 'sore tires it, then fades');
ok(R([S(-0, ['bench_bb', 6])], { chest: { t: NOW - D, to: 'fresh' } }).chest.pct < 40, 'work after "fresh" counts');
ok(R(hard, { chest: { t: NOW, to: 'fresh' } }).chest.said === 'fresh' && R(hard, {}).triceps.said === null, 'and it is marked as theirs');
const rec = recovery({ sessions: [], exercises: EXERCISES }, NOW);
ok(freshSplit(rec, NOW, { back: 1, biceps: 1 }).id === 'pull' && freshSplit(rec, NOW, { quads: 1, hamstrings: 1, glutes: 1 }).id === 'legs', 'what is behind this week goes first');
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
