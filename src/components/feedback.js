// ═══════════════════════════════════════════
//   FITNESS FORGE — Audio + Haptic Feedback
//   One shared cue() for every timer transition,
//   set completion, countdown tick, and PR.
//   Respects Settings → Sound / Haptics toggles.
//   Zero dependencies: WebAudio + navigator.vibrate.
// ═══════════════════════════════════════════

import { state } from '../store.js';

let _ctx = null;
function ctx() {
  if (_ctx) return _ctx;
  try { _ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { _ctx = null; }
  return _ctx;
}

// Browsers only let audio start from a user gesture. Celebrations fire a beat
// AFTER the tap that caused them (the save settles, then XP is worked out), so
// a context created then is born suspended and every celebration played into
// silence. Unlock on the first touch — and on every touch after, because iOS
// suspends the context again whenever the app is backgrounded.
function unlockAudio() {
  const c = ctx();
  if (!c) return;
  try {
    // After a lock or a call Safari says "interrupted", not "suspended".
    if (c.state !== 'running') c.resume()?.catch?.(() => {});
    const b = c.createBuffer(1, 1, 22050);
    const src = c.createBufferSource();
    src.buffer = b; src.connect(c.destination); src.start(0);
    // Speech needs its own first tap on iPhones.
    if (!_spoke && setting('voice') && 'speechSynthesis' in window) { _spoke = true; speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); }
  } catch { /* unsupported — sound simply stays off */ }
}
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'touchend', 'keydown']) {
    window.addEventListener(ev, unlockAudio, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && _ctx && _ctx.state !== 'running') _ctx.resume()?.catch?.(() => {}); });
}

const soundOn  = () => state.settings?.sound   !== false;
const hapticOn = () => state.settings?.haptics !== false;

// Alarm settings, each read through its default. `flash` is on by default on
// iPhones, where nothing can vibrate when a timer ends.
let _spoke = false;
const DEFAULTS = { volume: 80, alarm: 'anvil', repeat: 'once', countdown: true, voice: false, flash: null, ringSilent: false, hapticLevel: 'normal', see: false };
const OPTIONS = { alarm: ['anvil', 'bell', 'digital', 'whistle', 'gong', 'chime'], repeat: ['once', 'three', 'until'], hapticLevel: ['normal', 'strong'] };
export function setting(k) {
  const v = state.settings?.[k], d = k === 'flash' ? IOS : DEFAULTS[k];
  if (k === 'volume') return Number.isFinite(+v) && v !== null && v !== '' && v !== undefined ? Math.min(100, Math.max(0, +v)) : d;
  if (OPTIONS[k]) return OPTIONS[k].includes(v) ? v : d;
  return typeof v === 'boolean' ? v : d;
}
// Ringing with the silent switch on is something only Safari offers, and it can
// stop whatever music is playing, so it is asked for, never assumed.
export const canRingSilent = () => typeof navigator !== 'undefined' && 'audioSession' in navigator;
export function applyAudioSettings() {
  try { if (canRingSilent()) navigator.audioSession.type = setting('ringSilent') ? 'playback' : 'auto'; } catch { /* older Safari */ }
  if (_bus) { _bus.gain.value = 0.9 * level(); _loud.gain.value = 1.7 * level(); }
}
const level = () => setting('volume') / 80;     // 80 is the level everything was mixed at

// ── SYNTH ──────────────────────────────────────────────────────────────────
// Everything is synthesised: no audio files, so it works offline and costs
// nothing to load. A compressor on the master bus keeps stacked layers (an
// anvil strike over a fanfare) from clipping on phone speakers.
let _bus = null, _loud = null;   // taps and celebrations; timers and alarms, which have to carry across a gym
let _dest = null, _at = 0;       // where and when the next voices go: see into()
function bus() {
  const c = ctx();
  if (!c) return null;
  if (c.state !== 'running') { try { c.resume()?.catch?.(() => {}); } catch { /* the next touch tries again */ } }
  if (!_bus) {
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
    _bus = c.createGain(); _loud = c.createGain();
    // A limiter last: a loud alarm should be loud, not broken up.
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    _bus.connect(comp); comp.connect(lim); _loud.connect(lim); lim.connect(c.destination);
    applyAudioSettings();
  }
  return _dest || _bus;
}

