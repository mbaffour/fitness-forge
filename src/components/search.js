// ═══════════════════════════════════════════
//   FITNESS FORGE — Find anything
//   One search over all of it: pages, settings, things to do, exercises, plans,
//   equipment, past workouts, foods, what a word means. Opened from the menu,
//   Settings, or / and Ctrl K. Nothing typed is kept or sent anywhere.
//   A new page or setting gets a line in PLACES, with the words people use for it.
// ═══════════════════════════════════════════

import { wasAt, nowAt } from '../engine/zones.js';
import { state, everySession } from '../store.js';
import { EXERCISES } from '../data/exercises.js';
import { PROGRAMS } from '../data/programs.js';
import { CHALLENGES, FEATS, TOTALS, ownFeats } from '../data/challenges.js';
import { COACH_GOALS } from '../data/coach-goals.js';
import { ROUTINES } from '../engine/stretch.js';
import { QUICK } from '../engine/arcade.js';
import { findExercises, rankEntries, askWords } from '../engine/find.js';
import { findWorkouts } from '../engine/lifts.js';
import { sheet, icon } from './ui.js';
import { WORDS } from './words.js';
import { CATALOG } from './stations.js';
import { attr, exFacts } from './session-view.js';
import { exThumbHTML } from './modal.js';

const nav = (id) => window.navigate(id), sett = (row, open = null) => () => { nav('settings'); if (open) open(); else setTimeout(() => { const el = [...document.querySelectorAll('#page-settings .switch, #page-settings [role="group"], #page-settings [data-row]')].find((x) => x.dataset.row === row || x.getAttribute('aria-label') === row); el?.scrollIntoView({ block: 'center' }); (el?.matches('button') ? el : el?.querySelector('button'))?.focus({ preventScroll: true }); }, 60); };
const at = (page, id) => () => { nav(page); setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 80); };
const set = (id) => sett(id, () => window.setOpen(id)), w = (name) => () => window[name]();

