// ═══════════════════════════════════════════
//   FITNESS FORGE — Analytics Dashboard
// ═══════════════════════════════════════════

import { state, toDisplayWeight, weightUnitLabel, formatWeight, localDateStr } from '../store.js';
import { EXERCISES, isStretch, REGIONS, SUB_REGIONS, targetsOf, subOf } from '../data/exercises.js';
import { pushPullOf } from '../engine/overload.js';
import { BODY_FRONT, BODY_BACK,
         BODY_OUTLINE_FRONT, BODY_OUTLINE_BACK } from '../data/body-model.js';
import { exThumbHTML } from './modal.js';
import { initAnalyticsTrendChart, toggleChartSeries, initVolumeBarChart, initE1rmChart } from './charts.js';
import { drawWeightChart } from './body-stats.js';

// ── STRENGTH ANALYTICS (v3.4) ──
const _WEEK_MS = 604800000;
let _mmMode = 'balance';   // muscle-map view: balance | fatigue | strength

function _sessionVolumeLbs(s) {
  let t = 0;
  for (const ex of s.exercises || []) for (const st of ex.sets || [])
    if (st.completed && !st.warmup && st.weight && st.reps) t += st.weight * st.reps * (st.perSide ? 2 : 1);
  return t;
}

function _weeklyVolume(weeks = 8) {
  // Calendar weeks from Monday. Counting back in seven-day blocks gave a "this
  // week" that disagreed with the dashboard's.
  const mon = _startOfWeek().getTime();
  const buckets = Array.from({ length: weeks }, () => 0);
  for (const s of state.sessions || []) {
    const t = new Date(s.date).getTime();
    const idx = weeks - 1 - (t >= mon ? 0 : Math.ceil((mon - t) / _WEEK_MS));
    if (idx >= 0 && idx < weeks) buckets[idx] += _sessionVolumeLbs(s);
  }
  return {
    labels: Array.from({ length: weeks }, (_, i) => i === weeks - 1 ? 'This wk' : `-${weeks - 1 - i}w`),
    data: buckets.map(v => Math.round(toDisplayWeight(v) || 0)),
    hasData: buckets.some(v => v > 0),
  };
}

function _topLift() {
  const freq = {};
  for (const s of state.sessions || []) for (const ex of s.exercises || [])
    if ((ex.sets || []).some(st => st.completed && !st.warmup && st.weight > 0))
      freq[ex.exId] = (freq[ex.exId] || 0) + 1;
  const top = Object.entries(freq).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}

function _e1rmSeries(exId) {
  const pts = [];
  const sorted = [...(state.sessions || [])].sort((a, b) => new Date(a.date) - new Date(b.date));
  for (const s of sorted) {
    const ex = s.exercises?.find(e => e.exId === exId);
    if (!ex) continue;
    let best = 0;
    for (const st of ex.sets || []) if (st.completed && !st.warmup && st.weight > 0 && st.reps > 0)
      best = Math.max(best, st.weight * (1 + st.reps / 30));
    if (best > 0) pts.push({ date: s.date, e1rm: Math.round(toDisplayWeight(best) || 0) });
  }
  return pts;
}

function _prTimeline() {
  return Object.entries(state.prs || {})
    .map(([id, pr]) => ({ id, ...pr }))
    .filter(p => p.date)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 12);
}

// Per REGION (the 12 groups plus lower back, obliques, adductors and neck), so
// a lower-back session lights the lower back rather than the whole back.
function _muscleMap(mode) {
  const vals = {}; REGIONS.forEach(g => vals[g.id] = 0);
  const now = Date.now();
  for (const s of state.sessions || []) {
    if (mode === 'fatigue' && (now - new Date(s.date).getTime()) > 4 * 86400000) continue;
    for (const ex of s.exercises || []) {
      const data = EXERCISES[ex.exId];
      const groups = data ? [...targetsOf({ id: ex.exId, ...data })] : [];
      if (!groups.length) continue;
      let m = 0;
      for (const st of ex.sets || []) if (st.completed && !st.warmup && st.weight > 0) {
        if (mode === 'strength') m = Math.max(m, st.weight * (1 + (st.reps || 0) / 30));
        else m += st.weight * (st.reps || 0) * (st.perSide ? 2 : 1);
      }
      groups.forEach(g => { if (vals[g] != null) vals[g] = mode === 'strength' ? Math.max(vals[g], m) : vals[g] + m; });
    }
  }
  const max = Math.max(1, ...Object.values(vals));
  return REGIONS.map(g => ({ ...g, val: vals[g.id], pct: vals[g.id] / max }));
}

