// ═══════════════════════════════════════════
//   FITNESS FORGE — A workout or plan in a link
//   The whole thing is in the part of the address after the #, which browsers
//   never send to a server. Reading one is reading a stranger's text: it is
//   rebuilt field by field here, and nothing else in it survives
//   (tools/test-share-link.mjs).
//
//   { kind: 'workout', name, exercises } or
//   { kind: 'plan', name, weeks, easyEvery, progress, rest, src?, days: [{ label, exercises }] }, src the sender's own number for it, so a newer one can take its place
//   { kind: 'done', mine?: the sender's own sets, note?, feel?, name, by, at, min, exercises: [{ id, sets: [{ w, r } | { h, r } | { b, r } | { s, w? }] }] }, sets someone did
//   { kind: 'feat', name, feat: one of their own against the clock (engine/feats.js), v: the score to beat or 0 }
//   exercises: [{ id, sets, reps, pair?, how?, say?: a word from whoever wrote it }]; custom: { id: exercise } for the
//   ones the sender made
// ═══════════════════════════════════════════
import { settlePairs } from './session-fit.js';
import { cleanOwnFeat } from './feats.js';

const LIMIT = 200_000;    // characters once unpacked; a big plan is about 5,000
const isId = (k) => typeof k === 'string' && /^[A-Za-z0-9][A-Za-z0-9_]{0,63}$/.test(k) && !(k in {});
const text = (v, max) => String(v ?? '').replace(/[<>"`\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const whole = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function squeeze(bytes, Stream, limit = Infinity) {
  const r = new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw')).getReader(), parts = [];
  let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > limit) { r.cancel().catch(() => {}); throw new Error('too big'); } parts.push(value); }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const isPlan = (v) => typeof v === 'string' && /^my_\d{1,20}$/.test(v);
const HOW = ['up', 'top', 'max'];
const pack = (list) => list.map((e) => [e.id, whole(e.sets, 1, 10, 3), text(e.reps, 20), ...(e.pair || HOW.includes(e.how) || e.say ? [e.pair || 0] : []), ...(HOW.includes(e.how) ? [e.how] : e.say ? [0] : []), ...(e.say ? [text(e.say, 140)] : [])]);
export async function encodeShare(x) {
  const small = x.kind === 'plan'
    ? { k: 'p', n: x.name, w: x.weeks, d: x.easyEvery || 0, o: x.progress, r: x.rest, ...(isPlan(x.id) ? { i: x.id } : {}), s: x.days.map((d) => [d.label, pack(d.exercises)]) }
    : x.kind === 'feat' ? { k: 'c', n: x.name, f: [x.feat.kind, x.feat.steps || x.feat.rounds || x.feat.mins, x.feat.moves], v: x.v || 0 }
    : x.kind === 'done' ? { k: 'd', ...(x.mine ? { o: 1 } : {}), ...(x.note ? { y: text(x.note, 400) } : {}), ...(x.feel ? { f: x.feel } : {}), n: x.name, b: x.by || '', t: x.at, m: x.min || 0, e: x.exercises.map((e) => [e.id, e.sets.map((s) => (s.s ? (s.w ? [s.s, s.w, 's'] : [s.s]) : s.b ? [s.b, s.r, 'b'] : s.h != null ? [s.h, s.r, 'h'] : [s.w || 0, s.r]))]) }
    : { k: 'w', n: x.name, e: pack(x.exercises) };
  if (x.custom && Object.keys(x.custom).length) small.c = x.custom;
  const bytes = new TextEncoder().encode(JSON.stringify(small));
  // Packed where the browser can: about a third of the length.
  try { if (typeof CompressionStream === 'function') return `2${b64(await squeeze(bytes, CompressionStream))}`; } catch { /* plain will do */ }
  return `1${b64(bytes)}`;
}

function unpack(list) {
  const out = (Array.isArray(list) ? list : []).slice(0, 30).filter((e) => Array.isArray(e) && isId(e[0])).map(([id, sets, reps, pair, how, say]) => {
    const e = { id, sets: whole(sets, 1, 10, 3), reps: text(reps, 20) || '8–12', ...(HOW.includes(how) ? { how } : {}), ...(typeof say === 'string' && text(say, 140) ? { say: text(say, 140) } : {}) };
    if (Number.isInteger(pair) && pair > 0 && pair < 40) e.pair = pair;
    return e;
  });
  return settlePairs(out);
}

