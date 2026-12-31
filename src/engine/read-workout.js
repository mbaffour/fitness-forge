// ═══════════════════════════════════════════
//   FITNESS FORGE — Reading a workout someone typed
//   A coach's message, a note, a page from anywhere: "Bench 3x8", "3 sets of 10
//   goblet squats", "A1) DB row 4 x 12/side". Finds the days, exercises, sets
//   and reps, and the closest exercises in the library, best first, for the
//   person to check. Pure; tools/test-read-workout.mjs.
// ═══════════════════════════════════════════
import { settlePairs } from './session-fit.js';

const DAY = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';
const DAY_RE = new RegExp(`^(?:(?:week\\s*\\d+\\s*[,:-]?\\s*)?(?:day|workout|session)\\s*(?:\\d+|[a-e])\\b|(?:${DAY})\\b|(?:upper|lower|push|pull|legs?|full[ -]?body|chest|back|arms?|shoulders?)(?:\\s*(?:&|and|/|,|\\+)\\s*\\w+)*\\s*(?:day|body|workout|session)?(?:\\s*[a-e1-4])?\\s*:?$)`, 'i');
const NOT_ONE = /^(?:warm[ -]?up|cool[ -]?down|notes?|rest|tempo|stretch(?:ing)?|cardio|main(?: work(?:out)?)?|accessor(?:y|ies)|finisher|superset|circuit|total|duration|goal|equipment|repeat|week\s*\d+)\b[^0-9]*:?$/i;
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20 };

