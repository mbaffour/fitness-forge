// ═══════════════════════════════════════════
//   FITNESS FORGE — Progress
//   Is it working? An answer for each goal the person has (engine/working.js),
//   what it rests on and what is likeliest in the way. Then every lift and run
//   over the time you choose, the lifts that have stopped, and the days trained.
// ═══════════════════════════════════════════

import { wasAt, nowAt } from '../engine/zones.js';
import { state, dawnQuiet, everyMove, everySession, easeLift, formatWeight, toDisplayWeight, toStoredWeight, weightUnitLabel, distUnitLabel, swimUnit, waterSay, waterRate, climbSay, localDateStr, foodGoal, onGlp, glpProtein } from '../store.js';
import { EXERCISES, goalsOf, bandSay } from '../data/exercises.js';
import { repTable, implementOf } from '../engine/overload.js';
import { liftTrends, liftLog } from '../engine/lifts.js';
import { gradeSignal, liftSignal, weightSignal, runSignal, daysSignal, answers, inTheWay } from '../engine/working.js';
import { M_PER_MI } from '../engine/run-tracker.js';
import { whyNoDeficit } from '../engine/bmr.js';
import { programProfile } from './program-coach.js';
import { weightSummary, careSay, seriesFor } from './body-stats.js';
import { trainingWeeks } from './analytics.js';
import { rateText } from './run-tracker.js';
import { featRows } from './feats.js';
import { wordHTML } from './words.js';
import { keyOf, restDays } from '../engine/week-plan.js';
import { breakNow, sayGap } from '../engine/checkin.js';
import { setTargets, weekSets } from '../engine/muscle-progress.js';
import { weeklyGoal } from '../engine/gamify.js';
import { regionOf } from '../data/exercises.js';
import { outBtn } from './charts.js';
import { setsText, helpSay, perHand } from './session-view.js';
import { setText } from './photo-share.js';
import { exThumbHTML } from './modal.js';
import { pageHeader, sheet, toast, icon, spanWord } from './ui.js';
import { isWater, isPedal, waterPer, GRADES, gradeAt } from '../engine/past.js';
import { cue } from './feedback.js';
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const D = 864e5, WK = 7 * D, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const SPANS = [['3m', '3 months', 91], ['6m', '6 months', 182], ['1y', 'Year', 365], ['all', 'All', 0]];
let _span = '3m', _all = false;
const EASED = 6 * WK;   // how long a lift started again lighter is left in peace
const easedAt = (id) => { const t = state.eased?.[id]; return t && Date.now() - t < EASED ? t : 0; };
const valueOf = (t, v) => (t.by === 'load' || t.by === 'carry' ? formatWeight(v) : t.by === 'added' ? `+${formatWeight(v)}` : t.by === 'help' ? helpSay(-v) : t.by === 'band' ? bandSay(Math.abs(Math.round(v))) : t.by === 'sec' ? `${Math.round(v)} sec` : `${Math.round(v)} reps`);
const changeOf = (t) => {
  if (t.by === 'load') return t.pct ? `${t.pct > 0 ? '+' : '−'}${Math.abs(t.pct)}%` : 'level';
  if (t.by === 'band') return t.diff ? (t.diff > 0) === (t.now > 0) ? 'stronger band' : 'lighter band' : 'level';
  if (t.by === 'help') { const d = Math.round(toDisplayWeight(Math.abs(t.diff))) * Math.sign(t.diff); return d ? `${Math.abs(d)} ${weightUnitLabel()} ${d > 0 ? 'less' : 'more'}` : 'level'; }
  const d = Math.round(t.by === 'added' || t.by === 'carry' ? toDisplayWeight(t.diff) : t.diff); return d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}${t.by === 'added' || t.by === 'carry' ? ` ${weightUnitLabel()}` : t.by === 'sec' ? ' sec' : ' reps'}` : 'level';
};
const moved = (t) => (t.by === 'load' ? t.pct : Math.round(t.diff));

function sparkHTML(pts, up) {
  const l = pts.slice(0, 40).reverse(), top = Math.max(...l.map((p) => p.v)), low = Math.min(...l.map((p) => p.v)), pad = Math.max(0, top * 0.1 - (top - low)) / 2, lo = low - pad, hi = top + pad, a = l[0].t, b = l.at(-1).t;
  const xy = l.map((p, i) => `${(2 + (b > a ? (p.t - a) / (b - a) : i / Math.max(1, l.length - 1)) * 60).toFixed(1)},${(hi > lo ? 25 - ((p.v - lo) / (hi - lo)) * 22 : 14).toFixed(1)}`);
  return `<svg class="lt-spark${up ? ' up' : ''}" viewBox="0 0 64 28" aria-hidden="true"><polyline points="${xy.join(' ')}"/></svg>`;
}
// The sets themselves, first and now: an estimated max is not what anyone lifted.
const fromTo = (t) => { const a = t.wasSet, b = t.nowSet, f = (x) => setText({ id: t.id, ...EXERCISES[t.id] }, x).replace(/ (lbs|kg)\b/, ''); return t.by === 'load' && a && b && moved(t) ? `${f(a)} to ${f(b)}` : plural(t.times, 'time'); };
const rowHTML = (t) => {
  const ex = EXERCISES[t.id], m = moved(t);
  return `<button class="ex-row lt-row" onclick="openExDetail('${t.id}', null, 'you')" aria-label="${ex.name}: ${valueOf(t, t.now)}, ${m > 0 ? 'up' : m < 0 ? 'down' : 'level'} ${m ? changeOf(t).slice(1) : ''}">${exThumbHTML({ ...ex, id: t.id })}
    <span class="ex-row-main"><span class="ex-row-name">${ex.name}</span><span class="ex-row-sub">${fromTo(t)}${easedAt(t.id) ? ', building back up' : ''}</span></span>${sparkHTML(t.points, m > 0)}
    <span class="ex-row-n lt-n">${valueOf(t, t.now)}<span class="${m > 0 ? 'up' : ''}">${changeOf(t)}</span></span></button>`;
};

// ── IS IT WORKING? ──────────────────────────────────────────────────────────
const DOING = { gain: 'Gaining weight', build_muscle: 'Building muscle', lose_fat: 'Losing fat', get_stronger: 'Getting stronger', general_fitness: 'General fitness', athletic: 'Athletic performance' };
const WORD = { yes: 'Yes', partly: 'Partly', no: 'Not yet', early: 'Too early', ask: 'Can’t tell' };
const f1 = (v) => (+Math.abs(v).toFixed(1)).toLocaleString('en-US'), unitM = () => (distUnitLabel() === 'km' ? 1000 : M_PER_MI), far = (m, d = 1) => `${+(m / unitM()).toFixed(d)} ${distUnitLabel()}`;
const perOf = (kind) => (isWater(kind) ? waterPer(kind, swimUnit()) : unitM()), farIn = (kind, m) => (isWater(kind) ? waterSay(kind, m, {}) : far(m)), rateIn = (kind, r) => (isWater(kind) ? waterRate(kind, r) : rateText(kind, r));
const paceBy = (kind, was, now) => { const s = Math.round((was - now) * perOf(kind)); return isPedal(kind) ? `${f1((1 / now - 1 / was) * 3600 / unitM())} ${distUnitLabel() === 'km' ? 'km/h' : 'mph'}` : `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`; };
const KIND = { run: ['runs', 'Your running'], ride: ['rides', 'Your riding'], walk: ['walks', 'Your walking'], ruck: ['rucks', 'Your rucking'], hike: ['hikes', 'Your hiking'], push: ['wheelchair pushes', 'Your pushing'], hand: ['hand cycle rides', 'Your hand cycling'], swim: ['swims', 'Your swimming'], row: ['rows', 'Your rowing'] };

// Wind, hills and water say more than the heart does on the others.
const groupOf = (x) => (isWater(x.key) || x.key === 'ruck' ? x.key : x.kind);
const BEATS = ['run', 'walk', 'push'];
const beatsSay = (k, v) => Math.round(v * perOf(k)).toLocaleString('en-US');
function look(from, trends, age) {
  const now = Date.now(), prof = programProfile(state.profile || {}, state.bodyLog || []), W = weightSummary(), waist = (seriesFor('m:waist')?.points || []).filter((p) => p.x >= from), acts = everyMove(), br = breakNow(state.sessions);
  const beatOn = !prof.heart?.slow && !prof.baby;
  const moves = Object.keys(KIND).map((kind) => ({ kind, s: runSignal(acts.filter((x) => groupOf(x) === kind).map((x) => (beatOn && BEATS.includes(kind) ? x : { ...x, hr: 0 })), { from, now, least: kind === 'swim' ? 180 : 400 }) })).filter((x) => x.s).sort((a, b) => b.s.n - a.s.n);
  // Everything else: how often, how long, and how hard for what has grades.
  const rest = new Map(); for (const x of acts) if (!Object.hasOwn(KIND, groupOf(x)) && x.key !== 'Weightlifting') { if (!rest.has(x.key)) rest.set(x.key, { what: x.what, l: [] }); rest.get(x.key).l.push(x); }
  const sports = [...rest.values()].map(({ what, l }) => ({ what, s: runSignal(l.map((x) => ({ t: x.t, sec: x.sec, distM: 0 })), { from, now }), g: gradeSignal(l.filter((x) => x.grade).map((x) => ({ t: x.t, s: x.grade.s, i: gradeAt(x.grade) })), { from, now }) })).filter((x) => x.s).sort((a, b) => b.s.n - a.s.n);
  const climbs = sports.find((x) => x.g?.now != null)?.g || null;
  const since = Math.max(from, br?.since || 0), n = Math.min(53, Math.ceil(Math.min(age, (now - since) / D) / 7)), inches = weightUnitLabel() === 'kg' ? 2.54 : 1;
  const nights = seriesFor('sleep').points.filter((p) => p.x > now - 28 * D), sets = weekSets(state.sessions, now - 4 * WK), range = setTargets(prof, weeklyGoal());
  // A goal weight above the scale is a goal of its own, and no profile asks for it.
  const own = goalsOf(prof), gain = W.goal != null && !own.includes('lose_fat') && W.toGo > W.goal * 0.01;
  return { W, goals: gain ? [...own, 'gain'] : own, weeks: age / 7, lifts: liftSignal(trends), weight: weightSignal(W.trend, { from, now }), weighed: W.trend.length, waist: waist.length > 1 && waist.at(-1).x - waist[0].x >= 14 * D ? (waist.at(-1).y - waist[0].y) / inches : null, waistNow: waist.at(-1)?.y,
    moves, sports, climbs, sport: sports.length > 0, run: moves[0]?.s || (climbs && { better: climbs.now > climbs.was ? ['grade'] : [] }), days: n >= 1 ? daysSignal(trainingWeeks(n + 1).slice(0, -1).filter((w) => w.days >= weeklyGoal() || restDays(state.when, keyOf(w.from), 7) < 3).map((w) => w.days), weeklyGoal()) : null, care: whyNoDeficit(prof), med: onGlp(), sleep: nights.length >= 7 ? nights.reduce((a, p) => a + p.y, 0) / nights.length : null,
    short: [...new Set(trends.filter((t) => moved(t) <= 0).map((t) => EXERCISES[t.id].groups?.[0]))].filter((id) => range[id]).map((id) => [id, range[id]]).map(([id, [lo]]) => ({ id, lo, got: (sets[id] || 0) / 4 })).filter((x) => x.got < x.lo - 1).sort((a, b) => a.got / a.lo - b.got / b.lo).slice(0, 2) };
}
function sayAnswer(a, s, over) {
  const l = s.lifts, w = s.weight, u = weightUnitLabel(), lift = l && `${l.up === l.n && l.n > 1 ? `All ${l.n}` : l.up || 'None'} of your ${l.up === l.n && l.n > 1 ? '' : `${l.n} `}lifts went up`.replace(/^None of your 1 lifts/, 'The one lift you repeat has not gone up:').replace(/^1 of your 1 lifts went/, 'The one lift you repeat went').replace(/: went up$/, ''), by = w && `${f1(w.change)} ${u}`, m = s.moves[0];
  const pow = m?.s.power, c = s.climbs, best = !m && c ? (c.now > c.was ? `your hardest climb went from ${GRADES[c.s][1][c.was]} to ${GRADES[c.s][1][c.now]}` : '') : m?.s.better[0] === 'pack' ? `you carry ${formatWeight(m.s.pack.now)} on your rucks, up from ${formatWeight(m.s.pack.was)}` : m?.s.better[0] === 'power' ? `your power on ${KIND[m.kind][0]} of about ${spanWord(pow.sec / 60)} is up ${Math.round(pow.now - pow.was)} watts` : m?.s.better[0] === 'time' ? `you spend more time on your ${KIND[m.kind][0]}` : m?.s.better[0] === 'pace' ? `your ${KIND[m.kind][0]} of about ${farIn(m.kind, m.s.pace.distM)} are ${paceBy(m.kind, m.s.pace.was, m.s.pace.now)}${m.kind === 'ride' || isWater(m.kind) ? '' : ` a ${distUnitLabel() === 'km' ? 'kilometre' : 'mile'}`} faster${isWater(m.kind) ? ` per ${m.kind === 'row' ? '500 m' : `100 ${swimUnit()}`}` : ''}` : m?.s.better[0] === 'beat' ? `your ${KIND[m.kind][0]} of about ${farIn(m.kind, m.s.beat.distM)} take ${beatsSay(m.kind, m.s.beat.was - m.s.beat.now)} fewer heartbeats a ${distUnitLabel() === 'km' ? 'kilometre' : 'mile'}` : m?.s.better.length ? `your ${KIND[m.kind][0]} got longer` : '';
  const days = s.days && `You trained ${f1(s.days.avg)} day${f1(s.days.avg) === '1' ? '' : 's'} a week, and your goal is ${s.days.goal}`;
  const held = l ? (l.up / l.n >= 0.5 ? `, and ${l.up === l.n ? (l.n > 1 ? `all ${l.n}` : 'the one') : `${l.up} of ${l.n}`} lift${l.n > 1 ? 's' : ''} still went up` : ', and your lifts held') : '', eta = s.W.goal != null && s.W.toGo < 0 && s.W.eta instanceof Date ? ` At this pace you reach ${f1(s.W.goal)} ${u} around ${s.W.eta.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.` : '';
  const gap = s.W.goal != null && s.W.toGo > 0 && s.W.eta instanceof Date ? ` At this pace you reach ${f1(s.W.goal)} ${u} around ${s.W.eta.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(s.W.eta - Date.now() > 300 * D ? { year: 'numeric' } : {}) })}.` : '';
  if (a.goal === 'gain' && a.why !== 'weeks') return { weigh: 'There are too few weigh-ins to say. Two or three a week are enough.', heavier: `You are up ${by}${over}${l && l.up / l.n >= 0.5 ? ', and your lifts went up with it' : ''}.${gap}`, quick: `You are up ${by}${over}, and lately by more than your muscles can use. Slower puts less fat on with it.`, stopped: `You are up ${by}${over}, but level for the last three weeks.`, same: `Your weight is about where it was, and your goal is ${f1(s.W.goal)} ${u}.`, lighter: `You are ${by} lighter${over}, and your goal is ${f1(s.W.goal)} ${u}.` }[a.why];
  if (a.answer === 'early') return (a.goal === 'lose_fat' && !s.care) || a.goal === 'gain' ? 'Weight moves up and down from day to day. After about four weeks it shows which way it is going.' : 'Three weeks is the least it takes to see a change. Keep logging and it will show here.';
  if (a.goal === 'lose_fat' && !s.care) return { weigh: 'There are too few weigh-ins to say. Two or three a week are enough.', weight: `You are down ${by}${over}${held}.${eta}`, waist: `Your waist is ${f1(s.waist * (u === 'kg' ? 2.54 : 1))} ${u === 'kg' ? 'cm' : 'in'} smaller${over}.${w ? ' Your weight says less than that here.' : ''}`,
    fast: `You are down ${by}${over}, but lately faster than 1% of your weight a week. ${s.med ? 'Part of what comes off fast is muscle. If it goes on like this, tell whoever prescribes your medicine.' : 'Slower usually keeps more muscle.'}`, lifts: `You are down ${by}${over}, but ${l?.down} of your ${l?.n} lifts went down too.`, stalled: `You are down ${by}${over}, but level for the last three weeks.`,
    level: `Your weight is about where it was${over ? ` ${over.replace(/^ over/, '')} ago`.replace('  ', ' ') : ''}.`.replace(/ since you started ago/, ' when you started'), gaining: `Your weight is up ${by}${over}.` }[a.why];
  if (a.goal === 'build_muscle' || a.goal === 'get_stronger') return { lifts: a.answer === 'ask' ? 'Do the same lift in two workouts or more and it can be judged.' : `${lift}${over}.${a.goal === 'build_muscle' && a.answer === 'yes' ? ' That is the best sign of new muscle there is without a scan.' : ''}`, losing: `${lift}${over}, but you are ${by} lighter. Muscle is hard to add while losing weight.`, holding: `Your lifts held while ${by} came off. That is ${s.med ? 'what lifting is for on your medicine' : 'a good result while you eat less'}.` }[a.why];
  if (a.why === 'doing') return `${days}. What you do has no number that goes up here, so this goes by your days.`;
  if (a.goal === 'athletic' && a.why === 'both') return `${[l && `${lift}${over}`, !m && c && (best || `your hardest climb is ${GRADES[c.s][1][c.now]}, as it was`), m && (best || `your ${KIND[m.kind][0]} are about as fast and as long as before`)].filter(Boolean).join(', and ').replace(/^y/, 'Y')}.`;
  if (a.why === 'either') return 'Log a few workouts, runs or swims and it can be judged.';
  return `${a.goal === 'lose_fat' ? (s.care === 'young' ? 'Under 18 this looks at your training, not your weight. ' : 'You are light for your height, so this looks at your training, not your weight. ') : ''}${days}${best || a.why === 'better' ? `. ${(best || lift).replace(/^y/, 'Y')}${over}` : ''}.`;
}
function helpHTML(list, s) {
  const k = inTheWay(list, s), names = s.short.map((x) => regionOf(x.id)?.label.toLowerCase()), foods = (state.nutritionLog || []).filter((d) => d?.calories > 0 && Date.parse(`${d.date}T12:00`) > Date.now() - 28 * D), kcal = foods.reduce((a, d) => a + d.calories, 0) / foods.length;
  // Somebody who eats less than their goal needs more food, not another goal.
  const want = foodGoal()?.calories || 0, ate = (Math.round(kcal / 10) * 10).toLocaleString('en-US'), under = foods.length >= 10 && want - kcal > 100;
  const x = { less: ['About 200 kcal a day less is a good first step.', 'See your food goal', "navigate('nutrition')"], more: foods.length < 10 ? ['Food is what moves this. Two weeks of logging show how much you really eat.', 'Log food', 'foodOpen()'] : under ? [`You ate about ${ate} kcal a day on the ${foods.length} days you logged this month, and your goal is ${want.toLocaleString('en-US')}. Milk, nuts, oil and rice add a lot without filling you much.`, 'Log food', 'foodOpen()'] : [`You ate about ${ate} kcal a day on the ${foods.length} days you logged this month, close to your goal, so you burn more than it allows for. About 200 more a day is the next step.`, 'See your food goal', "navigate('nutrition')"],
    weigh: ['', 'Log your weight', 'checkIn()'], fast: s.med ? [`Protein and lifting are what keep muscle. Your goal is ${glpProtein()} g a day.`, 'See your food', "navigate('nutrition')"] : ['A little more food slows it down.', 'See your food goal', "navigate('nutrition')"], eat: ['Food is what is missing: enough to stop losing.', 'See your food goal', "navigate('nutrition')"],
    days: [`Days are the first thing to look at. ${s.days && s.days.goal > 1 ? 'A plan with fewer days that you keep does more than one you miss.' : ''}`, 'Change your days', "navigate('schedule')"],
    food: foods.length < 10 ? ['Two weeks of logging your food show what you really burn, and the goal can follow that.', 'Log food', 'foodOpen()'] : [`You ate about ${(Math.round(kcal / 10) * 10).toLocaleString('en-US')} kcal a day on the ${foods.length} days you logged this month. The goal can be checked against your weight.`, 'See your food goal', "navigate('nutrition')"],
    sleep: [`You slept ${spanWord(Math.round((s.sleep || 0) * 60))} a night this month. Most adults do better on seven hours or more.`, 'See your sleep', "navigate('sleep')"],
    sets: s.short.length ? [`${names.join(' and ').replace(/^./, (c) => c.toUpperCase())} got about ${s.short.map((q) => Math.round(q.got)).filter((v, i, l) => l.indexOf(v) === i).join(' and ')} hard sets a week. About ${s.short[0].lo} is where most of the benefit starts for you.`, `Train ${names.length > 1 ? 'them' : 'it'}`, `bodyMapTarget([${s.short.map((q) => `'${q.id}'`).join(',')}])`] : null }[k];
  return x ? `<div class="ans-do">${x[0] ? `<p>${x[0]}</p>` : ''}<button class="btn btn-secondary" onclick="${x[2]}">${x[1]}</button></div>` : '';
}
function answerHTML(s, over, span) {
  // Nothing is measured against a goal while someone is pregnant or just had a baby.
  if (s.care === 'baby') return `<section class="card" id="pr-ans"><div class="card-head"><h2>Your training</h2><span>${span}</span></div>${careSay(s.W) ? `<p class="bs-care">${careSay(s.W)}</p>` : ''}<p>${s.days ? `You trained ${f1(s.days.avg)} day${f1(s.days.avg) === '1' ? '' : 's'} a week. ` : ''}Weights, pace and bodyweight are not judged for now. Keeping at it in a way that feels good is the whole of it.</p></section>`;
  const list = answers(s), l = s.lifts, w = s.weight, m = s.moves[0], u = weightUnitLabel(), aim = s.care ? 0 : s.goals.includes('lose_fat') ? -1 : 0, way = aim || (s.goals.includes('gain') ? 1 : 0), tile = (v, unit, say, good) => `<div class="rv-tile"><div class="big-n">${v}${unit ? `<small>${unit}</small>` : ''}</div><div class="big-sub">${good ? `<span class="up">${say}</span>` : say}</div></div>`;
  const waist = s.waist != null && Math.abs(s.waist) >= 0.1 ? s.waist * (u === 'kg' ? 2.54 : 1) : null, faster = m?.s.pace && Math.abs(m.s.pace.was - m.s.pace.now) * perOf(m.kind) >= 1;
  const cut = aim && w?.pct <= -1, lift = l && (cut && l.up / l.n < 0.5 ? tile(l.n - l.down, `of ${plural(l.n, 'lift')}`, 'held or up', !l.down) : tile(l.up, `of ${plural(l.n, 'lift')}`, 'going up', l.up > 0));
  const tiles = [!aim && lift, w && tile(f1(w.now), u, Math.abs(w.change) < 0.05 ? 'same weight' : `${w.change < 0 ? '−' : '+'}${f1(w.change)} ${u}`, way && Math.sign(w.change) === way), waist != null && tile(f1(s.waistNow), u === 'kg' ? 'cm' : 'in', `waist, ${waist < 0 ? '−' : '+'}${f1(waist)}`, waist < 0 && aim), aim && lift,
    s.days && tile(f1(s.days.avg), f1(s.days.avg) === '1' ? 'day a week' : 'days a week', `goal ${s.days.goal}`, false), m?.s.pace && (m.s.better.includes('pace') || !l) && tile(...(/^([\d:.]+) ?(.*)$/.exec(rateIn(m.kind, m.s.pace.now)) || ['', '', '']).slice(1), faster ? `${paceBy(m.kind, m.s.pace.was, m.s.pace.now)} ${m.s.pace.now < m.s.pace.was ? 'faster' : 'slower'}` : 'same pace', m.s.better.includes('pace')),
    m?.s.power && tile(Math.round(m.s.power.now), 'watts', wattsBy(m.s.power), m.s.better.includes('power'))].filter(Boolean).slice(0, 4);
  return `<section class="card" id="pr-ans"><div class="card-head"><h2>Is it working?</h2><span>${span}</span></div>${careSay(s.W) ? `<p class="bs-care">${careSay(s.W)}</p>` : ''}
  ${list.map((a) => `<div class="ans"><h3>${a.goal === 'lose_fat' && s.care ? 'Your training' : DOING[a.goal]}<b class="is-${a.answer}">${WORD[a.answer]}</b></h3><p>${sayAnswer(a, s, over)}</p></div>`).join('')}
  ${helpHTML(list, s)}${tiles.length ? `<div class="rv-tiles ans-facts">${tiles.join('')}</div>` : ''}</section>`;
}
const wattsBy = (p) => { const d = Math.round(p.now - p.was); return d ? `${d > 0 ? '+' : '−'}${Math.abs(d)} watts` : 'same power'; };
// Runs, rides and walks: the pace of those of a usual length, a week, the longest.
function movesHTML(s) {
  return s.moves.slice(0, 2).map(({ kind, s: r }) => {
    const row = (name, sub, val, ch, up, spark = '') => `<button class="ex-row lt-row" onclick="navigate('past')"><span class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${sub}</span></span>${spark}<span class="ex-row-n lt-n">${val}<span class="${up ? 'up' : ''}">${ch}</span></span></button>`, d = (a, b) => (Math.abs(a - b) < Math.max(perOf(kind) * 0.05, b * 0.1) ? 'level' : `${a > b ? '+' : '−'}${farIn(kind, Math.abs(a - b))}`), p = r.pace, w = r.power, up = (k, min) => r[k].was > 0 && Math.abs(r[k].now - r[k].was) >= Math.max(min, r[k].was * 0.1), t = (s) => spanWord(s / 60), same = p && Math.abs(p.was - p.now) * perOf(kind) < 1;
    return `<section class="card list-card pr-moves"><div class="card-head rv-h"><h2>${KIND[kind][1]}</h2><span>${r.n === 1 ? `1 ${KIND[kind][0].replace(/shes$/, 'shs').slice(0, -1)}` : `${r.n} ${KIND[kind][0]}`}</span></div>
    ${r.pack ? row('Pack', 'The heaviest in the last four weeks', formatWeight(r.pack.now), r.pack.was && Math.abs(r.pack.now - r.pack.was) >= 1 ? `${r.pack.now > r.pack.was ? '+' : '−'}${formatWeight(Math.abs(r.pack.now - r.pack.was))}` : r.pack.was ? 'level' : '', r.better.includes('pack'), sparkHTML([...r.pack.points].reverse(), r.better.includes('pack'))) : ''}
    ${p ? row(isPedal(kind) ? 'Speed' : 'Pace', `On about ${farIn(kind, p.distM)}${kind === 'ruck' ? ', with the same weight' : ''}`, rateIn(kind, p.now), same ? 'level' : `${paceBy(kind, p.was, p.now)} ${p.now < p.was ? 'faster' : 'slower'}`, r.better.includes('pace'), sparkHTML([...p.points].reverse(), r.better.includes('pace'))) : ''}
    ${r.beat ? row(`Heartbeats a ${distUnitLabel() === 'km' ? 'kilometre' : 'mile'}`, 'Fewer is fitter. Heat and hills add some', beatsSay(kind, r.beat.now), Math.abs(r.beat.now / r.beat.was - 1) < 0.03 ? 'level' : `${r.beat.now > r.beat.was ? '+' : '−'}${beatsSay(kind, Math.abs(r.beat.now - r.beat.was))}`, r.better.includes('beat'), sparkHTML([...r.beat.points].reverse(), r.better.includes('beat'))) : ''}
    ${w ? row('Power', `On average, over about ${t(w.sec)}`, `${Math.round(w.now)} W`, wattsBy(w).replace(/ .*/, '').replace('same', 'level'), r.better.includes('power'), sparkHTML([...w.points].reverse(), r.better.includes('power'))) : ''}
    ${r.far ? row('In a week', 'The last four, on average', farIn(kind, r.week.now), d(r.week.now, r.week.was), r.better.includes('week')) : ''}${!r.far || isPedal(kind) ? row('Time in a week', 'The last four, on average', t(r.time.now), up('time', 300) ? `${r.time.now > r.time.was ? '+' : '−'}${t(Math.abs(r.time.now - r.time.was))}` : 'level', r.better.includes('time')) : ''}${r.climb.now >= 30 ? row('Climb in a week', 'The last four, on average', climbSay(r.climb.now), up('climb', 15) ? `${r.climb.now > r.climb.was ? '+' : '−'}${climbSay(Math.abs(r.climb.now - r.climb.was))}` : 'level', false) : ''}${r.far ? row('Longest', 'In the last four weeks', farIn(kind, r.long.now), d(r.long.now, r.long.was), r.better.includes('long')) : ''}</section>`;
  }).join('');
}

// A sport, a class, a climb: how often, how long and, where it has one, the grade.
function sportsHTML(s) {
  return s.sports.slice(0, s.moves.length ? 1 : 3).map(({ what, s: r, g }) => {
    const row = (name, sub, val, ch, up = false, spark = '') => `<button class="ex-row lt-row" onclick="navigate('past')"><span class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${sub}</span></span>${spark}<span class="ex-row-n lt-n">${val}<span class="${up ? 'up' : ''}">${ch}</span></span></button>`;
    const by = (a, b, least, say) => (Math.abs(a - b) < Math.max(least, b * 0.1) ? 'level' : `${a > b ? '+' : '−'}${say(Math.abs(a - b))}`), t = (x) => spanWord(x / 60), G = g && GRADES[g.s][1], name = /^[A-Z]{2}/.test(what) ? what : what.toLowerCase();
    return `<section class="card list-card pr-sport"><div class="card-head rv-h"><h2>Your ${esc(name)}</h2><span>${plural(r.n, 'time')}</span></div>
    ${g ? row('Hardest climb', g.now == null || g.best > g.now ? `Your best is ${G[g.best]}` : 'In the last four weeks', G[g.now ?? g.best], g.now == null ? '' : g.now === g.was ? 'level' : `${g.now > g.was ? 'was' : 'down from'} ${G[g.was]}`, g.now > g.was, sparkHTML([...g.points].reverse(), g.now > g.was)) : ''}
    ${row('Times a week', 'The last four, on average', f1(r.times.now), by(r.times.now, r.times.was, 0.3, f1))}${row('Time in a week', 'The last four, on average', t(r.time.now), by(r.time.now, r.time.was, 300, t))}</section>`;
  }).join('');
}

// ── WHAT COULD I LIFT ──
// One good set, and what it says about others. From a lift it starts with its record.
let M = null;
const maxRows = () => {
  const t = repTable(toStoredWeight(M.w), M.r, M.impl); if (!t) return '<p class="keep-note">Type a weight, and the reps you did with it, from 1 to 20.</p>';
  return `<div class="big-n">${formatWeight(Math.round(t.one), false)}<small>${weightUnitLabel()}</small></div><div class="big-sub">${M.r === 1 ? 'Your max' : 'About your max, for one rep'}</div>
  <table class="max-t"><thead><tr><th scope="col">Reps</th><th scope="col">About</th><th scope="col">Of your max</th></tr></thead><tbody>${t.rows.map((x) => `<tr><th scope="row">${x.reps}</th><td>${formatWeight(x.weight)}</td><td>${x.part}%</td></tr>`).join('')}</tbody></table>
  <p class="keep-note">A formula, not a test, and rounded to weights there are. The fewer reps your set had, the closer it is.</p>`;
};
window.maxOpen = (id = null) => {
  const ex = Object.hasOwn(EXERCISES, String(id)) ? EXERCISES[id] : null, pr = ex && state.prs?.[id], ok = pr?.weight > 0 && pr.reps >= 1 && pr.reps <= 20;
  M = { w: ok ? Math.round(toDisplayWeight(pr.weight) * 100) / 100 : 0, r: ok ? pr.reps : 0, impl: ex ? implementOf(id, ex) : 'barbell' };
  sheet({ id: 'max-sheet', title: 'What could I lift?', body: `${ex ? `<p class="pg-lead">${ex.name}${ok ? ', from your best set' : ''}${perHand(ex) ? '. Weights are for each hand' : ''}</p>` : ''}<div class="pa-form dy-pair max-in"><label class="pa-f"><span>Weight, ${weightUnitLabel()}</span><input class="input" id="max-w" type="text" inputmode="decimal" value="${M.w || ''}" oninput="maxSet('w', this.value)"></label><label class="pa-f"><span>Reps</span><input class="input" id="max-r" type="text" inputmode="numeric" value="${M.r || ''}" oninput="maxSet('r', this.value)"></label></div><div id="max-out" aria-live="polite">${maxRows()}</div>` });
};
window.maxSet = (k, v) => { if (!M || !['w', 'r'].includes(k)) return; const n = Number(String(v).replace(',', '.')); M[k] = n > 0 && n <= (k === 'w' ? 2000 : 20) ? (k === 'r' ? Math.round(n) : n) : 0; document.getElementById('max-out').innerHTML = maxRows(); };

// The three lifts of a meet, for someone who does all of them.
const MEET = ['squat_bb', 'bench_bb', 'deadlift'];
function totalHTML(live) {
  const l = MEET.map((id) => live.find((t) => t.id === id && t.by === 'load')); if (l.some((t) => !t)) return '';
  const now = l.reduce((a, t) => a + t.now, 0), was = l.reduce((a, t) => a + t.was, 0), d = Math.round(toDisplayWeight(now)) - Math.round(toDisplayWeight(was));
  return `<button class="ex-row lt-row lt-total" onclick="meetOpen()"><span class="ex-row-main"><span class="ex-row-name">The three together</span><span class="ex-row-sub">Squat, bench press and deadlift. Plan a meet</span></span><span class="ex-row-n lt-n">${formatWeight(now)}<span class="${d > 0 ? 'up' : ''}">${d ? `${d > 0 ? '+' : '−'}${Math.abs(d)} ${weightUnitLabel()}` : 'level'}</span></span></button>`;
}

// Challenges done more than once: the best, and what it was the first time.
function featsHTML(from) {
  const l = featRows(from).slice(0, 6); if (!l.length) return '';
  return `<section class="card list-card" id="pr-feats"><div class="card-head rv-h"><h2>Your challenges</h2><span>Best</span></div>${l.map((x) => `<button class="ex-row lt-row" onclick="featOpen('${x.id}','${x.lv}')" aria-label="${x.name}: best ${x.best}, ${x.sub}${x.up ? `, ${x.by.replace('+', 'up ')}` : ''}">${exThumbHTML({ ...EXERCISES[x.pic], id: x.pic })}<span class="ex-row-main"><span class="ex-row-name">${x.name}</span><span class="ex-row-sub">${x.sub.charAt(0).toUpperCase()}${x.sub.slice(1)}</span></span>${sparkHTML(x.points, x.up)}<span class="ex-row-n lt-n">${x.best}<span class="${x.up ? 'up' : ''}">${x.by}</span></span></button>`).join('')}</section>`;
}

const lastDay = () => Date.now() - (breakNow(state.sessions)?.away || 0) * D;
const SUB = 'What has changed, and what to do next';
const MORE = [['analytics', 'chart-column', 'Analytics', 'How much you do each week, your shape, push and pull'], ['review', 'calendar', 'In review', 'A month or a year beside the one before'], ['fun', 'mountain-snow', 'Fun numbers', 'Every push-up and squat, and what they come to'], ['body', 'scale', 'Body &amp; Metrics', 'Weight, measurements and photos'], ['share', 'upload', 'Share', 'A picture of any of it'], ['achievements', 'medal', 'Rank &amp; Awards', 'Your level, streaks and medals']];
const moreHTML = () => `<section class="tr-sec"><h2 class="sec-head">Look closer</h2><div class="card list-card">${MORE.map(([p, ic, h, s]) => `<button class="ex-row" onclick="navigate('${p}')"><span class="ex-thumb tr-mark" aria-hidden="true">${icon(ic)}</span><span class="ex-row-main"><span class="ex-row-name">${h}</span><span class="ex-row-sub">${s}</span></span>${icon('chevron-right')}</button>`).join('')}</div></section>`;
export function renderProgress() {
  const every = [...(state.sessions || []), ...(state.workoutLog || []), ...(state.cardioLog || []), ...(state.activityLog || [])], any = every.length;
  if (!any) return `${pageHeader('Progress', { sub: SUB })}<section class="card empty-next"><h2 class="ex-row-name">Nothing logged yet</h2><p class="fs14">Three weeks of training are enough to show whether it is working.</p><button class="btn btn-fire" onclick="navigate('workout')">Go to today’s workout</button></section>${moreHTML()}`;
  const first = Math.min(...every.map((s) => Date.parse(s?.date)).filter(Number.isFinite), Date.now()), age = (Date.now() - first) / D;
  const spans = SPANS.filter(([, , d], i) => !i || (d ? age > SPANS[i - 1][2] : age > 91)); if (!spans.some(([k]) => k === _span)) _span = '3m';
  const days = SPANS.find(([k]) => k === _span)[2], from = days ? lastDay() - days * D : 0, all = liftTrends(everySession(), { from });
  // Away, the lifts are judged from the last day trained, not from today.
  const br = breakNow(state.sessions), end = lastDay(), over = days && age > days ? ` over ${{ 91: 'three months', 182: 'six months', 365: 'a year' }[days]}` : ' since you started';
  const live = all.filter((t) => end - t.last < 6 * WK), old = all.filter((t) => !live.includes(t)), up = live.filter((t) => moved(t) > 0), s = look(from, live, age), moving = s.moves.length + s.sports.length > 0, away = br?.away && !moving && s.care !== 'baby';
  // While weight comes off on purpose, a lift that holds is doing its job.
  const cutting = !s.care && s.goals.includes('lose_fat') && s.weight?.pct <= -1, stuck = br?.away || cutting || dawnQuiet() || s.care === 'baby' ? [] : live.filter((t) => t.stuck && !easedAt(t.id)).slice(0, 3), n = _all ? live.length : Math.min(8, live.length);
  setTimeout(() => { const g = document.querySelector('#page-progress .hm-wrap'); if (g) g.scrollLeft = g.scrollWidth; }, 0);
  const lifts = live.length ? `${stuck.length ? `<section class="card list-card"><div class="card-head rv-h"><h2>Not moving</h2></div>${stuck.map((t) => `<button class="ex-row" onclick="liftStuck('${t.id}')">${exThumbHTML({ ...EXERCISES[t.id], id: t.id })}<span class="ex-row-main"><span class="ex-row-name">${EXERCISES[t.id].name}</span><span class="ex-row-sub">No better for ${plural(t.stuck, 'week')}</span></span><span class="lt-do">What to do</span></button>`).join('')}</section>` : ''}
