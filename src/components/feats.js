// ═══════════════════════════════════════════
//   FITNESS FORGE — Challenges for right now, and big totals
//   Train → Challenges: the lists, the sheet one is started from, the full
//   screen that runs it (#feat-on), and the totals that fill from the log. The
//   rules are engine/feats.js; one that is done is kept as an ordinary workout.
// ═══════════════════════════════════════════
import { clockAt } from '../engine/zones.js';
import { state, cleanText, everyCardio, everyMove, everySession, save, saveOk, logSession, updateStreak, localDateStr, distUnitLabel, swimUnit, waterSay, climbSay, weightUnitLabel, formatWeight, getOwnedItems } from '../store.js';
import { EXERCISES, EQUIP_ITEMS, cardioOf, hurtOf, ownPrefOf, isStretch, isTimedMove, targetsOf, parentOf } from '../data/exercises.js';
import { FEATS, TOTALS, getChallenge, getFeat, getTotal, ownFeats } from '../data/challenges.js';
import * as F from '../engine/feats.js';
import { asSets } from '../engine/games.js';
import { cleanPast } from '../engine/challenge.js';
import { kindOf, climbOf } from '../engine/past.js';
import { likeOf } from '../engine/graphs.js';
import { hurtLabel, isOut } from '../engine/hurts.js';
import { babyHardHTML } from './baby.js';
import { healthHardHTML } from './health.js';
import { _internals } from '../engine/gamify.js';
import { fmtTime } from '../engine/project500.js';
import { exRowHTML, perHand } from './session-view.js';
import { computeSessionVolume } from '../engine/overload.js';
import { exThumbHTML } from './modal.js';
import { loopHTML } from './games.js';
import { roundHTML } from './fun.js';
import { sheet, sure, toast, icon, announce } from './ui.js';
import { cue, speak, acquireWakeLock, releaseWakeLock } from './feedback.js';

const KEY = 'fitness_forge_active_feat', today = () => localDateStr(), { collectDays, isActive } = _internals;
const ROPE = 'fx_Rope_Jumping';      // timed, and the opposite of holding still
const esc = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const nameOf = (id) => EXERCISES[id]?.name || id, plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const ITEM = Object.fromEntries(EQUIP_ITEMS.map((i) => [i.id, i.label.toLowerCase()]));
const play = () => (state.play ||= {});
const bests = () => (play().feats ||= {}), best = (f, lv) => bests()[F.keyOf(f, lv)] || null;
const redraw = () => window.refreshCurrentPage?.();
const rounds = (f, v) => { const [r, n] = F.roundsIn(f, v); return !r ? plural(n, 'rep') : `${plural(r, 'round')}${n ? ` + ${n}` : ''}`; };
/** An amount of a move, and what is in the hands. */
export const amountSay = (n, unit) => (unit === 'm' ? `${n.toLocaleString()} m` : unit === 's' ? (n % 60 || !n ? `${n} sec` : `${n / 60} min`) : n.toLocaleString());
const withWeight = (id, w) => (w ? `${formatWeight(w)}${perHand(EXERCISES[id]) ? ' a hand' : ''}` : '');
const score = (f, v) => (F.unitOf(f) === 'rounds' ? rounds(f, v) : F.unitOf(f) === 'time' ? fmtTime(v) : plural(v, F.unitOf(f) === 'minutes' ? 'minute' : 'rep'));
const pic = (id) => exThumbHTML({ ...EXERCISES[id], id });
let _lv = null; const levelNow = () => _lv || (state.profile?.level === 'beginner' ? 'easy' : 'std');

// What stands in the way of one: kit that is not here, something sore, a move never wanted.
function against(f, own = new Set(getOwnedItems())) {
  const ids = F.movesOf(f); if (ids.some((id) => !EXERCISES[id])) return 'Has an exercise you deleted'; const kit = [...new Set(ids.flatMap((id) => EXERCISES[id]?.requires || []))].filter((i) => !own.has(i)); if (kit.length) return `Needs ${kit.map((i) => ITEM[i] || i).join(' and ')}`;
  if (state.profile?.baby) return 'All out, so not for now'; const sore = ids.map(hurtOf).find(Boolean); if (sore === 'seated') return 'Not one for a chair'; if (sore === 'bones') return 'Has a move your bones are better without'; if (isOut(sore)) return `Not one with ${sore === 'arm' ? 'an arm' : 'a leg'} out of action`; if (sore) return `Leans on your ${hurtLabel(sore).toLowerCase()}, which hurts`;
  const no = ids.find((id) => ownPrefOf(id) === 'never'); return no ? `Has ${nameOf(no)}, which you never want` : '';
}

// Over 60 a pick of the day does not jump; they are all still on the list.
const HOPS = /jump|burpee|hop|high knee|skater|star|mountain/i, calm = (l) => { const c = state.profile?.age >= 60 ? l.filter((f) => !F.movesOf(f).some((id) => HOPS.test(nameOf(id)))) : l; return c.length ? c : l; };

// ── THE LIST ────────────────────────────────────────────────────────────────
const KINDS = [['time', 'Against the clock', 'Get through it, then beat your time'], ['amrap', 'As much as you can', 'The clock is fixed, the reps are up to you'], ['hold', 'How long can you last?', 'Until you cannot, or until the phone wins']];
const groupOf = (f) => (f.kind === 'time' ? 'time' : f.kind === 'amrap' || f.kind === 'max' ? 'amrap' : 'hold');
const did = (f) => (F.hasLevels(f) ? F.LEVELS.map(([lv]) => best(f, lv)).find(Boolean) : best(f)) || null;
const row = (f, no) => { const b = best(f, levelNow()) || did(f); return `<button class="log-row" onclick="featOpen('${f.id}')">${pic(F.movesOf(f)[0])}<span class="ex-row-main"><span class="ex-row-name">${f.name}</span><span class="ex-row-sub">${no || F.sayFeat(f, nameOf, F.levelOf(f, levelNow()))}</span></span>${b ? `<span class="ex-row-n"><b>${score(f, b.v)}</b></span>` : icon('chevron-right')}</button>`; };
export function featsHTML() {
  const own = new Set(getOwnedItems()), l = FEATS.map((f) => [f, against(f, own)]), free = l.filter(([, no]) => !no).map(([f]) => f), t = F.featOfDay(today(), calm(free.length ? free : FEATS)), n = FEATS.filter(did).length, g = going(), gf = g && getFeat(g.id);
  return `${gf ? `<section class="card ft-day"><div><h2>${gf.name}</h2><p>Paused, ${plural(g.turn, 'step')} done</p></div><div class="today-two"><button class="btn btn-fire btn-lg" onclick="featOn()">Carry on</button><button class="btn btn-secondary btn-lg" onclick="featDrop()">Throw away</button></div></section>` : state.profile?.baby ? babyHardHTML() : state.profile?.seated && !free.length ? '<section class="card"><p>These are done on the floor or standing, so none fits a chair yet. <b>Big totals</b> does: it counts what you log.</p></section>' : state.profile?.health?.pressure ? `${healthHardHTML()}<section class="card"><p>Each of these is all out, so the app does not pick one for you. They are all below, for when your doctor says yes. <b>Big totals</b> go at your own pace.</p></section>` : `${healthHardHTML()}<section class="card ft-day">${pic(F.movesOf(t)[0])}<div><span class="ft-of">Today’s pick</span><h2>${t.name}</h2><p>${t.blurb}</p></div><div class="today-two"><button class="btn btn-fire btn-lg" onclick="featOpen('${t.id}')">Take it on</button><button class="btn btn-secondary btn-lg" onclick="featPick()">${icon('shuffle')} Surprise me</button></div></section>`}
  <p class="dim ch-lead">${n ? `You have done ${n} of ${FEATS.length}.` : `${FEATS.length} of them, most with nothing but a floor. Your best is kept.`}</p>
  ${ownHTML(own)}
  ${KINDS.map(([k, title, sub]) => `<h2 class="sec-head">${title}</h2><p class="dim fs14 ft-sub">${sub}</p><section class="card list-card">${l.filter(([f]) => groupOf(f) === k).sort((a, b) => !!a[1] - !!b[1]).map(([f, no]) => row(f, no)).join('')}</section>`).join('')}`;
}
// The ones someone made: first, because they are the ones they come back for.
const mineNow = () => ownFeats().filter((f) => !f.gone);
function ownHTML(own) {
  if (state.profile?.baby) return ''; const l = mineNow();
  return `<h2 class="sec-head">Your own</h2>${l.length ? '' : '<p class="dim fs14 ft-sub">Rounds for time, as many as you can, or every minute, with the exercises you pick.</p>'}<section class="card list-card">${l.map((f) => row(f, against(f, own))).join('')}<button class="log-row" onclick="ownFeat()"><span class="ex-thumb log-ic">${icon('plus')}</span><span class="ex-row-main"><span class="ex-row-name">Make your own</span></span>${icon('chevron-right')}</button></section>`;
}
window.featPick = () => { const own = new Set(getOwnedItems()), l = calm(FEATS.filter((f) => !against(f, own))), fresh = l.filter((f) => !did(f)), from = (fresh.length ? fresh : l.length ? l : FEATS).filter((f) => f.id !== _last); const f = from[Math.floor(Math.random() * from.length)] || l[0]; _last = f.id; cue('roll'); window.featOpen(f.id); };
let _last = '', _dare = null;

