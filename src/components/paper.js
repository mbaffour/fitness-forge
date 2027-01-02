// ═══════════════════════════════════════════
//   FITNESS FORGE — The plan on paper
//   `paperOpen(what)`: a PDF of the weekly plan, the program being run or a plan
//   of one's own, for a gym or a day without a phone. The file is written by
//   engine/paper.js and goes through the share sheet; nothing is sent anywhere.
// ═══════════════════════════════════════════

import { state, save, localDateStr, schemeNow } from '../store.js';
import { getProgram } from '../data/programs.js';
import { EXERCISES, loadCues, cardioOf } from '../data/exercises.js';
import { estMinutes, setsOf, blocksOf } from '../engine/session-fit.js';
import { SET_HOW, howOf } from '../engine/overload.js';
import { planPDF, odd } from '../engine/paper.js';
import { sitSay } from '../engine/seated.js';
import { runCtx } from './programs.js';
import { prescribedSession, programProgress } from './program-tools.js';
import { programProfile } from './program-coach.js';
import { restAfter, restSay } from './active-workout.js';
import { fitToday, load, askText } from './session-view.js';
import { deliver } from './photo-share.js';
import { sheet, toast } from './ui.js';
import { cue } from './feedback.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SIZE = [['letter', 'Letter'], ['a4', 'A4']];
let P = null;   // the sheet: { from: 'week' or a program's id, size, steps }

const running = () => { const gp = state.goalProgram, prog = gp && getProgram(gp.id); return prog?.sessions?.length ? prog : null; };
const hasWeek = () => !state.when?.none && (state.program?.splitDays || []).some((d) => d.type === 'strength');
// The workouts of it, as they are this week: [{ label, about, list, ctx }].
function workoutsOf(from) {
  const fit = (l) => fitToday(l || [], { plan: true }).list, about = (l, day = '') => `${day ? `${day}, ` : ''}${plural(l.length, 'exercise')}, about ${estMinutes(l)} min`;
  if (from === 'week') {
    const p = state.program, ph = p.phaseWorkouts?.[`phase${state.currentPhase}`] || {};
    return p.splitDays.filter((d) => d.type === 'strength' && ph[d.day]?.exercises?.length).map((d) => { const l = fit(ph[d.day].exercises); return { label: ph[d.day].label || d.label, about: about(l, state.when?.loose ? '' : d.day), list: l, ctx: null }; }).filter((w) => w.list.length);
  }
  const prog = getProgram(from); if (!prog) return [];
  const gp = state.goalProgram?.id === from ? state.goalProgram : null, week = gp ? programProgress(gp, prog).week : 1, prof = programProfile(state.profile || {}, state.bodyLog || []);
  return prog.sessions.map((_, i) => prescribedSession(prog, i, week, prof)).filter((s) => s?.exercises?.length).map((s) => { const l = fit(s.exercises); return { label: s.label, about: about(l), list: l, ctx: runCtx({ prog, week, session: s }) }; }).filter((w) => w.list.length);
}
const nameOf = (from) => (from === 'week' ? 'My workouts' : getProgram(from)?.name || 'My plan');
function rowsOf({ list, ctx }) {
  const say = load(ctx); let t = 0;
  return blocksOf(list).flatMap((g) => { const k = g.length > 1 ? 'ABCDEFGHIJ'[t++] : ''; return g.map((e, i) => {
    const w = say(e).load, rest = cardioOf(e.id) ? 0 : restAfter(e, ctx), sit = state.profile?.seated ? sitSay(e.id) : '';
    return { mark: k ? `${k}${i + 1}` : '', name: EXERCISES[e.id]?.name || e.name, sets: setsOf(e), steps: [...(sit ? [sit] : []), ...(EXERCISES[e.id]?.cues || [])],
      lines: [`${askText(e)}${w ? `, ${w}` : ''}`, howOf(e.id, e.how) ? SET_HOW[e.how] : '', e.say || '', i < g.length - 1 ? `Then ${k}${i + 2}, no rest` : rest ? `Rest ${restSay(rest)}` : ''] }; }); });
}
const spec = () => ({ name: nameOf(P.from), sub: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), size: P.size, steps: P.steps,
  foot: `Write down weight × reps.${['double', 'linear', 'greyskull'].includes(schemeNow()) ? ' When every set reaches the most reps, take a little more next time.' : ''} Fitness Forge`,
  workouts: workoutsOf(P.from).map((w) => ({ ...w, rows: rowsOf(w) })) });

