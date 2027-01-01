// ═══════════════════════════════════════════
//   FITNESS FORGE — Periods
//   `cycleOpen(day)`: one sheet to write down when one starts and ends, and to
//   see how the last ones went beside training. Off until someone writes one
//   down. It changes no plan, is on no picture to share and in no reminder.
//   The sums are in engine/cycle.js.
// ═══════════════════════════════════════════

import { state, putCycle, localDateStr, babyNow } from '../store.js';
import { SOURCES, cycleNow, seeSomeone, inOne, started, ended, between, split } from '../engine/cycle.js';
import { pastList } from '../engine/past.js';
import { icon, sheet, toast, dayWord, sure } from './ui.js';
import { cue } from './feedback.js';

const today = () => localDateStr(), again = () => window.refreshCurrentPage?.(), C = () => state.cycle;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, short = (d, year = false) => new Date(`${d}T12:00`).toLocaleDateString([], { month: 'short', day: 'numeric', ...(year || d.slice(0, 4) !== today().slice(0, 4) && between(d, today()) > 183 ? { year: 'numeric' } : {}) });
const keyOf = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : Number.isFinite(Date.parse(d)) ? localDateStr(new Date(d)) : ''), low = (t) => t.replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase());
const range = (n) => `${short(n.from)} to ${short(n.to)}`;
/** Pregnant: nothing is counted or said, and what was written down is kept. */
const waits = () => !!babyNow()?.pre;

/** For a row in Settings. */
export const cycleWords = () => { const x = C() && !waits() ? cycleNow(C(), today()) : null; return !C() ? 'Off' : !x ? 'Waiting' : x.on ? `Period, day ${x.day}` : x.day <= 90 ? `Day ${x.day}` : 'On'; };
/** What a day on Log says of it, or null for someone who does not keep it. */
export function cycleLine(d) {
  if (!C() || waits()) return null; const p = inOne(C(), d), x = cycleNow(C(), d);
  return p ? { val: `Day ${between(p.from, d) + 1}`, sub: '' } : { val: '', sub: !x ? '' : x.next && d === today() ? `Next one about ${range(x.next)}` : x.day <= 60 ? `Day ${x.day} of this cycle` : '' };
}
const NOTE = {
  missed: ['Three in a row have not come', 'It can have many causes: pregnancy, stress, losing weight quickly, a lot of training, some contraception. Most of the time it is nothing to worry about, but see a doctor about it.'],
  long: ['Longer than seven days', 'Periods that last over a week can be a sign of heavy periods. If yours affect your life, or have been like this for some time, see a doctor.'],
  often: ['Less than 21 days apart', 'Most come every 21 to 35 days. A change does not have to mean that something is wrong, but have it looked at.'],
  rare: ['More than 35 days apart', 'Most come every 21 to 35 days. A change does not have to mean that something is wrong, but have it looked at.'],
};
/** One line on Log, once for each time: three missed is easy not to notice. */
export function cycleNoteHTML() {
  const c = C(); if (!c || waits() || state.profile?.baby || c.told === c.log[0].from || seeSomeone(c, today()) !== 'missed') return '';
  return `<p class="lg-miss" id="cy-note">No period since ${short(c.log[0].from)}. <button class="sec-link" onclick="cycleOpen()">What that can mean</button> <button class="sec-link" onclick="cycleHush()">Got it</button></p>`;
}
window.cycleHush = () => { if (!C()) return; putCycle({ ...C(), told: C().log[0].from }); cue('select'); again(); };

