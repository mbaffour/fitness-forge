// ═══════════════════════════════════════════
//   FITNESS FORGE — Share
//   Progress → Share: everything there is to make a picture of, each shown as
//   it will look. Streaks, records, a lift over time, the week, the calendar,
//   a goal, a rank or a medal are drawn here; a workout, a month and a route
//   by the files that know them. The dialog and canvas are photo-share.js.
// ═══════════════════════════════════════════

import { state, formatWeight, weightUnitLabel, toDisplayWeight, localDateStr, displayName, distUnitLabel } from '../store.js';
import { EXERCISES, isTimedMove, targetsOf } from '../data/exercises.js';
import { ICONS } from '../data/icons.js';
import { medalSrc } from '../data/medals.js';
import { coachGoal } from '../data/coach-goals.js';
import { summary, trainingWeek, weekOf, enabled, TIERS, _internals } from '../engine/gamify.js';
import { estimateOneRepMax, carriesOwnWeight } from '../engine/overload.js';
import { strength, bandOf } from '../engine/muscle-progress.js';
import { markers } from '../engine/coach.js';
import { paintFigure } from './analytics.js';
import { openPicture, previewPicture, shade, heading, numbers, drawFacts, factsHeight, workoutSpec, bestSet } from './photo-share.js';
import { reviewSpec } from './review.js';
import { routeSpec } from './run-tracker.js';
import { routeOf } from './vault.js';
import { walkNow } from './games.js';
import { fmtTime } from '../engine/project500.js';
import { exRowHTML } from './session-view.js';
import { icon, pageHeader, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const DAY = 864e5, { collectDays, isLit, isActive, addDays } = _internals;
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const short = (d) => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric', ...(new Date(d).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
const nameOf = (id) => EXERCISES[id]?.name || '';

// ── DRAWING ─────────────────────────────────────────────────────────────────
function drawIcon(p, name, x, y, size, color) {
  const { ctx } = p, d = [...(ICONS[name] || '').matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = ctx.lineJoin = 'round';
  d.forEach((q) => ctx.stroke(new Path2D(q)));
  for (const [, a] of (ICONS[name] || '').matchAll(/<rect ([^>]*)>/g)) { const n = (k) => Number(a.match(new RegExp(`(?:^| )${k}="([\\d.]+)`))?.[1]) || 0; ctx.beginPath(); ctx.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx')); ctx.stroke(); }
  ctx.restore();
}
const box = (p, x, y, w, h, r, color, a = 1) => p.alpha(a, () => { p.ctx.fillStyle = color; p.ctx.beginPath(); p.ctx.roundRect(x, y, w, h, r); p.ctx.fill(); });
// Heading, numbers at the foot, and the room between for `art`.
function card(p, { title, sub, stats, right = '', all = 0.42 }, art) {
  shade(p, { from: p.bottom - 330, all }); heading(p, right);
  const y = numbers(p, { title, sub, stats });
  art?.({ x: p.M, y: p.y0, w: p.W - p.M * 2, h: y - p.y0 - 26 });
}
// One large number with its words beside or under it. Returns the y below it.
function hero(p, r, value, words, { px = 340, color = p.fire, ic = '' } = {}) {
  const size = Math.min(px, r.h * 0.62), iw = ic ? size * 0.78 : 0;
  if (ic) drawIcon(p, ic, r.x - size * 0.06, r.y + size * 0.16, size * 0.7, color);
  const w = p.text(value, r.x + iw, r.y + size * 0.8, { px: size, min: 90, w: 700, wide: true, color, max: r.w - iw });
  p.ctx.font = p.font(600, 46); const beside = r.w - iw - w - 28 >= p.ctx.measureText(words).width;
  p.text(words, beside ? r.x + iw + w + 28 : r.x, r.y + (beside ? size * 0.8 : size * 0.8 + 62), { px: 46, w: 600, max: beside ? r.w - iw - w - 28 : r.w });
  return r.y + (beside ? size * 0.92 : size * 0.8 + 90);
}
// A line over time, with its first and last values written on it.
function line(p, r, pts, say) {
  const { ctx } = p, lo = Math.min(...pts.map((q) => q.v)), hi = Math.max(...pts.map((q) => q.v)), t0 = pts[0].t, span = Math.max(1, pts.at(-1).t - t0), pad = 70, top = r.y + pad, bot = r.y + r.h - pad, sc = hi > lo ? (bot - top) / (hi - lo) : 0;
  const xy = pts.map((q) => [r.x + ((q.t - t0) / span) * r.w, hi > lo ? bot - (q.v - lo) * sc : (top + bot) / 2]);
  const path = () => { ctx.beginPath(); xy.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };
  p.alpha(0.22, () => { path(); ctx.lineTo(xy.at(-1)[0], r.y + r.h); ctx.lineTo(xy[0][0], r.y + r.h); ctx.closePath(); const g = ctx.createLinearGradient(0, top, 0, r.y + r.h); g.addColorStop(0, p.fire); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fill(); });
  ctx.strokeStyle = p.fire; ctx.lineWidth = 8; ctx.lineJoin = ctx.lineCap = 'round'; path(); ctx.stroke();
  const [x1, y1] = xy.at(-1); ctx.fillStyle = p.fire; ctx.beginPath(); ctx.arc(x1, y1, 15, 0, 7); ctx.fill();
  // Above whatever the line does under the words.
  p.text(say(pts[0].v), xy[0][0], Math.max(r.y + 34, Math.min(...xy.filter(([x]) => x < r.x + 240).map(([, y]) => y)) - 26), { px: 36, w: 600, color: p.ink2 });
  p.text(say(pts.at(-1).v), x1, Math.max(r.y + 34, y1 - 34), { px: 46, w: 700, align: 'right' });
}

// ── STREAKS ─────────────────────────────────────────────────────────────────
export function streakSpec(kind = null) {
  const G = summary(), days = collectDays(), today = localDateStr();
  if (G.daily.current < 2 && G.weekly.current < 1 && G.daily.longest < 2) return null;
  const has = [G.daily.current > 0 && ['days', 'Days'], G.weekly.current > 0 && ['weeks', 'Weeks'], ['best', 'Longest ever']].filter(Boolean);
  return { name: 'streak', title: 'Share your streak', opts: { kind: !kind && G.daily.current < 7 && G.weekly.current > 1 ? 'weeks' : has.some(([k]) => k === kind) ? kind : has[0][0], grid: true }, groups: () => [{ label: 'Show', k: 'kind', items: has }], checks: () => [['grid', 'Show the days']], sticker: (o) => (o.grid ? 980 : 620),
    text: (o) => (o.kind === 'weeks' ? `${plural(G.weekly.current, 'week')} in a row at ${plural(G.weekly.goal, 'training day')} a week.` : `${plural(o.kind === 'best' ? G.daily.longest : G.daily.current, 'day')} in a row.`),
    draw: (p) => {
      const { o } = p, wk = o.kind === 'weeks', n = wk ? G.weekly.current : o.kind === 'best' ? G.daily.longest : G.daily.current, trained = [...days.values()].filter((d) => d.strength + d.cardio + d.hiit > 0).length;
      card(p, { title: wk ? 'Training weeks' : o.kind === 'best' ? 'My longest streak' : 'Daily streak', sub: wk ? `${plural(G.weekly.goal, 'training day')} or more, every week` : 'Something for my body, every day',
        stats: [wk ? ['Best run', String(G.weekly.longest), G.weekly.longest === 1 ? 'week' : 'weeks'] : ['Longest', String(G.daily.longest), 'days'], ['Trained in all', String(trained), 'days']] }, (r) => {
        const y = hero(p, o.grid ? r : { ...r, y: r.y + r.h * 0.14 }, String(n), wk ? `week${n === 1 ? '' : 's'} in a row` : `day${n === 1 ? '' : 's'} in a row`, { ic: wk ? 'calendar' : 'flame', px: o.grid ? 320 : 400 });
        if (!o.grid) return;
        const room = r.y + r.h - y - 30;
        if (wk) { const k = 12, w = (r.w - 14 * (k - 1)) / k, met = new Set(G.weekly.metWeeks), h = Math.min(room, 150); for (let i = 0; i < k; i++) { const on = met.has(addDays(weekOf(today), -7 * (k - 1 - i))); box(p, r.x + i * (w + 14), y + 30, w, h, 14, on ? p.fire : p.ink, on ? 1 : 0.14); } return; }
        const rows = Math.max(1, Math.min(5, Math.floor(room / 74))), gap = 14, c = Math.min((r.w - gap * 6) / 7, (room - gap * (rows - 1)) / rows), first = addDays(weekOf(today), -7 * (rows - 1));
        for (let i = 0; i < rows * 7; i++) { const k = addDays(first, i); if (k > today) break; const on = isLit(days.get(k)) || G.daily.frozen.includes(k); box(p, r.x + (i % 7) * ((r.w - c) / 6), y + 30 + Math.floor(i / 7) * (c + gap), c, c, 16, on ? p.fire : p.ink, on ? 1 : 0.14); }
      });
    } };
}

// ── A LIFT ──────────────────────────────────────────────────────────────────
// The best of each session: estimated single, or reps, or seconds.
function historyOf(id) {
  const timed = isTimedMove(id), out = [];
  for (const s of state.sessions || []) for (const e of s?.exercises || []) {
    if (e?.exId !== id) continue;
    const l = (e.sets || []).filter((x) => x?.completed && !x.warmup && !x.drop), best = bestSet(l); if (!best) continue;
    const own = carriesOwnWeight(id), one = Math.max(0, ...l.filter((x) => x.weight > 0 && x.reps > 0 && x.reps <= 15).map((x) => (own ? x.weight : estimateOneRepMax(x.weight, x.reps) || 0)));
    out.push({ t: new Date(s.date).getTime(), best, one, n: Math.max(0, ...l.map((x) => (timed ? x.seconds || 0 : x.reps || 0))) });
  }
  return out.filter((x) => Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
}
export function liftSpec(id) {
  const ex = EXERCISES[id], h = ex ? historyOf(id) : []; if (!ex || (!h.length && !state.prs?.[id]) || (carriesOwnWeight(id) && !h.length)) return null;
  const own = carriesOwnWeight(id), pr = own ? null : state.prs?.[id], loaded = h.some((x) => x.one > 0) || pr?.weight > 0, key = loaded ? 'one' : 'n', unit = isTimedMove(id) ? 'sec' : 'reps', pts = h.filter((x) => x[key] > 0).map((x) => ({ t: x.t, v: x[key] }));
  const top = h.filter((x) => x[key] > 0).sort((a, b) => b[key] - a[key] || a.t - b.t)[0], best = loaded ? { w: top && (!pr || top.one >= (pr.e1rm || 0) - 0.5) ? top.best.weight : pr.weight, r: top && (!pr || top.one >= (pr.e1rm || 0) - 0.5) ? top.best.reps : pr.reps, one: Math.max(top?.one || 0, pr?.e1rm || 0), at: top && (!pr || top.one >= (pr.e1rm || 0) - 0.5) ? top.t : new Date(pr.date).getTime() } : { n: top.n, at: top.t };
  const first = pts[0]?.v, up = pts.length > 1 && first > 0 ? Math.round(((loaded ? best.one : best.n) / first - 1) * 100) : 0, plus = own && loaded ? '+' : '', say = (v) => (loaded ? plus + formatWeight(v) : `${Math.round(v)} ${unit}`), many = pts.length > 2;
  const styles = [['record', 'The record'], ...(many ? [['line', 'Over time']] : []), ['muscles', 'Muscles']];
  const words = loaded ? `${plus}${formatWeight(best.w)} × ${best.r}` : `${best.n} ${unit}`;
  return { name: 'record', title: `Share ${ex.name}`, opts: { style: 'record', gain: true }, groups: () => [{ label: 'Show', k: 'style', items: styles }], checks: () => (up > 0 ? [['gain', 'Show how far it has come']] : []), sticker: (o) => (o.style === 'record' ? 590 : 1080), text: () => `${ex.name}: ${words}, ${short(best.at)}.${up > 0 ? ` Up ${up}% since ${short(pts[0].t)}.` : ''}`,
    draw: (p) => {
      const { o } = p, stats = [...(loaded && !own ? [['Best single, estimated', formatWeight(best.one, false), weightUnitLabel()]] : [['Times trained', String(h.length)]]), ...(o.gain && up > 0 ? [[`Since ${short(pts[0].t)}`, `+${up}%`]] : [])];
      card(p, { title: ex.name, sub: `Personal record, ${short(best.at)}`, stats, all: o.style === 'record' ? 0.3 : 0.48 }, (r) => {
        if (o.style === 'line') return line(p, { ...r, h: r.h - 20 }, pts, say);
        if (o.style === 'muscles') { const on = [...targetsOf({ id, ...ex })], lit = Object.fromEntries(on.map((g, i) => [g, i ? 0.5 : 1])), w = r.h * (638 / 1266), k = Math.min(1, r.w / (w * 2 + 60)), fh = r.h * k, fw = w * k, x0 = r.x + (r.w - fw * 2 - 60) / 2; [['Front', x0], ['Back', x0 + fw + 60]].forEach(([side, x]) => paintFigure(p.ctx, side, x, r.y + (r.h - fh) / 2, fh, { ink: p.ink, color: p.fire, lit, body: p.hasPhoto ? 1.7 : 1 })); return; }
        const big = loaded ? plus + formatWeight(best.w, false) : String(best.n), mid = { ...r, y: r.y + Math.max(0, (r.h - 460) / 2) };
        hero(p, mid, big, loaded ? `${weightUnitLabel()} × ${best.r}` : unit, { px: 400 });
      });
    } };
}
// Every record in one, the heaviest first.
const records = () => Object.entries(state.prs || {}).filter(([id, r]) => EXERCISES[id] && r?.weight > 0).sort((a, b) => (b[1].e1rm || 0) - (a[1].e1rm || 0));
export function boardSpec() {
  const l = records(); if (l.length < 2) return null;
  const F = { title: 'My records', sub: `${plural(l.length, 'lift')}, best sets`, when: short(Date.now()), muscles: [], prs: [], lifts: l.slice(0, 10).map(([id, r]) => ({ name: nameOf(id), n: 1, note: short(r.date), best: `${carriesOwnWeight(id) ? '+' : ''}${formatWeight(r.weight)} × ${r.reps}` })), stats: () => [] };
  return { name: 'records', title: 'Share your records', opts: { style: 'lifts', weights: true }, sticker: (o) => factsHeight(o, F) - 130, text: () => F.lifts.map((x) => `${x.name}: ${x.best}`).join('\n'), draw: (p) => drawFacts(p, F) };
}
export function strengthSpec() {
  const s = strength({ sessions: state.sessions, profile: state.profile }); if (!s) return null;
  const F = { title: `${bandOf(s.overall)} strength`, sub: 'For my weight, age and sex. 50 is an intermediate lifter', when: '', prs: [], muscles: s.muscles.map((m) => ({ id: m.id, sets: m.score })), lifts: s.muscles.map((m) => ({ name: m.label, n: 1, note: bandOf(m.score), best: String(m.score) })), stats: () => [['Score', String(s.overall)], ['Strongest', s.muscles[0].label], ...(s.change ? [['Four weeks', `${s.change > 0 ? '+' : ''}${s.change}`]] : [])] };
  return { name: 'strength', title: 'Share your strength score', opts: { style: 'muscles', weights: true }, groups: () => [{ label: 'Show', k: 'style', items: [['muscles', 'Body'], ['lifts', 'Every muscle']] }], sticker: (o) => factsHeight(o, F), draw: (p) => drawFacts(p, F) };
}

// ── THE WEEK AND THE MONTHS ─────────────────────────────────────────────────
export function weekSpec() {
  const w = trainingWeek(), from = new Date(`${w.start}T00:00`).getTime(), logs = (state.workoutLog || []).filter((l) => new Date(l?.date).getTime() >= from), vol = logs.reduce((a, l) => a + (Number(l.totalVolume) || 0), 0); if (!w.count) return null;
  const today = localDateStr();
  return { name: 'week', title: 'Share your week', opts: { weights: true }, checks: () => (vol > 0 ? [['weights', 'Show the weight lifted']] : []), sticker: () => 690, text: () => `${plural(w.count, 'training day')} this week, goal of ${w.goal}.`,
    draw: (p) => card(p, { title: w.count >= w.goal ? 'Week done' : 'This week', sub: w.count >= w.goal ? `Goal of ${plural(w.goal, 'day')} met` : `${w.count} of ${plural(w.goal, 'day')}`, stats: [['Trained', String(w.count), w.count === 1 ? 'day' : 'days'], ...(w.moveMin ? [['Moving', String(w.moveMin), 'min']] : []), ...(p.o.weights && vol > 0 ? [['Lifted', formatWeight(vol, false), weightUnitLabel()]] : [])] }, (r) => {
      const gap = 16, c = (r.w - gap * 6) / 7, y = r.y + (r.h - c - 60) / 2;
      ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((l, i) => { const k = addDays(w.start, i), on = w.trained.has(k), x = r.x + i * (c + gap), { ctx } = p; p.text(l, x + c / 2, y, { px: 36, align: 'center', color: p.ink2 }); p.alpha(on ? 1 : 0.16, () => { ctx.fillStyle = on ? p.fire : p.ink; ctx.beginPath(); ctx.arc(x + c / 2, y + 30 + c / 2, c / 2, 0, 7); ctx.fill(); }); if (on) { ctx.strokeStyle = p.clear ? 'black' : p.hasPhoto ? 'black' : p.bg; ctx.lineWidth = c * 0.09; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x + c * 0.3, y + 30 + c * 0.52); ctx.lineTo(x + c * 0.45, y + 30 + c * 0.66); ctx.lineTo(x + c * 0.71, y + 30 + c * 0.36); ctx.stroke(); } else if (k === today) { ctx.strokeStyle = p.ink; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x + c / 2, y + 30 + c / 2, c / 2 - 2, 0, 7); ctx.stroke(); } });
    }) };
}
export function calendarSpec() {
  const days = collectDays(), on = [...days].filter(([, d]) => isActive(d)).map(([k]) => k).sort(), today = localDateStr(); if (on.length < 5) return null;
  const size = (k) => { const d = days.get(k); return !d || !isActive(d) ? 0 : d.strength + d.cardio + d.hiit + d.activity > 1 || d.sets >= 18 || d.moveMin >= 60 ? 1 : 0.6; }, G = summary();
  return { name: 'calendar', title: 'Share your calendar', opts: { span: '26' }, groups: () => [{ label: 'Show', k: 'span', items: [['12', '3 months'], ['26', '6 months'], ['52', 'A year']] }], sticker: (o) => ({ 12: 1080, 26: 760, 52: 580 }[o.span]),
    draw: (p) => { const n = Number(p.o.span), first = addDays(weekOf(today), -7 * (n - 1)), count = on.filter((k) => k >= first).length;
      card(p, { title: plural(count, 'active day'), sub: `Since ${short(`${first}T12:00`)}`, stats: [['A week', (count / n).toFixed(1), 'days'], ['Longest streak', String(G.daily.longest), 'days']] }, (r) => {
        // A tall picture folds a long calendar into two or three bands.
        const fit = (b) => { const cols = Math.ceil(n / b), g = cols > 30 ? 4 : cols > 14 ? 8 : 12; return { b, cols, g, c: Math.min((r.w - g * (cols - 1)) / cols, (r.h - 44 * (b - 1) - g * 6 * b) / (7 * b)) }; };
        const { b, cols, g, c } = [1, 2, 3].map(fit).sort((x, y) => y.c - x.c)[0], tall = (c + g) * 7 - g, x0 = r.x + (r.w - (c + g) * cols + g) / 2, y0 = r.y + (r.h - tall * b - 44 * (b - 1)) / 2;
        for (let i = 0; i < n * 7; i++) { const k = addDays(first, i); if (k > today) break; const w = Math.floor(i / 7), a = size(k); box(p, x0 + (w % cols) * (c + g), y0 + Math.floor(w / cols) * (tall + 44) + (i % 7) * (c + g), c, c, c * 0.24, a ? p.fire : p.ink, a || 0.12); }
      }); } };
}

// ── A GOAL, BODYWEIGHT, RANK, MEDALS ────────────────────────────────────────
export function goalSpec() {
  const c = state.coach, g = c && coachGoal(c.goal), plan = c && (state.myPlans || []).find((x) => x.id === c.planId); if (!g || !plan) return null;
  const say = (m, v) => (m.unit === 'lb' ? formatWeight(v) : `${v} ${m.unit === 'sec' ? 'sec' : 'reps'}`), l = markers(g, plan.days, state.sessions, c.startedAt, 6).filter((m) => m.times > 1), weeks = Math.max(1, Math.ceil((Date.now() - c.startedAt) / (7 * DAY))), done = (state.sessions || []).filter((s) => s?.programId === c.planId).length;
  if (!done) return null;
  const F = { title: g.name, sub: g.line, when: '', prs: [], muscles: g.focus.map((id) => ({ id, sets: 1 })), lifts: l.map((m) => ({ name: nameOf(m.id), n: 1, note: 'Since the start', best: m.from === m.to ? say(m, m.to) : `${say(m, m.from)} → ${say(m, m.to)}` })), stats: () => [['Week', String(weeks)], ['Sessions', String(done)]] };
  const styles = [...(g.focus.length ? [['muscles', 'Muscles']] : []), ...(l.length ? [['lifts', 'Start and now']] : []), ['numbers', 'Numbers']];
  return { name: 'goal', title: 'Share your goal', opts: { style: l.length ? 'lifts' : styles[0][0], weights: true }, groups: () => [{ label: 'Show', k: 'style', items: styles }], sticker: (o) => factsHeight(o, F), draw: (p) => drawFacts(p, F) };
}
export function weightSpec() {
  const l = (state.bodyLog || []).filter((e) => e?.weight > 0).map((e) => ({ t: new Date(`${String(e.date).slice(0, 10)}T12:00`).getTime(), v: Number(e.weight) })).filter((x) => Number.isFinite(x.t)).sort((a, b) => a.t - b.t); if (l.length < 3) return null;
  const a = l[0], b = l.at(-1), d = toDisplayWeight(b.v) - toDisplayWeight(a.v), sign = d > 0 ? '+' : d < 0 ? '−' : '';
  return { name: 'weight', title: 'Share your weight trend', opts: { numbers: false }, checks: () => [['numbers', 'Show the weights, not only the change']], sticker: () => 900, draw: (p) => card(p, { title: 'My weight', sub: `Since ${short(a.t)}`, stats: [['Change', `${sign}${Math.abs(Math.round(d * 10) / 10)}`, weightUnitLabel()], ...(p.o.numbers ? [['Now', formatWeight(b.v, false), weightUnitLabel()]] : [])] }, (r) => line(p, r, l, (v) => (p.o.numbers ? formatWeight(v) : ''))) };
}
const image = (u) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = u; });
export async function rankSpec() {
  if (!enabled()) return null;
  const G = summary(), won = G.badges.filter((b) => b.tier > 0).sort((a, b) => b.tier - a.tier || b.pct - a.pct).slice(0, 5), art = (await Promise.all(won.map((b) => image(medalSrc(b.icon, b.tier))))).filter(Boolean);
  return { name: 'rank', title: 'Share your rank', opts: { medals: art.length > 0 }, checks: () => (art.length ? [['medals', 'Show my medals']] : []), sticker: () => 900, text: () => `Level ${G.level}, ${G.rank.name}. ${plural(G.xp, 'point')}.`,
    draw: (p) => card(p, { title: G.rank.name, sub: displayName?.() && state.profile?.name ? state.profile.name : '', stats: [['Points', G.xp.toLocaleString()], ['Medals', String(G.badges.filter((b) => b.tier).length)], ['Streak', String(G.daily.current), 'days']] }, (r) => {
      const show = p.o.medals && art.length, R = Math.min(r.h * (show ? 0.36 : 0.46), 250), cx = p.W / 2, cy = r.y + R + 14, { ctx } = p; ctx.lineCap = 'round'; ctx.lineWidth = 22; p.alpha(0.16, () => { ctx.strokeStyle = p.ink; ctx.beginPath(); ctx.arc(cx, cy, R - 12, 0, 7); ctx.stroke(); }); ctx.strokeStyle = p.fire; ctx.beginPath(); ctx.arc(cx, cy, R - 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.01, G.pct)); ctx.stroke();
      p.text(String(G.level), cx, cy + R * 0.28, { px: Math.round(R * 0.8), w: 700, wide: true, align: 'center' }); p.text('Level', cx, cy - R * 0.44, { px: Math.max(26, Math.round(R * 0.16)), align: 'center', color: p.ink2 });
      if (show) { const s = Math.min((r.w - 20 * (art.length - 1)) / 5, r.y + r.h - (cy + R) - 20), x0 = cx - (s * art.length + 20 * (art.length - 1)) / 2; if (s > 40) art.forEach((m, i) => ctx.drawImage(m, x0 + i * (s + 20), cy + R + 20, s, s)); }
    }) };
}
export async function medalSpec(b) {
  const m = b?.tier > 0 && await image(medalSrc(b.icon, b.tier));
  return b?.tier > 0 ? { name: 'medal', title: 'Share your medal', opts: {}, sticker: () => 900, text: () => `${TIERS[b.tier - 1]} ${b.name}: ${b.desc}`, draw: (p) => card(p, { title: b.name, sub: b.desc, stats: [['Medal', TIERS[b.tier - 1]], ['So far', Math.round(b.weight ? toDisplayWeight(b.value) : b.value).toLocaleString(), b.weight ? weightUnitLabel() : '']] }, (r) => { const s = Math.min(r.h, r.w * 0.8); if (m) p.ctx.drawImage(m, (p.W - s) / 2, r.y + (r.h - s) / 2, s, s); else drawIcon(p, 'medal', (p.W - s * 0.6) / 2, r.y + r.h * 0.2, s * 0.6, p.fire); }) } : null;
}

