// ═══════════════════════════════════════════
//   FITNESS FORGE — Heart rate
//   What easy and hard come to for this person, in beats a minute, and the
//   facts of a cardio day. The sums are in engine/heart.js.
// ═══════════════════════════════════════════

import { state, babyNow, setHeart } from '../store.js';
import { SOURCES, LEAST, MOST, cleanHeart, topOf, rangeOf, wordOf, kindOfDay } from '../engine/heart.js';
import { icon, sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const topNow = () => (babyNow() ? null : topOf(state.profile?.heart, state.profile?.age));
const TALK = { easy: 'You can talk in whole sentences', hard: 'Only a few words at a time' };
const say = (r) => `${r[0]}–${r[1]} bpm`;
export const heartWords = () => { const t = topNow(); return t ? `${t.guess ? 'About ' : ''}${t.bpm} at most` : babyNow() || state.profile?.heart?.slow ? 'By talking' : 'Not set'; };
/** ", easy" beside an average, when it can be said. */
export const heartSay = (bpm) => { const w = wordOf(bpm, topNow()); return w ? `, ${w}` : ''; };

/** What a cardio day of the plan asks for; older plans have one heart rate for everybody in them. */
export const cardioWhat = (c) => String(c?.desc || '').replace(/\s*Heart rate [\d–-]+ bpm\.?/, '').replace(/\s*→\s*/g, ', then ');
export function cardioFactsHTML(c, { what = true } = {}) {
  const kind = kindOfDay(c.type), t = topNow(), r = rangeOf(kind, t), li = (k, v) => (v ? `<li><span>${k}</span>${v}</li>` : '');
  const ask = !babyNow() && !state.profile?.heart?.slow, often = what ? '' : String(c.frequency || '').replace('×/week', ' times a week');
  return `<ul class="pg-miles">${li('What', what && (c.type === 'Zone 2 Easy Run' ? 'Easy run' : c.type === 'VO2 Max Intervals' ? 'Hard intervals' : c.type))}${li('How long', c.duration)}${li('Effort', TALK[kind])}${ask ? li('Heart rate', `<button class="sec-link hr-go" onclick="heartOpen()">${r ? `${t.guess ? 'About ' : ''}${say(r)}` : 'Work out yours'}</button>`) : ''}${li('How often', often)}</ul>`;
}

let slow = false;
const val = (id) => Number(document.getElementById(id)?.value) || 0, ageNow = () => state.profile?.age || val('hr-age');
function outHTML() {
  const typed = val('hr-max'), t = topOf({ max: typed, slow }, ageNow()), line = (k, name) => `<li><span>${name}</span><b>${t ? say(rangeOf(k, t)) : ''}</b><em>${TALK[k]}</em></li>`;
  const why = babyNow() ? 'While you are pregnant or just had a baby, go by talking and not by a number.' : slow ? 'That medicine holds your heart rate down, so these numbers do not hold for you. Go by talking.' : t ? (t.guess ? `Your highest is about ${t.bpm}, worked out from your age. For one person that can be off by 15 or more, so go by talking when the two disagree.` : `From your highest, ${t.bpm}.`) : ageNow() && ageNow() < 18 ? 'The formula was made for adults, so under 18 go by talking.' : 'With your age or your highest heart rate there is a number beside each.';
  return `<ul class="hr-two${t && !babyNow() ? '' : ' no-n'}">${line('easy', 'Easy')}${line('hard', 'Hard')}</ul><p class="dim fs14">${why}</p>`;
}
const draw = () => { const o = document.getElementById('hr-out'); if (o) o.innerHTML = outHTML(); };
window.heartDraw = draw;
window.heartSlow = (on) => { slow = on; cue('select'); document.querySelectorAll('#heart .snd-chips .seg-btn').forEach((b, i) => { b.classList.toggle('active', !!i === on); b.setAttribute('aria-pressed', String(!!i === on)); }); draw(); };
window.heartOpen = () => {
  const h = cleanHeart(state.profile?.heart); slow = !!h?.slow;
  sheet({ id: 'heart', title: 'Heart rate', width: 480, body: `<div id="hr-out" aria-live="polite"></div>
  ${state.profile?.age ? '' : '<label class="pa-f"><span>Your age</span><input type="number" inputmode="numeric" id="hr-age" class="input" min="13" max="100" oninput="heartDraw()"></label>'}
  <label class="pa-f"><span>Your highest heart rate, if you have seen it</span><input type="number" inputmode="numeric" id="hr-max" class="input" min="${LEAST}" max="${MOST}" value="${h?.max || ''}" oninput="heartDraw()"></label>
  <p class="dim fs14">From a race or a hard session with a chest strap, or a test with a doctor. Do not go all out only to find it.</p>
  <p class="hr-ask" id="hr-q">Do you take medicine that slows your heart, such as a beta blocker?</p><div class="snd-chips" role="group" aria-labelledby="hr-q">${['No', 'Yes'].map((l, i) => `<button class="seg-btn${!!i === slow ? ' active' : ''}" aria-pressed="${!!i === slow}" onclick="heartSlow(${!!i})">${l}</button>`).join('')}</div>
  <p class="bb-stop"><b>Stop if</b> you get chest tightness, feel dizzy or faint, or are badly short of breath. <b>Call for an ambulance</b> for chest pain that does not go away.</p>
  <details class="bb-src"><summary><b>Where this comes from</b>${icon('chevron-right')}</summary><ul class="gc-list gc-src">${SOURCES.map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${n} ↗</a></li>`).join('')}</ul></details>`,
    foot: '<p class="fd-bad" id="hr-bad" role="alert"></p><button class="btn btn-fire btn-lg w100" onclick="heartSave()">Save</button>' });
  draw();
};
window.heartSave = () => {
  const max = val('hr-max'), age = val('hr-age'), bad = (t) => { document.getElementById('hr-bad').textContent = t; cue('error'); };
  if (max && !cleanHeart({ max })) return bad(`A highest heart rate is between ${LEAST} and ${MOST}.`);
  if (age && (age < 13 || age > 100)) return bad('An age is between 13 and 100.');
  const undo = setHeart({ max, slow }, Math.round(age));
  window.closeSheet('heart'); cue('select'); window.refreshCurrentPage?.();
  toast('Saved', { action: { label: 'Undo', fn: () => { undo(); window.refreshCurrentPage?.(); } } });
};
