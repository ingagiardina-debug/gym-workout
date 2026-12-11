# LiftTrack — Gym Workout PWA

An offline-first Progressive Web App for tracking a fixed 5-day workout plan (Revision 07.2). Built with vanilla JS + IndexedDB — no build step, installable on Android via Chrome's "Add to Home Screen".

## Features

- **Guided workout mode** — every exercise shows target load, sets × reps, RIR, and technique cues from the prescription
- **Auto rest timer** — full-screen countdown (180s compounds / 150s isolation / 45–75s core), with skip, +30s, sound and vibration
- **Warm-up checklist** per session
- **History graphs** — max weight over time per exercise, plus weekly tonnage volume chart
- **Progression & deload reminders** — automatic suggestions based on your logged sessions (rep trends, load increases, declining max weight)
- **Dark / light / system theme**
- **Fully offline** — service worker caches all assets; data stored locally in IndexedDB

## Plan data

The workout plan lives in `data/plan.json` (parsed from the personal training manual, Revision 07.2). To update the plan, edit that file — the app reads it at startup.

## Local development

No build step needed. Serve the folder with any static server:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

## Deploy (GitHub Pages)

1. Push this folder to a GitHub repository.
2. In the repo settings → **Pages**, set the source to the `main` branch (root).
3. The app will be live at `https://<username>.github.io/<repo>/`.
4. On your phone, open that URL in Chrome → menu → **Add to Home Screen**.

## Structure

```
index.html          App shell (all screens)
manifest.json       PWA manifest
sw.js               Service worker (offline caching)
css/styles.css      Theme tokens + styles
js/db.js            IndexedDB data layer
js/plan.js          Plan loader & helpers
js/timer.js         Rest timer controller
js/charts.js        Canvas charts
v1.0
js/app.js           Main app controller
data/plan.json      Workout plan (Rev 07.2)
icons/              PWA icons
```
