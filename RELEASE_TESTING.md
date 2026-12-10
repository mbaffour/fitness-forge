# Fitness Forge release validation

December 10, 2026. Tested the local release candidate with synthetic data and a clean profile, not personal workout history.

| Test | Result |
| --- | --- |
| Page smoke sweep | All 25 pages opened at 320, 390 and 1,440 CSS px. No page exceptions or document-level horizontal overflow. This is a render smoke test, not feature coverage for each tab. |
| One-tap onboarding | Chromium and WebKit: skip goes straight to dashboard, reload stays quiet, optional walkthrough opens from Profile. |
| Equipment and catalog | 1,130 exercises, 18 new reviewed entries, 38 coached; aliases, equipment intersection, offline diagrams, custom creation/deletion and keyboard use. |
| Workout swaps | Chromium and WebKit: gym gear filter and busy-gear exclusion, cancel unchanged, two successive substitutions, warm-ups and original sets preserved, no old prescription weight copied, drafts reopen correctly. |
| Quick routines and saving | 390 px Chromium normal/offline: share payload excludes user history; draft and paused rest resume; elapsed rest uses a deadline; failed save preserves draft and exports recovery; retry logs exactly once. |
| Service worker | Incomplete install rejected; successful update waits while a window is open; app reopens offline on the new version and leaves unrelated caches untouched. |
| Backup transfer | iPhone-sized WebKit: export an actual test session, restore in separate browser storage, then reopen with the test origin unavailable. |
| Weekly goals and reminder | Weekly goal respects distinct days and time zones; correct local-date comparison; calendar download creates no external traffic; 40 date cases in four time zones. |
| Existing regressions | Project 500: 147 checks; activity tracker: 119 checks; 64 program templates, their workload diagrams, and video-player checks. |

A physical iPhone Home Screen installation, the native share sheet, notification delivery, and airplane-mode launch have not been verified. Third-party videos and live map tiles are not part of the offline guarantee. The installed-app backup migration should still be tried with a sample before moving real history.

### Workout heat map follow-up
- Rank & Awards shows twelve Monday–Sunday weeks of completed workouts, including the current partial week. Strength, cardio, HIIT and fitness tests count; mobility, check-ins and general activity are separate. The day total counts unique dates, and the shade shows number of sessions rather than effort or XP.
- Added date, empty state, multiple sessions, local timestamp, future date, touch, keyboard, and cached/offline regression checks (`tools/test-gamify-week.mjs` and `tools/test-heatmap-browser.mjs`). Onboarding and its preference storage are unchanged by this follow-up.
