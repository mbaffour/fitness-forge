// Pure program helpers, shared with the workout logger.
export const sessionKey = (week, index) => `w${week}d${index}`;
export function programProgress(gp, prog) {
  const perWeek = prog.sessions.length, total = perWeek * prog.weeks;
  const valid = new Set();
  for (let w = 1; w <= prog.weeks; w++)
    for (let i = 0; i < perWeek; i++) valid.add(sessionKey(w, i));
  const completed = new Set((Array.isArray(gp.done) ? gp.done : []).filter(k => valid.has(k)));
  // A plan changed while it runs is measured by its new days from that week on;
  // the weeks behind it are over, with what was done in them.
  const from = Number.isInteger(gp.at) ? Math.min(prog.weeks, Math.max(1, gp.at)) : 1;
  if (from > 1) {
    const past = new Set((Array.isArray(gp.done) ? gp.done : []).filter((k) => { const m = /^w(\d+)d\d+$/.exec(k); return m && m[1] >= 1 && +m[1] < from; }));
    const now = [...completed].filter((k) => +/^w(\d+)/.exec(k)[1] >= from).length, all = past.size + perWeek * (prog.weeks - from + 1);
    let w = from; while (w < prog.weeks && prog.sessions.every((_, i) => completed.has(sessionKey(w, i)))) w++;
    return { done: past.size + now, total: all, perWeek, week: w, pct: Math.round((past.size + now) / all * 100) };
  }
  let week = 1;
  while (week < prog.weeks && prog.sessions.every((_, i) => completed.has(sessionKey(week, i)))) week++;
  return { done: completed.size, total, perWeek, week, pct: total ? Math.round(completed.size / total * 100) : 0 };
}
// The run after its days were moved, added or taken out. `from[i]` is the place
// session i had before, null when it is new.
export function movedRun(gp, prog, from) {
  const { week } = programProgress(gp, prog), pre = `w${week}d`, done = Array.isArray(gp.done) ? gp.done : [];
  const kept = from.flatMap((was, i) => (was != null && done.includes(pre + was) ? [pre + i] : []));
  return { ...gp, at: week, done: [...done.filter((k) => !String(k).startsWith(pre)), ...kept] };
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
  return { ...session, deload, exercises: session.exercises.filter(e => week >= (e.from || 1) && week <= (e.to || Infinity)).map(({ from, to, ...e }) => ({
    ...e,
    ...(prog.restSeconds && !e.rest ? { rest: `${prog.restSeconds}s` } : {}),   // what the logger counts, so the minutes do too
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
