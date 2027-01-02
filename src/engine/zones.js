// ═══════════════════════════════════════════
//   FITNESS FORGE — Flying across time zones
//   What is logged is kept as a moment (…Z), and read on the phone's clock. After
//   a flight that clock is another one, and a workout of Sunday evening at home
//   would stand on Monday: another day, another week, another streak. So the app
//   remembers where the phone was and since when, and reads each moment by the
//   clock it was done by. Nothing stored is changed, and for whoever stays at
//   home nothing is different. Pure; tools/test-zones.mjs.
// ═══════════════════════════════════════════

let Z = [], NOW = '';
const DTF = new Map(), OFF = new Map(), SLOT = 9e5;     // no clock on earth changes but on a quarter of an hour
const dtf = (z) => { if (!DTF.has(z)) { let f = null; try { f = new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }); } catch { /* no such place */ } DTF.set(z, f); } return DTF.get(z); };
/** What the clock in `z` is ahead of Greenwich at that moment, in ms. */
export function offsetAt(z, ms) {
  const at = Math.floor(ms / SLOT) * SLOT, k = `${z}|${at}`, had = OFF.get(k); if (had !== undefined) return had;
  const p = {}; for (const x of dtf(z).formatToParts(at)) p[x.type] = Number(x.value);
  const v = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at; if (OFF.size > 2e4) OFF.clear(); OFF.set(k, v); return v;
}
export const zoneNow = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
const ok = (z) => typeof z === 'string' && /^[A-Za-z][\w+/-]{1,40}$/.test(z) && !!dtf(z);

/** From a save: [{ t: since when, z: where }], the oldest first. */
export function cleanZones(l) {
  const out = []; for (const x of (Array.isArray(l) ? l : []).slice(-400)) { const t = Number(x?.t); if (Number.isFinite(t) && t >= 0 && t < 4e12 && ok(x.z)) out.push({ t, z: x.z }); }
  out.sort((a, b) => a.t - b.t); const r = out.filter((x, i) => !i || x.z !== out[i - 1].z).slice(-60); if (r.length) r[0].t = 0; return r;
}
/** The list with where the phone is now, or the same one when that is known or reads the same all year. */
export function noteZone(list, z, now) {
  if (!ok(z)) return list; const last = list.at(-1); if (!last) return [{ t: 0, z }];
  if (last.z === z || [0, 91, 182, 273].every((d) => offsetAt(last.z, now + d * 864e5) === offsetAt(z, now + d * 864e5))) return list;
  return cleanZones([...list.filter((x) => x.t < now), { t: now, z }]);
}
export function setZones(list, z = zoneNow()) { Z = list || []; NOW = z; }
const MOMENT = /T.*Z$/;

// ── WHEN A DAY BEGINS ──
// For whoever works nights, or eats and trains past midnight: until that hour
// it is still the day before. Kept with the day it was chosen, so what was done
// until then stays where it is: [{ t: since when, h: 0 to 12 }].
let DS = [];
export function cleanStarts(l) {
  const out = []; for (const x of (Array.isArray(l) ? l : []).slice(-400)) { const t = Number(x?.t), h = Number(x?.h); if (Number.isFinite(t) && t >= 0 && t < 4e12 && Number.isInteger(h) && h >= 0 && h <= 12) out.push({ t, h }); }
  out.sort((a, b) => a.t - b.t); return out.filter((x, i) => (i ? x.h !== out[i - 1].h : x.h)).slice(-100);
}
export function setStarts(l) { DS = l || []; }
export const startAt = (ms) => { let i = DS.length - 1; while (i >= 0 && DS[i].t > ms) i--; return i < 0 ? 0 : DS[i].h; };
/** The list with another hour from today on. */
export const noteStart = (l, h, now) => { const d = new Date(now).setHours(0, 0, 0, 0); return cleanStarts([...(l || []).filter((x) => x.t < d), { t: d, h }]); };
// Hours off the clock, not off the time that passed: one day a year has 23 of them.
const less = (ms, h) => { if (!h) return ms; const d = new Date(ms); d.setHours(d.getHours() - h); return d.getTime(); };
/** Now, as the ms whose calendar day is the one it still is. Use it for "which day", never for "how long ago". */
export const nowAt = () => { const n = Date.now(); return less(n, startAt(n)); };
/** A stored moment by the clock itself, for showing the time of day. */
export const clockAt = (d) => (typeof d === 'string' && MOMENT.test(d) ? new Date(clock(d)) : new Date(d));
/** A time of day on someone's own day, as the moment to keep: 1:30 on a day that begins at 5 is the night after it. */
export function onDay(day, time) {
  const d = new Date(`${day}T${time}`), h = d.getHours(); if (isNaN(d)) return NaN;
  const a = there(+d); d.setDate(d.getDate() + 1); const b = there(+d);
  // On the day the hour was chosen both nights count for it: the later one, once it has been.
  return h < startAt(b) && (h < startAt(a) || b <= Date.now()) ? b : a;
}
/** A moment as the ms to read its day by: what the clock said there, less the hours that still count for the day before. */
export const here = (v) => { const m = clock(v); return DS.length && Number.isFinite(m) ? less(m, startAt(typeof v === 'number' ? v : Date.parse(v))) : m; };

/** A moment (ms, or a stored …Z) as the ms that read, on this phone's clock, what the clock said where it was done. */
export function clock(v) {
  const m = typeof v === 'number' ? v : Date.parse(v); if (Z.length < 2 || !Number.isFinite(m)) return m;
  let i = Z.length - 1; while (i > 0 && Z[i].t > m) i--;
  const z = Z[i].z; if (z === NOW || (i === Z.length - 1 && offsetAt(z, m) === -new Date(m).getTimezoneOffset() * 6e4)) return m;
  const w = new Date(m + offsetAt(z, m)); return new Date(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), w.getUTCHours(), w.getUTCMinutes(), w.getUTCSeconds(), w.getUTCMilliseconds()).getTime();
}
/** The Date to read the day of a stored value by; `clockAt()` has its time of day. A moment is turned; a plain number, a bare day and a Date are as they are. */
export const wasAt = (d) => (typeof d === 'string' && MOMENT.test(d) ? new Date(here(d)) : new Date(d));
/** The other way: what someone typed as the time then, as the moment to keep. */
export function there(ms) {
  if (Z.length < 2 || !Number.isFinite(ms)) return ms;
  const d = new Date(ms), w = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
  for (let i = Z.length - 1; i >= 0; i--) { const z = Z[i].z, g = w - offsetAt(z, w), m = w - offsetAt(z, g); if (m >= Z[i].t && !(m >= Z[i + 1]?.t)) return clock(m) === ms ? m : ms; }
  return ms;       // an hour that the flight jumped over
}
