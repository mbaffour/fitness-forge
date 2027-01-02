import { nowAt as timeNow } from './engine/zones.js';
import { renderOnboarding, renderBuilder } from './components/onboarding.js';
import { startIconizer, startHolds, startSliders, icon, toast } from './components/ui.js';
import {
  renderDashboard, renderWorkout, renderSchedule,
  weekIds, trainsOn
} from './components/pages.js';
import { renderHistory } from './components/history.js';
import { renderProgress } from './components/progress.js';
import { reducedMotion } from './components/feedback.js';
import { renderTrain } from './components/train.js';
import { renderLog } from './components/log.js';
import { renderCalisthenics } from './components/calisthenics.js';
import { renderNutrition, scheduleNutritionCharts } from './components/nutrition.js';
import { renderBodyStats, scheduleBodyCharts } from './components/body-stats.js';
import { renderAchievements, initGamifyCelebrations } from './components/achievements.js';
import { summary as gamifySummary, enabled as gamifyEnabled, leadStreak } from './engine/gamify.js';
import { showExerciseModal, closeExModal, refreshSteps, keepDemos } from './components/modal.js';
import { renderFasting, scheduleFastingTimer } from './components/fasting.js';
import { renderSleep, scheduleSleepCharts } from './components/sleep.js';
import './components/activity.js';
import { renderPast, schedulePast } from './components/past.js';
import { renderAnalytics, scheduleAnalyticsCharts } from './components/analytics.js';
import { renderHIIT, scheduleHIITCharts, hiitLoads } from './components/hiit.js';
import { challengeLoads, renderChallenges } from './components/challenges.js';
import { takeFeat } from './components/feats.js';
import { setExtraLoads } from './components/session-view.js';
import { renderTimer, scheduleTimerPage, resumeTimer } from './components/interval-timer.js';
import { renderProject500, scheduleP500Page } from './components/project500.js';
import { renderRunTracker, scheduleRunPage } from './components/run-tracker.js';
import { renderOverloadMode } from './components/overload-mode.js';
import { renderBodyMap } from './components/body-map.js';
import { renderStations } from './components/stations.js';
import { renderPrograms } from './components/programs.js';
import { renderLibrary } from './components/library.js';
import './components/import-workouts.js';   // registers window.openImportDialog (Settings → Import)
import {
  state, save, setPhase, setWeek, logWorkout, clearLog, resetAll,
  logSession, addCardioEntry, addBodyCheckIn, getTodayNutrition,
  addFoodEntry, logWater, updateProfile, recordPR, awardAchievement, updateStreak,
  startFast, endFast, getActiveFast,
  addSleepEntry, removeSleepEntry,
  addActivityEntry, removeActivityEntry,
  formatWeight, weightUnitLabel, localDateStr, currentStreak,
  rollWeek, noteWhere, setTrainDays
} from './store.js';
import { generateProgram } from './engine/generator.js';
import { EXERCISES, loadCues, cuesMissing } from './data/exercises.js';
import { guard, emptyVault } from './components/vault.js';
import { renderShare, scheduleShare } from './components/share-center.js';
import { renderCoach } from './components/coach.js';
import { renderMyPlans, openShared } from './components/my-plans.js';
import { renderSettings } from './components/settings.js';
import './components/calendar.js';
import './components/paper.js';
import './components/words.js';
import './components/meet.js';
import './components/search.js';
import { renderReview } from './components/review.js';
import { renderFun } from './components/fun.js';
import { codeIn } from './engine/share-link.js';
import { renderStretch } from './components/stretch.js';
import { renderGames, takeDare } from './components/games.js';
import { startActiveWorkout, resumeActiveWorkout } from './components/active-workout.js';

// ── THEME ──
// 'forge' is the base (no attribute = Machinist). 'heat' is the default look.
function applyTheme(name) {
  const valid = ['forge', 'heat', 'instrument', 'vivid', 'day', 'ambient', 'steel', 'ember', 'sunset', 'neon', 'volt', 'lagoon', 'pitch', 'arcade', 'sherbet', 'varsity'];
  const t = valid.includes(name) ? name : 'heat';
  if (t === 'forge') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.dataset.theme = t;
  }
  // Keep the phone status bar / address bar color matched to the active theme.
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  // Kept by itself so index.html can set it before the first paint.
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--text').trim();
  try { localStorage.setItem('forge_theme', t); if (bg && ink) localStorage.setItem('forge_paint', `${bg} ${ink}`); } catch { /* the default shows for a moment */ }
}

// Apply immediately on load to avoid flash
applyTheme(state.settings?.theme || 'heat');

// Text size. All type is in rem. An iPhone tells a page how large its owner
// reads (its body text is 17px as it comes); until they choose here, that is it.
const SIZES = [100, 112, 125, 137, 160];
window.phoneText = () => {
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 0;
  const el = document.createElement('i'); el.style.cssText = 'position:absolute;visibility:hidden;font:-apple-system-body'; if (!el.style.font) return 0;
  document.body.append(el); const n = parseFloat(getComputedStyle(el).fontSize) / 17 * 100; el.remove();
  return n > 0 ? SIZES.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)) : 0;
};
const _more = window.matchMedia?.('(prefers-contrast: more)');
window.moreContrast = () => state.settings?.contrast ?? !!_more?.matches;
window.applyText = () => {
  const own = state.settings?.textSize, n = SIZES.includes(own) ? own : window.phoneText() || 100;
  document.documentElement.classList.toggle('hi', window.moreContrast()); document.documentElement.classList.toggle('cvd', state.settings?.colors === 'apart'); document.documentElement.classList.toggle('left', state.settings?.hand === 'left');
  document.documentElement.style.fontSize = n === 100 ? '' : `${n}%`; document.documentElement.classList.toggle('big-text', n > 100);
  try { localStorage.setItem('forge_text', n); } catch { /* it changes a moment after opening */ }
};
window.applyText(); _more?.addEventListener?.('change', () => window.applyText());
document.addEventListener('visibilitychange', () => { if (!document.hidden && !state.settings?.textSize) window.applyText(); });

window.setTheme = (name) => {
  state.settings.theme = name;
  save();
  document.documentElement.classList.add('theming'); setTimeout(() => document.documentElement.classList.remove('theming'), 400);
  applyTheme(name);
  // Refresh settings page swatches to show new active state
  window.themesDrawn?.();
};

// expose to sub-components
window.__forge_gen   = { generateProgram };
window.__forge_store = {
  logWorkout, logSession, addCardioEntry, addBodyCheckIn,
  getTodayNutrition, addFoodEntry, logWater, updateProfile,
  recordPR, awardAchievement, updateStreak, state, save,
  startFast, endFast, getActiveFast,
  addSleepEntry, removeSleepEntry,
  addActivityEntry, removeActivityEntry,
  formatWeight, weightUnitLabel,
};

// ── WEIGHT UNIT TOGGLE (display-only preference) ──
window.setWeightUnit = (unit) => {
  const u = unit === 'kg' ? 'kg' : 'lbs';
  state.settings.weightUnit = u;
  save();
  // Re-render the current page so weight displays pick up the new unit.
  refreshCurrentPage();
};

