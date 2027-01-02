// ═══════════════════════════════════════════
//   FITNESS FORGE — Settings
//   One page of short rows, each with what it is
//   set to, opening its own sheet. A switch or a
//   choice of two is changed where it stands.
// ═══════════════════════════════════════════

import { wasAt } from '../engine/zones.js';
import { gymName } from './equipment.js';
import { state, everySession, save, updateProfile, formatWeight, toDisplayWeight, toStoredWeight, weightUnitLabel, displayName, localDateStr, setGoals, setExPref, cleanText, ownRest, toDisplayDist, distUnitLabel, swimUnit, dayBegins, setDayBegins } from '../store.js';
import { deliver, saveCSV } from './photo-share.js';
import { weeklyGoal } from '../engine/gamify.js';
import { cleanMinutes } from '../engine/session-fit.js';
import { buildPhaseWorkouts, buildTargets, goalNotes, fewReps } from '../engine/generator.js';
import { TIME_OPTIONS } from '../data/options.js';
import { bandSay, GOAL_OPTIONS, LEVEL_OPTIONS, EXERCISES, goalsOf, goalNames, exerciseAvailable, toItemSet } from '../data/exercises.js';
import { amountText } from '../engine/foods.js';
import { calcBMR, calcTDEE, calcMacros, ACTIVITY_MULTIPLIERS } from '../engine/bmr.js';
import { setsText, helpSay } from './session-view.js';
import { hurtWords } from './hurts.js';
import { babyWords } from './baby.js';
import { heartWords } from './heart.js';
import { healthWords } from './health.js';
import { cycleWords } from './cycle.js';
import { seatedWords } from './seated.js';
import { icon, pageHeader, toast, sheet, spanWord, clockWord } from './ui.js';
import { keepCardHTML } from './vault.js';
import { requestNotifyPermission, setting, ALARMS, canRingSilent, applyAudioSettings, ring, hush, cue, speak } from './feedback.js';

// [id, name, page, card, accent, second colour, third]. The colours repeat the
// ones in style.css, because a tile shows a theme that is not the one in use.
const THEMES = [
  ['With a scene', [
    ['sunset', 'Sunset', '#150e1e', '#21172d', '#ff8a5c', '#c79bff', '#ffcf6b'],
    ['neon', 'Night drive', '#0b0920', '#161333', '#ff5fb2', '#35dcff', '#ffd23f'],
    ['volt', 'Volt', '#080906', '#141611', '#d2ff2e', '#7cc7ff', '#ffb84d'],
    ['lagoon', 'Lagoon', '#061719', '#0d2427', '#ff8f73', '#46dbe6', '#ffd479'],
    ['pitch', 'Match day', '#08160d', '#102317', '#ffc83d', '#8fcbff', '#62dd7f'],
    ['arcade', 'Arcade', '#0a0d2b', '#141842', '#ffd60a', '#4cc9f0', '#7ae582'],
    ['sherbet', 'Sherbet', '#fff5f0', '#ffffff', '#cf1f63', '#1b6fae', '#0a7a53'],
    ['varsity', 'Varsity', '#f4eddd', '#fffaf0', '#bd2418', '#1f4e9c', '#895300'],
  ], true],
  ['Plain', [
    ['heat', 'Carbon', '#0b0b0d', '#17171a', '#ff6a1a', '#5fb0e8', '#36d17c'],
    ['forge', 'Machinist', '#0d0d0b', '#141412', '#ff6b1a', '#7ab3c8', '#ffb347'],
    ['instrument', 'Instrument', '#0c1116', '#0f151a', '#4fd0e0', '#ffb020', '#5be0a0'],
    ['steel', 'Steel', '#060c12', '#0d1820', '#36b4e4', '#40ffb8', '#60c8f4'],
    ['ambient', 'Ambient', '#07070f', '#0d0d1c', '#8b74ff', '#40d8f8', '#00e8cc'],
    ['ember', 'Ember', '#0e0808', '#181010', '#ff7828', '#ffd060', '#ffaa40'],
    ['day', 'Daylight', '#f5f0e8', '#ece7dc', '#b44107', '#346c89', '#007744'],
    ['vivid', 'Sport vivid', '#eeeeec', '#ffffff', '#c13c0b', '#2e69fa', '#0b8652'],
  ]],
];
const themeTile = ([id, name, bg, card, a, b, c], scene) => {
  const on = (state.settings?.theme || 'heat') === id;
  return `<button class="theme-swatch${on ? ' active' : ''}" onclick="setTheme('${id}')" aria-pressed="${on}">
    <span class="tw" style="background-color:${bg}${scene ? `;background-image:url(src/scenes/${id}.svg)` : ''}"><span class="tw-card" style="background:${card}"><i style="height:40%;background:${b}"></i><i style="height:62%;background:${c}"></i><i style="height:100%;background:${a}"></i><b style="background:${a}"></b></span></span>
    <span class="theme-name">${name}${on ? ' <em>✓</em>' : ''}</span></button>`;
};