// ── GAMES ──────────────────────────────────────────────────────────────────
function gameSpec(id) {
  const s = (state.sessions || []).find((x) => x?.game && (!id || x.id === id)); if (!s) return null;
  const g = s.game, deck = g.k === 'deck', what = deck ? (g.n === 52 ? 'A full deck' : g.all ? `${g.n} cards` : `${g.turn} of ${g.n} cards`) : `${g.n} minutes of dice`, timed = deck && g.all, big = timed ? fmtTime(g.sec) : g.reps.toLocaleString(), l = (s.exercises || []).map((e) => [nameOf(e.exId), String((e.sets || []).reduce((a, x) => a + (x.reps || 0), 0))]).slice(0, 4);
  return { name: 'game', title: 'Share your game', opts: {}, sticker: () => 860, text: () => `${what}: ${timed ? big : `${big} reps`}.\n${l.map(([n, r]) => `${r} ${n}`).join('\n')}`,
    draw: (p) => card(p, { title: what, sub: short(s.date), stats: deck ? [timed ? ['Reps', g.reps.toLocaleString()] : ['Time', fmtTime(g.sec)], ['Level', { easy: 'Easier', std: 'Standard', hard: 'Harder' }[g.lv]]] : [['Rolls', String(g.turn)], ['Level', { easy: 'Easier', std: 'Standard', hard: 'Harder' }[g.lv]]] }, (r) => {
      let y = hero(p, r, big, timed ? 'start to finish' : 'reps', { px: 320 }) + 60;
      for (const [n, v] of l) { if (y > r.y + r.h) break; p.text(v, r.x, y, { px: 46, w: 700, color: p.fire }); p.text(n, r.x + 150, y, { px: 42, w: 600, max: r.w - 150 }); y += 74; }
    }) };
}
function journeySpec() {
  const w = walkNow(); if (!w) return null;
  const km = distUnitLabel() === 'km' ? 1000 : 1609.344, far = (m, d = 0) => (m / km).toFixed(d), last = w.stops[w.at], done = !!w.doneAt;
  return { name: 'journey', title: 'Share the long walk', opts: {}, sticker: () => 900, text: () => `${w.trail.name}: ${far(w.m)} of ${far(w.end)} ${distUnitLabel()}${done ? ', finished' : `, past ${last.name}`}.`,
    draw: (p) => card(p, { title: w.trail.name, sub: done ? `Finished ${short(w.doneAt)}` : `${w.trail.where}, since ${short(`${w.from}T12:00`)}`, stats: [['Of', far(w.end), distUnitLabel()], [done ? 'Outings' : 'Last place', done ? String(w.trips) : last.name]] }, (r) => {
      const y = hero(p, r, far(w.m, w.m < 100 * km ? 1 : 0), `${distUnitLabel()} on foot`, { px: 320 }) + 70, x = (m) => r.x + 14 + (r.w - 28) * (m / w.end);
      box(p, r.x, y - 7, r.w, 14, 7, p.ink, 0.18); box(p, r.x, y - 7, Math.max(14, x(w.m) - r.x), 14, 7, p.fire);
      w.stops.forEach((s, i) => { p.ctx.fillStyle = i <= w.at ? p.fire : p.ink2; p.ctx.beginPath(); p.ctx.arc(x(s.m), y, i <= w.at ? 13 : 9, 0, 7); p.ctx.fill(); });
      p.text(w.stops[0].name, r.x, y + 74, { px: 36, w: 600, color: p.ink2, max: r.w * 0.45 }); p.text(w.stops.at(-1).name, r.x + r.w, y + 74, { px: 36, w: 600, color: p.ink2, align: 'right', max: r.w * 0.5 });
    }) };
}