const HOW = { time: 'The clock runs until the last rep. Rest whenever you need to.', amrap: 'Go round until the time is up. The reps of the round you are in count too.', max: 'Tap the screen for every rep, or just do them and put the number in at the end.', hold: 'Three seconds to get into it, then hold. Press Stop when you come down.', climb: 'Do them, press Done, and rest for what is left of the minute. It is over when a minute is too short.', every: 'A move starts with every minute, in turn. What is left of the minute is rest. One you miss is skipped, and it goes on.', rounds: 'Go round until the time is up. Where you are in the last round counts too.', call: 'Go down and come up when the phone says so, and stay where you are in between. Turn the sound up.' };
// The last five times, newest first, with the first best of them marked.
const dayOf = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
function triesHTML(f, lv) {
  const x = F.featTries(everySession()).find((y) => y.f.id === f.id && y.lv === lv); if (!x || x.tries.length < 2) return '';
  const top = x.tries.find((y) => y.v === x.best); return `<ol class="ft-tries">${x.tries.slice(-5).reverse().map((y) => `<li><span>${dayOf(y.t)}</span><b>${score(f, y.v)}</b>${y === top ? '<span class="tag tag-rec">Best</span>' : ''}</li>`).join('')}</ol>`;
}
/** For Progress: every one done twice or more since a day, with what it was and is. */
export const featRows = (from) => F.featTries(everySession(), from).filter((x) => x.tries.length > 1).map((x) => { const u = F.unitOf(x.f), by = u === 'time' ? fmtTime(x.better) : u === 'rounds' ? score(x.f, x.better) : x.better.toLocaleString(), level = F.hasLevels(x.f) && x.lv !== 'std' ? F.LEVELS.find(([k]) => k === x.lv)[1] : ''; return {
  id: x.f.id, lv: x.lv, name: x.f.name, pic: F.movesOf(x.f)[0], best: score(x.f, x.best), up: x.better > 0, sub: `${level ? `${level}, ` : ''}${x.better ? `from ${score(x.f, x.first)}, ` : ''}${plural(x.tries.length, 'time')}`, by: !x.better ? 'level' : F.lessIsMore(x.f) ? `${by} faster` : `+${by}`,
  points: x.tries.map((y) => ({ t: y.t, v: F.lessIsMore(x.f) ? -y.v : y.v })).reverse() }; });
function openBody(f) {
  const lv = F.levelOf(f, levelNow()), b = best(f, lv), no = against(f), t = f.kind === 'time' ? F.tallyOf(f, 999, lv) : null;
  if (f.own) return `${_dare?.id === f.id ? `<p class="pg-say">Someone did it in ${score(f, _dare.dare)}. Your turn.</p>` : ''}${no ? `<p class="pg-say pg-other">${no}.</p>` : ''}<p class="pg-lead">${f.steps ? 'Rounds of ' : ''}${F.sayFeat(f, nameOf).replace(/, \d+ moves?$/, '')}${f.kind === 'every' || f.kind === 'amrap' ? ' minutes' : ''}</p><div class="ex-list">${f.moves.filter(([id]) => EXERCISES[id]).map(([id, n, w]) => exRowHTML({ id, name: nameOf(id) }, { right: f.steps && F.moveUnit(id) === 'reps' ? withWeight(id, w) : amountSay(n, F.moveUnit(id)), below: f.steps && F.moveUnit(id) === 'reps' ? '' : withWeight(id, w) })).join('')}</div><p class="dim fs14">${f.kind === 'amrap' ? HOW.rounds : HOW[f.kind]}</p>${b ? `<p class="ft-best">Your best: <b>${score(f, b.v)}</b><span>${b.n > 1 ? `done ${b.n} times` : 'done once'}</span></p>${triesHTML(f, lv)}` : ''}<div class="gp-links">${f.gone ? '' : `<button class="sec-link" onclick="ownFeat('${f.id}')">Edit</button>`}<button class="sec-link" onclick="ownSend('${f.id}')">Send it</button></div>`;
  const right = (id, i) => (t ? `${t[i].reps}` : f.kind === 'amrap' ? `${f.moves[i][1]}` : 'How to');
  return `<p class="pg-lead">${f.blurb}</p>${_dare?.id === f.id ? `<p class="pg-say">Someone did it in ${score(f, _dare.dare)}. Your turn.</p>` : ''}${no ? `<p class="pg-say pg-other">${no}.</p>` : ''}
    ${F.hasLevels(f) ? `<div class="snd-chips" role="group" aria-label="How much">${F.LEVELS.map(([k, l]) => `<button class="seg-btn${k === lv ? ' active' : ''}" aria-pressed="${k === lv}" onclick="featLevel('${f.id}','${k}')">${l}</button>`).join('')}</div>` : ''}
    <div class="ex-list">${F.movesOf(f).map((id, i) => exRowHTML({ id, name: nameOf(id) }, { right: right(id, i) })).join('')}</div>
    ${f.steps ? `<p class="dim fs14">In rounds of ${f.steps.map((n) => F.stepsOf({ ...f, steps: [n] }, lv)[0].reps).join(', ')}.</p>` : f.pile ? `<p class="dim fs14">Six rounds. Each one goes one move further down the list.</p>` : f.kind === 'time' && f.rounds > 1 ? `<p class="dim fs14">${f.rounds} rounds of ${f.moves.map(([id], i) => `${F.stepsOf(f, lv)[i].reps} ${nameOf(id)}`).join(', ')}.</p>` : ''}
    <p class="dim fs14">${HOW[f.kind]}</p>${b ? `<p class="ft-best">Your best: <b>${score(f, b.v)}</b><span>${b.n > 1 ? `done ${b.n} times` : 'done once'}</span></p>${triesHTML(f, lv)}` : ''}`;
}
window.featOpen = (id, lv) => { const f = getFeat(id); if (!f) return; if (lv && F.hasLevels(f) && F.LEVELS.some(([k]) => k === lv)) _lv = lv; if (_dare && _dare.id !== id) _dare = null; sheet({ id: 'feat', title: f.name, width: 520, body: openBody(f), foot: `<div class="sure-acts"><button class="btn btn-secondary btn-lg" onclick="featMates('${id}')">With others</button><button class="btn btn-fire btn-lg" onclick="featStart('${id}')">Start</button></div>` }); };
window.featLevel = (id, lv) => { if (!F.LEVELS.some(([k]) => k === lv)) return; _lv = lv; if (_dare && _dare.lv !== lv) _dare = null; cue('select'); const b = document.querySelector('#feat .modal-body'), f = getFeat(id); if (b && f) { b.innerHTML = openBody(f); b.querySelector('.seg-btn.active')?.focus({ preventScroll: true }); } };
export function takeFeat(code) { const d = F.readDare(code); if (!d) return false; _dare = d; if (F.hasLevels(getFeat(d.id))) _lv = d.lv; window.challengeGo('now'); window.featOpen(d.id); return true; }