// [name, what it is, the words people use for it, what it does, icon]
const PLACES = [
  // ── Pages ──
  ['Today', 'Your workout for the day', 'home dashboard start', () => nav('dashboard'), 'house', 'dashboard'],
  ['Train', 'Every way to train', 'overview workouts', () => nav('train'), 'dumbbell', 'train'],
  ['Workout', 'This week’s workouts, phase and week', 'plan program session', () => nav('workout'), 'dumbbell', 'workout'],
  ['Body map', 'Pick muscles, see how recovered they are', 'recovery fresh sore muscle freestyle legs chest back arms shoulders glutes abs core', () => nav('bodymap'), 'target', 'bodymap'],
  ['Full body', 'Sessions A, B and C in turn', 'overload equipment', () => nav('overload'), 'dumbbell', 'overload'],
  ['Walking with a weighted pack', 'How heavy, how far, how often', 'ruck rucking ruck march weighted vest backpack rucksack load carry loaded walk', () => window.ruckOpen(), 'backpack'],
  ['Activity Tracker', 'Run, walk, hike or ride, with GPS or a treadmill', 'running jog cycling bike wheelchair push wheeling hand cycle indoor spinning trainer gps map track laps chase intervals pace', () => nav('run'), 'person-running', 'run'],
  ['HIIT', 'Short, hard intervals', 'cardio burpees interval circuit', () => nav('hiit'), 'flame', 'hiit'],
  ['Calisthenics', 'Training with your own weight', 'bodyweight no equipment skills', () => nav('calisthenics'), 'person-arms-spread', 'calisthenics'],
  ['Stations', 'What a free piece of equipment can do', 'machines equipment gym taken busy', () => nav('stations'), 'wrench', 'stations'],
  ['Stretch', 'Routines that run by themselves', 'mobility flexibility yoga cool down warm up', () => nav('stretch'), 'person-arms-spread', 'stretch'],
  ['Games', 'Cards, dice, bingo, a long walk', 'fun play deck sealed quick', () => nav('games'), 'sparkles', 'games'],
  ['Schedule', 'This week and next', 'calendar days week plan', () => nav('schedule'), 'calendar', 'schedule'],
  ['Coach', 'Pick a muscle, a look or an ability', 'goal aesthetic plan trainer', () => nav('coach'), 'target', 'coach'],
  ['Programs', 'Finished plans to follow', 'plan routine', () => nav('programs'), 'map', 'programs'],
  ['Challenges', 'For right now, every day, or a whole month', '30 day daily fun dare feat total bored quick', () => nav('challenges'), 'trophy', 'challenges'],
  ['Make a workout for time', 'Rounds for time, as many as you can, or every minute', 'amrap emom metcon wod crossfit circuit own rounds clock functional conditioning', () => { window.challengeGo('now'); window.ownFeat(); }, 'timer'],
  ['My plans', 'Build your own week', 'custom routine create split builder', () => nav('myplans'), 'clipboard-list', 'myplans'],
  ['Project 500', 'A year towards the Army Fitness Test', 'aft army military', () => nav('project500'), 'medal', 'project500'],
  ['Library', 'Every exercise and how to do it', 'exercises form video demo', () => nav('library'), 'library', 'library'],
  ['Timer', 'Tabata, EMOM, AMRAP, stopwatch, countdown', 'interval clock rest', () => nav('timer'), 'timer', 'timer'],
  ['Log', 'A day on one page', 'diary overview', () => nav('log'), 'clipboard-list', 'log'],
  ['Past workouts', 'Every session, to edit or repeat', 'history log sessions', () => nav('history'), 'clipboard-list', 'history'],
  ['Activities', 'Runs, rides, sports and their maps', 'past cardio history heatmap routes', () => nav('past'), 'map-pin', 'past'],
  ['Foods with a lot of protein', 'For everyone, vegetarian or vegan', 'high protein sources vegan vegetarian plant based diet what to eat tofu tempeh lentils meatless', w('foodRich'), 'salad'],
  ['Hand you hold it in', 'Buttons under your left or right thumb', 'left handed left-handed lefty right hand one handed thumb reach mirror switch sides buttons', () => (nav('settings'), setTimeout(() => document.querySelector('#page-settings [aria-label="Hand you hold it in"] button')?.focus(), 60)), 'handshake'],
  ['Your own food goal', 'Calories and macros you were given', 'set calories macros target protein goal dietitian nutritionist custom kcal limit own training day rest day carb cycling', () => window.ownGoalOpen(), 'target'],
  ['How much water a day', 'Your goal in glasses', 'water goal hydration glasses liters ounces drink target', () => window.waterGoalOpen(), 'droplet'],
  ['Cook something', 'A recipe: what goes in, and your portion', 'recipe recipes cooking cooked homemade home made batch meal prep family pot portion portions servings serving stew soup', () => window.recipeNew(), 'salad'],
  ['Nutrition', 'Food, calories and protein', 'eat meals macros diet water', () => nav('nutrition'), 'salad', 'nutrition'],
  ['Body & Metrics', 'Weight, measurements and anything you follow', 'waist body fat scale resting heart rate steps', () => nav('body'), 'scale', 'body'],
  ['Sleep', 'Nights and naps', 'bed rest hours', () => nav('sleep'), 'moon', 'sleep'],
  ['Fasting', '16:8, 5:2 and others', 'intermittent fast window', () => nav('fasting'), 'timer', 'fasting'],
  ['Progress', 'Is it working?', 'results gains lifts stuck plateau', () => nav('progress'), 'trending-up', 'progress'],
  ['Analytics', 'Charts of your training', 'graphs stats statistics volume radar', () => nav('analytics'), 'chart-column', 'analytics'],
  ['In review', 'A month or a year', 'recap summary wrapped', () => nav('review'), 'calendar', 'review'],
  ['Fun numbers', 'How many push-ups and squats, and how high', 'fun metrics count total pushups squats reps lifetime stats eiffel tower', () => nav('fun'), 'mountain-snow', 'fun'],
  ['Your year', 'Told one thing at a time', 'wrapped recap story best of the year new year', () => { const d = new Date(nowAt()), y = d.getFullYear() - (d.getMonth() ? 0 : 1); window.reviewOpen(String(y)); }, 'calendar'],
  ['Share', 'Pictures of what you did', 'photo instagram story post sticker', () => nav('share'), 'image', 'share'],
  ['Rank & Awards', 'Level, streaks and medals', 'badges xp achievements titles points', () => nav('achievements'), 'medal', 'achievements'],
  ['Settings', 'Everything you can change', 'options preferences profile', () => nav('settings'), 'settings', 'settings'],
  // ── Things to do ──
  ['Log food', '', 'eat meal calories add', w('foodOpen'), 'salad'],
  ['Log your weight', '', 'weigh in scale kg lbs add bodyweight', w('addWeight'), 'scale'],
  ['Log sleep', '', 'night bed add', w('sleepEdit'), 'moon'],
  ['Log a glass of water', '', 'drink hydration add', w('addWater'), 'droplet'],
  ['Fasting from dawn to sunset', 'For Ramadan, or any other days', 'ramadan ramazan sehri suhur suhoor iftar roza sawm muslim eid religious fast sunrise', w('dawnOpen'), 'timer'],
  ['Log a fast you did', '', 'fasting past', () => window.fastPast(), 'timer'],
  ['Log an activity', 'A match, a swim, a run you have done', 'sport soccer football tennis basketball climbing bouldering pilates volleyball badminton golf skiing skating martial arts karate judo class cardio add yoga dance swimming pool lengths laps rowing rower erg split', w('logActivity'), 'activity'],
  ['Log a workout you already did', '', 'past earlier yesterday forgot add', w('pastWorkout'), 'clipboard-list'],
  ['Start a run, walk or ride', '', 'go record track', () => window.rtOpen(true), 'person-running'],
  ['Pregnant, or a new baby', 'Workouts that suit you now', 'pregnancy expecting postpartum postnatal birth caesarean c-section breastfeeding mum mom midwife pelvic floor', w('babyOpen'), 'bandage'],
  ['One arm or leg out of action', 'Workouts around a cast, a sling or an operation', 'broken arm leg wrist fracture surgery crutches injured immobilised', w('hurtOpen'), 'bandage'],
  ['Habits', 'Things to tick off each day', 'habit tracker daily checklist creatine vitamins supplements routine tick', w('habitsGo'), 'list-checks'],
  ['Period', 'When it starts and ends, beside your training', 'menstrual cycle menstruation tracker pms cramps ovulation hormones missed late', w('cycleOpen'), 'calendar'],
  ['Heart rate', 'What easy and hard come to for you', 'zones zone 2 bpm pulse max maximum beta blocker cardio target heartbeat', w('heartOpen'), 'heart'],
  ['Health conditions', 'High blood pressure, diabetes, asthma, osteoporosis or weight loss medicine', 'ozempic wegovy mounjaro zepbound semaglutide tirzepatide glp-1 glp1 injection jab slimming hypertension bp insulin type 1 type 2 blood sugar glucose hypo inhaler wheeze brittle weak bones osteopenia illness medical heart disease doctor', w('healthOpen'), 'heart-pulse'],
  ['Training sitting down', 'A plan for a wheelchair or a chair', 'seated disabled disability paraplegic spinal cord injury amputee chair workout cannot stand', w('seatedOpen'), 'sliders-horizontal'],
  ['Something hurts', 'Work around a sore place', 'pain injury knee shoulder back wrist elbow hip ankle neck injured ache', w('hurtOpen'), 'bandage'],
  ['Time away', 'A holiday, a trip, being ill', 'vacation travel sick hotel pause break off', w('offOpen'), 'luggage'],
  ['Meet day', 'Three tries at squat, bench press and deadlift', 'powerlifting competition opener attempt attempts total', () => window.meetOpen(), 'trophy'],
  ['What could I lift?', 'Your max, and weights for other reps', 'one rep max 1rm orm calculator percent percentage estimate how much can i', () => window.maxOpen(), 'chart-column'],
  ['No weights plan', 'For weeks of sport, classes or runs', 'turn off workouts plan hide only sport i do not lift stop plan', w('daysSheet'), 'calendar'],
  ['Your day begins', 'Until then it still counts for the day before', 'night shift nights late midnight past after day start starts begin reset rollover new day shift worker nurse', set('day'), 'moon'],
  ['Time for a workout', 'How long your workouts may take', 'short shorter quick 30 minutes 45 hour busy length duration too long', set('time'), 'timer'],
  ['Training days', 'Which days you train', 'change days week schedule frequency', w('daysSheet'), 'calendar'],
  ['Your equipment', 'What you train with', 'kit gym home dumbbells barbell', w('equipEdit'), 'dumbbell'],
  ['The bands you have', '', 'resistance band colour color strength light heavy own', () => window.bandsOpen(), 'dumbbell'],
  ['The dumbbells you have', '', 'weights sizes own adjustable', () => window.weightsOpen('dumbbells'), 'dumbbell'],
  ['The plates you have', '', 'weights own barbell', w('platesOpen'), 'disc'],
  ['Add to calendar', 'Your workouts, with reminders', 'ics google apple reminder notify', w('calOpen'), 'calendar'],
  ['Print your plan', 'A PDF with room to write down your sets', 'paper pdf printer print out sheet log book workout card', w('paperOpen'), 'clipboard-list'],
  ['Shoes and bikes', 'And the distance on them', 'gear mileage trainers', () => { nav('past'); window.gearOpen(); }, 'footprints'],
  ['Progress photos', 'Kept on this device only', 'before after picture body', at('body', 'ph-card'), 'camera'],
  ['Saved workouts', '', 'templates routines', at('train', 'saved-workouts'), 'save'],
  ['People you train', 'Their plans, and what they send back', 'client clients trainer coach athlete personal training students', () => { nav('myplans'); setTimeout(() => { const el = document.getElementById('people'); if (el) el.scrollIntoView({ block: 'start' }); else window.personNew(); }, 60); }, 'clipboard-list'],
  ['Paste a workout', 'A link, or text from anywhere', 'import coach message share receive', () => { nav('myplans'); window.linkPaste(); }, 'link'],
  // ── Settings ──
  ['About you', 'Name, age, height, weight', 'profile sex birthday calories bmr', set('about'), 'settings'],
  ['Goal weight', 'What you want to weigh, more or less', 'gain weight bulk bulking skinny lose weight target', () => { nav('body'); setTimeout(() => window.weightGoal(), 80); }, 'target'],
  ['Goals', 'What you train for', 'muscle fat loss strength lose bulk cut', set('goals'), 'target'],
  ['Start a new plan', '', 'again restart quiz reset program', set('plan'), 'refresh-cw'],
  ['Rest between sets', '', 'timer seconds minutes how long between sets', set('rest'), 'timer'],
  ['Suggested weights', 'How your weights go up', 'progression overload linear greyskull', set('scheme'), 'trending-up'],
  ['Exercise choices', 'More, less, never', 'hate ban exclude avoid favourite favorite', set('picks'), 'sliders-horizontal'],
  ['Warm-up sets', '', 'warmup on off', sett('Warm-up sets'), 'flame'],
  ['Check-ins change my sets', '', 'feedback on off', sett('Check-ins change my sets'), 'sliders-horizontal'],
  ['Sound and alarms', 'Volume, voice, vibration, flash', 'mute silent haptics loud beep noise deaf hard of hearing hearing loss captions subtitles visual alerts see signals', set('sound'), 'bell'],
  ['Theme', 'Colours, light and dark', 'dark mode light color appearance look background', set('theme'), 'image'],
  ['Text, contrast and colors', 'Bigger letters, stronger lines', 'color blind colorblind colour blindness deuteranopia red green font size large small accessibility read zoom', set('text'), 'sliders-horizontal'],
  ['Pounds or kilos', 'The unit for weights', 'lbs kg units metric imperial', sett('Weight'), 'scale'],
  ['Miles or kilometres', 'The unit for distance', 'km kilometers units metric imperial', sett('Distance'), 'ruler'],
  ['Weekly goal', 'Days that keep your streak', 'target streak', set('week'), 'target'],
  ['Rank and awards on or off', '', 'gamification hide levels xp disable', sett('Rank and awards'), 'medal'],
  ['Save demos ahead', '', 'offline download data videos', sett('Save demos ahead'), 'download'],
  ['Put it on your home screen', '', 'install app icon', set('install'), 'smartphone'],
  ['What the words mean', '', 'glossary help terms dictionary', () => window.wordOpen(), 'book-open'],
  ['Back up', 'A file with everything in it', 'backup save copy icloud data', () => window.exportData(), 'save'],
  ['Restore a backup', '', 'recover lost load file', w('openRestore'), 'refresh-cw'],
  ['Move to a new phone', '', 'transfer switch device sync', w('newPhone'), 'smartphone'],
  ['Import from other apps', 'Strong, Hevy, Strava, Apple Health…', 'fitbod fitnotes garmin coros wahoo suunto polar watch fit gpx tcx csv sync connect google', w('openImportDialog'), 'download'],
  ['Export', 'Spreadsheets, or text for a coach', 'csv excel download data', set('export'), 'upload'],
  ['Delete everything', '', 'reset erase clear account remove', w('resetAsk'), 'trash'],
];
/** The pages it knows, for the check that none is missing. */
export const PAGES_HERE = PLACES.map((p) => p[5]).filter(Boolean);

