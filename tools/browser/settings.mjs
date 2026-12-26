// Settings and the pages where something is set up: rows that open sheets, what
// each one saves, Project 500 from two answers, the tracker's options, the timer.
import { open, st, go, wait, S, txt, ok, clean, end, W } from './lib.mjs';
const row = async (p, id) => { await p.locator(`[data-row="${id}"]`).click(); await wait(p, 320); }, shut = async (p) => { await p.keyboard.press('Escape'); await wait(p, 300); };
const val = (p, id) => txt(p, `[data-row="${id}"] em`), big = (p, s) => p.evaluate((q) => document.querySelector(q).getBoundingClientRect().height, s);
{
  const p = await open(st()); await go(p, 'settings');
  ok(await big(p, '#page-settings') < (W < 800 ? 2300 : 1500), 'the page is short'); ok(await p.locator('#page-settings .btn-fire').count() === 0, 'nothing shouts');
  for (const id of await p.evaluate(() => [...document.querySelectorAll('#page-settings [data-row]')].map((b) => b.dataset.row))) {
    if (['days', 'import', 'kit', 'equipment', 'gear'].includes(id)) continue; await row(p, id); const n = await p.locator('.modal-overlay').count(); ok(n === 1, `${id} opens one sheet (${n})`); ok(await p.evaluate(() => [...document.querySelectorAll('.modal-overlay :is(input, select, button)')].every((e) => e.labels?.length || e.getAttribute('aria-label') || e.innerText?.trim())), `${id}: everything has a name`); await shut(p); ok(!(await p.locator('.modal-overlay').count()), `${id} closes`);
    ok(await p.evaluate((i) => document.activeElement?.dataset?.row === i, id), `${id} gives the focus back`);
  }
  await row(p, 'rest'); await p.locator('#set-rest button', { hasText: '2 min' }).first().click(); await wait(p, 350); ok((await S(p)).settings.restSeconds === 120 && /2/.test(await val(p, 'rest')), 'rest is kept and shown');
  await row(p, 'theme'); await p.locator('#set-theme .theme-swatch', { hasText: 'Volt' }).click(); await wait(p, 250); ok(await p.evaluate(() => document.documentElement.dataset.theme === 'volt') && await p.locator('#set-theme .theme-swatch.active').innerText().then((t) => /Volt/.test(t)), 'the theme changes with the sheet open'); await shut(p); ok(/Volt/.test(await val(p, 'theme')), 'and the row says so');
  await row(p, 'goals'); await p.locator('#set-goals button', { hasText: 'Get stronger' }).click(); await wait(p, 200); ok((await S(p)).profile.goals.length === 2, 'two goals'); await shut(p);
  await row(p, 'about'); await p.locator('#set-about input').first().fill('Ama "x" <b>'); await p.locator('#set-about .btn-fire').click(); await wait(p, 350); const s = await S(p); ok(/Ama/.test(s.profile.name) && !/[<>"]/.test(s.profile.name), 'the name is cleaned'); ok(s.profile.weight === 184 && s.profile.height >= 178 && s.profile.height <= 182 && s.profile.daysPerWeek === 4, 'the rest is as it was');
  const [d] = await Promise.all([p.waitForEvent('download'), (async () => { await row(p, 'export'); await p.locator('#set-export .set-go').first().click(); })()]); ok(/\.csv$/.test(d.suggestedFilename()), 'a spreadsheet'); await clean(p, 'settings');
}
// someone who has only just looked in
{ const p = await open(st({ profile: null, sessions: [], workoutLog: [], bodyLog: [], cardioLog: [], sleepLog: [], prs: {} })); await go(p, 'settings'); ok(await p.locator('#page-settings .set-go').count() > 6 && !/undefined|NaN|null/.test(await txt(p, '#page-settings')), 'an empty save'); await row(p, 'about'); await shut(p); await clean(p, 'empty'); }
// Project 500: two answers and go, the rest when wanted
{
  const p = await open(st({ p500: null })); await go(p, 'project500'); ok(await p.locator('.p5-setup .p5-in:visible').count() === 3, 'three things asked'); await p.locator('.p5-equip button', { hasText: 'Sled' }).click();
  await p.locator('#p5p-now summary').click(); await p.fill('#p5u-dl3', '99999'); await p.locator('#p5p-now summary').click(); await p.locator('.p5-setup .btn-fire').click(); await wait(p, 200); ok(await p.locator('#p5u-dl3').isVisible() && !(await S(p)).p500, 'a wrong one opens its part');
  await p.fill('#p5u-dl3', '300'); await p.locator('.p5-setup .btn-fire').click(); await wait(p, 300); let q = (await S(p)).p500; ok(q?.status === 'active' && q.prefs.equip.sled === false && q.prefs.equip.trapbar === true && q.baseline.dl3 === 300 && q.baseline.height === 180, 'started, with what was said'); const work = q.lifts.trap_dl.work;
  await p.evaluate(() => p5SetDlWork()); await wait(p, 200); await p.fill('#p5-dl-w', '0'); await p.locator('#p5-dl .btn-fire').click(); ok(await p.locator('#p5-dl').count() === 1, 'no weight, not saved'); await p.fill('#p5-dl-w', '225'); await p.locator('#p5-dl .btn-fire').click(); await wait(p, 300); q = (await S(p)).p500; ok(q.lifts.trap_dl.work === 225 && work !== 225 && !(await p.locator('#p5-dl').count()), 'the deadlift weight'); await clean(p, 'project 500');
}
// tracker and timer
{
  const p = await open(st()); await go(p, 'run'); await p.locator('.rt-more summary').click(); await p.locator('.rt-more .switch').first().click(); await wait(p, 150); ok((await S(p)).settings.run.voice === false && await p.evaluate(() => document.querySelector('.rt-more').open), 'an option, and the list stays open');
  if (W < 800) ok(await p.evaluate(() => { const r = document.querySelector('.rt-chips.is-row'); return r.scrollWidth > r.clientWidth && document.querySelector('.rt-chip.is-on').getBoundingClientRect().right <= innerWidth; }), 'distances in one row, the chosen one in view');
  await go(p, 'timer'); const a = await txt(p, '.it-start'); await p.locator('.it-field .it-step').nth(1).click(); ok(await txt(p, '.it-start') !== a, 'the button says the new time'); await go(p, 'analytics'); await wait(p, 500); ok(await p.evaluate(() => { const v = [...document.querySelectorAll('#an-shape .sets-row b')].map((e) => parseInt(e.textContent, 10)); return v.length > 3 && v.every((x, i) => !i || x <= v[i - 1]); }), 'muscles, most first'); await clean(p, 'tools');
}
await end('settings');
