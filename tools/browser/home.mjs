// Training at home with no equipment: the moves get harder as someone does,
// in the workout, after it, and in the plan.
import { ok, open, wait, go, txt, end, st, draft, clean, S } from './lib.mjs';
const SHOT = process.env.SHOT, shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}-${process.env.W || 390}.png` }); };
const DAY = 864e5, iso = (ago) => new Date(Date.parse('2026-12-24T15:00:00Z') - ago * DAY).toISOString();
const sess = (id, ago, list) => ({ id, date: iso(ago), workoutId: 'x', workoutLabel: 'Full Body', workoutType: 'strength', durationMinutes: 30, totalVolume: 0, prExIds: [], exercises: list.map(([exId, n, timed]) => ({ exId, exName: exId, targetSets: n.length, targetReps: '8–15', timed: !!timed, sets: n.map((r) => ({ completed: true, weight: 0, reps: timed ? 0 : r, ...(timed ? { timed: true, seconds: r } : {}) })) })) });
// A bodyweight plan made by the app, on a day with a workout.
const home = async (level, sessions = [], old = false) => {
  const p0 = await open(st()); const program = await p0.evaluate(async ([level, old]) => { const G = await import('/src/engine/generator.js'); const p = G.generateProgram({ goals: ['get_stronger'], level, equipment: 'bodyweight', daysPerWeek: 3, cardioLevel: 'none', weeks: 16 });
    p.splitDays.forEach((d) => { if (d.day === 'Friday') d.day = 'Thursday'; else if (d.day === 'Thursday') d.day = 'Friday'; }); for (const ph of Object.values(p.phaseWorkouts)) { ph.Thursday = ph.Monday; delete ph.Friday; ph.Monday = structuredClone(ph.Wednesday); }
    if (old) for (const e of p.phaseWorkouts.phase4.Thursday.exercises) if (!/s$/.test(e.reps)) e.reps = '3–5'; return p; }, [level, old]); await p0.context().close();
  const base = st(); return { ...base, profile: { ...base.profile, level, equipment: 'bodyweight', goals: ['get_stronger'], goal: 'get_stronger' }, equipment: undefined, gymProfiles: [], activeGymId: null, program: { ...program, weekOf: '2026-12-21' }, currentPhase: 1, currentWeek: 1, sessions, workoutLog: sessions.map((s) => ({ date: s.date, label: s.workoutLabel, duration: 30, exercises: [] })), prs: {}, goalProgram: null, coach: null };
};
const set = async (p, i, n) => { await p.locator(`#ri-${i}`).fill(String(n)); await p.locator(`#next-set-${i} .btn-log-set`).click(); await wait(p, 300); };
const planOf = async (p, d = 'Thursday', k = 1) => (await S(p)).program.phaseWorkouts[`phase${k}`][d].exercises;

// ── From one move to the next ──
{ const p = await open(await home('intermediate', [sess(1, 3, [['pushup', [15, 15, 16]], ['bss', [10, 9, 8]], ['hollow', [40, 42, 40], true]]), sess(2, 6, [['pushup', [12, 11, 10]]])]));
  ok(/Push-Up/.test(await txt(p, '#page-dashboard .today-card')) && !await p.locator('#old-plan').count(), 'the workout, nothing asked'); await p.evaluate(() => startToday()); await wait(p, 500);
  let d = await draft(p); const at = d.findIndex((e) => e.exId === 'pushup'); ok(at >= 0 && d.every((e) => !/^3|^5–6/.test(e.targetReps)), 'reps in a range that trains: ' + d.map((e) => e.targetReps));
  ok(/15, 15, 16.*ready/i.test(await txt(p, `#ex-block-${at} .sx-rung`)) && await p.locator(`#ex-block-${d.findIndex((e) => e.exId === 'bss')} .sx-rung`).count() === 0, 'ready, and only where they are');
  await p.locator(`#ex-block-${at} .sx-rung`).scrollIntoViewIfNeeded(); await shot(p, 'logger');
  const bx = await p.locator(`#ex-block-${at} .sx-rung button`).boundingBox(); ok(bx.height >= 36, 'a button to hit');
  await p.locator(`#ex-block-${at} .sx-rung button`).click(); await wait(p, 300); d = await draft(p); ok(d[at].exId === 'fx_Decline_Push_Up' && d[at].from === 'pushup' && d[at].targetReps === '8–15', 'done instead'); 
  await p.locator('#forge-toast button').first().click(); await wait(p, 300); ok((await draft(p))[at].exId === 'pushup', 'and undone'); await p.locator(`#ex-block-${at} .sx-rung button`).click(); await wait(p, 300);
  // Too hard: three, and an easier one for the rest
  await set(p, at, 3); ok(/3 is few/.test(await txt(p, `#ex-block-${at} .sx-rung`)) && /Push-Up for the rest/.test(await txt(p, `#ex-block-${at} .sx-rung button`)), 'too hard: the one before'); await p.locator(`#ex-block-${at} .sx-rung button`).click(); await wait(p, 300); d = await draft(p); ok(d[at].sets.length === 1 && d[at + 1].exId === 'pushup', 'the set stays, the rest changes');
  await clean(p, 'logger'); }

