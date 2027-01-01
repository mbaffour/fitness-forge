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


// ── Treadmill: calibration + incline ──
{
  const mph = (v) => v * R.M_PER_MI / 3600;
  // A mile at 6 mph that the console over-reads: the app follows the console
  // (1 mi in 10:00); the machine's display afterwards said 0.95 mi.
  const run = R.createRun({ source: 'treadmill', goal: { kind: 'distance', m: R.M_PER_MI, id: '1mi' }, splitM: R.M_PER_MI / 4, speedMps: mph(6), incline: 2, now: T0 });
  const ev = R.treadmillTick(run, T0 + 600000);
  near('treadmill: 6 mph mile in 10:00', ev.find((e) => e.type === 'finish').e, 600, 0.01);
  near('treadmill: 1 mi at 2% climbs ≈ 32.2 m', R.climbM(run), R.M_PER_MI * 0.02 / Math.sqrt(1.0004), 0.1);
  const c = R.calibrate(run, 0.95 * R.M_PER_MI);
  near('calibrate: factor = 0.95', c.k, 0.95, 1e-9);
  const r = R.result(run);
  eq('calibrate short of the goal: not a mile, time unchanged', [r.goalDone, r.sec, r.distM], [false, 600, Math.round(0.95 * R.M_PER_MI * 10) / 10]);
  eq('calibrate: splits recomputed — three quarters fit in 0.95 mi', run.splits.length, 3);
  near('calibrate: each quarter now 157.9 s', R.splitTimes(run)[0], 150 / 0.95, 0.1);
  near('calibrate: climb scales with distance', R.climbM(run), 0.95 * R.M_PER_MI * 0.02 / Math.sqrt(1.0004), 0.1);
  // The machine said 1.05 mi instead: the mile was reached earlier.
  R.calibrate(run, 1.05 * R.M_PER_MI);
  const r2 = R.result(run);
  eq('re-calibrate long: the goal is credited at its crossing', [r2.goalDone, r2.distM], [true, 1609.3]);
  near('re-calibrate long: mile at 600 / 1.05 s', r2.sec, 600 / 1.05, 0.1);
  eq('re-calibrate long: four quarter splits', run.splits.length, 4);
  R.calibrate(run, R.M_PER_MI);
  eq('entering the original reading undoes it', [run.cal, R.result(run).sec, run.splits.length], [null, 600, 4]);
  eq('a reading 3× off is refused', R.calibrate(run, 3 * R.M_PER_MI), null);
  eq('calibration is treadmill-only', R.calibrate(R.createRun({ source: 'gps', now: T0 }), 1000), null);
}
{
  const mph = (v) => v * R.M_PER_MI / 3600;
  // Speed and incline changes across a pause, replayed exactly.
  const run = R.createRun({ source: 'treadmill', goal: { kind: 'open' }, speedMps: mph(6), now: T0 });
  R.setIncline(run, 5, T0 + 60000);                 // 0.1 mi flat, then 5%
  R.pause(run, T0 + 120000);
  R.treadmillTick(run, T0 + 300000);                // paused: nothing
  R.resume(run, T0 + 300000);
  R.setSpeed(run, mph(12), T0 + 360000);            // after 60 s more of running
  R.treadmillTick(run, T0 + 390000);
  // running: 60 s @6 (0.1 mi) + 120 s @6 (0.2 mi) + 30 s @12 (0.1 mi) = 0.4 mi
  near('treadmill: pause adds nothing, changes integrate', run.dist, 0.4 * R.M_PER_MI, 0.01);
  R.finishNow(run, T0 + 390000);
  near('treadmill: climb only on the 5% stretch', R.climbM(run), 0.3 * R.M_PER_MI * 0.05 / Math.sqrt(1.0025), 0.1);
  eq('incline is clamped to the machine range', (R.setIncline(run, 99, T0 + 391000), run.incline), 40);
  eq('belt log keeps every change once', run.belt.length, 3);
}
{
  // A draft from before the belt log: rebuilt so the distance is kept.
  const run = R.createRun({ source: 'treadmill', goal: { kind: 'open' }, speedMps: 3, now: T0 });
  delete run.belt; run.speed = { mps: 4, since: 100, base: 250 };
  near('old draft: belt rebuilt through the distance it had', R.beltAt(run, 100).d, 250, 1e-9);
  near('old draft: then the current speed', R.beltAt(run, 110).d, 290, 1e-9);
}

