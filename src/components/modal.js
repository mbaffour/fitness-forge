// ════════════════════════════════════
//   The exercise page
//   The demo, the weight to use, then How to, Instead or Yours
// ════════════════════════════════════

import { photoFrame } from '../data/photos.js';
import { loadedHold } from '../engine/overload.js';
import { kindRowHTML } from './fun.js';
import { kindSay, exerciseBriefHTML, exerciseYoursHTML, exFacts, equipText, perHand, setsShort, lastOf } from './session-view.js';
import { muscleFigure } from './analytics.js';
import { GIF_BASE, EXERCISE_GIFS, GIF_ATTRIBUTION } from '../data/exercise-gifs.js';
import { WG_BASE, WG_ATTRIBUTION, WG_ATTRIBUTION_URL, EXERCISE_ANIM } from '../data/exercise-anim.js';
import { EXERCISE_LOOPS, EXERCISE_CLIPS, EXERCISE_NEAR, LOOP_BASE, CLIP_BASE, LOOP_CREDIT, CLIP_CREDIT } from '../data/exercise-media.js';
import { exerciseVideoHTML, mountExerciseVideo } from './exercise-video.js';
let disposeExerciseVideo = () => {};

import { icon, leave, sheet, toast, pullable, dayWord } from './ui.js';
import { cue } from './feedback.js';
import { exHurtHTML } from './hurts.js';
import { state, schemeNow, save, savePlan, saveWorkoutAs, deleteSavedWorkout, ownedToday, formatWeight } from '../store.js';
import { EXERCISES, isStretch, isStrengthExercise, isTimedMove, cuesMissing, cardioOf } from '../data/exercises.js';
import { opensAt } from './active-workout.js';
import { placeOf, repsAt, harder, easier } from '../engine/ladders.js';
import { altsFor } from '../engine/session-fit.js';
import { movementDiagram } from './movement-patterns.js';

const attr = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/[<>]/g, '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const GIF_CDN = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

// Real photographs — 850x567, two frames per exercise (start and end of the
// movement), public domain, from the same free-exercise-db repo as the stills.
// 870 of the 1077 exercises have a pair. They were only ever used as a
// last-resort 42px thumbnail; as cover imagery they are the most photographic
// thing the app owns, so the hero treatments draw on them directly.
export function exPhotoURL(ex, frame = photoFrame(ex?.imgKey)) {
  return ex?.imgKey ? `${GIF_CDN}/${ex.imgKey}/${frame}.jpg` : '';
}

// An image that carries its own source and credit (wger, CC BY-SA). Kept out
// of exPhotoURL on purpose: covers are decorative and have nowhere to show a
// credit, which CC BY-SA requires wherever the image is used.
const _creditedSrc = (ex, frame = 0) => (frame ? ex?.img?.src2 : ex?.img?.src) || '';
export function imgCreditHTML(ex) {
  const c = ex?.img?.credit;
  if (!c) return '';
  return `Image © ${c.author} · <a href="${c.licenceUrl}" target="_blank" rel="noopener" style="color:inherit">${c.licence}</a>
    · <a href="${c.page}" target="_blank" rel="noopener" style="color:inherit">wger.de ↗</a>`;
}

// Openly-licensed 3-frame animated illustration (workout-guide, CC BY-SA 4.0).
// Cycles frame-1→2→3 via the `wgFlip` keyframe. Hotlinked at runtime (never
// vendored); on error the wrap is removed so the next fallback shows.
function _wgAnim(ex, cls, name) {
  const wg = EXERCISE_ANIM[ex.id];
  if (!wg) return '';
  const frames = [1, 2, 3].slice(0, wg.frames || 3).map((i) =>
    `<img class="wf wf${i}" src="${WG_BASE}${wg.slug}/frame-${i}.svg" alt="${name} — frame ${i}" loading="lazy"
       onerror="exDemoFailed(this)">`
  ).join('');
  return `<div class="${cls} wg-anim wg-f${wg.frames || 3}">${frames}</div>`;
}

// Static preview: crossfaded free-exercise-db frames (public domain) when the
// exercise has an `imgKey`; else its YouTube demo thumbnail. '' when neither.
function _staticPreview(ex, cls, name) {
  if (!ex?.imgKey && ex?.img?.src) {
    const b = _creditedSrc(ex, 1);
    return `
    <div class="${cls}${b ? '' : ' is-single'}">
      <img class="frame-0" src="${_creditedSrc(ex)}"
           onerror="this.closest('.ex-gif-wrap').style.display='none'"
           alt="${name} — demonstration" loading="lazy">
      ${b ? `<img class="frame-1" src="${b}" onerror="this.style.display='none'" alt="${name} — second position" loading="lazy">` : ''}
    </div>`;
  }
  if (ex?.imgKey) {
    return `
    <div class="${cls}">
      <img class="frame-0" src="${GIF_CDN}/${ex.imgKey}/0.jpg"
           onerror="this.closest('.ex-gif-wrap').style.display='none'"
           alt="${name} — start position" loading="lazy">
      <img class="frame-1" src="${GIF_CDN}/${ex.imgKey}/1.jpg"
           onerror="this.style.display='none'"
           alt="${name} — end position" loading="lazy">
    </div>`;
  }
  if (ex?.youtubeId) {
    return `
    <div class="${cls}">
      <img src="https://img.youtube.com/vi/${ex.youtubeId}/hqdefault.jpg"
           onerror="this.closest('.ex-gif-wrap').style.display='none'"
           alt="${name} — demo" loading="lazy">
    </div>`;
  }
  return '';
}

