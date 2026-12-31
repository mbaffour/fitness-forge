// ═══════════════════════════════════════════
//   FITNESS FORGE — Stations
//   Pick one piece of kit and work through everything you can do with it.
//
//   Distinct from the Equipment page, which asks what you OWN and hands back
//   a generated session. This is the view you want standing in front of the
//   cable stack: what does this thing do, what is worth doing on it, what
//   should I load — then either learn a movement or train the whole station.
//
//   Two kinds of station:
//     • an OWNED ITEM (barbell, dumbbells, cable, machine…) — one of the ten
//       coarse `requires` buckets. Listed exclusively: a movement appears only
//       if that tool plus a support is all it needs, so the Barbell station
//       never quietly asks you for a cable too.
//     • a FINE TAG (smith, preacher, leg press, landmine…) from the generated
//       equipment map. These are specific pieces of furniture that the coarse
//       model lumps together as `machine`, `barbell` or `bench`; a movement is
//       listed when the data or its own name says it uses that thing.
// ═══════════════════════════════════════════

import { state, formatWeight, ownedToday } from '../store.js';
import { EXERCISES, MUSCLE_GROUPS, isStrengthExercise, stapleRank, rankedForGroup, exerciseAvailable, subOf, equipTags, prefOf, isTimedMove } from '../data/exercises.js';
import { opensAt } from './active-workout.js';
import { hereFor, hereAgain } from '../engine/session-fit.js';
import { placeOf, repsAt } from '../engine/ladders.js';
import { cue } from './feedback.js';
import { pageHeader, sectionHead, emptyState, photoLayer, icon } from './ui.js';
import { exThumbHTML, exPhotoURL } from './modal.js';
import { attr, kindSay, exFacts, equipText, perHand, fitToday, forLogger, exRowHTML, exListHTML, load as loadOpt, sessionStatsHTML, sessionFactsHTML, fitNoteHTML, lastOf, setsShort } from './session-view.js';
import { muscleFigure } from './analytics.js';

// A bench is a surface, not a second piece of kit — every press and row done
// on one is really a dumbbell or barbell movement. So for an item station it
// counts as a support rather than disqualifying the movement.
const SUPPORTS = new Set(['bench']);

// What has a station of its own: a landmine is not a barbell on the floor.
const OWN = { barbell: ['landmine', 'tbar', 'ez_bar', 'trap_bar', 'smith'], machine: ['smith', 'tbar'] };

const CATEGORIES = [['free', 'Free weights'], ['rig', 'Bars and benches'], ['mach', 'Machines'], ['kit', 'Small kit'], ['cond', 'Bodyweight and conditioning']];

