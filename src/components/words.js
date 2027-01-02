// What the words mean. Every word a new person meets in the app and may not know,
// in a sentence or two. `wordHTML(id, label)` makes one tappable where it stands;
// `wordOpen(id)` opens the list there. They explain, they promise nothing.
import { sheet } from './ui.js';

export const WORDS = {
  rep: ['Rep', 'One time through the movement: down and up again. Short for repetition. “3 × 10” is three sets of ten reps.'],
  set: ['Set', 'A few reps in a row, without putting the weight down. Then you rest and do the next one.'],
  warmup: ['Warm-up set', 'A light set first, to get used to the movement. It is not counted in your totals or records.'],
  left: ['Reps left', 'How many more reps you could have done when you stopped. Two left means it was hard, with a little to spare. A guess is fine: it helps choose your next weight.'],
  failure: ['Failure', 'When you cannot do another rep with good form. You do not need to get there: stopping one to three reps before it works too.'],
  circuit: ['Circuit', 'Three or more exercises in turn: a set of each, then the rest, and round again.'],
  superset: ['Superset', 'Two exercises back to back: a set of one, a set of the other, then the rest. It saves time.'],
  drop: ['Drop set', 'Straight after a set, with no rest: take some weight off and do as many as you can.'],
  pyramid: ['Pyramid and top set', 'Sets that differ. In a pyramid each set is heavier than the one before. A top set is the heaviest one, done first, and the lighter ones after it are called back-off sets. Choose it for an exercise in your plan, or in ⋯ during a workout.'],
  compound: ['Compound and isolation', 'A compound exercise moves more than one joint and works several muscles, like a squat. An isolation exercise works mostly one, like a curl.'],
  overload: ['Progressive overload', 'Asking for a little more over time: a bit more weight, or one more rep. The app suggests when.'],
  max: ['Estimated max', 'The most you could probably lift once, worked out from a set of more. It is there to compare one day with another. You never have to try it.'],
  volume: ['Volume', 'How much you did: for a lift, weight × reps, added up over the sets.'],
  phase: ['Phase', 'A part of your plan, a few weeks long. Foundation is for learning the lifts, Muscle is for building it, Strength is heavier with fewer reps, and Peak is the heaviest.'],
  easy: ['Easier week', 'A week with less in it, so you can recover. Some plans call it a deload.'],
  recovery: ['Recovered', 'The app’s estimate of how rested a muscle is, from what you did and how long ago. If a muscle feels different, trust how it feels.'],
  bodyweight: ['Bodyweight', 'With no weight but your own. Calisthenics is another word for training like that.'],
  hiit: ['HIIT', 'High-intensity interval training: short bursts of hard work with short rests between them.'],
  tabata: ['Tabata', 'A kind of interval: 20 seconds of work, 10 seconds of rest, eight times.'],
  emom: ['EMOM', 'Every minute on the minute: a set number of reps at the start of each minute, and what is left of it is your rest.'],
  fortime: ['For time', 'A set amount of work, done as quickly as you can with good form. Your time is the score.'],
  amrap: ['AMRAP', 'As many rounds, or reps, as possible before the time is up.'],
  zone2: ['Zone 2', 'Easy cardio: you breathe harder, and can still talk in whole sentences.'],
  pace: ['Pace and splits', 'Pace is the time one mile or kilometre takes you. A split is the time of each one, so you can see where you were quick.'],
  ruck: ['Ruck', 'A walk with a weighted pack on your back. It is harder work than the same walk without one.'],
  macros: ['Macros', 'Protein, carbs and fat: the three parts of food that carry calories. Protein is the one that matters most for keeping and building muscle.'],
  deficit: ['Deficit', 'Eating less than your body uses in a day, which is how weight comes off.'],
  fast: ['16:8 and 5:2', 'Ways of fasting. 16:8 is sixteen hours without food and eight in which you eat. 5:2 is five usual days a week and two with very little.'],
};
export const wordHTML = (id, label) => `<button class="word" onclick="wordOpen('${id}')" aria-label="${label}, what is that?">${label}</button>`;
window.wordOpen = (id = '') => {
  const list = Object.entries(WORDS), first = list.findIndex(([k]) => k === id);
  if (first > 0) list.unshift(...list.splice(first, 1));
  sheet({ id: 'words', title: first >= 0 ? WORDS[id][0] : 'What the words mean', width: 520,
    body: `<dl class="words">${list.map(([k, [w, t]], i) => `${i === 1 && first >= 0 ? '<dt class="words-h">More words</dt>' : ''}<div><dt${k === id ? ' class="sr-only"' : ''}>${w}</dt><dd>${t}</dd></div>`).join('')}</dl>` });
};
