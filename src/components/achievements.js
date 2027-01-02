// ═══════════════════════════════════════════
//   FITNESS FORGE — Achievements & Streaks
// ═══════════════════════════════════════════

import { wasAt } from '../engine/zones.js';
import { carriesOwnWeight } from '../engine/overload.js';
import { state, save, formatWeight, weightUnitLabel } from '../store.js';
import { summary, enabled as gamifyEnabled, earned, leadStreak, firstDay, yearsOn, TIERS, XP, STREAK_MILESTONES, RANKS, flameTier, titleFor, TITLE_ID_RE } from '../engine/gamify.js';
import { likeOf } from '../engine/graphs.js';
import { toast, icon, sheet } from './ui.js';
import { cue } from './feedback.js';
import { medalSrc } from '../data/medals.js';
import { EXERCISES } from '../data/exercises.js';
import { exRowHTML } from './session-view.js';
import { serviceRecord, bestResults } from '../engine/project500.js';
import { eventDef } from '../data/aft-standards.js';

// Records as rows, the newest first; the rest one tap away.
let _recAll = false;
window.recordsAll = () => { _recAll = true; const el = document.getElementById('records'); if (el) el.outerHTML = recordsHTML(); };
function recordsHTML() {
  const l = Object.entries(state.prs || {}).filter(([id, pr]) => EXERCISES[id] && pr?.weight > 0).sort((a, b) => (Date.parse(b[1].date) || 0) - (Date.parse(a[1].date) || 0)); if (!l.length) return '';
  const n = _recAll ? l.length : Math.min(6, l.length);
  return `<section class="card list-card" id="records"><div class="card-head rv-h"><h2>Records</h2><button class="sec-link" onclick="shareOpen('board')" aria-label="Share your records">Share</button></div>
  ${l.slice(0, n).map(([id, pr]) => exRowHTML({ id }, { below: wasAt(pr.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), extra: '', right: `${carriesOwnWeight(id) ? '+' : ''}${formatWeight(pr.weight)} × ${pr.reps}` })).join('')}
  ${l.length > n ? `<button class="btn btn-secondary w100 lt-more" onclick="recordsAll()">All ${l.length} records</button>` : ''}</section>`;
}