// Every station, in the order each category lists them. `item` matches one of
// the coarse requires buckets exclusively; `tags` matches the fine equipment
// map, `not` and `plus` put right what the map has under the wrong one (a chair
// dip is not done on a dip station). `photo` names the picture when the best move's own does not show the
// kit, or another station has it already ('' is none); each was looked at. A
// station with no movements is dropped rather than shown as an empty
// room — nothing here is padded to look fuller than it is.
export const CATALOG = [
  // ── free weights ─────────────────────────────────────────────────────────
  { id:'barbell',    cat:'free', label:'Barbell',          item:'barbell',    blurb:'Heaviest loads, the classic strength lifts' },
  { id:'dumbbells',  cat:'free', label:'Dumbbells',        item:'dumbbells',  blurb:'The most versatile thing in any gym' },
  { id:'kettlebell', cat:'free', label:'Kettlebell',       item:'kettlebell', blurb:'Swings, carries and everything ballistic' },
  { id:'ez_bar',     cat:'free', label:'EZ-curl bar',      tags:['ez_bar'],   blurb:'Angled grip — kinder to the wrists than a straight bar' },
  { id:'trap_bar',   cat:'free', label:'Trap or hex bar',   tags:['trap_bar'], blurb:'Neutral grip with the load in line with you' },
  { id:'plate',      cat:'free', label:'Weight plate',     tags:['plate'], not:['fx_Weighted_Crunches', 'fx_Squat_with_Plate_Movers'], photo:'Front_Plate_Raise', blurb:'One plate — raises, carries and loaded twists' },

  // ── bars & rigs ──────────────────────────────────────────────────────────
  { id:'bench',      cat:'rig', label:'Bench',           item:'bench', inclusive:true, blurb:'Flat, incline and decline — paired with a bar or dumbbells' },
  { id:'pull_up_bar',cat:'rig', label:'Pull-up bar',     item:'pull_up_bar',  blurb:'Hanging work — the cheapest upper body there is' },
  { id:'dip_station',cat:'rig', label:'Dip station',   tags:['dip_station'], plus:['wg_captains_chair_knee_raise'], not:['fx_Bench_Dips', 'fx_Weighted_Bench_Dip', 'wg_chair_dip'], blurb:'Parallel bars — the upper-body squat' },
  { id:'smith',      cat:'rig', label:'Smith machine',   tags:['smith'],      blurb:'A bar on rails — press and squat heavy without a spotter' },
  { id:'preacher',   cat:'rig', label:'Preacher bench',  tags:['preacher'],   blurb:'Arm pinned to the pad — no swinging the curl up' },
  { id:'landmine',   cat:'rig', label:'Landmine',        tags:['landmine'],   blurb:'One end of a bar pinned — arcing presses, rows and twists' },
  { id:'tbar',       cat:'rig', label:'T-bar row',       tags:['tbar'],       blurb:'Chest-supported rowing, loaded with plates' },
  { id:'rings_trx',  cat:'rig', label:'Rings and TRX',     tags:['rings_trx'], photo:'Ring_Dips', blurb:'Unstable straps — bodyweight at any angle' },

  // ── machines ─────────────────────────────────────────────────────────────
  { id:'cable',      cat:'mach', label:'Cable machine',   item:'cable', photo:'Cable_Crossover', blurb:'Constant tension through the whole range' },
  { id:'lat_tower',  cat:'mach', label:'Lat pulldown',    tags:['lat_tower'], not:['band_pulldown', 'wg_banded_lat_pulldown'], photo:'Wide-Grip_Lat_Pulldown', blurb:'Vertical pulling when a pull-up is still out of reach' },
  { id:'leg_press',  cat:'mach', label:'Leg press',       tags:['leg_press'], not:['fx_Smith_Machine_Leg_Press'],    blurb:'Heavy legs with your back supported' },
  { id:'hack_squat', cat:'mach', label:'Hack squat',      tags:['hack_squat'], not:['fx_Barbell_Hack_Squat'], photo:'Hack_Squat', blurb:'Squat pattern on a fixed track — quad-biased' },
  { id:'leg_ext_curl',cat:'mach',icon:'🪑', label:'Leg extension, curl',  tags:['leg_ext_curl'], not:['fx_Ball_Leg_Curl', 'fx_Weighted_Sissy_Squat'], blurb:'Isolating the quads and hamstrings one joint at a time' },
  { id:'pec_deck',   cat:'mach', label:'Pec deck',        tags:['pec_deck'],     blurb:'Chest and rear-delt flyes on a fixed arc' },
  { id:'machine',    cat:'mach', label:'Weight machines', item:'machine', photo:'Machine_Bench_Press', blurb:'The rest of the selectorised floor — easiest to learn' },

  // ── small kit ────────────────────────────────────────────────────────────
  { id:'resistance_bands',cat:'kit', label:'Resistance bands', item:'resistance_bands', blurb:'Packable, joint-friendly, constant tension' },
  { id:'medicine_ball', swaps:false,   cat:'kit', label:'Medicine ball',    item:'medicine_ball',    blurb:'Throws and slams — power you cannot practise with a stack' },
  { id:'stability_ball',  cat:'kit', label:'Stability ball',   item:'stability_ball',   blurb:'Take the floor away and the core has to work' },
  { id:'ab_wheel',        cat:'kit', label:'Ab wheel',         item:'ab_wheel',         blurb:'The hardest core movement most people will ever try' },
  { id:'towel',           cat:'kit', label:'Towel',            tags:['towel'],          blurb:'A towel and a door frame — rows and curls from nothing' },
  { id:'bosu',            cat:'kit', label:'Bosu',             tags:['bosu'],           blurb:'Half-ball balance work' },

  // ── bodyweight & conditioning ────────────────────────────────────────────
  { id:'__bw',        cat:'cond', label:'Bodyweight',    bodyweight:true, not:['sdc'],        blurb:'No kit at all — anywhere, any time' },
  { id:'plyo_box',    cat:'cond', label:'Plyo box',      tags:['plyo_box'], photo:'Front_Box_Jump', blurb:'Step, jump and land — the cheapest power work there is' },
  { id:'sled', swaps:false,        cat:'cond', label:'Sled',tags:['sled'],          blurb:'Push, drag, repeat — all effort, no eccentric' },
  { id:'battle_ropes', swaps:false,cat:'cond', label:'Battle ropes',  tags:['battle_ropes'],  blurb:'Arms and lungs, no joint load' },
  { id:'strongman', swaps:false,   cat:'cond', label:'Strongman',     tags:['strongman'],     blurb:'Stones, axles, chains and carries' },
  { id:'wall',        cat:'cond', label:'Wall',          tags:['wall'],          blurb:'A flat vertical surface is a piece of equipment' },
  { id:'chair',       cat:'cond', label:'Chair or doorway',tags:['chair','doorway'], not:['wg_captains_chair_knee_raise', 'fx_Chair_Squat'], photo:'', blurb:'Training with the furniture you already own' },
];

