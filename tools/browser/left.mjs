// The phone in the left hand: what is pressed over and over is under that thumb, on
// every screen that has it, and nothing else changes place.
import { ok, open, wait, S, txt, go, clean, end, st, W } from './lib.mjs';
const mid = (p, sel) => p.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; });
const box = (p, sel) => p.locator(sel).first().evaluate((e) => { const r = e.parentElement.getBoundingClientRect(); return r.left + r.width / 2; });
const side = async (p, sel, left, what) => { const a = await mid(p, sel), c = await box(p, sel); ok(left ? a < c : a > c, `${what}: ${left ? 'left' : 'right'} (${Math.round(a)} of ${Math.round(c)})`); };
const fits = async (p, what) => { ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what}: no wider than the screen`); };
const base = (o = {}) => { const s = st(); return { ...s, ...o, habits: [{ id: 1, name: 'Creatine', since: '2026-12-01', days: [] }], settings: { ...s.settings, ...o.settings } }; };
const SETS = [{ id: 'bench_bb', sets: 2, reps: '8' }, { id: 'pushup', sets: 2, reps: '10' }];

const all = async (p, left) => {
  await go(p, 'log'); await wait(p, 250); await side(p, '.hb-tick', left, 'a habit');
  await p.evaluate(() => foodOpen()); await wait(p, 500); await side(p, '.fd-row > .fd-hit', left, 'a food'); await fits(p, 'food'); await p.keyboard.press('Escape'); await wait(p, 350);
  await p.evaluate((x) => startActiveWorkout('x', 'Upper', x), SETS); await wait(p, 500);
  await side(p, '.sx-more', left, 'more'); await side(p, '.btn-warm', left, 'a warm-up'); await side(p, '#next-set-0 .btn-log-set', left, 'log a set'); await side(p, '#next-set-0 .sx-tool, .is-on .sx-tool', left, 'the plates');
  ok(await mid(p, '.is-on .set-step button') < await mid(p, '.is-on .set-step button:last-child'), 'less stays left of more');
  await p.locator('#next-set-0 .btn-log-set').click(); await wait(p, 500); await side(p, '.set-row-done .set-check', left, 'a set done'); await side(p, '.rest-controls .rest-btn:last-child', left, 'skip'); await fits(p, 'a workout');
  const heads = await p.evaluate(() => [...document.querySelectorAll('.is-on .set-rows-header > *')].map((e) => [Math.round(e.getBoundingClientRect().left), e.textContent]).sort((a, c) => a[0] - c[0]).map((x) => x[1]).filter(Boolean).join()); ok(heads === 'Set,Previous,lbs,Reps', `the columns keep their order: ${heads}`);
  // Each head stands over its column.
  ok(await p.evaluate(() => { const h = [...document.querySelectorAll('.is-on .set-rows-header > *')], r = [...document.querySelectorAll('.is-on .set-row-done > *')]; return h.every((e, i) => Math.abs(e.getBoundingClientRect().right - r[i].getBoundingClientRect().right) < 24 || !e.textContent || i === 0); }), 'heads over columns');
  await p.getByText('Add Exercise').first().click(); await wait(p, 600); await side(p, '.pick-row > .pick-add', left, 'the picker'); await p.keyboard.press('Escape'); await wait(p, 350);
};
const A = async () => { // Chosen in Settings, kept over a reload, and back.
  const p = await open(base()); ok(!await p.evaluate(() => document.documentElement.classList.contains('left')), 'right unless told');
  await go(p, 'settings'); const g = p.locator('#page-settings [aria-label="Hand you hold it in"]'); await g.getByText('Left').click(); await wait(p, 200);
  ok((await S(p)).settings.hand === 'left' && await g.locator('[aria-pressed="true"]').textContent() === 'Left', 'left'); ok(await p.evaluate(() => document.activeElement?.textContent === 'Left' || document.activeElement === document.body), 'the focus is not lost elsewhere');
  await p.reload(); await wait(p, 600); ok(await p.evaluate(() => document.documentElement.classList.contains('left')), 'after a reload'); await all(p, true); await clean(p, 'left');
};
const B = async () => { await all(await open(base()), false); };
const C = async () => { // Found by the words for it; junk; the largest text on a light theme; a note on a set.
  let p = await open(base({ settings: { hand: '"><img src=x onerror=window.__x=1>' } })); ok(!await p.evaluate(() => document.documentElement.classList.contains('left') || window.__x), 'junk is right');
  for (const q of ['left handed', 'lefty', 'thumb']) { await p.evaluate((x) => searchOpen(x), q); await wait(p, 300); ok(/Hand you hold it in/.test(await txt(p, '#search')), q); await p.keyboard.press('Escape'); await wait(p, 250); }
  await p.evaluate(() => searchOpen('left handed')); await wait(p, 300); await p.locator('#search button', { hasText: 'Hand you hold it in' }).first().click(); await wait(p, 400); ok(await p.evaluate(() => document.activeElement?.closest('[aria-label="Hand you hold it in"]') != null), 'opened there'); await p.keyboard.press('Enter'); await wait(p, 200); ok((await S(p)).settings.hand === 'left', 'and chosen'); await clean(p, 'search');
  p = await open(base({ settings: { hand: 'left', textSize: 160, theme: 'day' } })); await p.evaluate((x) => startActiveWorkout('x', 'Upper', x), SETS); await wait(p, 500); await p.locator('#next-set-0 .btn-log-set').click(); await wait(p, 400); await fits(p, 'large');
  await p.locator('.set-row-done').first().click(); await wait(p, 250); await side(p, '.set-row-edit .btn-log-set', true, 'save a set'); await p.fill('.set-note-in', 'Felt heavy'); await p.locator('.set-row-edit .btn-log-set').click(); await wait(p, 300);
  ok(await p.evaluate(() => { const n = document.querySelector('.set-note').getBoundingClientRect(), c = document.querySelector('.set-row-done .set-check').getBoundingClientRect(); return n.left > c.right - 1 && n.width > 40; }), 'a note has its place'); await clean(p, 'large');
};
await Promise.all([A, B, C].map(async (f) => { try { await f(); } catch (e) { ok(false, `${f.name}: ${e.message.split('\n').slice(0, 3).join(' ')}`); } })); await end('left');
