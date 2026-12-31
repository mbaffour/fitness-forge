// ═══════════════════════════════════════════
//   FITNESS FORGE — Training with someone
//   Two people, one phone: the other one's sets have a row of their own under
//   yours, in the workout under way. They never count as yours. Afterwards
//   they can be sent as a link, and go into that person's own log.
//
//   session.mate  { name, sets: { exId: [{ w, r } | { h, r } | { b, r } | { s, w? }] }, now: { exId: { w, r } } }
//                 session.left: the same, for whoever went before the end
//                 w in lbs, h the help of a machine, b a band; `now` is what is typed for their next set
//   state.mates   [{ name, at, last: { exId: { w, r } | { s } } }], 5 at most
// ═══════════════════════════════════════════

import { state, cleanText, toDisplayWeight, formatWeight, weightUnitLabel, displayName, cleanMateSet } from '../store.js';
import { EXERCISES, BANDS, bandSay } from '../data/exercises.js';
import { sheet, toast, announce } from './ui.js';
import { cue } from './feedback.js';
import { attr, helpSay } from './session-view.js';

let H = null;   // { session(), draw(i), draft(), read(el), count(el, timed), flag(el, why), step(ex, v, dir), side(ex, v), done(ex), after(i) }
export const setMateHooks = (h) => { H = h; };
const mate = () => H?.session()?.mate || null, setsOf = (m, id) => m?.sets[id] || [];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const known = (name) => (state.mates || []).find((x) => x.name.toLowerCase() === name.toLowerCase());
const one = (x, unit = true) => (x.s ? `${x.w > 0 ? `${formatWeight(x.w, unit)} × ` : ''}${x.s}s` : x.b ? `${bandSay(x.b)} × ${x.r}` : x.h != null ? `${helpSay(x.h)} × ${x.r}` : x.w > 0 ? `${formatWeight(x.w, unit)} × ${x.r}` : `${x.r}`);
export const saySets = (l) => { const same = l.length > 1 && !l[0].s && l.every((x) => !x.s && x.w === l[0].w && x.b === l[0].b && x.h === l[0].h), plain = (x) => !x.s && !(x.w > 0) && !x.b && x.h == null; if (same && !plain(l[0]) && !(l[0].w > 0)) return `${one(l[0])}${l.slice(1).map((x) => `, ${x.r}`).join('')}`; return same ? `${l[0].w > 0 ? `${formatWeight(l[0].w)} × ` : ''}${l.map((x) => x.r).join(', ')}${l[0].w > 0 ? '' : ' reps'}` : l.map((x) => one(x)).join(', ') + (l.length && l.every(plain) ? ' reps' : ''); };

/** They have begun this exercise, or their numbers for it are typed in, and are a set behind. */
export const mateOwes = (ex) => { const m = mate(), n = setsOf(m, ex?.exId).length; return (n > 0 || !!m?.now[ex?.exId]) && n < H.done(ex); };