// ── MOVING DEMOS ─────────────────────────────────────────────────────────────
// Two kinds of short, silent, looping video, both served from this site:
//   clip — a real person doing the lift (wger, CC BY-SA)
//   loop — a drawn figure with the working muscles lit (Open Exercises, CC BY)
// They are <video>, not GIFs, so they can be paused and slowed down.
const _stillMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
export const demoFor = (id) => (id && Object.hasOwn(EXERCISE_CLIPS, id) ? { kind: 'clip', src: `${CLIP_BASE}${EXERCISE_CLIPS[id].f}.mp4` }
  : id && Object.hasOwn(EXERCISE_LOOPS, id) ? { kind: 'loop', src: `${LOOP_BASE}${EXERCISE_LOOPS[id]}.mp4` } : null);
export const hasMotion = (id) => !!(demoFor(id) || EXERCISE_ANIM[id] || EXERCISE_NEAR[id]);

// `preload="none"` and no src yet: a view that is never opened costs nothing.
// startDemos() fills the src in when its view is on screen.
// `still`: the photo its row in the list already showed, so there is a picture at once.
export function demoPlayerHTML(kind, src, name, still = '', m = '') {
  return `<div class="ex-clip is-${kind}">
    ${m ? `<span class="ex-clip-mus" aria-hidden="true">${muscleFigure(m)}</span>` : ''}${still ? `<img class="ex-clip-still" src="${still}" alt="" onerror="this.remove()">` : ''}
    <video data-src="${src}" muted loop playsinline preload="none" disablepictureinpicture
      aria-label="${name}: ${kind === 'clip' ? 'video of the lift' : 'animation'}, no sound" onclick="exClipToggle(this)"></video>
    <div class="ex-clip-bar">
      <button type="button" class="ex-clip-btn ex-clip-slow" aria-pressed="false" aria-label="Half speed" onclick="exClipSlow(this)">½×</button>
      <button type="button" class="ex-clip-btn ex-clip-play" aria-label="Pause" onclick="exClipToggle(this)">${icon('pause')}</button>
    </div>
    <p class="ex-clip-msg" role="status" hidden></p>
  </div>`;
}
const _clipLabel = (v) => {
  const b = v.closest('.ex-clip')?.querySelector('.ex-clip-play');
  if (b) { b.innerHTML = icon(v.paused ? 'ff-play' : 'pause'); b.setAttribute('aria-label', v.paused ? 'Play' : 'Pause'); }
};
// ── A WEAK CONNECTION ──
// Nothing is ever just an empty box: the photo is there at once, the wait is
// said, and a video that is slow or does not come gives way to the drawing,
// which is an eighth of its size. What someone picked themselves stays.
const SLOW = { say: 1200, next: 4000, long: 12000 };
const _say = (box, t = '') => { const m = box?.querySelector('.ex-clip-msg'); if (m) { m.textContent = t; m.hidden = !t; } };
const _note = (box, t = '') => { const m = box?.querySelector('.ex-media-note'); if (m) { m.textContent = t; m.hidden = !t; } };
const _giveWay = (v, t) => {
  const box = v.closest('.ex-media'), at = v.closest('.ex-media-view'), to = box?.querySelector('.ex-media-view[data-k="loop"]');
  if (!to || to === at || box.dataset.chosen || at.hidden || to.querySelector('.is-failed')) return false;
  _view(box, 'loop'); _note(box, t); return true;
};
function _watch(v) {
  const box = v.closest('.ex-clip'), what = box.classList.contains('is-clip') ? 'video' : 'animation', on = () => v.isConnected && !v.classList.contains('is-ready') && !box.classList.contains('is-failed');
  clearTimeout(v._t1); clearTimeout(v._t2); clearTimeout(v._t3);
  v._t1 = setTimeout(() => on() && _say(box, `Loading the ${what}…`), SLOW.say);
  v._t2 = setTimeout(() => on() && _giveWay(v, 'The video is slow to arrive, so this is the drawing.'), SLOW.next);
  v._t3 = setTimeout(() => on() && _say(box, 'Slow connection. It plays as soon as it is here. The steps are below.'), SLOW.long);
}
const _again = (box) => { const v = box.querySelector('video'); box.classList.remove('is-failed'); _say(box); v.load(); _watch(v); return v; };
addEventListener('online', () => document.querySelectorAll('.ex-clip.is-failed').forEach((box) => { const v = _again(box); if (v.offsetParent && !_stillMotion()) v.play().catch(() => _clipLabel(v)); }));

// The drawings for the workouts coming up, fetched before someone is in a
// basement with no signal: the loops for the week, the photos for the next one.
// The service worker keeps them. One at a time, and it stops at the first that fails.
let _keeping = false;
export async function keepDemos(ids, next = ids.length) {
  if (_keeping || state.settings?.demos === false || !('caches' in window) || !navigator.serviceWorker?.controller || navigator.onLine === false || navigator.connection?.saveData) return;
  _keeping = true;
  try {
    const media = await caches.open('media-v1'), photos = await caches.open('photos-v1');
    for (const [i, id] of [...new Set(ids)].slice(0, 60).entries()) {
      while (document.querySelector('.ex-clip video:not(.is-ready)[src]')?.offsetParent) await new Promise((r) => setTimeout(r, 1500));   // what is being looked at goes first
      const f = Object.hasOwn(EXERCISE_LOOPS, id) ? EXERCISE_LOOPS[id] : Object.hasOwn(EXERCISE_NEAR, id) ? EXERCISE_NEAR[id][0] : '', url = f ? new URL(`${LOOP_BASE}${f}.mp4`, location.href).href : '';
      if (url && !await media.match(url)) { const r = await fetch(url, { signal: AbortSignal.timeout?.(20000) }); if (!r.ok) return; await r.arrayBuffer(); }
      const pic = i < next ? exPhotoURL(EXERCISES[id]) : '';
      if (pic && !await photos.match(pic) && !await new Promise((done) => { const im = new Image(); im.onload = () => done(true); im.onerror = () => done(false); im.src = pic; })) return;
    }
  } catch { /* no line: the next time the app is opened */ } finally { _keeping = false; }
}

