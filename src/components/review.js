// ═══════════════════════════════════════════
//   FITNESS FORGE — In review
//   A month or a year on one page, and as a picture. The numbers are
//   engine/review.js.
// ═══════════════════════════════════════════

import { wasAt, nowAt } from '../engine/zones.js';
import { state, everyMove, everySession, formatWeight, weightUnitLabel, toDisplayDist, distUnitLabel, localDateStr, easyNow, climbSay } from '../store.js';
import { review, periodOf, periodsWith, STORY_DAYS } from '../engine/review.js';
import { exRowHTML } from './session-view.js';
import { muscleFigure } from './analytics.js';
import { openPicture, drawFacts, factsHeight, setText } from './photo-share.js';
import { icon, pageHeader } from './ui.js';
import { EXERCISES } from '../data/exercises.js';
import { getChallenge } from '../data/challenges.js';
import { cue } from './feedback.js';
import { activityRowHTML } from './past.js';
import { weightSummary, seriesFor } from './body-stats.js';
import { spanWord } from './ui.js';
import { isWater, isPedal, gradeAt } from '../engine/past.js';
import { tookOnRows } from './feats.js';
import { countedIn, countRowsHTML } from './fun.js';
import './story.js';
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const data = () => ({ sessions: everySession(), workoutLog: state.workoutLog, cardioLog: state.cardioLog, activityLog: state.activityLog, hiit: state.hiitState?.logs, alsoDays: [state.challenge, ...(state.challengesPast || [])].flatMap((c) => (getChallenge(c?.id) && Array.isArray(c.log) ? c.log.map((l) => l?.d).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)) : [])) });
// One period, with the runs, walks and rides in it, for the story of it.
export const reviewOf = (id) => { const r = review(data(), id); if (r) { const at = (k) => Date.parse(`${k}T00:00`); r.moves = everyMove().filter((x) => (x.kind !== 'other' || isWater(x.key)) && x.t >= at(r.period.from) && x.t < at(r.end)).map(({ key, distM, sec, t }) => ({ kind: key, distM, sec, day: localDateStr(new Date(t)) }));
  const by = new Map(); for (const x of everyMove()) if (x.log !== 'w' && x.t >= at(r.period.from) && x.t < at(r.end)) { const o = by.get(x.key) || { key: x.key, what: x.what, n: 0, sec: 0, grade: null }; o.n++; o.sec += x.sec; if (x.grade && (!o.grade || (x.grade.s === o.grade.s && gradeAt(x.grade) > gradeAt(o.grade)))) o.grade = x.grade; by.set(x.key, o); }
  r.took = tookOnRows(r.period.from, r.end); r.counted = countedIn(r.period.from, r.end); r.did = [...by.values()].sort((a, b) => b.n - a.n || b.sec - a.sec); } return r; };