// ── Route points carry time, distance, altitude ──
{
  const run = R.createRun({ source: 'gps', goal: { kind: 'open' }, now: T0 });
  for (let s = 0; s <= 120; s++) R.addFix(run, { lat: 40 + (s * 3) / M_PER_DEG_LAT, lon: -75, acc: 5, alt: 100 + s / 10, t: T0 + s * 1000 });
  const p = run.route[run.route.length - 1];
  eq('route point = [lat, lon, e, d, alt]', p.length, 5);
  near('route point time is elapsed seconds', p[2], 120, 2);
  near('route point distance follows the run', p[3], run.dist, 1);
  const sp = R.simplify(run.route, 3, 300);
  eq('simplify keeps time / distance / altitude', sp[sp.length - 1].slice(2), p.slice(2));
}

// ── Map tiles ──
{
  // Tile maths against a known answer: z=10 tile of central London.
  const [x, y] = R.worldXY(51.5074, -0.1278, 10);
  eq('mercator: London z10 tile', [Math.floor(x / 256), Math.floor(y / 256)], [511, 340]);
  const route = Array.from({ length: 50 }, (_, i) => [40 + i * 0.0002, -75 + i * 0.0001]);   // ~1.1 km
  const v = R.fitView(route, 360, 260, 24);
  const P = route.map((p) => R.toBox(v, 360, 260, p[0], p[1]));
  eq('fit: whole route inside the padded box', P.every(([px, py]) => px >= 24 - 0.5 && px <= 336.5 && py >= 23.5 && py <= 236.5), true);
  const v2 = { ...v, z: v.z + 1, cx: v.cx * 2, cy: v.cy * 2 };
  eq('fit: one zoom closer would not fit', route.map((p) => R.toBox(v2, 360, 260, p[0], p[1])).every(([px, py]) => px >= 24 && px <= 336 && py >= 24 && py <= 236), false);
  const tiles = R.tileGrid(v, 360, 260);
  eq('grid: tiles cover the box', tiles.every((t) => t.left > -256 && t.left < 360 && t.top > -256 && t.top < 260) && tiles.length >= 4 && tiles.length <= 9, true);
  eq('grid: tile URL is the policy one', R.tileURL(tiles[0]).startsWith('https://tile.openstreetmap.org/' + v.z + '/'), true);
  eq('grid: wraps across the antimeridian', R.tileGrid({ z: 2, cx: 10, cy: 512 }, 200, 100).map((t) => t.x).sort(), [0, 0, 3, 3]);
  eq('grid: nothing above the pole', R.tileGrid({ z: 3, cx: 1000, cy: 20 }, 100, 100).every((t) => t.y >= 0), true);
  const z = R.zoomView(v, 1);
  eq('zoom in keeps the centre', [z.z, Math.round(z.cx), Math.round(z.cy)], [v.z + 1, Math.round(v.cx * 2), Math.round(v.cy * 2)]);
  eq('zoom is capped', R.zoomView({ z: 19, cx: 1, cy: 1 }, 1).z, 19);
  eq('clamp: centre stays on the map', R.clampView({ z: 2, cx: -10, cy: -500 }, 200).cy, 100);
  const marks = R.distanceMarks([[40, -75, 0, 0], [40.01, -75, 100, 1112], [40.02, -75, 200, 2224]], 1000);
  eq('marks: one per kilometre', marks.map((m) => m.n), [1, 2]);
  near('marks: interpolated position', marks[0].lat, 40 + 0.01 * 1000 / 1112, 1e-6);
  eq('marks: none for routes without distances', R.distanceMarks([[40, -75], [40.01, -75]], 1000), []);
}

