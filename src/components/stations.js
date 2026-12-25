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

import { state, formatWeight } from '../store.js';
import { EXERCISES, MUSCLE_GROUPS, isStrengthExercise, stapleRank, equipTags } from '../data/exercises.js';
import { suggestNextSet } from '../engine/overload.js';
import { cue } from './feedback.js';
import { toast, pageHeader, sectionHead, emptyState, photoLayer } from './ui.js';
import { exThumbHTML, exPhotoURL } from './modal.js';
import { exFacts, perHand } from './session-view.js';
import { muscleFigure } from './analytics.js';

// A bench is a surface, not a second piece of kit — every press and row done
// on one is really a dumbbell or barbell movement. So for an item station it
// counts as a support rather than disqualifying the movement.
const SUPPORTS = new Set(['bench']);

const CATEGORIES = [['free', 'Free weights'], ['rig', 'Bars and benches'], ['mach', 'Machines'], ['kit', 'Small kit'], ['cond', 'Bodyweight and conditioning']];

// Every station, in the order each category lists them. `item` matches one of
// the coarse requires buckets exclusively; `tags` matches the fine equipment
// map. `photo` names the picture when the best move's own does not show the
// kit, or another station has it already ('' is none); each was looked at. A
// station with no movements is dropped rather than shown as an empty
// room — nothing here is padded to look fuller than it is.
const CATALOG = [
  // ── free weights ─────────────────────────────────────────────────────────
  { id:'barbell',    cat:'free', label:'Barbell',          item:'barbell',    blurb:'Heaviest loads, the classic strength lifts' },
  { id:'dumbbells',  cat:'free', label:'Dumbbells',        item:'dumbbells',  blurb:'The most versatile thing in any gym' },
  { id:'kettlebell', cat:'free', label:'Kettlebell',       item:'kettlebell', blurb:'Swings, carries and everything ballistic' },
  { id:'ez_bar',     cat:'free', label:'EZ-curl bar',      tags:['ez_bar'],   blurb:'Angled grip — kinder to the wrists than a straight bar' },
  { id:'trap_bar',   cat:'free', label:'Trap or hex bar',   tags:['trap_bar'], blurb:'Neutral grip with the load in line with you' },
  { id:'plate',      cat:'free', label:'Weight plate',     tags:['plate'], photo:'Front_Plate_Raise', blurb:'One plate — raises, carries and loaded twists' },

  // ── bars & rigs ──────────────────────────────────────────────────────────
  { id:'bench',      cat:'rig', label:'Bench',           item:'bench', inclusive:true, blurb:'Flat, incline and decline — paired with a bar or dumbbells' },
  { id:'pull_up_bar',cat:'rig', label:'Pull-up bar',     item:'pull_up_bar',  blurb:'Hanging work — the cheapest upper body there is' },
  { id:'dip_station',cat:'rig', label:'Dip station',   tags:['dip_station'],blurb:'Parallel bars — the upper-body squat' },
  { id:'smith',      cat:'rig', label:'Smith machine',   tags:['smith'],      blurb:'A bar on rails — press and squat heavy without a spotter' },
  { id:'preacher',   cat:'rig', label:'Preacher bench',  tags:['preacher'],   blurb:'Arm pinned to the pad — no swinging the curl up' },
  { id:'landmine',   cat:'rig', label:'Landmine',        tags:['landmine'],   blurb:'One end of a bar pinned — arcing presses, rows and twists' },
  { id:'tbar',       cat:'rig', label:'T-bar row',       tags:['tbar'],       blurb:'Chest-supported rowing, loaded with plates' },
  { id:'rings_trx',  cat:'rig', label:'Rings and TRX',     tags:['rings_trx'], photo:'Ring_Dips', blurb:'Unstable straps — bodyweight at any angle' },

  // ── machines ─────────────────────────────────────────────────────────────
  { id:'cable',      cat:'mach', label:'Cable machine',   item:'cable', photo:'Cable_Crossover', blurb:'Constant tension through the whole range' },
  { id:'lat_tower',  cat:'mach', label:'Lat pulldown',    tags:['lat_tower'], photo:'Wide-Grip_Lat_Pulldown', blurb:'Vertical pulling when a pull-up is still out of reach' },
  { id:'leg_press',  cat:'mach', label:'Leg press',       tags:['leg_press'],    blurb:'Heavy legs with your back supported' },
  { id:'hack_squat', cat:'mach', label:'Hack squat',      tags:['hack_squat'], photo:'Hack_Squat', blurb:'Squat pattern on a fixed track — quad-biased' },
  { id:'leg_ext_curl',cat:'mach',icon:'🪑', label:'Leg extension, curl',  tags:['leg_ext_curl'], blurb:'Isolating the quads and hamstrings one joint at a time' },
  { id:'pec_deck',   cat:'mach', label:'Pec deck',        tags:['pec_deck'],     blurb:'Chest and rear-delt flyes on a fixed arc' },
  { id:'machine',    cat:'mach', label:'Weight machines', item:'machine', photo:'Machine_Bench_Press', blurb:'The rest of the selectorised floor — easiest to learn' },

  // ── small kit ────────────────────────────────────────────────────────────
  { id:'resistance_bands',cat:'kit', label:'Resistance bands', item:'resistance_bands', blurb:'Packable, joint-friendly, constant tension' },
  { id:'medicine_ball',   cat:'kit', label:'Medicine ball',    item:'medicine_ball',    blurb:'Throws and slams — power you cannot practise with a stack' },
  { id:'stability_ball',  cat:'kit', label:'Stability ball',   item:'stability_ball',   blurb:'Take the floor away and the core has to work' },
  { id:'ab_wheel',        cat:'kit', label:'Ab wheel',         item:'ab_wheel',         blurb:'The hardest core movement most people will ever try' },
  { id:'towel',           cat:'kit', label:'Towel',            tags:['towel'],          blurb:'A towel and a door frame — rows and curls from nothing' },
  { id:'bosu',            cat:'kit', label:'Bosu',             tags:['bosu'],           blurb:'Half-ball balance work' },

  // ── bodyweight & conditioning ────────────────────────────────────────────
  { id:'__bw',        cat:'cond', label:'Bodyweight',    bodyweight:true,        blurb:'No kit at all — anywhere, any time' },
  { id:'plyo_box',    cat:'cond', label:'Plyo box',      tags:['plyo_box'], photo:'Front_Box_Jump', blurb:'Step, jump and land — the cheapest power work there is' },
  { id:'sled',        cat:'cond', label:'Sled',tags:['sled'],          blurb:'Push, drag, repeat — all effort, no eccentric' },
  { id:'battle_ropes',cat:'cond', label:'Battle ropes',  tags:['battle_ropes'],  blurb:'Arms and lungs, no joint load' },
  { id:'strongman',   cat:'cond', label:'Strongman',     tags:['strongman'],     blurb:'Stones, axles, chains and carries' },
  { id:'wall',        cat:'cond', label:'Wall',          tags:['wall'],          blurb:'A flat vertical surface is a piece of equipment' },
  { id:'chair',       cat:'cond', label:'Chair or doorway',tags:['chair','doorway'], photo:'', blurb:'Training with the furniture you already own' },
];

