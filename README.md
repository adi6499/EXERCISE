# FitMate

A personal fitness companion for home workouts — smart workouts that fit the time you have,
a recovery check-in before you train, and simple progress tracking.
**Works offline. No account. Your data never leaves your device.**

---

## What it does

| Area | Highlights |
|---|---|
| **Today** | Today's workout, recovery status, this week's activity, weight & waist, steps & skipping, streaks, goals, recent activity |
| **Recovery check-in** | Energy, sleep, fatigue, muscle soreness, joint pain (+ warning signs), illness symptoms. Fever, chills, chest pain, breathlessness, dizziness, stomach illness or unexplained intense pain **block strenuous training**. Joint pain is never trained through — exercises that load that joint are left out. Recommends a medical check for persistent or severe symptoms. The readiness score is a training guide, not a diagnosis. |
| **Workout builder** | 10 / 15 / 20 / 30 / 45 minutes · beginner / intermediate / advanced · full body, upper, lower, core, cardio, mobility · bodyweight-only and low-impact modes · warm-up, main block and cool-down · shuffle, replace, add, remove, reorder, edit sets / reps / time / rest / weight · save as a routine |
| **Progressive overload** | Adds reps or time when you hit every target, adds a set at the top of the range, adds 1 kg to loaded moves at 12+ reps, suggests the harder variation when mastered, holds back after a maximal effort (RPE 9–10) or on a lighter recovery day |
| **Live workout** | One exercise at a time, animated demonstration, step-by-step instructions, rep counter, set timer (with "switch sides" cue), DONE button, rest timer (+15 s / skip), skip set, skip exercise, replace exercise, pause / resume, keeps the screen on, sounds & vibration, survives refresh or closing the app, keyboard shortcuts on desktop |
| **Summary** | Duration, sets, reps, volume, estimated calories, new personal records, effort rating (feeds progression), notes |
| **Exercise library** | 119 exercises in 10 categories with difficulty, equipment, instructions, form tips, target muscles, safety notes, alternatives, easier/harder versions, favourites, search and filters |
| **Mind** | 7 guided breathing techniques (Calming Sigh, Box, Coherent, 4-7-8, Long Exhale, Belly, Alternate Nostril) with an animated breathing circle, soft rising/falling tones, vibration and optional spoken cues (device voice, offline) · Quiet Timer meditation with bells · guided Body Scan · Progressive Muscle Relaxation · 5-4-3-2-1 Grounding · Sleep Wind-Down · **Calm Sounds** made live on the device (no audio files): *Slow Drift* — original music on the published "Weightless" study recipe (pulse slowing 60 → 50 bpm, sustained chords, no repeating melody), Ocean Waves, Soft Rain, Brown Noise and Deep Rest binaural tones, with sleep timer and volume · mood check-ins with feelings & what's affecting you · "Three good things" gratitude journal · mindful-minutes goal, calm streak, how-you-feel-before-vs-after insights |
| **Progress** | Weight & waist trend charts with 7-day average and target line, body measurements, steps and skipping charts, weekly and monthly comparisons, personal records |
| **Calendar** | Month view with workouts, partial workouts, recovery days, rest days and skipped days; weekly summaries; full history |
| **Goals** | Target weight & waist, workouts per week, daily steps & skipping, level, usual length & focus, bodyweight / low-impact, equipment you own |
| **Data** | JSON backup & restore (validated, shows a preview, skips damaged entries), CSV export for spreadsheets, clear all data (with confirmation) |
| **App** | Installable PWA, full offline use after the first visit, dark (default) and light themes, metric or imperial units |

Logged **recovery days count toward your weekly goal**, so resting when you need it never breaks your streak.

---

## Run it on your computer