let _id = null;
const day = (k) => new Date(`${k}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const hours = (m) => (m >= 120 ? [(m / 60).toFixed(m < 600 ? 1 : 0).replace(/\.0$/, ''), 'hours'] : [String(m), 'min']);
const dist = (mi) => { const v = toDisplayDist(mi); return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString(); };
const setOf = (l) => setText({ id: l.id, ...EXERCISES[l.id] }, l.set);

// The days between, beside the ones before: what was not training. Weight is
// the smoothed trend, so one heavy morning is not the month.
function alsoHTML(r) {
  const at = (k) => Date.parse(`${k}T00:00`), f1 = (v) => (+v.toFixed(1)).toLocaleString('en-US'), [a, b, c, d] = [r.period.from, r.end, r.before.from, r.before.to].map(at), rows = [];
  const row = (page, name, sub, val, ch = '') => rows.push(`<button class="log-row" onclick="navigate('${page}')"><span class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${sub}</span></span><span class="ex-row-n lt-n">${val}<span>${ch}</span></span></button>`);
  const w = weightSummary().trend, inside = w.filter((p) => p.x >= a && p.x < b), first = w.filter((p) => p.x < a && p.x >= a - 14 * 864e5).at(-1) || inside[0], last = inside.at(-1);
  if (last && last !== first && last.x - first.x >= 7 * 864e5) { const x = last.y - first.y; row('body', 'Weight', `From ${f1(first.y)}`, `${f1(last.y)} ${weightUnitLabel()}`, Math.abs(x) < 0.05 ? 'level' : `${x > 0 ? '+' : '−'}${f1(Math.abs(x))}`); }
  const mean = (key, from, to, min) => { const l = (seriesFor(key)?.points || []).filter((p) => p.x >= from && p.x < to); return l.length >= min ? { n: l.length, v: l.reduce((x, p) => x + p.y, 0) / l.length } : null; };
  const z = mean('sleep', a, b, 5), z0 = mean('sleep', c, d, 5); if (z) { const x = z0 && Math.round((z.v - z0.v) * 60); row('sleep', 'Sleep', `${z.n} nights`, spanWord(Math.round(z.v * 60)), z0 ? (x ? `${x > 0 ? '+' : '−'}${Math.abs(x)} min` : 'level') : ''); }
  const k = mean('calories', a, b, 7), k0 = mean('calories', c, d, 7); if (k) { const x = k0 && Math.round((k.v - k0.v) / 10) * 10; row('nutrition', 'Food', `${k.n} days logged`, `${(Math.round(k.v / 10) * 10).toLocaleString('en-US')} kcal`, k0 ? (x ? `${x > 0 ? '+' : '−'}${Math.abs(x)} a day` : 'level') : 'a day'); }
  return rows.length ? `<section class="card list-card" id="rv-also"><div class="card-head rv-h"><h2>Besides training</h2></div>${rows.join('')}</section>` : '';
}
// Everything that was not a workout here, by what it was.
function didHTML(r) {
  const l = r.did; if (l.length < 2 && !(l.length && l[0].n > 1 && !r.moves.length)) return '';
  return `<section class="card list-card" id="rv-did"><div class="card-head rv-h"><h2>What you did</h2><span>${r.did.reduce((a, x) => a + x.n, 0)} times</span></div>${l.slice(0, 6).map((x) => `<button class="log-row" onclick="navigate('past')"><span class="ex-row-main"><span class="ex-row-name">${esc(x.what)}</span><span class="ex-row-sub">${x.n === 1 ? 'Once' : `${x.n} times`}${x.grade ? `, hardest ${x.grade.g}` : ''}</span></span><span class="ex-row-n">${spanWord(x.sec / 60)}</span></button>`).join('')}</section>`;
}
// Challenges taken on: finished ones first, then the best of each done right now.
function tookHTML(r) {
  const l = r.took; if (!l.length) return '';
  return `<section class="card list-card" id="rv-took"><div class="card-head rv-h"><h2>Challenges</h2><span>${l.some((x) => x.done) ? `${l.filter((x) => x.done).length} finished` : ''}</span></div>${l.slice(0, 8).map((x) => `<button class="ex-row" onclick="${x.go}">${x.pic}<span class="ex-row-main"><span class="ex-row-name">${x.name}</span><span class="ex-row-sub">${x.sub}</span></span><span class="ex-row-n lt-n">${x.val}${x.ch ? `<span class="up">${x.ch}</span>` : ''}</span></button>`).join('')}${l.length > 8 ? `<p class="dim fs14 rv-more">And ${l.length - 8} more.</p>` : ''}</section>`;
}
const countHTML = (r) => { const h = countRowsHTML(r.period.from, r.end, r.period.id); return h ? `<section class="card list-card" id="rv-count"><div class="card-head rv-h"><h2>Counted up</h2></div>${h}<button class="sec-link rv-more" onclick="navigate('fun')">All the fun numbers</button></section>` : ''; };
// The longest and the fastest of what was done most: runs, rides or walks.
function movesHTML(r) {
  const at = (k) => Date.parse(`${k}T00:00`), l = everyMove().filter((x) => x.t >= at(r.period.from) && x.t < at(r.end) && (x.kind !== 'other' || isWater(x.key)) && x.distM > 0 && x.sec > 0), by = {}; for (const x of l) (by[x.key] ||= []).push(x);
  const g = Object.values(by).sort((a, b) => b.length - a.length)[0]; if (!g || g.length < 2) return '';
  const long = g.reduce((a, x) => (x.distM > a.distM ? x : a)), fast = g.filter((x) => x.distM >= (x.key === 'swim' ? 380 : 1500) && !(isPedal(x.key) && x.inside)).reduce((a, x) => (!a || x.sec / x.distM < a.sec / a.distM ? x : a), null), one = !fast || fast === long, name = { run: 'run', ride: 'ride', walk: 'walk', hike: 'hike', ruck: 'ruck', push: 'push', hand: 'hand cycle ride', swim: 'swim', row: 'row' }[g[0].key];
  return `<section class="card list-card" id="rv-moves"><div class="card-head rv-h"><h2>${one && fast ? `Longest and fastest ${name}` : `Longest ${name}`}</h2><span>${g.length} ${name}${name === 'push' ? 'es' : 's'}</span></div>${activityRowHTML(long)}${one ? '' : `</section><section class="card list-card"><div class="card-head rv-h"><h2>Fastest ${name}</h2></div>${activityRowHTML(fast)}`}</section>`;
}

export function renderReview() {
  const has = periodsWith(data()), head = pageHeader('In review', { sub: 'What a month or a year of training adds up to' });
  if (!has.months.length) return `${head}<section class="card"><p>Your first month will be here once you have logged a workout.</p><button class="btn btn-fire" style="margin-top:14px" onclick="navigate('workout')">Go to today’s workout</button></section>`;
  if (!_id || !(_id.length === 4 ? has.years : has.months).includes(_id)) _id = _id?.length === 4 ? has.years[0] : has.months[0];
  const year = _id.length === 4, list = year ? has.years : has.months, at = list.indexOf(_id), r = reviewOf(_id);
  const nav = `<div class="rv-nav"><div class="snd-chips" role="group" aria-label="Length"><button class="seg-btn${year ? '' : ' active'}" aria-pressed="${!year}" onclick="reviewShow('${(year ? has.months.find((m) => m.startsWith(_id)) : _id) || has.months[0]}')">Month</button><button class="seg-btn${year ? ' active' : ''}" aria-pressed="${year}" onclick="reviewShow('${_id.slice(0, 4)}')">Year</button></div>
    <div class="rv-when"><button aria-label="Earlier" onclick="reviewShow('${list[at + 1] || _id}')" ${list[at + 1] ? '' : 'disabled'}>${icon('chevron-left')}</button><h2>${periodOf(_id).name}</h2><button aria-label="Later" onclick="reviewShow('${list[at - 1] || _id}')" ${at > 0 ? '' : 'disabled'}>${icon('chevron-right')}</button></div></div>`;
  if (!r) return `${head}${nav}<section class="card"><p class="dim">Nothing was logged then.</p></section>`;
  const { now, was } = r, prev = periodOf(r.period.prev).name.split(' ')[0], than = r.running ? `the same days of ${prev}` : prev, by = r.running ? `by now in ${prev}` : `in ${prev}`;
  const diff = (a, b, up = true) => { if (!was || !(b > 0)) return ''; const p = Math.round((a / b - 1) * 100); return p === 0 ? '<em>same</em>' : `<em class="${p > 0 && up ? 'up' : ''}">${p > 0 ? '+' : '−'}${Math.abs(p)}%</em>`; };
  const tile = (v, u, l, d) => `<div class="rv-tile"><div class="big-n">${v}${u ? `<small>${u}</small>` : ''}</div><div class="big-sub">${l} ${d}</div></div>`;
  const [h, hu] = hours(now.minutes);
  const top = r.muscles.slice(0, 3), shown = new Set(r.records.slice(0, 8).map((l) => l.id)), rest = r.lifts.filter((l) => !shown.has(l.id));   // a record is not listed twice
  const cal = year ? '' : (() => {
    const [y, m] = _id.split('-').map(Number), n = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, on = new Set(r.trainedOn), t = localDateStr(), wk = new Set((state.workoutLog || []).map((l) => localDateStr(wasAt(l.date)))), did = new Map(everyMove().map((x) => [localDateStr(new Date(x.t)), x]));
    return `<div class="rv-cal" role="group" aria-label="${now.days} active days">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span class="rv-dow">${x}</span>`).join('')}${'<i></i>'.repeat(lead)}${Array.from({ length: n }, (_, i) => { const k = `${_id}-${String(i + 1).padStart(2, '0')}`; return wk.has(k) ? `<button class="on" onclick="histDay('${k}')" aria-label="${day(k)}: open the workout">${i + 1}</button>` : on.has(k) && did.has(k) ? `<button class="on" onclick="pastOpen('${did.get(k).log}', ${did.get(k).id})" aria-label="${day(k)}: open the activity">${i + 1}</button>` : `<b class="${on.has(k) ? 'on' : k > t ? 'later' : ''}">${i + 1}</b>`; }).join('')}</div>`;
  })();
  const peak = r.bars ? Math.max(1, ...r.bars.map((b) => b.n)) : 1;
  const tell = now.days >= STORY_DAYS ? `<button class="btn btn-secondary btn-lg w100 rv-tell" onclick="storyOpen('${_id}')">▶ ${year ? `Your ${_id}` : r.period.name.split(' ')[0]}, one thing at a time</button>` : '';
  if (!now.days) return `${head}${nav}${tookHTML(r)}${countHTML(r)}`;   // a daily challenge and nothing else
  return `${head}${nav}${tell}
  <section class="card"><div class="card-head"><h2>${now.days} active day${now.days === 1 ? '' : 's'}</h2><span>${was ? `${was.days} ${by}` : r.running ? 'So far' : ''}</span></div>
    ${year ? `<div class="rv-bars" role="img" aria-label="Active days each month: ${r.bars.map((b, i) => `${new Date(2000, i).toLocaleDateString('en-US', { month: 'long' })} ${b.n}`).join(', ')}">${r.bars.map((b, i) => `<button onclick="reviewShow('${_id}-${String(i + 1).padStart(2, '0')}')" ${b.n ? '' : 'disabled'} aria-label="${new Date(2000, i).toLocaleDateString('en-US', { month: 'long' })}, ${b.n} days"><span>${b.n || ''}</span><i style="height:${Math.round((b.n / peak) * 100)}%"></i><em>${b.label}</em></button>`).join('')}</div>` : cal}</section>
  <section class="card rv-tiles">${now.workouts ? tile(now.workouts, '', now.workouts === 1 ? 'workout' : 'workouts', diff(now.workouts, was?.workouts)) : ''}${now.active ? tile(now.active, '', now.active === 1 ? 'activity' : 'activities', diff(now.active, was?.active)) : ''}${tile(h, hu, 'moving', diff(now.minutes, was?.minutes))}
    ${now.volume > 0 ? tile(formatWeight(now.volume, false), weightUnitLabel(), 'lifted', diff(now.volume, was?.volume)) : ''}${now.sets ? tile(now.sets.toLocaleString(), '', 'sets', diff(now.sets, was?.sets)) : ''}${now.miles >= 0.1 ? tile(dist(now.miles), distUnitLabel(), 'covered', diff(now.miles, was?.miles)) : ''}${now.climbM >= 100 ? tile(...climbSay(now.climbM).split(' '), 'climbed', diff(now.climbM, was?.climbM)) : ''}${r.records.length ? tile(r.records.length, '', r.records.length === 1 ? 'record' : 'records', '') : ''}</section>
  ${was ? `<p class="dim fs13 rv-than">Compared with ${than}.</p>` : ''}
  ${r.records.length ? `<section class="card list-card"><div class="card-head rv-h"><h2>Records</h2><span>${r.records.length}</span></div>${r.records.slice(0, 8).map((l) => exRowHTML(l, { extra: `${day(l.date)}, estimated max up ${l.gain < 1 ? 'under 1' : l.gain}%`, right: `<b class="rv-rec">${setOf(l)}</b>` })).join('')}</section>` : ''}
  ${top.length ? `<section class="card"><div class="card-head"><h2>Trained most</h2></div><div class="rv-mus">${top.map((m) => `<button class="mt" onclick="bodyMapTarget(['${m.id}'])" aria-label="${m.label}, ${m.sets} sets">${muscleFigure(m.id)}<span class="mt-name">${m.label}</span><span class="mt-note">${m.sets} sets</span></button>`).join('')}</div>
    ${r.muscles.length > 3 ? `<p class="dim fs14">Least: ${r.muscles.slice(-2).map((m) => `${m.label.toLowerCase()} (${m.sets})`).join(', ')}</p>` : ''}</section>` : ''}
  ${tookHTML(r)}${countHTML(r)}${didHTML(r)}${movesHTML(r)}${alsoHTML(r)}
  ${rest.length ? `<section class="card list-card"><div class="card-head rv-h"><h2>${r.records.length ? 'Other lifts' : `Best of ${year ? _id : r.period.name.split(' ')[0]}`}</h2></div>${rest.slice(0, year ? 10 : 6).map((l) => exRowHTML(l, { extra: `${l.times} time${l.times === 1 ? '' : 's'}`, right: setOf(l), below: day(l.date) })).join('')}</section>` : ''}
  ${r.partial ? '<p class="dim fs13 rv-than">Some of these workouts have only their totals, so sets, muscles and lifts are missing a few.</p>' : ''}
  <button class="btn btn-fire btn-lg w100" onclick="reviewPicture()">Share a picture</button>`;
}
window.reviewShow = (id) => { if (!periodOf(id)) return; _id = id; cue('select'); const el = document.getElementById('page-review'), y = window.scrollY; if (el) el.innerHTML = renderReview(); window.scrollTo(0, y); };
window.reviewPicture = (id = _id, style = '') => { const x = id && reviewSpec(id); if (!x) return; if (style && x.groups()[0].items.some(([k]) => k === style)) x.opts.style = style; openPicture(x); };
export function reviewSpec(id) {
  const r = review(data(), id); if (!r || !r.now.days) return null;
  const [h, hu] = hours(r.now.minutes), v = r.now.volume;
  const F = { title: r.period.name, when: '', sub: `${r.now.days} active days${r.records.length ? `, ${r.records.length} record${r.records.length === 1 ? '' : 's'}` : ''}`, muscles: r.muscles.map((m) => ({ ...m })), prs: r.records.slice(0, 3).map((l) => ({ name: l.name, best: setOf(l) })),
    lifts: r.lifts.slice(0, 10).map((l) => ({ name: l.name, n: l.times, unit: 'time', best: setOf(l), pr: l.record })),
    stats: (o) => [...(o.weights && v > 0 ? [['Lifted', v >= 1e5 ? `${Math.round(Number(formatWeight(v, false).replace(/\D/g, '')) / 1000).toLocaleString()}k` : formatWeight(v, false), weightUnitLabel()]] : []), r.now.workouts ? ['Workouts', String(r.now.workouts)] : ['Activities', String(r.now.active)], ['Moving', h, hu], ...(!(o.weights && v > 0) && r.now.sets ? [['Sets', r.now.sets.toLocaleString()]] : []), ...(!(v > 0) && r.now.miles >= 0.1 ? [['Covered', dist(r.now.miles), distUnitLabel()]] : [])] };
  const took = { ...F, lifts: tookOnRows(r.period.from, r.end).slice(0, 10).map((x) => ({ name: x.name, n: 1, note: x.sub, best: x.val })) }, its = (o) => (o.style === 'took' ? [{ ...o, style: 'lifts', weights: true }, took] : [o, F]);
  const styles = [['numbers', 'Numbers'], ...(F.muscles.length ? [['muscles', 'Muscles']] : []), ...(F.lifts.length ? [['lifts', 'Best lifts']] : []), ...(took.lifts.length ? [['took', 'Challenges']] : [])];
  return { name: r.period.kind === 'year' ? 'year' : 'month', title: `Share ${r.period.name}`, opts: { style: 'numbers', weights: true }, groups: () => [{ label: 'Show', k: 'style', items: styles }], checks: () => (v > 0 ? [['weights', 'Show the weights']] : []), sticker: (o) => factsHeight(...its(o)), draw: (p) => { const [o, f] = its(p.o), was = p.o; p.o = o; drawFacts(p, f); p.o = was; } };
}

