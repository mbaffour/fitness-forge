// ═══════════════════════════════════════════
//   FITNESS FORGE — Import from Apple Health, Strava, GPX and TCX
// ═══════════════════════════════════════════
//
// Pure: no DOM, no state (tested by tools/test-import.mjs). Files are read on
// the device and never sent anywhere.
//
// An Apple Health export is a zip whose XML runs from tens of MB to over a GB,
// so nothing here loads it whole: the zip entry is inflated as a stream and
// scanned chunk by chunk, keeping only the few record types the app uses.
//
// Every file is untrusted. Numbers are bounded here, text is cleaned by the
// store on the way in.

import { haversine, simplify, chartEvery } from './run-tracker.js';
import { binsOf } from './heart.js';
import { readFit, isFit } from './fit.js';
export { isFit };

const MI = 1609.344;
const LB_PER_KG = 2.2046226;
const num = (v) => { const s = String(v ?? '').trim(), n = s ? Number(s) : NaN; return Number.isFinite(n) ? n : NaN; };
const within = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

// ── ZIP ──────────────────────────────────────────────────────────────────────
// Just enough to list a zip and read one entry as a stream. Zip64 included: a
// long Apple Health history can pass 4 GB unzipped.
export async function openZip(blob) {
  const view = async (a, b) => new DataView(await blob.slice(a, b).arrayBuffer());
  const tailAt = Math.max(0, blob.size - 65557);
  const tail = await view(tailAt, blob.size);
  let p = tail.byteLength - 22;
  while (p >= 0 && tail.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error('not-a-zip');
  let count = tail.getUint16(p + 10, true), size = tail.getUint32(p + 12, true), at = tail.getUint32(p + 16, true);
  if (p >= 20 && tail.getUint32(p - 20, true) === 0x07064b50 && (at === 0xffffffff || count === 0xffff || size === 0xffffffff)) {
    const z = Number(tail.getBigUint64(p - 20 + 8, true)), r = await view(z, z + 56);
    count = Number(r.getBigUint64(32, true)); size = Number(r.getBigUint64(40, true)); at = Number(r.getBigUint64(48, true));
  }
  const dir = await view(at, at + size), dec = new TextDecoder();
  const entries = [];
  for (let i = 0, o = 0; i < count && o + 46 <= dir.byteLength && dir.getUint32(o, true) === 0x02014b50; i++) {
    const nl = dir.getUint16(o + 28, true), xl = dir.getUint16(o + 30, true), cl = dir.getUint16(o + 32, true);
    const e = { name: dec.decode(new Uint8Array(dir.buffer, dir.byteOffset + o + 46, nl)), method: dir.getUint16(o + 10, true), enc: dir.getUint16(o + 8, true) & 1,
      csize: dir.getUint32(o + 20, true), size: dir.getUint32(o + 24, true), at: dir.getUint32(o + 42, true) };
    for (let x = o + 46 + nl, end = x + xl; x + 4 <= end;) {
      const id = dir.getUint16(x, true), len = dir.getUint16(x + 2, true);
      if (id === 1) { let q = x + 4; for (const k of ['size', 'csize', 'at']) if (e[k] === 0xffffffff && q + 8 <= x + 4 + len) { e[k] = Number(dir.getBigUint64(q, true)); q += 8; } }
      x += 4 + len;
    }
    entries.push(e);
    o += 46 + nl + xl + cl;
  }
  return {
    entries,
    // `onBytes` hears how much of the compressed entry has been read.
    async stream(e, onBytes) {
      if (e.enc || (e.method !== 0 && e.method !== 8)) throw new Error('zip-unsupported');
      const h = await view(e.at, e.at + 30);
      if (h.getUint32(0, true) !== 0x04034b50) throw new Error('not-a-zip');
      const from = e.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      const raw = counted(blob.slice(from, from + e.csize).stream(), onBytes);
      return e.method === 0 ? raw : raw.pipeThrough(new DecompressionStream('deflate-raw'));
    },
  };
}
function counted(stream, onBytes) {
  if (!onBytes) return stream;
  let n = 0;
  return stream.pipeThrough(new TransformStream({ transform(c, ctl) { n += c.byteLength; onBytes(n); ctl.enqueue(c); } }));
}
// Read a stream as text, but no further than `max` characters: a small zip can
// unpack to something enormous.
export async function textOf(stream, max = 60e6) {
  const r = stream.pipeThrough(new TextDecoderStream()).getReader();
  let out = '';
  for (;;) {
    const { done, value } = await r.read();
    if (done) return out;
    out += value;
    if (out.length > max) { await r.cancel(); throw new Error('too-big'); }
  }
}
export async function bytesOf(stream, max = 40e6) {
  const r = stream.getReader(), l = []; let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) { const out = new Uint8Array(n); let at = 0; for (const c of l) { out.set(c, at); at += c.length; } return out; }
    l.push(value); n += value.length;
    if (n > max) { await r.cancel(); throw new Error('too-big'); }
  }
}
export const gunzip = (blob, onBytes) => counted(blob.stream(), onBytes).pipeThrough(new DecompressionStream('gzip'));