window.setSwimUnit = (unit) => { state.settings.swimUnit = unit === 'yd' ? 'yd' : 'm'; save(); refreshCurrentPage(); };
window.setDistanceUnit = (unit) => {
  state.settings.distanceUnit = unit === 'km' ? 'km' : 'miles';
  save();
  refreshCurrentPage();
};

// ── INSTALL (Add to Home Screen) ──
// Capture the Android/Chromium install prompt so we can surface an in-app button;
// iOS has no such event, so Settings shows manual instructions there instead.
let _deferredInstall = null;
window.isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
window.canInstallApp = () => !!_deferredInstall;
window.isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;

function refreshInstallUI() {
  const el = document.getElementById('page-settings');
  if (el && el.innerHTML.trim()) el.innerHTML = PAGES.settings.render();
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); _deferredInstall = e; refreshInstallUI(); });
window.addEventListener('appinstalled', () => { _deferredInstall = null; refreshInstallUI(); });
window.installApp = async () => {
  if (!_deferredInstall) return;
  _deferredInstall.prompt();
  try { await _deferredInstall.userChoice; } catch {}
  _deferredInstall = null;
  refreshInstallUI();
};

setTrainDays(trainsOn);
setExtraLoads(() => [...hiitLoads(), ...challengeLoads()]);

// ── PAGES ──
// Per-page display metadata (label + icon), used by the sidebar, sub-tabs,
// and mobile tab bar.
const PAGE_META = {
  dashboard:    { label: 'Today',        icon: '◈' },
  train:        { label: 'Overview',     icon: '⚡' },
  workout:      { label: 'Workout',      icon: '⚡' },
  project500:   { label: 'Project 500',  icon: '🎖' },
  overload:     { label: 'Full body',    icon: '📈' },
  bodymap:      { label: 'Body map',     icon: '🎯' },
  stations:     { label: 'Stations',     icon: '🔧' },
  programs:     { label: 'Programs',     icon: '🗺' },
  calisthenics: { label: 'Calisthenics', icon: '🤸' },
  hiit:         { label: 'HIIT',         icon: '🔥' },
  stretch:      { label: 'Stretch',      icon: '🧘' },
  challenges:   { label: 'Challenges',   icon: '🏆' },
  games:        { label: 'Games',        icon: '🎯' },
  timer:        { label: 'Timer',        icon: '⏲' },
  run:          { label: 'Activity Tracker', icon: '📍' },
  library:      { label: 'Library',      icon: '📚' },
  schedule:     { label: 'Schedule',     icon: '⊞' },
  log:          { label: 'Overview',     icon: '⊕' },
  nutrition:    { label: 'Nutrition',    icon: '⊕' },
  fasting:      { label: 'Fasting',      icon: '⏱' },
  sleep:        { label: 'Sleep',        icon: '🌙' },
  body:         { label: 'Body & Metrics', icon: '◉' },
  history:      { label: 'Workouts',     icon: '≡' },
  past:         { label: 'Activities',   icon: '📍' },
  achievements: { label: 'Rank & Awards', icon: '★' },
  review:       { label: 'In review',    icon: '◷' },
  fun:          { label: 'Fun numbers',  icon: '↗' },
  share:        { label: 'Share',        icon: '↗' },
  coach:        { label: 'Coach',        icon: '🎯' },
  myplans:      { label: 'My plans',     icon: '✎' },
  analytics:    { label: 'Analytics',    icon: '◎' },
  progress:     { label: 'Overview',     icon: '↑' },
  settings:     { label: 'Settings',     icon: '⚙' },
};

// Consolidated information architecture: 5 hubs. Each hub's pages appear as
// sub-tabs at the top of the content, and the hubs drive the mobile tab bar.
const HUBS = [
  { id: 'today',    label: 'Today',    icon: 'house', pages: ['dashboard'] },
  // Train, Log and Progress have too many pages for tabs: on a phone some were off-screen.
  // Their first page (train.js, log.js, progress.js) lists them, and the sidebar groups them.
  { id: 'train',    label: 'Train',    icon: 'dumbbell', groups: [
      { label: '', pages: ['train','workout'] },
      { label: 'Something else', pages: ['bodymap','overload','run','hiit','calisthenics','stations','stretch','challenges','games'] },
      { label: 'Your plan', pages: ['schedule','coach','programs','myplans','project500'] },
      { label: 'Look up and time', pages: ['library','timer'] },
    ] },
  { id: 'log',      label: 'Log',      icon: 'clipboard-list', groups: [
      { label: '', pages: ['log','history','past','nutrition','body','sleep','fasting'] },
    ] },
  { id: 'progress', label: 'Progress', icon: 'trending-up', groups: [
      { label: '', pages: ['progress','analytics','review','fun','share','achievements'] },
    ] },
  { id: 'profile',  label: 'Profile',  icon: 'settings', pages: ['settings'] },
];

HUBS.forEach(h => { if (h.groups) h.pages = h.groups.flatMap(g => g.pages); });

// Sidebar groups derived from the hubs (keeps the grouped desktop sidebar).
const NAV_GROUPS = HUBS.map(h => ({
  label: h.label,
  pages: h.pages.map(id => ({ id, ...PAGE_META[id] })),
  groups: h.groups || null,
}));

const hubOf = (pageId) => HUBS.find(h => h.pages.includes(pageId)) || HUBS[0];

const PAGES = {
  dashboard:    { render: renderDashboard    },
  train:        { render: renderTrain        },
  workout:      { render: renderWorkout      },
  project500:   { render: renderProject500   },
  overload:     { render: renderOverloadMode },
  bodymap:      { render: renderBodyMap      },
  stations:     { render: renderStations     },
  programs:     { render: renderPrograms     },
  calisthenics: { render: renderCalisthenics },
  hiit:         { render: renderHIIT         },
  stretch:      { render: renderStretch      },
  challenges:   { render: renderChallenges   },
  games:        { render: renderGames        },
  timer:        { render: renderTimer        },
  run:          { render: renderRunTracker   },
  library:      { render: renderLibrary      },
  schedule:     { render: renderSchedule     },
  log:          { render: renderLog          },
  nutrition:    { render: renderNutrition    },
  fasting:      { render: renderFasting      },
  sleep:        { render: renderSleep        },
  body:         { render: renderBodyStats    },
  history:      { render: renderHistory      },
  past:         { render: renderPast         },
  achievements: { render: renderAchievements },
  analytics:    { render: renderAnalytics    },
  progress:     { render: renderProgress     },
  settings:     { render: renderSettings     },
  coach:        { render: renderCoach        },
  myplans:      { render: renderMyPlans      },
  review:       { render: renderReview       },
  fun:          { render: renderFun          },
  share:        { render: renderShare        },
};