// ── Export ──
{
  const route = [[40, -75, 0, 0, 12.5], [40.001, -75, 40, 111, 13], [40.002, -75, 80.5, 222, 13.4], [40.003, -75, 120, 333]];
  const rec = { name: 'Morning <1 mile> & "fast"', startMs: T0, sec: 118, distM: 330, source: 'gps', route, splits: [60, 58], splitM: 165, notes: 'felt good' };
  const gpx = R.toGPX(rec);
  eq('GPX: one trkpt per point', (gpx.match(/<trkpt /g) || []).length, 4);
  eq('GPX: point times are start + elapsed', gpx.includes('<time>2026-12-01T07:01:20.500Z</time>'), true);
  eq('GPX: elevation when known', [gpx.includes('<ele>12.5</ele>'), (gpx.match(/<ele>/g) || []).length], [true, 3]);
  eq('GPX: names are escaped', gpx.includes('Morning &lt;1 mile&gt; &amp; &quot;fast&quot;') && !gpx.includes('<1 mile>'), true);
  eq('GPX: needs a route', R.toGPX({ ...rec, route: [] }), null);
  const tcx = R.toTCX(rec);
  eq('TCX: one lap per split', (tcx.match(/<Lap /g) || []).length, 2);
  eq('TCX: lap distances sum to the run', [...tcx.matchAll(/<Lap[\s\S]*?<DistanceMeters>([\d.]+)<\/DistanceMeters>/g)].reduce((a, m) => a + +m[1], 0), 330);
  eq('TCX: last fix after the finish is pinned to it', tcx.includes('<Time>2026-12-01T07:01:58Z</Time>') && !tcx.includes('07:02:00Z'), true);
  eq('TCX: every trackpoint carries a position', (tcx.match(/<Position>/g) || []).length, (tcx.match(/<Trackpoint>/g) || []).length);
  eq('TCX: lap 2 starts on the route at its distance (165 m)', /<Lap StartTime="2026-12-01T07:01:00Z">[\s\S]*?<LatitudeDegrees>40\.001486<\/LatitudeDegrees>/.test(tcx), true);
  {
    // Sparse route (a straight road): every lap still has a placed point.
    const sparse = R.toTCX({ name: 'x', startMs: T0, sec: 400, distM: 1600, source: 'gps', route: [[40, -75, 0, 0], [40 + 1600 / M_PER_DEG_LAT, -75, 400, 1600]], splits: [100, 100, 100, 100], splitM: 400 });
    eq('TCX sparse route: four laps, each with a positioned start', [(sparse.match(/<Lap /g) || []).length, (sparse.match(/<Position>/g) || []).length], [4, 5]);
  }
  const tm = R.toTCX({ name: 'Treadmill', startMs: T0, sec: 600, distM: R.M_PER_MI, source: 'treadmill', route: [], splits: [150, 150, 150, 150], splitM: R.M_PER_MI / 4 });
  eq('TCX treadmill: four laps, no positions', [(tm.match(/<Lap /g) || []).length, tm.includes('<Position>')], [4, false]);
  eq('TCX treadmill: final distance is the mile', tm.includes('<DistanceMeters>1609.3</DistanceMeters></Trackpoint>'), true);
  const part = R.toTCX({ name: 'x', startMs: T0, sec: 200, distM: 500, source: 'track', splits: [80, 80], splitM: 200 });
  eq('TCX: a partial last lap', [...part.matchAll(/<TotalTimeSeconds>([\d.]+)/g)].map((m) => +m[1]), [80, 80, 40]);
  eq('TCX: well-formed root', /^<\?xml[\s\S]*<\/TrainingCenterDatabase>\n$/.test(tm), true);
  const e = { date: '2026-12-01T07:00:00.000Z', timeSec: 600, distanceMiles: 1, distM: 1609.344, source: 'treadmill', splits: [150, 150, 150, 150], splitM: 402.336 };
  eq('record from a Cardio entry', [R.recordFromEntry(e, 'Run').distM, R.recordFromEntry(e).sec], [1609.344, 600]);
  eq('record needs a start and a time', R.recordFromEntry({ date: 'nope', timeSec: 5 }), null);
  eq('file name from local start time', /^fitness-forge-run-2026-12-01-\d{4}\.gpx$/.test(R.exportName(T0, 'gpx')), true);
}


