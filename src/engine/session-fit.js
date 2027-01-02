// ═══════════════════════════════════════════
//   FITNESS FORGE — Fitting a session to today
//   A planned list of exercises in, the one to do today out: what the person
//   never wants is swapped, what they have no kit for today is swapped, and
//   the rest is fitted to the minutes they have. Pure and deterministic, so
//   Today, Workout and the logger always show the same session
//   (tools/test-session-fit.mjs).
// ═══════════════════════════════════════════

import { standIns, repsFor } from './hurts.js';
import { insteadOf } from './baby.js';
import { lighter } from './health.js';
import { seatNow, sitInstead } from './seated.js';
import { EXERCISES, CARDIO_MOVES, EQUIP_ITEMS, getExercisesForItems, rankedForGroup, exerciseAvailable, subOf, prefOf, hurtOf, isSoft, tooWild, isStretch, isStrengthExercise, isTimedMove, cardioOf, secsOf } from '../data/exercises.js';
import { movementPattern } from './overload.js';
import { applySets, easySets } from './checkin.js';

const WORK = 45, SETUP = 300;
const ALL_KIT = EQUIP_ITEMS.map((i) => i.id);
export const setsOf = (e) => parseInt(e?.sets) || 3;
// The rest a plan asks for after a set, in seconds: '90s', '2.5 min'. 0 when it says nothing.
export const plannedRest = (e) => { const t = String(e?.rest ?? ''), n = Math.round(/min/.test(t) ? parseFloat(t) * 60 : parseFloat(t)); return n >= 15 && n <= 600 ? n : 0; };
// What someone chose themselves, for one exercise or for all, counts first.
let _chosen = () => 0;
export const setRestRule = (fn) => { _chosen = fn; };
const restOf = (e) => _chosen(e?.id) || plannedRest(e) || 75;
const exOf = (id) => (EXERCISES[id] ? { id, ...EXERCISES[id] } : null);

// Exercises done in turn, a set of each and then the rest: two are a superset,
// three or more a circuit. They stand side by side and share a number (`pair`).
/** The list in blocks: [[e], [e, e, e], …]. */
export function blocksOf(list, key = 'pair') {
  const out = [];
  for (const e of list || []) { const g = out.at(-1); if (g && e?.[key] && g[0]?.[key] === e[key]) g.push(e); else out.push([e]); }
  return out;
}
/** One left alone is in no group, and each group gets a number of its own. Changes the list it is given. */
export function settlePairs(list) {
  let n = 0;
  for (const g of blocksOf(list)) { if (g.length > 1) { n++; for (const e of g) e.pair = n; } else if (g[0] && 'pair' in g[0]) delete g[0].pair; }
  return list;
}
/** Which were done in turn in a saved workout: a number, or nothing, for each. */
export const pairsIn = (exercises) => { let n = 0; return blocksOf(exercises, 'groupId').flatMap((g) => { const k = g.length > 1 ? ++n : 0; return g.map(() => (k ? { pair: k } : {})); }); };
export const turnWord = (n) => (n > 2 ? 'Circuit' : 'Superset');

// Minutes for a list: work, the prescribed rest and five minutes to set up, to
// the nearest five. A pair shares its rests, which is what makes it quicker.
// A plan from before cardio was in minutes, or a swap from a lift, has reps on it.
export const asCardio = (e) => (!e || !cardioOf(e.id) || /min/i.test(String(e.reps)) ? e : { ...e, sets: '1', reps: '10 min' });
export const cardioReps = (id, reps) => (/min/i.test(String(reps)) ? reps : '10 min');
const seconds = (list) => {
  // Stretches need no setting up and hardly any rest, but most are done twice, once a side.
  if (list.length && list.every((e) => isStretch(exOf(e.id)))) return list.reduce((a, e) => a + setsOf(e) * 80, 0);
  let s = SETUP;
  for (const g of blocksOf(list.map(asCardio))) {
    const lifts = g.filter((e) => !cardioOf(e.id));
    for (const e of g) if (cardioOf(e.id)) s += setsOf(e) * (secsOf(e.reps) + 60);   // the minutes themselves, and getting on and off
    if (lifts.length > 1) s += Math.max(...lifts.map(setsOf)) * (WORK * lifts.length + Math.max(...lifts.map(restOf)) * 0.8);
    else for (const e of lifts) s += setsOf(e) * (WORK + restOf(e));
  }
  return s;
};
export const estMinutes = (list) => Math.max(5, Math.round(seconds(list || []) / 300) * 5);