let _fixed = null;
const e = (kind, title, sub, alias, go, ic) => ({ kind, title, sub, alias, go, ic });
const fixed = () => (_fixed ||= [
  ...PLACES.map(([t, s, a, go, ic]) => e('go', t, s, a, go, ic)),
  ...COACH_GOALS.map((g) => e('plan', g.name, `Coach · ${g.line}`, `coach goal ${g.id}${g.id === 'runhalf' ? ' 21k 13.1 race day training' : g.id === 'run10k' ? ' race day training' : ''}`, () => window.coachPick(g.id), 'target')),
  ...PROGRAMS.map((p) => e('plan', p.name, `Program · ${p.weeks} weeks`, `program ${p.cat} ${p.goal || ''}`, () => { nav('programs'); window.programOpen(p.id); }, 'map')),
  ...FEATS.map((f) => e('plan', f.name, 'Challenge for right now', `challenge feat dare quick ${[f.id1, ...(f.moves || []).map(([id]) => id)].map((id) => EXERCISES[id]?.name || '').join(' ')}`, () => { window.challengeGo('now'); window.featOpen(f.id); }, 'trophy')),
  ...TOTALS.map((t) => e('plan', t.name, `Challenge · ${t.days} days`, `challenge total month ${t.unit}`, () => { window.challengeGo('totals'); window.totalOpen(t.id); }, 'trophy')),
  ...CHALLENGES.map((c) => e('plan', c.name, `Challenge · ${c.days} days`, `challenge ${EXERCISES[c.exId]?.name || ''}`, () => { window.challengeGo(); window.challengeOpen(c.id); }, 'trophy')),
  ...ROUTINES.map((r) => e('plan', r.name, `Stretch · ${r.note}`, 'stretch routine mobility', () => { nav('stretch'); window.stretchOpen(r.id); }, 'person-arms-spread')),
  ...CATALOG.map((s) => e('kit', s.label, 'What it can do', `station equipment ${s.blurb}`, () => window.stationGo(s.id), 'wrench')),
  ...Object.entries(QUICK).map(([k, g]) => e('kit', g.name, `Quick game · ${g.say}`, `game play ${g.also || ''}`, () => window.arcOpen(k), 'sparkles')),
  ...['Tabata', 'EMOM', 'AMRAP', 'Intervals', 'Stopwatch', 'Countdown'].map((t) => e('go', t, 'Timer', 'timer clock', () => { nav('timer'); window.itMode(t.toLowerCase()); }, 'timer')),
  ...Object.entries(WORDS).map(([k, [t, say]]) => e('word', t, say, `mean what is ${k}`, () => window.wordOpen(k), 'book-open')),
]);
const mine = () => [...ownFeats().filter((f) => !f.gone).map((f) => e('plan', f.name, 'Your own, against the clock', 'my challenge for time amrap emom rounds', () => { window.challengeGo('now'); window.featOpen(f.id); }, 'timer')), ...(state.myPlans || []).map((p) => e('plan', p.name, 'Your plan', 'my plan own', () => { nav('myplans'); window.planEdit(p.id); }, 'clipboard-list')), ...(state.savedWorkouts || []).map((s) => e('plan', s.name, 'Saved workout', 'saved workout', at('train', 'saved-workouts'), 'save'))];

