import { toast } from './ui.js';
import { GOAL_OPTIONS, LEVEL_OPTIONS, EQUIPMENT_OPTIONS, DAYS_OPTIONS, CARDIO_OPTIONS } from '../data/exercises.js';
import { generateProgram, buildPhaseWorkouts, goalNotes } from '../engine/generator.js';
import { state, setProfile, setProgram, setPlanDays, weightUnitLabel, toStoredWeight } from '../store.js';
import { WEEK, dayIndex, daysFrom, startWeek } from '../engine/week-plan.js';
import { estMinutes } from '../engine/session-fit.js';
import { exRowsHTML, fitToday } from './session-view.js';
import { dayChipsHTML } from './pages.js';

const STEPS = [
  {
    id: 'name',
    q: "What should we call you?",
    sub: "There's no account or sign-in. Your name stays on this device.",
    type: 'text',
    placeholder: 'Your name',
    optional: true,
  },
  {
    id: 'goals',
    q: 'What are your goals?',
    sub: 'Pick as many as you like. Your plan combines them.',
    type: 'options',
    multi: true,
    options: GOAL_OPTIONS,
  },
  {
    id: 'level',
    q: 'What is your training experience?',
    sub: 'The right level gets better results than the hardest one.',
    type: 'options',
    options: LEVEL_OPTIONS,
  },
  {
    id: 'equipment',
    q: 'What equipment do you have access to?',
    sub: 'You are only given exercises you can do with it.',
    type: 'options',
    options: EQUIPMENT_OPTIONS,
  },
  {
    id: 'daysPerWeek',
    q: 'How many days per week can you train?',
    sub: 'Two good days beat five you skip. You can change it later.',
    type: 'options',
    options: DAYS_OPTIONS,
  },
  {
    id: 'cardioLevel',
    q: 'How much cardio do you want in your program?',
    sub: 'It is added on the days you do not lift.',
    type: 'options',
    options: CARDIO_OPTIONS,
  },
  {
    id: 'weight',
    q: 'What is your bodyweight?',
    sub: 'Used to work out your starting weights and strength benchmarks.',
    type: 'number',
    placeholder: 'e.g. 180',
    unit: 'lbs',
    optional: true,
  },
];

