// ════════════════════════════════════
//   Exercise Detail Modal  v2.4
//   Order: header → GIF → muscles →
//          cues → errors → video → ref
// ════════════════════════════════════

import { GIF_BASE, EXERCISE_GIFS, GIF_ATTRIBUTION } from '../data/exercise-gifs.js';
import { WG_BASE, WG_ATTRIBUTION, WG_ATTRIBUTION_URL, EXERCISE_ANIM } from '../data/exercise-anim.js';
import { EXERCISE_VIDEOS } from '../data/exercise-videos.js';
import { exerciseVideoHTML, mountExerciseVideo } from './exercise-video.js';
let disposeExerciseVideo = () => {};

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

// Reusable exercise preview. In the full (modal) variant, exercises matched to
// the Gym visual animation set show the real animated GIF — hotlinked at
// runtime from the licensed source repo (never redistributed here) with the
// static crossfade as an offline/error fallback. `variant:'thumb'` keeps the
// lightweight static preview so the 900-card library stays fast.
export function exPreviewHTML(ex, { variant = 'full' } = {}) {
  const cls = variant === 'thumb' ? 'ex-gif-wrap ex-gif-thumb' : 'ex-gif-wrap';
  const name = ex?.name || 'exercise';
  if (ex?.coached) return `<div class="${cls} ex-pattern-preview">${movementDiagram(ex)}</div>`;
  if (variant === 'thumb' && !ex?.imgKey && ex?.id && EXERCISE_ANIM[ex.id]) {
    const art = EXERCISE_ANIM[ex.id];
    return `<div class="${cls} wg-anim"><img class="wf" style="opacity:1" src="${WG_BASE}${art.slug}/frame-1.svg" alt="${name} — start position" loading="lazy" onerror="this.closest('.ex-gif-wrap').style.display='none'"></div>`;
  }
  // Prefer the openly-licensed workout-guide animation (CC BY-SA 4.0) when matched;
  // it errors → the licensed GIF or static crossfade shows as the next fallback.
  const wg = variant === 'full' && ex?.id ? EXERCISE_ANIM[ex.id] : null;
  // Photos and an animation both exist for most lifts: lead with the person,
  // and keep the drawing, which shows the path better, one tap away.
  if (wg && ex.imgKey) {
    return `<div class="ex-media" data-view="photo">
      <div class="ex-media-photo">${_staticPreview(ex, cls, name)}</div>
      <div class="ex-media-anim">${exPreviewHTML({ ...ex, imgKey: null, youtubeId: null }, { variant })}</div>
      <div class="seg ex-media-seg" role="group" aria-label="Demo type">
        <button class="seg-btn active" aria-pressed="true" onclick="exMediaView(this,'photo')">Photos</button>
        <button class="seg-btn" aria-pressed="false" onclick="exMediaView(this,'anim')">Animation</button>
      </div>
    </div>`;
  }
  if (wg) {
    const fallback = (EXERCISE_GIFS[ex.id] || ex.imgKey || ex.youtubeId) ? _staticPreview(ex, cls, name) : '';
    const paused = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    return `<div class="ex-demo-player ${paused ? 'is-paused' : 'is-playing'}">
      ${_wgAnim(ex, cls, name)}${fallback ? `<div class="ex-gif-fallback" style="display:none">${fallback}</div>` : ''}
      <div class="ex-demo-controls">
        <button class="btn btn-secondary btn-sm" onclick="exDemoToggle(this)" aria-label="${paused ? 'Play' : 'Pause'} exercise animation" aria-pressed="${paused}">${paused ? '▶ Play' : 'Ⅱ Pause'}</button>
        <label>Playback <select aria-label="Animation playback speed" onchange="exDemoSpeed(this)">
          <option value="2.4">Normal</option><option value="4.8">Slow</option>
        </select></label>
        <span class="ex-demo-status" role="status">${paused ? 'Paused' : 'Start → movement → return'}</span>
      </div>
    </div>`;
  }
  const gif = variant === 'full' && ex?.id ? EXERCISE_GIFS[ex.id] : null;
  if (gif) {
    const fallback = _staticPreview(ex, cls, name);
    return `
    <div class="${cls} ex-anim">
      <img src="${GIF_BASE}${gif}" alt="${name} — animated demo" loading="lazy"
           onerror="const w=this.closest('.ex-gif-wrap');const f=w.nextElementSibling;if(f&&f.classList.contains('ex-gif-fallback'))f.style.display='';w.remove()">
    </div>
    ${fallback ? `<div class="ex-gif-fallback" style="display:none">${fallback}</div>` : ''}`;
  }
  return _staticPreview(ex, cls, name);
}

