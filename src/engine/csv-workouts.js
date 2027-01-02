// ═══════════════════════════════════════════
//   FITNESS FORGE — Years of sets from another app
//   Reads the CSV that Strong, Hevy, FitNotes and Fitbod export: every set with
//   its kind, effort, seconds and note, when it was and how long it took. Says
//   which exercise each name is and how sure it is, and finds the workouts
//   someone keeps coming back to. Pure; tools/test-csv-workouts.mjs.
// ═══════════════════════════════════════════

import { there } from './zones.js';
import { settlePairs } from './session-fit.js';
import { closest } from './read-workout.js';

export function parseCSV(text) {
  const s = String(text || '').replace(/^\ufeff/, ''), head = s.slice(0, s.indexOf('\n') < 0 ? s.length : s.indexOf('\n')), count = (c) => head.split(c).length;
  const by = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0], rows = [];
  let row = [], f = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === by) { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f.length || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
export const num = (v) => { const n = parseFloat(String(v ?? '').trim().replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

// ── DATES ──
// "2024-10-22 17:34:05", "28 Mar 2025, 17:34", "Mar 28, 2025 5:34 PM", and the
// same in the language of the phone. Always the clock on the wall.
const plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f.]/g, '');
let _months = null;
function monthOf(word) {
  if (!_months) {
    _months = new Map();
    for (const lang of ['en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'pl', 'sv', 'da', 'nb', 'fi', 'cs', 'tr', 'ro', 'hu', 'ru', 'uk', 'id']) for (const month of ['short', 'long']) for (let m = 0; m < 12; m++) {
      const at = new Date(Date.UTC(2024, m, 15)); let l = '';
      try { l = new Intl.DateTimeFormat(lang, { day: 'numeric', month, timeZone: 'UTC' }).formatToParts(at).find((p) => p.type === 'month')?.value || ''; } catch { /* not on this device */ }
      const k = plain(l); if (k && !/\d/.test(k) && !_months.has(k)) _months.set(k, m);
    }
  }
  const w = plain(word); if (_months.has(w)) return _months.get(w);
  const near = new Set([..._months].filter(([k]) => w.length >= 3 && (k.startsWith(w) || w.startsWith(k))).map(([, m]) => m)); return near.size === 1 ? [...near][0] : -1;
}
export function readDate(v, monthFirst = false) {
  let s = String(v || '').trim(), y, m, d; if (!s) return NaN;
  const t = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])?\.?m?/i.exec(s); let h = 12, mi = 0, sec = 0;
  if (t) { h = +t[1]; mi = +t[2]; sec = +(t[3] || 0); if (t[4]) h = (h % 12) + (/p/i.test(t[4]) ? 12 : 0); }
  const iso = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (iso) [, y, m, d] = iso.map(Number);
  else {
    s = t ? s.replace(t[0], ' ') : s; const yy = /\b(\d{4})\b/.exec(s); if (!yy) return NaN; y = +yy[1]; s = s.replace(yy[0], ' ');
    const th = /(\d{1,2})\s*(?:thg|tháng|月)\s*(\d{1,2})?/i.exec(s), word = (s.match(/[^\d\s,/.:-]{3,}\.?/g) || []).map(monthOf).find((x) => x >= 0), n = (s.match(/\d{1,2}/g) || []).map(Number);
    if (th) { d = th[2] ? +th[1] : NaN; m = th[2] ? +th[2] : +th[1]; } else if (word != null) { m = word + 1; d = n[0]; } else if (n.length > 1) [d, m] = monthFirst ? [n[1], n[0]] : n;
  }
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y < 2100 && h < 24 && mi < 60)) return NaN;
  const at = new Date(y, m - 1, d, h, mi, sec); return at.getDate() === d ? at.getTime() : NaN;
}
const timeIn = (v) => /\d:\d\d/.test(String(v || ''));
// 3/4/2025 is two dates. One over 12 anywhere in the file settles it.
const firstIsMonth = (list, us) => { let a = 0, b = 0; for (const v of list) { const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}/.exec(v || ''); if (m) { a = Math.max(a, +m[1]); b = Math.max(b, +m[2]); } } return a > 12 ? false : b > 12 ? true : us; };

