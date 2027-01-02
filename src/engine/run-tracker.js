// ═══════════════════════════════════════════
//   FITNESS FORGE — Run tracker engine
// ═══════════════════════════════════════════
//
// Pure functions for a live run: GPS fix filtering and distance, track laps,
// treadmill integration, splits, the exact moment a goal distance is crossed,
// pace, route simplification and personal bests. No DOM, no clocks of its own —
// every function takes the time it should reason about, so all of it runs
// under Node for tests (tools/test-run-tracker.mjs).
//
// Honest about GPS: a phone fix is typically good to 3–10 m, so a GPS mile is
// an estimate (usually within 1–3%). The filtering below keeps that error from
// growing — standing still must not add distance — but cannot remove it. For
// an official time, a measured course or track laps are the reliable sources.

import { rng } from './games.js';
export const M_PER_MI = 1609.344;

export const DISTANCES = [
  { id: '400m', m: 400,      label: '400 m' },
  { id: '800m', m: 800,      label: '800 m' },
  { id: '1k',   m: 1000,     label: '1 km' },
  { id: '1600m', m: 1600,    label: '1600 m' },
  { id: '1mi',  m: M_PER_MI, label: '1 mile' },
  { id: '2mi',  m: 2 * M_PER_MI, label: '2 miles' },
  { id: '5k',   m: 5000,     label: '5K' },
  { id: '10k',  m: 10000,    label: '10K' },
  { id: 'half', m: 21097.5,  label: 'Half marathon' },
];
export const RIDE_DISTANCES = [
  { id: 'r5mi',  m: 5 * M_PER_MI,  label: '5 miles' },
  { id: 'r10mi', m: 10 * M_PER_MI, label: '10 miles' },
  { id: 'r20k',  m: 20000,         label: '20 km' },
  { id: 'r25mi', m: 25 * M_PER_MI, label: '25 miles' },
  { id: 'r50k',  m: 50000,         label: '50 km' },
  { id: 'r100k', m: 100000,        label: '100 km' },
];
export const TIMES = [600, 1200, 1800, 2700, 3600];   // 10 / 20 / 30 / 45 / 60 min

// What is being tracked. Each kind sets how the GPS filter behaves (a bike
// goes faster and turns harder than a walker), whether pace or speed is the
// natural read-out, which ways of measuring make sense, and how it is filed:
// `type` is the Cardio-log type, `gpx`/`tcx` the export labels.
export const ACTIVITIES = [
  { id: 'run',  label: 'Run',  icon: '🏃', type: 'run',  maxMps: 11, accel: 0.8, sources: ['gps', 'track', 'treadmill'], show: 'pace',  gpx: 'running', tcx: 'Running' },
  { id: 'walk', label: 'Walk', icon: '🚶', type: 'walk', maxMps: 11, accel: 0.8, sources: ['gps', 'track', 'treadmill'], show: 'pace',  gpx: 'walking', tcx: 'Other' },
  { id: 'hike', label: 'Hike', icon: '🥾', type: 'hike', maxMps: 11, accel: 0.8, sources: ['gps'],                       show: 'pace',  gpx: 'hiking',  tcx: 'Other' },
  // A walk with a weighted pack. It is kept apart: slower is not worse there.
  { id: 'ruck', label: 'Ruck', icon: '🎒', type: 'walk', maxMps: 11, accel: 0.8, sources: ['gps', 'track', 'treadmill'], show: 'pace', gpx: 'walking', tcx: 'Other' },
  { id: 'ride', label: 'Ride', icon: '🚴', type: 'bike', maxMps: 25, accel: 1.5, sources: ['gps', 'indoor'],                     show: 'speed', gpx: 'cycling', tcx: 'Biking' },
  // By the arms. `wheels`: shown to whoever said they use a wheelchair, or has done one.
  { id: 'push', label: 'Wheelchair push', short: 'Push', icon: '🦽', type: 'push', maxMps: 16, accel: 0.8, sources: ['gps', 'track', 'indoor'], show: 'pace', gpx: 'wheelchair', tcx: 'Other', wheels: true },
  { id: 'hand', label: 'Hand cycle ride', short: 'Hand cycle', icon: '🚴', type: 'hand', maxMps: 22, accel: 1.2, sources: ['gps', 'indoor'], show: 'speed', gpx: 'handcycling', tcx: 'Other', wheels: true },
];
export const activityOf = (id) => ACTIVITIES.find((a) => a.id === id) || ACTIVITIES[0];
export const distancesFor = (act) => (act === 'ride' || act === 'hand' ? RIDE_DISTANCES : DISTANCES);
export const ALL_DISTANCES = [...DISTANCES, ...RIDE_DISTANCES];

// ── GEOMETRY ─────────────────────────────────────────────────────────────────
const R_EARTH = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

// ── RUN STATE ────────────────────────────────────────────────────────────────
// goal: { kind: 'distance', m, id? } | { kind: 'time', sec } | { kind: 'open' }
// source: 'gps' | 'track' | 'treadmill' | 'indoor' (a bike that stands still: the clock only)
export function createRun({ source = 'gps', activity = 'run', goal = { kind: 'open' }, splitM = M_PER_MI, lapM = 400, speedMps = 0, incline = 0, autoFinish = true, now }) {
  const act = activityOf(activity);
  return {
    v: 1, source, activity: act.id, maxMps: act.maxMps, accel: act.accel, goal, splitM: splitM > 0 ? splitM : M_PER_MI, lapM: lapM > 0 ? lapM : 400, autoFinish,
    t0: now, pausedMs: 0, pausedAt: null, dist: 0,
    last: null, kf: null, origin: null,   // GPS: last counted point + Kalman state + local-plane origin
    hist: [],                   // recent { e, d } for pace, ~60 s
    route: [],                  // [[lat, lon, e, d, alt?], …] — a point every ~8 m: elapsed s, distance m, altitude m
    splits: [],                 // [{ n, d, e }] elapsed seconds at each split boundary
    laps: [],                   // track: elapsed seconds at each lap tap
    speed: { mps: speedMps },   // treadmill: current belt speed
    incline: clampIncline(incline),
    belt: source === 'treadmill' ? [[0, clampSpeed(speedMps), clampIncline(incline)]] : [],  // [[e, m/s, incline %], …] every change
    cal: null,                  // treadmill calibration { k, m, raw }
    fixes: { used: 0, poor: 0, jitter: 0, jump: 0 }, maxAcc: 25, lastGood: null, gaps: 0,
    finish: null,               // { e, d, auto }
    steps: goal.kind === 'intervals' ? planSteps(goal) : null, step: 0, stepAt: { e: 0, d: 0 }, segs: [],   // intervals: what is done, and where this step began
    auto: false, hold: null, stopMs: 0,   // auto-pause: on or not, where it stopped, time stood still
  };
}

