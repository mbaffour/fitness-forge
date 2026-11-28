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
export const TIMES = [600, 1200, 1800, 2700, 3600];   // 10 / 20 / 30 / 45 / 60 min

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
// source: 'gps' | 'track' | 'treadmill'
export function createRun({ source = 'gps', goal = { kind: 'open' }, splitM = M_PER_MI, lapM = 400, speedMps = 0, autoFinish = true, now }) {
  return {
    v: 1, source, goal, splitM: splitM > 0 ? splitM : M_PER_MI, lapM: lapM > 0 ? lapM : 400, autoFinish,
    t0: now, pausedMs: 0, pausedAt: null, dist: 0,
    last: null, kf: null, origin: null,   // GPS: last counted point + Kalman state + local-plane origin
    hist: [],                   // recent { e, d } for pace, ~60 s
    route: [],                  // [[lat, lon], …] — a point every ~8 m
    splits: [],                 // [{ n, d, e }] elapsed seconds at each split boundary
    laps: [],                   // track: elapsed seconds at each lap tap
    speed: { mps: speedMps, since: 0, base: 0 },  // treadmill segment
    fixes: { used: 0, poor: 0, jitter: 0, jump: 0 }, maxAcc: 25, lastGood: null, gaps: 0,
    finish: null,               // { e, d, auto }
  };
}

export const elapsed = (run, now) => Math.max(0, ((run.pausedAt ?? now) - run.t0 - run.pausedMs) / 1000);
const toElapsed = (run, t) => Math.max(0, (t - run.t0 - run.pausedMs) / 1000);

export function pause(run, now) { if (run.pausedAt == null && !run.finish) run.pausedAt = now; }
export function resume(run, now) {
  if (run.pausedAt == null) return;
  run.pausedMs += now - run.pausedAt;
  run.pausedAt = null;
  if (run.source === 'gps') run.kf = null;             // re-seed: no distance for what happened while paused
  if (run.source === 'treadmill') { run.speed.since = elapsed(run, now); run.speed.base = run.dist; }
}