let _tool = null;      // selected station id, or null for the picker
let _muscle = 'all';   // muscle filter within a station

const asList = () => Object.entries(EXERCISES).map(([id, ex]) => ({ id, ...ex }));

// Every strength movement this station can perform.
function movementsFor(def, all) {
  return all.filter((ex) => {
    if (def.not?.includes(ex.id)) return false;
    if (def.plus?.includes(ex.id)) return true;
    const req = ex.requires || [];
    if (def.bodyweight) return req.length === 0 && equipText(ex.id) === 'No equipment';
    if (def.tags) return def.tags.some((t) => equipTags(ex.id).includes(t));
    // An item station is exclusive: the tool plus a support has to be enough,
    // or the Barbell station would quietly ask you for a cable as well. The
    // bench is the exception — it is a surface you bring weights to, so it
    // lists everything performed on one.
    if (def.inclusive) return req.includes(def.item);
    if (OWN[def.item]?.some((t) => equipTags(ex.id).includes(t))) return false;
    const allowed = new Set([def.item, ...SUPPORTS]);
    return req.includes(def.item) && req.every((r) => allowed.has(r));
  });
}

let _all = null, _allOf = '';
function stations() {
  const key = `${Object.keys(EXERCISES).length}|${JSON.stringify(state.customExercises || {})}`;
  if (key !== _allOf) {
    const all = asList().filter((ex) => !ex.caliOnly && isStrengthExercise(ex)); _allOf = key;
    _all = CATALOG.map((def) => ({ ...def, movements: movementsFor(def, all) })).filter((s) => s.movements.length > 0);
  }
  return _all;
}

const groupsOf = (movs) => MUSCLE_GROUPS.filter((g) => movs.some((m) => m.groups?.[0] === g.id));

// The photograph that represents a station: its own, or that of the best-ranked
// movement that has one, so it keeps the same face between renders. With none
// (wall, towel) the muscle it trains most is the picture.
function coverFor(station) {
  if (station.photo != null) return station.photo ? exPhotoURL({ imgKey: station.photo }, 0) : '';
  const best = station.movements
    .filter((m) => m.imgKey)
    .sort((a, b) => stapleRank(a, a.groups?.[0]) - stapleRank(b, b.groups?.[0])
                 || (a.type === 'compound' ? 0 : 1) - (b.type === 'compound' ? 0 : 1)
                 || (a.name || '').localeCompare(b.name || ''))[0];
  return best ? exPhotoURL(best, 0) : '';
}
const mostTrained = (movs) => { const n = {}; for (const m of movs) { const g = m.groups?.[0]; if (g) n[g] = (n[g] || 0) + 1; } return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'core'; };

