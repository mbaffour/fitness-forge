// Flying across time zones: a day stays the day it was. node tools/test-zones.mjs
import { spawnSync } from 'child_process';
if (!process.argv[2]) { let bad = 0; for (const tz of ['America/Los_Angeles', 'Europe/London', 'Asia/Tokyo', 'Pacific/Auckland', 'Asia/Kathmandu', 'UTC']) { const r = spawnSync(process.execPath, [process.argv[1], tz], { env: { ...process.env, TZ: tz }, encoding: 'utf8' }); process.stdout.write(`${tz}: ${r.stdout}${r.stderr}`); bad ||= r.status; } process.exit(bad); }
const { here, there, wasAt, offsetAt, cleanZones, noteZone, setZones, zoneNow } = await import('../src/engine/zones.js'); const { keyOf, mondayOf } = await import('../src/engine/week-plan.js'); const { pastList } = await import('../src/engine/past.js'); const { dayKey } = await import('../src/engine/review.js');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const LA = 'America/Los_Angeles', ME = process.argv[2], D = 864e5, NOW = Date.parse('2026-12-24T15:00:00Z'), FLEW = Date.parse('2026-12-22T18:00:00Z'), home = ME === LA;
const wall = (t) => { const d = new Date(t); return `${keyOf(new Date(t))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }, real = (ms, z) => { const d = new Date(ms + offsetAt(z, ms)); return d.toISOString().slice(0, 16).replace('T', ' '); };

ok(offsetAt(LA, NOW) === -8 * 36e5 && offsetAt(LA, Date.parse('2026-07-01T00:00:00Z')) === -7 * 36e5 && offsetAt('Asia/Kathmandu', NOW) === 5.75 * 36e5, 'clocks'); ok(zoneNow() === ME || offsetAt(zoneNow(), NOW) === offsetAt(ME, NOW), `it knows where it is: ${zoneNow()}`);
// Nobody who stays at home sees any difference.
setZones([{ t: 0, z: ME }]); for (let i = 0; i < 300; i++) { const t = NOW - i * 11.3 * 36e5, s = new Date(t).toISOString(); ok(here(t) === t && here(s) === t && there(t) === t && wasAt(s).getTime() === t, 'at home'); }
setZones([]); ok(here(NOW) === NOW && there(NOW) === NOW, 'nothing known'); ok(Number.isNaN(here('nonsense')) && Number.isNaN(here(undefined)) && Number.isNaN(wasAt('x').getTime()), 'nonsense');

// From Los Angeles to here.
setZones([{ t: 0, z: LA }, ...(home ? [] : [{ t: FLEW, z: ME }])]);
for (let i = 0; i < 2500; i++) { const t = FLEW - 6e4 - i * 3.7 * 36e5, h = here(t); if (wall(h) !== real(t, LA)) { const gap = new Date(h).getTimezoneOffset() !== new Date(h - 72e5).getTimezoneOffset(); ok(gap, `${wall(h)} is not ${real(t, LA)}`); } else n++; }
const sunday = '2026-12-21T03:00:00.000Z';   // Sunday the 20th, seven in the evening there
ok(keyOf(sunday) === '2026-12-20' && mondayOf(sunday) === '2026-12-14' && dayKey(sunday) === '2026-12-20', `${keyOf(sunday)} ${mondayOf(sunday)}`); ok(wasAt(sunday).getHours() === 19, 'seven in the evening');
for (let i = 0; i < 40; i++) { const t = FLEW + i * 36e5; ok(here(t) === t, 'since the flight'); } ok(wasAt('2026-12-20T12:00:00').getHours() === 12 && wasAt('2026-12-20T12:00').getDate() === 20, 'a local time is left alone');
const x = pastList({ cardioLog: [{ id: 1, date: sunday, type: 'run', activity: 'run', distM: 5000, timeSec: 1500 }], activityLog: [{ id: 2, type: 'Soccer', date: '2026-12-20', start: Date.parse(sunday), durationMin: 60 }] }); ok(x.length === 2 && x.every((e) => wall(e.t) === '2026-12-20 19:00') && x[0].entry.date === sunday, JSON.stringify(x.map((e) => wall(e.t))));
// What is typed about a day before the flight comes back as typed.
for (let d = 1; d < 120; d++) for (const h of [0, 7, 12, 19, 23]) { const t = new Date(2026, 11, 21 - d, h, 30).getTime(); ok(here(there(t)) === t || new Date(t).getTimezoneOffset() !== new Date(t - 72e5).getTimezoneOffset(), `typed ${wall(t)}, kept ${wall(here(there(t)))}`); }
ok(here(there(NOW - 36e5)) === NOW - 36e5, 'and about today');
// There and back again.
setZones([{ t: 0, z: ME }, { t: FLEW - 9 * D, z: 'Asia/Tokyo' }, { t: FLEW, z: ME }]); for (let i = 0; i < 200; i++) { const t = NOW - i * 5.3 * 36e5, away = t >= FLEW - 9 * D && t < FLEW; ok(away ? wall(here(t)) === real(t, 'Asia/Tokyo') : here(t) === t, 'there and back'); }

// What is kept.
let l = noteZone([], LA, NOW); ok(l.length === 1 && l[0].t === 0, 'the first'); ok(noteZone(l, LA, NOW) === l, 'the same'); l = noteZone(l, 'Asia/Tokyo', NOW); ok(l.length === 2 && l[1].t === NOW, 'another'); ok(noteZone(l, 'Asia/Seoul', NOW) === l && noteZone([{ t: 0, z: 'Europe/Berlin' }], 'Europe/Paris', NOW).length === 1, 'the same clock all year'); ok(noteZone([{ t: 0, z: 'America/Denver' }], 'America/Phoenix', NOW).length === 2, 'the same only in winter');
ok(noteZone(l, '<b>', NOW) === l && noteZone(l, '', NOW) === l && noteZone(l, 'Mars/Base', NOW) === l, 'no such place');
for (const v of [null, 'x', {}, [null, 3, { t: 'a', z: LA }, { t: 5, z: '"><img src=x>' }, { t: 1, z: 'Mars/Base' }, { t: -4, z: LA }]]) ok(cleanZones(v).length === 0, JSON.stringify(v)); ok(cleanZones([{ t: 9, z: 'Asia/Tokyo' }, { t: 3, z: LA, more: 1 }]).map((q) => `${q.t}${q.z}`).join() === `0${LA},9Asia/Tokyo`, 'put in order'); ok(cleanZones(Array.from({ length: 300 }, (_, i) => ({ t: i + 1, z: i % 2 ? LA : 'Asia/Tokyo' }))).length === 60, 'not without end');
// When a day begins.
const { setStarts, cleanStarts, noteStart, startAt, onDay, clockAt, nowAt } = await import('../src/engine/zones.js'); setZones([{ t: 0, z: ME }]);
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(), iso = (t) => new Date(t).toISOString(), DS = noteStart([], 5, at(10, 1, 30)); ok(DS.length === 1 && DS[0].t === at(10, 0) && DS[0].h === 5, 'from that day on'); setStarts(DS);
ok(startAt(at(9, 23)) === 0 && startAt(at(10, 1)) === 5, 'not before'); ok(keyOf(iso(at(9, 4))) === '2026-12-09', 'earlier days stay'); ok(keyOf(iso(at(10, 1))) === '2026-12-09' && keyOf(iso(at(10, 4, 59))) === '2026-12-09' && keyOf(iso(at(10, 5))) === '2026-12-10' && keyOf(iso(at(14, 2))) === '2026-12-13', 'until five'); ok(mondayOf(iso(at(14, 2))) === '2026-12-07' && mondayOf(iso(at(14, 6))) === '2026-12-14', 'and the week');
ok(clockAt(iso(at(14, 2))).getHours() === 2, 'the clock stays'); ok(keyOf(new Date(2026, 11, 14)) === '2026-12-14' && keyOf(new Date(`2026-12-14T12:00`)) === '2026-12-14', 'a date on a calendar stays');
for (const h of [3, 5, 8, 12]) { setStarts([{ t: 0, h }]); for (let d = 1; d < 200; d += 3) for (const x of ['00:00', '01:30', '04:59', '09:00', '12:00', '16:00', '23:59']) { const day = keyOf(new Date(2026, 11 - Math.floor(d / 28), 28 - d % 28)), m = onDay(day, x); ok(keyOf(iso(m)) === day && new Date(m).toTimeString().startsWith(x), `${h}: ${day} ${x} → ${keyOf(iso(m))}`); } const n = nowAt(); ok(Math.abs(n - (Date.now() - h * 36e5)) < 50, 'now'); }
const two = pastList({ cardioLog: [{ id: 1, date: iso(at(14, 2)), type: 'run', activity: 'run', distM: 5000, timeSec: 1500 }], activityLog: [{ id: 2, type: 'Soccer', date: '2026-12-13', start: at(14, 1), durationMin: 60 }] }); ok(two.every((e) => keyOf(new Date(e.t)) === '2026-12-13') && new Date(two.find((e) => e.log === 'a').at).getHours() === 1, 'both on the day before, each with its hour');
ok(cleanStarts([{ t: 9, h: 0 }]).length === 0 && cleanStarts(null).length === 0 && cleanStarts([{ t: 1, h: 99 }, { t: 2, h: '<b>' }, { t: 3, h: 4.5 }, { t: 4, h: 5 }, { t: 5, h: 5 }, { t: 6, h: 0 }]).map((x) => x.h).join() === '5,0', 'put in order'); ok(noteStart(DS, 0, at(10, 3)).length === 0, 'taken back the same day'); setStarts([]);
const t0 = performance.now(); setZones([{ t: 0, z: LA }, { t: FLEW, z: ME }]); for (let i = 0; i < 2e4; i++) here(NOW - (i % 3000) * 41e5); ok(performance.now() - t0 < 1500, `quick: ${Math.round(performance.now() - t0)} ms`);
console.log(bad ? `${bad} of ${n} failed` : `${n}/${n} ok`); process.exit(bad ? 1 : 0);
