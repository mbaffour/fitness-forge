# Fitness Forge mobile and sharing audit

Base: public repository `mbaffour/fitness-forge`, commit `432868f`, reviewed December 10, 2026. Tested on synthetic records only. Browser touch emulation and localhost offline mode do not verify native iOS Home Screen installation, OS-level alerts, or a particular browser's storage eviction behavior.

| Priority | Workflow | Finding / action |
| --- | --- | --- |
| P0 | Upgrade or reinstall while logging | Old service worker activated immediately, navigated open windows, and removed unrelated origin caches. New worker waits for existing Forge windows to close, only cleans Forge-version caches, and rejects a release with an incomplete cached shell. |
| P0 | Safari → installed iPhone app | The Home Screen app may not carry over Safari's workout logs. Explain export in Safari and import after first online launch inside the installed app. See [Apple install steps](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios) and [WebKit storage notes](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/#web-apps). |
| P0 | Save when storage is blocked or full | Workout finish now commits the session, log, PRs, and plan progress together. Failed storage leaves the workout on screen, with an explicit retry and private recovery download instead of throwing out the draft. The recovery file is not an importable full backup. |
| P1 | Offline workouts | Test first online load, then relaunch offline; use locally available content. Videos, online imagery, and map tiles can require connectivity. Avoid promising fresh-browser first load offline. |
| P1 | Equipment busy mid-workout | Swap only the remaining sets from the current gym’s equipment list. Original logged reps and load are retained without applying the old exercise’s target weight to the replacement. |
| P1 | Share with friends | Quick-session share is initiated by the user and includes template/prescription only, not private weights, notes, profile, route, or logs. Works via the system share sheet or copy. No social accounts, cloud transfer, or automatic delivery. |
| P1 | Reminders | Settings exports an optional calendar file. The user reviews and imports the event; their calendar handles notification. No guaranteed lock-screen delivery from Forge's foreground timer. |
| P1 | Rest and resume | Rest uses a saved wall-clock deadline (or saved paused seconds). It reconciles after returning to the app; retest physical-device background behavior, with no guarantee of a lock-screen alert. |
| P1 | Private data on reset | Audit app-owned workout and route draft keys in the reset path. Document scope and independently verify that unrelated sites' browser data is never touched. |
| P2 | Exercise media | Accessible search, target-muscle diagrams and original cues are useful offline. Verify media ownership and attribution entry by entry before adding third-party clips. Add an explicit load action for external video and disclose maps. |
| P2 | Guided programs and social | Next: editable reusable templates, optional routine import with preview, and opt-in privacy-safe progress cards. A friend feed or sync server would need separate consent and data-control design. |

## Release check on a physical iPhone/iPad
1. Open in Safari, install to Home Screen with Open as Web App, start online once, and verify the icon reopens the same app.
2. Export synthetic Safari history and import from the installed app. Confirm expected sessions are present and no records are silently dropped.
3. In airplane mode, reopen, choose a routine, log a set, background/return, and finish. Verify history, including after a complete close and reopen.
4. On a test deployment check an update waiting in two open windows, a deliberately blocked save, and local calendar import before making any live claims.
5. Open a routine share sheet; inspect the preview before sharing. Ensure no personal data by default.
