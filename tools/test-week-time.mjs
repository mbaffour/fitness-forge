// node tools/test-week-time.mjs: a plan made for the time someone has.
import { EXERCISES } from '../src/data/exercises.js';
import { generateProgram } from '../src/engine/generator.js';
import { fitWeek, estMinutes, cleanMinutes, setsOf, blocksOf, PLAN_MINUTES } from '../src/engine/session-fit.js';

let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) pass++; else { fail++; if (fail < 20) console.log('FAIL', m, x); } };
const make = (goals, o = {}) => generateProgram({ goals, level: 'intermediate', equipment: 'full_gym', daysPerWeek: 5, cardioLevel: 'light', ...o });
// A week in the time there is: it fits, every muscle keeps work, the first lift stays.
{ const sets = (days) => { const v = {}; for (const d of days) for (const e of d) (EXERCISES[e.id].groups || []).forEach((g, i) => { v[g] = (v[g] || 0) + setsOf(e) * (i ? 0.5 : 1); }); return v; };
  for (let k = 0; k < 2; k++) for (const minutes of PLAN_MINUTES) for (const equipment of ['full_gym', 'home_basic', 'dumbbells', 'bodyweight', 'bands', 'kettlebell']) for (const level of ['beginner', 'intermediate', 'advanced']) for (const daysPerWeek of [2, 3, 4, 5, 6]) {
    const goals = [['build_muscle', 'athletic'], ['get_stronger']][k], p = make(goals, { level, equipment, daysPerWeek });
    for (const ph of Object.keys(p.phaseWorkouts)) { const was = Object.values(p.phaseWorkouts[ph]).map((d) => d.exercises), now = fitWeek(was, minutes), a = sets(was), b = sets(now), at = `${minutes} ${equipment} ${level} ${daysPerWeek} ${goals[0]} ${ph}`;
      ok(now.every((l) => estMinutes(l) <= minutes), `${at}: fits`, now.map(estMinutes).join()); ok(now.every((l, i) => l.length >= Math.min(3, was[i].length) && l[0].id === was[i][0].id && l.every((e) => setsOf(e) >= 2)), `${at}: three or more, the first one first, no single sets`); ok(now.every((l, i) => setsOf(l[0]) >= Math.min(3, setsOf(was[i][0]))), `${at}: the main lift keeps three sets`, now.map((l) => l.map(setsOf).join('')).join('/'));
      const gone = Object.keys(a).filter((g) => a[g] >= 4 && (b[g] || 0) < (['quads', 'chest', 'back', 'hamstrings'].includes(g) ? (daysPerWeek > 2 ? 3 : 2) : daysPerWeek > 2 || minutes > 30 ? 1 : 0)); ok(!gone.length, `${at}: nothing left out`, gone.map((g) => `${g} ${a[g]}→${b[g] || 0}`).join()); ok(now.every((l) => blocksOf(l).every((g) => g.length < 2 || g[0].pair)), 'groups stand together'); ok(was.every((l, i) => now[i] !== l), 'the plan it came from is not touched'); } }
  const p = make(['build_muscle'], { minutes: 30, daysPerWeek: 3 }), q = make(['build_muscle'], { minutes: 'x', daysPerWeek: 3 }); ok(Object.values(p.phaseWorkouts.phase4).every((d) => d.label && estMinutes(d.exercises) <= 30) && Object.values(q.phaseWorkouts.phase4).some((d) => estMinutes(d.exercises) > 60), 'the questions reach the plan'); ok([20, '', null, -1, '30<', 1e9].every((x) => cleanMinutes(x) === null) && cleanMinutes('45') === 45, 'only these times'); }
console.log(fail ? `${fail} failed, ${pass} passed` : `all ${pass} passed`);
process.exit(fail ? 1 : 0);
