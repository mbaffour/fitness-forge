// ═══════════════════════════════════════════
//   FITNESS FORGE — Progress
//   Are your lifts going up? Each one over the time you choose, the ones that
//   have stopped with what can be done about it, and the days you trained.
//   The working out is engine/lifts.js.
// ═══════════════════════════════════════════

import { state, easeLift, formatWeight, toDisplayWeight, weightUnitLabel, localDateStr } from '../store.js';
import { EXERCISES } from '../data/exercises.js';
import { liftTrends, liftLog } from '../engine/lifts.js';
import { setTargets, weekSets } from '../engine/muscle-progress.js';
import { weeklyGoal } from '../engine/gamify.js';
import { regionOf } from '../data/exercises.js';
import { initWeeksChart, outBtn } from './charts.js';
import { byWeek, bestOf } from '../engine/graphs.js';
import { setsText, perHand } from './session-view.js';
import { exThumbHTML } from './modal.js';
import { pageHeader, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const D = 864e5, WK = 7 * D, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const SPANS = [['3m', '3 months', 91], ['6m', '6 months', 182], ['1y', 'Year', 365], ['all', 'All', 0]];
let _span = '3m', _all = false;
const EASED = 6 * WK;   // how long a lift started again lighter is left in peace
const easedAt = (id) => { const t = state.eased?.[id]; return t && Date.now() - t < EASED ? t : 0; };
const valueOf = (t, v) => (t.by === 'load' ? formatWeight(v) : t.by === 'added' ? `+${formatWeight(v)}` : t.by === 'sec' ? `${Math.round(v)} sec` : `${Math.round(v)} reps`);
const changeOf = (t) => {
  if (t.by === 'load') return t.pct ? `${t.pct > 0 ? '+' : '−'}${Math.abs(t.pct)}%` : 'level';
  const d = Math.round(t.by === 'added' ? toDisplayWeight(t.diff) : t.diff); return d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}${t.by === 'added' ? ` ${weightUnitLabel()}` : t.by === 'sec' ? ' sec' : ' reps'}` : 'level';
};
const moved = (t) => (t.by === 'load' ? t.pct : Math.round(t.diff));

function sparkHTML(pts, up) {
  const l = pts.slice(0, 40).reverse(), top = Math.max(...l.map((p) => p.v)), low = Math.min(...l.map((p) => p.v)), pad = Math.max(0, top * 0.1 - (top - low)) / 2, lo = low - pad, hi = top + pad, a = l[0].t, b = l.at(-1).t;
  const xy = l.map((p, i) => `${(2 + (b > a ? (p.t - a) / (b - a) : i / Math.max(1, l.length - 1)) * 60).toFixed(1)},${(hi > lo ? 25 - ((p.v - lo) / (hi - lo)) * 22 : 14).toFixed(1)}`);
  return `<svg class="lt-spark${up ? ' up' : ''}" viewBox="0 0 64 28" aria-hidden="true"><polyline points="${xy.join(' ')}"/></svg>`;
}
const rowHTML = (t) => {
  const ex = EXERCISES[t.id], m = moved(t);
  return `<button class="ex-row lt-row" onclick="openExDetail('${t.id}')" aria-label="${ex.name}: ${valueOf(t, t.now)}, ${m > 0 ? 'up' : m < 0 ? 'down' : 'level'} ${m ? changeOf(t).slice(1) : ''}">${exThumbHTML({ ...ex, id: t.id })}
    <span class="ex-row-main"><span class="ex-row-name">${ex.name}</span><span class="ex-row-sub">${plural(t.times, 'time')}${easedAt(t.id) ? ', building back up' : ''}</span></span>${sparkHTML(t.points, m > 0)}
    <span class="ex-row-n lt-n">${valueOf(t, t.now)}<span class="${m > 0 ? 'up' : ''}">${changeOf(t)}</span></span></button>`;
};

export function renderProgress() {
  const any = (state.sessions || []).length || (state.workoutLog || []).length || (state.cardioLog || []).length;
  if (!any) return `${pageHeader('Progress', { sub: 'Whether your lifts are going up' })}<section class="card empty-next"><h2 class="ex-row-name">Nothing logged yet</h2><p class="fs14">Two workouts with the same lift are enough to show which way it is going.</p><button class="btn btn-fire" onclick="navigate('workout')">Go to today’s workout</button></section>`;
  const first = Math.min(...[...(state.sessions || []), ...(state.workoutLog || [])].map((s) => Date.parse(s.date)).filter(Number.isFinite), Date.now()), age = (Date.now() - first) / D;
  const spans = SPANS.filter(([, , d], i) => !i || (d ? age > SPANS[i - 1][2] : age > 91)); if (!spans.some(([k]) => k === _span)) _span = '3m';
  const days = SPANS.find(([k]) => k === _span)[2], all = liftTrends(state.sessions, { from: days ? Date.now() - days * D : 0 });
  const live = all.filter((t) => Date.now() - t.last < 6 * WK), old = all.filter((t) => !live.includes(t)), up = live.filter((t) => moved(t) > 0), stuck = live.filter((t) => t.stuck && !easedAt(t.id)).slice(0, 3), n = _all ? live.length : Math.min(8, live.length);
  setTimeout(() => { if (document.getElementById('weekly-freq-chart')) { const w = byWeek({}, 12).map((x) => ({ ...x, n: (state.sessions || []).filter((s) => { const t = Date.parse(s?.date); return t >= x.from && t < x.to; }).length })); initWeeksChart('weekly-freq-chart', { keys: w.map((x) => x.key), data: w.map((x) => x.n), unit: 'workouts', one: 'workout', goal: weeklyGoal(), best: bestOf(w.map((x) => x.n)), change: '', name: 'Workouts' }); } const g = document.querySelector('#page-progress .hm-wrap'); if (g) g.scrollLeft = g.scrollWidth; }, 0);
  return `${pageHeader('Progress', { sub: 'Whether your lifts are going up' })}
${spans.length > 1 ? `<div class="seg pr-span" role="group" aria-label="Over how long">${spans.map(([k, l]) => `<button class="seg-btn${k === _span ? ' active' : ''}" aria-pressed="${k === _span}" onclick="progSpan('${k}')">${l}</button>`).join('')}</div>` : ''}
${live.length ? `<section class="card"><div class="big-n">${up.length}<small>of ${plural(live.length, 'lift')}</small></div><div class="big-sub">${up.length ? `going up${days && age > days ? ` over ${{ 91: 'three months', 182: 'six months', 365: 'a year' }[days]}` : ' since you started'}` : 'going up so far'}</div></section>
${stuck.length ? `<section class="card list-card"><div class="card-head rv-h"><h2>Not moving</h2></div>${stuck.map((t) => `<button class="ex-row" onclick="liftStuck('${t.id}')">${exThumbHTML({ ...EXERCISES[t.id], id: t.id })}<span class="ex-row-main"><span class="ex-row-name">${EXERCISES[t.id].name}</span><span class="ex-row-sub">No better for ${plural(t.stuck, 'week')}</span></span><span class="lt-do">What to do</span></button>`).join('')}</section>` : ''}
<section class="card list-card"><div class="card-head rv-h"><h2>Your lifts</h2><span>${live.some((t) => t.by === 'load') ? 'Estimated max' : ''}</span></div>${live.slice(0, n).map(rowHTML).join('')}
  ${live.length > n ? `<button class="btn btn-secondary w100 lt-more" onclick="progAll()">All ${live.length} lifts</button>` : ''}</section>`
  : `<section class="card"><p>${all.length ? 'Nothing you did twice in the last six weeks.' : 'Do the same lift twice and it shows here, with which way it is going.'}</p></section>`}
${old.length ? `<details class="card list-card lt-old"><summary><h2>Not done lately</h2><span>${plural(old.length, 'lift')}</span></summary>${old.map(rowHTML).join('')}</details>` : ''}
${heatmapHTML(age)}
<section class="card"><div class="card-head"><h2>Workouts a week</h2><span>Goal ${weeklyGoal()}</span></div><div class="chart-wrap" style="height:180px"><canvas id="weekly-freq-chart"></canvas></div></section>
<p class="lt-foot"><button class="sec-link" onclick="navigate('review')">A month or a year in review</button><button class="sec-link" onclick="navigate('analytics')">Sets, volume and balance</button></p>`;
}
window.progSpan = (k) => { _span = k; _all = false; cue('select'); const y = window.scrollY; window.refreshCurrentPage?.(); window.scrollTo(0, y); };
window.progAll = () => { _all = true; const y = window.scrollY; window.refreshCurrentPage?.(); window.scrollTo(0, y); };

// ── A LIFT THAT HAS STOPPED ─────────────────────────────────────────────────
// Where it can be changed: the plan being followed, if the lift is in it.
export function planWith(id) {
  const own = state.goalProgram && (state.myPlans || []).find((p) => p.id === state.goalProgram.id);
  if (own?.days.some((d) => d.exercises.some((e) => e.id === id))) return own.id;
  return Object.values(state.program?.phaseWorkouts?.[`phase${state.currentPhase || 1}`] || {}).some((d) => d?.exercises?.some((e) => e.id === id)) ? 'main' : null;
}
window.liftStuck = (id) => {
  const t = liftTrends(state.sessions).find((x) => x.id === id), ex = EXERCISES[id]; if (!t || !ex) return;
  const log = liftLog(state.sessions, id).get(id), top = Math.max(...t.points.map((p) => p.v)), when = t.points.findLast((p) => p.v === top), day = log.find((x) => x.t === when.t), since = t.points.filter((p) => p.t > when.t).length;
  const g = ex.groups?.[0], lo = g && setTargets(state.profile || {}, weeklyGoal())[g]?.[0], got = g && (weekSets(state.sessions, Date.now() - 4 * WK)[g] || 0) / 4, few = lo && got < lo - 1, plan = planWith(id), name = regionOf(g)?.label;
  const best = day.set && t.by === 'load' ? `${formatWeight(day.set.weight)} × ${day.set.reps}${perHand(ex) ? ', each hand' : ''}` : valueOf(t, top);
  const row = (h, p, b) => `<div class="stk"><div><h3>${h}</h3><p>${p}</p></div>${b}</div>`;
  sheet({ id: 'stuck', title: ex.name, body: `<p>Your best was ${best} on ${new Date(when.t).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}. ${since === 1 ? 'The time since has' : `The ${since} times since have`} not passed it.</p>
    <p class="dim fs14">Last time: ${setsText(id, log[0].sets)}</p>
    ${few ? row('Do a little more', `${name} got about ${Math.round(got)} hard sets a week this month. ${lo} is where most of the benefit starts for you.`, `<button class="btn btn-secondary" onclick="closeSheet('stuck');bodyMapTarget(['${g}'])">Train it</button>`) : ''}
    ${t.by === 'load' ? row('Go lighter, then build up', 'Next time is 10% lighter. Then it adds weight as usual, which gives you good sets and a run-up.', `<button class="btn btn-secondary" onclick="liftEase('${id}')">Do this</button>`) : ''}
    ${plan ? row('Change it', 'Swap it for a similar one for a few weeks, or move to another number of reps.', `<button class="btn btn-secondary" onclick="closeSheet('stuck');planEdit('${plan}','${id}')">Open plan</button>`) : ''}
    ${row('Or leave it', 'Holding a lift is fine while you eat less, sleep badly or put the work in somewhere else.', '')}` });
};
window.liftEase = (id) => { const undo = easeLift(id); window.closeSheet('stuck'); cue('select'); window.refreshCurrentPage?.(); toast(`${EXERCISES[id].name} starts lighter next time`, { action: { label: 'Undo', fn: () => { undo?.(); window.refreshCurrentPage?.(); } } }); };

// ── DAYS TRAINED ────────────────────────────────────────────────────────────
// Any logged day: workouts, cardio, activities, HIIT. By local calendar day.
function dayCounts() {
  const n = {}, add = (d) => { if (!d) return; let k = String(d).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { const t = new Date(d); if (isNaN(t)) return; k = localDateStr(t); } n[k] = (n[k] || 0) + 1; };
  for (const l of [state.workoutLog, state.cardioLog, state.activityLog, state.hiitState?.logs]) for (const e of l || []) add(e?.date);
  return n;
}
function heatmapHTML(age) {
  const n = dayCounts(), today = new Date(), weeks = age > 112 ? 53 : 17; today.setHours(12, 0, 0, 0);
  const key = localDateStr(today), lead = 7 * (weeks - 1) + (today.getDay() + 6) % 7; let cells = '', months = '', on = 0, last = -1;
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(today); d.setDate(today.getDate() - lead + i);   // calendar steps: 24 hours is not a day when the clocks change
    const k = localDateStr(d), c = k > key ? 0 : n[k] || 0; if (c) on++;
    if (i % 7 === 0) { const m = d.getMonth(); months += `<span>${m !== last && d.getDate() <= 7 ? d.toLocaleDateString('en-US', { month: 'short' }) : ''}</span>`; last = m; }
    cells += `<span class="hm-cell${c ? ` l${Math.min(3, c)}` : ''}${k > key ? ' future' : ''}${k === key ? ' today' : ''}"></span>`;
  }
  return `<section class="card"><div class="card-head"><h2>Days you trained</h2><span>${on} in ${weeks === 53 ? 'a year' : `${weeks} weeks`}</span>${on >= 5 ? outBtn("shareOpen('calendar')", 'this calendar') : ''}</div>
  <div class="hm-wrap" role="img" aria-label="${plural(on, 'active day')} in the last ${weeks} weeks" tabindex="0"><div class="hm-flex"><div class="hm-dows"><span>M</span><span></span><span>W</span><span></span><span>F</span><span></span><span></span></div><div><div class="hm-grid">${cells}</div><div class="hm-months" style="--w:${weeks}">${months}</div></div></div></div></section>`;
}
