import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedState } from '../src/seed.js';
import { bookSession } from '../src/engine.js';
import { answerLocally, explainOfferBlockReason } from '../src/assistant.js';

test('Swap Guide Layer A answers balance, refund preview, and block reasons accurately', () => {
  const now = Date.now();
  const state = createSeedState(now);

  const balReply = answerLocally('What is my balance and upcoming sessions?', state, now);
  assert.match(balReply.text, /Aarav Mehta/);
  assert.match(balReply.text, /credits/);

  const refundReply = answerLocally('What refund would I get if I cancel?', state, now);
  assert.match(refundReply.text, /2 hours|≥2h/);

  // Own offer block reason
  const ownOffer = state.offers.find((o) => o.mentorId === state.activeMemberId);
  const ownReason = explainOfferBlockReason(state, state.activeMemberId, ownOffer, now);
  assert.match(ownReason, /mentor of this offer/);

  // Budget suggestion
  const suggestReply = answerLocally('Suggest beginner offers under 2 cr', state, now);
  assert.match(suggestReply.text, /cr/);
  assert.ok(Array.isArray(suggestReply.actions) && suggestReply.actions.length > 0);
});

test('Swap Guide Layer A explains insufficient credits block', () => {
  const now = Date.now();
  let state = createSeedState(now);
  // Book two expensive sessions to reduce Aarav's balance
  const off4 = state.offers.find((o) => o.id === 'OFF-1004');
  const open4 = off4.slots.find((s) => !s.bookedByBookingId && new Date(s.startTime).getTime() > now);
  const r1 = bookSession(state, { memberId: 'M-1', offerId: 'OFF-1004', slotId: open4.id }, now);
  assert.equal(r1.ok, true);
  state = r1.state;

  const off11 = state.offers.find((o) => o.id === 'OFF-1011');
  const open11 = off11.slots.find((s) => !s.bookedByBookingId && new Date(s.startTime).getTime() > now);
  const r2 = bookSession(state, { memberId: 'M-1', offerId: 'OFF-1011', slotId: open11.id }, now);
  assert.equal(r2.ok, true);
  state = r2.state;

  const off2 = state.offers.find((o) => o.id === 'OFF-1002');
  const reason = explainOfferBlockReason(state, 'M-1', off2, now);
  assert.match(reason, /Not enough credits/);
});
