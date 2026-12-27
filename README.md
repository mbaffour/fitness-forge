# 🔥 Fitness Forge

A personalized fitness web app for everyone — from beginners to advanced athletes.

## Features

- **Onboarding Quiz** → Answer 7 questions, get a fully generated 12–16 week program (or one-tap Skip setup)
- **Manual Builder** → Design your own weekly split and get exercises generated to match
- **My plans** → Build your own week exercise by exercise, or make any program yours; send a workout or plan as a link
- **Check-ins** → Say how a workout went and the next one gets a set more or fewer; an easier week is offered when lifts drop
- **Live Workout Logger** → Set-by-set logging with edit/delete, warm-up sets, **supersets**, per-side & time-based logging, a plate calculator, a rest timer, and mid-session add/remove exercises. Screen stays awake; optional local rest-timer notifications
- **Exercise Library** → 1,100+ exercises with demos and steps, what to do instead when a machine is taken, and your own exercises
- **Full body, Body map, Stations, Calisthenics, HIIT & Games**: other ways to train, for the equipment you have
- **Strength Analytics** → Weekly training-volume trend, estimated-1RM progression, PR timeline, and a muscle map (Balance / Fatigue / Strength)
- **Progress** → Strength benchmarks, a GitHub-style training-consistency heatmap, and per-lift charts
- **In review** → Any month or year added up, with a picture to share
- **Progress photos** → Side by side over time, kept only on your device
- **Recovery & nutrition** → Nutrition, fasting, sleep, activity & body-stats tracking with a weekly report card
- **Import** → Bring your history in from **Strong, Hevy, FitNotes or Fitbod** (CSV), and carry on with the same workouts as a plan
- **Units** → Full kg / lbs support (inputs convert correctly; data stored canonically)
- **Installable PWA** → Add to home screen, fully offline, 16 themes
- **Your data** → One-tap backup, a copy of each of the last seven days on the device, and restore
- **Settings** → per-log CSV export, reset, redo quiz, replay tour

## What gets personalized

Every program adapts to:
- **Goal** — Muscle building, fat loss, strength, general fitness, athletic performance
- **Level** — Beginner / Intermediate / Advanced (exercises and rep schemes change)
- **Equipment** — Full gym, dumbbells only, bodyweight, or home gym
- **Days per week** — 3 / 4 / 5 / 6 days (split structure changes entirely)
- **Cardio preference** — None, light, moderate, or heavy
- **Bodyweight** — Used for relative strength benchmarks

## Deploy to GitHub Pages (free)

1. Create a new GitHub repository (e.g. `fitness-forge`)
2. Push all files to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/YOUR_USERNAME/fitness-forge.git
   git push -u origin main
   ```
3. Go to your repo → **Settings → Pages**
4. Set source: **Deploy from branch → main → / (root)**
5. Your app is live at: `https://YOUR_USERNAME.github.io/fitness-forge`

## Tech stack

- Vanilla JS (ES modules) — **zero build step, zero dependencies**, no server, no accounts
- CSS custom properties (design tokens + 16 themes)
- Archivo (SIL OFL 1.1), bundled in `src/vendor/`
- Chart.js (vendored locally for offline use)
- localStorage for all persistence; service worker for offline

## File structure

```
fitness-forge/
├── index.html
├── README.md
└── src/
    ├── main.js                  # App boot, shell, routing
    ├── store.js                 # State + localStorage
    ├── style.css                # Full design system
    ├── data/
    │   └── exercises.js         # Exercise database (60+ exercises)
    ├── engine/
    │   └── generator.js         # Program generation logic
    └── components/
        ├── onboarding.js        # Quiz + manual builder
        └── pages.js             # All page renderers
```

## Privacy

All data is stored in your browser's localStorage. Nothing is ever sent to a server.

## Credits

- **Exercise data & images** — [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense / public domain).
- **Exercise animations**: [Open Exercises Dataset](https://github.com/laurentwu/open-exercises-dataset) by Laurent Wu (CC BY 4.0), in `media/loops/`
- **Exercise clips**: [wger](https://wger.de) contributors (CC BY-SA 4.0), in `media/clips/`
- **Older drawings and GIFs** (loaded at runtime, where the above have no match): [workout-guide](https://github.com/bryllim/workout-guide) (CC BY-SA 4.0) and © [Gym visual](https://gymvisual.com/) via [exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset). Full details in [ATTRIBUTION.md](ATTRIBUTION.md)
- **Feature inspiration** — several workout-logging features (supersets, warm-up sets, time-based logging, muscle map, cross-app import) were inspired by the open-source [openGym](https://gitlab.com/DuarteSantos8/opengym) project. Fitness Forge is an independent, clean-room implementation in vanilla JS and shares **no code** with openGym; it remains MIT-licensed.