// ── XML, WITHOUT A PARSER ────────────────────────────────────────────────────
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unesc = (s) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, h, n) => {
  if (n) return ENT[n] ?? m;
  const c = d ? parseInt(d, 10) : parseInt(h, 16);
  return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : '';
});
const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag);
  return m ? unesc(m[1] ?? m[2]) : null;
};

// "2024-01-05 07:12:33 -0500": the clock time where it was recorded, kept
// beside the instant, because a night's sleep belongs to the day on that clock.
export function appleDate(s) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}):(\d{2})\s*(Z|[+-]\d{2}:?\d{2})?/.exec(s || '');
  if (!m) return null;
  const z = !m[4] ? '' : m[4] === 'Z' ? 'Z' : `${m[4].slice(0, 3)}:${m[4].slice(-2)}`;
  const ms = Date.parse(`${m[1]}T${m[2]}:${m[3]}${z}`);
  return Number.isFinite(ms) ? { ms, day: m[1], hm: m[2] } : null;
}

// ── WHAT A WORKOUT BECOMES ───────────────────────────────────────────────────
// `log` is where it goes: 'cardio', or 'activity' for everything the Cardio log
// has no type for. Strength has no sets in either source, so it is filed as
// time spent lifting and never as a workout with exercises.
const C = (type, activity) => ({ log: 'cardio', type, activity });
const A = (type, label) => ({ log: 'activity', type, label });
const APPLE = {
  Running: C('run', 'run'), TrackAndField: C('run', 'run'), Walking: C('walk', 'walk'), Hiking: C('hike', 'hike'), Cycling: C('bike', 'ride'), HandCycling: C('hand', 'hand'), WheelchairWalkPace: C('push', 'push'), WheelchairRunPace: C('push', 'push'),
  Swimming: C('swim'), Rowing: C('row'), Elliptical: C('elliptical'), JumpRope: C('jumprope'), Stairs: C('other'), StairClimbing: C('other'), StepTraining: C('other'), MixedCardio: C('other'),
  TraditionalStrengthTraining: A('Weightlifting'), FunctionalStrengthTraining: A('Weightlifting'), CoreTraining: A('Weightlifting', 'Core training'), CrossTraining: A('Weightlifting', 'Cross training'),
  HighIntensityIntervalTraining: A('HIIT'), Yoga: A('Yoga'), Soccer: A('Soccer'), Basketball: A('Basketball'), Tennis: A('Tennis'), Boxing: A('Boxing'), Kickboxing: A('Boxing', 'Kickboxing'),
  Dance: A('Dancing'), CardioDance: A('Dancing'), SocialDance: A('Dancing'),
};
const STRAVA = {
  run: C('run', 'run'), trailrun: C('run', 'run'), virtualrun: C('run', 'run'), walk: C('walk', 'walk'), hike: C('hike', 'hike'), snowshoe: C('hike', 'hike'),
  ride: C('bike', 'ride'), virtualride: C('bike', 'ride'), ebikeride: C('bike', 'ride'), emountainbikeride: C('bike', 'ride'), mountainbikeride: C('bike', 'ride'), gravelride: C('bike', 'ride'), handcycle: C('hand', 'hand'), wheelchair: C('push', 'push'), velomobile: C('bike', 'ride'),
  swim: C('swim'), rowing: C('row'), virtualrow: C('row'), elliptical: C('elliptical'), stairstepper: C('other'),
  weighttraining: A('Weightlifting'), crossfit: A('Weightlifting', 'Crossfit'), highintensityintervaltraining: A('HIIT'), yoga: A('Yoga'), soccer: A('Soccer'), football: A('Soccer', 'Football'), tennis: A('Tennis'), basketball: A('Basketball'), dance: A('Dancing'),
};
const words = (s) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()).toLowerCase().replace(/^./, (c) => c.toUpperCase());
const own = (map, k) => (Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null);
const appleKind = (t) => { const k = String(t || '').replace('HKWorkoutActivityType', ''); return own(APPLE, k) || A('Custom', words(k || 'Workout')); };
const stravaKind = (t) => own(STRAVA, String(t || '').toLowerCase().replace(/[^a-z]/g, '')) || A('Custom', words(String(t || 'Workout')));

