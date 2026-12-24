// ═══════════════════════════════════════════
//   FITNESS FORGE — Chart.js Wrappers
//   All charts use design-system colors
// ═══════════════════════════════════════════
import { EXERCISES, isStretch } from '../data/exercises.js';
import { toDisplayWeight, weightUnitLabel } from '../store.js';

// "Dec 22". A bare YYYY-MM-DD is a local calendar day; parsed as is, it is UTC
// midnight and reads as the day before anywhere west of London.
const dayLabel = (v) => (v instanceof Date ? v : new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? v + 'T12:00' : v))
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

// Read live, so every chart follows the theme (these were fixed hex values).
const tok = (name, fallback) => ({ enumerable: true, get: () => cssVar(name) || fallback });
const COLORS = Object.defineProperties({}, {
  fire: tok('--fire', '#ff6a1a'), green: tok('--forge-green', '#36d17c'), steel: tok('--steel', '#5fb0e8'), ember: tok('--ember', '#f5b041'),
  border: tok('--border', '#26262a'), bg: tok('--bg-2', '#17171a'), bg2: tok('--bg-3', '#212125'), text2: tok('--text-2', '#a6a6af'), text3: tok('--text-3', '#85858f'),
});

const chartInstances = new Map();

function destroyIfExists(canvasId) {
  if (chartInstances.has(canvasId)) {
    chartInstances.get(canvasId).destroy();
    chartInstances.delete(canvasId);
  }
}

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function applyGlobalDefaults() {
  if (!window.Chart) return;
  const borderColor = cssVar('--border') || COLORS.border;
  const textColor   = cssVar('--text-2') || COLORS.text2;
  const bgTooltip   = cssVar('--bg-4')   || '#242320';
  const borderTip   = cssVar('--border-hi') || '#403e38';
  const bodyColor   = cssVar('--text')   || '#f2ede4';

  Chart.defaults.color            = textColor;
  Chart.defaults.borderColor      = borderColor;
  Chart.defaults.font.family      = "Archivo, system-ui, sans-serif";
  Chart.defaults.font.size        = 11;
  Chart.defaults.scale.border.display = false;
  if (!Chart.registry.plugins.items.readout) Chart.register(readoutPlugin);
  // Bars grow in one after another, quickly; nothing moves for people who ask for that.
  Object.assign(Chart.defaults.animation, { duration: still() ? 0 : 480, easing: 'easeOutQuart',
    delay: (c) => (!still() && c.type === 'data' && !c.chart.$grown ? Math.min(c.dataIndex * 18, 260) : 0),
    onComplete: (c) => { c.chart.$grown = true; } });
  Chart.defaults.elements.bar.borderRadius = 6;
  Chart.defaults.elements.bar.borderSkipped = 'start';
  Chart.defaults.scales.category.ticks = { ...Chart.defaults.scales.category.ticks, maxRotation: 0, autoSkipPadding: 10 };
  Chart.defaults.scales.linear.ticks = { ...Chart.defaults.scales.linear.ticks, maxRotation: 0, autoSkipPadding: 14 };
  Object.assign(Chart.defaults.plugins.legend.labels, { usePointStyle: true, pointStyle: 'circle', boxWidth: 7, boxHeight: 7 });
  Chart.defaults.plugins.tooltip.cornerRadius = 10;
  Chart.defaults.plugins.tooltip.displayColors = false;
  Chart.defaults.plugins.legend.display            = false;
  Chart.defaults.plugins.tooltip.backgroundColor   = bgTooltip;
  Chart.defaults.plugins.tooltip.borderColor       = borderTip;
  Chart.defaults.plugins.tooltip.borderWidth       = 1;
  Chart.defaults.plugins.tooltip.titleColor        = textColor;
  Chart.defaults.plugins.tooltip.bodyColor         = bodyColor;
  Chart.defaults.plugins.tooltip.padding           = 10;
}

