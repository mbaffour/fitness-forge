// Import from Apple Health, Strava, GPX and TCX. Synthetic files, in the
// formats public samples show. Usage: node tools/test-import.mjs
import zlib from 'node:zlib';
import * as H from '../src/engine/health-import.js';

let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) pass++; else { fail++; console.log('FAIL', m, x); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
const throws = async (f, code, m) => { try { await f(); ok(false, m, 'did not throw'); } catch (e) { ok(e.message === code, m, e.message); } };

// ── a small zip writer (deflate), so the reader meets real bytes
export function makeZip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, data, stored] of files) {
    const raw = Buffer.from(data), n = Buffer.from(name), body = stored ? raw : zlib.deflateRawSync(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(stored ? 0 : 8, 8); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(stored ? 0 : 8, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, body); dir.push(c, n); at += 30 + n.length + body.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return new Blob([Buffer.concat([...parts, d, e])]);
}
const rec = (type, value, unit, a, b = a, src = 'Watch') => ` <Record type="${type}" sourceName="${src}" sourceVersion="10.1" device="&lt;&lt;HKDevice: 0x28&gt;, name:Apple Watch, manufacturer:Apple Inc.>" ${unit ? `unit="${unit}" ` : ''}creationDate="${b}" startDate="${a}" endDate="${b}" value="${value}"/>\n`;
const Q = 'HKQuantityTypeIdentifier', S = 'HKCategoryTypeIdentifierSleepAnalysis', V = 'HKCategoryValueSleepAnalysis';
export const APPLE = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout)*)>
<!ATTLIST Record type CDATA #REQUIRED unit CDATA #IMPLIED>
<!ATTLIST Workout workoutActivityType CDATA #REQUIRED>
]>
<HealthData locale="en_US">
 <ExportDate value="2026-01-10 09:00:00 -0500"/>
` + rec(`${Q}HeartRate`, 61, 'count/min', '2026-01-05 07:00:00 -0500')
  + rec(`${Q}BodyMass`, 80, 'kg', '2026-01-05 07:01:00 -0500') + rec(`${Q}BodyMass`, 81, 'kg', '2026-01-05 21:01:00 -0500')
  + rec(`${Q}BodyMass`, 176.4, 'lb', '2026-01-06 07:01:00 -0500') + rec(`${Q}BodyMass`, 9999, 'lb', '2026-01-07 07:01:00 -0500')
  + rec(`${Q}BodyFatPercentage`, 0.213, '%', '2026-01-06 07:01:00 -0500') + rec(`${Q}RestingHeartRate`, 52, 'count/min', '2026-01-05 00:00:00 -0500')
  // one night from three sources: a watch in stages, the phone's time in bed, an app overlapping itself
  + rec(S, `${V}AsleepCore`, '', '2026-01-05 23:10:00 -0500', '2026-01-06 02:10:00 -0500') + rec(S, `${V}Awake`, '', '2026-01-06 02:10:00 -0500', '2026-01-06 02:30:00 -0500')
  + rec(S, `${V}AsleepREM`, '', '2026-01-06 02:30:00 -0500', '2026-01-06 05:30:00 -0500')
  + rec(S, `${V}InBed`, '', '2026-01-05 22:00:00 -0500', '2026-01-06 07:00:00 -0500', 'iPhone')
  + rec(S, `${V}Asleep`, '', '2026-01-06 13:00:00 -0500', '2026-01-06 13:40:00 -0500')
  + rec(S, `${V}InBed`, '', '2026-01-06 23:00:00 -0500', '2026-01-07 06:00:00 -0500', 'iPhone')
  + ` <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30.5" durationUnit="min" sourceName="Watch" startDate="2026-01-05 18:00:00 -0500" endDate="2026-01-05 18:30:30 -0500">
  <MetadataEntry key="HKIndoorWorkout" value="0"/>
  <WorkoutStatistics type="${Q}ActiveEnergyBurned" startDate="2026-01-05 18:00:00 -0500" endDate="2026-01-05 18:30:30 -0500" sum="310.5" unit="Cal"/>
  <WorkoutStatistics type="${Q}DistanceWalkingRunning" startDate="2026-01-05 18:00:00 -0500" endDate="2026-01-05 18:30:30 -0500" sum="5.02" unit="km"/>
  <WorkoutStatistics type="${Q}HeartRate" startDate="2026-01-05 18:00:00 -0500" endDate="2026-01-05 18:30:30 -0500" average="151.6" minimum="90" maximum="177" unit="count/min"/>
  <WorkoutRoute sourceName="Watch" startDate="2026-01-05 18:00:00 -0500" endDate="2026-01-05 18:30:30 -0500"><FileReference path="/workout-routes/route_2026-01-05_6.30pm.gpx"/></WorkoutRoute>
 </Workout>
 <Workout workoutActivityType="HKWorkoutActivityTypeCycling" duration="60" durationUnit="min" totalDistance="12.4" totalDistanceUnit="mi" totalEnergyBurned="500" totalEnergyBurnedUnit="kcal" sourceName="Watch" startDate="2016-04-02 10:40:38 +0100" endDate="2016-04-02 11:40:38 +0100"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="45" durationUnit="min" sourceName="Watch" startDate="2026-01-07 18:00:00 -0500" endDate="2026-01-07 18:45:00 -0500"/>
 <Workout workoutActivityType="HKWorkoutActivityTypePaddleSports" duration="40" durationUnit="min" sourceName="Watch" startDate="2026-01-08 18:00:00 -0500" endDate="2026-01-08 18:40:00 -0500"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="0.4" durationUnit="min" sourceName="Watch" startDate="2026-01-08 19:00:00 -0500" endDate="2026-01-08 19:00:24 -0500"/>
 <Workout workoutActivityType="constructor" duration="20" durationUnit="min" sourceName="Watch" startDate="2026-01-09 19:00:00 -0500" endDate="2026-01-09 19:20:00 -0500"/>