// ── ANATOMICAL MUSCLE MAP ──
// Detailed anatomical muscle paths (react-muscle-highlighter, MIT © 2024 My
// Muscle Contributors), tinted by each group's normalized training value.
// Drawn as: body outline → muscle regions on top. `interactive` makes every
// muscle a tappable button calling window.bodyMapTap('<id>').
const _SLUG_REGION = Object.fromEntries(SUB_REGIONS.map(r => [r.slug, r.id]));

// The imported model stops at the neck, so the head is drawn here, to sit
// between its ears. Each figure is cropped to its own bounds: the source
// canvas left a third of the width empty.
const _HEAD = 'M0 -72 C 40 -72 54 -40 52 0 C 50 40 34 78 0 86 C -34 78 -50 40 -52 0 C -54 -40 -40 -72 0 -72 Z';
const _FIG = { Front: { vb: '45 84 638 1266', cx: 364 }, Back: { vb: '765 84 638 1266', cx: 1083 } };
const _head = (label) => `<path d="${_HEAD}" transform="translate(${_FIG[label].cx} 168)" fill="var(--body-skin)"/>`;

// One muscle on a cropped figure, for pickers: the picture IS the label.
const _BACK_SIDE = new Set(['back', 'triceps', 'hamstrings', 'glutes', 'calves', 'traps']);
const _LOW = new Set(['quads', 'hamstrings', 'glutes', 'calves']);
export function muscleFigure(id) {
  const back = _BACK_SIDE.has(id), cx = back ? 1083 : 364, low = _LOW.has(id);
  const vb = low ? `${cx - 190} ${id === 'calves' ? 860 : 590} 380 ${id === 'calves' ? 440 : 440}` : `${cx - 230} 205 460 520`;
  return `<svg class="mus-fig" viewBox="${vb}" aria-hidden="true"><path d="${back ? BODY_OUTLINE_BACK : BODY_OUTLINE_FRONT}" fill="var(--body-skin)"/>${(back ? BODY_BACK : BODY_FRONT).map((r) => r.paths.map((d) => `<path d="${d}" fill="${!r.group ? 'var(--body-skin)' : r.group === id ? 'var(--fire)' : 'var(--body-muscle)'}" stroke="var(--body-line)" stroke-width="3"/>`).join('')).join('')}</svg>`;
}

export function renderBodyFigures(groups, { interactive = false, selected = null } = {}) {
  const g = {};
  groups.forEach(x => { g[x.id] = x; });

  const figure = (regions, outline, viewBox, label) => {
    const body = outline
      ? `<path d="${outline}" fill="var(--body-skin)"/>${_head(label)}`
      : '';

    const shapes = regions.map(r0 => {
      // A refined slug (lower-back, obliques, adductors, neck) is its own
      // region; everything else keeps the group the body model gave it.
      const r = _SLUG_REGION[r0.slug] ? { ...r0, group: _SLUG_REGION[r0.slug] } : r0;
      if (!r.group) {
        return r.paths.map(d =>
          `<path d="${d}" fill="var(--body-skin)"/>`
        ).join('');
      }
      const grp = g[r.group];
      const pct = grp?.pct || 0;
      const isSel = selected?.has?.(r.group);
      // 0% volume = neutral surface; only trained muscles glow. Selected muscles
      // are filled solid so a multi-muscle target reads at a glance.
      // Untrained sits a step above the body surface so every muscle is still
      // visible on a cold-start account — the figure is the page's whole
      // affordance, and at 0% it used to melt into the silhouette.
      const fill = isSel
        ? 'var(--fire)'
        : pct > 0 ? `color-mix(in srgb, var(--fire) ${Math.round(22 + pct * 70)}%, var(--body-muscle))` : 'var(--body-muscle)';
      const tap = interactive
        ? ` class="mm-tap${isSel ? ' is-sel' : ''}" data-group="${r.group}" role="button" tabindex="0" aria-pressed="${!!isSel}" onclick="bodyMapTap('${r.group}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();bodyMapTap('${r.group}')}"`
        : '';
      const title = `<title>${grp?.label || r.group} — ${Math.round(pct * 100)}%</title>`;
      // The figure is drawn from a ~724×1448 viewBox into a ~200px box, so a
      // plain stroke-width:1 scales down to a fraction of a pixel and the
      // muscle separations disappear. Keep the hairline at device scale.
      return r.paths.map(d =>
        `<path d="${d}" fill="${fill}" stroke="var(--body-line)" stroke-width="1" vector-effect="non-scaling-stroke"${tap}>${title}</path>`
      ).join('');
    }).join('');

    return `<svg viewBox="${viewBox}" class="mm-body" role="img" aria-label="${label} muscle map">
      <defs><linearGradient id="mmLit-${label}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>
      ${body}${shapes}${outline ? `<path class="mm-lit" d="${outline}" fill="url(#mmLit-${label})"/>` : ''}</svg>`;
  };

  return `
<div class="mm-body-wrap">
  <div class="mm-body-col">${figure(BODY_FRONT, BODY_OUTLINE_FRONT, _FIG.Front.vb, 'Front')}<div class="label tc mt-2">Front</div></div>
  <div class="mm-body-col">${figure(BODY_BACK, BODY_OUTLINE_BACK, _FIG.Back.vb, 'Back')}<div class="label tc mt-2">Back</div></div>
</div>`;
}