// "1h 5m", "45m", "1:05:00", "1:05" (hours and minutes), or seconds → minutes.
export function readMinutes(v) {
  const s = String(v || '').trim().toLowerCase(); if (!s) return 0; let min = 0;
  const u = [...s.matchAll(/(\d+(?:[.,]\d+)?)\s*(h|m|s)/g)], c = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (u.length) for (const [, n, k] of u) min += num(n) * (k === 'h' ? 60 : k === 'm' ? 1 : 1 / 60);
  else if (c) min = +c[1] * 60 + +c[2] + (+c[3] || 0) / 60; else min = num(s) / 60;
  return min > 0 && min <= 360 ? Math.max(1, Math.round(min)) : 0;      // left running overnight says nothing
}
// A set's own time: "90", "1:30", "0:01:30" → seconds.
const readSeconds = (v) => { const p = String(v || '').trim().split(':'); return p.length > 1 && p.every((x) => /^\d+(\.\d+)?$/.test(x)) ? p.reduce((a, x) => a * 60 + +x, 0) : num(v); };

// ── THE FILE ──
const key = (h) => plain(h).replace(/[^a-z0-9#]+/g, '_').replace(/^_|_$/g, '');
const RUNS = [[/^(outdoor |indoor |trail )?run(ning)?\b|^jog|^treadmill\b(?!.*(walk|incline))/i, 'run', 'run'], [/^(outdoor |indoor )?walk(ing)?$|^treadmill|^incline walk/i, 'walk', 'walk'], [/^hik/i, 'hike', 'hike'], [/^(outdoor |indoor |stationary )?(cycl|bik)|^spinning|^(exercise|air|assault|recumbent) bike/i, 'bike', 'ride'], [/^swim/i, 'swim'], [/^row(ing|er)?( machine)?$|^rowing \(/i, 'row'], [/^ellip/i, 'elliptical'], [/^(jump|skipping) rope|^skipping/i, 'jumprope'], [/^stair|^climbmill/i, 'other']];

// → { format, unit: 'kg' | 'lbs' | null when the file does not say, sessions, runs, names, skipped }
export function readWorkouts(text, { us = false } = {}) {
  const rows = parseCSV(text), none = { format: 'unknown', unit: null, sessions: [], runs: [], names: [], skipped: 0 }; if (rows.length < 2) return none;
  const head = rows[0].map(key), at = (...n) => { for (const x of n) { const i = head.indexOf(x); if (i >= 0) return i; } return -1; };
  const format = at('exercise_title') >= 0 ? 'Hevy' : at('set_order', 'workout_name') >= 0 && at('exercise_name') >= 0 ? 'Strong' : at('iswarmup', 'multiplier') >= 0 && at('exercise') >= 0 ? 'Fitbod' : at('exercise', 'exercise_name') >= 0 && at('reps') >= 0 ? 'FitNotes' : null;
  if (!format) return none;
  const C = { date: at('start_time', 'date', 'workout_date'), end: at('end_time'), n: at('workout_#'), label: at('title', 'workout_name'), ex: at('exercise_title', 'exercise_name', 'exercise'), set: at('set_type', 'set_order'), warm: at('iswarmup'), reps: at('reps'), rpe: at('rpe'),
    sec: at('duration_seconds', 'seconds', 'duration_s', 'time'), long: at('workout_duration', 'duration', 'duration_sec'), note: at('exercise_notes', 'notes', 'note', 'comment', 'comments'), about: at('description', 'workout_notes'), w: at('weight'), wkg: at('weight_kg'), wlb: at('weight_lbs', 'weight_lb'), wu: at('weight_unit'), turn: at('superset_id'), du: at('distance_unit') };
  if (format === 'Fitbod') C.long = -1; if (format === 'FitNotes' && C.sec === C.long) C.long = -1;
  const dist = head.findIndex((h) => /^distance(?!_unit)/.test(h)), distU = /km/.test(head[dist]) ? 1000 : /mi/.test(head[dist]) ? 1609.344 : /_m$|meter/.test(head[dist] || '') ? 1 : 0;
  const DU = { m: 1, km: 1000, cm: 0.01, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344, miles: 1609.344 };
  const cell = (r, i) => (i >= 0 ? String(r[i] ?? '').trim() : ''), mf = firstIsMonth(rows.slice(1).map((r) => r[C.date]), us);
  let unit = C.wkg >= 0 && C.wlb < 0 ? 'kg' : C.wlb >= 0 && C.wkg < 0 ? 'lbs' : null, skipped = 0; const units = new Set();
  const by = new Map(), runs = [], names = new Map();
  for (const r of rows.slice(1)) {
    const name = cell(r, C.ex), kind = cell(r, C.set).toLowerCase(); if (/^(rest timer|note|rating)/.test(kind)) continue;
    const start = there(readDate(cell(r, C.date), mf)); if (!name || !Number.isFinite(start)) { skipped++; continue; }
    // Its own unit, or the file's. Both columns at once: the one that is filled.
    let w = 0, u = null;
    if (C.w >= 0) { w = num(cell(r, C.w)); u = /^k/i.test(cell(r, C.wu)) ? 'kg' : /^(l|p)/i.test(cell(r, C.wu)) ? 'lbs' : null; } else if (cell(r, C.wkg)) { w = num(cell(r, C.wkg)); u = 'kg'; } else if (cell(r, C.wlb)) { w = num(cell(r, C.wlb)); u = 'lbs'; }
    if (u && w) units.add(u);
    const reps = Math.round(num(cell(r, C.reps))), sec = Math.round(readSeconds(cell(r, C.sec))), dU = DU[cell(r, C.du).toLowerCase()] || distU, d = num(cell(r, dist)), rpe = num(cell(r, C.rpe));
    const run = !(reps > 0) && sec >= 60 && RUNS.find(([re]) => re.test(name));
    if (run) { runs.push({ start, name, type: run[1], ...(run[2] ? { activity: run[2] } : {}), sec, dist: d, distM: dU ? d * dU : null }); continue; }
    if (!(reps > 0 || sec > 0) || w < 0 || reps > 1000 || sec > 36000) { skipped++; continue; }
    const label = cell(r, C.label), k = `${C.n >= 0 ? cell(r, C.n) : ''}|${timeIn(cell(r, C.date)) && format !== 'Fitbod' ? start : new Date(start).toDateString()}|${label}`;
    let s = by.get(k); if (!s) { const end = there(readDate(cell(r, C.end), mf)), long = (end - start) / 6e4; s = { start, label, min: long > 0 && long <= 360 ? Math.max(1, Math.round(long)) : readMinutes(C.long >= 0 && head[C.long] === 'duration_sec' ? num(cell(r, C.long)) : cell(r, C.long)), notes: cell(r, C.about), rows: [] }; by.set(k, s); }
    const warm = /^w/.test(kind) || /^(true|1|yes)$/i.test(cell(r, C.warm)), drop = /^d/.test(kind), fail = /^f/.test(kind), note = cell(r, C.note), prev = s.rows.findLast?.((x) => x.name === name);
    s.rows.push({ name, w, u, reps: reps > 0 ? reps : 0, sec, warm, drop, rir: fail ? 0 : rpe >= 5 && rpe <= 10 ? Math.min(4, Math.round(10 - rpe)) : null, note: note && note !== prev?.about ? note : '', about: note, ...(cell(r, C.turn) ? { turn: cell(r, C.turn).slice(0, 12) } : {}) });
    const n = names.get(name) || { name, sets: 0, times: 0, last: 0, held: 0, loaded: false }; n.sets++; if (w > 0) n.loaded = true; if (n.last !== start) n.times++; n.last = start; if (!(reps > 0)) n.held++; names.set(name, n);
  }
  if (!unit && units.size === 1) unit = [...units][0];
  return { format, unit, sessions: [...by.values()].sort((a, b) => b.start - a.start), runs, names: [...names.values()].sort((a, b) => b.sets - a.sets), skipped };
}

// Which of these are not here yet. The same start is the same workout; so is one
// logged here within three hours of it with half the lifts in common. `old` are
// those an earlier version brought in with only a day and a name.
const day = (t) => { const d = new Date(t); return d.getFullYear() * 1e4 + d.getMonth() * 100 + d.getDate(); };
export function newLifts(list, sessions, log = []) {
  const by = new Map(), fresh = [], old = []; let here = 0;
  for (const s of sessions || []) { const t = Date.parse(s?.date); if (Number.isFinite(t)) (by.get(day(t)) || by.set(day(t), []).get(day(t))).push({ t, s }); }
  const past = new Map(); for (const l of log || []) { const t = Date.parse(l?.date); if (Number.isFinite(t)) past.set(`${t}|${l.label}`, 1); }
  for (const w of list) {
    const l = by.get(day(w.start)) || [], ids = new Set(w.exercises.map((e) => e.exId).filter(Boolean)), label = (w.label || '').trim();
    const was = l.find(({ s }) => s.imported && !s.from && !old.includes(s) && (s.workoutLabel === label || (!label && s.workoutLabel === 'Imported Workout')));
    if (was) { old.push(was.s); fresh.push(w); continue; }
    const same = l.some(({ t, s }) => (s.from ? Math.abs(t - w.start) < 6e4 && (s.workoutLabel || '') === (label || 'Workout') : !s.imported && Math.abs(t - w.start) < 108e5 && ids.size && (s.exercises || []).filter((e) => ids.has(e.exId)).length * 2 >= ids.size));
    if (same || past.has(`${w.start}|${label || 'Workout'}`)) here++; else fresh.push(w);
  }
  return { fresh, old, here };
}

// ── WHICH EXERCISE IS IT ──
// The names those apps give the common lifts, checked by hand; everything else
// goes by its words. Same words, any order, however the kit is written.
const SAME = {
  'Deadlift (Barbell)': 'deadlift', Deadlift: 'deadlift', 'Barbell Deadlift': 'deadlift', 'Squat (Barbell)': 'squat_bb', Squat: 'squat_bb', 'Back Squat (Barbell)': 'squat_bb', 'Barbell Squat': 'squat_bb',
  'Incline Bench Press (Barbell)': 'incline_bb', 'Incline Bench Press (Dumbbell)': 'incline_db', 'Incline Dumbbell Bench Press': 'incline_db', 'Incline Barbell Bench Press': 'incline_bb', 'Flat Barbell Bench Press': 'bench_bb', 'Flat Dumbbell Bench Press': 'bench_db',
  'Butterfly (Pec Deck)': 'wg_pec_deck', 'Chest Fly (Machine)': 'wg_pec_deck', 'Cable Fly Crossovers': 'cable_fly', 'Chest Fly (Cable)': 'cable_fly', 'Chest Fly': 'db_fly',
  'Lunge (Dumbbell)': 'lunge_db', 'Bulgarian Split Squat (Dumbbell)': 'bss', 'Hip Abductor (Machine)': 'hip_abduction', 'Hip Adductor (Machine)': 'hip_adduction', 'Hip Abduction (Machine)': 'hip_abduction', 'Hip Adduction (Machine)': 'hip_adduction',
  'Standing Calf Raise (Barbell)': 'calfr_bb', 'Seated Calf Raise (Plate Loaded)': 'seated_calf', 'Leg Press Horizontal (Machine)': 'legpress',
  'Pull Up (Weighted)': 'pullup', 'Chin Up (Weighted)': 'chinup', 'Triceps Dip (Weighted)': 'dips', 'Triceps Dip': 'dips', 'Triceps Dip (Assisted)': 'wg_assisted_dip', 'Pull Up (Bodyweight)': 'pullup', 'Push Up (Bodyweight)': 'pushup',
  'Lat Pulldown (Machine)': 'lat_pull', 'Seated Cable Row - V Grip (Cable)': 'row_cable', 'Seated Cable Row - Bar Grip': 'row_cable', 'Seated Row (Machine)': 'wg_machine_row', 'Bent Over One Arm Row (Dumbbell)': 'row_db', 'Bent Over Row - Dumbbell One Arm': 'row_db', 'Inverted Row (Bodyweight)': 'inverted_row', 'Inverted Row': 'inverted_row',
  'Reverse Fly (Dumbbell)': 'rear_delt_fly', 'Rear Delt Reverse Fly (Dumbbell)': 'rear_delt_fly', 'Rear Delt Reverse Fly (Machine)': 'wg_reverse_pec_deck', 'Reverse Fly (Machine)': 'wg_reverse_pec_deck',
  'Seated Overhead Press (Dumbbell)': 'ohp_db', 'Shoulder Press (Dumbbell)': 'ohp_db', 'Overhead Press (Dumbbell)': 'ohp_db', 'Standing Military Press (Barbell)': 'ohp_bb', 'Strict Military Press (Barbell)': 'ohp_bb', 'Lateral Raise (Dumbbell)': 'lat_raise', 'Front Raise (Dumbbell)': 'front_raise',
  'Bicep Curl (Barbell)': 'curl_bb', 'Bicep Curl (Cable)': 'cable_curl', 'Dumbbell Curl': 'curl_db', 'Seated Incline Curl (Dumbbell)': 'curl_incline', 'Hammer Curl (Cable)': 'wg_rope_hammer_curl', 'EZ Bar Biceps Curl': 'fx_EZ_Bar_Curl',
  'Triceps Extension (Dumbbell)': 'tri_oh', 'Triceps Extension (Cable)': 'tri_push', 'Triceps Pushdown (Cable - Straight Bar)': 'tri_push', 'Rope Push Down': 'wg_rope_tricep_pushdown', 'V-Bar Push Down': 'fx_Triceps_Pushdown___V_Bar_Attachment', 'Skullcrusher (Barbell)': 'skull', 'Skullcrusher (Dumbbell)': 'wg_dumbbell_skull_crusher',
  'Ab Wheel': 'ab_wheel', 'Crunch (Machine)': 'fx_Ab_Crunch_Machine', 'Straight Arm Lat Pulldown (Cable)': 'str_pull', 'Triceps Rope Pushdown': 'wg_rope_tricep_pushdown', 'Knee Raise Parallel Bars': 'wg_captains_chair_knee_raise', 'Hyperextension': 'wg_back_extension', 'Leg Raise Hanging': 'legraise',
};
const flat = (n) => plain(n).replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map((w) => (/[^s]s$/.test(w) ? w.slice(0, -1) : w)).filter((w) => w !== 'the').sort().join(' ');
let _same = null;
const SURE = 0.82;
// → { id, sure, near: [ids, closest first] }
export function matchName(name, lib) {
  _same ||= new Map(Object.entries(SAME).map(([k, id]) => [flat(k), id]));
  const own = Object.entries(lib).find(([, e]) => e?.custom && plain(e.name) === plain(name)), said = own?.[0] || _same.get(flat(name)), l = closest(name, lib, 5);
  const near = [...new Set([...(said && lib[said] ? [said] : []), ...l.filter((x) => x.score >= 0.35).map((x) => x.id)])].slice(0, 5);
  if (said && lib[said]) return { id: said, sure: true, near };
  // Help and extra weight change what the number means, so those have to be in the name that is found.
  const odd = /assist|smith|band|suspen|trx/i.exec(name)?.[0].toLowerCase(), top = l[0], fits = top && (!odd || lib[top.id].name.toLowerCase().includes(odd));
  return { id: fits && top.score >= SURE ? top.id : null, sure: !!fits && top.score >= SURE, near, about: top?.score >= 0.4 ? top.id : null };
}
// Help is not a load: 40 on an assisted pull-up is 40 taken away.
export const assisted = (name) => /\bassisted\b/i.test(name);

// ── ONE OF THEIR OWN ──
// For a name the app has nothing for: what kit it says, the muscles of the
// closest name or of the movement it names, and whether it is held.
const KIT = [[/dumbbell|\bdb\b/i, 'dumbbells'], [/barbell|\bbb\b|\bbar\b|landmine/i, 'barbell'], [/kettlebell|\bkb\b/i, 'kettlebell'], [/cable|pulley|rope/i, 'cable'], [/band/i, 'resistance_bands'], [/trx|ring|suspension/i, 'rings_trx'], [/machine|smith|lever|plate.loaded|hammer strength|iso.lateral|assisted/i, 'machine']];
const JOB = [[/thruster|squat|lunge|leg press|leg ext|step.?up|sissy/i, ['quads', 'glutes']], [/leg curl|hamstring|deadlift|good morning/i, ['hamstrings', 'glutes']], [/calf|calves/i, ['calves']], [/hip|glute|kickback/i, ['glutes']], [/row|pull.?up|pulldown|chin.?up|\blat\b|\bback\b/i, ['back', 'biceps']], [/curl/i, ['biceps']], [/tricep|pushdown|skull/i, ['triceps']], [/chest|bench|fly|pec|push.?up|dip/i, ['chest', 'triceps']], [/shoulder|delt|overhead|lateral|raise|military/i, ['shoulders']], [/shrug|trap/i, ['traps']], [/plank|crunch|sit.?up|\babs?\b|core|twist|hollow/i, ['core']], [/wrist|grip|forearm|carry/i, ['forearms']]];
export function ownFrom({ name, sets = 0, held = 0, loaded = false }, about = null) {
  const kit = KIT.find(([re]) => re.test(name))?.[1], groups = JOB.find(([re]) => re.test(name))?.[1] || about?.groups || [];
  const requires = kit ? [kit] : loaded ? ['machine'] : [];
  return { name, muscle: groups.length ? groups.map((g) => g[0].toUpperCase() + g.slice(1)).join(' / ') : 'Other', groups: [...groups], equip: [requires.length ? 'full_gym' : 'bodyweight'], requires, type: groups.length > 1 ? 'compound' : 'isolation', diff: 'int', cues: [], timed: sets > 0 && held * 2 > sets };
}

// ── WHAT THEY KEEP COMING BACK TO ──
// Workouts done three times or more under one name, still in use at the end of
// the file: a day each, as last done, in the order they are done in.
// ids: name → exercise id. → [{ label, exercises: [{ id, sets, reps }] }]
// What the file says was done in turn, with a number for each group.
function inTurns(l) { const ks = [...new Set(l.map((e) => e.turn).filter(Boolean))]; for (const e of l) if (e.turn) e.pair = ks.indexOf(e.turn) + 1; return settlePairs(l); }
export function routinesFrom(sessions, ids, { now = Date.now() } = {}) {
  const end = sessions[0]?.start; if (!end || now - end > 120 * 864e5) return [];
  const by = new Map(); for (const s of sessions) { const k = plain(s.label).trim(); if (k && k.length > 1) (by.get(k) || by.set(k, []).get(k)).push(s); }
  const days = [...by.values()].filter((l) => l.length >= 3 && end - l[0].start < 35 * 864e5 && !/^(morning|midday|afternoon|evening|night|late night|early morning|noon|empty)? ?workout$/.test(plain(l[0].label))).sort((a, b) => b.length - a.length).slice(0, 7).sort((a, b) => a[0].start - b[0].start);
  return days.map((l) => {
    const out = []; for (const r of l[0].rows) {
      const id = ids[r.name]; if (!id || r.warm || r.drop) continue; const e = out.find((x) => x.id === id); if (e) { e.n++; continue; }
      const same = l.slice(0, 4).flatMap((s) => s.rows.filter((x) => ids[x.name] === id && !x.warm && !x.drop)), held = !(r.reps > 0), v = same.map((x) => (held ? x.sec : x.reps)).filter((x) => x > 0).sort((a, b) => a - b), lo = v[Math.floor(v.length * 0.15)], hi = Math.max(lo, v[Math.floor((v.length - 1) * 0.85)]);
      out.push({ id, n: 1, turn: r.turn, reps: held ? `${Math.min(600, Math.round(hi / 5) * 5 || 5)}s` : hi - lo < 1 ? `${lo}` : `${lo}–${hi}` });
    }
    return { label: l[0].label.slice(0, 40), exercises: inTurns(out.slice(0, 20)).map(({ id, n, reps, pair }) => ({ id, sets: Math.min(10, n), reps, ...(pair ? { pair } : {}) })) };
  }).filter((d) => d.exercises.length);
}