// A run read back from a draft: numbers where numbers belong, or null when
// it cannot be carried on.
const fin = Number.isFinite, pairs = (l, n) => (Array.isArray(l) ? l.filter((p) => Array.isArray(p) && p.length >= n && p.every(fin)) : []);
export function cleanRun(r, now) {
  if (!r || typeof r !== 'object' || !fin(r.t0) || r.t0 > now + 6e4 || !['gps', 'track', 'treadmill', 'indoor'].includes(r.source)) return null;
  if (![r.route, r.splits, r.hist, r.laps].every(Array.isArray)) return null;
  const n = createRun({ source: r.source, activity: r.activity, splitM: fin(r.splitM) && r.splitM >= 50 ? r.splitM : undefined, lapM: fin(r.lapM) ? r.lapM : 400, now: r.t0 }), num = (v, d = 0, hi = 1e7) => (fin(v) ? Math.max(0, Math.min(hi, v)) : d);
  const ed = (l) => l.filter((x) => fin(x?.e) && fin(x?.d)).map((x) => ({ ...(fin(x.n) ? { n: x.n } : {}), e: x.e, d: x.d }));
  const last = r.last && ['x', 'y', 'e'].every((k) => fin(r.last[k])) ? r.last : null, kf = r.kf && fin(r.kf.e) && [r.kf.x, r.kf.y].every((k) => k && Object.values(k).every(fin)) ? r.kf : null, origin = fin(r.origin?.lat) && fin(r.origin?.lon) && fin(r.origin?.cos) ? r.origin : null;
  Object.assign(n, r, { activity: n.activity, maxMps: n.maxMps, accel: n.accel, splitM: n.splitM, lapM: n.lapM, goal: r.goal && typeof r.goal === 'object' ? r.goal : { kind: 'open' }, steps: null, pausedMs: num(r.pausedMs, 0, 1e12), pausedAt: fin(r.pausedAt) ? r.pausedAt : null, dist: num(r.dist),
    last: origin && kf ? last : null, kf: origin && last ? kf : null, origin, hist: ed(r.hist), route: pairs(r.route, 4), splits: ed(r.splits), laps: r.laps.filter(fin), speed: { ...n.speed, ...(fin(r.speed?.mps) ? r.speed : {}) }, incline: clampIncline(num(Math.abs(r.incline)) * (r.incline < 0 ? -1 : 1)),
    belt: r.source === 'treadmill' ? pairs(r.belt, 3) : [], cal: r.cal && [r.cal.k, r.cal.m, r.cal.raw].every(fin) ? r.cal : null, fixes: Object.fromEntries(['used', 'poor', 'jitter', 'jump'].map((k) => [k, num(r.fixes?.[k])])), maxAcc: num(r.maxAcc, 25, 40), lastGood: fin(r.lastGood) ? r.lastGood : null, gaps: num(r.gaps), gapSec: num(r.gapSec), stopMs: num(r.stopMs, 0, 1e12),
    finish: fin(r.finish?.e) && fin(r.finish?.d) ? r.finish : null, hold: r.hold && fin(r.hold.x) && fin(r.hold.y) ? r.hold : null, auto: !!r.auto, autoFinish: !!r.autoFinish });
  if (n.source === 'treadmill' && !n.belt.length) n.belt = [[0, clampSpeed(n.speed.mps), n.incline]];
  if (n.hold && n.pausedAt == null) n.hold = null;
  if (!(fin(r.reached?.e) && r.reached.e > 0 && fin(r.reached.d))) delete n.reached;
  if (!fin(r.goE)) delete n.goE;
  return n;
}

// ── INTERVALS ────────────────────────────────────────────────────────────────
// goal: { kind: 'intervals', warm, cool (seconds, 0 for none), reps, work, rest }
// where work and rest are { m } or { sec }.
const size = (x, d) => (Number(x?.m) >= 50 && Number(x.m) <= 10000 ? { m: Math.round(Number(x.m)) } : Number(x?.sec) >= 5 && Number(x.sec) <= 3600 ? { sec: Math.round(Number(x.sec)) } : d);
// A chase: hard bits of 20 to 60 seconds at moments nobody is told beforehand,
// worked out from a seed so that a run picked up after a reload is the same one.
export const CHASE_MIN = [10, 15, 20, 30];
export function chaseSteps(mins, seed) {
  const r = rng(seed), pick = (lo, hi) => Math.round((lo + r() * (hi - lo)) / 5) * 5, out = [], end = mins * 60; let t = 0, n = 0;
  while (end - t > 140) { const rest = pick(60, 150), work = Math.min(pick(20, 60), end - t - rest); if (work < 20) break; n++; out.push({ k: 'rest', n: n - 1, sec: rest }, { k: 'work', n, sec: work }); t += rest + work; }
  return end - t >= 5 ? [...out, { k: 'rest', n, sec: end - t }] : out;
}
// Got away: clearly quicker than the easy stretch just before it. Only what was
// measured counts, so a stretch with no distance is no answer.
export function chaseScore(segs) {
  let n = 0, away = 0; const each = [];
  segs.forEach((s, i) => { if (s.k !== 'work') return; const b = segs[i - 1], v = s.m / s.sec, u = b?.m > 0 && b.sec > 0 ? b.m / b.sec : 0; if (!(v > 0) || !(u > 0)) { each.push(null); return; } n++; const ok = v >= u * 1.12; if (ok) away++; each.push(ok); });
  return { n, away, each };
}
export function cleanIntervals(g) {
  const min = (v) => Math.max(0, Math.min(3600, Math.round(Number(v) || 0)));
  if (g?.chase) { const mins = CHASE_MIN.includes(Number(g.mins)) ? Number(g.mins) : 20, seed = Math.floor(Math.abs(Number(g.seed) || 0)) % 4294967296; return { kind: 'intervals', chase: true, mins, seed, warm: min(g.warm), cool: min(g.cool), reps: chaseSteps(mins, seed).filter((x) => x.k === 'work').length, work: { sec: 40 }, rest: { sec: 90 } }; }
  return { kind: 'intervals', warm: min(g?.warm), cool: min(g?.cool), reps: Math.max(1, Math.min(50, Math.round(Number(g?.reps) || 6))), work: size(g?.work, { m: 400 }), rest: size(g?.rest, { sec: 90 }) };
}
export function planSteps(goal) {
  const g = cleanIntervals(goal), out = [];
  if (g.warm) out.push({ k: 'warm', sec: g.warm });
  if (g.chase) { out.push(...chaseSteps(g.mins, g.seed)); if (g.cool) out.push({ k: 'cool', sec: g.cool }); return out; }
  for (let n = 1; n <= g.reps; n++) { out.push({ k: 'work', n, ...g.work }); if (n < g.reps) out.push({ k: 'rest', n, ...g.rest }); }
  if (g.cool) out.push({ k: 'cool', sec: g.cool });
  return out;
}
function endStep(run, e, d) {
  const st = run.steps[run.step], seg = { k: st.k, ...(st.n ? { n: st.n } : {}), sec: Math.round((e - run.stepAt.e) * 10) / 10, m: Math.round(Math.max(0, d - run.stepAt.d)) };
  run.segs.push(seg); run.step++; run.stepAt = { e, d };
  const next = run.steps[run.step] || null, ev = [{ type: 'step', done: seg, next }];
  if (!next && !run.finish) { run.finish = { e, d: Math.max(d, run.dist), auto: true }; ev.push({ type: 'finish', e, d: run.finish.d }); }
  return ev;
}
// Steps that ended between two moments, each at the instant it did.
function stepsBetween(run, e1, d1, e2, d2) {
  const ev = [];
  while (run.steps && !run.finish && run.step < run.steps.length) {
    const st = run.steps[run.step];
    if (st.sec) {
      const at = run.stepAt.e + st.sec;
      if (at > e2 + 1e-9) break;
      ev.push(...endStep(run, at, Math.max(run.stepAt.d, e2 > e1 ? d1 + (d2 - d1) * Math.max(0, Math.min(1, (at - e1) / (e2 - e1))) : d2)));
    } else {
      const at = run.stepAt.d + st.m;
      if (run.source === 'track' || at > d2 + 1e-6 || d2 <= d1) break;       // laps say when, on a track
      ev.push(...endStep(run, Math.max(run.stepAt.e, e1 + ((at - d1) / (d2 - d1)) * (e2 - e1)), at));
    }
  }
  return ev;
}
// "Next": on a track it is how a distance step ends, credited with its length;
// anywhere else it cuts the step short.
export function nextStep(run, now) {
  if (!run.steps || run.finish || run.pausedAt != null || run.step >= run.steps.length) return [];
  const st = run.steps[run.step], e = elapsed(run, now);
  if (run.source === 'treadmill') run.dist = Math.max(run.dist, beltAt(run, e).d);
  if (run.source === 'track' && st.m) { run.dist += st.m; run.hist.push({ e, d: run.dist }); }
  return endStep(run, e, run.dist);
}
// What is left of this step: { st, sec } or { st, m }.
export function stepLeft(run, now) {
  const st = run.steps?.[run.step]; if (!st) return null;
  return st.sec ? { st, sec: Math.max(0, run.stepAt.e + st.sec - elapsed(run, now)) } : { st, m: Math.max(0, run.stepAt.d + st.m - run.dist) };
}