<section class="card list-card"><div class="card-head rv-h"><h2>Your lifts</h2><span>${live.some((t) => t.by === 'load') ? wordHTML('max', 'Estimated max') : ''}</span></div>${totalHTML(live)}${live.slice(0, n).map(rowHTML).join('')}
  ${live.length > n ? `<button class="btn btn-secondary w100 lt-more" onclick="progAll()">All ${live.length} lifts</button>` : ''}</section>`
    : (state.sessions || []).some((x) => !x?.game) ? `<section class="card"><p>${all.length ? 'Nothing you did twice in the last six weeks.' : 'Do the same lift twice and it shows here, with which way it is going.'}</p></section>` : '';
  const feats = featsHTML(from), moves = movesHTML(s) + sportsHTML(s), runner = Math.max(s.moves[0]?.s.n || 0, s.sports[0]?.s.n || 0) > (state.sessions || []).filter((x) => Date.parse(x?.date) >= from).length;
  return `${pageHeader('Progress', { sub: SUB })}
${spans.length > 1 ? `<div class="seg pr-span" role="group" aria-label="Over how long">${spans.map(([k, l]) => `<button class="seg-btn${k === _span ? ' active' : ''}" aria-pressed="${k === _span}" onclick="progSpan('${k}')">${l}</button>`).join('')}</div>` : ''}
${away ? (live.length ? `<section class="card"><div class="big-n">${up.length}<small>of ${plural(live.length, 'lift')}</small></div><div class="big-sub">were going up when you last trained, ${sayGap(br.away)} ago</div></section>` : '') : answerHTML(s, over, days && age > days ? '' : age >= 14 ? plural(Math.floor(age / 7), 'week') : '')}
${runner ? moves + lifts : lifts + moves}${feats}
${old.length ? `<details class="card list-card lt-old"><summary><h2>Not done lately</h2><span>${plural(old.length, 'lift')}</span></summary>${old.map(rowHTML).join('')}</details>` : ''}
${heatmapHTML(age)}${moreHTML()}`;
}
window.progSpan = (k) => { _span = k; _all = false; cue('select'); const y = window.scrollY; window.refreshCurrentPage?.(); window.scrollTo(0, y); };
window.progAll = () => { _all = true; const y = window.scrollY; window.refreshCurrentPage?.(); window.scrollTo(0, y); };

// ── A LIFT THAT HAS STOPPED ─────────────────────────────────────────────────
// Where it can be changed: the plan being followed, if the lift is in it.
export function planWith(id) {
  const own = state.goalProgram && (state.myPlans || []).find((p) => p.id === state.goalProgram.id);
  if (own?.days.some((d) => d.exercises.some((e) => e.id === id))) return own.id;
  return Object.values(state.program?.phaseWorkouts?.[`phase${state.currentPhase || 1}`] || {}).some((d) => d?.exercises?.some((e) => e.id === id)) ? 'main' : null;
}
window.liftStuck = (id) => {
  const t = liftTrends(everySession()).find((x) => x.id === id), ex = EXERCISES[id]; if (!t || !ex) return;
  const log = liftLog(everySession(), id).get(id), top = Math.max(...t.points.map((p) => p.v)), when = t.points.findLast((p) => p.v === top), day = log.find((x) => x.t === when.t), since = t.points.filter((p) => p.t > when.t).length;
  const g = ex.groups?.[0], lo = g && setTargets(state.profile || {}, weeklyGoal())[g]?.[0], got = g && (weekSets(state.sessions, Date.now() - 4 * WK)[g] || 0) / 4, few = lo && got < lo - 1, plan = planWith(id), name = regionOf(g)?.label;
  const best = day.set && t.by === 'load' ? `${formatWeight(day.set.weight)} × ${day.set.reps}${perHand(ex) ? ', each hand' : ''}` : valueOf(t, top);
  const row = (h, p, b) => `<div class="stk"><div><h3>${h}</h3><p>${p}</p></div>${b}</div>`;
  sheet({ id: 'stuck', title: ex.name, body: `<p>Your best was ${best} on ${new Date(when.t).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}. ${since === 1 ? 'The time since has' : `The ${since} times since have`} not passed it.</p>
    <p class="dim fs14">Last time: ${setsText(id, log[0].sets)}</p>
    ${few ? row('Do a little more', `${name} got about ${Math.round(got)} hard sets a week this month. ${lo} is where most of the benefit starts for you.`, `<button class="btn btn-secondary" onclick="closeSheet('stuck');bodyMapTarget(['${g}'])">Train it</button>`) : ''}
    ${t.by === 'load' ? row('Go lighter, then build up', 'Next time is 10% lighter. Then it adds weight as usual, which gives you good sets and a run-up.', `<button class="btn btn-secondary" onclick="liftEase('${id}')">Do this</button>`) : ''}
    ${plan ? row('Change it', 'Swap it for a similar one for a few weeks, or move to another number of reps.', `<button class="btn btn-secondary" onclick="closeSheet('stuck');planEdit('${plan}','${id}')">Open plan</button>`) : ''}
    ${row('Or leave it', 'Holding a lift is fine while you eat less, sleep badly or put the work in somewhere else.', '')}` });
};
window.liftEase = (id) => { const undo = easeLift(id); window.closeSheet('stuck'); cue('select'); window.refreshCurrentPage?.(); toast(`${EXERCISES[id].name} starts lighter next time`, { action: { label: 'Undo', fn: () => { undo?.(); window.refreshCurrentPage?.(); } } }); };

// ── DAYS TRAINED ────────────────────────────────────────────────────────────
// Any logged day: workouts, cardio, activities, HIIT. By local calendar day.
function dayCounts() {
  const n = {}, add = (d) => { if (!d) return; let k = String(d).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { const t = wasAt(d); if (isNaN(t)) return; k = localDateStr(t); } n[k] = (n[k] || 0) + 1; };
  for (const l of [state.workoutLog, state.cardioLog, state.activityLog, state.hiitState?.logs]) for (const e of l || []) add(e?.date);
  return n;
}
function heatmapHTML(age) {
  const n = dayCounts(), today = new Date(nowAt()), weeks = age > 112 ? 53 : 17; today.setHours(12, 0, 0, 0);
  const key = localDateStr(today), lead = 7 * (weeks - 1) + (today.getDay() + 6) % 7; let cells = '', months = '', on = 0, last = -1;
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(today); d.setDate(today.getDate() - lead + i);   // calendar steps: 24 hours is not a day when the clocks change
    const k = localDateStr(d), c = k > key ? 0 : n[k] || 0; if (c) on++;
    if (i % 7 === 0) { const m = d.getMonth(); months += `<span>${m !== last && d.getDate() <= 7 ? d.toLocaleDateString('en-US', { month: 'short' }) : ''}</span>`; last = m; }
    cells += `<span class="hm-cell${c ? ` l${Math.min(3, c)}` : ''}${k > key ? ' future' : ''}${k === key ? ' today' : ''}"></span>`;
  }
  return `<section class="card"><div class="card-head"><h2>Days you trained</h2><span>${on} in ${weeks === 53 ? 'a year' : `${weeks} weeks`}</span>${on >= 5 ? outBtn("shareOpen('calendar')", 'this calendar') : ''}</div>
  <div class="hm-wrap" role="img" aria-label="${plural(on, 'active day')} in the last ${weeks} weeks" tabindex="0"><div class="hm-flex"><div class="hm-dows"><span>M</span><span></span><span>W</span><span></span><span>F</span><span></span><span></span></div><div><div class="hm-grid">${cells}</div><div class="hm-months" style="--w:${weeks}">${months}</div></div></div></div></section>`;
}
