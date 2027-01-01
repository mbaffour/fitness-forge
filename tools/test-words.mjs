// The words someone reads while they train: the steps of every exercise written for
// this app, and the reason beside the next weight. Plain, in order, nothing promised.
import { EXERCISES } from '../src/data/exercises.js';
import { suggestNextSet, setLoadUnit } from '../src/engine/overload.js';
import fs from 'node:fs';
let n = 0, bad = 0; const ok = (c, w) => { n++; if (!c) { bad++; if (bad < 30) console.log('FAIL', w); } };
const JARGON = /\b(ROM|DBs?|scapula\w*|retract\w*|supinat\w*|pronat\w*|eccentric\w*|concentric\w*|negatives?|lockout|valgus|contraction|posterior|anterior|medial|glute.?med\w*|dorsi\w*|hyperextend\w*|regress|unilateral|bilateral|kipping|AMRAP|deload|Greyskull|linear|body english|brachialis|soleus|sternum|thoracic|cervical|impingement|neutral spine)\b/i;
const CLAIM = /\b(prevent\w*|essential|optimal|best|cures?|heals?|guarantee\w*|hardest|bulletproof|injur\w*)\b/i;
const src = fs.readFileSync(new URL('../src/data/exercises.js', import.meta.url), 'utf8'), own = Object.entries(EXERCISES).filter(([, e]) => e.cues?.length && src.includes(e.cues[0].replace(/'/g, "\\'")));
ok(own.length >= 125, `written here: ${own.length}`);
for (const [id, e] of own) {
  ok(e.cues.length >= 3 && e.cues.length <= 5, `${id}: ${e.cues.length} steps`); ok(e.commonErrors?.length >= 2, `${id}: mistakes`);
  for (const t of [...e.cues, ...(e.commonErrors || [])]) { ok(!JARGON.test(t), `${id}: ${t}`); ok(!CLAIM.test(t), `${id} promises: ${t}`); ok(!/—|[<>"]/.test(t) && /^[A-Z]/.test(t) && t.length <= 180, `${id} style: ${t}`); }
  for (const t of e.cues) ok(/[.]$/.test(t), `${id} ends: ${t}`);
}
const at = Date.now() - 2 * 864e5, day = (id, w, reps, d) => ({ date: new Date(at - d * 864e5).toISOString(), exercises: [{ exId: id, sets: reps.map((r) => ({ weight: w, reps: r, completed: true })) }] }), said = new Set();
for (const unit of ['lbs', 'kg']) { setLoadUnit(unit);
  for (const id of ['bench_bb', 'bench_db', 'pushup', 'plank', 'band_row', 'squat_bb']) for (const scheme of ['double', 'linear', 'greyskull', 'none']) for (const reps of [[4, 4, 4], [8, 8, 8], [10, 10, 9], [12, 12, 12], [20, 20, 20]]) for (const back of [0, 1]) for (const w of [0, 60]) for (const p of [{}, { weight: 170 }, { weight: 170, level: 'beginner', age: 30 }]) for (const none of [0, 1]) {
    const s = suggestNextSet(id, '8–12', none ? [] : [day(id, w, reps, 0), ...(back ? [day(id, w, reps, 4)] : [])], p, scheme); if (s?.rationale) said.add(s.rationale);
  } }
for (const t of said) { ok(!JARGON.test(t) && !/—|·|undefined|NaN|null/.test(t) && /^[A-Z0-9]/.test(t) && /[.]$/.test(t), `reason: ${t}`); }
ok(said.size > 12, `reasons: ${said.size}`);
// Of two photographs the one that shows the movement: every name is one there is
const { photoFrame } = await import('../src/data/photos.js'), keys = new Set(Object.values(EXERCISES).map((e) => e.imgKey).filter(Boolean)), named = fs.readFileSync(new URL('../src/data/photos.js', import.meta.url), 'utf8').split('`')[1].trim().split(/\s+/);
for (const k of named) ok(keys.has(k), `no such photo: ${k}`); ok(named.length === new Set(named).size && photoFrame('Plank') === 1 && photoFrame('Barbell_Bench_Press_-_Medium_Grip') === 0 && photoFrame(undefined) === 0, 'photos');
if (process.env.SAY) console.log([...said].join('\n'));
console.log(`words: ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
