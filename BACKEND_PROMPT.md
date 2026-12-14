# SkillSwap Backend Prompt

Build a lightweight, zero-dependency Node.js REST API backend for **SkillSwap** (Peer Skill Exchange & Time-Credit Platform) that shares the exact business logic in `src/engine.js` and `src/seed.js`, persists state to disk (`data/db.json`), and serves the frontend static files.

## Requirements

1. **Runtime & Persistence**
   - Use Node.js (`node:http`, `node:fs`, `node:path`) with ES Modules and zero external npm dependencies.
   - Persist application state in `data/db.json` (auto-created from `createSeedState()` on first boot).
   - Provide `package.json` with `"type": "module"` and `"start": "node server.js"`, `"test": "node --test tests/*.test.js"`.

2. **REST API Endpoints**
   - `GET /api/health` — Returns `{ ok: true, storage: 'file' }`.
   - `GET /api/state` — Returns the full persisted state (`members`, `offers`, `bookings`, `ledger`, `activeMemberId`).
   - `POST /api/active-member` — Updates `activeMemberId` (`{ memberId }`).
   - `POST /api/offers` — Creates a new skill offer via `createOffer(...)`, persists, and returns `201` with `{ state, offer }` (or `400` with `{ error }`).
   - `POST /api/bookings` — Books a slot via `bookSession(...)`, enforces all 5 booking blocks, persists, and returns `201` with `{ state, booking }` (or `400` with `{ error }`).
   - `POST /api/bookings/:id/cancel` — Cancels a booking via `cancelBooking(...)` (2-hour refund rule), persists, and returns `{ state, refundAmount, isFullRefund }`.
   - `POST /api/bookings/:id/complete` — Marks a booking completed via `completeBooking(...)` (post-start time check, credits mentor), persists, and returns `{ state }`.
   - `POST /api/bookings/:id/rate` — Rates a completed booking once (1–5) via `rateBooking(...)`, persists, and returns `{ state }`.
   - `POST /api/reset` — Resets `data/db.json` to a fresh `createSeedState()`, returns `{ state }`.

3. **Static File Serving & CORS**
   - Serve `index.html`, `styles.css`, and `src/*` cleanly with proper MIME types.
   - Support JSON request/response bodies and handle invalid JSON or unknown routes with `400`/`404` JSON errors.

4. **Frontend Integration**
   - Detect `/api/health` on startup: when running against `server.js`, sync all mutations to the backend API; when hosted statically (e.g., GitHub Pages), automatically fall back to `localStorage`.

5. **Testing**
   - Add automated HTTP integration tests in `tests/server.test.js` verifying health, state loading, booking, cancellation, completion, rating, offer creation, reset, and disk persistence.