// ── Activities: walk, hike, ride ──
{
  // GPS accuracy at walking and cycling speeds (the filter was tuned on runs).
  const sim = (activity, speed, metres, noise = 4, curve = false) => {
    const run = R.createRun({ source: 'gps', activity, goal: { kind: 'open' }, now: T0 });
    let n0 = 0, e0 = 0, h = 0, dist = 0;
    for (let s = 1; dist < metres; s++) {
      if (curve) h += 0.02;                                    // a long gentle bend
      n0 += speed * Math.cos(h); e0 += speed * Math.sin(h); dist += speed;
      R.addFix(run, { lat: 40 + (n0 + (rnd() - 0.5) * 2 * noise) / M_PER_DEG_LAT, lon: -75 + (e0 + (rnd() - 0.5) * 2 * noise) / (M_PER_DEG_LAT * Math.cos(40 * Math.PI / 180)), acc: 6, t: T0 + s * 1000 });
    }
    return run.dist / dist;
  };
  near('walk 1.4 m/s, 1.6 km: within 3%', sim('walk', 1.4, 1600), 1, 0.03);
  near('hike 1.1 m/s, 2 km on a bend: within 3%', sim('hike', 1.1, 2000, 4, true), 1, 0.03);
  near('ride 8 m/s, 10 km: within 2%', sim('ride', 8, 10000), 1, 0.02);
  near('ride 12 m/s on a bend: within 3%', sim('ride', 12, 8000, 4, true), 1, 0.03);
  near('push 1.3 m/s, 1.6 km: within 3%', sim('push', 1.3, 1600), 1, 0.03); near('push 4 m/s, 5 km on a bend: within 3%', sim('push', 4, 5000, 4, true), 1, 0.03); near('hand cycle 7 m/s, 10 km: within 2%', sim('hand', 7, 10000), 1, 0.02);
  eq('what goes by the arms says so', [R.activityOf('push').label, R.distancesFor('hand')[0].id, R.distancesFor('push')[0].id, R.activityOf('nope').id], ['Wheelchair push', 'r5mi', '400m', 'run']);
  eq('run filter rejects 15 m/s as a jump', R.createRun({ source: 'gps', now: T0 }).maxMps, 11);
  eq('ride filter allows it', R.createRun({ source: 'gps', activity: 'ride', now: T0 }).maxMps, 25);
  eq('unknown activity → run', R.createRun({ source: 'gps', activity: 'zzz', now: T0 }).activity, 'run');
  eq('ride distances are their own list', R.distancesFor('ride').some((d) => d.id === '1mi'), false);
  eq('ride splits every mile / km', [R.splitFor({ kind: 'distance', m: 5 * R.M_PER_MI }, true, 'ride'), R.splitFor({ kind: 'open' }, false, 'ride')], [R.M_PER_MI, 1000]);
  const b = R.bests([
    { goal: { kind: 'distance', id: '1mi' }, goalDone: true, timeSec: 900, source: 'gps', activity: 'walk' },
    { goal: { kind: 'distance', id: '1mi' }, goalDone: true, timeSec: 480, source: 'gps' },
    { goal: { kind: 'distance', id: 'r10mi' }, goalDone: true, timeSec: 2400, source: 'gps', activity: 'ride' },
  ]);
  eq('a walk is never a best mile run', [b['1mi:gps'].sec, b['1mi:gps:walk'].sec, b['r10mi:gps:ride'].sec], [480, 900, 2400]);
  const rec = { name: 'Walk', startMs: T0, sec: 900, distM: 1609, activity: 'walk', route: [[40, -75, 0, 0], [40.01, -75, 900, 1609]], splits: [], splitM: 0 };
  eq('GPX type follows the activity', [R.toGPX(rec).includes('<type>walking</type>'), R.toGPX({ ...rec, activity: 'ride' }).includes('<type>cycling</type>')], [true, true]);
  eq('TCX sport follows the activity', [R.toTCX({ ...rec, activity: 'ride' }).includes('Sport="Biking"'), R.toTCX(rec).includes('Sport="Other"'), R.toTCX({ ...rec, activity: 'run' }).includes('Sport="Running"')], [true, true, true]);
  eq('a Cardio "bike" entry exports as a ride', R.recordFromEntry({ date: '2026-12-01T07:00:00Z', timeSec: 60, type: 'bike' }).activity, 'ride');
  eq('export name says the activity', /^fitness-forge-walk-2026-12-01-\d{4}\.tcx$/.test(R.exportName(T0, 'tcx', 'walk')), true);
}

