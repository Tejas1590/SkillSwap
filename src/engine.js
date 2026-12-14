// Core SkillSwap business logic — single source of truth for bookings,
// wallet reconciliation, cancellations, completions, ratings, and offers.

export const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
export const DURATIONS = [30, 60];
export const CATEGORIES = [
  'Programming',
  'Design',
  'Music',
  'Languages',
  'Data & Math',
  'Career & Writing',
];

export const MAX_ACTIVE_BOOKINGS = 3;
export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

function nextId(prefix, existingIds) {
  let max = 1000;
  for (const id of existingIds) {
    const match = String(id).match(/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > max) max = num;
    }
  }
  return `${prefix}-${max + 1}`;
}

export function getMemberBalance(state, memberId) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return 0;
  const ledgerSum = state.ledger
    .filter((entry) => entry.memberId === memberId)
    .reduce((sum, entry) => sum + entry.amount, 0);
  return member.startingCredits + ledgerSum;
}

export function getMemberLedger(state, memberId) {
  return state.ledger
    .filter((entry) => entry.memberId === memberId)
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function getOpenSlots(offer, now = Date.now()) {
  return (offer.slots || [])
    .filter((slot) => !slot.bookedByBookingId && new Date(slot.startTime).getTime() > now)
    .slice()
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
}

export function getOfferAverageRating(offer) {
  if (!offer.ratings || offer.ratings.length === 0) return 0;
  const sum = offer.ratings.reduce((acc, r) => acc + r.score, 0);
  return Math.round((sum / offer.ratings.length) * 10) / 10;
}

export function getActiveBookingsCount(state, memberId) {
  return state.bookings.filter(
    (b) => b.learnerId === memberId && b.status === 'Booked'
  ).length;
}

export function bookSession(state, { memberId, offerId, slotId }, now = Date.now()) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return { ok: false, error: 'Selected member was not found.' };

  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, error: 'Skill offer was not found.' };

  const slot = offer.slots.find((s) => s.id === slotId);
  if (!slot) return { ok: false, error: 'Selected time slot was not found.' };

  // Block 5: Cannot book own offer
  if (offer.mentorId === memberId) {
    return { ok: false, error: 'You cannot book your own skill offer.' };
  }

  // Block 2: Slot already taken or in the past
  if (slot.bookedByBookingId) {
    return { ok: false, error: 'Slot unavailable: this time slot is already booked.' };
  }

  const slotStartMs = new Date(slot.startTime).getTime();
  if (Number.isNaN(slotStartMs) || slotStartMs <= now) {
    return { ok: false, error: 'Slot unavailable: this time slot is in the past.' };
  }

  // Block 1: Insufficient credits
  const balance = getMemberBalance(state, memberId);
  if (balance < offer.creditCost) {
    return {
      ok: false,
      error: `Not enough credits: this session costs ${offer.creditCost} credits, but your balance is ${balance}.`,
    };
  }

  // Block 3: Max 3 active bookings
  const activeBookings = state.bookings.filter(
    (b) => b.learnerId === memberId && b.status === 'Booked'
  );
  if (activeBookings.length >= MAX_ACTIVE_BOOKINGS) {
    return {
      ok: false,
      error: `Booking limit reached: you already have ${MAX_ACTIVE_BOOKINGS} active bookings.`,
    };
  }

  // Block 4: Overlapping session time
  const slotEndMs = slotStartMs + offer.duration * 60 * 1000;
  const overlapping = activeBookings.find((b) => {
    const bStart = new Date(b.startTime).getTime();
    const bEnd = new Date(b.endTime).getTime();
    return slotStartMs < bEnd && bStart < slotEndMs;
  });
  if (overlapping) {
    return {
      ok: false,
      error: `Time conflict: this slot overlaps with your existing booking "${overlapping.skillTitle}" (${overlapping.id}).`,
    };
  }

  const bookingId = nextId(
    'BK',
    state.bookings.map((b) => b.id)
  );
  const ledgerId = nextId(
    'TX',
    state.ledger.map((l) => l.id)
  );

  const newBooking = {
    id: bookingId,
    offerId: offer.id,
    slotId: slot.id,
    learnerId: memberId,
    mentorId: offer.mentorId,
    skillTitle: offer.title,
    startTime: new Date(slotStartMs).toISOString(),
    endTime: new Date(slotEndMs).toISOString(),
    credits: offer.creditCost,
    status: 'Booked',
    createdAt: new Date(now).toISOString(),
    cancelledAt: null,
    completedAt: null,
    rating: null,
  };

  const newLedgerEntry = {
    id: ledgerId,
    memberId,
    type: 'booking',
    amount: -offer.creditCost,
    date: new Date(now).toISOString(),
    bookingId,
    description: `Booked "${offer.title}"`,
  };

  const nextState = {
    ...state,
    offers: state.offers.map((o) =>
      o.id === offer.id
        ? {
            ...o,
            slots: o.slots.map((s) =>
              s.id === slot.id ? { ...s, bookedByBookingId: bookingId } : s
            ),
          }
        : o
    ),
    bookings: [...state.bookings, newBooking],
    ledger: [...state.ledger, newLedgerEntry],
  };

  return { ok: true, state: nextState, booking: newBooking };
}