export function startDemos(root) {
  root?.querySelectorAll('.ex-clip video').forEach((v) => {
    const shown = v.offsetParent !== null;
    if (!shown) { v.pause(); return; }
    if (!v.src) {
      ['play', 'pause'].forEach((e) => v.addEventListener(e, () => _clipLabel(v)));
      v.addEventListener('loadeddata', () => { v.classList.add('is-ready'); const box = v.closest('.ex-clip'); box.classList.remove('is-failed'); box.classList.add('is-in'); _say(box); if (box.classList.contains('is-clip')) _note(box.closest('.ex-media')); });
      v.addEventListener('error', () => {
        const box = v.closest('.ex-clip');
        box.classList.add('is-failed'); v.classList.remove('is-ready');
        _say(box, `No connection for the ${box.classList.contains('is-clip') ? 'video' : 'animation'}. The steps are below.`);
        _clipLabel(v);
        if (box.classList.contains('is-loop')) _note(box.closest('.ex-media'));   // said once is enough
        _giveWay(v, 'No connection for the video, so this is the drawing.');
      });
      v.muted = true;                    // the attribute alone does not count in every browser
      v.preload = 'auto';
      v.src = v.dataset.src + '#t=0.01'; // iPhones draw no first frame without a time to show
      _watch(v);
    }
    if (_stillMotion()) _clipLabel(v);
    else v.play().catch(() => _clipLabel(v));   // Low Power Mode refuses autoplay: Play is there
  });
}
window.exClipToggle = (el) => {
  const box = el.closest('.ex-clip'), v = box.querySelector('video');
  if (box.classList.contains('is-failed')) _again(box);
  if (v.paused) v.play().catch(() => {}); else v.pause();
};
window.exClipSlow = (btn) => {
  const v = btn.closest('.ex-clip').querySelector('video');
  const on = btn.getAttribute('aria-pressed') !== 'true';
  v.playbackRate = v.defaultPlaybackRate = on ? 0.5 : 1;
  btn.setAttribute('aria-pressed', String(on));
};

const _link = (href, text) => `<a href="${href}" target="_blank" rel="noopener" style="color:inherit">${text} ↗</a>`;
export function demoCreditHTML(id, kind) {
  if (kind === 'loop') return _link(LOOP_CREDIT.url, LOOP_CREDIT.text);
  const c = EXERCISE_CLIPS[id];
  return `Video: ${_link(`https://wger.de/en/exercise/${c.x}/view/`, `${c.by} / wger`)} · ${_link(CLIP_CREDIT.licenceUrl, CLIP_CREDIT.licence)}, trimmed`;
}

// Every view an exercise has, best first. Motion teaches a lift better than a
// still, so the exercise page opens on it; the photos are one tap away.
function mediaViews(ex) {
  const still = exPhotoURL(ex), m = ex?.groups?.[0] || 'core', id = ex?.id, name = ex?.name || 'exercise', cls = 'ex-gif-wrap', v = [];
  if (id && Object.hasOwn(EXERCISE_CLIPS, id)) v.push({ k: 'clip', label: 'Video', html: demoPlayerHTML('clip', `${CLIP_BASE}${EXERCISE_CLIPS[id].f}.mp4`, name, still, m), credit: demoCreditHTML(id, 'clip') });
  if (id && Object.hasOwn(EXERCISE_LOOPS, id)) v.push({ k: 'loop', label: 'Animation', html: demoPlayerHTML('loop', `${LOOP_BASE}${EXERCISE_LOOPS[id]}.mp4`, name, still, m), credit: demoCreditHTML(id, 'loop') });
  else if (id && !ex.coached && (EXERCISE_ANIM[id] || EXERCISE_GIFS[id])) v.push({ k: 'draw', label: 'Animation', html: drawnDemoHTML(ex), credit: EXERCISE_ANIM[id] ? `Animation: ${_link(WG_ATTRIBUTION_URL, WG_ATTRIBUTION)}` : `Animation ${GIF_ATTRIBUTION}` });
  // Nothing of its own: the closest movement, always with what is different.
  const near = !v.length && id && Object.hasOwn(EXERCISE_NEAR, id) ? EXERCISE_NEAR[id] : null;
  if (near) v.push({ k: 'loop', label: 'Animation', html: demoPlayerHTML('loop', `${LOOP_BASE}${near[0]}.mp4`, name, still, m) + `<p class="ex-near"><b>Closest match.</b> ${near[1]}</p>`, credit: demoCreditHTML(id, 'loop') });
  if (ex?.imgKey) v.push({ k: 'photo', label: 'Photos', html: _staticPreview(ex, cls, name), credit: 'Photos: free-exercise-db · public domain' });
  else if (ex?.img?.src) v.push({ k: 'photo', label: ex.img.src2 ? 'Photos' : 'Photo', html: _staticPreview(ex, cls, name), credit: imgCreditHTML(ex) });
  return v;
}