// On Today in the first week of a new month (or year), about the one before.
export function reviewNudgeHTML(now = new Date(nowAt())) {
  const y = now.getMonth() === 0; if (now.getDate() > (y ? 21 : 7) || easyNow()) return '';   // a year is worth asking about a little longer
  const id = periodOf(localDateStr(now).slice(0, 7)).prev, show = y ? id.slice(0, 4) : id;
  let seen = ''; try { seen = localStorage.getItem('forge_review_seen') || ''; } catch { /* shown again */ }
  if (seen === show) return '';
  const n = review(data(), show)?.now.days || 0;   // someone who only runs has a year too
  if (n < 4) return '';
  return `<section class="card nudge" id="review-nudge"><div><h2>${periodOf(show).name.split(' ')[0]} in review</h2><p>${n} active days. See what they added up to.</p></div><div class="nudge-acts"><button class="btn btn-secondary" onclick="reviewOpen('${show}')">Take a look</button><button class="sec-link" onclick="reviewSeen('${show}')">Dismiss</button></div></section>`;
}
window.reviewSeen = (id) => { try { localStorage.setItem('forge_review_seen', id); } catch { /* fine */ } document.getElementById('review-nudge')?.remove(); };
window.reviewOpen = (id) => { window.reviewSeen(id); _id = id; window.navigate('review'); const el = document.getElementById('page-review'); if (el) el.innerHTML = renderReview(); if (id.length === 4) window.storyOpen(id); };