// ── Photo overlay + heatmap geometry ──
{
  const line = Array.from({ length: 21 }, (_, i) => [40 + (i * 100) / M_PER_DEG_LAT, -75, i * 30, i * 100]);   // 2 km north
  const t = R.trimEnds(line, 200);
  eq('trim: first and last 200 m hidden', [t[0][3], t[t.length - 1][3]], [200, 1800]);
  eq('trim: a route too short to hide both ends shows nothing', R.trimEnds(line.slice(0, 6), 200), []);
  eq('trim: routes without distances trim by share', R.trimEnds(line.map((p) => p.slice(0, 2)), 200).length, 17);
  const f = R.fitRoutes([line, line.map(([a, b]) => [a, b + 0.01])], 100, 50, 400, 300);
  const pts = f.flat();
  eq('fit: every point inside the box', pts.every(([x, y]) => x >= 99.9 && x <= 500.1 && y >= 49.9 && y <= 350.1), true);
  eq('fit: north is up', f[0][0][1] > f[0][20][1], true);
  near('fit: tall route fills the height', Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1])), 300, 0.01);
  eq('fit: junk routes dropped', R.fitRoutes([[[1, 2]], 'x', null], 0, 0, 10, 10), []);
  eq('cover crop: landscape photo into a portrait frame', R.coverCrop(4000, 3000, 1080, 1350), { sx: 800, sy: 0, sw: 2400, sh: 3000 });
  eq('cover crop: nothing to crop with no photo', R.coverCrop(0, 0, 1080, 1350), null);
}

