// Someone who has used the app for a long time: opening, putting right and
// deleting old workouts, what Progress says, and changing the plan midway.
import { open, st, seed, go, wait, S, txt, ok, clean, end, draft, W, NOW } from './lib.mjs';
const D = 864e5, call = (p, f) => p.evaluate(f), tap = (p, s) => p.locator(s).first().click();
const ses = (id, days, ex, o = {}) => ({ id, date: new Date(NOW - days * D).toISOString(), workoutLabel: 'Push', durationMinutes: 40, notes: '', prExIds: [], totalVolume: 0, ...o, exercises: ex.map(([exId, ...sets]) => ({ exId, exName: exId, targetSets: sets.length, targetReps: '5', sets: sets.map(([weight, reps]) => ({ weight, reps, completed: true })) })) });
const hist = (l, o = {}) => { const v = l.map((s) => ({ ...s, totalVolume: s.exercises.flatMap((e) => e.sets).reduce((a, x) => a + x.weight * x.reps, 0) })).sort((a, b) => (a.date < b.date ? 1 : -1)); return st({ sessions: v, workoutLog: v.map((s) => ({ id: s.id, date: s.date, label: s.workoutLabel, duration: s.durationMinutes, totalVolume: s.totalVolume, notes: s.notes })), prs: {}, ...o }); };

