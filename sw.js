// FITNESS FORGE — Service Worker
// Cache-first strategy for full offline support

const CACHE = 'forge-v202';

// Demo loops and clips, kept as they are opened so a gym with no signal still
// shows the lifts you use. Not in the precache (about 40 MB in all) and not
// tied to a version: the files never change under one name.
const MEDIA = 'media-v1';
const MEDIA_MAX = 150;

const PRECACHE = [
  './',
  './index.html',
  './preview.html',
  './src/components/feature-gallery.js',
  './src/style.css',
  './src/programs-polish.css',
  './src/components/program-tools.js',
  './src/components/program-visuals.js',
  './src/components/movement-patterns.js',
  './src/data/exercises-coached.js',
  './src/components/program-coach.js',
  './src/data/programs-extra.js',
  './src/vendor/chart.umd.min.js',
  './src/vendor/archivo.woff2',
  './src/start.js',
  './src/main.js',
  './src/components/quiz.js',
  './src/components/icons.js',
  './src/data/options.js',
  './src/store.js',
  './src/components/onboarding.js',
  './src/components/pages.js',
  './src/components/settings.js',
  './src/components/train.js',
  './src/components/log.js',
  './src/components/challenges.js',
  './src/components/feat-own.js',
  './src/components/feats.js',
  './src/components/calisthenics.js',
  './src/components/modal.js',
  './src/components/exercise-video.js',
  './src/components/active-workout.js',
  './src/components/charts.js',
  './src/components/nutrition.js',
  './src/components/body-stats.js',
  './src/components/achievements.js',
  './src/components/fasting.js',
  './src/components/sleep.js',
  './src/components/activity.js',
  './src/components/analytics.js',
  './src/components/hiit.js',
  './src/components/interval-timer.js',
  './src/components/project500.js',
  './src/components/run-tracker.js',
  './src/engine/run-tracker.js',
  './src/engine/project500.js',
  './src/data/project500.js',
  './src/data/aft-standards.js',
  './src/components/overload-mode.js',
  './src/components/body-map.js',
  './src/components/stations.js',
  './src/components/programs.js',
  './src/components/equipment.js',
  './src/components/ui.js',
  './src/data/icons.js',
  './src/components/feedback.js',
  './src/components/library.js',
  './src/components/import-workouts.js',
  './src/engine/generator.js',
  './src/engine/overload.js',
  './src/engine/gamify.js',
  './src/engine/bmr.js',
  './src/engine/backup.js',
  './src/engine/health-import.js',
  './src/engine/recovery.js',
  './src/engine/ruck.js',
  './src/engine/zones.js',
  './src/components/ruck.js',
  './src/engine/session-fit.js',
  './src/engine/ladders.js',
  './src/engine/muscle-progress.js',
  './src/engine/working.js',
  './src/components/session-view.js',
  './src/components/photo-share.js',
  './src/components/vault.js',
  './src/components/when.js', './src/components/words.js',
  './src/components/photos.js',
  './src/components/my-plans.js',
  './src/components/coach.js',
  './src/components/share-center.js',
  './src/components/picker.js',
  './src/engine/find.js',
  './src/engine/games.js',
  './src/engine/stretch.js',
  './src/engine/graphs.js',
  './src/engine/lifts.js',
  './src/data/trails.js',
  './src/components/games.js',
  './src/components/arcade.js',
  './src/components/arcade-action.js',
  './src/components/arcade-boards.js',
  './src/components/arcade-puzzles.js',
  './src/components/arcade-words.js',
  './src/components/story.js',
  './src/components/mate.js', './src/components/people.js', './src/components/meet.js', './src/engine/meet.js',
  './src/components/search.js',
  './src/engine/arcade.js',
  './src/engine/arcade-action.js',
  './src/engine/arcade-run.js',
  './src/engine/arcade-boards.js',
  './src/engine/arcade-puzzles.js',
  './src/engine/arcade-words.js',
  './src/components/stretch.js',
  './src/components/history.js',
  './src/components/progress.js',
  './src/engine/coach.js',
  './src/data/coach-goals.js',
  './src/components/review.js',
  './src/components/fun.js',
  './src/engine/fun.js',
  './src/components/past.js',
  './src/components/hurts.js',
  './src/components/baby.js',
  './src/components/health.js',
  './src/components/heart.js',
  './src/engine/heart.js',
  './src/engine/fit.js',
  './src/components/cycle.js',
  './src/components/dawn.js',
  './src/components/habits.js',
  './src/components/seated.js',
  './src/components/calendar.js',
  './src/components/paper.js',
  './src/engine/past.js',
  './src/engine/hurts.js',
  './src/engine/baby.js',
  './src/engine/health.js',
  './src/engine/cycle.js',
  './src/engine/dawn.js',
  './src/engine/habits.js',
  './src/engine/seated.js',
  './src/engine/paper.js',
  './src/engine/read-workout.js',
  './src/engine/csv-workouts.js',
  './src/engine/plates.js',
  './src/engine/hiit.js',
  './src/engine/challenge.js',
  './src/engine/feats.js',
  './src/data/challenges.js',
  './src/engine/checkin.js',
  './src/engine/energy.js',
  './src/engine/ics.js',
  './src/engine/week-plan.js',
  './src/engine/review.js',
  './src/engine/share-link.js',
  './src/scenes/sunset.svg',
  './src/scenes/neon.svg',
  './src/scenes/volt.svg',
  './src/scenes/lagoon.svg',
  './src/scenes/pitch.svg',
  './src/scenes/arcade.svg',
  './src/scenes/sherbet.svg',
  './src/scenes/varsity.svg',
  './src/data/exercises.js',
  './src/data/exercises-library.js',
  './src/data/exercises-library-cues.js',
  './src/data/foods.js',
  './src/engine/foods.js',
  './src/data/exercise-gifs.js',
  './src/data/exercise-anim.js',
  './src/data/exercise-media.js',
  './src/data/medals.js',
  './src/data/photos.js',
  './src/data/exercise-videos.js',
  './src/data/exercises-wg.js',
  './src/data/exercise-meta.js',
  './src/data/exercises-wger.js',
  './src/data/body-model.js',
  './src/data/programs.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', evt => {
  evt.waitUntil(
    caches.open(CACHE).then(cache => {
      // Attempt to cache each file, ignore failures (e.g. CDN).
      //
      // `cache: 'reload'` is essential. GitHub Pages serves every file with
      // `Cache-Control: max-age=600`, and a plain cache.add() goes through the
      // browser's HTTP cache — so anyone who had opened the app in the ten
      // minutes before a deploy got the OLD files written into the NEW cache.
      // Cache-first then served that stale copy forever: v3.38 shipped, the
      // cache was named forge-v64, and the app still had no Forge Rank.
      return Promise.allSettled(PRECACHE.map(url => cache.add(new Request(url, { cache: 'reload' }))));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', evt => {
  const ready = (async () => {
    const keys = await caches.keys();
    // An older forge-vN cache means this is an UPGRADE, not a first install.
    const upgraded = keys.some(k => k.startsWith('forge-') && k !== CACHE);
    await Promise.all(keys.filter(k => k !== CACHE && k !== MEDIA && k !== PHOTOS).map(k => caches.delete(k)));
    await self.clients.claim();
    return upgraded;
  })();
  evt.waitUntil(ready);
  // Any page open right now is running the previous version's code. It is told,
  // and reloads when that costs the person nothing (main.js, "A NEW VERSION").
  // One that does not answer is older than this arrangement, and is reloaded
  // from here, or an update would only be seen on the second open.
  //
  // Deliberately OUTSIDE waitUntil: the reload's own request is answered by
  // this worker, which handles no fetches until activation has finished — so
  // awaiting navigate() inside waitUntil deadlocks and freezes the page.
  ready.then(async (upgraded) => {
    if (!upgraded) return;
    const wins = await self.clients.matchAll({ type: 'window' });
    wins.forEach(async (w) => {
      const ch = new MessageChannel();
      const heard = await new Promise((done) => {
        ch.port1.onmessage = () => done(true); setTimeout(() => done(false), 1500);
        w.postMessage({ type: 'forge-updated' }, [ch.port2]);
      });
      if (!heard) w.navigate(w.url).catch(() => {});
    });
  });
});

// The photographs in lists (free-exercise-db, public domain) and the drawings
// (workout-guide, CC BY-SA) are kept once seen, so a gym with no signal still has
// pictures. An <img> asks in a way whose answer cannot be stored; asked again
// with cors it can. Nothing else from another server is ever kept.
const PHOTOS = 'photos-v1', PHOTOS_MAX = 500;
async function photoResponse(req) {
  const cache = await caches.open(PHOTOS), had = await cache.match(req.url);
  if (had) return had;
  // Ten seconds, then the page draws something of its own. The photo still
  // comes in behind it and is there the next time.
  const got = _photo(req, cache);
  return Promise.race([got, new Promise((done) => setTimeout(() => done(Response.error()), 10000))]);
}
async function _photo(req, cache) {
  let res = null; try { res = await fetch(req.url, { mode: 'cors', credentials: 'omit' }); } catch { return fetch(req); }
  if (res.status !== 200) return res;
  const copy = res.clone();
  (async () => { await cache.put(req.url, copy); const keys = await cache.keys(); await Promise.all(keys.slice(0, Math.max(0, keys.length - PHOTOS_MAX)).map((k) => cache.delete(k))); })().catch(() => { /* storage full: it is shown anyway */ });
  return res;
}

// A <video> asks for byte ranges and Safari will not play a file served without
// them, so the whole file is stored once and each range is cut from it here.
// Asked for twice at once (a player does), it is fetched once.
const _coming = new Map();
async function mediaResponse(req) {
  const cache = await caches.open(MEDIA);
  const url = req.url.split('#')[0];
  let full = await cache.match(url);
  if (!full) {
    if (!_coming.has(url)) _coming.set(url, _media(url, cache).finally(() => _coming.delete(url)));
    full = (await _coming.get(url)).clone();
    if (full.status !== 200) return full;
  }
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!range) return full;
  const buf = await full.arrayBuffer();
  const start = +range[1], end = Math.min(range[2] ? +range[2] : buf.byteLength - 1, buf.byteLength - 1);
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${buf.byteLength}` } });
  return new Response(buf.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes',
    'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`, 'Content-Length': String(end - start + 1),
  } });
}

