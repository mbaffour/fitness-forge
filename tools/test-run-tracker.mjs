// Unit tests for the run tracker engine.
//   node tools/test-run-tracker.mjs
import * as R from '../src/engine/run-tracker.js';

let n = 0, failed = 0;
const eq = (name, got, want) => { n++; const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { failed++; console.error(`✗ ${name}\n    got  ${JSON.stringify(got)}\n    want ${JSON.stringify(want)}`); } };
const near = (name, got, want, tol) => { n++; if (!(Math.abs(got - want) <= tol)) { failed++; console.error(`✗ ${name}: got ${got}, want ${want} ±${tol}`); } };

// A deterministic pseudo-random walk, so tests are repeatable.
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const M_PER_DEG_LAT = 111194.9;
const T0 = Date.parse('2026-12-01T07:00:00Z');

// ── Geometry ──
near('haversine 1° latitude', R.haversine({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }), 111195, 2);
near('haversine 400 m north', R.haversine({ lat: 40, lon: -75 }, { lat: 40 + 400 / M_PER_DEG_LAT, lon: -75 }), 400, 0.1);

// ── A GPS mile run due north at 3.5 m/s with ±4 m noise, one fix per second ──
function gpsRun({ speed = 3.5, noise = 4, acc = 6, metres = 1700, goal = { kind: 'distance', m: R.M_PER_MI, id: '1mi' }, glitchAt = null } = {}) {
  const run = R.createRun({ source: 'gps', goal, splitM: R.M_PER_MI / 4, now: T0 });
  const evs = [];
  for (let s = 0; s * speed <= metres; s++) {
    let north = s * speed + (rnd() - 0.5) * 2 * noise, east = (rnd() - 0.5) * 2 * noise;
    if (glitchAt === s) north += 300;                            // a 300 m GPS jump
    evs.push(...R.addFix(run, { lat: 40 + north / M_PER_DEG_LAT, lon: -75 + east / (M_PER_DEG_LAT * Math.cos(40 * Math.PI / 180)), acc, t: T0 + s * 1000 }));
  }
  return { run, evs };
}
const g = gpsRun();
const fin = g.evs.find((e) => e.type === 'finish');
// Phone GPS is an estimate: with ±4 m scatter the mile must land within 2.5%.
near('GPS mile: finish time ≈ 1609 / 3.5 s (within 2.5%)', fin.e, R.M_PER_MI / 3.5, 0.025 * R.M_PER_MI / 3.5);
eq('GPS mile: four quarter splits before the finish', g.evs.filter((e) => e.type === 'split').map((e) => e.n), [1, 2, 3, 4]);
near('GPS mile: quarter splits ≈ 115 s each', R.splitTimes(g.run)[1], (R.M_PER_MI / 4) / 3.5, 8);
eq('GPS: result marks the goal done at exactly 1 mile', [R.result(g.run).distM, R.result(g.run).goalDone], [1609.3, true]);
eq('GPS: fixes after the finish are ignored', R.addFix(g.run, { lat: 41, lon: -75, acc: 5, t: T0 + 900000 }).length, 0);

// Standing still for 5 minutes with a wandering fix must add (almost) nothing.
{
  const run = R.createRun({ source: 'gps', goal: { kind: 'open' }, now: T0 });
  for (let s = 0; s < 300; s++) R.addFix(run, { lat: 40 + ((rnd() - 0.5) * 8) / M_PER_DEG_LAT, lon: -75 + ((rnd() - 0.5) * 8) / 85000, acc: 8, t: T0 + s * 1000 });
  near('standing still: under 10 m in 5 min', run.dist, 0, 10);
}
// A 300 m jump is rejected rather than added.
{
  const a = gpsRun({ metres: 800, goal: { kind: 'open' } });
  seed = 7; const b = gpsRun({ metres: 800, goal: { kind: 'open' }, glitchAt: 100 });
  near('GPS jump rejected', b.run.dist, a.run.dist, 30);
  eq('jump counted', b.run.fixes.jump > 0, true);
}
// Poor-accuracy fixes are skipped.
{
  const run = R.createRun({ source: 'gps', goal: { kind: 'open' }, now: T0 });
  R.addFix(run, { lat: 40, lon: -75, acc: 5, t: T0 });
  R.addFix(run, { lat: 40 + 200 / M_PER_DEG_LAT, lon: -75, acc: 80, t: T0 + 60000 });
  eq('80 m accuracy fix ignored', [run.dist, run.fixes.poor], [0, 1]);
}
// Pause: distance covered while paused does not count, elapsed time stops.
{
  const run = R.createRun({ source: 'gps', goal: { kind: 'open' }, now: T0 });
  const at = (m, s) => R.addFix(run, { lat: 40 + m / M_PER_DEG_LAT, lon: -75, acc: 5, t: T0 + s * 1000 });
  at(0, 0); at(100, 30);
  R.pause(run, T0 + 30000);
  at(500, 120);                                                 // walked off while paused
  R.resume(run, T0 + 150000);
  at(510, 152); at(610, 182);
  near('pause: distance excludes the paused stretch', run.dist, 200, 1);
  near('pause: elapsed excludes the paused time', R.elapsed(run, T0 + 182000), 62, 0.01);
}