// ── READ-OUT ─────────────────────────────────────────────────────────────────
// The number belongs where it can be read. A tooltip sits under the thumb that
// asked for it, so every chart has a line above it instead: the latest value by
// default, and whatever is under the finger while it moves. With several series
// the same line is the legend.
//
// A chart opts in with options.plugins.readout:
//   { unit, dec, noun, change:'up'|'down', partial, title(i), rest, time }
//   noun: what one point is ("week"); partial: the last one is still running;
//   rest: which point to show by default; time: the x axis is time
const readFmt = (v, dec) => (v == null || !isFinite(v) ? '–' : (+v).toLocaleString('en-US', { maximumFractionDigits: dec ?? 0 }));
// On a time axis the position is a moment, not an index: each series answers
// with its own nearest reading.
const nearest = (pts, x) => pts.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
const seriesHTML = (color, label, text) => `<span class="read-s"><i style="background:${color}"></i>${label} <b>${text}</b></span>`;
function timeReadoutHTML(chart, at, live) {
  const sets = chart.data.datasets.filter((d, k) => chart.isDatasetVisible(k) && d.data.length);
  const day = new Date(at).toLocaleDateString('en-US', { weekday: live ? 'short' : undefined, month: 'short', day: 'numeric' });
  return `<span class="read-t">${day}</span>${sets.map((d) => seriesHTML(d.borderColor, d.label, `${readFmt(nearest(d.data, at).y, d._dec)}${d._unit ? ` ${d._unit}` : ''}`)).join('')}`;
}
function readoutHTML(chart, i, live) {
  const o = chart.options.plugins.readout;
  if (o.time) return timeReadoutHTML(chart, i, live);
  const sets = chart.data.datasets.map((d, k) => ({ d, k })).filter(({ d, k }) => chart.isDatasetVisible(k) && d._kind !== 'goal' && !d._ref);
  const title = o.title ? o.title(i, live) : chart.data.labels[i];
  if (sets.length === 1) {
    if (o.fmt) return live ? `<b class="read-n">${o.fmt(sets[0].d.data[i])}</b><span class="read-t">${title}</span>` : `<b class="read-n">${o.fmt(o.still)}</b><span class="read-t">${o.note}</span>`;
    const vals = sets[0].d.data, v = vals[i];
    let prev = i - 1; while (prev >= 0 && vals[prev] == null) prev--;
    // A week still running is not measured against a finished one.
    const pct = o.change && !(o.partial && i === vals.length - 1) && vals[prev] > 0 && v != null ? Math.round((v / vals[prev] - 1) * 100) : null;
    const good = pct === null || !pct ? '' : (pct > 0) === (o.change === 'up') ? ' is-good' : '';
    return `<b class="read-n">${readFmt(v, o.dec)}<span>${o.unit || ''}</span></b><span class="read-t">${title}${
      pct === null ? '' : pct === 0 ? ` · level with the ${o.noun || 'one'} before` : ` · <em class="read-d${good}">${pct > 0 ? '+' : '−'}${Math.abs(pct)}%</em> on the ${o.noun || 'one'} before`}</span>`;
  }
  return `<span class="read-t">${title}</span>${sets.map(({ d }) => {
    const c = Array.isArray(d.backgroundColor) ? d.backgroundColor[i] : d.type === 'line' || chart.config.type === 'line' ? d.borderColor : d.backgroundColor;
    return seriesHTML(c, d.label, `${readFmt(d.data[i], o.dec)}${d.data[i] == null ? '' : o.unit || ''}`);
  }).join('')}`;
}
const readoutPlugin = {
  id: 'readout',
  defaults: { unit: '', dec: 0 },
  descriptors: { _scriptable: false, _indexable: false },   // `title` is ours to call, not a per-point option
  _set(chart, i) {
    const o = chart.options.plugins.readout;
    const n = o.time ? chart.data.datasets.length : chart.data.labels?.length || 0;
    if (!chart.$read || !n) return;
    const last = () => Math.max(...chart.data.datasets.filter((d) => d._kind !== 'goal').map((d) => d.data[d.data.length - 1].x));
    const live = i != null, idx = live ? i : o.time ? last() : (o.rest ?? n - 1);
    if (chart.$readAt === `${idx}${live}`) return;
    chart.$readAt = `${idx}${live}`;
    chart.$read.innerHTML = readoutHTML(chart, idx, live);
    chart.$read.classList.toggle('is-live', live);
  },
  afterInit(chart, a, o) {
    if (!o.on) return;
    const wrap = chart.canvas.parentElement;
    let el = wrap.previousElementSibling;
    if (!el?.classList.contains('chart-read')) { el = document.createElement('div'); el.className = 'chart-read'; wrap.before(el); }
    chart.$read = el;
    // After a touch the browser sends a pretend mouse in and straight out again,
    // which would blank the reading at once. A touch holds it, and it goes back
    // a moment after the finger lifts.
    const canvas = chart.canvas;
    canvas.addEventListener('touchstart', () => { clearTimeout(chart.$lift); chart.$touch = true; }, { passive: true });
    ['touchend', 'touchcancel'].forEach((t) => canvas.addEventListener(t, () => {
      chart.$lift = setTimeout(() => {
        chart.$touch = false;
        if (!chart.canvas) return;
        chart.$at = null; chart.setActiveElements([]); readoutPlugin._set(chart, null); chart.draw();
      }, 1600);
    }, { passive: true }));
    readoutPlugin._set(chart, null);
  },
  afterUpdate(chart, a, o) { if (o.on) { chart.$readAt = ''; readoutPlugin._set(chart, chart.$at ?? null); } },
  afterEvent(chart, { event, inChartArea }, o) {
    if (!o.on || event.type === 'click' || (chart.$touch && event.type === 'mouseout')) return;
    if (o.time) {
      const pts = event.type === 'mouseout' || !inChartArea ? [] : chart.data.datasets.flatMap((d) => (d._kind === 'goal' ? [] : d.data));
      const x = pts.length ? nearest(pts, chart.scales.x.getValueForPixel(event.x)).x : null;
      if (x === chart.$at) return;
      chart.$at = x; readoutPlugin._set(chart, x); chart.draw();
      return;
    }
    const hit = event.type === 'mouseout' || !inChartArea ? [] : chart.getElementsAtEventForMode(event, 'index', { intersect: false, axis: chart.options.indexAxis === 'y' ? 'y' : 'x' }, false);
    const i = hit.length ? hit[0].index : null;
    if (i === chart.$at) return;
    chart.$at = i;
    readoutPlugin._set(chart, i);
    chart.draw();
  },
  // The rest of the chart steps back, so the column being read stands out.
  afterDatasetsDraw(chart, a, o) {
    if (!o.on || chart.$at == null) return;
    const el = o.time ? { x: chart.scales.x.getPixelForValue(chart.$at) } : chart.getDatasetMeta(0).data[chart.$at];
    if (!el) return;
    const { ctx, chartArea: r } = chart, flat = chart.options.indexAxis === 'y';
    ctx.save();
    if (chart.config.type === 'bar') {
      const n = chart.data.labels.length, half = (flat ? r.height : r.width) / n / 2, c = flat ? el.y : el.x;
      ctx.fillStyle = withAlpha(COLORS.bg, 0.62);
      if (flat) { ctx.fillRect(r.left, r.top, r.width, c - half - r.top); ctx.fillRect(r.left, c + half, r.width, r.bottom - c - half); }
      else { ctx.fillRect(r.left, r.top, c - half - r.left, r.height); ctx.fillRect(c + half, r.top, r.right - c - half, r.height); }
    } else {
      ctx.strokeStyle = COLORS.text3; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(el.x, r.top); ctx.lineTo(el.x, r.bottom); ctx.stroke(); ctx.setLineDash([]);
      chart.data.datasets.forEach((d, k) => {
        if (!chart.isDatasetVisible(k) || d._ref || d._kind === 'goal') return;
        const n = o.time ? d.data.indexOf(nearest(d.data, chart.$at)) : chart.$at;
        const p = chart.getDatasetMeta(k).data[n];
        if (!p || d.data[n] == null || Math.abs(p.x - el.x) > 3) return;
        ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 7); ctx.fillStyle = d.borderColor; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = COLORS.bg; ctx.stroke();
      });
    }
    ctx.restore();
  },
};
// Under a line: its own colour, fading out before the axis.
const areaFill = (color, a = 0.24) => (c) => {
  const r = c.chart.chartArea;
  if (!r) return 'transparent';
  const g = c.chart.ctx.createLinearGradient(0, r.top, 0, r.bottom);
  g.addColorStop(0, withAlpha(color, a)); g.addColorStop(1, withAlpha(color, 0));
  return g;
};
// Only the newest point is marked; the rest is the line.
const lastDot = (c) => (c.dataIndex === c.dataset.data.length - 1 ? 4.5 : 0);
const lineLook = (color, data) => ({ data, borderColor: color, backgroundColor: areaFill(color), pointBackgroundColor: color, pointBorderColor: COLORS.bg, pointBorderWidth: 2,
  pointRadius: lastDot, pointHoverRadius: 0, borderWidth: 2.5, cubicInterpolationMode: 'monotone', fill: true, spanGaps: true });
