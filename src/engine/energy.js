// What someone really burns in a day, read from what they ate and what their
// weight did. Food in, less what was stored, is what was used; a pound of body
// weight is taken as 3,500 kcal. An estimate, so it comes with a margin, it is
// pulled towards the formula when the log says little, and it moves in steps.
// Pure: no state, no DOM.
const DAY = 864e5;
export const LB_KCAL = 3500;
export const BURN = { days: 28, food: 10, weighs: 4, span: 14, step: 250, worth: 75, wait: 7, no: 21 };
const isKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(Date.parse(k));
const n10 = (v) => Math.round(v / 10) * 10;

/**
 * food: [{ date, calories }], weights: [{ date, weight }] in lbs, today: 'YYYY-MM-DD',
 * formula: kcal a day by the usual equation, low: weekdays (Monday 0) eaten little on purpose.
 * → { status: 'short'|'noisy'|'odd'|'ready', … }
 */
export function learnBurn({ food = [], weights = [], today, formula, low = [] }) {
  if (!isKey(today) || !(formula > 0)) return null;
  const end = Date.parse(today), at = (k) => (Date.parse(k) - end) / DAY;
  // One weight a day, the mean if there were several.
  const by = new Map();
  for (const w of weights) if (isKey(w?.date) && Number(w.weight) >= 50 && Number(w.weight) <= 900) { const x = at(w.date); if (x <= 0 && x >= -BURN.days) by.set(x, [...(by.get(x) || []), Number(w.weight)]); }
  const pts = [...by].map(([x, l]) => ({ x, y: l.reduce((a, v) => a + v, 0) / l.length })).sort((a, b) => a.x - b.x);
  // A day with almost nothing in it is a day that was not finished, unless it is a fasting day. Today is never finished.
  const whole = Math.max(600, formula * 0.4), days = new Map();
  for (const f of food) if (isKey(f?.date)) { const x = at(f.date), kcal = Number(f.calories), wd = (new Date(`${f.date}T12:00:00Z`).getUTCDay() + 6) % 7; if (x < 0 && x >= -BURN.days && kcal <= 12000 && (kcal >= whole || (kcal > 0 && low.includes(wd)))) days.set(x, kcal); }
  // Only what was eaten between the first and the last weigh-in explains the difference.
  const first = pts[0]?.x ?? 0, last = pts.at(-1)?.x ?? 0, span = last - first;
  const eaten = [...days].filter(([x]) => !pts.length || span < BURN.span || (x >= first && x < last)).map(([, k]) => k);
  const out = { food: eaten.length, weighs: pts.length, span };
  if (pts.length < BURN.weighs || span < BURN.span || eaten.length < BURN.food || eaten.length < span * 0.6) {
    return { status: 'short', ...out, needFood: Math.max(0, Math.max(BURN.food, span >= BURN.span ? Math.ceil(span * 0.6) : 0) - eaten.length), needWeighs: Math.max(0, BURN.weighs - pts.length), needDays: Math.max(0, BURN.span - span) };
  }
  const mean = (l) => l.reduce((a, v) => a + v, 0) / l.length, mx = mean(pts.map((p) => p.x)), my = mean(pts.map((p) => p.y));
  const sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0), slope = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / sxx;
  // Scales swing by a pound or so with water, however straight a few of them look.
  const sd = Math.max(0.8, Math.sqrt(pts.reduce((a, p) => a + (p.y - my - slope * (p.x - mx)) ** 2, 0) / (pts.length - 2)));
  const avg = mean(eaten), eatSd = Math.sqrt(eaten.reduce((a, v) => a + (v - avg) ** 2, 0) / (eaten.length - 1)), gaps = 1 - Math.min(1, eaten.length / span);
  const margin = Math.hypot(LB_KCAL * sd / Math.sqrt(sxx), eatSd * Math.sqrt(gaps / eaten.length));
  const raw = avg - slope * LB_KCAL, share = 250 ** 2 / (250 ** 2 + margin ** 2);
  Object.assign(out, { avg: Math.round(avg), perWeek: slope * 7, raw: Math.round(raw), margin: Math.max(50, n10(margin)) });
  if (margin > 350) return { status: 'noisy', ...out };
  if (raw < formula * 0.65 || raw > formula * 1.5) return { status: 'odd', way: raw < formula ? 'low' : 'high', ...out };
  return { status: 'ready', ...out, burn: n10(formula + (raw - formula) * share) };
}

/** The next step from what is used now towards what was learned: never more than 250 at once. */
export const stepBurn = (now, learned) => n10(now + Math.max(-BURN.step, Math.min(BURN.step, learned - now)));

/** What is kept: { kcal|null, at, no }. A number far from the formula is not used. */
export function cleanBurn(b, now = Date.now()) {
  const t = (v) => (Number.isFinite(v) && v > 0 && v < now + DAY ? v : 0);
  if (!b || typeof b !== 'object') return null;
  const kcal = Number.isFinite(b.kcal) && b.kcal >= 800 && b.kcal <= 8000 ? Math.round(b.kcal) : null;
  const o = { kcal, at: t(b.at), no: t(b.no) };
  return o.kcal || o.no ? o : null;
}
export const useBurn = (b, formula) => (formula > 0 && b?.kcal && b.kcal >= formula * 0.6 && b.kcal <= formula * 1.55 ? b.kcal : formula || null);