// Sub-tab bar for the hub containing `pageId` (none for a hub of one page, or
// one whose own page lists the rest).
function hubSubtabsHTML(pageId) {
  const hub = hubOf(pageId);
  if (hub.groups || hub.pages.length < 2) return '';
  return `<div class="hub-tabs">${hub.pages.map(id => `
    <button class="hub-tab ${id === pageId ? 'active' : ''}"${id === pageId ? ' aria-current="page"' : ''} onclick="navigate('${id}')">${PAGE_META[id].label}</button>`).join('')}</div>`;
}

// On a phone the active tab can sit off-screen to the right. Centre it.
function revealActiveSubtab() {
  const bar = document.querySelector('#hub-subtabs .hub-tabs');
  const tab = bar?.querySelector('.hub-tab.active');
  if (!bar || !tab || bar.scrollWidth <= bar.clientWidth) return;
  bar.scrollLeft = tab.offsetLeft - bar.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
}
// Same for the Workout page's week row: keep the selected week in view.
function revealSelectedWeek() {
  const row = document.querySelector('.page.active .sel-scroll');
  const b = row?.querySelector('.wtab.active');
  if (!row || !b || row.scrollWidth <= row.clientWidth) return;
  row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2;
}

// Mobile bottom tab bar (one entry per hub).
function tabbarHTML(pageId) {
  const activeHub = hubOf(pageId).id;
  return `<nav class="tabbar" id="tabbar">${HUBS.map(h => `
    <button class="tabbar-btn ${h.id === activeHub ? 'active' : ''}" onclick="gotoHub('${h.id}')">
      <span class="tb-ic">${icon(h.icon)}</span>${h.label}
    </button>`).join('')}</nav>`;
}

// pages that need Chart.js post-render scheduling
const CHART_PAGES = {
  nutrition:  scheduleNutritionCharts,
  body:       scheduleBodyCharts,
  sleep:      scheduleSleepCharts,
  fasting:    scheduleFastingTimer,
  past:       schedulePast,
  share:      scheduleShare,
  analytics:  scheduleAnalyticsCharts,
  hiit:       scheduleHIITCharts,
  timer:      scheduleTimerPage,
  project500: scheduleP500Page,
  run:        scheduleRunPage,
};

// `from`: the exercise it was offered instead of. `tab`: how, alt or you.
window.openExDetail = (exId, from = null, tab = 'how') => {
  const ex = Object.hasOwn(EXERCISES, exId) ? EXERCISES[exId] : null;
  if (!ex) return;
  showExerciseModal({ id: exId, ...ex }, { from, tab });
  if (cuesMissing(exId)) loadCues().then((ok) => { if (ok) refreshSteps(exId); });
};

let currentPage = 'dashboard';

// ── ONE HISTORY ──
// The browser's, and nothing beside it: the app's back button, Android's, and a
// swipe from the edge of an iPhone all do the same thing. An entry is
// { i, page, y }, and opening anything over a page (a sheet, an exercise, the
// drawer) adds one, so Back closes that first. Closed another way, its entry is
// left behind and stepped over when Back reaches it.
let _at = { i: 0, page: 'dashboard' };
const _ys = {};                      // how far down each entry was
try { history.scrollRestoration = 'manual'; } catch { /* it stays the browser's */ }
const _put = (how, e) => { _at = e; try { history[how](e, '', `#${e.page}`); } catch { /* a browser that has had enough of them */ } };
const OVER = '.modal-overlay:not(.is-leaving), #hiit-on, #stretch-on, #run-on, .gm-lu:not(.is-shut), #play-on, #feat-on, #arc-on, #story-on, .session-summary-toast, #rt-lock, .sidebar.open, body.session-active #active-session-overlay';
// What is open over the page, the one on top last. An activity opened from the
// list on Activities, or a station, counts too: it is a screen of its own.
const stacked = () => { const l = [...document.querySelectorAll(OVER)]; return l.length < 2 ? l : l.map((el) => [+getComputedStyle(el).zIndex || 0, el]).sort((x, y) => x[0] - y[0]).map(([, el]) => el); };
function layers(l = stacked()) {
  const on = (currentPage === 'past' && window.pastInside?.()) || (currentPage === 'stations' && window.stationInside?.());
  return on ? [currentPage, ...l] : l;
}
let _open = 0;                       // how many of them already have an entry
// What is under a sheet cannot be reached, by a finger, a key or VoiceOver.
// Messages, the rest bar and the pills are beside it, and stay.
function shield(l) {
  const top = l.at(-1);
  const under = new Set(!top ? [] : [...l.slice(0, -1), ...document.querySelectorAll('#main-area, #mobile-topbar, #stats-strip, #tabbar, #sidebar')].filter((el) => !el.contains(top) && !top.contains(el)));
  document.querySelectorAll('[data-under]').forEach((el) => { if (!under.has(el)) { el.inert = false; delete el.dataset.under; } });
  under.forEach((el) => { if (!el.inert) { el.inert = true; el.dataset.under = ''; } });
}
function syncLayers() {
  const l = stacked(); shield(l);
  const n = layers(l).length;
  while (_open < n) { _open++; _put('pushState', { i: _at.i + 1, page: currentPage, over: true }); }
  _open = n;
}
window.syncLayers = syncLayers;
function closeTop() {
  const el = layers().at(-1);
  if (el === 'past') window.pastBack(true);
  else if (el === 'stations') window.stationOpen(null);
  else if (el.id === 'sidebar') closeSidebar();
  else if (el.id === 'active-session-overlay') window.leaveWorkout();      // it keeps running, a bar brings it back
  else if (el.id === 'rt-lock') return false;                 // in a pocket: only the hold opens it
  else if (el.matches('.session-summary-toast')) el.querySelector('.sum-done .btn')?.click();
  else (el.contains(document.activeElement) ? document.activeElement : el).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  return !layers().includes(el);
}
// Escape closes what is on top, also once the focus has gone from it (a tap on
// nothing does that), and the end of a workout, which has no key of its own.
// Asked on the way down, so the key that closes one does not take the next along.
window.addEventListener('keydown', (e) => {
  const el = e.key === 'Escape' && e.isTrusted ? layers().at(-1) : null; if (!(el instanceof Element) || el.matches('#active-session-overlay, #rt-lock') || (el.contains(document.activeElement) && !el.matches('.session-summary-toast'))) return;
  e.preventDefault(); e.stopPropagation(); closeTop();
}, true);
const _stay = () => _put('pushState', { i: _at.i + 1, page: currentPage, over: true });
window.addEventListener('popstate', (e) => {
  const to = e.state && { ...e.state, page: nowAt(e.state.page) }; if (!to || !isPage(to.page)) return;    // typed into the address: hashchange has it
  const from = _at, back = to.i < from.i;
  _ys[from.i] = window.scrollY; _at = to;
  if (back && layers().length) { const had = layers().length; closeTop(); _open = layers().length; if (_open >= had || to.page !== currentPage) _stay(); return; }   // still as many: one exercise went back to another
  if (document.body.classList.contains('session-active')) {   // never swap the page under a workout
    if (back) _stay();
    return;
  }
  if (to.page === currentPage) { if (back && to.i > 0) history.back(); return; }
  navigate(to.page, false);
  window.scrollTo(0, _ys[to.i] ?? to.y ?? 0);
});
// Where you were survives a reload, and an update that reloads for you.
addEventListener('pagehide', () => { try { sessionStorage.setItem('forge_at', JSON.stringify([currentPage, Math.round(window.scrollY)])); } catch { /* it opens at the top */ } });
const _wasAt = (() => { try { return JSON.parse(sessionStorage.getItem('forge_at')) || []; } catch { return []; } })();