// ── RANK & AWARDS ────────────────────────────────────────────────────────────
// Where someone stands, what they have kept up, what is close, and everything
// they have earned with the day it was. Numbers come from engine/gamify.js.
export function renderAchievements() {
  const on = gamifyEnabled(), G = summary();
  return `
<div class="page-header"><h1 class="page-title">Rank &amp; Awards</h1></div>
<div class="rk">${on ? `${_rankCard(G)}${_streaksCard(G)}${_goalsCard(G)}${_medalsCard(G)}${_latelyCard(G)}` : `
<section class="card"><h2 class="rk-h">Rank and awards are off</h2><p class="dim fs14">No levels, streaks, medals or cards. Everything you have logged is still there, and so is your rank if you turn it on again.</p><button class="btn btn-secondary mt-4" onclick="setGamify(true)">Turn on</button></section>`}
${recordsHTML()}</div>`;
}

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n0 = (v) => Math.round(v).toLocaleString();
const day = (k, year = true) => new Date(`${k}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
const many = (n, one, more = `${one}s`) => `${n0(n)} ${n === 1 ? one : more}`;
const row = (pic, name, sub, call, end = '') => `<button class="ex-row" onclick="${call}">${pic}<span class="ex-row-main"><span class="ex-row-name">${name}</span>${sub ? `<span class="ex-row-sub">${sub}</span>` : ''}</span>${end}${icon('chevron-right')}</button>`;
const line = (pic, name, sub, end = '') => `<div class="ex-row">${pic}<span class="ex-row-main"><span class="ex-row-name">${name}</span>${sub ? `<span class="ex-row-sub">${sub}</span>` : ''}</span>${end}</div>`;
const pic = (inner) => `<span class="ex-thumb rk-pic" aria-hidden="true">${inner}</span>`;

function _bar(pct, cls = '') {
  return `<div class="gm-bar ${cls}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct * 100)}"><i style="width:${Math.max(0, Math.min(100, pct * 100)).toFixed(1)}%"></i></div>`;
}

// The flame: orange, gold from 7 days, blue from 30, white from 100.
export function flameHTML(days, { size = '', low = false } = {}) {
  const t = flameTier(days);
return `<span class="gm-flame ${size ? `gm-flame-${size}` : ''} flame-${t.id} ${low ? 'is-low' : ''}" aria-hidden="true">${icon('flame')}</span>`;
}

// The equipped title, if it is valid and still earned. Ids are validated on
// the way out as well as in: a restored backup can carry anything.
export function equippedTitle(G = summary()) {
  const id = state.gamify?.title;
  if (!gamifyEnabled() || !TITLE_ID_RE.test(String(id || ''))) return null;
  const t = G.titles.find((x) => x.id === id);
  return t && t.unlocked ? t : null;
}

function _titleReq(G, t) {
  if (!t.id.startsWith('badge:')) return t.req;
  const [, bid, tier] = t.id.split(':');
  const b = G.badges.find((x) => x.id === bid);
  return b ? `${TIERS[tier - 1]} ${b.name}, ${_badgeValue(b, b.th[tier - 1])}` : t.req;
}

function _rankCard(G) {
  const eq = equippedTitle(G), next = G.rank.next, max = G.level >= 99;
  return `<section class="card list-card rk-rank">
  <div class="rk-top">${crestSVG(G.rank.index, G.level, { size: 88 })}<div><h2 class="rk-name">${esc(G.rank.name)}</h2><p class="dim fs14">Level ${G.level}${max ? ', the highest there is' : `, ${n0(G.next - G.xp)} XP to the next`}</p>${_bar(max ? 1 : G.pct)}</div></div>
  ${row(pic(icon('chart-column')), 'Ranks', next ? `${esc(next.name)} at level ${next.min}` : 'You have the last one', 'rankSheet()')}
  ${row(pic(icon('medal')), 'Title', eq ? esc(eq.name) : `None chosen, ${G.titles.filter((x) => x.unlocked).length} to choose from`, 'titleSheet()')}
</section>`;
}
const _wk = (n) => many(n, 'week');
function _streaksCard(G) {
  const w = G.weekly, d = G.daily, left = w.goal - w.thisWeek;
  return `<section class="card list-card rk-streaks"><div class="card-head"><h2>Streaks</h2>${leadStreak(G)?.n > 1 ? `<button class="sec-link" onclick="shareOpen('streak','${leadStreak(G).kind}')" aria-label="Share your streak">Share</button>` : ''}</div>
  ${row(pic(icon('calendar')), 'Training weeks', left > 0 ? `${w.thisWeek} of ${w.goal} days this week` : 'This week is done', 'weekStreak()', `<span class="ex-row-n"><b>${n0(w.current)}</b></span>`)}
  ${row(pic(d.current ? flameHTML(d.current, { low: !d.todayDone }) : icon('flame')), 'Days in a row', d.current ? (d.todayDone ? 'Today counts already' : 'Anything you log today counts') : 'Any workout, walk or log starts one', 'dayStreak()', `<span class="ex-row-n"><b>${n0(d.current)}</b></span>`)}
</section>`;
}
const goalRows = (G) => `<div class="gm-goals" role="list">${G.quests.map((q) => { const [have, need] = q.progress || [0, 1]; return `<div class="gm-goal-row ${q.done ? 'is-done' : ''}" role="listitem"><span class="gm-goal-dot" aria-hidden="true">${q.done ? '✓' : ''}</span><span class="gm-goal-label">${esc(q.label)}</span><span class="gm-goal-n">${q.done ? 'Done' : q.progress && have > 0 ? `${n0(have)} of ${n0(need)}` : `+${q.xp} XP`}</span></div>`; }).join('')}</div>`;
const _goalsCard = (G) => (G.quests.length ? `<section class="card rk-goals"><div class="card-head"><h2>For today</h2><span class="dim fs14">If you feel like it</span></div>${goalRows(G)}</section>` : '');

// Medals: the ones someone has, then what is close, the rest folded away.
const _left = (b) => `${_badgeValue(b, b.next - b.value)} to ${TIERS[b.tier].toLowerCase()}`;
function _medalsCard(G) {
  const all = G.badges.filter((b) => state.p500 || !['p500', 'missions'].includes(b.id)), got = all.filter((b) => b.tier).sort((a, b) => b.tier - a.tier || b.pct - a.pct), rest = all.filter((b) => !b.tier).sort((a, b) => b.pct - a.pct), near = all.filter((b) => b.next != null && b.pct >= 0.5).sort((a, b) => b.pct - a.pct).slice(0, 2);
  const r = (b) => row(pic(medalSVG(b, { size: 48 })), esc(b.name), _left(b), `medalOpen('${b.id}')`, `<span class="rk-mini" aria-hidden="true">${_bar(b.pct)}</span>`);
  return `<section class="card list-card rk-medals"><div class="card-head"><h2>Medals</h2><span class="dim fs14">${got.length} of ${all.length}</span></div>
  ${got.length ? `<div class="rk-grid">${got.map((b) => `<button class="rk-medal" onclick="medalOpen('${b.id}')">${medalSVG(b, { size: 72 })}<b>${esc(b.name)}</b><small>${TIERS[b.tier - 1]}</small></button>`).join('')}</div>` : '<p class="dim fs14 rk-pad">The first ones come quickly: ten workouts, five records, a week of anything.</p>'}
  ${near.length ? `<h3 class="rk-sub">Close</h3>${near.map(r).join('')}` : ''}
  ${rest.length ? `<details class="rk-more"><summary>${got.length ? `${rest.length} not started or on the way` : 'All of them'} ${icon('chevron-right')}</summary>${rest.map(r).join('')}</details>` : ''}
</section>`;
}
const _evPic = (e) => pic(e.kind === 'rank' ? crestSVG(e.rank, RANKS[e.rank].min, { size: 44 }) : e.kind === 'medal' ? medalSVG(e.badge, { size: 44 }) : e.icon);
const _evSub = (e) => (e.kind === 'medal' ? _badgeValue(e.badge, e.badge.th[e.badge.tier - 1]) : e.kind === 'rank' ? `Level ${RANKS[e.rank].min}` : '');
const _evLine = (e, year) => line(_evPic(e), esc(e.name), _evSub(e), `<span class="ex-row-n">${day(e.day, year)}</span>`);
function _latelyCard(G) {
  const l = earned(G); if (!l.length) return '';
  const y = G.today.slice(0, 4);
  return `<section class="card list-card" id="earned"><div class="card-head"><h2>What you earned</h2></div>${l.slice(0, 4).map((e) => _evLine(e, e.day.slice(0, 4) !== y)).join('')}${l.length > 4 ? `<button class="btn btn-secondary w100 lt-more" onclick="earnedAll()">All ${l.length}, with their days</button>` : ''}</section>`;
}
window.earnedAll = () => {
  const by = new Map(); for (const e of earned()) { const k = e.day.slice(0, 7); by.set(k, [...(by.get(k) || []), e]); }
  sheet({ id: 'rk-all', title: 'What you earned', body: [...by].map(([k, l]) => `<h3 class="rk-sub">${new Date(`${k}-15T12:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h3>${l.map((e) => _evLine(e, false)).join('')}`).join('') });
};
window.medalOpen = (id) => {
  const b = summary().badges.find((x) => x.id === id); if (!b) return;
  const like = b.weight ? likeOf(b.value) : '';
  sheet({ id: 'rk-medal', title: esc(b.name), body: `<div class="rk-one">${medalSVG(b, { size: 128 })}<p class="big-n">${_badgeValue(b, b.value)}</p><p class="dim fs14">${esc(b.desc)}${like ? `. That is ${like}` : ''}</p></div>
  <div class="rk-tiers">${TIERS.map((n, i) => { const has = b.tier > i; return line(pic(medalSVG({ ...b, tier: has ? i + 1 : 0 }, { size: 44 })), n, _badgeValue(b, b.th[i]), `<span class="ex-row-n">${has ? (b.at[i] ? day(b.at[i]) : 'Earned') : i === b.tier ? `${_badgeValue(b, b.next - b.value)} to go` : ''}</span>`); }).join('')}</div>`,
    foot: b.tier ? `<button class="btn btn-secondary btn-lg w100" onclick="closeSheet('rk-medal');shareOpen('medal','${b.id}')">Share</button>` : '' });
};
window.rankSheet = () => {
  const G = summary(), ev = Object.fromEntries(earned(G).filter((e) => e.kind === 'rank').map((e) => [e.rank, e.day]));
  sheet({ id: 'rk-ranks', title: 'Ranks', body: `${RANKS.map((r, i) => line(pic(crestSVG(i, i === G.rank.index ? G.level : r.min, { size: 44 })), esc(r.name), `Level ${r.min}`, `<span class="ex-row-n">${i === G.rank.index ? '<b>You</b>' : i < G.rank.index ? (ev[i] ? day(ev[i]) : '') : `${n0(75 * (r.min - 1) ** 2 - G.xp)} XP to go`}</span>`)).join('')}${_rulesHTML()}`, foot: '<button class="btn btn-secondary btn-lg w100" onclick="closeSheet(\'rk-ranks\');shareOpen(\'rank\')">Share your rank</button>' });
};
const fact = (a, b) => `<div class="rk-fact"><span>${a}</span><b>${b}</b></div>`;
window.weekStreak = () => {
  const G = summary(), w = G.weekly, last = w.letGo.at(-1);
  sheet({ id: 'rk-weeks', title: 'Training weeks', body: `<p class="big-n">${_wk(w.current)}</p><p class="dim fs14">in a row with ${many(w.goal, 'training day')} or more. A stretch does not count as one.</p>
  <div class="rk-facts">${fact('Longest', _wk(w.longest))}${fact('This week', `${w.thisWeek} of ${w.goal}`)}${fact('A week off', w.spare ? 'You have one' : `After ${_wk(w.toSpare)} more`)}</div>
  <p class="dim fs14">Four good weeks earn one that is let go, for when you are ill or it does not work out.${last ? ` The week of ${day(last, false)} was the last.` : ''} <button class="sec-link" onclick="closeSheet('rk-weeks');offOpen()">Time away</button> you put in beforehand never counts.</p>
  <div class="rk-goal"><span id="rk-goal-l">Days a week to aim for</span><span class="rk-step" role="group" aria-labelledby="rk-goal-l"><button onclick="rkGoal(-1)" aria-label="One day less" ${w.goal <= 1 ? 'disabled' : ''}>−</button><b aria-live="polite">${w.goal}</b><button onclick="rkGoal(1)" aria-label="One day more" ${w.goal >= 7 ? 'disabled' : ''}>+</button></span></div><p class="dim fs14">It counts from this week on. The weeks behind you stay as they were.</p>` });
};
window.rkGoal = (n) => { window.setWeeklyGoal(summary().weekly.goal + n); window.weekStreak(); document.querySelector(`#rk-weeks .rk-step button${n > 0 ? ':last-child' : ''}`)?.focus({ preventScroll: true }); };
window.dayStreak = () => {
  const d = summary().daily, next = STREAK_MILESTONES.find(([n]) => n > d.current), last = d.frozen.at(-1);
  sheet({ id: 'rk-days', title: 'Days in a row', body: `<p class="big-n">${many(d.current, 'day')}</p><p class="dim fs14">with anything in them: a workout, a stretch, a walk, food, sleep or your weight. Rest days are part of training, so you never have to train to keep it.</p>
  <div class="rk-facts">${fact('Longest', many(d.longest, 'day'))}${d.start ? fact('Since', day(d.start)) : ''}${fact('Spare days', `${d.bank} of 2`)}${next ? fact('Next', `${next[0]} days`) : ''}</div>
  <p class="dim fs14">Every seven days earn a spare one, and an empty day uses it by itself.${last ? ` The last time was ${day(last, false)}.` : ''}</p>` });
};

