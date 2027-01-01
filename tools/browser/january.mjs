// The first of January: last month is not another age, the year behind is told, and the new one is empty without fuss.
import { ok, open, wait, go, txt, clean, end, st, W } from './lib.mjs';
const JAN = Date.parse('2027-01-01T15:00:00Z'), u = st(), pic = (p, n) => process.env.SHOT && p.screenshot({ path: `${process.env.SHOT}/${W}-jan-${n}.png` });
const who = (o = {}, prof = {}) => st({ goalProgram: null, coach: null, p500: null, ...o, profile: { ...u.profile, ...prof }, settings: { ...u.settings, ...o.settings } });
const A = async () => {
  const p = await open(who(), { day: JAN }); for (const g of ['log', 'body', 'sleep', 'past', 'history']) { await go(p, g); const t = await txt(p, `#page-${g}`); ok(!/Dec \d+, 2026|undefined|NaN|Invalid/.test(t) && /Dec/.test(t), `${g}: ${(/.{30}Dec \d+, 2026/.exec(t) || [t.slice(0, 200)])[0]}`); await pic(p, g); }
  await go(p, 'dashboard'); let t = await txt(p, '#page-dashboard'); ok(/This week/.test(t) && !/2026|undefined/.test(t), t.slice(0, 300)); await pic(p, 'today');
  await go(p, 'review'); t = await txt(p, '#page-review'); ok(/December 2026/.test(t), 'the month that is over'); await p.evaluate(() => { reviewShow('2026'); }); await wait(p, 200); ok(/2026/.test(await txt(p, '#page-review')), 'and the year');
  await go(p, 'share'); await go(p, 'progress'); await go(p, 'analytics'); await go(p, 'nutrition'); await clean(p, 'the first of January'); };
const B = async () => { // what is really long ago still says its year
  const old = [{ id: 1, date: '2026-02-03T15:00:00.000Z', type: 'run', activity: 'run', durationMinutes: 30, distanceMiles: 3, distM: 4828, source: 'manual', notes: '' }, { id: 2, date: '2026-12-30T15:00:00.000Z', type: 'run', activity: 'run', durationMinutes: 30, distanceMiles: 3, distM: 4828, source: 'manual', notes: '' }];
  const p = await open(who({ cardioLog: old, activityLog: [] }), { day: JAN }); await go(p, 'past'); const t = await txt(p, '#page-past'); ok(/Feb 3, 2026/.test(t) && /Dec 30\b(?!, 2026)/.test(t), t.slice(0, 600)); await clean(p, 'long ago'); };
const C = async () => { // high blood pressure: nothing all out is picked for anyone who has it
  const p = await open(who({}, { health: { pressure: 1, keep: [] } }), { day: JAN }); await go(p, 'challenges'); let t = await txt(p, '#page-challenges'); ok(/does not pick one for you/.test(t) && !/Take it on|Surprise me/.test(t) && /The Hundred/.test(t), t.slice(0, 400)); await pic(p, 'pressure'); await clean(p, 'no pick'); };
const D = async () => { // a race tomorrow and no fixed days: strength is not counted as undone
  const plan = { id: 'my_88', name: 'Run a half marathon', weeks: 14, easyEvery: 0, progress: 'double', rest: 90, days: [1, 2].map((k) => ({ label: `Strength ${k}`, exercises: [{ id: 'squat_db', sets: 3, reps: '8–12' }] })) };
  const p = await open(st({ coach: { goal: 'runhalf', planId: 'my_88', startedAt: JAN - 50 * 864e5, days: 2, minutes: 45, kit: 'mine', want: {}, test: 60, tests: [], log: [], step: 6, stepAt: JAN - 3 * 864e5, race: '2027-01-03' }, myPlans: [plan], goalProgram: { id: 'my_88', startedAt: JAN - 50 * 864e5, done: [], main: true }, cardioLog: [], p500: null, when: { loose: true } }), { day: JAN });
  await go(p, 'schedule'); const t = await txt(p, '#page-schedule'); ok(!/0 of \d done/.test(t) && /No fixed days/.test(t) && /Nothing more to do this week/.test(t), t.slice(0, 500)); await pic(p, 'race'); await go(p, 'dashboard'); ok(/race is in 2 days/.test(await txt(p, '#page-dashboard')), 'Today knows'); await clean(p, 'a race'); };
await Promise.all([A(), B(), C(), D()]); await end('january');
