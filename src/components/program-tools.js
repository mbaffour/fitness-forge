// Pure program helpers, shared with the workout logger.
export const sessionKey = (week, index) => `w${week}d${index}`;
export function programProgress(gp, prog) {
  const perWeek = prog.sessions.length, total = perWeek * prog.weeks;
  const valid = new Set();
  for (let w = 1; w <= prog.weeks; w++)
    for (let i = 0; i < perWeek; i++) valid.add(sessionKey(w, i));
  const completed = new Set((Array.isArray(gp.done) ? gp.done : []).filter(k => valid.has(k)));
  let week = 1;
  while (week < prog.weeks && prog.sessions.every((_, i) => completed.has(sessionKey(week, i)))) week++;
  return { done: completed.size, total, perWeek, week, pct: total ? Math.round(completed.size / total * 100) : 0 };
}
export function requiredItems(prog, exercises) {
  return [...new Set([...(prog.requires || []),
    ...prog.sessions.flatMap(s => s.exercises.flatMap(e => exercises[e.id]?.requires || []))])];
}
export function sessionMinutes(session) {
  const seconds = session.exercises.reduce((sum, e) => {
    const work = /s$/.test(e.reps) ? parseInt(e.reps) : (parseInt(e.reps) || 10) * 3;
    return sum + e.sets * work + Math.max(0, e.sets - 1) * 75;
  }, 300);
  return Math.round(seconds / 60 / 5) * 5;
}
export function prescribedSession(prog, index, week, profile = {}) {
  const session = prog.sessions[index];
  if (!session) return null;
  const beginner = !profile.level || profile.level === 'beginner';
  const deload = !!prog.deloadEvery && week % prog.deloadEvery === 0;
  return { ...session, deload, exercises: session.exercises.map(e => ({
    ...e,
    reps: prog.personalized ? e.role === 'hold' ? (beginner ? '20s' : '30s') : e.role === 'core' ? '8-12' : e.role === 'isolation' ? '10-15' : prog.intent === 'strength' ? (beginner ? '6-8' : '5-8') : '8-12' : e.reps,
    sets: deload ? Math.max(1, Math.ceil(e.sets / 2)) :
      ((prog.personalized && beginner && week <= 2) || (prog.foundation && (week <= 2 || week === prog.weeks))) ? Math.max(1, e.sets - 1) : e.sets,
  })) };
}
export function completedProgramKey(session, gp, prog) {
  if (!gp || !prog || gp.id !== prog.id) return null;
  const prefix = `program-${prog.id}-`;
  if (!session.workoutId?.startsWith(prefix)) return null;
  const key = session.workoutId.slice(prefix.length);
  const valid = prog.sessions.some((_, i) =>
    Array.from({ length: prog.weeks }, (_, w) => sessionKey(w + 1, i)).includes(key));
  const worked = session.exercises?.some(e => e.sets?.some(s =>
    s.completed && !s.warmup && (s.reps > 0 || s.seconds > 0)));
  return valid && worked ? key : null;
}