let _tool = null;      // selected station id, or null for the picker
let _muscle = 'all';   // muscle filter within a station

const asList = () => Object.entries(EXERCISES).map(([id, ex]) => ({ id, ...ex }));

// Every strength movement this station can perform.
function movementsFor(def) {
  return asList().filter((ex) => {
    if (ex.caliOnly || !isStrengthExercise(ex)) return false;
    const req = ex.requires || [];
    if (def.bodyweight) return req.length === 0;
    if (def.tags) return def.tags.some((t) => equipTags(ex.id).includes(t));
    // An item station is exclusive: the tool plus a support has to be enough,
    // or the Barbell station would quietly ask you for a cable as well. The
    // bench is the exception — it is a surface you bring weights to, so it
    // lists everything performed on one.
    if (def.inclusive) return req.includes(def.item);
    const allowed = new Set([def.item, ...SUPPORTS]);
    return req.includes(def.item) && req.every((r) => allowed.has(r));
  });
}

function stations() {
  return CATALOG
    .map((def) => ({ ...def, movements: movementsFor(def) }))
    .filter((s) => s.movements.length > 0);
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
  const sug = suggestNextSet(ex.id, '8–10', state.sessions || [], state.profile || {},
                             state.settings?.progression || 'double');
  if (sug.isBodyweight) return 'BW';
  if (sug.weight == null) return '';
  return `${formatWeight(sug.weight)}${perHand(ex) ? '/hand' : ''}`;
}

