// ═══════════════════════════════════════════
//   FITNESS FORGE — Walking with a weighted pack
//   What a pack may weigh, and what comes next: a little more weight or a
//   little farther, never both, about once a week. Pure; tools/test-ruck.mjs.
// ═══════════════════════════════════════════

import { nowAt } from './zones.js';
const D = 864e5;
// Each was opened and read. The first three are written for soldiers.
export const SOURCES = [
  ['Defense Centers for Public Health: foot marching and load-carriage injuries', 'https://ph.health.mil/topics/discond/ptsaip/Pages/Foot-Marching.aspx'],
  ['US Army: the weight of war, keeping ahead of injury', 'https://www.army.mil/article/173381'],
  ['Soldier load carriage, injuries, rehabilitation and conditioning: a review', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8069713'],
  ['MedlinePlus: stress fractures of the foot', 'https://medlineplus.gov/ency/patientinstructions/000553.htm'],
];
export const MOST = 200;   // lbs
/** The weight of a pack in lbs, or 0. */
export const packOf = (e) => { const n = Number(e?.pack); return n > 0 && n <= MOST ? Math.round(n * 100) / 100 : 0; };

/**
 * What the last ones say about the next. `list`: [{ t, distM, pack, hard }] in
 * any order; `step`: the least that can be added (lbs). The tenth is the one
 * the Army's page names; how long is a break, and what then, are judgements.
 * → null without one, or { last, days, soon, often, both, next }
 *   next: { how: 'more', pack, distM } | { how: 'same' | 'less' }
 */
export function nextRuck(list, { now = nowAt(), step = 5 } = {}) {
  const l = (list || []).filter((x) => x?.pack > 0 && x.t <= now).sort((a, b) => b.t - a.t), last = l[0]; if (!last) return null;
  const day = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / D; }, days = day(now) - day(last.t);
  const before = l.slice(1).filter((x) => x.t > last.t - 42 * D), top = (k) => Math.max(0, ...before.map((x) => x[k] || 0));
  const both = before.length > 0 && top('distM') > 0 && last.pack > top('pack') * 1.1 + 0.01 && last.distM > top('distM') * 1.1;
  const how = days > 42 ? 'less' : both || last.hard ? 'same' : 'more';
  return { last, days, soon: days < 7, often: l.filter((x) => now - x.t < 30 * D).length > 4, both,
    next: how === 'more' ? { how, pack: last.pack + Math.max(step, Math.round(last.pack * 0.1 / step) * step), distM: last.distM > 0 ? last.distM * 1.1 : 0 } : { how } };
}
