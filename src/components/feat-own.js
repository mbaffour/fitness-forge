// ═══════════════════════════════════════════
//   FITNESS FORGE — A workout of one's own against the clock
//   The sheet one is made in (Train → Challenges → Your own): for time, as
//   many rounds as possible, or a move every minute. What it is and how it is
//   scored is engine/feats.js; it runs on the screen of feats.js. Sent as a
//   link (kind 'feat' in share-link.js).
// ═══════════════════════════════════════════
import { save, putOwn, cleanText, everySession, getOwnedItems, clampWeight, toDisplayWeight, toStoredWeight, weightUnitLabel } from '../store.js';
import { EXERCISES } from '../data/exercises.js';
import { getFeat, ownFeats } from '../data/challenges.js';
import { OWN_MOST, OWN_MOVES, cleanOwnFeat, moveUnit, sameOwn } from '../engine/feats.js';
import { openPicker } from './picker.js';
import { exThumbHTML } from './modal.js';
import { sheet, toast, icon } from './ui.js';
import { cue } from './feedback.js';

const attr = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const KINDS = [['time', 'For time', 'Get through it all. The quicker, the better.'], ['amrap', 'Rounds', 'As many rounds as you can before the time is up.'], ['every', 'Every minute', 'A move at the start of each minute, in turn. The rest of it is rest.']];
const WORD = { reps: 'Reps', s: 'Seconds', m: 'Meters' }, FIRST = { reps: 10, s: 30, m: 400 };
const nameOf = (id) => EXERCISES[id]?.name || 'An exercise you deleted', has = (id) => !!EXERCISES[id];
// A weight is asked for where the exercise has one to hold; a band or the floor has none.
const loads = (id) => moveUnit(id) !== 'm' && (EXERCISES[id]?.requires || []).some((r) => ['barbell', 'dumbbells', 'kettlebell', 'machine', 'cable', 'medicine_ball'].includes(r));
const refresh = () => window.refreshCurrentPage?.();