const SHORT = [[/\bd\.?b'?s?\b/g, 'dumbbell'], [/\bb\.?b\b/g, 'barbell'], [/\bk\.?b'?s?\b/g, 'kettlebell'], [/\bbw\b/g, 'bodyweight'], [/\bohp\b/g, 'overhead press'], [/\bmilitary press\b/g, 'overhead press'], [/\brdls?\b/g, 'romanian deadlift'], [/\bsldls?\b/g, 'stiff leg deadlift'], [/\bbss\b/g, 'bulgarian split squat'], [/\bcgbp\b/g, 'close grip bench press'], [/\bghr\b/g, 'glute ham raise'], [/\bpress[- ]?ups?\b/g, 'push up'], [/\blat pull[- ]?downs?\b/g, 'lat pulldown'], [/\bpull[- ]?downs?\b/g, 'pulldown'], [/\bpush[- ]?downs?\b/g, 'pushdown'], [/\bpull[- ]?ups?\b/g, 'pull up'], [/\bchin[- ]?ups?\b/g, 'chin up'], [/\bpush[- ]?ups?\b/g, 'push up'], [/\bsit[- ]?ups?\b/g, 'sit up'], [/\bstep[- ]?ups?\b/g, 'step up'], [/\bskull ?crushers?\b/g, 'skull crusher'], [/\bflyes?\b|\bflies\b|\bflys\b/g, 'fly'], [/\btri(?:cep)?s?\b/g, 'tricep'], [/\bbi(?:cep)?s?\b/g, 'bicep'], [/\bdelts?\b/g, 'delt'], [/\blats?\b/g, 'lat'], [/\bcalves\b/g, 'calf'], [/\blunges\b/g, 'lunge'], [/\bab roll(?:er|out)s?\b/g, 'ab wheel rollout'], [/\bhip thrusters?\b/g, 'hip thrust'], [/\bshoulder press\b/g, 'shoulder press'], [/\bdeads?\b|\bdeadlifts\b/g, 'deadlift'], [/\bhammies\b/g, 'hamstring'], [/\bez[- ]bar\b/g, 'ez bar'], [/\bside raises?\b|\bside laterals?\b/g, 'lateral raise'], [/\brear foot elevated split squats?\b/g, 'bulgarian split squat']];
const DROP = new Set(['the', 'a', 'an', 'with', 'of', 'on', 'to', 'and', 'or', 'each', 'per', 'side', 'arm', 'leg', 'grip', 'your', 'heavy', 'light', 'working', 'top', 'back', 'off', 'superset', 'version', 'variation', 'flat', 'standard', 'regular', 'strict', 'slow', 'both', 'using', 'machine']);
const KEEP = new Set(['back', 'leg', 'arm', 'side', 'machine', 'flat']);   // carry a little: "back squat", "leg press"
const stem = (w) => (w.length > 3 && /[^s]s$/.test(w) && !/press$|abs$/.test(w) ? w.replace(/ies$/, 'y').replace(/([sx]|ch|sh)es$/, '$1').replace(/s$/, '') : w);
export function words(name) {
  let s = String(name || '').toLowerCase().replace(/[’']/g, '');
  for (const [re, to] of SHORT) s = s.replace(re, to);
  return [...new Set(s.replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(stem).filter((w) => w && (!DROP.has(w) || KEEP.has(w))))];
}
// What people mean by the plain name.
const PLAIN = { 'skull crusher': 'skull', 'lateral raise': 'lat_raise', 'front raise': 'front_raise', 'hanging leg raise': 'legraise', 'standing calf raise': 'calfr_bb', 'seated calf raise': 'seated_calf', 'leg extension': 'leg_ext', 'face pull': 'face_pull', 'hammer curl': 'curl_hammer', 'glute bridge': 'hipthrust_bw', 'jump squat': 'jump_sq', 'mountain climber': 'mtn_climber', 'russian twist': 'russian', 'bench press': 'bench_bb', bench: 'bench_bb', squat: 'squat_bb', 'back squat': 'squat_bb', deadlift: 'deadlift', 'overhead press': 'ohp_bb', 'shoulder press': 'ohp_db', row: 'row_bb', 'bent over row': 'row_bb', 'barbell row': 'row_bb', curl: 'curl_db', 'bicep curl': 'curl_db', 'incline bench press': 'incline_bb', 'incline bench': 'incline_bb', 'incline press': 'incline_db', lunge: 'lunge_bw', 'walking lunge': 'lunge_db', 'romanian deadlift': 'rdl_bb', 'hip thrust': 'hipthrust_bb', 'calf raise': 'calfr_bb', 'leg raise': 'legraise', 'tricep extension': 'tri_oh', 'tricep pushdown': 'tri_push', 'hamstring curl': 'legcurl', 'lying leg curl': 'legcurl', shrug: 'shrug_db', 'chest fly': 'db_fly', fly: 'db_fly', 'cable fly': 'cable_fly', pulldown: 'lat_pull', 'cable row': 'row_cable', 'seated row': 'row_cable', 'tricep dip': 'dips', dip: 'dips', 'bicycle crunch': 'wg_bicycle_crunch', 'rear delt fly': 'rear_delt_fly', 'chest press': 'machine_press', 'dumbbell press': 'bench_db', 'dumbbell shoulder press': 'ohp_db', 'leg curl': 'legcurl', 'farmer walk': 'farmer', 'farmer carry': 'farmer', 'split squat': 'bss' };
const KIT = ['dumbbell', 'barbell', 'kettlebell', 'cable', 'band', 'smith', 'machine', 'bodyweight', 'trx'];

let _ix = null, _of = null;
function index(lib) {
  if (_of === lib && _ix?.n === Object.keys(lib).length) return _ix;
  const rows = Object.entries(lib).filter(([, e]) => e?.name).map(([id, e]) => ({ id, w: words(e.name), rank: /^fx_/.test(id) ? 2 : /^wg_/.test(id) ? 1 : 0, kit: new Set([...(e.requires || []).map((x) => x.replace('dumbbells', 'dumbbell').replace('resistance_bands', 'band').replace('cable_machine', 'cable')), ...words(e.name)]), none: !(e.requires || []).length }));
  const df = {}; for (const r of rows) for (const w of r.w) df[w] = (df[w] || 0) + 1;
  _of = lib; _ix = { rows, n: Object.keys(lib).length, weight: (w) => (KEEP.has(w) ? 0.5 : 1) * Math.log(1 + rows.length / (1 + (df[w] || 0))) };
  return _ix;
}
// The closest exercises to a name, best first: [{ id, score }], score up to 1.
export function closest(name, lib, n = 6) {
  const q = words(name); if (!q.length) return [];
  const { rows, weight } = index(lib), W = q.reduce((a, w) => a + weight(w), 0), kit = q.filter((w) => KIT.includes(w)), plain = PLAIN[q.join(' ')] || PLAIN[[...q].sort().join(' ')];
  const out = [];
  for (const r of rows) {
    const hit = q.filter((w) => r.w.includes(w)); if (!hit.length && r.id !== plain) continue;
    const got = hit.reduce((a, w) => a + weight(w), 0), extra = r.w.filter((w) => !q.includes(w)).reduce((a, w) => a + weight(w), 0);
    let score = got / (W + extra * 0.45);
    // Its name may leave out the kit, or say one that was not asked for.
    for (const k of kit) if (!r.w.includes(k)) score += r.kit.has(k) || (k === 'bodyweight' && r.none) ? weight(k) / (W + extra * 0.45) : -0.25;
    if (!kit.length && r.w.some((w) => ['band', 'smith', 'trx', 'kettlebell'].includes(w))) score -= 0.08;
    score -= r.rank * 0.04;
    if (r.id === plain) score = 1;
    out.push({ id: r.id, score: Math.min(1, score) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, n);
}

const clean = (s) => s.replace(/\*\*|__|`/g, '').replace(/^[\s>•·●▪◦‣*+–—-]+/, '').replace(/^\(?\d{1,2}[.)]\s+/, '').replace(/^#+\s*/, '').replace(/\s+/g, ' ').trim();
const UNIT = '(?:sec(?:ond)?s?|s|mins?|minutes?)';
const REPS = `(\\d{1,3}(?:\\s*(?:-|–|to)\\s*\\d{1,3})?|amrap|max|failure)`;
const PATTERNS = [
  // 3x8, 3 x 8-12, 3 × 30 sec, 4x AMRAP
  { re: new RegExp(`(\\d{1,2})\\s*(?:sets?)?\\s*(?:x|×|\\*)\\s*${REPS}(?:\\s*(${UNIT})\\b)?`, 'i'), sets: 1, reps: 2, unit: 3 },
  // 3 sets of 10, 3 sets, 8 reps; sets: 3 reps: 10
  { re: new RegExp(`(\\d{1,2})\\s*sets?\\s*(?:of|x|,|\\/|@|-|–|for)?\\s*${REPS}?(?:\\s*(${UNIT})\\b)?`, 'i'), sets: 1, reps: 2, unit: 3 },
  { re: new RegExp(`sets?\\s*:?\\s*(\\d{1,2})[\\s,;|]*reps?\\s*:?\\s*${REPS}(?:\\s*(${UNIT})\\b)?`, 'i'), sets: 1, reps: 2, unit: 3 },
];
function numbers(line) {
  const s = line.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)\b(?=\s*(?:sets?|x\b|×|reps?|rounds?))|(?<=sets? of )(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)\b/gi, (w) => NUM[w.toLowerCase()]);
  for (const p of [PATTERNS[2], PATTERNS[0], PATTERNS[1]]) {
    const m = p.re.exec(s); if (!m) continue;
    const sets = Math.min(10, Math.max(1, Number(m[p.sets]))), rest = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`;
    let reps = (m[p.reps] || '').toLowerCase().replace(/\s*(?:-|–|to)\s*/, '–');
    if (/amrap|max|failure/.test(reps)) reps = 'AMRAP';
    if (m[p.unit] && reps && reps !== 'AMRAP') { const k = /^m/i.test(m[p.unit]) ? 60 : 1; reps = `${Math.min(600, (parseInt(reps) || 30) * k)}s`; }
    return { sets, reps, rest };
  }
  // 12, 10, 8 or 12/10/8: one number for each set
  const l = /(?:^|[\s:(])(\d{1,2}(?:\s*[,/]\s*\d{1,2}){1,9})(?=$|[\s).])/.exec(s);
  if (l) { const v = l[1].split(/[,/]/).map(Number), lo = Math.min(...v), hi = Math.max(...v); return { sets: v.length, reps: lo === hi ? `${lo}` : `${lo}–${hi}`, rest: s.replace(l[1], ' ') }; }
  const lead = /^(\d{1,3})\s+(?!(?:sec|min|s\b|kg|lb|%))(?=[a-z])/i.exec(s);                      // 10 push ups
  if (lead) return { sets: null, reps: lead[1], rest: s.slice(lead[0].length) };
  const one = /(?:x\s*)?(\d{1,3})\s*(?:reps?\b)|(?:^|\s)x\s*(\d{1,3})\b|(\d{1,3})\s*(sec(?:ond)?s?|mins?|minutes?)\b/i.exec(s);
  if (one) return { sets: null, reps: one[1] || one[2] || `${Math.min(600, Number(one[3]) * (/^m/i.test(one[4]) ? 60 : 1))}s`, rest: s.replace(one[0], ' ') };
  return null;
}
const nameIn = (s) => s
  .replace(/https?:\S+/g, ' ')
  .replace(/\((?:[^()]*)\)|\[[^\]]*\]/g, ' ')
  .replace(/[@~]\s*(?:rpe|rir)?\s*[\d.]+\s*(?:kgs?|lbs?|pounds|kilos|%|rpe|rir)?(?:\s*1?rm)?/gi, ' ').replace(/\b(?:rpe|rir)\s*:?\s*[\d.–-]+|\b[\d.–-]+\s*(?:rpe|rir)\b/gi, ' ')
  .replace(/\b[\d.]+\s*(?:kgs?|lbs?|pounds|kilos)\b|\b\d+\s*%(?:\s*(?:of\s*)?1?rm)?/gi, ' ')
  .replace(/[,;.–-]?\s*\brest\b.*$/i, ' ').replace(/\b(?:reps?|sets?|rounds?|each|per|every|(?:each|per)?\s*(?:side|leg|arm)s?(?=\s*$)|to failure|tempo\s*\S+)\b/gi, ' ')
  .replace(/^[\s:,.;|/x×–-]+|[\s:,.;|/x×–-]+$/gi, '').replace(/\s+/g, ' ').trim();

// { days: [{ label, items: [{ text, name, sets, reps, pair?, found: [{ id, score }] }] }], left: [lines not understood] }
export function readWorkout(text, lib) {
  const days = [], left = []; let day = null, last = null, rounds = null;
  const today = () => day || (days.push(day = { label: '', items: [] }), day);
  for (const raw of String(text || '').slice(0, 20000).split(/\r?\n|;(?=\s*\D)/).slice(0, 300)) {
    let line = clean(raw); if (!line || /^[-=_|: ]+$/.test(line)) continue;
    line = line.replace(/^\|\s*/, '').replace(/\s*\|\s*/g, ' , ');                 // a row of a table
    const pairTag = /^([A-H])\s*([1-4])\s*[).:-]?\s+/i.exec(line); if (pairTag) line = line.slice(pairTag[0].length);
    const r = /^(\d{1,2})\s*rounds?\b/i.exec(line) || /^(?:circuit|repeat)\D{0,20}(\d{1,2})\s*(?:x|times|rounds)/i.exec(line);
    if (r && !nameIn(line.replace(/\b(for time|of|circuit)\b/gi, ' ').replace(/^\d+/, '')).match(/[a-z]{4}/i)) { rounds = Math.min(10, Number(r[1])); continue; }
    const heading = DAY_RE.test(line) && (!numbers(line) || /^(?:day|week|workout|session)\b/i.test(line));
    if (heading) {
      const label = line.replace(/\s*:\s*$/, '').replace(/\s*[:–-]\s*/, ': ').slice(0, 60);
      if (day && !day.items.length) day.label = label; else days.push(day = { label, items: [] });
      last = rounds = null; continue;
    }
    if (NOT_ONE.test(line)) { last = null; if (/superset|circuit/i.test(line)) last = null; continue; }
    const n = numbers(line), name = nameIn(n ? n.rest : line);
    if (n && !/[a-z]{3}/i.test(name)) {                                              // the numbers for the line above
      if (last && !last.sets && !last._n) { last.sets = n.sets; last.reps = n.reps; last._n = true; } else left.push(clean(raw));
      continue;
    }
    if (name.length > 70 || name.split(' ').length > 9) { left.push(clean(raw)); continue; }
    const found = closest(name, lib);
    // Without numbers it is an exercise only if the library clearly knows it.
    if (!n && !((found[0]?.score || 0) >= 0.75)) { if (/[a-z]{3}/i.test(name)) left.push(clean(raw)); last = null; continue; }
    last = { text: clean(raw), name, sets: n?.sets ?? (n ? rounds : null), reps: n?.reps || '', found: found.filter((f) => f.score > 0.2), ...(pairTag ? { tag: pairTag[1].toUpperCase() } : {}) };
    if (n) last._n = true; if (rounds && !last.sets) last.sets = rounds;
    today().items.push(last);
  }
  for (const d of days) {
    d.items = d.items.slice(0, 20); let k = 0;
    d.items.forEach((x, i) => { delete x._n; x.sets = x.sets || 3; x.reps = x.reps || (/plank|hold|hang\b|wall sit/i.test(x.name) ? '30s' : '8–12'); if (x.tag) x.pair = d.items[i - 1]?.tag === x.tag ? k : ++k; });   // A1, A2, A3
    settlePairs(d.items); d.items.forEach((x) => delete x.tag);
  }
  return { days: days.filter((d) => d.items.length).slice(0, 7).map((d, i) => ({ ...d, label: d.label || (days.length > 1 ? `Day ${i + 1}` : 'Workout') })), left: left.slice(0, 40) };
}
export const SURE = 0.62;   // at or above this the first match is offered as chosen