// One oscillator voice with an attack/decay envelope, optional pitch glide and
// low-pass filter.
function voice({ freq, start = 0, dur = 0.2, vol = 0.2, type = 'sine', attack = 0.004, glide = null, lp = null }) {
  const c = ctx(), out = bus();
  if (!c || !out) return;
  const t = c.currentTime + _at + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glide) osc.frequency.exponentialRampToValueAtTime(glide, t + dur);
  let node = osc;
  if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; osc.connect(f); node = f; }
  node.connect(g); g.connect(out);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.start(t); osc.stop(t + dur + 0.02);
}

// Filtered white noise — the hiss of a strike, the rush of a flame.
function noise({ start = 0, dur = 0.2, vol = 0.15, type = 'bandpass', freq = 2000, freqEnd = null, q = 1 }) {
  const c = ctx(), out = bus();
  if (!c || !out) return;
  const t = c.currentTime + _at + start;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(out);
  src.start(t); src.stop(t + dur + 0.02);
}

// Hammer on an anvil: inharmonic partials (a struck metal bar rings at
// roughly 1 : 2.76 : 5.40 : 8.93) with fast, uneven decay, over a bright
// transient of noise.
function anvil(start = 0, vol = 0.32, pitch = 1) {
  const base = 523 * pitch;
  [[1, 1.0, 0.9], [2.76, 0.55, 0.55], [5.40, 0.35, 0.32], [8.93, 0.2, 0.18]].forEach(([m, v, d]) =>
    voice({ freq: base * m, start, dur: d, vol: vol * v, attack: 0.002 }));
  noise({ start, dur: 0.05, vol: vol * 0.7, type: 'highpass', freq: 3500 });
}

// A bell: near-harmonic partials with a long tail.
function bell(freq, start = 0, vol = 0.18, dur = 1.1) {
  [[1, 1], [2, 0.45], [2.4, 0.3], [3, 0.2], [4.2, 0.12]].forEach(([m, v]) =>
    voice({ freq: freq * m, start, dur: dur / Math.sqrt(m), vol: vol * v, attack: 0.003 }));
}

const N = (semi) => 440 * Math.pow(2, (semi - 9) / 12);     // semitones from C4 → Hz
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];       // C major pentatonic

// ── ALARMS ─────────────────────────────────────────────────────────────────
// The end of a rest or a timer. Six that are easy to tell apart, all with most
// of their energy between 1 and 4 kHz, where a phone speaker is loudest and an
// ear most awake. `gain` levels them by measurement; `len` is when one is over.
export const ALARMS = {
  anvil:   { name: 'Anvil',       gain: 0.75, len: 1.5, play: () => [1, 1.12, 1.34].forEach((p, i) => anvil(i * 0.26, 0.5, p * 1.5)) },
  bell:    { name: 'Boxing bell', gain: 0.8, len: 1.7, play: () => [0, 0.24, 0.48].forEach((t) => { [[1, 0.9], [2.01, 0.6], [2.74, 0.7], [4.1, 0.4], [5.6, 0.25]].forEach(([m, v]) => voice({ freq: 1180 * m, start: t, dur: 1.15 / Math.sqrt(m), vol: 0.26 * v, attack: 0.002 })); noise({ start: t, dur: 0.03, vol: 0.2, type: 'highpass', freq: 4000 }); }) },
  digital: { name: 'Digital',     gain: 1.5, len: 1.6, play: () => [0, 0.8].forEach((g) => [0, 0.12, 0.24, 0.36].forEach((t) => voice({ freq: 2093, start: g + t, dur: 0.075, vol: 0.3, type: 'square', lp: 6500 }))) },
  whistle: { name: 'Whistle',     gain: 2.2, len: 1.3, play: () => [[0, 0.18], [0.28, 0.7]].forEach(([t, d]) => { for (let k = 0; k < d / 0.028; k++) voice({ freq: k % 2 ? 2780 : 3040, start: t + k * 0.028, dur: 0.045, vol: 0.26, type: 'triangle', attack: 0.006 }); noise({ start: t, dur: d, vol: 0.06, type: 'bandpass', freq: 3000, q: 3 }); }) },
  gong:    { name: 'Gong',        gain: 0.75, len: 3.0, play: () => { [[1, 1], [1.48, 0.7], [2.11, 0.65], [2.9, 0.6], [4.3, 0.5], [6.2, 0.35]].forEach(([m, v]) => voice({ freq: 196 * m, dur: 3.2 / Math.sqrt(m), vol: 0.34 * v, attack: 0.012 })); noise({ dur: 0.5, vol: 0.12, type: 'bandpass', freq: 900, freqEnd: 300, q: 0.8 }); } },
  chime:   { name: 'Chime',       gain: 1.0, len: 1.8, play: () => [19, 24, 28, 31].forEach((s, i) => { voice({ freq: N(s), start: i * 0.15, dur: 0.9, vol: 0.3 }); voice({ freq: N(s) * 3.9, start: i * 0.15, dur: 0.16, vol: 0.12 }); }) },
};
// The cues a timer lives by. They go to the loud side of the mix.
const TIMER_CUES = new Set(['tick', 'go', 'rest', 'transition', 'alarm']);

