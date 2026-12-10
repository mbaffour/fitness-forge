/* A portable weekly reminder without browser push or access to the user's calendar.
   RFC 5545 §3.3.5: a date-time without Z/TZID uses the calendar's local wall clock. */
export const TRAINING_REMINDER_DAYS = Object.freeze([
  ['SU', 'Sunday'], ['MO', 'Monday'], ['TU', 'Tuesday'], ['WE', 'Wednesday'],
  ['TH', 'Thursday'], ['FR', 'Friday'], ['SA', 'Saturday'],
].map(Object.freeze));

export function trainingReminderOptions(day, time) {
  if (!/^[0-6]$/.test(String(day)) || typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  return { day: Number(day), time };
}

const two = n => String(n).padStart(2, '0');
const datePart = date => String(date.getFullYear()).padStart(4, '0') + two(date.getMonth() + 1) + two(date.getDate());

export function nextTrainingStart(options, now) {
  const when = trainingReminderOptions(options?.day, options?.time);
  if (!when || !(now instanceof Date) || !Number.isFinite(now.valueOf())) throw new TypeError('Choose a valid weekday and time.');
  const minutes = Number(when.time.slice(0, 2)) * 60 + Number(when.time.slice(3));
  let days = (when.day - now.getDay() + 7) % 7;
  if (days === 0 && now.getHours() * 60 + now.getMinutes() >= minutes) days = 7;
  /* Advance calendar days rather than adding 24-hour periods (DST). Use midday to compute the
     date, but keep the requested wall time as text so Date cannot silently normalize an hour. */
  const date = new Date(now.getTime());
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return datePart(date) + 'T' + when.time.replace(':', '') + '00';
}

export function trainingReminderICS(options, now, uid) {
  const start = nextTrainingStart(options, now);
  if (typeof uid !== 'string' || !/^[a-zA-Z0-9-]{1,48}$/.test(uid)) throw new TypeError('Could not create a calendar event ID.');
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fitness Forge//Training Reminder//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:' + uid + '@fitness-forge.invalid', 'DTSTAMP:' + stamp,
    'DTSTART:' + start, 'DURATION:PT30M',
    'RRULE:FREQ=WEEKLY;BYDAY=' + TRAINING_REMINDER_DAYS[Number(options.day)][0],
    'SUMMARY:Training reminder', 'CLASS:PRIVATE', 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', 'DESCRIPTION:Training reminder',
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
