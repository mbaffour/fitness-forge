// The base program against the calendar: which days it falls on, what is still
// to do this week, and when the week number moves on. Pure: no state, no DOM.
// Days are English names because that is how a program stores them.
export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const dayIndex = (d) => (new Date(d).getDay() + 6) % 7;          // Monday is 0
export const keyOf = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const mondayOf = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - dayIndex(x)); return keyOf(x); };
const at = (key) => new Date(`${key}T12:00:00`);
const plus = (key, n) => { const x = at(key); x.setDate(x.getDate() + n); return keyOf(x); };
const isDay = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(at(k).getTime());

// How far apart the days of a plan are, by how many there are: the same spacing
// the split was written with, started from whichever day someone starts on.
const SPACED = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
export const daysFrom = (n, start = 0) => (SPACED[n] || SPACED[3]).map((d) => WEEK[(d + start) % 7]);

// The same sessions on other days, in order from `start`. Returns the split
// Monday first, and which old day each session moved from.
export function arrange(split, days, start = 0) {
  const order = [...WEEK.slice(start), ...WEEK.slice(0, start)], on = order.filter((d) => days.includes(d));
  const lift = split.filter((d) => d.type === 'strength'), rest = split.filter((d) => d.type !== 'strength');
  if (!lift.length || on.length !== lift.length) return null;
  const from = {}, out = [];
  on.forEach((day, i) => { from[day] = lift[i].day; out.push({ ...lift[i], day }); });
  order.filter((d) => !on.includes(d)).forEach((day, i) => out.push({ type: 'rest', label: 'Rest', ...(rest[i] || {}), day }));
  return { split: out.sort((a, b) => WEEK.indexOf(a.day) - WEEK.indexOf(b.day)), from };
}
export const moveWorkouts = (phases, from) => Object.fromEntries(Object.entries(phases || {}).map(([k, ph]) => [k, Object.fromEntries(Object.entries(from).filter(([, old]) => ph?.[old]).map(([day, old]) => [day, ph[old]]))]));

// Which of the week's sessions are done. A session counts for the slot it was
// started from, or for one with its name; on whichever day it was done.
export function doneThisWeek(split, sessions, log, monday) {
  const lift = (split || []).filter((d) => d.type === 'strength'), end = plus(monday, 7), done = {};
  const inWeek = (x) => { const k = x?.date && Number.isFinite(Date.parse(x.date)) ? keyOf(x.date) : ''; return k >= monday && k < end; };
  const ids = new Map((sessions || []).filter(inWeek).map((s) => [s.date, String(s.workoutId || '')]));
  for (const l of (log || []).filter((x) => inWeek(x) && x.type === 'strength').reverse()) {
    const m = /^([A-Z][a-z]+day)-phase\d$/.exec(ids.get(l.date) || '');
    const slot = lift.find((d) => !done[d.day] && d.label === l.label && m?.[1] === d.day) || lift.find((d) => !done[d.day] && d.label === l.label);
    if (slot) done[slot.day] = keyOf(l.date);
  }
  return done;
}

// Today: the session on it, and one from another day if there is a reason to
// offer it. `late` is still to do from earlier this week, `next` is coming.
export function todayPlan({ split, sessions, log, since = 0, now = Date.now() }) {
  const i = dayIndex(now), monday = mondayOf(now), first = since ? keyOf(since) : '', done = doneThisWeek(split, sessions, log, monday);
  const slots = WEEK.map((day) => (split || []).find((d) => d.day === day)), open = (d) => d?.type === 'strength' && !done[d.day];
  const today = slots[i] || null, early = today?.type === 'strength' && !!done[today.day];
  const late = slots.slice(0, i).find((d, k) => open(d) && plus(monday, k) >= first) || null, next = slots.slice(i + 1).find(open) || null;
  return { today, early: early ? done[today.day] : null, late, next, tomorrow: open(slots[i + 1]) ? slots[i + 1] : null, done };
}

