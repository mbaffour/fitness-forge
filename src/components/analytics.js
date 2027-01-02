// ═══════════════════════════════════════════
//   FITNESS FORGE — Analytics Dashboard
// ═══════════════════════════════════════════

import { wasAt, nowAt } from '../engine/zones.js';
import { weekNow } from './session-view.js';
import { kitUse } from './stations.js';
import { icon } from './ui.js';
import { cue, reducedMotion } from './feedback.js';
import { strength, bandOf } from '../engine/muscle-progress.js';
import { programProfile } from './program-coach.js';
import { state, memo, toDisplayWeight, weightUnitLabel, localDateStr } from '../store.js';
import { EXERCISES, isStretch, REGIONS, SUB_REGIONS, targetsOf, subOf } from '../data/exercises.js';
import { pushPullOf } from '../engine/overload.js';
import { BODY_FRONT, BODY_BACK, BODY_OUTLINE_FRONT, BODY_OUTLINE_BACK } from '../data/body-model.js';
import { initAnalyticsTrendChart, toggleChartSeries, initWeeksChart, initShapeChart, outBtn } from './charts.js';
import { trainingWeek, weeklyGoal, _internals } from '../engine/gamify.js';
import { byWeek, weeksBack, bestOf, whenOf, likeOf, tilt, PARTS } from '../engine/graphs.js';
import { weekSets, setTargets, TRACKED } from '../engine/muscle-progress.js';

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

  const reach = new Set();   // muscles that have their button already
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
        ? ` class="mm-tap${isSel ? ' is-sel' : ''}" data-group="${r.group}" onclick="bodyMapTap('${r.group}')"`
        : '';
      // A muscle is up to sixteen shapes. One of them is the button; the rest are only for a finger.
      const key = interactive && !reach.has(r.group) ? ` role="button" tabindex="0" aria-pressed="${!!isSel}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();bodyMapTap('${r.group}')}"`
        : '';
      const title = `<title>${grp?.label || r.group} — ${recovery ? `${pct}% recovered` : `${Math.round(pct * 100)}%`}</title>`;
      // The figure is drawn from a ~724×1448 viewBox into a ~200px box, so a
      // plain stroke-width:1 scales down to a fraction of a pixel and the
      // muscle separations disappear. Keep the hairline at device scale.
      if (key) reach.add(r.group);
      return r.paths.map((d, i) =>
        `<path d="${d}" fill="${fill}" data-m="${r.group}" stroke="var(--body-line)" stroke-width="1" vector-effect="non-scaling-stroke"${tap}${i ? (interactive ? ' aria-hidden="true"' : '') : key || (interactive ? ' aria-hidden="true"' : '')}>${title}</path>`
      ).join('');
    }).join('');

    return `<svg viewBox="${viewBox}" class="mm-body" role="${interactive ? 'group' : 'img'}" aria-label="${label} muscle map">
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

// ── YOUR TRAINING, WEEK BY WEEK ─────────────────────────────────────────────
const DAY = 864e5, seg = (list, now, fn, label) => `<div class="snd-chips" role="group" aria-label="${label}">${list.map(([k, l]) => `<button class="seg-btn${k === now ? ' active' : ''}" aria-pressed="${k === now}" onclick="${fn}('${k}')">${l}</button>`).join('')}</div>`;
const MEASURE = { lifted: 'Weight lifted', sets: 'Sets', min: 'Minutes', days: 'Days' }, CHIP = { ...MEASURE, lifted: 'Weight' }, SPAN = [['8', '8 weeks', 0], ['26', '6 months', 56], ['52', 'A year', 182]];
let _what = 'lifted', _span = '8', _picked = false, _said = false, _open = false, _shape = 'strength';
const firstDay = () => Math.min(Date.now(), ...[...(state.sessions || []), ...(state.workoutLog || []), ...(state.cardioLog || []), ...(state.activityLog || [])].map((e) => Date.parse(e?.date)).filter(Number.isFinite));
export function trainingWeeks(n) {
  const days = {}; for (const [k, d] of _internals.collectDays()) days[k] = { min: Math.round(d.moveMin), trained: !!_internals.isTraining(d) };
  return byWeek({ sessions: state.sessions || [], days }, n);
}
const lifted = (w) => Math.round(toDisplayWeight(w.lifted) || 0);
// What is said under the bars: this week's, or the one under the finger.
function weekLine(w) {
  if (!w) return '';
  const like = _what === 'lifted' ? likeOf(w.lifted) : '', names = w.names.length ? `You did ${w.names.slice(0, 4).join(', ')}` : '';
  return [like && `${like[0].toUpperCase()}${like.slice(1)}`, names].filter(Boolean).join('. ') || (w.days ? `${w.days} training day${w.days === 1 ? '' : 's'}` : 'Nothing logged');
}
function _trainingCard() {
  if (!(state.sessions || []).length && !(state.workoutLog || []).length && !(state.cardioLog || []).length && !(state.activityLog || []).length) return `