function _badgeValue(b, v) {
  if (b.weight) return formatWeight(Math.round(v));
  return many(v, ...b.unit);
}

function _rulesHTML() {
  const L = {
    workout: 'Strength workout', set: 'A set, not a warm-up', pr: 'A record', mobility: 'Stretch session',
    cardio: 'Run, ride or other cardio', hiit: 'HIIT session', activity: 'Sport or other activity', moveMin: 'A minute of moving',
    checkin: 'Weigh-in', sleep: 'Sleep logged', food: 'A day of food', protein: 'Enough protein',
    metric: 'Anything else you follow', fast: 'A fast finished', challenge: 'A day of a challenge',
    assess: 'Project 500, an event tested', aft: 'Project 500, all five events',
    mission: 'Project 500, a week that counts', objective: 'Project 500, a goal met',
  };
  const rows = Object.entries(XP).filter(([k]) => state.p500 || !['assess', 'aft', 'mission', 'objective'].includes(k)).map(([k, [xp, cap]]) => fact(L[k] || k, `${xp} XP`)).join('');
  return `
<details class="rk-more"><summary>How XP works ${icon('chevron-right')}</summary>
  <p class="dim fs14">It is worked out from your log, so a mistake you delete takes its XP with it, and a backup brings all of it back. Each thing has a limit for the day: logging the same twice does not count twice.</p>
  <div class="rk-facts">${rows}${fact('A goal for today', '10 to 40 XP')}${fact('Weekly goal met', '100 XP')}${fact('Days in a row, at 3, 7, 14, 30…', '20 to 1,000 XP')}</div>
</details>`;
}
// ── DASHBOARD WIDGET ─────────────────────────────────────────────────────────
// One row for where you stand, then today's three goals as a checklist.
// Freezes, stages and unlocks live on Rank & Awards.
export function rankWidgetHTML() {
  if (!gamifyEnabled()) return '';
  const G = summary(), d = G.daily, lead = leadStreak(G), title = equippedTitle(G), maxed = G.level >= 99;
  return `
<div class="card gm-player">
  <button class="gm-player-id" onclick="navigate('achievements')" aria-label="${esc(G.rank.name)}, level ${G.level}${lead ? `, ${many(lead.n, lead.kind === 'days' ? 'day' : 'week')} in a row` : ''}. Rank and awards">
    <span class="gm-player-crest">${crestSVG(G.rank.index, G.level, { size: 56 })}</span>
    <span class="gm-player-who">
      <span class="gm-player-rank">${esc(G.rank.name)}${title && title.name !== G.rank.name ? ` <span class="muted">${esc(title.name)}</span>` : ''}</span>
      ${_bar(maxed ? 1 : G.pct, 'gm-bar-sm')}
      <span class="gm-player-xp">${maxed ? 'Max level' : `${n0(G.into)} / ${n0(G.span)} XP`}${G.todayXP > 0 ? ` · +${n0(G.todayXP)} today` : ''}</span>
    </span>
    ${lead ? `<span class="gm-player-streak">${lead.kind === 'days' ? flameHTML(d.current, { low: !d.todayDone }) : icon('calendar')}<b>${lead.n}</b><small>${lead.kind === 'days' ? '' : lead.n === 1 ? 'week' : 'weeks'}</small></span>` : ''}
  </button>
  ${G.quests.length ? goalRows(G) : ''}
</div>`;
}

