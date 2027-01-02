// ═══════════════════════════════════════════
//   FITNESS FORGE — Chart.js Wrappers
//   All charts use design-system colors
// ═══════════════════════════════════════════

// "Dec 22". A bare YYYY-MM-DD is a local calendar day; parsed as is, it is UTC
// midnight and reads as the day before anywhere west of London.
const dayLabel = (v) => (v instanceof Date ? v : new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? v + 'T12:00' : v))
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const _less = window.matchMedia?.('(prefers-reduced-motion: reduce)'), still = () => _less?.matches || false;

// Read live, so every chart follows the theme (these were fixed hex values).
const tok = (name, fallback) => ({ enumerable: true, get: () => cssVar(name) || fallback });
const COLORS = Object.defineProperties({}, {
  fire: tok('--fire', '#ff6a1a'), green: tok('--forge-green', '#36d17c'), steel: tok('--steel', '#5fb0e8'), ember: tok('--ember', '#f5b041'),
  border: tok('--border', '#26262a'), bg: tok('--bg-2', '#17171a'), bg2: tok('--bg-3', '#212125'), text2: tok('--text-2', '#a6a6af'), text3: tok('--text-3', '#85858f'),
});

import { icon } from './ui.js';
import { cue } from './feedback.js';

const chartInstances = new Map();

// Chart.js arrives after the page does; a chart asked for before that is drawn when it lands.
const _waiting = new Map();
function chartLater(fn, args) {
  if (!_waiting.size) document.querySelector('script[src*="chart.umd"]')?.addEventListener('load', () => { const l = [..._waiting.values()]; _waiting.clear(); l.forEach((f) => f()); }, { once: true });
  _waiting.set(args[0], () => fn(...args));
  return null;
}

// Every chart is made here, and keeps what it was made from, so the same one can
// be drawn again, larger, for a picture.
function make(canvasId, canvas, cfg) {
  const chart = new Chart(canvas, cfg);
  chart.$cfg = cfg; chartInstances.set(canvasId, chart);
  return chart;
}
export const chartOf = (canvasId) => { const c = chartInstances.get(canvasId); return c?.canvas?.isConnected ? c : null; };

function destroyIfExists(canvasId) {
  if (chartInstances.has(canvasId)) {
    chartInstances.get(canvasId).destroy();
    chartInstances.delete(canvasId);
  }
}

