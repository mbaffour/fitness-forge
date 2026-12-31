// ═══════════════════════════════════════════
//   Stretching that runs by itself (pure)
//   Which stretch works one side at a time, where the body is for it, and a
//   routine that fits the minutes. How long a hold is, and which stretch goes
//   in which routine, are judgements. tools/test-stretch.mjs
// ═══════════════════════════════════════════

// [sides, where the body is, muscles, how] — read against each one's own steps.
// `m`: moved through, not held. Only ones with a moving picture, and none that
// need a partner. The first muscle is what it is for.
const S = 'stand', K = 'kneel', T = 'sit', L = 'lie';
export const POOL = {
  wgr_1007: [1, S, ['traps'], 'm'], wgr_1018: [1, S, ['traps'], 'm'], fx_Side_Neck_Stretch: [2, S, ['traps']],
  fx_Shoulder_Circles: [1, S, ['shoulders', 'traps'], 'm'], fx_Arm_Circles: [1, S, ['shoulders'], 'm'], fx_Dynamic_Chest_Stretch: [1, S, ['chest', 'back'], 'm'],
  wgs_cross_body_shoulder_stretch: [2, S, ['shoulders', 'back']], fx_Triceps_Stretch: [2, S, ['triceps', 'back']], wgs_doorway_chest_stretch: [1, S, ['chest', 'shoulders']], fx_Standing_Biceps_Stretch: [1, S, ['biceps', 'chest', 'shoulders']],
  fx_Upper_Back_Stretch: [1, S, ['back']], fx_Standing_Lateral_Stretch: [2, S, ['core', 'back']], fx_Wrist_Circles: [1, S, ['forearms'], 'm'],
  wgs_leg_swings_stretch: [2, S, ['hamstrings', 'glutes', 'quads'], 'm'], fx_Side_Leg_Raises: [2, S, ['quads', 'glutes'], 'm'], fx_Sit_Squats: [1, S, ['quads', 'glutes'], 'm'], fx_Inchworm: [1, S, ['hamstrings', 'core'], 'm'], ff_ankle_rock: [2, S, ['calves'], 'm'], fx_Ankle_Circles: [2, S, ['calves'], 'm'],
  wgs_standing_quad_stretch: [2, S, ['quads']], wgs_wall_calf_stretch: [2, S, ['calves']], fx_Standing_Soleus_And_Achilles_Stretch: [2, S, ['calves']], fx_Standing_Toe_Touches: [1, S, ['hamstrings', 'calves']], fx_Runners_Stretch: [2, S, ['hamstrings', 'calves']],
  wgs_cat_cow_stretch: [1, K, ['back', 'core'], 'm'], fx_Childs_Pose: [1, K, ['back', 'glutes']], fx_Kneeling_Hip_Flexor: [2, K, ['quads']], wgr_1872: [2, K, ['glutes']], fx_Kneeling_Forearm_Stretch: [1, K, ['forearms']], wgr_2680: [1, K, ['forearms'], 'm'],
  wgs_butterfly_stretch: [1, T, ['quads', 'glutes']], ff_hip_switch: [1, T, ['glutes', 'core'], 'm'], fx_Seated_Floor_Hamstring_Stretch: [2, T, ['hamstrings', 'calves']], wgs_seated_forward_fold_stretch: [1, T, ['hamstrings', 'back', 'calves']], fx_Seated_Calf_Stretch: [2, T, ['calves', 'hamstrings']], fx_The_Straddle: [1, T, ['hamstrings', 'quads']],
  ff_open_book: [2, L, ['back', 'core'], 'm'], fx_Hug_Knees_To_Chest: [1, L, ['back', 'glutes']], fx_One_Knee_To_Chest: [2, L, ['glutes', 'back']], wgr_1869: [2, L, ['glutes']], fx_Knee_Across_The_Body: [2, L, ['glutes', 'back', 'core']], fx_Hamstring_Stretch: [2, L, ['hamstrings', 'calves']], fx_On_Your_Side_Quad_Stretch: [2, L, ['quads']],
};
// Down to the floor once, or up from it once.
const ORDER = [S, K, T, L];
export const AT = { stand: 'Standing', kneel: 'On your knees', sit: 'Sitting', lie: 'Lying down' };