const equipLabel = (v) => { const t = String(v || '').replace(/_/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : ''; };

// Every size in the app is in rem, so it all follows the root (main.js).
const TEXT_SIZES = [[100, 'Normal'], [112, 'Large'], [125, 'Larger'], [137, 'Largest'], [160, 'Huge']];
const textNow = () => state.settings?.textSize || (window.phoneText?.() ? 0 : 100);
const textHTML = () => `${choice([...(window.phoneText?.() ? [['0', 'As on this phone', 'Follows the text size in the phone’s own settings']] : []), ...TEXT_SIZES.map(([v, l]) => [String(v), `<b style="font-size:${v}%;font-weight:600">${l}</b>`])], String(textNow()), 'setText')}
  <div style="margin-top:14px">${flip('Stronger contrast', 'Brighter small text and lines around things', window.moreContrast(), `setContrast(${!window.moreContrast()})`)}${flip('Colors easier to tell apart', 'Blue in place of green, for anyone who mixes up red and green', state.settings.colors === 'apart', `setColors(${state.settings.colors !== 'apart'})`)}</div>`;
/** For someone who mixes up colors; also from the legend of the body map, where it is noticed. */
window.setColors = (on) => { const was = state.settings.colors, put = (v) => { if (v) state.settings.colors = v; else delete state.settings.colors; save(); window.applyText(); window.refreshCurrentPage?.(); }; put(on ? 'apart' : ''); cue('select'); const b = document.querySelector('#set-text .modal-body'); if (b) { b.innerHTML = textHTML(); b.querySelectorAll('.switch, [role="switch"]')[1]?.focus({ preventScroll: true }); } else toast('Blue is fresh now, orange is recovering', { action: { label: 'Undo', fn: () => put(was) } }); };
/** What is pressed over and over goes under the thumb of that hand (`.left` in style.css). */
window.setHand = (v) => { if (v === 'left') state.settings.hand = v; else delete state.settings.hand; save(); window.applyText(); cue('select'); again(); };
window.setContrast = (on) => { state.settings.contrast = !!on; save(); window.applyText(); cue('select'); const b = document.querySelector('#set-text .modal-body'); if (b) { b.innerHTML = textHTML(); b.querySelector('.switch, [role="switch"]')?.focus({ preventScroll: true }); } };
window.setText = (v) => { state.settings.textSize = TEXT_SIZES.some(([n]) => n === Number(v)) ? Number(v) : undefined; save(); window.applyText(); cue('select'); const b = document.querySelector('#set-text .modal-body'); if (b) { b.innerHTML = textHTML(); b.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }); } };

// ── THE PAGE ──
const row = (id, name, value = '', go = `setOpen('${id}')`, cls = '') => `<button class="set-go ${cls}" data-row="${id}" onclick="${go}"><span>${name}</span><em>${value}</em>${icon('chevron-right')}</button>`;
const flip = (name, note, on, go) => `<div class="snd-row"><div><div class="snd-name">${name}</div>${note ? `<div class="snd-note">${note}</div>` : ''}</div><button class="switch" role="switch" aria-checked="${on}" aria-label="${name}" onclick="${go}"><i></i></button></div>`;
const two = (name, opts, cur, fn) => `<div class="snd-row"><div class="snd-name">${name}</div><div class="snd-chips" role="group" aria-label="${name}">${opts.map(([v, l]) => `<button class="seg-btn${cur === v ? ' active' : ''}" aria-pressed="${cur === v}" onclick="${fn}('${v}')">${l}</button>`).join('')}</div></div>`;
const group = (title, inner) => `<section class="set-group"><h2>${title}</h2><div class="card">${inner}</div></section>`;
const REST = [[60, '1 min'], [90, '90 sec'], [120, '2 min'], [180, '3 min'], [300, '5 min']];
const SCHEMES = [['double', 'Reps, then weight', 'Add reps until the top of the range, then go up a step. Suits most people.'], ['linear', 'A step up each time', 'Weight goes up whenever every set was done. For newer lifters.'], ['greyskull', 'Greyskull', 'The last set is as many as you can; the weight follows from it.'], ['none', 'No suggestions', 'Shows what you did last time.']];
const themeName = () => THEMES.flatMap(([, l]) => l).find(([id]) => id === (state.settings?.theme || 'heat'))?.[1] || 'Carbon';
const about = (p) => [p?.weight ? formatWeight(p.weight) : '', p?.age || ''].filter(Boolean).join(', ') || 'Not filled in';
const installable = () => !window.isStandalone?.();
const restNow = () => { const r = ownRest(); if (!r) return 'As the plan says'; return REST.find(([v]) => v === r)?.[1] || spanWord(r / 60); };