// Membership test that ignores inherited keys. `PAGES['__proto__']` and
// `PAGES['constructor']` are truthy on any plain object, so a crafted hash
// walked straight past `if (PAGES[p])`, deactivated every page and rendered
// nothing — the app went blank with no error to show for it.
// Flare the dashboard flame on the first render after the streak grows — the
// one number in the app that rewards simply turning up.
let _seenStreak = null;
function maybeFlareStreak() {
  const cur = gamifySummary().daily.current;
  if (_seenStreak != null && cur > _seenStreak) {
    document.querySelectorAll('.streak-flame').forEach((el) => {
      el.classList.add('streak-flare');
      setTimeout(() => el.classList.remove('streak-flare'), 950);
    });
  }
  _seenStreak = cur;
}

const isPage = (id) => Object.prototype.hasOwnProperty.call(PAGES, id);
// Pages that became part of another. Every way in goes through this first, so
// an old link, bookmark or history entry lands there and leaves nothing behind.
const MOVED = new Map([['cardio', 'past'], ['activity', 'past'], ['equipment', 'overload'], ['freestyle', 'bodymap']]), nowAt = (id) => MOVED.get(id) || id;
const chartFor = (id) => (Object.prototype.hasOwnProperty.call(CHART_PAGES, id) ? CHART_PAGES[id] : null);

// A fresh start: whatever was before is not somewhere to go back to.
const startAt = (pageId) => _put('replaceState', { i: 0, page: pageId });

window.addEventListener('hashchange', () => {
  if (takeLink()) { showLink(); return; }
  const p = nowAt(location.hash.slice(1));
  if (p === currentPage) { if (!history.state) _put('replaceState', { i: _at.i + 1, page: p }); return; }
  if (!isPage(p)) return;
  if (document.body.classList.contains('session-active')) { _put('replaceState', { i: _at.i + 1, page: currentPage, over: true }); return; }
  _put('replaceState', { i: _at.i + 1, page: p }); navigate(p, false);
});

// A shared workout or plan arrives as …/#add=code. It is taken out of the
// address at once, and shown when there is an app to show it in: someone new
// answers the questions first.
let _link = null;
function takeLink() {
  const code = location.hash.startsWith('#add=') ? codeIn(location.hash) : /^#(play|feat)=[\w-]{8,60}$/.test(location.hash) ? location.hash : null;
  if (!code) return false;
  _link = code;
  try { history.replaceState(_at, '', location.pathname + location.search); } catch { /* it stays in the address */ }
  return true;
}
function showLink() {
  if (!_link || !state.onboarded || !state.program) return;
  const code = _link; _link = null;
  if (document.body.classList.contains('session-on')) { toast('Finish your workout, then open that link again'); return; }
  if (code[0] === '#') { if (!takeFeat(code) && !takeDare(code)) toast('That link is damaged or incomplete. Ask for it again.', { type: 'danger' }); return; }
  openShared(code).then((ok) => { if (!ok) toast('That link is damaged or incomplete. Ask for it again.', { type: 'danger' }); });
}

// Initial page from the URL (only honored once onboarded, in boot()).
function pageFromHash() {
  const p = nowAt(location.hash.slice(1));
  return isPage(p) ? p : 'dashboard';
}

const PAGE_LABELS = {
  dashboard:    'Today',        workout:      'Workout',
  train:        'Train',
  overload:     'Full body',    bodymap:      'Body map',
  project500:   'Project 500',
  stations:     'Stations',
  programs:     'Programs',
  calisthenics: 'Calisthenics',
  hiit:         'HIIT',         timer:        'Timer',
  run:          'Activity Tracker',
  library:      'Exercise Library',
  schedule:     'Schedule',
  nutrition:    'Nutrition',    fasting:      'Fasting',
  sleep:        'Sleep',
  body:         'Body & Metrics',
  history:      'Workouts',     past:         'Activities',
  challenges:   'Challenges',
  achievements: 'Rank & Awards', analytics:    'Analytics',
  progress:     'Progress',     settings:     'Settings',
  myplans:      'My plans',     review:       'In review',
  fun:          'Fun numbers',
};

// ── DRAWER ──
window.toggleSidebar = () => {
  const el = document.getElementById('sidebar'), on = el?.classList.toggle('open');
  document.getElementById('sidebar-backdrop')?.classList.toggle('visible');
  syncLayers();
  (on ? el.querySelector('.nav-btn.active') || el.querySelector('button') : document.querySelector('.topbar-hamburger'))?.focus({ preventScroll: true });
};
window.closeSidebar = () => {
  setTimeout(() => syncLayers(), 0);
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.remove('visible');
};

const barTitle = (id) => { const hub = hubOf(id); return hub.groups && id === hub.pages[0] ? '' : hub.pages.length > 1 ? hub.label : PAGE_LABELS[id] || 'Fitness Forge'; };
function updateTopbar(pageId) {
  const titleEl = document.getElementById('topbar-title');
  const backEl  = document.getElementById('topbar-back');
  // Pages inside a hub already show their name in the tab row and the page
  // title; the bar names the hub instead of saying it a third time.
  if (titleEl) titleEl.textContent = barTitle(pageId);
  if (backEl)  backEl.classList.toggle('visible', _at.i > 0);
}

// ── STATS STRIP ──
function _buildStatsStrip() {
  // Local day, matching the Nutrition page (which keys days by local date).
  const today = localDateStr();
  const calories = Math.round(state.nutritionLog.find(d => d?.date === today)?.calories || 0);
  // Latest night by date, and only an entry that actually has a score — a
  // sleep entry without one used to render "Sleep: undefined/100".
  // What someone does not log is not held up to them on every page: food shows
  // in a week that has some, a night for two days.
  const since = (n) => localDateStr(new Date(timeNow() - n * 864e5)), eats = state.nutritionLog.some((d) => d?.date >= since(6) && (d.calories > 0 || d.entries?.length));
  const lastSleep = state.sleepLog.find(e => Number.isFinite(e?.score) && e.date >= since(1));
  const lead = gamifyEnabled() ? leadStreak() : null, fast = state.activeFast;
  let fastLabel = 'Not fasting';
  if (fast) {
    const elapsed = (Date.now() - new Date(fast.startTime).getTime()) / 3600000;
    const rem = Math.max((Number(fast.plannedHours) || 0) - elapsed, 0);
    fastLabel = rem > 0
      ? `${fast.protocol} · ${rem < 1 ? Math.max(1, Math.round(rem * 60)) + 'm' : Math.ceil(rem) + 'h'} left`
      : `${fast.protocol} · goal reached ✓`;
  }
  return `
  ${lead ? `<span class="strip-item" title="${lead.kind === 'days' ? 'Days in a row with anything logged' : 'Weeks in a row that met your goal'}">${lead.kind === 'days' ? '🔥' : icon('calendar')} <strong>${lead.n}</strong><span class="strip-long"> ${lead.kind === 'days' ? 'days' : lead.n === 1 ? 'week' : 'weeks'} in a row</span></span>` : ''}
  ${gamifyEnabled() ? `<span class="strip-item gm-strip-lv" id="gm-strip-lv" title="Forge Rank: ${gamifySummary().xp.toLocaleString()} XP" onclick="navigate('achievements')"><strong>Lv ${gamifySummary().level}</strong><span class="strip-long"> ${gamifySummary().rank.name}</span></span>` : ''}
  ${eats ? `<span class="strip-item"><strong>${calories.toLocaleString()}</strong> kcal today</span>` : ''}
  ${fast ? `<span class="strip-item">${fastLabel}</span>` : ''}
  ${lastSleep ? `<span class="strip-item">Sleep <strong>${Math.round(lastSleep.score)}/100</strong></span>` : ''}`;
}