// In the order they matter: a short routine takes the first ones.
export const ROUTINES = [
  { id: 'whole', name: 'Whole body', note: 'A bit of everything', l: ['fx_Kneeling_Hip_Flexor', 'wgs_doorway_chest_stretch', 'fx_Seated_Floor_Hamstring_Stretch', 'wgs_cat_cow_stretch', 'wgr_1869', 'wgs_wall_calf_stretch', 'fx_Childs_Pose', 'wgs_cross_body_shoulder_stretch', 'ff_open_book', 'wgs_butterfly_stretch', 'fx_Side_Neck_Stretch', 'wgs_standing_quad_stretch', 'fx_Triceps_Stretch', 'fx_Hug_Knees_To_Chest', 'fx_Standing_Lateral_Stretch'] },
  { id: 'before', name: 'Before a workout', note: 'Moving, no long holds', up: true, l: ['wgs_leg_swings_stretch', 'fx_Arm_Circles', 'fx_Sit_Squats', 'wgs_cat_cow_stretch', 'fx_Dynamic_Chest_Stretch', 'fx_Inchworm', 'ff_ankle_rock', 'ff_hip_switch', 'fx_Side_Leg_Raises', 'fx_Shoulder_Circles', 'ff_open_book', 'fx_Wrist_Circles'] },
  { id: 'hips', name: 'Tight hips', note: 'For long days in a chair', l: ['fx_Kneeling_Hip_Flexor', 'wgr_1869', 'wgs_butterfly_stretch', 'wgr_1872', 'ff_hip_switch', 'wgs_standing_quad_stretch', 'fx_Knee_Across_The_Body', 'fx_One_Knee_To_Chest', 'fx_On_Your_Side_Quad_Stretch', 'fx_The_Straddle', 'fx_Side_Leg_Raises'] },
  { id: 'back', name: 'Back and neck', note: 'Slow and easy', l: ['wgs_cat_cow_stretch', 'fx_Childs_Pose', 'fx_Side_Neck_Stretch', 'ff_open_book', 'fx_Hug_Knees_To_Chest', 'fx_Knee_Across_The_Body', 'fx_Upper_Back_Stretch', 'wgr_1007', 'fx_Shoulder_Circles', 'fx_Standing_Lateral_Stretch', 'fx_One_Knee_To_Chest'] },
  { id: 'desk', name: 'At your desk', note: 'Standing, no mat', l: ['wgr_1007', 'wgs_doorway_chest_stretch', 'fx_Upper_Back_Stretch', 'fx_Side_Neck_Stretch', 'fx_Shoulder_Circles', 'fx_Wrist_Circles', 'fx_Standing_Lateral_Stretch', 'wgs_cross_body_shoulder_stretch', 'wgs_standing_quad_stretch', 'fx_Triceps_Stretch', 'wgs_wall_calf_stretch', 'fx_Standing_Toe_Touches', 'fx_Standing_Biceps_Stretch', 'wgr_1018'] },
  { id: 'legs', name: 'After a run', note: 'Calves, thighs and hips', l: ['wgs_wall_calf_stretch', 'wgs_standing_quad_stretch', 'fx_Seated_Floor_Hamstring_Stretch', 'fx_Kneeling_Hip_Flexor', 'wgr_1869', 'fx_Standing_Soleus_And_Achilles_Stretch', 'wgs_butterfly_stretch', 'fx_Hamstring_Stretch', 'wgr_1872', 'fx_Runners_Stretch', 'fx_Ankle_Circles'] },
  { id: 'shoulders', name: 'Shoulders and chest', note: 'For the upper body', l: ['wgs_doorway_chest_stretch', 'wgs_cross_body_shoulder_stretch', 'fx_Triceps_Stretch', 'fx_Arm_Circles', 'fx_Standing_Biceps_Stretch', 'ff_open_book', 'fx_Upper_Back_Stretch', 'fx_Side_Neck_Stretch', 'fx_Childs_Pose', 'fx_Shoulder_Circles', 'fx_Kneeling_Forearm_Stretch', 'fx_Dynamic_Chest_Stretch'] },
  { id: 'bed', name: 'Before bed', note: 'On the floor or the bed', l: ['fx_Childs_Pose', 'fx_Knee_Across_The_Body', 'fx_Hug_Knees_To_Chest', 'wgr_1869', 'ff_open_book', 'fx_Hamstring_Stretch', 'wgs_butterfly_stretch', 'fx_One_Knee_To_Chest', 'wgs_seated_forward_fold_stretch', 'fx_On_Your_Side_Quad_Stretch'] },
];
export const LENGTHS = [5, 10, 15];

// ── TIME ──
export const FIRST = 10, READY = 8, DOWN = 14, SIDE = 6;      // to begin, for the next one, when the body has to move, to change sides
const isMove = (id) => POOL[id]?.[3] === 'm', sidesOf = (id) => POOL[id]?.[0] || 1;
export const atOf = (id) => POOL[id]?.[1] || '';
const span = (m) => m.sec * m.sides + SIDE * (m.sides - 1);
export const lengthOf = (l) => l.reduce((a, m, i) => a + span(m) + (!i ? FIRST : atOf(m.id) !== atOf(l[i - 1].id) ? DOWN : READY), 0);
const asMove = (id, sec) => ({ id, sides: sidesOf(id), sec: isMove(id) ? (sidesOf(id) > 1 ? 25 : 40) : sec });
const sorted = (l, up) => { const o = up ? [...ORDER].reverse() : ORDER; return l.map((m, i) => [m, i]).sort((a, b) => o.indexOf(atOf(a[0].id)) - o.indexOf(atOf(b[0].id)) || a[1] - b[1]).map(([m]) => m); };