// Sound signatures per cue type.
const SOUNDS = {
  alarm:      () => ALARMS[setting('alarm')].play(),
  // Three pips and then the change: higher and longer to go, lower to rest.
  tick:       () => voice({ freq: 988, dur: 0.07, vol: 0.2, type: 'triangle' }),
  go:         () => { voice({ freq: 1568, dur: 0.34, vol: 0.26, type: 'triangle' }); voice({ freq: 2349, dur: 0.3, vol: 0.1 }); },
  rest:       () => { voice({ freq: 1047, dur: 0.14, vol: 0.26, type: 'triangle' }); voice({ freq: 784, start: 0.15, dur: 0.3, vol: 0.26, type: 'triangle' }); },
  transition: () => { voice({ freq: 784, dur: 0.12, vol: 0.28 }); voice({ freq: 1046, start: 0.13, dur: 0.16, vol: 0.28 }); },
  // A set landing is a light clink on the anvil.
  setDone:    () => anvil(0, 0.14, 1.6),
  pr:         () => { anvil(0, 0.28, 1.2); bell(N(12), 0.12, 0.16); bell(N(19), 0.26, 0.16); bell(N(24), 0.40, 0.2, 1.4); },
  finish:     () => { anvil(0, 0.22, 1); [N(12), N(16), N(19), N(24)].forEach((f, i) => voice({ freq: f, start: 0.15 + i * 0.09, dur: 0.5, vol: 0.12, type: 'triangle' })); },
  // ── v3.67: a card turned over, and three dice coming to rest ──
  deal:       () => { noise({ dur: 0.09, vol: 0.16, freq: 5200, freqEnd: 1800, q: 0.8 }); voice({ freq: 240, start: 0.07, dur: 0.04, vol: 0.12 }); },
  pad0:       () => voice({ freq: 330, dur: 0.28, vol: 0.24, type: 'triangle' }),
  pad1:       () => voice({ freq: 415, dur: 0.28, vol: 0.24, type: 'triangle' }),
  pad2:       () => voice({ freq: 494, dur: 0.28, vol: 0.24, type: 'triangle' }),
  pad3:       () => voice({ freq: 659, dur: 0.28, vol: 0.22, type: 'triangle' }),
  roll:       () => [0, 0.09, 0.16, 0.27, 0.33, 0.42].forEach((t, i) => voice({ freq: 1500 - i * 130, start: t, dur: 0.03, vol: 0.12, type: 'triangle' })),
  // ── v3.29 ──
  select:     () => voice({ freq: 1200, dur: 0.03, vol: 0.10 }),
  warmup:     () => voice({ freq: 560, dur: 0.05, vol: 0.14 }),
  error:      () => { voice({ freq: 220, dur: 0.09, vol: 0.2, type: 'square', lp: 900 }); voice({ freq: 165, start: 0.09, dur: 0.13, vol: 0.2, type: 'square', lp: 700 }); },
  start:      () => { voice({ freq: 392, dur: 0.10, vol: 0.25 }); voice({ freq: 523, start: 0.10, dur: 0.10, vol: 0.25 }); voice({ freq: 784, start: 0.20, dur: 0.22, vol: 0.25 }); },
  milestone:  () => { bell(N(16), 0, 0.14); bell(N(19), 0.1, 0.14); bell(N(24), 0.2, 0.18, 1.3); },
  achievement:() => { bell(N(12), 0, 0.12); bell(N(16), 0.1, 0.12); bell(N(19), 0.2, 0.12); bell(N(24), 0.3, 0.18, 1.4); },
  // ── v3.39: Forge Rank ──
  // XP ticking in: a soft two-note coin, quiet enough to hear on every save.
  xp:         () => { voice({ freq: N(28), dur: 0.07, vol: 0.07, type: 'triangle' }); voice({ freq: N(35), start: 0.06, dur: 0.12, vol: 0.07, type: 'triangle' }); },
  // Quest complete: a proper coin, then a sparkle.
  quest:      () => { voice({ freq: N(23), dur: 0.08, vol: 0.13, type: 'square', lp: 4000 }); voice({ freq: N(28), start: 0.08, dur: 0.32, vol: 0.13, type: 'square', lp: 4000 });
                      bell(N(40), 0.16, 0.05, 0.6); },
  // Badge: a bell run that climbs higher the better the tier.
  badge1:     () => { bell(N(12), 0, 0.14); bell(N(19), 0.12, 0.16, 1.3); },
  badge2:     () => { bell(N(12), 0, 0.13); bell(N(16), 0.1, 0.13); bell(N(19), 0.2, 0.16, 1.3); },
  badge3:     () => { anvil(0, 0.18, 1.3); [0, 4, 7, 12].forEach((s, i) => bell(N(12 + s), 0.1 + i * 0.1, 0.13, 1.2)); noise({ start: 0.1, dur: 0.9, vol: 0.03, type: 'highpass', freq: 7000 }); },
  badge4:     () => { anvil(0, 0.22, 1.2); [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => bell(N(12 + s), 0.1 + i * 0.08, 0.12, 1.3)); noise({ start: 0.1, dur: 1.4, vol: 0.04, type: 'highpass', freq: 7000 }); },
  // Level up: two hammer blows, a low boom, then the fanfare.
  levelUp:    () => {
    anvil(0, 0.34, 1); anvil(0.34, 0.36, 1.12);
    voice({ freq: 110, start: 0.34, dur: 0.7, vol: 0.32, glide: 45 });
    noise({ start: 0.3, dur: 0.8, vol: 0.05, type: 'lowpass', freq: 3000, freqEnd: 300 });
    [0, 4, 7, 12, 16].forEach((s, i) => voice({ freq: N(12 + s), start: 0.62 + i * 0.075, dur: 0.6, vol: 0.11, type: 'sawtooth', lp: 2600 }));
    [12, 16, 19, 24].forEach((s) => voice({ freq: N(s), start: 1.0, dur: 1.4, vol: 0.07, type: 'triangle' }));
    bell(N(36), 1.0, 0.06, 1.6);
  },
  // New rank: the same, bigger — three blows and a fuller final chord.
  rankUp:     () => {
    SOUNDS.levelUp();
    anvil(0.68, 0.36, 1.25);
    [0, 7, 12, 16, 19, 24].forEach((s) => voice({ freq: N(s), start: 1.2, dur: 2.0, vol: 0.06, type: 'sawtooth', lp: 1800 }));
    noise({ start: 1.1, dur: 1.8, vol: 0.035, type: 'highpass', freq: 6000 });
  },
  // Streak milestone: a flame catching, then two bells.
  streak:     () => { noise({ dur: 0.7, vol: 0.12, type: 'lowpass', freq: 250, freqEnd: 4000, q: 0.7 }); bell(N(19), 0.35, 0.14); bell(N(24), 0.5, 0.18, 1.4); },
  // Freeze used: glassy, cold, falling.
  freeze:     () => { [40, 36, 31, 28].forEach((s, i) => voice({ freq: N(s), start: i * 0.07, dur: 0.35, vol: 0.06 })); noise({ dur: 0.25, vol: 0.04, type: 'highpass', freq: 8000 }); },
  weekly:     () => { anvil(0, 0.2, 1.1); [PENTA[2], PENTA[4], PENTA[5]].forEach((s, i) => bell(N(12 + s), 0.1 + i * 0.1, 0.13)); },
};

