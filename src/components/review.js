// ═══════════════════════════════════════════
//   FITNESS FORGE — In review
//   A month or a year on one page, and as a picture. The numbers are
//   engine/review.js.
// ═══════════════════════════════════════════

import { state, formatWeight, weightUnitLabel, toDisplayDist, distUnitLabel, localDateStr, easyNow } from '../store.js';
import { review, periodOf, periodsWith } from '../engine/review.js';
import { exRowHTML } from './session-view.js';
import { muscleFigure } from './analytics.js';
import { openPicture, drawFacts, factsHeight, setText } from './photo-share.js';
import { icon, pageHeader } from './ui.js';
import { EXERCISES } from '../data/exercises.js';
import { cue } from './feedback.js';

const data = () => ({ sessions: state.sessions, workoutLog: state.workoutLog, cardioLog: state.cardioLog, activityLog: state.activityLog, hiit: state.hiitState?.logs });
let _id = null;
const day = (k) => new Date(`${k}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const hours = (m) => (m >= 120 ? [(m / 60).toFixed(m < 600 ? 1 : 0).replace(/\.0$/, ''), 'hours'] : [String(m), 'min']);
const dist = (mi) => { const v = toDisplayDist(mi); return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString(); };
const setOf = (l) => setText({ id: l.id, ...EXERCISES[l.id] }, l.set);

export function renderReview() {
  const has = periodsWith(data()), head = pageHeader('In review', { sub: 'What a month or a year of training adds up to' });
  if (!has.months.length) return `${head}<section class="card"><p>Your first month will be here once you have logged a workout.</p><button class="btn btn-fire" style="margin-top:14px" onclick="navigate('workout')">Go to today’s workout</button></section>`;
  if (!_id || !(_id.length === 4 ? has.years : has.months).includes(_id)) _id = _id?.length === 4 ? has.years[0] : has.months[0];
  const year = _id.length === 4, list = year ? has.years : has.months, at = list.indexOf(_id), r = review(data(), _id);
  const nav = `<div class="rv-nav"><div class="snd-chips" role="group" aria-label="Length"><button class="seg-btn${year ? '' : ' active'}" aria-pressed="${!year}" onclick="reviewShow('${(year ? has.months.find((m) => m.startsWith(_id)) : _id) || has.months[0]}')">Month</button><button class="seg-btn${year ? ' active' : ''}" aria-pressed="${year}" onclick="reviewShow('${_id.slice(0, 4)}')">Year</button></div>
    <div class="rv-when"><button aria-label="Earlier" onclick="reviewShow('${list[at + 1] || _id}')" ${list[at + 1] ? '' : 'disabled'}>${icon('chevron-left')}</button><h2>${periodOf(_id).name}</h2><button aria-label="Later" onclick="reviewShow('${list[at - 1] || _id}')" ${at > 0 ? '' : 'disabled'}>${icon('chevron-right')}</button></div></div>`;
  if (!r) return `${head}${nav}<section class="card"><p class="dim">Nothing was logged then.</p></section>`;
  const { now, was } = r, prev = periodOf(r.period.prev).name.split(' ')[0], than = r.running ? `the same days of ${prev}` : prev, by = r.running ? `by now in ${prev}` : `in ${prev}`;
  const diff = (a, b, up = true) => { if (!was || !(b > 0)) return ''; const p = Math.round((a / b - 1) * 100); return p === 0 ? '<em>same</em>' : `<em class="${p > 0 && up ? 'up' : ''}">${p > 0 ? '+' : '−'}${Math.abs(p)}%</em>`; };
  const tile = (v, u, l, d) => `<div class="rv-tile"><div class="big-n">${v}${u ? `<small>${u}</small>` : ''}</div><div class="big-sub">${l} ${d}</div></div>`;
  const [h, hu] = hours(now.minutes);
  const top = r.muscles.slice(0, 3);
  const cal = year ? '' : (() => {
    const [y, m] = _id.split('-').map(Number), n = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, on = new Set(r.trainedOn), t = localDateStr(), wk = new Set((state.workoutLog || []).map((l) => localDateStr(new Date(l.date))));
    return `<div class="rv-cal" role="group" aria-label="${now.days} active days">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span class="rv-dow">${x}</span>`).join('')}${'<i></i>'.repeat(lead)}${Array.from({ length: n }, (_, i) => { const k = `${_id}-${String(i + 1).padStart(2, '0')}`; return wk.has(k) ? `<button class="on" onclick="histDay('${k}')" aria-label="${day(k)}: open the workout">${i + 1}</button>` : `<b class="${on.has(k) ? 'on' : k > t ? 'later' : ''}">${i + 1}</b>`; }).join('')}</div>`;
  })();
  const peak = r.bars ? Math.max(1, ...r.bars.map((b) => b.n)) : 1;
  return `${head}${nav}
  <section class="card"><div class="card-head"><h2>${now.days} active day${now.days === 1 ? '' : 's'}</h2><span>${was ? `${was.days} ${by}` : r.running ? 'So far' : ''}</span></div>
    ${year ? `<div class="rv-bars" role="img" aria-label="Active days each month: ${r.bars.map((b, i) => `${new Date(2000, i).toLocaleDateString('en-US', { month: 'long' })} ${b.n}`).join(', ')}">${r.bars.map((b, i) => `<button onclick="reviewShow('${_id}-${String(i + 1).padStart(2, '0')}')" ${b.n ? '' : 'disabled'} aria-label="${new Date(2000, i).toLocaleDateString('en-US', { month: 'long' })}, ${b.n} days"><span>${b.n || ''}</span><i style="height:${Math.round((b.n / peak) * 100)}%"></i><em>${b.label}</em></button>`).join('')}</div>` : cal}</section>
  <section class="card rv-tiles">${tile(now.workouts, '', now.workouts === 1 ? 'workout' : 'workouts', diff(now.workouts, was?.workouts))}${tile(h, hu, 'moving', diff(now.minutes, was?.minutes))}
    ${now.volume > 0 ? tile(formatWeight(now.volume, false), weightUnitLabel(), 'lifted', diff(now.volume, was?.volume)) : ''}${now.sets ? tile(now.sets.toLocaleString(), '', 'sets', diff(now.sets, was?.sets)) : ''}${now.miles >= 0.1 ? tile(dist(now.miles), distUnitLabel(), 'covered', diff(now.miles, was?.miles)) : ''}${r.records.length ? tile(r.records.length, '', r.records.length === 1 ? 'record' : 'records', '') : ''}</section>
  ${was ? `<p class="dim fs13 rv-than">Compared with ${than}.</p>` : ''}
  ${r.records.length ? `<section class="card list-card"><div class="card-head rv-h"><h2>Records</h2><span>${r.records.length}</span></div>${r.records.slice(0, 8).map((l) => exRowHTML(l, { extra: `${day(l.date)}, estimated max up ${l.gain < 1 ? 'under 1' : l.gain}%`, right: `<b class="rv-rec">${setOf(l)}</b>` })).join('')}</section>` : ''}
  ${top.length ? `<section class="card"><div class="card-head"><h2>Trained most</h2></div><div class="rv-mus">${top.map((m) => `<button class="mt" onclick="bodyMapTarget(['${m.id}'])" aria-label="${m.label}, ${m.sets} sets">${muscleFigure(m.id)}<span class="mt-name">${m.label}</span><span class="mt-note">${m.sets} sets</span></button>`).join('')}</div>
    ${r.muscles.length > 3 ? `<p class="dim fs14">Least: ${r.muscles.slice(-2).map((m) => `${m.label.toLowerCase()} (${m.sets})`).join(', ')}</p>` : ''}</section>` : ''}
  ${r.lifts.length ? `<section class="card list-card"><div class="card-head rv-h"><h2>Best of ${year ? _id : r.period.name.split(' ')[0]}</h2></div>${r.lifts.slice(0, year ? 10 : 6).map((l) => exRowHTML(l, { extra: `${l.times} time${l.times === 1 ? '' : 's'}`, right: setOf(l), below: day(l.date) })).join('')}</section>` : ''}
  ${r.partial ? '<p class="dim fs13 rv-than">Sets, muscles and lifts come from your newest 400 workouts, so this one is missing some.</p>' : ''}
  <button class="btn btn-fire btn-lg w100" onclick="reviewPicture()">Share a picture</button>`;
}
window.reviewShow = (id) => { if (!periodOf(id)) return; _id = id; cue('select'); const el = document.getElementById('page-review'), y = window.scrollY; if (el) el.innerHTML = renderReview(); window.scrollTo(0, y); };
window.reviewPicture = () => { const x = _id && reviewSpec(_id); if (x) openPicture(x); };
export function reviewSpec(id) {
  const r = review(data(), id); if (!r || !r.now.days) return null;
  const [h, hu] = hours(r.now.minutes), v = r.now.volume;
  const F = { title: r.period.name, when: '', sub: `${r.now.days} active days${r.records.length ? `, ${r.records.length} record${r.records.length === 1 ? '' : 's'}` : ''}`, muscles: r.muscles.map((m) => ({ ...m })), prs: r.records.slice(0, 3).map((l) => ({ name: l.name, best: setOf(l) })),
    lifts: r.lifts.slice(0, 10).map((l) => ({ name: l.name, n: l.times, unit: 'time', best: setOf(l), pr: l.record })),
    stats: (o) => [...(o.weights && v > 0 ? [['Lifted', v >= 1e5 ? `${Math.round(Number(formatWeight(v, false).replace(/\D/g, '')) / 1000).toLocaleString()}k` : formatWeight(v, false), weightUnitLabel()]] : []), ['Workouts', String(r.now.workouts)], ['Moving', h, hu], ...(!(o.weights && v > 0) && r.now.sets ? [['Sets', r.now.sets.toLocaleString()]] : [])] };
  const styles = [['numbers', 'Numbers'], ...(F.muscles.length ? [['muscles', 'Muscles']] : []), ...(F.lifts.length ? [['lifts', 'Best lifts']] : [])];
  return { name: r.period.kind === 'year' ? 'year' : 'month', title: `Share ${r.period.name}`, opts: { style: 'numbers', weights: true }, groups: () => [{ label: 'Show', k: 'style', items: styles }], checks: () => (v > 0 ? [['weights', 'Show the weights']] : []), sticker: (o) => factsHeight(o, F), draw: (p) => drawFacts(p, F) };
}