// ── TITLES ───────────────────────────────────────────────────────────────────
window.titleSheet = () => {
  const G = summary(), eq = equippedTitle(G), un = G.titles.filter((t) => t.unlocked).reverse(), locked = G.titles.filter((t) => !t.unlocked);
  const near = locked.filter((t) => t.id.startsWith('rank:')).slice(0, 1).concat(locked.filter((t) => t.id.startsWith('badge:')).map((t) => { const [, bid, tier] = t.id.split(':'), b = G.badges.find((x) => x.id === bid); return { t, k: b && b.tier === Number(tier) - 1 ? b.pct : -1 }; }).filter((x) => x.k >= 0).sort((a, b) => b.k - a.k).slice(0, 4).map((x) => x.t));
  const opt = (id, name, sub, on) => `<button class="ex-row rk-opt" role="radio" aria-checked="${on}" onclick="equipTitle('${id}')"><span class="ex-row-main"><span class="ex-row-name">${name}</span>${sub ? `<span class="ex-row-sub">${sub}</span>` : ''}</span><span class="rk-tick" aria-hidden="true">${on ? '✓' : ''}</span></button>`;
  sheet({ id: 'rk-title', title: 'Title', body: `<p class="dim fs14">It stands beside your rank on Today.</p><div role="radiogroup" aria-label="Title">${opt('', 'None', '', !eq)}${un.map((t) => opt(t.id, esc(t.name), esc(_titleReq(G, t)), eq?.id === t.id)).join('')}</div>${near.length ? `<h3 class="rk-sub">Next</h3>${near.map((t) => line('', esc(t.name), esc(_titleReq(G, t)))).join('')}` : ''}` });
};

// ── SETTINGS HANDLERS ────────────────────────────────────────────────────────
window.setWeeklyGoal = (n) => {
  const g = Math.max(1, Math.min(7, Math.round(Number(n) || 0)));
  state.settings.weeklyGoal = g;
  save();
  window.refreshCurrentPage?.();
};
window.equipTitle = (id) => {
  id = String(id || '');
  if (id && !TITLE_ID_RE.test(id)) return;
  const G = summary();
  if (id && !G.titles.find((t) => t.id === id && t.unlocked)) return;
  state.gamify = { ...(state.gamify || {}), title: id || null };
  save();
  cue('select');
  window.closeSheet('rk-title');
  window.refreshCurrentPage?.();
};
window.setGamify = (on) => {
  state.settings.gamify = !!on;
  if (on) state.gamify = { ...(state.gamify || {}), seen: null };   // re-baseline: no flood of old news
  save();
  window.refreshCurrentPage?.();
  window.dispatchEvent(new CustomEvent('forge:saved'));
};

// ── CELEBRATIONS ─────────────────────────────────────────────────────────────
// After anything is saved, compare the engine's numbers with what the person
// has already been shown, and celebrate only what is genuinely new. The
// baseline lives in state.gamify.seen; the very first run sets it silently
// (with one welcome card), so years of imported history do not arrive as a
// hundred pop-ups.

