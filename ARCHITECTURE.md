# Memento — System Architecture

Memento is a full-stack cognitive baseline web app built with **React + Vite** (`memento/`) and **Node.js + Express + MongoDB** (`server/`).

---

## 1. High-Level Overview

```mermaid
flowchart LR
  User["Browser (React + Vite)"] -->|Signed httpOnly Cookies + JSON| API["Express API (server/)"]
  API -->|Mongoose| DB["MongoDB Atlas (Users, Sessions, Records)"]
  User -->|Google OAuth 2.0| Google["Google Accounts"]
  Google -->|Callback Code| API
```

- **Frontend (`memento/`):** Runs in React 19 + Vite, uses Recharts for analytics, Lucide for icons, and a zero-asset Web Audio API synthesizer (`soundEngine.js`) for tactile sound feedback.
- **Backend (`server/`):** Express 4 REST API with Zod request validation, signed `httpOnly` cookie authentication (`cookie-parser`), and Mongoose schemas on MongoDB Atlas.

---

## 2. Folder Structure

```text
project1/
├── ARCHITECTURE.md
├── memento/                         # Frontend (React + Vite)
│   ├── public/favicon.svg           # Custom Memento SVG mark
│   └── src/
│       ├── audio/soundEngine.js     # Web Audio API synth (pentatonic notes, tap, error)
│       ├── components/
│       │   ├── TactileButton.jsx    # 4px physical press button (pointerdown + keyboard)
│       │   ├── ProfileModal.jsx     # Frosted-glass modal (name + handle editor)
│       │   └── analytics/
│       │       ├── GameTrendChart.jsx
│       │       ├── CommunityDistributionChart.jsx
│       │       └── GameLeaderboard.jsx
│       ├── games/
│       │   ├── gameConfig.js        # Shared modes, sizes, and display labels
│       │   ├── NumberGrid.jsx       # Schulte Classic Search + Memory Flip
│       │   ├── GlowFish.jsx         # Corsi spatial span (3 rounds/level, 3 strikes)
│       │   ├── PairMatch.jsx        # Memory card flip (Shapes, Numbers, Letters)
│       │   └── StroopTest.jsx       # Color-word interference (unranked)
│       ├── pages/
│       │   ├── AuthGate.jsx         # Login/Signup + Google OAuth + Guest mode
│       │   ├── HomeHub.jsx          # 2x2 game grid + Details card flip + top nav
│       │   ├── GamePage.jsx         # 66/34 workspace (stage + 2-card telemetry dock)
│       │   ├── LeaderboardsPage.jsx # Global ranked explorer + distribution
│       │   └── MethodsPage.jsx      # "How It Works" guide & fair-play rules
│       ├── styles/
│       │   ├── tokens.css           # Obsidian-charcoal & Okabe-Ito color tokens
│       │   └── glass.css            # Liquid Glass surfaces & Trial Chamber fallback
│       └── utils/
│           ├── api.js               # API_BASE configuration
│           ├── deviceTelemetry.js   # Silent 60/90/120Hz & mouse/touch detection
│           └── seededRandom.js      # Deterministic Mulberry32 PRNG
└── server/                          # Backend (Node.js + Express + Mongoose)
    ├── index.js                     # Express app, security headers, health, shutdown
    ├── seed.js                      # Demo user & session seeder (writes users.md)
    ├── models/
    │   ├── User.js                  # Accounts, public handle, streak, guestIds
    │   ├── Session.js               # Raw run logs, deviceContext, validity, TTL
    │   └── Record.js                # Pre-aggregated best score per (userId, boardKey)
    ├── routes/
    │   ├── auth.js                  # Google OAuth, email signup/login, guest, profile
    │   ├── sessions.js              # /start, /:id/finish, /summary, /history
    │   ├── leaderboards.js          # Ranked Top-N pages + myEntry + guestPreview
    │   └── benchmarks.js            # Percentiles & 14-bin community distributions
    └── utils/
        └── sessionValidator.js      # Zod schemas & server-side scoring rules
```

---

## 3. Authentication & Guest-to-Account Sync

Memento uses **signed `httpOnly` cookies** (`cookie-parser` with HMAC-SHA256) instead of client-readable tokens:

