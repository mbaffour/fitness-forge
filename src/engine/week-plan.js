// The base program against the calendar: which days it falls on, what is still
// to do this week, and when the week number moves on. Pure: no state, no DOM.
// Days are English names because that is how a program stores them.
import { wasAt, nowAt, here } from './zones.js';

export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const dayIndex = (d) => (wasAt(d).getDay() + 6) % 7;          // Monday is 0
export const keyOf = (d) => { const x = wasAt(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const mondayOf = (d) => { const x = wasAt(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - dayIndex(x)); return keyOf(x); };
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

// ── A WEEK THAT IS NOT LIKE THE OTHERS ──
// `when`: { weeks: { monday: { order?, skip?, on? } }, off: [{ from, to, items, place }], loose }
// `order` is the seven days of the plan as they fall in that week, `skip` those
// left out of it, `on` the weekdays of a program in it. `off` is time away: with
// `items` someone trains with that kit, with null not at all. `loose`: no fixed
// days, the sessions come in order whenever there is time. `none`: no plan to
// lift at all; it is kept, and nothing of it is on any day.
export function cleanWhen(w, known = null, now = nowAt()) {
  if (!w || typeof w !== 'object') return null;
  const monday = mondayOf(now), weeks = {}, off = [];
  for (const [k, v] of Object.entries(w.weeks && typeof w.weeks === 'object' ? w.weeks : {})) {
    if (!isDay(k) || k < monday || k > plus(monday, 7) || mondayOf(at(k)) !== k || !v || typeof v !== 'object') continue;
    const x = {}, days = (l) => Array.isArray(l) && l.every((d) => WEEK.includes(d)) && new Set(l).size === l.length;
    if (days(v.order) && v.order.length === 7) x.order = [...v.order];
    if (days(v.skip) && v.skip.length) x.skip = [...v.skip];
    if (Array.isArray(v.on) && v.on.every((d) => Number.isInteger(d) && d >= 0 && d < 7)) x.on = [...new Set(v.on)].sort((a, b) => a - b);
    if (Object.keys(x).length) weeks[k] = x;
  }
  for (const o of Array.isArray(w.off) ? w.off : []) {
    if (!isDay(o?.from) || !isDay(o.to) || o.to < o.from || o.to > plus(o.from, 366)) continue;
    off.push({ from: o.from, to: o.to, items: Array.isArray(o.items) ? o.items.filter((i) => (known ? known.has(i) : typeof i === 'string')) : null, place: String(o.place ?? '').replace(/[<>"&]/g, '').slice(0, 40) });
  }
  off.sort((a, b) => (a.from < b.from ? -1 : 1));
  const out = { weeks, off: off.filter((o, i) => !i || o.from > off[i - 1].to).slice(-60), loose: w.loose === true, ...(w.none === true ? { none: true } : {}) };
  return Object.keys(weeks).length || out.off.length || out.loose || out.none ? out : null;
}
export const offOn = (when, key) => (when?.off || []).find((o) => key >= o.from && key <= o.to) || null;
export const isResting = (when, key) => { const o = offOn(when, key); return !!o && !o.items; };
export const restDays = (when, from, days) => { let n = 0; if (when?.off?.length) for (let i = 0; i < days; i++) if (isResting(when, plus(from, i))) n++; return n; };
// Another stretch away, cutting whatever it lies over.
export function addOff(list, x) {
  const out = []; for (const o of list || []) {
    if (o.to < x.from || o.from > x.to) { out.push(o); continue; }
    if (o.from < x.from) out.push({ ...o, to: plus(x.from, -1) });
    if (o.to > x.to) out.push({ ...o, from: plus(x.to, 1) });
  }
  return [...out, x].sort((a, b) => (a.from < b.from ? -1 : 1));
}
const orderOf = (when, monday) => when?.weeks?.[monday]?.order || WEEK;
// The seven days of a week as they are: the plan's own day (`day`), the one it
// falls on (`at`, `key`), and whether it is still to do.
export function weekSlots(split, when, monday, done = {}) {
  const skip = when?.weeks?.[monday]?.skip || [];
  return orderOf(when, monday).map((day, k) => {
    const d = (!when?.none && (split || []).find((x) => x?.day === day)) || { day, type: 'rest', label: 'Rest' }, key = plus(monday, k), rest = isResting(when, key), out = skip.includes(day);
    return { ...d, at: WEEK[k], key, off: rest, skipped: out, open: d.type === 'strength' && !done[day] && !out && !rest };
  });
}
// Where a session could go: from today on, on any day without one, or in place
// of one that is still to do and then takes its old day. → [{ i, key, with }]
export function placesFor(split, when, monday, day, { done = {}, today = '' } = {}) {
  const l = weekSlots(split, when, monday, done), from = l.findIndex((d) => d.day === day), past = l[from]?.key < today, busy = Object.values(done).includes(today);
  if (from < 0) return [];
  return l.map((d, i) => ({ i, key: d.key, with: d.open ? d : null, cardio: d.type === 'cardio' ? d.label : '', past, off: d.off })).filter((d) => d.i !== from && d.key >= today && !d.off && !(d.key === today && busy) && !(past && d.with));
}
export function moveDay(when, monday, day, i) {
  const o = [...orderOf(when, monday)], from = o.indexOf(day); [o[from], o[i]] = [o[i], o[from]];
  return o;
}

// Today: the session on it, and one from another day if there is a reason to
// offer it. `late` is still to do from earlier this week, `next` is coming.
export function todayPlan({ split, sessions, log, since = 0, now = nowAt(), when = null }) {
  const i = dayIndex(now), monday = mondayOf(now), first = since ? keyOf(here(since)) : '', done = doneThisWeek(split, sessions, log, monday);
  const slots = weekSlots(split, when, monday, done), open = (d) => !!d?.open, off = offOn(when, slots[i].key), away = !!off && !off.items;
  const nothing = { day: WEEK[i], at: WEEK[i], key: slots[i].key, type: 'rest', label: 'Rest' };
  if (when?.loose && !when.none) {
    const queue = slots.filter((d) => d.type === 'strength' && !done[d.day] && !d.skipped), spent = away || Object.values(done).includes(slots[i].key);
    return { today: spent || !queue.length ? nothing : queue[0], early: null, late: null, next: queue[spent ? 0 : 1] || null, tomorrow: null, done, slots, off, away, loose: true };
  }
  const today = away || slots[i].skipped ? nothing : slots[i], early = today.type === 'strength' && !!done[today.day];
  const late = away ? null : slots.slice(0, i).find((d) => open(d) && d.key >= first) || null, next = slots.slice(i + 1).find(open) || null;
  return { today, early: early ? done[today.day] : null, late, next, tomorrow: open(slots[i + 1]) ? slots[i + 1] : null, done, slots, off, away, loose: false };
}

// ── A PROGRAM'S OWN DAYS ──
// Its sessions come in order, whatever the day; the days only say when one is
// due. `on`: weekdays, Monday 0. `done`: the days one was done. A week holds as
// many as there are days left in it when it starts, and nothing before `since`
// is owed. On the day it is started the first one is there, whatever day that
// is. → { due, late, next: key of the day the next one falls on, days: keys
// still to come this week, one for each session }
export function runDay({ on, done = [], since = 0, now = nowAt(), when = null }) {
  const today = keyOf(now), monday = mondayOf(now), end = plus(monday, 7), first = since ? keyOf(here(since)) : '', l = [...new Set(on)].sort((a, b) => a - b);
  const onOf = (m) => when?.weeks?.[m]?.on || l, off = offOn(when, today), away = !!off && !off.items, free = (k) => !isResting(when, k), slots = onOf(monday).map((d) => plus(monday, d)).filter((k) => k >= first && free(k)), n = done.filter((k) => k >= monday && k < end && k >= first).length;
  const coming = () => { for (let w = 7; w < 420; w += 7) for (const d of onOf(plus(monday, w)).length ? onOf(plus(monday, w)) : l) { const k = plus(monday, w + d); if (free(k)) return k; } return plus(monday, 7 + (l[0] ?? 0)); };
  if (when?.loose) {
    const spent = done.includes(today), more = n < l.length, due = more && !spent && !away; let k = due ? today : plus(today, 1); while (!free(k) && k < plus(today, 420)) k = plus(k, 1);
    // Days off before a race, or away, hold none of what is left.
    const rest = Array.from({ length: 7 }, (_, i) => plus(monday, i)).filter((d) => d > today || (d === today && !spent)), open = rest.filter(free).length, left = Math.max(0, l.length - n);
    return { due, late: false, next: more || k >= end ? k : [end, coming()].find(free), days: [], loose: true, left: open < rest.length ? Math.min(left, open) : left, off, away };
  }
  if (first === today && !done.includes(today) && !away && !when?.weeks?.[monday]?.on) return { due: true, late: false, next: today, days: [today, ...slots.slice(1)] };
  const left = slots.slice(n), late = !!left[0] && left[0] < today, isOn = onOf(monday).includes(dayIndex(now)) && !away, doneToday = done.includes(today);
  const due = !doneToday && !!left[0] && left[0] <= today && isOn, days = left.filter((k) => (doneToday ? k > today : k >= today));
  return { due, late: late && !due && !doneToday && !away, next: days[0] || coming(), days, ...(off ? { off, away } : {}) };
}
// The days a run is on: the ones chosen; else the person's own training days,
// or from the first of them if there are more; else spread out from the day it was started.
export function runDays(on, n, own = [], startedAt = Date.now()) {
  const ok = (l) => Array.isArray(l) && l.length === n && new Set(l).size === n && l.every((d) => Number.isInteger(d) && d >= 0 && d < 7);
  if (n >= 7) return [0, 1, 2, 3, 4, 5, 6];
  // Two or three days keep a day off between them, when they are ours to pick.
  const some = own.length <= n || n < 2 ? own : n < 4 ? daysFrom(n, own[0]).map((d) => WEEK.indexOf(d)) : daysFrom(n).map((_, j) => own[Math.round((j * (own.length - 1)) / (n - 1))]);
  const i = dayIndex(Number.isFinite(startedAt) && startedAt > 0 ? here(startedAt) : nowAt());
  return [...(ok(on) ? on : ok(some) ? some : n === 1 ? [i] : daysFrom(n, i).map((d) => WEEK.indexOf(d)))].sort((a, b) => a - b);
}

// The week number moves on when a week is over and at least half its sessions
// were done; a week off is not counted. Never past the end.
export function advance({ week, weekOf, total, split, sessions, log, now = nowAt() }) {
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
export const startWeek = (split, now = nowAt()) => { const i = dayIndex(now), lift = split.filter((d) => d.type === 'strength'), left = lift.filter((d) => WEEK.indexOf(d.day) >= i).length; return left >= Math.ceil(lift.length / 2) ? mondayOf(now) : plus(mondayOf(now), 7); };
