// ═══════════════════════════════════════════
//   FITNESS FORGE — Analytics Dashboard
// ═══════════════════════════════════════════

import { weekNow } from './session-view.js';
import { strength, bandOf } from '../engine/muscle-progress.js';
import { programProfile } from './program-coach.js';
import { state, toDisplayWeight, weightUnitLabel, formatWeight, localDateStr } from '../store.js';
import { EXERCISES, isStretch, REGIONS, SUB_REGIONS, targetsOf, subOf } from '../data/exercises.js';
import { pushPullOf } from '../engine/overload.js';
import { BODY_FRONT, BODY_BACK,
         BODY_OUTLINE_FRONT, BODY_OUTLINE_BACK } from '../data/body-model.js';
import { exThumbHTML } from './modal.js';
import { initAnalyticsTrendChart, toggleChartSeries, initVolumeBarChart, initE1rmChart } from './charts.js';
import { drawWeightChart } from './body-stats.js';
import { trainingWeek } from '../engine/gamify.js';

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
    labels: Array.from({ length: weeks }, (_, i) => { const d = new Date(mon); d.setDate(d.getDate() - (weeks - 1 - i) * 7); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }),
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
const _BACK_SIDE = new Set(['back', 'triceps', 'hamstrings', 'glutes', 'calves', 'traps', 'lower_back']);
const _LOW = new Set(['quads', 'hamstrings', 'glutes', 'calves', 'adductors']);
// Several at once light together; `whole` draws head to foot.
export function muscleFigure(ids, fill = 'var(--fire)', whole = false) {
  const lit = new Set([].concat(ids)), id = [...lit][0];
  const back = lit.size > 1 ? !['biceps', 'chest', 'quads', 'core'].includes(id) : _BACK_SIDE.has(id), cx = back ? 1083 : 364, low = _LOW.has(id);
  const vb = whole ? _FIG[back ? 'Back' : 'Front'].vb : low ? `${cx - 190} ${id === 'calves' ? 860 : 590} 380 ${id === 'calves' ? 440 : 440}` : `${cx - 230} 205 460 520`;
  return `<svg class="mus-fig" viewBox="${vb}" aria-hidden="true"><path d="${back ? BODY_OUTLINE_BACK : BODY_OUTLINE_FRONT}" fill="var(--body-skin)"/>${whole ? _head(back ? 'Back' : 'Front') : ''}${(back ? BODY_BACK : BODY_FRONT).map((r) => ({ ...r, group: _SLUG_REGION[r.slug] || r.group })).map((r) => r.paths.map((d) => `<path d="${d}" fill="${!r.group ? 'var(--body-skin)' : lit.has(r.group) ? fill : 'var(--body-muscle)'}" stroke="var(--body-line)" stroke-width="3"/>`).join('')).join('')}</svg>`;
}

// The same figure on a canvas, for pictures. `lit` is { muscle: strength 0–1 };
// the rest of the body is `ink` at two quiet strengths.
export function paintFigure(ctx, side, x, y, h, { ink, color, lit, body = 1 }) {
  const [vx, vy, , vh] = _FIG[side].vb.split(' ').map(Number), back = side === 'Back';
  const fill = (d, c, a) => { ctx.globalAlpha = a; ctx.fillStyle = c; ctx.fill(new Path2D(d)); };
  ctx.save();
  ctx.translate(x, y); ctx.scale(h / vh, h / vh); ctx.translate(-vx, -vy);
  ctx.save(); ctx.translate(_FIG[side].cx, 168); fill(_HEAD, ink, 0.2 * body); ctx.restore();
  fill(back ? BODY_OUTLINE_BACK : BODY_OUTLINE_FRONT, ink, 0.2 * body);
  for (const r of back ? BODY_BACK : BODY_FRONT) {
    const g = _SLUG_REGION[r.slug] || r.group;
    if (g) for (const d of r.paths) fill(d, lit[g] ? color : ink, lit[g] || 0.14 * body);
  }
  ctx.restore();
}

