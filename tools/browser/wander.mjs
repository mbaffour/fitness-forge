// Somebody who taps whatever is there, the same way every time for a seed.
// W=390 node tools/browser/wander.mjs [seed] [taps]. What goes wrong is told with the last taps before it.
import { ok, open, wait, go, end, st, W } from './lib.mjs';
const from = +process.argv[2] || 0, taps = +process.argv[3] || 160, seeds = from ? [from] : [1, 2, 3, 4];
const WORDS = ['12', '0', '-5', 'abc', '99999', '2 eggs', '7:30'], BAD = /.{0,40}(undefined|\bNaN\b|\[object|Infinity|Invalid Date).{0,30}/;
// Who it is: everything logged; kilos and large text on a light theme; a beginner with nothing; a save full of junk.
const who = (k) => { const u = st(), s = { ...u.settings, gamify: true }; return [
  () => st({ settings: s }), () => st({ settings: { ...s, weightUnit: 'kg', distanceUnit: 'km', textSize: 137, theme: 'day' } }),
  () => st({ settings: s, sessions: [], workoutLog: [], cardioLog: [], activityLog: [], nutritionLog: [], sleepLog: [], bodyLog: [], prs: {}, profile: { ...u.profile, equipment: 'bodyweight' } }),
  () => st({ settings: s, sessions: [...u.sessions, null, {}, { date: 'nope', exercises: null }, { date: '2026-12-01T10:00:00Z', exercises: [{ exId: 'zzz', sets: null }, null] }], cardioLog: [null, { date: 'x' }], play: 7, hiitState: [], challenge: 'x', p500: {}, coach: {} })][k % 4](); };
const STARTS = ['dashboard', 'challenges', 'hiit', 'stretch', 'timer', 'games', 'bodymap'];
async function walk(seed) {
  let a = seed * 7919; const rnd = () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }, trail = [], seen = new Set();
  const say = (x) => { if (!seen.has(x.slice(0, 60))) { seen.add(x.slice(0, 60)); ok(false, `${seed}: ${x} << ${trail.slice(-7).join(' > ')}`); } };
  const p = await open(who(seed)), pages = await p.evaluate(() => [...document.querySelectorAll('[id^=page-]')].map((x) => x.id.slice(5)));
  p.on('pageerror', (e) => say(e.message));
  // Escape, as often as it takes, leaves nothing in the way but what has to be answered.
  const out = async () => { for (let i = 0; i < 7; i++) { await p.keyboard.press('Escape'); await wait(p, 70); } await wait(p, 300); return p.evaluate(() => { const o = document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('.modal-overlay:not(.is-leaving), .session-summary-toast, #feat-on, #story-on, #arc-on'); return o ? (o.id || o.className) : ''; }); };
  await wait(p, 900);
  for (let i = 0; i < taps; i++) {
    if (i % 20 === 0) {
      const left = await out(); if (left) say(`${left} stays`); const start = i % 40 === 0 ? STARTS[Math.floor(rnd() * STARTS.length)] : ''; trail.push(`#${start || (trail.at = pages[Math.floor(rnd() * pages.length)])}`); await go(p, start || trail.at);
      if (start) { await p.evaluate((x) => { document.querySelector(`#page-${x} .btn-fire`)?.click(); }, start); await wait(p, 300); await p.evaluate(() => { [...document.querySelectorAll('.modal-overlay .btn-fire')].at(-1)?.click(); }); await p.clock.fastForward(4000); }
    }
    const hit = await p.evaluate((r) => {
      const l = [...document.querySelectorAll('button, a[href^="#"], summary, input, [role=button], [onclick]')].filter((x) => { const b = x.getBoundingClientRect(); if (b.width < 4 || b.height < 4 || b.bottom < 0 || b.top > innerHeight || x.disabled || x.type === 'file' || x.closest('[inert]')) return false; const t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return t && (x.contains(t) || t.contains(x)); });
      if (!l.length) { scrollBy(0, 500); return null; } const x = l[Math.floor(r * l.length)], b = x.getBoundingClientRect(); return { t: (x.innerText || x.getAttribute('aria-label') || x.tagName).trim().slice(0, 30).replace(/\s+/g, ' '), type: x.tagName === 'INPUT' && !/checkbox|radio|button|range|color/.test(x.type), x: b.left + b.width / 2, y: b.top + b.height / 2 };
    }, rnd());
    if (hit) { trail.push(hit.t); await p.mouse.click(hit.x, hit.y); if (hit.type) { await p.keyboard.type(WORDS[Math.floor(rnd() * WORDS.length)]); if (rnd() < 0.4) await p.keyboard.press('Enter'); } }
    if (rnd() < 0.15) await p.mouse.wheel(0, 400); if (rnd() < 0.1) await p.clock.fastForward(Math.floor(rnd() * 20000)); await wait(p, 50);
    const [t, wide] = await p.evaluate(() => [document.body.innerText, document.documentElement.scrollWidth > innerWidth + 1]); if (BAD.test(t)) say(`says ${t.match(BAD)[0]}`); if (wide) say('too wide'); if (!t.trim()) say('blank');
  }
  await out(); const save = await p.evaluate(() => localStorage.getItem('fitness_forge_v1') || ''); let s = null; try { s = JSON.parse(save); } catch { /* below */ } ok(s && !/"(undefined|NaN|\[object)/.test(save), `${seed}: the save is whole`);
  await p.reload(); await wait(p, 900); for (const g of pages) { await go(p, g); const t = await p.evaluate((x) => document.getElementById(`page-${x}`).innerText, g); ok(t.trim() && !BAD.test(t), `${seed}: ${g} after it all: ${BAD.exec(t)?.[0] || (t.trim() ? '' : 'blank')}`); }
  await p.context().close();
}
for (let i = 0; i < seeds.length; i += 2) await Promise.all(seeds.slice(i, i + 2).map((x) => walk(x).catch((e) => ok(false, `${x}: ${e.message.slice(0, 200)}`))));
await end('wander');
