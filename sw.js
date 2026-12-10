// FITNESS FORGE — Service Worker
// Cache-first strategy for full offline support

const CACHE = 'forge-v76';

const PRECACHE = [
  './',
  './index.html',
  './preview.html',
  './src/components/feature-gallery.js',
  './src/style.css',
  './src/programs-polish.css',
  './src/forge-heatmap.css',
  './src/components/program-art.js',
  './src/components/program-tools.js',
  './src/components/program-visuals.js',
  './src/components/movement-patterns.js',
  './src/data/exercises-coached.js',
  './src/components/program-coach.js',
  './src/data/programs-extra.js',
  './src/vendor/chart.umd.min.js',
  './src/main.js',
  './src/store.js',
  './src/components/onboarding.js',
  './src/components/pages.js',
  './src/components/freestyle.js',
  './src/components/calisthenics.js',
  './src/components/modal.js',
  './src/components/exercise-video.js',
  './src/components/active-workout.js',
  './src/components/charts.js',
  './src/components/nutrition.js',
  './src/components/body-stats.js',
  './src/components/achievements.js',
  './src/components/cardio-log.js',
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
  './src/components/feedback.js',
  './src/components/library.js',
  './src/components/import-workouts.js',
  './src/engine/generator.js',
  './src/engine/overload.js',
  './src/engine/gamify.js',
  './src/engine/training-reminder.js',
  './src/engine/bmr.js',
  './src/data/exercises.js',
  './src/data/exercises-library.js',
  './src/data/exercise-gifs.js',
  './src/data/exercise-anim.js',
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
  // A missing core module makes the new version unusable offline. Keep any
  // existing version running rather than announcing a partially cached update.
  evt.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      // Bypass the origin HTTP cache so the shell and modules come from this deploy.
      await cache.addAll(PRECACHE.map(url => new Request(url, { cache: 'reload' })));
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
    // Do not skipWaiting. Updates wait until the existing Forge windows close,
    // so another tab or a service-worker update cannot reload a live workout.
  })());
});

self.addEventListener('activate', evt => {
  evt.waitUntil((async () => {
    const keys = await caches.keys();
    // GitHub Pages apps share an origin. Leave all other caches alone.
    await Promise.all(keys.filter(k => /^forge-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', evt => {
  const url = new URL(evt.request.url);
  // Only handle files within this app. Music/videos and map tiles can have
  // separate providers and cache policies; leave them to the browser.
  if (evt.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;

  evt.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(evt.request);
    if (cached) return cached;
    try {
      const response = await fetch(evt.request);
      if (response.ok && response.status === 200 && response.type !== 'opaque') {
        try { await cache.put(evt.request, response.clone()); } catch { /* caching must not block loading */ }
      }
      return response;
    } catch {
      if (evt.request.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});