function _snapshot(G) {
  return {
    xp: G.xp, level: G.level, rank: G.rank.index,
    badges: Object.fromEntries(G.badges.map((b) => [b.id, b.tier])),
    quests: G.quests.filter((q) => q.done).map((q) => q.key),
    daily: G.daily.current, frozen: G.daily.frozen.length,
    weeks: G.weekly.thisWeek >= G.weekly.goal ? [G.weekly.weekStart] : [],
    day: G.today,
    years: yearsOn(firstDay(G.days), G.today),
    p500: _p500Snap(G.today),
  };
}

// Project 500 progress the celebration layer watches — all derived.
function _p500Snap(today) {
  const p = state.p500;
  if (!p || p.status === 'setup') return null;
  const R = serviceRecord(p, today);
  const best = bestResults(p);
  return { grade: R.index, obj: R.obj, phases: R.phasesCleared, missions: R.missions,
           tiers: Object.fromEntries(Object.entries(R.tiers).map(([k, v]) => [k, v.tier])),
           best: Object.fromEntries(Object.entries(best).map(([k, v]) => [k, v.raw])) };
}
const _evName = (id) => eventDef(id)?.short || id;
const _evVal = (id, raw) => (id === 'mdl' ? formatWeight(raw) : id === 'hrp' ? `${raw} reps` : `${Math.floor(raw / 60)}:${String(Math.round(raw % 60)).padStart(2, '0')}`);
const _EV_ICON = { mdl: '🏋', hrp: '💪', sdc: '🏃', plk: '🧱', tmr: '⏱' };
function _p500Cards(now, was, today) {
  if (!now || !was || typeof was !== 'object') return [];
  const out = [];
  const R = serviceRecord(state.p500, today);
  if (now.grade > (Number(was.grade) || 0)) {
    out.push({ big: true, kind: 'promo', icon: '🎖', art: insigniaSVG(R, { size: 44 }), sound: 'rankUp', go: 'project500',
      title: R.name, sub: `Your new grade in Project 500${R.next ? `. ${R.next.min - R.points} points to ${R.next.name}` : ', the highest there is'}` });
  }
  if (now.phases > (Number(was.phases) || 0)) {
    out.push({ big: true, icon: '🏅', art: medalSVG({ tier: 4, icon: '🎖' }, { size: 34 }), sound: 'badge4', go: 'project500',
      title: `Phase ${now.phases}, all five goals met`, sub: '' });
  } else if (now.obj > (Number(was.obj) || 0)) {
    const n = now.obj - (Number(was.obj) || 0);
    out.push({ icon: '★', sound: 'quest', xp: 50 * n, go: 'project500', title: n > 1 ? `${n} goals met` : 'Goal met', sub: `${now.obj} of 20 in Project 500` });
  }
  if (now.missions > (Number(was.missions) || 0)) {
    out.push({ icon: '🎯', sound: 'weekly', xp: 75, go: 'project500', title: 'The week counts',
      sub: R.streak > 1 ? `${R.streak} weeks of Project 500 in a row` : 'Enough of this week’s sessions are done' });
  }
  for (const [id, t] of Object.entries(now.tiers || {})) {
    if (t > (Number(was.tiers?.[id]) || 0)) out.push({ icon: _EV_ICON[id], art: medalSVG({ tier: t, icon: _EV_ICON[id] }, { size: 34 }), sound: `badge${t}`, go: 'project500',
      title: `${_evName(id)}, ${t >= 4 ? 'goal reached' : ['', 'a quarter of the way', 'halfway there', 'three quarters there'][t]}`, sub: t >= 4 ? 'The one you set for week 52' : 'From where you started to your goal' });
  }
  for (const [id, raw] of Object.entries(now.best || {})) {
    const prev = Number(was.best?.[id]);
    const better = id === 'sdc' || id === 'tmr' ? raw < prev : raw > prev;
    if (prev > 0 && better && !(now.tiers?.[id] > (Number(was.tiers?.[id]) || 0))) {
      const d = Math.abs(raw - prev);
      out.push({ icon: _EV_ICON[id], sound: 'pr', go: 'project500', title: `${_evName(id)}, a new best: ${_evVal(id, raw)}`,
        sub: `${id === 'mdl' ? formatWeight(d) : id === 'hrp' ? `${d} reps` : _evVal(id, d)} ${id === 'sdc' || id === 'tmr' ? 'faster' : 'more'} than before` });
    }
  }
  // Several things at once (a test that meets two objectives, tiers up an
  // event and sets a best) are one moment: one card that says all of it,
  // rather than a pile that the queue would collapse into a generic summary.
  if (out.length > 1) {
    const lead = out.find((c) => c.kind === 'promo') || out.find((c) => c.big) || out[0];
    const rest = out.filter((c) => c !== lead);
    const order = ['rankUp', 'badge4', 'badge3', 'weekly', 'badge2', 'pr', 'badge1', 'quest'];
    const sound = order.find((x) => out.some((c) => c.sound === x)) || lead.sound;
    const xp = out.reduce((a, c) => a + (c.xp || 0), 0);
    return [{ ...lead, big: true, sound, xp, sub: [lead.sub, ...rest.map((c) => c.title)].filter(Boolean).join('. ') }];
  }
  return out;
}

const _queue = [];
let _showing = false;
function _celebrate(card) { _queue.push(card); if (!_showing) _soon(); }
// What you just did comes first: a level-up waits until the workout's own
// summary has been read and closed, and until a workout is no longer in front.
// The next in line waits the same way.
let _wait = null;
function _soon() {
  clearTimeout(_wait);
  if (document.querySelector('.session-summary-toast, #import-modal') || document.body.classList.contains('session-active')) { _wait = setTimeout(_soon, 350); return; }
  if (!_showing) _next();
}

