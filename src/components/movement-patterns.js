import { muscleFigure } from './analytics.js';
export const MOVEMENT_PATTERNS = [
  {id:'push',label:'Push'}, {id:'pull',label:'Pull'}, {id:'squat',label:'Squat'},
  {id:'hinge',label:'Hinge'}, {id:'core',label:'Core'}, {id:'carry',label:'Carry'},
  {id:'mobility',label:'Mobility'}, {id:'other',label:'Other'},
];
export function movementPattern(ex) {
  if (MOVEMENT_PATTERNS.some(p => p.id === ex?.pattern)) return ex.pattern;
  const n = ex?.name || '';
  if (/stretch|mobility|smr|yoga|pose|arm circles/i.test(n)) return 'mobility';
  if (/carry|farmer|suitcase|march/i.test(n)) return 'carry';
  if (/deadlift|rdl|hinge|good morning|hip thrust|glute bridge|swing|hamstring curl/i.test(n)) return 'hinge';
  if (/squat|lunge|leg press|step.?up|calf|leg extension/i.test(n)) return 'squat';
  if (/row|pull.?up|pull.?down|chin.?up|curl|face pull/i.test(n)) return 'pull';
  if (/press|push.?up|dip|tricep|fly|raise/i.test(n)) return 'push';
  if (ex?.groups?.[0] === 'core' || /plank|crunch|dead ?bug|hollow|sit.?up/i.test(n)) return 'core';
  return 'other';
}
// No photo or animation exists for these moves, so the picture is the muscle
// they train, on the same figure as the body map.
export function movementDiagram(ex, compact = false) {
  const g = (ex?.groups || [])[0] || 'core';
  return `<div class="movement-diagram ${compact ? 'is-compact' : ''}">${muscleFigure(g)}</div>`;
}