export function renderSettings() {
  const p = state.profile, S = state.settings || {}, picks = Object.keys(state.exPrefs || {}).filter((id) => EXERCISES[id]).length;
  return `
${pageHeader('Settings')}
<button class="side-find set-find" onclick="searchOpen()">${icon('search')}<span>Search settings and everything else</span></button>
<div class="set-page">
${group('You', [
    row('about', p?.name ? displayName() : 'About you', about(p)),
    row('goals', 'Goals', p ? goalNames(p) : ''),
    row('days', 'Training days', state.when?.none ? 'No weights plan' : p?.daysPerWeek ? `${p.daysPerWeek} a week` : '', 'daysSheet()'),
    row('day', 'Your day begins', hourWord(dayBegins())),
    p ? row('time', 'Time for a workout', cleanMinutes(p.minutes) ? `${p.minutes} minutes` : 'As long as it takes') : '',
    row('kit', 'Equipment', gymName() || equipLabel(p?.equipment), 'equipEdit()'),
    row('plan', 'Start a new plan'),
  ].join(''))}
${group('Workouts', [
    row('rest', 'Rest between sets', restNow()),
    row('scheme', 'Suggested weights', (SCHEMES.find(([v]) => v === (S.progression || 'double')) || SCHEMES[0])[1]),
    row('hurts', 'Something hurts', hurtWords() || 'Nothing', 'hurtOpen()'),
    p?.sex === 'male' && !p.baby ? '' : row('baby', 'Pregnant, or a new baby', babyWords(), 'babyOpen()'),
    p?.sex === 'male' && !state.cycle ? '' : row('cycle', 'Period', cycleWords(), 'cycleOpen()'),
    row('health', 'Health conditions', healthWords(), 'healthOpen()'),
    row('heart', 'Heart rate', heartWords(), 'heartOpen()'),
    row('seated', 'Training sitting down', seatedWords(), 'seatedOpen()'),
    picks ? row('picks', 'Exercise choices', String(picks)) : '',
    flip('Warm-up sets', 'Lighter ones before the first heavy lift', S.autoWarmup !== false, `setAutoWarmup(${S.autoWarmup === false})`),
    flip('Check-ins change my sets', 'A set more or fewer, by how it was', S.autoSets !== false, `setAutoSets(${S.autoSets === false})`),
  ].join(''))}
${group('App', [
    row('sound', 'Sound and alarms', S.sound === false ? (setting('see') ? 'On the screen' : 'Off') : ALARMS[setting('alarm')]?.name || ''),
    row('theme', 'Theme', themeName()),
    row('text', 'Text, contrast and colors', (textNow() ? (TEXT_SIZES.find(([v]) => v === textNow()) || TEXT_SIZES[0])[1] : 'As on this phone')),
    two('Weight', [['lbs', 'lbs'], ['kg', 'kg']], S.weightUnit === 'kg' ? 'kg' : 'lbs', 'setWeightUnit'),
    two('Distance', [['miles', 'mi'], ['km', 'km']], S.distanceUnit === 'km' ? 'km' : 'miles', 'setDistanceUnit'),
    (state.activityLog || []).some((x) => x?.type === 'Swimming') || (state.cardioLog || []).some((x) => x?.type === 'swim') || S.swimUnit ? two('Swimming', [['yd', 'yd'], ['m', 'm']], swimUnit(), 'setSwimUnit') : '',
    two('Hand you hold it in', [['left', 'Left'], ['right', 'Right']], S.hand === 'left' ? 'left' : 'right', 'setHand'),
    row('words', 'What the words mean', '', 'wordOpen()'),
    row('week', 'Weekly goal', `${weeklyGoal()} day${weeklyGoal() === 1 ? '' : 's'}`),
    flip('Rank and awards', 'Levels, daily goals, medals and streak cards', S.gamify !== false, `setGamify(${S.gamify === false})`),
    flip('Save demos ahead', 'They play with no signal. A few MB', S.demos !== false, `setDemos(${S.demos === false})`),
    installable() ? row('install', 'Put it on your home screen') : '',
  ].join(''))}
<section class="set-group"><h2>Your data</h2>${keepCardHTML([
    row('import', 'Import from other apps', '', 'openImportDialog()'),
    row('export', 'Export'),
  ].join(''))}</section>
<button class="set-reset" onclick="resetAsk()">Delete everything</button>
</div>`;
}
// Values on the page behind follow what was changed in a sheet.
const again = () => { if (!document.getElementById('page-settings')?.classList.contains('active')) return; const at = document.activeElement?.getAttribute?.('aria-label'), page = document.getElementById('page-settings'), y = scrollY; page.innerHTML = renderSettings(); scrollTo(0, y); if (at) [...page.querySelectorAll('[aria-label]')].find((b) => b.getAttribute('aria-label') === at)?.focus({ preventScroll: true }); };
const open = (o) => sheet({ ...o, onClose: () => { o.onClose?.(); again(); setTimeout(() => document.querySelector(`#page-settings [data-row="${o.row}"]`)?.focus({ preventScroll: true }), 0); } });
const choice = (list, cur, fn) => `<div class="set-pick" role="radiogroup">${list.map(([v, l, note]) => `<button role="radio" aria-checked="${v === cur}" onclick="${fn}('${v}')"><span>${l}${note ? `<small>${note}</small>` : ''}</span>${v === cur ? '<b aria-hidden="true">✓</b>' : ''}</button>`).join('')}</div>`;