function _updateStatsStrip() {
  const el = document.getElementById('stats-strip'); if (!el || document.hidden) return;
  const html = _buildStatsStrip(); if (el._html !== html || !el.children.length) { el._html = html; el.innerHTML = html; }
}
// The strip summarises state, so refresh it whenever state is written — it
// used to update only on a 30s timer, so logging food, sleep or a fast left
// it showing the old numbers. Coalesced to one rebuild per frame.
let _stripQueued = false;
window.addEventListener('forge:saved', () => {
  if (_stripQueued) return;
  _stripQueued = true;
  requestAnimationFrame(() => { _stripQueued = false; _updateStatsStrip(); });
});

// ── SHELL ──
function buildShell() {
  const { profile, program, currentPhase, currentWeek } = state;
  const displayName = profile?.name || 'Athlete';
  const phaseName   = ['Foundation','Muscle','Strength','Peak & Power'][currentPhase - 1] || '';

  document.getElementById('root').innerHTML = `
<!-- mobile topbar -->
<div class="mobile-topbar" id="mobile-topbar">
  <button class="topbar-back" id="topbar-back" onclick="goBack()" aria-label="Back">${icon('chevron-left')}</button>
  <span class="topbar-title" id="topbar-title">${barTitle(currentPage)}</span>
  <button class="topbar-add" onclick="addOpen()" aria-label="Add">${icon('plus')}</button>
  <button class="topbar-hamburger" onclick="toggleSidebar()" aria-label="Open menu">${icon('menu')}</button>
</div>
<!-- drawer backdrop -->
<div class="sidebar-backdrop" id="sidebar-backdrop" onclick="closeSidebar()"></div>

<!-- STATS STRIP -->
<div class="stats-strip" id="stats-strip">
  ${_buildStatsStrip()}
</div>

<div class="shell">
  <!-- SIDEBAR -->
  <nav class="sidebar" id="sidebar">
    <div class="sidebar-head">
      <div class="brand">
        <div class="brand-icon">🔥</div>
        <div>
          <div class="brand-name">Fitness Forge</div>
        </div>
      </div>
    </div>

    <div class="sidebar-body">
      <button class="skip" onclick="skipToPage()">Skip to the page</button>
      <button class="btn btn-secondary side-add" onclick="addOpen()">${icon('plus')} Add</button>
      <button class="side-find" onclick="searchOpen()">${icon('search')}<span>Search</span></button>
      ${NAV_GROUPS.map(group => {
        const btn = (p) => `
            <button class="nav-btn ${p.id === currentPage ? 'active' : ''}" data-page="${p.id}" onclick="navigate('${p.id}')">
              ${p.label}
            </button>`;
        const body = group.groups
          ? group.groups.map(g => `${g.label ? `<div class="nav-sub-label">${g.label}</div>` : ''}${g.pages.map(id => btn({ id, ...PAGE_META[id] })).join('')}`).join('')
          : group.pages.map(btn).join('');
        return `
        <div class="nav-group">
          ${group.pages.length > 1 ? `<div class="nav-group-label">${group.label}</div>` : ''}
          ${body}
        </div>`;
      }).join('')}
    </div>

    <div class="sidebar-foot">
      <div class="user-chip">
        <div class="name">${displayName}</div>
        <div class="meta">Phase ${currentPhase} · Week ${currentWeek} · ${phaseName}</div>
      </div>
    </div>
  </nav>

  <!-- MAIN -->
  <main class="main" id="main-area">
    <div id="hub-subtabs">${hubSubtabsHTML(currentPage)}</div>
    ${Object.entries(PAGES).map(([id, p]) => `
      <div class="page ${id === currentPage ? 'active' : ''}" id="page-${id}">
        ${id === currentPage ? p.render() : ''}
      </div>
    `).join('')}
  </main>
</div>

<!-- MOBILE BOTTOM TAB BAR -->
${tabbarHTML(currentPage)}
  `;

  revealActiveSubtab();
  chartFor(currentPage)?.();
}

// ── NAVIGATE ──
function navigate(pageId, pushHistory = true) {
  pageId = nowAt(pageId);
  // Clean up page-specific intervals/modals on navigate away
  if (currentPage === 'fasting') clearInterval(window._fastTimerInterval);
  if (document.getElementById('stretch-on')) window.stretchPause();
  if (document.getElementById('hiit-on')) window.hiitPause();      // a session left running waits where it was

  // Both flows replace the whole shell. Done → a fresh dashboard (with the
  // URL to match, or a refresh reopened the page you started from); Cancel →
  // the page you came from, program untouched.
  const done = (start) => { currentPage = 'dashboard'; startAt('dashboard'); buildShell(); if (start === true) window.startToday(); };
  const cancel = () => buildShell();
  if (pageId === 'onboard') { renderOnboarding(done, cancel); return; }
  if (pageId === 'builder') { renderBuilder(done, cancel); return; }
  if (!isPage(pageId)) return;
  if (document.body.classList.contains('session-active')) window.leaveWorkout(false);   // a link followed from inside a workout
  if (pageId === currentPage) return;

  if (pushHistory) {
    // An entry left by something opened over this page is used for the next one.
    if (!_at.over) { _ys[_at.i] = window.scrollY; _put('replaceState', { ..._at, y: Math.round(window.scrollY) }); }
    else _ys[_at.i - 1] = window.scrollY;
    _put(_at.over ? 'replaceState' : 'pushState', { i: _at.i + (_at.over ? 0 : 1), page: pageId });
    _open = 0;
  }

  const left = document.getElementById(`page-${currentPage}`);
  currentPage = pageId;
  closeSidebar();
  updateTopbar(pageId);

  document.querySelectorAll('.page.active').forEach(el => el.classList.remove('active'));
  // A page is written again whenever it is opened, so the one that was left is
  // of no use to anyone: a list of hundreds of rows would only make everything
  // that looks through the page slower.
  setTimeout(() => { if (left && !left.classList.contains('active')) left.replaceChildren(); }, 0);
  document.querySelectorAll('.nav-btn').forEach(btn => {
    const on = btn.dataset.page === pageId; btn.classList.toggle('active', on);
    if (on) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
  });

  // Refresh hub sub-tabs + mobile tab-bar active state.
  const sub = document.getElementById('hub-subtabs');
  if (sub) { sub.innerHTML = hubSubtabsHTML(pageId); revealActiveSubtab(); }
  const activeHub = hubOf(pageId).id;
  document.querySelectorAll('.tabbar-btn').forEach((btn, i) => {
    const on = HUBS[i]?.id === activeHub; btn.classList.toggle('active', on);
    if (on) btn.setAttribute('aria-current', 'true'); else btn.removeAttribute('aria-current');
  });

  const el = document.getElementById(`page-${pageId}`);
  if (el) {
    el.innerHTML = PAGES[pageId].render();
    el.classList.add('active');
    if (pageId === 'dashboard') maybeFlareStreak();
    if (pageId === 'workout') requestAnimationFrame(revealSelectedWeek);
    chartFor(pageId)?.();
  }

  // The window is the scroller, not #main-area (which never overflows), and a
  // page used to open wherever the previous one had been scrolled to.
  window.scrollTo(0, 0);
  // A screen reader is told where it is; the tab just pressed keeps the place
  // for a keyboard, unless it went with the page.
  const h = el?.querySelector('h1');
  if (h && (document.activeElement === document.body || !document.activeElement?.isConnected)) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}