// Attribute-safe: the quiz re-renders typed values into value="…" when you go
// Back, and a name containing a double quote cut itself off there (and could
// inject markup into the quiz).
const attr = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// `onCancel` is passed when the quiz is re-run from Settings by someone who
// already has a program — they need a way back that does not replace it.
export function renderOnboarding(onComplete, onCancel) {
  const answers = {};
  let currentStep = 0, _go = 0;
  // Someone new gets the units of where they are. Britain weighs in kilos and
  // runs in miles.
  if (!onCancel) {
    const place = (() => { try { return new Intl.Locale(navigator.language).maximize().region; } catch { return 'US'; } })();
    Object.assign(state.settings, { weightUnit: ['US', 'LR', 'MM'].includes(place) ? 'lbs' : 'kg', distanceUnit: ['US', 'LR', 'GB'].includes(place) ? 'miles' : 'km' });
  }

  function render() {
    const step = STEPS[currentStep];
    const total = STEPS.length;
    // One answer moves on by itself, so Continue is only there once coming back.
    const one = step.type === 'options' && !step.multi, onward = !one || answers[step.id] != null;

    document.getElementById('root').innerHTML = `
<div class="onboard-wrap">
  <div class="onboard-card">
    <div class="onboard-top">
      <div class="onboard-bar">
        <div class="onboard-brand"><div class="onboard-logo">🔥</div><b>Fitness Forge</b></div>
        ${onCancel
          ? `<button class="btn btn-ghost btn-sm" onclick="quizCancel()" title="Keep your current program">Cancel</button>`
          : `<button class="btn btn-ghost btn-sm" onclick="quizQuickStart()" title="Skip every question, start with sensible defaults and change them later in Settings">Use defaults</button>`}
      </div>
      <div class="quiz-progress">
        ${STEPS.map((_, i) => `
          <div class="quiz-pip ${i < currentStep ? 'done' : i === currentStep ? 'active' : ''}"></div>
        `).join('')}
      </div>
      <div class="onboard-step">Step ${currentStep + 1} of ${total}</div>
    </div>

    <div class="onboard-body">
      <div class="quiz-q">${step.q}</div>
      <div class="quiz-sub">${step.sub}${step.optional ? ' <span style="color:var(--text-3)">Optional.</span>' : ''}</div>

      ${step.type === 'options' ? `
        <div class="option-grid" style="grid-template-columns:${step.options.length > 4 ? '1fr 1fr' : '1fr'}">
          ${step.options.map(opt => step.multi ? `
            <button class="option-btn is-multi ${answers[step.id]?.includes(opt.id) ? 'selected' : ''}" aria-pressed="${!!answers[step.id]?.includes(opt.id)}" onclick="quizToggle('${step.id}', '${opt.id}')">
              <span class="option-icon">${opt.icon}</span>
              <div><div class="option-label">${opt.label}</div><div class="option-desc">${opt.desc}</div></div>
              <span class="option-tick" aria-hidden="true">✓</span>
            </button>` : `
            <button class="option-btn ${answers[step.id] == opt.id ? 'selected' : ''}" aria-pressed="${answers[step.id] == opt.id}"
                    onclick="quizSelect('${step.id}', '${opt.id}', ${typeof opt.id === 'number' ? opt.id : `'${opt.id}'`})">
              ${opt.icon ? `<span class="option-icon">${opt.icon}</span>` : ''}
              <div>
                <div class="option-label">${opt.label}</div>
                ${opt.desc ? `<div class="option-desc">${opt.desc}</div>` : ''}
              </div>
              <span class="option-tick is-one" aria-hidden="true">✓</span>
            </button>
          `).join('')}
        </div>
        ${step.id === 'goals' && answers.goals?.length ? `<p class="goal-note" aria-live="polite">Your plan: ${goalNotes(answers.goals).join('; ')}.</p>` : ''}
      ` : ''}

      ${step.type === 'text' ? `
        <input class="input" id="text-input" type="text"
               placeholder="${step.placeholder}"
               value="${attr(answers[step.id])}"
               style="font-size:1.125rem;padding:14px 16px"
               onkeydown="if(event.key==='Enter') quizNext()"
               oninput="answers_temp_name = this.value"/>
      ` : ''}

      ${step.type === 'number' ? `
        <div style="display:flex;align-items:center;gap:12px">
          <input class="input" id="num-input" type="number"
                 placeholder="${state.settings.weightUnit === 'kg' ? '80' : '180'}" inputmode="decimal" aria-label="${step.q}"
                 value="${attr(answers[step.id])}"
                 style="font-size:1.125rem;padding:14px 16px;max-width:180px"
                 onkeydown="if(event.key==='Enter') quizNext()"/>
          <div class="snd-chips" role="group" aria-label="Unit">${[['lbs', 'lbs'], ['kg', 'kg']].map(([v, l]) => `<button class="seg-btn${state.settings.weightUnit === v ? ' active' : ''}" aria-pressed="${state.settings.weightUnit === v}" onclick="quizUnit('${v}')">${l}</button>`).join('')}</div>
        </div>
      ` : ''}

      <p class="quiz-say" id="quiz-say" role="alert"></p>
      <div class="quiz-nav">
        <button class="btn btn-ghost" onclick="quizBack()" ${currentStep === 0 ? 'style="visibility:hidden"' : ''}>
          ← Back
        </button>
        ${onward ? `<button class="btn btn-fire btn-lg" onclick="quizNext()">${currentStep === total - 1 ? 'Build my plan' : 'Continue'}</button>` : ''}
      </div>
      ${step.optional && (step.type === 'text' || step.type === 'number') ? `
        <div class="tc mt-3">
          <button class="quiz-skip" onclick="quizSkip()">Skip this question</button>
        </div>
      ` : ''}
    </div>
  </div>
</div>
    `;

    // Focus text/number inputs
    if (step.type === 'text' || step.type === 'number') {
      setTimeout(() => document.querySelector('#text-input, #num-input')?.focus(), 50);
    }
  }

  window.quizSelect = (id, val, numVal) => {
    answers[id] = numVal !== undefined ? numVal : val;
    render();
    // Long enough to see the choice land, then on.
    const at = currentStep; clearTimeout(_go); _go = setTimeout(() => { if (currentStep === at) window.quizNext(); }, 220);
  };

  window.quizUnit = (u) => { answers.weight = document.querySelector('#num-input')?.value || ''; state.settings.weightUnit = u; render(); };
  window.quizToggle = (id, val) => {
    const cur = answers[id] || [];
    answers[id] = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val];
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    document.querySelector(`.option-btn[onclick*="'${val}'"]`)?.focus({ preventScroll: true });
  };

  window.quizCancel = () => { if (onCancel) onCancel(); };

  window.quizBack = () => {
    clearTimeout(_go);
    if (currentStep > 0) { currentStep--; render(); }
  };

  // Skip ALL orientation: build a sensible default (bodyweight, works anywhere)
  // program and drop straight into the app.
  window.quizQuickStart = () => {
    const profile = {
      name:        '',
      goals:       ['general_fitness'],
      level:       'beginner',
      equipment:   'bodyweight',
      daysPerWeek: 3,
      cardioLevel: 'light',
      weight:      null,
      weeks:       16,
    };
    planReady(profile, onComplete);
  };

  // Skip an optional text/number step (guest / free mode for the name step).
  window.quizSkip = () => {
    const step = STEPS[currentStep];
    answers[step.id] = step.type === 'number' ? null : '';
    const inp = document.querySelector('#text-input, #num-input');
    if (inp) inp.value = '';               // Skip means skip, whatever was typed
    if (currentStep < STEPS.length - 1) { currentStep++; render(); }
    else window.quizNext();
  };

  window.quizNext = () => {
    clearTimeout(_go);
    const step = STEPS[currentStep];

    // Collect text/number inputs
    if (step.type === 'text') {
      const val = document.querySelector('#text-input')?.value?.trim();
      if (!val && !step.optional) { shake('Type something first.'); return; }
      answers[step.id] = val || '';
    }
    if (step.type === 'number') {
      const raw = document.querySelector('#num-input')?.value;
      const val = parseFloat(raw);
      // Optional — blank skips. But a typed value must be a real bodyweight:
      // "-50" used to be stored as 0 and "5000" as 5000 lbs, and every
      // starting weight in the app is scaled from this number.
      if (raw !== '' && raw != null) {
        const lbs = toStoredWeight(val);
        if (!(lbs >= 60 && lbs <= 700)) { shake(`Enter a weight between ${state.settings.weightUnit === 'kg' ? '28 and 317 kg' : '60 and 700 lbs'}, or skip.`); return; }
        answers[step.id] = val;
      } else answers[step.id] = null;
    }

    // Validate required options
    if (step.type === 'options' && !(step.multi ? answers[step.id]?.length : answers[step.id])) {
      shake(step.multi ? 'Pick at least one.' : 'Pick the one that fits best.'); return;
    }

    if (currentStep < STEPS.length - 1) {
      currentStep++;
      render();
    } else {
      // Generate program
      const profile = {
        name:         answers.name,
        goals:        answers.goals,
        level:        answers.level,
        equipment:    answers.equipment,
        daysPerWeek:  answers.daysPerWeek,
        cardioLevel:  answers.cardioLevel,
        weight:       answers.weight ? Math.round(toStoredWeight(answers.weight)) : null,  // store canonical lbs
        weeks:        16,
      };
      planReady(profile, onComplete);
    }
  };

  function shake(why = '') {
    const say = document.getElementById('quiz-say'); if (say) say.textContent = why;
    const card = document.querySelector('.onboard-card');
    if (!card) return;
    card.style.animation = 'none';
    card.offsetHeight;
    card.style.animation = 'shake 0.35s ease';
  }

  // Add shake animation
  const style = document.createElement('style');
  style.textContent = `@keyframes shake {
    0%,100%{transform:translateX(0)} 20%{transform:translateX(-8px)} 60%{transform:translateX(8px)} 80%{transform:translateX(-4px)}
  }`;
  document.head.appendChild(style);

  render();
}