// ── PICKER ──────────────────────────────────────────────────────────────────
function cardHTML(s) {
  const n = s.movements.length;
  return `<button class="st-card" onclick="stationOpen('${s.id}')"><span class="st-pic">${muscleFigure(mostTrained(s.movements), 'var(--text-3)')}${photoLayer(coverFor(s))}</span>
    <span class="st-name">${s.label}</span><span class="st-n">${n} move${n === 1 ? '' : 's'}</span></button>`;
}

function pickerHTML() {
  const all = stations();
  return `${pageHeader('Stations', { sub: 'Pick what is in front of you' })}${CATEGORIES.map(([id, label]) => {
    const mine = all.filter((s) => s.cat === id);
    return mine.length ? `${sectionHead(label)}<div class="st-grid">${mine.map(cardHTML).join('')}</div>` : ''; }).join('')}`;
}

// ── STATION DETAIL ──────────────────────────────────────────────────────────
function detailHTML(station) {
  const movs = station.movements;
  const groups = groupsOf(movs);
  const active = _muscle !== 'all' && groups.some((g) => g.id === _muscle) ? _muscle : 'all';

  const chips = [`<button class="st-chip ${active === 'all' ? 'on' : ''}" onclick="stationMuscle('all')">All ${movs.length}</button>`]
    .concat(groups.map((g) => {
      const n = movs.filter((m) => m.groups?.[0] === g.id).length;
      return `<button class="st-chip ${active === g.id ? 'on' : ''}" onclick="stationMuscle('${g.id}')">${g.label} ${n}</button>`;
    })).join('');

  const shown = groups.filter((g) => active === 'all' || g.id === active);
  // Dumbbells are 150 rows, each with a photo and a weight worked out. The first
  // muscles are drawn; the rest keep their room and are drawn on the way down.
  let drawn = 0; _later = {};
  const sections = shown.map((g) => {
    const list = movs
      .filter((m) => m.groups?.[0] === g.id)
      .sort((a, b) => stapleRank(a, g.id) - stapleRank(b, g.id)
                   || (a.type === 'compound' ? 0 : 1) - (b.type === 'compound' ? 0 : 1)
                   || (a.name || '').localeCompare(b.name || ''));
    const rows = () => list.map((m) => {
        const load = loadFor(m);
        return `
      <div class="st-row">
        <span class="st-row-main is-tappable" onclick="openExDetail('${m.id}')">
          ${exThumbHTML(m)}
          <span class="st-row-text">
            <span class="st-row-name">${m.name}</span>
            <span class="st-row-sub">${exFacts(m.id)}</span>
          </span>
        </span>
        <span class="st-row-right">
          ${load ? `<span class="st-load">${load}</span>` : ''}
          <button class="bm-demo" onclick="event.stopPropagation();openExDetail('${m.id}')"
                  title="How to do it — demo, form cues and video" aria-label="How to do this exercise">▶</button>
        </span>
      </div>`;
      }).join('');
    const now = drawn < 24; drawn += list.length; if (!now) _later[g.id] = rows;
    return `${sectionHead(`${g.label}`)}<div class="st-list"${now ? '' : ` data-later="${g.id}" style="min-height:${list.length * (innerWidth <= 768 ? 88 : 68)}px"`}>${now ? rows() : ''}</div>`;
  }).join('');
  if (Object.keys(_later).length) setTimeout(watchLater, 0);

  const cover = coverFor(station);
  const hero = cover ? `
<div class="st-hero">
  ${photoLayer(cover, `${station.label} station`)}
  <div class="st-hero-text">
    <h1 class="st-hero-title">${station.label}</h1>
    <p class="st-hero-sub">${station.blurb}</p>
    <span class="st-hero-stats"><b>${movs.length}</b> move${movs.length === 1 ? '' : 's'}
      · <b>${groups.length}</b>/${MUSCLE_GROUPS.length} muscle groups</span>
  </div>
</div>` : pageHeader(station.label, { sub: station.blurb });

  return `
${hero}
<div class="st-bar">
  <button class="btn btn-ghost btn-sm" onclick="stationOpen(null)">← All stations</button>
  <button class="btn btn-fire btn-sm" onclick="stationStart('${station.id}')">⚡ Train this station</button>
</div>
<div class="st-chips">${chips}</div>
${movs.length ? sections : emptyState('🔧', 'No movements found for this station.')}`;
}