// ── AUTO-PAUSE ───────────────────────────────────────────────────────────────
// Standing still is no counted distance for a while with fixes still arriving
// (no fixes is a tunnel, not a stop). The clock goes back to when it began, and
// on setting off again the first metres are counted from where it stopped.
const STILL = { run: 16, ride: 8, walk: 20, hike: 25, push: 18, hand: 10 };
const lately = (run) => { const h = run.hist; return h.length > 1 && h.at(-1).e > h[0].e ? Math.max(0.6, (h.at(-1).d - h[0].d) / (h.at(-1).e - h[0].e)) : 1.4; };
export function checkStop(run, now) {
  if (!run.auto || run.source !== 'gps' || run.steps || run.finish || run.pausedAt != null || !run.last || run.fixes.used < 3) return [];
  const e = elapsed(run, now), still = e - Math.max(run.last.e, run.goE || 0);   // counted afresh once moving again
  if (run.lastGood == null || e - run.lastGood > 6 || run.lastGood - Math.max(run.last.e, run.goE || 0) < (STILL[run.activity] || 8)) return [];   // what the fixes say, not the silence after them
  const from = Math.max(run.last.e, run.goE || 0) + Math.min(still, 5 / lately(run));
  run.pausedAt = now - (e - from) * 1000;
  run.hold = { x: run.last.x, y: run.last.y, far: 0 };
  return [{ type: 'stopped' }];
}
function moveOn(run, zx, zy, acc, t) {
  const d = Math.hypot(zx - run.hold.x, zy - run.hold.y);
  if (d <= Math.max(15, 1.5 * acc + 8)) { run.hold.far = 0; return []; }
  if (++run.hold.far < 2) return [];                     // one stray fix is not setting off
  const back = Math.min((t - run.pausedAt) / 1000, d / lately(run)) * 1000, stood = Math.max(0, t - back - run.pausedAt);
  run.pausedMs += stood; run.stopMs = (run.stopMs || 0) + stood; run.pausedAt = null;
  const e = toElapsed(run, t);
  run.last = { ...run.last, x: run.hold.x, y: run.hold.y, e: Math.max(run.last.e, e - back / 1000) };
  run.kf = { e, x: kfInit(zx, acc), y: kfInit(zy, acc) }; run.lastGood = run.goE = e; run.hold = null;
  return [{ type: 'moving' }];
}

export const elapsed = (run, now) => Math.max(0, ((run.pausedAt ?? now) - run.t0 - run.pausedMs) / 1000);
const toElapsed = (run, t) => Math.max(0, (t - run.t0 - run.pausedMs) / 1000);

export function pause(run, now) { if (run.pausedAt == null && !run.finish) run.pausedAt = now; }
export function resume(run, now) {
  if (run.pausedAt == null) return;
  run.pausedMs += now - run.pausedAt;
  run.hold = null;
  run.pausedAt = null;
  if (run.source === 'gps') run.kf = null;             // re-seed: no distance for what happened while paused
}

// Crossing events between two (elapsed, distance) points: every split boundary
// passed, and the goal distance — each timed by interpolation, so a finish is
// the moment the distance was reached, not whenever the next fix happened.
function crossings(run, e1, d1, e2, d2) {
  const ev = stepsBetween(run, e1, d1, e2, d2);
  if (d2 <= d1) return ev;
  const at = (target) => e1 + ((target - d1) / (d2 - d1)) * (e2 - e1);
  let next = (run.splits.length + 1) * run.splitM;
  while (next <= d2 + 1e-9) {
    if (next > d1 - 1e-9) { const s = { n: run.splits.length + 1, d: next, e: at(next) }; run.splits.push(s); ev.push({ type: 'split', ...s }); }
    else run.splits.push({ n: run.splits.length + 1, d: next, e: d1 > 0 ? e1 * next / d1 : 0 });   // one that is missing, or this would never end
    next = (run.splits.length + 1) * run.splitM;
  }
  if (run.goal.kind === 'distance' && !run.finish && d2 >= run.goal.m - 1e-6 && d1 < run.goal.m && run.autoFinish) {
    run.finish = { e: at(run.goal.m), d: run.goal.m, auto: true };
    ev.push({ type: 'finish', e: run.finish.e, d: run.goal.m });
  }
  return ev;
}

// ── GPS: Kalman-smoothed position, then distance ─────────────────────────────
// Raw fixes scatter by several metres even when the phone is still, and adding
// up the zig-zag between scattered points overstates distance badly (a still
// phone "ran" ~900 m in five minutes in testing). Each fix is fed through a
// constant-velocity Kalman filter per axis, in metres on a local flat plane:
// a still phone settles, a moving one is tracked without lag. Distance is then
// measured along the smoothed track, a segment at a time once it is clearly
// longer than the remaining uncertainty.
export const JUMP_MPS = 11;      // faster than any sustained human running
const ACCEL = 0.8;               // m/s² process noise — how hard a runner changes pace/direction (tuned: see tools/test-run-tracker.mjs)
const M_PER_DEG = 111194.9;
function toLocal(run, lat, lon) {
  if (!run.origin) run.origin = { lat, lon, cos: Math.cos(rad(lat)) };
  return [(lon - run.origin.lon) * M_PER_DEG * run.origin.cos, (lat - run.origin.lat) * M_PER_DEG];
}
function kfInit(z, acc) { return { p: z, v: 0, P00: acc * acc, P01: 0, P11: 4 }; }
function kfPredict(k, dt, accel = ACCEL) {
  const q = accel * accel, dt2 = dt * dt;
  const P00 = k.P00 + dt * (2 * k.P01 + dt * k.P11) + q * dt2 * dt2 / 4;
  const P01 = k.P01 + dt * k.P11 + q * dt2 * dt / 2;
  const P11 = k.P11 + q * dt2;
  return { p: k.p + k.v * dt, v: k.v, P00, P01, P11 };
}
function kfUpdate(k, z, r) {
  const S = k.P00 + r, K0 = k.P00 / S, K1 = k.P01 / S, y = z - k.p;
  return { p: k.p + K0 * y, v: k.v + K1 * y, P00: (1 - K0) * k.P00, P01: (1 - K0) * k.P01, P11: k.P11 - K1 * k.P01 };
}

// A stored route point: position, when (elapsed running seconds), how far
// (metres along the smoothed track) and, when the phone reports it, altitude.
// Time is what makes a GPX file uploadable; distance lets the map mark miles.
function routePoint(lat, lon, e, d, alt) {
  const p = [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6, Math.round(e * 10) / 10, Math.round(d)];
  if (Number.isFinite(alt) && Math.abs(alt) < 9000) p.push(Math.round(alt * 10) / 10);
  return p;
}

