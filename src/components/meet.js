// Meet day: what to open with, what comes next after each try, and the total.
// Opens from Powerlifting Meet Prep, from the three lifts on Progress, from
// search, and from Today while it is under way. Saved as an ordinary workout.
import { state, save, saveOk, logSession, updateStreak, recordPR, everySession, weightUnitLabel, localDateStr } from '../store.js';
import { EXERCISES } from '../data/exercises.js';
import { detectPR } from '../engine/overload.js';
import { warmupSets } from '../engine/session-fit.js';
import * as E from '../engine/meet.js';
import { sheet, toast, announce, icon } from './ui.js';
import { cue } from './feedback.js';
import { wordHTML } from './words.js';
import { healthHardHTML } from './health.js';

const SHORT = { squat_bb: 'Squat', bench_bb: 'Bench press', deadlift: 'Deadlift' }, NTH = ['Opener', 'Second', 'Third'];
const m_ = () => state.meet, say = (w) => `${Number(w).toLocaleString('en-US')} ${m_().u}`;
const fresh = (u = weightUnitLabel(), lifts = E.LIFTS) => { const s = everySession(); return { u, lifts: [...lifts], open: Object.fromEntries(lifts.map((id) => [id, E.planFor(E.maxOf(s, id), u)?.[0] || 0])), tries: Object.fromEntries(lifts.map((id) => [id, []])), at: 0 }; };
// The one to lift next: as planned, or as changed with − and +.
const up = (m) => { const id = E.upNow(m), t = id ? m.tries[id] : []; return id && { id, n: t.length, w: m.w || (m.open[id] ? E.nextTry(t, m.open[id], m.u) : 0), low: t.at(-1)?.w || E.barOf(m.u) }; };
const other = (w, u) => (u === 'kg' ? `${Math.round(w * E.LB * 2) / 2} lbs` : `${Math.round((w / E.LB) * 2) / 2} kg`);