// A theme's colors are read once, until the theme, the contrast or the text size
// is another one. Asking the page each time makes it work out every style again,
// and one chart asks for twenty.
let _look = '', _vars = new Map(), _set = '';
const lookNow = () => { const r = document.documentElement; return `${r.dataset.theme || ''}|${r.className}|${r.style.fontSize}|${still()}`; };
function cssVar(name) {
  const now = lookNow(); if (now !== _look) { _look = now; _vars = new Map(); }
  if (!_vars.has(name)) { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); if (!v) return v; _vars.set(name, v); }
  return _vars.get(name);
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
  Chart.defaults.font.size        = Math.round(12 * Math.min(1.4, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1));
  Chart.defaults.scale.border.display = false;
  if (!Chart.registry.plugins.items.readout) Chart.register(readoutPlugin);
  // Bars grow in one after another, quickly; nothing moves for people who ask for that.
  Object.assign(Chart.defaults.animation, { duration: still() ? 0 : 560, easing: 'easeOutBack',
    delay: (c) => (!still() && c.type === 'data' && c.chart.config.type === 'bar' && !c.chart.$grown ? Math.min(c.dataIndex * 26, 380) : 0),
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

// Beside every chart, and on the cards that draw their own.
export const outBtn = (onclick, what) => `<button type="button" class="chart-out" aria-label="Share or save ${what}" onclick="${onclick}">${icon('upload')}</button>`;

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
    return `<b class="read-n">${readFmt(v, o.dec)}<span>${v === 1 && o.one ? o.one : o.unit || ''}</span></b><span class="read-t">${title}${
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
    if (live && chart.$touch) cue('notch');
    o.at?.(live ? idx : null);
  },
  afterInit(chart, a, o) {
    if (!o.on) return;
    const wrap = chart.canvas.parentElement;
    let top = wrap.previousElementSibling;
    if (!top?.classList.contains('chart-top')) { top = document.createElement('div'); top.className = 'chart-top'; top.innerHTML = `<div class="chart-read"></div>${outBtn(`chartOut('${chart.canvas.id}')`, 'this graph')}`; wrap.before(top); }
    chart.$read = top.firstElementChild;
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
    if (chart.config.type === 'radar') {
      const r = chart.scales.r, n = chart.data.labels.length, i = event.type === 'mouseout' ? null : ((Math.round((Math.atan2(event.x - r.xCenter, r.yCenter - event.y) / (2 * Math.PI)) * n) % n) + n) % n;
      if (i !== chart.$at) { chart.$at = i; readoutPlugin._set(chart, i); chart.draw(); }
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
    if (o.best >= 0) {
      const b = chart.getDatasetMeta(0).data[o.best], k = o.k || 1, { ctx } = chart;
      if (b) { ctx.save(); ctx.fillStyle = COLORS.ember; ctx.font = `${13 * k}px Archivo, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText('★', b.x, b.y - 5 * k); ctx.restore(); }
    }
    if (!o.on || chart.$at == null) return;
    if (chart.config.type === 'radar') {
      const { ctx } = chart, r = chart.scales.r, e = chart.getDatasetMeta(0).data[chart.$at], end = r.getPointPosition(chart.$at, r.drawingArea); if (!e) return;
      ctx.save(); ctx.strokeStyle = COLORS.text3; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(r.xCenter, r.yCenter); ctx.lineTo(end.x, end.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(e.x, e.y, 6, 0, 7); ctx.fillStyle = COLORS.fire; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = COLORS.bg; ctx.stroke(); ctx.restore();
      return;
    }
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
// Now in full colour, before in the same colour, quieter.
const nowBars = (color, n) => Array.from({ length: n }, (_, i) => (i === n - 1 ? color : withAlpha(color, 0.42)));
const read = (o) => ({ readout: { on: true, ...o }, tooltip: { enabled: false }, legend: { display: false } });

function ensureDefaults() {
  // Again only when the theme or the text size has changed
  const now = lookNow(); if (window.Chart && _set !== now) { applyGlobalDefaults(); _set = now; }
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
export function initMetricChart(canvasId, { datasets = [], xMin, xMax, own = false } = {}) {
  ensureDefaults();
  if (!window.Chart) return chartLater(initMetricChart, arguments);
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
  const chart = make(canvasId, canvas, {
    type: 'line',
    data: { datasets: ds },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      parsing: false,
      normalized: true,
      animation: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? false : { duration: 250 },
      plugins: read({ time: true, own }),
      scales,
    },
  });
  return chart;
}

// ── A BAR A WEEK ──
// Finished weeks quiet, this one in full colour, the best one starred, the
// person's own goal dashed where there is one. `at(i)` hears which bar is under
// the finger (null when it lifts), so a page can say more about it.
export function initWeeksChart(canvasId, { keys, data, unit = '', one, dec = 0, best = -1, goal = null, tick, at, change = 'up', name = '' }) {
  ensureDefaults();
  if (!window.Chart) return chartLater(initWeeksChart, arguments);
  const canvas = document.getElementById(canvasId); if (!canvas) return;
  const labels = keys.map(dayLabel), n = data.length, was = chartInstances.get(canvasId);
  const colors = nowBars(COLORS.fire, n); if (best >= 0 && best < n - 1) colors[best] = withAlpha(COLORS.fire, 0.72);
  const cfg = {
    type: 'bar',
    data: { labels, datasets: [{ label: name, data, backgroundColor: colors, maxBarThickness: 42, borderRadius: n > 30 ? 3 : 8 },
      ...(goal ? [{ _ref: true, label: 'Goal', type: 'line', data: Array(n).fill(goal), borderColor: COLORS.text3, borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, pointHoverRadius: 0, fill: false }] : [])] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: read({ unit: unit && ` ${unit}`, one: one && ` ${one}`, dec, noun: 'week', change, partial: true, best, at, keys, title: (i) => `${i === n - 1 ? 'This week so far' : `Week of ${labels[i]}`}${i === best ? ' · your best' : ''}` }),
      scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 6 } }, y: { grid: { color: COLORS.border }, beginAtZero: true, grace: best >= 0 ? '12%' : 0, ticks: { maxTicksLimit: 5, precision: 0, callback: tick || ((v) => (v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : v)) } } },
    },
  };
  // Another measure of the same weeks: the bars move to it, instead of starting again.
  if (was?.canvas === canvas && was.data.labels.length === n) { was.$cfg = cfg; was.$at = null; was.data = cfg.data; was.options = cfg.options; was.update(); return; }
  destroyIfExists(canvasId); make(canvasId, canvas, cfg);
}

