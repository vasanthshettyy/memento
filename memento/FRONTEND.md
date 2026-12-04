# Memento Frontend (`memento/`)

Simple guide to every folder and file in the React + Vite frontend.

---

## Root Files (`memento/`)
- `index.html` — The main HTML page; sets the page title and loads `/favicon.svg`.
- `package.json` — Lists dependencies (`react`, `recharts`, `lucide-react`) and scripts (`dev`, `build`, `lint`, `test`).
- `vite.config.js` — Vite bundler configuration.
- `eslint.config.js` — Code style and lint rules.
- `.env.example` — Example environment file (`VITE_API_URL` pointing to the backend).
- `public/favicon.svg` — The Memento logo shown in the browser tab.

---

## `src/` — Application Source

### Entry Files
- `src/main.jsx` — Mounts React into `#root` and loads global CSS (`tokens.css`, `glass.css`).
- `src/App.jsx` — Top-level router/state: checks who is logged in, merges guest runs on sign-in, and switches between `AuthGate`, `HomeHub`, and `GamePage`.

### `src/styles/` — Theme & Glass
- `tokens.css` — Color palette (obsidian-charcoal backgrounds, warm-ivory text, colorblind-safe accents) and fonts.
- `glass.css` — Frosted `.liquid-glass` card styling and cursor-tracking light sheen.

### `src/audio/` — Sound Effects
- `soundEngine.js` — Generates tap, chord, error, and pentatonic fish notes using the browser's Web Audio API (no MP3/WAV files).

### `src/utils/` — Helpers
- `api.js` — Exports `API_BASE` (`VITE_API_URL` or `http://localhost:5000`).
- `deviceTelemetry.js` — Silently detects screen refresh rate (`60Hz` / `90Hz` / `120Hz`) and input type (`mouse` / `touch`).
- `seededRandom.js` — Deterministic random number generator (`mulberry32`) and array shuffler (`shuffleWithSeed`).

### `src/components/` — Shared UI
- `TactileButton.jsx` & `.css` — Physical-press button (`4px` travel, sound + haptic tap, keyboard `Enter`/`Space` support).
- `ProfileModal.jsx` & `.css` — Frosted-glass modal to edit display name and leaderboard handle (Gmail avatar stays read-only).
- `ErrorBoundary.jsx` — Catches unexpected React render errors gracefully.

### `src/components/analytics/` — Charts & Leaderboards
- `analytics.css` — Shared styles for chart cards, pills, tooltips, and leaderboard tables.
- `GameTrendChart.jsx` — Recharts area chart of your completed runs with a shaded usual-range band.
- `CommunityDistributionChart.jsx` — Recharts community curve/bars with dashed lines for everyone's avg, your avg, and your best.
- `GameLeaderboard.jsx` — Top-N ranked table with `Mouse` / `Touch` toggle, your rank, and guest rank preview.

### `src/games/` — The 4 Games
- `gameConfig.js` — Shared mode lists, board sizes, and human-friendly labels (`formatModeLabel`).
- `NumberGrid.jsx` & `.css` — Schulte Classic Search & Memory Flip (`15`–`50` tiles, timer, Restart/Pause).
- `GlowFish.jsx` & `.css` — Bioluminescent underwater spatial memory game (`3` rounds per level, `3` strikes).
- `PairMatch.jsx` & `.css` — Memory card flip (`Shapes`, `Numbers`, `Letters` on `4×3`, `4×4`, `6×4` boards).
- `StroopTest.jsx` & `.css` — Color-word interference test (`Classic Mix` / `All Incongruent`, keyboard `[1]`–`[4]`).

### `src/pages/` — Screens
- `AuthGate.jsx` & `.css` — Login/Signup screen with animated `<canvas>` + SVG backdrop, email/password form, Google OAuth, and Guest mode.
- `HomeHub.jsx` & `.css` — Main dashboard with top nav (`Hub`, `Leaderboards`, `How It Works`), hardware pill, streak, and 4 game cards with **Details** flip.
- `GamePage.jsx` & `.css` — 66/34 workspace: top command bar, game stage on the left, and 2-card telemetry dock (Trend/Distribution + History/Leaderboard) on the right.
- `LeaderboardsPage.jsx` — Full-width ranked leaderboard + community distribution explorer.
- `MethodsPage.jsx` — **How It Works** page explaining all 4 games and fair-play rules.
- `LabLog.jsx` & `.css` — Standalone session history & trend viewer.

### `tests/`
- `seededRandom.test.js` — Unit tests for `mulberry32` and `shuffleWithSeed`.

