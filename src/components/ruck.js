// ═══════════════════════════════════════════
//   FITNESS FORGE — Walking with a weighted pack
//   The line under the weight of the pack, and the sheet about it.
//   The sums are in engine/ruck.js.
// ═══════════════════════════════════════════

import { state, everyMove, formatWeight, weightUnitLabel, toDisplayWeight, toStoredWeight, distUnitLabel, babyNow, healthNow } from '../store.js';
import { SOURCES, MOST, packOf, nextRuck } from '../engine/ruck.js';
import { icon, sheet, dayWord } from './ui.js';

const far = (m) => `${(m / (distUnitLabel() === 'km' ? 1000 : 1609.344)).toFixed(1)} ${distUnitLabel()}`;
const rucks = () => everyMove().filter((x) => x.key === 'ruck').map((x) => ({ t: x.t, distM: x.distM, pack: x.pack, hard: ['High', 'Max'].includes(x.entry.intensity) }));
export const packSay = (e) => { const p = typeof e === 'number' ? e : packOf(e); return p ? formatWeight(p) : ''; };
/** Typed by someone, in their unit → lbs; 0 for none, NaN for what no pack weighs. */
export const packIn = (v) => { if (String(v ?? '').trim() === '') return 0; const n = Number(v); if (!(n >= 0)) return NaN; const p = n ? toStoredWeight(n) : 0; return p <= MOST ? p : NaN; };
export const packShown = (p) => (p > 0 ? toDisplayWeight(p) : '');
export const packMost = () => `A pack is at most ${weightUnitLabel() === 'kg' ? '90 kg' : '200 lbs'} here.`;
export const lastPack = () => rucks().find((x) => x.pack)?.pack || 0;

// What speaks for leaving the pack at home, in the person's own case.
function firstAsk() {
  if (babyNow()) return 'Ask your midwife or doctor before you carry a pack. Walking without one is fine.';
  if (healthNow()?.bones) return 'With osteoporosis, ask your doctor or physiotherapist before you carry a pack.';
  const sore = ['back', 'neck', 'shoulder', 'hip', 'knee', 'ankle'].filter((k) => state.hurts?.[k]);
  if (state.hurts?.leg || state.hurts?.arm) return 'Leave the pack until your arm or leg is back in use.'.replace('arm or leg', state.hurts.leg ? 'leg' : 'arm');
  return sore.length ? `Your ${sore[0] === 'back' ? 'lower back' : sore[0]} hurts. Walk without the pack until it is better.` : '';
}
/** One or two sentences: the last one, and what could come next. */
export function ruckLine() {
  const ask = firstAsk(); if (ask) return ask;
  const r = nextRuck(rucks(), { step: weightUnitLabel() === 'kg' ? 2.20462 : 2.5 }); if (!r) return `New to it? Start with ${weightUnitLabel() === 'kg' ? '5 kg' : '10 lbs'} or so, over a distance you walk easily.`;
  const was = `${/^(Today|Yesterday)$/.test(dayWord(r.last.t)) ? dayWord(r.last.t) : `On ${dayWord(r.last.t)}`}: ${packSay(r.last.pack)}${r.last.distM ? ` for ${far(r.last.distM)}` : ''}.`;
  const then = r.soon ? (r.days < 1 ? ' About once a week is enough, so the next one can wait a few days.' : ` About once a week is enough, so leave it ${7 - r.days === 1 ? 'another day' : `another ${7 - r.days} days`} if you can.`) : '';
  const next = r.next.how === 'less' ? ' That is a while ago, so start lighter and shorter.' : r.next.how === 'same' ? (r.both ? ' That was heavier and farther at once. Do the same again before you add anything.' : ' It was hard. Do the same again, or a little less.') : ` Next, either ${packSay(r.next.pack)}${r.next.distM ? ` for the same distance, or ${far(r.next.distM)} with the same weight` : ', or farther with the same weight'}. Not both.`;
  return `${was}${next}${then}${r.often && !r.soon ? ' More than four in a month may be too many.' : ''}`;
}
export const ruckNoteHTML = () => `<p class="dim fs13 rk-note">${ruckLine()} <button type="button" class="sec-link" onclick="ruckOpen()">How to go about it</button></p>`;
window.ruckOpen = () => {
  const kg = weightUnitLabel() === 'kg', here = !!document.getElementById('act-log') || !!document.getElementById('page-run')?.classList.contains('active');
  sheet({ id: 'ruck', title: 'Walking with a pack', width: 480, body: `<ul class="gc-list">
    <li><b>Start light.</b> A plan the US military gives as an example starts at ${kg ? '4.5 to 9 kg' : '10 to 20 lbs'} over two miles. If you are new to it or small, take less.</li>
    <li><b>Add one thing at a time.</b> A tenth more weight or a tenth farther, on different days, and never both at once.</li>
    <li><b>About once a week.</b> A review puts it at once in 10 to 14 days. More than four a month may be too many. Do not do it the day after a long run.</li>
    <li><b>Walk, do not run.</b> Running with a pack may mean more injuries. Up to ${kg ? '5 to 6 km/h' : '3 to 4 mph'} is fast enough.</li>
    <li><b>Wear it right.</b> Heavy things high in the pack on flat ground, spread evenly on rough ground. A hip strap, done up well, takes part of the load off your shoulders.</li></ul>
    <p class="bb-stop"><b>Stop and take it off</b> if your shoulders, arms or hands go numb, tingle or feel weak: the straps can press on a nerve. <b>See a doctor</b> if that does not pass, or for pain in a foot or leg that does not go away or gets worse. It can be a small crack in the bone.</p>
    <p class="dim fs13">Feet, ankles, knees and the back are what it hurts most often. This advice was written for soldiers, and no doctor has checked it for this app.</p>
    <details class="bb-src"><summary><b>Where this comes from</b>${icon('chevron-right')}</summary><ul class="gc-list gc-src">${SOURCES.map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${n} ↗</a></li>`).join('')}</ul></details>`,
    foot: here ? '<button class="btn btn-secondary btn-lg w100" onclick="closeSheet(\'ruck\')">Close</button>' : '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'ruck\');navigate(\'run\');rtSet(\'activity\',\'ruck\')">Set one up</button>' });
};