// One shape for every source. Null when it could not have happened.
function workout({ kind, start, sec, distM, hr, maxHR, kcal, climbM, watts, name, indoor, from, file }) {
  if (!(within(start, Date.UTC(1990, 0, 1), Date.now() + 864e5))) return null;
  if (!(sec >= 60 && sec <= 5 * 86400)) return null;
  const d = within(distM, 1, 2e6);
  return { ...kind, start, sec: Math.round(sec), distM: d ? Math.round(d) : null, hr: within(Math.round(hr), 30, 250), ...(within(Math.round(maxHR), 30, 250) ? { maxHR: Math.round(maxHR) } : {}), kcal: within(Math.round(kcal), 1, 20000),
           climbM: within(Math.round(climbM), 1, 20000), ...(within(Math.round(watts), 1, 2000) ? { watts: Math.round(watts) } : {}), name: String(name || '').trim().slice(0, 120), indoor: !!indoor, from, file: file || null };
}

// ── APPLE HEALTH ─────────────────────────────────────────────────────────────
const TO_M = { km: 1000, mi: MI, m: 1, ft: 0.3048, yd: 0.9144 };
const TO_SEC = { min: 60, s: 1, sec: 1, hr: 3600, h: 3600 };
const TO_KCAL = { kcal: 1, cal: 1, kj: 1 / 4.184 };   // Apple writes kilocalories as "Cal" or "kcal"
const TO_LB = { lb: 1, kg: LB_PER_KG, g: LB_PER_KG / 1000, st: 14, oz: 1 / 16 };
const conv = (v, unit, map) => num(v) * (map[String(unit || '').trim().toLowerCase()] ?? NaN);
const Q = 'HKQuantityTypeIdentifier';
// The type attribute comes first in every export seen, so a heart-rate sample
// (there are millions) is passed over without its attributes being read.
const TAG = /<(?:Record\s+type="(HKQuantityTypeIdentifierBodyMass|HKQuantityTypeIdentifierBodyFatPercentage|HKQuantityTypeIdentifierRestingHeartRate|HKCategoryTypeIdentifierSleepAnalysis)"|Workout\s|WorkoutStatistics\s|MetadataEntry\s|FileReference\s|\/Workout(?=>))(?:[^>"]|"[^"]*")*>?/g;

export function appleScanner() {
  const out = { workouts: [], weight: new Map(), fat: new Map(), rhr: new Map(), sleep: [] };
  let buf = '', cur = null, seen = false;
  const last = (map, d, v) => { const p = map.get(d.day); if (!p || d.ms >= p.ms) map.set(d.day, { ms: d.ms, v }); };
  const finish = () => {
    if (!cur) return;
    const w = cur; cur = null;
    const a = appleDate(attr(w.tag, 'startDate')), b = appleDate(attr(w.tag, 'endDate'));
    if (!a) return;
    let sec = conv(attr(w.tag, 'duration'), attr(w.tag, 'durationUnit') || 'min', TO_SEC);
    if (!(sec > 0) && b) sec = (b.ms - a.ms) / 1000;
    const made = workout({ kind: appleKind(attr(w.tag, 'workoutActivityType')), start: a.ms, sec, from: 'apple', indoor: w.indoor, file: w.file, hr: w.hr, maxHR: w.maxHR,
      distM: w.distM ?? conv(attr(w.tag, 'totalDistance'), attr(w.tag, 'totalDistanceUnit'), TO_M),
      kcal: w.kcal ?? conv(attr(w.tag, 'totalEnergyBurned'), attr(w.tag, 'totalEnergyBurnedUnit'), TO_KCAL) });
    if (made) out.workouts.push(made);
  };
  const handle = (tag, type) => {
    if (type) {
      const a = appleDate(attr(tag, 'startDate'));
      if (!a) return;
      const v = attr(tag, 'value'), unit = attr(tag, 'unit');
      if (type === 'HKCategoryTypeIdentifierSleepAnalysis') {
        const b = appleDate(attr(tag, 'endDate'));
        const kind = /Awake$/.test(v) ? 'awake' : /InBed$/.test(v) ? 'bed' : /Asleep/.test(v) ? 'asleep' : null;
        if (b && kind && b.ms > a.ms && b.ms - a.ms < 864e5) out.sleep.push({ src: attr(tag, 'sourceName') || '', kind, a, b });
      } else if (type === `${Q}BodyMass`) { const lb = within(conv(v, unit, TO_LB), 50, 1000); if (lb) last(out.weight, a, Math.round(lb * 10) / 10); }
      else if (type === `${Q}BodyFatPercentage`) {
        // Written as a fraction with the unit "%". Anything above 1 is already a percentage.
        let p = num(v); if (p > 0 && p <= 1) p *= 100;
        p = within(p, 2, 75); if (p) last(out.fat, a, Math.round(p * 10) / 10);
      } else { const r = within(Math.round(num(v)), 25, 150); if (r) last(out.rhr, a, r); }
      return;
    }
    if (tag.startsWith('<Workout ') || /^<Workout\s/.test(tag)) { finish(); cur = { tag, distM: null, kcal: null, hr: null, indoor: false, file: null }; if (/\/>$/.test(tag)) finish(); return; }
    if (tag === '</Workout>') return finish();
    if (!cur) return;
    if (tag.startsWith('<WorkoutStatistics')) {
      const t = attr(tag, 'type') || '', unit = attr(tag, 'unit');
      if (t.startsWith(`${Q}Distance`)) { const m = conv(attr(tag, 'sum'), unit, TO_M); if (m > (cur.distM || 0)) cur.distM = m; }
      else if (t === `${Q}ActiveEnergyBurned`) { const k = conv(attr(tag, 'sum'), unit, TO_KCAL); if (k > 0) cur.kcal = k; }
      else if (t === `${Q}HeartRate`) { const h = num(attr(tag, 'average')); if (h > 0) cur.hr = h; const m = num(attr(tag, 'maximum')); if (m > 0) cur.maxHR = m; }
    } else if (tag.startsWith('<MetadataEntry')) { if (/key="HKIndoorWorkout"/.test(tag) && attr(tag, 'value') === '1') cur.indoor = true; }
    else if (tag.startsWith('<FileReference')) cur.file = attr(tag, 'path');
  };
  return {
    push(chunk) {
      buf += chunk;
      if (!seen && /<HealthData[\s>]/.test(buf)) seen = true;
      // A tag cut in half waits for the next chunk. "<" cannot appear inside an
      // attribute, so the last one in the buffer is where that tag starts.
      const cutAt = buf.lastIndexOf('<');
      const ready = cutAt < 0 ? '' : buf.slice(0, cutAt);
      TAG.lastIndex = 0;
      for (let m; (m = TAG.exec(ready));) handle(m[0], m[1]);
      buf = cutAt < 0 ? buf.slice(-64) : buf.slice(cutAt);
      if (buf.length > 1e6) buf = '';                       // not XML
    },
    end() {
      TAG.lastIndex = 0;
      for (let m; (m = TAG.exec(buf));) handle(m[0], m[1]);
      finish();
      if (!seen) throw new Error('not-health');
      const days = [...new Set([...out.weight.keys(), ...out.fat.keys()])].sort();
      return { workouts: out.workouts, sleep: nights(out.sleep),
        body: days.map((k) => { const w = out.weight.get(k), f = out.fat.get(k); return { ms: (w || f).ms, day: k, weight: w?.v ?? null, fat: f?.v ?? null }; }),
        rhr: [...out.rhr.entries()].map(([day, r]) => ({ day, ms: r.ms, v: r.v })) };
    },
  };
}
export async function scanApple(stream, cancelled = () => false) {
  const s = appleScanner(), r = stream.pipeThrough(new TextDecoderStream()).getReader();
  for (let i = 0; ; i++) {
    const { done, value } = await r.read();
    if (done) return s.end();
    s.push(value);
    if (cancelled()) { await r.cancel(); throw new Error('cancelled'); }
    if (i % 16 === 15) await new Promise((f) => setTimeout(f));   // let the page breathe
  }
}

// Sleep arrives as many short stages, often from a watch, a phone and an app at
// once. Per source, segments less than two hours apart are one sleep; each
// morning keeps its longest one, from the source that recorded real sleep
// rather than only time in bed. Overlapping stages count once.
export function nights(segs) {
  const bySrc = new Map();
  for (const s of segs) { if (!bySrc.has(s.src)) bySrc.set(s.src, []); bySrc.get(s.src).push(s); }
  const best = new Map();
  for (const list of bySrc.values()) {
    list.sort((x, y) => x.a.ms - y.a.ms);
    let run = [], end = 0;
    const close = () => {
      if (!run.length) return;
      const asleep = run.filter((s) => s.kind === 'asleep'), use = asleep.length ? asleep : run.filter((s) => s.kind === 'bed');
      if (use.length) {
        let ms = 0, to = -Infinity, lastSeg = use[0];
        for (const s of use) { ms += Math.max(0, s.b.ms - Math.max(s.a.ms, to)); if (s.b.ms > to) { to = s.b.ms; lastSeg = s; } }
        const n = { day: lastSeg.b.day, bed: use[0].a.hm, wake: lastSeg.b.hm, hours: Math.round(ms / 36e3) / 100, asleep: !!asleep.length };
        const p = best.get(n.day);
        if (n.hours >= 1 && n.hours <= 20 && (!p || (n.asleep && !p.asleep) || (n.asleep === p.asleep && n.hours > p.hours))) best.set(n.day, n);
      }
      run = [];
    };
    for (const s of list) { if (run.length && s.a.ms - end > 72e5) close(); if (!run.length) end = 0; run.push(s); end = Math.max(end, s.b.ms); }
    close();
  }
  return [...best.values()].sort((x, y) => (x.day < y.day ? -1 : 1));
}

// ── STRAVA activities.csv ────────────────────────────────────────────────────
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// "Apr 3, 2026, 7:15:00 AM" or "3 Apr 2026, 07:15:00", as clock fields.
export function stravaDate(s) {
  const t = String(s || '').replace(/[\u202f\u00a0]/g, ' ').trim();
  let m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))? ?([AP]M)?$/i.exec(t), d, mo;
  if (m) [mo, d] = [m[1], m[2]];
  else { m = /^(\d{1,2}) ([A-Za-z]{3})[a-z]*\.?,? (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))? ?([AP]M)?$/i.exec(t); if (m) [d, mo] = [m[1], m[2]]; }
  if (m) {
    const i = MON.indexOf(mo.toLowerCase()); if (i < 0) return null;
    const ap = (m[7] || '').toUpperCase(), h = (+m[4] % (ap ? 12 : 24)) + (ap === 'PM' ? 12 : 0);
    return [+m[3], i, +d, h, +m[5], +(m[6] || 0)];
  }
  m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(t);
  return m ? [+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]] : null;
}
const asUTC = (f) => Date.UTC(...f), asLocal = (f) => new Date(...f).getTime();

