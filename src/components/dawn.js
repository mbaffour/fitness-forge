// ═══════════════════════════════════════════
//   FITNESS FORGE — Fasting from dawn to sunset
//   `dawnOpen()`: which days, the times, and how to train through them. Then a
//   clock on Fasting, a line on Today and Log, and a word before anything hard.
//   A day without is one tap, never asks why and is never counted against
//   anyone; it gives no XP and is no record. The sums are in engine/dawn.js.
// ═══════════════════════════════════════════

import { state, putDawn, dawnOn, fastWaits, noLowDays, localDateStr } from '../store.js';
import { MAX_DAYS, SOURCES, cleanDawn, timesOf, dawnNow, counted, plus, between } from '../engine/dawn.js';
import { icon, sheet, toast, clockWord, spanWord, tickMask } from './ui.js';
import { cue } from './feedback.js';

const R = 108, C = 2 * Math.PI * R, today = () => localDateStr(new Date()), again = () => window.refreshCurrentPage?.();
const now = () => (dawnOn() ? dawnNow(state.dawn, Date.now()) : null), noon = (d) => new Date(`${d}T12:00`);
const long = (d) => noon(d).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }), word = (t) => clockWord(t);
const at = (t) => `${localDateStr(new Date(t)) === today() ? '' : 'tomorrow '}at ${word(t)}`;
const undo = (fn) => ({ action: { label: 'Undo', fn: () => { fn(); again(); } } });

// ── THE CLOCK, ON FASTING ───────────────────────────────────────────────────
/** What the ring shows now, or null when there is nothing to count down to. */
export function dawnRing() {
  const x = now(); if (!x || !['fasting', 'open'].includes(x.state) || !x.until) return null;
  const since = x.since || (timesOf(state.dawn, plus(x.today, -1))?.sunset ?? x.sunset - 864e5), left = Math.max(0, x.until - Date.now());
  return { key: `${x.state}${x.until}`, big: spanWord(Math.ceil(left / 6e4)), part: Math.min(1, Math.max(0, 1 - left / (x.until - since))), x };
}
/** In place of the other fasts while the days are on, and once after them; '' when there are none. */
export function dawnPageHTML() {
  const x = now(), v = state.dawn; if (!x || x.state === 'before') return '';
  if (x.state === 'over') { const c = counted(v, x.today); return `<section class="card fa-idle" id="dawn"><h2 class="ex-row-name">Your ${c.past} days are over</h2><p class="fa-last">${c.off ? `You left out ${c.off}. They stay marked below for as long as you like.` : 'Weights go up again from your next workout. Give it a week or two to feel like before.'}</p>${gridHTML()}<button class="btn btn-secondary btn-lg w100" onclick="dawnEnd()">Put it away</button></section>`; }
  const r = dawnRing(), off = x.state === 'off', fast = x.state === 'fasting';
  const head = off ? 'Not fasting today' : fast ? `Until sunset, ${at(x.until)}` : x.until ? `Until dawn, ${at(x.until)}` : x.day === x.of ? 'That was the last day' : 'Not fasting tomorrow';
  return `<section class="card fa-run" id="dawn" data-dawn="${r?.key || ''}">${r ? `<div class="fa-ring"><svg viewBox="0 0 240 240" aria-hidden="true">${tickMask('fa-ticks')}<g mask="url(#fa-ticks)"><circle cx="120" cy="120" r="${R}" class="it-track"/><circle cx="120" cy="120" r="${R}" class="fa-arc${fast ? '' : ' is-open'}" transform="rotate(-90 120 120)" style="stroke-dasharray:${C.toFixed(1)};stroke-dashoffset:${(C * (1 - r.part)).toFixed(1)}"/></g></svg>
    <div class="it-center" role="timer"><b class="big-n" id="fa-n">${r.big}</b><span>${fast ? 'left' : 'to eat and drink'}</span></div></div>` : ''}
  <h2>${head}</h2><p>Day ${x.day} of ${x.of}. Dawn ${word(x.dawn)}, sunset ${word(x.sunset)}.</p>
  <button class="btn btn-secondary btn-lg w100" onclick="dawnSkip('${x.today}')">${off ? 'I am fasting today' : 'Not fasting today'}</button>
  <div class="fa-links"><button class="sec-link" onclick="dawnTimes()">Put today’s times right</button><button class="sec-link" onclick="dawnOpen()">Change</button></div>${gridHTML()}
  ${Object.keys(v.t).includes(x.today) ? '' : '<p class="dim fs13">These times are worked out from the days you typed in and can be a few minutes off. Go by your own timetable.</p>'}</section>`;
}
const gridHTML = () => { const v = state.dawn, t = today(), lead = (noon(v.from).getDay() + 6) % 7; return `<div class="dawn-days"><h3 class="brief-h">Your days</h3><p class="dim fs14">Tap one you did not fast.</p><div class="hb-weeks" role="group" aria-label="Your days">${'<span></span>'.repeat(lead)}${Array.from({ length: between(v.from, v.to) + 1 }, (_, i) => { const d = plus(v.from, i), off = v.skip.includes(d); return `<button class="hb-day dawn-d${off ? ' is-off' : d < t ? ' is-past' : ''}${d === t ? ' is-now' : ''}" aria-label="${long(d)}${off ? ', not fasted' : ''}" aria-pressed="${off}" onclick="dawnSkip('${d}')">${noon(d).getDate()}</button>`; }).join('')}</div></div>`; };
window.dawnSkip = (d) => {
  const v = state.dawn; if (!v || d < v.from || d > v.to) return; const off = v.skip.includes(d), back = putDawn({ ...v, skip: off ? v.skip.filter((x) => x !== d) : [...v.skip, d] });
  cue('select'); again(); [...document.querySelectorAll('.dawn-d')].at(between(v.from, d))?.focus({ preventScroll: true });
  toast(d === today() ? (off ? 'Fasting today' : 'Not fasting today. Eat and drink as you need') : `${long(d)} ${off ? 'fasted' : 'left out'}`, undo(back));
};
window.dawnEnd = () => { const back = putDawn(null); cue('select'); again(); toast('Put away', undo(back)); };