// ── HAPTICS ────────────────────────────────────────────────────────────────
// navigator.vibrate on Android. iPhones have no vibration API at all — but
// Safari (iOS 18+) plays the system tick when an <input switch> toggles, so a
// hidden switch is clicked once per pulse. Pulse lengths cannot be shaped
// there; the rhythm of the pattern still comes through.
const IOS = typeof navigator !== 'undefined' && /iP(hone|ad|od)/.test(navigator.userAgent || '')
  || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let _switch = null;
function iosTick() {
  try {
    if (!_switch) {
      _switch = document.createElement('label');
      _switch.setAttribute('aria-hidden', 'true');
      _switch.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
      const inp = document.createElement('input');
      inp.type = 'checkbox'; inp.setAttribute('switch', ''); inp.tabIndex = -1;
      _switch.appendChild(inp);
      document.body.appendChild(_switch);
    }
    _switch.click();
  } catch { /* nothing to do */ }
}
function buzz(pattern) {
  if (setting('hapticLevel') === 'strong') pattern = pattern.map((ms, i) => (i % 2 ? ms : Math.round(ms * 1.8 + 15)));
  if (typeof navigator.vibrate === 'function') { try { navigator.vibrate(pattern); } catch {} return; }
  if (!IOS) return;
  let t = 0;
  pattern.forEach((ms, i) => { if (i % 2 === 0) setTimeout(iosTick, t); t += ms; });
}

