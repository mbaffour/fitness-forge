import { EXERCISES } from '../data/exercises.js';
// Bodyweight informs the first estimate; recorded working sets drive progression.
import { suggestNextSet, toJudge, cutShort } from '../engine/overload.js';
export function programProfile(profile = {}, bodyLog = []) {
  const latest = (bodyLog || []).filter(e => e && Number.isFinite(Number(e.weight)) && Number(e.weight) > 0 && Number.isFinite(Date.parse(e.date)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  const weight = Number(latest?.weight ?? profile?.weight);
  return { ...profile, weight: Number.isFinite(weight) && weight > 0 ? weight : null,
    level: ['beginner','intermediate','advanced'].includes(profile?.level) ? profile.level : 'beginner' };
}
export function programSuggestion(exId, reps, sessions, profile, context = null, fallbackMode = 'double') {
  if (fallbackMode === 'hold' || fallbackMode === 'light') return suggestNextSet(exId, reps, sessions || [], profile, fallbackMode);
  if (!context) return suggestNextSet(exId, reps, sessions || [], profile, fallbackMode);
  // 'lifts': the ones done for a fixed low number of reps go up in weight each
  // time, everything beside them in reps first.
  if (context.programProgression === 'lifts') context = { ...context, programProgression: /^[1-6]$/.test(String(reps)) ? 'linear' : 'double' };
  const history = (sessions || []).filter(s => !s.programDeload).map(s => ({
    ...s, exercises: (s.exercises || []).map(e => ({
      ...e, sets: (e.sets || []).filter(set => set.completed && !set.warmup && !set.drop),
    })),
  })).filter(s => s.exercises.some(e => e.exId === exId && e.sets.length && !cutShort(e, e.sets)));
  const suggestion = suggestNextSet(exId, reps, history, profile, context.programProgression || fallbackMode);
  if (suggestion.conv && !context.programDeload) return suggestion;   // the reps changed, so last time's weight says nothing as it is
  const last = history[0]?.exercises.find(e => e.exId === exId);
  const lastLoad = last?.sets.length ? Math.max(...last.sets.map(s => s.weight || 0)) : null;
  if (EXERCISES[exId]?.timed && !context.programDeload) return {
    ...suggestion, weight: suggestion.isBodyweight ? null : lastLoad ?? suggestion.weight,
    reps: parseInt(reps) || suggestion.reps,
    rationale: 'Hold it well for the whole time before you go heavier.',
  };
  if (context.programDeload) return {
    ...suggestion, weight: suggestion.isBodyweight ? null : (suggestion.conv ? suggestion.weight : lastLoad) ?? suggestion.weight,
    reps: parseInt(reps) || suggestion.reps,
    rationale: 'An easier week: fewer sets, the same weight, and stop with 3 or 4 reps left.',
  };
  const range = String(reps).match(/\d+/g) || ['8','12'];
  const threshold = Number(context.programProgression === 'linear' ? range[0] : range[1] || range[0]);
  const enoughSets = !context.targetSets || (last?.sets.length || 0) >= context.targetSets;
  const allReached = last && toJudge(last, last.sets).every(s => s.reps >= threshold && (s.rir == null || s.rir >= 1));
  if (lastLoad != null && suggestion.weight > lastLoad && (!enoughSets || !allReached)) return {
    ...suggestion, weight: lastLoad,
    rationale: 'Same weight until every set reaches the reps, with one to spare.',
  };
  return suggestion;
}
