// ═══════════════════════════════════════════
//   FITNESS FORGE — Sleep
//   Log → Sleep: last night, two weeks against a goal, and every night by
//   month. A night is written down, and put right, in one sheet.
// ═══════════════════════════════════════════

import { nowAt } from '../engine/zones.js';
import { state, save, addSleepEntry, updateSleepEntry, removeSleepEntry, localDateStr, cleanText } from '../store.js';
import { initDailyChart } from './charts.js';
import { pageHeader, sheet, toast, dayWord, clockWord, spanWord } from './ui.js';
import { cue } from './feedback.js';

const FEELINGS = ['Exhausted', 'Groggy', 'OK', 'Rested', 'Energized'];
const QUALITY = ['Very badly', 'Badly', 'OK', 'Well', 'Very well'];
const DAY = 864e5, esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const refresh = () => window.refreshCurrentPage?.();
const goalH = () => { const n = Number(state.settings.sleepGoal); return n >= 4 && n <= 12 ? n : 8; };
const mins = (e) => Math.round((Number(e.durationHours) || 0) * 60);
// A night belongs to the day it ended on.
// One that began in the morning or later is no night.
const byLight = (e) => { const h = parseInt(e?.bedtime, 10); return h >= 5 && h < 17; };
const nightWord = (d, e) => (d === localDateStr() ? (byLight(e) ? 'Today' : 'Last night') : dayWord(d) || 'No date');
const timesText = (e) => (e.bedtime && e.wakeTime ? `${clockWord(e.bedtime)} to ${clockWord(e.wakeTime)}` : '');
const feelText = (e) => FEELINGS[Math.round(e.feeling) - 1] || (e.from === 'apple' ? 'From Apple Health' : '');
const daysBack = (n) => { const d = new Date(nowAt()); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return localDateStr(d); };
let _open = {};       // months opened or closed by hand