// ── SWAPS ───────────────────────────────────────────────────────────────────
const STILL = /plank|hold|l-sit|hang\b|vacuum|bridge march/i;

const wordsOf = (n) => String(n).toLowerCase().replace(/\b(barbell|dumbbells?|db|cable|machine|smith|kettlebells?|bands?|banded|bodyweight|ez|bar|the|with|on|to|bent)\b/g, ' ').match(/[a-z]{3,}/g)?.map((w) => w.replace(/s$/, '')) || [];
// Movements close enough to stand in for each other when the same one is not
// to be had: a leg press is a squat before it is anything else.
const KIN = [['squat', 'front_squat', 'goblet', 'leg_press'], ['hinge', 'hinge_light'], ['horiz_push', 'incline_push'], ['horiz_pull', 'vert_pull'], ['curl', 'horiz_pull'], ['lat_raise', 'vert_push']];
const kin = (a, b) => KIN.some((k) => k.includes(a) && k.includes(b));
// With no equipment the libraries' "body only" list is thin and odd, so what
// to do instead is chosen by hand.
const BARE = {
  chest: ['pushup', 'fx_Push_Up_Wide'], back: ['wg_doorway_row', 'wg_superman_hold'], shoulders: ['wg_feet_elevated_pike_push_up', 'fx_Handstand_Push_Ups'], triceps: ['fx_Push_Ups___Close_Triceps_Position'], biceps: ['wg_towel_row'],
  traps: ['wg_prone_y_raise', 'wg_prone_t_raise'], forearms: ['wg_towel_row'], quads: ['squat_bw', 'lunge_bw', 'bss'], hamstrings: ['wg_towel_hamstring_curl', 'wg_lying_hamstring_walkout'], glutes: ['hipthrust_bw'], calves: ['calfr_bw'],
};
// The same for somebody of 60 or more who is new to it.
const BARE_SOFT = { ...BARE, chest: ['fx_Incline_Push_Up', 'wg_wall_push_up'], shoulders: ['ff_wall_slide'], triceps: ['fx_Incline_Push_Up_Close_Grip'], quads: ['squat_bw', 'stepup'], hamstrings: ['hipthrust_bw'] };
// The closest exercise the person can do: same muscle, then the same movement,
// loaded if the original was, and nearest by name (a flat press for a flat
// press, not a decline one). Ties go to the order every generator uses.
export const altFor = (id, opts) => _ranked(id, opts)[0] || null;
function _ranked(id, { owned = ALL_KIT, level = 'intermediate', used = new Set() } = {}) {
  const ex = exOf(id), g = ex?.groups?.[0];
  if (!g) return [];
  // No treadmill here: other cardio, and never a lift.
  if (cardioOf(id)) { const kit = new Set(owned), as = cardioOf(id).as, near = (x) => (cardioOf(x.id).as === as ? 0 : 1); return Object.keys(CARDIO_MOVES).map(exOf).filter((x) => x && x.id !== id && !used.has(x.id) && prefOf(x.id) !== 'never' && !hurtOf(x.id) && exerciseAvailable(x, kit, x.id)).sort((a, b) => near(a) - near(b)); }
  const region = subOf(ex), pattern = movementPattern(id, ex), still = STILL.test(ex.name), kit = new Set(owned), words = wordsOf(ex.name);
  const fits = (x) => x && x.id !== id && !used.has(x.id) && prefOf(x.id) !== 'never' && !x.timed && STILL.test(x.name) === still;
  // Something hurts: only what was chosen for that, never the nearest by name.
  if (hurtOf(id)) return (seatNow() ? sitInstead(id) : ['baby', 'bones'].includes(hurtOf(id)) ? insteadOf(id) : standIns(id, hurtOf(id))).map(exOf).filter((x) => x && x.id !== id && !used.has(x.id) && prefOf(x.id) !== 'never' && exerciseAvailable(x, kit, x.id) && !(level === 'beginner' && x.diff === 'adv')).sort((a, b) => tooWild(a) - tooWild(b));
  const bare = region === g ? ((isSoft() ? BARE_SOFT : BARE)[g] || []).map(exOf).filter(fits) : [];
  if (!kit.size && bare.length) return bare;
  const loaded = (x) => (x.requires || []).some((r) => r !== 'bench' && r !== 'pull_up_bar' && r !== 'resistance_bands');
  const score = (x) => {
    const p = movementPattern(x.id, x), w = wordsOf(x.name);
    return (p === pattern ? 0 : kin(p, pattern) ? 8 : 20) + (x.type === ex.type ? 0 : 6) + (loaded(ex) && !loaded(x) ? 7 : 0)
      + (/weighted|one[- ]arm|single|kipping|speed|jump|sprint|plyo|alternat|behind|split|pistol/i.test(x.name) && !/weighted|one[- ]arm|single|jump|plyo|split|pistol/i.test(ex.name) ? 4 : 0)
      + (tooWild(x) ? 40 : 0) + (/^fx_/.test(x.id) ? 1.5 : 0) + w.filter((k) => !words.includes(k)).length - 1.5 * w.filter((k) => words.includes(k)).length;
  };
  const list = rankedForGroup(getExercisesForItems(g, owned, 'advanced'), g).filter((x) => fits(x) && x.groups[0] === g && subOf(x) === region);
  // Someone new is kept off the hard versions while there is anything else.
  const easy = level === 'beginner' ? list.filter((x) => x.diff === 'beg') : level === 'intermediate' ? list.filter((x) => x.diff !== 'adv') : list;
  const out = (easy.length ? easy : list).map((x, i) => [score(x) + i / 1000, x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  return out.length ? out : bare;
}
// What a piece of equipment that is free can do for the exercises still to do:
// the exercise itself when it is done there, or the closest that is the same
// movement or near it. One station move is offered once.
// → [{ from, to, how: 'it' | 'same' | 'close' }], in the order of the session
const _close = new Map();
// Filed under the same movement, and not the same job: jumps, throws and drills.
const NOT_FOR = /jump|skip\b|sprawl|throw|slam|\bpass\b|figure 8|spell caster|arabesque|airplane|scapular|snow angel|wall walk|cross over|hip raise|bodyweight flyes|box squat|twist|sprint|crab walk/i;
export function hereFor(ids, moves, { level = 'intermediate' } = {}) {
  const at = new Set(moves), taken = new Set(ids), out = [];
  for (const from of ids) {
    if (!exOf(from)) continue;
    if (at.has(from)) { out.push({ from, to: from, how: 'it' }); continue; }
    if (hurtOf(from) || isStretch(exOf(from))) continue;
    const ex = exOf(from), key = `${level}|${from}`, p = movementPattern(from, ex), odd = NOT_FOR.test(ex.name);
    // Ranked once for each exercise, not once for each of thirty stations.
    if (!_close.has(key)) _close.set(key, _ranked(from, { level }).map((x) => { const q = movementPattern(x.id, x); return [x.id, (ex.type === 'compound' && x.type !== 'compound') || (!odd && NOT_FOR.test(x.name)) ? '' : q === p ? 'same' : ex.type === 'compound' && kin(q, p) ? 'close' : '']; }).filter((x) => x[1]));
    const hit = _close.get(key).find(([id]) => at.has(id) && !taken.has(id));
    if (hit) { taken.add(hit[0]); out.push({ from, to: hit[0], how: hit[1] }); }
  }
  return out;
}
// Choices or something sore changed: what is close is worked out again.
export const hereAgain = () => _close.clear();
// What else would do the same job, for someone standing in front of a rack that
// is taken: the closest first, and no more than two that need the same kit.
// → [{ id, how: 'same' | 'close' | 'muscle' | 'cardio' }]
export function altsFor(id, opts = {}, n = 6) {
  const ex = exOf(id); if (!ex) return [];
  const { owned = ALL_KIT, used = new Set() } = opts, kit = new Set(owned), region = subOf(ex);
  let list = _ranked(id, opts);
  const cond = (x) => !isStretch(x) && (/conditioning/i.test(x.muscle || '') || (!isStrengthExercise(x) && x.groups?.[0] !== 'core'));
  if (cardioOf(id)) { /* the other cardio */ }
  else if (cond(ex)) list = Object.keys(EXERCISES).map(exOf).filter((x) => x.id !== id && !used.has(x.id) && cond(x) && !/smr|roll/i.test(x.name) && prefOf(x.id) !== 'never' && !hurtOf(x.id) && exerciseAvailable(x, kit, x.id));
  else if (isStretch(ex)) list = Object.keys(EXERCISES).map(exOf).filter((x) => x.id !== id && !used.has(x.id) && isStretch(x) && !/smr|foam|roll/i.test(x.name) && subOf(x) === region && prefOf(x.id) !== 'never' && !hurtOf(x.id) && exerciseAvailable(x, kit, x.id));
  else if (!hurtOf(id) && list.length) { const bare = ((isSoft() ? BARE_SOFT : BARE)[ex.groups[0]] || []).map(exOf).find((x) => x && x.id !== id && !used.has(x.id) && subOf(x) === region && !hurtOf(x.id) && prefOf(x.id) !== 'never' && !STILL.test(ex.name)); if (bare) { list = list.filter((x) => x.id !== bare.id); list.splice(Math.min(n - 1, list.length), 0, bare); } }
  const by = {}, key = (x) => (x.requires || []).filter((r) => r !== 'bench').sort().join() || 'none', out = [], rest = [];
  // The libraries name some lifts twice. The same words with the same kit is the same lift.
  const said = (x) => new Set(wordsOf(x.name.replace(/ies\b/g, 'y').replace(/\bbanded\b/gi, 'band'))), mine = said(ex), twin = (x, of, w) => { const a = said(x); return key(x) === key(of) && a.size > 0 && [...a].every((y) => w.has(y)) && (of === ex || a.size === w.size); };
  for (const x of list) { const k = key(x); if (!isStretch(ex) && (twin(x, ex, mine) || out.some((o) => twin(x, o, said(o))))) continue; if ((by[k] || 0) >= 2 && !isStretch(ex)) { rest.push(x); continue; } by[k] = (by[k] || 0) + 1; out.push(x); if (out.length >= n) break; }
  const p = movementPattern(id, ex);
  return out.concat(rest).slice(0, n).map((x) => { const q = movementPattern(x.id, x); return { id: x.id, how: cond(ex) ? 'cardio' : hurtOf(id) || isStretch(ex) ? 'muscle' : q === p ? 'same' : kin(q, p) ? 'close' : 'muscle' }; });
}

// ── TIME ────────────────────────────────────────────────────────────────────
// The first compound, and the first for another muscle, are what the session is
// for. They go last: twenty minutes of upper body is a press and a pull, not two
// presses.
function mains(list) {
  const c = list.filter((e) => EXERCISES[e.id]?.type === 'compound' && !cardioOf(e.id)), g = (e) => EXERCISES[e.id]?.groups?.[0];
  if (!c.length) return new Set(list.slice(0, 1));
  const two = c.find((e) => g(e) !== g(c[0]) && !(EXERCISES[c[0].id].groups || []).includes(g(e))) || c.find((e) => g(e) !== g(c[0])) || c[1];
  return new Set([c[0], two].filter(Boolean));
}
const clash = (a, b) => { const x = exOf(a.id), y = exOf(b.id); return !x || !y || (x.groups || []).some((g) => (y.groups || []).includes(g)); };

// ── A WEEK IN THE TIME THERE IS ─────────────────────────────────────────────
// For someone who always has 30 minutes. Cutting each day by itself from the end
// takes the same small muscles every time, and in heavy weeks the whole back; so
// the days are made shorter together. Rests first, then small exercises in turn,
// then whatever the week misses least for the seconds it gives back. Six sets a
// muscle is what it tries to keep; the costs are a judgement.
export const PLAN_MINUTES = [30, 45, 60];
export const cleanMinutes = (n) => (PLAN_MINUTES.includes(Number(n)) ? Number(n) : null);
const _weekSets = (days) => { const v = {}; for (const l of days) for (const e of l) if (!cardioOf(e.id)) (exOf(e.id)?.groups || []).forEach((g, i) => { v[g] = (v[g] || 0) + setsOf(e) * (i ? 0.5 : 1); }); return v; };
export function fitWeek(input, minutes) {
  const days = input.map((l) => l.map((e) => ({ ...e }))), limit = minutes * 60 + 149; if (!cleanMinutes(minutes)) return days;
  const BIG = ['quads', 'hamstrings', 'glutes', 'chest', 'back', 'shoulders'];
  const need = Object.fromEntries(Object.entries(_weekSets(days)).map(([g, n]) => [g, Math.min(6, n)])), miss = () => { const v = _weekSets(days); return Object.entries(need).reduce((a, [g, n]) => a + (n > 0 ? (Math.max(0, n - (v[g] || 0)) ** 2 / n) * (BIG.includes(g) ? 3 : 1) : 0), 0); };
  const keep = days.map((l) => new Set([l[0], ...mains(l)].filter(Boolean).map((e) => e.id))), over = (i) => seconds(days[i]) - limit;
  days.forEach((l, i) => {
    for (const e of l) if (over(i) > 0 && plannedRest(e) > (keep[i].has(e.id) ? 120 : 60)) e.rest = keep[i].has(e.id) ? '2 min' : '60s';
    let n = Math.max(0, ...l.map((e) => e.pair || 0)); const small = l.filter((e) => !keep[i].has(e.id) && !e.pair && !cardioOf(e.id));
    while (small.length > 1 && over(i) > 0) { const a = small.shift(), j = small.findIndex((b) => !clash(a, b)); if (j < 0) continue; const [b] = small.splice(j, 1); a.pair = b.pair = ++n; l.splice(l.indexOf(b), 1); l.splice(l.indexOf(a) + 1, 0, b); }
  });
  // The only exercise of the week for a big muscle is the last to go.
  const alone = (e) => { const g = exOf(e.id)?.groups?.[0]; return BIG.includes(g) && days.flat().filter((x) => exOf(x.id)?.groups?.[0] === g).length < 2; };
  for (let guard = 300; guard--;) {
    const i = days.reduce((a, _, k) => (over(k) > over(a) ? k : a), 0); if (!(over(i) > 0)) break;
    const was = days[i], from = seconds(was), base = miss(); let best = null;
    was.forEach((e, k) => {
      const main = keep[i].has(e.id), n = setsOf(e), tries = [];
      if (n > 2) tries.push([was.map((x, q) => (q === k ? { ...x, sets: String(n - 1) } : x)), main ? (n > 3 ? 0.15 : 12) : 0.2]);
      // Of two in turn, one set less of one saves nothing: both, then.
      const both = e.pair ? was.filter((x) => x.pair === e.pair) : []; if (both.length > 1 && both.every((x) => setsOf(x) > 2)) tries.push([was.map((x) => (both.includes(x) ? { ...x, sets: String(setsOf(x) - 1) } : x)), 0.3]);
      if (!main && was.length > 3) tries.push([settlePairs(was.filter((_, q) => q !== k).map((x) => ({ ...x }))), 0.5 + (alone(e) ? 6 : 0)]);
      for (const [l, price] of tries) { days[i] = l; const back = from - seconds(l), cost = (miss() - base + price) / Math.max(1, back); if (back > 0 && (!best || cost < best.cost)) best = { l, cost }; }
    });
    days[i] = best ? best.l : was; if (!best) break;
  }
  return days;
}

/** The same for every phase of a program: { phase1: { Monday: { label, exercises } } }. */
export const fitPhases = (phases, minutes) => (!cleanMinutes(minutes) ? phases : Object.fromEntries(Object.entries(phases || {}).map(([k, ph]) => {
  const on = Object.keys(ph || {}).filter((d) => ph[d]?.exercises?.length), lists = fitWeek(on.map((d) => ph[d].exercises.filter(Boolean)), minutes);
  return [k, { ...ph, ...Object.fromEntries(on.map((d, i) => [d, { ...ph[d], exercises: lists[i] }])) }];
})));

export function fitToTime(input, minutes, { supersets = true, more = null } = {}) {
  let list = input.map((e) => ({ ...e }));
  if (!(minutes > 0) || !list.length) return { list, cut: [], added: [] };
  const target = minutes * 60, cut = [], added = [];
  const over = () => seconds(list) > target + 150;
  if (over() && supersets) {
    // Pair small exercises that do not share a muscle, so one rests while the
    // other works. The main lifts keep their full rests.
    const keep = mains(list), small = list.filter((e) => !keep.has(e) && !e.pair && !cardioOf(e.id));
    let n = 0;
    while (small.length > 1 && over()) {
      const a = small.shift(), j = small.findIndex((b) => !clash(a, b));
      if (j < 0) continue;
      const [b] = small.splice(j, 1);
      a.pair = b.pair = ++n;
      list = list.filter((e) => e !== b);
      list.splice(list.indexOf(a) + 1, 0, b);
    }
  }
  const keep = mains(list), rev = () => list.slice().reverse();
  const less = (e, floor) => { if (setsOf(e) <= floor) return false; e.sets = String(setsOf(e) - 1); return true; };
  // Short of time, the cardio gets shorter first, to five minutes.
  for (const e of rev()) while (cardioOf(e.id) && over() && secsOf(e.reps) > 300) e.reps = `${Math.max(5, Math.round(secsOf(e.reps) / 60) - 5)} min`;
  let guard = 200;
  while (over() && guard--) {
    if (rev().some((e) => !keep.has(e) && setsOf(e) > 2 && less(e, 2))) continue;
    const drop = list.length > 2 && rev().find((e) => !keep.has(e));
    if (drop) {
      cut.push(drop.id);
      list = list.filter((e) => e !== drop);
      settlePairs(list);
      continue;
    }
    if (rev().some((e) => less(e, 2))) continue;
    if (list.length > 1) { cut.push(list.pop().id); continue; }
    if (!less(list[0], 1)) break;
  }
  // Room to spare: one more exercise at a time, then a fourth set.
  while (seconds(list) < target - 420 && list.length < 10 && more) {
    const e = more(list);
    if (!e) break;
    list.push(e); added.push(e.id);
  }
  if (more) for (const e of list) if (seconds(list) < target - 300 && setsOf(e) === 3 && !cardioOf(e.id)) e.sets = '4';
  return { list, cut, added };
}

// ── THE SESSION FOR TODAY ───────────────────────────────────────────────────
//   owned   — kit within reach today, or null to trust the plan
//   minutes — or null for as planned
//   changes, room — sets to add or take per muscle, from check-ins (checkin.js)
//   swap    — { from: to } chosen for today, instead of what the plan has
//   easy    — an easier week: the same lifts, fewer sets
// → { list, swapped: [{ from, to, why: 'own' | 'never' | 'hurt' | 'kit', area? }], dropped, cut, added, sets: [{ id, by }], easy }
// The sets and reps when one exercise takes the place of another.
export const swapReps = (e, to) => {
  const a = !!cardioOf(e.id), b = !!cardioOf(to);
  if (b) return a ? { reps: cardioReps(to, e.reps) } : { sets: '1', reps: '10 min' };
  if (a) return { sets: '3', reps: isTimedMove(to) ? '30–45s' : '8–12' };
  return { reps: isTimedMove(to) === isTimedMove(e.id) ? e.reps : isTimedMove(to) ? '30–45s' : '8–12' };
};
export function fitSession(list, { owned = null, have = ALL_KIT, minutes = null, supersets = true, level = 'intermediate', changes = null, room = null, easy = false, swap = null, gentle = false } = {}) {
  const swapped = [], dropped = [], out = [];
  const used = new Set((list || []).map((e) => e.id)), kit = owned ? new Set(owned) : null;
  for (const e of (list || []).map(asCardio)) {
    const to0 = swap && Object.hasOwn(swap, e.id) ? exOf(swap[e.id]) : null;
    // One they chose for today, unless the session has it already.
    if (to0 && !used.has(to0.id)) { used.add(to0.id); swapped.push({ from: e.id, to: to0.id, why: 'own' }); out.push({ ...e, id: to0.id, name: to0.name, muscle: to0.muscle, note: '', say: undefined, ...swapReps(e, to0.id) }); continue; }
    const ex = EXERCISES[e.id];
    const area = ex ? hurtOf(e.id) : null, why = !ex ? null : area ? 'hurt' : prefOf(e.id) === 'never' ? 'never' : kit && !exerciseAvailable(ex, kit, e.id) ? 'kit' : null;
    if (!why) { out.push({ ...e }); continue; }
    const to = altFor(e.id, { owned: owned || have, level, used });
    if (!to) { dropped.push({ id: e.id, why, ...(area ? { area } : {}) }); continue; }
    used.add(to.id);
    swapped.push({ from: e.id, to: to.id, why, ...(area ? { area } : {}) });
    out.push({ ...e, id: to.id, name: to.name, muscle: to.muscle, note: '', say: undefined, ...(area ? { reps: repsFor(to.id, e.id, e.reps) } : {}) });
  }
  // High blood pressure: no very heavy sets (engine/health.js).
  let eased = 0; if (gentle) out.forEach((e, i) => { const x = lighter(e); if (x !== e) { out[i] = x; eased++; } });
  // More of what the session already trains, main muscles first.
  const groups = [...new Set(out.filter((e) => !cardioOf(e.id)).map((e) => EXERCISES[e.id]?.groups?.[0]).filter(Boolean))];
  let turn = 0;
  const more = () => {
    for (let k = 0; k < groups.length; k++) {
      const g = groups[turn++ % groups.length];
      const x = rankedForGroup(getExercisesForItems(g, owned || have, level), g).find((y) => y.groups[0] === g && !used.has(y.id) && !y.timed && !STILL.test(y.name));
      if (x) { used.add(x.id); return { id: x.id, name: x.name, muscle: x.muscle, sets: '3', reps: x.type === 'isolation' ? '12–15' : '8–12', rest: x.type === 'isolation' ? '60s' : '90s', note: '' }; }
    }
    return null;
  };
  const grown = easy ? { list: easySets(out), changed: [] } : changes ? applySets(out, changes, { room }) : { list: out, changed: [] };
  const fit = fitToTime(grown.list, minutes, { supersets, more: easy ? null : more });
  return { ...fit, swapped, dropped, sets: grown.changed, easy, eased };
}

// ── WARM-UPS ────────────────────────────────────────────────────────────────
// Sets that build up to a working weight, in stored pounds. Rounded to what
// can really be loaded: plates in pairs on a bar, whole dumbbells, stack pins.
// `load` finds the nearest total the person's own plates can make.
export function warmupSets(lbs, { impl = 'barbell', kg = false, short = false, load = null } = {}) {
  if (!(lbs > 0) || impl === 'band' || impl === 'other') return [];
  const u = kg ? 2.20462 : 1, w = lbs / u, bar = kg ? 20 : 45;
  const barbell = impl === 'barbell';
  const step = barbell ? (kg ? 2.5 : 5) : kg ? 2 : 5, low = barbell ? bar : step;
  if (w < (barbell ? bar * 1.3 : kg ? 10 : 20)) return [];       // light enough to start on
  const plan = short ? [[0.6, 5]] : barbell
    ? [[0, 10], [0.5, 5], [0.7, 3], ...(w >= bar * 3.5 ? [[0.85, 1]] : [])]
    : [[0.5, 10], [0.75, 5]];
  const out = [];
  for (const [f, r] of plan) {
    const x = load ? Math.max(barbell ? low : 0, load(w * f, bar)) : Math.max(low, Math.round((w * f) / step) * step);
    if (x > 0 && x < w * 0.95 && (!out.length || x > out.at(-1).x)) out.push({ x, w: Math.round(x * u * 100) / 100, r });
  }
  return out.map(({ w: ww, r }) => ({ w: ww, r }));
}