// What to load, from the same engine every other surface uses — so a movement
// shows the weight your history says you should be on, not a generic number.
function loadFor(ex) {
  const s = opensAt({ id: ex.id, reps: isTimedMove(ex.id) ? '30–45s' : '8–10' }); if (!s) return '';
  if (s.body) return 'BW';
  if (s.help || s.band) return s.cold ? '' : kindSay(s);
  if (!s.w) return '';
  return `${s.added ? '+' : ''}${formatWeight(s.w)}${perHand(ex) ? '/hand' : ''}`;
}

// ── WHAT IT IS USED FOR ─────────────────────────────────────────────────────
// Which station a lift belongs to: the one made for it (a leg press) before the
// kind of kit it is (a machine), and never the bench under a bar.
let _homes = null, _homesOf = '';
export function stationOf(id) {
  const all = stations();
  if (_homesOf !== _allOf) {
    _homes = {}; _homesOf = _allOf;
    const order = [...all.filter((s) => s.tags), ...all.filter((s) => !s.tags && !s.inclusive), ...all.filter((s) => s.inclusive)];
    for (const s of order) for (const m of s.movements) _homes[m.id] ??= { id: s.id, label: s.label };
  }
  return Object.hasOwn(_homes, id) ? _homes[id] : null;
}
// Hard sets on each piece of equipment over the last days, most first.
export function kitUse(days = 28, now = Date.now()) {
  const n = {};
  for (const s of state.sessions || []) {
    const t = Date.parse(s?.date); if (!(now - t <= days * 864e5) || s.workoutType === 'mobility') continue;
    for (const e of s.exercises || []) {
      const k = (e?.sets || []).filter((x) => x?.completed && !x.warmup).length, at = k && stationOf(e.exId); if (!at) continue;
      (n[at.id] ??= { ...at, sets: 0 }).sets += k;
    }
  }
  return Object.values(n).sort((a, b) => b.sets - a.sets || a.label.localeCompare(b.label));
}

// ── FOR TODAY ───────────────────────────────────────────────────────────────
// The rack is taken and this is free: what can it do of what is still to do,
// in the workout that is running or in today's.
const live = () => document.body.classList.contains('session-on');
const _left = () => (live() ? window.workoutLeft?.() : window.todayIds?.()) || [];
const _here = (s, ids = _left()) => (ids.length && s.swaps !== false ? hereFor(ids, s.movements.map((m) => m.id), { level: state.profile?.level || 'intermediate' }) : []);
function hereHTML(s) {
  const ids = _left(); if (!ids.length) return '';
  const l = _here(s, ids), on = live();
  if (!l.length) return s.swaps === false ? '' : `<p class="st-none">Nothing in ${on ? 'your' : 'today’s'} workout can be done here. ${on ? 'You can still add something from below.' : ''}</p>`;
  l.sort((a, b) => (b.how === 'it') - (a.how === 'it'));
  const act = (h, name) => (h.how === 'it' ? (on ? `<button class="btn btn-secondary ex-use" aria-label="Do ${attr(name)} now" onclick="doHere('${h.from}')">Do it now</button>` : `<span class="ex-go">${icon('chevron-right')}</span>`)
    : `<button class="btn btn-secondary ex-use" aria-label="Swap in ${attr(name)}" onclick="${on ? 'doHere' : 'todaySwap'}('${h.from}','${h.to}')">Swap</button>`);
  return `<section class="card st-today"><h2 class="card-h">For ${on ? 'your' : 'today’s'} workout</h2><div class="ex-list">${l.map((h) => {
    const e = EXERCISES[h.to], was = EXERCISES[h.from], load = loadFor({ id: h.to, ...e });
    return `<div class="pick-row"><button class="pl-ex-open" onclick="openExDetail('${h.to}'${h.how === 'it' ? '' : `, '${h.from}'`})">${exThumbHTML({ id: h.to, ...e })}<span class="ex-row-main"><span class="ex-row-name">${e.name}</span><span class="ex-row-sub">${h.how === 'it' ? 'In the workout already' : `For ${was.name}${h.how === 'close' ? ', close to it' : ''}`}</span>${load ? `<span class="ex-row-sub">${load === 'BW' ? 'Bodyweight' : load.replace('/hand', ' each hand')}</span>` : ''}</span></button>${act(h, e.name)}</div>`; }).join('')}</div>
  ${on ? '' : '<p class="dim fs13">A swap is for today only.</p>'}</section>`;
}