// ── ONE GOING ON ────────────────────────────────────────────────────────────
// NOW { id, lv, turn, spent, from, dare } and for the ones without steps
// { t0, n } : when it began, taps. R: { ask } when the last number is asked,
// { over } once it is kept.
// P { f, lv, names, i, scores, calls }: people taking turns with one phone.
let NOW = null, R = null, P = null, _iv = 0, _calls = [], _said = -1, _tap = 0, _n = 0;
const step = (f) => ['time', 'amrap', 'climb', 'every'].includes(f.kind), minutely = (f) => f.kind === 'climb' || f.kind === 'every', F_ = () => getFeat(NOW?.id);
function going() { if (NOW) return step(F_()) ? NOW : null; try { return F.cleanGoing(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return null; } }
const keep = () => { try { if (P) return; if (NOW && step(F_())) localStorage.setItem(KEY, JSON.stringify({ ...NOW, spent: spent(), from: null })); else localStorage.removeItem(KEY); } catch { /* it goes on */ } };
const spent = () => (NOW.spent || 0) + (NOW.from ? Math.max(0, Date.now() - NOW.from) : 0), sec = () => Math.floor(spent() / 1000), ready = () => Math.ceil((NOW.from - Date.now()) / 1000);
const el = () => document.getElementById('feat-on');
const begin = (f) => { NOW = { id: f.id, lv: F.levelOf(f, levelNow()), turn: 0, n: 0, spent: 0, from: null, ...(f.own ? { miss: [], cut: [], lap: 0 } : {}), ...(_dare?.id === f.id ? { dare: _dare.dare } : {}) }; _dare = null; R = null; _said = -1; _calls = f.kind === 'call' ? P?.calls || F.callsOf(f, Math.floor(Math.random() * 4294967296)) : []; };
window.featStart = async (id) => {
  const f = getFeat(id); if (!f) return; if (F.movesOf(f).some((x) => !EXERCISES[x])) { toast('It has an exercise you deleted. Edit it first.'); return; } if (document.body.classList.contains('session-on')) { toast('Finish your workout first'); return; }
  const g = going(); if (g?.turn && !await sure(`Throw away ${getFeat(g.id).name}? You paused it ${plural(g.turn, 'step')} in.`, 'Throw away')) return;
  window.closeSheet('feat'); P = null; begin(f); show();
};
window.featOn = () => { const g = going(); if (!g) return; P = null; if (document.body.classList.contains('session-on')) { toast('Finish your workout first'); return; } NOW = { n: 0, ...g }; R = null; _said = -1; show(); };
window.featDrop = async () => { const g = going(); if (g?.turn && !await sure('Throw this one away? Nothing from it is kept.', 'Throw away')) return; NOW = null; keep(); redraw(); };
function show() {
  if (el()) return; const f = F_(), box = document.createElement('div'); box.id = 'feat-on'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', f.name); box._back = document.activeElement;
  // Three seconds to get into it; one that was paused goes straight on.
  NOW.from = Date.now() + (NOW.spent ? 0 : 3000); keep(); document.body.append(box); document.body.style.overflow = 'hidden'; acquireWakeLock(); draw(); clearInterval(_iv); _iv = setInterval(tick, 100); document.addEventListener('keydown', keys, true); cue('start');
}
function shut() { const b = el(); if (!b) return; clearInterval(_iv); document.removeEventListener('keydown', keys, true); releaseWakeLock(); document.body.style.overflow = ''; b.remove(); redraw(); if (b._back?.isConnected) b._back.focus?.({ preventScroll: true }); }
window.featPause = () => {
  if (P) { partyLeave(); return; } if (!NOW) { shut(); return; } const f = F_(); if (R?.ask) { window.featKeep(); return; } if (step(f)) { NOW.spent = spent(); NOW.from = null; delete NOW.hold; keep(); } else NOW = null; R = null; shut();
};
function keys(e) {
  if (document.querySelector('.modal-overlay:not(.is-leaving)')) return; const b = el(); if (!b) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (R?.over) window.featClose(); else window.featPause(); }
  if (e.key !== 'Tab') return; const l = [...b.querySelectorAll('button')].filter((x) => !x.disabled && x.offsetParent), at = l.indexOf(document.activeElement); if (!l.length) return;
  if (at < 0 || (e.shiftKey ? at === 0 : at === l.length - 1)) { e.preventDefault(); l.at(e.shiftKey ? -1 : 0).focus(); }
}
const clockText = (f) => { const s = Math.max(0, spent() / 1000); return f.kind === 'amrap' ? fmtTime(Math.max(0, Math.ceil(f.mins * 60 - s))) : f.kind === 'max' && f.sec ? fmtTime(Math.max(0, Math.ceil(f.sec - s))) : minutely(f) ? fmtTime(Math.ceil(60 - (s % 60)) || 60) : fmtTime(Math.floor(s)); };
const resting = () => NOW.turn > Math.floor(sec() / 60), yet = () => NOW.from > Date.now();
function tick() {
  if (!NOW || R) return; const f = F_(), c = document.getElementById('ft-clock'), put = (t) => { if (c && c.textContent !== t) c.textContent = t; };
  if (yet()) { const k = ready(); if (_said !== -10 - k) { _said = -10 - k; cue('tick'); put(`Ready ${k}`); } return; }
  if (_said <= -10) { _said = -1; cue('go'); draw(); } put(clockText(f)); const s = sec();
  if (Date.now() - (tick._at || 0) > 5000) { tick._at = Date.now(); keep(); }
  if (NOW.hold != null) { const left = Math.ceil(F.stepAt(f, NOW.turn).reps - (spent() - NOW.hold) / 1000), n = document.getElementById('ft-next'); if (left <= 0) { cue('go'); _tap = 0; window.featNext(true); return; } if (n && _said !== `h${left}`) { _said = `h${left}`; n.textContent = fmtTime(left); if (left <= 3) cue('tick'); } if (f.kind === 'time') return; }
  if (f.kind === 'every') { const m = Math.floor(s / 60); if (m > NOW.turn) { while (NOW.turn < Math.min(m, f.mins)) NOW.miss.push(NOW.turn++); delete NOW.hold; keep(); } if (m >= f.mins) { cue('finish'); end(F.ownScore(f, f.mins, 0, NOW.miss)); } else if (NOW.min !== m) { const was = NOW.min; NOW.min = m; if (m && was != null) { cue('go'); draw(); const n = F.stepAt(f, NOW.turn); speak(`${amountSay(n.reps, n.unit)} ${nameOf(n.id)}`); } } return; }
  if (f.kind === 'amrap' && s >= f.mins * 60) { cue('alarm'); speak('Time'); delete NOW.hold; const t = F.stepAt(f, NOW.turn); if (f.own && (t.unit !== 'reps' || t.reps < 2)) { const v = F.ownScore(f, NOW.turn); end(v); return; } ask(0, t.reps - 1, `How many ${nameOf(t.id)} of these ${t.reps} did you get?`); }
  else if (f.kind === 'max' && f.sec && s >= f.sec) { cue('alarm'); speak('Time'); ask(NOW.n, 999, 'How many did you get?'); }
  else if (f.kind === 'climb') { const m = Math.floor(s / 60); if (m > NOW.turn) { cue('alarm'); end(NOW.turn); } else if (_said !== m) { _said = m; if (m) { cue('go'); speak('Next minute'); draw(); } } }
  else if (f.kind === 'hold') { const b = P ? partyBest() && { v: partyBest() } : best(f); if (b && s === b.v + 1 && _said !== s) { _said = s; cue('milestone'); speak(P ? 'That is the lead.' : 'That is your best.'); const n = document.getElementById('ft-note'); if (n) n.textContent = P ? 'In the lead. Keep going.' : 'A new best. Keep going.'; } }
  else if (f.kind === 'call') { if (s >= f.sec) { cue('finish'); end(f.sec); return; } const i = _calls.findLastIndex((x) => x.t <= spent() / 1000); if (i !== _said && i >= 0) { _said = i; const d = _calls[i].down, w = callWord(f, d), b = document.getElementById('ft-call'); cue(d ? 'rest' : 'go'); speak(w); announce(w); if (b) { b.textContent = w; b.classList.toggle('is-down', d); } } }
}
const callWord = (f, hold) => (f.rest === 'down' ? (hold ? 'Up' : 'Down') : hold ? 'Down' : 'Up');
function draw() {
  const b = el(); if (!b || !NOW) return; const f = F_(), wait = yet(), s = F.stepAt(f, NOW.turn, NOW.lv), stepsN = f.kind === 'time' ? F.stepsOf(f, NOW.lv).length : 0, rest = minutely(f) && !wait && resting();
  const bar = f.kind === 'time' ? NOW.turn / stepsN : null, beat = P ? partyBest() : NOW.dare || best(f, NOW.lv)?.v;
  const top = `<header class="gp-top"><button class="btn btn-ghost" onclick="featPause()">${step(f) && !P ? 'Pause' : 'Leave'}</button><b id="ft-clock">${wait ? `Ready ${ready()}` : clockText(f)}</b>${step(f) ? '<button class="btn btn-ghost" onclick="featEnd()">Finish</button>' : '<span class="ft-gap"></span>'}</header>${bar == null ? '' : `<div class="gp-bar" role="progressbar" aria-label="Done" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(bar * 100)}"><i style="width:${(bar * 100).toFixed(1)}%"></i></div>`}`;
  const goal = beat ? `${score(f, beat)} to beat` : '', first = P ? `${P.names[P.i]}${P.i ? '' : ' first'}` : 'Your first at this one';
  const note = f.kind === 'time' ? [s.of > 1 ? `Round ${s.round} of ${s.of}` : `${NOW.turn + 1} of ${stepsN}`, goal] : f.kind === 'amrap' ? [`Round ${s.round}`, f.own ? '' : `${reps(f)} reps so far`, goal] : f.kind === 'every' ? [s ? `${rest ? 'Rest, then minute' : 'Minute'} ${NOW.turn + 1} of ${f.mins}` : 'That was the last one', NOW.miss.length ? `${NOW.miss.length} missed` : '', goal] : f.kind === 'climb' ? [rest ? `${NOW.turn} done, rest` : `Minute ${NOW.turn + 1}`, goal] : [P && P.i ? P.names[P.i] : '', goal || first];
  const card = (n, sub, extra = '') => `<div class="gcard gp-card"><div class="gp-pic">${loopHTML(s.id)}</div><div class="gp-do" aria-live="polite">${n}<span>${sub}</span>${extra}</div></div>`;
  let mid, foot; const how = `<button class="btn btn-secondary btn-lg" onclick="openExDetail('${s.id}')">How to</button>`, main = (t, fn, off = false) => `<button class="btn btn-fire btn-lg" id="ft-next" onclick="${fn}" ${off ? 'disabled' : ''}>${t}</button>`;
  if (step(f)) { mid = card(`<b${s.unit && s.unit !== 'reps' ? ' class="is-long"' : ''}>${amountSay(s.reps, s.unit)}</b>`, rest ? `${nameOf(s.id)}, next minute` : nameOf(s.id), s.w ? `<small>${withWeight(s.id, s.w)}</small>` : ''); foot = how + main(rest ? 'Rest' : s.unit === 's' ? (NOW.hold != null ? fmtTime(s.reps) : `Start ${amountSay(s.reps, 's')}`) : f.kind === 'time' && NOW.turn === stepsN - 1 ? 'Done, that is all' : 'Done', 'featNext()', wait || rest); }
  else if (f.kind === 'max') { mid = `<button class="ft-pad" id="ft-pad" onclick="featTap()" aria-label="Count one ${nameOf(f.id1)}" ${wait ? 'disabled' : ''}><b>${NOW.n}</b><span>${wait ? HOWTAP(f) : 'Tap anywhere here for each one'}</span></button>`; foot = `<button class="btn btn-secondary btn-lg" onclick="featTap(-1)" ${NOW.n ? '' : 'disabled'} id="ft-less">One less</button>${main(f.sec ? 'Stop here' : 'Done', 'featStop()', wait)}`; }
  else if (f.kind === 'hold') { mid = card('', nameOf(s.id)); foot = how + main('Stop', 'featStop()', wait); }
  else { mid = `${card('', nameOf(s.id))}<p class="ft-call" id="ft-call" aria-hidden="true">${wait ? 'Listen' : 'Ready'}</p>`; foot = how + main('That is it', 'featStop()', wait); }
  b.innerHTML = `${top}<div class="gp-main">${mid}<p class="dim" id="ft-note">${note.filter(Boolean).join(' · ')}</p></div><footer class="gp-foot">${foot}</footer>`;
  (b.querySelector(f.kind === 'max' ? '#ft-pad' : '#ft-next:not(:disabled)') || b.querySelector('button')).focus({ preventScroll: true });
}
const HOWTAP = (f) => (f.id === 'nose_pushups' ? 'Put the phone on the floor, under your face' : 'Put the phone where you can reach it');
const reps = (f, extra = 0) => F.tallyOf(f, NOW.turn, NOW.lv, extra).reduce((a, x) => a + x.reps, 0);
window.featNext = (held = false) => {
  const f = F_(); if (!NOW || R || yet() || Date.now() - _tap < 350 || (minutely(f) && resting())) return; _tap = Date.now();
  if (f.own) { const s = F.stepAt(f, NOW.turn); if (s.unit === 's' && !held) { if (NOW.hold == null) { NOW.hold = spent(); cue('start'); draw(); } return; } delete NOW.hold; if (cardioOf(s.id) && s.unit !== 's') NOW.cut.push([NOW.turn, Math.max(1, Math.round((spent() - Math.max(NOW.lap, f.kind === 'every' ? NOW.turn * 60000 : 0)) / 1000))]); NOW.lap = spent(); }
  NOW.turn++; keep(); if (f.kind === 'every' && NOW.turn >= f.mins) { cue('finish'); end(F.ownScore(f, f.mins, 0, NOW.miss)); return; }
  if (f.kind === 'time' && !F.stepAt(f, NOW.turn, NOW.lv)) { end(Math.max(1, Math.round(spent() / 1000))); return; }
  cue('setDone'); draw(); const s = F.stepAt(f, NOW.turn, NOW.lv); if (!minutely(f)) speak(`${amountSay(s.reps, s.unit)} ${nameOf(s.id)}`);
};
// A nose lands heavier than a finger: two touches within a quarter of a second are one.
window.featTap = (by = 1) => { if (!NOW || R || yet()) return; if (by > 0 && Date.now() - _tap < 250) return; _tap = Date.now(); NOW.n = Math.max(0, Math.min(999, NOW.n + by)); cue(by > 0 ? 'setDone' : 'select'); const n = document.querySelector('#ft-pad b'), l = document.getElementById('ft-less'); if (n) n.textContent = NOW.n; if (l) l.disabled = !NOW.n; if (NOW.n && NOW.n % 10 === 0) speak(String(NOW.n)); };
window.featStop = () => { const f = F_(); if (!NOW || R || yet()) return; if (f.kind === 'max') { ask(NOW.n, 999, 'How many did you get?'); return; } const s = sec(); if (s < 1) return; end(s); };
window.featEnd = async () => {
  const f = F_(); if (!NOW || R) return; if (!NOW.turn) { if (P) { partyScore(0); return; } NOW = null; keep(); shut(); return; }
  if (await sure(f.own ? (f.kind === 'amrap' ? 'Finish here? What you did so far counts.' : 'Finish here? What you did is kept as a workout, without a score.') : f.kind === 'climb' ? 'Finish here? The minutes you made count.' : f.kind === 'time' ? 'Finish here? What you did is kept as a workout, without a time.' : 'Finish here? The reps so far count.', 'Finish') && NOW && !R) end(f.kind === 'climb' ? NOW.turn : f.kind === 'amrap' ? (f.own ? F.ownScore(f, NOW.turn) : reps(f)) : 0, f.kind !== 'time' && f.kind !== 'every');
};
// The number only they know: reps nobody tapped, or how far into the last round.
function ask(v, top, q) {
  _n = v; R = { ask: true, top, q }; NOW.spent = spent(); NOW.from = null; const b = el(); if (!b) return;
  b.innerHTML = `<div class="gp-main gp-over"><h2 class="ft-q" tabindex="-1">${q}</h2><div class="fd-step ch-step" id="ft-ask">${askHTML()}</div></div><footer class="gp-foot"><button class="btn btn-fire btn-lg" onclick="featKeep()">Save it</button></footer>`; b.querySelector('h2').focus({ preventScroll: true });
}
const askHTML = () => `<button aria-label="Fewer" onclick="featBy(-1)" ${_n <= 0 ? 'disabled' : ''}>−</button><b>${_n}<small>reps</small></b><button aria-label="More" onclick="featBy(1)" ${_n >= R.top ? 'disabled' : ''}>+</button>`;
window.featBy = (by) => { if (!R?.ask) return; _n = Math.max(0, Math.min(R.top, _n + by)); cue('select'); const b = document.getElementById('ft-ask'); b.innerHTML = askHTML(); (b.querySelector(`button:${by < 0 ? 'first' : 'last'}-child:not(:disabled)`) || b.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true }); };
window.featKeep = () => { const f = F_(); if (!R?.ask) return; if (f.kind === 'max') NOW.n = _n; else NOW.extra = _n; const v = f.kind === 'max' ? _n : f.own ? F.ownScore(f, NOW.turn, _n) : reps(f, _n); if (!v) { if (P) { partyScore(0); return; } R = null; NOW = null; keep(); shut(); return; } end(v); };

