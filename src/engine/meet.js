// A powerlifting meet: three tries at each of three lifts. The heaviest good one
// of each counts, a try is never lighter than the one before, and a lift with no
// good try leaves no total. How near the max each try is, is a judgement.
export const LIFTS = ['squat_bb', 'bench_bb', 'deadlift'];
export const LB = 2.20462;
const PART = [0.9, 0.955, 1], HOLD = 12 * 7 * 864e5;
export const stepOf = (u) => (u === 'kg' ? 2.5 : 5);
export const barOf = (u) => (u === 'kg' ? 20 : 45);
export const inUnit = (lbs, u) => (u === 'kg' ? lbs / LB : lbs);
export const toLbs = (w, u) => (u === 'kg' ? w * LB : w);
// To a weight that can be loaded, never under the bar.
export const fit = (w, u, how = Math.round) => Math.max(barOf(u), Math.min(u === 'kg' ? 600 : 1400, how(w / stepOf(u) + (how === Math.floor ? 1e-6 : 0)) * stepOf(u)));

// What someone can lift once, in pounds: from sets of up to six in the last
// twelve weeks, else from the best there is.
export function maxOf(sessions, id, now = Date.now()) {
  const e1 = (x) => (x.reps > 1 ? x.weight * (1 + x.reps / 30) : x.weight), best = { near: 0, soon: 0, any: 0 };
  for (const s of sessions || []) {
    if (s?.game) continue; const t = Date.parse(s?.date), soon = now - t < HOLD;
    for (const e of s?.exercises || []) if (e?.exId === id) for (const x of e.sets || []) {
      if (!x?.completed || x.warmup || x.drop || x.timed || !(x.weight > 0) || !(x.reps >= 1 && x.reps <= 12)) continue;
      const v = e1(x); best.any = Math.max(best.any, v); if (soon) { best.soon = Math.max(best.soon, v); if (x.reps <= 6) best.near = Math.max(best.near, v); }
    }
  }
  return best.near || best.soon || best.any || 0;
}

// The three tries to plan for a max, in the unit the bar is loaded in.
export function planFor(maxLbs, u) { return maxLbs > 0 ? from(fit(inUnit(maxLbs, u) * PART[0], u, Math.floor), u) : null; }
// The two after an opener.
export function from(open, u) {
  const s = stepOf(u), a = fit(open, u), b = Math.max(a + s, fit(a * PART[1] / PART[0], u)), c = Math.max(b + s, fit(a / PART[0], u)); return [a, b, c];
}
// What comes next in a lift: the same again after a miss, else the next step up.
export function nextTry(tries, open, u) {
  const n = tries.length; if (n >= 3) return null; if (!n) return fit(open, u);
  const last = tries[n - 1]; if (!last.ok) return last.w;
  const good = tries.filter((t) => t.ok).length, p = from(open, u); return Math.max(last.w + stepOf(u), good < 3 ? last.w + (p[good] - p[good - 1]) : 0);
}
export const bestOf = (tries) => (tries || []).reduce((a, t) => (t.ok && t.w > a ? t.w : a), 0);
export const isOut = (tries) => (tries || []).length >= 3 && !bestOf(tries);
export function resultOf(m) {
  const l = m.lifts.map((id) => ({ id, best: bestOf(m.tries[id]), n: (m.tries[id] || []).length, out: isOut(m.tries[id]) }));
  return { l, total: l.reduce((a, x) => a + x.best, 0), out: l.some((x) => x.out), done: l.every((x) => x.n >= 3), any: l.some((x) => x.n), good: l.some((x) => x.best), whole: l.every((x) => x.best) };
}
// The lift that is up: the first with a try left.
export const upNow = (m) => m.lifts.find((id) => (m.tries[id] || []).length < 3) || null;

export function cleanMeet(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const u = m.u === 'kg' ? 'kg' : 'lbs', lifts = LIFTS.filter((id) => Array.isArray(m.lifts) && m.lifts.includes(id)); if (!lifts.length) return null;
  const num = (v) => { const n = Number(v); return n > 0 && n <= 1400 ? fit(n, u) : 0; }, open = {}, tries = {};
  for (const id of lifts) {
    open[id] = num(m.open?.[id]); let low = 0;
    tries[id] = (Array.isArray(m.tries?.[id]) ? m.tries[id] : []).slice(0, 3).map((t) => ({ w: num(t?.w), ok: t?.ok === true })).filter((t) => { if (!t.w || t.w < low) return false; low = t.w; return true; });
  }
  const w = num(m.w), at = Number(m.at); return { u, lifts, open, tries, ...(w ? { w } : {}), ...(m.set === true ? { set: true } : {}), at: Number.isFinite(at) && at > 0 ? at : 0 };
}