// Haptic patterns per cue type (ms on/off).
const HAPTICS = {
  alarm:      [180, 90, 180, 90, 420],
  tick:       [15],
  go:         [90],
  rest:       [45],
  transition: [60, 40, 60],
  setDone:    [25],
  pr:         [120, 50, 120, 50, 220],
  finish:     [120, 60, 120],
  // ── v3.29 ──
  // Distinct shapes, not just different lengths — you should be able to tell
  // these apart in a pocket without looking. A warm-up feels lighter than a
  // working set; an error is one blunt buzz; a milestone climbs.
  deal:       [10],
  roll:       [8, 60, 8, 50, 12, 70, 18],
  select:     [8],
  notch:      [5],                              // a finger passing a bar: felt, never heard
  warmup:     [12],
  error:      [70, 40, 70],
  start:      [50, 40, 50, 40, 140],
  milestone:  [40, 30, 40, 30, 160],
  achievement:[100, 40, 60, 40, 60, 40, 240],
  // ── v3.39 ──
  xp:         [10],
  quest:      [20, 60, 40],
  badge1:     [30, 60, 90],
  badge2:     [30, 50, 30, 50, 110],
  badge3:     [60, 50, 30, 40, 30, 40, 160],
  badge4:     [80, 50, 30, 40, 30, 40, 30, 40, 260],
  levelUp:    [35, 300, 45, 220, 400],          // two hammer blows, then the boom
  rankUp:     [35, 300, 45, 300, 55, 200, 600],
  streak:     [15, 25, 20, 25, 25, 25, 140],    // a flame catching
  freeze:     [8, 40, 8, 40, 8],
  weekly:     [40, 60, 40, 60, 120],
};

