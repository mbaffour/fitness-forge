// ═══════════════════════════════════════════
//   FITNESS FORGE — FIT files
//   What a Garmin, Coros, Wahoo, Suunto or Polar watch writes: messages in
//   binary, each described by one that comes before it. Only what an activity
//   needs is read: when, where, how far, how high, and the heart. Written for
//   this app from public descriptions of the format, with no one's code in it.
//   Pure (tools/test-fit.mjs). Every file is untrusted.
// ═══════════════════════════════════════════

const EPOCH = 631065600;                       // seconds from 1970 to 31 December 1989, where FIT begins
const DEG = 180 / 2 ** 31;
const SESSION = 18, LAP = 19, RECORD = 20, FILE_ID = 0;
// Field number → [name, scale, offset].
const FIELDS = {
  [FILE_ID]: { 0: ['type', 1, 0] },
  [RECORD]: { 253: ['t', 1, 0], 0: ['la', 1, 0], 1: ['lo', 1, 0], 2: ['alt', 5, 500], 78: ['high', 5, 500], 3: ['hr', 1, 0], 5: ['d', 100, 0] },
  [SESSION]: { 253: ['t', 1, 0], 2: ['start', 1, 0], 5: ['sport', 1, 0], 6: ['sub', 1, 0], 7: ['took', 1000, 0], 8: ['timer', 1000, 0], 9: ['distM', 100, 0], 11: ['kcal', 1, 0], 16: ['hr', 1, 0], 17: ['maxHR', 1, 0], 20: ['watts', 1, 0], 22: ['climbM', 1, 0] },
};
FIELDS[LAP] = {};
// Base type → [bytes, how to read it, the value that means nothing].
const TYPES = { 0x00: [1, 'getUint8', 0xff], 0x01: [1, 'getInt8', 0x7f], 0x02: [1, 'getUint8', 0xff], 0x83: [2, 'getInt16', 0x7fff], 0x84: [2, 'getUint16', 0xffff], 0x85: [4, 'getInt32', 0x7fffffff], 0x86: [4, 'getUint32', 0xffffffff],
  0x88: [4, 'getFloat32', NaN], 0x89: [8, 'getFloat64', NaN], 0x0a: [1, 'getUint8', 0], 0x8b: [2, 'getUint16', 0], 0x8c: [4, 'getUint32', 0] };
const MOST = 400000;

const CRC = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400];
export function crcOf(u8, from = 0, to = u8.length) {
  let c = 0;
  for (let i = from; i < to; i++) { const b = u8[i]; let t = CRC[c & 15]; c = ((c >> 4) & 0x0fff) ^ t ^ CRC[b & 15]; t = CRC[c & 15]; c = ((c >> 4) & 0x0fff) ^ t ^ CRC[(b >> 4) & 15]; }
  return c;
}
export const isFit = (u8) => u8.length >= 12 && (u8[0] === 12 || u8[0] === 14) && u8[8] === 0x2e && u8[9] === 0x46 && u8[10] === 0x49 && u8[11] === 0x54;

/** Every message this app uses: { type, records: [{ t, la, lo, alt, hr, d }], sessions: [...] }. Times in ms. */
export function readFit(u8) {
  if (!isFit(u8)) throw new Error('not-fit');
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = { type: null, records: [], sessions: [] };
  let at = 0;
  // A few watches put one file behind another.
  while (at + 12 <= u8.length && isFit(u8.subarray(at))) {
    const head = u8[at], size = v.getUint32(at + 4, true), end = at + head + size;
    // Half a download, or changed on the way: what it says cannot be trusted.
    if (!size || end + 2 > u8.length) throw new Error('fit-cut');
    const sum = v.getUint16(end, true); if (sum && crcOf(u8, at, end) !== sum) throw new Error('fit-cut');
    read(u8, v, at + head, end, out); at = end + 2;
  }
  return out;
}
function read(u8, v, p, end, out) {
  const defs = new Array(16).fill(null); let clock = 0;
  while (p < end) {
    const h = u8[p++];
    if (!(h & 0x80) && h & 0x40) {
      if (p + 5 > end) throw new Error('fit-cut');
      const le = u8[p + 1] === 0, num = v.getUint16(p + 2, le), n = u8[p + 4]; p += 5;
      const want = Object.hasOwn(FIELDS, num) ? FIELDS[num] : null, use = []; let size = 0;
      if (p + n * 3 > end) throw new Error('fit-cut');
      for (let i = 0; i < n; i++, p += 3) { const f = want?.[u8[p]], t = TYPES[u8[p + 2]], s = u8[p + 1]; if (f && t && s >= t[0] && s % t[0] === 0) use.push([size, f, t]); size += s; }
      if (h & 0x20) { const k = p < end ? u8[p++] : 0; if (p + k * 3 > end) throw new Error('fit-cut'); for (let i = 0; i < k; i++, p += 3) size += u8[p + 1]; }
      defs[h & 15] = { num, le, use, size }; continue;
    }
    const d = defs[h & 0x80 ? (h >> 5) & 3 : h & 15];
    if (!d || p + d.size > end) throw new Error('fit-cut');
    const m = {};
    for (const [o, [name, scale, off], [, get, none]] of d.use) { const x = v[get](p + o, d.le); if (Number.isFinite(x) && x !== none) m[name] = x / scale - off; }
    p += d.size;
    // A short header has only the last five bits of the time.
    if (h & 0x80) { const s = h & 31; clock += (s - (clock & 31) + 32) & 31; if (m.t === undefined && clock) m.t = clock; }
    if (m.t !== undefined) clock = m.t;
    if (d.num === RECORD && m.t !== undefined) { if (out.records.length < MOST) out.records.push({ t: (m.t + EPOCH) * 1000, la: m.la === undefined ? NaN : m.la * DEG, lo: m.lo === undefined ? NaN : m.lo * DEG, alt: m.high ?? m.alt ?? NaN, hr: m.hr ?? 0, d: m.d ?? NaN }); }
    else if (d.num === SESSION) { if (out.sessions.length < 50) out.sessions.push({ ...m, t: m.t === undefined ? NaN : (m.t + EPOCH) * 1000, start: m.start === undefined ? NaN : (m.start + EPOCH) * 1000 }); }
    else if (d.num === FILE_ID && m.type !== undefined) out.type = m.type;
  }
}
