// node tools/test-fit.mjs — FIT files from a watch. Written here by a small writer of our own: no real file was at hand.
import { readFit, isFit, crcOf } from '../src/engine/fit.js';
import { parseFit, newWorkouts } from '../src/engine/health-import.js';
import { binsOf, cleanBins, timeIn, topOf } from '../src/engine/heart.js';
import { pathToFileURL } from 'node:url';
const EPOCH = 631065600, SEMI = 2 ** 31 / 180, W = { 0: 1, 2: 1, 0x84: 2, 0x85: 4, 0x86: 4, 0x07: 8 }, NONE = { 0: 0xff, 2: 0xff, 0x84: 0xffff, 0x85: 0x7fffffff, 0x86: 0xffffffff };
// msgs: [[local, global, [[field, type, value]…], { big, dev, short }]]: a description is written whenever it changes.
export function makeFit(msgs, { head = 14, sum = true } = {}) {
  const b = [], defs = {};
  const put = (n, size, big) => { const l = Array.from({ length: size }, (_, i) => Number((BigInt.asUintN(64, BigInt(Math.round(n))) >> BigInt(8 * i)) & 255n)); b.push(...(big ? l.reverse() : l)); };
  for (const [local, num, fields, o = {}] of msgs) {
    const key = JSON.stringify([num, fields.map(([f, t]) => [f, t]), o.big, o.dev]);
    if (defs[local] !== key) { defs[local] = key; b.push(0x40 | (o.dev ? 0x20 : 0) | local, 0, o.big ? 1 : 0); put(num, 2, o.big); b.push(fields.length); for (const [f, t] of fields) b.push(f, W[t], t); if (o.dev) b.push(1, 0, 3, 0); }
    b.push(o.short === undefined ? local : 0x80 | (local << 5) | (o.short & 31));
    for (const [, t, v] of fields) { if (t === 7) b.push(...Buffer.from('watch\0\0\0')); else put(v ?? NONE[t], W[t], o.big); }
    if (o.dev) b.push(1, 2, 3);
  }
  const h = Buffer.alloc(head); h[0] = head; h[1] = 0x20; h.writeUInt32LE(b.length, 4); h.write('.FIT', 8); if (head === 14) h.writeUInt16LE(crcOf(h, 0, 12), 12);
  const all = Buffer.concat([h, Buffer.from(b)]), c = Buffer.alloc(2); if (sum) c.writeUInt16LE(crcOf(all), 0); return new Uint8Array(Buffer.concat([all, c]));
}
export const FILE = (type = 4) => [0, 0, [[0, 0, type], [8, 7, 0]]];
/** A run: a point every `step` seconds at `mps`, its heart from `hr(i)`. */
export function runFit({ start = Date.UTC(2026, 11, 20, 7), sec = 1800, mps = 2.8, hr = (i) => 130 + Math.min(40, Math.floor(i / 6)), step = 5, sport = 1, sub = 0, map = true, session = true, big = false, dev = false, more = {} } = {}) {
  const s0 = start / 1000 - EPOCH, out = [FILE()];
  for (let i = 0; i * step <= sec; i++) { const d = i * step * mps; out.push([1, 20, [[253, 0x86, s0 + i * step], [0, 0x85, map ? (40.7 + d / 111195) * SEMI : null], [1, 0x85, map ? -74 * SEMI : null], [2, 0x84, (20 + i / 10 + 500) * 5], [3, 2, hr(i)], [5, 0x86, d * 100], [6, 0x84, mps * 1000]], { big, dev }]); }
  if (session) out.push([2, 18, [[253, 0x86, s0 + sec], [2, 0x86, s0], [5, 0, sport], [6, 0, sub], [7, 0x86, sec * 1000], [8, 0x86, sec * 1000], [9, 0x86, sec * mps * 100], [11, 0x84, 320], [16, 2, more.avg ?? null], [17, 2, more.max ?? null], [20, 0x84, more.watts ?? null], [22, 0x84, more.up ?? null]], { big }]);
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗', m); } }, near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a}`), fails = (f, why, m) => { let e = ''; try { f(); } catch (x) { e = x.message; } ok(e === why, `${m}: ${e || 'did not'}`); };
  ok(crcOf(Buffer.from('123456789')) === 0xbb3d, 'the sum is CRC-16/ARC');
  for (const o of [{}, { big: true }, { dev: true }, { big: true, dev: true }]) for (const head of [12, 14]) {
    const [t, ...rest] = parseFit(makeFit(runFit({ ...o, more: { avg: 158, max: 175, up: 36 } }), { head })), w = t.workout; ok(!rest.length && w.type === 'run' && w.start === Date.UTC(2026, 11, 20, 7) && w.sec === 1800 && w.distM === 5040 && w.hr === 158 && w.maxHR === 175 && w.climbM === 36 && t.sure, `a run ${JSON.stringify(o)} ${head}: ${JSON.stringify(w)}`);
    ok(t.route.length > 1, 'a map'); near(t.route[0][0], 40.7, 1e-5, 'where it began'); near(t.route[0][1], -74, 1e-5, 'and how far west'); near(t.route.at(-1)[3], 5040, 2, 'its end'); near(t.route[0][4], 20, 0.2, 'how high'); near(w.hrBins.s.reduce((a, b) => a + b, 0), 1800, 10, 'every second of the heart');
  }
  const only = parseFit(makeFit(runFit({ session: false })))[0]; ok(only.workout.type === 'run' && !only.sure && only.workout.distM === 5040 && only.workout.sec === 1800, 'without a summary'); ok(parseFit(makeFit(runFit({ map: false, sub: 1 })))[0].workout.indoor && parseFit(makeFit(runFit({ map: false })))[0].route.length === 0, 'a treadmill has no map');
  const nohr = parseFit(makeFit(runFit({ hr: () => null })))[0].workout; ok(nohr.hr === null && !nohr.hrBins && !('maxHR' in nohr), 'no heart'); const zero = parseFit(makeFit(runFit({ hr: (i) => (i % 2 ? 0 : 150) })))[0].workout; ok(zero.hr === 150, 'a strap that drops out');
  for (const [sport, sub, k] of [[2, 0, 'bike'], [2, 12, 'hand'], [5, 17, 'swim'], [11, 0, 'walk'], [17, 0, 'hike'], [15, 14, 'row'], [7, 0, 'Soccer'], [10, 20, 'Weightlifting'], [10, 43, 'Yoga'], [99, 0, 'Custom']]) ok(parseFit(makeFit(runFit({ sport, sub })))[0].workout.type === k, `${sport}.${sub} is ${k}`);
  // Short headers: only the last five bits of the time, over a whole turn of them.
  { const s0 = Date.UTC(2026, 11, 20, 7) / 1000 - EPOCH, m = [FILE(), [1, 20, [[253, 0x86, s0], [3, 2, 120], [5, 0x86, 0]]]]; for (let i = 1; i <= 100; i++) m.push([3, 20, [[3, 2, 120], [5, 0x86, i * 300]], { short: s0 + i }]); const r = readFit(makeFit(m)).records; ok(r.length === 101 && r.every((x, i) => x.t === (s0 + i + EPOCH) * 1000), 'short times'); }
  // A triathlon, and two files behind each other.
  { const T = Date.UTC(2026, 11, 20, 7), all = [...runFit({ start: T, sec: 1200, sport: 5, mps: 0.9 }), ...runFit({ start: T + 12e5 + 1e4, sec: 120, sport: 3, mps: 1 }).slice(1), ...runFit({ start: T + 14e5, sec: 3600, sport: 2, mps: 8 }).slice(1)]; const l = parseFit(makeFit(all)); ok(l.map((x) => x.workout.type).join() === 'swim,bike' && l[1].workout.distM === 28800, l.map((x) => x.workout.type).join());
    const a = makeFit(runFit({ start: T })), b = makeFit(runFit({ start: T + 864e5 })), two = new Uint8Array(a.length + b.length); two.set(a); two.set(b, a.length); ok(parseFit(two).length === 2, 'two in one'); }
  // What is not whole, not one, or makes no sense.
  const good = makeFit(runFit()); ok(isFit(good) && !isFit(new Uint8Array(20)), 'by its first bytes'); fails(() => parseFit(new Uint8Array(3)), 'not-fit', 'nothing'); fails(() => parseFit(good.slice(0, 4000)), 'fit-cut', 'half'); { const b = good.slice(); b[900] ^= 255; fails(() => parseFit(b), 'fit-cut', 'one byte changed'); }
  fails(() => parseFit(makeFit([FILE(2)])), 'fit-other', 'settings'); fails(() => parseFit(makeFit([FILE()])), 'no-times', 'empty'); { const odd = runFit(); odd.at(-1)[2][6][2] = 90000 * 100; fails(() => parseFit(makeFit(odd)), 'fit-odd', 'a distance the map does not know'); }
  // Any damage ends in a word we know, and soon.
  const KNOWN = ['not-fit', 'fit-cut', 'fit-odd', 'fit-other', 'no-times']; let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, t0 = Date.now();
  for (let i = 0; i < 1500; i++) { const b = makeFit(runFit({ sec: 300 }), { sum: false }); for (let k = 0; k < 1 + i % 8; k++) b[14 + Math.floor(rnd() * (b.length - 16))] = Math.floor(rnd() * 256); let e = 'read'; try { for (const { workout: w, route } of parseFit(b)) if (!(w.sec >= 60 && Number.isFinite(w.start)) || route.some((p) => p.some((x) => !Number.isFinite(x)))) e = 'nonsense'; } catch (x) { e = x.message; } ok(e === 'read' || KNOWN.includes(e), `damaged ${i}: ${e}`); } ok(Date.now() - t0 < 20000, 'quickly');
  // The heart, by how long.
  const top = topOf(null, 40), bins = binsOf(Array.from({ length: 1201 }, (_, i) => ({ t: i * 1000, hr: i < 600 ? 127 : 152 }))); ok(JSON.stringify(timeIn(bins, top)) === '[0,600,600,0]' && bins.max === 152, JSON.stringify(timeIn(bins, top))); ok(binsOf([{ t: 0, hr: 120 }, { t: 9e5, hr: 120 }]) === null && timeIn(bins, null) === null, 'a gap, and nobody'); for (const v of [null, 7, {}, { at: 1, s: [3] }, { at: 120, s: 'x' }, { at: 120, s: [0] }, { at: 121, s: [9] }, { at: '<b>', s: [1] }]) ok(cleanBins(v) === null, 'not bins'); ok(JSON.stringify(cleanBins({ at: 120, s: [5, '<b>', -3, 1e99] })) === '{"at":120,"s":[5,0,0,0]}', 'cleaned');
  // One recorded here, which the watch knows the heart of.
  const w = parseFit(good)[0].workout, had = { cardioLog: [{ id: 5, type: 'run', date: new Date(w.start + 4000).toISOString(), timeSec: 1790, distM: 5000, source: 'gps', route: [[1, 1, 0, 0], [1, 2, 9, 9]] }] }, r = newWorkouts([w], had); ok(!r.fresh.length && r.dupes[0].hit === 5 && r.dupes[0].needs.heart && !r.dupes[0].needs.map, 'the same run'); had.cardioLog[0].avgHR = 150; ok(!('hit' in newWorkouts([parseFit(good)[0].workout], had).dupes[0]), 'nothing it lacks');
  console.log(`fit: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
}
