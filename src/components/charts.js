// ═══════════════════════════════════════════
//   FITNESS FORGE — Chart.js Wrappers
//   All charts use design-system colors
// ═══════════════════════════════════════════
import { EXERCISES, isStretch } from '../data/exercises.js';
import { toDisplayWeight, weightUnitLabel } from '../store.js';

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
      interaction: { mode: 'nearest', intersect: false, axis: 'x' },
      plugins: {
        legend: { display: ds.length > 1 },
        tooltip: {
          filter: (item) => item.dataset._kind !== 'goal',
          callbacks: {
            title: (items) => items.length ? new Date(items[0].parsed.x).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '',
            label: (item) => `${item.dataset.label}: ${(+item.parsed.y).toFixed(item.dataset._dec)}${item.dataset._unit ? ' ' + item.dataset._unit : ''}`,
          },
        },
      },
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
    data: { labels, datasets: [{ data, backgroundColor: fire, borderRadius: 5, maxBarThickness: 42 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { tooltip: { callbacks: { label: c => `${c.parsed.y.toLocaleString()} ${unitLabel}` } } },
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
  const labels = points.map(p => { const d = new Date(p.date); return `${d.getMonth()+1}/${d.getDate()}`; });
  const chart = new Chart(canvas, {
    type: 'line',
    data: { labels, datasets: [{
      data: points.map(p => p.e1rm),
      borderColor: green, backgroundColor: withAlpha(COLORS.green, 0.1),
      pointBackgroundColor: green, pointRadius: 3, pointHoverRadius: 5, tension: 0.3, fill: true,
    }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { tooltip: { callbacks: { label: c => `est. 1RM ${c.parsed.y} ${unitLabel}` } } },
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
    return `${d.getMonth()+1}/${d.getDate()}`;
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
        data: weights,
        borderColor: COLORS.green,
        backgroundColor: withAlpha(COLORS.green, 0.1),
        pointBackgroundColor: COLORS.green,
        pointRadius: 4,
        pointHoverRadius: 6,
        tension: 0.2,
        fill: true,
        spanGaps: true,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: COLORS.border }, ticks: { callback: v => v + ' lbs' } },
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
    return `${dt.getMonth()+1}/${dt.getDate()}`;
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
          label: 'Target',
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
      plugins: { legend: { display: true, position: 'bottom', labels: { color: COLORS.text2, padding: 14, font: { size: 11 } } } },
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
    return `${d.getMonth()+1}/${d.getDate()}`;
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

  const labels = weeks.map((_, i) => i === 11 ? 'This wk' : `−${11 - i}w`);
  const counts = weeks.map(w => w.count);
  const colors = counts.map((_, i) => i === 11 ? COLORS.fire : COLORS.fire + '55');

  const chart = new Chart(canvas, {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Sessions', data: counts, backgroundColor: colors, borderRadius: 4 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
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
    return `${dt.getMonth()+1}/${dt.getDate()}`;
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
          borderRadius: 5,
        },
        {
          label: '8h target',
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
      plugins: { legend: { display: true, position: 'bottom', labels: { color: COLORS.text2, padding: 12, font: { size: 11 } } } },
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

  // Build 8 weekly buckets (Sunday-to-Saturday)
  const now = new Date();
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = new Date(now);
    start.setDate(now.getDate() - (now.getDay() + 6) % 7 - (7 - i) * 7);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    return { start, end, label: i === 7 ? 'This wk' : `−${7-i}w`, data: {} };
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
      plugins: { legend: { display: true, position: 'bottom', labels: { color: COLORS.text2, padding: 10, font: { size: 11 } } } },
      scales: {
        x: { stacked: true, grid: { color: COLORS.border } },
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
      plugins: { legend: { display: true, position: 'bottom', labels: { color: COLORS.text2, padding: 12, font: { size: 11 } } } },
      scales: {
        x: { stacked: true, grid: { color: COLORS.border } },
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
      plugins: { legend: { display: true, position: 'bottom', labels: { color: COLORS.text2, padding: 12, font: { size: 11 } } } },
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } },
        y: { grid: { color: COLORS.border }, beginAtZero: true, max: 110 },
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
export function initVolumeChart(canvasId, sessions) {
  ensureDefaults();
  if (!window.Chart) return;
  destroyIfExists(canvasId);

  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const recent = sessions.slice(0, 12).reverse();
  const labels  = recent.map(s => {
    const d = new Date(s.date);
    return `${d.getMonth()+1}/${d.getDate()}`;
  });
  const volumes = recent.map(s => Math.round(toDisplayWeight(s.totalVolume || 0) || 0));   // display unit, not raw lbs

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: `Volume (${weightUnitLabel()})`,
        data: volumes,
        backgroundColor: COLORS.steel + 'bb',
        borderRadius: 5,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: COLORS.border }, beginAtZero: true },
      },
    },
  });
  chartInstances.set(canvasId, chart);
}
