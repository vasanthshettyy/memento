# Memento frontend

React + Vite client for Memento. See the [root README](../README.md) for setup, environment variables, and API details.

## Commands

```bash
npm install
npm run dev      # http://localhost:5173
npm run lint
npm test         # Node test runner
npm run build
npm run preview
```

## Environment

Copy `.env.example` to `.env`:

```text
VITE_API_URL=http://localhost:5000
```

## Source map

- `src/games/` — game components and shared option constants
- `src/pages/` — auth, hub, game page, lab log, methods
- `src/components/` — tactile controls and error boundary
- `src/utils/` — API base, device telemetry, seeded random
- `src/styles/` — design tokens and glass surfaces