// Normalized per-group training load (0–1), reused by the Body Map trainer to
// tint regions so undertrained muscles stand out. Default mode = balance.
export function muscleLoadData(mode = 'balance') {
  return _muscleMap(mode);
}

function _muscleMapHTML() {
  const data = _muscleMap(_mmMode);
  const cells = data.map(g => `
    <div class="mm-cell" title="${g.label}" style="--chip:${g.color};--fill:${g.pct.toFixed(3)}">
      <span class="mm-ic">${g.icon}</span>
      <span class="mm-name">${g.label}</span>
      <span class="mm-bar"><i style="width:${Math.round(g.pct * 100)}%"></i></span>
    </div>`).join('');
  const modes = [['balance', 'Balance'], ['fatigue', 'Fatigue'], ['strength', 'Strength']];
  return `
  <div class="seg" style="margin-bottom:12px">
    ${modes.map(([id, lbl]) => `<button class="seg-btn ${_mmMode === id ? 'active' : ''}" onclick="setMuscleMapMode('${id}')">${lbl}</button>`).join('')}
  </div>
  ${renderBodyFigures(data)}
  <div class="mm-grid" style="margin-top:16px">${cells}</div>
  <div class="dim fs11" style="margin-top:10px">${_mmMode === 'balance' ? 'Total training volume per muscle group.' : _mmMode === 'fatigue' ? 'Volume in the last 4 days — high = recently hammered.' : 'Best estimated 1RM reached per group.'}</div>`;
}