// One GPS fix: { lat, lon, acc (m), t (epoch ms), alt? (m) }. Returns events.
const BRIDGE = { run: 6.5, walk: 2.6, hike: 2.6, ride: 16, push: 7, hand: 12 };      // m/s, a fast hour of each
export function addFix(run, fix, now = fix.t) {
  if (run.finish || run.source !== 'gps') return [];
  if (!Number.isFinite(fix?.lat) || !Number.isFinite(fix?.lon) || Math.abs(fix.lat) > 90 || Math.abs(fix.lon) > 180) return [];
  const acc = Number.isFinite(fix.acc) && fix.acc > 0 ? fix.acc : 999;
  const e = toElapsed(run, fix.t);
  // Poor fixes are skipped, but if the sky gives nothing better for 15 s the
  // bar drops to 40 m rather than stalling the run.
  if (run.lastGood != null && e - run.lastGood > 15) run.maxAcc = 40;
  if (acc > run.maxAcc) { run.fixes.poor++; return []; }
  const [zx, zy] = toLocal(run, fix.lat, fix.lon);
  const r = Math.max(9, acc * acc);
  if (run.pausedAt != null && run.hold) return moveOn(run, zx, zy, acc, fix.t);
  // The phone was locked or in a tunnel. The way between is not known, so it is
  // the straight line, as long as someone could have covered it on foot (or on
  // wheels): short of the truth, where leaving it out would be far shorter.
  if (run.pausedAt == null && run.kf && run.last && e - run.kf.e > 30) {
    const off = e - run.kf.e, d = Math.hypot(zx - run.last.x, zy - run.last.y), from = run.last;
    if (d > Math.max(30, 3 * acc) && d / off <= (BRIDGE[run.activity] || BRIDGE.run)) {
      run.dist += d; run.gaps++; run.gapSec = (run.gapSec || 0) + off; run.fixes.used++;
      run.kf = { e, x: kfInit(zx, acc), y: kfInit(zy, acc) }; run.lastGood = e; run.last = { x: zx, y: zy, e, lat: fix.lat, lon: fix.lon };
      run.hist = [{ e, d: run.dist }]; if (run.route.length < 5000) run.route.push(routePoint(fix.lat, fix.lon, e, run.dist, fix.alt));
      return [{ type: 'gap', sec: off, d }, ...crossings(run, from.e, run.dist - d, e, run.dist)];
    }
  }
  // While paused (or before the first fix) the filter re-seeds: nothing that
  // happens then may become distance.
  if (run.pausedAt != null || !run.kf || e - run.kf.e > 30) {
    run.kf = { e, x: kfInit(zx, acc), y: kfInit(zy, acc) };
    run.lastGood = e;
    run.last = { x: zx, y: zy, e, lat: fix.lat, lon: fix.lon };
    if (!run.route.length) run.route.push(routePoint(fix.lat, fix.lon, e, run.dist, fix.alt));
    return [];
  }
  const dt = Math.max(0.05, e - run.kf.e);
  const px = kfPredict(run.kf.x, dt, run.accel || ACCEL), py = kfPredict(run.kf.y, dt, run.accel || ACCEL);
  // Gate impossible jumps: farther from the prediction than a runner could
  // have gone, beyond the fixes' own error.
  const inno = Math.hypot(zx - px.p, zy - py.p);
  if (inno > (run.maxMps || JUMP_MPS) * dt + 3 * Math.sqrt(px.P00 + r)) { run.fixes.jump++; return []; }
  run.lastGood = e;
  if (acc <= 20) run.maxAcc = 25;
  run.kf = { e, x: kfUpdate(px, zx, r), y: kfUpdate(py, zy, r) };
  const sx = run.kf.x.p, sy = run.kf.y.p;
  const d = Math.hypot(sx - run.last.x, sy - run.last.y);
  // Advance only once the smoothed step clearly exceeds what is left of the
  // uncertainty — so a still phone's residual drift is not distance.
  const sigma = Math.sqrt(run.kf.x.P00 + run.kf.y.P00);
  if (d < Math.max(10, 1.5 * sigma)) { run.fixes.jitter++; return []; }
  if (dt > 10) run.gaps++;
  run.fixes.used++;
  const d1 = run.dist, e1 = run.last.e;
  run.dist += d;
  const lat = run.origin.lat + sy / M_PER_DEG, lon = run.origin.lon + sx / (M_PER_DEG * run.origin.cos);
  run.last = { x: sx, y: sy, e, lat, lon };
  run.hist.push({ e, d: run.dist });
  while (run.hist.length > 2 && run.hist[0].e < e - 60) run.hist.shift();
  const lr = run.route[run.route.length - 1];
  if (!lr || haversine({ lat: lr[0], lon: lr[1] }, { lat, lon }) >= 8) { if (run.route.length < 5000) run.route.push(routePoint(lat, lon, e, run.dist, fix.alt)); }
  return crossings(run, e1, d1, e, run.dist);
}

// Track: one tap per lap.
export function lap(run, now) {
  if (run.finish || run.source !== 'track' || run.pausedAt != null) return [];
  const e = elapsed(run, now);
  const d1 = run.dist, e1 = run.laps.length ? run.laps[run.laps.length - 1] : 0;
  run.laps.push(e);
  run.dist = run.laps.length * run.lapM;
  run.hist.push({ e, d: run.dist });
  // Laps are exact: a goal that is a whole number of laps finishes on that tap.
  const ev = crossings(run, e1, d1, e, run.dist);
  if (run.goal.kind === 'distance' && !run.finish && run.dist >= run.goal.m - 0.5 && run.autoFinish) {
    run.finish = { e, d: run.goal.m, auto: true };
    ev.push({ type: 'finish', e, d: run.goal.m });
  }
  return ev;
}
// Where the goal sits relative to whole laps: e.g. a mile on a 400 m track is
// 4 laps + 9 m past the start line.
export function trackPlan(goalM, lapM) {
  const laps = Math.floor(goalM / lapM + 1e-9);
  const extra = Math.round((goalM - laps * lapM) * 10) / 10;
  return { laps, extra };
}

