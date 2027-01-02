import { nowAt } from '../engine/zones.js';
import { toast, icon } from './ui.js';
import { GOAL_OPTIONS } from '../data/options.js';
import { renderQuiz, forgetQuiz } from './quiz.js';
import { generateProgram, buildPhaseWorkouts } from '../engine/generator.js';
import { state, setProfile, setProgram, setPlanDays, setWhen, weightUnitLabel, toStoredWeight } from '../store.js';
import { WEEK, dayIndex, daysFrom, startWeek } from '../engine/week-plan.js';
import { estMinutes } from '../engine/session-fit.js';
import { exRowsHTML, fitToday, load } from './session-view.js';
import { dayChipsHTML } from './pages.js';

export function renderOnboarding(onComplete, onCancel) {
  const ready = (profile, units) => { forgetQuiz(); Object.assign(state.settings, units); planReady(profile, onComplete); };
  // Asked already, while the app was arriving: take it from there.
  const early = window.__quiz; window.__quiz = null;
  if (early && !onCancel) { early.then(({ profile, units }) => ready(profile, units)); return; }
  renderQuiz({ units: { weightUnit: state.settings.weightUnit, distanceUnit: state.settings.distanceUnit }, onDone: ready, onCancel });
}

// ── YOUR PLAN ──
// The end of the questions: what they made, on days that start today, and one
// button that begins it. It took the place of a four-card tour of the app.
function planReady(profile, onComplete) {
  const none = !!profile.noPlan; profile = { ...profile }; delete profile.noPlan;
  setProfile(profile);
  setProgram(generateProgram(profile));
  const today = dayIndex(nowAt()), n = state.program.splitDays.filter((d) => d.type === 'strength').length;
  let days = daysFrom(n, today);
  // Always from the plan as made, so the first workout stays the first.
  const { splitDays, phaseWorkouts } = state.program, place = () => { Object.assign(state.program, { splitDays, phaseWorkouts }); setPlanDays(days, today); state.program.weekOf = startWeek(state.program.splitDays); };
  place(); if (none || state.when?.none) setWhen({ none });
  const kit = { full_gym: 'at a full gym', dumbbells: 'with dumbbells', bodyweight: 'with no equipment', bands: 'with your bands', kettlebell: 'with a kettlebell', home_basic: 'with your home gym' }[profile.equipment] || '';
  function draw() {
    if (none) {
      document.getElementById('root').innerHTML = `
<div class="onboard-wrap"><div class="onboard-card rdy"><div class="onboard-body">
  <h1 class="quiz-q">You are all set</h1>
  <p class="quiz-sub">Today goes by what you do. Log it, and after a few weeks the app knows your usual week.</p>
  <h2 class="rdy-h">How it works</h2>
  <ul class="rdy-how">
    <li>Log a class, a match or a climb with + at the top, on any day you choose.</li>
    <li>Runs, walks, hikes and rides can be followed live, with a map.</li>
    <li>Progress shows how often and how long, and what gets better.</li>
    <li>A plan to lift is ready too. Turn it on under Workout whenever you want it.</li>
    <li>Everything stays on this device. There is no account.</li>
  </ul>
  <button class="rdy-bring" onclick="readyGo('files')"><span><b>Used another app before?</b><small>Bring your history from Apple Health, Strava or activity files</small></span>${icon('chevron-right')}</button>
  <div class="quiz-nav rdy-nav"><button class="btn btn-ghost" onclick="readyGo()">Look around</button><button class="btn btn-fire btn-lg" onclick="readyGo('log')">Log something</button></div>
</div></div></div>`; return;
    }
    const order = [...WEEK.slice(today), ...WEEK.slice(0, today)], first = order.find((d) => days.includes(d)), w = state.program.phaseWorkouts.phase1[first], list = fitToday(w.exercises).list, on = first === WEEK[today];
    const when = on ? 'today' : first === order[1] ? 'tomorrow' : `on ${first}`;
    const loaded = profile.equipment !== 'bodyweight';
    document.getElementById('root').innerHTML = `
<div class="onboard-wrap"><div class="onboard-card rdy"><div class="onboard-body">
  <h1 class="quiz-q">Your plan is ready</h1>
  <p class="quiz-sub">${n} workouts a week ${kit}, about ${estMinutes(list)} minutes each. It gets harder in steps over 16 weeks.${profile.level === 'beginner' && profile.age >= 60 ? ' With your age in mind: no lunges, no barbell, and never fewer than eight reps.' : ''}</p>
  ${profile.age >= 60 ? `<button class="rdy-bring is-top" onclick="readyGo('over60')"><span><b>Or one made for after 60</b><small>Two sets of each: out of a chair, steps, balance and bags. Two or three days a week</small></span>${icon('chevron-right')}</button>` : ''}
  <h2 class="rdy-h">Your days</h2>
  ${dayChipsHTML(days, 'readyDay')}
  <p class="rdy-say" id="ready-say" aria-live="polite">Tap a day to move a workout. You can change this any time.</p>
  <h2 class="rdy-h">First workout, ${when}</h2>
  <p class="rdy-sub">${w.label} · ${list.length} exercises</p>
  <div class="rdy-list">${exRowsHTML(list, load())}</div>
  <h2 class="rdy-h">How it works</h2>
  <ul class="rdy-how">
    <li>${profile.equipment === 'bands' ? 'The first time, pick a band that leaves you two or three reps short of your limit. After that, one is suggested.' : loaded ? (profile.weight ? 'Each lift comes with a weight to start on, worked out from yours and kept light on purpose. “About” means it is a first guess: your first sets put it right.' : 'The first time, pick a weight you could lift about three more times than asked. After that, one is suggested.') : 'Do the reps you can with good form. The number to aim for goes up as you do.'}</li>
    <li>Tap ✓ after each set. The rest timer starts by itself.</li>
    <li>Tap any exercise to see how it is done.</li>
    <li>Everything stays on this device. There is no account.</li>
  </ul>
  <button class="rdy-bring" onclick="readyGo('health')"><span><b>Anything your workouts should know?</b><small>A health condition such as high blood pressure or diabetes, weight loss medicine, or that you train sitting down</small></span>${icon('chevron-right')}</button>
  <button class="rdy-bring" onclick="readyGo('bring')"><span><b>Used another app before?</b><small>Bring your workouts from Strong, Hevy, FitNotes or Fitbod</small></span>${icon('chevron-right')}</button>
  <div class="quiz-nav rdy-nav">
    <button class="btn btn-ghost" onclick="readyGo()">${on ? 'Look around' : 'Not now'}</button>
    <button class="btn btn-fire btn-lg" onclick="readyGo(${on})">${on ? 'Start first workout' : 'Go to the app'}</button>
  </div>
</div></div></div>`;
  }
  let moving = null;   // a workout picked up, waiting for its new day
  window.readyDay = (d) => {
    const y = window.scrollY, say = (t) => { document.getElementById('ready-say').textContent = t; };
    if (moving && !days.includes(d)) { days = days.map((x) => (x === moving ? d : x)); moving = null; place(); draw(); window.scrollTo(0, y); document.querySelector(`.day-pick [aria-label="${d}"]`)?.focus({ preventScroll: true }); return; }
    moving = days.includes(d) && moving !== d ? d : null;
    document.querySelectorAll('.day-pick button').forEach((b) => b.classList.toggle('is-moving', b.getAttribute('aria-label') === moving));
    say(moving ? `Now tap the day to move ${moving}’s workout to.` : days.includes(d) ? 'Tap a day to move a workout. You can change this any time.' : 'Tap one of your days first, then the day to move it to.');
  };
  window.readyGo = (start = false) => { state.settings.tourDone = true; onComplete(start === true); if (start === 'bring' || start === 'files') window.openImportDialog(); if (start === 'health') window.healthOpen(); if (start === 'log') window.logActivity(); if (start === 'over60') window.coachPick('over60'); };
  draw(); window.scrollTo(0, 0);
}