// ── A PROGRAM'S OWN DAYS ──
// Its sessions come in order, whatever the day; the days only say when one is
// due. `on`: weekdays, Monday 0. `done`: the days one was done. A week holds as
// many as there are days left in it when it starts, and nothing before `since`
// is owed. On the day it is started the first one is there, whatever day that
// is. → { due, late, next: key of the day the next one falls on, days: keys
// still to come this week, one for each session }
export function runDay({ on, done = [], since = 0, now = Date.now() }) {
  const today = keyOf(now), monday = mondayOf(now), end = plus(monday, 7), first = since ? keyOf(since) : '', l = [...new Set(on)].sort((a, b) => a - b);
  const slots = l.map((d) => plus(monday, d)).filter((k) => k >= first), n = done.filter((k) => k >= monday && k < end && k >= first).length;
  if (first === today && !done.includes(today)) return { due: true, late: false, next: today, days: [today, ...slots.slice(1)] };
  const left = slots.slice(n), late = !!left[0] && left[0] < today, isOn = l.includes(dayIndex(now)), doneToday = done.includes(today);
  const due = !doneToday && !!left[0] && left[0] <= today && isOn, days = left.filter((k) => (doneToday ? k > today : k >= today));
  return { due, late: late && !due && !doneToday, next: days[0] || plus(monday, 7 + (l[0] ?? 0)), days };
}
// The days a run is on: the ones chosen; else the person's own training days,
// or from the first of them if there are more; else spread out from the day it was started.
export function runDays(on, n, own = [], startedAt = Date.now()) {
  const ok = (l) => Array.isArray(l) && l.length === n && new Set(l).size === n && l.every((d) => Number.isInteger(d) && d >= 0 && d < 7);
  if (n >= 7) return [0, 1, 2, 3, 4, 5, 6];
  // Two or three days keep a day off between them, when they are ours to pick.
  const some = own.length <= n || n < 2 ? own : n < 4 ? daysFrom(n, own[0]).map((d) => WEEK.indexOf(d)) : daysFrom(n).map((_, j) => own[Math.round((j * (own.length - 1)) / (n - 1))]);
  const i = dayIndex(Number.isFinite(startedAt) && startedAt > 0 ? startedAt : Date.now());
  return [...(ok(on) ? on : ok(some) ? some : n === 1 ? [i] : daysFrom(n, i).map((d) => WEEK.indexOf(d)))].sort((a, b) => a - b);
}

// The week number moves on when a week is over and at least half its sessions
// were done; a week off is not counted. Never past the end.
export function advance({ week, weekOf, total, split, sessions, log, now = Date.now() }) {
  const monday = mondayOf(now), need = Math.ceil((split || []).filter((d) => d.type === 'strength').length / 2);
  if (!isDay(weekOf) || !need) return { week, weekOf: monday, ended: false };
  if (weekOf >= monday) return { week, weekOf: weekOf > plus(monday, 7) ? monday : weekOf, ended: false };
  let w = week, ended = false;
  for (let k = weekOf, n = 0; k < monday && n < 520; k = plus(k, 7), n++) if (Object.keys(doneThisWeek(split, sessions, log, k)).length >= need) { if (w < total) w++; else ended = true; }
  return { week: w, weekOf: monday, ended };
}
export const phaseOfWeek = (week, total) => Math.min(4, Math.max(1, Math.ceil(week / Math.max(1, total / 4))));
export const firstWeekOf = (phase, total) => Math.floor((phase - 1) * (total / 4)) + 1;
// Someone starting late in a week gets their first full one, not a stub.
export const startWeek = (split, now = Date.now()) => { const i = dayIndex(now), lift = split.filter((d) => d.type === 'strength'), left = lift.filter((d) => WEEK.indexOf(d.day) >= i).length; return left >= Math.ceil(lift.length / 2) ? mondayOf(now) : plus(mondayOf(now), 7); };