<section class="card"><h2 class="ex-row-name">Nothing to draw yet</h2><p class="fs14" style="margin:6px 0 16px">Your first workout starts the graphs: what you lift, your shape and when you train.</p><button class="btn btn-fire" onclick="navigate('workout')">Go to today’s workout</button></section>`;
  const age = (Date.now() - firstDay()) / DAY, spans = SPAN.filter(([, , d]) => age > d || !d);
  // Away longer than the shortest one: open on one with something in it.
  if (!_picked) _span = (spans.find(([k]) => trainingWeeks(+k).some((w) => w.days || w.sets)) || spans.at(-1))[0];
  // Someone who does not lift starts with their minutes, not with 0 lbs.
  if (!_said) _what = trainingWeeks(+_span).some((w) => w.lifted > 0) ? 'lifted' : 'min';
  return `
<section class="card an-card"><div class="card-head"><h2>Your training</h2></div>
  ${seg(Object.entries(CHIP), _what, 'anWhat', 'What to count')}
  <div class="chart-wrap"><canvas id="an-weeks" role="img" aria-label="${MEASURE[_what]} by week"></canvas></div>
  <p class="an-say" id="an-say"></p>
  ${spans.length > 1 ? seg(spans, _span, 'anSpan', 'Over how long') : ''}
</section>`;
}
function _drawWeeks() {
  const l = trainingWeeks(+_span), data = l.map((w) => (_what === 'lifted' ? lifted(w) : w[_what])), done = [...data.slice(0, -1), 0], b = bestOf(data), say = document.getElementById('an-say');
  const unit = { lifted: [weightUnitLabel()], sets: ['sets', 'set'], min: ['min'], days: ['training days', 'training day'] }[_what];
  say.textContent = weekLine(l.at(-1)); document.getElementById('an-weeks').setAttribute('aria-label', `${MEASURE[_what]} by week. This week so far ${data.at(-1).toLocaleString()} ${unit[0]}${Math.max(...done) ? `, most in a week before ${Math.max(...done).toLocaleString()}` : ''}`);
  initWeeksChart('an-weeks', { keys: l.map((w) => w.key), data, unit: unit[0], one: unit[1], best: b, goal: _what === 'days' ? weeklyGoal() : null, name: MEASURE[_what], at: (i) => { say.textContent = weekLine(i == null ? l.at(-1) : l[i]); } });
}
const press = (group, fn) => document.querySelectorAll(`#page-analytics [aria-label="${group}"] .seg-btn`).forEach((x) => { const on = x.getAttribute('onclick') === fn; x.classList.toggle('active', on); x.setAttribute('aria-pressed', on); });
window.anWhat = (k) => { if (!Object.hasOwn(MEASURE, k)) return; _what = k; _said = true; cue('select'); press('What to count', `anWhat('${k}')`); _drawWeeks(); };
window.anSpan = (k) => { if (!SPAN.some(([x]) => x === k)) return; _span = k; _picked = true; cue('select'); press('Over how long', `anSpan('${k}')`); _drawWeeks(); };

