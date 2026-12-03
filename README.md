# Smart Campus Room Availability

One-room demo (Room 101, Engineering Block) with fictional bookings, a fixed 09:00 clock, no login and no database.
The deterministic checker in `src/lib/checkAvailability.ts` decides availability. The optional **Explain availability** button (from Practice 11) only describes that result through a mock model.

Practice 13 uses this project as the shared baseline for an issue → branch → pull request → review → merge workflow.

## Setup

Requirements: Node.js 24 or later and npm.

```bash
git clone <repository-url>
cd smart-campus-yelnur
npm ci
```

## Run

```bash
npm run dev            # development server
npm run build          # production build into dist/
npm run preview        # serve the built files
```

## Tests and checks

```bash
npm test               # booking rules, explanation feature and duration regression tests
npm run lint
npm run typecheck
npm run build
```

`npm test` uses the Node built-in test runner (`node --test`) with `tests/register.mjs`, which strips TypeScript types, so no extra test framework is needed.
The same four commands run in GitHub Actions (`.github/workflows/checks.yml`) for every push and pull request.

## Booking rules (acceptance criteria)

- AC1: the start time is later than the current time (09:00).
- AC2: the duration is more than 0 and at most 120 minutes.
- AC3: an interval that overlaps an existing booking is unavailable; touching endpoints are allowed.
- AC4: a blocked room is unavailable.
- AC5: the result is clear and existing bookings are never changed.
- AC6: invalid input shows understandable feedback.

## Repository rules

- Do not commit `node_modules/`, `dist/`, `.env` files, keys or logs (see `.gitignore`).
- Work on a branch, open a pull request into `main` and wait for a teammate's approval. Do not push directly to `main`.
