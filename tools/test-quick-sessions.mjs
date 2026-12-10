import assert from 'node:assert/strict';
import { QUICK_SESSIONS, quickSessionTime, quickSessionEquipment, filterQuickSessions, quickSessionShareText, completedProgramKey } from '../src/components/program-tools.js';
import { EXERCISES } from '../src/data/exercises.js';
import { getProgram } from '../src/data/programs.js';

assert.equal(QUICK_SESSIONS.length,8);
assert.equal(new Set(QUICK_SESSIONS.map(s=>s.id)).size,8);
const want = {
  'hotel-basics': [], 'floor-core': [], 'legs-anywhere': [],
  'db-full':['dumbbells'], 'kb-simple':['kettlebell'], 'band-basics':['resistance_bands'],
  'machine-full':['cable','machine'], 'db-full-plus':['dumbbells']
};
for (const s of QUICK_SESSIONS) {
  assert.ok(s.exercises.length >= 3);
  assert.equal(new Set(s.exercises.map(ex=>ex.id)).size,s.exercises.length);
  for (const e of s.exercises) {
    assert.ok(EXERCISES[e.id]?.requires, e.id);
    assert.match(e.reps,/^\d+–\d+s?$/);
    assert.ok(e.sets>=1 && e.sets<=3);
    assert.equal(typeof e.perSide,'boolean');
  }
  const [lo,hi]=quickSessionTime(s);
  assert.ok(lo>=10 && hi<=30 && hi-lo===5);
  assert.deepEqual(quickSessionEquipment(s,EXERCISES,[]).required.sort(),want[s.id]);
}
const ids = (equipment, filters) => filterQuickSessions(QUICK_SESSIONS,EXERCISES,equipment,filters).map(s=>s.id);
assert.deepEqual(ids([]),['hotel-basics','floor-core','legs-anywhere']);
assert.deepEqual(ids([], {maxMinutes:15}),['floor-core']);
assert.deepEqual(ids(['dumbbells'],{maxMinutes:20}),['hotel-basics','floor-core','legs-anywhere','db-full']);
assert.deepEqual(ids([], {availableOnly:false}), QUICK_SESSIONS.map(s=>s.id));
assert.ok(!ids(['machine']).includes('machine-full'));
assert.ok(ids(['machine','cable']).includes('machine-full'));
assert.equal(completedProgramKey({workoutId:'quick-hotel-basics',exercises:[{sets:[{completed:true,reps:8}]}]}, {id:'hotel_20'}, getProgram('hotel_20')),null);
assert.equal(quickSessionShareText(QUICK_SESSIONS[1],EXERCISES),
  ['Fitness Forge · Core on the floor','About 10–15 min','Dead Bug — 2 × 5–8 / side','Plank — 2 × 15–25s','Side Plank — 2 × 10–20s / side'].join('\n'));
console.log('PASS: 8 valid standalone templates; time and equipment intersections; cannot credit a multiweek plan.');
