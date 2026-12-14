# SkillSwap — Peer Skill Exchange & Time-Credit Platform

**Roll No: 2601040047**

SkillSwap is a peer-to-peer skill exchange web app where students book mentoring sessions and pay each other in time credits. Every member starts with 10 credits, and all balances reconcile directly from the credit ledger.

## Running Locally

```bash
npm install
npm start
```

Open `http://localhost:4173/`.

Run tests:

```bash
npm test
```

Optional Gemini AI mode (Layer B for Swap Guide):

```bash
GEMINI_API_KEY=your_key GEMINI_MODEL=gemini-2.5-flash npm start
```

If `GEMINI_API_KEY` is not set (or when running statically via `localStorage`), Swap Guide automatically uses the local rule-based assistant (Layer A).

## Completed Features

### Core SkillSwap Logic (`src/engine.js`, `src/seed.js`, `server.js`)
- Marketplace browsing with search, category nodes, level filter, and sorting.
- Booking rules: blocks own offers, taken/past slots, insufficient credits, >3 active bookings, and overlapping session times.
- Cancellation & 2-hour refund rule: 100% refund when cancelled ≥2 hours before start; 50% rounded down when <2 hours; reopens the time slot.
- Mentor Desk: create new offers with future slots and mark started sessions Completed to earn credits.
- Ratings (1–5 stars after completion, once per booking) and Top Mentors Leaderboard.
- Dual persistence: Node.js REST API (`data/db.json`) with automatic `localStorage` fallback (`skillswap_state_v1`).

### Phase 1 — Cyberpunk Theme in Palette (`styles.css`, `index.html`)
- CSS variables defined in `:root`: `--navy` (`#00105B`), `--panel` (`#111F6B`), `--indigo` (`#6061B6`), `--lavender` (`#C9B5E0`), `--cream` (`#FBF9EC`), plus status colours (`--success: #7EE2B0`, `--error: #FFB4AB`, `--warning: #FFD27A`) used strictly for messages and labelled status badges.
- Chamfered (`clip-path`) corners with `drop-shadow` wrappers, inner focus rings, perspective grid behind the hero, `"Chakra Petch"` headings/numbers, and `"IBM Plex Sans"` body text.
- `Roll No: 2601040047` clearly visible in the hero banner and pinned bottom-left badge.

### Phase 2 — Futuristic Motion (`src/vendor/motion.js`, `src/app.js`)
- **Skill Exchange Grid**: interactive SVG network in the Marketplace hero linking the central `SkillSwap` hub to every skill category node with open slot counts, link draw-in on load, travelling light pulses (paused when tab is hidden or hero is off-screen), and keyboard/click filtering synced with Marketplace controls; scrollable node row on mobile.
- **Credit Transfer Animations**: booking sends a token from the header balance into the session; cancelling returns only the refunded amount; completing sends the payout into the mentor's balance; blocked actions trigger a short horizontal shake.
- **Supporting Motion**: quick scan-line page wipe between tabs, subtle `<1s` hero title glitch on load, staggered offer cards, hologram light sweep on card hover, sliding nav indicator, spring booking modal with `✓` confirmation & booking ID, sliding toasts, balance count-up, newest ledger row highlight, smooth status changes, and a slow pulse ring on the Swap Guide button.
- Respects `prefers-reduced-motion: reduce` (turns off pulses, grid movement, glitch, token flight, scan-line, and count-up).

### Phase 3 — Swap Guide AI Help Assistant (`src/assistant.js`, `server.js`)
- Read-only floating bottom-right **Swap Guide** button and accessible chat drawer (full-screen sheet on mobile).
- Layer A (local, zero-dependency): reuses `src/engine.js` rules to explain credits, booking limits, the 2-hour refund rule, ratings, member balance/refund previews, block reasons, and offer recommendations, with quick navigation buttons.
- Layer B (optional server endpoint `POST /api/assistant`): calls Gemini using server-side `GEMINI_API_KEY` and `GEMINI_MODEL` with rate limiting, length limits, prompt-injection guardrails, and automatic fallback to Layer A.
- Plain-text message rendering (`textContent`), suggested question chips, typing indicator, and `Escape` to close.

## AI Tools Used
- Antigravity coding assistant for cyberpunk theme refactoring, Skill Exchange Grid SVG/Motion integration, Swap Guide Layer A/B implementation, and unit test verification.
- Optional Gemini API (`gemini-2.5-flash` default) via `/api/assistant` for natural-language Q&A when `GEMINI_API_KEY` is configured on the server.

## Known Issues / Notes
- When deployed as a purely static site (e.g., GitHub Pages), `server.js` is not running, so the app runs in `localStorage` mode and Swap Guide uses Layer A (local assistant) only.
- `tests/server.test.js` binds an ephemeral `127.0.0.1` port, which requires local network/socket permission if run inside a restricted sandbox.
