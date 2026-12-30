// Something hurts (Today, an exercise, the logger, Settings), the + and text size.
import { open, st, go, wait, S, txt, ok, end, W } from './lib.mjs';
import { loads } from '../../src/engine/hurts.js';
const ph = W < 800, shut = async (p) => { await p.keyboard.press('Escape'); await wait(p, 350); }, plus = async (p) => { await p.locator(ph ? '.topbar-add' : '.side-add').click(); await wait(p, 300); };
const ids = (p) => p.evaluate(() => { const d = JSON.parse(localStorage.fitness_forge_active_session || 'null'); return ((d?.session || d)?.exercises || []).map((e) => e.exId); });
const fine = async (p, w) => { ok(!p.errs.length, `${w}: ${p.errs.join(' | ')}`); p.errs.length = 0; const r = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(r[0] <= r[1], `${w}: too wide ${r}`); };
const legs = { id: 7, name: 'Legs', exercises: [{ id: 'squat_bb', sets: 4, reps: '5' }, { id: 'leg_ext', sets: 3, reps: '12' }, { id: 'bench_bb', sets: 3, reps: '8' }] };
// from the +, by hand
{
  const p = await open(st({ savedWorkouts: [legs], settings: { ...st().settings } })); await plus(p); await p.locator('#add button', { hasText: 'Something hurts' }).click(); await wait(p, 350);
  await p.locator('#hurt button', { hasText: 'Knee' }).click(); await wait(p, 200); ok((await S(p)).hurts.knee?.level === 1, 'a knee'); ok(/medical advice/.test(await txt(p, '#hurt')), 'says what it is not');
  await p.locator('#hurt button', { hasText: 'A lot' }).click(); await wait(p, 150); ok((await S(p)).hurts.knee.level === 2, 'a lot'); await p.locator('#hurt .btn-fire').click(); await wait(p, 400);
  ok(/around your knee/.test(await txt(p, '.hu-card')), 'Today says so'); const day = await p.evaluate(async () => (await import('/src/components/session-view.js')).fitToday([{ id: 'squat_bb', sets: 4, reps: '5' }, { id: 'bench_bb', sets: 3, reps: '8' }])); ok(!day.list.some((e) => loads('knee', e.id, 2)) && day.list.some((e) => e.id === 'bench_bb'), 'the session follows');
  await fine(p, 'today, sore'); await p.evaluate(() => savedStart(7)); await wait(p, 500); const l = await ids(p); ok(l.length && !l.some((x) => loads('knee', x, 2)), `a saved workout too (${l})`); await p.evaluate(() => leaveWorkout()); await wait(p, 300);
  await go(p, 'workout'); await fine(p, 'workout, sore'); await go(p, 'library'); await p.evaluate(() => openExDetail('squat_bb')); await wait(p, 400); ok(/Left out while your knee is sore/.test(await txt(p, '#ex-hurt')), 'the exercise page says why');
  await p.locator('#ex-hurt button').click(); await wait(p, 200); ok(/Kept in/.test(await txt(p, '#ex-hurt')) && (await S(p)).hurts.knee.ok.join() === 'squat_bb', 'this one is fine'); await shut(p);
  await go(p, 'dashboard'); await p.locator('.hu-acts button', { hasText: 'better' }).click(); await wait(p, 300); ok(!(await S(p)).hurts.knee && await p.locator('.hu-card').count() === 0, 'better'); await p.locator('.forge-toast button').first().click(); await wait(p, 300); ok((await S(p)).hurts.knee?.ok.length === 1, 'undone'); await fine(p, 'end');
  await p.context().close();
}
// back after a week: what was left out starts lighter
{
  const w = st({ hurts: { back: { t: Date.parse('2026-12-14T10:00:00Z'), level: 2, ok: [] }, shoulder: { t: Date.parse('2026-12-01T10:00:00Z'), level: 1, ok: [] } } }), p = await open(w); ok(/two weeks/.test(await txt(p, '.hu-card')) && /lower back|shoulder/.test(await txt(p, '.hu-card')), 'after two weeks it says to have it looked at');
  await p.evaluate(() => hurtBetter('back')); await wait(p, 200); const s = await S(p), e = Object.keys(s.eased || {}); ok(e.length && e.every((x) => loads('back', x, 2)), `lighter: ${e}`); ok(s.hurts.shoulder && !s.hurts.back, 'the other stays'); await fine(p, 'better');
  await p.context().close();
}
// in the middle of a workout
{
  const p = await open(st({ savedWorkouts: [legs] })); await p.evaluate(() => savedStart(7)); await wait(p, 500); await p.evaluate(() => toggleExMenu(0)); await wait(p, 300); await p.locator('#ex-menu button', { hasText: 'This hurts' }).click(); await wait(p, 400);
  ok(await p.locator('#hurt').count() === 1 && /Knee|Lower back|Hip/.test(await p.locator('#hurt .seg-btn').first().innerText()), 'the likely places first'); await p.locator('#hurt button', { hasText: 'Knee' }).click(); await wait(p, 150); await p.locator('#hurt .btn-fire').click(); await wait(p, 500);
  ok(await p.locator('text=Swap ').count() > 0, 'offers another'); await shut(p); ok((await ids(p)).length === 3, 'and takes no for an answer'); await fine(p, 'logger');
  await p.context().close();
}
// a day where nothing is left, and a hostile save
{ const all = Object.fromEntries(['neck', 'shoulder', 'elbow', 'wrist', 'back', 'hip', 'knee', 'ankle'].map((k) => [k, { t: 1, level: 2, ok: [] }])), p = await open(st({ hurts: all })); for (const x of ['dashboard', 'workout', 'overload', 'bodymap', 'freestyle', 'equipment', 'calisthenics', 'hiit', 'games', 'coach', 'programs', 'myplans', 'settings']) { await go(p, x); await fine(p, `all sore ${x}`); } await p.context().close(); }
{ const p = await open(st({ hurts: { knee: '<img src=x onerror=alert(1)>', '"><img src=x>': { t: 1 }, hip: { t: 'x', level: {} }, back: { t: 5, level: 9, ok: ['<b>', 5, null] } }, settings: { ...st().settings, textSize: '"><b>' } })); ok(await p.locator('.hu-card').count() === 1 && await p.evaluate(() => !document.documentElement.style.fontSize), 'hostile'); await go(p, 'settings'); await fine(p, 'hostile'); await p.context().close(); }
// a plan written while something hurts is the usual plan
{ const p = await open(st({ hurts: { knee: { t: Date.now(), level: 2, ok: [] } } })); const l = await p.evaluate(async () => { const G = await import('/src/engine/generator.js'), S = await import('/src/store.js'); return Object.values(G.generateProgram(S.state.profile).phaseWorkouts.phase1).flatMap((d) => (d.exercises || []).map((e) => e.id)); }); ok(l.some((x) => loads('knee', x, 2)), 'the plan is not written around it'); await p.context().close(); }
// the +
{
  const p = await open(st()); const n0 = await p.evaluate(async () => (await import('/src/store.js')).state.bodyLog.length); await plus(p); ok(await p.locator('#add .set-go').count() === 9, 'nine things'); await p.locator('#add button', { hasText: 'water' }).click(); await wait(p, 250); await fine(p, 'water');
  const w = async () => (await S(p)).nutritionLog.find((d) => d.date === '2026-12-24')?.water || 0; ok(await w() === 1, 'a glass'); await p.locator('.forge-toast button').first().click(); await wait(p, 200); ok(await w() === 0, 'and back');
  for (const [t, s] of [['An activity', '.modal-overlay'], ['Food', '.modal-overlay'], ['Sleep', '.modal-overlay'], ['already did', '#past-sheet']]) { await plus(p); await p.locator('#add button', { hasText: t }).click(); await wait(p, 450); ok(await p.locator(s).count() === 1, `${t} opens`); await fine(p, t); await shut(p); }
  await plus(p); await p.locator('#add button', { hasText: 'Your weight' }).click(); await wait(p, 300); await p.fill('#aw', '3'); await p.locator('#add-weight .btn-fire').click(); ok(/likely/.test(await txt(p, '#aw-bad')), 'not a weight'); await p.fill('#aw', '181.5'); await p.locator('#add-weight .btn-fire').click(); await wait(p, 350);
  let b = (await S(p)).bodyLog; ok(b.some((x) => x.weight === 181.5) && b.length <= n0 + 1, 'weight saved, once a day'); await p.locator('.forge-toast button').first().click(); await wait(p, 200); b = (await S(p)).bodyLog; ok(!b.some((x) => x.weight === 181.5) && b.length === n0, 'weight undone'); await fine(p, 'weight');
  await p.context().close();
}
// text size: every page at the largest, and before the first paint
{
  const p = await open(st({ savedWorkouts: [legs] })); await go(p, 'settings'); await p.locator('[data-row="text"]').click(); await wait(p, 300); await p.locator('#set-text button', { hasText: 'Largest' }).click(); await wait(p, 200); ok((await S(p)).settings.textSize === 137 && await p.evaluate(() => getComputedStyle(document.body).fontSize === '20.55px'), 'largest'); await shut(p);
  const bar = () => p.evaluate(() => { const t = document.getElementById('topbar-title'), s = document.getElementById('stats-strip'); if (innerWidth > 768 || !t.offsetWidth || !s.offsetWidth) return true; const r = document.createRange(); r.selectNodeContents(t); return r.getBoundingClientRect().right <= s.getBoundingClientRect().left; });
  const cut = () => p.evaluate(() => [...document.querySelectorAll('.page.active .btn, .page.active .seg-btn, .mobile-topbar *, .tabbar *, .modal-overlay .btn')].filter((e) => e.offsetWidth && getComputedStyle(e).textOverflow !== 'ellipsis' && (e.scrollWidth > e.clientWidth + 2) && getComputedStyle(e).display !== 'inline').map((e) => e.className + ':' + e.textContent.trim().slice(0, 20)));
  for (const x of await p.evaluate(() => [...document.querySelectorAll('.page')].map((e) => e.id.slice(5)))) { await go(p, x); await wait(p, 80); await fine(p, `largest ${x}`); ok(await bar(), `title under the numbers on ${x}`); const c = await cut(); ok(!c.length, `cut off on ${x}: ${c.slice(0, 4)}`); }
  await p.evaluate(() => savedStart(7)); await wait(p, 500); await fine(p, 'largest logger'); await p.reload(); await wait(p, 500); ok(await p.evaluate(() => document.documentElement.style.fontSize === '137%'), 'kept');
  await p.context().close();
}
if (ph) { const p = await open(st({ settings: { ...st().settings, gamify: true } })); await p.setViewportSize({ width: 360, height: 740 }); for (const x of ['progress', 'settings', 'nutrition']) { await go(p, x); ok(await p.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('topbar-title')); return r.getBoundingClientRect().right <= document.getElementById('stats-strip').getBoundingClientRect().left; }), `narrow bar ${x}`); await fine(p, `narrow ${x}`); } }
await end('hurts');