</HealthData>`;
const t0 = Date.UTC(2026, 0, 5, 23, 0, 0);
export const gpx = (type = 'running', n = 400, start = t0) => `<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><metadata><time>2001-01-01T00:00:00Z</time></metadata><trk><name>Evening &amp; Run</name>${type ? `<type>${type}</type>` : ''}<trkseg>${Array.from({ length: n }, (_, i) => `<trkpt lat="${(40 + i * 0.0001).toFixed(6)}" lon="-73.95"><ele>${10 + (i % 5)}</ele><time>${new Date(start + i * 4000).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>150</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`).join('')}</trkseg></trk></gpx>`;

if (process.argv[1]?.endsWith('test-import.mjs')) {
  // ── zip
  const zip = makeZip([['apple_health_export/export_cda.xml', '<ClinicalDocument/>'.repeat(9)], ['apple_health_export/export.xml', APPLE], ['apple_health_export/workout-routes/route_2026-01-05_6.30pm.gpx', gpx(), true]]);
  const z = await H.openZip(zip);
  eq(z.entries.map((e) => e.name.split('/').pop()), ['export_cda.xml', 'export.xml', 'route_2026-01-05_6.30pm.gpx'], 'zip listing');
  let heard = 0; ok(await H.textOf(await z.stream(z.entries[1], (n) => { heard = n; })) === APPLE && heard === z.entries[1].csize, 'zip entry inflates, progress reaches the end');
  ok((await H.textOf(await z.stream(z.entries[2]))).includes('trkpt'), 'stored entry');
  await throws(() => H.openZip(new Blob(['hello, not a zip at all, sorry about that'])), 'not-a-zip', 'not a zip');
  await throws(async () => H.textOf(await z.stream(z.entries[1]), 100), 'too-big', 'an entry that unpacks too large is refused');

  // ── Apple, cut into chunks of every awkward size
  const want = await H.scanApple(await z.stream(z.entries[1]));
  for (const size of [1, 7, 64, 1000]) { const s = H.appleScanner(); for (let i = 0; i < APPLE.length; i += size) s.push(APPLE.slice(i, i + size)); eq(s.end(), want, `same result in chunks of ${size}`); }
  const [run, ride, lift, paddle, odd] = want.workouts;
  eq([run.type, run.activity, run.sec, run.distM, run.hr, run.kcal, run.start], ['run', 'run', 1830, 5020, 152, 311, t0], 'run from WorkoutStatistics');
  ok(run.file.endsWith('6.30pm.gpx') && !run.indoor, 'route reference');
  eq([ride.type, ride.distM, ride.kcal, ride.start], ['bike', 19956, 500, Date.UTC(2016, 3, 2, 9, 40, 38)], 'ride from the older attributes');
  eq([lift.log, lift.type, paddle.type, paddle.label], ['activity', 'Weightlifting', 'Custom', 'Paddle sports'], 'other kinds');
  for (const [k, t] of [['HandCycling', 'hand'], ['WheelchairRunPace', 'push'], ['WheelchairWalkPace', 'push']]) { const s = H.appleScanner(); s.push(APPLE.replace('ActivityTypeCycling', `ActivityType${k}`)); const w = s.end().workouts[1]; eq([w.type, w.activity, w.distM], [t, t, 19956], `${k} by the arms`); }
  eq([want.workouts.length, odd.type], [5, 'Custom'], 'under a minute dropped; an inherited name is not a kind');
  eq(want.body.map((b) => [b.day, b.weight, b.fat]), [['2026-01-05', 178.6, null], ['2026-01-06', 176.4, 21.3]], 'weights: last of the day, kg to lb, impossible dropped, fat as percent');
  eq(want.rhr.map((r) => [r.day, r.v]), [['2026-01-05', 52]], 'resting heart rate');
  eq(want.sleep, [{ day: '2026-01-06', bed: '23:10', wake: '05:30', hours: 6, asleep: true }, { day: '2026-01-07', bed: '23:00', wake: '06:00', hours: 7, asleep: false }], 'nights: real sleep beats time in bed, waking not counted, nap ignored');
  const seg = (a, b) => ({ src: 'x', kind: 'asleep', a: H.appleDate(`2026-01-05 ${a}:00 +0000`), b: H.appleDate(`2026-01-05 ${b}:00 +0000`) });
  eq(H.nights([seg('01:00', '04:00'), seg('02:00', '05:00'), seg('02:30', '03:00')])[0].hours, 4, 'overlapping stages count once');
  await throws(() => H.scanApple(new Blob(['<html><body>no</body></html>']).stream()), 'not-health', 'other XML is refused');
  let n = 0; await throws(() => H.scanApple(new Blob([APPLE.repeat(3)]).stream(), () => n++ >= 0), 'cancelled', 'cancel stops it');

  // ── speed: millions of heart-rate lines must be skipped cheaply
  const line = rec(`${Q}HeartRate`, 61, 'count/min', '2026-01-05 07:00:00 -0500'), block = line.repeat(4000), s = H.appleScanner();
  s.push('<HealthData>'); const T = performance.now(); let mb = 0; while (mb < 200) { s.push(block); mb += block.length / 1e6; } s.end();
  const rate = mb / ((performance.now() - T) / 1000); console.log(`scan speed: ${Math.round(rate)} MB/s`); ok(rate > 40, 'fast enough for a long history', rate);

  // ── GPX and TCX
  const g = H.parseTrack(gpx());
  ok(g.sure && g.workout.type === 'run' && g.workout.start === t0 && g.workout.sec === 1596 && g.workout.name === 'Evening & Run' && g.workout.hr === 150, 'gpx', JSON.stringify(g.workout));
  ok(Math.abs(g.workout.distM - 399 * 11.12) < 15, 'gpx distance', g.workout.distM);
  const r = H.buildRoute(g.pts, 5000); ok(Math.abs(r.raw.at(-1)[3] - 5000) < 0.2 && r.route.length >= 2, 'route scaled to the recorded distance');
  const sp = H.splitsOf(r.raw, 1000); ok(sp.length === 5 || sp.length === 4, 'splits', sp.length); ok(sp.every((x) => Math.abs(x - 1596 / 5) < 2), 'even splits', sp);
  ok(!H.parseTrack(gpx('')).sure && H.parseTrack(gpx('9')).workout.type === 'run' && H.parseTrack(gpx('cycling')).workout.type === 'bike', 'gpx kinds');
  await throws(() => H.parseTrack(gpx().replace(/<trkpt[\s\S]*<\/trkpt>/, '')), 'no-times', 'an empty track');
  await throws(() => H.parseTrack(gpx().replace(/<time>[^<]*<\/time>/g, '')), 'no-times', 'a planned route');
  await throws(() => H.parseTrack('<kml/>'), 'not-a-track', 'kml');
  const tcx = `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-01-05T23:00:00Z</Id><Lap StartTime="2026-01-05T23:00:00Z"><TotalTimeSeconds>1200</TotalTimeSeconds><DistanceMeters>4000</DistanceMeters><Calories>250</Calories><Track><Trackpoint><Time>2026-01-05T23:00:00Z</Time><DistanceMeters>0</DistanceMeters><HeartRateBpm><Value>140</Value></HeartRateBpm></Trackpoint><Trackpoint><Time>2026-01-05T23:20:00Z</Time><DistanceMeters>4000</DistanceMeters><HeartRateBpm><Value>160</Value></HeartRateBpm></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
  const tc = H.parseTrack(tcx); eq([tc.workout.type, tc.workout.sec, tc.workout.distM, tc.workout.hr, tc.workout.kcal, tc.route.length], ['run', 1200, 4000, 150, 250, 0], 'tcx from a treadmill');

  // ── Strava
  const H2 = 'Activity ID,Activity Date,Activity Name,Activity Type,Elapsed Time,Distance,Max Heart Rate,Filename,Elapsed Time,Moving Time,Distance,Elevation Gain,Average Heart Rate,Calories'.split(',');
  const two = await H.parseStrava([H2, ['1', 'Jan 5, 2026, 11:00:00 PM', 'Evening Run', 'Run', '1900', '5.02', '177', 'activities/1.gpx', '1900.0', '1830.0', '5020.5', '30.2', '151', '311'], ['2', 'Jan 6, 2026, 12:05:00\u202fAM', 'Swim', 'Swim', '1800', '1500', '', '', '1800', '1700', '1500', '', '', ''], ['3', 'nonsense', 'x', 'Run', '1', '1', '', '', '', '', '', '', '', '']]);
  eq([two.length, two[0].start, two[0].sec, two[0].distM, two[0].hr, two[0].climbM], [2, t0, 1830, 5021, 151, 30], 'two distance columns: metres win, moving time wins, UTC');
  const pw = (w) => ['1', 'Jan 5, 2026, 11:00:00 PM', 'Loop', 'Ride', '3600', '30', '', '', '3600', '3500', '30000', '200', '140', '700', w], [p1, p2, p3] = await H.parseStrava([[...H2, 'Average Watts'], pw('187.6'), pw(''), pw('99999')]); eq([p1.watts, 'watts' in p2, 'watts' in p3], [188, false, false], 'power, where the file has it');
  eq([two[1].type, two[1].distM, two[1].start], ['swim', 1500, Date.UTC(2026, 0, 6, 0, 5)], 'swim, 12 AM');
  const H1 = ['Activity ID', 'Activity Date', 'Activity Name', 'Activity Type', 'Elapsed Time', 'Distance'];
  const row = (d) => ['1', '3 Apr 2026, 07:15:00', 'Run', 'Trail Run', '1800', d];
  eq([(await H.parseStrava([H1, row('5.02')]))[0].distM, (await H.parseStrava([H1, row('5,020.0')]))[0].distM], [5020, 5020], 'one column: kilometres and metres told apart');
  await throws(() => H.parseStrava([['Aktivitäts-ID', 'Datum'], ['1', '2']]), 'strava-columns', 'another language is explained');
  const loc = await H.parseStrava([H2, ['1', 'Jan 5, 2026, 6:00:00 PM', 'r', 'Run', '1900', '5', '', 'activities/1.gpx', '1900', '1830', '5000', '', '', '']], async () => new Date(2026, 0, 5, 18).getTime());
  eq(loc[0].start, new Date(2026, 0, 5, 18).getTime(), 'its own file settles the clock');

  // ── what is already there
  const st = { cardioLog: [], activityLog: [], workoutLog: [], sessions: [], hiitState: { logs: [] } }, wk = want.workouts, N = (s2, l = wk) => H.newWorkouts(l, { ...st, ...s2 });
  eq([N({}).fresh.length, N({}).dupes.length], [5, 0], 'all new');
  eq(N({}, [...wk, ...two]).dupes.map((w) => w.from), ['strava'], 'the same run from Strava and Apple is one run');
  eq(N({ cardioLog: [{ type: 'run', date: new Date(t0 + 4e4).toISOString(), timeSec: 1700, distM: 4900, source: 'gps' }] }).dupes.length, 1, 'tracked here at the same time');
  eq(N({ cardioLog: [{ type: 'run', date: new Date(t0 + 3e6).toISOString(), durationMinutes: 31, distanceMiles: 3.1 }] }).dupes.length, 1, 'typed in by hand later that day');
  eq(N({ cardioLog: [{ type: 'run', date: new Date(t0 + 3e6).toISOString(), durationMinutes: 60, distanceMiles: 6 }] }).dupes.length, 0, 'a different run that day is kept');
  eq(N({ workoutLog: [{ type: 'strength', date: new Date(lift.start + 36e5).toISOString() }] }).dupes.map((w) => w.type), ['Weightlifting'], 'the watch recording of a workout logged here');

  console.log(fail ? `${fail} failed, ${pass} passed` : `all ${pass} passed`);
  process.exit(fail ? 1 : 0);
}