const TITLE = { go: 'In the app', ex: 'Exercises', plan: 'Plans', kit: 'Equipment and games', past: 'Your workouts', word: 'What it means', food: 'Food' };
const day = (d) => { const x = wasAt(d); return Number.isFinite(x.getTime()) ? x.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : ''; };
/** All that is fixed, for the check that each opens something. */
export const EVERY = () => fixed();
let R = [], _q = '', _t = null;
/** → [{ kind, best, rows }], the likeliest group first. */
function find(q) {
  const words = askWords(q), said = words.join(' '); if (!said) return [];
  const got = rankEntries([...fixed(), ...mine()], words), by = new Map();
  // A plan comes after the thing itself; a place is likelier than a mention elsewhere.
  for (const r of got.rows) { r.at += r.kind === 'plan' ? 0.6 : r.kind === 'go' && r.at >= 3 ? -1.2 : 0; if (!by.has(r.kind)) by.set(r.kind, []); by.get(r.kind).push(r); }
  const x = findExercises({ q: said }), ids = [...x.here, ...x.away], sure = !x.guess && !x.fixed;
  if (ids.length && (sure || !got.sure)) {
    const name = (id) => EXERCISES[id].name.toLowerCase(), top = name(ids[0]);
    by.set('ex', [...ids.slice(0, 5).map((id, k) => ({ kind: 'ex', id, title: EXERCISES[id].name, sub: exFacts(id), at: k ? 9 : !sure ? 5 : !words.every((v) => top.includes(v)) ? 3.5 : !/_/.test(id.slice(0, 5)) || EXERCISES[id].curated || top.startsWith(said) ? 0.5 : 1.9, go: () => window.openExDetail(id) })),
      ...(ids.length > 5 ? [{ more: true, title: `All ${ids.length} in the Library`, at: 9, go: () => { nav('library'); window.libClear(); window.libFind(said); const i = document.querySelector('#page-library .lib-search'); if (i) i.value = said; } }] : [])]);
  }
  if (said.length > 1 && (state.workoutLog || []).length) {
    const ok = sure ? new Set(ids.slice(0, 60)) : new Set(), l = findWorkouts(state.workoutLog, everySession(), said, () => ok);
    if (l.length) by.set('past', [...l.slice(0, 3).map((r) => ({ title: attr(r.l.label || 'Workout'), sub: `${day(r.l.date)}${r.hit ? ` · ${EXERCISES[r.hit]?.name || ''}` : ''}`, at: 4, ic: 'clipboard-list', go: () => window.workoutOpen(Date.parse(r.l.date)) })), ...(l.length > 3 ? [{ more: true, title: `All ${l.length} workouts`, at: 9, go: () => window.histShow(said) }] : [])]);
  }
  if (said.length > 2) by.set('food', [{ title: `Look up “${attr(q.trim())}” as a food`, sub: '', at: 7, ic: 'salad', go: () => { window.foodOpen(); const i = document.getElementById('fd-q'); if (i) i.value = q.trim(); window.foodFind(q.trim()); } }]);
  return [...by].map(([kind, rows]) => ({ kind, best: Math.min(...rows.map((r) => r.at)), rows: kind === 'ex' || kind === 'past' ? rows : rows.slice(0, kind === 'go' ? 5 : 4) })).sort((a, b) => a.best - b.best);
}
const rowHTML = (r) => { R.push(r); const i = R.length - 1; return r.more ? `<button class="sec-link se-more" onclick="searchGo(${i})">${r.title}</button>` : `<button class="se-row" onclick="searchGo(${i})">${r.kind === 'ex' ? exThumbHTML({ id: r.id, ...EXERCISES[r.id] }) : `<i class="se-ic">${icon(r.ic)}</i>`}<span><b>${attr(r.title)}</b>${r.sub ? `<small>${attr(r.sub)}</small>` : ''}</span></button>`; };
// What people look for and do not find by themselves.
const FIRST = ['Something hurts', 'Time away', 'Training days', 'Import from other apps', 'Move to a new phone', 'Text, contrast and colors', 'Theme'];
function listHTML() {
  R = [];
  if (!askWords(_q).length) return `<h3>Often looked for</h3>${FIRST.map((t) => rowHTML(fixed().find((x) => x.title === t))).join('')}`;
  const g = find(_q), n = g.reduce((a, x) => a + x.rows.filter((r) => !r.more).length, 0), none = !g.some((x) => x.kind !== 'food');
  return `<p class="sr-only" role="status">${n} found</p>${none ? `<p class="se-none">Nothing in the app for “${attr(_q.trim())}”. Try one word, like <b>rest</b>, <b>squat</b> or <b>backup</b>.</p>` : ''}${g.map((x) => `<h3>${TITLE[x.kind]}</h3>${x.rows.map(rowHTML).join('')}`).join('')}`;
}
const draw = () => { const el = document.getElementById('se-list'); if (el) { el.innerHTML = listHTML(); el.closest('.modal-body').scrollTop = 0; } };
window.searchOpen = (q = '') => {
  window.closeSidebar?.(); _q = String(q).slice(0, 80);
  const el = sheet({ id: 'search', title: 'Search', width: 560, onClose: () => { clearTimeout(_t); R = []; }, body: `<input type="search" class="lib-search" id="se-q" placeholder="An exercise, a setting, a page, a workout" aria-label="Search the app" value="${attr(_q)}" maxlength="80" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"><div id="se-list"></div>` });
  draw(); const i = el.querySelector('#se-q'); i.focus({ preventScroll: true });
  i.addEventListener('input', () => { _q = i.value; clearTimeout(_t); _t = setTimeout(draw, 90); });
  el.addEventListener('keydown', (ev) => {
    const rows = [...el.querySelectorAll('.se-row, .se-more')], k = rows.indexOf(document.activeElement);
    if (ev.key === 'Enter' && ev.target === i) { ev.preventDefault(); clearTimeout(_t); draw(); if (askWords(_q).length) window.searchGo(0); }
    else if (ev.key === 'ArrowDown' && k < rows.length - 1) { ev.preventDefault(); rows[k + 1].focus(); }
    else if (ev.key === 'ArrowUp' && k >= 0) { ev.preventDefault(); (rows[k - 1] || i).focus(); }
  });
};
window.searchGo = (i) => { const r = R[i]; if (!r) return; window.closeSheet('search'); r.go(); };
document.addEventListener('keydown', (ev) => {
  const slash = ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey, k = (ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === 'k';
  if (!slash && !k || ev.defaultPrevented || !document.getElementById('sidebar') || ev.target.closest?.('input, textarea, select, [contenteditable]')) return;
  if (document.body.classList.contains('session-active') || document.querySelector('.modal-overlay:not(.is-leaving), #hiit-on, #stretch-on, #run-on, #play-on, #feat-on, #arc-on, .gm-lu:not(.is-shut), .session-summary-toast')) return;
  ev.preventDefault(); window.searchOpen();
});