const SHEETS = {
  text: () => open({ row: 'text', id: 'set-text', title: 'Text, contrast and colors', body: textHTML() }),
  about: () => open({ row: 'about', id: 'set-about', title: 'About you', body: aboutHTML(), foot: '<button class="btn btn-fire btn-lg w100" onclick="saveBMR()">Save</button>' }),
  goals: () => state.profile && open({ row: 'goals', id: 'set-goals', title: 'Goals', body: `<p class="dim fs14" style="margin-bottom:14px">Pick as many as you like.</p>${_goalsHTML(state.profile)}` }),
  time: () => open({ row: 'time', id: 'set-time', title: 'Time for a workout', body: `<p class="dim fs14" style="margin-bottom:8px">The workouts the app writes for you are made to fit, over the whole week. Programs, goals of the coach and plans you built keep their own length.</p>${choice(TIME_OPTIONS.map((o) => [String(o.id), o.label, o.desc]), String(cleanMinutes(state.profile?.minutes) || 'any'), 'planTime')}` }),
  day: () => open({ row: 'day', id: 'set-day', title: 'Your day begins', body: `<p class="dim fs14" style="margin-bottom:8px">For nights, late shifts, or a snack past midnight. Until this hour, what you log still counts for the day before.</p>${choice([['0', 'Midnight'], ...[3, 4, 5, 6, 8, 10, 12].map((h) => [String(h), hourWord(h), { 3: 'Up late now and then', 5: 'Home late', 10: 'Nights, asleep in the morning', 12: 'Nights, asleep until the afternoon' }[h]])], String(dayBegins()), 'setDayStart')}<p class="dim fs13" style="margin-top:12px">From today on. Earlier days stay as they are, and so do the times you see.</p>` }),
  plan: () => open({ row: 'plan', id: 'set-plan', title: 'Start a new plan', body: `<p class="dim fs14" style="margin-bottom:8px">It takes the place of the plan on Today. Your history stays.</p>${[['coach', 'Let the coach build one', 'For a muscle, a look or an ability'], ['onboard', 'Answer the questions again', 'Goals, days and equipment, from the start'], ['programs', 'Pick a program', 'Written plans with an end'], ['builder', 'Set it up by hand', 'Choose the split yourself']].map(([go, l, n]) => `<button class="set-go is-two" onclick="closeSheet('set-plan');navigate('${go}')"><span>${l}<small>${n}</small></span>${icon('chevron-right')}</button>`).join('')}` }),
  rest: () => open({ row: 'rest', id: 'set-rest', title: 'Rest between sets', body: `<p class="dim fs14" style="margin-bottom:8px">Starts by itself after each set. An exercise can have its own, from its ⋯ menu.</p>${choice([['0', 'As the plan says', 'Longer after heavy lifts, shorter after small ones. 90 seconds where a plan does not say.'], ...REST.map(([v, l]) => [String(v), `Always ${l}`]), ...(ownRest() && !REST.some(([v]) => v === ownRest()) ? [[String(ownRest()), `Always ${restNow()}`]] : [])], String(ownRest()), 'saveRestSetting')}<p class="dim fs13" style="margin-top:12px">A program from Programs, or one you built, keeps the rest it was made with.</p>` }),
  scheme: () => open({ row: 'scheme', id: 'set-scheme', title: 'Suggested weights', body: choice(SCHEMES, state.settings?.progression || 'double', 'setProgression') }),
  week: () => open({ row: 'week', id: 'set-week', title: 'Weekly goal', body: `<p class="dim fs14" style="margin-bottom:8px">Training days a week that keep your weekly streak going.</p>${choice([1, 2, 3, 4, 5, 6, 7].map((n) => [String(n), `${n} day${n > 1 ? 's' : ''}`]), String(weeklyGoal()), 'setWeekGoal')}` }),
  picks: () => open({ row: 'picks', id: 'set-picks', title: 'Exercise choices', body: _choicesCardHTML() }),
  sound: () => open({ row: 'sound', id: 'set-sound', title: 'Sound and alarms', width: 520, body: _soundCardHTML(), onClose: hush }),
  theme: () => open({ row: 'theme', id: 'set-theme', title: 'Theme', width: 640, body: themesHTML() }),
  install: () => open({ row: 'install', id: 'set-install', title: 'Put it on your home screen', body: `<p>${window.canInstallApp?.() ? 'It opens full screen and works with no connection.' : window.isIOS?.() ? 'In Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>. It opens full screen and works with no connection.' : 'In your browser’s menu, choose <b>Install app</b> or <b>Add to Home Screen</b>. It opens full screen and works with no connection.'}</p>${window.isIOS?.() && state.workoutLog?.length ? '<p class="dim fs14" style="margin-top:12px">On an iPhone it starts empty there. Back up here first, then restore the file in it.</p>' : ''}`, foot: window.canInstallApp?.() ? '<button class="btn btn-fire btn-lg w100" onclick="closeSheet(\'set-install\');installApp()">Install</button>' : '' }),
  export: () => open({ row: 'export', id: 'set-export', title: 'Export', body: `
    <h3 class="set-h">As text, to paste to a coach or an assistant</h3><div class="snd-chips">${[4, 8, 12].map((n) => `<button class="seg-btn" onclick="exportText(${n})">Last ${n} weeks</button>`).join('')}</div>
    <p class="dim fs13" style="margin-top:10px">Workouts and their sets, runs and rides. No bodyweight and no notes.</p>
    <h3 class="set-h">As a spreadsheet (CSV)</h3>${[['workouts', 'Workouts, every set'], ['runs', 'Runs and rides'], ['activity', 'Sports and other activity'], ['body', 'Weight and measurements'], ['food', 'Food'], ['sleep', 'Sleep'], ['metrics', 'Your own metrics'], ['habits', 'Habits']].map(([k, l]) => `<button class="set-go" onclick="exportCSV('${k}')"><span>${l}</span>${icon('chevron-right')}</button>`).join('')}` }),
};
window.setOpen = (id) => { if (Object.prototype.hasOwnProperty.call(SHEETS, id)) SHEETS[id](); };
const hourWord = (h) => (h ? clockWord(`${String(h).padStart(2, '0')}:00`) : 'Midnight');
window.setDayStart = (v) => {
  const h = Number(v), undo = setDayBegins(h); cue('select'); window.closeSheet('set-day'); window.refreshCurrentPage?.();
  toast(h ? `Your day begins at ${hourWord(h)}` : 'Your day begins at midnight', { action: { label: 'Undo', fn: () => { undo(); window.refreshCurrentPage?.(); } } });
};
window.setDemos = (on) => { state.settings.demos = on; save(); cue('select'); again(); if (on) window.keepAhead?.(); };
window.setWeekGoal = (v) => { window.setWeeklyGoal(v); cue('select'); window.closeSheet('set-week'); };
const themesHTML = () => THEMES.map(([kind, list, scene]) => `<h3 class="theme-kind">${kind}</h3><div class="theme-picker">${list.map((t) => themeTile(t, scene)).join('')}</div>`).join('');
window.themesDrawn = () => { const el = document.querySelector('#set-theme .modal-body'); if (el) { el.innerHTML = themesHTML(); el.querySelector('.theme-swatch.active')?.focus({ preventScroll: true }); } else again(); };