function body() {
  const own = P.only ? [] : [...(hasWeek() ? [['week', 'Weekly plan']] : []), ...(running() ? [[running().id, running().name]] : [])], l = workoutsOf(P.from), strange = l.some((w) => odd(w.label) || w.list.some((e) => odd(EXERCISES[e.id]?.name)));
  const chips = (name, items, now, key) => `<h3 class="brief-h">${name}</h3><div class="snd-chips" role="group" aria-label="${name}">${items.map(([v, t]) => `<button class="seg-btn${v === now ? ' active' : ''}" aria-pressed="${v === now}" onclick="paperSet('${key}','${v}')">${esc(t)}</button>`).join('')}</div>`;
  return `<p class="dim">A page for each workout, with what to do and room to write down four times. For a gym without a phone, or the wall at home.</p>
  ${own.length > 1 ? chips('Which plan', own, P.from, 'from') : ''}
  <ul class="pp-list">${l.map((w) => `<li><b>${esc(w.label)}</b><span>${esc(w.about)}</span></li>`).join('') || '<li>There are no workouts in it yet.</li>'}</ul>
  ${chips('Paper', SIZE, P.size, 'size')}
  <div class="snd-row"><div><div class="snd-name">How to do each one</div><div class="snd-note">The steps in words, on pages of their own</div></div><button class="switch" role="switch" aria-checked="${P.steps}" aria-label="How to do each one" onclick="paperSet('steps','')"><i></i></button></div>
  ${strange ? '<p class="dim fs14">Some names have letters this file cannot hold. They print as question marks.</p>' : ''}
  <p class="dim fs14 pp-after">Weights are the ones for now, so print it again after four times. What you wrote down goes in with <b>Log a workout you already did</b>, on Log under Workouts.</p>`;
}
const draw = () => { const el = document.querySelector('#paper .modal-body'), at = document.activeElement?.getAttribute?.('onclick'); if (!el) return; el.innerHTML = body(); document.querySelector('#paper .btn-fire').disabled = !workoutsOf(P.from).length; [...el.querySelectorAll('button')].find((b) => b.getAttribute('onclick') === at)?.focus({ preventScroll: true }); };
window.paperOpen = (what = null) => {
  const run = running(), lead = run && (state.goalProgram.main || !hasWeek()) ? run.id : hasWeek() ? 'week' : run?.id, only = what && what !== 'week' && what !== run?.id, from = what || lead;
  if (!from || (from !== 'week' && !getProgram(from))) { toast('There is no plan to print yet'); return; }
  const had = state.settings?.paper || {};
  P = { from, only, size: SIZE.some(([k]) => k === had.size) ? had.size : state.settings?.weightUnit === 'kg' ? 'a4' : 'letter', steps: had.steps === true };
  sheet({ id: 'paper', title: 'On paper', width: 520, body: body(), foot: '<button class="btn btn-fire btn-lg w100" onclick="paperMake(this)">Make the PDF</button>', onClose: () => { P = null; } });
  document.querySelector('#paper .btn-fire').disabled = !workoutsOf(P.from).length;
};
window.paperSet = (key, v) => {
  if (!P) return;
  if (key === 'steps') P.steps = !P.steps; else if (key === 'size' && SIZES_OK(v)) P.size = v; else if (key === 'from' && (v === 'week' ? hasWeek() : v === running()?.id)) P.from = v; else return;
  cue('select'); draw();
};
const SIZES_OK = (v) => SIZE.some(([k]) => k === v);
window.paperMake = async (el) => {
  if (!P) return; if (P.steps) { el.disabled = true; await loadCues(); el.disabled = false; if (!P) return; }
  state.settings.paper = { size: P.size, steps: P.steps }; save();
  const x = planPDF(spec()), name = nameOf(P.from).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'plan';
  if (await deliver(new Blob([x.bytes], { type: 'application/pdf' }), `${name}-${localDateStr()}.pdf`)) { window.closeSheet('paper'); toast(`${plural(x.pages, 'page')}, ready to print`, { ms: 5000 }); }
};