// ── PICKER ──────────────────────────────────────────────────────────────────
function cardHTML(s, ids) {
  const n = s.movements.length, k = _here(s, ids).length;
  return `<button class="st-card" onclick="stationOpen('${s.id}')"><span class="st-pic">${muscleFigure(mostTrained(s.movements), 'var(--text-3)')}${photoLayer(coverFor(s))}</span>
    <span class="st-name">${s.label}</span><span class="st-n${k ? ' is-on' : ''}">${k ? `${k} for ${live() ? 'your workout' : 'today'}` : `${n} exercise${n === 1 ? '' : 's'}`}</span></button>`;
}
const grid = (l, ids) => `<div class="st-grid">${l.map((s) => cardHTML(s, ids)).join('')}</div>`;

function pickerHTML() {
  hereAgain();
  const all = stations(), ids = _left(), kit = new Set(ownedToday()), have = (s) => s.movements.some((m) => exerciseAvailable(m, kit, m.id));
  const mine = all.filter(have), other = all.filter((s) => !have(s));
  // The ones used most come first: a gym has thirty of these, a person uses five.
  const used = kitUse(60).map((u) => mine.find((s) => s.id === u.id)).filter(Boolean).slice(0, 6), top = used.length >= 3 ? used : [];
  const left = mine.filter((s) => !top.includes(s));
  return `${pageHeader('Stations', { sub: ids.length ? `Something taken? Pick what is free and see what it can do for ${live() ? 'your' : 'today’s'} workout.` : 'Pick what is free, and see all it can do.' })}
  ${top.length ? sectionHead('What you use most') + grid(top, ids) : ''}
  ${CATEGORIES.map(([id, label]) => { const l = left.filter((s) => s.cat === id); return l.length ? sectionHead(label) + grid(l, ids) : ''; }).join('')}
  ${other.length ? `<details class="st-other"><summary>Not in the kit you train with (${other.length})</summary>${grid(other, [])}<button class="set-link" onclick="equipEdit()">Change what you train with</button></details>` : ''}`;
}