// ── After it: the plan ──
{ const p = await open(await home('beginner')); const l = (await planOf(p)).map((e) => e.id); ok(l.includes('squat_bw') && l.includes('fx_Incline_Push_Up'), 'a beginner starts low: ' + l);
  await p.evaluate(() => startToday()); await wait(p, 500); await p.evaluate(() => window.firstTipDone?.()); const d = await draft(p), i = d.findIndex((e) => e.exId === 'squat_bw'), j = d.findIndex((e) => e.exId === 'fx_Incline_Push_Up'), h = d.findIndex((e) => e.exId === 'plank');
  for (let k = 0; k < 3; k++) await set(p, i, 20); for (let k = 0; k < 3; k++) await set(p, j, 2); for (let k = 0; k < 2; k++) await set(p, h, 30);
  await p.evaluate(() => finishWorkout?.()).catch(() => {}); await wait(p, 300); if (!await p.locator('.session-summary-toast').count()) { await p.locator('.session-end .btn-fire').click(); await wait(p, 500); const y = p.locator('.modal-overlay .btn-fire, .modal-overlay .btn-danger'); if (await y.count()) await y.first().click(); await wait(p, 600); }
  const t = await txt(p, '#step-up'); ok(/Bodyweight Squat 20, 20, 20/.test(t) && /Next: Reverse Lunge/.test(t), 'what is next: ' + t.replace(/\n/g, ' | ')); ok(/Easier: Wall Push-up/.test(t) && !/Plank/.test(t), 'and what builds up');
  await p.locator('#step-up').scrollIntoViewIfNeeded(); await shot(p, 'summary'); const was = JSON.stringify((await S(p)).program.phaseWorkouts);
  await p.locator('#step-up .btn').click(); await wait(p, 200); for (const k of [1, 2, 3, 4]) { const e = (await planOf(p, 'Thursday', k)).map((x) => x.id); ok(e.includes('wg_wall_push_up') && !e.includes('fx_Incline_Push_Up'), 'in the plan, phase ' + k); }
  const w = (await planOf(p)).find((e) => e.id === 'wg_wall_push_up'); ok(w.name === 'Wall Push-up' && w.reps === '10–20' && w.sets, 'its own name and reps ' + JSON.stringify(w)); await p.locator('#step-up button').click(); await wait(p, 200); ok(JSON.stringify((await S(p)).program.phaseWorkouts) === was, 'undone, as it was');
  await clean(p, 'summary'); }

// ── The page of an exercise, and Calisthenics ──
{ const p = await open(await home('intermediate', [sess(1, 2, [['pushup', [15, 15, 15]]])]));
  await p.evaluate(() => openExDetail('pushup', null, 'alt')); await wait(p, 400); let t = await txt(p, '#ex-modal'); if (!/Easier/.test(t)) { await p.getByRole('tab', { name: 'Instead' }).click(); await wait(p, 200); t = await txt(p, '#ex-modal'); }
  ok(/Knee Push-up\s+Easier/.test(t) && /Decline Push-Up\s+Harder/.test(t), 'easier and harder: ' + t.slice(0, 300).replace(/\n/g, ' | ')); await shot(p, 'instead'); await p.keyboard.press('Escape'); await wait(p, 300);
  await go(p, 'calisthenics'); t = await txt(p, '#page-calisthenics'); ok(/Ready for Decline Push-Up/.test(t) && !/vest/.test(t), 'names the next one'); ok(!/Pull-Ups\n/.test(t.split('Skills')[0].split('next set').slice(1).join()) && /more with a bar/.test(t), 'only what can be done here'); await shot(p, 'cali');
  await p.locator('.cali-more button').click(); await wait(p, 300); ok(await p.locator('#eq-edit').count() === 1, 'the kit opens'); await clean(p, 'pages'); }

// ── A plan from before ──
{ const p = await open(await home('intermediate', [sess(1, 2, [['pushup', [8, 8, 8]]])], true)); ok(await p.locator('#old-plan').count() === 1 && await p.locator('.nudge').count() === 1, 'offered, one question'); await p.locator('#old-plan').scrollIntoViewIfNeeded(); await shot(p, 'old');
  const was = JSON.stringify((await S(p)).program.phaseWorkouts); await p.locator('#old-plan .btn').click(); await wait(p, 300); ok(!await p.locator('#old-plan').count() && !(await planOf(p, 'Thursday', 4)).some((e) => e.reps === '3–5'), 'updated'); await p.locator('#forge-toast button').first().click(); await wait(p, 300); ok(JSON.stringify((await S(p)).program.phaseWorkouts) === was && await p.locator('#old-plan').count() === 1, 'undone');
  await p.locator('#old-plan .sec-link').click(); await wait(p, 200); ok(!await p.locator('#old-plan').count(), 'kept'); await p.reload(); await wait(p, 600); ok(!await p.locator('#old-plan').count(), 'and not asked again');
  await go(p, 'settings'); await clean(p, 'old plan'); }

// ── The largest text on a light theme, and a damaged save ──
{ const h = await home('advanced', [sess(1, 2, [['fx_Decline_Push_Up', [15, 15, 15]], ['wg_assisted_pistol_squat', [10, 10, 10]]])]); h.settings = { ...h.settings, textSize: 137, theme: 'day' }; h.sessions.push({ id: 5, date: 'x', exercises: [null, { exId: 'pushup', sets: 'no' }] });
  const p = await open(h); await p.evaluate(() => startToday()); await wait(p, 500); ok(await p.locator('.sx-rung').count() >= 2, 'both ready'); const o = await p.evaluate(() => [...document.querySelectorAll('.sx-rung, .sx-rung *')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1; }).length); ok(!o, 'nothing runs off'); await shot(p, 'large'); await clean(p, 'largest'); }
await end('home');