// ── YOUR SHAPE ──────────────────────────────────────────────────────────────
// Strength or this week's sets, a spoke a muscle, over what it was. The order
// goes round the body, so neighbours belong together.
const ROUND = ['chest', 'shoulders', 'triceps', 'core', 'quads', 'calves', 'glutes', 'hamstrings', 'back', 'biceps'];
const inRound = (l) => [...l].sort((a, b) => ROUND.indexOf(a.id) - ROUND.indexOf(b.id));
const strengthNow = () => strength({ sessions: state.sessions, profile: programProfile(state.profile || {}, state.bodyLog || []) });
export const shapeMode = () => _shape;
export function shapeOf(mode) {
  if (mode === 'strength') {
    const s = strengthNow(); if (!s) return null;
    const l = inRound(s.muscles), was = l.map((m) => (m.change == null ? null : m.score - m.change)), old = was.filter((v) => v != null).length >= 3, top = Math.max(70, ...l.map((m) => m.score), ...was) * 1.05;
    return { rows: s.muscles, s, o: { labels: l.map((m) => m.label), now: l.map((m) => m.score), was: old ? was : null, mark: 50, max: Math.ceil(top / 10) * 10, still: s.overall, note: s.change == null ? s.band : s.change === 0 ? `${s.band} · same as four weeks ago` : `${s.band} · ${s.change > 0 ? '+' : '−'}${Math.abs(s.change)} in four weeks`,
      name: 'Now', wasName: 'Four weeks ago', keys: l.map((m) => m.label), fmt: (v) => String(v), say: (i) => { const m = l[i]; return `${m.label}, ${bandOf(m.score).toLowerCase()}${m.change ? ` · ${m.change > 0 ? '+' : '−'}${Math.abs(m.change)} in four weeks` : ''}`; } } };
  }
  const now = weekNow(), l = inRound(now), full = now.filter((x) => x.done >= x.lo).length, [w] = weeksBack(2), before = weekSets(within(w.from, w.to), w.from, w.to), pct = (n, x) => Math.min(125, Math.round((n / x.lo) * 100));
  return { rows: now, o: { labels: l.map((x) => x.label), now: l.map((x) => pct(x.done, x)), was: l.some((x) => before[x.id]) ? l.map((x) => pct(before[x.id] || 0, x)) : null, mark: 100, max: 125, still: full, note: `of ${now.length} muscles have had enough this week`, name: 'This week, % of enough', wasName: 'Last week', keys: l.map((x) => x.label),
    fmt: (v) => `${v}<span>%</span>`, say: (i) => `${l[i].label}, ${l[i].done} of ${l[i].lo} to ${l[i].hi} sets` } };
}
const within = (a, b) => (state.sessions || []).filter((s) => { const t = Date.parse(s?.date); return t >= a && t < b; });
function _shapeCard() {
  if (!(state.sessions || []).length) return '';
  let d = shapeOf(_shape); const s = strengthNow(); if (!d) d = shapeOf(_shape = 'sets');
  const str = _shape === 'strength', ch = (n) => (n == null ? '<em></em>' : n === 0 ? '<em>same</em>' : `<em class="${n > 0 ? 'up' : ''}">${n > 0 ? '+' : '−'}${Math.abs(n)}</em>`), draw = d.o.labels.length >= 3 && [...d.o.now, ...(d.o.was || [])].some((v) => v > 0);
  const rows = str ? d.rows.map((m) => `<button class="sets-row" onclick="openExDetail('${m.from[0]}')" aria-label="${m.label}: ${m.score}, ${bandOf(m.score)}, from ${EXERCISES[m.from[0]]?.name}"><span>${m.label}</span><i class="sets-bar"><u style="width:${Math.min(100, m.score)}%"></u><s style="left:50%"></s></i><b>${m.score}${ch(m.change)}</b></button>`).join('')
    : d.rows.map((x) => `<button class="sets-row" onclick="bodyMapTarget(['${x.id}'])" aria-label="${x.label}: ${x.done} sets, aim for ${x.lo} to ${x.hi}. Train it"><span>${x.label}</span><i class="sets-bar"><u class="${x.done >= x.lo ? 'full' : ''}" style="width:${Math.min(100, (x.done / x.hi) * 100).toFixed(0)}%"></u><s style="left:${((x.lo / x.hi) * 100).toFixed(0)}%"></s></i><b>${x.done}<small> of ${x.lo}–${x.hi}</small></b></button>`).join('');
  return `
<section class="card an-card" id="an-shape"><div class="card-head"><h2>Your shape</h2></div>
  ${s ? seg([['strength', 'Strength'], ['sets', 'Sets this week']], _shape, 'anShape', 'Shape of') : Number(programProfile(state.profile || {}, state.bodyLog || []).weight) > 0 ? '<p class="fs14 an-need">Nothing heavy lifted in the last eight weeks, so there is no strength score just now.</p>' : `<p class="fs14 an-need">Add your <button class="sec-link" onclick="navigate('body')">bodyweight</button> to see how strong each muscle is for your size.</p>`}
  ${draw ? `<div class="chart-wrap an-radar"><canvas id="an-radar" role="img" aria-label="${d.rows.map((m) => `${m.label} ${str ? m.score : `${m.done} sets`}`).join(', ')}"></canvas></div>
  <div class="an-key"><span><i class="k-now"></i>${str ? 'Now' : 'This week'}</span>${d.o.was ? `<span><i class="k-was"></i>${d.o.wasName}</span>` : ''}<span><i class="k-mark"></i>${str ? 'Intermediate' : 'Enough'}</span></div>` : ''}
  <details class="an-all"${_open || !draw ? ' open' : ''} ontoggle="anRows(this.open)"><summary>Every muscle${icon('chevron-right')}</summary>${rows}
  <p class="dim fs13" style="margin-top:10px">${str ? '50 is an intermediate lifter of your weight, age and sex. It comes from your best sets of the last eight weeks and general strength standards, not from other users.' : 'Hard sets since Monday; a muscle that helps counts half. The mark is where most of the benefit starts for your level and goal.'}</p></details>
</section>`;
}
const _drawShape = () => { const d = document.getElementById('an-radar') && shapeOf(_shape); if (d) initShapeChart('an-radar', d.o); };
window.anRows = (on) => { _open = on; };
window.anShape = (k) => { _shape = k === 'sets' ? 'sets' : 'strength'; cue('select'); const c = document.getElementById('an-shape'); if (!c) return; c.outerHTML = _shapeCard(); _drawShape(); document.querySelector('#an-shape .seg-btn.active')?.focus({ preventScroll: true }); };