// A hub opens on its first page. Pressed again on one of its pages it goes to
// the top, or, in Train and Log, back to the page that lists the others.
function gotoHub(hubId) {
  const hub = HUBS.find(h => h.id === hubId);
  if (!hub) return;
  if (hub.pages.includes(currentPage) && (!hub.groups || currentPage === hub.pages[0])) { window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); return; }
  navigate(hub.pages[0]);
}
window.gotoHub = gotoHub;

// ── STORAGE FAILURE ──────────────────────────────────────────────────────────
// localStorage is the only place user data lives. When a write fails — the
// quota is full, or the browser is blocking site data — everything after that
// point is lost on reload. The app used to swallow the error and still tell
// you the session was saved, so the only way to find out was to lose a
// workout. Say it loudly instead, and keep saying it until a write succeeds.
let _storageBannerUp = false;

function showStorageBanner(detail) {
  if (_storageBannerUp) return;
  _storageBannerUp = true;
  const quota = /quota/i.test(detail?.name || '') || /quota/i.test(detail?.message || '');
  const el = document.createElement('div');
  el.id = 'storage-banner';
  el.className = 'storage-banner';
  el.innerHTML = `
    <span class="storage-banner-ic">⚠</span>
    <div class="storage-banner-body">
      <b>Not saving — your data is at risk.</b>
      <span>${quota
        ? 'This browser will not store more app data — storage is full, or you are in private browsing.'
        : 'The browser refused to store app data. Site data may be blocked for this page.'}
        Anything you log now is lost on reload. Export a backup from Settings before you continue.</span>
    </div>
    <button class="btn btn-fire btn-sm" onclick="navigate('settings')">Back up →</button>
    <button class="storage-banner-x" onclick="this.closest('.storage-banner').remove()" aria-label="Dismiss">✕</button>`;
  document.body.appendChild(el);
}

window.addEventListener('forge:save-failed', (e) => showStorageBanner(e.detail));
window.addEventListener('forge:save-recovered', () => {
  document.getElementById('storage-banner')?.remove();
  _storageBannerUp = false;
});

// ── GLOBAL HANDLERS ──
window.navigate = navigate;

// Re-render whatever page is on screen, in place (no history entry, no scroll
// reset). Used whenever state changes behind an overlay — finishing a workout
// updates the streak, session count and today's card, and the page underneath
// would otherwise keep showing the pre-workout numbers until you navigated away.
function refreshCurrentPage() {
  const el = document.getElementById(`page-${currentPage}`);
  if (!el || !isPage(currentPage)) return;
  el.innerHTML = PAGES[currentPage].render();
  chartFor(currentPage)?.();
  if (currentPage === 'dashboard') maybeFlareStreak();
}
window.refreshCurrentPage = refreshCurrentPage;

window.goBack = () => {
  if (_at.i > 0) history.back();
};

window.changePhase = (n) => {
  setPhase(n);
  const el = document.getElementById(`page-${currentPage}`);
  if (el) el.innerHTML = PAGES[currentPage]?.render() || '';
  const chip = document.querySelector('.user-chip .meta');
  if (chip) {
    const phaseName = ['Foundation','Muscle','Strength','Peak & Power'][n-1] || '';
    chip.textContent = `Phase ${n} · Week ${state.currentWeek} · ${phaseName}`;
  }
};

window.changeWeek = (n) => {
  setWeek(n);
  const el = document.getElementById(`page-${currentPage}`);
  if (el) el.innerHTML = PAGES[currentPage]?.render() || '';
  revealSelectedWeek();
  const chip = document.querySelector('.user-chip .meta');
  if (chip) {
    const phaseName = ['Foundation','Muscle','Strength','Peak & Power'][state.currentPhase-1] || '';
    chip.textContent = `Phase ${state.currentPhase} · Week ${n} · ${phaseName}`;
  }
};

window.clearWorkoutLog = () => {
  clearLog();
  const el = document.getElementById('page-history');
  if (el) el.innerHTML = PAGES.history.render();
};

window.resetProgram = async () => {
  window.stretchForget(); window.hiitForget(); window.arcadeForget();
  window.discardActiveWorkout();
  resetAll();
  // A run put aside, a timer, the last backup's day: everything means these too.
  for (const store of ['localStorage', 'sessionStorage']) try { for (const k of Object.keys(window[store])) if (/^(fitness_)?forge_/.test(k)) window[store].removeItem(k); } catch { /* blocked */ }
  await emptyVault();
  boot();
};

// ── ACTIVE WORKOUT ──
// Pass every argument through: Programs sends a 5th (programContext — its
// overload rule and rest period), which this wrapper used to drop.
window.startActiveWorkout = (...args) => startActiveWorkout(...args);

// ── KEYBOARD SHORTCUT: "/" jumps to the Exercise Library search ──
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  if (document.body.classList.contains('session-active')) return;   // not during a workout
  if (!state.onboarded) return;
  e.preventDefault();
  if (currentPage !== 'library') navigate('library');
  setTimeout(() => document.querySelector('#page-library .lib-search')?.focus(), 50);
});