// On Today in the first week of a new month (or year), about the one before.
export function reviewNudgeHTML(now = new Date()) {
  if (now.getDate() > 7 || easyNow()) return '';
  const id = periodOf(localDateStr(now).slice(0, 7)).prev, y = now.getMonth() === 0, show = y ? id.slice(0, 4) : id;
  let seen = ''; try { seen = localStorage.getItem('forge_review_seen') || ''; } catch { /* shown again */ }
  if (seen === show) return '';
  const n = (state.workoutLog || []).filter((l) => l?.date && localDateStr(new Date(l.date)).startsWith(show)).length;
  if (n < 4) return '';
  return `<section class="card nudge" id="review-nudge"><div><h2>${periodOf(show).name.split(' ')[0]} in review</h2><p>${n} workouts. See what they added up to.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="reviewOpen('${show}')">Take a look</button><button class="sec-link" onclick="reviewSeen('${show}')">Dismiss</button></div></section>`;
}
window.reviewSeen = (id) => { try { localStorage.setItem('forge_review_seen', id); } catch { /* fine */ } document.getElementById('review-nudge')?.remove(); };
window.reviewOpen = (id) => { window.reviewSeen(id); _id = id; window.navigate('review'); const el = document.getElementById('page-review'); if (el) el.innerHTML = renderReview(); };