function triesHTML(m, id, now) {
  const t = m.tries[id], rest = m.open[id] ? E.from(m.open[id], m.u) : null; let next = now?.id === id ? now.w : 0;
  return `<div class="meet-tries">${NTH.map((name, i) => {
    const x = t[i]; if (x) return `<button class="meet-try ${x.ok ? 'is-good' : 'is-miss'}" onclick="meetFlip('${id}', ${i})" aria-label="${SHORT[id]}, ${name.toLowerCase()}: ${say(x.w)}, ${x.ok ? 'good' : 'no lift'}. Change it"><span>${name}</span><b>${x.w}</b><small>${x.ok ? '✓ Good' : '✕ No lift'}</small></button>`;
    const on = now?.id === id && i === t.length; let w = 0;
    if (rest) { if (on) w = next; else if (now?.id === id) { next += rest[i] - rest[i - 1]; w = next; } else w = rest[i]; }
    return `<div class="meet-try${on ? ' is-on' : ''}"><span>${name}</span><b>${w || '–'}</b><small>${on ? 'Next' : w ? 'about' : ''}</small></div>`; }).join('')}</div>`;
}
function bodyHTML() {
  const m = m_(), now = up(m), r = E.resultOf(m), none = !r.any;
  const warm = now && !now.n && now.w ? warmupSets(E.toLbs(now.w, m.u), { kg: m.u === 'kg' }).map((x) => `${Math.round(E.inUnit(x.w, m.u) * 2) / 2} × ${x.r}`) : [];
  const head = none ? `${healthHardHTML()}<p class="pg-lead">Three tries at each lift. The heaviest good one counts, and a try is never lighter than the one before.</p>
    <div class="snd-chips" role="group" aria-label="Lifts">${E.LIFTS.map((id) => `<button class="seg-btn${m.lifts.includes(id) ? ' active' : ''}" aria-pressed="${m.lifts.includes(id)}" onclick="meetLift('${id}')">${SHORT[id]}</button>`).join('')}</div>
    <div class="snd-row meet-unit"><div><div class="snd-name">The bar is loaded in</div><div class="snd-note">Many meets use kilos everywhere</div></div><div class="seg" role="group" aria-label="The bar is loaded in">${['kg', 'lbs'].map((u) => `<button class="seg-btn${m.u === u ? ' active' : ''}" aria-pressed="${m.u === u}" onclick="meetUnit('${u}')">${u}</button>`).join('')}</div></div>` : '';
  const score = `<div class="meet-sum"><div class="big-n">${r.out ? '–' : r.total ? r.total.toLocaleString('en-US') : m.lifts.every((id) => m.open[id]) ? m.lifts.reduce((a, id) => a + E.from(m.open[id], m.u)[2], 0).toLocaleString('en-US') : '–'}<small>${m.u}</small></div><div class="big-sub">${r.out ? 'No total: one lift has no good try. The others still count for you' : r.done ? 'Your total' : r.total ? 'Total so far' : m.lifts.every((id) => m.open[id]) ? 'If every third one goes up' : 'Your total will stand here'}</div></div>`;
  const card = (id) => { const on = now?.id === id, x = r.l.find((l) => l.id === id); return `<section class="meet-lift${on ? ' is-on' : ''}"><div class="meet-h"><h3>${SHORT[id]}</h3><span>${x.best ? `Best ${say(x.best)}` : ''}</span></div>${triesHTML(m, id, now)}${!on ? '' : `
    <div class="fd-step meet-step"><button aria-label="Lighter" onclick="meetBy(-1)" ${!now.w || now.w <= now.low ? 'disabled' : ''}>−</button><b><input class="meet-in" id="meet-w" type="text" inputmode="decimal" value="${now.w || ''}" placeholder="0" aria-label="${NTH[now.n]} ${SHORT[id].toLowerCase()}, ${m.u}" onchange="meetSet(this.value)"><small>${m.u}${now.w ? ` · ${other(now.w, m.u)}` : ''}</small></b><button aria-label="Heavier" onclick="meetBy(1)">+</button></div>
    <p class="meet-why">${whyHTML(m, now)}</p>${warm.length ? `<p class="meet-warm"><b>Warm up</b>${warm.join(', ')}</p>` : ''}
    <div class="sure-acts"><button class="btn btn-secondary btn-lg" onclick="meetDid(false)" ${now.w ? '' : 'disabled'}>No lift</button><button class="btn btn-fire btn-lg" onclick="meetDid(true)" ${now.w ? '' : 'disabled'}>Good lift</button></div>`}</section>`; };
  return `${head}${score}${m.lifts.map(card).join('')}${r.any ? '<button class="quiet-danger" onclick="meetClear()">Start over</button>' : ''}`;
}
function whyHTML(m, now) {
  const last = m.tries[now.id].at(-1);
  if (!now.w) return 'Type a weight you could do for three on a bad day.';
  if (!now.n) return `Something you could do for three on a bad day. It is about nine tenths of your ${wordHTML('max', 'estimated max')}.`;
  if (!last.ok) return now.n === 2 && !E.bestOf(m.tries[now.id]) ? 'The last one, and none is in yet. Take the same again.' : 'The same again. Go up only if it was close and the mistake was small.';
  return now.n === 2 ? 'For the best one of the day. Less if the last was slow, more if it flew.' : 'Close to your best, and still one you expect to get.';
}
const foot = () => { const r = E.resultOf(m_()); return r.good ? `<button class="btn ${r.done ? 'btn-fire' : 'btn-secondary'} btn-lg w100" onclick="meetSave()">${r.done ? 'Save it' : 'Finish here and save'}</button>` : ''; };
// Drawn again where it stands: closing and opening it would move the page.
const draw = (focus = '') => {
  const el = document.getElementById('meet'), b = el?.querySelector('.modal-body'); if (!b) return; const y = b.scrollTop, f = foot(); b.innerHTML = bodyHTML(); b.scrollTop = y;
  let ft = el.querySelector('.sheet-foot'); if (f && !ft) { ft = document.createElement('div'); ft.className = 'sheet-foot'; b.after(ft); } if (ft) { if (f) ft.innerHTML = f; else ft.remove(); }
  if (focus) el.querySelector(focus)?.focus({ preventScroll: true });
};
const show = () => sheet({ id: 'meet', title: 'Meet day', width: 560, body: bodyHTML(), foot: foot(), onClose: () => { if (document.getElementById('page-dashboard')?.classList.contains('active')) window.refreshCurrentPage?.(); } });
window.meetOpen = () => { if (!m_() || (!m_().set && !E.resultOf(m_()).any)) state.meet = fresh(m_()?.u, m_()?.lifts); show(); };
window.meetUnit = (u) => { const m = m_(); if (!m || E.resultOf(m).any || !['kg', 'lbs'].includes(u) || u === m.u) return; for (const id of m.lifts) if (m.open[id]) m.open[id] = E.fit(E.inUnit(E.toLbs(m.open[id], m.u), u), u); m.u = u; m.set = true; delete m.w; save(); cue('select'); draw(); };
window.meetLift = (id) => {
  const m = m_(); if (!m || E.resultOf(m).any || !E.LIFTS.includes(id)) return; const on = m.lifts.includes(id); if (on && m.lifts.length < 2) { cue('error'); return toast('Keep at least one lift', { type: 'danger' }); }
  const was = m.open, lifts = E.LIFTS.filter((x) => (x === id ? !on : m.lifts.includes(x))); state.meet = { ...fresh(m.u, lifts) }; for (const x of lifts) if (was[x]) state.meet.open[x] = was[x]; state.meet.set = true; save(); cue('select'); draw();
};
const put = (w) => { const m = m_(), now = m && up(m); if (!now) return; const v = Math.max(now.low, E.fit(w, m.u)); if (!now.n) { m.open[now.id] = v; m.set = true; delete m.w; } else m.w = v; save(); };
window.meetBy = (d) => { const m = m_(), now = m && up(m); if (!now) return; put((now.w || E.barOf(m.u)) + (now.w ? d * E.stepOf(m.u) : 0)); cue('select'); draw(`.meet-step button[aria-label="${d > 0 ? 'Heavier' : 'Lighter'}"]:not([disabled])`); };
window.meetSet = (v) => { const n = Number(String(v).replace(',', '.')); if (n > 0 && n <= 1400) put(n); else if (String(v).trim()) { cue('error'); toast('Type a weight', { type: 'danger' }); } draw(); };
window.meetDid = (ok) => {
  const m = m_(), now = m && up(m); if (!now?.w) return; const back = JSON.parse(JSON.stringify(m));
  m.tries[now.id].push({ w: now.w, ok: !!ok }); delete m.w; m.at ||= Date.now(); save(); cue(ok ? 'set' : 'warmup');
  const nx = up(m), r = E.resultOf(m); draw(); document.querySelector('#meet .meet-lift.is-on')?.scrollIntoView({ block: 'nearest' });
  announce(`${SHORT[now.id]} ${say(now.w)}, ${ok ? 'good' : 'no lift'}. ${nx ? `Next: ${SHORT[nx.id]}${nx.w ? ` ${say(nx.w)}` : ''}` : r.out ? 'That was the last one' : `That was the last one. Your total is ${say(r.total)}`}`);
  toast(`${SHORT[now.id]} ${say(now.w)}: ${ok ? 'good' : 'no lift'}`, { action: { label: 'Undo', fn: () => { state.meet = back; save(); if (document.getElementById('meet')) draw(); } } });
};
// The judges may change their minds, and a thumb may slip.
window.meetFlip = (id, i) => { const m = m_(), t = m?.tries[id]?.[i]; if (!t) return; t.ok = !t.ok; delete m.w; save(); cue('select'); announce(`${SHORT[id]} ${say(t.w)}, ${t.ok ? 'good' : 'no lift'}`); draw(`[onclick="meetFlip('${id}', ${i})"]`); };
window.meetClear = () => { const back = m_(); state.meet = fresh(back?.u, back?.lifts); save(); draw(); toast('Started over', { action: { label: 'Undo', fn: () => { state.meet = back; save(); if (document.getElementById('meet')) draw(); } } }); };
window.meetSave = () => {
  const m = m_(), r = m && E.resultOf(m); if (!r?.good) return;
  const when = new Date(Date.now() - m.at > 20 * 36e5 ? m.at : Date.now()).toISOString(), prs = { ...state.prs }, prExIds = [], streak = state.streak && { ...state.streak };
  const exercises = m.lifts.filter((id) => E.bestOf(m.tries[id])).map((id) => ({ exId: id, exName: EXERCISES[id].name, muscle: EXERCISES[id].muscle || '', targetSets: 3, targetReps: '1', timed: false, sets: m.tries[id].filter((t) => t.ok).map((t, i) => ({ setNum: i + 1, weight: Math.round(E.toLbs(t.w, m.u) * 100) / 100, reps: 1, completed: true })) }));
  for (const e of exercises) for (const x of e.sets) { const had = prs[e.exId]?.e1rm > 0; if (detectPR(e.exId, x.weight, 1, state.prs).isPR && recordPR(e.exId, x.weight, 1, when) && had && !prExIds.includes(e.exId)) prExIds.push(e.exId); }
  const missed = m.lifts.flatMap((id) => m.tries[id].filter((t) => !t.ok).map((t) => `${SHORT[id]} ${say(t.w)}`)), notes = [r.whole && m.lifts.length > 1 ? `Total ${say(r.total)}.` : '', missed.length ? `No lift: ${missed.join(', ')}.` : ''].filter(Boolean).join(' ');
  const day = localDateStr(new Date(when).toISOString()), past = day !== localDateStr();
  state.meet = null;
  logSession({ workoutId: 'meet', workoutLabel: 'Meet', workoutType: 'strength', date: when, durationMinutes: Math.max(1, Math.min(480, Math.round((Date.parse(when) - m.at) / 6e4))), totalVolume: Math.round(exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.weight, 0), 0)), prExIds, notes, exercises, ...(past ? { past: { day, min: 1 } } : {}) });
  if (!past) updateStreak();
  if (!saveOk()) { state.meet = m; state.prs = prs; if (streak) state.streak = streak; state.sessions = state.sessions.filter((s) => s.date !== when); state.workoutLog = state.workoutLog.filter((s) => s.date !== when); cue('error'); return toast('Not saved: storage is full. Back up in Settings.', { type: 'danger' }); }
  cue(prExIds.length ? 'pr' : 'finish'); window.closeSheet('meet'); window.refreshCurrentPage?.(); toast(r.whole && m.lifts.length > 1 ? `Your total: ${r.total.toLocaleString('en-US')} ${m.u}` : 'Meet saved'); setTimeout(() => window.workoutOpen?.(Date.parse(when)), 250);
};
// Today's row while one is under way, for two days at most.
export function meetRowHTML() {
  const m = m_(), r = m && E.resultOf(m); if (!r?.any || Date.now() - m.at > 48 * 36e5) return ''; const n = up(m);
  return `<section class="card list-card"><button class="ex-row" id="today-meet" onclick="meetOpen()"><span class="ex-thumb log-ic" aria-hidden="true">${icon('trophy')}</span><span class="ex-row-main"><span class="ex-row-name">Meet day</span><span class="ex-row-sub">${n ? `Next: ${SHORT[n.id].toLowerCase()}${n.w ? `, ${say(n.w)}` : ''}` : 'All done. Save it'}</span></span>${icon('chevron-right')}</button></section>`;
}
