import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedState } from '../src/seed.js';
import {
  bookSession,
  cancelBooking,
  completeBooking,
  rateBooking,
  createOffer,
  getMemberBalance,
  getOpenSlots,
  getOfferAverageRating,
} from '../src/engine.js';

const NOW = new Date('2026-12-14T10:00:00.000Z').getTime();

test('Book a 3-credit session with 10 credits -> balance becomes 7 and ledger records booking', () => {
  const state = createSeedState(NOW);
  assert.equal(getMemberBalance(state, 'M-1'), 10);

  const res = bookSession(
    state,
    { memberId: 'M-1', offerId: 'OFF-1002', slotId: 'OFF-1002-S1' },
    NOW
  );
  assert.equal(res.ok, true);
  assert.equal(getMemberBalance(res.state, 'M-1'), 7);
  const lastTx = res.state.ledger[res.state.ledger.length - 1];
  assert.equal(lastTx.type, 'booking');
  assert.equal(lastTx.amount, -3);
  assert.equal(lastTx.bookingId, res.booking.id);
});

test('Book a 5-credit session with <5 credits -> blocked: not enough credits', () => {
  const state = createSeedState(NOW);
  // M-2 has 1 credit
  assert.equal(getMemberBalance(state, 'M-2'), 1);
  const res = bookSession(
    state,
    { memberId: 'M-2', offerId: 'OFF-1006', slotId: 'OFF-1006-S1' },
    NOW
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /not enough credits/i);
});

test('Book your own offer -> blocked', () => {
  const state = createSeedState(NOW);
  const res = bookSession(
    state,
    { memberId: 'M-1', offerId: 'OFF-1001', slotId: 'OFF-1001-S2' },
    NOW
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /own skill offer/i);
});

test('Book a slot already taken -> blocked: slot unavailable', () => {
  const state = createSeedState(NOW);
  // OFF-1014-S1 is already booked by BK-1005
  const res = bookSession(
    state,
    { memberId: 'M-1', offerId: 'OFF-1014', slotId: 'OFF-1014-S1' },
    NOW
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /already booked/i);
});

test('Hold 3 active bookings and try a fourth -> blocked: booking limit reached', () => {
  let state = createSeedState(NOW);
  // Give M-1 3 cheap bookings (1 credit each: OFF-1005, OFF-1010, and create one more)
  const offerRes = createOffer(
    state,
    {
      mentorId: 'M-4',
      title: 'Extra 1-credit session',
      category: 'Data & Math',
      level: 'Beginner',
      duration: 30,
      creditCost: 1,
      slotTimes: [new Date(NOW + 10 * 3600 * 1000).toISOString()],
    },
    NOW
  );
  state = offerRes.state;

  const b1 = bookSession(state, { memberId: 'M-1', offerId: 'OFF-1005', slotId: 'OFF-1005-S2' }, NOW);
  assert.equal(b1.ok, true);
  const b2 = bookSession(b1.state, { memberId: 'M-1', offerId: 'OFF-1010', slotId: 'OFF-1010-S1' }, NOW);
  assert.equal(b2.ok, true);
  const b3 = bookSession(b2.state, { memberId: 'M-1', offerId: offerRes.offer.id, slotId: offerRes.offer.slots[0].id }, NOW);
  assert.equal(b3.ok, true);

  const b4 = bookSession(b3.state, { memberId: 'M-1', offerId: 'OFF-1007', slotId: 'OFF-1007-S1' }, NOW);
  assert.equal(b4.ok, false);
  assert.match(b4.error, /limit reached/i);
});

test('Book two sessions at overlapping times -> second booking is blocked', () => {
  const state = createSeedState(NOW);
  const overlapTime = new Date(NOW + 48 * 3600 * 1000).toISOString();
  const o1 = createOffer(
    state,
    {
      mentorId: 'M-2',
      title: 'Slot A',
      category: 'Design',
      level: 'Beginner',
      duration: 60,
      creditCost: 1,
      slotTimes: [overlapTime],
    },
    NOW
  );
  const o2 = createOffer(
    o1.state,
    {
      mentorId: 'M-3',
      title: 'Slot B',
      category: 'Music',
      level: 'Beginner',
      duration: 30,
      creditCost: 1,
      slotTimes: [overlapTime],
    },
    NOW
  );

  const r1 = bookSession(
    o2.state,
    { memberId: 'M-1', offerId: o1.offer.id, slotId: o1.offer.slots[0].id },
    NOW
  );
  assert.equal(r1.ok, true);

  const r2 = bookSession(
    r1.state,
    { memberId: 'M-1', offerId: o2.offer.id, slotId: o2.offer.slots[0].id },
    NOW
  );
  assert.equal(r2.ok, false);
  assert.match(r2.error, /overlaps/i);
});