/**
 * rows: parsed CSV, header first. `fileStart(name)` resolves to the first
 * timestamp in an activity's own GPX or TCX file, or null.
 */
export async function parseStrava(rows, fileStart = async () => null) {
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const all = (n) => head.reduce((l, h, i) => (h === n ? [...l, i] : l), []);
  const col = (n) => all(n)[0] ?? -1;
  const at = { date: col('activity date'), name: col('activity name'), type: col('activity type'), file: col('filename'), hr: col('average heart rate'), maxHR: col('max heart rate'), kcal: col('calories'), climb: col('elevation gain'), watts: col('average watts') };
  const move = all('moving time'), took = all('elapsed time'), dist = all('distance');
  if (at.date < 0 || at.type < 0 || !took.length) throw new Error('strava-columns');
  const val = (r, i) => (i < 0 ? NaN : num(String(r[i] ?? '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.')));
  const pick = (r, cols) => cols.map((i) => val(r, i)).find((v) => v > 0) ?? NaN;
  const items = rows.slice(1).map((r) => ({ r, f: stravaDate(r[at.date]), sec: pick(r, move) || pick(r, took), d: dist.map((i) => val(r, i)).filter((v) => v > 0) })).filter((x) => x.f);

  // Distance appears once or twice, in kilometres and in metres, and which is
  // which is not labelled. With two, the metres are the larger. With one, the
  // speeds say: nobody averages 10 m an hour, and nobody runs 3 km a second.
  const speeds = items.filter((x) => x.d.length && x.sec > 0).map((x) => Math.max(...x.d) / x.sec).sort((a, b) => a - b);
  const scale = speeds.length && speeds[speeds.length >> 1] < 0.1 ? 1000 : 1;

  // The date has no timezone. Strava writes UTC; where an activity's own file
  // can be read, its timestamp settles it.
  let clock = asUTC;
  if (at.file >= 0) {
    let tries = 0;
    for (const x of items) {
      const name = String(x.r[at.file] || '').trim();
      if (!/\.(gpx|tcx|fit)(\.gz)?$/i.test(name) || tries++ >= 5) continue;
      const t = await fileStart(name).catch(() => null);
      if (!t) continue;
      if (Math.abs(asUTC(x.f) - t) < 9e5) break;
      if (Math.abs(asLocal(x.f) - t) < 9e5) { clock = asLocal; break; }
    }
  }
  return items.map((x) => {
    const kind = stravaKind(x.r[at.type]);
    return workout({ kind, start: clock(x.f), sec: x.sec, distM: x.d.length ? Math.max(...x.d) * scale : NaN, hr: val(x.r, at.hr), maxHR: val(x.r, at.maxHR), kcal: val(x.r, at.kcal), climbM: val(x.r, at.climb), watts: val(x.r, at.watts),
      name: at.name >= 0 ? x.r[at.name] : '', indoor: /virtual/i.test(x.r[at.type]), from: 'strava', file: at.file >= 0 ? String(x.r[at.file] || '').trim() : null });
  }).filter(Boolean);
}