/** As many as fit, then longer holds with the time left, a minute at most. */
export function fit(ids, mins, { skip = () => false, up = false } = {}) {
  const want = mins * 60, l = []; for (const id of ids) { if (!POOL[id] || skip(id)) continue; const next = [...l, asMove(id, 30)]; if (!l.length || lengthOf(sorted(next, up)) <= want + 20) l.push(next.at(-1)); }
  for (const s of [45, 60]) { const m = l.map((x) => (isMove(x.id) ? x : { ...x, sec: s })); if (lengthOf(sorted(m, up)) <= want + 20) l.splice(0, l.length, ...m); }
  // Still well short: the first ones once more, never one of them three times.
  for (const m of [...l]) if (lengthOf(sorted(l, up)) < want * 0.8 && lengthOf(sorted([...l, m], up)) <= want + 20) l.push({ ...m });
  return sorted(l, up);
}
/** Every stretch for some muscles, what it is for first, one muscle after another. */
export function forMuscles(ms) {
  const lists = ms.map((m) => { const l = Object.keys(POOL).filter((id) => !isMove(id) || ['forearms', 'core', 'traps'].includes(m)); return [...l.filter((id) => POOL[id][2][0] === m), ...l.filter((id) => POOL[id][2].indexOf(m) > 0)]; }), out = [];
  for (let i = 0; i < 12; i++) for (const l of lists) if (l[i] && !out.includes(l[i])) out.push(l[i]);
  return out;
}
// On the knees with a sore knee, the neck with a sore neck, weight on sore wrists.
const SORE = { knee: (id) => atOf(id) === 'kneel' || ['fx_Sit_Squats', 'wgs_standing_quad_stretch', 'fx_On_Your_Side_Quad_Stretch', 'fx_Runners_Stretch'].includes(id), neck: (id) => ['wgr_1007', 'wgr_1018', 'fx_Side_Neck_Stretch'].includes(id), wrist: (id) => ['fx_Kneeling_Forearm_Stretch', 'wgr_2680', 'fx_Inchworm', 'wgs_cat_cow_stretch', 'wgr_1872'].includes(id), shoulder: (id) => ['fx_Arm_Circles', 'fx_Triceps_Stretch', 'fx_Standing_Biceps_Stretch', 'fx_Dynamic_Chest_Stretch'].includes(id), back: (id) => ['fx_Standing_Toe_Touches', 'fx_Inchworm', 'wgs_seated_forward_fold_stretch', 'fx_The_Straddle'].includes(id) };
export const soreFor = (id, hurts) => Object.keys(hurts || {}).find((k) => Object.hasOwn(SORE, k) && SORE[k](id)) || null;

/** The clock: get ready, hold, change sides, hold, and on to the next. */
export function phases(l) {
  const out = []; let at = 0; const add = (kind, dur, move, side = 0) => { out.push({ kind, dur, move, side, start: at }); at += dur; };
  l.forEach((m, i) => { add('prep', !i ? FIRST : atOf(m.id) !== atOf(l[i - 1].id) ? DOWN : READY, i); for (let s = 1; s <= m.sides; s++) { if (s > 1) add('switch', SIDE, i, s); add(isMove(m.id) || m.mv ? 'move' : 'hold', m.sec, i, m.sides > 1 ? s : 0); } });
  return out;
}
export const phaseAt = (P, t) => { const i = P.findIndex((p) => t < p.start + p.dur); return i < 0 ? P.length : i; };
export const totalOf = (P) => (P.length ? P.at(-1).start + P.at(-1).dur : 0);
/** What was held to its end: { id: [seconds, …] } in order; skipped ones are not. */
export function doneIn(P, l, t, skips = []) {
  const out = []; P.forEach((p, i) => { if (!['hold', 'move'].includes(p.kind) || p.start + p.dur > t + 0.5 || skips.includes(i)) return; const id = l[p.move].id, x = out.find((y) => y.move === p.move); if (x) x.secs.push(p.dur); else out.push({ id, move: p.move, secs: [p.dur] }); });
  return out;
}
/** A list from somewhere else (an exercise page, a saved session) as stretches. */
export function fromList(list, timed = () => true, twoSided = () => false) {
  return list.slice(0, 30).map((e) => { const mv = POOL[e.id] ? isMove(e.id) : !timed(e.id), sides = POOL[e.id] ? sidesOf(e.id) : twoSided(e.id) ? 2 : 1, n = parseInt(String(e.reps ?? '').match(/\d+(?=\s*(?:[–-]\s*\d+\s*)?s)/)?.[0], 10), min = parseInt(String(e.reps ?? '').match(/^(\d+) min/)?.[1], 10) || 0, more = (parseInt(e.sets, 10) || 1) > 1; return { id: e.id, sides, mv, sec: min ? Math.min(120, min * 60) / sides : Math.min(90, Math.max(15, mv ? (sides > 1 ? 25 : 40) : (n || 30) * (more && sides === 1 ? 2 : 1))) }; });
}