// Treadmill: distance is the belt speed integrated over running time. Every
// change of speed or incline is logged, and distance (and climb) are always
// replayed from that log, so a calibration afterwards can rescale the whole
// run exactly — splits included — rather than just the final number.
const clampSpeed = (v) => Math.max(0, Math.min(12, Number(v) || 0));
const clampIncline = (v) => Math.max(-3, Math.min(40, Math.round((Number(v) || 0) * 2) / 2));
function ensureBelt(run) {
  if (Array.isArray(run.belt) && run.belt.length) return;
  // A run drafted before the belt log existed: one segment that lands on the
  // distance it had, then the current speed.
  const since = Number(run.speed?.since) || 0, base = Number(run.speed?.base) || 0, mps = clampSpeed(run.speed?.mps);
  run.belt = since > 0 ? [[0, base / since, 0], [since, mps, 0]] : [[0, mps, 0]];
}
// Distance and climb at elapsed `e`, with every belt speed scaled by `k`.
export function beltAt(run, e, k = run.cal?.k || 1) {
  ensureBelt(run);
  let d = 0, climb = 0;
  const b = run.belt;
  for (let i = 0; i < b.length; i++) {
    const s = b[i][0];
    if (e <= s) break;
    const end = i + 1 < b.length ? Math.min(e, b[i + 1][0]) : e;
    const dd = b[i][1] * k * (end - s);
    const g = Math.max(0, b[i][2] || 0) / 100;          // only uphill counts as climb
    d += dd; climb += dd * g / Math.sqrt(1 + g * g);    // belt distance is along the slope
  }
  return { d, climb };
}
// The elapsed moment the belt reached `target` metres, or null if it never did.
function beltTimeFor(run, target, k) {
  ensureBelt(run);
  let d = 0;
  const b = run.belt;
  for (let i = 0; i < b.length; i++) {
    const s = b[i][0], v = b[i][1] * k, end = i + 1 < b.length ? b[i + 1][0] : Infinity;
    const seg = v * (end - s);
    if (v > 0 && d + seg >= target - 1e-9) return s + (target - d) / v;
    d += seg;
  }
  return null;
}
function beltPush(run, e) {
  ensureBelt(run);
  const row = [Math.round(e * 100) / 100, run.speed.mps, run.incline || 0];
  const last = run.belt[run.belt.length - 1];
  if (Math.abs(last[0] - row[0]) < 0.01 || run.belt.length >= 5000) { last[1] = row[1]; last[2] = row[2]; }
  else run.belt.push(row);
}
export function setSpeed(run, mps, now) {
  treadmillTick(run, now);
  run.speed = { mps: clampSpeed(mps) };
  if (run.source === 'treadmill' && !run.finish) beltPush(run, elapsed(run, now));
}
export function setIncline(run, pct, now) {
  treadmillTick(run, now);
  run.incline = clampIncline(pct);
  if (run.source === 'treadmill' && !run.finish) beltPush(run, elapsed(run, now));
}
export function treadmillTick(run, now) {
  if (run.source !== 'treadmill' || run.finish || run.pausedAt != null) return [];
  const e = elapsed(run, now);
  const d1 = run.dist, e1 = run.hist.length ? run.hist[run.hist.length - 1].e : 0;
  const d2 = beltAt(run, e).d;
  if (d2 <= d1) return [];
  run.dist = d2;
  run.hist.push({ e, d: d2 });
  while (run.hist.length > 2 && run.hist[0].e < e - 60) run.hist.shift();
  return crossings(run, e1, d1, e, d2);
}
// Metres climbed on the treadmill over the credited part of the run.
export function climbM(run) {
  if (run.source !== 'treadmill') return 0;
  const e = run.finish ? run.finish.e : 0;
  return Math.round(beltAt(run, e).climb * 10) / 10;
}

// Treadmills drift: belts slip, decks are mis-set, and the speed the console
// shows is not always the speed of the belt. After a run, the person types the
// distance the machine displayed for the same stretch and every belt speed is
// scaled to match — distance, splits, the time a goal distance was reached,
// and climb all follow. Re-calibrating replaces the factor; entering the
// original reading undoes it. Readings more than 2× off are refused as typos.
export function calibrate(run, actualM) {
  if (run.source !== 'treadmill' || !run.finish) return null;
  const a = Number(actualM);
  const end = run.finish.e0 ?? run.finish.e;
  const raw = beltAt(run, end, 1).d;
  if (!(raw > 0) || !(a > 0) || a / raw < 0.5 || a / raw > 2) return null;
  const k = a / raw;
  run.finish.e0 = end;
  run.cal = Math.abs(k - 1) < 1e-9 ? null : { k, m: a, raw };
  const kk = run.cal ? k : 1;
  let fin;
  if (run.goal.kind === 'distance' && run.finish.auto && a >= run.goal.m - 0.5) {
    fin = { e: Math.min(end, beltTimeFor(run, run.goal.m, kk) ?? end), d: run.goal.m };
  } else fin = { e: end, d: a };
  run.finish = { ...run.finish, ...fin };
  run.splits = [];
  for (let n = 1; n * run.splitM <= fin.d + 1e-6; n++) {
    const t = beltTimeFor(run, n * run.splitM, kk);
    if (t == null || t > fin.e + 1e-6) break;
    run.splits.push({ n, d: n * run.splitM, e: t });
  }
  run.dist = a;
  return run.cal || { k: 1, m: a, raw };
}

// Time goals end on the clock.
export function checkTime(run, now) {
  if (run.steps && !run.finish && run.pausedAt == null) {
    // Distance is counted a few metres at a time, so a step that ends on the
    // clock takes in what has been covered since the last of it.
    const e = elapsed(run, now), idle = run.source === 'gps' && run.last ? Math.min(9, Math.max(0, e - run.last.e) * lately(run)) : 0;
    return stepsBetween(run, e, run.dist + idle, e, run.dist + idle);
  }
  if (run.finish || run.goal.kind !== 'time' || !run.autoFinish) return [];
  const e = elapsed(run, now);
  if (e < run.goal.sec) return [];
  run.finish = { e: run.goal.sec, d: run.dist, auto: true };
  return [{ type: 'finish', e: run.goal.sec, d: run.dist }];
}

// Finish by hand. On a track the person taps at the goal mark, so the run is
// credited with the goal distance; elsewhere it is what was covered.
export function finishNow(run, now) {
  if (run.finish) return run.finish;
  if (run.source === 'treadmill') treadmillTick(run, now);
  // `now` can be a moment ago (the start of a held press), but never before
  // the last split or lap.
  const e = Math.max(elapsed(run, now), run.splits[run.splits.length - 1]?.e || 0, run.laps?.[run.laps.length - 1] || 0);
  if (run.steps && run.step < run.steps.length && e - run.stepAt.e >= 5 && run.steps[run.step].k !== 'rest') run.segs.push({ k: run.steps[run.step].k, n: run.steps[run.step].n, sec: Math.round((e - run.stepAt.e) * 10) / 10, m: Math.round(Math.max(0, run.dist - run.stepAt.d)), cut: true });
  const atMark = run.source === 'track' && run.goal.kind === 'distance' && run.dist < run.goal.m && run.goal.m - run.dist < run.lapM;
  run.finish = { e, d: atMark ? run.goal.m : run.dist, auto: false };
  return run.finish;
}

// Carry on after a finish. The time since then was a pause. A goal that was met
// stays met, with the time it was met in (`reached`), and the rest is open.
export function keepGoing(run, now) {
  const f = run.finish; if (!f) return false;
  if (run.cal) calibrate(run, run.cal.raw);
  const e = Math.max(f.e0 ?? f.e, run.hist.at(-1)?.e || 0, run.last?.e || 0), met = result(run).goalDone;
  if (met) run.reached = { e: f.e, d: f.d };
  if (met || run.steps) { run.goal = { kind: 'open' }; run.steps = null; }
  run.finish = null; run.hold = null; run.kf = null; run.pausedAt = null; run.pausedMs = now - run.t0 - e * 1000;
  if (run.source === 'treadmill') { run.dist = beltAt(run, e).d; }
  return true;
}
// The other speeds of this treadmill run, longest used first: one tap back to each.
export function beltSpeeds(run, now, max = 3) {
  const e = elapsed(run, now), t = new Map();
  run.belt.forEach(([a, v], i) => { const d = (run.belt[i + 1]?.[0] ?? e) - a; if (v > 0) t.set(v, (t.get(v) || 0) + d); });
  return [...t].filter(([v, d]) => d >= 15 && Math.abs(v - run.speed.mps) > 0.02).sort((x, y) => y[1] - x[1]).slice(0, max).map(([v]) => v).sort((x, y) => x - y);
}

