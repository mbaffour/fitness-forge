// Today, as each kind of day: to train, done, off, missed, brand new, and
// with something else done on it.
import { ok, open, wait, S, go, txt, clean, end, st, ph, NOW } from './lib.mjs';
const T = '#page-dashboard', C = '.today-card', DAY = 864e5, empty = { workoutLog: [], sessions: [], cardioLog: [], bodyLog: [], sleepLog: [], prs: {}, activityLog: [], nutritionLog: [] };
let sec = 0;
const add = async (p, f) => { await p.clock.setFixedTime(await p.evaluate(() => Date.now()) + ++sec * 1000); await p.evaluate(f); await go(p, 'progress'); await go(p, 'dashboard'); await wait(p, 250); };
const lift = (o) => `(async () => { const X = await import('/src/store.js'), s = structuredClone(X.state.sessions.find((y) => !y.game && y.workoutType !== 'mobility')); delete s.id; X.logSession({ ...s, date: new Date().toISOString(), ...${JSON.stringify(o)} }); })()`;
const heads = (p) => p.locator(`${T} h2:not(.brief-h)`).allInnerTexts(), fires = (p) => p.locator(`${T} .btn-fire:visible`).count();

const train = async () => {
  const p = await open(st({ settings: { ...st().settings, gamify: true }, gamify: { seen: null } })); await go(p, 'dashboard'); await wait(p, 1400); await p.locator('.gm-lu .btn-fire').click(); await wait(p, 500);
  ok(/Start workout/.test(await txt(p, C)) && await fires(p) === 1, 'one main button'); const h = await heads(p);
  ok(!h.includes('Fresh muscles') && !h.includes('Volume') && !h.includes('Recent') && h.includes('This week'), h.join());
  ok(await p.locator(`${T} .nudge`).count() <= 1, 'one question at most'); ok(await p.locator(`${T} .gm-player`).count() === 1, 'rank');
  if (ph) ok(await p.evaluate(() => document.querySelector('.today-card').getBoundingClientRect().top < document.querySelector('.nudge')?.getBoundingClientRect().top), 'the workout comes first');
  const n = await p.locator(`${C} .ex-row:visible`).count(); await p.locator('.today-more').click(); await wait(p, 150);
  ok(await p.locator(`${C} .ex-row:visible`).count() > n && !await p.locator('.today-more').count() && await p.evaluate(() => location.hash) !== '#workout', 'the rest opens in place');
  const days = p.locator(`${T} .wk-day`); ok(await days.count() === 7 && /trained/.test(await days.nth(0).getAttribute('aria-label')) && /Lower Body B/.test(await days.nth(4).getAttribute('aria-label')), 'days say what they hold');
  ok((await days.nth(0).boundingBox()).height >= 44, 'and can be tapped'); await days.nth(0).click(); await wait(p, 350); ok(await p.locator('#workout').count() === 1, 'a trained day opens'); await p.keyboard.press('Escape'); await wait(p, 300);
  await p.locator('.wk-foot button', { hasText: 'lifted' }).click(); await wait(p, 300); ok(await p.evaluate(() => location.hash) === '#analytics', 'weight lifted leads on'); await clean(p, 'train');
};
const side = async () => {
  const p = await open(st()); await add(p, lift({ workoutType: 'mobility', workoutLabel: 'Stretch', workoutId: 'stretch' }));
  ok(/Start workout/.test(await txt(p, C)) && /Done today[\s\S]*Stretch/.test(await txt(p, C)), 'a stretch is not the workout');
  await add(p, lift({ workoutLabel: 'Deck of 13 cards', workoutId: 'game-deck', game: { k: 'deck', n: 13, lv: 1, seed: 1, ids: [], turn: 13, sec: 300, reps: 90, all: true } })); ok(/Start workout/.test(await txt(p, C)) && /Deck of 13/.test(await txt(p, C)), 'nor is a deck of cards');
  await add(p, "import('/src/store.js').then((X) => X.addCardioEntry({ date: new Date().toISOString(), type: 'run', activity: 'run', source: 'gps', timeSec: 1500, distM: 4800, distanceMiles: 2.98, durationMinutes: 25 }))"); ok(/Start workout/.test(await txt(p, C)) && /2\.98 mi/.test(await txt(p, C)), 'nor a run');
  await add(p, lift({ workoutId: 'saved-1', workoutLabel: 'Something else' })); const t = await txt(p, C); ok(/Completed/.test(t) && /Something else/.test(t) && /Upper Body B was planned for today/.test(t) && /Also today/.test(t), t.slice(0, 260));
  ok((await heads(p)).includes('Fresh muscles') && !/Build a/.test(await txt(p, T)), 'no second workout pushed'); await clean(p, 'side');
};
const off = async () => {
  const p = await open(st(), { day: NOW + 2 * DAY }); await go(p, 'dashboard'); let t = await txt(p, C); ok(/Start activity/.test(t) && /Log it after/.test(t) && /Upper Body B from Thursday is still to do/.test(t), 'cardio day');
  ok(await fires(p) === 1 && (await heads(p)).includes('Fresh muscles'), 'one main button, and what is fresh'); ok(await p.evaluate(() => [...document.querySelectorAll('#page-dashboard .card')].every((c) => c.getBoundingClientRect().right <= innerWidth)), 'cards fit the screen');
  await add(p, "import('/src/store.js').then((X) => X.addCardioEntry({ date: new Date().toISOString(), type: 'run', activity: 'run', source: 'gps', timeSec: 1500, distM: 4800, distanceMiles: 2.98, durationMinutes: 25 }))");
  t = await txt(p, C); ok(/Completed/.test(t) && /2\.98/.test(t) && !/Start activity/.test(t) && !/Also today/.test(t), 'the run was the day: ' + t.slice(0, 120)); ok(!await fires(p), 'nothing left to press');
  await p.locator(`${C} button`, { hasText: 'View activity' }).click(); await wait(p, 350); ok(await p.evaluate(() => location.hash) === '#past', 'opens it'); await clean(p, 'off');
};
const sunday = async () => {
  const p = await open(st(), { day: NOW + 3 * DAY }); await go(p, 'dashboard'); ok(/Stretch/.test(await txt(p, C)), 'a rest day');
  await add(p, "import('/src/store.js').then((X) => { X.state.hiitState = { ...X.state.hiitState, logs: [{ date: X.localDateStr(), type: 'Tabata', mins: 12, ts: Date.now() }] }; X.save(); })"); const t = await txt(p, C); ok(/Tabata/.test(t) && /12 min/.test(t.replace(/\s+/g, ' ')), t.slice(0, 100)); await clean(p, 'sunday');
};
const fresh = async () => {
  const p = await open(st(empty)); await go(p, 'dashboard'); ok((await heads(p)).join() === 'This week' && /Start workout/.test(await txt(p, C)), (await heads(p)).join()); ok(!await p.locator('.wk-foot').count(), 'no zeros'); await clean(p, 'new');
};
const odd = async () => {
  const base = st(), x = '"><img src=x onerror=alert(1)>';
  const p = await open({ ...base, settings: { ...base.settings, theme: 'day', textSize: 137 }, workoutLog: [null, { date: 'x' }, ...base.workoutLog], activityLog: [{ id: 1, date: '2026-12-24', type: 'Custom', notes: x, durationMin: 30 }, null], hiitState: { logs: [null, { date: '2026-12-24', type: x, mins: 'x' }] } });
  await go(p, 'dashboard'); await wait(p, 300); ok(!await p.locator(`${T} img[src="x"]`).count() && /Done today/.test(await txt(p, C)), 'nothing runs'); ok(!/NaN|undefined/.test(await txt(p, T)), 'no broken numbers');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll'); await clean(p, 'odd');
};
await Promise.all([train(), side(), off()]); await Promise.all([sunday(), fresh(), odd()]);
await end('today');