// The last six, each a line as long as it was, with the days trained in it.
function barsHTML(c) {
  const t = today(), l = c.log.slice(0, 6), days = new Set([...(state.workoutLog || []).filter((x) => x?.date && x.type !== 'rest').map((x) => keyOf(x.date)), ...pastList(state).map((x) => localDateStr(new Date(x.t)))]);
  const rows = l.map((p, i) => { const n = i ? between(p.from, l[i - 1].from) : between(p.from, t) + 1; return { p, n: Math.min(n, 60), long: n > 60, now: !i, bleed: p.to ? between(p.from, p.to) + 1 : !i && inOne(c, t) ? Math.min(n, 14) : 1 }; }), max = Math.max(28, ...rows.map((r) => r.n));
  return `<h3 class="brief-h">The last ${rows.length === 1 ? 'one' : rows.length}</h3><div class="cy-bars">${rows.map((r) => {
    const w = 300 / max, seen = Array.from({ length: r.n }, (_, k) => { const d = new Date(`${r.p.from}T12:00`); d.setDate(d.getDate() + k); return days.has(localDateStr(d)) ? k : -1; }).filter((k) => k >= 0), say = `${short(r.p.from, true)}: ${r.p.to ? `${plural(r.bleed, 'day')} of bleeding, ` : ''}${r.now ? `day ${r.n} so far` : `${r.long ? 'over ' : ''}${plural(r.n, 'day')} to the next`}, trained on ${plural(seen.length, 'day')}`;
    return `<button class="cy-row" onclick="cycleEdit('${r.p.from}')"><span class="sr-only">${say}. Change it</span><span class="cy-d" aria-hidden="true">${short(r.p.from)}</span><svg viewBox="0 0 300 22" preserveAspectRatio="none" aria-hidden="true"><rect class="cy-all" width="${(r.n * w).toFixed(1)}" height="12" rx="4"/><rect class="cy-per" width="${(r.bleed * w).toFixed(1)}" height="12" rx="4"/>${seen.map((k) => `<rect class="cy-tr" x="${((k + 0.5) * w - 1.5).toFixed(1)}" y="17" width="3" height="5"/>`).join('')}</svg><span class="cy-n" aria-hidden="true">${r.now ? `day ${r.long ? '60+' : r.n}` : `${r.long ? '60+' : r.n} days`}</span></button>`; }).join('')}</div>
  <p class="cy-key" aria-hidden="true"><span><i class="is-per"></i>Period</span><span><i class="is-tr"></i>Trained</span></p>`;
}
// How often a workout was said to be too much, in one and outside it. Only said
// once there are enough of both, and never as a rule.
function feltHTML(c) {
  const l = (state.sessions || []).filter((s) => s?.date && [-1, 0, 1].includes(s.feel?.load)).map((s) => [keyOf(s.date), s.feel.load === 1]), n = split(c, l.map((x) => x[0])), m = split(c, l.filter((x) => x[1]).map((x) => x[0]));
  return n.in < 5 || n.out < 10 ? '' : `<p class="fs14 cy-felt">You said a workout was too much ${m.in} of ${n.in} times during a period, and ${m.out} of ${n.out} times on other days.</p>`;
}
const srcHTML = () => `<details class="bb-src"><summary><b>Training and your cycle</b>${icon('chevron-right')}</summary><p class="fs14">A review of the research found it too early to say that the cycle changes strength, or what you gain from lifting, and the studies were uneven. So your plan is not changed by this. If today is a bad day, make it shorter. If it hurts, gentle movement such as walking, swimming, cycling or yoga is worth a try, and a doctor if painkillers do not help or it is worse than usual.</p><ul class="gc-list gc-src">${SOURCES.map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${n} ↗</a></li>`).join('')}</ul></details>`;
const dates = (p = {}) => `<div class="pa-form dy-pair" oninput="document.getElementById('cy-bad').textContent = ''"><label class="pa-f"><span>First day</span><input class="input" id="cy-from" type="date" min="1990-01-01" max="${today()}" value="${p.from || ''}"></label><label class="pa-f"><span>Last day, if over</span><input class="input" id="cy-to" type="date" min="1990-01-01" max="${today()}" value="${p.to || ''}"></label></div><p id="cy-bad" class="fd-bad" role="alert"></p>`;

let D = null;   // the day being written for
const on = () => (D === today() ? 'today' : `on ${short(D)}`);
function body() {
  const c = C(), x = c && cycleNow(c, today()), see = c && !state.profile?.baby ? NOTE[seeSomeone(c, today())] : null;
  if (waits()) return '<p class="dim">Not counted while you are pregnant. What you wrote down is kept.</p>';
  if (!c) return `<p class="dim">Write down when a period starts and ends, see how long your cycle usually is, and how it goes beside your training. When did your last one start?</p><div class="cy-first">${dates()}</div><p class="dim fs14">It stays on this device and in your own backup. It is in no picture you share and no reminder. To stop, take it off here.</p>${srcHTML()}`;
  return `<div class="cy-top"><b class="big-n">Day ${x.day}</b><span>${x.on ? 'of your period' : x.next ? `Next one about ${range(x.next)}` : 'since the last one started'}</span></div>
  ${x.usual ? `<p class="dim fs14">Usually ${x.usual} days apart${x.bleed ? `, ${plural(x.bleed, 'day')} long` : ''}.${x.uneven ? ` They went from ${x.lo} to ${x.hi} days, too uneven to guess the next.` : ''}</p>` : x.on ? '' : '<p class="dim fs14">After three cycles it can say about when the next one comes.</p>'}
  ${see ? `<div class="bb-stop cy-see"><b>${see[0]}</b><br>${see[1]}</div>` : ''}
  ${barsHTML(c)}${feltHTML(c)}
  <button class="btn btn-secondary w100" onclick="cycleEdit()">${icon('plus')} Add an earlier one</button>
  <div class="snd-row"><div><div class="snd-name">Guess the next one</div><div class="snd-note">From your own last cycles. Never use it to avoid or plan a pregnancy.</div></div><button class="switch" role="switch" aria-checked="${c.guess}" aria-label="Guess the next one" onclick="cycleGuess()"><i></i></button></div>
  ${srcHTML()}
  <button class="quiet-danger" onclick="cycleOff()">Stop, and delete what I wrote down</button>`;
}
const isOn = () => { const p = C() && inOne(C(), D); return !!p && !p.to; };
const inPast = () => { const p = C() && inOne(C(), D); return !!p?.to; };
const foot = () => (waits() ? '<button class="btn btn-secondary btn-lg w100" onclick="closeSheet(\'cycle\')">Close</button>' : !C() ? '<button class="btn btn-fire btn-lg w100" onclick="cycleFirst()">Save</button>' : inPast() ? `<button class="btn btn-secondary btn-lg w100" onclick="cycleEdit('${inOne(C(), D).from}')">Change these days</button>` : `<button class="btn btn-fire btn-lg w100" onclick="cycleMark()">${isOn() ? `${D === today() ? 'Today' : short(D)} was the last day` : `It started ${on()}`}</button>`);
const draw = () => { const el = document.querySelector('#cycle'); if (!el) return; const b = el.querySelector('.modal-body'), y = b.scrollTop, at = document.activeElement?.getAttribute?.('onclick'); b.innerHTML = body(); b.scrollTop = y; el.querySelector('.sheet-foot').innerHTML = foot(); [...el.querySelectorAll('button')].find((q) => q.getAttribute('onclick') === at)?.focus({ preventScroll: true }); };
window.cycleOpen = (d = null) => { D = /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today() ? d : today(); sheet({ id: 'cycle', title: 'Period', width: 520, body: body(), foot: foot(), onClose: () => { D = null; } }); };
// Every change, with the way back.
function set(next, say) { const undo = putCycle(next); cue('select'); again(); draw(); toast(say, { action: { label: 'Undo', fn: () => { undo(); again(); draw(); } } }); }
window.cycleMark = () => { if (!D || !C()) return; const d = D; if (isOn()) set(ended(C(), d), 'Written down'); else if (!inOne(C(), d)) set(started(C(), d), d === today() ? 'Day 1 today' : `Started ${low(dayWord(d))}`); if (document.getElementById('cycle')) window.closeSheet('cycle'); };
window.cycleGuess = () => { const c = C(); if (!c) return; putCycle({ ...c, guess: !c.guess }); cue('select'); again(); draw(); };
window.cycleOff = async () => { if (!C() || !await sure('Stop, and delete every period you wrote down? Nothing else changes.', 'Delete')) return; window.closeSheet('cycle'); set(null, 'Deleted'); };

// What was typed: { from, to } or null, with the reason under the fields.
function read(not = null) {
  const v = (id) => document.getElementById(id)?.value || '', from = v('cy-from'), to = v('cy-to'), no = (id, t) => { document.getElementById('cy-bad').textContent = t; document.getElementById(id)?.focus(); return null; };
  if (!from || from > today() || from < '1990-01-01') return no('cy-from', 'Pick its first day, up to today.');
  if (to && (to < from || to > today())) return no('cy-to', 'The last day comes after the first, up to today.');
  if (to && between(from, to) >= 30) return no('cy-to', 'That is over thirty days. Check the two days.');
  if ((C()?.log || []).some((p) => p.from !== not && p.from <= (to || from) && (p.to || p.from) >= from)) return no('cy-from', 'There is one on these days already. Tap it to change it.');
  return { from, ...(to ? { to } : {}) };
}
window.cycleFirst = () => { const x = read(); if (!x) return; set({ guess: true, log: [x] }, 'Saved. You find it on Log'); };
let E = null;   // the one being changed: its first day, or '' for another one
window.cycleEdit = (from = '') => {
  const p = C()?.log.find((x) => x.from === from); if (!C() || (from && !p)) return; E = from;
  sheet({ id: 'cy-edit', title: p ? `Started ${short(p.from)}` : 'An earlier one', width: 420, body: `${dates(p)}${p ? '<button class="quiet-danger" onclick="cycleDrop()">Delete this one</button>' : ''}`, foot: '<button class="btn btn-fire btn-lg w100" onclick="cycleSave()">Save</button>', onClose: () => { E = null; } });
};
window.cycleSave = () => { if (E == null || !C()) return; const x = read(E || null); if (!x) return; const e = E; window.closeSheet('cy-edit'); set({ ...C(), log: [...C().log.filter((p) => p.from !== e), x] }, 'Saved'); };
window.cycleDrop = () => { if (!E || !C()) return; const e = E, log = C().log.filter((p) => p.from !== e); window.closeSheet('cy-edit'); if (!log.length) window.closeSheet('cycle'); set(log.length ? { ...C(), log } : null, 'Deleted'); };