// Current pace (s per metre) over the last ~30 s, or null while there is too
// little movement to say.
export function currentPace(run, now) {
  if (run.source === 'treadmill') return run.speed.mps > 0 ? 1 / run.speed.mps : null;
  const e = elapsed(run, now);
  const w = run.hist.filter((h) => h.e >= e - 30);
  if (w.length < 2) return null;
  const a = w[0], b = w[w.length - 1];
  if (b.e - a.e < 8 || b.d - a.d < 15) return null;
  return (b.e - a.e) / (b.d - a.d);
}

// Ahead (+) or behind (−) a target pace, in seconds, at the current distance.
export function vsTarget(run, now, targetSecPerM) {
  if (!(targetSecPerM > 0) || run.dist < 1) return null;
  return targetSecPerM * run.dist - elapsed(run, now);
}

// Split durations: time for each split segment.
export function splitTimes(run) {
  return run.splits.map((s, i) => Math.round((s.e - (i ? run.splits[i - 1].e : 0)) * 10) / 10);
}

export function result(run) {
  const f = run.finish || { e: 0, d: run.dist };
  return { distM: Math.round(f.d * 10) / 10, sec: Math.round(f.e * 10) / 10, paceSecPerM: f.d > 0 ? f.e / f.d : null,
           splits: splitTimes(run), climbM: climbM(run), stopSec: Math.round((run.stopMs || 0) / 1000), ...(run.steps || run.segs?.length ? { reps: run.segs } : {}), ...(run.reached && run.reached.e < f.e ? { goalSec: Math.round(run.reached.e * 10) / 10 } : {}), goalDone: run.reached ? true : run.goal.kind === 'distance' ? f.d >= run.goal.m - 0.5 : run.goal.kind === 'time' ? f.e >= run.goal.sec - 0.5 : run.steps ? run.step >= run.steps.length : null };
}

// ── ROUTE ────────────────────────────────────────────────────────────────────
// Douglas–Peucker on a local flat projection, so a run of hundreds of points
// stores as a few hundred bytes while keeping its shape.
// A loop, not Math.min(...list): years of routes are more points than a call
// can take as arguments.
function boundsOf(xy) {
  const b = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of xy) { if (x < b[0]) b[0] = x; if (x > b[1]) b[1] = x; if (y < b[2]) b[2] = y; if (y > b[3]) b[3] = y; }
  return b;
}
function project(points) {
  if (!points.length) return [];
  const lat0 = rad(points[0][0]);
  return points.map(([la, lo]) => [rad(lo) * Math.cos(lat0) * R_EARTH, rad(la) * R_EARTH]);
}
// `every` keeps a point at least that many metres apart along the way as well:
// a straight road needs two for its shape but many for its pace.
export function simplify(points, tol = 5, max = 250, every = 0) {
  if (!Array.isArray(points) || points.length <= 2) return points || [];
  const xy = project(points);
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
  const seg = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  };
  if (every > 0) { let at = points[0][3] || 0; points.forEach((p, i) => { if (p[3] - at >= every) { keep[i] = 1; at = p[3]; } }); }
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let best = -1, bd = tol;
    for (let k = i + 1; k < j; k++) { const d = seg(xy[k], xy[i], xy[j]); if (d > bd) { bd = d; best = k; } }
    if (best > 0) { keep[best] = 1; stack.push([i, best], [best, j]); }
  }
  let out = points.filter((_, i) => keep[i]);
  if (out.length > max && tol < 5000) return simplify(points, tol * 2, max, every);
  // Position to 1e-5° (~1 m); time, distance and altitude ride along as-is.
  return out.map((p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5, ...p.slice(2)]);
}
// Metres apart that leaves about seventy points for the charts.
export const chartEvery = (distM) => Math.max(20, distM / 70);

// Pace and height along a route, smoothed: pace over the stretch around each
// point rather than between two fixes, height as the median of its neighbours.
// Returns [{ d, pace (s per m), alt }], or null when the route has no times.
export function profile(route, n = 60) {
  const p = (route || []).filter((x) => x.length >= 4 && Number.isFinite(x[2]) && Number.isFinite(x[3]));
  const total = p.length ? p.at(-1)[3] - p[0][3] : 0;
  if (p.length < 8 || total < 200 || !(p.at(-1)[2] > p[0][2])) return null;
  const timeAt = (d) => { let i = 1; while (i < p.length - 1 && p[i][3] < d) i++; const [a, b] = [p[i - 1], p[i]], k = b[3] > a[3] ? (d - a[3]) / (b[3] - a[3]) : 0; return a[2] + (b[2] - a[2]) * Math.max(0, Math.min(1, k)); };
  const has = p.filter((x) => x.length > 4 && Number.isFinite(x[4])).length >= p.length * 0.8, w = Math.max(60, total / 24), out = [];
  for (let i = 0; i <= n; i++) {
    const d = p[0][3] + (total * i) / n, a = Math.max(p[0][3], d - w), b = Math.min(p.at(-1)[3], d + w);
    const near = has ? p.map((x) => [Math.abs(x[3] - d), x[4]]).filter((x) => Number.isFinite(x[1])).sort((x, y) => x[0] - y[0]).slice(0, 5).map((x) => x[1]).sort((x, y) => x - y) : [];
    out.push({ d: d - p[0][3], pace: (timeAt(b) - timeAt(a)) / (b - a), alt: near.length ? near[near.length >> 1] : null });
  }
  return out;
}
// Climb from a route's heights. Small ups and downs are the phone, not the
// hill, so a rise counts once it passes five metres.
export function routeClimb(route) {
  const pr = profile(route, 80); if (!pr || pr[0].alt == null) return 0;
  let low = pr[0].alt, up = 0;
  for (const { alt } of pr) { if (alt < low) low = alt; else if (alt - low >= 5) { up += alt - low; low = alt; } }
  return Math.round(up);
}
// SVG path for a route, fitted into w×h with padding; north up.
export function routePath(points, w = 300, h = 180, pad = 10) {
  const pts = (Array.isArray(points) ? points : []).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).map((p) => [+p[0], +p[1]]);
  if (pts.length < 2) return null;
  const xy = project(pts);
  const [minX, maxX, minY, maxY] = boundsOf(xy);
  const s = Math.min((w - 2 * pad) / Math.max(1, maxX - minX), (h - 2 * pad) / Math.max(1, maxY - minY));
  const ox = (w - (maxX - minX) * s) / 2, oy = (h - (maxY - minY) * s) / 2;
  const P = xy.map(([x, y]) => [ox + (x - minX) * s, h - (oy + (y - minY) * s)]);
  return { d: P.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' '), start: P[0], end: P[P.length - 1] };
}

// ── BESTS ────────────────────────────────────────────────────────────────────
// Fastest completed run per standard distance, from tracked Cardio entries.
// GPS, track and treadmill are kept apart: a treadmill mile and a GPS mile are
// not the same measurement.
// Runs keep the key they always had; other activities add theirs, so a walk
// never becomes a "best mile" and a ride is only compared with rides.
export const bestKey = (goalId, source, activity = 'run') => `${goalId}:${source || 'gps'}${activity && activity !== 'run' ? `:${activity}` : ''}`;
export function bests(entries) {
  const out = {};
  for (const e of entries || []) {
    if (!e || !e.goalDone || e.stopSec > 0 || e.goal?.kind !== 'distance' || !ALL_DISTANCES.some((d) => d.id === e.goal.id)) continue;
    const sec = Number(e.goalSec) > 0 ? Math.min(Number(e.goalSec), Number(e.timeSec) || Infinity) : Number(e.timeSec);      // carried on past the goal
    if (!(sec > 0)) continue;
    const key = bestKey(e.goal.id, e.source, e.activity || 'run');
    if (!out[key] || sec < out[key].sec) out[key] = { sec, date: e.date, id: e.id };
  }
  return out;
}