// ── THEIR ROW ───────────────────────────────────────────────────────────────
export function mateHTML(ex, i, bare) {
  const m = mate(); if (!m) return '';
  const did = setsOf(m, ex.exId), last = did.at(-1) || known(m.name)?.last[ex.exId], kind = H.kind(ex), typed = m.now[ex.exId] || {}, name = attr(m.name), n = did.length + 1;
  const w = typed.w ?? (kind === 'b' ? last?.b || '' : kind === 'h' ? toDisplayWeight(last?.h) || '' : last?.w > 0 ? toDisplayWeight(last.w) : ''), r = typed.r ?? (ex.timed ? last?.s || 30 : last?.r || parseInt(ex.targetReps) || 8);
  const f = (k, val, word, less, more) => `<div class="set-step pal-n" role="group"><button type="button" data-pal="-1" data-f="${k}" aria-label="${less}, ${name}">−</button><input type="text" autocomplete="off" inputmode="${k === 'w' ? 'decimal' : 'numeric'}" data-pal-in="${k}" value="${attr(val)}" placeholder="${word}" aria-label="${word}, ${name}, ${attr(ex.exName)}"><button type="button" data-pal="1" data-f="${k}" aria-label="${more}, ${name}">+</button></div>`;
  return `<div class="pal${mateOwes(ex) ? ' is-owed' : ''}" id="pal-${i}">
    <div class="pal-h"><b>${name}</b><span>${did.length ? saySets(did) : last ? `Last time ${one(last)}` : `Set 1`}</span>${did.length ? `<button class="set-link" onclick="mateBack(${i})" aria-label="Take back ${name}’s last set">Take back</button>` : ''}</div>
    <div class="pal-row">${kind === 'b' ? `<div class="set-step pal-n" role="group"><button type="button" data-pal="-1" data-f="w" aria-label="Lighter band, ${name}">−</button><select class="pal-band" data-pal-in="w" aria-label="Band, ${name}, ${attr(ex.exName)}"><option value="">band</option>${BANDS.slice(1).map((b, k) => `<option value="${k + 1}"${k + 1 === Number(w) ? ' selected' : ''}>${b}</option>`).join('')}</select><button type="button" data-pal="1" data-f="w" aria-label="Stronger band, ${name}">+</button></div>` : bare ? '' : f('w', w, kind === 'h' ? 'help' : weightUnitLabel(), kind === 'h' ? 'Less help' : 'Less weight', kind === 'h' ? 'More help' : 'More weight')}${f('r', r, ex.timed ? 'seconds' : 'reps', ex.timed ? '5 seconds less' : 'One rep fewer', ex.timed ? '5 seconds more' : 'One rep more')}<button class="btn-log-set pal-ok" onclick="mateLog(${i})" aria-label="Log set ${n} for ${name}, ${attr(ex.exName)}">✓</button></div>${bare || kind || H.side(ex, w) == null ? '' : `<p class="set-side" data-pal-side>${H.side(ex, w)}</p>`}
  </div>`;
}
const at = (i) => { const ex = H.session()?.exercises[i], box = document.getElementById(`pal-${i}`); return ex && box ? { ex, box, w: box.querySelector('[data-pal-in="w"]'), r: box.querySelector('[data-pal-in="r"]') } : null; };
const keep = (x) => { const m = mate(); if (m) m.now[x.ex.exId] = { ...(x.w ? { w: x.w.value.slice(0, 8) } : {}), r: x.r.value.slice(0, 5) }; const s = x.box.querySelector('[data-pal-side]'); if (s) s.textContent = H.side(x.ex, x.w.value); };
const boxOf = (el) => at(Number(el.closest('.pal')?.id.slice(4)));
document.addEventListener('input', (e) => { if (e.target.matches?.('[data-pal-in]')) { const x = boxOf(e.target); if (x) keep(x); } });
function step(b) {
  const x = boxOf(b); if (!x) return; const dir = Number(b.dataset.pal), el = x[b.dataset.f], v = parseFloat(String(el.value).replace(',', '.')) || 0;
  el.value = b.dataset.f === 'w' ? (el.tagName === 'SELECT' ? (v ? Math.min(5, Math.max(1, v + dir)) : 3) : H.step(x.ex, v, dir) || '') : x.ex.timed ? Math.min(3600, Math.max(5, (dir > 0 ? Math.floor(v / 5) + 1 : Math.ceil(v / 5) - 1) * 5)) : Math.min(100, Math.max(1, v + dir));
  keep(x); cue('tick');
}
let _h = null, _ran = false;
const stop = () => { clearTimeout(_h); clearInterval(_h); _h = null; };
document.addEventListener('pointerdown', (e) => { const b = e.target.closest?.('[data-pal]'); if (!b || e.button > 0) return; stop(); _ran = false; _h = setTimeout(() => { _ran = true; step(b); _h = setInterval(() => (b.isConnected ? step(b) : stop()), 110); }, 450); });
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, stop);
document.addEventListener('scroll', stop, { passive: true, capture: true });
document.addEventListener('contextmenu', (e) => { if (e.target.closest?.('[data-pal]')) e.preventDefault(); });
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-pal]'); if (!b) return; if (!_ran || !e.detail) step(b); _ran = false; });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('[data-pal-in]')) window.mateLog(Number(e.target.closest('.pal').id.slice(4))); });