function end(v, all = true) {
  const f = F_(), s = Math.max(1, Math.round(spent() / 1000)); if (P && (P.i || (!v && all))) { partyScore(all ? v : 0); return; } if (!v && all) { NOW = null; R = null; keep(); shut(); return; }
  const made = f.own && F.setsOfOwn(f, NOW.turn, NOW.extra || 0, NOW.miss, NOW.cut); if (made && !made.length) { NOW = null; R = null; keep(); if (P) partyScore(0); else shut(); return; }
  const tally = f.kind === 'hold' ? [] : f.kind === 'max' ? [{ id: f.id1, reps: v }] : f.kind === 'call' ? [{ id: f.id1, reps: Math.max(1, _calls.filter((x) => !x.down && x.t <= v).length) }] : F.tallyOf(f, NOW.turn, NOW.lv, NOW.extra || 0, NOW.miss);
  const game = F.cleanDone({ k: 'feat', id: f.id, lv: NOW.lv, v, sec: f.kind === 'max' && f.sec ? Math.min(s, f.sec) : s, reps: F.repsIn(tally), all }), key = F.keyOf(f, NOW.lv), was = bests()[key] ? { ...bests()[key] } : null, won = all && was && F.better(f, v, was.v), streak = { ...state.streak };
  const session = { workoutId: `feat-${f.id}`, workoutLabel: f.name, workoutType: 'strength', date: new Date().toISOString(), durationMinutes: Math.max(1, Math.round(game.sec / 60)), totalVolume: 0, prExIds: [], notes: '', game,
    exercises: made ? made.map(({ id, sets }) => ({ exId: id, exName: nameOf(id), muscle: EXERCISES[id]?.muscle || '', targetSets: sets.length, targetReps: sets[0].timed ? `${sets[0].seconds}s` : String(sets[0].reps), timed: !!sets[0].timed, sets })) : f.kind === 'hold' ? [{ exId: f.id1, exName: nameOf(f.id1), muscle: EXERCISES[f.id1].muscle || '', targetSets: 1, targetReps: `${v}s`, timed: true, sets: [{ weight: 0, reps: 0, seconds: v, timed: true, completed: true }] }] : tally.map(({ id, reps: n }) => { const sets = asSets(n, id); return { exId: id, exName: nameOf(id), muscle: EXERCISES[id].muscle || '', targetSets: sets.length, targetReps: String(sets[0]), timed: false, sets: sets.map((r) => ({ weight: 0, reps: r, completed: true })) }; }) };
  if (made) session.totalVolume = Math.round(computeSessionVolume(session));
  if (all) bests()[key] = was ? { ...(won ? { v, at: Date.now() } : was), n: was.n + 1 } : { v, at: Date.now(), n: 1 };
  logSession(session); updateStreak(); const kept = saveOk(); if (P) { NOW = null; partyScore(all ? v : 0, won); return; } R = { over: true, f, g: game, was, dare: NOW.dare || 0, tally, date: session.date, streak, key, kept }; NOW = null; keep(); clearInterval(_iv); cue(won ? 'pr' : 'finish'); overHTML(won);
}
function overHTML(won) {
  const b = el(); if (!b) return; const { f, g, was, dare, tally, kept } = R, gap = (a, c) => (F.unitOf(f) === 'time' ? fmtTime(Math.abs(a - c)) : score(f, Math.abs(a - c)));
  const line = !g.all ? `In ${fmtTime(g.sec)}. Finish it for a time.` : dare ? (F.better(f, g.v, dare) ? `You beat them by ${gap(g.v, dare)}` : g.v === dare ? 'Exactly the same as them' : `${gap(g.v, dare)} short of them. Again any time.`) : won ? `Your best yet. Before: ${score(f, was.v)}` : was ? (g.v === was.v ? 'The same as your best' : `Your best is ${score(f, was.v)}`) : f.kind === 'call' && g.v >= f.sec ? 'All the way to the end.' : 'Your first. Now there is one to beat.';
  b.innerHTML = `<div class="gp-main gp-over"><p class="dim">${f.name}</p><h2 tabindex="-1"${F.unitOf(f) === 'rounds' ? ' class="ft-name"' : ''}>${g.all ? score(f, g.v) : g.reps ? plural(g.reps, 'rep') : 'Part of it'}</h2><p>${f.own && f.kind === 'every' && g.all && !won && !was ? (g.v === f.mins ? 'Every minute of it.' : `${f.mins - g.v} missed.`) : line}</p>${kept ? roundHTML(everySession().find((s) => s.date === R.date) || {}) : ''}
    ${tally.length > 1 || f.kind === 'call' ? `<div class="gp-tally">${tally.map((x) => `<div class="ex-row">${pic(x.id)}<span class="ex-row-main"><span class="ex-row-name">${nameOf(x.id)}</span></span><span class="ex-row-n"><b>${amountSay(x.reps, x.unit)}</b></span></div>`).join('')}</div>` : ''}
    <p class="dim fs13" role="status">${kept ? 'Saved to your workouts.' : 'Not saved: storage is full. Back up in Settings.'}</p>
    ${kept ? `<div class="gp-links">${g.all ? '<button class="sec-link" onclick="featSend()">Send this to a friend</button>' : ''}<button class="sec-link" onclick="featShare()">Share a picture</button><button class="sec-link" onclick="featUnsave()">Do not keep it</button></div>` : ''}</div>
    <footer class="gp-foot"><button class="btn btn-secondary btn-lg" onclick="featAgain()">Again</button><button class="btn btn-fire btn-lg" onclick="featClose()">Done</button></footer>`;
  b.querySelector('h2').focus({ preventScroll: true });
}
window.featClose = () => { R = null; P = null; shut(); };
window.featAgain = () => { const o = R; if (!o?.over) return; window.featClose(); _lv = F.hasLevels(o.f) ? o.g.lv : _lv; begin(o.f); show(); };
window.featUnsave = () => {
  const o = R; if (!o?.over) return; const was = [state.sessions, state.workoutLog, state.streak, { ...bests() }];
  state.sessions = state.sessions.filter((x) => x.date !== o.date); state.workoutLog = state.workoutLog.filter((x) => x.date !== o.date); state.streak = o.streak; if (o.g.all) { if (o.was) bests()[o.key] = o.was; else delete bests()[o.key]; } save(); window.featClose();
  toast('Not kept', { action: { label: 'Undo', fn: () => { [state.sessions, state.workoutLog, state.streak, state.play.feats] = was; save(); redraw(); } } });
};
window.featSend = async () => {
  const o = R; if (!o?.over) return; if (o.f.own) { window.ownSend(o.f.id, o.g.v); return; } const url = `${location.origin}${location.pathname}${F.dareOf(o.g)}`, text = `${o.f.name}: ${score(o.f, o.g.v)}. Your turn.`;
  try { if (matchMedia('(pointer: coarse)').matches && navigator.share) { await navigator.share({ title: 'Fitness Forge', text, url }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Link copied'); } catch { sheet({ id: 'link-copy', title: 'Copy this link', body: `<textarea class="input" rows="4" readonly aria-label="Link" onfocus="this.select()">${text} ${url}</textarea>` }); }
};
window.featShare = () => { const s = R?.over && state.sessions.find((x) => x.date === R.date); if (s) window.shareOpen?.('game', s.id); };
// ── WITH OTHERS ─────────────────────────────────────────────────────────────
// One phone, passed round: the same for everybody, the same calls too. The
// first is the one whose phone it is, and only theirs is kept as a workout.
let _names = [], _pf = null;
const you = () => cleanText(state.profile?.name || '', 24).trim() || 'You';
const matesBody = () => `<p class="pg-lead">One phone, passed round. Everybody does the same, one after the other, and the board says who won.</p>
  <ol class="ft-who">${[you(), ..._names].map((n, i) => `<li><b>${esc(n)}</b>${i ? `<button class="sec-link" onclick="featMate(${i - 1})" aria-label="Remove ${esc(n)}">Remove</button>` : '<span>goes first</span>'}</li>`).join('')}</ol>
  ${_names.length < F.MOST_MATES ? `<form class="wk-name" onsubmit="event.preventDefault();featMate(this.elements.n.value)"><input class="input" name="n" id="ft-name" maxlength="24" placeholder="A name" aria-label="A name" autocomplete="off" enterkeyhint="done"><button class="btn btn-secondary">Add</button></form>` : ''}
  <p class="dim fs14">Yours is saved as a workout. Theirs stay on the board, and nowhere else.</p>`;
window.featMates = (id) => { const f = getFeat(id); if (!f) return; _pf = f; _names = (play().crew || []).slice(0, F.MOST_MATES); window.closeSheet('feat'); sheet({ id: 'feat-who', title: f.name, width: 520, body: matesBody(), foot: `<button class="btn btn-fire btn-lg w100" id="ft-who-go" onclick="featParty()" ${_names.length ? '' : 'disabled'}>Start</button>` }); };
window.featMate = (x) => {
  if (typeof x === 'number') _names.splice(x, 1); else { const n = cleanText(x, 24).trim(); if (!n || _names.length >= F.MOST_MATES) return; if ([you(), ..._names].some((y) => y.toLowerCase() === n.toLowerCase())) { toast('That name is there already'); return; } _names.push(n); }
  cue('select'); const b = document.querySelector('#feat-who .modal-body'), go = document.getElementById('ft-who-go'); if (!b) return; b.innerHTML = matesBody(); go.disabled = !_names.length; (b.querySelector('#ft-name') || go).focus({ preventScroll: true });
};
window.featParty = () => {
  const f = _pf; if (!f) return; const typed = document.getElementById('ft-name')?.value; if (typed?.trim()) window.featMate(typed); if (!_names.length) return;
  if (document.body.classList.contains('session-on')) { toast('Finish your workout first'); return; } play().crew = _names.slice(); save(); window.closeSheet('feat-who'); _dare = null;
  P = { f, lv: F.levelOf(f, levelNow()), names: [you(), ..._names], i: 0, scores: [] }; partyOpen();
};
function partyOpen() { P.calls = P.f.kind === 'call' ? F.callsOf(P.f, Math.floor(Math.random() * 4294967296)) : null; begin(P.f); NOW.lv = P.lv; show(); partyTurn(); }
const partyBest = () => { const l = P.scores.filter(Boolean); return l.length ? (F.lessIsMore(P.f) ? Math.min(...l) : Math.max(...l)) : 0; };
// Between two people: who is next, and what there is to beat.
function partyTurn() {
  const b = el(), f = P.f, top = partyBest(); if (!b) return; R = { wait: true }; NOW = null; const n = P.names[P.i];
  b.innerHTML = `<header class="gp-top"><button class="btn btn-ghost" onclick="featPause()">Leave</button><span class="ft-gap"></span></header><div class="gp-main gp-over"><p class="dim">${P.i ? 'Pass the phone on' : f.name}</p><h2 class="ft-name" tabindex="-1">${esc(n)}</h2><p>${top ? `${score(f, top)} to beat` : P.i ? 'Nothing to beat yet' : 'You go first'}</p>${P.scores.length ? boardHTML() : ''}</div><footer class="gp-foot"><button class="btn btn-fire btn-lg" onclick="featTurn()">${P.i ? 'I am ready' : 'Start'}</button></footer>`; b.querySelector('h2').focus({ preventScroll: true });
}
window.featTurn = () => { if (!P || !R?.wait) return; _dare = null; begin(P.f); NOW.lv = P.lv; NOW.from = Date.now() + 3000; clearInterval(_iv); _iv = setInterval(tick, 100); cue('start'); draw(); };
const boardHTML = () => `<ol class="ft-board">${F.ranking(P.f, P.scores).map((x) => `<li${x.place === 1 && x.v ? ' class="is-first"' : ''}><i>${x.v ? x.place : '–'}</i><b>${esc(P.names[x.who])}</b><span>${x.v ? score(P.f, x.v) : 'No score'}</span></li>`).join('')}</ol>`;
function partyScore(v) {
  clearInterval(_iv); P.scores[P.i] = v; P.i++; if (P.i < P.names.length) { cue('finish'); partyTurn(); return; }
  const b = el(), l = F.ranking(P.f, P.scores).filter((x) => x.place === 1 && x.v), won = l.map((x) => esc(P.names[x.who])); R = { over: true, party: true }; NOW = null; cue(won.length ? 'pr' : 'finish');
  const head = !won.length ? 'Nobody, this time' : won.length > 1 ? 'A draw' : won[0] === 'You' ? 'You win' : `${won[0]} wins`;
  b.innerHTML = `<div class="gp-main gp-over"><p class="dim">${P.f.name}</p><h2 class="ft-name" tabindex="-1">${head}</h2>${won.length > 1 ? `<p>${won.join(' and ')}</p>` : ''}${boardHTML()}${won.length ? `<button class="sec-link" onclick="shareOpen('turns')">Share the board</button>` : ''}</div><footer class="gp-foot"><button class="btn btn-secondary btn-lg" onclick="featRematch()">Again</button><button class="btn btn-fire btn-lg" onclick="featClose()">Done</button></footer>`; b.querySelector('h2').focus({ preventScroll: true });
}
window.featRematch = () => { if (!P || !R?.party) return; P.i = 0; P.scores = []; P.calls = P.f.kind === 'call' ? F.callsOf(P.f, Math.floor(Math.random() * 4294967296)) : null; partyTurn(); };
const partyLeave = async () => { if (P.scores.length && !await sure('Stop here? The board is not kept.', 'Stop')) return; P = null; R = null; NOW = null; shut(); };

/** The board on screen, for a picture: { title, level, rows: [{ place, name, score }] }. Null when there is none. */
export const boardNow = () => (P && R?.party ? { title: P.f.name, level: F.hasLevels(P.f) ? F.LEVELS.find(([k]) => k === P.lv)[1] : '', rows: F.ranking(P.f, P.scores).map((x) => ({ place: x.v ? x.place : 0, name: P.names[x.who], score: x.v ? score(P.f, x.v) : 'No score' })) } : null);
/** For the shared picture of one. */
export const featCard = (g) => { const f = getFeat(g?.id); return f && { title: f.name, big: g.all ? (F.unitOf(f) === 'time' ? fmtTime(g.v) : F.unitOf(f) === 'rounds' && F.roundsIn(f, g.v)[0] ? String(F.roundsIn(f, g.v)[0]) : String(g.v)) : String(g.reps), unit: g.all && F.unitOf(f) === 'rounds' && F.roundsIn(f, g.v)[0] ? `round${F.roundsIn(f, g.v)[0] === 1 ? '' : 's'} in ${f.mins} minutes${F.roundsIn(f, g.v)[1] ? `, and ${F.roundsIn(f, g.v)[1]}` : ''}` : g.all && F.unitOf(f) === 'time' ? (f.kind === 'time' ? 'start to finish' : 'without giving in') : `${g.all && F.unitOf(f) === 'minutes' ? 'minute' : 'rep'}${(g.all ? g.v : g.reps) === 1 ? '' : 's'}`, score: g.all ? score(f, g.v) : `${plural(g.reps, 'rep')}, not finished`, level: F.hasLevels(f) ? F.LEVELS.find(([k]) => k === g.lv)[1] : '' }; };

// ── BIG TOTALS ──────────────────────────────────────────────────────────────
const units = () => ({ km: distUnitLabel() === 'km', kg: weightUnitLabel() === 'kg', yd: swimUnit() === 'yd' });
const totals = () => (play().totals = F.cleanTotals(play().totals, today()));
const amount = (t, n) => (t.unit === 'height' ? climbSay(n) : t.unit === 'water' ? waterSay(t.of, n) : t.unit === 'dist' ? `${(n / (units().km ? 1000 : 1609.344)).toFixed(n < 160934 ? 1 : 0).replace(/\.0$/, '')} ${distUnitLabel()}` : t.unit === 'weight' ? formatWeight(Math.round(n)) : t.of === 'holds' ? plural(Math.floor(n / 60), 'minute') : `${Math.round(n).toLocaleString()} ${Math.round(n) === 1 ? t.unit.replace(/s$/, '') : t.unit}`);
const nameFor = (t, goal) => { const i = F.goalsOf(t, units()).indexOf(goal); return t.names ? t.names[i] || t.names[1] : t.name; };
// What the log has for it, in its days.
function countFor(t, x) {
  const from = x.startedAt, to = F.lastDay(x), on = (d) => { const k = d && (/^\d{4}-\d\d-\d\d$/.test(d) ? d : localDateStr(d)); return k >= from && k <= to; };
  const sess = () => everySession().filter((s) => on(s?.date) && s.workoutType !== 'mobility'), sets = (e) => (e?.sets || []).filter((s) => s?.completed && !s.warmup), sum = (l) => l.reduce((a, v) => a + (Number(v) || 0), 0), days = () => [...collectDays()].filter(([k]) => k >= from && k <= to);
  // The days of a daily challenge are not workouts, and are added beside them.
  const daily = (fits) => sum([state.challenge, ...(state.challengesPast || [])].flatMap((c) => { const d = getChallenge(c?.id); return d?.exId && fits(d) ? [...(c.log || []).filter((l) => on(l?.d)).map((l) => l.n), ...(c.part && on(c.part.d) ? c.part.s : [])] : []; }));
  switch (t.of) {
    case 'pushups': case 'squats': case 'pulls': case 'lunges': case 'swings': { const fits = (id, name) => F.isOfKind(t.of, EXERCISES[id]?.name || name || ''); return sum(sess().flatMap((s) => (s.exercises || []).filter((e) => fits(e?.exId, e?.exName)).flatMap((e) => sets(e).map((v) => v.reps)))) + daily((d) => d.unit === 'reps' && fits(d.exId)); }
    case 'holds': return sum(sess().flatMap((s) => (s.exercises || []).filter((e) => isTimedMove(e?.exId) && !isStretch(e.exId) && !cardioOf(e.exId) && e.exId !== ROPE).flatMap((e) => sets(e).map((v) => Math.min(3600, Number(v.seconds) || 0))))) + daily((d) => /^seconds/.test(d.unit) && d.exId !== ROPE);
    case 'volume': return sum(days().map(([, d]) => d.volume));
    case 'sets': return sum(days().map(([, d]) => d.sets));
    case 'run': case 'walk': case 'ride': return sum(everyCardio().filter((e) => on(e?.date) && (t.of === 'walk' ? ['walk', 'hike', 'push'] : t.of === 'ride' ? ['ride', 'hand'] : [t.of]).includes(kindOf(e))).map((e) => Number(e.distM) || (Number(e.distanceMiles) || 0) * 1609.344));
    case 'climb': return sum(everyCardio().filter((e) => on(e?.date)).map(climbOf));
    case 'swim': case 'row': return sum(everyMove().filter((e) => e.key === t.of && on(localDateStr(new Date(e.t)))).map((e) => e.distM));
    case 'minutes': return sum(days().map(([, d]) => Math.min(1440, d.moveMin)));
    case 'days': return days().filter(([, d]) => isActive(d)).length;
    case 'weekends': return new Set(days().filter(([, d]) => isActive(d)).map(([k]) => { const d = new Date(`${k}T12:00`), w = d.getDay(); if (w !== 0 && w !== 6) return null; d.setDate(d.getDate() - (w === 0 ? 1 : 0)); return localDateStr(d); }).filter(Boolean)).size;
    case 'muscles': { const m = new Set(); for (const s of sess()) for (const e of s.exercises || []) if (sets(e).length && EXERCISES[e.exId] && !isStretch(e.exId)) for (const g of targetsOf({ id: e.exId, ...EXERCISES[e.exId] })) m.add(g === 'obliques' ? 'core' : parentOf(g)); return m.size; }
    case 'fresh': { const old = new Set(), now = new Set(); for (const s of everySession()) for (const e of s?.exercises || []) if (sets(e).length) { const k = localDateStr(s.date); if (k < from) old.add(e.exId); else if (k <= to) now.add(e.exId); } return [...now].filter((id) => !old.has(id)).length; }
    case 'early': return (state.workoutLog || []).filter((w) => on(w?.date) && w.type !== 'mobility' && w.type !== 'rest' && clockAt(w.date).getHours() < 8 && clockAt(w.date).getHours() >= 3).length;
    case 'kinds': { const k = new Set(everyMove().filter((e) => on(localDateStr(new Date(e.t)))).map((e) => e.key || e.kind)); for (const [, d] of days()) { if (d.strength) k.add('lifting'); if (d.mobility) k.add('stretch'); if (d.hiit) k.add('hiit'); } return k.size; }
    case 'stretch': return sum(days().map(([, d]) => d.mobility));
    case 'nights': { const by = new Map(); for (const s of state.sleepLog || []) if (on(s?.date)) by.set(s.date, (by.get(s.date) || 0) + (Number(s.durationHours) || 0)); return [...by.values()].filter((h) => h >= 7).length; }
    default: return 0;
  }
}
const all = () => totals().map((x) => { const t = getTotal(x.id), n = countFor(t, x); return { x, t, n, s: F.standing(x, n, today()), name: nameFor(t, x.goal) }; });
const say = { ahead: 'ahead of an even pace', on: 'on pace', behind: 'a little behind an even pace' };
const leftText = (s) => (s.left === 1 ? 'last day today' : `${s.left} days left`), pic2 = (t) => (t.ex ? pic(t.ex) : `<span class="ex-thumb log-ic">${icon(t.icon)}</span>`);
const bar = (s, name) => `<div class="pg-bar" role="progressbar" aria-label="${name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.pct}"><i style="width:${s.pct}%"></i></div>`;
function runningHTML({ x, t, n, s, name }) {
  const pace = F.paceOf(x, n, today()), like = t.of === 'volume' ? likeOf(n) : '';
  return `<section class="card pg-now"><div class="pg-now-top"><div><h2>${name}</h2><p>${s.done ? 'You made it' : s.over ? 'The days are over' : leftText(s)}</p></div>${s.done || s.over ? '' : `<button class="btn btn-secondary btn-sm" onclick="totalOpen('${t.id}')">Details</button>`}</div>
    <p class="ch-target ft-sum"><b>${amount(t, n)}</b><span>of ${amount(t, x.goal)}${pace && !s.done && !s.over ? `, ${say[pace]}` : ''}${like ? `, ${like}` : ''}</span></p>${bar(s, name)}
    ${s.done ? `<p class="pg-say">The title “${t.reward}” is yours to keep.</p><button class="btn btn-fire btn-lg w100" onclick="totalTake('${t.id}')">Take the title</button>` : s.over ? `<div class="today-two"><button class="btn btn-fire btn-lg" onclick="totalMore('${t.id}')">One more week</button><button class="btn btn-secondary btn-lg" onclick="totalStop('${t.id}')">Leave it there</button></div>` : ''}</section>`;
}
export function totalsHTML() {
  const on = all(), ids = new Set(on.map((o) => o.t.id)), past = cleanPast(state.challengesPast).filter((p) => getTotal(p.id));
  return `${on.map(runningHTML).join('')}<p class="dim ch-lead">${on.length ? `Up to ${F.MOST} at a time.` : 'A big number and some weeks to get there. Just log what you do: it adds itself up.'}</p>
  <section class="card list-card">${TOTALS.filter((t) => !ids.has(t.id)).map((t) => { const g = F.goalsOf(t, units()); return `<button class="log-row" onclick="totalOpen('${t.id}')">${pic2(t)}<span class="ex-row-main"><span class="ex-row-name">${t.name}</span><span class="ex-row-sub">${amount(t, g[0]).replace(/ .*/, '')} to ${amount(t, g[2])}, ${t.days} days</span></span>${past.some((p) => p.id === t.id && p.over) ? '<span class="tag">✓ Done</span>' : icon('chevron-right')}</button>`; }).join('')}</section>
  ${past.length ? `<h2 class="sec-head">Behind you</h2><section class="card list-card">${past.map((p) => { const t = getTotal(p.id); return `<div class="log-row">${pic2(t)}<span class="ex-row-main"><span class="ex-row-name">${t.name}</span><span class="ex-row-sub">${p.over ? 'Made it' : 'Left there'}${p.got ? `, ${amount(t, p.got)}` : ''} · ${new Date(p.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span></span></div>`; }).join('')}</section>` : ''}`;
}
let _size = 1;
function totalBody(t) {
  const run = all().find((o) => o.t.id === t.id), g = F.goalsOf(t, units());
  if (run) { const per = Math.ceil(Math.max(0, run.x.goal - run.n) / Math.max(1, run.s.left)); return `<p class="pg-lead">${t.blurb}</p><p class="ch-target ft-sum"><b>${amount(t, run.n)}</b><span>of ${amount(t, run.x.goal)}, ${leftText(run.s)}</span></p>${bar(run.s, run.name)}<p class="pg-say">${run.s.done ? 'You made it.' : ['days', 'muscles', 'fresh', 'kinds', 'early', 'weekends', 'stretch', 'nights'].includes(t.of) ? `${amount(t, run.x.goal - run.n)} to go.` : `About ${amount(t, per)} a day from here.`}</p><button class="quiet-danger" onclick="totalStop('${t.id}')">Stop this one</button>`; }
  return `<p class="pg-lead">${t.blurb}</p><h3 class="brief-h">In ${t.days} days</h3><div class="snd-chips" role="group" aria-label="How much">${g.map((n, i) => `<button class="seg-btn${i === _size ? ' active' : ''}" aria-pressed="${i === _size}" onclick="totalSize('${t.id}',${i})">${amount(t, n)}</button>`).join('')}</div>
    <p class="dim fs14">It starts today, and what you log counts by itself. If the days run out there is another week to be had. Making it earns the title “${t.reward}”.</p>`;
}
window.totalOpen = (id) => { const t = getTotal(id); if (!t) return; const on = all(), run = on.some((o) => o.t.id === id), full = on.length >= F.MOST; if (!run) _size = state.profile?.level === 'beginner' ? 0 : 1; sheet({ id: 'total', title: run ? nameFor(t, on.find((o) => o.t.id === id).x.goal) : t.name, width: 520, body: totalBody(t), foot: run ? '' : full ? `<p class="dim fs14 ft-full">You have ${F.MOST} going. Finish or stop one first.</p>` : `<button class="btn btn-fire btn-lg w100" onclick="totalStart('${id}')">Start today</button>` }); };
window.totalSize = (id, i) => { _size = i; cue('select'); const b = document.querySelector('#total .modal-body'), t = getTotal(id); if (b && t) { b.innerHTML = totalBody(t); b.querySelector('.seg-btn.active').focus({ preventScroll: true }); } };
const snap = () => JSON.parse(JSON.stringify({ t: totals(), p: cleanPast(state.challengesPast) })), undo = (b) => ({ label: 'Undo', fn: () => { play().totals = b.t; state.challengesPast = b.p; save(); redraw(); } });
window.totalStart = (id) => { const t = getTotal(id), b = snap(), l = play().totals; if (!t || l.length >= F.MOST || l.some((x) => x.id === id)) return; const goal = F.goalsOf(t, units())[_size]; l.push({ id, goal, days: t.days, startedAt: today() }); save(); cue('start'); window.closeSheet('total'); window.challengeGo('totals'); window.scrollTo(0, 0); toast(`${nameFor(t, goal)} started`, { action: undo(b) }); };
// The day a total was reached, which may be well before the title is taken.
function reachedOn({ t, x, n }) { if (n < x.goal) return today(); let lo = 1, hi = x.days; while (lo < hi) { const m = (lo + hi) >> 1; if (countFor(t, { ...x, days: m }) >= x.goal) hi = m; else lo = m + 1; } return F.lastDay({ ...x, days: lo }); }
function shelve(id, over) { const b = snap(), o = all().find((v) => v.t.id === id); if (!o) return null; state.challengesPast = [{ id, at: Date.now(), over, best: null, after: null, got: o.n, log: [{ d: over ? reachedOn(o) : today(), n: Math.min(2000, Math.round(o.n)) }] }, ...b.p].slice(0, 60); play().totals = totals().filter((x) => x.id !== id); save(); window.closeSheet('total'); redraw(); return b; }
window.totalStop = (id) => { const b = shelve(id, false); if (b) toast('Put behind you', { action: undo(b) }); };
window.totalTake = (id) => { const o = all().find((v) => v.t.id === id); if (!o?.s.done) return; const b = shelve(id, true); cue('achievement'); toast(`“${o.t.reward}” is yours, under Rank & Awards`, { action: undo(b) }); };
window.totalMore = (id) => { const b = snap(), x = play().totals.find((v) => v.id === id); if (!x) return; x.days = Math.min(120, x.days - F.daysLeft(x, today()) + 1 + 6); save(); cue('start'); redraw(); toast('Seven more days', { action: undo(b) }); };

/** For In review and the story: what was taken on between two days, in words. */
export function tookOnRows(from, to) {
  const l = F.tookOn({ sessions: everySession(), daily: [state.challenge, ...cleanPast(state.challengesPast)], made: all().filter((o) => o.s.done).map((o) => ({ id: o.t.id, d: reachedOn(o), got: o.n })) }, from, to);
  return l.map((x) => {
    if (x.kind === 'feat') { const f = getFeat(x.id), lv = F.hasLevels(f) && x.lv !== 'std' ? F.LEVELS.find(([k]) => k === x.lv)[1] : '', by = F.unitOf(f) === 'time' ? fmtTime(x.by) : F.unitOf(f) === 'rounds' ? score(f, x.by) : x.by.toLocaleString();
      return { ...x, name: f.name, pic: pic(F.movesOf(f)[0]), sub: [lv, x.n === 1 ? 'Once' : `${x.n} times`].filter(Boolean).join(', '), val: score(f, x.best), ch: x.up ? (F.lessIsMore(f) ? `${by} faster` : `+${by}`) : '', go: `workoutOpen(${x.t})` }; }
    if (x.kind === 'total') { const t = getTotal(x.id); return { ...x, name: t.name, pic: pic2(t), sub: 'Made it', val: x.got ? amount(t, x.got) : '✓', ch: '', go: "challengeGo('totals')" }; }
    const c = getChallenge(x.id), sec = /^seconds/.test(c.unit), some = /moved|session/.test(c.unit) ? '' : sec && x.sum >= 180 ? `${Math.round(x.sum / 60)} min` : `${x.sum.toLocaleString()} ${c.unit}`;
    return { ...x, name: c.name, pic: c.exId && EXERCISES[c.exId] ? pic(c.exId) : `<span class="ex-thumb log-ic">${c.icon}</span>`, sub: `${x.done ? `Finished, ${plural(x.n, 'day')}` : plural(x.n, 'day')}${x.best && x.after ? `. In one go: ${x.best}, then ${x.after}` : ''}`, val: some || `${x.n}`, ch: '', go: "challengeGo('daily')" };
  });
}

/** One row on Today: what is reached first, then the one that ends soonest. */
export function totalRowHTML() {
  const l = all().filter((o) => !(o.s.over && F.daysLeft(o.x, today()) < -14)); if (!l.length) return ''; const o = l.find((v) => v.s.done) || l.slice().sort((a, b) => a.s.left - b.s.left)[0];
  return `<button class="ex-row" onclick="challengeGo('totals')">${pic2(o.t)}<span class="ex-row-main"><span class="ex-row-name">${o.name}</span><span class="ex-row-sub">${o.s.done ? 'You made it. Take the title' : o.s.over ? `${amount(o.t, o.n)}. The days are over` : `${amount(o.t, o.n)} of ${amount(o.t, o.x.goal)}, ${leftText(o.s)}`}</span></span>${icon('chevron-right')}</button>`;
}
/** One that came in a link, with what there is to beat. */
export function dareOwn(id, v) { _dare = v > 0 ? { id, lv: 'std', dare: v } : null; window.challengeGo('now'); window.featOpen(id); }
/** What there is at the top of Train's row. */
export const challengeWords = () => { const n = totals().length + (state.challenge ? 1 : 0); return n ? `${n} going` : `${FEATS.length} for right now, and more for a month`; };
window.addEventListener('pagehide', () => { if (NOW) keep(); });