async function _media(url, cache) {
  const res = await fetch(url);
  if (res.status !== 200) return res;
  const buf = await res.arrayBuffer(), full = () => new Response(buf, { headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(buf.byteLength) } });
  try {
    await cache.put(url, full());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MEDIA_MAX)).map(k => cache.delete(k)));
  } catch { /* storage full: play it anyway */ }
  return full();
}

self.addEventListener('fetch', evt => {
  // Only handle GET requests
  if (evt.request.method !== 'GET') return;
  // Map tiles are left entirely to the browser: the OpenStreetMap tile policy
  // forbids offline copies, so this worker never caches or serves them.
  if (new URL(evt.request.url).hostname === 'tile.openstreetmap.org') return;
  if (/^https:\/\/raw\.githubusercontent\.com\/(yuhonas\/free-exercise-db|bryllim\/workout-guide)\//.test(evt.request.url)) {
    evt.respondWith(photoResponse(evt.request));
    return;
  }
  if (evt.request.url.startsWith(new URL('./media/', self.registration.scope).href) && /\.mp4($|[?#])/.test(evt.request.url)) {
    evt.respondWith(mediaResponse(evt.request));
    return;
  }

  evt.respondWith(
    caches.match(evt.request).then(cached => {
      if (cached) return cached;
      return fetch(evt.request).then(response => {
        if (!response || response.status !== 200 || response.type === 'opaque') {
          return response;
        }
        const clone = response.clone();
        caches.open(CACHE).then(cache => cache.put(evt.request, clone));
        return response;
      }).catch(() => {
        // Return offline fallback for navigation requests
        if (evt.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
      });
    })
  );
});