// The last weeks as plain text. Bodyweight and notes stay out of it.
window.exportText = async (weeks) => {
  const from = Date.now() - weeks * 7 * 864e5, d = (t) => wasAt(t).toLocaleDateString([], { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
  const all = [...(state.sessions || []).filter((x) => Date.parse(x.date) >= from).map((x) => [Date.parse(x.date), `${d(x.date)}: ${x.workoutLabel || 'Workout'}${x.durationMinutes ? `, ${x.durationMinutes} min` : ''}\n${(x.exercises || []).filter((e) => e.sets?.some((q) => q.completed && !q.warmup)).map((e) => `  ${EXERCISES[e.exId]?.name || e.exName}: ${setsText(e.exId, e.sets, 99)}`).join('\n')}`]),
    ...(state.cardioLog || []).filter((x) => Date.parse(x.date) >= from).map((x) => [Date.parse(x.date), `${d(x.date)}: ${x.activity || x.type || 'Cardio'}${x.durationMinutes ? `, ${x.durationMinutes} min` : ''}${x.distanceMiles ? `, ${state.settings?.distanceUnit === 'km' ? `${(x.distanceMiles * 1.609344).toFixed(1)} km` : `${(+x.distanceMiles).toFixed(1)} mi`}` : ''}`])].sort((a, b) => a[0] - b[0]);
  if (!all.length) { toast(`Nothing logged in the last ${weeks} weeks`); return; }
  const text = `Training, last ${weeks} weeks. Weights in ${weightUnitLabel()}.\n\n${all.map((x) => x[1]).join('\n')}`;
  try { await navigator.clipboard.writeText(text); cue('setDone'); toast(`Copied ${all.length} session${all.length === 1 ? '' : 's'} as text`, { type: 'green' }); }
  catch { deliver(new Blob([text], { type: 'text/plain' }), `fitness-forge-${weeks}-weeks-${localDateStr()}.txt`); }
};

// ── ABOUT YOU ──
// Height is asked in the unit weights are in. What calories need can be left
// out; the rest is saved all the same.
const metric = () => weightUnitLabel() === 'kg';
function aboutHTML() {
  const p = state.profile || {}, val = (v) => (Number(v) > 0 ? Number(v) : ''), cm = val(p.height) || (p.heightFt ? Math.round((p.heightFt * 12 + (+p.heightIn || 0)) * 2.54) : ''), inch = p.heightFt ? p.heightFt * 12 + (+p.heightIn || 0) : cm ? Math.round(cm / 2.54) : 0;
  const f = (id, label, ctl) => `<label class="set-f" for="${id}"><span>${label}</span>${ctl}</label>`, num = (id, v, ph, more = '') => `<input type="number" id="${id}" class="form-input" inputmode="decimal" value="${v}" placeholder="${ph}" ${more}>`;
  const sel = (id, opts, cur) => `<select id="${id}" class="form-input">${opts.map(([v, l]) => `<option value="${v}"${v === (cur || '') ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<div class="set-form">
  ${f('pf-name', 'Name', `<input type="text" id="pf-name" class="form-input" maxlength="40" autocomplete="off" value="${cleanText(p.name || '', 40)}" placeholder="Optional">`)}
  ${f('pf-level', 'Level', sel('pf-level', LEVEL_OPTIONS.map((l) => [l.id, l.label]), p.level))}
  ${f('pf-weight', `Bodyweight (${weightUnitLabel()})`, num('pf-weight', p.weight ? toDisplayWeight(p.weight) : '', metric() ? '80' : '180', 'step="any"'))}
  ${metric() ? f('pf-cm', 'Height (cm)', num('pf-cm', cm, '175')) : `<div class="set-f" role="group" aria-label="Height"><span>Height</span><div class="set-two">${num('pf-ft', inch ? Math.floor(inch / 12) : '', 'ft', 'aria-label="Feet"')}${num('pf-in', inch ? inch % 12 : '', 'in', 'aria-label="Inches"')}</div></div>`}
  ${f('pf-age', 'Age', num('pf-age', val(p.age), '30'))}
  ${f('pf-sex', 'Sex', sel('pf-sex', [['', 'Rather not say'], ['male', 'Male'], ['female', 'Female']], p.sex))}
  ${f('pf-activity', 'Your day, apart from training', sel('pf-activity', [['', 'Not set'], ...Object.entries(ACTIVITY_MULTIPLIERS).map(([id, a]) => [id, `${a.label}: ${a.desc}`])], p.activityLevel))}
  </div><p class="dim fs13" style="margin-top:14px">Used for starting weights and your strength score. With all of it filled in, also for calories${p.tdee ? `: about ${Math.round(p.tdee).toLocaleString()} burned a day` : ''}.</p>`;
}
window.saveBMR = () => {
  const $ = (id) => document.getElementById(id), n = (id) => parseFloat($(id)?.value) || 0, bad = (id, why) => { toast(why, { type: 'danger' }); $(id)?.focus(); };
  const w = n('pf-weight'), weight = w ? Math.round(toStoredWeight(w)) : 0, age = Math.round(n('pf-age')), inches = metric() ? 0 : n('pf-ft') * 12 + n('pf-in'), cm = Math.round(metric() ? n('pf-cm') : inches * 2.54);
  if (w && (weight < 60 || weight > 700)) return bad('pf-weight', 'Check that bodyweight');
  if (cm && (cm < 90 || cm > 250) || n('pf-in') > 11) return bad(metric() ? 'pf-cm' : 'pf-ft', 'Check that height');
  if ($('pf-age').value && (age < 13 || age > 100)) return bad('pf-age', 'Age can be from 13 to 100');
  const h = cm ? { height: cm, heightFt: Math.floor(Math.round(cm / 2.54) / 12), heightIn: Math.round(cm / 2.54) % 12 } : {};
  const patch = { name: cleanText($('pf-name').value.trim(), 40), level: LEVEL_OPTIONS.some((l) => l.id === $('pf-level').value) ? $('pf-level').value : state.profile?.level, sex: ['male', 'female'].includes($('pf-sex').value) ? $('pf-sex').value : null, activityLevel: ACTIVITY_MULTIPLIERS[$('pf-activity').value] ? $('pf-activity').value : null, ...(weight ? { weight } : {}), ...(age ? { age } : {}), ...h };
  const next = { ...state.profile, ...patch };
  if (next.weight && next.height && next.age && next.sex && next.activityLevel) {
    const bmr = calcBMR(next), tdee = calcTDEE(bmr, next.activityLevel);
    Object.assign(patch, { bmr, tdee, ...(calcMacros(tdee, goalsOf(next), next.weight, next) || {}) });
  }
  updateProfile(patch); cue('setDone'); window.closeSheet('set-about'); window.refreshCurrentPage?.(); toast('Saved');
};

// ── GOALS ──
// Goals change the calorie target at once. Workouts are only rebuilt when asked,
// because that swaps the exercises in them.
function _goalsHTML(profile) {
  const goals = goalsOf(profile), built = goalsOf(state.program?.profile);
  const stale = state.program?.profile && state.program.splitDays?.length && built.join() !== goals.join();
  // Plans made before v3.52 could hold an empty day, or lifts for kit the person
  // does not have. They keep their plan, but are offered a working one.
  const owned = toItemSet(profile.equipment || 'full_gym');
  const broken = Object.values(state.program?.phaseWorkouts || {}).some((ph) => Object.values(ph || {}).some((d) => Array.isArray(d?.exercises) && (!d.exercises.length || d.exercises.some((e) => EXERCISES[e?.id] && !exerciseAvailable(EXERCISES[e.id], owned, e.id)))));
  const few = !stale && !broken && !owned.size && fewReps(state.program);
  const why = few ? 'Your plan asks for only a few reps of easy moves in its later weeks. A new one gets harder as you do.' : stale ? `Your workouts still follow: ${goalNames(state.program.profile).toLowerCase()}.` : 'Some of your workouts are empty or need equipment you do not have.';
  return `
<div class="goal-edit" id="goal-edit">
  <div class="seg" role="group" aria-label="Goals">${GOAL_OPTIONS.map((o) => `<button class="seg-btn ${goals.includes(o.id) ? 'active' : ''}" data-goal="${o.id}" aria-pressed="${goals.includes(o.id)}" onclick="toggleGoal('${o.id}')">${o.label}</button>`).join('')}</div>
  <p class="goal-note">${goalNotes(goals, profile.level, profile).join('; ').replace(/^./, (c) => c.toUpperCase())}.</p>
  ${stale || broken || few ? `<div class="goal-stale"><p>${why} Updating them picks new exercises. Your schedule, week and history stay.</p><button class="btn btn-secondary" onclick="rebuildForGoals()">Update my workouts</button></div>` : ''}
</div>`;
}
function _refreshGoals(focusId) {
  const el = document.getElementById('goal-edit');
  if (el) el.outerHTML = _goalsHTML(state.profile);
  if (focusId) document.querySelector(`#goal-edit [data-goal="${focusId}"]`)?.focus({ preventScroll: true });
}
window.toggleGoal = (id) => {
  const cur = goalsOf(state.profile);
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  if (!next.length) { toast('Keep at least one goal.'); return; }
  setGoals(next);
  _refreshGoals(id);
};
window.rebuildForGoals = () => {
  const p = state.program, pr = state.profile, goals = goalsOf(pr);
  const before = { phaseWorkouts: p.phaseWorkouts, targets: p.targets, profile: p.profile };
  p.phaseWorkouts = buildPhaseWorkouts(pr.equipment || 'full_gym', pr.level || 'intermediate', goals, p.splitDays, pr.minutes, pr.age);
  p.targets = buildTargets(goals);
  p.profile = { ...p.profile, goals, goal: goals[0] };
  save(); _refreshGoals();
  toast('Workouts updated for your goals.', { action: { label: 'Undo', fn: () => { Object.assign(state.program, before); save(); _refreshGoals(); } } });
};

window.saveRestSetting = (val) => {
  const n = parseInt(val) || 0; state.settings.restSeconds = n || 90; state.settings.restSet = n > 0;
  save(); cue('select'); window.closeSheet('set-rest');
};

window.setProgression = (val) => {
  state.settings.progression = ['double','linear','greyskull','none'].includes(val) ? val : 'double';
  save(); cue('select'); window.closeSheet('set-scheme');
};

// ── SOUND AND ALARMS ──
const _IPHONE = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Warm-ups, and every exercise the person has said more, less or never to.
function _choicesCardHTML() {
  const rows = Object.entries(state.exPrefs || {}).filter(([id]) => EXERCISES[id]).sort((a, b) => a[1].localeCompare(b[1]) || EXERCISES[a[0]].name.localeCompare(EXERCISES[b[0]].name));
  const say = { more: 'More often', less: 'Less often', never: 'Never' };
  return `<div id="choices-card">
  <div class="snd-row is-stack"><div><div class="snd-note">${rows.length ? 'What you asked to see more, less or never.' : 'Open any exercise and choose More, Less or Never under “Suggest this”.'}</div></div>
  ${rows.map(([id, v]) => `<div class="pref-row"><button class="sec-link" onclick="openExDetail('${id}')">${EXERCISES[id].name}</button><span>${say[v]}</span><button class="btn btn-secondary btn-sm" onclick="choiceReset('${id}')" aria-label="Back to normal: ${EXERCISES[id].name}">Reset</button></div>`).join('')}</div>
</div>`;
}
const _redrawChoices = () => { const el = document.getElementById('choices-card'); if (el) el.outerHTML = _choicesCardHTML(); };
window.setAutoWarmup = (v) => { state.settings.autoWarmup = !!v; save(); cue('select'); again(); };
window.setAutoSets = (v) => { state.settings.autoSets = !!v; save(); cue('select'); again(); };
window.choiceReset = (id) => { setExPref(id, null); _redrawChoices(); };

function _soundCardHTML() {
  const S = state.settings || {}, on = S.sound !== false, buzz = S.haptics !== false;
  const row = (name, note, ctl, stack) => `<div class="snd-row${stack ? ' is-stack' : ''}"><div><div class="snd-name">${name}</div>${note ? `<div class="snd-note">${note}</div>` : ''}</div>${ctl}</div>`;
  const sw = (key, val, label) => `<button class="switch" role="switch" aria-checked="${val}" aria-label="${label}" onclick="setSound('${key}', ${!val})"><i></i></button>`;
  const pick = (key, opts, label) => `<div class="snd-chips" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button class="seg-btn${setting(key) === v ? ' active' : ''}" aria-pressed="${setting(key) === v}" onclick="setSound('${key}', '${v}')">${t}</button>`).join('')}</div>`;
  return `
<div id="sound-card">
  ${row('Sound', '', sw('sound', on, 'Sound'))}
  ${on ? `
  ${row('Volume', 'On top of your phone’s own volume', `<input type="range" class="snd-range" min="10" max="100" step="5" value="${setting('volume')}" aria-label="Volume" oninput="setVolume(this.value)" onchange="setVolume(this.value, true)">`)}
  ${row('Alarm', 'At the end of a rest or a timer. Tap one to hear it.', pick('alarm', Object.entries(ALARMS).map(([k, a]) => [k, a.name]), 'Alarm sound'), true)}
  ${row('Ring', '', pick('repeat', [['once', 'Once'], ['three', '3 times'], ['until', 'Until I tap']], 'How often the alarm rings'), true)}
  ${row('3-2-1 countdown', 'Three pips before every change', sw('countdown', setting('countdown'), '3-2-1 countdown'))}
  ${row('Say what’s next', 'Your next set after a rest, and work or rest on timers', sw('voice', setting('voice'), 'Say what is next'))}
  ${canRingSilent() ? row('Ring on silent', 'Plays with the silent switch on. It may pause your music.', sw('ringSilent', setting('ringSilent'), 'Ring on silent')) : ''}` : ''}
  ${row('See every signal', 'For when you can’t hear it, or don’t want to. Timers light up the screen at each change, what the voice says is written large, and videos show captions where they have them.', sw('see', setting('see'), 'See every signal'))}
  ${row('Flash the screen', 'When a rest or a timer is over', sw('flash', setting('flash'), 'Flash the screen'))}
  ${row('Vibration', _IPHONE ? 'iPhones only allow this for websites up to iOS 26.4, so newer ones stay still' : '', sw('haptics', buzz, 'Vibration'))}
  ${buzz && !_IPHONE ? row('Strength', '', pick('hapticLevel', [['normal', 'Normal'], ['strong', 'Strong']], 'Vibration strength')) : ''}
  ${row('Rest alerts', 'A notification when a rest ends and another app is open', `<button class="switch" role="switch" aria-checked="${!!S.restNotify}" aria-label="Rest alerts" onclick="toggleRestNotify()"><i></i></button>`)}
  <p class="snd-foot">${_IPHONE ? 'A locked iPhone pauses every website, so keep the screen on while you rest. A workout or a timer keeps it on for you.' : 'Alarms still ring with another app open. A workout or a timer keeps the screen on for you.'}</p>
</div>`;
}
const _soundRedraw = () => {
  const el = document.getElementById('sound-card');
  if (!el) return;
  const at = document.activeElement?.getAttribute('aria-label'), text = document.activeElement?.textContent;
  el.outerHTML = _soundCardHTML();
  [...document.querySelectorAll('#sound-card button')].find((b) => (at ? b.getAttribute('aria-label') === at : b.textContent === text))?.focus({ preventScroll: true });
};
window.setSound = (key, val) => {
  if (!['sound', 'alarm', 'repeat', 'countdown', 'voice', 'ringSilent', 'flash', 'see', 'haptics', 'hapticLevel'].includes(key)) return;
  state.settings[key] = val; if (key === 'see' && val) state.settings.flash = true;
  save(); applyAudioSettings(); hush();
  _soundRedraw();
  // Every choice answers in kind, so nobody has to start a timer to try it.
  if (key === 'see') { if (val) { cue('go'); speak('Next: Bench Press, set 3'); } }
  else if (key === 'alarm' || key === 'flash' && val) ring();
  else if (key === 'voice' && val) speak('Next: Bench Press, set 3');
  else if (key === 'haptics' && val || key === 'hapticLevel') cue('alarm');
  else if (key === 'countdown' && val) [0, 1, 2].forEach((i) => setTimeout(() => cue('tick'), i * 400));
  else if (key !== 'sound' || val) cue('setDone');
};
window.setVolume = (v, done) => { state.settings.volume = Math.min(100, Math.max(10, +v || 80)); applyAudioSettings(); if (done) { save(); cue('go'); } };

window.toggleRestNotify = async () => {
  const turningOn = !state.settings.restNotify;
  if (turningOn) {
    const perm = await requestNotifyPermission();
    if (perm !== 'granted') {
      toast(perm !== 'unsupported' ? 'Notifications are blocked for this site. Allow them in your browser settings, then try again.'
        : _IPHONE ? 'Add Fitness Forge to your Home Screen first. iPhones only allow notifications from there.' : 'This browser does not support notifications.');
      return;
    }
  }
  state.settings.restNotify = turningOn;
  save();
  _soundRedraw();
};

window.exportCSV = (type) => {
  // The LOCAL calendar day a timestamp falls on. Slicing the ISO string gives
  // the UTC day, so an 11pm weigh-in in California exported as tomorrow.
  const localDay = (v) => {
    const s = String(v || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const t = Date.parse(s);
    if (!Number.isFinite(t)) return s.slice(0, 10);
    const d = wasAt(s);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const exporters = {
    // Every set of every workout still kept in detail, oldest first.
    workouts: () => {
      const rows = [['Date','Workout','Exercise','Set','Kind','Weight(lbs)','Reps','Seconds','RepsLeft','Note']];
      [...everySession()].reverse().forEach((x) => (x.exercises || []).forEach((e) => (e.sets || []).filter((q) => q?.completed).forEach((q, i) => {
        rows.push([localDay(x.date), x.workoutLabel || '', EXERCISES[e.exId]?.name || e.exName || e.exId, i + 1, q.warmup ? 'warm-up' : q.drop ? 'drop' : 'work', q.weight || '', q.timed ? '' : q.reps ?? '', q.timed ? q.seconds ?? '' : '', q.rir ?? '', [q.band ? bandSay(q.band) : '', q.help >= 0 && q.help != null ? helpSay(q.help).replace('help', 'of help').replace('no of', 'no') : '', q.dist > 0 ? `${toDisplayDist(q.dist)} ${distUnitLabel()}` : '', q.note || ''].filter(Boolean).join(', ')]);
      })));
      return rows;
    },
    runs: () => {
      const rows = [['Date','Type','Minutes','Distance(mi)','HeartRate','Pack(lbs)','Notes']];
      [...state.cardioLog].reverse().forEach((e) => rows.push([localDay(e.date), e.activity || e.type || '', e.durationMinutes ?? '', e.distanceMiles ?? '', e.avgHR ?? e.heartRate ?? '', e.pack || '', e.notes || '']));
      return rows;
    },
    food: () => {
      const rows = [['Date','Meal','Name','Calories','Protein','Carbs','Fat','Amount']];
      state.nutritionLog.forEach(day => {
        (day.entries || []).forEach(e => {
          rows.push([day.date, e.meal || '', e.name || '', e.calories || 0, e.protein || 0, e.carbs || 0, e.fat || 0, e.amt ? amountText(e.amt.n, e.amt.u) : '']);
        });
      });
      return rows;
    },
    sleep: () => {
      const rows = [['Date','Bedtime','WakeTime','Duration(h)','Quality','Score','Notes','Nap']];
      state.sleepLog.forEach(e => {
        rows.push([e.date, e.bedtime, e.wakeTime, e.durationHours, e.quality, e.score, e.notes || '', e.nap ? 'yes' : '']);
      });
      return rows;
    },
    body: () => {
      // Canonical units (lbs, inches), labelled, so a re-import or a
      // spreadsheet never has to guess which unit a number was in.
      const M = ['chest','waist','hips','leftArm','rightArm','leftThigh','neck'];
      const rows = [['Date','Weight(lbs)','BodyFat(%)', ...M.map((m) => `${m}(in)`), 'Notes']];
      state.bodyLog.forEach(e => {
        rows.push([localDay(e.date), e.weight ?? '', e.bodyFatPct ?? '',
          ...M.map((m) => e.measurements?.[m] ?? ''), e.notes || '']);
      });
      return rows;
    },
    metrics: () => {
      const rows = [['Date','Metric','Value','Unit']];
      state.metricLog.forEach(e => {
        const d = state.metricDefs[e.metric];
        if (d) rows.push([localDay(e.date), d.name, e.value, d.unit]);
      });
      return rows;
    },
    habits: () => [['Date', 'Habit'], ...state.habits.flatMap((h) => h.days.map((d) => [d, h.name])).sort((a, b) => b[0].localeCompare(a[0]))],
    activity: () => {
      const rows = [['Date','Type','Duration(min)','Intensity','Calories','Distance','HR','Notes']];
      state.activityLog.forEach(e => {
        rows.push([e.date, e.type, e.durationMin, e.intensity, e.calories, e.distance ? `${e.distance} mi` : '', e.hr || '', e.notes || '']);
      });
      return rows;
    },
  };
  const rows = exporters[type]?.();
  if (!rows || rows.length <= 1) { toast('No data to export yet', { type: 'danger' }); return; }
  saveCSV(rows, type);
};

window.resetAsk = () => sheet({ id: 'reset-ask', title: 'Delete everything?', body: '<p>Every workout, measurement, note and photo on this device goes, with the copies kept of them. A backup file you saved somewhere else is not touched.</p>', foot: '<button class="btn btn-danger btn-lg w100" onclick="closeSheet(\'reset-ask\');resetProgram()">Delete everything</button>' });