// Older drawings, for movements the loops do not cover: the workout-guide
// illustration (CC BY-SA 4.0), else the licensed GIF.
function drawnDemoHTML(ex) {
  const cls = 'ex-gif-wrap', name = ex.name || 'exercise';
  if (EXERCISE_ANIM[ex.id]) {
    const paused = _stillMotion();
    return `<div class="ex-demo-player ${paused ? 'is-paused' : 'is-playing'}">
      ${_wgAnim(ex, cls, name)}
      <div class="ex-demo-controls">
        <button class="btn btn-secondary btn-sm" onclick="exDemoToggle(this)" aria-label="${paused ? 'Play' : 'Pause'} exercise animation" aria-pressed="${paused}">${paused ? '▶ Play' : 'Ⅱ Pause'}</button>
        <label>Playback <select aria-label="Animation playback speed" onchange="exDemoSpeed(this)">
          <option value="2.4">Normal</option><option value="4.8">Slow</option>
        </select></label>
        <span class="ex-demo-status" role="status">${paused ? 'Paused' : 'Start → movement → return'}</span>
      </div>
    </div>`;
  }
  return `<div class="${cls} ex-anim"><img src="${GIF_BASE}${EXERCISE_GIFS[ex.id]}" alt="${name} — animated demo" loading="lazy" onerror="this.closest('.ex-gif-wrap').remove()"></div>`;
}

// `full` is the exercise page: every view behind one switch, with the credit
// for the view on screen. `thumb` is one light still for lists.
export function exPreviewHTML(ex, { variant = 'full' } = {}) {
  const name = ex?.name || 'exercise';
  if (variant === 'thumb') {
    const cls = 'ex-gif-wrap ex-gif-thumb';
    if (ex?.coached) return `<div class="${cls} ex-pattern-preview">${movementDiagram(ex)}</div>`;
    if (!ex?.imgKey && ex?.id && EXERCISE_ANIM[ex.id]) return `<div class="${cls} wg-anim"><img class="wf" style="opacity:1" src="${WG_BASE}${EXERCISE_ANIM[ex.id].slug}/frame-1.svg" alt="${name} — start position" loading="lazy" onerror="this.closest('.ex-gif-wrap').style.display='none'"></div>`;
    return _staticPreview(ex, cls, name);
  }
  const views = mediaViews(ex);
  if (!views.length) {
    return ex?.coached ? `<div class="ex-gif-wrap ex-pattern-preview">${movementDiagram(ex)}</div>
      <div class="ex-gif-source">No demo for this one yet: the figure shows the muscle it trains. Follow the steps below.</div>` : _staticPreview(ex, 'ex-gif-wrap', name);
  }
  return `<div class="ex-media" data-view="${views[0].k}">
    <p class="ex-media-note" role="status" hidden></p>
    ${views.map((v) => `<div class="ex-media-view" data-k="${v.k}"${v === views[0] ? '' : ' hidden'}>${v.html}<div class="ex-gif-source">${v.credit}</div></div>`).join('')}
    ${views.length > 1 ? `<div class="seg ex-media-seg" role="group" aria-label="Demo type">
      ${views.map((v, i) => `<button class="seg-btn${i ? '' : ' active'}" data-k="${v.k}" aria-pressed="${!i}" onclick="exMediaView(this,'${v.k}')">${v.label}</button>`).join('')}
    </div>` : ''}
  </div>`;
}

