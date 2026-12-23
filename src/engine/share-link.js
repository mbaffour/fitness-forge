// ═══════════════════════════════════════════
//   FITNESS FORGE — A workout or plan in a link
//   The whole thing is in the part of the address after the #, which browsers
//   never send to a server. Reading one is reading a stranger's text: it is
//   rebuilt field by field here, and nothing else in it survives
//   (tools/test-share-link.mjs).
//
//   { kind: 'workout', name, exercises } or
//   { kind: 'plan', name, weeks, easyEvery, progress, rest, days: [{ label, exercises }] }
//   exercises: [{ id, sets, reps, pair? }]; custom: { id: exercise } for the
//   ones the sender made
// ═══════════════════════════════════════════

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

const pack = (list) => list.map((e) => [e.id, whole(e.sets, 1, 10, 3), text(e.reps, 20), ...(e.pair ? [e.pair] : [])]);
export async function encodeShare(x) {
  const small = x.kind === 'plan'
    ? { k: 'p', n: x.name, w: x.weeks, d: x.easyEvery || 0, o: x.progress, r: x.rest, s: x.days.map((d) => [d.label, pack(d.exercises)]) }
    : { k: 'w', n: x.name, e: pack(x.exercises) };
  if (x.custom && Object.keys(x.custom).length) small.c = x.custom;
  const bytes = new TextEncoder().encode(JSON.stringify(small));
  // Packed where the browser can: about a third of the length.
  try { if (typeof CompressionStream === 'function') return `2${b64(await squeeze(bytes, CompressionStream))}`; } catch { /* plain will do */ }
  return `1${b64(bytes)}`;
}

function unpack(list) {
  const pairs = {};
  const out = (Array.isArray(list) ? list : []).slice(0, 30).filter((e) => Array.isArray(e) && isId(e[0])).map(([id, sets, reps, pair]) => {
    const e = { id, sets: whole(sets, 1, 10, 3), reps: text(reps, 20) || '8–12' };
    if (Number.isInteger(pair) && pair > 0 && pair < 40) { e.pair = pair; pairs[pair] = (pairs[pair] || 0) + 1; }
    return e;
  });
  for (const e of out) if (e.pair && pairs[e.pair] !== 2) delete e.pair;
  return out;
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
    if (x.k !== 'p' || !Array.isArray(x.s)) return null;
    const days = x.s.slice(0, 7).filter(Array.isArray).map(([label, list], i) => ({ label: text(label, 40) || `Day ${i + 1}`, exercises: unpack(list) })).filter((d) => d.exercises.length);
    if (!days.length) return null;
    return { kind: 'plan', name: text(x.n, 60) || 'Shared plan', weeks: whole(x.w, 1, 52, 8), easyEvery: whole(x.d, 0, 12, 0), progress: x.o === 'linear' ? 'linear' : 'double', rest: whole(x.r, 30, 300, 90), days, custom };
  } catch { return null; }
}