export function cancelBooking(state, { memberId, bookingId }, now = Date.now()) {
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) return { ok: false, error: 'Booking not found.' };
  if (booking.learnerId !== memberId) {
    return { ok: false, error: 'Only the learner who booked this session can cancel it.' };
  }
  if (booking.status !== 'Booked') {
    return {
      ok: false,
      error: `Cannot cancel: this session is already ${booking.status}.`,
    };
  }

  const startMs = new Date(booking.startTime).getTime();
  const msUntilStart = startMs - now;
  const isFullRefund = msUntilStart >= TWO_HOURS_MS;
  const refundAmount = isFullRefund
    ? booking.credits
    : Math.floor(booking.credits / 2);

  const ledgerId = nextId(
    'TX',
    state.ledger.map((l) => l.id)
  );

  const newLedgerEntry = {
    id: ledgerId,
    memberId,
    type: 'refund',
    amount: refundAmount,
    date: new Date(now).toISOString(),
    bookingId: booking.id,
    description: isFullRefund
      ? `Full refund (≥2h notice) for "${booking.skillTitle}"`
      : `50% refund (<2h notice) for "${booking.skillTitle}"`,
  };

  const nextState = {
    ...state,
    offers: state.offers.map((o) =>
      o.id === booking.offerId
        ? {
            ...o,
            slots: o.slots.map((s) =>
              s.id === booking.slotId ? { ...s, bookedByBookingId: null } : s
            ),
          }
        : o
    ),
    bookings: state.bookings.map((b) =>
      b.id === booking.id
        ? { ...b, status: 'Cancelled', cancelledAt: new Date(now).toISOString() }
        : b
    ),
    ledger: [...state.ledger, newLedgerEntry],
  };

  return { ok: true, state: nextState, refundAmount, isFullRefund };
}

export function completeBooking(state, { mentorId, bookingId }, now = Date.now()) {
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) return { ok: false, error: 'Booking not found.' };
  if (booking.mentorId !== mentorId) {
    return { ok: false, error: 'Only the mentor of this offer can mark it completed.' };
  }
  if (booking.status === 'Cancelled') {
    return { ok: false, error: 'Cannot complete a session that was cancelled.' };
  }
  if (booking.status === 'Completed') {
    return { ok: false, error: 'This session is already marked as completed.' };
  }

  const startMs = new Date(booking.startTime).getTime();
  if (now < startMs) {
    return {
      ok: false,
      error: 'Cannot mark as completed before the session start time.',
    };
  }

  const ledgerId = nextId(
    'TX',
    state.ledger.map((l) => l.id)
  );

  const newLedgerEntry = {
    id: ledgerId,
    memberId: mentorId,
    type: 'earning',
    amount: booking.credits,
    date: new Date(now).toISOString(),
    bookingId: booking.id,
    description: `Earned teaching "${booking.skillTitle}"`,
  };

  const nextState = {
    ...state,
    bookings: state.bookings.map((b) =>
      b.id === booking.id
        ? { ...b, status: 'Completed', completedAt: new Date(now).toISOString() }
        : b
    ),
    ledger: [...state.ledger, newLedgerEntry],
  };

  return { ok: true, state: nextState };
}