window.exMediaView = (btn, view) => { const box = btn.closest('.ex-media'); box.dataset.chosen = '1'; _note(box); _view(box, view); };
function _view(box, view) {
  box.dataset.view = view;
  box.querySelectorAll('.ex-media-view').forEach((v) => { v.hidden = v.dataset.k !== view; });
  startDemos(box);
  box.querySelectorAll('.ex-media-seg .seg-btn').forEach((b) => { const on = b.dataset.k === view; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
}

// Compact still thumbnail for list rows — one image, no animation loop, so a
// long list stays cheap. Prefers the workout-guide frame (the 157 wg_ exercises
// have no imgKey, so a static-only thumb would be blank for them), then the GIF
// poster, then the free-exercise-db still.
export function exThumbHTML(ex) {
  if (!ex?.id) return '';
  if (ex.coached) return `<span class="ex-thumb is-pattern">${movementDiagram(ex, true)}</span>`;
  // A real photograph first: it reads at 50px and shows the kit. The line
  // drawings and GIFs follow for movements that have no photo.
  const wg = ex.imgKey ? null : EXERCISE_ANIM[ex.id];
  let src = '';
  if (ex.imgKey) src = exPhotoURL(ex);
  else if (wg) src = `${WG_BASE}${wg.slug}/frame-1.svg`;
  else if (EXERCISE_GIFS[ex.id]) src = `${GIF_BASE}${EXERCISE_GIFS[ex.id]}`;
  else if (ex.img?.src) src = _creditedSrc(ex);
  if (!src) return `<span class="ex-thumb is-mus" aria-hidden="true">${muscleFigure(ex.groups?.[0] || 'core')}</span>`;
  // The URL of a SECOND frame, if the movement has one — workout-guide ships
  // three frames per animation, free-exercise-db two photos (start and end).
  // It is not loaded here: hovering 153 rows' worth of second frames would add
  // roughly 10 MB. main.js fetches it on hover and crossfades.
  let f2 = '';
  if (wg && wg.frames > 1) f2 = `${WG_BASE}${wg.slug}/frame-2.svg`;
  else if (ex.imgKey) f2 = exPhotoURL(ex, 1 - photoFrame(ex.imgKey));
  else if (!wg && !EXERCISE_GIFS[ex.id] && ex.img?.src2) f2 = _creditedSrc(ex, 1);
  return `<span data-m="${ex.groups?.[0] || 'core'}" class="ex-thumb${wg ? ' is-wg' : ex.imgKey ? ' is-photo' : ''}"${f2 ? ` data-f2="${f2}"` : ''}><img src="${src}" alt="" loading="lazy"
    onerror="exThumbGone(this)"></span>`;
}
// No picture without a line: the muscle it trains, drawn here, instead of a gap.
window.exThumbGone = (img) => { const t = img.closest('.ex-thumb'); if (!t) return; delete t.dataset.f2; t.className = 'ex-thumb is-mus'; t.setAttribute('aria-hidden', 'true'); t.innerHTML = muscleFigure(t.dataset.m); };

// ── THE EXERCISE PAGE ───────────────────────────────────────────────────────
// Three questions someone has in front of a rack: how do I do this, what else
// would do, and what did I do last time. Each is a tab, so
// each answer is on the first screen.
const TABS = [['how', 'How to'], ['alt', 'Instead'], ['you', 'Yours']];
let _tab = 'how', _trail = [];   // _trail: the exercises this one was opened from
const ex_ = (id) => (Object.hasOwn(EXERCISES, id) ? { id, ...EXERCISES[id] } : null);
const _liveOn = () => document.body.classList.contains('session-on');
const _day = () => (_liveOn() ? [] : window.todayIds?.() || []);

// What to load, from what was logged; or what to start with.
const _repsFor = (id, ex) => (placeOf(id) && !ex.requires?.length ? repsAt(id) : isTimedMove(id) ? '30–45s' : ex.type === 'isolation' ? '12–15' : '8–12');
function numsHTML(id) {
  const ex = ex_(id); if (!ex) return '';
  const cell = (k, v, note = '') => `<div><span>${k}</span><b>${v}</b>${note ? `<small>${note}</small>` : ''}</div>`, out = [];
  const last = lastOf(id);
  if (last) out.push(cell('Last time', setsShort(id, last.sets), dayWord(last.date)));
  if (!last && cardioOf(id)) out.push(cell('To start', '10 min'));
  const lift = isStrengthExercise(ex), scheme = schemeNow();
  if (lift && isTimedMove(id) && !(last && loadedHold(id))) { if (!last) out.push(cell('To start', '3 × 30–45 seconds')); }
  else if (lift && !(last && scheme === 'none')) {
    // One of today's is asked for as today asks for it, so the page and the list agree.
    const t = _liveOn() ? null : window.todayEx?.(id), r = String(t?.e.reps || _repsFor(id, ex)), q = opensAt(t?.e || { id, reps: r }, t?.ctx) || {}, w = q.help || q.band ? (q.cold ? '' : kindSay(q)) : q.w > 0 ? `${q.added ? '+' : ''}${formatWeight(q.w)}` : '';
    out.push(cell(last ? 'Next time' : 'To start', w ? `${w}${last ? ` × ${q.reps}${q.hold ? 's' : ''}` : ''}` : `${last ? q.reps : r} reps`, [w && perHand(ex) ? 'each hand' : '', !last && w ? `${r} reps` : ''].filter(Boolean).join(', ')));
  }
  return out.length ? `<div class="ex-nums">${out.join('')}</div>` : '';
}

function stepsHTML(ex) {
  const l = (ex.cues || []).filter(Boolean);
  if (l.length) return `<ol class="ex-steps" id="ex-steps">${l.map((t) => `<li>${t}</li>`).join('')}</ol>`;
  return `<p class="dim ex-nosteps" id="ex-steps">${cuesMissing(ex.id) ? 'The written steps need a connection the first time.' : ex.custom ? 'No steps yet. Write your own under Yours.' : `No written steps for this one. ${mediaViews(ex).length ? 'Follow the demo above' : 'See the video below'}.`}</p>`;
}
// What the plan says to mind, for one of today's.
const hintHTML = (id) => { const h = window.todayEx?.(id)?.hint; return h ? `<p class="ex-mind"><b>Mind this:</b> ${attr(h)}</p>` : ''; };
// On a desktop the muscles go under the demo, where there is room.
const wide = () => matchMedia('(min-width: 1000px)').matches;
const howHTML = (ex, named) => `${hintHTML(ex.id)}${stepsHTML(ex)}
  ${ex.commonErrors?.length ? `<h3 class="brief-h">Common mistakes</h3><ul class="ex-errs">${ex.commonErrors.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
  ${exerciseVideoHTML(ex)}
  ${wide() ? '' : exerciseBriefHTML(ex, named)}
  ${ex.exrxSlug ? `<a class="set-link ex-ref" href="https://exrx.net/${ex.exrxSlug}" target="_blank" rel="noopener">Full guide on ExRx.net ↗</a>` : ''}`;

// ── INSTEAD ──
const HOW = { down: 'Easier', up: 'Harder', same: 'Same movement', close: 'Close to it', muscle: 'Same muscle', cardio: '' };
const _alts = (id) => {
  const inUse = new Set(_liveOn() ? window.workoutIds?.() || [] : _day()), level = state.profile?.level || 'intermediate', own = ownedToday();
  const here = altsFor(id, { owned: own, level, used: inUse }), far = here.length ? [] : altsFor(id, { level, used: inUse });
  // On a ladder, the one below and the one above come first.
  const step = [['down', easier(id, { owned: own, skip: [...inUse] })], ['up', harder(id, { owned: own, skip: [...inUse] })]].filter((x) => x[1]).map(([how, to]) => ({ id: to, how }));
  const l = [...step, ...(here.length || step.length ? here : far).filter((a) => !step.some((s) => s.id === a.id))].slice(0, 6);
  return { l, far: !here.length && !step.length && far.length > 0, step: step.length > 0 };
};
// Where a tap on one of them would put it: the workout under way, today's
// session, or nowhere, in which case it only opens.
const _place = (id) => (_liveOn() ? (window.inWorkout?.(id) ? 'live' : '') : _day().includes(id) ? 'today' : '');
function altHTML(id) {
  const { l, far, step } = _alts(id), at = _place(id);
  if (!l.length) return '<p class="dim ex-nosteps">Nothing else in the library does the same job.</p><button class="set-link" onclick="closeExModal(true);navigate(\'library\')">Search the library</button>';
  return `<p class="ex-say">${far ? 'With the equipment you have there is nothing close. These need more:' : at === 'live' ? `${step ? 'Easier and harder first, then the closest.' : 'The closest first.'} Swap puts it in the workout you are doing.` : at === 'today' ? `${step ? 'Easier and harder first, then the closest' : 'The closest first'}, with the equipment you have. A swap here is for today only.` : `${step ? 'Easier and harder first, then the closest' : 'The closest first'}, with the equipment you have.`}</p>
  <div class="ex-list">${l.map((a) => { const e = ex_(a.id), last = lastOf(a.id); return `<div class="pick-row"><button class="pl-ex-open" onclick="openExDetail('${a.id}', '${id}')">${exThumbHTML(e)}<span class="ex-row-main"><span class="ex-row-name">${e.name}</span><span class="ex-row-sub">${[HOW[a.how], equipText(a.id)].filter(Boolean).join(' · ')}</span>${last ? `<span class="ex-row-sub">Last ${setsShort(a.id, last.sets)}</span>` : ''}</span></button>${at ? `<button class="btn btn-secondary ex-use" aria-label="Swap in ${attr(e.name)}" onclick="exUse('${id}','${a.id}')">Swap</button>` : `<span class="ex-go">${icon('chevron-right')}</span>`}</div>`; }).join('')}</div>`;
}
window.exUse = (from, to) => {
  const at = _place(from); if (!at) return;
  window.closeExModal(true);
  if (at === 'live') window.swapInWorkout(from, to); else window.todaySwap(from, to);
};

// ── WHAT CAN BE DONE WITH IT ──
function footHTML(id) {
  const from = _trail.at(-1), pick = window.pickState?.(id);
  if (pick) return `<button class="btn btn-fire btn-lg w100" onclick="closeExModal(true);pickOne('${id}')">${pick}</button>`;
  if (from && _place(from) && !_place(id)) return `<button class="btn btn-fire btn-lg w100" id="ex-swap" onclick="exUse('${from}','${id}')">Do this instead</button>`;
  if (_liveOn()) return window.inWorkout?.(id) ? '' : `<button class="btn btn-fire btn-lg w100 ex-toworkout" onclick="addToWorkout('${id}');exFoot()">Add to your workout</button>`;
  if (_day().includes(id) || !['library', 'stations'].some((p) => document.getElementById(`page-${p}`)?.classList.contains('active'))) return '';
  const ex = ex_(id), go = isStrengthExercise(ex) || isStretch(ex);
  return `<div class="ex-foot2">${go ? `<button class="btn btn-secondary btn-lg" onclick="exSave('${id}')">Save to…</button><button class="btn btn-fire btn-lg" onclick="exStart('${id}')">Start with this</button>` : `<button class="btn btn-secondary btn-lg" onclick="exSave('${id}')">Save to…</button>`}</div>`;
}
window.exFoot = () => { const o = document.getElementById('ex-modal'), f = o?.querySelector('.sheet-foot'); if (!f) return; const h = footHTML(o.dataset.ex); f.innerHTML = h; f.hidden = !h; };
window.exStart = (id) => {
  const ex = ex_(id); if (!ex) return; window.closeExModal(true);
  const st = isStretch(ex), timed = isTimedMove(id);
  if (st) { window.stretchRun(`one-${id}`, ex.name, [{ id, sets: '2', reps: '30s' }]); return; }
  window.startActiveWorkout(`one-${Date.now()}`, ex.name, [{ id, name: ex.name, sets: cardioOf(id) ? '1' : st ? '2' : '3', reps: cardioOf(id) ? '10 min' : st || timed ? '30–45s' : _repsFor(id, ex), muscle: ex.muscle || '' }], st ? 'mobility' : 'strength');
};
// Into a saved workout, a day of a plan of their own, or a new workout.
window.exSave = (id) => {
  const ex = ex_(id); if (!ex) return;
  const row = (name, note, call, has) => `<button class="ex-row" onclick="${call}"${has ? ' disabled' : ''}><span class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${has ? 'Already in it' : note}</span></span>${has ? '' : `<span class="ex-go">${icon('plus')}</span>`}</button>`, n = (l) => `${l.length} exercise${l.length === 1 ? '' : 's'}`, has = (l) => l.some((e) => e.id === id);
  sheet({ id: 'ex-save', title: 'Save to', body: `<div class="ex-list">${row('New workout', 'Starts with this one', `exSaveTo('${id}','new')`)}${state.savedWorkouts.map((w) => row(attr(w.name), n(w.exercises), `exSaveTo('${id}','w',${Number(w.id)})`, has(w.exercises))).join('')}</div>
    ${state.myPlans.map((p) => `<h3 class="brief-h">${attr(p.name)}</h3><div class="ex-list">${p.days.map((d, i) => row(attr(d.label), n(d.exercises), `exSaveTo('${id}','${p.id}',${i})`, has(d.exercises))).join('')}</div>`).join('')}` });
};
window.exSaveTo = (id, to, at) => {
  const ex = ex_(id); if (!ex) return; const e = { id, sets: 3, reps: _repsFor(id, ex) }; let name, undo;
  if (to === 'new') { const w = saveWorkoutAs(`${ex.name} and more`, [e]); if (!w) return toast('Not saved: storage is full', { type: 'danger' }); name = w.name; undo = () => deleteSavedWorkout(w.id); }
  else {
    const w = to === 'w' ? state.savedWorkouts.find((x) => x.id === at) : state.myPlans.find((x) => x.id === to), l = to === 'w' ? w?.exercises : w?.days[at]?.exercises; if (!l) return;
    if (l.length >= (to === 'w' ? 30 : 20)) return toast('That one is full');
    const keep = () => (to === 'w' ? save() : savePlan(w)), was = l.length; l.push(e); keep(); name = to === 'w' ? w.name : w.days[at].label;
    undo = () => { const y = to === 'w' ? state.savedWorkouts.find((x) => x.id === at) : state.myPlans.find((x) => x.id === to), q = to === 'w' ? y?.exercises : y?.days[at]?.exercises; if (q?.length > was && q.at(-1).id === id) { q.pop(); if (to === 'w') save(); else savePlan(y); } };
  }
  cue('select'); window.closeSheet('ex-save'); toast(`Saved to ${attr(name)}`, { action: { label: 'Undo', fn: undo } });
};

const _named = (ex) => { const m = ex.musclesFull || {}; return [['Primary', m.primary || []], ['Secondary', m.secondary || []], ['Stabilizers', m.stabilizers || []]]; };
const youHTML = (ex) => `${exerciseYoursHTML(ex) || '<p class="dim ex-nosteps">Nothing logged yet.</p>'}${kindRowHTML(ex.id)}${state.prs?.[ex.id]?.weight > 0 && ex.requires?.length ? `<button class="btn btn-secondary w100 ex-max" onclick="maxOpen('${ex.id}')">What could I lift for other reps?</button>` : ''}${ex.custom ? `<h3 class="brief-h">Made by you</h3><div class="ex-foot2"><button class="btn btn-secondary" onclick="ownEdit('${ex.id}')">Edit it</button><button class="btn btn-secondary" onclick="ownDelete('${ex.id}')">Delete it</button></div>` : ''}`;
const _panel = (k, ex) => (k === 'how' ? howHTML(ex, _named(ex)) : k === 'alt' ? altHTML(ex.id) : youHTML(ex));

window.exTab = (k, focus = false) => {
  const o = document.getElementById('ex-modal'), ex = o && ex_(o.dataset.ex); if (!ex || !TABS.some(([t]) => t === k)) return;
  const moved = _tab !== k; _tab = k; o.querySelector('.ex-page').dataset.tab = k;
  o.querySelectorAll('.ex-tabs [role=tab]').forEach((b) => { const on = b.dataset.t === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
  o.querySelectorAll('.ex-panel').forEach((q) => { q.hidden = q.dataset.t !== k; if (!q.hidden && !q.dataset.in) { q.dataset.in = '1'; q.innerHTML = _panel(k, ex); if (k === 'how') _video(o, ex); } });
  startDemos(o); if (moved) o.querySelector('.modal-body').scrollTop = 0;
};

// The player is another site's, so it is only fetched when it comes into view.
function _video(overlay, ex) {
  disposeExerciseVideo(); const box = overlay.querySelector('.exercise-video'); let stop = () => {};
  if (!box) { disposeExerciseVideo = () => {}; return; }
  const on = () => { io?.disconnect(); stop = mountExerciseVideo(overlay, ex); };
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) on(); }, { root: overlay.querySelector('.modal-body') }) : null;
  if (io) io.observe(box.querySelector('.exercise-video-stage')); else on();
  disposeExerciseVideo = () => { io?.disconnect(); stop(); };
}

// The written steps came after the page was opened.
export function refreshSteps(id) {
  const o = document.getElementById('ex-modal'), ex = ex_(id), el = o?.querySelector('#ex-steps'); if (o?.dataset.ex !== id || !ex || !el) return;
  el.outerHTML = stepsHTML(ex);
}

// `from`: the exercise it is shown as an alternative to, to go back to.
export function showExerciseModal(ex, { from = null, tab = 'how' } = {}) {
  disposeExerciseVideo();
  const old = document.getElementById('ex-modal'); _wasOpen = !!old;
  _trail = from && old ? (from === old.dataset.ex ? [..._trail, from] : _trail) : [];
  old?.remove(); _tab = tab;
  const back = ex_(_trail.at(-1)), own = !!ex_(ex.id);
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'ex-modal'; overlay.dataset.ex = ex.id || '';
  const foot = own ? footHTML(ex.id) : '', tabs = own ? TABS : TABS.slice(0, 1);
  overlay.innerHTML = `
<div class="modal sheet ex-page" role="dialog" aria-modal="true" aria-labelledby="ex-modal-title">
  <div class="modal-head">
    ${back ? `<button class="modal-close ex-back" onclick="exBack()" aria-label="Back to ${attr(back.name)}">${icon('chevron-left')}</button>` : ''}
    <div class="ex-title"><h2 class="modal-title" id="ex-modal-title">${ex.name}</h2><div class="modal-sub">${exFacts(ex.id) || ex.muscle || ''}</div></div>
    <button class="modal-close" onclick="closeExModal(true)" aria-label="Close">✕</button>
  </div>
  <div class="ex-tabs" role="tablist" aria-label="About this exercise"${tabs.length < 2 ? ' hidden' : ''}>${tabs.map(([k, l]) => `<button role="tab" id="ex-t-${k}" data-t="${k}" aria-controls="ex-p-${k}" onclick="exTab('${k}')">${l}</button>`).join('')}</div>
  <div class="modal-body">
    <div class="ex-demo">${exPreviewHTML(ex)}${wide() ? exerciseBriefHTML(ex, _named(ex)) : ''}</div>
    <div class="ex-info">
      ${own ? `<div id="ex-hurt">${exHurtHTML(ex.id)}</div>${numsHTML(ex.id)}` : ''}
      ${tabs.map(([k]) => `<div class="ex-panel" role="tabpanel" id="ex-p-${k}" data-t="${k}" aria-labelledby="ex-t-${k}" hidden></div>`).join('')}
    </div>
  </div>
  <div class="sheet-foot"${foot ? '' : ' hidden'}>${foot}</div>
</div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeExModal(true); });
  // Opening one exercise from another keeps the first opener and scroll state.
  if (!_wasOpen) { _opener = document.activeElement; _prevOverflow = document.body.style.overflow; }
  overlay.addEventListener('keydown', _trapTab);
  overlay.querySelector('.ex-tabs').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key], i = tabs.findIndex(([k]) => k === _tab); if (d) { e.preventDefault(); window.exTab(tabs[(i + d + tabs.length) % tabs.length][0], true); } });
  overlay._close = () => closeExModal(true); pullable(overlay);
  document.body.appendChild(overlay);
  if (own) window.exTab(TABS.some(([k]) => k === tab) ? tab : 'how');
  else { const q = overlay.querySelector('.ex-panel'); q.hidden = false; q.innerHTML = howHTML(ex, _named(ex)); _video(overlay, ex); }
  startDemos(overlay);
  document.body.style.overflow = 'hidden';
  overlay.querySelector(back ? '.ex-back' : '.ex-title + .modal-close').focus({ preventScroll: true });
}
window.exBack = () => {
  const to = ex_(_trail.at(-1)); if (!to) return closeExModal(true);
  const rest = _trail.slice(0, -1); showExerciseModal(to, { tab: 'alt' }); _trail = rest;
  if (rest.length) { const b = ex_(rest.at(-1)), h = document.querySelector('#ex-modal .modal-head'); h.insertAdjacentHTML('afterbegin', `<button class="modal-close ex-back" onclick="exBack()" aria-label="Back to ${attr(b.name)}">${icon('chevron-left')}</button>`); window.exFoot(); }
};

