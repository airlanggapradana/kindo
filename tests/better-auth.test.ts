import 'dotenv/config';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { toNodeHandler } from 'better-auth/node';
import {
  resolveBetterAuthBaseUrl,
  resolveDatabaseUrl,
  resolveTrustedOrigins,
} from '../server/lib/database-url.ts';
import {
  closeAuthPool,
  createBetterAuthInstance,
  getAuthPool,
} from '../server/lib/auth.ts';

test('resolveDatabaseUrl selects dev and prod PostgreSQL URLs properly', () => {
  const env: NodeJS.ProcessEnv = {
    DATABASE_URL: 'postgresql://fallback-runtime@127.0.0.1:15432/kindo_knowledge',
    DATABASE_MIGRATION_URL: 'postgresql://fallback-admin@127.0.0.1:15432/kindo_knowledge',
    DATABASE_URL_DEV: 'postgresql://dev-runtime@127.0.0.1:15432/kindo_knowledge',
    DATABASE_MIGRATION_URL_DEV: 'postgresql://dev-admin@127.0.0.1:15432/kindo_knowledge',
    DATABASE_URL_PROD: 'postgresql://prod-runtime@ep-neon-pooler.aws.neon.tech/kindo_knowledge?sslmode=verify-full',
    DATABASE_MIGRATION_URL_PROD: 'postgresql://prod-admin@ep-neon.aws.neon.tech/kindo_knowledge?sslmode=verify-full',
  };

  assert.equal(
    resolveDatabaseUrl({ mode: 'development', purpose: 'runtime', env }),
    env.DATABASE_URL_DEV,
  );
  assert.equal(
    resolveDatabaseUrl({ mode: 'development', purpose: 'migration', env }),
    env.DATABASE_MIGRATION_URL_DEV,
  );
  assert.equal(
    resolveDatabaseUrl({ mode: 'production', purpose: 'runtime', env }),
    env.DATABASE_URL_PROD,
  );
  assert.equal(
    resolveDatabaseUrl({ mode: 'production', purpose: 'migration', env }),
    env.DATABASE_MIGRATION_URL_PROD,
  );

  // Cloud Run production where only DATABASE_URL is injected
  const cloudRunEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://cloudrun@ep-neon-pooler.aws.neon.tech/kindo_knowledge?sslmode=verify-full',
  };
  assert.equal(
    resolveDatabaseUrl({ purpose: 'runtime', env: cloudRunEnv }),
    cloudRunEnv.DATABASE_URL,
  );
});

test('resolveBetterAuthBaseUrl and resolveTrustedOrigins handle dev and prod modes', () => {
  const devEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'development',
    PORT: '3000',
    BETTER_AUTH_URL_DEV: 'http://localhost:3000/',
    BETTER_AUTH_URL_PROD: 'https://kindo.fun/',
  };
  assert.equal(resolveBetterAuthBaseUrl(devEnv), 'http://localhost:3000');

  const prodEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'production',
    BETTER_AUTH_URL_DEV: 'http://localhost:3000/',
    BETTER_AUTH_URL_PROD: 'https://kindo.fun/',
  };
  assert.equal(resolveBetterAuthBaseUrl(prodEnv), 'https://kindo.fun');

  const origins = resolveTrustedOrigins(prodEnv);
  assert.ok(origins.includes('http://localhost:3000'));
  assert.ok(origins.includes('https://kindo.fun'));
});

test(
  'Better Auth Express v5 register, session, sign-out, and sign-in work against PostgreSQL',
  { skip: !resolveDatabaseUrl({ mode: 'development', purpose: 'runtime' }) },
  async () => {
    const auth = createBetterAuthInstance();
    const app = express();
    app.all('/api/auth/{*any}', toNodeHandler(auth));
    app.use(express.json());

    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const port = (server.address() as { port: number }).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    const testEmail = `ba-test-${Date.now()}@example.com`;
    const testPassword = 'kindo123';

    try {
      // 1. Register user (including attempting admin role escalation -> must coerce to orang_tua)
      const signUpRes = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:3000',
        },
        body: JSON.stringify({
          email: testEmail,
          password: testPassword,
          name: 'Siti Penguji',
          role: 'admin',
          province: 'JAWA TENGAH',
          regency: 'KAB. SUKOHARJO',
          district: 'KARTASURA',
          village: 'PABELAN',
        }),
      });
      assert.equal(signUpRes.status, 200);
      const signUpJson = (await signUpRes.json()) as { user: { id: string; email: string; role: string; isVerified: boolean } };
      assert.equal(signUpJson.user.email, testEmail);
      assert.equal(signUpJson.user.role, 'orang_tua');
      assert.equal(signUpJson.user.isVerified, false);

      const rawCookies = signUpRes.headers.getSetCookie();
      assert.ok(rawCookies.length > 0, 'Expected Better Auth to issue session cookie');
      const cookieHeader = rawCookies.map((c) => c.split(';')[0]).join('; ');

      // 2. Verify session with cookie
      const sessionRes = await fetch(`${baseUrl}/api/auth/get-session`, {
        headers: { Cookie: cookieHeader },
      });
      assert.equal(sessionRes.status, 200);
      const sessionJson = (await sessionRes.json()) as { user?: { email?: string } };
      assert.equal(sessionJson.user?.email, testEmail);

      // 3. Duplicate registration is rejected
      const dupRes = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:3000',
        },
        body: JSON.stringify({
          email: testEmail,
          password: testPassword,
          name: 'Duplikat',
        }),
      });
      assert.ok(dupRes.status >= 400 && dupRes.status < 500);

      // 4. Sign out clears session
      const signOutRes = await fetch(`${baseUrl}/api/auth/sign-out`, {
        method: 'POST',
        headers: {
          Cookie: cookieHeader,
          Origin: 'http://localhost:3000',
        },
      });
      assert.equal(signOutRes.status, 200);

      // 5. Wrong password fails sign-in
      const badSignInRes = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:3000',
        },
        body: JSON.stringify({
          email: testEmail,
          password: 'wrong-password',
        }),
      });
      assert.equal(badSignInRes.status, 401);

      // 6. Valid sign-in succeeds
      const goodSignInRes = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:3000',
        },
        body: JSON.stringify({
          email: testEmail,
          password: testPassword,
        }),
      });
      assert.equal(goodSignInRes.status, 200);
      const goodSignInJson = (await goodSignInRes.json()) as { user?: { email?: string } };
      assert.equal(goodSignInJson.user?.email, testEmail);
    } finally {
      await getAuthPool()
        .query('DELETE FROM "user" WHERE "email" = $1', [testEmail])
        .catch(() => {});
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await closeAuthPool();
    }
  },
);
