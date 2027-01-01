// ═══════════════════════════════════════════
//   FITNESS FORGE — Daily challenges
//   Train → Challenges: the page (right now, every day, big totals: the other
//   two are feats.js), the line on Today, and the sheet a day is done in: sets through the day, or a hold with a clock. The amounts come
//   from engine/challenge.js. A day missed waits; nothing starts again.
// ═══════════════════════════════════════════

import { state, save, getOwnedItems, localDateStr } from '../store.js';
import { EXERCISES, EQUIP_ITEMS, hurtOf } from '../data/exercises.js';
import { CHALLENGES, getChallenge } from '../data/challenges.js';
import { featsHTML, totalsHTML, totalRowHTML } from './feats.js';
import * as X from '../engine/challenge.js';
import { hurtLabel } from '../engine/hurts.js';
import { _internals } from '../engine/gamify.js';
import { pageHeader, toast, sheet, icon, sure, dayWord } from './ui.js';
import { cue, speak, acquireWakeLock, releaseWakeLock } from './feedback.js';
import { exThumbHTML } from './modal.js';
import { exRowHTML } from './session-view.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, today = () => localDateStr();
const ITEM = Object.fromEntries(EQUIP_ITEMS.map((i) => [i.id, i.label.toLowerCase()]));
const missing = (c) => { const own = new Set(getOwnedItems()); return (EXERCISES[c.exId]?.requires || []).filter((i) => !own.has(i)); };
const pic = (c) => (c.exId && EXERCISES[c.exId] ? exThumbHTML({ ...EXERCISES[c.exId], id: c.exId }) : `<span class="ex-thumb log-ic">${c.icon}</span>`);
const said = (c, n) => (c.id === 'walk_streak' ? 'some movement' : c.id === 'stretch_21' ? 'a few minutes of stretching' : c.unit === 'reps' && n === 1 ? '1 rep' : `${n} ${c.unit}`);
const total = (c, n) => (X.isHold(c) && n >= 180 ? `${Math.round(n / 60)} min` : `${n.toLocaleString()} ${c.unit}`);
const past = () => (state.challengesPast = X.cleanPast(state.challengesPast));

// The most done in one go, from workouts and from challenges.
function bestOf(c) {
  if (!X.counted(c)) return null; let best = 0; const k = X.isHold(c) ? 'seconds' : 'reps';
  for (const s of state.sessions || []) for (const e of s?.exercises || []) if (e?.exId === c.exId) for (const x of e.sets || []) if (x?.completed && !x.warmup) best = Math.max(best, Number(x[k]) || 0);
  for (const p of state.challengesPast || []) if (p?.id === c.id) best = Math.max(best, Number(p.after) || 0);
  return Math.min(2000, Math.round(best)) || null;
}
// The one being done, put right first, with the days that count by themselves.
let _sync = '';
function now() {
  const c = getChallenge(state.challenge?.id); if (!c) return null;
  const ch = state.challenge = X.cleanChallenge(state.challenge, c, today(), { best: bestOf(c) }); if (!ch) return null;
  if (!X.counted(c)) {
    const days = [..._internals.collectDays()].filter(([, d]) => (c.id === 'stretch_21' ? d.mobility > 0 : _internals.isActive(d))).map(([k]) => k);
    if (X.countDays(ch, c, today(), startDay(ch), days)) { const key = `${ch.startedAt}|${ch.log.length}`; if (_sync !== key) { _sync = key; setTimeout(save, 0); } }
  }
  return { c, ch, i: ch.log.length, over: X.isOver(ch, c), want: X.targetOf(c, ch.log.length, ch.k), part: X.partOf(ch, today()), did: X.doneOn(ch, today()) };
}
const startDay = (ch) => localDateStr(new Date(ch.startedAt));
const sore = (c) => (c.exId ? hurtOf(c.exId) : null);
const redraw = () => window.refreshCurrentPage?.();
const undoTo = (b) => ({ label: 'Undo', fn: () => { state.challenge = b.ch; state.challengesPast = b.past; save(); redraw(); } });
const copy = () => JSON.parse(JSON.stringify({ ch: state.challenge, past: past() }));

