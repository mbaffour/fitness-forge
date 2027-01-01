// ═══════════════════════════════════════════
//   FITNESS FORGE — Train
//   One page that says what is up today and shows every other way to train, in
//   place of two rows of tabs that hid most of them. Each row says what the
//   page behind it is for, and where the person stands with it.
// ═══════════════════════════════════════════

import { state, localDateStr } from '../store.js';
import { EXERCISES } from '../data/exercises.js';
import { getProgram } from '../data/programs.js';
import { challengeWords } from './feats.js';
import { coachGoal } from '../data/coach-goals.js';
import { upNextHTML, planWords, savedHTML } from './pages.js';
import { fullBodyNext } from './overload-mode.js';
import { gymName } from './equipment.js';
import { muscleFigure } from './analytics.js';
import { exThumbHTML } from './modal.js';
import { icon, pageHeader } from './ui.js';
import { weekInfo } from '../engine/project500.js';

const photo = (id) => exThumbHTML({ ...EXERCISES[id], id });
const mark = (inner, cls = '') => `<span class="ex-thumb tr-mark ${cls}" aria-hidden="true">${inner}</span>`;
const row = (pic, name, sub, call) => `<button class="ex-row" onclick="${call}">${pic}<span class="ex-row-main"><span class="ex-row-name">${name}</span><span class="ex-row-sub">${sub}</span></span>${icon('chevron-right')}</button>`;
const to = (id) => `navigate('${id}')`;
const card = (title, rows) => `<section class="tr-sec"><h2 class="sec-head">${title}</h2><div class="card list-card">${rows.join('')}</div></section>`;

const p5Words = () => { const w = weekInfo(state.p500, localDateStr()); return state.p500.status === 'paused' ? 'Paused' : w?.week ? `Week ${w.week} of 52` : w?.done ? 'All 52 weeks are done' : w?.pre ? 'Starts soon' : 'Running now'; };
export function renderTrain() {
  const gp = state.goalProgram, prog = gp && getProgram(gp.id), goal = state.coach && gp?.id === state.coach.planId ? coachGoal(state.coach.goal) : null;
  const own = (state.myPlans || []).length, p5 = state.p500?.status === 'active' || state.p500?.status === 'paused', place = gymName();
  return `${pageHeader('Train')}
<div class="train">
  ${upNextHTML()}
  <div>
  ${card('Something else', [
    row(mark(muscleFigure('chest'), 'is-mus'), 'Body map', 'Pick muscles, or see which are fresh', to('bodymap')),
    row(photo('squat_bb'), 'Full body', `Next: ${fullBodyNext()}${place ? ` · ${place}` : ''}`, to('overload')),
    row(photo('fx_Running_Treadmill'), 'Activity Tracker', state.profile?.seated?.chair ? 'Push, hand cycle and more, with GPS' : 'Run, walk, hike or ride', to('run')),
    row(photo('mtn_climber'), 'HIIT', state.profile?.seated ? 'On wheels, or with a band, from your chair' : 'Short and hard, with a clock', to('hiit')),
    row(photo('pullup'), 'Calisthenics', 'Circuits and skills with your bodyweight', to('calisthenics')),
    row(photo('lat_pull'), 'Stations', 'Everything one piece of kit can do', to('stations')),
    row(photo('fx_Runners_Stretch'), 'Stretch', 'Routines that tell you when to change sides', to('stretch')),
    row(mark(icon('trophy')), 'Challenges', challengeWords(), to('challenges')),
    row(mark('A♠'), 'Games', 'Cards, dice, sealed workouts, and quick games for a rest', to('games')),
  ])}
  ${savedHTML()}
  </div>
  <div>
  ${card('Your plan', [
    row(mark(icon('calendar')), 'Schedule', planWords(), to('schedule')),
    row(mark(icon('target')), 'Coach', goal ? `Working on: ${goal.name}` : 'Pick a muscle, a look or an ability', to('coach')),
    row(mark(icon('map')), 'Programs', prog && !goal ? `On ${prog.name}` : 'Ready-made plans, from first pull-up to powerlifting', to('programs')),
    row(mark(icon('clipboard-list')), 'My plans', own ? `${own} of your own` : 'Build your own, or paste one', to('myplans')),
    row(mark(icon('medal')), 'Project 500', p5 ? p5Words() : 'A year towards the Army Fitness Test', to('project500')),
  ])}
  ${card('Look up and time', [
    row(photo('bench_bb'), 'Exercise Library', `${Object.keys(EXERCISES).length.toLocaleString('en-US')} exercises, with how to do each`, to('library')),
    row(mark(icon('book-open')), 'What the words mean', 'Rep, superset, phase and the rest', 'wordOpen()'),
    row(mark(icon('chart-column')), 'What could I lift?', 'Your max, and the weight for other reps', 'maxOpen()'),
    row(mark(icon('timer')), 'Timer', 'Tabata, EMOM, stopwatch, countdown', to('timer')),
  ])}
  </div>
</div>`;
}
