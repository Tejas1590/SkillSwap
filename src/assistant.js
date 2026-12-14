import {
  CATEGORIES,
  LEVELS,
  MAX_ACTIVE_BOOKINGS,
  TWO_HOURS_MS,
  getActiveBookingsCount,
  getMemberBalance,
  getOfferAverageRating,
  getOpenSlots,
} from './engine.js';

function formatTime(iso) {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function computeCancelRefundPreview(booking, now = Date.now()) {
  const startMs = new Date(booking.startTime).getTime();
  const msUntilStart = startMs - now;
  const isFullRefund = msUntilStart >= TWO_HOURS_MS;
  const refundAmount = isFullRefund
    ? booking.credits
    : Math.floor(booking.credits / 2);
  return {
    isFullRefund,
    refundAmount,
    msUntilStart,
  };
}

export function explainOfferBlockReason(state, memberId, offer, now = Date.now()) {
  if (!offer) return 'That skill offer could not be found.';
  if (offer.mentorId === memberId) {
    return `You cannot book "${offer.title}" because you are the mentor of this offer.`;
  }

  const openSlots = getOpenSlots(offer, now);
  if (openSlots.length === 0) {
    return `"${offer.title}" is currently Fully Booked (no open future slots remaining).`;
  }

  const balance = getMemberBalance(state, memberId);
  if (balance < offer.creditCost) {
    return `Not enough credits for "${offer.title}": it costs ${offer.creditCost} credits, and your current balance is ${balance} credits.`;
  }

  const activeBookings = state.bookings.filter(
    (b) => b.learnerId === memberId && b.status === 'Booked'
  );
  if (activeBookings.length >= MAX_ACTIVE_BOOKINGS) {
    return `Booking limit reached: you already have ${activeBookings.length}/${MAX_ACTIVE_BOOKINGS} active bookings. Cancel or complete one before booking "${offer.title}".`;
  }

  // Check if all open slots overlap with existing active bookings
  const nonOverlapping = openSlots.filter((slot) => {
    const slotStartMs = new Date(slot.startTime).getTime();
    const slotEndMs = slotStartMs + offer.duration * 60 * 1000;
    return !activeBookings.some((b) => {
      const bStart = new Date(b.startTime).getTime();
      const bEnd = new Date(b.endTime).getTime();
      return slotStartMs < bEnd && bStart < slotEndMs;
    });
  });

  if (nonOverlapping.length === 0) {
    return `Time conflict: every open slot for "${offer.title}" overlaps with one of your existing active bookings.`;
  }

  return `"${offer.title}" is available to book for ${offer.creditCost} credits (${nonOverlapping.length} compatible open slot${nonOverlapping.length === 1 ? '' : 's'}).`;
}

export function answerLocally(question, state, now = Date.now()) {
  const q = String(question || '').trim().toLowerCase();
  const member = state.members.find((m) => m.id === state.activeMemberId) || state.members[0];
  const balance = getMemberBalance(state, member.id);
  const activeBookings = state.bookings.filter(
    (b) => b.learnerId === member.id && b.status === 'Booked'
  );

  if (!q) {
    return {
      text: `Hi ${member.name}! Ask me about your balance, cancellation refunds, why a booking is blocked, or skill recommendations.`,
      actions: [{ label: 'Browse Marketplace', type: 'tab', target: 'marketplace' }],
    };
  }

  // 1. Refund / Cancel question
  if (q.includes('refund') || q.includes('cancel') || q.includes('2-hour') || q.includes('2 hour')) {
    if (activeBookings.length === 0) {
      return {
        text: `Cancellation rule: cancel at least 2 hours before start for a 100% refund, or under 2 hours for a 50% refund (rounded down).\n\n${member.name} currently has no active bookings to cancel.`,
        actions: [{ label: 'Open My Sessions', type: 'tab', target: 'sessions' }],
      };
    }

    const lines = activeBookings.map((b) => {
      const { isFullRefund, refundAmount } = computeCancelRefundPreview(b, now);
      return `• ${b.skillTitle} (${b.id}, ${formatTime(b.startTime)}): ${isFullRefund ? 'Full 100% refund' : '50% refund (<2h)'} = ${refundAmount} cr`;
    });

    return {
      text: `Cancellation rule: ≥2h before start gives a 100% refund; <2h gives 50% rounded down.\n\nIf ${member.name} cancelled now:\n${lines.join('\n')}`,
      actions: [{ label: 'Manage in My Sessions', type: 'tab', target: 'sessions' }],
    };
  }

  // 2. Balance / Wallet / Upcoming sessions
  if (
    q.includes('balance') ||
    q.includes('wallet') ||
    q.includes('how many credits') ||
    q.includes('my credits') ||
    q.includes('upcoming') ||
    q.includes('my sessions')
  ) {
    const upcomingLines =
      activeBookings.length === 0
        ? 'No upcoming booked sessions.'
        : activeBookings
            .map((b) => `• ${b.skillTitle} (${formatTime(b.startTime)}, ${b.credits} cr)`)
            .join('\n');

    return {
      text: `${member.name}'s current balance is ${balance} credits (${activeBookings.length}/${MAX_ACTIVE_BOOKINGS} active bookings).\n\nUpcoming sessions:\n${upcomingLines}`,
      actions: [
        { label: 'View Credit Wallet', type: 'tab', target: 'wallet' },
        { label: 'View My Sessions', type: 'tab', target: 'sessions' },
      ],
    };
  }

  // 3. Why is a booking blocked / can't book
  if (
    q.includes('block') ||
    q.includes("can't book") ||
    q.includes('cannot book') ||
    q.includes('why') ||
    q.includes('limit') ||
    q.includes('overlap')
  ) {
    // Check if user mentioned a specific offer title
    const matchedOffer = state.offers.find((o) =>
      q.includes(o.title.toLowerCase()) ||
      o.title
        .toLowerCase()
        .split(/\s+/)
        .some((word) => word.length > 3 && q.includes(word))
    );

    if (matchedOffer) {
      const reason = explainOfferBlockReason(state, member.id, matchedOffer, now);
      return {
        text: reason,
        actions: [
          { label: `Open ${matchedOffer.title.slice(0, 24)}`, type: 'offer', target: matchedOffer.id },
        ],
      };
    }

    const blocks = [];
    if (activeBookings.length >= MAX_ACTIVE_BOOKINGS) {
      blocks.push(`You are at the ${MAX_ACTIVE_BOOKINGS}-booking active limit.`);
    }
    if (balance === 0) {
      blocks.push('Your balance is 0 credits — teach a session in Mentor Desk to earn more.');
    }
    const rulesSummary =
      'Bookings are blocked when: (1) insufficient credits, (2) slot is taken or in the past, (3) you already have 3 active bookings, (4) the slot overlaps an existing booking, or (5) it is your own offer.';

    return {
      text: blocks.length > 0 ? `${blocks.join(' ')}\n\n${rulesSummary}` : `${rulesSummary}\n\n${member.name} has ${balance} credits and ${activeBookings.length}/${MAX_ACTIVE_BOOKINGS} active bookings.`,
      actions: [
        { label: 'Open Marketplace', type: 'tab', target: 'marketplace' },
        { label: 'Open My Sessions', type: 'tab', target: 'sessions' },
      ],
    };
  }

  // 4. Ratings & Completion rules
  if (q.includes('rating') || q.includes('rate') || q.includes('star') || q.includes('complete') || q.includes('earn')) {
    return {
      text: `How sessions & ratings work:\n• Mentors mark a session Completed after its start time in Mentor Desk, which transfers the session's credits to the mentor.\n• Learners can rate a Completed session once (1 to 5 stars) in My Sessions.`,
      actions: [
        { label: 'Open Mentor Desk', type: 'tab', target: 'mentor' },
        { label: 'Open My Sessions', type: 'tab', target: 'sessions' },
      ],
    };
  }

  // 5. Suggest offers by budget, level, or skill/category
  const budgetMatch = q.match(/(\d+)\s*(?:cr|credit|credits)/);
  const maxBudget = budgetMatch ? Number(budgetMatch[1]) : null;
  const matchedLevel = LEVELS.find((l) => q.includes(l.toLowerCase()));
  const matchedCategory = CATEGORIES.find((c) =>
    c
      .toLowerCase()
      .split(/\s+|&/)
      .some((part) => part.trim().length > 2 && q.includes(part.trim()))
  );

  if (
    q.includes('suggest') ||
    q.includes('recommend') ||
    q.includes('find') ||
    q.includes('afford') ||
    q.includes('cheap') ||
    q.includes('budget') ||
    maxBudget !== null ||
    matchedLevel ||
    matchedCategory
  ) {
    const cap = maxBudget !== null ? maxBudget : q.includes('afford') ? balance : Infinity;
    const candidates = state.offers
      .filter((o) => {
        if (o.mentorId === member.id) return false;
        if (getOpenSlots(o, now).length === 0) return false;
        if (o.creditCost > cap) return false;
        if (matchedLevel && o.level !== matchedLevel) return false;
        if (matchedCategory && o.category !== matchedCategory) return false;
        return true;
      })
      .sort((a, b) => getOfferAverageRating(b) - getOfferAverageRating(a))
      .slice(0, 3);

    if (candidates.length === 0) {
      return {
        text: `No open offers matched those filters right now. Try browsing all categories in the Marketplace!`,
        actions: [{ label: 'Browse Marketplace', type: 'tab', target: 'marketplace' }],
      };
    }

    const lines = candidates.map(
      (o) => `• ${o.title} — ${o.level}, ${o.creditCost} cr, ${getOpenSlots(o, now).length} open slot(s)`
    );
    return {
      text: `Here are matching offers for ${member.name}:\n${lines.join('\n')}`,
      actions: candidates.map((o) => ({
        label: `Book ${o.title.slice(0, 22)}`,
        type: 'offer',
        target: o.id,
      })),
    };
  }

  // 6. General credits / rules overview
  if (q.includes('credit') || q.includes('how') || q.includes('rule') || q.includes('help')) {
    return {
      text: `SkillSwap Rules:\n• Every member starts with 10 time credits.\n• Booking a session deducts its credit cost (max ${MAX_ACTIVE_BOOKINGS} active bookings).\n• Cancel ≥2h before start for a 100% refund, or <2h for 50% (rounded down).\n• Mentors earn credits when they mark a session Completed after its start time.`,
      actions: [
        { label: 'Marketplace', type: 'tab', target: 'marketplace' },
        { label: 'Credit Wallet', type: 'tab', target: 'wallet' },
      ],
    };
  }

  // Fallback
  return {
    text: `I'm Swap Guide (read-only). I can help with ${member.name}'s balance (${balance} cr), cancellation refund previews, booking blocks, or skill recommendations!`,
    actions: [
      { label: 'Marketplace', type: 'tab', target: 'marketplace' },
      { label: 'My Sessions', type: 'tab', target: 'sessions' },
    ],
  };
}

export async function askAssistant({ question, history, state, apiAvailable, now = Date.now() }) {
  const localFallback = answerLocally(question, state, now);
  if (!apiAvailable) {
    return { ...localFallback, source: 'local' };
  }

  const member = state.members.find((m) => m.id === state.activeMemberId) || state.members[0];
  const balance = getMemberBalance(state, member.id);
  const activeBookings = state.bookings
    .filter((b) => b.learnerId === member.id && b.status === 'Booked')
    .map((b) => ({
      id: b.id,
      skillTitle: b.skillTitle,
      startTime: b.startTime,
      credits: b.credits,
      refundPreview: computeCancelRefundPreview(b, now),
    }));

  const offersSummary = state.offers.map((o) => ({
    id: o.id,
    title: o.title,
    category: o.category,
    level: o.level,
    creditCost: o.creditCost,
    duration: o.duration,
    openSlots: getOpenSlots(o, now).length,
    isOwnOffer: o.mentorId === member.id,
  }));

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        question: String(question).slice(0, 400),
        history: (history || []).slice(-6),
        memberContext: {
          name: member.name,
          balance,
          activeBookingsCount: getActiveBookingsCount(state, member.id),
          maxActiveBookings: MAX_ACTIVE_BOOKINGS,
          activeBookings,
        },
        offers: offersSummary,
      }),
    });
    clearTimeout(timer);

    if (!res.ok) return { ...localFallback, source: 'local' };
    const data = await res.json();
    if (!data || !data.text) return { ...localFallback, source: 'local' };

    return {
      text: data.text,
      actions: localFallback.actions,
      source: data.source || 'gemini',
    };
  } catch {
    return { ...localFallback, source: 'local' };
  }
}
