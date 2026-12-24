// ════════════════════════════════════
//   Exercise Detail Modal  v2.4
//   Order: header → GIF → muscles →
//          cues → errors → video → ref
// ════════════════════════════════════

import { exerciseBriefHTML, exerciseYoursHTML } from './session-view.js';
import { muscleFigure } from './analytics.js';
import { GIF_BASE, EXERCISE_GIFS, GIF_ATTRIBUTION } from '../data/exercise-gifs.js';
import { WG_BASE, WG_ATTRIBUTION, WG_ATTRIBUTION_URL, EXERCISE_ANIM } from '../data/exercise-anim.js';
import { EXERCISE_LOOPS, EXERCISE_CLIPS, EXERCISE_NEAR, LOOP_BASE, CLIP_BASE, LOOP_CREDIT, CLIP_CREDIT } from '../data/exercise-media.js';
import { exerciseVideoHTML, mountExerciseVideo } from './exercise-video.js';
let disposeExerciseVideo = () => {};

import { icon, leave } from './ui.js';
import { movementDiagram } from './movement-patterns.js';

const GIF_CDN = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

// Real photographs — 850x567, two frames per exercise (start and end of the
// movement), public domain, from the same free-exercise-db repo as the stills.
// 870 of the 1077 exercises have a pair. They were only ever used as a
// last-resort 42px thumbnail; as cover imagery they are the most photographic
// thing the app owns, so the hero treatments draw on them directly.
export function exPhotoURL(ex, frame = 0) {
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
export function demoPlayerHTML(kind, src, name) {
  return `<div class="ex-clip is-${kind}">
    <video data-src="${src}" muted loop playsinline preload="none" disablepictureinpicture
      aria-label="${name}: ${kind === 'clip' ? 'video of the lift' : 'animation'}, no sound" onclick="exClipToggle(this)"></video>
    <div class="ex-clip-bar">
      <button type="button" class="ex-clip-btn ex-clip-slow" aria-pressed="false" aria-label="Half speed" onclick="exClipSlow(this)">½×</button>
      <button type="button" class="ex-clip-btn ex-clip-play" aria-label="Pause" onclick="exClipToggle(this)">${icon('pause')}</button>
    </div>
    <p class="ex-clip-msg" role="status" hidden>This demo needs a connection the first time. After that it works offline.</p>
  </div>`;
}
const _clipLabel = (v) => {
  const b = v.closest('.ex-clip')?.querySelector('.ex-clip-play');
  if (b) { b.innerHTML = icon(v.paused ? 'ff-play' : 'pause'); b.setAttribute('aria-label', v.paused ? 'Play' : 'Pause'); }
};
export function startDemos(root) {
  root?.querySelectorAll('.ex-clip video').forEach((v) => {
    const shown = v.offsetParent !== null;
    if (!shown) { v.pause(); return; }
    if (!v.src) {
      ['play', 'pause'].forEach((e) => v.addEventListener(e, () => _clipLabel(v)));
      v.addEventListener('loadeddata', () => v.classList.add('is-ready'), { once: true });
      v.addEventListener('error', () => {
        const box = v.closest('.ex-clip');
        box.classList.add('is-failed');
        box.querySelector('.ex-clip-msg').hidden = false;
      });
      v.muted = true;                    // the attribute alone does not count in every browser
      v.preload = 'auto';
      v.src = v.dataset.src + '#t=0.01'; // iPhones draw no first frame without a time to show
    }
    if (_stillMotion()) _clipLabel(v);
    else v.play().catch(() => _clipLabel(v));   // Low Power Mode refuses autoplay: Play is there
  });
}
window.exClipToggle = (el) => {
  const box = el.closest('.ex-clip'), v = box.querySelector('video');
  if (box.classList.contains('is-failed')) {
    box.classList.remove('is-failed'); box.querySelector('.ex-clip-msg').hidden = true; v.load();
  }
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
  const id = ex?.id, name = ex?.name || 'exercise', cls = 'ex-gif-wrap', v = [];
  if (id && Object.hasOwn(EXERCISE_CLIPS, id)) v.push({ k: 'clip', label: 'Video', html: demoPlayerHTML('clip', `${CLIP_BASE}${EXERCISE_CLIPS[id].f}.mp4`, name), credit: demoCreditHTML(id, 'clip') });
  if (id && Object.hasOwn(EXERCISE_LOOPS, id)) v.push({ k: 'loop', label: 'Animation', html: demoPlayerHTML('loop', `${LOOP_BASE}${EXERCISE_LOOPS[id]}.mp4`, name), credit: demoCreditHTML(id, 'loop') });
  else if (id && !ex.coached && (EXERCISE_ANIM[id] || EXERCISE_GIFS[id])) v.push({ k: 'draw', label: 'Animation', html: drawnDemoHTML(ex), credit: EXERCISE_ANIM[id] ? `Animation: ${_link(WG_ATTRIBUTION_URL, WG_ATTRIBUTION)}` : `Animation ${GIF_ATTRIBUTION}` });
  // Nothing of its own: the closest movement, always with what is different.
  const near = !v.length && id && Object.hasOwn(EXERCISE_NEAR, id) ? EXERCISE_NEAR[id] : null;
  if (near) v.push({ k: 'loop', label: 'Animation', html: demoPlayerHTML('loop', `${LOOP_BASE}${near[0]}.mp4`, name) + `<p class="ex-near"><b>Closest match.</b> ${near[1]}</p>`, credit: demoCreditHTML(id, 'loop') });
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
    ${views.map((v) => `<div class="ex-media-view" data-k="${v.k}"${v === views[0] ? '' : ' hidden'}>${v.html}<div class="ex-gif-source">${v.credit}</div></div>`).join('')}
    ${views.length > 1 ? `<div class="seg ex-media-seg" role="group" aria-label="Demo type">
      ${views.map((v, i) => `<button class="seg-btn${i ? '' : ' active'}" aria-pressed="${!i}" onclick="exMediaView(this,'${v.k}')">${v.label}</button>`).join('')}
    </div>` : ''}
  </div>`;
}

window.exMediaView = (btn, view) => {
  const box = btn.closest('.ex-media');
  box.dataset.view = view;
  box.querySelectorAll('.ex-media-view').forEach((v) => { v.hidden = v.dataset.k !== view; });
  startDemos(box);
  btn.parentElement.querySelectorAll('.seg-btn').forEach((b) => { const on = b === btn; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
};

// ── INTERACTIVE TUTORIAL ─────────────────────────────────────────────────────
// Cues become a step-through walkthrough instead of a wall of bullets: one step
// at a time, with the animation frame for that phase of the lift alongside.
let _tut = { id: null, steps: [], i: 0, frames: 0, slug: '' };

function tutHTML() {
  const { steps, i, frames, slug } = _tut;
  if (!steps.length) return '';
  const last = i === steps.length - 1;
  // Map the current step onto a phase of the 3-frame animation.
  const frameIdx = frames ? Math.min(frames - 1, Math.floor((i / steps.length) * frames)) : -1;
  const strip = frames ? `
    <div class="tut-frames">
      ${Array.from({ length: frames }, (_, f) => `
        <div class="tut-frame ${f === frameIdx ? 'is-on' : ''}">
          <img src="${WG_BASE}${slug}/frame-${f + 1}.svg" alt="Phase ${f + 1}" loading="lazy">
          <span>${['Start', 'Middle', 'End'][f] || `Phase ${f + 1}`}</span>
        </div>`).join('')}
    </div>` : '';
  // With no frames to step through, the demo at the top of the page is the
  // picture for these steps; a second copy here only pushed them down.
  const visual = strip;
  return `
    <div class="tut-head">
      <span class="label">How to do it</span>
      <span class="tut-count">Step ${i + 1} / ${steps.length}</span>
    </div>
    ${visual}
    <div class="tut-step"><span class="tut-num">${i + 1}</span><p>${steps[i]}</p></div>
    <div class="tut-dots">
      ${steps.map((_, d) => `<button class="tut-dot ${d === i ? 'is-on' : ''} ${d < i ? 'is-done' : ''}" onclick="tutGo(${d})" aria-label="Step ${d + 1}"></button>`).join('')}
    </div>
    <div class="tut-nav">
      <button class="btn btn-secondary btn-sm" onclick="tutStep(-1)" ${i === 0 ? 'disabled' : ''}>◀ Back</button>
      <button class="btn btn-fire btn-sm" onclick="tutStep(1)">${last ? '✓ Got it' : 'Next ▶'}</button>
    </div>`;
}

function renderTut() {
  const el = document.getElementById('tut-body');
  if (el) el.innerHTML = tutHTML();
}
window.tutGo   = (i) => { _tut.i = Math.max(0, Math.min(_tut.steps.length - 1, i)); renderTut(); };
window.tutStep = (d) => {
  const next = _tut.i + d;
  if (next >= _tut.steps.length) { _tut.i = 0; renderTut(); return; }   // "Got it" loops back
  window.tutGo(next);
};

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
  if (ex.imgKey) src = `${GIF_CDN}/${ex.imgKey}/0.jpg`;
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
  else if (ex.imgKey) f2 = `${GIF_CDN}/${ex.imgKey}/1.jpg`;
  else if (!wg && !EXERCISE_GIFS[ex.id] && ex.img?.src2) f2 = _creditedSrc(ex, 1);
  return `<span class="ex-thumb${wg ? ' is-wg' : ex.imgKey ? ' is-photo' : ''}"${f2 ? ` data-f2="${f2}"` : ''}><img src="${src}" alt="" loading="lazy"
    onerror="this.closest('.ex-thumb')?.classList.add('ex-thumb-none');this.remove()"></span>`;
}

export function showExerciseModal(ex) {
  // Remove any existing modal
  disposeExerciseVideo();
  _wasOpen = !!document.getElementById('ex-modal');
  document.getElementById('ex-modal')?.remove();

  const mf          = ex.musclesFull || {};
  const primary     = mf.primary     || [];
  const secondary   = mf.secondary   || [];
  const stabilizers = mf.stabilizers || [];
  const isCali      = ex.tags?.includes('calisthenics');
  const wgAnim      = ex.id ? EXERCISE_ANIM[ex.id] : null;

  _tut = {
    id: ex.id,
    steps: (ex.cues || []).filter(Boolean),
    i: 0,
    // The older drawings only step in where there is no moving demo above.
    frames: demoFor(ex.id) ? 0 : wgAnim?.frames || 0,
    slug: wgAnim?.slug || '',
  };

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'ex-modal';

  overlay.innerHTML = `
<div class="modal" onclick="event.stopPropagation()">

  <!-- ── HEADER ────────────────────────── -->
  <div class="modal-head">
    <div style="flex:1;min-width:0">
      <h2 class="modal-title">${ex.name}</h2>
      <div class="modal-sub">${[ex.type && ex.type[0].toUpperCase() + ex.type.slice(1), ex.diff === 'beg' ? 'Beginner' : ex.diff === 'int' ? 'Intermediate' : 'Advanced', isCali ? 'Calisthenics' : ''].filter(Boolean).join(' · ')}</div>
    </div>
    <button class="modal-close" onclick="closeExModal()" aria-label="Close">✕</button>
  </div>

  <div class="modal-body">

    <!-- ── ANIMATED EXERCISE PREVIEW ─────── -->
    ${exPreviewHTML(ex)}
    ${document.body.classList.contains('session-on') && !document.body.classList.contains('session-active') ? `<button class="btn btn-secondary btn-lg w100 ex-toworkout" onclick="addToWorkout('${ex.id}')">Add to your workout</button>` : ''}

    <!-- ── MUSCLES TRAINED ─────────────── -->
    ${exerciseBriefHTML(ex, [['Primary', primary], ['Secondary', secondary], ['Stabilizers', stabilizers]])}
    ${exerciseYoursHTML(ex)}

    <!-- ── INTERACTIVE WALKTHROUGH ───── -->
    ${_tut.steps.length ? `
    <div class="tut card" id="tut-card"><div id="tut-body">${tutHTML()}</div></div>
    ` : _tut.frames ? `
    <div class="tut card">
      <div class="tut-head"><span class="label">How to do it</span></div>
      <div class="tut-frames">
        ${Array.from({ length: _tut.frames }, (_, f) => `
          <div class="tut-frame">
            <img src="${WG_BASE}${_tut.slug}/frame-${f + 1}.svg" alt="Phase ${f + 1}" loading="lazy">
            <span>${['Start', 'Middle', 'End'][f] || `Phase ${f + 1}`}</span>
          </div>`).join('')}
      </div>
      <div class="dim fs12 tc" style="margin-top:10px">Work through the positions above, then watch a tutorial below.</div>
    </div>
    ` : ''}

    <!-- ── COMMON MISTAKES ────────────── -->
    ${ex.commonErrors?.length ? `
    <div class="sec-head" style="margin-bottom:12px">Common mistakes</div>
    <div style="margin-bottom:20px">
      ${ex.commonErrors.map(err => `
        <div class="error-item">
          <span style="color:var(--danger);font-size:15px;margin-top:1px;flex-shrink:0">✗</span>
          <span>${err}</span>
        </div>
      `).join('')}
    </div>
    ` : ''}

    ${exerciseVideoHTML(ex)}

    <!-- ── EXRX REFERENCE ─────────────── -->
    ${ex.exrxSlug ? `
    <div>
      <a href="https://exrx.net/${ex.exrxSlug}" target="_blank" rel="noopener"
         style="display:inline-flex;align-items:center;gap:6px;font-family:var(--ff-mono);font-size:0.8rem;color:var(--steel);text-decoration:none;border:1px solid rgba(122,179,200,0.25);padding:6px 12px;border-radius:var(--r-sm);background:rgba(122,179,200,0.05);">
        Full guide on ExRx.net ↗
      </a>
    </div>
    ` : ''}

  </div>
</div>
  `;

  overlay.addEventListener('click', () => closeExModal());
  // Dialog semantics + keyboard: announce it as a modal dialog named by the
  // exercise, move focus into it, keep Tab inside it, and hand focus back to
  // whatever opened it on close. Opening one modal from another (a related
  // exercise) keeps the original opener and scroll state.
  if (!_wasOpen) {
    _opener = document.activeElement;
    _prevOverflow = document.body.style.overflow;
  }
  const dialog = overlay.querySelector('.modal');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  const title = dialog.querySelector('.modal-head .modal-title');
  if (title) { title.id = 'ex-modal-title'; dialog.setAttribute('aria-labelledby', 'ex-modal-title'); }
  overlay.addEventListener('keydown', _trapTab);
  document.body.appendChild(overlay);
  startDemos(overlay);
  disposeExerciseVideo = mountExerciseVideo(overlay, ex);
  document.body.style.overflow = 'hidden';
  overlay.querySelector('.modal-close')?.focus({ preventScroll: true });
}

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

export function closeExModal() {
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

export function loadVideo(youtubeId, exId) {
  const overlay = document.getElementById('ex-modal');
  if (!overlay) return;
  const previous = overlay.querySelector('.exercise-video');
  if (!previous) return;
  disposeExerciseVideo();
  const wrapper = document.createElement('div');
  wrapper.innerHTML = exerciseVideoHTML({id:exId, youtubeId});
  previous.replaceWith(wrapper.firstElementChild);
  disposeExerciseVideo = mountExerciseVideo(overlay, {id:exId, youtubeId});
}

// Attach to window
window.closeExModal = closeExModal;
window.loadVideo    = loadVideo;

// ESC closes the topmost dialog. Only the exercise modal listened before, so
// the picker, plate calculator, import, create-exercise and HIIT dialogs could
// only be dismissed by finding their close button or the backdrop.
const ESC_CLOSERS = [
  ['ex-modal',            () => closeExModal()],
  ['adjust-modal',        () => window.closeAdjustToday?.()],
  ['plate-calc-modal',    () => window.closePlateCalc?.()],
  ['create-ex-modal',     () => window.libCloseCreate?.()],
  ['import-modal',        () => window.closeImportDialog?.()],
];
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  for (const [id, close] of ESC_CLOSERS) {
    if (document.getElementById(id)) { e.preventDefault(); close(); return; }
  }
  if (document.querySelector('#hiit-modal-overlay.open')) { e.preventDefault(); window.hiitModalClose?.(); }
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
