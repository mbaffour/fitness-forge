// ═══════════════════════════════════════════
//   FITNESS FORGE — Finding an exercise
//   Every exercise there is, in a useful order: nothing is left out, only put
//   further down. Used wherever one is picked. Pure (tools/test-find.mjs).
// ═══════════════════════════════════════════

import { EXERCISES, MUSCLE_GROUPS, rankedForGroup, isStrengthExercise, isStretch, exerciseAvailable, equipTags, prefOf } from '../data/exercises.js';
import { closest } from './read-workout.js';

export const KINDS = [['all', 'All'], ...MUSCLE_GROUPS.map((g) => [g.id, g.label]), ['stretch', 'Stretches'], ['cardio', 'Cardio']];
const SAID = { db: 'dumbbell', dbs: 'dumbbell', bb: 'barbell', kb: 'kettlebell', ohp: 'overhead press', rdl: 'romanian deadlift', bw: 'bodyweight', pullup: 'pull up', pullups: 'pull up', chinup: 'chin up', chinups: 'chin up', pushup: 'push up', pushups: 'push up', situp: 'sit up', situps: 'sit up', stepup: 'step up', stepups: 'step up', abs: 'core', legs: 'quads', lats: 'back', pecs: 'chest', delts: 'shoulders', quad: 'quads', tricep: 'triceps', bicep: 'biceps' };
// What a word alone means to most people, where the order by name would put something else first; and what else some are called.
const RUN = ['fx_Running_Treadmill', 'fx_Trail_Running_Walking', 'fx_Jogging_Treadmill'], BIKE = ['fx_Bicycling_Stationary', 'fx_Bicycling'], ROPE = ['fx_Rope_Jumping'];
const LEADS = { run: RUN, running: RUN, jog: ['fx_Jogging_Treadmill', ...RUN], treadmill: RUN, bike: BIKE, 'exercise bike': BIKE, cycling: BIKE, rower: ['fx_Rowing_Stationary'], rowing: ['fx_Rowing_Stationary'], 'jump rope': ROPE, skipping: ROPE, 'double unders': ROPE, 'double under': ROPE, deadlift: ['deadlift'], burpee: ['burpee'], burpees: ['burpee'] };
const ALSO = { fx_Rope_Jumping: 'jump rope skipping double unders', fx_Bicycling_Stationary: 'exercise bike cycling', fx_Bicycling: 'bike cycling', fx_Rowing_Stationary: 'rower erg rowing machine', fx_Trail_Running_Walking: 'run outside road', fx_Running_Treadmill: 'run' };
const plain = (t) => ` ${String(t || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const KIT = { machine: 'machine', cable: 'cable machine', resistance_bands: 'resistance band', pull_up_bar: 'pull up bar bodyweight', rings_trx: 'rings trx', ab_wheel: 'ab wheel' };
const kindOf = (x) => (isStretch(x) ? 'stretch' : isStrengthExercise(x) ? 'lift' : /roll|smr/i.test(x.name) || equipTags(x.id).includes('foam_roller') ? 'stretch' : 'cardio');

// Best first within each muscle, the main lifts of every muscle before the
// rest, then stretches and cardio. Rebuilt when an exercise is added.
let _all = null, _n = 0;
function index() {
  const n = Object.keys(EXERCISES).length; if (_all && _n === n) return _all;
  const list = Object.entries(EXERCISES).map(([id, x]) => ({ ...x, id })), at = new Map();
  for (const g of MUSCLE_GROUPS) rankedForGroup(list.filter((x) => x.groups?.[0] === g.id), g.id).forEach((x, i) => at.set(x.id, i));
  _all = list.map((x) => ({ id: x.id, x, kind: kindOf(x), at: at.get(x.id) ?? 999, name: plain(x.name),
    hay: plain(`${x.name} ${x.muscle} ${(x.groups || []).join(' ')} ${(x.requires || []).map((r) => KIT[r] || r).join(' ')} ${(x.requires || []).length ? '' : 'bodyweight'} ${equipTags(x.id).join(' ')} ${ALSO[x.id] || ''}`) }));
  _n = n; return _all;
}
export function forgetIndex() { _all = null; _vocab = null; }

// A word nobody wrote, put right: "bnech" → "bench". The fewest slips (a letter
// missing, extra, wrong, or two the wrong way round), then the commonest word.
let _vocab = null;
function slips(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = [], p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
    }
    if (Math.min(...c) > max) return max + 1;
    p2 = p; p = c;
  }
  return p[b.length];
}
function respell(w, all) {
  if (w.length < 4 || /\d/.test(w)) return w;
  if (!_vocab) { _vocab = new Map(); for (const r of all) for (const x of r.hay.trim().split(' ')) if (x.length > 2) _vocab.set(x, (_vocab.get(x) || 0) + 1); }
  let best = w, at = [w.length > 6 ? 3 : 2, 0];
  for (const [x, n] of _vocab) { if (x.startsWith(w)) return w; const d = slips(w, x, at[0]) + (x[0] === w[0] ? 0 : 0.5); if (d < at[0] || (d === at[0] && at[1] && n > at[1])) { best = x; at = [d, n]; } }
  return best;
}

// → { here: [ids], away: [ids], guess, fixed } — `away` needs kit that is not in `owned`,
// `fixed` is what was looked for when it was spelled another way.
// `like` keeps to one muscle and one kind, for swapping; `first` leads the list.
export function findExercises({ q = '', kind = 'all', owned = null, skip = null, like = null, first = null } = {}) {
  const words = plain(q).trim().split(' ').filter(Boolean), kit = owned && new Set(owned), all = index(); let fixed = '';
  const fits = (r) => !skip?.has(r.id) && (kind === 'all' || (kind === 'stretch' || kind === 'cardio' ? r.kind === kind : r.kind === 'lift' && (r.x.groups || []).includes(kind) || r.kind !== 'lift' && words.length && (r.x.groups || []).includes(kind)))
    && (!like || words.length || kind !== like.group || (r.kind === 'stretch') === !!like.stretch);
  const one = (t, w) => t.includes(` ${w}`) || (w.length > 3 && w.endsWith('s') && t.includes(` ${w.slice(0, -1)}`));
  // Short for something, or written that way in the name itself.
  const has = (t, w) => one(t, w) || (Object.hasOwn(SAID, w) && SAID[w].split(' ').every((x) => one(t, x)));
  let rows = all.filter((r) => fits(r) && words.every((w) => has(r.hay, w))), guess = false;
  if (words.length && !rows.length) { const right = words.map((w) => (Object.hasOwn(SAID, w) ? w : respell(w, all))); if (right.join() !== words.join()) { rows = all.filter((r) => fits(r) && right.every((w) => has(r.hay, w))); if (rows.length) { words.splice(0, words.length, ...right); fixed = right.join(' '); } } }
  if (words.length && !rows.length) { const ids = closest(q, EXERCISES, 8).filter((c) => c.score > 0.25).map((c) => c.id); rows = ids.map((id) => all.find((r) => r.id === id)).filter((r) => r && !skip?.has(r.id)); guess = rows.length > 0; }
  // By name, the usual one comes before its rarer versions.
  const ask = words.join(' '), lead = Object.hasOwn(LEADS, ask) ? LEADS[ask] : [];
  const score = (r) => (r.id === first ? -1e6 : lead.includes(r.id) ? -1e5 + lead.indexOf(r.id) : 0) + (prefOf(r.id) === 'never' ? 1e5 : 0) + (r.kind === 'lift' || kind === r.kind ? 0 : 5e3) + (kind !== 'all' && r.x.groups?.[0] !== kind && r.kind === 'lift' ? 2e3 : 0)
    + (words.length ? (words.every((w) => has(r.name, w)) ? 0 : 1e4) + (r.name.startsWith(` ${words[0]}`) ? 0 : 60) + (r.name.trim().split(' ').length - words.length) * 8 + (/^(fx|wg|wgr|ff)_/.test(r.id) ? 150 : 0) + (/ (chains|bands|powerlifting|deficit) /.test(r.name) && !/chain|band|power|defic/.test(q) ? 200 : 0) + ((r.x.requires || []).includes('resistance_bands') && !/band/.test(q) ? 100 : 0) : 0) + (/conditioning/i.test(r.x.muscle || '') ? 400 : 0) + r.at;
  if (!guess) rows = rows.map((r) => [score(r), r]).sort((a, b) => a[0] - b[0] || a[1].x.name.localeCompare(b[1].x.name)).map((x) => x[1]);
  const near = (r) => !kit || exerciseAvailable(r.x, kit, r.id);
  return { here: rows.filter(near).map((r) => r.id), away: rows.filter((r) => !near(r)).map((r) => r.id), guess, fixed };
}

// ── ANYTHING IN THE APP ─────────────────────────────────────────────────────
// Entries are { title, alias, … }; what someone types may be a whole question.
const SMALL = new Set('a an the to of in on at my me i is are am be it its do does how what where when which can could should would want need please for and or with from your you change set turn show find open see make get this that'.split(' '));
/** The words that matter in what was typed; all of them when none do. */
export function askWords(q) { const all = plain(String(q ?? '').slice(0, 80)).trim().split(' ').filter(Boolean), l = all.filter((w) => !SMALL.has(w)); return (l.length ? l : all).slice(0, 8); }
const near = (t, w) => t.includes(` ${w}`) || (w.length > 3 && w.endsWith('s') && t.includes(` ${w.slice(0, -1)}`)) || (w.length > 5 && w.endsWith('ing') && t.includes(` ${w.slice(0, -3)}`));
/** → { rows: the entries that fit, best first, each with `at`, sure: false when a word had to be put right } */
export function rankEntries(list, words) {
  if (!words.length) return { rows: [], sure: true };
  const L = list.map((x, i) => ({ x, i, t: plain(x.title), all: plain(`${x.title} ${x.alias || ''} ${x.sub || ''}`) }));
  const go = (ws) => { const said = ` ${ws.join(' ')} `; return L.filter((r) => ws.every((w) => near(r.all, w))).map((r) => ({ ...r.x, i: r.i, len: r.t.length, at: r.t === said ? 0 : r.t.startsWith(said.trimEnd()) ? 1 : ws.every((w) => near(r.t, w)) ? 2 : 3 })).sort((a, b) => a.at - b.at || (a.at < 3 ? a.len - b.len : 0) || a.i - b.i); };
  const rows = go(words); if (rows.length) return { rows, sure: true };
  const vocab = new Set(L.flatMap((r) => r.all.trim().split(' '))), right = words.map((w) => {
    if (w.length < 4 || /\d/.test(w)) return w; let best = w, d0 = w.length > 6 ? 3 : 2;
    for (const v of vocab) { if (v.startsWith(w)) return w; if (v.length < 4) continue; const d = slips(w, v, d0) + (v[0] === w[0] ? 0 : 0.5); if (d < d0) { best = v; d0 = d; } }
    return best;
  });
  return { rows: right.join() === words.join() ? [] : go(right).map((r) => ({ ...r, at: r.at + 2 })), sure: false };
}
