# Memento

A cognitive baseline lab with three short browser tasks:

- **Number Grid** — visual search and recall
- **Glow Fish** — spatial sequence memory
- **Pair Match** — card matching

Sessions log tap timing, input type, refresh rate, and run validity so personal trends stay comparable across devices. Guest runs work without an account; email/password and Google sign-in are supported.

## Structure

```text
memento/          React + Vite frontend
  src/games/      NumberGrid, GlowFish, PairMatch
  src/pages/      AuthGate, HomeHub, GamePage, LabLog, MethodsPage
  src/utils/      API base, telemetry, seeded RNG
server/           Express + Mongoose API
  routes/         auth, sessions, benchmarks
  models/         User, Session
```

## Prerequisites

- Node.js 20+
- MongoDB (local or Atlas)

## Setup

Install both apps:

```bash
cd server && npm install
cd ../memento && npm install
```

Create environment files from the examples:

```bash
cp server/.env.example server/.env
cp memento/.env.example memento/.env
```

Set `MONGODB_URI` and `JWT_SECRET` in `server/.env`. Google sign-in also needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## Run

Start the API:

```bash
cd server
npm run dev
```

Start the frontend in a second terminal:

```bash
cd memento
npm run dev
```

The frontend runs at `http://localhost:5173` and calls `http://localhost:5000` by default. Override with `VITE_API_URL` in `memento/.env`.

## Checks

```bash
cd memento
npm run lint
npm test
npm run build
```

The server is checked for syntax in CI with `node --check`.

## API

- `GET /api/health`
- `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/guest`
- `GET /api/auth/google`, `GET /api/auth/google/callback`
- `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/merge-guest`
- `POST /api/sessions`, `GET /api/sessions/summary`, `GET /api/sessions/history`
- `GET /api/benchmarks`

## Notes

- Tab-blurred runs are stored as `invalid_tab_blur` and excluded from trends and benchmarks.
- Percentiles are only published once a mode has at least 30 completed runs.
- This is a personal baseline tool, not a diagnostic or IQ test.