// ── YOUR PLAN ──
// The end of the questions: what they made, on days that start today, and one
// button that begins it. It took the place of a four-card tour of the app.
function planReady(profile, onComplete) {
  setProfile(profile);
  setProgram(generateProgram(profile));
  const today = dayIndex(Date.now()), n = state.program.splitDays.filter((d) => d.type === 'strength').length;
  let days = daysFrom(n, today);
  // Always from the plan as made, so the first workout stays the first.
  const { splitDays, phaseWorkouts } = state.program, place = () => { Object.assign(state.program, { splitDays, phaseWorkouts }); setPlanDays(days, today); state.program.weekOf = startWeek(state.program.splitDays); };
  place();
  const kit = { full_gym: 'at a full gym', dumbbells: 'with dumbbells', bodyweight: 'with no equipment', home_basic: 'with your home gym' }[profile.equipment] || '';
  function draw() {
    const order = [...WEEK.slice(today), ...WEEK.slice(0, today)], first = order.find((d) => days.includes(d)), w = state.program.phaseWorkouts.phase1[first], list = fitToday(w.exercises).list, on = first === WEEK[today];
    const when = on ? 'today' : first === order[1] ? 'tomorrow' : `on ${first}`;
    const loaded = profile.equipment !== 'bodyweight';
    document.getElementById('root').innerHTML = `
<div class="onboard-wrap"><div class="onboard-card rdy"><div class="onboard-body">
  <h1 class="quiz-q">Your plan is ready</h1>
  <p class="quiz-sub">${n} workouts a week ${kit}, about ${estMinutes(list)} minutes each. It gets harder in steps over 16 weeks.</p>
  <h2 class="rdy-h">Your days</h2>
  ${dayChipsHTML(days, 'readyDay')}
  <p class="rdy-say" id="ready-say" aria-live="polite">Tap a day to move a workout. You can change this any time.</p>
  <h2 class="rdy-h">First workout, ${when}</h2>
  <p class="rdy-sub">${w.label} · ${list.length} exercises</p>
  <div class="rdy-list">${exRowsHTML(list)}</div>
  <h2 class="rdy-h">How it works</h2>
  <ul class="rdy-how">
    <li>${loaded ? (profile.weight ? 'Each lift comes with a weight to start on, worked out from yours and kept light on purpose.' : 'The first time, pick a weight you could lift about three more times than asked. After that, one is suggested.') : 'Do the reps you can with good form. The number to aim for goes up as you do.'}</li>
    <li>Tap ✓ after each set. The rest timer starts by itself.</li>
    <li>Tap any exercise to see how it is done.</li>
    <li>Everything stays on this device. There is no account.</li>
  </ul>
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
  window.readyGo = (start = false) => { state.settings.tourDone = true; onComplete(start === true); };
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
