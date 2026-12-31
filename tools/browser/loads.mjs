// What to put on the bar, said before the workout starts: the same number on every page as in the logger, for everyone.
import { ok, open, wait, S, txt, go, clean, end, st, W, NOW } from './lib.mjs';
const D = 864e5, num = (t) => (/try|^$/.test(t) ? null : parseFloat(t.replace(/^[^\d]*/, '').replace(/,/g, '')) || null);
const said = (p, box) => p.evaluate((b) => [...document.querySelectorAll(`${b} .ex-list > .ex-row, ${b} .ex-list .ex-pair .ex-row, ${b} .today-list .ex-row`)].map((x) => [/openExDetail\('([^']+)'/.exec(x.getAttribute('onclick'))[1], x.querySelector('.ex-load')?.textContent || '']), box);
const logger = (p) => p.evaluate(() => [...document.querySelectorAll('.session-ex-block')].map((x, i) => [x._ex.exId, x._ex.timed ? '' : document.getElementById(`wi-${i}`)?.value || '']));
const same = async (p, box, start, w) => {
  const a = await said(p, box); ok(a.length > 2, `${w}: a list (${a.length})`); await p.evaluate(start); await wait(p, 600); const b = await logger(p);
  ok(a.length === b.length, `${w}: as many (${a.length}, ${b.length})`);
  a.forEach(([id, t], i) => ok(id === b[i]?.[0] && (num(t) || 0) === (parseFloat(b[i][1]) || 0), `${w}: ${id} says "${t}", the logger ${b[i]?.[1]}`));
  await p.evaluate(() => discardActiveWorkout()); await wait(p, 400); return a; };
const press = (box) => new Function(`document.querySelector('${box} .btn-fire').click()`);

const A = async () => { // Someone with ten weeks of training, on each page.
  const p = await open(st()); let a = await same(p, '#page-dashboard', press('#page-dashboard'), 'Today'); ok(a.filter((x) => num(x[1])).length >= 5, 'most have a weight');
  const t = await txt(p, '#page-dashboard'), up = await p.locator('#page-dashboard .ex-load .ex-up').count(); ok(up > 0 === /more than last time/.test(t), 'the arrow is explained');
  await go(p, 'workout'); const b = await same(p, '#page-workout', press('#page-workout'), 'Workout'); ok(JSON.stringify(a) === JSON.stringify(b), 'Today and Workout agree');
  for (const [id, t2] of a.filter((x) => num(x[1])).slice(0, 4)) { await p.evaluate((x) => openExDetail(x), id); await wait(p, 350); const n = await txt(p, '.ex-nums'); ok(n.includes(t2.replace(/^up to |^↑up to |^about /, '').replace(/ each$/, '')), `its page agrees: ${t2} / ${n}`); await p.keyboard.press('Escape'); await wait(p, 300); }
  await go(p, 'overload'); await same(p, '#page-overload', press('#page-overload'), 'Full body'); await clean(p, 'pages'); };

const B = async () => { // A weigh-in since, kilos, few plates, weight on a pull-up, no suggestions.
  const u = st(); const sets = (w, reps, n = 3) => Array.from({ length: n }, () => ({ completed: true, weight: w, reps })), did = (id, w, reps) => ({ exId: id, exName: id, targetSets: 3, targetReps: '8–12', sets: sets(w, reps) });
  const list = [['bench_bb', '8–12'], ['pullup', '5–8'], ['row_bb', '8–12'], ['squat_bb', '5'], ['bench_db', '8–12'], ['plank', '30s'], ['pushup', '8–15'], ['curl_db', '10–12']].map(([id, reps]) => ({ id, sets: 3, reps }));
  const base = { bodyLog: [{ id: 1, date: '2026-12-23', weight: 120 }], sessions: [{ id: 1, date: new Date(NOW - 3 * D).toISOString(), workoutLabel: 'x', workoutType: 'strength', exercises: [did('bench_bb', 100, 12), did('pullup', 10, 8), did('pushup', 0, 9)] }], prs: {} };
  for (const [name, o] of [['a new weight', {}], ['kilos', { settings: { ...u.settings, weightUnit: 'kg' } }], ['few plates', { gymProfiles: [], activeGymId: null, settings: { ...u.settings, plates: { lbs: { 45: 1, 25: 1, 10: 1 }, kg: null } } }], ['two dumbbells', { gymProfiles: [], activeGymId: null, settings: { ...u.settings, dumbbells: { lbs: [10, 30], kg: [] } } }], ['no suggestions', { settings: { ...u.settings, progression: 'none' } }], ['nothing yet', { sessions: [], bodyLog: [] }], ['no weight known', { sessions: [], bodyLog: [], profile: { ...u.profile, weight: null } }]]) {
    const p = await open(st({ ...base, ...o })); const r = await p.evaluate(async (l) => { const V = await import('/src/components/session-view.js'); const d = document.createElement('div'); d.id = 't'; d.innerHTML = V.exListHTML(l, V.load()); document.querySelector('#page-dashboard').prepend(d); return d.innerText; }, list);
    const a = Object.fromEntries(await same(p, '#t', new Function(`startActiveWorkout('x', 'X', ${JSON.stringify(list)}, 'strength')`), name)); ok(!/undefined|NaN|null/.test(r), `${name}: words`); ok(a.plank === '', `${name}: a hold has none`);
    if (name === 'a new weight') { ok(/^↑up to 1\d\d/.test(a.bench_bb) && /up to \+15 lbs|up to \+12/.test(a.pullup) && a.pushup === 'try 10' && /^about/.test(a.squat_bb), `each kind: ${JSON.stringify(a)}`); }
    if (name === 'no suggestions') ok(/^100/.test(a.bench_bb), `the last weight: ${a.bench_bb}`); await clean(p, name); await p.context().close().catch(() => {}); } };

const C = async () => { // A program that adds weight each time, an easy week, a session on another day, one already done.
  const run = (week) => ({ goalProgram: { id: 'squat_5x5', main: true, startedAt: NOW - 70 * D, on: [1, 3, 5], done: Array.from({ length: (week - 1) * 3 }, (_, i) => `w${1 + Math.floor(i / 3)}d${i % 3}`) } });
  for (const w of [1, 3, 4, 8]) { const p = await open(st(run(w))); if (!await p.locator('#page-dashboard .today-list').count()) { ok(false, `week ${w}: nothing to do`); continue; }
    const a = await same(p, '#page-dashboard', press('#page-dashboard'), `program, week ${w}`); await go(p, 'programs'); await p.evaluate(() => programOpen('squat_5x5')); await wait(p, 400);
    const all = await said(p, '#program'); ok(a.every(([id, t]) => all.some(([x, y]) => x === id && y === t)), `week ${w}: its page agrees`); await clean(p, `program ${w}`); await p.context().close().catch(() => {}); }
  const p = await open(st()); await go(p, 'schedule'); await p.evaluate(() => scheduleOpen('Friday')); await wait(p, 400); ok(await p.locator('#sched .ex-load').count() > 3, 'Friday has its weights'); await p.evaluate(() => closeSheet('sched')); await wait(p, 350);
  await p.evaluate(() => scheduleOpen('Tuesday')); await wait(p, 400); if (/Done/.test(await txt(p, '#sched'))) ok(!await p.locator('#sched .ex-load').count(), 'one done has none'); };

const E = async () => { // Damaged saves, the largest text on a small light phone.
  const u = st(); for (const [i, sessions] of [[0, [null, 5, { exercises: 'x' }, { date: 'x', exercises: [null, { exId: 'bench_bb', sets: [null, { completed: true, weight: '<img src=x onerror=alert(1)>', reps: 'NaN' }] }] }]], [1, [{ date: new Date(NOW - D).toISOString(), workoutLabel: 'x', exercises: u.program.phaseWorkouts.phase1.Thursday.exercises.map((e) => ({ exId: e.id, sets: [{ completed: true, weight: 1e308, reps: -4 }] })) }]]]) { const p = await open(st({ sessions, workoutLog: [] })); await go(p, 'workout'); ok(!/undefined|NaN|Infinity|<img/.test(await txt(p, '#page-workout')) && await p.locator('#page-workout .ex-load').count() > 2, `damaged ${i}`); await clean(p, `damaged ${i}`); }
  const p = await open(st({ settings: { ...u.settings, textSize: 160, theme: 'day', gamify: false } })); await p.setViewportSize({ width: W < 800 ? 360 : W, height: 740 }); await go(p, 'workout'); ok(await p.evaluate(() => [...document.querySelectorAll('#page-workout .ex-row')].every((r) => r.scrollWidth <= r.clientWidth + 1 && r.querySelector('.ex-row-main').clientWidth > 90)), 'names keep their room'); if (process.env.SHOT) { await p.locator('#page-workout .ex-h').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.env.SHOT}/big.png` }); } await clean(p, 'largest'); };
const F = async () => { // One entry that is not one must not stop the rest of the save from being cleaned.
  const X = '<img src=x onerror="window.__x=1">', junk = [5, 'x', [], { exercises: 'x' }, { date: 5, label: X, exercises: [5, { exId: "a')", sets: 'x' }] }];
  for (const o of [{ sessions: junk }, { workoutLog: junk, cardioLog: junk, activityLog: junk, nutritionLog: junk, bodyLog: junk, sleepLog: junk }, { program: 'x' }, { profile: 5 }]) { const p = await open(st({ ...o, savedWorkouts: [{ id: 1, name: X, exercises: [{ id: 'bench_bb' }] }], customExercises: { "x');alert(1)": { name: X } } }));
    if (o.program) { ok(/What should we call you/.test(await txt(p, 'body')) && !await p.evaluate(() => window.__x), 'with no plan it asks again'); await clean(p, 'no plan'); continue; }
    for (const x of ['workout', 'history', 'train', 'library']) await go(p, x); ok(await p.evaluate(() => !window.__x && !document.querySelector('img[src=x]') && document.querySelectorAll('.page').length > 25), `cleaned: ${Object.keys(o)}`); await clean(p, `junk in ${Object.keys(o)}`); } };
await Promise.all([A(), B()]); await Promise.all([C(), E(), F()]); await end('loads');