// Split length that reads naturally for the goal and the person's units.
export function splitFor(goal, imperial, activity = 'run') {
  if (activity === 'ride' || activity === 'hand') return imperial ? M_PER_MI : 1000;
  const m = goal.kind === 'distance' ? goal.m : null;
  if (m && m <= 1000) return m / 4;
  if (imperial) return m && m <= 2 * M_PER_MI + 1 ? M_PER_MI / 4 : M_PER_MI;
  return m && m <= 3000 ? 500 : 1000;
}

// ── MAP (Web Mercator, OpenStreetMap tiles) ──────────────────────────────────
// The same projection every web map uses: the world is a 256·2^z pixel square
// at zoom z, cut into 256 px tiles. These functions say which tiles cover a
// box and where the route falls on them; the page draws <img> tiles and an
// SVG line, with no map library. Only the tiles in view are ever requested —
// the OpenStreetMap tile policy forbids prefetching and offline copies.
export const TILE = 256;
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const MAP_MIN_Z = 2, MAP_MAX_Z = 19;
const validPts = (points) => (Array.isArray(points) ? points : []).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1]) && Math.abs(+p[0]) <= 85.05 && Math.abs(+p[1]) <= 180);
export function worldXY(lat, lon, z) {
  const n = TILE * 2 ** z;
  const s = Math.sin(rad(Math.max(-85.05112878, Math.min(85.05112878, lat))));
  return [((lon + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
}
// Highest zoom (≤ maxZ) at which the whole route fits in w×h with padding.
export function fitView(points, w, h, pad = 24, maxZ = 17) {
  const pts = validPts(points);
  if (!pts.length || !(w > 0) || !(h > 0)) return null;
  const xy = pts.map((p) => worldXY(+p[0], +p[1], 0));
  const [minX, maxX, minY, maxY] = boundsOf(xy);
  let z = maxZ;
  while (z > MAP_MIN_Z && ((maxX - minX) * 2 ** z > w - 2 * pad || (maxY - minY) * 2 ** z > h - 2 * pad)) z--;
  return { z, cx: ((minX + maxX) / 2) * 2 ** z, cy: ((minY + maxY) / 2) * 2 ** z };
}
// Zoom one step in or out about the centre.
export function zoomView(view, dz) {
  const z = Math.max(MAP_MIN_Z, Math.min(MAP_MAX_Z, view.z + dz));
  const f = 2 ** (z - view.z);
  return { z, cx: view.cx * f, cy: view.cy * f };
}
// Keep the centre on the map vertically; wrap horizontally.
export function clampView(view, h) {
  const n = TILE * 2 ** view.z;
  const cy = n <= h ? n / 2 : Math.max(h / 2, Math.min(n - h / 2, view.cy));
  return { z: view.z, cx: ((view.cx % n) + n) % n, cy };
}
// Tiles covering a w×h box centred on the view, each with its pixel offset.
export function tileGrid(view, w, h) {
  const n = 2 ** view.z, x0 = view.cx - w / 2, y0 = view.cy - h / 2;
  const out = [];
  for (let ty = Math.floor(y0 / TILE); ty <= Math.floor((y0 + h - 1) / TILE); ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor(x0 / TILE); tx <= Math.floor((x0 + w - 1) / TILE); tx++) {
      out.push({ z: view.z, x: ((tx % n) + n) % n, y: ty, left: Math.round(tx * TILE - x0), top: Math.round(ty * TILE - y0) });
    }
  }
  return out;
}
export const tileURL = (t) => TILE_URL.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y);
// Pixel position of a lat/lon inside the box.
export function toBox(view, w, h, lat, lon) {
  const [x, y] = worldXY(lat, lon, view.z);
  return [x - view.cx + w / 2, y - view.cy + h / 2];
}
export function viewPath(points, view, w, h) {
  const pts = validPts(points);
  if (pts.length < 2) return null;
  const P = pts.map((p) => toBox(view, w, h, +p[0], +p[1]));
  return { d: P.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' '), start: P[0], end: P[P.length - 1] };
}
// Where each whole `stepM` (a mile or a kilometre) falls along the route,
// from the distance each stored point carries. Older routes without distances
// get no markers rather than guessed ones.
export function distanceMarks(points, stepM, maxN = 60) {
  const pts = validPts(points);
  const out = [];
  if (!(stepM > 0) || pts.length < 2 || !pts.every((p) => Number.isFinite(+p[3]))) return out;
  let n = 1;
  for (let i = 1; i < pts.length && out.length < maxN; i++) {
    const a = pts[i - 1], b = pts[i], da = +a[3], db = +b[3];
    while (n * stepM <= db && out.length < maxN) {
      const t = db > da ? Math.max(0, Math.min(1, (n * stepM - da) / (db - da))) : 0;
      out.push({ n, lat: +a[0] + t * (b[0] - a[0]), lon: +a[1] + t * (b[1] - a[1]) });
      n++;
    }
  }
  return out;
}

