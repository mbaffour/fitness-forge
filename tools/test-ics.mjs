// node tools/test-ics.mjs
import { makeICS, queueDays, isTime } from '../src/engine/ics.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const e = { uid: 'a-1', date: '2026-12-31', time: '23:30', min: 60, title: 'Push, pull; legs\\core', notes: 'Bench press 3 × 8\nRow 3 × 10 '.repeat(8), url: 'https://example.org/#dashboard' };
const now = Date.parse('2026-12-24T15:04:05Z'), s = makeICS([e], { name: 'My, plan', before: 60, now }), un = s.replace(/\r\n /g, '');
ok(s.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && s.endsWith('END:VCALENDAR\r\n'), 'shell');
ok(s.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75), '75 bytes'); ok(!/[^\r]\n/.test(s), 'line ends');
ok(un.includes('DTSTART:20261231T233000\r\n') && un.includes('DTEND:20270101T003000\r\n'), 'over midnight and the year'); ok(un.includes('DTSTAMP:20261224T150405Z'), 'stamp');
ok(un.includes('SUMMARY:Push\\, pull\\; legs\\\\core\r\n'), 'escaped'); ok(un.includes('3 × 8\\nRow'), 'lines in notes'); ok(un.includes('X-WR-CALNAME:My\\, plan')); ok(un.includes('TRIGGER:-PT60M'), 'reminder');
ok(!makeICS([e], { before: null }).includes('VALARM') && makeICS([e], { before: 0 }).includes('TRIGGER:PT0M'), 'no reminder, or at the time');
ok(!/^(BEGIN:VEVENT|ATTACH)/m.test(makeICS([{ ...e, title: 'x\r\nBEGIN:VEVENT\r\nATTACH:http://x' }]).split('SUMMARY')[1]), 'a name cannot add lines');
ok(queueDays(4, [0, 3], '2026-12-24').join() === '2026-12-24,2026-12-28,2026-12-31,2027-01-04', 'queue'); ok(queueDays(3, [], '2026-12-24').length === 0 && queueDays(400, [6], '2026-01-01').length === 400, 'none, and many');
ok(isTime('06:30') && !isTime('6:30') && !isTime('24:00') && !isTime(null), 'time');
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