// Standalone templates intentionally stay separate from a user's multiweek plan.
const work = (id, sets, reps, perSide = false) => ({ id, sets, reps, perSide });
export const QUICK_SESSIONS = [
  { id: 'hotel-basics', name: 'Travel basics', tag: 'No equipment · low impact', note: 'A squat, a push, a bridge, and trunk work. This session doesn’t train a loaded pull.', exercises: [
    work('squat_bw', 2, '8–12'), work('pushup', 2, '5–10'), work('hipthrust_bw', 2, '8–12'), work('deadbug', 2, '5–8', true),
  ] },
  { id: 'floor-core', name: 'Core on the floor', tag: 'No equipment · trunk', note: 'Use slow reps and short holds. Take a break whenever you can’t keep the position.', exercises: [
    work('deadbug', 2, '5–8', true), work('plank', 2, '15–25s'), work('side_plank', 2, '10–20s', true),
  ] },
  { id: 'legs-anywhere', name: 'Legs anywhere', tag: 'No equipment · lower body', note: 'A quiet, jump-free option. Shorten the range if balance or control starts to go.', exercises: [
    work('squat_bw', 2, '8–12'), work('lunge_bw', 2, '5–8', true), work('hipthrust_bw', 2, '8–12'), work('calfr_bw', 2, '6–10', true),
  ] },
  { id: 'db-full', name: 'Dumbbell full body', tag: 'Dumbbells · full body', note: 'Squat, hinge, push, and pull with dumbbells and floor space. No bench needed.', exercises: [
    work('squat_db', 2, '6–10'), work('rdl_db', 2, '6–10'), work('pushup', 2, '5–10'), work('wg_dumbbell_bent_over_row', 2, '6–10'),
  ] },
  { id: 'kb-simple', name: 'One-kettlebell basics', tag: 'Kettlebell · lower body & back', note: 'Use a weight you can control for all reps. This session needs no swings or overhead lifts.', exercises: [
    work('kb_goblet', 2, '6–10'), work('kb_row', 2, '6–10', true), work('hipthrust_bw', 2, '8–12'), work('plank', 2, '15–25s'),
  ] },
  { id: 'band-basics', name: 'Band and bodyweight', tag: 'Bands · legs & upper back', note: 'Pick a light band you can control. The pull-apart is done in your hands, without an anchor.', exercises: [
    work('band_squat', 2, '8–12'), work('band_pull_apart', 2, '8–12'), work('hipthrust_bw', 2, '8–12'), work('deadbug', 2, '5–8', true),
  ] },
  { id: 'machine-full', name: 'Machine full body', tag: 'Machines & cable · full body', note: 'Train legs, chest, and back with stable setups. Adjust each seat or pad before loading up.', exercises: [
    work('legpress', 2, '8–12'), work('machine_press', 2, '8–12'), work('lat_pull', 2, '8–12'), work('legcurl', 2, '8–12'),
  ] },
  { id: 'db-full-plus', name: 'Dumbbell full body plus', tag: 'Dumbbells · full body + trunk', note: 'A longer option, not an automatic progression. Use it when you have time and want a little more work.', exercises: [
    work('squat_db', 3, '6–10'), work('rdl_db', 3, '6–10'), work('wg_dumbbell_bent_over_row', 2, '6–10'), work('pushup', 2, '5–10'), work('deadbug', 2, '5–8', true),
  ] },
];

// Estimates include a brief warm-up, both sides when applicable, and setup.
// Treat them as planning ranges, not a pace the lifter has to meet.
export function quickSessionTime(session) {
  const seconds = session.exercises.reduce((sum, exercise) => {
    const numbers = exercise.reps.match(/\d+/g).map(Number);
    const hi = numbers.at(-1);
    const workSecs = hi * (exercise.reps.endsWith('s') ? 1 : 3) * (exercise.perSide ? 2 : 1);
    return sum + exercise.sets * workSecs + Math.max(0, exercise.sets - 1) * 75 + 45;
  }, 300);
  const high = Math.ceil(seconds / 300) * 5;
  return [high - 5, high];
}

export function quickSessionEquipment(session, exercises, ownedItems) {
  const owned = new Set(ownedItems);
  const required = requiredItems({ sessions: [session] }, exercises);
  return { required, missing: required.filter(id => !owned.has(id)) };
}

export function filterQuickSessions(sessions, exercises, ownedItems, { maxMinutes = Infinity, availableOnly = true } = {}) {
  return sessions.filter(session => quickSessionTime(session)[1] <= maxMinutes &&
    (!availableOnly || !quickSessionEquipment(session, exercises, ownedItems).missing.length));
}

// Public template only: never read profile, equipment setup, logs, or weights.
export function quickSessionShareText(session, exercises) {
  const [lo, hi] = quickSessionTime(session);
  return [
    'Fitness Forge · ' + session.name,
    'About ' + lo + '–' + hi + ' min',
    ...session.exercises.map(e => exercises[e.id].name + ' — ' + e.sets + ' × ' + e.reps + (e.perSide ? ' / side' : '')),
  ].join('\n');
}