// ── A SHAPE ──
// One spoke a muscle. `now` is filled, `was` is the dashed outline behind it and
// `mark` the ring to reach. `say(i)` is the line for the spoke being touched.
export function shapeConfig({ labels, now, was = null, mark, max, still: rest, note, fmt, say, name = 'Now', wasName = 'Before', keys }) {
  ensureDefaults();
  const line = (o) => ({ pointRadius: 0, pointHoverRadius: 0, fill: false, ...o });
  return {
    type: 'radar',
    data: { labels, datasets: [
      { label: name, data: now, borderColor: COLORS.fire, backgroundColor: withAlpha(COLORS.fire, 0.28), borderWidth: 2.5, pointBackgroundColor: COLORS.fire, pointRadius: 3, pointBorderWidth: 0, pointHoverRadius: 3, fill: true, borderJoinStyle: 'round' },
      ...(was ? [line({ _ref: true, label: wasName, data: was, borderColor: COLORS.steel, borderWidth: 1.5, borderDash: [4, 4] })] : []),
      line({ _ref: true, _mark: true, label: 'Mark', data: labels.map(() => mark), borderColor: COLORS.text3, borderWidth: 1.5 }),
    ] },
    options: { responsive: true, maintainAspectRatio: false, layout: { padding: 0 },
      plugins: read({ fmt, still: rest, note, title: say, keys }),
      scales: { r: { min: 0, max, ticks: { display: false, stepSize: max / 4 }, grid: { color: COLORS.border, circular: false }, angleLines: { color: COLORS.border }, pointLabels: { color: COLORS.text2, font: { size: 12 }, padding: 6 } } } },
  };
}
export function initShapeChart(canvasId, o) {
  if (!window.Chart) return chartLater(initShapeChart, arguments);
  const canvas = document.getElementById(canvasId); if (!canvas) return;
  const cfg = shapeConfig(o), was = chartInstances.get(canvasId);
  if (was?.canvas === canvas && was.data.labels.join() === cfg.data.labels.join() && was.data.datasets.length === cfg.data.datasets.length) {
    was.$cfg = cfg; was.$at = null; cfg.data.datasets.forEach((d, i) => Object.assign(was.data.datasets[i], d)); was.options = cfg.options; was.update(); return;
  }
  destroyIfExists(canvasId); make(canvasId, canvas, cfg);
}

// ── DAILY BARS ──
// Sleep and food, a bar a day against a dashed goal. `days` run oldest first,
// null where nothing was logged, so a gap stays a gap.
export function initDailyChart(canvasId, days, { fmt, tick, note, goal = null, color = 'fire' }) {
  ensureDefaults();
  if (!window.Chart) return chartLater(initDailyChart, arguments);
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId); if (!canvas) return;
  const data = days.map((d) => d.v), goals = days.map((d) => d.goal ?? goal), now = data.findLastIndex((v) => v != null);
  make(canvasId, canvas, {
    type: 'bar',
    data: { labels: days.map((d) => dayLabel(d.date)), datasets: [
      { data, backgroundColor: data.map((_, i) => (i === now ? COLORS[color] : withAlpha(COLORS[color], 0.42))), maxBarThickness: 34 },
      ...(goals.some(Boolean) ? [{ _ref: true, type: 'line', data: goals, borderColor: COLORS.text3, borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, pointHoverRadius: 0, fill: false, spanGaps: true }] : []),
    ] },
    options: { responsive: true, maintainAspectRatio: false,
      plugins: read({ fmt: (v) => (v == null ? 'Nothing logged' : fmt(v)), still: data[now], note, keys: days.map((d) => d.date) }),
      scales: { x: { grid: { display: false } }, y: { grid: { color: COLORS.border }, beginAtZero: true, ticks: { maxTicksLimit: 5, callback: tick } } } },
  });
}

// ── DISTANCE BY WEEK ──
// `weeks` from byWeek() in engine/past.js; `toUnit` turns metres into `unit`.
export function initDistanceChart(canvasId, weeks, { toUnit, unit, dec = 1 }) {
  ensureDefaults();
  if (!window.Chart) return chartLater(initDistanceChart, arguments);
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const labels = weeks.map((w) => dayLabel(new Date(w.t))), n = weeks.length;
  make(canvasId, canvas, {
    type: 'bar',
    data: { labels, datasets: [{ label: `Distance (${unit})`, data: weeks.map((w) => +toUnit(w.distM).toFixed(dec)), backgroundColor: nowBars(COLORS.fire, n) }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: read({ unit: ` ${unit}`, dec, change: 'up', noun: 'week', partial: true, keys: weeks.map((w) => new Date(w.t)), title: (i) => (i === n - 1 ? 'This week so far' : `Week of ${labels[i]}`) }),
      scales: { x: { grid: { display: false } }, y: { grid: { color: COLORS.border }, beginAtZero: true, ticks: { maxTicksLimit: 5, callback: (v) => `${v.toLocaleString('en-US')} ${unit}` } } },
    },
  });
}

// ── ANALYTICS 4-IN-1 TREND CHART ──
export function initAnalyticsTrendChart(canvasId, { labels, sleepScores, rpeValues, nutritionPcts, fastingPcts }) {
  ensureDefaults();
  if (!window.Chart) return chartLater(initAnalyticsTrendChart, arguments);
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  make(canvasId, canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Sleep',
          data: sleepScores,
          borderColor: COLORS.steel,
          backgroundColor: 'transparent',
          pointRadius: 2,
          tension: 0.3,
          spanGaps: true,
        },
        {
          label: 'Effort',
          data: rpeValues,
          borderColor: COLORS.fire,
          backgroundColor: 'transparent',
          pointRadius: 2,
          tension: 0.3,
          spanGaps: true,
        },
        {
          label: 'Food',
          data: nutritionPcts,
          borderColor: COLORS.green,
          backgroundColor: 'transparent',
          pointRadius: 2,
          tension: 0.3,
          spanGaps: true,
        },
        {
          label: 'Fasting',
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
  if (!window.Chart) return chartLater(initRouteChart, arguments);
  destroyIfExists(canvasId);
  const canvas = document.getElementById(canvasId); if (!canvas) return;
  const lo = Math.min(...data), hi = Math.max(...data), pad = Math.max((hi - lo) * 0.15, hi * 0.01);
  make(canvasId, canvas, {
    type: 'line',
    data: { labels, datasets: [{ data, borderColor: COLORS[color], backgroundColor: `${COLORS[color]}22`, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0.35, fill: 'start' }] },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: read({ fmt, still: rest, note, low: reverse }),
      scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 5, maxRotation: 0 } }, y: { reverse, min: lo - pad, max: hi + pad, grid: { color: COLORS.border }, ticks: { maxTicksLimit: 4, callback: tick } } } },
  });
}