// ── THE PAGE ────────────────────────────────────────────────────────────────
const TABS = [['now', 'Right now'], ['daily', 'Every day'], ['totals', 'Big totals']];
let _tab = null;             // until one is picked: what is going, else right now
const tabNow = () => _tab || (state.challenge ? 'daily' : state.play?.totals?.length ? 'totals' : 'now');
export function renderChallenges() {
  const t = tabNow();
  return `${pageHeader('Challenges')}<div class="one-of" role="group" aria-label="What kind">${TABS.map(([k, l]) => `<button class="seg-btn${k === t ? ' active' : ''}" aria-pressed="${k === t}" onclick="challengeTab('${k}')">${l}</button>`).join('')}</div>
  <div id="ch-body">${t === 'now' ? featsHTML() : t === 'daily' ? dailyHTML() : totalsHTML()}</div>`;
}
const rerender = () => { const p = document.getElementById('page-challenges'); if (p) p.innerHTML = renderChallenges(); };
window.challengeTab = (k) => { _tab = k; cue('select'); rerender(); document.querySelector('#page-challenges .one-of .active')?.focus({ preventScroll: true }); };

// ── THE ONE BEING DONE ──────────────────────────────────────────────────────
const dotsHTML = ({ c, i, over }) => `<div class="ch-dots" role="img" aria-label="${i} of ${c.days} days done">${Array.from({ length: c.days }, (_, k) => `<i class="${k < i ? 'is-done' : k === i && !over ? 'is-now' : ''}"></i>`).join('')}</div>`;
function nowHTML() {
  const x = now(); if (!x) return ''; const { c, ch, i, over, want, part, did } = x, hurt = sore(c), left = Math.max(1, want - part);
  const head = `<div class="pg-now-top"><div><h2>${c.name}</h2><p>${over ? `All ${c.days} days done` : `${i} of ${c.days} days done`}</p></div><button class="btn btn-secondary btn-sm" onclick="challengeOpen('${c.id}')">Details</button></div>`;
  if (over) return `<section class="card pg-now">${head}${dotsHTML(x)}${endHTML(c, ch)}</section>`;
  const main = did ? `<p class="ch-done"><span class="pg-tick">✓</span> Done for today</p>`
    : ['baby', 'bones', 'seated'].includes(hurt) ? '<p class="pg-say">This one waits for now. No day is lost.</p>'
    : hurt ? `<p class="pg-say">This leans on your ${hurtLabel(hurt).toLowerCase()}, which hurts. It waits here, and no day is lost.</p>`
      : X.counted(c) ? `<button class="btn btn-fire btn-lg w100" onclick="challengeDo()">${part ? 'Carry on' : X.isHold(c) ? 'Start the clock' : 'Do it'}</button>`
        : `<div class="today-two"><button class="btn btn-fire btn-lg" onclick="${c.id === 'stretch_21' ? 'stretchFor([])' : "navigate('run')"}">${c.id === 'stretch_21' ? 'Stretch' : 'Start a walk'}</button><button class="btn btn-secondary btn-lg" onclick="challengeTick()">I did it</button></div><p class="dim fs14 ch-note">${c.id === 'stretch_21' ? 'A stretch you log here counts by itself.' : 'Anything you log here counts by itself.'}</p>`;
  return `<section class="card pg-now">${head}
    <p class="ch-target"><b>${X.counted(c) ? `${did || !part ? want : left}<small>${c.unit}${part && !did ? ' to go' : ''}</small>` : c.id === 'stretch_21' ? 'Stretch' : 'Move'}</b><span>${did ? 'Next' : 'Today'}, day ${i + 1}${X.isEasy(c, i) ? ', an easier one' : ''}</span></p>
    ${main}<div class="ch-acts">${did ? '<button class="sec-link" onclick="challengeUndo()">Not done after all</button>' : ''}${X.yesterdayOpen(ch, c, today(), startDay(ch)) && !hurt ? '<button class="sec-link" onclick="challengeYesterday()">I did yesterday too</button>' : ''}</div>
    ${dotsHTML(x)}</section>`;
}
function endHTML(c, ch) {
  const all = ch.log.reduce((a, l) => a + l.n, 0), sum = X.counted(c) ? `${total(c, all)} in ${c.days} days.` : `${c.days} days.`;
  if (!X.counted(c)) return `<p class="pg-say">${sum} The title “${c.reward}” is yours, under Rank &amp; Awards.</p><button class="btn btn-fire btn-lg w100" onclick="challengeEnd()">Done</button>`;
  _n = { id: c.id, v: ch.best || X.usualBest(c) };
  return `<p class="pg-say">${sum} The title “${c.reward}” is yours, under Rank &amp; Awards.</p>
    <div class="pl-row ch-ask"><span><b>How ${X.isHold(c) ? 'long' : 'many'} in one go now?</b><small>${ch.best ? `It was ${said(c, ch.best)} when you started` : 'Rest a day first if you want a fair number'}</small></span>${stepHTML(c)}</div>
    <button class="btn btn-fire btn-lg w100" onclick="challengeEnd(true)">Save it</button><div class="ch-acts"><button class="sec-link" onclick="challengeEnd()">Skip this</button></div>`;
}
const factOf = (c) => `${c.days} days${X.counted(c) ? `, up to ${said(c, X.targetOf(c, c.days - 1, X.scaleFor(c, bestOf(c))))}` : ''}`;
function dailyHTML() {
  const n = nowHTML(), ac = state.challenge, l = CHALLENGES.map((c) => [missing(c), c]).sort((a, b) => !!a[0].length - !!b[0].length), did = past().filter((x) => getChallenge(x.id));
  return `${n || '<p class="dim ch-lead">One small thing a day, a little more each time. Done in as many sets as you like.</p>'}
  ${n ? '<h2 class="sec-head">All challenges</h2>' : ''}<section class="card list-card">${l.map(([no, c]) => `<button class="log-row" onclick="challengeOpen('${c.id}')">${pic(c)}<span class="ex-row-main"><span class="ex-row-name">${c.name}</span><span class="ex-row-sub">${no.length ? `Needs ${no.map((i) => ITEM[i] || i).join(' and ')}` : factOf(c)}</span></span>${ac?.id === c.id ? '<span class="tag">Yours now</span>' : did.some((x) => x.id === c.id && x.over) ? '<span class="tag">✓ Done</span>' : icon('chevron-right')}</button>`).join('')}</section>
  ${did.length ? `<h2 class="sec-head">Behind you</h2><section class="card list-card">${did.map((x) => { const c = getChallenge(x.id), sum = x.log.reduce((a, d) => a + d.n, 0); return `<div class="log-row">${pic(c)}<span class="ex-row-main"><span class="ex-row-name">${c.name}</span><span class="ex-row-sub">${[x.over ? 'Finished' : `${x.log.length} of ${c.days} days`, X.counted(c) ? total(c, sum) : ''].filter(Boolean).join(' · ')}</span>${x.best && x.after ? `<span class="ex-row-sub">In one go: ${x.best}, then ${x.after}</span>` : ''}</span><span class="ex-row-n">${dayWord(localDateStr(new Date(x.at)))}</span></div>`; }).join('')}</section>` : ''}`;
}