// Fire a feedback cue. Safe to call anywhere; no-ops when muted/unsupported.
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// Play a sound into `out`, `sec` from now.
function into(out, sec, type) {
  _dest = out; _at = sec;
  if (type === 'alarm') { const g = ctx().createGain(); g.gain.value = ALARMS[setting('alarm')].gain; g.connect(out); _dest = g; }
  try { SOUNDS[type](); } catch { /* sound is never worth an error */ }
  _dest = null; _at = 0;
}
export function cue(type) {
  if (type === 'tick' && !setting('countdown')) return;
  const timer = TIMER_CUES.has(type);
  // Already queued on the audio clock while the app is in the background.
  if (soundOn() && own(SOUNDS, type) && !(timer && _queue && document.hidden)) { bus(); into(timer ? _loud : _bus, 0, type); }
  if (own(LOOKS, type)) showCue(type);
  if (hapticOn() && own(HAPTICS, type)) buzz(HAPTICS[type]);
}

// ── FOR THE EYES ──
// For someone who cannot hear it, or trains where nothing should be heard: each
// signal of a timer as a wash of its color, and what the voice says as words,
// large enough to read from the floor. The same moments, never more of them.
const LOOKS = { tick: 'tick', go: 'go', rest: 'rest', transition: 'switch', alarm: 'done', finish: 'done', milestone: 'done' };
let _see = null, _seeT = 0, _last = ['', 0];
export function showCue(type, words = '') {
  if (!setting('see') || document.hidden) return;
  if (!_see?.isConnected) { _see = document.createElement('div'); _see.id = 'see-cue'; _see.setAttribute('aria-hidden', 'true'); _see.innerHTML = '<i></i><p hidden></p>'; document.body.appendChild(_see); }
  const [wash, line] = _see.children;
  if (type) { wash.className = ''; void wash.offsetWidth; wash.className = `is-${LOOKS[type]}`; }
  const text = String(words).trim(); if (!text || (text === _last[0] && Date.now() - _last[1] < 6000)) return;
  _last = [text, Date.now()]; line.textContent = text; line.hidden = false; clearTimeout(_seeT); _seeT = setTimeout(() => { line.hidden = true; }, 2200 + text.length * 45);
}

// ── THE ALARM ──
// Rings once, three times, or until the screen is touched (a minute at most).
// `done` runs when it is over, however it ends.
let _ring = null;
export function hush() {
  if (!_ring) return;
  const r = _ring; _ring = null;
  clearTimeout(r.t); r.out?.disconnect(); r.flash?.remove();
  window.removeEventListener('pointerdown', hush, true); window.removeEventListener('keydown', hush, true);
  r.done?.();
}
export function ring(done, words = '') {     // words: what it is for, for the eyes
  hush(); showCue('', words);
  const len = ALARMS[setting('alarm')].len, times = { once: 1, three: 3, until: 24 }[setting('repeat')];
  const r = _ring = { n: 0, done };
  if (times > 1) { window.addEventListener('pointerdown', hush, true); window.addEventListener('keydown', hush, true); }
  if (soundOn() && bus()) { r.out = ctx().createGain(); r.out.connect(_loud); }
  if (setting('flash')) { r.flash = document.createElement('div'); r.flash.className = 'alarm-flash'; r.flash.setAttribute('aria-hidden', 'true'); document.body.appendChild(r.flash); }
  const go = () => {
    if (_ring !== r) return;
    r.n++;
    if (r.out && !(_queue && document.hidden)) into(r.out, 0, 'alarm');
    if (hapticOn()) buzz(HAPTICS.alarm);
    if (r.flash) { r.flash.classList.remove('is-on'); void r.flash.offsetWidth; r.flash.classList.add('is-on'); }
    r.t = setTimeout(r.n < times ? go : hush, len * 1000 + (r.n < times ? 500 : 0));
  };
  go();
}