// Accuracy envelope across noise levels and a 400 m track's curves: the
// numbers the filter was tuned against, kept as a regression guard.
for (const [noise, acc, speed, curve, tol] of [[2, 4, 3.5, 0, 1.5], [4, 6, 3.5, 0, 2.5], [8, 10, 3.0, 0, 4.5], [4, 6, 3.5, 1, 3.5], [4, 6, 2.0, 1, 3.5]]) {
  const errs = [];
  for (let trial = 0; trial < 5; trial++) {
    seed = 11 + trial * 97;
    const run = R.createRun({ source: 'gps', goal: { kind: 'distance', m: R.M_PER_MI }, now: 0 });
    let f = null;
    for (let s2 = 0; s2 < 2000 && !f; s2++) {
      const dist = s2 * speed; const rr = 63.66;
      let N = curve ? rr * Math.sin(dist / rr) : dist, E = curve ? rr * (1 - Math.cos(dist / rr)) : 0;
      N += (rnd() - 0.5) * 2 * noise; E += (rnd() - 0.5) * 2 * noise;
      f = R.addFix(run, { lat: 40 + N / M_PER_DEG_LAT, lon: -75 + E / (M_PER_DEG_LAT * Math.cos(40 * Math.PI / 180)), acc, t: s2 * 1000 }).find((x) => x.type === 'finish');
    }
    const truth = R.M_PER_MI / speed;
    errs.push(Math.abs(truth - f.e) / truth * 100);
  }
  near(`GPS error ±${noise} m${curve ? ' on a track' : ''} @ ${speed} m/s within ${tol}%`, errs.reduce((a, b) => a + b, 0) / errs.length, 0, tol);
}

// ── Time goal ──
{
  const run = R.createRun({ source: 'gps', goal: { kind: 'time', sec: 600 }, now: T0 });
  eq('time goal not yet', R.checkTime(run, T0 + 599000).length, 0);
  eq('time goal ends at 10:00 exactly', R.checkTime(run, T0 + 603000)[0].e, 600);
}

// ── Track laps ──
{
  const run = R.createRun({ source: 'track', goal: { kind: 'distance', m: 1600, id: '1600m' }, splitM: 400, lapM: 400, now: T0 });
  let ev = [];
  for (const s of [92, 186, 281, 372]) ev = R.lap(run, T0 + s * 1000);
  eq('track 1600 m: finishes on the 4th lap tap', [run.finish?.e, run.finish?.d], [372, 1600]);
  eq('track lap splits', R.splitTimes(run), [92, 94, 95, 91]);
}
eq('a mile on a 400 m track is 4 laps + 9.3 m', R.trackPlan(R.M_PER_MI, 400), { laps: 4, extra: 9.3 });
{
  const run = R.createRun({ source: 'track', goal: { kind: 'distance', m: R.M_PER_MI, id: '1mi' }, splitM: 400, lapM: 400, now: T0 });
  for (const s of [90, 180, 270, 360]) R.lap(run, T0 + s * 1000);
  eq('track mile: 4 laps is not yet a mile', run.finish, null);
  R.finishNow(run, T0 + 362500);
  eq('track mile: tapping Finish at the mark credits the mile', [run.finish.e, run.finish.d], [362.5, R.M_PER_MI]);
}