// ── THE PAGE ────────────────────────────────────────────────────────────────
const lastActivity = () => (state.cardioLog || []).find((e) => e?.timeSec > 0 && e.activity) || null;
const lastRecord = () => records().sort((a, b) => new Date(b[1].date) - new Date(a[1].date))[0]?.[0] || null;
const month = () => { const d = new Date(), m = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; return d.getDate() < 6 ? m(new Date(d.getFullYear(), d.getMonth() - 1, 1)) : m(d); };
// id → [heading, what it is, () => spec]
const THINGS = {
  workout: ['Now', 'Last workout', () => { const s = (state.sessions || [])[0]; return s ? workoutSpec(s) : null; }],
  streak: ['Now', 'Streak', () => streakSpec()],
  week: ['Now', 'This week', () => weekSpec()],
  activity: ['Now', 'Last run, walk or ride', () => { const e = lastActivity(); return e ? routeSpec('one', e) : null; }],
  lift: ['Records', 'A record', () => { const id = lastRecord(); return id ? liftSpec(id) : null; }],
  board: ['Records', 'All my records', () => boardSpec()],
  game: ['Records', 'A game', (id) => gameSpec(id)],
  strength: ['Records', 'Strength score', () => strengthSpec()],
  goal: ['Over time', 'My goal', () => goalSpec()],
  month: ['Over time', 'The month', () => reviewSpec(month())],
  year: ['Over time', 'The year', () => reviewSpec(String(new Date().getFullYear()))],
  calendar: ['Over time', 'Calendar', () => calendarSpec()],
  journey: ['Over time', 'The long walk', () => journeySpec()],
  heat: ['Over time', 'Everywhere I have been', () => ((state.cardioLog || []).some(routeOf) ? routeSpec('heat') : null)],
  weight: ['Over time', 'Weight trend', () => weightSpec()],
  rank: ['Rank', 'Rank and medals', () => rankSpec()],
};
export function renderShare() {
  const n = (state.sessions || []).length + (state.cardioLog || []).length + (state.activityLog || []).length;
  return `${pageHeader('Share', { sub: 'Make a picture of any of it, on a photo of yours if you like. Nothing is uploaded.' })}
  ${n ? '<div id="sh-list"><p class="dim">Drawing…</p></div>' : `<section class="card"><p>Train once and there is something to share: the workout, a record, your streak.</p><button class="btn btn-secondary" style="margin-top:14px" onclick="navigate('dashboard')">Go to today</button></section>`}
  <div class="sec-head">As a link</div><section class="card"><button class="pl-from" onclick="navigate('myplans')"><span><b>A workout or a plan</b><small>Whoever opens it can train it</small></span>${icon('chevron-right')}</button><button class="pl-from" onclick="navigate('body')"><span><b>Progress photos, then and now</b><small>Two of your own, side by side</small></span>${icon('chevron-right')}</button></section>`;
}
let _round = 0;
export async function scheduleShare() {
  const mine = ++_round, host = document.getElementById('sh-list'); if (!host) return;
  await new Promise((r) => setTimeout(r, 0));
  const made = []; for (const [id, [head, label, make]] of Object.entries(THINGS)) { let s = null; try { s = await make(); } catch (e) { console.warn('[share]', id, e); } if (s) made.push([id, head, label, s]); }
  if (mine !== _round || !host.isConnected) return;
  const heads = [...new Set(made.map((m) => m[1]))];
  host.innerHTML = heads.map((h) => `<div class="sec-head">${h}</div><div class="sh-grid">${made.filter((m) => m[1] === h).map(([id, , label]) => `<button class="sh-item" onclick="shareOpen('${id}')"><canvas id="sh-${id}" aria-hidden="true"></canvas><div><b>${label}</b></div></button>`).join('')}</div>`).join('');
  await document.fonts?.ready;
  // One a frame, so the page answers while they are drawn. Kept small after.
  const big = document.createElement('canvas');
  for (const [id, , , s] of made) { await new Promise((r) => requestAnimationFrame(r)); if (mine !== _round) return; const cv = document.getElementById(`sh-${id}`); if (!cv) return; try { previewPicture(big, s); cv.width = cv.height = 400; const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(big, 0, 0, 400, 400); } catch (e) { console.warn('[share]', id, e); } }
}
window.shareOpen = async (id, arg) => {
  cue('select');
  if (id === 'lift') return arg ? open(liftSpec(arg)) : pickLift();
  if (id === 'medal') return open(await medalSpec(summary().badges.find((b) => b.id === arg)));
  if (id === 'streak') return open(streakSpec(arg));
  open(Object.hasOwn(THINGS, id) ? await THINGS[id][2](arg) : null);
};
const open = (s) => (s ? openPicture(s) : toast('Nothing to put in a picture yet.', { type: 'danger' }));
// Which one: everything done often enough to have a best, newest record first.
function pickLift() {
  const rec = records().sort((a, b) => new Date(b[1].date) - new Date(a[1].date)).map(([id]) => id), seen = new Set(rec); for (const s of state.sessions || []) for (const e of s?.exercises || []) if (EXERCISES[e?.exId]) seen.add(e.exId);
  const ids = [...seen].slice(0, 80); if (ids.length < 2) return open(ids[0] ? liftSpec(ids[0]) : null);
  sheet({ id: 'share-lift', title: 'Which one?', body: `<div class="ex-list">${ids.map((id) => { const r = state.prs?.[id]; return exRowHTML({ id }, { right: r?.weight > 0 ? `<b>${formatWeight(r.weight)} × ${r.reps}</b>` : '', below: r?.date ? short(r.date) : '' }).replace(/onclick="[^"]*"/, `onclick="closeSheet('share-lift');shareOpen('lift','${id}')"`); }).join('')}</div>` });
}
