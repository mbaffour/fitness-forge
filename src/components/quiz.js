import { GOAL_OPTIONS, LEVEL_OPTIONS, EQUIPMENT_OPTIONS, DAYS_OPTIONS, TIME_OPTIONS, CARDIO_OPTIONS } from '../data/options.js';
import { icon } from './icons.js';
import { goalNotes } from '../engine/bmr.js';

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
    q: 'How many days a week do you want to lift?',
    sub: 'Workouts with weights or your own bodyweight. Two good days beat five you skip. You can change it later.',
    type: 'options',
    options: DAYS_OPTIONS,
  },
  {
    id: 'minutes',
    q: 'How long do you have for a workout?',
    sub: 'The whole week is made to fit, and the big muscles keep their share. You can change it later.',
    type: 'options',
    options: TIME_OPTIONS,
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
    q: 'How much do you weigh, and how old are you?',
    sub: 'Your starting weights come from both. Leave out what you like.',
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

/** The units of where someone is. Britain weighs in kilos and runs in miles. */
function localUnits() {
  const place = (() => { try { return new Intl.Locale(navigator.language).maximize().region; } catch { return 'US'; } })();
  return { weightUnit: ['US', 'LR', 'MM'].includes(place) ? 'lbs' : 'kg', distanceUnit: ['US', 'LR', 'GB'].includes(place) ? 'miles' : 'km' };
}

const DRAFT = 'forge_quiz';
/** Kept until there is a plan, so that nothing is asked twice. */
export const forgetQuiz = () => { try { sessionStorage.removeItem(DRAFT); } catch { /* nothing kept */ } };
const LBS_PER_KG = 2.20462;

// Asks the questions and hands back `onDone(profile, units)`. It needs nothing of
// the app, so it can be on screen while the app is still arriving (src/start.js).
// `onCancel` is there when it is asked again from Settings by someone who already
// has a program: they need a way back that does not replace it. Someone new gets
// the units of where they are, and finds their answers again after a reload.
export function renderQuiz({ units: own, onDone, onCancel }) {
  const units = onCancel ? own : { ...own, ...localUnits() };
  let answers = {}, currentStep = 0, _go = 0, _stepSeen = -1;
  if (!onCancel) try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT));
    if (d && STEPS[d.step] && d.answers && typeof d.answers === 'object') { answers = d.answers; currentStep = d.step; if (['lbs', 'kg'].includes(d.unit)) units.weightUnit = d.unit; if (!Array.isArray(answers.goals)) delete answers.goals; }
  } catch { /* from the start */ }
  // The same weight in the other unit, so a wrong one is seen while typing.
  const other = () => (units.weightUnit === 'kg' ? 'lbs' : 'kg'), inOther = (v) => { const n = parseFloat(v), k = units.weightUnit === 'kg' ? n * LBS_PER_KG : n / LBS_PER_KG; return n > 0 && n < 1000 ? `That is ${Math.round(k)} ${other()}` : ''; };
  let sureOf = null;   // the weight they said is right, unit and all
  const toLbs = (v) => Math.round((units.weightUnit === 'kg' ? v * LBS_PER_KG : v) * 1000) / 1000;
  const done = (profile) => onDone(profile, units);

  function render() {
    const step = STEPS[currentStep];
    const total = STEPS.length;
    if (!onCancel) try { sessionStorage.setItem(DRAFT, JSON.stringify({ step: currentStep, answers, unit: units.weightUnit })); } catch { /* asked again after a reload */ }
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
      <div class="quiz-progress" aria-hidden="true">
        ${STEPS.map((_, i) => `
          <div class="quiz-pip ${i < currentStep ? 'done' : i === currentStep ? 'active' : ''}"></div>
        `).join('')}
      </div>
      <div class="onboard-step">Step ${currentStep + 1} of ${total}</div>
    </div>

    <div class="onboard-body">
      <h1 class="quiz-q" id="quiz-q" tabindex="-1">${step.q}</h1>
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
              ${opt.icon ? `<span class="option-icon">${/^[a-z]/.test(opt.icon) ? icon(opt.icon) : opt.icon}</span>` : ''}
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
        <input class="input" id="text-input" type="text" aria-labelledby="quiz-q" autocomplete="given-name"
               placeholder="${step.placeholder}"
               value="${attr(answers[step.id])}"
               style="font-size:1.125rem;padding:14px 16px"
               onkeydown="if(event.key==='Enter') quizNext()"
               oninput="answers_temp_name = this.value"/>
      ` : ''}

      ${step.type === 'number' ? `
        <div style="display:flex;align-items:center;gap:12px">
          <input class="input" id="num-input" type="number"
                 placeholder="${units.weightUnit === 'kg' ? '80' : '180'}" inputmode="decimal" aria-label="Your bodyweight"
                 value="${attr(answers[step.id])}"
                 style="font-size:1.125rem;padding:14px 16px;max-width:180px"
                 oninput="quizOther()" onkeydown="if(event.key==='Enter') { event.preventDefault(); quizNext(); }"/>
          <div class="snd-chips" role="group" aria-label="Unit">${[['lbs', 'lbs'], ['kg', 'kg']].map(([v, l]) => `<button class="seg-btn${units.weightUnit === v ? ' active' : ''}" aria-pressed="${units.weightUnit === v}" onclick="quizUnit('${v}')">${l}</button>`).join('')}</div>
        </div>
        <p class="quiz-other" id="quiz-other">${inOther(answers[step.id])}</p>
        <label class="quiz-age"><span>Age</span><input class="input" id="age-input" type="number" inputmode="numeric" placeholder="35" value="${attr(answers.age)}" onkeydown="if(event.key==='Enter') { event.preventDefault(); quizNext(); }"/></label>
      ` : ''}

      ${currentStep === 0 && !onCancel ? `<div class="quiz-had"><span>Used it before?</span><button class="sec-link" onclick="document.getElementById('quiz-file').click()">I have a backup</button><input type="file" id="quiz-file" accept=".json,application/json" aria-label="Backup file" hidden onchange="quizBackup(this)"></div>` : ''}
      <p class="quiz-say" id="quiz-say" role="alert"></p>
      <div class="quiz-nav">
        <button class="btn btn-ghost" onclick="quizBack()" ${currentStep === 0 ? 'style="visibility:hidden"' : ''}>
          ← Back
        </button>
        ${onward ? `<button class="btn btn-fire btn-lg" onclick="quizNext()">${currentStep === total - 1 ? (answers.daysPerWeek === 'none' ? 'Finish' : 'Build my plan') : 'Continue'}</button>` : ''}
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
    } else if (_stepSeen !== currentStep) document.getElementById('quiz-q')?.focus({ preventScroll: true });   // the next question is read out
    _stepSeen = currentStep;
  }

  window.quizSelect = (id, val, numVal) => {
    answers[id] = numVal !== undefined ? numVal : val;
    render(); document.querySelector('.option-btn.selected')?.focus({ preventScroll: true });
    // Long enough to see the choice land, then on.
    const at = currentStep; clearTimeout(_go); _go = setTimeout(() => { if (currentStep === at) window.quizNext(); }, 220);
  };

  const keepAge = () => { const a = document.querySelector('#age-input'); if (a) answers.age = a.value; };
  window.quizOther = () => { sureOf = null; document.getElementById('quiz-other').textContent = inOther(document.querySelector('#num-input')?.value); document.getElementById('quiz-say').textContent = ''; };
  window.quizMeant = (u) => { const v = document.querySelector('#num-input')?.value; if (u !== units.weightUnit) window.quizUnit(u); sureOf = `${v}${u}`; window.quizNext(); };
  window.quizUnit = (u) => { keepAge(); answers.weight = document.querySelector('#num-input')?.value || ''; units.weightUnit = u; render(); };
  window.quizToggle = (id, val) => {
    const cur = answers[id] || [];
    answers[id] = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val];
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    document.querySelector(`.option-btn[onclick*="'${val}'"]`)?.focus({ preventScroll: true });
  };

  // Someone coming back has answered all this. Their file is looked at here, and
  // put in place by the app itself (vault.js) as soon as it has arrived.
  window.quizBackup = async (input) => {
    let text = '', mine = false; const file = input.files?.[0]; input.value = ''; if (!file) return;
    try { text = await file.text(); const s = JSON.parse(text); mine = !!s && typeof s === 'object' && !!s.onboarded; } catch { /* said below */ }
    if (!mine) { shake('That is not a Fitness Forge backup. Its name starts with fitness-forge-backup. Coming from another app? Answer the questions first, then bring your workouts in.'); return; }
    document.getElementById('root').innerHTML = '<div class="onboard-wrap"><div class="onboard-card"><div class="onboard-body quiz-wait" role="status"><h1 class="quiz-q">Bringing everything back</h1><p class="quiz-sub">This takes a moment, longer with photos.</p></div></div></div>';
    await window.__up;
    if (!window.restoreText) { render(); shake('The rest of the app did not arrive. Check your connection, reload and choose the file again.'); return; }
    if (!await window.restoreText(text)) render();
  };
  window.quizCancel = () => { if (onCancel) onCancel(); };

  // Time, and cardio for the days between, are asked about workouts, so not without any.
  const turn = (d) => { currentStep += d; while (['minutes', 'cardioLevel'].includes(STEPS[currentStep]?.id) && answers.daysPerWeek === 'none') currentStep += d; };
  window.quizBack = () => {
    clearTimeout(_go);
    keepAge(); if (currentStep > 0) { turn(-1); render(); }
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
    done(profile);
  };

  // Skip an optional text/number step (guest / free mode for the name step).
  window.quizSkip = () => {
    const step = STEPS[currentStep];
    answers[step.id] = step.type === 'number' ? null : ''; if (step.type === 'number') { answers.age = null; const a = document.querySelector('#age-input'); if (a) a.value = ''; }
    const inp = document.querySelector('#text-input, #num-input');
    if (inp) inp.value = '';               // Skip means skip, whatever was typed
    if (currentStep < STEPS.length - 1) { turn(1); render(); }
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
      keepAge(); const years = Number(answers.age);
      if (answers.age && !(years >= 13 && years <= 100)) { shake('Age can be from 13 to 100, or leave it out.'); document.querySelector('#age-input')?.focus(); return; }
      const raw = document.querySelector('#num-input')?.value;
      const val = parseFloat(raw);
      // Optional — blank skips. But a typed value must be a real bodyweight:
      // "-50" used to be stored as 0 and "5000" as 5000 lbs, and every
      // starting weight in the app is scaled from this number.
      if (raw !== '' && raw != null) {
        const lbs = toLbs(val);
        if (!(lbs >= 60 && lbs <= 700)) { shake(`Enter a weight between ${units.weightUnit === 'kg' ? '28 and 317 kg' : '60 and 700 lbs'}, or skip.`); return; }
        // 70 in pounds or 180 in kilos is far more often the wrong unit.
        const u = units.weightUnit; if ((u === 'kg' ? val > 150 : val < 95) && sureOf !== `${raw}${u}` && (u === 'kg' ? val : val * LBS_PER_KG) <= 700) {
          answers[step.id] = val; const say = document.getElementById('quiz-say');
          say.innerHTML = `<span>${val} ${u} is ${Math.round(u === 'kg' ? val * LBS_PER_KG : val / LBS_PER_KG)} ${other()}. Did you mean ${val} ${other()}?</span><span class="quiz-meant"><button class="btn btn-secondary" onclick="quizMeant('${other()}')">Yes, ${val} ${other()}</button><button class="btn btn-secondary" onclick="quizMeant('${u}')">No, ${val} ${u}</button></span>`;
          say.querySelector('button').focus({ preventScroll: true }); return;
        }
        answers[step.id] = val;
      } else answers[step.id] = null;
    }

    // Validate required options
    if (step.type === 'options' && !(step.multi ? answers[step.id]?.length : answers[step.id])) {
      shake(step.multi ? 'Pick at least one.' : 'Pick the one that fits best.'); return;
    }

    if (currentStep < STEPS.length - 1) {
      turn(1);
      render();
    } else {
      // Generate program
      const profile = {
        name:         answers.name,
        goals:        answers.goals,
        level:        answers.level,
        equipment:    answers.equipment,
        daysPerWeek:  answers.daysPerWeek === 'none' ? 3 : answers.daysPerWeek,
        ...(answers.daysPerWeek === 'none' ? { noPlan: true } : {}),
        ...([30, 45, 60].includes(answers.minutes) && answers.daysPerWeek !== 'none' ? { minutes: answers.minutes } : {}),
        cardioLevel:  answers.daysPerWeek === 'none' ? 'light' : answers.cardioLevel,
        weight:       answers.weight ? Math.round(toLbs(answers.weight)) : null,  // store canonical lbs
        ...(Number(answers.age) ? { age: Math.round(Number(answers.age)) } : {}),
        weeks:        16,
      };
      done(profile);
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