// ── PUSH / PULL BALANCE ─────────────────────────────────────────────────────
// Working sets over the last 28 days, split by direction of force. Set count,
// not volume: tonnage would let one heavy deadlift outweigh a week of rows.
// Upper and lower body are judged separately because the advice differs —
// upper-body pressing that outruns pulling is the classic road to cranky
// shoulders, while a lower body that only squats leaves the hinge behind.
const _UPPER = new Set(['chest', 'shoulders', 'triceps', 'back', 'biceps', 'traps', 'forearms', 'neck']);
const _LOWER = new Set(['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'lower_back']);
const _PP_DAYS = 28;
const _PP_MIN_SETS = 6;   // fewer than this and a ratio is noise, not a trend

export function pushPullData(sessions = state.sessions || [], now = Date.now()) {
  const out = { upper: { push: 0, pull: 0 }, lower: { push: 0, pull: 0 }, unclassified: 0 };
  for (const s of sessions) {
    if (now - new Date(s.date).getTime() > _PP_DAYS * 86400000) continue;
    for (const ex of s.exercises || []) {
      const n = (ex.sets || []).filter(st => st.completed && !st.warmup).length;
      if (!n) continue;
      const data = EXERCISES[ex.exId];
      // A stretch is not a training set at all, so it is neither push, pull
      // nor "unclassified" — counting it there inflated the footnote.
      if (!data || isStretch({ id: ex.exId, ...data })) continue;
      // Refined region, so a back extension counts as lower-body hinge work
      // rather than inflating upper-body pull, which is the shoulder-health
      // number — rows help shoulders, back extensions do not.
      const g = subOf({ id: ex.exId, ...data });
      const half = _UPPER.has(g) ? 'upper' : _LOWER.has(g) ? 'lower' : null;
      if (!half) continue;                       // core work is judged elsewhere
      const dir = pushPullOf(ex.exId);
      if (dir) out[half][dir] += n; else out.unclassified += n;
    }
  }
  return out;
}

function _ppVerdict(half, push, pull) {
  const total = push + pull;
  if (total < _PP_MIN_SETS) return { tone: 'dim', text: `Not enough ${half}-body sets yet to judge — ${total} in ${_PP_DAYS} days.`, fix: null };
  const r = pull ? push / pull : Infinity;
  if (half === 'upper') {
    if (r > 1.5) return { tone: 'warn', text: 'Pressing is outrunning pulling. Over time that rounds the shoulders forward — add rows and pull-ups.', fix: ['back'] };
    if (r < 0.67) return { tone: 'ok', text: 'Pull-heavy. That is the safe side to err on for shoulder health.', fix: null };
    return { tone: 'ok', text: 'Balanced.', fix: null };
  }
  if (r > 1.5) return { tone: 'warn', text: 'Squats and presses are outrunning hinges. Add RDLs, hip-hinge and hamstring work.', fix: ['hamstrings'] };
  if (r < 0.67) return { tone: 'warn', text: 'Hinges are outrunning knee-dominant work. Add squats, lunges or leg press.', fix: ['quads'] };
  return { tone: 'ok', text: 'Balanced.', fix: null };
}

function _ppRowHTML(half, { push, pull }) {
  const total = push + pull;
  const pct = total ? Math.round(100 * push / total) : 50;
  const v = _ppVerdict(half, push, pull);
  const ratio = !total ? '—' : !pull ? `${push} : 0` : `${(push / pull).toFixed(1)} : 1`;
  return `
  <div class="pp-row">
    <div class="pp-head">
      <span class="pp-label">${half === 'upper' ? 'Upper body' : 'Lower body'}</span>
      <span class="pp-ratio">${ratio}</span>
    </div>
    <div class="pp-bar" role="img" aria-label="${push} push sets, ${pull} pull sets">
      <i class="pp-push" style="width:${pct}%"></i><i class="pp-pull" style="width:${100 - pct}%"></i>
    </div>
    <div class="pp-legend"><span><b class="pp-dot pp-push"></b>Push ${push}</span><span><b class="pp-dot pp-pull"></b>Pull ${pull}</span></div>
    <div class="pp-verdict pp-${v.tone}">${v.text}
      ${v.fix ? `<button class="btn btn-secondary btn-sm pp-fix" onclick="bodyMapTarget(['${v.fix.join("','")}'])">Train ${v.fix.join(' + ')} →</button>` : ''}
    </div>
  </div>`;
}

function _pushPullHTML() {
  const d = pushPullData();
  const classified = d.upper.push + d.upper.pull + d.lower.push + d.lower.pull;
  if (!classified) return '';
  const total = classified + d.unclassified;
  return `
<div class="sec-head" style="margin-bottom:12px">Push : Pull Balance</div>
<div class="card mb24" style="margin-bottom:24px">
  ${_ppRowHTML('upper', d.upper)}
  ${_ppRowHTML('lower', d.lower)}
  <div class="dim fs11" style="margin-top:12px">Working sets, last ${_PP_DAYS} days.
    ${d.unclassified ? `${d.unclassified} of ${total} sets have no single direction (carries, isometric holds) and are left out.` : ''}
    Core and stretching are not counted.</div>
</div>`;
}

function _strengthSectionHTML() {
  const hasSessions = (state.sessions || []).length > 0;
  if (!hasSessions) {
    return `
<div class="sec-head" style="margin-bottom:12px">Strength</div>
<div class="card tc p-6"><div style="font-size:40px;margin-bottom:12px">🏋</div>
  <div class="dim fs13">Log a workout to unlock volume trends, 1RM progression, PR history and your muscle map.</div>
  <div class="mt-4"><button class="btn btn-fire" onclick="navigate('workout')">Start a Workout →</button></div></div>`;
  }
  const unit = weightUnitLabel();
  const vol = _weeklyVolume();
  const topLift = _topLift();
  const topName = topLift ? (EXERCISES[topLift]?.name || topLift) : '';
  const prs = _prTimeline();
  return `
<div class="sec-head" style="margin-bottom:12px">Weekly training volume (${unit})</div>
<div class="card mb24" style="margin-bottom:24px">
  <div class="chart-wrap" style="height:180px"><canvas id="strength-volume-chart"></canvas></div>
</div>

${topLift ? `
<div class="sec-head" style="margin-bottom:12px">Estimated 1RM — <span class="is-tappable" role="button" tabindex="0" onclick="openExDetail('${topLift}')" onkeydown="if(event.key==='Enter'){openExDetail('${topLift}')}" title="View this exercise">${topName}</span></div>
<div class="card mb24" style="margin-bottom:24px">
  <div class="chart-wrap" style="height:180px"><canvas id="strength-e1rm-chart"></canvas></div>
</div>` : ''}

<div class="sec-head" style="margin-bottom:12px">Muscle map</div>
<div class="card mb24" style="margin-bottom:24px" id="muscle-map-card">${_muscleMapHTML()}</div>

${_pushPullHTML()}

<div class="sec-head" style="margin-bottom:12px">Personal record timeline</div>
${prs.length ? `<div class="card mb24" style="margin-bottom:24px"><div class="pr-timeline">
  ${prs.map(p => `
    <div class="pr-tl-row">
      <span class="pr-tl-dot"></span>
      <div class="pr-tl-body">
        <div class="pr-tl-name is-tappable" role="button" tabindex="0"
             onclick="openExDetail('${p.id}')"
             onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openExDetail('${p.id}')}"
             title="View this exercise">${exThumbHTML({ id: p.id, ...(EXERCISES[p.id] || {}) })}<span>${(EXERCISES[p.id]?.name || p.id.replace(/_/g,' '))}</span></div>
        <div class="pr-tl-meta">${formatWeight(p.weight)} × ${p.reps} · est. 1RM ${formatWeight(p.e1rm)}</div>
      </div>
      <div class="pr-tl-date">${new Date(p.date).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</div>
    </div>`).join('')}
</div></div>` : `<div class="card"><div class="dim fs12">No PRs yet — they'll appear here as you hit them.</div></div>`}
`;
}

function _startOfWeek() {
  const now = new Date();
  const d = new Date(now);
  d.setDate(now.getDate() - (now.getDay() + 6) % 7);   // Monday, like every other week in the app
  d.setHours(0, 0, 0, 0);
  return d;
}

function _computeWeekReport() {
  const startOfWeek = _startOfWeek();
  // Local calendar day. Log dates are either a bare local 'YYYY-MM-DD'
  // (sleep, nutrition) or a full ISO timestamp (workouts) — compare each the
  // way it was written, never a UTC slice against a local key.
  const startStr = localDateStr(startOfWeek);
  const sinceStart = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? d >= startStr : Date.parse(d) >= startOfWeek.getTime());

  // Workouts
  const workoutsCompleted = state.workoutLog.filter(l => sinceStart(l.date)).length;
  const workoutsPlanned = state.program?.splitDays?.filter(d => d.type !== 'rest').length || 4;

  // Sleep
  const thisWeekSleep = state.sleepLog.filter(e => e.date >= startStr);
  const avgSleepScore = thisWeekSleep.length
    ? Math.round(thisWeekSleep.reduce((a, e) => a + e.score, 0) / thisWeekSleep.length)
    : null;
  const goodNights = thisWeekSleep.filter(e => e.durationHours >= 7).length;

  // Nutrition
  const thisWeekNutrition = state.nutritionLog.filter(d => d.date >= startStr);
  const daysOnTarget = thisWeekNutrition.filter(d => {
    if (!d.target?.calories || !d.calories) return false;
    const r = d.calories / d.target.calories;
    return r >= 0.85 && r <= 1.15;
  }).length;
  const calorieAdherence = thisWeekNutrition.length ? Math.round(daysOnTarget / 7 * 100) : null;

  // Fasting
  const thisWeekFasting = state.fastingLog.filter(e => e.date >= startStr);
  const fastingAdherence = thisWeekFasting.length
    ? Math.round(thisWeekFasting.filter(e => e.completed).length / thisWeekFasting.length * 100)
    : null;

  // Activity
  const activeMinutes = state.activityLog
    .filter(e => e.date >= startStr)
    .reduce((a, e) => a + (e.durationMin || 0), 0);

  // Week Score
  const workoutScore = Math.round(Math.min(workoutsCompleted / workoutsPlanned, 1) * 100);
  const weekScore = Math.round(
    (workoutScore * 0.30) +
    ((avgSleepScore ?? 50) * 0.25) +
    ((calorieAdherence ?? 50) * 0.20) +
    ((fastingAdherence ?? 50) * 0.15) +
    (Math.min(activeMinutes / 150, 1) * 100 * 0.10)
  );

  return {
    workoutsCompleted, workoutsPlanned,
    avgSleepScore, goodNights,
    calorieAdherence, daysOnTarget,
    fastingAdherence, activeMinutes,
    weekScore,
  };
}

function _scoreColor(score) {
  if (score >= 80) return 'var(--forge-green)';
  if (score >= 60) return 'var(--ember)';
  return 'var(--fire)';
}

function _renderGoalRing(label, current, total, color) {
  const pct = total > 0 ? Math.min(current / total, 1) : 0;
  const r = 36;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct);
  return `
<div class="goal-ring-wrap">
  <svg width="90" height="90" viewBox="0 0 90 90">
    <circle cx="45" cy="45" r="${r}" fill="none" stroke="var(--border)" stroke-width="8"/>
    <circle cx="45" cy="45" r="${r}" fill="none"
      stroke="${color}" stroke-width="8"
      stroke-dasharray="${circ.toFixed(2)}"
      stroke-dashoffset="${offset.toFixed(2)}"
      stroke-linecap="round"
      transform="rotate(-90 45 45)"/>
    <text x="45" y="50" text-anchor="middle" font-family="Archivo, sans-serif" font-size="12" font-weight="700" fill="var(--text)">${current}/${total}</text>
  </svg>
  <div class="goal-ring-label">${label}</div>
</div>`;
}

function _computeCorrelations() {
  const insights = [];

  // Sleep vs RPE
  if (state.sleepLog.length >= 5 && state.sessions.length >= 5) {
    const sleepByDate = {};
    state.sleepLog.forEach(e => { sleepByDate[e.date] = e.score; });
    const dayOf = (s) => (s.date ? localDateStr(new Date(s.date)) : '');
    const goodSleepSessions = state.sessions.filter(s => sleepByDate[dayOf(s)] >= 80);
    const poorSleepSessions = state.sessions.filter(s => sleepByDate[dayOf(s)] < 60 && sleepByDate[dayOf(s)] != null);
    if (goodSleepSessions.length && poorSleepSessions.length) {
      const goodRPE = goodSleepSessions.reduce((a,s) => a + (s.rpe || 7), 0) / goodSleepSessions.length;
      const poorRPE = poorSleepSessions.reduce((a,s) => a + (s.rpe || 7), 0) / poorSleepSessions.length;
      if (goodRPE > poorRPE + 0.3) {
        insights.push({ icon: '💤', title: 'Sleep boosts performance', desc: `On nights with 8h+ sleep your workout RPE averages ${goodRPE.toFixed(1)} vs ${poorRPE.toFixed(1)} on poor sleep nights.` });
      }
    }
  }

  // Most active day of week
  if (state.activityLog.length >= 7) {
    const DOW_NAMES = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const byDOW = Array(7).fill(0);
    state.activityLog.forEach(e => {
      const d = new Date(e.date + 'T12:00').getDay();
      byDOW[d] += e.durationMin || 0;
    });
    const maxDOW = byDOW.indexOf(Math.max(...byDOW));
    insights.push({ icon: '📅', title: 'Most active day', desc: `You're most active on ${DOW_NAMES[maxDOW]}s with an average of ${Math.round(byDOW[maxDOW] / Math.max(state.activityLog.length / 7, 1))} min.` });
  }

  // Fasting & nutrition correlation
  if (state.fastingLog.length >= 3 && state.nutritionLog.length >= 3) {
    const completedFastDates = new Set(state.fastingLog.filter(f => f.completed).map(f => f.date));
    const daysAfterFast = state.nutritionLog.filter(d => {
      const prev = new Date(d.date + 'T12:00');
      prev.setDate(prev.getDate() - 1);
      return completedFastDates.has(localDateStr(prev));
    });
    if (daysAfterFast.length >= 2) {
      const avgAdherence = daysAfterFast.filter(d => {
        const r = d.calories / (d.target?.calories || d.calories);
        return r >= 0.85 && r <= 1.15;
      }).length / daysAfterFast.length * 100;
      if (avgAdherence >= 60) {
        insights.push({ icon: '⏱', title: 'Fasting improves nutrition', desc: `${Math.round(avgAdherence)}% of days following a completed fast hit your calorie target.` });
      }
    }
  }

  if (!insights.length) {
    insights.push({ icon: '📊', title: 'Keep logging to see insights', desc: 'Log at least 5–7 days of sleep, activity, and workouts to unlock personalized correlations.' });
  }

  return insights;
}

function _buildTrendData() {
  const labels = [];
  const sleepScores = [];
  const rpeValues = [];
  const nutritionPcts = [];
  const fastingPcts = [];

  for (let i = 29; i >= 0; i--) {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i);
    const dateStr = localDateStr(d);
    const dt = new Date(d);
    labels.push(`${dt.getMonth()+1}/${dt.getDate()}`);

    const sleepEntry = state.sleepLog.find(e => e.date === dateStr);
    sleepScores.push(sleepEntry ? sleepEntry.score : null);

    const session = state.sessions.find(s => s.date && localDateStr(new Date(s.date)) === dateStr);
    rpeValues.push(session?.rpe ? session.rpe * 10 : null);

    const nutDay = state.nutritionLog.find(d2 => d2.date === dateStr);
    if (nutDay && nutDay.target?.calories && nutDay.calories) {
      nutritionPcts.push(Math.min(Math.round(nutDay.calories / nutDay.target.calories * 100), 150));
    } else {
      nutritionPcts.push(null);
    }

    const fastEntry = state.fastingLog.find(f => f.date === dateStr);
    fastingPcts.push(fastEntry ? (fastEntry.completed ? 100 : Math.round(fastEntry.actualHours / fastEntry.plannedHours * 100)) : null);
  }

  return { labels, sleepScores, rpeValues, nutritionPcts, fastingPcts };
}