// ── ON TODAY ────────────────────────────────────────────────────────────────
/** Rows below the day's workout: the daily one, quiet after two weeks without a day done, and a total. */
export const challengeRowHTML = () => dailyRowHTML() + totalRowHTML();
function dailyRowHTML() {
  const x = now(); if (!x) return ''; const { c, ch, i, over, want, part, did } = x, last = ch.log.at(-1)?.d;
  if (!did && !over && Date.now() - (last ? Date.parse(`${last}T12:00:00`) : ch.startedAt) > 14 * 864e5) return '';
  const hurt = !did && !over && sore(c), sub = over ? 'All done. See how it went' : did ? 'Done for today' : ['baby', 'bones', 'seated'].includes(hurt) ? 'Waiting for now' : hurt ? `Waiting until your ${hurtLabel(hurt).toLowerCase()} is better` : X.counted(c) ? `${part ? `${part} of ` : ''}${said(c, want)}` : `Today: ${said(c, 1)}`;
  return `<button class="ex-row" onclick="${over || did || hurt || !X.counted(c) ? 'challengeGo()' : 'challengeDo()'}">${pic(c)}<span class="ex-row-main"><span class="ex-row-name">${c.name}, day ${over ? c.days : did ? i : i + 1}</span><span class="ex-row-sub">${sub}</span></span>${did || over ? '<span class="hiit-tick" role="img" aria-label="Done">✓</span>' : icon('chevron-right')}</button>`;
}
window.challengeGo = (tab = 'daily') => { _tab = TABS.some(([k]) => k === tab) ? tab : 'daily'; window.navigate('challenges'); rerender(); };