// ── A LINE ELSEWHERE ────────────────────────────────────────────────────────
/** On Today: in the card of a workout still to do (`due`, `inside`), else on its own. */
export function dawnTodayHTML(due, inside = false) {
  const x = now(); clearTimeout(window._dawnTurn); if (!x || !['fasting', 'open', 'off'].includes(x.state)) return '';
  // The line turns by itself at dawn and at sunset.
  if (x.until && x.until - Date.now() < 18 * 36e5) window._dawnTurn = setTimeout(() => { if (document.querySelector('#page-dashboard.active') && !document.querySelector('.modal-overlay')) again(); }, x.until - Date.now() + 1000);
  const head = x.state === 'off' ? 'Not fasting today' : x.state === 'fasting' ? `Fasting until ${word(x.until)}` : x.until ? `Eat and drink until ${word(x.until)}` : x.day === x.of ? 'That was the last day' : 'Not fasting tomorrow';
  const say = !due || x.state === 'off' ? '' : x.state === 'fasting' ? ' Train once you have eaten, or gently in the last hour before.' : Date.now() > x.sunset ? ' A good time to train, once you have eaten.' : '';
  if (inside) return `<p class="easy-note dawn-in" id="dawn-today"><b>${head}.</b>${say} <button class="sec-link" aria-label="Open fasting" onclick="navigate('fasting')">Day ${x.day} of ${x.of}</button></p>`;
  return `<section class="card hu-card" id="dawn-today"><div><b>${head}</b><p>Day ${x.day} of ${x.of}.${say}</p></div><div class="hu-acts"><button class="btn btn-secondary btn-sm" aria-label="Open fasting" onclick="navigate('fasting')">Open</button></div></section>`;
}
/** The row on Log for a day within them, or null. */
export function dawnLine(d) {
  const v = state.dawn, t = dawnOn() && timesOf(v, d); if (!t) return null; const off = v.skip.includes(d), r = d === today() && !off ? dawnRing() : null, from = `${word(t.dawn)} to ${word(t.sunset)}`;
  return { name: 'Fast', sub: off ? '' : r?.x.state === 'open' ? (Date.now() < t.dawn ? `Starts ${word(t.dawn)}` : r.x.until ? `Eat and drink until ${word(r.x.until)}` : from) : from, val: off ? 'Not fasting' : r?.x.state === 'fasting' ? `${r.big} left` : spanWord((t.sunset - t.dawn) / 6e4), call: "navigate('fasting')" };
}
/** Before something that makes someone sweat, while they cannot drink. [icon, sentence] or null. */
export const dawnWarn = (hard = false) => { const x = now(); return x?.state !== 'fasting' ? null : ['droplet', `Nothing to drink until ${word(x.until)}. ${hard ? 'All-out work is better left until you have eaten and drunk.' : 'Keep it lighter and shorter than usual.'} Stop if you feel lightheaded, dizzy or weak, or cramp.`]; };
/** Which meal it is, on one of these days: the one before dawn, or the one at sunset. */
export const dawnMeal = () => { const x = now(), t = Date.now(); return !x?.dawn || x.state === 'off' ? '' : t > x.dawn - 3 * 36e5 && t < x.dawn + 18e5 ? 'Breakfast' : t > x.sunset - 9e5 && t < x.sunset + 3 * 36e5 ? 'Dinner' : ''; };
/** For the page of fasts, before the first day or for someone who has none. */
export const dawnLinkHTML = () => { const x = now(); return x?.state === 'before' ? `<button class="set-link" onclick="dawnOpen()">Dawn to sunset, from ${long(state.dawn.from)}</button>` : '<button class="set-link" onclick="dawnOpen()">From dawn to sunset, as in Ramadan</button>'; };

