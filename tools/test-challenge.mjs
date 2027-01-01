// node tools/test-challenge.mjs — the amounts of a daily challenge, and its days.
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { CHALLENGES } = await import('../src/data/challenges.js'); const { EXERCISES } = await import('../src/data/exercises.js'); const X = await import('../src/engine/challenge.js');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} not ${JSON.stringify(b)}`);
const T = '2026-12-24', by = (id) => CHALLENGES.find((c) => c.id === id), P = by('pushup_30');
for (const c of CHALLENGES) {
  ok(!c.exId || EXERCISES[c.exId], `${c.id}: its exercise is there`); ok(!/\b(cure|guarantee|steel|thank|hate|brutal|changes most)/i.test(c.blurb), `${c.id}: no promises`); ok(X.usualBest(c) >= 1, `${c.id}: a first guess`);
  if (!X.counted(c)) { eq(X.targetOf(c, 3, 9), 1, c.id); continue; }
  for (let best = 1; best <= 200; best++) {
    const k = X.scaleFor(c, best), l = Array.from({ length: c.days }, (_, i) => X.targetOf(c, i, k)); let top = 0;
    ok(l.every((x) => Number.isInteger(x) && x >= 1), `${c.id} ${best}: whole`); l.forEach((x, i) => { if (X.isEasy(c, i)) ok(x <= top, `${c.id} ${best}: day ${i + 1} is easier`); else { ok(x >= top, `${c.id} ${best}: climbs`); top = x; } });
    ok(l[0] <= Math.max(5, best * (X.isHold(c) ? 1.1 : 2.2)), `${c.id} ${best}: day 1 can be done, ${l[0]}`); ok(l.at(-1) <= Math.max(8, best * (X.isHold(c) ? 2.4 : 4.2)), `${c.id} ${best}: the end is within reach, ${l.at(-1)}`); ok(!X.isEasy(c, c.days - 1), 'the last day is a whole one');
  }
}
// a day, in sets
let ch = X.cleanChallenge({ id: P.id, startedAt: 5, best: 12, k: X.scaleFor(P, 12), log: [] }, P, T); const want = X.targetOf(P, 0, ch.k); ok(want === 9, `twelve in one go: nine on day 1, ${want}`);
eq([X.addSet(ch, P, T, 5), X.partOf(ch, T), X.addSet(ch, P, T, -3), X.addSet(ch, P, T, 'x'), X.addSet(ch, P, T, 6)], [false, 5, false, false, true], 'five, then six'); eq(ch.log, [{ d: T, n: 11, s: 2 }], 'more than asked is kept'); eq([X.addSet(ch, P, T, 5), X.finishDay(ch, P, T)], [false, false], 'once a day'); eq(ch.part, null, 'nothing left over');
ch.part = { d: '2026-12-23', s: [4] }; eq(X.cleanChallenge(ch, P, T).part, null, 'half a day does not carry over'); eq(X.partOf(ch, T), 0, 'nor count');
// yesterday, forgotten
ch.log = []; ok(!X.yesterdayOpen(ch, P, T, T), 'not before it began'); ok(X.yesterdayOpen(ch, P, T, '2026-12-20'), 'can be put in'); X.finishDay(ch, P, X.dayBefore(T)); ok(!X.yesterdayOpen(ch, P, T, '2026-12-20'), 'once'); X.finishDay(ch, P, T); eq(ch.log.map((x) => x.d), ['2026-12-23', T], 'in order'); eq(X.dayBefore('2027-01-01'), '2026-12-31', 'over a year');
// what counts by itself
const W = by('walk_streak'), w = X.cleanChallenge({ id: W.id, startedAt: 5, log: [] }, W, T); eq(X.countDays(w, W, T, '2026-12-20', new Set(['2026-12-19', '2026-12-24', '2026-12-21', '2026-12-25'])), 2, 'days since it began, up to today'); eq(X.countDays(w, W, T, '2026-12-20', new Set(['2026-12-21'])), 0, 'not twice'); eq(w.log.map((x) => x.d), ['2026-12-21', T], 'in order');
// to the end
ch = X.cleanChallenge({ id: P.id, startedAt: 5, best: 12, log: [] }, P, T); for (let i = 0; i < 40; i++) X.finishDay(ch, P, `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`); eq(ch.log.length, 30, 'thirty and no more'); ok(X.isOver(ch, P), 'over'); const r = X.record(ch, P, 9, 20); ok(r.over && r.best === 12 && r.after === 20 && r.log.length === 30, 'kept'); eq(X.cleanPast([r])[0], r, 'and read back');
const k0 = ch.k; X.ease(ch, -1); ok(ch.k < k0, 'easier'); for (let i = 0; i < 60; i++) X.ease(ch, 1); ok(ch.k <= 4, 'bounded');
// saves from before, and damaged ones
let o = X.cleanChallenge({ id: P.id, startedAt: 7, done: [0, 1, 2], last: T }, P, T, { best: 14 }); ok(o.log.length === 3 && o.log[2].d === T && o.best === null && X.doneOn(o, T), 'an older save carries on'); eq(X.cleanChallenge(JSON.parse(JSON.stringify(o)), P, T), o, 'and is the same after');
for (const v of [null, 5, 'x', [], {}, { id: 'x' }, { id: P.id, done: { a: 1 } }, { id: P.id, startedAt: 'x', k: 'y', best: -4, log: [null, 5, { d: '<img>', n: 1e99 }, { d: '2027-01-01', n: 1 }, { d: T, n: '3' }, { d: T, n: 4 }], part: { d: T, s: [null, 'a', 1e9] } }]) { const c = X.cleanChallenge(v, P, T); ok(c === null || (c.log.every((x) => (x.d === null || (X.DAY_RE.test(x.d) && x.d <= T)) && x.n >= 0 && x.n <= 2000) && Number.isFinite(X.targetOf(P, c.log.length, c.k)) && Number.isFinite(c.startedAt)), `hostile ${JSON.stringify(v)}`); }
for (const v of [null, 'x', [null, 5, { id: '"><img>' }, { id: 'ok', log: 'x', at: 'y' }]]) ok(X.cleanPast(v).every((x) => /^[a-z0-9_]+$/.test(x.id) && Array.isArray(x.log) && Number.isFinite(x.at)), 'hostile past');
console.log(`${n - bad}/${n} challenge checks passed`); process.exit(bad ? 1 : 0);