// Now in full colour, before in the same colour, quieter.
const nowBars = (color, n) => Array.from({ length: n }, (_, i) => (i === n - 1 ? color : withAlpha(color, 0.42)));
const read = (o) => ({ readout: { on: true, ...o }, tooltip: { enabled: false }, legend: { display: false } });

function ensureDefaults() {
  // Always re-apply so theme changes are reflected in new charts
  if (window.Chart) applyGlobalDefaults();
}

// A token can resolve to #rgb, #rrggbb or rgb(); appending hex alpha to the
// last two is not a colour at all and Chart.js silently draws nothing.
function withAlpha(c, a) {
  const s = String(c || '').trim();
  let m = s.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  if (m) return `rgba(${parseInt(m[1] + m[1], 16)},${parseInt(m[2] + m[2], 16)},${parseInt(m[3] + m[3], 16)},${a})`;
  m = s.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (m) return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
  m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (m) { const p = m[1].split(',').slice(0, 3).join(','); return `rgba(${p},${a})`; }
  return s;
}

// ── METRIC CHART (v3.37) ──
// One time-series chart for every tracked metric: bodyweight, body fat,
// measurements, sleep, nutrition, training volume and custom metrics.
//
// The x axis is TIME, not a list of labels. The old weight chart plotted
// check-ins as evenly spaced categories, so a two-week gap between weigh-ins
// drew exactly as wide as one day and the slope of the line meant nothing.
// Points carry `x` in epoch ms on a linear scale (no date adapter needed).
//
// datasets: [{ label, points:[{x,y}], color, axis:'y'|'y2', kind, unit, decimals }]
//   kind 'raw'   — dim dots (actual scale readings)
//   kind 'trend' — solid smoothed line
//   kind 'line'  — plain line with points
//   kind 'goal'  — dashed horizontal reference
export function initMetricChart(canvasId, { datasets = [], xMin, xMax } = {}) {
  ensureDefaults();
  if (!window.Chart) return null;
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;

  const border = cssVar('--border') || COLORS.border;
  const resolve = (c) => (c && c.startsWith('--') ? (cssVar(c) || COLORS.fire) : c || cssVar('--fire') || COLORS.fire);
  const span = (xMax ?? 0) - (xMin ?? 0);
  const fmtDate = (ms) => {
    const d = new Date(ms);
    // "Oct '25", not "Oct 25" — the bare form reads as the 25th of October.
    return span > 300 * 864e5
      ? `${d.toLocaleDateString('en-US', { month: 'short' })} '${String(d.getFullYear()).slice(-2)}`
      : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  const units = {};
  const ds = datasets.filter((d) => d.points?.length).map((d) => {
    const color = resolve(d.color);
    units[d.axis || 'y'] = d.unit || '';
    const base = { label: d.label, data: d.points, yAxisID: d.axis || 'y', borderColor: color,
                   backgroundColor: color, _unit: d.unit || '', _dec: d.decimals ?? 1, _kind: d.kind };
    if (d.kind === 'raw')   return { ...base, showLine: false, pointRadius: d.points.length > 150 ? 1.5 : 2.5, pointHoverRadius: 5,
                                     backgroundColor: withAlpha(color, 0.4), borderColor: withAlpha(color, 0.6), order: 3 };
    if (d.kind === 'trend') return { ...base, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2.5, tension: 0.25, cubicInterpolationMode: 'monotone', order: 1 };
    if (d.kind === 'goal')  return { ...base, pointRadius: 0, pointHoverRadius: 0, borderWidth: 1.5, borderDash: [6, 5], order: 4 };
    return { ...base, pointRadius: d.points.length > 60 ? 0 : 2.5, pointHoverRadius: 5, borderWidth: 2, tension: 0.25, cubicInterpolationMode: 'monotone', order: 2 };
  });
  const tick = (axis) => (v) => `${+(+v).toFixed(2)}${units[axis] ? ' ' + units[axis] : ''}`;
  const scales = {
    x: { type: 'linear', min: xMin, max: xMax, grid: { display: false },
         ticks: { maxTicksLimit: 7, maxRotation: 0, callback: (v) => fmtDate(v) } },
    y: { grid: { color: border }, ticks: { maxTicksLimit: 6, callback: tick('y') } },
  };
  if (ds.some((d) => d.yAxisID === 'y2')) {
    scales.y2 = { position: 'right', grid: { drawOnChartArea: false }, ticks: { maxTicksLimit: 6, callback: tick('y2') } };
  }
  const chart = new Chart(canvas, {
    type: 'line',
    data: { datasets: ds },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      parsing: false,
      normalized: true,
      animation: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? false : { duration: 250 },
      plugins: read({ time: true }),
      scales,
    },
  });
  chartInstances.set(canvasId, chart);
  return chart;
}

