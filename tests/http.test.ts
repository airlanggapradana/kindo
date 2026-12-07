import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import {
  createMemoryRateLimitStore,
  createPostgresRateLimitStore,
  createRequireUser,
  requireUser,
  rateLimit,
  type RateLimitStore,
} from '../server/http.ts';

test('authentication rejects missing and malformed tokens before invoking endpoint', async () => {
  let reached = false;
  const app = express(); app.get('/protected', requireUser, (_req, res) => { reached = true; res.json({ success: true }); });
  const server = app.listen(0,'127.0.0.1'); await once(server,'listening');
  try {
    const url = `http://127.0.0.1:${(server.address() as any).port}/protected`;
    const cases: Record<string,string>[] = [{}, { Authorization: 'Bearer invalid' }, { Authorization: 'Basic anything' }, { Cookie: 'better-auth.session_token=fixture' }];
    for (const headers of cases) { const response = await fetch(url,{headers}); assert.equal(response.status,401); await response.arrayBuffer(); }
    assert.equal(reached,false);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
test('only a valid Firebase session with an active profile reaches protected routes', async () => {
  const guard = createRequireUser(async token => {
    if (token === 'revoked') throw new Error('Revoked session');
    return {
      uid: token === 'google' || token === 'legacy' ? 'active' : token,
      auth_time: 2000,
      firebase: { sign_in_provider: token === 'google' ? 'google.com' : token === 'legacy' ? 'custom' : 'password' },
    };
  }, async uid => {
    if (uid === 'unavailable') throw new Error('Profile lookup failed');
    return uid === 'active';
  });
  const app = express();
  app.get('/protected', guard, (_req, res) => res.json({ uid: res.locals.uid }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/protected`;
    for (const [token, status] of Object.entries({ active: 200, google: 200, legacy: 401, suspended: 403, missing: 403, revoked: 401, unavailable: 503 })) {
      const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      assert.equal(response.status, status);
      const body = await response.json();
      if (status === 200) assert.deepEqual(body, { uid: 'active' });
      else assert.equal(body.uid, undefined);
    }
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
test('quota returns 429 with retry information and ignores spoofed UID body', async () => {
  const app = express(); app.use(express.json()); app.use((_req,res,next)=>{res.locals.uid='verified-user';next();});
  app.post('/chat',rateLimit(2,2,{ store: createMemoryRateLimitStore(), scope: 'test_chat' }),(_req,res)=>{res.json({ok:true});});
  const server = app.listen(0,'127.0.0.1'); await once(server,'listening');
  try {
    const url = `http://127.0.0.1:${(server.address() as any).port}/chat`;
    for (let i=0;i<3;i++) { const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({uid:`forged-${i}`})}); assert.equal(response.status,i<2?200:429); if(i===2) assert.equal(response.headers.get('Retry-After'),'60'); await response.arrayBuffer(); }
  } finally { await new Promise<void>(resolve=>server.close(()=>resolve())); }
});

test('shared PostgreSQL rate limit store enforces combined quota across multiple server instances and falls back on error', async () => {
  const table = new Map<string, number>();
  const fakePool = {
    async query(_sql: string, params?: unknown[]) {
      if (!params) return { rows: [] };
      const [keys, kinds, windows] = params as [string[], string[], number[]];
      const rows = keys.map((k, idx) => {
        const pk = `${k}|${kinds[idx]}|${windows[idx]}`;
        const next = (table.get(pk) ?? 0) + 1;
        table.set(pk, next);
        return { bucket_key: k, window_kind: kinds[idx], hit_count: next };
      });
      return { rows };
    },
  };

  const sharedStoreA = createPostgresRateLimitStore(() => fakePool);
  const sharedStoreB = createPostgresRateLimitStore(() => fakePool);

  const app = express();
  app.use((_req, res, next) => { res.locals.uid = 'multi-instance-user'; next(); });
  app.get('/instance-a', rateLimit(2, 10, { scope: 'shared_ai', store: sharedStoreA }), (_req, res) => res.json({ ok: 'a' }));
  app.get('/instance-b', rateLimit(2, 10, { scope: 'shared_ai', store: sharedStoreB }), (_req, res) => res.json({ ok: 'b' }));

  const failingStore: RateLimitStore = {
    mode: 'postgres',
    async consume() { throw new Error('DB down'); },
  };
  app.get('/fallback', rateLimit(1, 5, { scope: 'fallback_test', store: failingStore, fallbackStore: createMemoryRateLimitStore() }), (_req, res) => res.json({ ok: 'fallback' }));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${(server.address() as any).port}`;
    assert.equal((await fetch(`${base}/instance-a`)).status, 200);
    assert.equal((await fetch(`${base}/instance-b`)).status, 200);
    // 3rd request hits combined quota across both instances
    assert.equal((await fetch(`${base}/instance-a`)).status, 429);

    // Fallback store kicks in cleanly when primary throws
    assert.equal((await fetch(`${base}/fallback`)).status, 200);
    assert.equal((await fetch(`${base}/fallback`)).status, 429);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