// ── THE SAME CHART, FOR A PICTURE ───────────────────────────────────────────
// Drawn again at the size of the picture, with its type, lines and bars to
// match, in the colours the picture uses (over a photo the ink is light).
const rgb = (c) => withAlpha(c, 1).match(/\d+(?:\.\d+)?/g)?.slice(0, 3).join(',') || '';
export function drawChart(p, r, cfg, { numbers = true } = {}) {
  if (!window.Chart || !(r.w > 0 && r.h > 60)) return;
  const K = 2.7, from = rgb(COLORS.fire), to = rgb(p.fire), cv = document.createElement('canvas'), ink = rgb(p.ink) || '255,255,255', dim = rgb(p.ink2) || ink;
  const tint = (c) => (Array.isArray(c) ? c.map(tint) : typeof c !== 'string' ? c : rgb(c) === from ? withAlpha(c, 1).replace(from, to).replace(/,1\)$/, `,${/^rgba/.test(c) ? c.split(',')[3].replace(')', '') : 1})`) : c === COLORS.text3 ? `rgb(${dim})` : c);
  const by = (v) => (typeof v === 'function' ? (c) => v(c) * K : typeof v === 'number' ? v * K : v);
  const datasets = cfg.data.datasets.map((d) => ({ ...d, data: [...d.data], borderColor: tint(d.borderColor), backgroundColor: tint(d.backgroundColor), pointBackgroundColor: tint(d.pointBackgroundColor ?? d.backgroundColor), ...(d.pointBorderWidth ? { pointBorderColor: p.bg } : {}),
    borderWidth: by(d.borderWidth), pointRadius: by(d.pointRadius ?? (cfg.type === 'line' ? 0 : undefined)), pointBorderWidth: by(d.pointBorderWidth), borderRadius: by(d.borderRadius ?? 6), borderDash: d.borderDash?.map((x) => x * K), maxBarThickness: 110 }));
  const scales = Object.fromEntries(Object.entries(cfg.options.scales).map(([k, s]) => [k, k === 'r'
    ? { ...s, grid: { ...s.grid, color: `rgba(${ink},.2)`, lineWidth: 2 }, angleLines: { color: `rgba(${ink},.2)`, lineWidth: 2 }, pointLabels: { color: `rgb(${dim})`, font: { size: 34, weight: 600 }, padding: 16 } }
    : { ...s, border: { display: false }, grid: { ...s.grid, color: `rgba(${ink},.16)`, lineWidth: 2 }, ticks: { ...s.ticks, color: `rgb(${dim})`, font: { size: 28 }, padding: 12, maxTicksLimit: k === 'x' ? 4 : 5, maxRotation: 0, ...(k !== 'x' && !numbers ? { display: false } : {}) } }]));
  cv.width = Math.round(r.w); cv.height = Math.round(r.h);
  const c = new Chart(cv, { type: cfg.type, data: { labels: cfg.data.labels, datasets }, options: { ...cfg.options, scales, responsive: false, animation: false, devicePixelRatio: 1, events: [], font: { size: 28 },
    plugins: { legend: { display: false }, tooltip: { enabled: false }, readout: { on: false, best: cfg.options.plugins.readout.best, k: K } } } });
  p.ctx.drawImage(cv, r.x, r.y, r.w, r.h); c.destroy();
}