// Whatever removes a celebration — its button, the timer, or something else
// clearing the DOM — the queue must move on exactly once, or every later
// celebration is silently swallowed.
function _closer(el, delay = 240) {
  let done = false;
  return () => {
    if (done) return; done = true;
    const on = () => { _showing = false; if (_queue.length) _soon(); };
    if (!el.isConnected) { on(); return; }
    el.classList.remove('show'); el.classList.add('hide', 'is-shut');
    setTimeout(() => { el.remove(); on(); }, delay);
  };
}

function _next() {
  const c = _queue.shift();
  if (!c) { _showing = false; return; }
  _showing = true;
  if (c.kind === 'welcome' || (c.kind === 'level' && c.newRank)) return _levelUp(c);
  if (c.kind === 'badge' && c.badge?.tier >= 3) return _badgeUp(c);
  _toastCard(c);
}

// A card at the top that leaves by itself: levels, weeks, the smaller medals.
function _toastCard(c) {
  const el = document.createElement('div');
  el.className = `gm-celebrate ${c.big ? 'is-big' : ''}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `
    <span class="gm-cel-ic" aria-hidden="true">${c.art || c.icon || ''}</span>
    <div class="gm-cel-body"><div class="gm-cel-title">${esc(c.title)}</div>${c.sub ? `<div class="gm-cel-sub">${esc(c.sub)}</div>` : ''}</div>
    ${c.share ? '<button class="sec-link gm-cel-share">Share</button>' : ''}<button class="bs-x" aria-label="Dismiss">✕</button>`;
  document.body.appendChild(el);
  const close = _closer(el);
  el.querySelector('.bs-x').onclick = close;
  if (c.share) el.querySelector('.gm-cel-share').onclick = () => { close(); window.shareOpen(...c.share); };
  el.onclick = (e) => { if (c.go && e.target.tagName !== 'BUTTON') { close(); window.navigate?.(c.go); } };
  requestAnimationFrame(() => {
    el.classList.add('show');
    const ic = el.querySelector('.gm-cel-ic');
    if (c.xp) setTimeout(() => _flyXP(ic, c.xp), 180);
  });
  cue(c.sound || 'achievement');
  setTimeout(close, c.big ? 6000 : 4200);
}

// The level chip in the bar registers the gain.
function _flyXP() {
  const chip = document.getElementById('gm-strip-lv');
  cue('xp');
  if (!chip || !chip.getClientRects().length) return;
  chip.classList.remove('gm-chip-hit'); void chip.offsetWidth; chip.classList.add('gm-chip-hit');
}

// LEVEL UP — the plate, the number, how far to the next. It arrives with the
// sound and a haptic; nothing flies about. Tap anywhere to continue.
function _levelUp(c) {
  const G = summary();
  const rankUp = c.kind === 'level' && c.newRank;
  const el = _award({ c, share: c.kind === 'level' ? ['rank'] : null, cls: rankUp ? 'is-rank' : '', art: crestSVG(G.rank.index, G.level, { size: 132 }), kicker: c.kicker || (rankUp ? 'New rank' : 'Level up'),
    title: c.title, line: c.rankLine || G.rank.name, sub: c.sub || '', extra: '', cta: c.cta || 'Continue', bar: true, ms: rankUp ? 9000 : 7000 });
  cue(rankUp ? 'rankUp' : 'levelUp');
  setTimeout(() => { const bar = el.querySelector('.gm-lu-bar i'); if (bar) bar.style.width = `${(G.pct * 100).toFixed(1)}%`; }, 350);
}
function _award({ c, share = null, cls = '', art, kicker, title, line, sub, extra, cta, bar = false, ms }) {
  const el = document.createElement('div');
  el.className = `gm-lu ${cls}`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', c.title);
  el.innerHTML = `
    <div class="gm-lu-card">
      <div class="gm-lu-art">${art}</div>
      <div class="gm-lu-kicker">${esc(kicker)}</div>
      <div class="gm-lu-level">${esc(title)}</div>
      <div class="gm-lu-rank">${esc(line)}</div>
      ${bar ? '<div class="gm-bar gm-lu-bar"><i style="width:0%"></i></div>' : ''}
      ${sub ? `<div class="gm-lu-sub">${esc(sub)}</div>` : ''}
      ${extra ? `<div class="gm-lu-sub">${esc(extra)}</div>` : ''}
      <button class="btn btn-fire btn-lg w100 gm-lu-go">${esc(cta)}</button>${share ? '<button class="btn btn-secondary btn-lg w100 gm-lu-share">Share</button>' : ''}
    </div>`;
  document.body.appendChild(el);
  const close = _closer(el, 320);
  el.querySelector('.gm-lu-go').onclick = (e) => { e.stopPropagation(); close(); };
  if (share) el.querySelector('.gm-lu-share').onclick = (e) => { e.stopPropagation(); close(); window.shareOpen(...share); };
  el.onclick = close;
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  requestAnimationFrame(() => { el.classList.add('show'); el.querySelector('.gm-lu-go').focus({ preventScroll: true }); });
  setTimeout(close, ms);
  return el;
}

// BADGE — the same card, holding the medal.
function _badgeUp(c) {
  const b = c.badge;
  _award({ c, share: ['medal', b.id], art: medalSVG(b, { size: 120 }), kicker: `${TIERS[b.tier - 1]} medal`, title: b.name, line: _badgeValue(b, b.value),
    sub: `${b.desc}${b.next != null ? `. ${TIERS[b.tier]} is at ${_badgeValue(b, b.next)}` : '. There is no higher one'}`, extra: c.sub || '', cta: 'Continue', ms: 6500 });
  cue(`badge${b.tier}`);
}

// ── ART ──────────────────────────────────────────────────────────────────────
// Forged crests and medals drawn as SVG. Metals are theme tokens (style.css,
// --metal-*), referenced through stop-color so every theme can retune them.
const METALS = {
  iron:     ['--metal-iron-hi', '--metal-iron', '--metal-iron-lo'],
  bronze:   ['--metal-bronze-hi', '--metal-bronze', '--metal-bronze-lo'],
  copper:   ['--metal-copper-hi', '--metal-copper', '--metal-copper-lo'],
  steel:    ['--metal-steel-hi', '--metal-steel', '--metal-steel-lo'],
  gold:     ['--metal-gold-hi', '--metal-gold', '--metal-gold-lo'],
  fire:     ['--metal-fire-hi', '--metal-fire', '--metal-fire-lo'],
  platinum: ['--metal-plat-hi', '--metal-plat', '--metal-plat-lo'],
  obsidian: ['--metal-obs-hi', '--metal-obs', '--metal-obs-lo'],
};
const RANK_METAL = ['iron', 'bronze', 'copper', 'steel', 'gold', 'fire', 'platinum', 'obsidian'];
const TIER_METAL = [null, 'bronze', 'steel', 'gold', 'platinum'];
let _uid = 0;
function _grad(id, metal, vertical = true) {
  const [hi, mid, lo] = METALS[metal];
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="1">
    <stop offset="0" style="stop-color:var(${hi})"/><stop offset=".45" style="stop-color:var(${mid})"/>
    <stop offset=".55" style="stop-color:var(${lo})"/><stop offset="1" style="stop-color:var(${mid})"/></linearGradient>`;
}

