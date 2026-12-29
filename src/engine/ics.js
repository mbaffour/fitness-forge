// A calendar file (RFC 5545) from a list of sessions. Times are the clock on the
// wall wherever the person is, so they carry no zone. Pure: no state, no DOM.
const pad = (n) => String(n).padStart(2, '0');
const text = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n?|\n/g, '\\n').replace(/[\u0000-\u001f\u007f]/g, '');
const bytes = new TextEncoder();
// No line may be over 75 bytes; a longer one goes on after a space.
function fold(line) {
  const out = []; let cur = '', n = 0;
  for (const ch of line) { const b = bytes.encode(ch).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; }
  return [...out, cur].join('\r\n ');
}
const stamp = (date, min) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCMinutes(min); return `${d.toISOString().slice(0, 10).replace(/-/g, '')}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`; };
export const isTime = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/** events: [{ uid, date, time, min, title, notes?, url? }]; before: minutes, or null for no reminder. */
export function makeICS(events, { name = 'Workouts', before = 15, now = Date.now() } = {}) {
  const made = `${new Date(now).toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fitness Forge//Training//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${text(name)}`];
  for (const e of events) {
    const [h, m] = e.time.split(':').map(Number), from = h * 60 + m;
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@fitness-forge`, `DTSTAMP:${made}`, `DTSTART:${stamp(e.date, from)}`, `DTEND:${stamp(e.date, from + Math.max(5, e.min || 60))}`, `SUMMARY:${text(e.title)}`);
    if (e.notes) lines.push(`DESCRIPTION:${text(e.notes)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    if (before != null) lines.push('BEGIN:VALARM', `TRIGGER:${before ? `-PT${before}M` : 'PT0M'}`, 'ACTION:DISPLAY', `DESCRIPTION:${text(e.title)}`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

/** Sessions in order onto the chosen weekdays (Monday 0), from `from`: a queue, not a grid. */
export function queueDays(n, days, from, may = null) {
  const out = [], on = new Set(days); if (!on.size) return out;
  for (let d = new Date(`${from}T12:00:00Z`), k = 0; out.length < n && k < 3700; k++, d.setUTCDate(d.getUTCDate() + 1)) { const key = d.toISOString().slice(0, 10), i = (d.getUTCDay() + 6) % 7; if (may ? may(key, i) : on.has(i)) out.push(key); }
  return out;
}