// ── EXPORT (GPX / TCX — what Strava, Garmin Connect and others import) ───────
// A run record: { name, startMs, sec, distM, source, route?, splits? (segment
// seconds), splitM?, notes? }. GPX is a GPS track, so it needs a route; TCX
// also carries distance, so it works for treadmill and track runs too, with
// one lap per split. Point times are start + elapsed running time, so pauses
// are not shown as standing still.
const xml = (v) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const iso = (ms) => new Date(Math.round(ms)).toISOString().replace('.000Z', 'Z');
const num = (v, dp) => { const n = Number(v); return Number.isFinite(n) ? String(Math.round(n * 10 ** dp) / 10 ** dp) : null; };
// Entry from the Cardio log → run record.
export function recordFromEntry(e, name) {
  if (!e || typeof e !== 'object') return null;
  const startMs = Date.parse(e.date);
  const sec = Number(e.timeSec) || (Number(e.durationMinutes) * 60) || 0;
  const distM = Number(e.distM) > 0 ? Number(e.distM) : (Number(e.distanceMiles) || 0) * M_PER_MI;
  if (!Number.isFinite(startMs) || !(sec > 0)) return null;
  return { name: name || 'Run', startMs, sec, distM, source: e.source || 'gps', activity: activityOf(e.activity || (e.type === 'bike' ? 'ride' : e.type)).id, route: Array.isArray(e.route) ? e.route : [],
           splits: Array.isArray(e.splits) ? e.splits.map(Number).filter((x) => x > 0) : [], splitM: Number(e.splitM) || 0, notes: e.notes || '' };
}
export function toGPX(rec) {
  const pts = validPts(rec?.route);
  if (pts.length < 2 || !Number.isFinite(rec.startMs)) return null;
  const timed = pts.every((p) => Number.isFinite(+p[2]));
  const trk = pts.map((p) => {
    const ele = p.length > 4 ? num(p[4], 1) : null;
    return `      <trkpt lat="${num(p[0], 6)}" lon="${num(p[1], 6)}">${ele != null ? `<ele>${ele}</ele>` : ''}${timed ? `<time>${iso(rec.startMs + +p[2] * 1000)}</time>` : ''}</trkpt>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Fitness Forge" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">
  <metadata><name>${xml(rec.name)}</name><time>${iso(rec.startMs)}</time></metadata>
  <trk>
    <name>${xml(rec.name)}</name>${rec.notes ? `\n    <desc>${xml(rec.notes)}</desc>` : ''}
    <type>${activityOf(rec.activity).gpx}</type>
    <trkseg>
${trk}
    </trkseg>
  </trk>
</gpx>
`;
}
// Position on the route at distance d (by the distance each point carries),
// or, for a route without distances, at elapsed time e.
function posAt(pts, d, e) {
  const k = pts.every((p) => Number.isFinite(+p[3])) ? 3 : 2, v = k === 3 ? d : e;
  if (v <= +pts[0][k]) return pts[0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (v <= +b[k]) {
      const t = +b[k] > +a[k] ? (v - a[k]) / (b[k] - a[k]) : 0;
      const out = [+a[0] + t * (b[0] - a[0]), +a[1] + t * (b[1] - a[1])];
      if (a.length > 4 && b.length > 4) out.push(0, 0, +a[4] + t * (b[4] - a[4]));
      return out;
    }
  }
  return pts[pts.length - 1];
}
// Lap boundaries [{ e, d }] from the split segment times, ending at the finish.
function lapBounds(rec) {
  const out = [{ e: 0, d: 0 }];
  let e = 0;
  if (rec.splitM > 0) for (let i = 0; i < rec.splits.length; i++) {
    e += rec.splits[i];
    const d = (i + 1) * rec.splitM;
    if (d > rec.distM + 0.5 || e > rec.sec + 0.5) break;
    out.push({ e, d });
  }
  const last = out[out.length - 1];
  if (rec.sec - last.e > 0.5 || rec.distM - last.d > 0.5) out.push({ e: rec.sec, d: rec.distM });
  else { last.e = rec.sec; last.d = rec.distM; }
  return out;
}
export function toTCX(rec) {
  if (!rec || !Number.isFinite(rec.startMs) || !(rec.sec > 0)) return null;
  // A finish is interpolated, so the fix that crossed the line can land a
  // moment after it: keep that one point, pinned to the finish time.
  const all = validPts(rec.route).filter((p) => Number.isFinite(+p[2]));
  const k = all.findIndex((p) => +p[2] > rec.sec);
  const pts = k < 0 ? all : [...all.slice(0, k), [all[k][0], all[k][1], rec.sec, rec.distM, ...all[k].slice(4)]];
  const gps = pts.length >= 2;
  const B = lapBounds(rec);
  const tp = (e, d, p) => `          <Trackpoint><Time>${iso(rec.startMs + e * 1000)}</Time>${p ? `<Position><LatitudeDegrees>${num(p[0], 6)}</LatitudeDegrees><LongitudeDegrees>${num(p[1], 6)}</LongitudeDegrees></Position>${p.length > 4 && num(p[4], 1) != null ? `<AltitudeMeters>${num(p[4], 1)}</AltitudeMeters>` : ''}` : ''}<DistanceMeters>${num(Math.min(d, rec.distM), 1)}</DistanceMeters></Trackpoint>`;
  const laps = [];
  for (let i = 1; i < B.length; i++) {
    const a = B[i - 1], b = B[i];
    let points;
    if (gps) {
      // A simplified route keeps few points on a straight road, so each lap
      // also starts with a point placed on the route at its own distance.
      const inner = pts.filter((p) => +p[2] > a.e + 0.05 && (i === B.length - 1 ? true : +p[2] < b.e - 0.05));
      const at = posAt(pts, a.d, a.e);
      points = [tp(a.e, a.d, at), ...inner.map((p) => tp(+p[2], Number.isFinite(+p[3]) ? +p[3] : a.d, p))];
      if (i === B.length - 1 && !inner.some((p) => Math.abs(+p[2] - b.e) < 0.05)) points.push(tp(b.e, b.d, posAt(pts, b.d, b.e)));
    } else points = [tp(a.e, a.d), tp(b.e, b.d)];
    laps.push(`      <Lap StartTime="${iso(rec.startMs + a.e * 1000)}">
        <TotalTimeSeconds>${num(b.e - a.e, 1)}</TotalTimeSeconds>
        <DistanceMeters>${num(b.d - a.d, 1)}</DistanceMeters>
        <Calories>0</Calories>
        <Intensity>Active</Intensity>
        <TriggerMethod>${i < B.length - 1 ? 'Distance' : 'Manual'}</TriggerMethod>
        <Track>
${points.join('\n')}
        </Track>
      </Lap>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2 http://www.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd">
  <Activities>
    <Activity Sport="${activityOf(rec.activity).tcx}">
      <Id>${iso(rec.startMs)}</Id>
${laps.join('\n')}
      <Notes>${xml([rec.name, rec.activity && rec.activity !== 'run' ? activityOf(rec.activity).label : '', rec.source === 'treadmill' ? 'Treadmill' : rec.source === 'track' ? 'Track' : rec.source === 'indoor' ? 'Indoors' : '', rec.notes].filter(Boolean).join(' · '))}</Notes>
    </Activity>
  </Activities>
</TrainingCenterDatabase>
`;
}
// File name for an export, from the run's start time (local).
export function exportName(startMs, ext, kind = 'run') {
  const d = new Date(startMs), p = (n) => String(n).padStart(2, '0');
  return `fitness-forge-${String(kind).replace(/[^a-z0-9-]/g, '') || 'run'}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.${ext}`;
}

// ── PHOTO OVERLAY + HEATMAP GEOMETRY ─────────────────────────────────────────
// Drop the first and last `m` metres of a route — the part that shows where
// someone lives when they start from their door. Uses the distance each point
// carries; a route without distances is trimmed by its share of the points.
export function trimEnds(points, m = 200) {
  const pts = validPts(points);
  if (!(m > 0) || pts.length < 3) return pts;
  if (pts.every((p) => Number.isFinite(+p[3]))) {
    const end = +pts[pts.length - 1][3];
    if (end <= 3 * m) return [];                       // too short to hide both ends and still show anything honest
    return pts.filter((p) => +p[3] >= m && +p[3] <= end - m);
  }
  const k = Math.max(1, Math.round(pts.length * 0.08));
  return pts.length > 3 * k ? pts.slice(k, -k) : [];
}
// Several routes projected together into a box (x, y, w, h) — one shared
// scale, north up, centred — for drawing on a canvas.
export function fitRoutes(routes, x, y, w, h) {
  const rs = (routes || []).map(validPts).filter((r) => r.length >= 2);
  if (!rs.length || !(w > 0) || !(h > 0)) return [];
  const lat0 = rad(rs[0][0][0]);
  const xy = rs.map((r) => r.map(([la, lo]) => [rad(+lo) * Math.cos(lat0) * R_EARTH, rad(+la) * R_EARTH]));
  const all = xy.flat();
  const [minX, maxX, minY, maxY] = boundsOf(all);
  const s = Math.min(w / Math.max(1, maxX - minX), h / Math.max(1, maxY - minY));
  const ox = x + (w - (maxX - minX) * s) / 2, oy = y + (h - (maxY - minY) * s) / 2;
  return xy.map((r) => r.map(([px, py]) => [ox + (px - minX) * s, oy + (maxY - py) * s]));
}
// Crop rectangle that covers an out-w × out-h frame with a src-w × src-h
// photo (like CSS object-fit: cover). x and y say where it sits in the room
// there is, 0 to 1; zoom crops closer.
export function coverCrop(sw, sh, ow, oh, { x = 0.5, y = 0.5, zoom = 1 } = {}) {
  if (!(sw > 0 && sh > 0 && ow > 0 && oh > 0)) return null;
  const s = Math.max(ow / sw, oh / sh) * Math.max(1, zoom);
  const cw = ow / s, ch = oh / s;
  return { sx: (sw - cw) * x, sy: (sh - ch) * y, sw: cw, sh: ch };
}