// ── DEMO THUMBNAIL CYCLING ──
// A thumbnail shows one frame of a movement that has two or three. On hover
// the next frame is fetched and crossfaded, so a list of exercises animates
// under the cursor instead of sitting still — without paying for a second
// image on every row up front (a 153-row station would be ~10 MB).
//
// Delegated from the document because every page rebuilds its own markup, and
// capture-phase because `mouseenter` does not bubble.
const _prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Start / stop one thumbnail's cycle. Shared by the hover path (desktop) and
// the in-view path (touch), so the two cannot drift apart.
function _startCycle(thumb) {
  // Bail if a second frame is already present, not merely if it is already
  // showing: removing one mid-hover changes the element under the cursor and
  // fires `mouseenter` again, which otherwise stacks up a fresh image whose
  // `is-cycling` class has not landed yet.
  if (!thumb || thumb.querySelector('img.f2') || _prefersReducedMotion()) return;
  const url = thumb.dataset.f2;
  if (!url) return;
  const img = document.createElement('img');
  img.className = 'f2';
  img.alt = '';
  img.decoding = 'async';
  // Only reveal the second frame once it has actually decoded: a half-loaded
  // crossfade reads as a flicker, and a 404 should leave the first frame alone.
  // `isConnected` guards the race where the cycle is stopped before the image
  // arrives — marking the thumbnail then left the class stuck on with nothing
  // to show.
  img.onload = () => { if (img.isConnected) thumb.classList.add('is-cycling'); };
  img.onerror = () => { img.remove(); delete thumb.dataset.f2; };
  img.src = url;
  thumb.appendChild(img);
}
function _stopCycle(thumb) {
  if (!thumb) return;
  thumb.classList.remove('is-cycling');
  thumb.querySelector('img.f2')?.remove();
}

document.addEventListener('mouseenter', (e) => {
  const thumb = e.target instanceof Element ? e.target.closest?.('.ex-thumb[data-f2]') : null;
  _startCycle(thumb);
}, true);

document.addEventListener('mouseleave', (e) => {
  // Matches any thumbnail, not just one already marked `is-cycling` — the
  // replacement described above can still be waiting on its `onload`.
  const thumb = e.target instanceof Element ? e.target.closest?.('.ex-thumb') : null;
  if (!thumb) return;
  // `mouseleave` also fires on the thumbnail's own children as the pointer
  // crosses between them. Only tear down when it has actually left the thumb.
  if (e.relatedTarget instanceof Node && thumb.contains(e.relatedTarget)) return;
  _stopCycle(thumb);
}, true);

// Touch devices never hover, so the cycling above never ran on a phone — most
// of the people using this at a gym. There, exactly ONE thumbnail cycles: the
// one nearest the middle of the screen as you scroll. One extra image at a
// time, never a list's worth, and it reads as the list coming alive under
// your thumb.
const _noHover = () => window.matchMedia?.('(hover: none)').matches;
let _focusThumb = null;
let _focusAt = 0;

function _refocusThumb() {
  if (!_noHover() || _prefersReducedMotion()) return;
  const mid = window.innerHeight / 2;
  let best = null, bestDist = Infinity;
  if (document.hidden) return;
  for (const t of document.querySelectorAll('.ex-thumb[data-f2]')) {
    const r = t.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight || !r.width) continue;   // off screen or hidden
    const d = Math.abs(r.top + r.height / 2 - mid);
    if (d < bestDist) { best = t; bestDist = d; }
  }
  if (best === _focusThumb) return;
  _stopCycle(_focusThumb);
  _focusThumb = best;
  _startCycle(best);
}
// Once the list has come to rest. Nobody looks at one picture while flicking
// past, and each row that went by used to measure the page and fetch its photo.
function _queueRefocus() { clearTimeout(_focusAt); _focusAt = setTimeout(_refocusThumb, 140); }
// Capture phase, so scrolling inside the app's own scroll container is seen too.
document.addEventListener('scroll', _queueRefocus, { capture: true, passive: true });
window.addEventListener('resize', _queueRefocus, { passive: true });

// ── KEYBOARD + SCREEN-READER BASICS, APPLIED ONCE FOR EVERY PAGE ──
// Pages render with template literals and many tappable things are a <div> or
// <span> with an inline onclick (stat tiles, exercise cards, muscle tiles, HIIT
// checks): unreachable by Tab, silent to a screen reader. And form labels are
// written as a sibling <label> without `for`, so inputs announce no name.
// Fixing ~100 call sites one by one would rot the moment a page adds another,
// so this pass runs after each render and patches the markup in place.
const NATIVE_CTRL = /^(BUTTON|A|INPUT|SELECT|TEXTAREA|LABEL|SUMMARY|OPTION)$/;
const IS_CTRL = 'input, select, textarea';
// Backdrops and stopPropagation wrappers carry onclick but are not controls.
const NOT_A_CONTROL = /^\s*(event\.stopPropagation\(\);?|if\s*\(\s*event\.target\s*===\s*this\s*\))/;
function _a11yPass(root) {
  const every = (sel) => (root.matches?.(sel) ? [root, ...root.querySelectorAll(sel)] : [...root.querySelectorAll(sel)]);
  every('[onclick]').forEach(el => {
    if (NATIVE_CTRL.test(el.tagName) || el.hasAttribute('tabindex') || el.closest('svg')) return;
    const fn = el.getAttribute('onclick') || '';
    if (NOT_A_CONTROL.test(fn) || /backdrop|overlay/.test(el.className)) return;
    // A wordless thumbnail beside a named twin that does the same thing (the
    // Overload/Equipment media + name pair): one Tab stop, the named one.
    if (!el.textContent.trim() && !el.hasAttribute('aria-label')) {
      const twin = [...(el.parentElement?.parentElement || el).querySelectorAll('[onclick]')]
        .find(o => o !== el && o.getAttribute('onclick') === fn && o.textContent.trim());
      if (twin) { el.setAttribute('aria-hidden', 'true'); el.tabIndex = -1; return; }
    }
    el.tabIndex = 0;
    // role=button makes children presentational — only safe when there are
    // no real controls inside to hide.
    if (!el.hasAttribute('role') && !el.querySelector('button, a, input, select, textarea')) el.setAttribute('role', 'button');
  });
  every('label:not([for])').forEach(lab => {
    if (lab.querySelector(IS_CTRL)) return;
    const next = lab.nextElementSibling;
    if (!next || !next.matches(IS_CTRL) || next.hasAttribute('aria-label')) return;
    if (!next.id) next.id = 'ff-ctl-' + Math.random().toString(36).slice(2, 9);
    lab.htmlFor = next.id;
  });
  // A chosen segment or chip says so, not only by its colour.
  every('.seg-btn, .st-chip').forEach((el) => {
    if (el.hasAttribute('aria-selected') || el.hasAttribute('aria-checked') || (el.hasAttribute('aria-pressed') && !el._press)) return;
    el._press = true; const on = String(el.classList.contains('active') || el.classList.contains('on')); if (el.getAttribute('aria-pressed') !== on) el.setAttribute('aria-pressed', on);
  });
  // The right keys for what is typed: digits, a decimal point only where one is
  // used, and no spelling help in a search.
  every('input[type="number"]:not([inputmode])').forEach((el) => { el.inputMode = /\.|any/.test(el.step) || /weight|dist/.test(el.id) ? 'decimal' : 'numeric'; });
  every('input[type="search"]:not([enterkeyhint])').forEach((el) => {
    for (const [k, v] of [['enterkeyhint', 'search'], ['autocomplete', 'off'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['spellcheck', 'false']]) el.setAttribute(k, v);
  });
}
// Only over what is new. A clock that ticks adds nothing but text, and used to
// have the whole page gone through, five times a second in a workout.
const _fresh = new Set();
new MutationObserver((records) => {
  const first = !_fresh.size; let thumbs = _focusThumb && !_focusThumb.isConnected;
  for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1 && !/^(svg|path)$/.test(n.tagName)) {
    _fresh.add(n); thumbs ||= n.matches('.ex-thumb[data-f2]') || !!n.querySelector('.ex-thumb[data-f2]');
  }
  if (thumbs) _queueRefocus();       // the thumbnail that moves is looked for again when there are others
  if (first && _fresh.size) requestAnimationFrame(() => {
    const l = [..._fresh].filter((n) => n.isConnected); _fresh.clear();
    for (const n of l) { let p = n.parentElement; while (p && !l.includes(p)) p = p.parentElement; if (!p) _a11yPass(n); }
  });
}).observe(document.body, { childList: true, subtree: true });
// Tapping a number is to change it: what is there is selected, so typing 60 over
// 55 gives 60 and not 5560. After a tap iPhones put the caret in last, hence the wait.
document.addEventListener('focusin', (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement) || el.readOnly || !(el.type === 'number' || /^(decimal|numeric)$/.test(el.inputMode))) return;
  setTimeout(() => { if (document.activeElement !== el) return; try { el.select(); if (el.type === 'text') el.setSelectionRange(0, 9999); } catch { /* the caret is fine too */ } }, 0);
});
// A time on a number pad has no colon to press, so it is put in: 3100 → 31:00.
document.addEventListener('input', (e) => {
  const el = e.target; if (!el.matches?.('[data-mss]')) return;
  const d = el.value.replace(/\D/g, '').slice(0, 6);
  el.value = d.length < 3 ? d : d.length < 5 ? `${d.slice(0, -2)}:${d.slice(-2)}` : `${d.slice(0, -4)}:${d.slice(-4, -2)}:${d.slice(-2)}`;
}, true);
// Search, then look: scrolling the results puts the keyboard away.
document.addEventListener('touchmove', (e) => { const el = document.activeElement; if (el?.type === 'search' && e.target !== el) el.blur(); }, { passive: true });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.type === 'search') e.target.blur(); });
// An Enter that moved the focus must not press the button it moved to as well.
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && document.activeElement !== e.target) e.preventDefault(); });
window.skipToPage = () => { const h = document.querySelector('.page.active h1, .page.active h2, .page.active'); if (h) { h.tabIndex = -1; h.focus(); h.scrollIntoView({ block: 'nearest' }); } };
// Enter / Space on a patched element does what a click does.
document.addEventListener('keydown', (e) => {
  if ((e.key !== 'Enter' && e.key !== ' ') || e.defaultPrevented) return;
  const el = e.target;
  if (!(el instanceof HTMLElement) || NATIVE_CTRL.test(el.tagName) || !el.hasAttribute('onclick') || el.hasAttribute('onkeydown')) return;
  if (el.getAttribute('role') !== 'button' && el.getAttribute('role') !== 'checkbox' && el.tabIndex !== 0) return;
  e.preventDefault();
  el.click();
});

