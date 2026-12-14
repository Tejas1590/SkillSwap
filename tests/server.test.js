import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.js';
import { getMemberBalance } from '../src/engine.js';

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skillswap-test-'));
  const dbPath = path.join(tmpDir, 'db.json');
  const server = createAppServer({ dbPath });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        dbPath,
        close: () =>
          new Promise((done) => {
            server.close(() => {
              fs.rmSync(tmpDir, { recursive: true, force: true });
              done();
            });
          }),
      });
    });
  });
}

test('Backend API: health, state, booking, cancellation, completion, rating, offer creation & persistence', async () => {
  const srv = await startTestServer();
  try {
    // 1. Health check
    const healthRes = await fetch(`${srv.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.storage, 'file');

    // 2. Get initial state
    const stateRes = await fetch(`${srv.baseUrl}/api/state`);
    assert.equal(stateRes.status, 200);
    const { state: initialState } = await stateRes.json();
    assert.equal(getMemberBalance(initialState, 'M-1'), 10);

    // 3. Book a 3-credit session as M-1
    const bookRes = await fetch(`${srv.baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId: 'M-1',
        offerId: 'OFF-1002',
        slotId: 'OFF-1002-S1',
      }),
    });
    assert.equal(bookRes.status, 201);
    const booked = await bookRes.json();
    assert.equal(getMemberBalance(booked.state, 'M-1'), 7);

    // 4. Verify disk persistence
    const diskState = JSON.parse(fs.readFileSync(srv.dbPath, 'utf-8'));
    assert.equal(getMemberBalance(diskState, 'M-1'), 7);

    // 5. Blocked self-booking returns 400
    const selfBookRes = await fetch(`${srv.baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId: 'M-1',
        offerId: 'OFF-1001',
        slotId: 'OFF-1001-S2',
      }),
    });
    assert.equal(selfBookRes.status, 400);

    // 6. Cancel booking -> full refund
    const cancelRes = await fetch(
      `${srv.baseUrl}/api/bookings/${booked.booking.id}/cancel`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: 'M-1' }),
      }
    );
    assert.equal(cancelRes.status, 200);
    const cancelled = await cancelRes.json();
    assert.equal(cancelled.refundAmount, 3);
    assert.equal(getMemberBalance(cancelled.state, 'M-1'), 10);

    // 7. Complete started session BK-1001 as M-1
    const compRes = await fetch(`${srv.baseUrl}/api/bookings/BK-1001/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mentorId: 'M-1' }),
    });
    assert.equal(compRes.status, 200);
    const completed = await compRes.json();
    assert.equal(getMemberBalance(completed.state, 'M-1'), 13);

    // 8. Rate completed session BK-1004 as M-3
    const rateRes = await fetch(`${srv.baseUrl}/api/bookings/BK-1004/rate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberId: 'M-3', score: 5 }),
    });
    assert.equal(rateRes.status, 200);

    // 9. Create offer
    const futureSlot = new Date(Date.now() + 36 * 3600 * 1000).toISOString();
    const offerRes = await fetch(`${srv.baseUrl}/api/offers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mentorId: 'M-1',
        title: 'API Design Workshop',
        category: 'Programming',
        level: 'Intermediate',
        duration: 60,
        creditCost: 3,
        slotTimes: [futureSlot],
      }),
    });
    assert.equal(offerRes.status, 201);

    // 10. Reset state
    const resetRes = await fetch(`${srv.baseUrl}/api/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
    const resetData = await resetRes.json();
    assert.equal(getMemberBalance(resetData.state, 'M-1'), 10);
  } finally {
    await srv.close();
  }
});
