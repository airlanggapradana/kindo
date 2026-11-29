import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { createRequireAdmin } from '../server/admin/auth.ts';
import { adminRouter } from '../server/admin/router.ts';
import {
  getSystemHealthSnapshot,
  isRusdiRuntimeEnabled,
  recordApiCall,
  setRusdiRuntimeEnabled,
} from '../server/admin/metrics.ts';

test('requireAdmin rejects unauthenticated and non-admin requests', async () => {
  const app = express();
  app.use((req, res, next) => {
    const uid = req.headers['x-test-uid'];
    if (typeof uid === 'string') res.locals.uid = uid;
    next();
  });
  const guard = createRequireAdmin(async (uid) => uid === 'admin-uid');
  app.get('/admin-only', guard, (_req, res) => res.json({ ok: true }));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const url = `http://127.0.0.1:${(server.address() as any).port}/admin-only`;

    const r1 = await fetch(url);
    assert.equal(r1.status, 401);

    const r2 = await fetch(url, { headers: { 'x-test-uid': 'parent-uid' } });
    assert.equal(r2.status, 403);

    const r3 = await fetch(url, { headers: { 'x-test-uid': 'admin-uid' } });
    assert.equal(r3.status, 200);
    const body = (await r3.json()) as { ok: boolean };
    assert.equal(body.ok, true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('adminRouter enforces self-protection, exposes health metrics, and toggles Rusdi runtime state', async () => {
  const prevRusdi = isRusdiRuntimeEnabled();
  const app = express();
  app.use(express.json());
  app.use((_req, res, next) => {
    res.locals.uid = 'admin-1';
    next();
  });
  const alwaysAdmin = createRequireAdmin(async () => true);
  app.use('/api/admin', adminRouter(alwaysAdmin));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${(server.address() as any).port}/api/admin`;

    // EF-14: Admin cannot suspend themselves
    const selfSuspend = await fetch(`${base}/users/admin-1/suspend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'test' }),
    });
    assert.equal(selfSuspend.status, 400);

    // EF-09: Rusdi toggle validates boolean and updates live state
    const badToggle = await fetch(`${base}/rusdi/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: 'yes' }),
    });
    assert.equal(badToggle.status, 400);

    const offToggle = await fetch(`${base}/rusdi/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(offToggle.status, 200);
    assert.equal(isRusdiRuntimeEnabled(), false);

    // EF-10: Metrics & health snapshot
    recordApiCall('/api/analyze-questionnaire', 200, 120, true);
    recordApiCall('/api/analyze-questionnaire', 429, 35, false);
    const healthRes = await fetch(`${base}/system/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as Awaited<ReturnType<typeof getSystemHealthSnapshot>>;
    assert.ok(health.endpoints['analyze-questionnaire'].calls >= 2);
    assert.ok(health.endpoints['analyze-questionnaire'].fallback >= 1);
    assert.ok(health.endpoints['analyze-questionnaire'].status429 >= 1);
  } finally {
    setRusdiRuntimeEnabled(prevRusdi);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