// ── ABOUT ONE, AND STARTING IT ──────────────────────────────────────────────
let _n = null;               // the number being asked for: { id, v }
const stepHTML = (c) => `<span class="pl-step" id="ch-step"><button aria-label="Fewer" onclick="challengeBest(-1)" ${_n.v <= 0 ? 'disabled' : ''}>−</button><b>${_n.v}${X.isHold(c) ? 's' : ''}</b><button aria-label="More" onclick="challengeBest(1)">+</button></span>`;
const COACH = { pullup: ['pullups', 'a first pull-up'], pushup: ['pushups', 'a first push-up'] };
function rampHTML(c, k) {
  const marks = [...new Set([0, Math.round(c.days / 3) - 1, Math.round((c.days * 2) / 3) - 1, c.days - 1])];
  return `<ul class="pg-miles">${marks.map((i) => `<li><span>Day ${i + 1}</span>${said(c, X.targetOf(c, i, k))}</li>`).join('')}</ul>${c.days > 10 ? '<p class="dim fs14">Every seventh day is an easier one.</p>' : ''}`;
}
function askHTML(c) {
  const has = bestOf(c), to = COACH[c.exId];
  return `<div class="pl-row ch-ask"><span><b>How ${X.isHold(c) ? 'long' : 'many'} can you do in one go?</b><small>${has && _n.v === has ? 'Your best so far' : 'A guess is fine. Every day is worked out from it'}</small></span>${stepHTML(c)}</div>
  ${_n.v > 0 ? `<h3 class="brief-h">In a day</h3>${rampHTML(c, X.scaleFor(c, _n.v))}` : `<p class="pg-say">This one needs at least one to begin with.${to ? ` The coach can take you to ${to[1]}.` : ''}</p>${to ? `<button class="btn btn-secondary w100" onclick="closeSheet('challenge');coachPick('${to[0]}')">Ask the coach</button>` : ''}`}`;
}
window.challengeBest = (by) => {
  const c = getChallenge(_n?.id); if (!c) return; const s = X.isHold(c) ? 5 : _n.v + (by < 0 ? -1 : 0) >= 30 ? 5 : 1;
  _n.v = Math.min(600, Math.max(0, _n.v + by * s)); cue('select'); const box = document.getElementById('ch-ask');
  if (box) { box.innerHTML = askHTML(c); const go = document.getElementById('ch-start'); if (go) go.disabled = !_n.v; } else document.getElementById('ch-step').outerHTML = stepHTML(c);
  (document.querySelector(`#ch-step button:${by < 0 ? 'first' : 'last'}-child:not(:disabled)`) || document.querySelector('#ch-step button:last-child'))?.focus({ preventScroll: true });
};
window.challengeOpen = (id) => {
  const c = getChallenge(id); if (!c) return; const x = now(), on = x?.c.id === id ? x : null, ex = c.exId && EXERCISES[c.exId], no = missing(c), hurt = sore(c);
  if (!on) _n = { id, v: bestOf(c) || X.usualBest(c) };
  const body = on ? `${X.counted(c) ? `<h3 class="brief-h">In a day</h3>${rampHTML(c, on.ch.k)}${on.over ? '' : `<div class="ch-acts"><button class="sec-link" onclick="challengeEase(-1)">Too much, make it easier</button><button class="sec-link" onclick="challengeEase(1)">Make it harder</button></div>`}` : ''}` : X.counted(c) ? `<div id="ch-ask">${askHTML(c)}</div>` : `<p class="pg-say">${said(c, 1)[0].toUpperCase() + said(c, 1).slice(1)}, on ${c.days} days. A day you miss waits, and what you log in the app counts by itself.</p>`;
  sheet({ id: 'challenge', title: c.name, width: 520, body: `<p class="pg-lead">${c.blurb}</p>
    ${no.length ? `<p class="pg-say pg-other">It needs ${no.map((i) => ITEM[i] || i).join(' and ')}, which is not on your list.</p>` : ''}${['baby', 'bones', 'seated'].includes(hurt) ? '<p class="pg-say pg-other">Better left for later: it is one of the moves your workouts leave out for now.</p>' : hurt ? `<p class="pg-say pg-other">It leans on your ${hurtLabel(hurt).toLowerCase()}, which hurts. Better to begin once that is over.</p>` : ''}
    ${body}${ex ? `<div class="ex-list">${exRowHTML({ id: c.exId, name: ex.name }, { right: 'How to' })}</div>` : ''}
    <p class="dim fs14 ch-earn">${c.exId ? 'Split a day into as many sets as you like. ' : ''}A day you miss waits for you. Finishing it earns the title “${c.reward}”.</p>${on && !on.over ? '<button class="quiet-danger" onclick="challengeQuit()">Stop this challenge</button>' : ''}`,
    foot: on ? '' : `<button class="btn btn-fire btn-lg w100" id="ch-start" onclick="challengeStart('${id}')">Start ${c.days} days</button>` });
};
window.challengeEase = (by) => { const x = now(); if (!x) return; const b = copy(); X.ease(x.ch, by); save(); window.closeSheet('challenge'); redraw(); toast(`Now ${said(x.c, X.targetOf(x.c, x.i, x.ch.k))} on day ${x.i + 1}`, { action: undoTo(b) }); };
const shelve = (after = null) => { const x = now(); if (x?.ch.log.length) state.challengesPast = [X.record(x.ch, x.c, Date.now(), after), ...past()].slice(0, 60); };
window.challengeStart = async (id) => {
  const c = getChallenge(id), x = now(); if (!c) return; const v = X.counted(c) ? (_n?.id === id ? _n.v : bestOf(c) || X.usualBest(c)) : null; if (v === 0) return;
  if (x && !x.over && x.i && !await sure(`Stop ${x.c.name}? You are ${plural(x.i, 'day')} in. They stay in your list.`, 'Start the new one')) return;
  const b = copy(); shelve(); window.closeSheet('challenge');
  state.challenge = { id, startedAt: Date.now(), best: v, k: X.scaleFor(c, v), log: [], part: null }; save(); cue('start');
  _tab = 'daily'; redraw(); window.scrollTo(0, 0);
  toast(`${c.name} started`, { action: undoTo(b) });
};
window.challengeQuit = () => { if (!state.challenge) return; const b = copy(); window.closeSheet('challenge'); shelve(); state.challenge = null; save(); redraw(); toast('Challenge stopped', { action: undoTo(b) }); };
window.challengeEnd = (ask = false) => { const x = now(); if (!x?.over) return; const b = copy(), v = ask && _n?.id === x.c.id && _n.v > 0 ? _n.v : null; shelve(v); state.challenge = null; save(); redraw(); toast(v && x.ch.best && v > x.ch.best ? `From ${x.ch.best} to ${said(x.c, v)}` : 'Kept in your list', { action: undoTo(b) }); };