// ── GPX AND TCX ──────────────────────────────────────────────────────────────
const inner = (xml, name) => { const m = new RegExp(`<(?:\\w+:)?${name}(?:\\s[^>]*)?>\\s*(?:<!\\[CDATA\\[)?([^<\\]]*)`).exec(xml); return m ? unesc(m[1].trim()) : null; };
function points(xml, tag, read) {
  const re = new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*)>([\\s\\S]*?)</(?:\\w+:)?${tag}>`, 'g'), out = [];
  for (let m; (m = re.exec(xml)) && out.length < 200000;) { const p = read(m[1], m[2]); if (p) out.push(p); }
  return out;
}
const okLL = (la, lo) => Math.abs(la) <= 90 && Math.abs(lo) <= 180;
const kindOf = (s) => {
  const t = String(s || '').toLowerCase();
  return /wheelchair/.test(t) ? C('push', 'push') : /hand ?cycl/.test(t) ? C('hand', 'hand') : /run|^9$/.test(t) ? C('run', 'run') : /hik/.test(t) ? C('hike', 'hike') : /walk|^10$/.test(t) ? C('walk', 'walk') : /rid|bik|cycl|^1$/.test(t) ? C('bike', 'ride') : null;
};

/** One activity from a GPX or TCX file: the workout and its route. */
export function parseTrack(xml, from = 'file') {
  const tcx = /<(?:\w+:)?TrainingCenterDatabase/.test(xml);
  if (!tcx && !/<(?:\w+:)?gpx[\s>]/.test(xml)) throw new Error('not-a-track');
  let pts, type, name = '', hrs = [], sec = NaN, distM = NaN, kcal = NaN;
  if (tcx) {
    type = attr(/<(?:\w+:)?Activity\b[^>]*>/.exec(xml)?.[0] || '', 'Sport');
    name = inner(xml, 'Notes') || '';
    pts = points(xml, 'Trackpoint', (_, b) => {
      const t = Date.parse(inner(b, 'Time')), la = num(inner(b, 'LatitudeDegrees') ?? 'x'), lo = num(inner(b, 'LongitudeDegrees') ?? 'x');
      const h = num(/<(?:\w+:)?HeartRateBpm[^>]*>\s*<(?:\w+:)?Value>\s*(\d+)/.exec(b)?.[1] ?? 'x'); if (h > 0) hrs.push(h);
      return Number.isFinite(t) ? { t, la, lo, hr: h > 0 ? h : 0, alt: num(inner(b, 'AltitudeMeters') ?? 'x') } : null;
    });
    const laps = points(xml, 'Lap', (a, b) => ({ s: num(inner(b, 'TotalTimeSeconds')), d: num(inner(b.replace(/<(?:\w+:)?Track>[\s\S]*?<\/(?:\w+:)?Track>/g, ''), 'DistanceMeters') ?? 'x'), k: num(inner(b, 'Calories') ?? 'x'), t: Date.parse(attr(` ${a}`, 'StartTime')) }));
    const sum = (k) => laps.reduce((n, l) => n + (l[k] > 0 ? l[k] : 0), 0) || NaN;
    sec = sum('s'); distM = sum('d'); kcal = sum('k');
    if (!pts.length && laps.length && Number.isFinite(laps[0].t)) pts = [{ t: laps[0].t, la: NaN, lo: NaN, alt: NaN }];
  } else {
    const trk = xml.slice(Math.max(0, xml.search(/<(?:\w+:)?trk[\s>]/)));
    type = inner(trk, 'type'); name = inner(trk, 'name') || '';
    pts = points(trk, 'trkpt', (a, b) => {
      const h = num(inner(b, 'hr') ?? 'x'); if (h > 0) hrs.push(h);
      const t = Date.parse(inner(b, 'time'));
      return Number.isFinite(t) ? { t, hr: h > 0 ? h : 0, la: num(attr(` ${a}`, 'lat')), lo: num(attr(` ${a}`, 'lon')), alt: num(inner(b, 'ele') ?? 'x') } : null;
    });
  }
  if (!pts.length) throw new Error('no-times');
  const t0 = pts[0].t, end = pts[pts.length - 1].t;
  if (!(sec > 0)) sec = (end - t0) / 1000;
  const r = buildRoute(pts, distM > 0 ? distM : null);
  const guess = r.distM / sec > 4.5 ? C('bike', 'ride') : r.distM / sec > 2 ? C('run', 'run') : C('walk', 'walk');
  const bins = binsOf(pts), w = workout({ kind: kindOf(type) || guess, start: t0, sec, maxHR: bins?.max, distM: distM > 0 ? distM : r.distM, hr: hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : NaN, kcal, name, from });
  if (!w) throw new Error('no-times');
  return { workout: heartIn(w, bins), route: r.route, pts, sure: !!kindOf(type) };
}
const heartIn = (w, b) => { if (b) w.hrBins = { at: b.at, s: b.s }; return w; };

// The numbers of the sports a watch can be set to, and within one of them.
const FIT_SPORT = { 1: C('run', 'run'), 2: C('bike', 'ride'), 5: C('swim'), 6: A('Basketball'), 7: A('Soccer'), 8: A('Tennis'), 11: C('walk', 'walk'), 13: A('Custom', 'Skiing'), 14: A('Custom', 'Skiing'), 15: C('row'), 17: C('hike', 'hike'), 21: C('bike', 'ride'), 25: A('Custom', 'Golf'), 31: A('Custom', 'Climbing'), 33: A('Custom', 'Skating'), 47: A('Boxing') };
const FIT_SUB = { 12: C('hand', 'hand'), 14: C('row'), 15: C('elliptical'), 16: C('other'), 20: A('Weightlifting'), 26: C('other'), 43: A('Yoga'), 44: A('Custom', 'Pilates'), 70: A('HIIT') };
const INSIDE = new Set([1, 5, 6, 14, 27, 45, 58]);

/** The activities in a FIT file, each as parseTrack() gives one. */
export function parseFit(u8) {
  const f = readFit(u8); if (f.type !== null && f.type !== 4) throw new Error('fit-other');   // settings, a course, a day of steps
  const rec = f.records.filter((r) => r.t > Date.UTC(1990, 0, 2)).sort((a, b) => a.t - b.t);
  // Between two sports of a triathlon a watch writes the change as one too (3).
  const said = f.sessions.filter((s) => s.sport !== 3 && (s.start > 0 || s.t > 0)), list = said.length ? said : rec.length > 1 ? [{ start: rec[0].t }] : [];
  const out = [];
  for (const s of list) {
    const start = s.start > 0 ? s.start : s.t - (s.took || s.timer || 0) * 1000, until = s.start > 0 && s.took > 0 ? start + s.took * 1000 : s.t > start ? s.t : Infinity;
    const pts = rec.filter((r) => r.t >= start - 2000 && r.t <= until + 2000), last = pts.at(-1), far = pts.map((r) => r.d).filter((d) => d >= 0);
    const sec = s.timer > 0 ? s.timer : last ? (last.t - pts[0].t) / 1000 : s.took, distM = s.distM > 0 ? s.distM : far.length > 1 ? far.at(-1) - far[0] : NaN;
    const beats = pts.filter((r) => r.hr >= 30 && r.hr <= 250), bins = binsOf(pts), r = buildRoute(pts, distM > 0 ? distM : null), line = buildRoute(pts).distM;
    // A line on the map four times as long as the distance, or a fourth of it, is not the same walk.
    if (distM > 500 && line > 500 && (line > distM * 4 || line < distM / 4)) throw new Error('fit-odd');
    const sub = own(FIT_SUB, s.sub), kind = sub || own(FIT_SPORT, s.sport), rate = (distM > 0 ? distM : r.distM) / sec, guess = !(rate > 0) ? A('Custom', 'Workout') : rate > 4.5 ? C('bike', 'ride') : rate > 2 ? C('run', 'run') : C('walk', 'walk');
    const w = workout({ kind: kind || (s.sport > 0 ? A('Custom', 'Workout') : guess), start, sec, distM: distM > 0 ? distM : r.distM, hr: s.hr || (beats.length ? beats.reduce((a, b) => a + b.hr, 0) / beats.length : NaN), maxHR: s.maxHR || bins?.max, kcal: s.kcal, climbM: s.climbM, watts: s.watts, indoor: INSIDE.has(s.sub), from: 'file' });
    if (w) out.push({ workout: heartIn(w, bins), route: r.route, pts, sure: !!kind || s.sport > 0 });
  }
  if (!out.length) throw new Error('no-times');
  return out;
}

// Points → the app's route shape [lat, lon, seconds, metres, altitude?]. The
// distance along it is scaled to the recorded total, which a watch measures
// better than a sum over jittery fixes.
export function buildRoute(pts, totalM = null) {
  const ok = pts.filter((p) => okLL(p.la, p.lo));
  if (ok.length < 2) return { route: [], distM: totalM || 0 };
  let d = 0; const cum = [0];
  for (let i = 1; i < ok.length; i++) { d += haversine({ lat: ok[i - 1].la, lon: ok[i - 1].lo }, { lat: ok[i].la, lon: ok[i].lo }); cum.push(d); }
  const k = totalM && d > 0 ? totalM / d : 1, t0 = ok[0].t;
  const raw = ok.map((p, i) => { const q = [p.la, p.lo, Math.max(0, Math.round((p.t - t0) / 100) / 10), Math.round(cum[i] * k * 10) / 10]; if (Number.isFinite(p.alt)) q.push(Math.round(p.alt * 10) / 10); return q; });
  return { route: simplify(raw, 3, 300, chartEvery(d * k)), distM: d * k, raw };
}
/** Seconds taken for each full `splitM` along a route. */
export function splitsOf(raw, splitM) {
  const out = []; let last = 0, next = splitM;
  for (let i = 1; i < (raw || []).length; i++) while (raw[i][3] >= next) {
    const [, , e0, d0] = raw[i - 1], [, , e1, d1] = raw[i];
    const e = d1 > d0 ? e0 + (e1 - e0) * ((next - d0) / (d1 - d0)) : e1;
    out.push(Math.round((e - last) * 10) / 10); last = e; next += splitM;
  }
  return out;
}

// ── WHAT IS ALREADY THERE ────────────────────────────────────────────────────
// Strava writes to Apple Health, a watch records the workout someone also
// logged here, and the same export gets imported twice. All three are the same
// workout seen again.
const startOf = (e) => Date.parse(e?.date);
const exact = (e) => !!e?.from || ['gps', 'track', 'treadmill', 'indoor'].includes(e?.source);
const near = (a, b, tol) => a > 0 && b > 0 && Math.abs(a - b) <= tol * Math.max(a, b);

/** Split workouts into new ones and ones the log already has. */
export function newWorkouts(list, state) {
  const taken = (state.cardioLog || []).map((e) => ({ log: 'cardio', id: e?.id, mapless: !e?.route && !e?.routeKept, beatless: !(Number(e?.avgHR) > 0), type: e?.type, start: startOf(e), sec: Number(e?.timeSec) || Number(e?.durationMinutes) * 60, distM: Number(e?.distM) || Number(e?.distanceMiles) * MI || 0, exact: exact(e) })).filter((e) => Number.isFinite(e.start));
  for (const e of state.activityLog || []) taken.push({ log: 'activity', type: e?.type, day: e?.date, start: Number(e?.start) || NaN, sec: Number(e?.durationMin) * 60, exact: Number(e?.start) > 0 });
  const lifts = [...(state.workoutLog || []), ...(state.sessions || [])].filter((w) => w && w.type !== 'mobility' && w.workoutType !== 'mobility').map(startOf).filter(Number.isFinite);
  const lifted = (w, day) => lifts.some((t) => dayKey(t) === day || Math.abs(t - w.start) < 108e5);   // or within three hours, across midnight
  const hiit = new Set((state.hiitState?.logs || []).map((h) => (/^\d{4}-\d{2}-\d{2}$/.test(h?.date) ? h.date : dayKey(startOf(h)))));
  const fresh = [], dupes = [];
  for (const w of [...list].sort((a, b) => a.start - b.start)) {
    const day = dayKey(w.start);
    const same = (t) => {
      if (Number.isFinite(t.start) && t.exact) {                       // both know when they began
        const over = Math.min(t.start + t.sec * 1000, w.start + w.sec * 1000) - Math.max(t.start, w.start);
        return over > 500 * Math.min(t.sec, w.sec);                    // the shorter one is half inside the other
      }
      if (t.log !== w.log || t.type !== w.type || (t.day || dayKey(t.start)) !== day) return false;
      return t.distM && w.distM ? near(t.distM, w.distM, 0.05) : near(t.sec, w.sec, 0.15);   // typed in by hand
    };
    const hit = taken.find(same);
    if (hit?.id && (hit.mapless || (hit.beatless && w.hr))) Object.assign(w, { hit: hit.id, needs: { map: hit.mapless, heart: hit.beatless && !!w.hr } });                                  // ours, without its map: this file may have it
    const dup = !!hit || (w.type === 'Weightlifting' && lifted(w, day)) || (w.type === 'HIIT' && hiit.has(day));
    (dup ? dupes : fresh).push(w);
    if (!dup) taken.push({ ...w, id: null, mapless: false, day, exact: true });
  }
  return { fresh, dupes };
}
export function newDays(list, haveDays) { return list.filter((x) => !haveDays.has(x.day)); }
