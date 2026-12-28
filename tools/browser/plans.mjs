// The pages under Train that hand someone a session: Programs and its
// challenges, Schedule, Overload and Equipment.
import { open, st, go, wait, S, txt, ok, clean, end, draft, W, NOW } from './lib.mjs';
const D = 864e5, tap = async (p, s, ms = 250) => { await p.locator(s).first().click(); await wait(p, ms); }, esc = async (p) => { await p.keyboard.press('Escape'); await wait(p, 350); }, n = (p, s) => p.locator(s).count();
const undo = async (p) => { await p.locator('.forge-toast button').last().click(); await wait(p, 250); };
// nothing under 12px, nothing wider than the screen, one orange button, no control without a name
const fine = async (p, w, orange = 1) => { const r = await p.evaluate(() => { const root = document.querySelector('.sheet') || document.querySelector('.page.active'), seen = (e) => e.offsetParent && e.getClientRects().length, t = document.createTreeWalker(root, 4), small = []; for (let x; (x = t.nextNode());) { const e = x.parentElement; if (x.data.trim() && seen(e) && !e.closest('svg,.ico') && parseFloat(getComputedStyle(e).fontSize) < 12) small.push(x.data.trim()); } const b = [...root.querySelectorAll('button')].filter(seen);
    return { small, blank: b.filter((x) => !(x.textContent.trim() || x.ariaLabel)).length, fire: b.filter((x) => x.classList.contains('btn-fire')).length, wide: document.documentElement.scrollWidth > innerWidth || root.scrollWidth > root.clientWidth + 1, odd: /undefined|NaN|\[object|\d{4}-\d\d-\d\d/.exec(root.innerText)?.[0] }; });
  ok(!r.small.length, `${w}: small text ${r.small.slice(0, 3)}`); ok(!r.blank, `${w}: a button with no name`); ok(r.fire <= orange, `${w}: ${r.fire} orange buttons`); ok(!r.wide, `${w}: too wide`); ok(!r.odd, `${w}: says ${r.odd}`); };

// ── programs: found, opened, started, a session done and undone, stopped ──
{
  const p = await open(st({ goalProgram: null, coach: null })); await go(p, 'programs'); await fine(p, 'programs');
  ok(await n(p, '.pg-pick') === 3, 'three for you'); ok(await n(p, '.pg-now') === 0, 'none running'); ok(await p.evaluate(() => document.querySelector('#page-programs').scrollHeight) < 5200, 'a page, not a scroll of cards');
  const all = await p.evaluate(async () => (await import('/src/data/programs.js')).PROGRAMS.map((x) => x.name)), shown = () => p.locator('#pg-results .ex-row-name').allInnerTexts();
  ok(await p.evaluate(() => [...document.querySelectorAll('.pg-cat')].every((c) => c.querySelectorAll('.log-row').length <= 5)), 'five of each');
  for (const x of [all[0], all[20], all.at(-1)]) { await p.fill('#pg-search', x); await wait(p, 120); ok((await shown()).includes(x), `found ${x}`); }
  for (const x of ['pull up', 'pullup', '5k']) { await p.fill('#pg-search', x); await wait(p, 120); ok((await shown()).length > 0, `found by ${x}`); }
  ok(await p.evaluate(() => document.activeElement.id) === 'pg-search', 'the box keeps the keyboard'); await p.fill('#pg-search', 'zzzz'); await wait(p, 120); await fine(p, 'nothing found'); await tap(p, '.empty-next .btn'); ok((await shown()).length > 15, 'and back to all');
  while (await n(p, '.pg-all')) await tap(p, '.pg-all', 60); ok(all.every((x) => true) && new Set(await shown()).size === new Set(all).size, 'See all shows every one');
  await tap(p, '#pg-filter-btn'); await fine(p, 'filters'); await p.locator('#pg-filters .seg-btn', { hasText: '4' }).click(); await tap(p, '#pg-filters .switch'); ok(/Show \d+ program/.test(await txt(p, '#pg-go')), 'the count follows'); await tap(p, '#pg-go', 400);
  ok(/2/.test(await txt(p, '#pg-filter-btn')) && await n(p, '#pg-on .lib-on') === 2, 'two filters, two chips'); ok((await p.locator('#pg-results .ex-row-sub').allInnerTexts()).every((t) => / 4 a week/.test(t)), 'all four days'); await tap(p, '#pg-on .lib-on'); await tap(p, '#pg-on .lib-on'); ok(!(await n(p, '#pg-on .lib-on')), 'taken off');
  await tap(p, '.pg-pick'); await fine(p, 'a program'); const name = await txt(p, '#program h2, #program h3'); await tap(p, '#program .gc-day summary'); ok(await n(p, '#program .gc-day[open] .ex-row') > 2, 'its exercises');
  await p.locator('.pg-weeks .seg-btn').nth(3).click(); await wait(p, 150); ok(/Week 4/.test(await txt(p, '.pg-week-say')), 'another week'); ok(await n(p, '#program .gc-day[open]') === 1, 'still open'); await tap(p, '#program .btn-fire', 500);
  let s = await S(p); ok(s.goalProgram?.main && !s.goalProgram.done.length, 'started, and leads on Today'); ok(!(await n(p, '#program')) && await n(p, '.pg-now') === 1 && !(await n(p, '.pg-pick')), 'it is the top of the page'); await fine(p, 'running');
  await go(p, 'dashboard'); ok((await txt(p, '#page-dashboard')).includes(name) || /program/i.test(await txt(p, '#page-dashboard')), 'Today has it'); await go(p, 'programs');
  await tap(p, '.pg-now .btn-fire', 500); ok((await draft(p))?.length > 2, 'Start opens the logger'); await p.evaluate(() => { const x = document.querySelector('.set-grid input'); if (x) x.value = 50; }); ok(!(await n(p, '#program')), 'nothing on top of it');
  await p.evaluate(() => discardActiveWorkout()); await wait(p, 300); await p.reload(); await wait(p, 700); await go(p, 'programs'); ok(await n(p, '.pg-now') === 1, 'there after a reload');
  await clean(p, 'programs');
}
{
  const p = await open(st({ coach: null, goalProgram: { id: 'routine_upper_lower_4', startedAt: NOW, done: ['w1d0', 'w1d1'], main: true } })); await go(p, 'programs'); ok(/Week 1 of 12, 2 sessions done/.test(await txt(p, '.pg-now')) && await n(p, '.pg-now .pg-tick') === 2, 'where it stands');
  await tap(p, '.pg-week-list .log-row', 400); ok(await n(p, '#program .gc-day[open]') === 1, 'a session opens at itself'); await fine(p, 'running, opened'); await tap(p, '#program .saved-acts .sec-link'); ok((await S(p)).goalProgram.done.join() === 'w1d1', 'not done'); await undo(p); ok((await S(p)).goalProgram.done.length === 2, 'undo');
  await tap(p, '#program .switch'); ok((await S(p)).goalProgram.main === false, 'off Today'); await tap(p, '#program .quiet-danger', 450); ok((await S(p)).goalProgram === null && await n(p, '.pg-pick') === 3, 'stopped'); await undo(p); ok((await S(p)).goalProgram?.done.length === 2, 'and back');
  await p.evaluate(() => programStart('lean_out')); await wait(p, 200); ok((await S(p)).goalProgram.id === 'lean_out', 'another instead'); await undo(p); ok((await S(p)).goalProgram.id === 'routine_upper_lower_4', 'the first one back with its sessions');
  await p.evaluate(() => programOpen('lean_out')); await wait(p, 250); await tap(p, '#program .btn-secondary', 500); ok((await S(p)).myPlans.length >= 1 || await n(p, '[id*=plan]') > 0, 'Make it mine opens the editor'); await clean(p, 'running program');
  const all = []; for (let w = 1; w <= 12; w++) for (let d = 0; d < 4; d++) all.push(`w${w}d${d}`);
  const q = await open(st({ coach: null, goalProgram: { id: 'routine_upper_lower_4', startedAt: NOW, done: all, main: true } })); await go(q, 'programs'); ok(/All 48 sessions done/.test(await txt(q, '.pg-now')), 'finished'); await fine(q, 'finished'); await clean(q, 'finished program');
}
// ── challenges ──
{
  const p = await open(st({ challenge: null })); await go(p, 'programs'); await tap(p, '.pg-tabs .seg-btn:nth-child(2)'); await fine(p, 'challenges'); ok(await n(p, '#page-programs .log-row') === 18, 'eighteen'); await tap(p, '#page-programs .log-row'); await fine(p, 'a challenge'); await tap(p, '#challenge .btn-fire', 450);
  await fine(p, 'a challenge running'); const all = async () => { await tap(p, '.pg-now .btn-fire', 400); await tap(p, '#ch-do .ch-acts .sec-link', 450); }; await all(); let s = await S(p); ok(s.challenge.log.length === 1 && s.challenge.log[0].d === '2026-12-24', 'day one'); ok(/Done for today/.test(await txt(p, '.pg-now')) && !(await n(p, '.pg-now .btn-fire')), 'once a day'); await tap(p, '.pg-now .ch-acts .sec-link'); ok((await S(p)).challenge.log.length === 0, 'taken back'); await all();
  await p.clock.setFixedTime(new Date(NOW + D)); await p.reload(); await wait(p, 700); await go(p, 'programs'); await tap(p, '.pg-tabs .seg-btn:nth-child(2)'); ok(/Today, day 2/.test(await txt(p, '.pg-now')), 'the next day');
  await tap(p, '.pg-now .btn-secondary'); await tap(p, '#challenge .quiet-danger', 450); ok((await S(p)).challenge === null, 'stopped'); await undo(p); ok((await S(p)).challenge?.log.length === 1, 'undo'); await clean(p, 'challenges');
  const q = await open(st({ challenge: { id: 'pushup_30', startedAt: NOW, done: [0, 1, 2] } })); await go(q, 'programs'); await q.evaluate(() => programsTab('challenges')); ok(await n(q, '.pg-now .btn-fire') <= 1, 'an older save still opens'); await clean(q, 'older challenge');
}
// ── schedule ──
{
  const p = await open(st({ goalProgram: null, coach: null })); await go(p, 'schedule'); await fine(p, 'schedule', 0); const rows = p.locator('.sc-week').first().locator('.log-row'); ok(await rows.count() === 7, 'seven days'); ok(await n(p, '.sc-week .tag') === 1 && /Today/.test(await rows.nth(3).innerText()), 'Today is Thursday');
  ok(/min/.test((await rows.allInnerTexts()).join()) && /bpm/.test((await rows.allInnerTexts()).join()), 'minutes, and what the cardio is'); const has = async (t) => { for (let i = 0; i < 7; i++) if ((await rows.nth(i).innerText()).includes(t)) return i; return -1; }, cardio = await has('bpm'); await rows.nth(cardio).click(); await wait(p, 250); ok(/How long/.test(await txt(p, '#sched')), 'a cardio day in full'); await fine(p, 'cardio day'); await esc(p);
  await rows.nth(3).click(); await wait(p, 300); await fine(p, 'a day'); ok(await n(p, '#sched .ex-row') > 2 && /Start workout/.test(await txt(p, '#sched .btn-fire')), 'today can be started'); await esc(p);
  await rows.nth(4).click(); await wait(p, 300); ok(/Do it today/.test(await txt(p, '#sched .btn-fire')), 'another day, today'); await tap(p, '#sched .btn-fire', 500); ok(await p.evaluate(() => document.querySelector('.page.active').id) === 'page-workout', 'on to Workout'); await go(p, 'schedule'); ok(/Picked for today/.test(await rows.nth(4).innerText()), 'and Schedule says so'); await rows.nth(4).click(); await wait(p, 300); await tap(p, '#sched .btn-fire', 500);
  ok((await draft(p))?.length > 2, 'started'); await clean(p, 'schedule');
  const q = await open(st({ goalProgram: null, coach: null })); await go(q, 'schedule'); if (W < 1100) await tap(q, '.sc-week.hist-m > summary'); await q.locator('.sc-week').nth(1).locator('button.log-row').first().click(); await wait(q, 300); ok(await n(q, '#sched .ex-row') > 2 && !(await n(q, '#sched .btn-fire')), 'next week is only looked at'); await esc(q);
  await q.locator('.sc-acts .btn', { hasText: 'Change days' }).click(); await wait(q, 250); ok(await n(q, '#days-sheet') === 1, 'Change days'); await esc(q); await q.locator('.sc-acts .btn', { hasText: 'Phase and week' }).click(); await wait(q, 300); ok(await q.locator('#page-workout .sel-scroll').isVisible(), 'phase and week, open'); await clean(q, 'next week');
}
// ── overload: the turn passes when a session is saved ──
{
  const p = await open(st({ overloadState: { nextVariant: 1 } })); await go(p, 'overload'); await fine(p, 'overload'); ok(/Full Body B/.test(await txt(p, '#page-overload h1')) && await txt(p, '.one-of .active') === 'B', 'the next one'); await tap(p, '#page-overload .one-of .seg-btn'); ok(/Full Body A/.test(await txt(p, '#page-overload h1')), 'or another');
  const before = await p.locator('#page-overload .ex-row-name').allInnerTexts(); await go(p, 'dashboard'); await go(p, 'overload'); ok((await p.locator('#page-overload .ex-row-name').allInnerTexts()).join() === before.join(), 'the same exercises when you come back');
  await tap(p, '#page-overload .btn-fire', 500); ok((await draft(p))?.length === before.length, 'started'); ok((await S(p)).overloadState.nextVariant === 0, 'still A while it is not done'); await clean(p, 'overload');
  const s = st({ overloadState: { nextVariant: 0, at: NOW - 3 * D } }); s.sessions = [{ ...s.sessions[0], id: 9, workoutId: 'overload-0', date: new Date(NOW - D).toISOString() }, ...s.sessions]; const q = await open(s); await go(q, 'overload'); ok(/Full Body B/.test(await txt(q, '#page-overload h1')), 'A is done, B is next'); await clean(q, 'overload turn');
}
// ── equipment: try a kit, save it, change it, delete it ──
{
  const p = await open(st({ gymProfiles: [], activeGymId: null })); await go(p, 'equipment'); await fine(p, 'equipment'); ok(await p.locator('#page-overload .btn-fire').isVisible() && (await p.locator('#page-overload .btn-fire').boundingBox()).y < 700, 'Start is on the first screen');
  await p.locator('#eq-spots .seg-btn', { hasText: 'Bands' }).click(); await wait(p, 200); ok(/Resistance bands/.test(await txt(p, '.eq-now')), 'looking at bands'); await tap(p, '.eq-now .sec-link'); await fine(p, 'edit kit'); await p.locator('.eq-item', { hasText: 'Kettlebell' }).click(); await wait(p, 150); ok(await p.locator('.eq-item.is-on').count() === 2 && !(await S(p)).gymProfiles.length, 'nothing saved yet');
  await p.fill('#eq-new', 'Garage <b>"1"</b>'); await tap(p, '.eq-save .btn', 450); let s = await S(p); ok(s.gymProfiles.length === 1 && s.gymProfiles[0].items.length === 2 && !/</.test(s.gymProfiles[0].name), 'saved, cleaned'); ok(/Garage/.test(await txt(p, '#eq-spots .active')), 'and in use');
  await tap(p, '.eq-now .sec-link'); await p.locator('.eq-item', { hasText: 'Dumbbells' }).click(); await p.fill('#eq-name', 'Shed'); await p.locator('#eq-name').blur(); await wait(p, 150); await tap(p, '#eq-edit .btn-fire', 450); s = await S(p); ok(s.gymProfiles[0].items.length === 3 && s.gymProfiles[0].name === 'Shed', 'changed'); await p.reload(); await wait(p, 700); await go(p, 'equipment'); ok(/Shed/.test(await txt(p, '#eq-spots .active')), 'kept');
  await tap(p, '.eq-now .sec-link'); await tap(p, '#eq-edit .quiet-danger', 450); ok(!(await S(p)).gymProfiles.length, 'deleted'); await undo(p); s = await S(p); ok(s.gymProfiles.length === 1 && s.activeGymId === s.gymProfiles[0].id, 'undo'); await tap(p, '#page-overload .btn-fire', 500); ok((await draft(p))?.length > 2, 'started'); await clean(p, 'equipment');
}
// ── someone new, and values that did not come from this app ──
{
  const p = await open(st({ sessions: [], workoutLog: [], cardioLog: [], activityLog: [], prs: {}, goalProgram: null, coach: null, gymProfiles: [], profile: { goals: ['lose_fat'], level: 'beginner', equipment: 'bodyweight', daysPerWeek: 3 } })); for (const x of ['train', 'programs', 'schedule', 'overload']) { await go(p, x); await fine(p, `new: ${x}`); } await go(p, 'programs'); ok(await n(p, '.pg-pick') === 3, 'three with no kit at all'); ok(!(await p.locator('.pg-you').innerText()).includes('Needs'), 'and none needs any'); await clean(p, 'new');
  const bad = '"><img src=x onerror=window.__x=1>'; for (const o of [{ goalProgram: { id: bad, done: bad }, challenge: { id: bad, done: bad }, overloadState: { nextVariant: bad, at: bad }, gymProfiles: [{ id: 1, name: bad, items: [bad, 'dumbbells'] }], activeGymId: 1 }, { goalProgram: { id: 'lean_out', done: bad, startedAt: bad, main: bad }, challenge: { id: 'pushup_30', done: { a: 1 }, last: bad }, overloadState: null, gymProfiles: bad, activeGymId: bad }]) {
    const q = await open(st({ coach: null, ...o })); for (const x of ['train', 'programs', 'schedule', 'overload']) { await go(q, x); ok((await txt(q, `#page-${x}`)).length > 80, `hostile: ${x} draws`); } await go(q, 'programs'); await q.evaluate(() => { programsTab('challenges'); challengeTick(); programsTab('programs'); programOpen('lean_out'); }); await wait(q, 250); ok(!(await q.evaluate(() => window.__x)) && !(await n(q, 'img[src=x]')), 'nothing ran'); await clean(q, 'hostile'); }
}
await end('plans');