// ── A DAY ───────────────────────────────────────────────────────────────────
function finished(b) {
  const x = now(), over = x?.over; save(); redraw(); cue(over ? 'achievement' : 'milestone'); document.querySelectorAll('.ch-dots i')[x.i - 1]?.classList.add('just-done');
  toast(over ? `${x.c.name} is done, all ${x.c.days} days` : `Day ${x.i} done`, { action: over ? { label: 'See it', fn: () => window.challengeGo() } : undoTo(b) });
}
window.challengeTick = () => { const x = now(); if (!x || x.did) return; const b = copy(); if (X.finishDay(x.ch, x.c, today())) finished(b); };
window.challengeYesterday = () => { const x = now(); if (!x || !X.yesterdayOpen(x.ch, x.c, today(), startDay(x.ch))) return; const b = copy(); if (X.finishDay(x.ch, x.c, X.dayBefore(today()))) finished(b); };
window.challengeUndo = () => { const x = now(); if (!x?.did) return; const b = copy(); x.ch.log = x.ch.log.filter((l) => l.d !== today()); save(); cue('select'); redraw(); toast('Taken back', { action: undoTo(b) }); };

let T = null, _iv = 0, _v = 0, _typed = false;    // a hold being timed: { t0, rang }; the next set's size
const secs = () => (T ? Math.max(0, Math.floor((Date.now() - T.t0) / 1000)) : 0);
function dayBody() {
  const { c, ch, want, part } = now(), s = ch.part?.s || [], hold = X.isHold(c), clock = hold && !_typed, u = c.unit;
  return `<div class="ch-day"><p class="ch-big" role="status"><b>${part}</b><span>of ${said(c, want)}</span></p><div class="pg-bar" role="progressbar" aria-label="Done today" aria-valuenow="${part}" aria-valuemin="0" aria-valuemax="${want}"><i style="width:${Math.min(100, (100 * part) / want)}%"></i></div>
    ${s.length ? `<div class="ch-sets">${s.map((n) => `<span class="tag">${n}</span>`).join('')}<button class="sec-link" onclick="challengeBack()" ${T ? 'disabled' : ''}>Undo last</button></div>` : `<p class="dim fs14 ch-note">${/per side/.test(u) ? 'The same on both sides each time. ' : ''}${hold ? 'One hold or several, it all adds up.' : 'Spread it over the day if you like. What you have done is kept.'}</p>`}
    ${clock ? `<p class="ch-clock" id="ch-clock">${mm(secs())}</p>` : `<div class="fd-step ch-step"><button aria-label="Fewer" onclick="challengeBy(-1)" ${_v <= 1 ? 'disabled' : ''}>−</button><b>${_v}<small>${hold ? 'seconds' : 'reps'}</small></b><button aria-label="More" onclick="challengeBy(1)">+</button></div>`}
    <div class="ch-acts">${hold ? `<button class="sec-link" onclick="challengeType()" ${T ? 'disabled' : ''}>${clock ? 'Type it instead' : 'Use the clock'}</button>` : ''}<button class="sec-link" onclick="challengeAll()" ${T ? 'disabled' : ''}>I have done it all</button></div></div>`;
}
const mm = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
const footText = () => (X.isHold(now().c) && !_typed ? (T ? 'Stop' : 'Start') : 'Add this set');
const nextSize = ({ c, ch, want, part }) => { const last = ch.part?.s.at(-1), left = want - part, step = X.isHold(c) ? 5 : 1; return Math.max(1, Math.min(left, last || Math.max(step, Math.round((ch.best || want) * 0.6 / step) * step))); };
function drawDay(focus) {
  const b = document.querySelector('#ch-do .modal-body'), x = now(); if (!b || !x) return; b.innerHTML = dayBody();
  const f = document.querySelector('#ch-do .sheet-foot .btn'); f.textContent = footText(); if (focus) (b.querySelector(focus) || f).focus({ preventScroll: true });
}
window.challengeDo = () => {
  const x = now(); if (!x || x.did || x.over || sore(x.c)) { window.challengeGo(); return; } if (!X.counted(x.c)) { window.challengeTick(); return; }
  T = null; _typed = false; _v = nextSize(x);
  sheet({ id: 'ch-do', title: `${x.c.name}, day ${x.i + 1}`, body: dayBody(), onClose: () => { if (T) stop(); redraw(); }, foot: `<button class="btn btn-fire btn-lg w100" onclick="challengeSet()">${footText()}</button>` });
};
function add(n) {
  const x = now(); if (!x || !(n > 0)) return; const b = copy(), full = X.addSet(x.ch, x.c, today(), n);
  if (full) { window.closeSheet('ch-do'); finished(b); return; }
  save(); cue('setDone'); _v = nextSize(now()); drawDay();
}
function stop() { const n = secs(); T = null; clearInterval(_iv); releaseWakeLock(); if (n) add(n); }
window.challengeSet = () => {
  const x = now(); if (!x) return; if (!X.isHold(x.c) || _typed) { add(_v); return; } if (T) { if (secs() < 1) { T = null; clearInterval(_iv); releaseWakeLock(); drawDay(); } else stop(); return; }
  // Three seconds to get into it, and the end of the day's amount rings once.
  T = { t0: Date.now() + 3000, left: x.want - x.part, rang: false, n: 9 }; acquireWakeLock(); clearInterval(_iv); drawDay();
  const tick = () => { const el = document.getElementById('ch-clock'); if (!T || !el) return; const w = T.t0 - Date.now(); if (w > 0) { const k = Math.ceil(w / 1000); if (k !== T.n) { T.n = k; cue('tick'); el.textContent = `Ready ${k}`; } return; }
    if (T.n !== 0) { T.n = 0; cue('go'); } const t = mm(secs()); if (el.textContent !== t) el.textContent = t; if (!T.rang && secs() >= T.left) { T.rang = true; cue('finish'); speak('That is today done. Go on if you can.'); el.classList.add('is-full'); } };
  _iv = setInterval(tick, 200); tick();
};
window.challengeBy = (by) => { const x = now(); if (!x) return; const s = X.isHold(x.c) ? 5 : 1; _v = Math.min(2000, Math.max(1, by > 0 && s === 5 && _v < 5 ? 5 : _v + by * s)); cue('select'); drawDay(`.ch-step button:${by < 0 ? 'first' : 'last'}-child:not(:disabled)`); };
window.challengeType = () => { _typed = !_typed; drawDay(); };
window.challengeBack = () => { const x = now(); if (!x?.ch.part) return; x.ch.part.s.pop(); if (!x.ch.part.s.length) x.ch.part = null; save(); cue('select'); _v = nextSize(now()); drawDay(); };
window.challengeAll = () => { window.closeSheet('ch-do'); window.challengeTick(); };

/** What a challenge asked of the muscles, for recovery: [{ date, sets: { id: n } }]. */
export function challengeLoads() {
  const l = [state.challenge, ...(state.challengesPast || []).slice(0, 5)].flatMap((ch) => { const c = getChallenge(ch?.id); if (!c?.exId || !Array.isArray(ch.log)) return []; const one = Math.max(1, (Number(ch.best) || X.usualBest(c)) * 0.75); return ch.log.slice(-6).filter((x) => x?.d).map((x) => ({ date: x.d, sets: { [c.exId]: Math.min(8, (Number(x.n) || 0) / one) * 0.7 } })); });
  return l;
}