You need **Node.js 20 or newer** (free, from <https://nodejs.org> — choose the "LTS" installer).

Open a terminal in this folder (`Downloads\FITMATE`) and run these one at a time:

```powershell
npm install
```

```powershell
npm run dev
```

Then open **http://localhost:5190** in your browser.

To try it on your phone while your computer runs it, both must be on the same Wi-Fi.
Run `npm run dev -- --host`, then open the "Network" address it prints on your phone.
(Offline mode and "install" need the built version below, served over HTTPS or localhost.)

## Build the finished app

```powershell
npm run build
```

This creates the `dist` folder — the complete app (about 1.3 MB). Preview it exactly as users will get it:

```powershell
npm run preview
```

…and open **http://localhost:5191**.

### Put it online (free)

`dist` is a plain static website: upload it to any static host — Netlify Drop
(drag the `dist` folder onto <https://app.netlify.com/drop>), Vercel, Cloudflare Pages, Firebase Hosting
or GitHub Pages. No server or database is needed. HTTPS is required for installing and offline use
(all of those hosts give you HTTPS automatically). The app uses relative paths and `#` links,
so it also works from a sub-folder.

### Install on a phone

* **Android (Chrome):** open the site → menu ⋮ → **Install app** (or tap the Install button in FitMate → Settings).
* **iPhone / iPad (Safari):** open the site → **Share** → **Add to Home Screen**.

After the first visit everything — including all 119 exercises — works with no internet.

---

## Checks

```powershell
npm run check
```

Runs the TypeScript check, 49 unit tests (workout engine, progression, recovery safety rules,
streaks & summaries, catalog integrity, breathing timing, calm stats, backup validation and full
IndexedDB backup → restore round trips) and the production build.

Individual commands: `npm run typecheck`, `npm test`, `npm run build`.
`npm run icons` regenerates the app icons from `public/logo.svg`.

---

## How it is built

* **React 19 + TypeScript + Vite 8**, **Tailwind CSS 4**, **React Router 7** (hash routing)
* **Dexie 4** (IndexedDB) for all data, **Recharts 3** for charts, **Lucide** icons
* **vite-plugin-pwa** (Workbox) for the manifest, service worker and offline cache
* System fonts only (SF Pro on Apple devices, Segoe UI on Windows, Roboto on Android) — nothing loaded from the internet

```
src/
  data/       types.ts (all data models) · exercises.ts (119-exercise catalog) · mind.ts (breathing & relaxation content)
              poses.ts (animated demonstrations: keyframes + inverse kinematics) · catalog.ts (lookups, labels, search)
  engine/     workout.ts (generator, progression, replacement, routines)
              recovery.ts (readiness score + safety rules) · stats.ts (streaks, summaries, records, trends)
              backup.ts (export, validation, restore, CSV) · engine.test.ts
  db/         db.ts (IndexedDB schema & defaults) · repo.ts (all reads/writes) · workoutFlow.ts (start / finish)
  hooks/      data.ts (live queries) · app.ts (theme, toasts, PWA, online state)
  components/ ui.tsx (design system) · Figure.tsx · Layout.tsx · LogSheet.tsx · exercise.tsx · charts.tsx · RecoveryView.tsx
  pages/      Today · CheckIn · Train · Live · Session · Library · RoutineEditor · Progress · Calendar · Goals · Settings · Mind · Calm
```

### Works on every screen

* **Phones:** bottom tab bar, bottom sheets, thumb-reach buttons (44 px+), notch and home-bar safe areas,
  16 px inputs (no zoom on iPhone), number keyboards for numbers, the live workout fits one screen.
* **Phones sideways:** the live workout switches to two columns.
* **Tablets:** icon side rail, two-column layouts, live workout side by side.
* **Desktops:** full sidebar, multi-column dashboard, centred dialogs, keyboard shortcuts in the live workout
  (Space = done / skip rest, P = pause, ↑ ↓ = reps).
* Respects **reduce motion** and **reduce transparency**, keyboard focus is always visible, and every
  icon-only button has a label for screen readers.

### Data & privacy

All data lives in the browser's IndexedDB on that device. FitMate asks the browser to keep it
("persistent storage"), but clearing site data or uninstalling the browser removes it —
**download a backup** (Settings → Your data) regularly or before changing phones.

---

*FitMate gives general fitness guidance, not medical advice. Check with a doctor before starting if you
have a health condition, are pregnant, or are returning from injury.*