// ── SETTING IT UP ───────────────────────────────────────────────────────────
const HOW = [['hold', 'Keep what I have', 'The same weights as now, none of them going up. They go on rising afterwards.'], ['less', 'Do less', 'The same weights, with fewer sets in each workout.'], ['same', 'As planned', 'Nothing changes. Ease off on a day that does not feel right.']];
let _how = 'hold';
const two = (n) => String(n).padStart(2, '0'), hm = (t) => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; }, mins = (s) => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : NaN; };
const time = (id, label, t) => `<label class="pa-f"><span>${label}</span><input class="input" type="time" id="${id}" value="${t ? hm(t) : ''}"></label>`;
const bad = (t, id) => { document.getElementById('dawn-bad').textContent = t; document.getElementById(id)?.focus(); cue('error'); };
const howHTML = () => `<div class="snd-chips" role="group" aria-label="Training on these days">${HOW.map(([k, n]) => `<button class="seg-btn${_how === k ? ' active' : ''}" aria-pressed="${_how === k}" onclick="dawnHow('${k}')">${n}</button>`).join('')}</div><p class="dim fs14">${HOW.find(([k]) => k === _how)[2]}</p>`;
window.dawnHow = (k) => { if (!HOW.some(([x]) => x === k)) return; _how = k; cue('select'); const el = document.getElementById('dawn-how'); if (el) { el.innerHTML = howHTML(); el.querySelector('.active').focus({ preventScroll: true }); } };
window.dawnOpen = () => {
  if (['young', 'baby'].includes(noLowDays()) || fastWaits()) return window.navigate('fasting');
  const v = state.dawn && state.dawn.to >= today() ? state.dawn : null, from = v?.from || plus(today(), 1), to = v?.to || plus(from, 29), a = v && timesOf(v, v.from), b = v && timesOf(v, v.to); _how = v?.how || 'hold';
  sheet({ id: 'dawn-set', title: 'From dawn to sunset', body: `<p class="dim">For Ramadan, or any other days. Take the times from the timetable you go by.</p>
    <div class="pa-form dy-pair"><label class="pa-f"><span>First day</span><input class="input" type="date" id="dw-from" value="${from}"></label><label class="pa-f"><span>Last day</span><input class="input" type="date" id="dw-to" value="${to}"></label></div>
    <h3 class="brief-h">On the first day</h3><div class="pa-form dy-pair">${time('dw-a0', 'Dawn', a?.dawn)}${time('dw-a1', 'Sunset', a?.sunset)}</div>
    <h3 class="brief-h">On the last day</h3><div class="pa-form dy-pair">${time('dw-b0', 'Dawn', b?.dawn)}${time('dw-b1', 'Sunset', b?.sunset)}</div>
    <p class="dim fs14">The days between are worked out. You can put any of them right on its day.</p><p class="pa-bad" id="dawn-bad" role="alert"></p>
    <h3 class="brief-h">Your workouts</h3><div id="dawn-how">${howHTML()}</div>
    <h3 class="brief-h">Training on these days</h3><ul class="gc-list"><li>Heavy sets go best in the evening, once you have eaten. In two small trials, men who lifted then got a little stronger over the month. Those who lifted before sunset kept what they had.</li><li>Or go in the last hour before sunset, so that water and food are near.</li><li>Gentle walks and runs, and more rest days than usual.</li><li>Drink plenty between sunset and dawn, and go easy on coffee and salt. Have protein at both meals.</li></ul>
    ${noLowDays() === 'light' ? '<p class="bb-stop">You are light for your height. Eat enough in the evening, and see a doctor if you keep losing weight.</p>' : ''}
    <p class="bb-stop"><b>Stop</b> if you feel lightheaded, dizzy or weak, or cramp. <b>Ask a doctor first</b> if you are ill, pregnant, breastfeeding, have diabetes or take medicine every day.</p>
    <details class="bb-src"><summary><b>Where this comes from</b>${icon('chevron-right')}</summary><ul class="gc-list gc-src">${SOURCES.map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${n} ↗</a></li>`).join('')}</ul><p class="dim fs14">How much to hold back is a judgement this app makes. No doctor has checked it.</p></details>
    ${v ? '<button class="sec-link quiet-danger" onclick="dawnOff()">Turn it off</button>' : ''}`, foot: '<button class="btn btn-fire btn-lg w100" onclick="dawnSave()">Save</button>' });
};
window.dawnSave = () => {
  const val = (id) => document.getElementById(id).value, from = val('dw-from'), to = val('dw-to') || from, a = [mins(val('dw-a0')), mins(val('dw-a1'))], b0 = [mins(val('dw-b0')), mins(val('dw-b1'))], b = b0.every(Number.isNaN) ? a : b0;
  if (!from) return bad('Pick the first day.', 'dw-from'); if (to < from) return bad('The last day is before the first.', 'dw-to'); if (to < today()) return bad('Those days are over.', 'dw-to');
  if (between(from, to) >= MAX_DAYS) return bad(`${MAX_DAYS} days at most.`, 'dw-to');
  for (const [l, id, w] of [[a, 'dw-a', 'first'], [b, 'dw-b', 'last']]) { if (Number.isNaN(l[0])) return bad(`When is dawn on the ${w} day?`, `${id}0`); if (Number.isNaN(l[1])) return bad(`When is sunset on the ${w} day?`, `${id}1`); if (l[1] - l[0] < 240) return bad('Sunset has to come at least four hours after dawn. Check AM and PM.', `${id}1`); }
  // What was put right in between still holds, when it is the same stretch of days.
  const was = state.dawn, mid = was && was.to >= today() ? Object.fromEntries(Object.entries(was.t).filter(([d]) => d !== was.from && d !== was.to && d > from && d < to)) : {};
  const next = cleanDawn({ from, to, t: { ...mid, [from]: a, [to]: from === to ? a : b }, skip: was?.skip, how: _how }); if (!next) return bad('Check the days and the times.', 'dw-from');
  const back = putDawn(next); window.closeSheet('dawn-set'); cue('select'); again(); toast(from > today() ? `Set for ${long(from)}` : 'Saved', undo(back));
};
window.dawnOff = () => { const back = putDawn(null); window.closeSheet('dawn-set'); cue('select'); again(); toast('Turned off. Your plan goes on as before', undo(back)); };
window.dawnTimes = () => { const t = state.dawn && timesOf(state.dawn, today()); if (!t) return; sheet({ id: 'dawn-day', title: 'Today’s times', width: 420, body: `<div class="pa-form dy-pair">${time('dw-t0', 'Dawn', t.dawn)}${time('dw-t1', 'Sunset', t.sunset)}</div><p class="dim fs14">The days around it move with them.</p><p class="pa-bad" id="dawn-bad" role="alert"></p>`, foot: '<button class="btn btn-fire btn-lg w100" onclick="dawnTimesSave()">Save</button>' }); };
window.dawnTimesSave = () => {
  const t = [mins(document.getElementById('dw-t0').value), mins(document.getElementById('dw-t1').value)], v = state.dawn; if (!v) return;
  if (t.some(Number.isNaN)) return bad('Both times are needed.', Number.isNaN(t[0]) ? 'dw-t0' : 'dw-t1'); if (t[1] - t[0] < 240) return bad('Sunset has to come at least four hours after dawn. Check AM and PM.', 'dw-t1');
  const back = putDawn({ ...v, t: { ...v.t, [today()]: t } }); window.closeSheet('dawn-day'); cue('select'); again(); toast('Times changed', undo(back));
};