// With `recovery`, groups are { id, label, pct: 0–100, status } and each muscle
// takes its state's colour (fresh, nearly, recovering). Otherwise pct is 0–1 of
// training load and only worked muscles are coloured. Chosen muscles are white
// on the recovery map, where orange already means something.
export function renderBodyFigures(groups, { interactive = false, selected = null, recovery = false } = {}) {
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
        ? (recovery ? 'var(--text)' : 'var(--fire)')
        : recovery ? `var(--rec-${grp?.status || 'fresh'})`
        : pct > 0 ? `color-mix(in srgb, var(--fire) ${Math.round(22 + pct * 70)}%, var(--body-muscle))` : 'var(--body-muscle)';
      const tap = interactive
        ? ` class="mm-tap${isSel ? ' is-sel' : ''}" data-group="${r.group}" role="button" tabindex="0" aria-pressed="${!!isSel}" onclick="bodyMapTap('${r.group}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();bodyMapTap('${r.group}')}"`
        : '';
      const title = `<title>${grp?.label || r.group} — ${recovery ? `${pct}% recovered` : `${Math.round(pct * 100)}%`}</title>`;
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

// Sets per muscle this week, each on its own range. Furthest behind first.
function _setsCard() {
  const w = weekNow(), full = w.filter((x) => x.done >= x.lo).length;
  return `
<section class="card sets-card" style="margin:12px 0"><div class="card-head"><h2>Sets this week</h2><span>${full} of ${w.length} muscles there</span></div>
  ${w.map((x) => `<button class="sets-row" onclick="bodyMapTarget(['${x.id}'])" aria-label="${x.label}: ${x.done} sets, aim for ${x.lo} to ${x.hi}. Train it"><span>${x.label}</span><i class="sets-bar"><u class="${x.done >= x.lo ? 'full' : ''}" style="width:${Math.min(100, (x.done / x.hi) * 100).toFixed(0)}%"></u><s style="left:${((x.lo / x.hi) * 100).toFixed(0)}%"></s></i><b>${x.done}<small> of ${x.lo}–${x.hi}</small></b></button>`).join('')}
  <p class="dim fs13" style="margin-top:10px">Hard sets since Monday; a muscle that helps counts half. The mark is where most of the benefit starts for your level and goal.</p>
</section>`;
}

// How strong each muscle is for this person's build, and which way it is going.
function _strengthCard() {
  const s = strength({ sessions: state.sessions, profile: programProfile(state.profile || {}, state.bodyLog || []) });
  if (!s) return state.profile?.weight || (state.bodyLog || []).length ? '' : `
<section class="card mb24" style="margin-bottom:24px"><div class="card-head"><h2>Strength score</h2></div><p class="dim">Add your bodyweight to see how strong each muscle is for your size.</p><button class="btn btn-secondary" style="margin-top:12px" onclick="navigate('body')">Add bodyweight</button></section>`;
  const ch = (n) => (n == null ? '<em></em>' : n === 0 ? '<em>same</em>' : `<em class="${n > 0 ? 'up' : ''}">${n > 0 ? '+' : '−'}${Math.abs(n)}</em>`);
  return `
<section class="card str-card" style="margin:12px 0 24px"><div class="card-head"><h2>Strength score</h2><span>${s.band}</span></div>
  <div class="big-n">${s.overall}</div>
  <div class="big-sub">${s.change == null ? 'Four weeks of training will show which way it is going' : s.change === 0 ? 'Same as four weeks ago' : `<span class="${s.change > 0 ? 'up' : ''}">${s.change > 0 ? '+' : '−'}${Math.abs(s.change)}</span> in four weeks`}</div>
  <div class="str-list">${s.muscles.map((m) => `<button class="sets-row" onclick="openExDetail('${m.from[0]}')" aria-label="${m.label}: ${m.score}, ${bandOf(m.score)}, from ${EXERCISES[m.from[0]]?.name}"><span>${m.label}</span><i class="sets-bar"><u style="width:${Math.min(100, m.score)}%"></u><s style="left:50%"></s></i><b>${m.score}${ch(m.change)}</b></button>`).join('')}</div>
  <p class="dim fs13" style="margin-top:10px">50, the mark, is an intermediate lifter of your weight, age and sex. It comes from your best sets of the last eight weeks and general strength standards, not from other users.</p>
</section>`;
}

function _startOfWeek() {
  const now = new Date();
  const d = new Date(now);
  d.setDate(now.getDate() - (now.getDay() + 6) % 7);   // Monday, like every other week in the app
  d.setHours(0, 0, 0, 0);
  return d;
}

// One week's numbers. `back` = 0 is the week in progress, 1 the last full one.
// The score is an average of what was actually logged: it used to give 50 to
// everything missing and mark the week against its full length from Monday, so
// a perfect Tuesday read "27, room to improve".
function _computeWeekReport(back = 0) {
  const from = _startOfWeek(); from.setDate(from.getDate() - back * 7);
  const to = new Date(from); to.setDate(from.getDate() + 7);
  const a = localDateStr(from), b = localDateStr(to);
  const inWeek = (e) => { const d = String(e?.date || ''); const k = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : localDateStr(new Date(d)); return k >= a && k < b; };
  const wk = trainingWeek(a);

  const sleep = state.sleepLog.filter((e) => inWeek(e) && Number(e.durationHours) > 0);
  const goodNights = sleep.filter((e) => e.durationHours >= 7).length;
  const scored = sleep.filter((e) => Number.isFinite(Number(e.score)));
  const sleepScore = scored.length ? Math.round(scored.reduce((t, e) => t + Number(e.score), 0) / scored.length) : null;

  const food = state.nutritionLog.filter((d) => inWeek(d) && d.calories > 0 && d.target?.calories > 0);
  const onTarget = food.filter((d) => { const r = d.calories / d.target.calories; return r >= 0.85 && r <= 1.15; }).length;

  const fasts = state.fastingLog.filter(inWeek);
  const fastsDone = fasts.filter((e) => e.completed).length;

  const parts = [
    [0.40, Math.min(wk.count / wk.goal, 1) * 100],
    [0.20, Math.min(wk.moveMin / 150, 1) * 100],
    sleepScore != null && [0.20, sleepScore],
    food.length && [0.12, onTarget / food.length * 100],
    fasts.length && [0.08, fastsDone / fasts.length * 100],
  ].filter(Boolean);
  const weight = parts.reduce((t, p) => t + p[0], 0);
  const any = wk.count || wk.moveMin || sleep.length || food.length || fasts.length;
  return { trained: wk.count, goal: wk.goal, moveMin: wk.moveMin, nights: sleep.length, goodNights,
           foodDays: food.length, onTarget, fasts: fasts.length, fastsDone,
           score: any ? Math.round(parts.reduce((t, p) => t + p[0] * p[1], 0) / weight) : null };
}

function _weekCard() {
  const r = _computeWeekReport(), last = _computeWeekReport(1);
  const left = 7 - (new Date().getDay() + 6) % 7;            // days left, today included
  const need = r.goal - r.trained;
  const say = need <= 0 ? 'Weekly goal met' : need <= left ? `${need} more to reach your goal, ${left} day${left === 1 ? '' : 's'} left`
    : `${left} day${left === 1 ? '' : 's'} left this week`;
  const row = (label, val, of, unit, pct) => `<div class="wkr"><span>${label}</span><b>${val}<small> ${of != null ? `of ${of}` : ''}${unit}</small></b><i class="wkr-bar"><u class="${pct >= 1 ? 'full' : ''}" style="width:${(Math.min(1, pct) * 100).toFixed(0)}%"></u></i></div>`;
  const rows = [
    row('Active minutes', r.moveMin, 150, '', r.moveMin / 150),
    r.nights ? row('Nights of 7 hours or more', r.goodNights, r.nights, ' logged', r.goodNights / r.nights) : '',
    r.foodDays ? row('Days on calorie target', r.onTarget, r.foodDays, ' logged', r.onTarget / r.foodDays) : '',
    r.fasts ? row('Fasts completed', r.fastsDone, r.fasts, '', r.fastsDone / r.fasts) : '',
  ].join('');
  const missing = [!r.nights && ['sleep', 'sleep'], !r.foodDays && ['nutrition', 'food']].filter(Boolean);
  return `
<section class="card wkr-card">
  <div class="card-head"><h2>This week</h2>${last.score != null ? `<span>Last week ${last.score} / 100</span>` : ''}</div>
  <div class="big-n">${r.trained}<small>of ${r.goal} training days</small></div>
  <div class="big-sub">${say}</div>
  <div class="wkr-list">${rows}</div>
  ${missing.length ? `<p class="wkr-more">Log ${missing.map(([p, l]) => `<button class="sec-link" onclick="navigate('${p}')">${l}</button>`).join(' or ')} to see it here.</p>` : ''}
</section>`;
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
    labels.push(dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));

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
  const correlations = _computeCorrelations();
  const startStr = _startOfWeek().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endStr   = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  return `
<div class="page-header">
  <div class="label" style="margin-bottom:6px">Command center</div>
  <h1 class="display page-title">Analytics</h1>
  <div class="page-sub">Week of ${startStr} – ${endStr}</div>
</div>

${_weekCard()}
${(state.sessions || []).length ? _setsCard() + _strengthCard() : ''}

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