// The code, or a whole link or message with one in it. null when it is not ours.
export function codeIn(s) { return /(?:#add=|^)([12][A-Za-z0-9_-]{8,60000})(?![A-Za-z0-9_-])/.exec(String(s || '').trim())?.[1] || null; }
export async function decodeShare(code) {
  try {
    const c = codeIn(code); if (!c) return null;
    let bytes = unb64(c.slice(1));
    if (c[0] === '2') bytes = await squeeze(bytes, DecompressionStream, LIMIT); else if (bytes.length > LIMIT) return null;
    const x = JSON.parse(new TextDecoder().decode(bytes));
    if (!x || typeof x !== 'object') return null;
    const custom = x.c && typeof x.c === 'object' && !Array.isArray(x.c) ? Object.fromEntries(Object.entries(x.c).filter(([k]) => isId(k)).slice(0, 60)) : {};
    if (x.k === 'w') { const exercises = unpack(x.e); return exercises.length ? { kind: 'workout', name: text(x.n, 60) || 'Shared workout', exercises, custom } : null; }
    if (x.k === 'c') { const [kind, n, moves] = Array.isArray(x.f) ? x.f : [], feat = cleanOwnFeat({ id: 'own_new', name: text(x.n, 40), kind, moves, steps: n, rounds: n, mins: n }); return feat ? { kind: 'feat', name: feat.name, feat, v: whole(x.v, 0, 86400, 0), exercises: feat.moves.map(([id]) => ({ id })), custom } : null; }
    if (x.k === 'd') {
      const set = (s) => { if (!Array.isArray(s)) return null; const n = (v, hi) => { const k = Math.round(Number(v)); return k >= 1 && k <= hi ? k : 0; }; if (s.length === 1) return n(s[0], 14400) ? { s: n(s[0], 14400) } : null; const lb = (v) => { const w = Number(v); return w > 0 && w <= 1500 ? Math.round(w * 1e4) / 1e4 : 0; }; if (s[2] === 's') return n(s[0], 14400) ? { s: n(s[0], 14400), ...(lb(s[1]) ? { w: lb(s[1]) } : {}) } : null; const r = n(s[1], 100); return !r ? null : s[2] === 'b' ? (n(s[0], 5) ? { b: n(s[0], 5), r } : { w: 0, r }) : s[2] === 'h' ? { h: lb(s[0]), r } : { w: lb(s[0]), r }; };
      const seen = new Set(), exercises = (Array.isArray(x.e) ? x.e : []).slice(0, 30).filter((e) => Array.isArray(e) && isId(e[0]) && !seen.has(e[0]) && seen.add(e[0])).map(([id, l]) => ({ id, sets: (Array.isArray(l) ? l : []).slice(0, 20).map(set).filter(Boolean) })).filter((e) => e.sets.length), at = Number(x.t);
      return exercises.length && at > 1.4e12 && at < Date.now() + 864e5 ? { kind: 'done', ...(x.o === 1 ? { mine: true } : {}), ...(typeof x.y === 'string' && text(x.y, 400) ? { note: text(x.y, 400) } : {}), ...(x.f === 1 || x.f === -1 ? { feel: x.f } : {}), name: text(x.n, 60) || 'Workout', by: text(x.b, 24), at: Math.round(at), min: whole(x.m, 0, 600, 0), exercises, custom } : null;
    }
    if (x.k !== 'p' || !Array.isArray(x.s)) return null;
    const days = x.s.slice(0, 7).filter(Array.isArray).map(([label, list], i) => ({ label: text(label, 40) || `Day ${i + 1}`, exercises: unpack(list) })).filter((d) => d.exercises.length);
    if (!days.length) return null;
    return { kind: 'plan', name: text(x.n, 60) || 'Shared plan', weeks: whole(x.w, 1, 52, 8), easyEvery: whole(x.d, 0, 12, 0), progress: x.o === 'linear' ? 'linear' : 'double', rest: whole(x.r, 30, 300, 90), ...(isPlan(x.i) ? { src: x.i } : {}), days, custom };
  } catch { return null; }
}