test('Cancel 6 hours before start (cost 4) -> full refund of 4 credits and slot reopens', () => {
  const state = createSeedState(NOW);
  const beforeBal = getMemberBalance(state, 'M-2'); // 1
  const res = cancelBooking(state, { memberId: 'M-2', bookingId: 'BK-1003' }, NOW);
  assert.equal(res.ok, true);
  assert.equal(res.refundAmount, 4);
  assert.equal(res.isFullRefund, true);
  assert.equal(getMemberBalance(res.state, 'M-2'), beforeBal + 4);

  const offer = res.state.offers.find((o) => o.id === 'OFF-1004');
  const reopened = getOpenSlots(offer, NOW).some((s) => s.id === 'OFF-1004-S1');
  assert.equal(reopened, true);
});

test('Cancel < 2 hours before start (cost 3) -> 50% refund rounded down (1 credit)', () => {
  let state = createSeedState(NOW);
  const slotTime = new Date(NOW + 60 * 60 * 1000).toISOString(); // 1 hour from NOW
  const oRes = createOffer(
    state,
    {
      mentorId: 'M-4',
      title: 'Quick Stats',
      category: 'Data & Math',
      level: 'Beginner',
      duration: 30,
      creditCost: 3,
      slotTimes: [slotTime],
    },
    NOW
  );
  state = oRes.state;
  const bRes = bookSession(
    state,
    { memberId: 'M-1', offerId: oRes.offer.id, slotId: oRes.offer.slots[0].id },
    NOW
  );
  assert.equal(getMemberBalance(bRes.state, 'M-1'), 7);

  const cRes = cancelBooking(
    bRes.state,
    { memberId: 'M-1', bookingId: bRes.booking.id },
    NOW
  );
  assert.equal(cRes.ok, true);
  assert.equal(cRes.isFullRefund, false);
  assert.equal(cRes.refundAmount, 1); // floor(3 / 2) = 1
  assert.equal(getMemberBalance(cRes.state, 'M-1'), 8);
});

test('Try to cancel a Completed session -> not allowed', () => {
  const state = createSeedState(NOW);
  const res = cancelBooking(state, { memberId: 'M-3', bookingId: 'BK-1004' }, NOW);
  assert.equal(res.ok, false);
  assert.match(res.error, /already Completed/i);
});

test('Mentor marks session Completed before start -> not allowed; after start -> mentor wallet increases', () => {
  const state = createSeedState(NOW);
  // BK-1002 starts in +45 min, mentor is M-3
  const early = completeBooking(state, { mentorId: 'M-3', bookingId: 'BK-1002' }, NOW);
  assert.equal(early.ok, false);
  assert.match(early.error, /before the session start time/i);

  // BK-1001 started 20 min ago, mentor is M-1 (balance 10, credits 3)
  const valid = completeBooking(state, { mentorId: 'M-1', bookingId: 'BK-1001' }, NOW);
  assert.equal(valid.ok, true);
  assert.equal(getMemberBalance(valid.state, 'M-1'), 13);
});

test('Rate a completed session once; second rating blocked; average updates', () => {
  const state = createSeedState(NOW);
  // BK-1004 is Completed by M-3 on OFF-1005 (had 1 rating of 4)
  const r1 = rateBooking(state, { memberId: 'M-3', bookingId: 'BK-1004', score: 5 }, NOW);
  assert.equal(r1.ok, true);
  const offer = r1.state.offers.find((o) => o.id === 'OFF-1005');
  assert.equal(getOfferAverageRating(offer), 4.5);

  const r2 = rateBooking(r1.state, { memberId: 'M-3', bookingId: 'BK-1004', score: 2 }, NOW);
  assert.equal(r2.ok, false);
  assert.match(r2.error, /already rated/i);
});

test('Create an offer with no time slot -> rejected', () => {
  const state = createSeedState(NOW);
  const res = createOffer(
    state,
    {
      mentorId: 'M-1',
      title: 'Test Skill',
      category: 'Programming',
      level: 'Beginner',
      duration: 30,
      creditCost: 2,
      slotTimes: [],
    },
    NOW
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /at least one future time slot/i);
});