let B = null;      // { id, name, kind, moves: [[id, n, w]], rounds, steps: text or null, mins, was }
const step = (v, lo, hi, k, what) => `<span class="pl-step"><button aria-label="Fewer ${what}" onclick="ownBy('${k}',-1)" ${v <= lo ? 'disabled' : ''}>−</button><b>${v}</b><button aria-label="More ${what}" onclick="ownBy('${k}',1)" ${v >= hi ? 'disabled' : ''}>+</button></span>`;
function moveHTML([id, n, w], i) {
  const u = moveUnit(id), down = B.kind === 'time' && B.steps != null && u === 'reps', nm = attr(nameOf(id));
  return `<li class="own-move"><div class="own-top">${has(id) ? exThumbHTML({ ...EXERCISES[id], id }) : ''}<b>${nm}</b><button class="bs-x" aria-label="Move ${nm} up" onclick="ownUp(${i})" ${i ? '' : 'disabled'}>↑</button><button class="bs-x" aria-label="Take out ${nm}" onclick="ownTake(${i})">✕</button></div>
    <div class="own-nums">${down ? '' : `<label>${WORD[u]}<input class="input" type="number" inputmode="numeric" min="1" value="${n}" oninput="ownNum(${i},1,this.value)" aria-label="${WORD[u]}, ${nm}"></label>`}${loads(id) ? `<label>Weight, ${weightUnitLabel()}<input class="input" type="text" inputmode="decimal" autocomplete="off" placeholder="none" value="${w ? toDisplayWeight(w) : ''}" oninput="ownNum(${i},2,this.value)" aria-label="Weight in ${weightUnitLabel()}, ${nm}"></label>` : ''}</div></li>`;
}
function body() {
  const k = B.kind, same = B.steps == null;
  return `<label class="hiit-f">Name<input class="input" id="own-name" maxlength="40" value="${attr(B.name)}" placeholder="My workout" autocomplete="off" oninput="ownName(this.value)"></label>
  <div class="one-of own-kind" role="group" aria-label="What kind">${KINDS.map(([id, l]) => `<button class="seg-btn${id === k ? ' active' : ''}" aria-pressed="${id === k}" onclick="ownKind('${id}')">${l}</button>`).join('')}</div>
  <p class="dim fs14 own-about">${KINDS.find(([id]) => id === k)[2]}</p>
  ${k === 'time' ? `<div class="snd-chips" role="group" aria-label="Reps each round"><button class="seg-btn${same ? ' active' : ''}" aria-pressed="${same}" onclick="ownSteps(false)">Every round the same</button><button class="seg-btn${same ? '' : ' active'}" aria-pressed="${!same}" onclick="ownSteps(true)">Each round its own</button></div>
  ${same ? `<div class="pl-row"><span>Rounds</span>${step(B.rounds, 1, 30, 'rounds', 'rounds')}</div>` : `<label class="hiit-f own-steps">Reps of each move, round by round<input class="input" value="${attr(B.steps)}" inputmode="text" autocomplete="off" placeholder="21, 15, 9" oninput="ownStepText(this.value)"></label>`}` : `<div class="pl-row"><span>Minutes</span>${step(B.mins, 1, 60, 'mins', 'minutes')}</div>`}
  ${B.moves.length ? `<ol class="own-moves">${B.moves.map(moveHTML).join('')}</ol>` : '<p class="dim hiit-lead own-none">Now pick the exercises, in the order you do them.</p>'}
  <button class="btn btn-secondary w100 hiit-add" onclick="ownPick()">${icon('plus')} Add exercises</button>
  ${B.was ? '<button class="quiet-danger" onclick="ownDrop()">Delete this workout</button>' : ''}`;
}
function draw(at = '') {
  const b = document.querySelector('#feat-own .modal-body'); if (!b) return; const f = document.activeElement?.getAttribute?.('aria-label'), y = b.scrollTop;
  b.innerHTML = body(); b.scrollTop = y; document.querySelectorAll('#feat-own .sheet-foot .btn').forEach((x) => { x.disabled = !B.moves.length; });
  (at ? b.querySelector(at) : f && b.querySelector(`[aria-label="${CSS.escape(f)}"]:not(:disabled)`))?.focus({ preventScroll: true });
}
window.ownFeat = (id = null) => {
  const f = id && getFeat(id); if (id && !f?.own) return; window.closeSheet('feat');
  B = f ? { id: f.id, name: f.name, kind: f.kind, moves: f.moves.map((m) => [...m]), rounds: f.rounds || 3, steps: f.steps ? f.steps.join(', ') : null, mins: f.mins || 12, was: f } : { id: null, name: '', kind: 'time', moves: [], rounds: 3, steps: null, mins: 12, was: null };
  const off = B.moves.length ? '' : 'disabled';
  sheet({ id: 'feat-own', title: f ? 'Your workout' : 'Make your own', width: 560, body: body(), onClose: () => { B = null; }, foot: `<div class="sure-acts"><button class="btn btn-secondary btn-lg" onclick="ownKeep()" ${off}>Save</button><button class="btn btn-fire btn-lg" onclick="ownKeep(true)" ${off}>Start</button></div>` });
};
/** From the timer: the kind is chosen already. */
window.ownFeatOf = (kind) => { window.ownFeat(); if (KINDS.some(([k]) => k === kind)) window.ownKind(kind); };
window.ownName = (v) => { if (B) B.name = v; };
window.ownKind = (k) => { if (!B) return; B.kind = k; cue('select'); draw('.own-kind .active'); };
window.ownSteps = (on) => { if (!B) return; B.steps = on ? B.steps ?? '21, 15, 9' : null; cue('select'); draw(on ? '.own-steps input' : '.snd-chips .active'); };
window.ownStepText = (v) => { if (B) B.steps = v; };
window.ownBy = (k, d) => { if (!B) return; B[k] = Math.max(1, Math.min(k === 'mins' ? 60 : 30, B[k] + d)); cue('select'); draw(); };
window.ownNum = (i, at, v) => { const m = B?.moves[i]; if (!m) return; const n = Number(String(v).replace(',', '.')); if (at === 1) m[1] = n; else m[2] = n > 0 ? clampWeight(toStoredWeight(n)) : 0; };
window.ownUp = (i) => { if (!B || !i) return; const l = B.moves; [l[i - 1], l[i]] = [l[i], l[i - 1]]; cue('select'); draw(`.own-move:nth-child(${i}) .bs-x:not(:disabled)`); };
window.ownTake = (i) => { if (!B) return; const was = B.moves, c = B; B.moves = was.filter((_, j) => j !== i); draw('.hiit-add'); toast(`${nameOf(was[i][0])} taken out`, { action: { label: 'Undo', fn: () => { if (B === c) { B.moves = was; draw(); } } } }); };
window.ownPick = () => {
  if (!B) return; openPicker({ title: 'Add exercises', owned: getOwnedItems(), on: () => new Set(B?.moves.map(([id]) => id)), onClose: () => { if (B) draw('.hiit-add'); }, done: () => (B?.moves.length ? `Done, ${B.moves.length} picked` : 'Done'),
    pick: (id) => { if (!B || !has(id)) return; if (B.moves.some(([x]) => x === id)) B.moves = B.moves.filter(([x]) => x !== id); else if (B.moves.length < OWN_MOVES) B.moves.push([id, FIRST[moveUnit(id)], 0]); else toast(`${OWN_MOVES} is the most`); } });
};
const newId = () => { let t = Date.now(); while (getFeat(`own_${t.toString(36)}`)) t++; return `own_${t.toString(36)}`; };
const isUsed = (id) => everySession().some((s) => s?.game?.id === id);
const read = (b) => { const steps = b.kind === 'time' && b.steps != null ? (String(b.steps).match(/\d+/g) || []).map(Number) : null; return steps && !steps.length ? 'Write how many reps each round has, like 21, 15, 9' : cleanOwnFeat({ id: b.id || 'own_new', name: cleanText(b.name, 40), kind: b.kind, moves: b.moves, rounds: b.rounds, mins: b.mins, ...(steps ? { steps } : {}) }, has); };
window.ownKeep = (go = false) => {
  if (!B?.moves.length) return; let f = read(B); if (typeof f === 'string') { toast(f, { type: 'danger' }); document.querySelector('.own-steps input')?.focus(); return; } if (!f) return;
  const l = ownFeats(), old = B.was; if (!old && l.filter((x) => !x.gone).length >= OWN_MOST) { toast(`${OWN_MOST} is the most. Delete one first.`, { type: 'danger' }); return; }
  // Other work has another best: what was done before keeps the one it was done with.
  const fresh = old && !sameOwn(old, f) && isUsed(old.id); if (!old || fresh) f = { ...f, id: newId() };
  putOwn(!old ? [f, ...l] : fresh ? l.flatMap((x) => (x.id === old.id ? [f, { ...x, gone: true }] : [x])) : l.map((x) => (x.id === old.id ? f : x)));
  const kept = save(); window.closeSheet('feat-own'); refresh(); if (!kept) toast('Not saved: storage is full', { type: 'danger' });
  if (go) window.featStart(f.id); else if (kept) toast(fresh ? `${f.name} saved. It is other work now, so its best starts again` : `${f.name} saved`);
};
window.ownDrop = () => {
  const id = B?.was?.id; if (!id) return; const was = ownFeats(); putOwn(isUsed(id) ? was.map((x) => (x.id === id ? { ...x, gone: true } : x)) : was.filter((x) => x.id !== id)); save(); window.closeSheet('feat-own'); refresh();
  toast('Deleted. What you did with it stays', { action: { label: 'Undo', fn: () => { putOwn(was); save(); refresh(); } } });
};

// ── A LINK ──────────────────────────────────────────────────────────────────
window.ownSend = (id, v = 0) => { const f = getFeat(id); if (!f?.own) return; window.doneSend({ kind: 'feat', name: f.name, feat: f, v, exercises: f.moves.map(([x]) => ({ id: x })) }); };
/** One that came in a link, its exercises already put in place: kept once, and its id. */
export function takeOwn(feat, v) {
  const f = cleanOwnFeat({ ...feat, id: 'own_new', gone: false }, has); if (!f) return null;
  const l = ownFeats(), same = l.find((x) => sameOwn(x, f) && x.name === f.name); if (same) { if (same.gone) { putOwn(l.map((x) => (x === same ? { ...x, gone: false } : x))); save(); } return same.id; }
  if (l.filter((x) => !x.gone).length >= OWN_MOST) { toast(`${OWN_MOST} is the most. Delete one first.`, { type: 'danger' }); return null; }
  f.id = newId(); putOwn([f, ...l]); save(); return f.id;
}