1. **`memento_token` (Signed `httpOnly`):** Stores the authenticated `userId` for 30 days. Cannot be read or forged by browser JavaScript.
2. **`memento_guest` (Signed `httpOnly`):** Stores a `guest_<uuid>` ID so unauthenticated visitors can play immediately. Guest sessions auto-expire after **14 days** via a MongoDB TTL index (`guestExpiresAt`).
3. **Auto-Merge (`POST /api/auth/merge-guest`):** If a user plays as a Guest first and later signs in (Google OAuth or Email/Password), `App.jsx` automatically calls `/merge-guest` to move all their guest `Session` records onto their `User` account.
4. **Public Handles:** Every user gets a public handle (`FirstName#4HEX`, editable in `ProfileModal`) so leaderboards never expose emails.

---

## 4. Database Models (MongoDB)

| Collection | Purpose | Key Fields & Indexes |
| --- | --- | --- |
| **Users** (`User.js`) | Player accounts | `googleId`, `email` (unique sparse), `passwordHash` (`scrypt`), `name`, `handle` (unique sparse), `avatar` (Google photo), `guestIds`, `streak` |
| **Sessions** (`Session.js`) | Every game attempt | `userId`, `guestId`, `gameType`, `mode`, `boardKey`, `deviceContext` (`inputType`, `refreshRateHz`), `status`, `score`, `validity` (`valid`, `reasons`), `metrics`, `trials`, `guestExpiresAt` (14d TTL) |
| **Records** (`Record.js`) | Fast leaderboard lookup | `userId`, `boardKey`, `bestScore`, `bestSessionId`, `achievedAt`, `runs` — unique `(userId, boardKey)` + ascending/descending score indexes |

---

## 5. Tamper-Resistant Game Flow (`/start` → `/finish`)

Ranked games (`number_grid`, `glow_fish`, `pair_match`) never trust a client-submitted final score:

```mermaid
sequenceDiagram
  participant UI as GamePage / Game
  participant API as Express (/api/sessions)
  participant DB as MongoDB

  UI->>API: POST /start (gameType, mode, deviceContext)
  API->>DB: Abort old "started" runs; create Session (serverStartedAt)
  API-->>UI: 201 { sessionId, boardKey }
  Note over UI: Player plays in place (raw tap events recorded)
  UI->>API: POST /:id/finish (paused, tabBlurred, events[])
  API->>API: Zod validate + check timestamps, min floors, wall-clock bounds
  API->>DB: Atomic update Session + pipeline upsert Record (if valid)
  API-->>UI: { status, score, validity, metrics }
  UI->>UI: Refresh Trend, Distribution, History & Leaderboard
```

- **Why `boardKey` matters:** Scores are partitioned by `gameType|mode|inputType|protocolVersion|s1.0` so **Mouse** and **Touch** players never compete on the same leaderboard.
- **Unranked runs:** Pausing, switching browser tabs (`tabBlurred`), or playing **Stroop Test** saves the run to your personal history with `validity.valid = false` so it never enters `Record` or leaderboards.

---

## 6. The 4 Cognitive Tasks

| Game | Modes & Variations | Primary Metric | Ranked? |
| --- | --- | --- | --- |
| **Number Grid** | `Classic Search` & `Memory Flip` (`15`, `25`, `40`, `50` tiles) | Total time (ms, lower is better) | Yes |
| **Glow Fish** | `Forward` & `Reverse` (`3` rounds/level, `3` strikes, spans `3–9`) | Max reliable span (higher is better) | Yes |
| **Pair Match** | `Shapes`, `Numbers`, `Letters` (`4×3`, `4×4`, `6×4` boards) | Total moves (lower is better) | Yes |
| **Stroop Test** | `Classic Mix` & `All Incongruent` (`15`, `25`, `40` trials) | Mean RT, accuracy, interference ms | No (personal stats) |

---

## 7. Analytics & Distribution Pipeline

- **Attempt Trend (`GameTrendChart.jsx`):** Plots your completed runs for the active `(gameType, mode, inputType)` with a shaded **Personal Noise Band** (`mean ± 1 SD` when `>= 3` runs) and clickable data points that highlight the matching row in **Recent History**.
- **Score Distribution (`GET /api/benchmarks/distribution`):**
  - Requires `>= 5` valid community runs (`readyForCurve`) to draw the 14-bin density area chart (or discrete `3–9` bars for Glow Fish).
  - Overlays 3 vertical dashed lines: **Community avg**, **Your avg**, and **Your best**.
  - Unlocks `"Top X%"` percentile badges only when `n >= 30` (`readyForPercentile`).