// ── Treadmill ──
{
  const mph = (x) => (x * R.M_PER_MI) / 3600;
  const run = R.createRun({ source: 'treadmill', goal: { kind: 'distance', m: R.M_PER_MI, id: '1mi' }, splitM: R.M_PER_MI / 4, speedMps: mph(7.5), now: T0 });
  R.treadmillTick(run, T0 + 240000);
  near('treadmill: 4 min at 7.5 mph = 0.5 mi', run.dist, R.M_PER_MI / 2, 0.5);
  R.setSpeed(run, mph(10), T0 + 240000);
  const ev = R.treadmillTick(run, T0 + 420000);
  near('treadmill: speed change → mile at 4:00 + 0.5 mi @ 10 mph = 7:00', ev.find((e) => e.type === 'finish').e, 420, 0.01);
  near('treadmill pace = belt speed', 1 / R.currentPace(run, T0 + 420000), mph(10), 1e-9);
}

// ── Pace + target ──
{
  const run = R.createRun({ source: 'gps', goal: { kind: 'open' }, now: T0 });
  for (let s = 0; s <= 60; s++) R.addFix(run, { lat: 40 + (s * 3) / M_PER_DEG_LAT, lon: -75, acc: 4, t: T0 + s * 1000 });
  near('current pace 3 m/s', 1 / R.currentPace(run, T0 + 60000), 3, 0.05);
  near('behind a faster target pace', R.vsTarget(run, T0 + 60000, 1 / 3.2), run.dist / 3.2 - 60, 1e-9);
  eq('…and the sign says behind', R.vsTarget(run, T0 + 60000, 1 / 3.2) < 0, true);
  eq('no pace when barely moving', R.currentPace(R.createRun({ source: 'gps', goal: { kind: 'open' }, now: T0 }), T0), null);
}

// ── Route ──
{
  const pts = Array.from({ length: 400 }, (_, i) => [40 + (i * 4) / M_PER_DEG_LAT, -75 + Math.sin(i / 40) * 0.001]);
  const s = R.simplify(pts, 5, 250);
  eq('simplify keeps the ends', [s[0][0], s.at(-1)[0]], [Math.round(pts[0][0] * 1e5) / 1e5, Math.round(pts.at(-1)[0] * 1e5) / 1e5]);
  eq('simplify bounds the size', s.length <= 250 && s.length >= 10, true);
  const path = R.routePath(s, 300, 180);
  eq('route path is drawable', /^M[\d.]+ [\d.]+ L/.test(path.d), true);
  eq('route path ignores junk points', R.routePath([[1, 2], ['x', 3], [1.001, 2.001]]).d.split('L').length, 2);
  eq('one point → nothing to draw', R.routePath([[1, 2]]), null);
}

// ── Bests ──
{
  const entries = [
    { id: 1, goal: { kind: 'distance', id: '1mi' }, goalDone: true, timeSec: 470, source: 'gps', date: 'a' },
    { id: 2, goal: { kind: 'distance', id: '1mi' }, goalDone: true, timeSec: 455, source: 'gps', date: 'b' },
    { id: 3, goal: { kind: 'distance', id: '1mi' }, goalDone: false, timeSec: 300, source: 'gps', date: 'c' },
    { id: 4, goal: { kind: 'distance', id: '1mi' }, goalDone: true, timeSec: 440, source: 'treadmill', date: 'd' },
  ];
  const b = R.bests(entries);
  eq('best GPS mile ignores unfinished runs', b['1mi:gps'].sec, 455);
  eq('treadmill bests kept apart', b['1mi:treadmill'].sec, 440);
}
eq('splits: quarter-mile for a mile (imperial)', R.splitFor({ kind: 'distance', m: R.M_PER_MI }, true), R.M_PER_MI / 4);
eq('splits: 500 m for a 3k-or-less (metric)', R.splitFor({ kind: 'distance', m: 3000 }, false), 500);
eq('splits: 100 m for a 400', R.splitFor({ kind: 'distance', m: 400 }, true), 100);

console.log(failed ? `\n${failed} of ${n} FAILED` : `all ${n} passed`);
process.exit(failed ? 1 : 0);