window.exMediaView = (btn, view) => {
  btn.closest('.ex-media').dataset.view = view;
  btn.parentElement.querySelectorAll('.seg-btn').forEach((b) => { const on = b === btn; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
};

// ── INTERACTIVE TUTORIAL ─────────────────────────────────────────────────────
// Cues become a step-through walkthrough instead of a wall of bullets: one step
// at a time, with the animation frame for that phase of the lift alongside.
let _tut = { id: null, ex: null, steps: [], i: 0, frames: 0, slug: '' };

function tutHTML() {
  const { steps, i, frames, slug, ex } = _tut;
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
  // 774 exercises have written steps but no animation frames — they still have a
  // GIF or a still, so show that beside the steps rather than words alone.
  const visual = frames ? strip
    : (ex ? `<div class="tut-visual">${exPreviewHTML(ex, { variant: 'full' })}</div>` : '');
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
  if (!src) return '<span class="ex-thumb ex-thumb-none" aria-hidden="true"></span>';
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
    ex,
    steps: (ex.cues || []).filter(Boolean),
    i: 0,
    frames: wgAnim?.frames || 0,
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
      <div class="modal-sub">${[ex.muscle, ex.type && ex.type[0].toUpperCase() + ex.type.slice(1), ex.diff === 'beg' ? 'Beginner' : ex.diff === 'int' ? 'Intermediate' : 'Advanced', isCali ? 'Calisthenics' : ''].filter(Boolean).join(' · ')}</div>
    </div>
    <button class="modal-close" onclick="closeExModal()" aria-label="Close">✕</button>
  </div>

  <div class="modal-body">

    <!-- ── ANIMATED EXERCISE PREVIEW ─────── -->
    ${(ex.id && (EXERCISE_ANIM[ex.id] || EXERCISE_GIFS[ex.id])) || ex.imgKey || ex.img?.src || ex.coached ? `
    ${exPreviewHTML(ex)}
    <div class="ex-gif-source">${
      ex.coached ? 'No photo for this one yet: the figure shows the muscle it trains. Follow the steps below.' : ex.id && EXERCISE_ANIM[ex.id]
        ? `${ex.imgKey ? 'Photos: free-exercise-db · public domain. ' : ''}Animation <a href="${WG_ATTRIBUTION_URL}" target="_blank" rel="noopener" style="color:inherit">${WG_ATTRIBUTION} ↗</a>`
        : ex.id && EXERCISE_GIFS[ex.id] ? `Animation ${GIF_ATTRIBUTION}`
        : !ex.imgKey && ex.img?.credit ? imgCreditHTML(ex)
        : 'Images: free-exercise-db · public domain'
    }</div>
    ` : ''}

    <!-- ── MUSCLES TRAINED ─────────────── -->
    ${(primary.length || secondary.length || stabilizers.length) ? `
    <div class="sec-head" style="margin-bottom:12px">Muscles</div>
    <div style="margin-bottom:20px">
      <dl class="mus-list">${[['Primary', primary], ['Secondary', secondary], ['Stabilizers', stabilizers]].filter(([, l]) => l.length).map(([k, l]) => `<div><dt>${k}</dt><dd>${l.join(', ')}</dd></div>`).join('')}</dl>
    </div>
    ` : ''}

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
  const title = dialog.querySelector('.modal-head .display');
  if (title) { title.id = 'ex-modal-title'; dialog.setAttribute('aria-labelledby', 'ex-modal-title'); }
  overlay.addEventListener('keydown', _trapTab);
  document.body.appendChild(overlay);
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
  overlay.remove();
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
  ['plate-calc-modal',    () => window.closePlateCalc?.()],
  ['exercise-picker',     () => window.closeExercisePicker?.()],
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