// Rank plate: a dark dial with a machined rim in the rank's metal, one index
// mark per rank reached, and the level as the reading.
export function crestSVG(rankIndex, level, { size = 96 } = {}) {
  const id = `gmc${++_uid}`;
  const ri = Math.max(0, Math.min(7, rankIndex));
  const metal = RANK_METAL[ri];
  const marks = Array.from({ length: 8 }, (_, i) => `<path d="M60 14 V21" transform="rotate(${-70 + i * 20} 60 60)" stroke="var(${i <= ri ? METALS[metal][0] : '--border-hi'})" stroke-width="3" stroke-linecap="round"/>`).join('');
  return `<svg class="gm-crest-svg" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true">
  <defs>${_grad(id, metal)}</defs>
  <circle cx="60" cy="60" r="55" fill="var(--bg-3)" stroke="url(#${id})" stroke-width="5"/>
  ${marks}
  <text x="60" y="78" text-anchor="middle" class="gm-art-num" font-size="${level >= 100 ? 36 : 44}" fill="var(--text)">${level}</text>
</svg>`;
}

export function medalSVG(b, { size = 64 } = {}) {
  const id = `gmm${++_uid}`;
  const locked = !b.tier;
  const metal = TIER_METAL[b.tier] || 'iron';
  const art = medalSrc(b.icon, b.tier);
  return `<span class="gm-medal-svg ${locked ? 'is-locked' : ''}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px" aria-hidden="true">
  <svg viewBox="0 0 100 100"><defs>${_grad(id, metal, false)}</defs>
  <circle cx="50" cy="50" r="46" fill="var(--bg-3)" stroke="${locked ? 'var(--border-hi)' : `url(#${id})`}" stroke-width="${locked ? 2 : 5}"/></svg>
  <span style="color:${locked ? 'var(--text-3)' : `var(${METALS[metal][0]})`}">${b.icon}</span>${art ? `<img src="${art}" alt="" onload="this.parentNode.classList.add('is-struck')" onerror="this.remove()">` : ''}</span>`;
}

// Service-grade insignia: chevrons over rockers, a star at the top grade, in a
// metal that warms as the grade climbs. Drawn here, from the grade's counts.
export function insigniaSVG(g, { size = 64 } = {}) {
  const id = `gmi${++_uid}`;
  const metal = g.index >= 7 ? 'gold' : g.index >= 4 ? 'steel' : 'bronze';
  const chev = Array.from({ length: g.chev || 0 }, (_, i) => `<path d="M14 ${46 + i * 15} L50 ${24 + i * 15} L86 ${46 + i * 15}" />`).join('');
  const top = 46 + Math.max(0, (g.chev || 1) - 1) * 15;
  const rock = Array.from({ length: g.rock || 0 }, (_, i) => `<path d="M14 ${top + 14 + i * 13} Q50 ${top + 34 + i * 13} 86 ${top + 14 + i * 13}" />`).join('');
  const star = g.star ? `<path d="M50 ${top + 6} l3.5 7 7.7 1.1 -5.6 5.4 1.3 7.7 -6.9 -3.6 -6.9 3.6 1.3 -7.7 -5.6 -5.4 7.7 -1.1z" fill="url(#${id})" stroke="none"/>` : '';
  const empty = !g.chev && !g.rock;
  return `<svg class="gm-insignia" viewBox="0 0 100 ${empty ? 100 : Math.max(100, top + 30 + (g.rock || 0) * 13)}" width="${size}" height="${size}" aria-hidden="true">
    <defs>${_grad(id, metal)}</defs>
    ${empty ? `<circle cx="50" cy="50" r="34" fill="none" stroke="var(--border-hi)" stroke-width="5" stroke-dasharray="7 6"/><text x="50" y="57" text-anchor="middle" class="gm-art-num" font-size="20" fill="var(--text-2)">${g.abbr || ''}</text>`
      : `<g fill="none" stroke="url(#${id})" stroke-width="10" stroke-linejoin="miter" stroke-linecap="butt">${chev}${rock}</g>${star}`}
  </svg>`;
}

const _also = (l) => (l.length ? `Also: ${l.slice(0, 3).join('; ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''}` : '');
function _check() {
  if (!gamifyEnabled()) return;
  if (document.body.classList.contains('onboarding')) return;
  const G = summary();
  const seen = state.gamify?.seen;
  const snap = _snapshot(G);
  const commit = () => { state.gamify = { ...(state.gamify || {}), seen: snap }; save(); };

  if (!seen || typeof seen !== 'object') {
    if (G.xp > 0) _celebrate({ kind: 'welcome', kicker: 'What you have logged comes to', title: `Level ${G.level}`, rankLine: G.rank.name, sub: 'Your rank, medals and streaks are on Progress, under Rank & Awards.', cta: 'Continue' });
    return commit();
  }

  const gained = G.xp - (Number(seen.xp) || 0), big = [], small = [];
  if (G.level > (Number(seen.level) || 1)) {
    const newRank = G.rank.index > (Number(seen.rank) || 0);
    if (newRank) big.push({ kind: 'level', newRank, title: G.rank.name, rankLine: `Level ${G.level}`, sub: G.rank.next ? `${G.rank.next.name} is at level ${G.rank.next.min}` : 'There is no higher one' });
    else small.push({ art: crestSVG(G.rank.index, G.level, { size: 40 }), sound: 'levelUp', title: `Level ${G.level}`, sub: `${n0(G.next - G.xp)} XP to the next`, go: 'achievements' });
  }
  for (const b of G.badges) {
    if (b.tier <= (Number(seen.badges?.[b.id]) || 0)) continue;
    if (b.tier >= 3) big.push({ kind: 'badge', badge: b });
    else small.push({ art: medalSVG(b, { size: 40 }), sound: `badge${b.tier}`, title: `${TIERS[b.tier - 1]} medal, ${b.name}`, sub: _badgeValue(b, b.value), go: 'achievements' });
  }
  const years = yearsOn(firstDay(G.days), G.today);
  if (seen.years != null && years > Number(seen.years)) small.push({ big: true, icon: icon('calendar'), sound: 'streak', title: years === 1 ? 'A year since your first workout' : `${years} years since your first workout`, sub: `${_badgeValue(G.badges[0], G.values.sessions)} so far`, share: ['year'], go: 'review' });
  const crossed = G.daily.milestones.filter((m) => m.n > (Number(seen.daily) || 0) && m.n <= G.daily.current && (!G.daily.start || m.day >= G.daily.start)).pop();
  if (crossed) small.push({ big: crossed.n >= 30, share: crossed.n >= 7 ? ['streak', 'days'] : null, art: flameHTML(G.daily.current), sound: 'streak', title: `${crossed.n} days in a row`, sub: crossed.n < 30 ? 'With something in each of them' : `Since ${day(G.daily.start)}`, go: 'achievements' });
  if (G.daily.frozen.length > (Number(seen.frozen) || 0) && G.daily.current >= 7) small.push({ icon: '🧊', sound: 'freeze', title: `Still ${G.daily.current} days in a row`, sub: `${day(G.daily.frozen.at(-1), false)} was empty, so a spare day covered it` });
  if (snap.weeks.length && !(seen.weeks || []).includes(snap.weeks[0])) {
    const n = G.weekly.current, best = n > 1 && n === G.weekly.longest;
    small.push({ icon: icon('calendar'), sound: 'weekly', title: n > 1 ? `${n} good weeks in a row` : 'Your week is done', sub: `${many(G.weekly.thisWeek, 'training day')}${best && n >= 4 ? ', your longest run yet' : ''}`, share: [4, 8, 12, 26, 52].includes(n) || (n > 52 && n % 26 === 0) ? ['streak', 'weeks'] : null, go: 'achievements' });
  }
  small.push(..._p500Cards(snap.p500, seen.p500, G.today));
  // What comes together is told together: one card of its own for a rank or a
  // gold medal, and whatever else there was as a line on it.
  if (big.length) {
    const lead = big[0], rest = [...big.slice(1).map((c) => (c.badge ? `${TIERS[c.badge.tier - 1]} medal, ${c.badge.name}` : c.title)), ...small.map((c) => c.title)], more = _also(rest);
    _celebrate(lead.kind === 'badge' ? { ...lead, sub: more } : { ...lead, sub: [lead.sub, more].filter(Boolean).join('. ') });
  } else if (small.length) {
    const lead = small.find((c) => c.big) || small.find((c) => c.share) || small[0], rest = small.filter((c) => c !== lead).map((c) => c.title);
    _celebrate({ ...lead, sub: rest.length ? _also(rest) : lead.sub });
  } else if (gained >= 5) {
    const oldQ = new Set(Array.isArray(seen.quests) ? seen.quests : []);
    _xpPip(gained, G.quests.some((q) => q.done && !oldQ.has(q.key)));
  }
  const changed = JSON.stringify(snap) !== JSON.stringify(seen);
  if (changed) commit();
}

// A small "+N XP" by the bar at the top, and nothing more: a goal for today met
// is not worth stopping anyone for.
function _xpPip(n, goal) {
  _flyXP();
  const host = document.getElementById('stats-strip') || document.body;
  const el = document.createElement('span');
  el.className = 'gm-xp-pip';
  el.textContent = `${goal ? 'Goal met, ' : ''}+${n0(n)} XP`;
  host.appendChild(el);
  setTimeout(() => el.remove(), 1600);
}

let _checkQueued = null;
export function initGamifyCelebrations() {
  window.addEventListener('forge:saved', () => {
    clearTimeout(_checkQueued);
    _checkQueued = setTimeout(_check, 350);
  });
  setTimeout(_check, 1200);
}
