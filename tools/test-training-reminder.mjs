/* Run node tools/test-training-reminder.mjs; checks wall time in four host zones. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { trainingReminderOptions, nextTrainingStart, trainingReminderICS } from '../src/engine/training-reminder.js';

if (!process.env.FORGE_REMINDER_ZONE_TEST) {
  for (const tz of ['UTC', 'America/Chicago', 'Europe/Berlin', 'Pacific/Auckland']) {
    const result = spawnSync(process.execPath, [new URL(import.meta.url).pathname], {
      env: { ...process.env, TZ: tz, FORGE_REMINDER_ZONE_TEST: '1' }, encoding: 'utf8'
    });
    assert.equal(result.status, 0, result.stderr);
    process.stdout.write(result.stdout);
  }
} else {
  const cases = [
    [{ day: 1, time: '18:00' }, new Date(2027, 0, 4, 17, 59), '20270104T180000'],
    [{ day: 1, time: '18:00' }, new Date(2027, 0, 4, 18, 0), '20270111T180000'],
    [{ day: 0, time: '18:00' }, new Date(2027, 2, 13, 23, 59), '20270314T180000'],
    [{ day: 0, time: '02:30' }, new Date(2027, 2, 13, 23, 59), '20270314T023000'],
    [{ day: 0, time: '18:00' }, new Date(2027, 10, 6, 23, 59), '20271107T180000'],
    [{ day: 0, time: '02:30' }, new Date(2027, 2, 27, 23, 59), '20270328T023000'],
    [{ day: 0, time: '02:30' }, new Date(2027, 9, 30, 23, 59), '20271031T023000'],
    [{ day: 0, time: '02:30' }, new Date(2027, 3, 3, 23, 59), '20270404T023000'],
    [{ day: 0, time: '02:30' }, new Date(2027, 8, 25, 23, 59), '20270926T023000'],
    [{ day: 1, time: '00:00' }, new Date(2026, 11, 31, 23, 55), '20270104T000000']
  ];
  for (const [options, now, expected] of cases) {
    assert.equal(nextTrainingStart(options, now), expected);
    const data = trainingReminderICS(options, now, 'test-id');
    assert.ok(data.endsWith('\r\n'));
    for (const line of data.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
    assert.ok(data.includes('DTSTART:' + expected + '\r\n'));
    assert.match(data, /DTSTAMP:\d{8}T\d{6}Z\r\n/);
    assert.match(data, /RRULE:FREQ=WEEKLY;BYDAY=(SU|MO)\r\n/);
    assert.match(data, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:PT0M\r\n/);
    assert.match(data, /CLASS:PRIVATE\r\n/);
    assert.doesNotMatch(data, /TZID|ATTENDEE|ORGANIZER|LOCATION|fitness-forge\.github/);
  }
  assert.deepEqual(trainingReminderOptions('6', '23:59'), { day: 6, time: '23:59' });
  assert.equal(trainingReminderOptions('1\r\nX-ESCAPE:1', '12:00'), null);
  assert.equal(trainingReminderOptions(1, '24:00'), null);
  assert.equal(trainingReminderOptions(1, '18:00\r\nX-ESCAPE:1'), null);
  assert.throws(() => trainingReminderICS(cases[0][0], cases[0][1], 'x\r\nX-ESCAPE'));
  assert.throws(() => nextTrainingStart(cases[0][0], new Date(NaN)));
  console.log('PASS', process.env.TZ, cases.length, 'dates, midnight/year rollover, floating wall time without DST shift, private/local file metadata, invalid input guards.');
}