let _opener = null;
let _prevOverflow = '';
let _wasOpen = false;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

function _trapTab(e) {
  if (e.key !== 'Tab') return;
  const items = [...e.currentTarget.querySelectorAll(FOCUSABLE)].filter(el => el.getClientRects().length);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

// Back and Escape go to the exercise this one was opened from; the ✕ closes it all.
export function closeExModal(all = false) {
  if (!all && _trail.length) return window.exBack();
  _trail = [];
  const overlay = document.getElementById('ex-modal');
  if (!overlay) return;
  disposeExerciseVideo();
  disposeExerciseVideo = () => {};
  overlay.querySelectorAll('video').forEach((v) => v.pause());
  leave(overlay);
  document.body.style.overflow = _prevOverflow;
  // The opener can be gone if the page re-rendered underneath; then there is
  // nothing sensible to return to.
  if (_opener?.isConnected) _opener.focus({ preventScroll: true });
  _opener = null;
}

// Attach to window
window.closeExModal = closeExModal;

// ESC closes the topmost dialog. Only the exercise modal listened before, so
// the picker, plate calculator, import, create-exercise and HIIT dialogs could
// only be dismissed by finding their close button or the backdrop.
const ESC_CLOSERS = [
  ['ex-modal',            () => closeExModal()],
  ['adjust-modal',        () => window.closeAdjustToday?.()],
  ['plate-calc-modal',    () => window.closePlateCalc?.()],
  ['import-modal',        () => window.closeImportDialog?.()],
];
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  for (const [id, close] of ESC_CLOSERS) {
    if (document.getElementById(id)) { e.preventDefault(); close(); return; }
  }
});