export function renderStations() {
  const station = _tool ? stations().find((s) => s.id === _tool) : null;
  return station ? detailHTML(station) : pickerHTML();
}

let _later = {}, _eye = null;
function watchLater() {
  _eye?.disconnect();
  _eye = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return; _eye.unobserve(e.target);
    const f = _later[e.target.dataset.later]; if (!f) return;
    e.target.innerHTML = f(); e.target.style.minHeight = ''; delete e.target.dataset.later;
  }), { rootMargin: '900px 0px' });
  document.querySelectorAll('#page-stations [data-later]').forEach((x) => _eye.observe(x));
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
  if (id) _y = window.scrollY;
  _tool = id || null;
  _muscle = 'all';
  if (id) cue('select');
  rerender(true); window.syncLayers?.();
  if (!id) window.scrollTo(0, _y);          // the list where it was left
};
window.stationInside = () => !!_tool;

window.stationMuscle = (m) => { _muscle = m; cue('select'); rerender(); };

// Build a balanced session from this station alone: the best movement per
// muscle group, then compounds first across the whole session.
//
// Taking groups in a fixed order and stopping at six filled the slots with
// whatever each group offered in turn, so a cable session opened with Standing
// Hip Adduction and a Pull-Through while the lat pulldown and chest press
// never made the cut. Choosing the candidates first and ranking them globally
// puts the real work at the front.
const GROUP_ORDER = ['quads', 'back', 'chest', 'hamstrings', 'shoulders', 'glutes',
                     'biceps', 'triceps', 'core', 'calves', 'traps', 'forearms'];

window.stationStart = (id) => {
  const station = stations().find((s) => s.id === id);
  if (!station) return;

  const candidates = GROUP_ORDER.map((gid) => {
    const best = station.movements
      .filter((m) => m.groups?.[0] === gid)
      .sort((a, b) => stapleRank(a, gid) - stapleRank(b, gid)
                   || (a.type === 'compound' ? 0 : 1) - (b.type === 'compound' ? 0 : 1))[0];
    return best ? { ex: best, gi: GROUP_ORDER.indexOf(gid) } : null;
  }).filter(Boolean);

  const picked = candidates
    .sort((a, b) => (a.ex.type === 'compound' ? 0 : 1) - (b.ex.type === 'compound' ? 0 : 1) || a.gi - b.gi)
    .slice(0, 6)
    .map((c) => c.ex);

  // One movement per muscle group is the right shape for a station that spans
  // the body, but a specialised one covers a single group — a preacher bench
  // is nine ways to curl — and was handing back a one-exercise "session".
  // Top up from what is left so a narrow station still gives you something to
  // work through; a station that genuinely only has one movement stays at one.
  if (picked.length < 4) {
    const have = new Set(picked.map((m) => m.id));
    const rest = station.movements
      .filter((m) => !have.has(m.id))
      .sort((a, b) => stapleRank(a, a.groups?.[0]) - stapleRank(b, b.groups?.[0])
                   || (a.type === 'compound' ? 0 : 1) - (b.type === 'compound' ? 0 : 1)
                   || (a.name || '').localeCompare(b.name || ''));
    while (picked.length < 4 && rest.length) picked.push(rest.shift());
  }

  if (!picked.length) { toast('No movements available for this station.'); return; }
  window.startActiveWorkout(
    `station-${id}`,
    `${station.label}`,
    picked.map((m) => ({ id: m.id, name: m.name, sets: 3, reps: '8–10', muscle: m.muscle })),
    'strength',
  );
};