export function renderAnalytics() {
  const report = _computeWeekReport();
  const correlations = _computeCorrelations();
  const startStr = _startOfWeek().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endStr   = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Command center</div>
  <h1 class="display page-title">Analytics</h1>
  <div class="page-sub">Week of ${startStr} – ${endStr}</div>
</div>

<!-- WEEKLY REPORT CARD -->
<div class="sec-head" style="margin-bottom:12px">Weekly report card</div>
<div class="card card-fire" style="margin-bottom:24px">
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap;gap:12px">
    <div>
      <div class="label">Overall week score</div>
      <div style="font-family:var(--ff-mono);font-size:64px;font-weight:700;line-height:1;color:${_scoreColor(report.weekScore)}">${report.weekScore}</div>
      <div class="muted fs11">${report.weekScore >= 80 ? '🔥 Excellent week!' : report.weekScore >= 60 ? '💪 Solid progress' : '⚡ Room to improve'}</div>
    </div>
    <div class="goal-rings-row" style="flex:1;justify-content:flex-end">
      ${_renderGoalRing('Workouts', report.workoutsCompleted, report.workoutsPlanned, 'var(--fire)')}
      ${_renderGoalRing('Sleep 7h+', report.goodNights, 7, 'var(--steel)')}
      ${_renderGoalRing('On Target', report.daysOnTarget, 7, 'var(--forge-green)')}
      ${_renderGoalRing('Activity', Math.min(report.activeMinutes, 150), 150, 'var(--ember)')}
    </div>
  </div>
  <div class="g3" style="gap:12px">
    <div style="text-align:center;padding:12px;background:var(--bg-3);border-radius:var(--r-md)">
      <div class="label" style="margin-bottom:4px">Workouts</div>
      <div class="mono" style="font-size:20px;color:var(--fire)">${report.workoutsCompleted}<span class="muted fs12">/${report.workoutsPlanned}</span></div>
    </div>
    <div style="text-align:center;padding:12px;background:var(--bg-3);border-radius:var(--r-md)">
      <div class="label" style="margin-bottom:4px">Avg sleep</div>
      <div class="mono" style="font-size:20px;color:${report.avgSleepScore ? _scoreColor(report.avgSleepScore) : 'var(--text-3)'}">${report.avgSleepScore ?? '—'}<span class="muted fs12">/100</span></div>
    </div>
    <div style="text-align:center;padding:12px;background:var(--bg-3);border-radius:var(--r-md)">
      <div class="label" style="margin-bottom:4px">Nutrition</div>
      <div class="mono" style="font-size:20px;color:${report.calorieAdherence != null ? _scoreColor(report.calorieAdherence) : 'var(--text-3)'}">${report.calorieAdherence != null ? report.calorieAdherence + '%' : '—'}</div>
    </div>
    <div style="text-align:center;padding:12px;background:var(--bg-3);border-radius:var(--r-md)">
      <div class="label" style="margin-bottom:4px">Fasting</div>
      <div class="mono" style="font-size:20px;color:${report.fastingAdherence != null ? _scoreColor(report.fastingAdherence) : 'var(--text-3)'}">${report.fastingAdherence != null ? report.fastingAdherence + '%' : '—'}</div>
    </div>
    <div style="text-align:center;padding:12px;background:var(--bg-3);border-radius:var(--r-md)">
      <div class="label" style="margin-bottom:4px">Active min</div>
      <div class="mono" style="font-size:20px;color:${report.activeMinutes >= 150 ? 'var(--forge-green)' : 'var(--ember)'}">${report.activeMinutes}<span class="muted fs12">/150</span></div>
    </div>
  </div>
</div>

<!-- 4-IN-1 TREND CHART -->
<div class="sec-head" style="margin-bottom:12px">30-Day Trends</div>
<div class="card mb24" style="margin-bottom:24px">
  <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">
    <button class="btn btn-ghost btn-sm" onclick="toggleAnalyticsSeries(0)" style="font-size:12px">💤 Sleep</button>
    <button class="btn btn-ghost btn-sm" onclick="toggleAnalyticsSeries(1)" style="font-size:12px">⚡ RPE×10</button>
    <button class="btn btn-ghost btn-sm" onclick="toggleAnalyticsSeries(2)" style="font-size:12px">🥗 Nutrition %</button>
    <button class="btn btn-ghost btn-sm" onclick="toggleAnalyticsSeries(3)" style="font-size:12px">⏱ Fasting %</button>
  </div>
  <div class="chart-wrap" style="height:220px"><canvas id="analytics-trend-chart"></canvas></div>
</div>

${state.bodyLog.filter(e => Number(e?.weight) > 0).length >= 2 ? `
<!-- BODY WEIGHT TREND -->
<div class="sec-head" style="margin-bottom:12px">Body weight trend<i class="sec-note"><a href="#body" class="bs-link">open Body &amp; Metrics →</a></i></div>
<div class="card mb24" style="margin-bottom:24px">
  <div class="chart-wrap" style="height:180px"><canvas id="analytics-weight-chart"></canvas></div>
</div>
` : ''}

<!-- STRENGTH ANALYTICS -->
${_strengthSectionHTML()}

<!-- CORRELATION INSIGHTS -->
<div class="sec-head" style="margin-bottom:12px">Insights</div>
<div style="display:flex;flex-direction:column;gap:12px;margin-bottom:24px">
  ${correlations.map(c => `
  <div class="card" style="display:flex;align-items:flex-start;gap:14px">
    <span style="font-size:24px;margin-top:2px">${c.icon}</span>
    <div>
      <div style="font-weight:600;font-size:14px;margin-bottom:4px">${c.title}</div>
      <div class="dim fs12" style="line-height:1.6">${c.desc}</div>
    </div>
  </div>`).join('')}
</div>
`;
}

export function scheduleAnalyticsCharts() {
  setTimeout(() => {
    const trendData = _buildTrendData();
    initAnalyticsTrendChart('analytics-trend-chart', trendData);
    if (document.getElementById('analytics-weight-chart')) drawWeightChart('analytics-weight-chart');
    // Strength charts
    if ((state.sessions || []).length) {
      const unit = weightUnitLabel();
      const vol = _weeklyVolume();
      initVolumeBarChart('strength-volume-chart', vol.labels, vol.data, unit);
      const topLift = _topLift();
      if (topLift) initE1rmChart('strength-e1rm-chart', _e1rmSeries(topLift), unit);
    }
  }, 0);
}

// ── GLOBAL HANDLERS ──

window.toggleAnalyticsSeries = (datasetIndex) => {
  toggleChartSeries('analytics-trend-chart', datasetIndex);
};

window.setMuscleMapMode = (mode) => {
  _mmMode = mode;
  const card = document.getElementById('muscle-map-card');
  if (card) card.innerHTML = _muscleMapHTML();
};