// ── WEEKLY TRAINING-VOLUME BAR CHART (v3.4) ──
// labels/data prepared by analytics.js in the user's display unit.
export function initVolumeBarChart(canvasId, labels, data, unitLabel = 'lbs') {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const fire = cssVar('--fire') || COLORS.fire;
  const chart = new Chart(canvas, {
    type: 'bar',
    data: { labels, datasets: [{ data, backgroundColor: nowBars(fire, data.length), maxBarThickness: 42 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: read({ unit: ` ${unitLabel}`, noun: 'week', change: 'up', partial: true, title: (i) => (i === labels.length - 1 ? 'This week so far' : `Week of ${labels[i]}`) }),
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: cssVar('--border') || COLORS.border }, ticks: { callback: v => v >= 1000 ? (v/1000) + 'k' : v } },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── ESTIMATED-1RM PROGRESSION LINE CHART (v3.4) ──
// points: [{date, e1rm}] in the user's display unit.
export function initE1rmChart(canvasId, points, unitLabel = 'lbs') {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const green = cssVar('--forge-green') || COLORS.green;
  const labels = points.map(p => dayLabel(p.date));
  const chart = new Chart(canvas, {
    type: 'line',
    data: { labels, datasets: [{
      ...lineLook(green, points.map(p => p.e1rm)),
    }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: read({ unit: ` ${unitLabel}`, noun: 'session', change: 'up' }),
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 0, maxTicksLimit: 10 } },
        y: { grid: { color: cssVar('--border') || COLORS.border }, ticks: { callback: v => v + ' ' + unitLabel } },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── MACRO DONUT CHART ──
export function initMacroDonut(canvasId, { protein, carbs, fat }) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);

  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const chart = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: ['Protein', 'Carbs', 'Fat'],
      datasets: [{
        // Nothing eaten yet: an empty track, so the ring is still there.
        data: protein + carbs + fat > 0 ? [protein * 4, carbs * 4, fat * 9] : [1],
        backgroundColor: protein + carbs + fat > 0 ? [COLORS.fire, COLORS.green, COLORS.steel] : [COLORS.bg2],
        borderColor: COLORS.bg,
        borderWidth: 3,
        hoverOffset: 4,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '80%',
      plugins: {
        legend: { display: protein + carbs + fat > 0, position: 'bottom', labels: { color: COLORS.text2, padding: 14, font: { size: 11 } } },
        tooltip: {
          enabled: protein + carbs + fat > 0,
          callbacks: {
            // Fat is 9 kcal/g; `raw / 4 || raw / 9` always took the /4 branch.
            label: ctx => ` ${ctx.label}: ${Math.round(ctx.raw / (ctx.dataIndex === 2 ? 9 : 4))}g (${Math.round(ctx.raw)} kcal)`,
          },
        },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── STRENGTH PROGRESSION LINE CHART ──
export function initStrengthChart(canvasId, sessions, exId) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);

  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  // Extract best weight per session for this exercise
  const relevant = sessions
    .filter(s => s.exercises?.some(e => e.exId === exId))
    .reverse()
    .slice(-20);

  if (relevant.length < 2) {
    canvas.parentElement.innerHTML = '<div class="dim fs12 tc" style="padding:20px">Log at least 2 sessions to see chart</div>';
    return;
  }

  const labels = relevant.map(s => {
    const d = new Date(s.date);
    return dayLabel(d);
  });
  const weights = relevant.map(s => {
    const ex = s.exercises.find(e => e.exId === exId);
    // Working sets only, in the user's display unit (this plotted raw lbs in
    // kg mode). An empty list is -Infinity from Math.max, which is truthy.
    const maxW = Math.max(0, ...(ex?.sets || []).filter(s => s.completed && !s.warmup).map(s => s.weight || 0));
    return maxW ? toDisplayWeight(maxW) : null;
  });

  const chart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Top Weight',
        ...lineLook(COLORS.green, weights),
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: read({ unit: ` ${weightUnitLabel()}`, noun: 'session', change: 'up' }),
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: COLORS.border }, ticks: { callback: v => `${v} ${weightUnitLabel()}` } },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── WEEKLY CALORIE BAR CHART ──
export function initCalorieChart(canvasId, nutritionLog) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);

  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const sorted = [...nutritionLog].reverse().slice(-14);
  const labels = sorted.map(d => {
    const dt = new Date(d.date + 'T12:00:00');
    return dayLabel(dt);
  });
  const calories = sorted.map(d => d.calories);
  const targets  = sorted.map(d => d.target?.calories || null);

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Calories',
          data: calories,
          backgroundColor: COLORS.fire,
          borderRadius: 5,
        },
        {
          _ref: true, label: 'Target',
          data: targets,
          type: 'line',
          borderColor: COLORS.steel,
          borderDash: [4, 4],
          pointRadius: 0,
          tension: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: read({ unit: ' kcal' }),
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: COLORS.border }, beginAtZero: true },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── CARDIO DISTANCE BAR CHART ──
// `toUnit` converts stored miles to the display unit; `unit` labels it.
export function initCardioChart(canvasId, cardioLog, { toUnit = (mi) => mi, unit = 'mi' } = {}) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);

  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  // Last 30 entries
  const sorted = [...cardioLog].reverse().slice(-30);
  const labels   = sorted.map(e => {
    const d = new Date(e.date);
    return dayLabel(d);
  });
  const distances = sorted.map(e => (e.distanceMiles ? toUnit(e.distanceMiles) : 0));
  const colors    = sorted.map(e => {
    const map = { run: COLORS.fire, bike: COLORS.green, swim: COLORS.steel, row: COLORS.ember };
    return map[e.type] || COLORS.fire;
  });

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: `Distance (${unit})`,
        data: distances,
        backgroundColor: colors,
        borderRadius: 5,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: read({ unit: ` ${unit}`, dec: 2 }),
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: COLORS.border }, beginAtZero: true, ticks: { callback: v => `${v} ${unit}` } },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── WEEKLY WORKOUT FREQUENCY BAR CHART ──
export function initWeeklyFrequencyChart(canvasId, sessions) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const now = new Date();
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const start = new Date(now);
    start.setDate(now.getDate() - (now.getDay() + 6) % 7 - (11 - i) * 7);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    return { start, end, count: 0 };
  });

  sessions.forEach(s => {
    const d = new Date(s.date);
    for (const w of weeks) {
      if (d >= w.start && d < w.end) { w.count++; break; }
    }
  });

  const labels = weeks.map((w) => dayLabel(w.start));
  const counts = weeks.map(w => w.count);
  const colors = nowBars(COLORS.fire, counts.length);

  const chart = new Chart(canvas, {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Sessions', data: counts, backgroundColor: colors, borderRadius: 4 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: read({ unit: ' sessions', title: (n) => (n === 11 ? 'This week so far' : `Week of ${labels[n]}`) }),
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: COLORS.border }, beginAtZero: true, ticks: { stepSize: 1 } },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── MUSCLE GROUP FREQUENCY HORIZONTAL BAR ──
export function initMuscleFrequencyChart(canvasId, sessions) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const counts = {};
  sessions.forEach(s => {
    s.exercises?.forEach(ex => {
      // A stretch is not a training hit for that muscle — counting it made a
      // cool-down look like extra hamstring work.
      const data = EXERCISES[ex.exId];
      if (!data || isStretch({ id: ex.exId, ...data })) return;
      data.groups?.forEach(g => { counts[g] = (counts[g] || 0) + 1; });
    });
  });

  if (!Object.keys(counts).length) {
    canvas.parentElement.innerHTML = '<div class="dim fs12 tc" style="padding:20px">Log sessions to see muscle data</div>';
    return;
  }

  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const labels = sorted.map(([g]) => g.charAt(0).toUpperCase() + g.slice(1));
  const data   = sorted.map(([, c]) => c);

  const chart = new Chart(canvas, {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Sets', data, backgroundColor: COLORS.fire, borderRadius: 4 }] },
    options: {
      indexAxis: 'y',
      responsive: true, maintainAspectRatio: false,
      plugins: read({ unit: ' exercises', rest: 0 }),
      scales: {
        x: { grid: { display: false }, beginAtZero: true, ticks: { stepSize: 1 } },
        y: { grid: { display: false }, ticks: { autoSkip: false } },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── SLEEP DURATION BAR CHART ──
export function initSleepBarChart(canvasId, sleepLog) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const sorted = [...sleepLog].reverse().slice(-30);
  const labels = sorted.map(e => {
    const dt = new Date(e.date + 'T12:00');
    return dayLabel(dt);
  });
  const durations = sorted.map(e => e.durationHours);
  const colors = sorted.map(e =>
    e.score >= 80 ? COLORS.green + 'cc' :
    e.score >= 60 ? COLORS.ember + 'cc' : COLORS.fire
  );

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Duration (h)',
          data: durations,
          backgroundColor: colors,
        },
        {
          _ref: true, label: '8h target',
          data: sorted.map(() => 8),
          type: 'line',
          borderColor: COLORS.steel,
          borderDash: [4, 4],
          pointRadius: 0,
          tension: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: read({ unit: ' h', dec: 1 }),
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: COLORS.border }, beginAtZero: true, ticks: { callback: v => v + 'h' } },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── ACTIVITY STACKED BAR CHART ──
export function initActivityStackedBar(canvasId, activityLog) {
  const palette = [COLORS.fire, COLORS.steel, COLORS.green, COLORS.ember, COLORS.text2, COLORS.text3];
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  // Build 8 weekly buckets (Monday to Sunday)
  const now = new Date();
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = new Date(now);
    start.setDate(now.getDate() - (now.getDay() + 6) % 7 - (7 - i) * 7);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    return { start, end, label: dayLabel(start), name: i === 7 ? 'This week so far' : `Week of ${dayLabel(start)}`, data: {} };
  });

  const types = [...new Set(activityLog.map(e => e.type))];

  activityLog.forEach(e => {
    const d = new Date(e.date + 'T12:00');
    for (const w of weeks) {
      if (d >= w.start && d < w.end) {
        w.data[e.type] = (w.data[e.type] || 0) + (e.durationMin || 0);
        break;
      }
    }
  });

  const datasets = types.map((type, i) => ({
    label: type,
    data: weeks.map(w => w.data[type] || 0),
    backgroundColor: palette[i % palette.length],
    borderRadius: 2,
  }));

  const chart = new Chart(canvas, {
    type: 'bar',
    data: { labels: weeks.map(w => w.label), datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: read({ unit: ' min', title: (i) => weeks[i].name }),
      scales: {
        x: { stacked: true, grid: { display: false } },
        y: { stacked: true, grid: { color: COLORS.border }, beginAtZero: true, ticks: { callback: v => v + 'm' } },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── MACRO STACKED BAR CHART ──
export function initMacroStackedChart(canvasId, nutritionLog) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const last7 = [...nutritionLog].reverse().slice(-7);
  const labels = last7.map(d => {
    const dt = new Date(d.date + 'T12:00');
    return ['Su','Mo','Tu','We','Th','Fr','Sa'][dt.getDay()];
  });

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Protein', data: last7.map(d => d.protein || 0), backgroundColor: COLORS.fire, borderRadius: 2 },
        { label: 'Carbs',   data: last7.map(d => d.carbs   || 0), backgroundColor: COLORS.green + 'cc', borderRadius: 2 },
        { label: 'Fat',     data: last7.map(d => d.fat     || 0), backgroundColor: COLORS.steel + 'cc', borderRadius: 2 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: read({ unit: ' g', title: (i) => dayLabel(last7[i].date) }),
      scales: {
        x: { stacked: true, grid: { display: false } },
        y: { stacked: true, grid: { color: COLORS.border }, beginAtZero: true, ticks: { callback: v => v + 'g' } },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── ANALYTICS 4-IN-1 TREND CHART ──
export function initAnalyticsTrendChart(canvasId, { labels, sleepScores, rpeValues, nutritionPcts, fastingPcts }) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const chart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Sleep Score',
          data: sleepScores,
          borderColor: COLORS.steel,
          backgroundColor: 'transparent',
          pointRadius: 2,
          tension: 0.3,
          spanGaps: true,
        },
        {
          label: 'RPE×10',
          data: rpeValues,
          borderColor: COLORS.fire,
          backgroundColor: 'transparent',
          pointRadius: 2,
          tension: 0.3,
          spanGaps: true,
        },
        {
          label: 'Nutrition %',
          data: nutritionPcts,
          borderColor: COLORS.green,
          backgroundColor: 'transparent',
          pointRadius: 2,
          tension: 0.3,
          spanGaps: true,
        },
        {
          label: 'Fasting %',
          data: fastingPcts,
          borderColor: COLORS.ember,
          backgroundColor: 'transparent',
          pointRadius: 2,
          tension: 0.3,
          spanGaps: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: read({}),
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } },
        y: { grid: { color: COLORS.border }, beginAtZero: true, suggestedMax: 100 },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}

// ── TOGGLE CHART SERIES ──
export function toggleChartSeries(canvasId, datasetIndex) {
  const chart = chartInstances.get(canvasId);
  if (!chart) return;
  const ds = chart.data.datasets[datasetIndex];
  if (!ds) return;
  ds.hidden = !ds.hidden;
  chart.update();
}

// ── VOLUME BREAKDOWN BAR CHART ──
// Something measured along a route: pace, speed or height by distance.
export function initRouteChart(canvasId, labels, data, { color = 'fire', reverse = false, fmt, tick, rest, note }) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId); if (!canvas) return;
  const lo = Math.min(...data), hi = Math.max(...data), pad = Math.max((hi - lo) * 0.15, hi * 0.01);
  chartInstances.set(canvasId, new Chart(canvas, {
    type: 'line',
    data: { labels, datasets: [{ data, borderColor: COLORS[color], backgroundColor: `${COLORS[color]}22`, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0.35, fill: 'start' }] },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: read({ fmt, still: rest, note }),
      scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 5, maxRotation: 0 } }, y: { reverse, min: lo - pad, max: hi + pad, grid: { color: COLORS.border }, ticks: { maxTicksLimit: 4, callback: tick } } } },
  }));
}

export function initVolumeChart(canvasId, sessions) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);

  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const recent = sessions.slice(0, 12).reverse();
  const labels  = recent.map(s => {
    const d = new Date(s.date);
    return dayLabel(d);
  });
  const volumes = recent.map(s => Math.round(toDisplayWeight(s.totalVolume || 0) || 0));   // display unit, not raw lbs

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: `Volume (${weightUnitLabel()})`,
        data: volumes,
        backgroundColor: nowBars(COLORS.steel, volumes.length),
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: read({ unit: ` ${weightUnitLabel()}` }),
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: COLORS.border }, beginAtZero: true },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}