window.mateLog = (i) => {
  const x = at(i), m = mate(); if (!x || !m) return;
  const w = x.w ? H.read(x.w) : 0; if (w === null) return H.flag(x.w, 'That weight does not look right.');
  const n = H.count(x.r, x.ex.timed); if (!n) return H.flag(x.r, x.ex.timed ? 'Enter how many seconds.' : 'Enter how many reps.');
  const kind = H.kind(x.ex), set = x.ex.timed ? { s: n, ...(w ? { w } : {}) } : kind === 'h' ? { h: w, r: n } : kind === 'b' && w ? { b: w, r: n } : { w: kind ? 0 : w, r: n }, l = m.sets[x.ex.exId] ||= []; if (l.length >= 20) return;
  l.push(set); delete m.now[x.ex.exId]; cue('setDone');
  const had = x.box.contains(document.activeElement); H.draw(i); H.draft();
  if (had) (document.querySelector(`#next-set-${i} .btn-log-set`) || document.querySelector(`#pal-${i} .pal-ok`))?.focus({ preventScroll: true });
  announce(`${m.name}, set ${l.length} done: ${one(set)}.`); H.after(i);
};
window.mateBack = (i) => { const x = at(i), m = mate(); if (!x || !m) return; m.sets[x.ex.exId]?.pop(); cue('select'); H.draw(i); H.draft(); document.querySelector(`#pal-${i} .pal-ok`)?.focus({ preventScroll: true }); };

// ── WHO ─────────────────────────────────────────────────────────────────────
export const mateLink = () => { const m = mate(); return m ? `<b>${attr(m.name)}</b> is training with you. <button class="set-link" onclick="mateOpen()">Change</button>` : '<button class="set-link" onclick="mateOpen()">Training with someone? Write down their sets too</button>'; };
window.mateOpen = () => {
  const m = mate(), l = (state.mates || []).filter((x) => x.name !== m?.name);
  sheet({ id: 'mate', title: m ? `With ${attr(m.name)}` : 'Training with someone', body: `<p class="dim fs14">${m ? 'Someone else gets a row of their own. What has been written down is kept.' : 'Take turns on one phone. Their sets have a row under yours, and never count as yours. Afterwards you can send them in a link.'}</p>
    ${l.length ? `<div class="chips mt-3">${l.map((x) => `<button class="chip" onclick="mateSet(${state.mates.indexOf(x)})">${attr(x.name)}</button>`).join('')}</div>` : ''}
    <form class="wk-name mt-3" onsubmit="event.preventDefault();mateSet(this.elements.n.value)"><input class="input" name="n" id="mate-n" maxlength="24" placeholder="Their name" aria-label="Their name" autocomplete="off" enterkeyhint="done"><button class="btn btn-fire">${m ? 'Change' : 'Add'}</button></form>`,
    foot: m ? '<button class="btn btn-secondary btn-lg w100" onclick="mateSet(null)">They have left</button>' : '' });
  if (!l.length) setTimeout(() => document.getElementById('mate-n')?.focus(), 60);
};
window.mateSet = (v) => {
  const s = H.session(); if (!s) return;
  // What someone did is kept until the end, to be sent, also once they have gone.
  const go = () => { if (total(s.mate)) s.left = [...(s.left || []), s.mate].slice(-4); delete s.mate; };
  if (v === null) go();
  else {
    const name = typeof v === 'number' ? state.mates[v]?.name : cleanText(v, 24).trim(); if (!name) return document.getElementById('mate-n')?.focus();
    if (s.mate?.name.toLowerCase() === name.toLowerCase()) return window.closeSheet('mate');
    go(); const back = (s.left || []).find((x) => x.name.toLowerCase() === name.toLowerCase());
    s.left = (s.left || []).filter((x) => x !== back); s.mate = back || { name, sets: {}, now: {} };
  }
  window.closeSheet('mate'); cue('select'); H.draw(null); H.draft();
  if (s.mate) announce(`${s.mate.name} has a row under yours now.`); else toast('Just you again');
};

