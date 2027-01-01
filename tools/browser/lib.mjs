// Shared by the browser checks in this folder. Needs Playwright and the dev server:
//   python3 tools/devserver.py 8099 &   then   node tools/browser/all.mjs
// or one of them:  W=1100 node tools/browser/logger.mjs
import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; const { chromium } = createRequire('/')('playwright');
export const URL_ = `http://localhost:${process.env.PORT || 8099}`;
export const W = +(process.env.W || 390), ph = W < 800, NOW = Date.parse('2026-12-24T15:00:00Z'); let n = 0, bad = 0;
export const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
if (!process.argv[1].endsWith('all.mjs')) setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 110000).unref();
export const b = await chromium.launch();
// ten weeks of training, made by the app's own code once and kept
const F = `${os.tmpdir()}/forge-seed.json`;
export async function open(st = null, { day = NOW, hash = '' } = {}) {
  const c = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: ph, hasTouch: ph, serviceWorkers: 'block', acceptDownloads: true }), p = await c.newPage(); p.errs = []; p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => { if (/Content Security|\[forge\]/.test(m.text())) p.errs.push(m.text().slice(0, 200)); }); p.on('dialog', (d) => { p.errs.push('browser dialog ' + d.message()); d.dismiss(); });
  await p.clock.install({ time: new Date(day) }); await p.addInitScript((s) => { try { if (s && !localStorage.t_done) { localStorage.fitness_forge_v1 = JSON.stringify(s); localStorage.t_done = 1; } } catch {} }, st);
  await p.goto(`${URL_}/index.html${hash}`, { timeout: 30000 }); if (st?.onboarded && !hash) await p.waitForFunction(() => window.navigate && document.querySelector('.page.active')?.children.length, null, { timeout: 15000 }).catch(() => {}); await wait(p, 500); return p;
}
export const wait = (p, ms) => p.waitForTimeout(ms), S = (p) => p.evaluate(() => JSON.parse(localStorage.fitness_forge_v1)), txt = (p, s) => p.locator(s).first().innerText();
export const go = async (p, x) => { await p.waitForFunction(() => window.navigate); await p.evaluate((v) => navigate(v), x); await wait(p, 120); };
export const draft = (p) => p.evaluate(() => { const d = JSON.parse(localStorage.fitness_forge_active_session || 'null'); return (d?.session || d)?.exercises; });
export const clean = async (p, w) => { ok(!p.errs.length, `${w}: ${p.errs.join(' | ')}`); ok(await p.evaluate((x) => document.documentElement.scrollWidth <= innerWidth && innerWidth <= x, p.viewportSize().width), `${w}: too wide`); await p.context().close(); };
export const end = async (t) => { console.log(`${t} ${W}: ${n - bad}/${n}`); await b.close(); process.exit(bad ? 1 : 0); };
async function make() { const p = await open(); const s = await p.evaluate(async () => { let a = 7; Math.random = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; /* the same plan every time */ const S = await import('/src/store.js'), G = await import('/src/engine/generator.js'), O = await import('/src/engine/overload.js'); const pr = { name: 'Sam', goals: ['build_muscle'], goal: 'build_muscle', level: 'intermediate', daysPerWeek: 4, equipment: 'full_gym', weight: 184, height: 180, age: 30, sex: 'male', cardioLevel: 'light', tdee: 2700 }; S.setProfile(pr); const st = S.state; st.program = G.generateProgram(pr); st.onboarded = true; st.currentWeek = 3; Object.assign(st.settings, { tourDone: true, gamify: false });
  const D = 864e5, now = Date.now(), days = Object.values(st.program.phaseWorkouts.phase1).filter((d) => d.exercises?.length); let id = 1000;
  for (let i = 40; i >= 1; i--) { const d = days[i % days.length], date = new Date(now - (i * 1.75 + 1) * D).toISOString(); const ex = d.exercises.slice(0, 5).map((e, k) => { const w = Math.round((O.standardOneRm(e.id, pr) || 0) * (0.6 + (40 - i) * 0.004) / 5) * 5; return { exId: e.id, exName: e.name, muscle: e.muscle, targetSets: 3, targetReps: '8–12', sets: [1, 2, 3].map((n) => ({ setNum: n, completed: true, weight: w, reps: 8 + (i % 3), rir: 2 })) }; }); const vol = ex.reduce((a, e) => a + e.sets.reduce((x, q) => x + q.weight * q.reps, 0), 0); st.sessions.unshift({ id: ++id, date, workoutLabel: d.label, workoutType: 'strength', durationMinutes: 52, totalVolume: vol, exercises: ex }); ex.forEach((e) => e.sets.forEach((q) => { if (q.weight > 0) S.recordPR(e.exId, q.weight, q.reps, date); })); st.workoutLog.unshift({ id, date, label: d.label, type: 'strength', duration: 52, totalVolume: vol }); }
  for (let i = 0; i < 10; i++) { st.bodyLog.push({ id: 50 + i, date: new Date(now - i * 6 * D).toISOString().slice(0, 10), weight: 184 + i * 0.4, measurements: { waist: 34 + i * 0.1 } }); st.sleepLog.push({ id: 80 + i, date: new Date(now - i * D).toISOString().slice(0, 10), durationHours: 7.2, quality: 4 }); }
  const ring = (k) => Array.from({ length: 80 }, (_, i) => [+(40 + 0.006 * Math.sin(i / 80 * 6.28)).toFixed(5), +(-75 + 0.008 * Math.cos(i / 80 * 6.28)).toFixed(5), i * 18, i * 60]);
  for (let i = 0; i < 6; i++) st.cardioLog.push({ id: 200 + i, date: new Date(now - (i * 9 + 3) * D).toISOString(), type: 'run', activity: 'run', source: 'gps', timeSec: 1500 + i * 10, distM: 4760, distanceMiles: 2.958, durationMinutes: 25, splitM: 1609.344, splits: [523, 520], route: ring(i) });
  S.save(); return JSON.parse(localStorage.fitness_forge_v1); }); await p.context().close(); fs.writeFileSync(F, JSON.stringify(s)); return s; }
export const seed = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F)) : await make();
// What was lifted in the week from a Monday, or in a year, as the app would say it.
export const lifted = (from, days = 7) => seed.sessions.filter((s) => { const t = Date.parse(s.date) - Date.parse(from); return t >= 0 && t < days * 864e5; }).reduce((a, s) => a + s.totalVolume, 0);
export const st = (o = {}) => ({ ...structuredClone(seed), ...o });