// Usual times are the middle one of the last fourteen, so one late night does not
// move them. Bedtimes run past midnight, and someone on nights goes to bed in the morning.
function usual(key) {
  const l = state.sleepLog.filter((e) => e[key] && mins(e) >= 120).slice(0, 14).map((e) => { const [h, m] = e[key].split(':').map(Number); return h * 60 + m; }).sort((a, b) => a - b);
  if (!l.length) return null;
  // A clock is round: count on from the end of the longest stretch nobody goes to bed in.
  const gap = l.map((t, i) => (i ? t - l[i - 1] : t + 1440 - l.at(-1))), cut = gap.indexOf(Math.max(...gap)); l.push(...l.splice(0, cut).map((t) => t + 1440));
  const t = (Math.round(l[Math.floor((l.length - 1) / 2)] / 5) * 5) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
// Minutes slept by day; a nap joins the night of its day, and is no night by itself.
function byDay() { const m = new Map(), nights = new Set(state.sleepLog.filter((e) => !e.nap && mins(e)).map((e) => e.date)); for (const e of state.sleepLog) if (e.date && mins(e) && nights.has(e.date)) m.set(e.date, (m.get(e.date) || 0) + mins(e)); return m; }
const fortnight = (all) => Array.from({ length: 14 }, (_, i) => { const date = daysBack(13 - i), v = all.get(date); return { date, v: v ? v / 60 : null }; });

// ── THE PAGE ────────────────────────────────────────────────────────────────
export function renderSleep() {
  const log = state.sleepLog, e = log.find((x) => x.date && mins(x) && !x.nap) || log.find((x) => x.date && mins(x)) || log[0];
  if (!e) return `${pageHeader('Sleep')}<section class="card empty-next"><p>Write down when you went to bed and got up, and this shows how long you sleep, your usual bedtime and how a week compares with your goal.</p><button class="btn btn-fire" onclick="sleepEdit()">Log sleep</button></section>`;
  const all = byDay(), two = fortnight(all), n = two.filter((d) => d.v).length, done = e.date === localDateStr() && !e.nap, naps = log.filter((x) => x.nap && x !== e && x.date === e.date).reduce((a, x) => a + mins(x), 0);
  return `${pageHeader('Sleep')}
<div class="dy-cols"><div class="dy-col">
<section class="card dy-hero"><div class="dy-when"><h2>${e.nap ? 'A nap' : nightWord(e.date, e)}</h2>${Number.isFinite(e.score) ? `<span class="tag">Score ${Math.round(e.score)}</span>` : ''}</div>
  <div class="big-n">${spanWord(mins(e))}</div><p>${[timesText(e), feelText(e), naps ? `and a nap of ${spanWord(naps)}` : ''].filter(Boolean).join(' · ')}</p>
  ${done ? `<button class="btn btn-secondary btn-lg w100" onclick="sleepEdit(${e.id})">${byLight(e) ? 'Edit' : 'Edit last night'}</button><div class="sl-more"><button class="sec-link" onclick="sleepEdit()">Another night</button><button class="sec-link" onclick="sleepEdit(null, { nap: true })">Log a nap</button></div>` : '<button class="btn btn-fire btn-lg w100" onclick="sleepEdit()">Log sleep</button><div class="sl-more"><button class="sec-link" onclick="sleepEdit(null, { nap: true })">Log a nap</button></div>'}</section>
${n >= 3 ? factsHTML(all, two) : ''}</div>
${n >= 3 ? `<section class="card dy-chart"><div class="card-head"><h2>Fourteen nights</h2><button class="sec-link" onclick="sleepGoal()">Goal ${spanWord(goalH() * 60)}</button></div><div class="chart-wrap"><canvas id="sleep-chart" role="img" aria-label="Hours slept, last fourteen nights"></canvas></div></section>` : ''}</div>
${monthsHTML()}`;
}
function factsHTML(all, two) {
  const had = two.filter((d) => d.v), avg = had.reduce((a, d) => a + d.v, 0) / had.length * 60, bed = usual('bedtime');
  const week = had.filter((d) => d.date >= daysBack((new Date(nowAt()).getDay() + 6) % 7)), off = Math.round(week.reduce((a, d) => a + d.v * 60 - goalH() * 60, 0) / 5) * 5;
  const facts = [[spanWord(avg), state.sleepLog.some((e) => e.nap && e.date >= two[0].date) ? 'Average a day, with naps' : 'Average a night'], bed && [clockWord(bed), 'Usual bedtime'], week.length && [Math.abs(off) < 15 ? 'On goal' : `${spanWord(Math.abs(off))} ${off < 0 ? 'under' : 'over'}`, `Goal, ${week.length} ${week.length === 1 ? 'night' : 'nights'} this week`]].filter(Boolean);
  return `<section class="card dy-facts">${facts.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</section>`;
}
const rowHTML = (e) => `<button class="ex-row" onclick="sleepEdit(${e.id})"><span class="ex-row-main"><span class="ex-row-name">${e.nap ? `Nap, ${nightWord(e.date) === 'Last night' ? 'today' : nightWord(e.date).replace('Yesterday', 'yesterday')}` : nightWord(e.date, e)}</span><span class="ex-row-sub">${[timesText(e), feelText(e)].filter(Boolean).join(' · ') || 'Times not known'}</span>${e.notes ? `<span class="ex-row-sub log-note">${esc(e.notes)}</span>` : ''}</span><span class="ex-row-n"><b>${mins(e) ? spanWord(mins(e)) : '–'}</b></span></button>`;
function months() { const by = new Map(); for (const e of state.sleepLog) { const k = e.date ? e.date.slice(0, 7) : ''; if (!by.has(k)) by.set(k, []); by.get(k).push(e); } return by; }
function monthsHTML() {
  return [...months()].map(([k, l], i) => { const on = _open[k] ?? i < 1, had = l.filter((e) => !e.nap && mins(e)), n = l.filter((e) => !e.nap).length;
    return `<details class="card list-card hist-m dy-list" ${on ? 'open' : ''} ontoggle="sleepMonth(this, '${k}')"><summary><h2>${k ? new Date(`${k}-15T12:00`).toLocaleDateString([], { month: 'long', year: 'numeric' }) : 'No date'}</h2><span>${n} ${n === 1 ? 'night' : 'nights'}${had.length ? ` · ${spanWord(had.reduce((a, e) => a + mins(e), 0) / had.length)} average` : ''}</span></summary><div>${on ? l.map(rowHTML).join('') : ''}</div></details>`; }).join('');
}
window.sleepMonth = (el, k) => { _open[k] = el.open; const box = el.querySelector('div'); if (el.open && !box.childElementCount) box.innerHTML = (months().get(k) || []).map(rowHTML).join(''); };

export function scheduleSleepCharts() {
  setTimeout(() => {
    if (!document.getElementById('sleep-chart')) return;
    const days = fortnight(byDay()), at = days.findLast((d) => d.v);
    if (at) initDailyChart('sleep-chart', days, { goal: goalH(), fmt: (v) => spanWord(v * 60), tick: (v) => `${v}h`, note: nightWord(at.date) });
  }, 0);
}

// ── ONE NIGHT ───────────────────────────────────────────────────────────────
let N = null;   // the night in the sheet: { id, feeling, quality }
const chips = (l, now, k) => l.map((t, i) => `<button type="button" class="seg-btn${now === i + 1 ? ' active' : ''}" aria-pressed="${now === i + 1}" onclick="sleepPick('${k}', ${i + 1})">${t}</button>`).join('');
window.sleepEdit = (id = null, { day: on = '', nap = false } = {}) => {
  const e = state.sleepLog.find((x) => x.id === id) || null, had = new Set(state.sleepLog.filter((x) => !x.nap).map((x) => x.date)); if (e) nap = !!e.nap;
  // Opened again after last night is in: the latest night of the week still missing.
  const day = e ? e.date || localDateStr() : on || nap ? on || localDateStr() : [0, 1, 2, 3, 4, 5, 6].map(daysBack).find((d) => !had.has(d)) || localDateStr();
  N = { id: e?.id ?? null, nap, feeling: Math.round(e?.feeling) || null, quality: Math.round(e?.quality) || null };
  // A nap written down today has most often just ended.
  const five = Math.floor((new Date().getHours() * 60 + new Date().getMinutes()) / 5) * 5, hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, up = nap && day === localDateStr() && five >= 60 ? Math.min(five, 1435) : 870;
  const bed = e ? e.bedtime || '' : nap ? hm(up - 30) : usual('bedtime') || '23:00', wake = e ? e.wakeTime || '' : nap ? hm(up) : usual('wakeTime') || '07:00';
  sheet({ id: 'sleep-one', title: nap ? (e ? 'Edit this nap' : 'Log a nap') : e ? 'Edit this night' : 'Log sleep', onClose: () => { N = null; }, body: `<div oninput="sleepLength()">
    <div class="pa-form dy-pair"><label class="pa-f"><span>${nap ? 'Fell asleep' : 'Went to bed'}</span><input class="input" type="time" id="sl-bed" value="${bed.padStart(bed && 5, '0')}"></label><label class="pa-f"><span>${nap ? 'Woke up' : 'Got up'}</span><input class="input" type="time" id="sl-wake" value="${wake.padStart(wake && 5, '0')}"></label></div>
    <p class="dy-long" id="sl-long" aria-live="polite"></p><p class="pa-bad" id="sl-bad" role="alert"></p>
    ${nap ? `<div class="dy-more"><label class="pa-f"><span>Day</span><input class="input" type="date" id="sl-day" max="${localDateStr()}" value="${day}"></label></div></div>` : `<h3 class="brief-h">How did you feel?</h3><div class="snd-chips" id="sl-feeling" role="group" aria-label="How did you feel?">${chips(FEELINGS, N.feeling, 'feeling')}</div>
    <details class="dy-more" ${e ? 'open' : ''}><summary>More: another day, how well, notes</summary>
      <label class="pa-f"><span>Got up on</span><input class="input" type="date" id="sl-day" max="${localDateStr()}" value="${day}"></label>
      <h3 class="brief-h">How well did you sleep?</h3><div class="snd-chips" id="sl-quality" role="group" aria-label="How well did you sleep?">${chips(QUALITY, N.quality, 'quality')}</div>
      <label class="pa-f"><span>Notes</span><textarea class="input" id="sl-notes" rows="2" maxlength="500">${esc(e?.notes || '')}</textarea></label>
      <p class="dim fs13">The score, out of 100, is how long, how well, and how close to your other nights.</p></details>${e ? '' : '<button class="sec-link sl-nap" onclick="sleepEdit(null, { nap: true })">It was a nap</button>'}</div>`}
    ${e ? `<button class="set-link pa-del" onclick="sleepDelete()">Delete this ${nap ? 'nap' : 'night'}</button>` : ''}`,
    foot: '<button class="btn btn-fire btn-lg w100" onclick="sleepSave()">Save</button>' });
  window.sleepLength();
};
const val = (id) => document.getElementById(id)?.value ?? '';
window.sleepPick = (k, n) => { if (!N) return; N[k] = N[k] === n ? null : n; cue('select'); document.querySelectorAll(`#sl-${k} button`).forEach((b, i) => { b.classList.toggle('active', N[k] === i + 1); b.setAttribute('aria-pressed', N[k] === i + 1); }); };
window.sleepLength = () => {
  const el = document.getElementById('sl-long'); if (!el) return; document.getElementById('sl-bad').textContent = '';
  const [a, b] = [val('sl-bed'), val('sl-wake')].map((t) => { const m = /^(\d\d):(\d\d)/.exec(t); return m ? m[1] * 60 + +m[2] : null; }), day = val('sl-day'), was = state.sleepLog.find((e) => e.id === N?.id);
  const kept = was && was.bedtime === val('sl-bed') && was.wakeTime === val('sl-wake') || was && !val('sl-bed') && !val('sl-wake');
  const long = kept ? mins(was) : a == null || b == null || a === b ? 0 : (b - a + 1440) % 1440, other = !N?.nap && state.sleepLog.some((e) => e.date === day && !e.nap && e.id !== N?.id);
  el.innerHTML = `<b>${long ? spanWord(long) : '–'}</b> ${day === localDateStr() ? 'up today' : day ? `up ${dayWord(day).replace('Yesterday', 'yesterday')}` : ''}${other ? '. There is a night on this day already, and this adds to it' : ''}`;
};
window.sleepSave = () => {
  if (!N) return;
  const bed = val('sl-bed').slice(0, 5), wake = val('sl-wake').slice(0, 5), day = val('sl-day'), was = state.sleepLog.find((e) => e.id === N.id);
  const bad = (t, id) => { const f = document.getElementById(id); f?.closest('details')?.setAttribute('open', ''); document.getElementById('sl-bad').textContent = t; f?.focus(); cue('error'); };
  const blank = !bed && !wake && was && !was.bedtime && !was.wakeTime;            // it never had times: they stay unknown
  if (!blank && (!bed || !wake)) return bad('Enter both times.', bed ? 'sl-wake' : 'sl-bed');
  if (!blank && bed === wake) return bad('Those two times are the same.', 'sl-wake');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > localDateStr() || day < '1990-01-01') return bad('Pick a day up to today.', 'sl-day');
  const e = { date: day, quality: N.quality || undefined, feeling: N.feeling || undefined, notes: cleanText(val('sl-notes').trim(), 500) };
  if (N.nap) { e.nap = true; e.notes = was?.notes || ''; }
  if (!blank) Object.assign(e, { bedtime: bed, wakeTime: wake });
  const isNap = !!N.nap;
  const undo = was ? updateSleepEntry(was.id, e) : addSleepEntry(e);
  window.closeSheet('sleep-one'); cue('select'); refresh();
  toast(was ? (isNap ? 'Nap changed' : 'Night changed') : isNap ? 'Nap logged' : 'Sleep logged', { type: 'green', action: { label: 'Undo', fn: () => { if (was) undo?.(); else removeSleepEntry(undo.id); refresh(); } } });
};
window.sleepDelete = () => {
  const undo = N && removeSleepEntry(N.id); if (!undo) return;
  window.closeSheet('sleep-one'); cue('select'); refresh();
  toast('Deleted', { action: { label: 'Undo', fn: () => { undo(); refresh(); } } });
};

// ── THE GOAL ────────────────────────────────────────────────────────────────
window.sleepGoal = () => sheet({ id: 'sleep-goal', title: 'Sleep goal', width: 400, body: `<p class="dim fs14">The line on the chart, and what your week is compared with.</p><div class="dy-goal" role="group" aria-label="Hours a night">${goalStep()}</div>`,
  foot: '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'sleep-goal\')">Done</button>', onClose: refresh });
const goalStep = () => `<div class="pl-step"><button aria-label="Less" onclick="sleepGoalBy(-0.25)" ${goalH() <= 4 ? 'disabled' : ''}>−</button><b aria-live="polite">${spanWord(goalH() * 60)}</b><button aria-label="More" onclick="sleepGoalBy(0.25)" ${goalH() >= 12 ? 'disabled' : ''}>+</button></div>`;
window.sleepGoalBy = (by) => { state.settings.sleepGoal = Math.min(12, Math.max(4, goalH() + by)); save(); cue('select'); const el = document.querySelector('.dy-goal'); el.innerHTML = goalStep(); el.querySelectorAll('button')[by < 0 ? 0 : 1].focus(); };