// ── STATION DETAIL ──────────────────────────────────────────────────────────
const FEW = 4;   // of each muscle, until it is asked for
function rowHTML(m, station) {
  const load = loadFor(m), last = lastOf(m.id), facts = exFacts(m.id).split(' · '), add = live() && !window.inWorkout?.(m.id);
  const right = load === 'BW' ? '' : load.replace('/hand', '');
  // The page already says which equipment it is.
  const sub = facts[1] && facts[1].toLowerCase() !== station.label.toLowerCase() ? facts.join(' · ') : facts[0];
  const row = exRowHTML({ id: m.id, name: m.name }, { right, below: right && /hand/.test(load) ? 'each hand' : '', extra: last ? `Last ${setsShort(m.id, last.sets)}` : '' }).replace(/(<span class="ex-row-sub">)[^<]*/, (_, a) => a + sub);
  return add ? `<div class="pick-row">${row}<button class="btn btn-secondary ex-use st-add" aria-label="Add ${attr(m.name)} to your workout" onclick="stationAdd('${m.id}')">${icon('plus')}</button></div>` : row;
}
function detailHTML(station) {
  hereAgain();
  const movs = station.movements.filter((m) => prefOf(m.id) !== 'never'), groups = groupsOf(movs), on = live();
  const active = _muscle !== 'all' && groups.some((g) => g.id === _muscle) ? _muscle : 'all', of = (g) => rankedForGroup(movs.filter((m) => m.groups?.[0] === g.id), g.id);
  const chip = (id, label) => `<button class="st-chip ${active === id ? 'on' : ''}" aria-pressed="${active === id}" onclick="stationMuscle('${id}')">${label}</button>`;
  const sections = groups.filter((g) => active === 'all' || g.id === active).map((g) => {
    const l = of(g).sort((a, b) => !!lastOf(b.id) - !!lastOf(a.id)), few = active === 'all' && l.length > FEW + 1;
    return `${sectionHead(g.label)}<div class="card st-list">${(few ? l.slice(0, FEW) : l).map((m) => rowHTML(m, station)).join('')}${few ? `<button class="st-all" onclick="stationMuscle('${g.id}')">All ${l.length} for ${g.label.toLowerCase()}</button>` : ''}</div>`;
  }).join('');

  const cover = coverFor(station), fit = on ? null : stationFit(station), list = fit?.list || [];
  return `
${cover ? `<div class="st-hero">${photoLayer(cover, '')}<div class="st-hero-text"><h1 class="st-hero-title">${station.label}</h1><p class="st-hero-sub">${station.blurb}</p></div></div>` : pageHeader(station.label, { sub: station.blurb })}
<button class="set-link st-back" onclick="stationOpen(null)">All stations</button>
${hereHTML(station)}
${list.length > 1 ? `<section class="card st-sess"><h2 class="card-h">A workout with only this</h2>${sessionStatsHTML(list, { adjust: false })}${sessionFactsHTML(list)}${fitNoteHTML(fit)}
  <button class="btn ${_left().length ? 'btn-secondary' : 'btn-fire'} btn-lg w100" onclick="stationStart('${station.id}')">Start workout</button>
  <details class="today-more"><summary>See the exercises</summary>${exListHTML(list, loadOpt())}</details></section>` : ''}
${groups.length > 1 ? `<div class="st-chips" role="group" aria-label="Muscle">${chip('all', `All ${movs.length}`)}${groups.map((g) => chip(g.id, `${g.label} ${movs.filter((m) => m.groups?.[0] === g.id).length}`)).join('')}</div>` : ''}
${movs.length ? sections : emptyState('🔧', 'You have said you never want any of these.')}`;
}

export function renderStations() {
  const station = _tool ? stations().find((s) => s.id === _tool) : null;
  return station ? detailHTML(station) : pickerHTML();
}

function rerender(toTop = false) {
  const el = document.getElementById('page-stations');
  if (el) el.innerHTML = renderStations();
  // Opening or leaving a station is a new view; a muscle filter is not.
  if (toTop) window.scrollTo(0, 0);
}

// ── HANDLERS ────────────────────────────────────────────────────────────────
let _y = 0;
window.stationOpen = (id) => {
  if (id && !_tool) _y = window.scrollY;
  _tool = id || null;
  _muscle = 'all';
  if (id) cue('select');
  rerender(true); window.syncLayers?.();
  if (!id) window.scrollTo(0, _y);          // the list where it was left
};
window.stationInside = () => !!_tool;
// From another page, straight to one.
window.stationGo = (id) => { window.navigate('stations'); window.stationOpen(id); };

window.stationMuscle = (m) => {
  const was = document.querySelector('.st-chips')?.getBoundingClientRect().top; _muscle = m; cue('select'); rerender();
  const row = document.querySelector('.st-chips'), now = row?.getBoundingClientRect().top;
  // From "All 49" far down the page the chips come back into view; tapped, they stay where they are.
  if (row) window.scrollBy(0, was >= 0 ? now - was : now - 72);
  row?.querySelector('.on')?.focus({ preventScroll: true });
};
window.stationAdd = (id) => { window.addToWorkout(id); const y = window.scrollY; rerender(); window.scrollTo(0, y); };

