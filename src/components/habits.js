// ═══════════════════════════════════════════
//   FITNESS FORGE — Habits
//   On Log, under the day: each habit with a round button to tick. Its name
//   opens the last weeks, where any day can be put right. The sums are in
//   engine/habits.js. Nothing here is judged, rewarded or reminded of.
// ═══════════════════════════════════════════

import { state, putHabits, localDateStr } from '../store.js';
import { addHabit, renameHabit, tick, lately, weeks, MOST } from '../engine/habits.js';
import { icon, sheet, toast, sure } from './ui.js';
import { cue } from './feedback.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const today = () => localDateStr(), again = () => window.refreshCurrentPage?.(), L = () => state.habits, of = (id) => L().find((h) => h.id === id);
const IDEAS = ['Creatine', 'Vitamins', 'A walk', 'Stretching', 'Fruit and vegetables', 'No alcohol', 'In bed on time', 'No phone in bed'];
const sayDay = (d) => new Date(`${d}T12:00`).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
const howOften = (h) => { const x = lately(h, today()); return !x.of ? 'Starts today' : x.of < 30 ? `${x.n} of ${x.of} ${x.of === 1 ? 'day' : 'days'} so far` : `${x.n} of the last 30 days`; };

/** The card on Log, for the day looked at. */
export function habitsHTML(d) {
  if (!L().length) return d !== today() ? '' : `<p class="lg-miss">Something to tick off each day, like a walk or creatine? <button class="sec-link" onclick="habitNew()">Add a habit</button></p>`;
  return `<section class="card list-card" id="lg-habits"><div class="card-head hiit-h"><h2>Habits</h2>${L().length < MOST ? '<button class="sec-link" onclick="habitNew()" aria-label="Add a habit">Add</button>' : ''}</div>${L().map((h) => { const on = h.days.includes(d);
    return `<div class="hb-row"><button class="hb-name" onclick="habitOpen(${h.id})"><span class="ex-row-name">${esc(h.name)}</span><span class="ex-row-sub">${howOften(h)}</span></button><button class="hb-tick${on ? ' is-on' : ''}" aria-pressed="${on}" aria-label="${esc(h.name)}, done" onclick="habitTick(${h.id},'${d}')">${on ? '✓' : ''}</button></div>`; }).join('')}</section>`;
}
function set(next, say = '') { const was = L(); const good = putHabits(next); again(); body(); if (good === false) toast('Not saved: storage is full', { type: 'danger' }); else if (say) toast(say, { action: { label: 'Undo', fn: () => { putHabits(was); again(); body(); } } }); }
const held = (fn) => { const at = document.activeElement?.getAttribute?.('onclick'); fn(); if (at) [...document.querySelectorAll('.sheet button, .page.active button')].find((x) => x.getAttribute('onclick') === at)?.focus({ preventScroll: true }); };
window.habitTick = (id, d) => { const h = of(id); if (!h || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today()) return; cue('select'); held(() => set(tick(L(), id, d))); };

// ── ONE OF THEM ─────────────────────────────────────────────────────────────
let H = null, N = 6;    // the one that is open, and how many weeks
function body() {
  const b = document.querySelector('#habit .modal-body'), h = H && of(H); if (!b || !h) return; const t = today();
  b.innerHTML = `<div class="big-n">${lately(h, t).n}<small>${lately(h, t).of < 30 ? `of ${lately(h, t).of || 1} ${lately(h, t).of > 1 ? 'days' : 'day'} so far` : 'of the last 30 days'}</small></div>
  <div class="hb-weeks" role="group" aria-label="The last ${N} weeks">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span class="rv-dow" aria-hidden="true">${x}</span>`).join('')}${weeks(h, t, N).flat().map((x) => (x.out ? '<i></i>' : `<button class="hb-day${x.on ? ' is-on' : ''}${x.d === t ? ' is-now' : ''}" aria-pressed="${x.on}" aria-label="${sayDay(x.d)}" onclick="habitTick(${h.id},'${x.d}')">${Number(x.d.slice(8))}</button>`)).join('')}</div>
  ${N < 26 ? '<button class="sec-link" onclick="habitMore()">Show more weeks</button>' : ''}
  <p class="dim fs14">Tap a day to tick it, or to take it back.</p>
  <label class="pa-f"><span>Name</span><input class="input" id="hb-name" maxlength="40" value="${esc(h.name)}" onchange="habitName(this.value)"></label><p class="fd-bad" id="hb-bad" role="alert"></p>
  <button class="quiet-danger" onclick="habitDrop()">Delete this habit</button>`;
}
window.habitOpen = (id) => { const h = of(id); if (!h) return; H = id; N = 6; sheet({ id: 'habit', title: esc(h.name), width: 460, body: '', foot: '<button class="btn btn-secondary btn-lg w100" onclick="closeSheet(\'habit\')">Close</button>', onClose: () => { H = null; } }); body(); };
window.habitMore = () => { N = 26; body(); document.querySelector('#habit .hb-day')?.focus({ preventScroll: true }); };
const WHY = { name: 'Give it a name.', twice: 'You have one with that name.', many: `${MOST} habits is the most. Delete one first.` };
window.habitName = (v) => { const h = of(H); if (!h || v === h.name) return; const next = renameHabit(L(), H, v); if (typeof next === 'string') { document.getElementById('hb-bad').textContent = WHY[next]; return; } set(next, 'Renamed'); const t = document.querySelector('#habit .modal-title, #habit h2'); if (t) t.textContent = of(H).name; };
window.habitDrop = async () => { const h = of(H); if (!h || (h.days.length && !await sure(`Delete ${esc(h.name)}? Its ${h.days.length} ${h.days.length === 1 ? 'day goes' : 'days go'} with it.`, 'Delete'))) return; window.closeSheet('habit'); set(L().filter((x) => x.id !== h.id), 'Habit deleted'); };

// ── A NEW ONE ───────────────────────────────────────────────────────────────
window.habitNew = () => {
  const l = IDEAS.filter((x) => !L().some((h) => h.name.toLowerCase() === x.toLowerCase()));
  sheet({ id: 'habit-new', title: 'Add a habit', width: 460, body: `<label class="pa-f"><span>What do you want to tick off?</span><input class="input" id="hn" maxlength="40" placeholder="Ten minutes outside" autocomplete="off" oninput="document.getElementById('hn-bad').textContent = ''"></label><p class="fd-bad" id="hn-bad" role="alert"></p><h3 class="brief-h">Or one of these</h3><div class="snd-chips" role="group" aria-label="Ideas">${l.map((x) => `<button class="seg-btn" onclick="habitAdd('${x}')">${x}</button>`).join('')}</div><p class="dim fs14 hb-note">It is on Log every day. There is no reminder, so do not use it for medicine you must not miss.</p>`, foot: '<button class="btn btn-fire btn-lg w100" onclick="habitAdd()">Add</button>' });
};
window.habitAdd = (name = null) => { const next = addHabit(L(), name ?? document.getElementById('hn')?.value ?? '', today()); if (typeof next === 'string') { const b = document.getElementById('hn-bad'); if (b) b.textContent = WHY[next]; if (name == null) document.getElementById('hn')?.focus(); return; } window.closeSheet('habit-new'); cue('select'); set(next, `${next.at(-1).name} is on Log now`); };
/** From search: the page it is on, and a new one when there is none. */
window.habitsGo = () => { window.navigate('log'); if (!L().length) window.habitNew(); else document.getElementById('lg-habits')?.scrollIntoView({ block: 'center' }); };