// Playback controls affect only their own exercise illustration.
window.exDemoToggle = button => {
  const player = button.closest('.ex-demo-player');
  const paused = !player.classList.contains('is-paused');
  player.classList.toggle('is-paused', paused);
  player.classList.toggle('is-playing', !paused);
  button.textContent = paused ? '▶ Play' : 'Ⅱ Pause';
  button.setAttribute('aria-pressed', String(paused));
  button.setAttribute('aria-label', `${paused ? 'Play' : 'Pause'} exercise animation`);
  player.querySelector('.ex-demo-status').textContent = paused ? 'Paused' : 'Start → movement → return';
};
window.exDemoSpeed = select => {
  select.closest('.ex-demo-player').style.setProperty('--demo-cycle', `${select.value}s`);
};
window.exDemoFailed = img => {
  const wrap = img.closest('.ex-gif-wrap');
  if (!wrap) return;
  const fallback = wrap.nextElementSibling;
  if (fallback?.classList.contains('ex-gif-fallback')) fallback.style.display = '';
  const player = wrap.closest('.ex-demo-player');
  if (player) {
    player.querySelector('.ex-demo-controls')?.remove();
    if (!fallback) player.insertAdjacentHTML('beforeend', '<div class="pg-note">Illustration unavailable. Use the written steps and video tutorial below.</div>');
  }
  wrap.remove();
};