// A session from this station alone: the best movement for each muscle, the big
// ones first, six at most, filled up from what is left. One that trains fewer
// than three muscles has no workout of its own.
const GROUP_ORDER = ['quads', 'back', 'chest', 'hamstrings', 'shoulders', 'glutes',
                     'biceps', 'triceps', 'core', 'calves', 'traps', 'forearms'];
const BIG = GROUP_ORDER.slice(0, 6);
// Where the ranking alone does not make a good session, chosen by hand.
const CHOSEN = {
  smith: ['fx_Smith_Machine_Squat', 'fx_Smith_Machine_Bench_Press', 'fx_Smith_Machine_Bent_Over_Row', 'wg_smith_machine_romanian_deadlift', 'fx_Smith_Machine_Overhead_Shoulder_Press', 'fx_Smith_Machine_Calf_Raise'],
  cable: ['lat_pull', 'fx_Cable_Chest_Press', 'row_cable', 'wg_cable_pull_through', 'wg_cable_lateral_raise', 'tri_push'],
  __bw: ['squat_bw', 'pushup', 'wg_superman_hold', 'lunge_bw', 'hipthrust_bw', 'plank'],
  resistance_bands: ['band_squat', 'band_press', 'band_row', 'ff_band_good_morning', 'band_lat_raise', 'wg_banded_pallof_press'],
  kettlebell: ['kb_goblet', 'kb_row', 'kb_clean_press', 'kb_swing', 'wg_kettlebell_romanian_deadlift', 'fx_Alternating_Floor_Press'],
};
const RANK = { beg: 0, int: 1, adv: 2 };
function stationFit(station) {
  const top = { beginner: 0, intermediate: 1 }[state.profile?.level] ?? (state.profile?.level === 'advanced' ? 2 : 1);
  const ok = station.movements.filter((m) => prefOf(m.id) !== 'never'), easy = ok.filter((m) => (RANK[m.diff] ?? 1) <= top), movs = easy.length ? easy : ok;
  const big = (m) => (m.type === 'compound' ? 0 : 1);
  // For a large muscle the big movement before a small one: a chest press, not a
  // fly. Upright rows and hip adduction are what is left over, not the session.
  const best = (g) => { const l = rankedForGroup(movs.filter((m) => m.groups?.[0] === g && subOf(m) === g), g); return (BIG.includes(g) && l.find((m) => !big(m))) || l[0]; };
  const chosen = (CHOSEN[station.id] || []).map((id) => movs.find((m) => m.id === id)).filter(Boolean);
  const picked = chosen.length >= 4 ? chosen : GROUP_ORDER.map((g) => [best(g), BIG.includes(g) ? 0 : 1]).filter(([m]) => m).sort(([a, x], [b, y]) => x - y || big(a) - big(b)).map(([m]) => m).slice(0, 6);
  if (picked.length < 4) {
    const rest = movs.filter((m) => !picked.includes(m)).sort((a, b) => stapleRank(a, a.groups?.[0]) - stapleRank(b, b.groups?.[0]) || big(a) - big(b) || (a.name || '').localeCompare(b.name || ''));
    while (picked.length < 4 && rest.length) picked.push(rest.shift());
  }
  // Four kinds of pulldown are not a workout.
  if (station.swaps === false || new Set(picked.map((m) => m.groups?.[0])).size < 3) return { list: [] };
  return fitToday(picked.map((m) => ({ id: m.id, name: m.name, sets: '3', reps: isTimedMove(m.id) ? '30–45s' : placeOf(m.id) && !m.requires?.length ? repsAt(m.id) : '8–10', muscle: m.muscle })), { place: false });
}
window.stationStart = (id) => {
  const station = stations().find((s) => s.id === id), list = station ? stationFit(station).list : [];
  if (list.length) window.startActiveWorkout(`station-${id}`, station.label, forLogger(list), 'strength');
};
// For tools/browser/stations.mjs.
export const _stationsForTests = () => stations();