// ── KEEPING IT ──────────────────────────────────────────────────────────────
const total = (m) => Object.values(m?.sets || {}).reduce((a, l) => a + l.length, 0);
/** Everyone in a draft, rebuilt. */
export function cleanMates(s) { const m = cleanMate(s.mate), l = (Array.isArray(s.left) ? s.left : []).map(cleanMate).filter(Boolean).slice(-4); delete s.mate; delete s.left; if (m) s.mate = m; if (l.length) s.left = l; }
function cleanMate(m) {
  const name = typeof m?.name === 'string' ? cleanText(m.name, 24).trim() : ''; if (!name) return null;
  const own = (o) => Object.entries(o && typeof o === 'object' ? o : {}).filter(([id]) => Object.hasOwn(EXERCISES, id));
  return { name, sets: Object.fromEntries(own(m.sets).map(([id, l]) => [id, (Array.isArray(l) ? l : []).map(cleanMateSet).filter(Boolean).slice(0, 20)])), now: Object.fromEntries(own(m.now).map(([id, x]) => [id, Object.fromEntries(['w', 'r'].filter((k) => /^[\d.,]{0,8}$/.test(String(x?.[k] ?? 'x'))).map((k) => [k, String(x[k])]))])) };
}
let _sent = null;
/** At the end of a workout: takes it off the session, which keeps the name, and remembers what they lifted. */
export function mateEnd(session) {
  const all = [...(session.left || []), session.mate].filter(total); delete session.mate; delete session.left; _sent = null;
  if (!all.length) return;
  session.with = all.map((m) => m.name).join(', '); _sent = { all, session }; all.forEach(remember);
}
const much = (x) => x.b || (x.h != null ? -x.h : x.w || 0);
function remember(m) {
  const last = { ...(known(m.name)?.last || {}) }; for (const [id, l] of Object.entries(m.sets)) if (l.length) last[id] = [...l].sort((a, b) => much(b) - much(a) || (b.s || b.r || 0) - (a.s || a.r || 0))[0];
  state.mates = [{ name: m.name, at: Date.now(), last: Object.fromEntries(Object.entries(last).slice(-150)) }, ...(state.mates || []).filter((x) => x.name.toLowerCase() !== m.name.toLowerCase())].slice(0, 5);
}
/** On the summary: what they did, and the link. */
export function mateSumHTML(session) {
  if (_sent?.session !== session) return '';
  return _sent.all.map((m, k) => { const name = attr(m.name); return `<div class="pal-sum"><div><b>${name}</b><span>${plural(total(m), 'set')}, ${plural(Object.values(m.sets).filter((l) => l.length).length, 'exercise')}</span></div><button class="btn btn-secondary" onclick="mateSend(${k})" aria-label="Send ${name} their sets">Send</button></div>`; }).join('');
}
window.mateSend = (k) => {
  const s = _sent?.session, m = _sent?.all[k]; if (!m) return;
  window.doneSend({ kind: 'done', name: s.workoutLabel || 'Workout', by: state.profile?.name ? displayName() : '', at: Date.parse(s.date), min: s.durationMinutes || 0, exercises: s.exercises.map((e) => e.exId).concat(Object.keys(m.sets)).filter((id, k, a) => a.indexOf(id) === k && m.sets[id]?.length).map((id) => ({ id, sets: m.sets[id] })) });
};