// ── THE FILM ────────────────────────────────────────────────────────────────
// The body, a week at a time: each muscle as bright as its share of the sets
// that would be plenty for it. Play runs the weeks.
let _film = null;   // { weeks: [{ key, done:{muscle:sets}, lit:{muscle:0–1}, sets }], i, timer }
export function filmWeeks(max = 26) {
  const goal = setTargets(programProfile(state.profile || {}, state.bodyLog || []), weeklyGoal());
  const l = weeksBack(max).map((w) => { const s = within(w.from, w.to), done = s.length ? weekSets(s, w.from, w.to) : {}, lit = {}; for (const [id, n] of Object.entries(done)) if (n >= 0.5) lit[id] = Math.min(1, n / (goal[id]?.[1] || 10)); return { key: w.key, done, lit, sets: s.reduce((a, x) => a + (x.workoutType === 'mobility' ? 0 : (x.exercises || []).reduce((t, e) => t + (e?.sets || []).filter((q) => q?.completed && !q.warmup).length, 0)), 0) }; });
  const first = l.findIndex((w) => w.sets); return first < 0 ? [] : l.slice(first);
}
const labelOf = (id) => (REGIONS.find((g) => g.id === id)?.label || id).toLowerCase();
export const weekName = (key, last) => (last ? 'This week so far' : `Week of ${new Date(`${key}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`);
const filmFill = (v) => (v > 0 ? `color-mix(in srgb, var(--fire) ${Math.round(18 + v * 82)}%, var(--body-muscle))` : 'var(--body-muscle)');
function filmSay(w) {
  const top = TRACKED.filter((id) => w.done[id] >= 1).sort((a, b) => w.done[b] - w.done[a]).slice(0, 3);
  return top.length ? `Most: ${top.map((id) => `${labelOf(id)} ${Math.round(w.done[id])}`).join(', ')}` : 'Nothing lifted';
}
function _filmCard() {
  const weeks = filmWeeks(); if (!weeks.length) return '';
  clearInterval(_film?.timer); let i = weeks.length - 1; while (i > 0 && !weeks[i].sets) i--; _film = { weeks, i, timer: 0 };
  return `
<section class="card an-card" id="an-film"><div class="card-head"><h2>Muscles, week by week</h2>${outBtn("shareOpen('film')", 'these weeks')}</div>
  <div class="big-n" id="film-n"></div><div class="big-sub" id="film-when"></div>
  ${renderBodyFigures([])}
  <p class="an-say tc" id="film-say"></p>
  ${weeks.length > 1 ? `<div class="film-run"><button class="btn btn-secondary film-play" id="film-play" onclick="filmPlay()" aria-label="Play the weeks">${icon('ff-play')}</button><input type="range" id="film-at" min="0" max="${weeks.length - 1}" step="1" value="${i}" aria-label="Week" oninput="filmTo(this.value)"></div>` : ''}
</section>`;
}
function _filmPaint() {
  const box = document.getElementById('an-film'), w = _film?.weeks[_film.i]; if (!box || !w) return;
  const lit = { ...w.lit }; for (const [sub, up] of [['lower_back', 'back'], ['obliques', 'core'], ['adductors', 'quads']]) if (lit[sub] == null && !w.done[sub]) lit[sub] = 0; else lit[sub] = lit[sub] ?? lit[up] ?? 0;
  box.querySelectorAll('path[data-m]').forEach((p) => { p.style.fill = filmFill(lit[p.dataset.m] || 0); const t = p.firstElementChild; if (t) t.textContent = `${labelOf(p.dataset.m)}: ${Math.round((w.done[p.dataset.m] || 0) * 2) / 2} sets`; });
  document.getElementById('film-n').innerHTML = `${w.sets}<small>set${w.sets === 1 ? '' : 's'}</small>`;
  const when = weekName(w.key, _film.i === _film.weeks.length - 1); document.getElementById('film-when').textContent = when; document.getElementById('film-say').textContent = filmSay(w);
  const r = document.getElementById('film-at'); if (r) { r.value = _film.i; r.setAttribute('aria-valuetext', when); }
}
function _filmStop() { if (!_film?.timer) return; clearInterval(_film.timer); _film.timer = 0; const b = document.getElementById('film-play'); if (b) { b.innerHTML = icon('ff-play'); b.setAttribute('aria-label', 'Play the weeks'); } }
window.filmTo = (i) => { if (!_film) return; _filmStop(); _film.i = Math.max(0, Math.min(_film.weeks.length - 1, +i || 0)); cue('notch'); _filmPaint(); };
window.filmPlay = () => {
  if (!_film) return; if (_film.timer) return _filmStop();
  const end = _film.weeks.length - 1; if (_film.i >= end - 1) _film.i = 0;
  cue('select'); _filmPaint(); const b = document.getElementById('film-play'); b.innerHTML = icon('pause'); b.setAttribute('aria-label', 'Pause');
  _film.timer = setInterval(() => { if (!document.getElementById('an-film')?.offsetParent || _film.i >= end) return _filmStop(); _film.i++; cue('notch'); _filmPaint(); if (_film.i >= end) _filmStop(); }, reducedMotion() ? 1100 : 650);
};

// ── WHEN YOU TRAIN ──────────────────────────────────────────────────────────
// A workout logged afterwards is dated noon, which says nothing about the hour.
export const whenData = () => whenOf([...(state.sessions || []).filter((s) => !s?.past && s?.workoutType !== 'mobility').map((s) => s?.date), ...(state.cardioLog || []).map((e) => e?.date)]);
function _whenCard() {
  const w = whenData(); if (!w) return '';
  return `
<section class="card an-card"><div class="card-head"><h2>When you train</h2>${outBtn("shareOpen('when')", 'when you train')}</div>
  <p class="an-lead">${w.say}</p>
  <div class="wh" role="img" aria-label="${w.say}. ${PARTS.map(([l], i) => `${l} ${w.parts[i]}`).join(', ')}"><span></span>${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<b>${d}</b>`).join('')}
  ${w.grid.map((r, i) => `<span>${PARTS[i][0]}</span>${r.map((n) => `<i${n ? ` class="on" style="--k:${(0.28 + 0.72 * Math.sqrt(n / w.top)).toFixed(2)}" title="${n}"` : ''}></i>`).join('')}`).join('')}</div>
  <p class="dim fs13">${w.n} workouts and runs, by the hour you logged them.</p>
</section>`;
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
  if (total < _PP_MIN_SETS) return { tone: 'dim', text: `Not enough ${half} body sets to say yet: ${total} in ${_PP_DAYS} days.`, fix: null };
  const r = pull ? push / pull : Infinity;
  if (half === 'upper') {
    if (r > 1.5) return { tone: 'warn', text: 'You press a good deal more than you pull. Rows and pull-ups even it out.', fix: ['back'] };
    if (r < 0.67) return { tone: 'ok', text: 'You pull more than you press. That is fine.', fix: null };
    return { tone: 'ok', text: 'Balanced.', fix: null };
  }
  if (r > 1.5) return { tone: 'warn', text: 'The front of your legs gets far more than the back. Romanian deadlifts and leg curls even it out.', fix: ['hamstrings'] };
  if (r < 0.67) return { tone: 'warn', text: 'The back of your legs gets far more than the front. Squats, lunges or a leg press even it out.', fix: ['quads'] };
  return { tone: 'ok', text: 'Balanced.', fix: null };
}

// A see-saw: the side with more sets goes down.
function _ppRowHTML(half, { push, pull }) {
  const v = _ppVerdict(half, push, pull), most = Math.max(push, pull, 1), r = (n) => (7 + 13 * Math.sqrt(n / most)).toFixed(1), deg = tilt(pull, push);
  const side = (x, n, cls) => `<g transform="translate(${x} 60)"><g class="pp-up" style="--t:${deg.toFixed(1)}deg"><circle class="${cls}" cy="${-r(n) - 2}" r="${r(n)}"/></g></g>`;
  return `
  <div class="pp-row"><h3 class="pp-label">${half === 'upper' ? 'Upper body' : 'Lower body'}</h3>
    <div class="pp-saw"><span><b>${pull}</b>pull</span><svg viewBox="0 0 200 92" role="img" aria-label="${push} push sets, ${pull} pull sets"><path class="pp-foot" d="M100 62 L113 90 H87 Z"/><g class="pp-beam" style="--t:${deg.toFixed(1)}deg">${side(32, pull, 'pp-pull')}${side(168, push, 'pp-push')}<rect x="10" y="58" width="180" height="5" rx="2.5"/></g></svg><span><b>${push}</b>push</span></div>
    <div class="pp-verdict pp-${v.tone}">${v.text}
      ${v.fix ? `<button class="btn btn-secondary btn-sm pp-fix" onclick="bodyMapTarget(['${v.fix.join("','")}'])">Train ${v.fix.join(' + ')} →</button>` : ''}
    </div>
  </div>`;
}
// ── WHAT YOU TRAIN WITH ─────────────────────────────────────────────────────
// Sets on each piece of equipment; each one opens all it can do.
function _kitCard() {
  const l = kitUse(28); if (l.length < 2) return '';
  const all = l.reduce((a, x) => a + x.sets, 0), top = l.slice(0, 6), more = l.slice(6);
  return `
<section class="card an-card"><div class="card-head"><h2>What you train with</h2>${outBtn("shareOpen('kit')", 'what you train with')}</div>
  <div class="kit-rows">${top.map((x) => `<button class="wkr kit-row" onclick="stationGo('${x.id}')"><span>${x.label}</span><b>${Math.max(1, Math.round((x.sets / all) * 100))}<small>% · ${x.sets} set${x.sets === 1 ? '' : 's'}</small></b><i class="wkr-bar" aria-hidden="true"><u style="width:${((x.sets / l[0].sets) * 100).toFixed(0)}%"></u></i></button>`).join('')}</div>
  <p class="dim fs13">Sets in the last 28 days.${more.length ? ` Also ${more.map((x) => x.label.toLowerCase()).join(', ')}.` : ''} Tap one for all you can do with it.</p>
</section>`;
}

function _pushPullHTML() {
  const d = pushPullData(), classified = d.upper.push + d.upper.pull + d.lower.push + d.lower.pull;
  if (!classified) return '';
  return `
<section class="card an-card"><div class="card-head"><h2>Push and pull</h2>${outBtn("shareOpen('balance')", 'your balance')}</div>
  ${_ppRowHTML('upper', d.upper)}${_ppRowHTML('lower', d.lower)}
  <p class="dim fs13" style="margin-top:14px">Hard sets in the last ${_PP_DAYS} days.${d.unclassified ? ` ${d.unclassified} that are neither, like carries and holds, are left out.` : ''} Core and stretching are not counted.</p>
</section>`;
}

function _startOfWeek() {
  const now = new Date(nowAt());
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
  const inWeek = (e) => { const d = String(e?.date || ''); const k = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : localDateStr(d); return k >= a && k < b; };
  const wk = trainingWeek(a);

  const sleep = state.sleepLog.filter((e) => inWeek(e) && !e.nap && Number(e.durationHours) > 0);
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
  const left = 7 - (new Date(nowAt()).getDay() + 6) % 7;            // days left, today included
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
  <div class="card-head"><h2>This week</h2>${last.score != null ? `<span>Last week ${last.trained} of ${last.goal}</span>` : ''}${r.trained ? outBtn("shareOpen('week')", 'this week') : ''}</div>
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
    state.sleepLog.forEach(e => { if (!e.nap) sleepByDate[e.date] = e.score; });
    const dayOf = (s) => (s.date ? localDateStr(wasAt(s.date)) : '');
    const goodSleepSessions = state.sessions.filter(s => sleepByDate[dayOf(s)] >= 80);
    const poorSleepSessions = state.sessions.filter(s => sleepByDate[dayOf(s)] < 60 && sleepByDate[dayOf(s)] != null);
    if (goodSleepSessions.length && poorSleepSessions.length) {
      const goodRPE = goodSleepSessions.reduce((a,s) => a + (s.rpe || 7), 0) / goodSleepSessions.length;
      const poorRPE = poorSleepSessions.reduce((a,s) => a + (s.rpe || 7), 0) / poorSleepSessions.length;
      if (goodRPE > poorRPE + 0.3) {
        insights.push({ icon: '💤', title: 'Sleep and effort', desc: `On nights with 8h+ sleep your workout RPE averages ${goodRPE.toFixed(1)} vs ${poorRPE.toFixed(1)} on poor sleep nights.` });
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
        insights.push({ icon: '⏱', title: 'After a fast', desc: `You were within your calorie target on ${Math.round(avgAdherence)}% of the days after a completed one.` });
      }
    }
  }

  return insights;
}