// ── MANUAL BUILDER ──
export function renderBuilder(onSave, onCancel) {
  const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const sessions = {};
  DAYS.forEach(d => { sessions[d] = { type: 'rest', label: '', exercises: [] }; });

  function render() {
    document.getElementById('root').innerHTML = `
<div class="onboard-wrap" style="align-items:flex-start;padding-top:60px">
  <div style="width:100%;max-width:700px">
    <div style="display:flex;align-items:center;gap:16px;margin-bottom:32px">
      <div class="onboard-logo" style="width:44px;height:44px;font-size:1.375rem">🔥</div>
      <div>
        <div class="display" style="font-size:1.75rem;">Manual builder</div>
        <div class="label" style="margin-top:4px">Design your own weekly program</div>
      </div>
    </div>

    <div class="alert alert-neutral mb24" style="margin-bottom:24px">
      <span>ℹ️</span>
      <span>Assign a session type to each day. You can customize exercises after saving.</span>
    </div>

    <div class="card mb24" style="margin-bottom:24px">
      <div class="sec-head" style="margin-bottom:16px">Your name</div>
      <input class="input" id="builder-name" type="text" placeholder="Enter your name" style="max-width:280px"/>
    </div>

    <div class="card" style="margin-bottom:24px">
      <div class="sec-head" style="margin-bottom:16px">Weekly schedule</div>
      <div style="display:flex;flex-direction:column;gap:12px">
        ${DAYS.map(day => `
          <div style="display:grid;grid-template-columns:110px 1fr;gap:12px;align-items:center">
            <div style="font-family:var(--ff-display);font-size:1.125rem;font-weight:800">${day.slice(0,3)}</div>
            <select class="input" style="font-size:0.875rem" onchange="builderSetDay('${day}', this.value)">
              <option value="rest">Rest / Active Recovery</option>
              <option value="lower">Lower Body Strength</option>
              <option value="upper_push">Upper Push</option>
              <option value="upper_pull">Upper Pull</option>
              <option value="upper">Upper Body (Push + Pull)</option>
              <option value="full_body">Full Body</option>
              <option value="cardio_easy">Easy Cardio (Zone 2)</option>
              <option value="cardio_hard">Hard Cardio (Intervals)</option>
              <option value="sport">Sport / Activity</option>
            </select>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="card mb24" style="margin-bottom:24px">
      <div class="sec-head" style="margin-bottom:16px">Settings</div>
      <div class="g2 gap16" style="gap:16px">
        <div class="field">
          <div class="field-label">Training Level</div>
          <select class="input" id="builder-level">
            <option value="beginner">Beginner</option>
            <option value="intermediate" selected>Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </div>
        <div class="field">
          <div class="field-label">Equipment</div>
          <select class="input" id="builder-equip">
            <option value="full_gym">Full Gym</option>
            <option value="dumbbells">Dumbbells Only</option>
            <option value="bodyweight">Bodyweight</option>
            <option value="kettlebell">Kettlebell</option>
            <option value="bands">Resistance Bands</option>
            <option value="home_basic">Home Gym</option>
          </select>
        </div>
        <div class="field">
          <div class="field-label" id="builder-goals-l">Goals (pick any)</div>
          <div class="seg" id="builder-goals" role="group" aria-labelledby="builder-goals-l">${GOAL_OPTIONS.map((g, i) => `<button type="button" class="seg-btn ${i ? '' : 'active'}" data-goal="${g.id}" aria-pressed="${!i}" onclick="this.setAttribute('aria-pressed', this.classList.toggle('active'))">${g.label}</button>`).join('')}</div>
        </div>
        <div class="field">
          <div class="field-label">Bodyweight (${weightUnitLabel()}, optional)</div>
          <input class="input" id="builder-weight" type="number" placeholder="${weightUnitLabel() === 'kg' ? 'e.g. 80' : 'e.g. 180'}"/>
        </div>
      </div>
    </div>

    <div style="display:flex;gap:12px;justify-content:flex-end">
      <button class="btn btn-ghost" onclick="builderCancel()">Cancel</button>
      <button class="btn btn-fire btn-lg" onclick="builderSave()">Generate My Program 🔥</button>
    </div>
  </div>
</div>
    `;
  }

  window.builderSetDay = (day, val) => {
    sessions[day] = { type: val, label: val.replace(/_/g,' ').replace(/\b\w/g, c => c.toUpperCase()) };
  };

  // Cancel used to call navigate('dashboard') — but the builder replaces the
  // whole app shell, so there was no page to navigate to and the button did
  // nothing at all.
  window.builderCancel = () => { if (onCancel) onCancel(); };

  window.builderSave = () => {
    const name   = document.getElementById('builder-name')?.value?.trim() || 'Athlete';
    const level  = document.getElementById('builder-level')?.value  || 'intermediate';
    const equip  = document.getElementById('builder-equip')?.value  || 'full_gym';
    const goals  = [...document.querySelectorAll('#builder-goals .active')].map((b) => b.dataset.goal);
    if (!goals.length) { toast('Pick at least one goal', { type: 'danger' }); return; }
    const _wRaw = parseFloat(document.getElementById('builder-weight')?.value);
    const _wLbs = _wRaw ? toStoredWeight(_wRaw) : 0;
    if (_wRaw && !(_wLbs >= 60 && _wLbs <= 700)) { toast('Enter a bodyweight between ' + (weightUnitLabel() === 'kg' ? '27 and 317 kg' : '60 and 700 lbs') + ', or leave it blank', { type: 'danger' }); return; }
    const weight = _wLbs ? Math.round(_wLbs) : null;  // store canonical lbs

    // Convert sessions into a split structure
    const typeToCategory = {
      lower:       'strength',
      upper_push:  'strength',
      upper_pull:  'strength',
      upper:       'strength',
      full_body:   'strength',
      cardio_easy: 'cardio',
      cardio_hard: 'cardio',
      sport:       'cardio',
      rest:        'rest',
    };
    const labelMap = {
      lower:       'Lower Body',
      upper_push:  'Upper Push',
      upper_pull:  'Upper Pull',
      upper:       'Upper Body',
      full_body:   'Full Body',
      cardio_easy: 'Zone 2 Cardio',
      cardio_hard: 'Intervals',
      sport:       'Sport / Activity',
      rest:        'Active Recovery',
    };

    const splitDays = Object.entries(sessions).map(([day, s]) => ({
      day,
      type: typeToCategory[s.type] || 'rest',
      label: labelMap[s.type] || s.label,
    }));

    const daysPerWeek = splitDays.filter(d => d.type !== 'rest').length;
    if (!daysPerWeek) { toast('Pick at least one training day', { type: 'danger' }); return; }

    const profile = { name, goals, level, equipment: equip, daysPerWeek, cardioLevel: 'moderate', weight, weeks: 12 };
    const { generateProgram } = window.__forge_gen;
    setProfile(profile);
    const program = generateProgram(profile);
    // Override split with user's custom one — and build the workouts FOR it.
    // Only replacing splitDays left the generator's own sessions in place: a
    // Monday labelled "Lower Body" served Full Body A, and any day the default
    // split did not train (a Tuesday "Upper Push") had no exercises at all.
    program.splitDays = splitDays;
    program.phaseWorkouts = buildPhaseWorkouts(equip, level, goals, splitDays);
    setProgram(program);
    onSave();
  };

  render();
}