// ── IN THE BACKGROUND ──
// A hidden tab's timers can be held back by up to a minute, but the audio clock
// is not. So when the app goes to the background, what is due is handed to that
// clock: [[cue, seconds from now], …]; coming back takes it off again. An iPhone
// stops the audio clock too once it is locked, and nothing a website can do
// changes that.
let _queue = null;
export function queueCues(list) {
  clearQueue();
  if (!soundOn() || !list.length || ctx()?.state !== 'running') return;
  bus();
  _queue = ctx().createGain(); _queue.connect(_loud);
  const again = { once: 1, three: 3, until: 24 }[setting('repeat')], gap = ALARMS[setting('alarm')].len + 0.5;
  for (const [type, sec] of list.slice(0, 120)) {
    if (type === 'tick' && !setting('countdown')) continue;
    for (let i = 0; i < (type === 'alarm' ? again : 1); i++) into(_queue, Math.max(0, sec) + i * gap, type);
  }
}
export function clearQueue() { _queue?.disconnect(); _queue = null; }
document.addEventListener('visibilitychange', () => { if (!document.hidden) clearQueue(); });

// Read out loud, when asked for in Settings.
export function speak(text) {
  showCue('', text);
  if (!setting('voice') || !soundOn() || !('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; u.volume = setting('volume') / 100; speechSynthesis.speak(u); } catch { /* no voice on this device */ }
}

// True when the user (or the OS) has asked for less motion. Every decorative
// animation checks this — celebration should never fight an accessibility
// preference.
export function reducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

// Words that change while someone looks on: a clock, a count. The text that is
// there is changed, not replaced: a new one makes the browser go through the
// styles of the whole page again, and a clock does that every second.
export function tickText(el, v) {
  if (!el) return; v = String(v); const n = el.firstChild;
  if (v && n && n === el.lastChild && n.nodeType === 3) { if (n.nodeValue !== v) n.nodeValue = v; } else if (el.textContent !== v) el.textContent = v;
}
// Animate a number counting up to its new value. Used for session volume and
// the summary stats, where watching the tonnage climb is half the reward.
export function countUp(el, to, { ms = 650, format = (n) => Math.round(n).toLocaleString() } = {}) {
  if (!el) return;
  const from = parseFloat(String(el.dataset.countFrom ?? el.textContent).replace(/[^0-9.-]/g, '')) || 0;
  el.dataset.countFrom = String(to);
  if (reducedMotion() || !Number.isFinite(to) || Math.abs(to - from) < 1) { el.textContent = format(to); return; }
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / ms);
    const eased = 1 - Math.pow(1 - p, 3);           // ease-out cubic
    tickText(el, format(from + (to - from) * eased));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ── SCREEN WAKE LOCK ──
// Keeps the display on during an active workout or HIIT timer so the phone
// doesn't sleep mid-set. No-ops where unsupported (falls back silently).
let _wakeLock = null;
let _wantWake = false;

async function _requestWake() {
  try {
    _wakeLock = await navigator.wakeLock?.request('screen');
    // The browser can release it on its own (e.g. tab hidden) — track that so
    // the visibilitychange handler knows to reacquire.
    _wakeLock?.addEventListener('release', () => { _wakeLock = null; });
  } catch { _wakeLock = null; }
}

// The lock is auto-released when the tab is hidden; reacquire on return.
document.addEventListener('visibilitychange', () => {
  if (_wantWake && document.visibilityState === 'visible' && !_wakeLock) _requestWake();
});

export function acquireWakeLock() {
  _wantWake = true;
  if (!_wakeLock) _requestWake();
}

export function releaseWakeLock() {
  _wantWake = false;
  try { _wakeLock?.release(); } catch {}
  _wakeLock = null;
}

// ── LOCAL NOTIFICATIONS ──
// Fully offline: uses the Notification API (+ the service worker where present).
// Handy for a rest-timer alert when the app is backgrounded. No server involved.
export async function requestNotifyPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try { return await Notification.requestPermission(); } catch { return 'denied'; }
}

export function notify(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opts = { body, icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: 'forge-rest', silent: false };
  try {
    if (navigator.serviceWorker?.getRegistration) {
      navigator.serviceWorker.getRegistration().then(reg => {
        if (reg?.showNotification) reg.showNotification(title, opts);
        else new Notification(title, opts);
      }).catch(() => { try { new Notification(title, opts); } catch {} });
    } else {
      new Notification(title, opts);
    }
  } catch {}
}
