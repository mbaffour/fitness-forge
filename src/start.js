// The first file to run. Someone with training saved gets the app, all of it asked
// for together. Someone new gets the first question at once, from a handful of
// small files, and the app arrives while they answer.
import { renderQuiz } from './components/quiz.js';
import { startIconizer } from './components/icons.js';

const app = () => import('./main.js');
// Chart.js 4.4.0, kept here so charts work offline. A chart waits for it.
const chart = () => { const s = document.createElement('script'); s.src = './src/vendor/chart.umd.min.js'; document.body.append(s); };

if (window.__known) { window.__up = app(); chart(); }
else {
  startIconizer();
  let up = false, failed = false, late = 0;
  // Answered before the app is here, on a slow line or with one tap on the defaults.
  const wait = () => {
    document.getElementById('root').innerHTML = '<div class="onboard-wrap"><div class="onboard-card"><div class="onboard-body quiz-wait" role="status"><h1 class="quiz-q">Building your plan</h1><div id="quiz-late"><p class="quiz-sub">The rest of the app is on its way. This happens only once.</p><i class="hello-bar" aria-hidden="true"></i></div></div></div></div>';
    if (failed) stuck(); else late = setTimeout(stuck, 15000);
  };
  const stuck = () => { const el = document.getElementById('quiz-late'); if (el) el.innerHTML = '<p class="quiz-sub">It is taking longer than usual. Check your connection, then try again. Your answers are kept.</p><button class="btn btn-fire btn-lg" onclick="location.reload()">Try again</button>'; };
  window.__quiz = new Promise((done) => renderQuiz({ units: {}, onDone: (profile, units) => { if (!up) wait(); done({ profile, units }); } }));
  // Once the question is on screen, so that nothing competes with it.
  window.__up = new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))).then(() => { window.__fetchApp(); return app(); })
    .then(() => { up = true; clearTimeout(late); chart(); }, () => { failed = true; clearTimeout(late); stuck(); });
}
