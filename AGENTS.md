# Project
Smart Campus room availability checker with one visible room, fictional bookings and a fixed clock.

## Constraints
Preserve AC1 to AC6: reject invalid or past intervals, durations above 120 minutes, blocked rooms and overlaps. Allow touching endpoints. Never mutate bookings. Preserve desktop and mobile feedback.
Do not add login, database, saved bookings or unrelated features. The only server code allowed is the Vite dev/preview middleware in server/ for POST /api/explain.

## Explain availability (Practice 11)
The deterministic checker in src/lib/checkAvailability.ts is the only source of truth. The explanation feature may describe a result but must never decide availability or change bookings.
Send the model only roomLabel, startTime, endTime, isAvailable and reasonCode. Never send booking names, personal data or free user text.
Keep API keys in the server environment (EXPLAIN_API_KEY). Never import them in src or expose them through VITE_ variables.
Validate requests and model output in src/lib/explain/contract.ts. On timeout, error, missing key or rejected output, return the deterministic fallback.

## Structure
src/components contains the UI. src/lib contains booking logic and time helpers. src/lib/explain contains the explanation contract, prompt, mock model and browser request module. server contains the server-side adapter. tests contains executable Node regression tests.

## Engineering rules
Use pure functions and the smallest justified module boundary. Use at most two justified patterns. Do not add Strategy without multiple real policies, Adapter without multiple real formats, or unnecessary classes.
Keep public function signatures and existing messages stable. Never weaken existing assertions.

## Verification
Use Node 24 or later.
node --import ./tests/register.mjs --test --test-reporter=tap tests/improved.test.mjs tests/practice9.test.mjs tests/explain.test.mjs tests/duration_feedback.test.mjs
npm run lint
npm run typecheck
npm run build
Check the existing UI on desktop and at 390 pixels wide.
Report changed files, rationale, actual test counts and any unverified checks.
Explicitly read this file before editing; do not claim automatic loading.