export function rateBooking(state, { memberId, bookingId, score }, now = Date.now()) {
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) return { ok: false, error: 'Booking not found.' };
  if (booking.learnerId !== memberId) {
    return { ok: false, error: 'Only the learner can rate this session.' };
  }
  if (booking.status !== 'Completed') {
    return { ok: false, error: 'You can only rate a session after it is completed.' };
  }
  if (booking.rating !== null && booking.rating !== undefined) {
    return { ok: false, error: 'You have already rated this session.' };
  }
  const numericScore = Number(score);
  if (!Number.isInteger(numericScore) || numericScore < 1 || numericScore > 5) {
    return { ok: false, error: 'Rating must be a whole number between 1 and 5.' };
  }

  const nextState = {
    ...state,
    bookings: state.bookings.map((b) =>
      b.id === booking.id ? { ...b, rating: numericScore } : b
    ),
    offers: state.offers.map((o) =>
      o.id === booking.offerId
        ? {
            ...o,
            ratings: [
              ...(o.ratings || []),
              {
                bookingId: booking.id,
                learnerId: memberId,
                score: numericScore,
                ratedAt: new Date(now).toISOString(),
              },
            ],
          }
        : o
    ),
  };

  return { ok: true, state: nextState };
}

export function createOffer(
  state,
  { mentorId, title, category, level, duration, creditCost, description, slotTimes },
  now = Date.now()
) {
  const member = state.members.find((m) => m.id === mentorId);
  if (!member) return { ok: false, error: 'Mentor member not found.' };

  const cleanTitle = (title || '').trim();
  if (cleanTitle.length < 3) {
    return { ok: false, error: 'Please enter a skill title (at least 3 characters).' };
  }

  if (!CATEGORIES.includes(category)) {
    return { ok: false, error: 'Please select a valid category.' };
  }

  if (!LEVELS.includes(level)) {
    return { ok: false, error: 'Please select a valid level (Beginner, Intermediate, or Advanced).' };
  }

  const numDuration = Number(duration);
  if (!DURATIONS.includes(numDuration)) {
    return { ok: false, error: 'Duration must be 30 or 60 minutes.' };
  }

  const numCost = Number(creditCost);
  if (!Number.isInteger(numCost) || numCost < 1 || numCost > 5) {
    return { ok: false, error: 'Credit cost must be a whole number between 1 and 5.' };
  }

  if (!Array.isArray(slotTimes) || slotTimes.length === 0) {
    return { ok: false, error: 'Please add at least one future time slot.' };
  }

  const parsedSlots = [];
  const seenTimes = new Set();
  for (const rawTime of slotTimes) {
    const ms = new Date(rawTime).getTime();
    if (Number.isNaN(ms)) {
      return { ok: false, error: 'One or more time slots have an invalid date/time.' };
    }
    if (ms <= now) {
      return { ok: false, error: 'All time slots must be in the future.' };
    }
    const iso = new Date(ms).toISOString();
    if (seenTimes.has(iso)) {
      return { ok: false, error: 'Duplicate time slots are not allowed.' };
    }
    seenTimes.add(iso);
    parsedSlots.push(iso);
  }

  const offerId = nextId(
    'OFF',
    state.offers.map((o) => o.id)
  );

  const slots = parsedSlots.map((iso, idx) => ({
    id: `${offerId}-S${idx + 1}`,
    startTime: iso,
    bookedByBookingId: null,
  }));

  const newOffer = {
    id: offerId,
    mentorId,
    title: cleanTitle,
    category,
    level,
    duration: numDuration,
    creditCost: numCost,
    description: (description || '').trim() || `Peer-led ${cleanTitle} session.`,
    slots,
    ratings: [],
  };

  return {
    ok: true,
    state: {
      ...state,
      offers: [newOffer, ...state.offers],
    },
    offer: newOffer,
  };
}

export function getRecommendedOffers(state, memberId, now = Date.now()) {
  const bookedOfferIds = new Set(
    state.bookings.filter((b) => b.learnerId === memberId).map((b) => b.offerId)
  );
  const preferredCategories = new Set(
    state.offers
      .filter((o) => bookedOfferIds.has(o.id))
      .map((o) => o.category)
  );

  if (preferredCategories.size === 0) return [];

  return state.offers
    .filter(
      (o) =>
        o.mentorId !== memberId &&
        !bookedOfferIds.has(o.id) &&
        preferredCategories.has(o.category) &&
        getOpenSlots(o, now).length > 0
    )
    .slice(0, 3);
}

export function getMentorLeaderboard(state) {
  const counts = {};
  const earned = {};
  for (const b of state.bookings) {
    if (b.status === 'Completed') {
      counts[b.mentorId] = (counts[b.mentorId] || 0) + 1;
      earned[b.mentorId] = (earned[b.mentorId] || 0) + b.credits;
    }
  }
  return state.members
    .map((m) => ({
      ...m,
      completedSessions: counts[m.id] || 0,
      creditsEarned: earned[m.id] || 0,
    }))
    .sort((a, b) => b.completedSessions - a.completedSessions || b.creditsEarned - a.creditsEarned);
}