const _buildTrendData = memo(() => {
  const first = (l, day) => { const m = new Map(); for (const x of l) { const k = day(x); if (k && !m.has(k)) m.set(k, x); } return m; };
  const nights = first(state.sleepLog, (e) => !e.nap && e.date), lifts = first(state.sessions, (s) => s.date && localDateStr(s.date)), food = first(state.nutritionLog, (d) => d.date), fasts = first(state.fastingLog, (f) => f.date);
  const labels = [];
  const sleepScores = [];
  const rpeValues = [];
  const nutritionPcts = [];
  const fastingPcts = [];

  for (let i = 29; i >= 0; i--) {
    const d = new Date(nowAt()); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i);
    const dateStr = localDateStr(d);
    const dt = new Date(d);
    labels.push(dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));

    const sleepEntry = nights.get(dateStr);
    sleepScores.push(sleepEntry ? sleepEntry.score : null);

    const session = lifts.get(dateStr);
    rpeValues.push(session?.rpe ? session.rpe * 10 : null);

    const nutDay = food.get(dateStr);
    if (nutDay && nutDay.target?.calories && nutDay.calories) {
      nutritionPcts.push(Math.min(Math.round(nutDay.calories / nutDay.target.calories * 100), 150));
    } else {
      nutritionPcts.push(null);
    }

    const fastEntry = fasts.get(dateStr);
    fastingPcts.push(fastEntry ? (fastEntry.completed ? 100 : Math.round(fastEntry.actualHours / fastEntry.plannedHours * 100)) : null);
  }

  return { labels, sleepScores, rpeValues, nutritionPcts, fastingPcts };
}, () => localDateStr());