// ── open, edit, undo: a typo that became a record ──
{
  const bad = ses(3, 4, [['bench_bb', [1350, 5], [135, 5]], ['pushup', [0, 12]]], { prExIds: ['bench_bb'] }), good = ses(2, 11, [['bench_bb', [130, 5], [130, 5]]]), old = ses(1, 18, [['bench_bb', [125, 5]]]);
  const p = await open(hist([old, good, bad], { prs: { bench_bb: { weight: 1350, reps: 5, date: bad.date, e1rm: 1575 } } }));
  await go(p, 'history'); await wait(p, 200); ok(await p.locator('#page-history .log-row').count() === 3, 'three listed'); await tap(p, '#page-history .log-row'); await wait(p, 200);
  ok(/1,?350 × 5/.test(await txt(p, '#workout')), 'the sheet shows the sets'); ok(await p.evaluate(() => [...document.querySelectorAll('#workout button')].every((b) => (b.innerText || b.ariaLabel || '').trim())), 'every control has a name');
  await tap(p, '#workout .sure-acts .btn-secondary'); await wait(p, 300); ok(!(await p.locator('#workout').count()), 'the sheet is gone'); ok(await p.locator('.set-row, .set-grid').count() > 2, 'the logger opened');
  ok(!/New record/i.test(await p.locator('body').innerText()), 'no record announced');
  await tap(p, '#set-row-0-0'); await wait(p, 150); await p.locator('.set-row-edit input').first().fill('135'); await p.locator('.set-row-edit .btn-fire, .set-row-edit .btn-log-set').first().click(); await wait(p, 200);
  ok((await draft(p))[0].sets[0].weight === 135, 'the weight is put right in the draft');
  await p.reload(); await wait(p, 700); ok(/changing this workout/.test(await txt(p, '.forge-toast')) && (await draft(p))[0].sets[0].weight === 135, 'a reload keeps the edit');
  await call(p, () => finishActiveWorkout()); await wait(p, 400); let s = await S(p);
  ok(s.sessions.length === 3 && s.workoutLog.length === 3, 'still three workouts'); ok(s.sessions[0].exercises[0].sets[0].weight === 135 && s.sessions[0].date === bad.date, 'changed in place'); ok(s.prs.bench_bb?.weight === 135, `the record is what was lifted: ${JSON.stringify(s.prs.bench_bb)}`);
  ok(s.workoutLog[0].totalVolume === s.sessions[0].totalVolume && s.workoutLog[0].totalVolume < 2000, 'the list has the new total'); ok(!(await p.locator('.session-summary-toast').count()), 'no summary for an edit');
  await p.locator('.forge-toast button').last().click(); await wait(p, 200); s = await S(p); ok(s.sessions[0].exercises[0].sets[0].weight === 1350 && s.prs.bench_bb.weight === 1350, 'undo puts it back');
  // delete, undo, rename
  await go(p, 'history'); await tap(p, '#page-history .log-row'); await wait(p, 200); await tap(p, '#workout .is-danger'); await wait(p, 250); s = await S(p); ok(s.sessions.length === 2 && s.workoutLog.length === 2 && s.prs.bench_bb?.weight === 130, 'deleted, and the record with it');
  await p.locator('.forge-toast button').last().click(); await wait(p, 200); s = await S(p); ok(s.sessions.length === 3 && s.sessions[0].id === 3 && s.prs.bench_bb.weight === 1350, 'undo');
  await tap(p, '#page-history .log-row'); await wait(p, 200); await p.locator('#workout .wk-acts button').first().click(); await p.fill('#workout .wk-name input', '<img src=x onerror=alert(1)>Leg "day"'); await p.keyboard.press('Enter'); await wait(p, 200); s = await S(p);
  ok(/Leg/.test(s.workoutLog[0].label) && !/<img/.test(s.workoutLog[0].label) && s.sessions[0].workoutLabel === s.workoutLog[0].label, 'renamed, cleaned'); ok(!(await p.locator('#workout img[src=x]').count()), 'nothing injected');
  await p.keyboard.press('Escape'); await wait(p, 300); ok(!(await p.locator('#workout').count()), 'Escape closes');
  // from the exercise page
  await call(p, () => openExDetail('bench_bb', null, 'you')); await wait(p, 400); await tap(p, '.ex-hist > button'); await wait(p, 300); ok(await p.locator('#workout').count() === 1, 'opened from the exercise'); await tap(p, '#workout .sure-acts .btn-secondary'); await wait(p, 400);
  ok(!(await p.locator('.modal-overlay').count()) && await p.locator('#set-row-0-0').isVisible(), 'the logger is on top'); await call(p, () => discardActiveWorkout()); s = await S(p); ok(s.sessions.length === 3, 'leaving changes nothing');
  await clean(p, 'edit');
}
// ── many months: list, search, a day in the calendar ──
{
  const l = Array.from({ length: 180 }, (_, i) => ses(1000 + i, 2 + i * 2.3, [['bench_bb', [100 + (180 - i) * 0.25, 8]], [i % 2 ? 'squat_bb' : 'deadlift', [185, 5]]], { workoutLabel: i % 2 ? 'Legs' : 'Pull', notes: i === 90 ? 'knee felt odd' : '' })), p = await open(hist(l));
  await go(p, 'history'); await wait(p, 200); ok(await p.locator('.hist-m').count() >= 13, 'by month'); ok(await p.locator('.hist-m[open]').count() === 2, 'two open'); const n0 = await p.locator('#hist-list .log-row').count(); ok(n0 < 40, 'the rest are not drawn yet');
  await p.locator('.hist-m summary').nth(4).click(); await wait(p, 200); ok(await p.locator('#hist-list .log-row').count() > n0, 'a month opens');
  ok(await p.evaluate(() => [...document.querySelectorAll('summary span')].every((s) => { const m = getComputedStyle(s).transform; return m === 'none' || s.closest('#page-nutrition'); })), 'no text upside down');
  await p.fill('#hist-q', 'knee'); await wait(p, 200); ok(await p.locator('#hist-list .log-row').count() === 1, 'found by a note'); await p.fill('#hist-q', 'deadlift'); await wait(p, 200); ok(/90 workouts/.test(await txt(p, '#hist-list')), 'found by exercise'); await p.fill('#hist-q', 'zzzz'); await wait(p, 200); ok(!(await p.locator('#hist-list .log-row').count()), 'nothing found says so');
  await go(p, 'review'); await wait(p, 200); await p.locator('.rv-cal button').first().click(); await wait(p, 300); ok(await p.locator('#workout').count() === 1 || await p.locator('#page-history.active').count() === 1, 'a day in the calendar opens'); await clean(p, 'many');
}
// ── Progress: up, stuck, easing back ──
for (const kg of [0, 1]) {
  const l = Array.from({ length: 16 }, (_, i) => ses(1000 + i, 3 + (15 - i) * 7, [['bench_bb', [135, 5], [135, 5]], ['squat_bb', [180 + i * 5, 5]], ['pushup', [0, 8 + i]], ['plank', [0, 30 + i]]])), h = hist(l), p = await open(kg ? { ...h, settings: { ...h.settings, weightUnit: 'kg' } } : h);
  await go(p, 'progress'); await wait(p, 300); const t = await txt(p, '#page-progress'); ok(/3\s*of 4 lifts/.test(t), `three of four up: ${t.slice(0, 160)}`); ok(/Not moving/.test(t) && /Barbell Bench Press/.test(t), 'bench has stopped'); ok(/No better for \d+ weeks/.test(t) && !/undefined|NaN/.test(t), 'and for how long');
  await tap(p, '[onclick^=liftStuck]'); await wait(p, 250); ok(kg ? /kg/.test(await txt(p, '#stuck')) : /135 lbs × 5/.test(await txt(p, '#stuck')), 'the best is said'); await tap(p, '[onclick^=liftEase]'); await wait(p, 250);
  let s = await S(p); ok(s.eased.bench_bb > 0, 'eased'); ok(!/Not moving/.test(await txt(p, '#page-progress')) && /building back up/.test(await txt(p, '#page-progress')), 'left in peace');
  const next = await p.evaluate(async () => { const O = await import('/src/engine/overload.js'), S = await import('/src/store.js'); return O.suggestNextSet('bench_bb', '5', S.state.sessions, S.state.profile)?.weight; }); ok(next > 110 && next < 127, `about 10% lighter: ${next}`);
  await p.locator('.forge-toast button').last().click(); await wait(p, 200); s = await S(p); ok(!s.eased.bench_bb, 'undo'); 
  if (!kg) { await tap(p, '.pr-span button:last-child'); await wait(p, 200); ok(await p.locator('.pr-span [aria-pressed=true]').innerText() === 'All', 'all time'); await tap(p, '.lt-row'); await wait(p, 300); ok(await p.locator('.ex-hist').count() > 0, 'a lift opens its history'); await p.keyboard.press('Escape'); }
  await clean(p, `progress ${kg}`);
}
{ const p = await open(st({ sessions: [], workoutLog: [], prs: {}, cardioLog: [] })); for (const x of ['progress', 'history', 'analytics', 'achievements']) { await go(p, x); await wait(p, 150); ok(!/undefined|NaN/.test(await txt(p, `#page-${x}`)), `${x} with nothing logged`); } ok(/Nothing logged yet/.test(await p.evaluate(() => document.getElementById('page-progress').textContent)), 'one next step'); await clean(p, 'empty'); }
// ── the plan, midway ──
{
  const p = await open(st()), days = (s, n) => s.program.phaseWorkouts[`phase${n}`]; const s0 = await S(p), n = s0.currentPhase; const [day, w] = Object.entries(days(s0, n)).find(([, d]) => d?.exercises?.length), first = w.exercises[0].id;
  await go(p, 'workout'); await wait(p, 200); ok(await p.locator('.wo-edit').count() === 1, 'edit is on the workout'); await call(p, `planEdit('main','${day}')`); await wait(p, 250); ok(/Your workouts/.test(await txt(p, '#page-myplans')), 'the editor');
  ok(!(await p.locator('#page-myplans .pl-day-head input').count()), 'days are not renamed here'); await call(p, `planExOpen(document.querySelector('.pl-day.is-open').id.slice(7) * 1, 0)`); await wait(p, 300); await p.locator('#plan-ex [aria-label^="More sets"]').click(); await wait(p, 150); await p.keyboard.press('Escape'); await wait(p, 300);
  let s = await S(p); const sets = (x, k) => days(x, k)[day].exercises.find((e) => e.id === first)?.sets; const moved = JSON.stringify(days(s, n)) !== JSON.stringify(days(s0, n)); ok(moved, 'sets change'); if (n < 4) ok(JSON.stringify(days(s, n + 1)) === JSON.stringify(days(s0, n + 1)), 'only in this phase'); ok(days(s, n)[day].exercises[0].note === w.exercises[0].note && days(s, n)[day].exercises[0].name === w.exercises[0].name, 'the rest of it is kept');
  await call(p, 'planExOpen(0, 0)'); await wait(p, 300); await p.locator('#plan-ex .pl-drop').click(); await wait(p, 200); s = await S(p); const gone = days(s0, n)[Object.keys(days(s0, n)).find((d) => days(s0, n)[d].exercises)].exercises[0].id, d0 = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].find((d) => days(s0, n)[d]?.exercises);
  const id = days(s0, n)[d0].exercises[0].id; ok(!days(s, n)[d0].exercises.some((e) => e.id === id), 'removed'); for (let k = n + 1; k <= 4; k++) ok(!days(s, k)[d0].exercises.some((e) => e.id === id), `and in phase ${k}`);
  await p.locator('.forge-toast button').last().click(); await wait(p, 200); s = await S(p); ok(days(s, n)[d0].exercises.some((e) => e.id === id), 'undo'); await call(p, () => planDone()); await wait(p, 200); ok(await p.locator('#page-workout.active').count() === 1, 'back to the workout'); await clean(p, 'plan');
}
// ── what a backup could hold ──
{
  const x = ses(5, 3, [['bench_bb', [100, 5]], ['gone_away', [50, 5]]], { workoutLabel: '"><img src=x onerror=alert(1)>' }), game = { ...ses(6, 5, [['burpee', [0, 40]]]), game: { k: 'cards', n: 13, lv: 1, seed: 5, ids: [], turn: 13, sec: 300, reps: 90, all: 1 } }, h = hist([x, game]);
  h.workoutLog.push({ id: 9, date: new Date(NOW - 9 * D).toISOString(), label: 'Only a line', duration: 20, totalVolume: 0 }, { id: 10, date: 'nonsense', label: 'No day' }); h.eased = { bench_bb: 'x', '"><b>': 5, squat_bb: 1e99 };
  const p = await open(h); for (const g of ['history', 'progress']) { await go(p, g); await wait(p, 200); ok(!/undefined|NaN|Invalid/.test(await txt(p, `#page-${g}`)), `${g} says nothing broken`); ok(!(await p.locator('img[src=x]').count()), 'nothing injected'); }
  await go(p, 'history'); const rows = p.locator('#page-history .log-row:visible'), c = await rows.count(); for (let i = 0; i < c; i++) { await rows.nth(i).click(); await wait(p, 200); ok(!/undefined|NaN|Invalid/.test(await p.locator('#workout').innerText().catch(() => '')), `row ${i} opens`); await p.evaluate(() => closeSheet('workout')); await wait(p, 300); }
  await clean(p, 'hostile');
}
await end('months');
