import {
  CATEGORIES,
  DURATIONS,
  LEVELS,
  MAX_ACTIVE_BOOKINGS,
  TWO_HOURS_MS,
  bookSession,
  cancelBooking,
  completeBooking,
  createOffer,
  getActiveBookingsCount,
  getMemberBalance,
  getMemberLedger,
  getMentorLeaderboard,
  getOfferAverageRating,
  getOpenSlots,
  getRecommendedOffers,
  rateBooking,
} from './engine.js';
import { createSeedState } from './seed.js';

const STORAGE_KEY = 'skillswap_state_v1';
const THEME_KEY = 'skillswap_theme_v1';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.members) && Array.isArray(parsed.offers)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh seed if storage is corrupted
  }
  const fresh = createSeedState();
  saveState(fresh);
  return fresh;
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function initials(name) {
  return name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function defaultFutureDatetimeLocal(hoursAhead = 24) {
  const d = new Date(Date.now() + hoursAhead * 3600 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

let apiAvailable = false;

async function apiPost(path, body = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    return { ok: false, error: data.error || 'Request failed.' };
  }
  return { ok: true, ...data };
}

async function initBackendSync() {
  try {
    const health = await fetch('/api/health');
    if (!health.ok) return;
    const stateRes = await fetch('/api/state');
    if (!stateRes.ok) return;
    const data = await stateRes.json();
    if (data && data.state) {
      apiAvailable = true;
      appState = data.state;
      saveState(appState);
      render();
    }
  } catch {
    // Running statically (e.g., GitHub Pages) — stay in localStorage mode
  }
}

// Application UI state
let appState = loadState();
let activeTab = 'marketplace';
let alertMsg = null; // { type: 'success' | 'error', text: string }
let bookingModalOfferId = null;
let modalError = null;

// Marketplace filters
let filters = {
  search: '',
  category: 'All',
  level: 'All',
  sort: 'rating-desc',
};

// Mentor desk draft slots
let draftSlots = [defaultFutureDatetimeLocal(24), defaultFutureDatetimeLocal(48)];
let draftOfferForm = {
  title: '',
  category: CATEGORIES[0],
  level: LEVELS[0],
  duration: 60,
  creditCost: 2,
  description: '',
};

// Theme setup (defaults to Deep Space Sci-Fi HUD)
let currentTheme = localStorage.getItem(THEME_KEY) || 'dark';
document.documentElement.setAttribute('data-theme', currentTheme);

function formatCountdown(msUntil) {
  if (msUntil <= 0) return 'STARTED';
  const totalMins = Math.floor(msUntil / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `T-${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}

function setAlert(type, text) {
  alertMsg = { type, text };
}

function getMemberById(id) {
  return appState.members.find((m) => m.id === id);
}

function exportLedgerCsv(memberId) {
  const member = getMemberById(memberId);
  const ledger = getMemberLedger(appState, memberId);
  const rows = [
    ['Transaction ID', 'Date', 'Type', 'Amount', 'Booking ID', 'Description'],
    ...ledger.map((tx) => [
      tx.id,
      tx.date,
      tx.type,
      tx.amount,
      tx.bookingId || '',
      `"${(tx.description || '').replace(/"/g, '""')}"`,
    ]),
  ];
  const csv = rows.map((r) => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `skillswap-ledger-${member ? member.name.toLowerCase().replace(/\s+/g, '-') : memberId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function renderOfferCard(offer, now) {
  const mentor = getMemberById(offer.mentorId);
  const openSlots = getOpenSlots(offer, now);
  const isOwnOffer = offer.mentorId === appState.activeMemberId;
  const isFullyBooked = openSlots.length === 0;
  const avgRating = getOfferAverageRating(offer);
  const ratingLabel =
    offer.ratings.length > 0
      ? `★ ${avgRating.toFixed(1)} (${offer.ratings.length})`
      : '★ New';

  return `
    <article class="card">
      <div>
        <div class="card-header">
          <h3 class="card-title">${escapeHtml(offer.title)}</h3>
          <span class="cost-badge">${offer.creditCost} cr</span>
        </div>
        <p class="card-desc">${escapeHtml(offer.description)}</p>
        <div class="tags">
          <span class="tag">${escapeHtml(offer.category)}</span>
          <span class="tag tag-level-${offer.level}">${offer.level}</span>
          <span class="tag">${offer.duration} min</span>
          <span class="tag">${ratingLabel}</span>
          ${
            isFullyBooked
              ? `<span class="tag tag-booked">Fully Booked</span>`
              : `<span class="tag">${openSlots.length} open slot${openSlots.length === 1 ? '' : 's'}</span>`
          }
          ${isOwnOffer ? `<span class="tag">Your Offer</span>` : ''}
        </div>
      </div>
      <div class="card-meta">
        <div class="mentor-chip">
          <span class="avatar" style="background:${mentor?.avatarColor || '#4f46e5'}">
            ${initials(mentor?.name || 'M')}
          </span>
          <span>${escapeHtml(mentor?.name || 'Unknown')}</span>
        </div>
        ${
          isOwnOffer
            ? `<button class="btn btn-secondary btn-sm" disabled title="You cannot book your own offer">Your Offer</button>`
            : isFullyBooked
            ? `<button class="btn btn-secondary btn-sm" disabled>Fully Booked</button>`
            : `<button class="btn btn-primary btn-sm" data-action="open-book" data-offer-id="${offer.id}">Book Session</button>`
        }
      </div>
    </article>
  `;
}

function renderMarketplace(now) {
  const memberId = appState.activeMemberId;
  const recommended = getRecommendedOffers(appState, memberId, now);

  const q = filters.search.trim().toLowerCase();
  let filtered = appState.offers.filter((offer) => {
    const mentor = getMemberById(offer.mentorId);
    const matchesSearch =
      !q ||
      offer.title.toLowerCase().includes(q) ||
      (mentor && mentor.name.toLowerCase().includes(q));
    const matchesCategory =
      filters.category === 'All' || offer.category === filters.category;
    const matchesLevel = filters.level === 'All' || offer.level === filters.level;
    return matchesSearch && matchesCategory && matchesLevel;
  });

  filtered = filtered.slice().sort((a, b) => {
    if (filters.sort === 'cost-asc') return a.creditCost - b.creditCost;
    if (filters.sort === 'cost-desc') return b.creditCost - a.creditCost;
    if (filters.sort === 'slots-desc') {
      return getOpenSlots(b, now).length - getOpenSlots(a, now).length;
    }
    return getOfferAverageRating(b) - getOfferAverageRating(a);
  });

  const sectorCounts = CATEGORIES.map((cat) => ({
    cat,
    openCount: appState.offers.filter(
      (o) => o.category === cat && getOpenSlots(o, now).length > 0
    ).length,
  }));

  return `
    <section class="sector-pulse" aria-label="Skill sector telemetry">
      <span class="sector-pulse-title">Skill Sector Pulse</span>
      <div class="sector-chips">
        <button class="sector-chip ${filters.category === 'All' ? 'active' : ''}" data-action="pick-sector" data-sector="All">
          ALL (${appState.offers.length})
        </button>
        ${sectorCounts
          .map(
            (s) => `
          <button class="sector-chip ${filters.category === s.cat ? 'active' : ''}" data-action="pick-sector" data-sector="${s.cat}">
            ${escapeHtml(s.cat)} · ${s.openCount} open
          </button>
        `
          )
          .join('')}
      </div>
    </section>

    ${
      recommended.length > 0
        ? `
      <section class="rec-strip">
        <h3 class="section-heading">Neural Match // Recommended for You</h3>
        <div class="grid-cards">
          ${recommended.map((o) => renderOfferCard(o, now)).join('')}
        </div>
      </section>
    `
        : ''
    }

    <section class="filter-bar" aria-label="Marketplace filters">
      <div class="field">
        <label for="search-input">Search skill or mentor</label>
        <input id="search-input" class="input" type="search" placeholder="e.g. React, Figma, Priya..." value="${escapeHtml(filters.search)}" />
      </div>
      <div class="field">
        <label for="category-select">Category</label>
        <select id="category-select" class="select">
          <option value="All" ${filters.category === 'All' ? 'selected' : ''}>All Categories</option>
          ${CATEGORIES.map(
            (c) =>
              `<option value="${c}" ${filters.category === c ? 'selected' : ''}>${c}</option>`
          ).join('')}
        </select>
      </div>
      <div class="field">
        <label for="level-select">Level</label>
        <select id="level-select" class="select">
          <option value="All" ${filters.level === 'All' ? 'selected' : ''}>All Levels</option>
          ${LEVELS.map(
            (l) =>
              `<option value="${l}" ${filters.level === l ? 'selected' : ''}>${l}</option>`
          ).join('')}
        </select>
      </div>
      <div class="field">
        <label for="sort-select">Sort By</label>
        <select id="sort-select" class="select">
          <option value="rating-desc" ${filters.sort === 'rating-desc' ? 'selected' : ''}>Highest Rated</option>
          <option value="cost-asc" ${filters.sort === 'cost-asc' ? 'selected' : ''}>Credit Cost: Low to High</option>
          <option value="cost-desc" ${filters.sort === 'cost-desc' ? 'selected' : ''}>Credit Cost: High to Low</option>
          <option value="slots-desc" ${filters.sort === 'slots-desc' ? 'selected' : ''}>Most Open Slots</option>
        </select>
      </div>
    </section>

    ${
      filtered.length === 0
        ? `
      <div class="panel empty-state">
        <h3>No matching skill offers</h3>
        <p>Try clearing your search or changing the category and level filters.</p>
      </div>
    `
        : `
      <div class="grid-cards">
        ${filtered.map((o) => renderOfferCard(o, now)).join('')}
      </div>
    `
    }
  `;
}

function renderWallet() {
  const member = getMemberById(appState.activeMemberId);
  const balance = getMemberBalance(appState, member.id);
  const ledger = getMemberLedger(appState, member.id);
  const ledgerSum = ledger.reduce((s, e) => s + e.amount, 0);
  const totalEarned = ledger
    .filter((e) => e.type === 'earning')
    .reduce((s, e) => s + e.amount, 0);
  const totalSpent = ledger
    .filter((e) => e.type === 'booking')
    .reduce((s, e) => s + Math.abs(e.amount), 0);

  return `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-card-label">Current Balance</div>
        <div class="stat-card-value">${balance} cr</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-label">Starting Credits</div>
        <div class="stat-card-value">${member.startingCredits} cr</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-label">Earned Teaching</div>
        <div class="stat-card-value">+${totalEarned} cr</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-label">Spent Learning</div>
        <div class="stat-card-value">-${totalSpent} cr</div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">Credit Ledger — ${escapeHtml(member.name)}</h3>
          <small style="color:var(--text-muted)">
            Reconciliation: ${member.startingCredits} (starting) + (${ledgerSum >= 0 ? '+' : ''}${ledgerSum} ledger sum) = <strong>${balance} credits</strong>
          </small>
        </div>
        <button class="btn btn-secondary btn-sm" data-action="export-csv">Export CSV</button>
      </div>

      ${
        ledger.length === 0
          ? `
        <div class="empty-state">
          <h3>No transactions yet</h3>
          <p>Book a session or teach a skill to see your credit history here.</p>
        </div>
      `
          : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Description</th>
                <th>Session ID</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              ${ledger
                .map(
                  (tx) => `
                <tr>
                  <td>${formatDateTime(tx.date)}</td>
                  <td style="text-transform:capitalize;font-weight:600">${escapeHtml(tx.type)}</td>
                  <td>${escapeHtml(tx.description)}</td>
                  <td><code>${escapeHtml(tx.bookingId || '—')}</code></td>
                  <td class="${tx.amount >= 0 ? 'amount-pos' : 'amount-neg'}">
                    ${tx.amount >= 0 ? `+${tx.amount}` : tx.amount} cr
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;
}

function renderMySessions(now) {
  const memberId = appState.activeMemberId;
  const sessions = appState.bookings
    .filter((b) => b.learnerId === memberId)
    .slice()
    .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());

  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">My Learning Sessions</h3>
          <small style="color:var(--text-muted)">
            Active bookings: ${getActiveBookingsCount(appState, memberId)} / ${MAX_ACTIVE_BOOKINGS}. Cancel ≥2h before start for a 100% refund, or &lt;2h for a 50% refund (rounded down).
          </small>
        </div>
      </div>

      ${
        sessions.length === 0
          ? `
        <div class="empty-state">
          <h3>No sessions booked yet</h3>
          <p>Browse the Skill Marketplace to book your first peer session.</p>
        </div>
      `
          : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>Skill</th>
                <th>Mentor</th>
                <th>Scheduled Time</th>
                <th>Credits</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${sessions
                .map((b) => {
                  const mentor = getMemberById(b.mentorId);
                  const msUntil = new Date(b.startTime).getTime() - now;
                  const fullRefund = msUntil >= TWO_HOURS_MS;
                  const refundPreview = fullRefund ? b.credits : Math.floor(b.credits / 2);

                  let actionHtml = '—';
                  let countdownHtml = '';
                  if (b.status === 'Booked') {
                    countdownHtml = `
                      <div>
                        <span class="countdown-tag ${fullRefund ? 'countdown-safe' : 'countdown-warn'}">
                          ${formatCountdown(msUntil)} · ${fullRefund ? '100% REFUND SHIELD' : '50% DECAY PROTOCOL'}
                        </span>
                      </div>
                    `;
                    actionHtml = `
                      <button class="btn btn-danger btn-sm" data-action="cancel-booking" data-booking-id="${b.id}">
                        Cancel (${fullRefund ? 'Full' : '50%'}: ${refundPreview} cr)
                      </button>
                    `;
                  } else if (b.status === 'Completed') {
                    if (b.rating !== null && b.rating !== undefined) {
                      actionHtml = `<span style="font-weight:700;color:var(--warning)">Rated ★ ${b.rating}/5</span>`;
                    } else {
                      actionHtml = `
                        <div class="star-group" aria-label="Rate session 1 to 5">
                          ${[1, 2, 3, 4, 5]
                            .map(
                              (score) =>
                                `<button class="star-btn" data-action="rate-booking" data-booking-id="${b.id}" data-score="${score}" title="Rate ${score} star${score > 1 ? 's' : ''}">${score}★</button>`
                            )
                            .join('')}
                        </div>
                      `;
                    }
                  }

                  return `
                    <tr>
                      <td><code>${escapeHtml(b.id)}</code></td>
                      <td><strong>${escapeHtml(b.skillTitle)}</strong></td>
                      <td>${escapeHtml(mentor?.name || 'Unknown')}</td>
                      <td>${formatDateTime(b.startTime)}${countdownHtml}</td>
                      <td>${b.credits} cr</td>
                      <td><span class="status-badge status-${b.status}">${b.status}</span></td>
                      <td>${actionHtml}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;
}

function renderMentorDesk(now) {
  const mentorId = appState.activeMemberId;
  const incomingBookings = appState.bookings
    .filter((b) => b.mentorId === mentorId)
    .slice()
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  return `
    <div class="mentor-grid">
      <section class="panel">
        <div class="panel-header">
          <h3 class="panel-title">Create a Skill Offer</h3>
        </div>
        <form id="create-offer-form">
          <div class="field" style="margin-bottom:12px">
            <label for="offer-title">Skill Title</label>
            <input id="offer-title" class="input" type="text" placeholder="e.g. Intro to TypeScript Generics" value="${escapeHtml(draftOfferForm.title)}" required />
          </div>

          <div class="form-grid" style="margin-bottom:12px">
            <div class="field">
              <label for="offer-category">Category</label>
              <select id="offer-category" class="select">
                ${CATEGORIES.map(
                  (c) =>
                    `<option value="${c}" ${draftOfferForm.category === c ? 'selected' : ''}>${c}</option>`
                ).join('')}
              </select>
            </div>
            <div class="field">
              <label for="offer-level">Level</label>
              <select id="offer-level" class="select">
                ${LEVELS.map(
                  (l) =>
                    `<option value="${l}" ${draftOfferForm.level === l ? 'selected' : ''}>${l}</option>`
                ).join('')}
              </select>
            </div>
          </div>

          <div class="form-grid" style="margin-bottom:12px">
            <div class="field">
              <label for="offer-duration">Duration</label>
              <select id="offer-duration" class="select">
                ${DURATIONS.map(
                  (d) =>
                    `<option value="${d}" ${Number(draftOfferForm.duration) === d ? 'selected' : ''}>${d} minutes</option>`
                ).join('')}
              </select>
            </div>
            <div class="field">
              <label for="offer-cost">Credit Cost (1–5)</label>
              <input id="offer-cost" class="input" type="number" min="1" max="5" value="${draftOfferForm.creditCost}" required />
            </div>
          </div>

          <div class="field" style="margin-bottom:12px">
            <label for="offer-desc">Short Description</label>
            <textarea id="offer-desc" class="textarea" rows="2" placeholder="What will the learner walk away with?">${escapeHtml(draftOfferForm.description)}</textarea>
          </div>

          <div class="field" style="margin-bottom:14px">
            <label>Available Time Slots (next 7 days)</label>
            <div style="display:flex;gap:8px">
              <input id="new-slot-input" class="input" type="datetime-local" value="${defaultFutureDatetimeLocal(72)}" />
              <button type="button" class="btn btn-secondary" data-action="add-draft-slot">Add Slot</button>
            </div>
            <div class="slot-list">
              ${
                draftSlots.length === 0
                  ? `<small style="color:var(--danger)">No slots added yet. Add at least 1 future slot.</small>`
                  : draftSlots
                      .map(
                        (s, idx) => `
                  <div class="slot-item">
                    <span>${formatDateTime(s)}</span>
                    <button type="button" class="btn btn-danger btn-sm" data-action="remove-draft-slot" data-slot-idx="${idx}">Remove</button>
                  </div>
                `
                      )
                      .join('')
              }
            </div>
          </div>

          <button type="submit" class="btn btn-primary" style="width:100%">Publish Skill Offer</button>
        </form>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">Bookings on Your Offers</h3>
            <small style="color:var(--text-muted)">
              Sorted by start time. Mark a session Completed after its start time to receive credits.
            </small>
          </div>
        </div>

        ${
          incomingBookings.length === 0
            ? `
          <div class="empty-state">
            <h3>No bookings on your offers yet</h3>
            <p>When learners book your skill offers, they will appear here.</p>
          </div>
        `
            : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Learner</th>
                  <th>Start Time</th>
                  <th>Credits</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${incomingBookings
                  .map((b) => {
                    const learner = getMemberById(b.learnerId);
                    const hasStarted = now >= new Date(b.startTime).getTime();
                    return `
                      <tr>
                        <td>
                          <strong>${escapeHtml(b.skillTitle)}</strong><br/>
                          <code>${escapeHtml(b.id)}</code>
                        </td>
                        <td>${escapeHtml(learner?.name || 'Unknown')}</td>
                        <td>${formatDateTime(b.startTime)}${countdownHtml}</td>
                        <td>${b.credits} cr</td>
                        <td><span class="status-badge status-${b.status}">${b.status}</span></td>
                        <td>
                          ${
                            b.status === 'Booked'
                              ? `<button class="btn ${hasStarted ? 'btn-success' : 'btn-secondary'} btn-sm" data-action="complete-booking" data-booking-id="${b.id}">Mark Completed</button>`
                              : '—'
                          }
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        }
      </section>
    </div>
  `;
}

function renderLeaderboard() {
  const leaders = getMentorLeaderboard(appState);
  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">Top Mentors Leaderboard</h3>
          <small style="color:var(--text-muted)">Ranked by completed teaching sessions and time credits earned.</small>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Member</th>
              <th>Major</th>
              <th>Completed Sessions</th>
              <th>Credits Earned</th>
            </tr>
          </thead>
          <tbody>
            ${leaders
              .map(
                (m, i) => `
              <tr>
                <td><strong>#${i + 1}</strong></td>
                <td>
                  <div class="mentor-chip">
                    <span class="avatar" style="background:${m.avatarColor}">${initials(m.name)}</span>
                    <span>${escapeHtml(m.name)}</span>
                  </div>
                </td>
                <td>${escapeHtml(m.major)}</td>
                <td>${m.completedSessions}</td>
                <td><strong>${m.creditsEarned} cr</strong></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderBookingModal(now) {
  if (!bookingModalOfferId) return '';
  const offer = appState.offers.find((o) => o.id === bookingModalOfferId);
  if (!offer) return '';

  const mentor = getMemberById(offer.mentorId);
  const balance = getMemberBalance(appState, appState.activeMemberId);
  const activeCount = getActiveBookingsCount(appState, appState.activeMemberId);
  const futureSlots = (offer.slots || [])
    .filter((s) => new Date(s.startTime).getTime() > now)
    .slice()
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  return `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-header">
          <h3 id="modal-title" style="margin:0">${escapeHtml(offer.title)}</h3>
          <button class="alert-close" data-action="close-modal" aria-label="Close modal">&times;</button>
        </div>
        <p style="margin:0 0 12px;color:var(--text-muted);font-size:13px">
          Mentor: <strong>${escapeHtml(mentor?.name || 'Unknown')}</strong> • ${offer.duration} min • <strong>${offer.creditCost} credits</strong>
        </p>
        <p style="margin:0 0 14px;font-size:13px">
          Your Balance: <strong>${balance} cr</strong> • Active Bookings: <strong>${activeCount}/${MAX_ACTIVE_BOOKINGS}</strong>
        </p>

        ${
          modalError
            ? `<div class="alert alert-error" style="margin-bottom:12px"><span>${escapeHtml(modalError)}</span></div>`
            : ''
        }

        <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:8px">
          SELECT AN AVAILABLE TIME SLOT
        </div>
        ${
          futureSlots.length === 0
            ? `<p style="color:var(--text-muted)">No upcoming slots available.</p>`
            : futureSlots
                .map((slot) => {
                  const taken = Boolean(slot.bookedByBookingId);
                  return `
                    <div class="slot-option">
                      <span>${formatDateTime(slot.startTime)}</span>
                      ${
                        taken
                          ? `<span class="tag tag-booked">Already Booked</span>`
                          : `<button class="btn btn-primary btn-sm" data-action="confirm-book" data-offer-id="${offer.id}" data-slot-id="${slot.id}">Confirm (${offer.creditCost} cr)</button>`
                      }
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    </div>
  `;
}

function render() {
  const now = Date.now();
  const activeMember = getMemberById(appState.activeMemberId);
  const balance = getMemberBalance(appState, activeMember.id);
  const activeBookings = getActiveBookingsCount(appState, activeMember.id);
  const mentorPending = appState.bookings.filter(
    (b) => b.mentorId === activeMember.id && b.status === 'Booked'
  ).length;

  let contentHtml = '';
  if (activeTab === 'marketplace') contentHtml = renderMarketplace(now);
  else if (activeTab === 'wallet') contentHtml = renderWallet();
  else if (activeTab === 'sessions') contentHtml = renderMySessions(now);
  else if (activeTab === 'mentor') contentHtml = renderMentorDesk(now);
  else if (activeTab === 'leaderboard') contentHtml = renderLeaderboard();

  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const reactorPct = Math.min(1, Math.max(0, balance / 15));
  const dashOffset = circumference * (1 - reactorPct);

  const root = document.getElementById('app');
  root.innerHTML = `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand">
          <div class="brand-logo">S//</div>
          <div>
            <h1 class="brand-title">SkillSwap</h1>
            <p class="brand-sub">Chrono-Credit Peer Exchange HUD</p>
          </div>
        </div>

        <div class="member-controls">
          <div class="member-select-wrap">
            <label for="member-switcher">Operator:</label>
            <select id="member-switcher" class="member-select">
              ${appState.members
                .map(
                  (m) =>
                    `<option value="${m.id}" ${m.id === activeMember.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`
                )
                .join('')}
            </select>
          </div>
          <span class="pill ${apiAvailable ? 'pill-live' : 'pill-neutral'}" title="Data persistence mode">
            ${apiAvailable ? 'NODE: ONLINE' : 'LOCAL CACHE'}
          </span>
          <span class="pill" title="Current Wallet Balance">${balance} CR</span>
          <span class="pill pill-neutral" title="Active Learner Bookings">${activeBookings}/${MAX_ACTIVE_BOOKINGS} SLOTS</span>
          <button class="btn btn-secondary btn-sm" data-action="toggle-theme" title="Toggle HUD Theme">
            ${currentTheme === 'dark' ? 'Starlight' : 'Deep Space'}
          </button>
          <button class="btn btn-secondary btn-sm" data-action="reset-demo">Reset Core</button>
        </div>
      </div>

      <nav class="nav-bar" aria-label="Main modules">
        <div class="nav-inner">
          <button class="nav-tab ${activeTab === 'marketplace' ? 'active' : ''}" data-tab="marketplace">
            Marketplace <span class="nav-badge">${appState.offers.length}</span>
          </button>
          <button class="nav-tab ${activeTab === 'wallet' ? 'active' : ''}" data-tab="wallet">
            Credit Wallet <span class="nav-badge">${balance} cr</span>
          </button>
          <button class="nav-tab ${activeTab === 'sessions' ? 'active' : ''}" data-tab="sessions">
            My Sessions <span class="nav-badge">${activeBookings}</span>
          </button>
          <button class="nav-tab ${activeTab === 'mentor' ? 'active' : ''}" data-tab="mentor">
            Mentor Desk <span class="nav-badge">${mentorPending}</span>
          </button>
          <button class="nav-tab ${activeTab === 'leaderboard' ? 'active' : ''}" data-tab="leaderboard">
            Leaderboard
          </button>
        </div>
      </nav>
    </header>

    <main class="container">
      <section class="hero-banner">
        <div class="hero-left">
          <h2>Teach one hour. Learn one hour. Keep every credit honest.</h2>
          <p>Operator: <strong>${escapeHtml(activeMember.name)}</strong> (${escapeHtml(activeMember.major)}) · PWIOI ID: <strong>2601040047</strong></p>
        </div>
        <div class="hero-telemetry">
          <div class="reactor-wrap" title="Chrono-Credit Reserve Gauge">
            <svg class="reactor-ring" viewBox="0 0 54 54" aria-hidden="true">
              <circle class="reactor-bg" cx="27" cy="27" r="${radius}" />
              <circle class="reactor-arc" cx="27" cy="27" r="${radius}" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" />
            </svg>
            <div class="reactor-meta">
              <span class="reactor-val">${balance} CR</span>
              <span>RESERVE CORE</span>
            </div>
          </div>
          <div class="hero-stats">
            <div class="hero-stat">
              <span class="hero-stat-val">${appState.offers.length}</span>
              <span class="hero-stat-lbl">Offers</span>
            </div>
            <div class="hero-stat">
              <span class="hero-stat-val">${activeBookings}/${MAX_ACTIVE_BOOKINGS}</span>
              <span class="hero-stat-lbl">Active</span>
            </div>
            <div class="hero-stat">
              <span class="hero-stat-val">${appState.bookings.filter((b) => b.status === 'Completed').length}</span>
              <span class="hero-stat-lbl">Completed</span>
            </div>
          </div>
        </div>
      </section>

      ${
        alertMsg
          ? `
        <div class="alert alert-${alertMsg.type}" role="status">
          <span>${escapeHtml(alertMsg.text)}</span>
          <button class="alert-close" data-action="dismiss-alert" aria-label="Dismiss">&times;</button>
        </div>
      `
          : ''
      }

      ${contentHtml}
    </main>

    ${renderBookingModal(now)}
  `;
}

// Event Delegation
document.addEventListener('click', async (e) => {
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) {
    activeTab = tabBtn.dataset.tab;
    alertMsg = null;
    render();
    return;
  }

  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) {
    if (e.target.id === 'modal-backdrop') {
      bookingModalOfferId = null;
      modalError = null;
      render();
    }
    return;
  }

  const action = actionEl.dataset.action;
  const now = Date.now();

  if (action === 'dismiss-alert') {
    alertMsg = null;
    render();
  } else if (action === 'toggle-theme') {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);
    localStorage.setItem(THEME_KEY, currentTheme);
    render();
  } else if (action === 'reset-demo') {
    if (apiAvailable) {
      const res = await apiPost('/api/reset');
      if (res.ok) {
        appState = res.state;
        saveState(appState);
      }
    } else {
      appState = createSeedState();
      saveState(appState);
    }
    bookingModalOfferId = null;
    modalError = null;
    setAlert('success', 'Demo data has been reset to its initial state.');
    render();
  } else if (action === 'open-book') {
    bookingModalOfferId = actionEl.dataset.offerId;
    modalError = null;
    render();
  } else if (action === 'close-modal') {
    bookingModalOfferId = null;
    modalError = null;
    render();
  } else if (action === 'confirm-book') {
    const payload = {
      memberId: appState.activeMemberId,
      offerId: actionEl.dataset.offerId,
      slotId: actionEl.dataset.slotId,
    };
    const res = apiAvailable
      ? await apiPost('/api/bookings', payload)
      : bookSession(appState, payload, now);
    if (res.ok) {
      appState = res.state;
      saveState(appState);
      bookingModalOfferId = null;
      modalError = null;
      const newBal = getMemberBalance(appState, appState.activeMemberId);
      setAlert(
        'success',
        `Booking confirmed! ID: ${res.booking.id} — ${res.booking.credits} credits deducted. New balance: ${newBal} credits.`
      );
    } else {
      modalError = res.error;
      setAlert('error', res.error);
    }
    render();
  } else if (action === 'cancel-booking') {
    const bookingId = actionEl.dataset.bookingId;
    const res = apiAvailable
      ? await apiPost(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
          memberId: appState.activeMemberId,
        })
      : cancelBooking(appState, { memberId: appState.activeMemberId, bookingId }, now);
    if (res.ok) {
      appState = res.state;
      saveState(appState);
      setAlert(
        'success',
        `Session cancelled. ${res.isFullRefund ? 'Full' : '50%'} refund of ${res.refundAmount} credit(s) added to your wallet and the slot is open again.`
      );
    } else {
      setAlert('error', res.error);
    }
    render();
  } else if (action === 'rate-booking') {
    const bookingId = actionEl.dataset.bookingId;
    const score = Number(actionEl.dataset.score);
    const res = apiAvailable
      ? await apiPost(`/api/bookings/${encodeURIComponent(bookingId)}/rate`, {
          memberId: appState.activeMemberId,
          score,
        })
      : rateBooking(
          appState,
          { memberId: appState.activeMemberId, bookingId, score },
          now
        );
    if (res.ok) {
      appState = res.state;
      saveState(appState);
      setAlert('success', `Thank you! Your ${score}-star rating has been recorded.`);
    } else {
      setAlert('error', res.error);
    }
    render();
  } else if (action === 'complete-booking') {
    const bookingId = actionEl.dataset.bookingId;
    const res = apiAvailable
      ? await apiPost(`/api/bookings/${encodeURIComponent(bookingId)}/complete`, {
          mentorId: appState.activeMemberId,
        })
      : completeBooking(appState, { mentorId: appState.activeMemberId, bookingId }, now);
    if (res.ok) {
      appState = res.state;
      saveState(appState);
      setAlert('success', 'Session marked Completed! Credits have been transferred to your wallet.');
    } else {
      setAlert('error', res.error);
    }
    render();
  } else if (action === 'add-draft-slot') {
    const input = document.getElementById('new-slot-input');
    if (input && input.value) {
      draftSlots = [...draftSlots, input.value];
      render();
    }
  } else if (action === 'remove-draft-slot') {
    const idx = Number(actionEl.dataset.slotIdx);
    draftSlots = draftSlots.filter((_, i) => i !== idx);
    render();
  } else if (action === 'pick-sector') {
    filters.category = actionEl.dataset.sector || 'All';
    render();
  } else if (action === 'export-csv') {
    exportLedgerCsv(appState.activeMemberId);
    setAlert('success', 'Ledger exported as CSV.');
    render();
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'member-switcher') {
    const memberId = e.target.value;
    if (apiAvailable) {
      const res = await apiPost('/api/active-member', { memberId });
      if (res.ok) appState = res.state;
    } else {
      appState = { ...appState, activeMemberId: memberId };
    }
    saveState(appState);
    bookingModalOfferId = null;
    modalError = null;
    alertMsg = null;
    render();
  } else if (e.target.id === 'category-select') {
    filters.category = e.target.value;
    render();
  } else if (e.target.id === 'level-select') {
    filters.level = e.target.value;
    render();
  } else if (e.target.id === 'sort-select') {
    filters.sort = e.target.value;
    render();
  } else if (e.target.id === 'offer-category') {
    draftOfferForm.category = e.target.value;
  } else if (e.target.id === 'offer-level') {
    draftOfferForm.level = e.target.value;
  } else if (e.target.id === 'offer-duration') {
    draftOfferForm.duration = Number(e.target.value);
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'search-input') {
    filters.search = e.target.value;
    const cursorPos = e.target.selectionStart;
    render();
    const el = document.getElementById('search-input');
    if (el) {
      el.focus();
      el.setSelectionRange(cursorPos, cursorPos);
    }
  } else if (e.target.id === 'offer-title') {
    draftOfferForm.title = e.target.value;
  } else if (e.target.id === 'offer-cost') {
    draftOfferForm.creditCost = e.target.value;
  } else if (e.target.id === 'offer-desc') {
    draftOfferForm.description = e.target.value;
  }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id === 'create-offer-form') {
    e.preventDefault();
    const payload = {
      mentorId: appState.activeMemberId,
      title: draftOfferForm.title,
      category: draftOfferForm.category,
      level: draftOfferForm.level,
      duration: draftOfferForm.duration,
      creditCost: draftOfferForm.creditCost,
      description: draftOfferForm.description,
      slotTimes: draftSlots,
    };
    const res = apiAvailable
      ? await apiPost('/api/offers', payload)
      : createOffer(appState, payload, Date.now());
    if (res.ok) {
      appState = res.state;
      saveState(appState);
      draftOfferForm = {
        title: '',
        category: CATEGORIES[0],
        level: LEVELS[0],
        duration: 60,
        creditCost: 2,
        description: '',
      };
      draftSlots = [defaultFutureDatetimeLocal(24), defaultFutureDatetimeLocal(48)];
      setAlert('success', `Skill offer "${res.offer.title}" published to the Marketplace!`);
    } else {
      setAlert('error', res.error);
    }
    render();
  }
});

// Initial render + detect backend if running via `node server.js`
render();
initBackendSync();