// ── BOOT ──
// Reset All re-runs boot(); one strip timer is enough.
let _stripTimer = null;
function _startStripTimer() { if (!_stripTimer) _stripTimer = setInterval(_updateStatsStrip, 30000); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) _updateStatsStrip(); });

function boot() {
  takeLink();
  startIconizer();                   // colour emoji → monochrome icons, app-wide (ui.js)
  startHolds();                      // hold-to-confirm buttons
  startSliders();                    // sliding tab indicators
  initGamifyCelebrations();
  if (!state.onboarded || !state.program) {
    renderOnboarding((start) => {
      currentPage = 'dashboard';
      startAt('dashboard');
      buildShell();
      _startStripTimer();
      if (_link) showLink(); else if (start === true) window.startToday();
    });
  } else {
    currentPage = pageFromHash();      // deep link / refresh restores the page
    startAt(currentPage);
    resumeTimer();
    buildShell();
    if (nowAt(_wasAt[0]) === currentPage && _wasAt[1] > 0) requestAnimationFrame(() => window.scrollTo(0, _wasAt[1]));
    _startStripTimer();
    resumeActiveWorkout();           // a reload mid-session picks the workout back up
    showLink();
  }
}

// The plan's week is looked at whenever the app is opened or a day begins. An
// installed app comes back from the background as it was left, so in the
// morning Today was still yesterday's.
let _day = localDateStr();
function newDay() {
  const far = noteWhere(), d = localDateStr(), moved = rollWeek() || far; if (d === _day && !moved) return; _day = d;
  if (state.onboarded && state.program && ['dashboard', 'workout', 'schedule'].includes(currentPage) && !document.body.classList.contains('session-active') && !document.querySelector('.modal-overlay')) window.refreshCurrentPage();
}
noteWhere(); rollWeek();
document.addEventListener('visibilitychange', () => { if (!document.hidden) newDay(); });
setInterval(newDay, 60000);

// ── A NEW VERSION ──
// It used to reload whatever was on screen, half-typed or not. Now it waits: at
// once if nothing has been touched, by itself after a while away, or when asked.
let _newer = false, _touched = false, _left = 0;
const busy = () => document.body.classList.contains('session-on') || layers().length || document.querySelector('#it-mini, .it-mini, #rt-mini, .rt-mini, #rt-run, .it-runcard')
  || [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]), textarea')].some((x) => x.offsetParent && x.value !== x.defaultValue && x.type !== 'range');
addEventListener('pointerdown', () => { _touched = true; }, { capture: true, passive: true });
addEventListener('keydown', () => { _touched = true; }, { capture: true });
document.addEventListener('click', (e) => { if (e.target.closest?.('.seg-btn, .st-chip')) setTimeout(() => _a11yPass(document.body), 0); });
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type !== 'forge-updated') return;
  e.ports[0]?.postMessage('ok');      // said, so the worker leaves this window alone
  _newer = true;
  if (!busy() && (!_touched || document.hidden)) { location.reload(); return; }
  if (!document.body.classList.contains('session-active')) toast('A new version is ready', { ms: 9000, action: { label: 'Reload', fn: () => location.reload() } });
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { _left = Date.now(); return; }
  if (_newer && Date.now() - _left > 60000 && !busy()) location.reload();
});

boot();
if (document.readyState === 'complete') setTimeout(loadCues, 800); else addEventListener('load', () => setTimeout(loadCues, 800));
// ── DEMOS FOR THE GYM ── once the app has settled, and whenever it is opened again.
window.keepAhead = () => { if (state.onboarded && !document.hidden) try { keepDemos(...weekIds()); } catch (e) { console.warn('[forge] demos', e); } };
setTimeout(window.keepAhead, 6000);
addEventListener('online', () => setTimeout(window.keepAhead, 2000));
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(window.keepAhead, 3000); });
guard();
// Anything opened over the page gets its entry in the history as it opens.
new MutationObserver(syncLayers).observe(document.body, { childList: true });