// Crossing events between two (elapsed, distance) points: every split boundary
// passed, and the goal distance — each timed by interpolation, so a finish is
// the moment the distance was reached, not whenever the next fix happened.
function crossings(run, e1, d1, e2, d2) {
  const ev = [];
  if (d2 <= d1) return ev;
  const at = (target) => e1 + ((target - d1) / (d2 - d1)) * (e2 - e1);
  let next = (run.splits.length + 1) * run.splitM;
  while (next <= d2 + 1e-9) {
    if (next > d1 - 1e-9) { const s = { n: run.splits.length + 1, d: next, e: at(next) }; run.splits.push(s); ev.push({ type: 'split', ...s }); }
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
function kfPredict(k, dt) {
  const q = ACCEL * ACCEL, dt2 = dt * dt;
  const P00 = k.P00 + dt * (2 * k.P01 + dt * k.P11) + q * dt2 * dt2 / 4;
  const P01 = k.P01 + dt * k.P11 + q * dt2 * dt / 2;
  const P11 = k.P11 + q * dt2;
  return { p: k.p + k.v * dt, v: k.v, P00, P01, P11 };
}
function kfUpdate(k, z, r) {
  const S = k.P00 + r, K0 = k.P00 / S, K1 = k.P01 / S, y = z - k.p;
  return { p: k.p + K0 * y, v: k.v + K1 * y, P00: (1 - K0) * k.P00, P01: (1 - K0) * k.P01, P11: k.P11 - K1 * k.P01 };
}

// One GPS fix: { lat, lon, acc (m), t (epoch ms) }. Returns events.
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
  // While paused (or before the first fix) the filter re-seeds: nothing that
  // happens then may become distance.
  if (run.pausedAt != null || !run.kf || e - run.kf.e > 30) {
    run.kf = { e, x: kfInit(zx, acc), y: kfInit(zy, acc) };
    run.lastGood = e;
    run.last = { x: zx, y: zy, e, lat: fix.lat, lon: fix.lon };
    if (!run.route.length) run.route.push([fix.lat, fix.lon]);
    return [];
  }
  const dt = Math.max(0.05, e - run.kf.e);
  const px = kfPredict(run.kf.x, dt), py = kfPredict(run.kf.y, dt);
  // Gate impossible jumps: farther from the prediction than a runner could
  // have gone, beyond the fixes' own error.
  const inno = Math.hypot(zx - px.p, zy - py.p);
  if (inno > JUMP_MPS * dt + 3 * Math.sqrt(px.P00 + r)) { run.fixes.jump++; return []; }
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
  if (!lr || haversine({ lat: lr[0], lon: lr[1] }, { lat, lon }) >= 8) { if (run.route.length < 5000) run.route.push([Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6]); }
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

// Treadmill: distance is the belt speed integrated over running time.
export function setSpeed(run, mps, now) {
  const e = elapsed(run, now);
  treadmillTick(run, now);
  run.speed = { mps: Math.max(0, Math.min(12, mps)), since: e, base: run.dist };
}
export function treadmillTick(run, now) {
  if (run.source !== 'treadmill' || run.finish || run.pausedAt != null) return [];
  const e = elapsed(run, now);
  const d1 = run.dist, e1 = run.hist.length ? run.hist[run.hist.length - 1].e : run.speed.since;
  const d2 = run.speed.base + run.speed.mps * (e - run.speed.since);
  if (d2 <= d1) return [];
  run.dist = d2;
  run.hist.push({ e, d: d2 });
  while (run.hist.length > 2 && run.hist[0].e < e - 60) run.hist.shift();
  return crossings(run, e1, d1, e, d2);
}

// Time goals end on the clock.
export function checkTime(run, now) {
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
  const e = elapsed(run, now);
  const atMark = run.source === 'track' && run.goal.kind === 'distance' && run.dist < run.goal.m && run.goal.m - run.dist < run.lapM;
  run.finish = { e, d: atMark ? run.goal.m : run.dist, auto: false };
  return run.finish;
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
           splits: splitTimes(run), goalDone: run.goal.kind === 'distance' ? f.d >= run.goal.m - 0.5 : run.goal.kind === 'time' ? f.e >= run.goal.sec - 0.5 : null };
}

// ── ROUTE ────────────────────────────────────────────────────────────────────
// Douglas–Peucker on a local flat projection, so a run of hundreds of points
// stores as a few hundred bytes while keeping its shape.
function project(points) {
  if (!points.length) return [];
  const lat0 = rad(points[0][0]);
  return points.map(([la, lo]) => [rad(lo) * Math.cos(lat0) * R_EARTH, rad(la) * R_EARTH]);
}
export function simplify(points, tol = 5, max = 250) {
  if (!Array.isArray(points) || points.length <= 2) return points || [];
  const xy = project(points);
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
  const seg = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  };
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let best = -1, bd = tol;
    for (let k = i + 1; k < j; k++) { const d = seg(xy[k], xy[i], xy[j]); if (d > bd) { bd = d; best = k; } }
    if (best > 0) { keep[best] = 1; stack.push([i, best], [best, j]); }
  }
  let out = points.filter((_, i) => keep[i]);
  if (out.length > max) return simplify(points, tol * 2, max);
  return out.map(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5]);
}
// SVG path for a route, fitted into w×h with padding; north up.
export function routePath(points, w = 300, h = 180, pad = 10) {
  const pts = (Array.isArray(points) ? points : []).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).map((p) => [+p[0], +p[1]]);
  if (pts.length < 2) return null;
  const xy = project(pts);
  const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min((w - 2 * pad) / Math.max(1, maxX - minX), (h - 2 * pad) / Math.max(1, maxY - minY));
  const ox = (w - (maxX - minX) * s) / 2, oy = (h - (maxY - minY) * s) / 2;
  const P = xy.map(([x, y]) => [ox + (x - minX) * s, h - (oy + (y - minY) * s)]);
  return { d: P.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' '), start: P[0], end: P[P.length - 1] };
}

// ── BESTS ────────────────────────────────────────────────────────────────────
// Fastest completed run per standard distance, from tracked Cardio entries.
// GPS, track and treadmill are kept apart: a treadmill mile and a GPS mile are
// not the same measurement.
export function bests(entries) {
  const out = {};
  for (const e of entries || []) {
    if (!e || !e.goalDone || e.goal?.kind !== 'distance' || !DISTANCES.some((d) => d.id === e.goal.id)) continue;
    const sec = Number(e.timeSec);
    if (!(sec > 0)) continue;
    const key = `${e.goal.id}:${e.source || 'gps'}`;
    if (!out[key] || sec < out[key].sec) out[key] = { sec, date: e.date, id: e.id };
  }
  return out;
}

// Split length that reads naturally for the goal and the person's units.
export function splitFor(goal, imperial) {
  const m = goal.kind === 'distance' ? goal.m : null;
  if (m && m <= 1000) return m / 4;
  if (imperial) return m && m <= 2 * M_PER_MI + 1 ? M_PER_MI / 4 : M_PER_MI;
  return m && m <= 3000 ? 500 : 1000;
}