// Four lines on one chart say something only once two of them have a few days.
const trendWorth = () => { const t = _buildTrendData(); return [t.sleepScores, t.rpeValues, t.nutritionPcts, t.fastingPcts].filter((l) => l.filter((v) => v != null).length >= 4).length >= 2; };
const LINES = ['Sleep score', 'Effort', 'Food, % of goal', 'Fasting, % of plan'];
export function renderAnalytics() {
  const correlations = _computeCorrelations(), some = (state.sessions || []).length + (state.workoutLog || []).length + (state.cardioLog || []).length + (state.activityLog || []).length;
  return `
<div class="page-header"><h1 class="display page-title">Analytics</h1><div class="page-sub">${some ? 'Touch a graph to read it' : 'Your training, drawn'}</div></div>
<div class="an-grid">
${some ? _weekCard() : ''}
${_trainingCard()}
${_shapeCard()}
${_filmCard()}
${_whenCard()}
${_pushPullHTML()}
${_kitCard()}
${trendWorth() ? `<section class="card an-card"><div class="card-head"><h2>Thirty days</h2></div>
  <div class="snd-chips" role="group" aria-label="Lines to show">${_buildLines().map(([i, l]) => `<button class="seg-btn active" aria-pressed="true" onclick="toggleAnalyticsSeries(${i}, this)">${l}</button>`).join('')}</div>
  <div class="chart-wrap"><canvas id="analytics-trend-chart" role="img" aria-label="Sleep, effort, food and fasting over thirty days"></canvas></div></section>` : ''}
${correlations.map((c) => `<section class="card an-card an-tip"><span>${c.icon}</span><div><h2 class="ex-row-name">${c.title}</h2><p class="fs14">${c.desc}</p></div></section>`).join('')}
</div>`;
}
const _buildLines = () => { const t = _buildTrendData(); return [t.sleepScores, t.rpeValues, t.nutritionPcts, t.fastingPcts].map((l, i) => [i, LINES[i], l.some((v) => v != null)]).filter((x) => x[2]); };

export function scheduleAnalyticsCharts() {
  setTimeout(() => {
    const has = (id) => document.getElementById(id);
    if (has('an-weeks')) _drawWeeks();
    _drawShape(); _filmPaint();
    if (has('analytics-trend-chart')) initAnalyticsTrendChart('analytics-trend-chart', _buildTrendData());
  }, 0);
}

// ── GLOBAL HANDLERS ──
window.toggleAnalyticsSeries = (i, b) => { toggleChartSeries('analytics-trend-chart', i); const on = !b.classList.contains('active'); b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); cue('select'); };