// ── Intervals ──
{
  // speeds: a list of [seconds, m/s], one fix a second, ticks four times a second
  const go = (goal, speeds, { source = 'gps', activity = 'run', auto = false, noise = 3, gap = null } = {}) => {
    const run = R.createRun({ source, activity, goal, now: T0, speedMps: source === 'treadmill' ? speeds[0][1] : 0 }); run.auto = auto;
    let t = 0, north = 0; const evs = [];
    for (const [sec, v] of speeds) {
      if (source === 'treadmill') R.setSpeed(run, v, T0 + t * 1000);
      for (let k = 0; k < sec; k++) {
        t++; north += v;
        if (source === 'gps' && !(gap && t >= gap[0] && t < gap[1])) evs.push(...R.addFix(run, { lat: 40 + (north + (rnd() - 0.5) * 2 * noise) / M_PER_DEG_LAT, lon: -75 + (rnd() - 0.5) * 2 * noise / 85000, acc: 6, t: T0 + t * 1000 }));
        for (let q = 0; q < 4; q++) { const now = T0 + t * 1000 + q * 250; if (source === 'treadmill') evs.push(...R.treadmillTick(run, now)); evs.push(...R.checkTime(run, now), ...R.checkStop(run, now)); }
      }
    }
    return { run, evs, t, north };
  };
  const g400 = { kind: 'intervals', warm: 60, reps: 3, work: { m: 400 }, rest: { sec: 60 }, cool: 30 };
  eq('plan: warm, work and rest between, cool', R.planSteps(g400).map((s) => s.k).join(), 'warm,work,rest,work,rest,work,cool');
  eq('plan: junk is bounded', R.cleanIntervals({ reps: 1e9, work: { m: '<b>' }, rest: null, warm: -5, cool: NaN }), { kind: 'intervals', warm: 0, cool: 0, reps: 50, work: { m: 400 }, rest: { sec: 90 } });
  const T = go(g400, [[60, 2], [100, 4], [60, 1], [100, 4], [60, 1], [100, 4], [40, 2]], { source: 'treadmill' });
  const work = T.run.segs.filter((s) => s.k === 'work');
  eq('treadmill: three reps of 400 m', work.map((s) => s.m), [400, 400, 400]); work.forEach((s, i) => near(`treadmill rep ${i + 1} takes 100 s`, s.sec, 100, 1.5));
  eq('treadmill: ends itself after the cool-down', [T.run.finish?.auto, R.result(T.run).goalDone, T.evs.filter((e) => e.type === 'finish').length, R.result(T.run).reps.length], [true, true, 1, 7]);
  const G = go(g400, [[60, 2.5], [100, 4], [60, 1.2], [100, 4], [60, 1.2], [100, 4], [40, 2]]);
  G.run.segs.filter((s) => s.k === 'work').forEach((s, i) => { near(`GPS rep ${i + 1} is 400 m`, s.m, 400, 1); near(`GPS rep ${i + 1} takes about 100 s`, s.sec, 100, 9); });
  const S = go({ kind: 'intervals', reps: 4, work: { sec: 60 }, rest: { sec: 30 } }, [[60, 4], [30, 1.5], [60, 4], [30, 1.5], [60, 4], [30, 1.5], [70, 4]]);
  S.run.segs.filter((s) => s.k === 'work').forEach((s, i) => { near(`timed rep ${i + 1} is 60 s`, s.sec, 60, 0.05); near(`timed rep ${i + 1} covers about 240 m`, s.m, 240, 22); });
  // on a track each rep ends with a tap
  const k = R.createRun({ source: 'track', goal: { ...g400, warm: 0, cool: 0 }, lapM: 400, now: T0 }); const ev = [...R.nextStep(k, T0 + 90000)];
  eq('track: a tap ends the rep at its length', [ev[0].done, k.dist], [{ k: 'work', n: 1, sec: 90, m: 400 }, 400]); R.checkTime(k, T0 + 150000); eq('track: the rest ends on the clock', k.steps[k.step], { k: 'work', n: 2, m: 400 });
  R.pause(k, T0 + 160000); eq('track: nothing moves on while paused', R.nextStep(k, T0 + 170000).length + R.checkTime(k, T0 + 999000).length, 0); R.resume(k, T0 + 170000);
  R.finishNow(k, T0 + 200000); eq('finished early: the rep in progress is kept, the plan is not done', [R.result(k).reps.at(-1).cut, R.result(k).goalDone], [true, false]);
  near('time left in a step', R.stepLeft(go(g400, [[20, 2]]).run, T0 + 20000).sec, 40, 0.1);

  // ── The phone locked, and carrying on after the goal ──
  { const off = go({ kind: 'open' }, [[900, 3]], { gap: [300, 600] }); near('a locked phone: the way between counts in a straight line', off.run.dist, 2700, 90); eq('and is said once', off.evs.filter((e) => e.type === 'gap').length, 1); eq('for how long', Math.abs(off.run.gapSec - 301) < 4, true);
    const fly = R.createRun({ source: 'gps', goal: { kind: 'open' }, now: T0 }); for (const [t, n] of [[0, 0], [1, 3], [2, 6], [100, 6000], [101, 6003]]) R.addFix(fly, { lat: 40 + n / M_PER_DEG_LAT, lon: -75, acc: 6, t: T0 + t * 1000 }); eq('a train is not a run', fly.dist < 50, true);
    const still = go({ kind: 'open' }, [[100, 3], [400, 0]], { gap: [110, 400] }); near('standing still while locked is nothing', still.run.dist, 300, 15); }
  { const m = R.createRun({ source: 'treadmill', goal: { kind: 'distance', m: 1000, id: '1k' }, speedMps: 4, now: T0 }); for (let t = 1; t <= 260; t++) R.treadmillTick(m, T0 + t * 1000); eq('stops at the goal', m.finish.e, 250);
    eq('carries on', R.keepGoing(m, T0 + 400000), true); near('the time between is a pause', R.elapsed(m, T0 + 400000), 250, 1); R.treadmillTick(m, T0 + 500000); R.finishNow(m, T0 + 500000); const r = R.result(m); near('farther', r.distM, 1400, 6); eq('the goal keeps its time', [r.goalDone, r.goalSec], [true, 250]);
    const B = R.bests([{ goalDone: true, goal: { kind: 'distance', id: '1k', m: 1000 }, source: 'treadmill', timeSec: r.sec, goalSec: r.goalSec }]); eq('and is a best', B['1k:treadmill'].sec, 250); eq('nothing to carry on', R.keepGoing(R.createRun({ now: T0 }), T0), false);
    const c = R.createRun({ source: 'treadmill', goal: { kind: 'open' }, speedMps: 3, now: T0 }); R.treadmillTick(c, T0 + 1000000); R.finishNow(c, T0 + 1000000); R.calibrate(c, 3300); R.keepGoing(c, T0 + 1100000); near('a correction is undone first', c.dist, 3000, 1);
    const b = R.createRun({ source: 'treadmill', goal: { kind: 'open' }, speedMps: 1.5, now: T0 }); R.setSpeed(b, 3, T0 + 60000); R.setSpeed(b, 3.1, T0 + 61000); R.setSpeed(b, 3.2, T0 + 62000); eq('only speeds that were run at', R.beltSpeeds(b, T0 + 90000), [1.5]); R.setSpeed(b, 1.5, T0 + 120000); eq('and back again', R.beltSpeeds(b, T0 + 121000), [3.2]); }
  // ── Auto-pause ──
  const stop = go({ kind: 'open' }, [[200, 3.3], [60, 0], [200, 3.3]], { auto: true });
  eq('stopped and set off, once each', stop.evs.filter((e) => e.type !== 'split').map((e) => e.type), ['stopped', 'moving']);
  near('a minute at a light is not on the clock', R.elapsed(stop.run, T0 + 460000), 400, 6); near('and costs no distance', stop.run.dist, 1320, 26); near('the time stood is kept', R.result((R.finishNow(stop.run, T0 + 460000), stop.run)).stopSec, 60, 6);
  eq('off unless asked for', go({ kind: 'open' }, [[200, 3.3], [60, 0], [60, 3.3]]).evs.filter((e) => e.type === 'stopped').length, 0);
  for (const [activity, v] of [['walk', 1.1], ['hike', 0.8], ['run', 2], ['ride', 6]]) eq(`a slow ${activity} is never stopped`, go({ kind: 'open' }, [[400, v]], { auto: true, activity }).evs.filter((e) => e.type === 'stopped').length, 0);
  { const a = go({ kind: 'open' }, [[700, 3.3]]).run, b = R.cleanRun(JSON.parse(JSON.stringify(a)), T0 + 7e5); near('a draft comes back as it was', b.dist, a.dist, 0.001); eq('all of it', [b.route.length, b.splits.length, b.kf.e, b.last.e], [a.route.length, a.splits.length, a.kf.e, a.last.e]);
    const h = R.cleanRun({ source: 'treadmill', t0: T0, dist: 5000, splitM: 400, route: ['x'], splits: [], hist: [{ e: '<b>' }], laps: ['<b>'], gaps: '<b>', speed: { mps: 2 }, finish: { e: '<b>' } }, T0 + 9e5); R.treadmillTick(h, T0 + 9e5); eq('a damaged one cannot stop the app', [h.gaps, h.laps, h.finish, h.route], [0, [], null, []]); eq('or is not used', [R.cleanRun(null, T0), R.cleanRun({ source: 'x', t0: 1 }, T0)], [null, null]); }
  { let n = 0; for (let i = 0; i < 40; i++) n += go({ kind: 'open' }, [[100, 3.3], [25, 3.3], [30, 3.3], [100, 1.3]], { auto: true, gap: [100, 125] }).evs.filter((e) => e.type === 'stopped').length; eq('nor is a tunnel, or walking part of a run, forty times over', n, 0); }
  eq('a tunnel is not a stop', go({ kind: 'open' }, [[200, 3.3], [25, 3.3], [100, 3.3]], { auto: true, gap: [200, 225] }).evs.filter((e) => e.type === 'stopped').length, 0);
  const lights = go({ kind: 'open' }, Array.from({ length: 6 }, () => [[90, 3], [30, 0]]).flat(), { auto: true }); near('six lights in a row: time', R.elapsed(lights.run, T0 + 720000), 540, 24); near('six lights in a row: distance', lights.run.dist, 1620, 60);
  eq('intervals are not paused while you rest', go({ kind: 'intervals', reps: 2, work: { sec: 60 }, rest: { sec: 60 } }, [[60, 4], [60, 0], [70, 4]], { auto: true }).evs.filter((e) => e.type === 'stopped').length, 0);
  eq('a mile with stops is not a best', Object.keys(R.bests([{ goalDone: true, stopSec: 40, goal: { kind: 'distance', id: '1mi' }, timeSec: 400, source: 'gps' }])).length, 0);

  // ── Charts ──
  const line = Array.from({ length: 1000 }, (_, i) => [40 + i * 3 / M_PER_DEG_LAT, -75, i < 500 ? i : 500 + (i - 500) * 1.5, i * 3, 100 + (i < 500 ? i / 10 : 50 - (i - 500) / 10) + Math.sin(i * 7) * 1.5]);
  eq('a straight line needs two points for its shape', R.simplify(line, 3, 300).length, 2); const keep = R.simplify(line, 3, 300, R.chartEvery(3000)); eq('and enough for its pace', keep.length > 60 && keep.length < 90, true);
  const pr = R.profile(keep); near('pace of the first half', pr[12].pace, 1 / 3, 0.02); near('and the slower second', pr[48].pace, 0.5, 0.02); near('height at the top', pr[30].alt, 149, 5); near('climb', R.routeClimb(keep), 50, 7);
  eq('no times, no chart', [R.profile([[1, 2], [3, 4]]), R.profile(null), R.routeClimb([])], [null, null, 0]); eq('flat ground with a jittery phone is no hill', R.routeClimb(line.map((p, i) => [...p.slice(0, 4), 20 + Math.sin(i * 3) * 2])), 0);
}

console.log(failed ? `\n${failed} of ${n} FAILED` : `all ${n} passed`);
process.exit(failed ? 1 : 0);
