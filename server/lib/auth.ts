import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import { betterAuth } from 'better-auth';
import type pg from 'pg';
import {
  createPostgresPool,
  describeDatabaseTarget,
  isProductionMode,
  resolveBetterAuthBaseUrl,
  resolveDatabaseUrl,
  resolveTrustedOrigins,
} from './database-url.ts';

let authPool: pg.Pool | null = null;
let authInstance: ReturnType<typeof createBetterAuthInstance> | null = null;

export function getAuthDatabaseUrl(): string {
  const url = resolveDatabaseUrl({ purpose: 'runtime' });
  if (!url) {
    throw new Error(
      'PostgreSQL database URL belum dikonfigurasi untuk Better Auth. Atur DATABASE_URL / DATABASE_URL_DEV / DATABASE_URL_PROD di .env.',
    );
  }
  return url;
}

export function getAuthPool(): pg.Pool {
  if (!authPool) {
    authPool = createPostgresPool(getAuthDatabaseUrl(), 5);
  }
  return authPool;
}

export async function closeAuthPool(): Promise<void> {
  if (authPool) {
    await authPool.end();
    authPool = null;
  }
  authInstance = null;
}

export function isBetterAuthConfigured(): boolean {
  return Boolean(resolveDatabaseUrl({ purpose: 'runtime' }));
}

export function getAuthDatabaseSummary(): string {
  const mode = isProductionMode() ? 'prod' : 'dev';
  const url = resolveDatabaseUrl({ purpose: 'runtime' });
  if (!url) return 'Not Configured';
  if (/\.neon\.tech/i.test(url)) return `Neon PostgreSQL (${mode})`;
  if (/127\.0\.0\.1|localhost/i.test(url)) return `Local PostgreSQL (${mode})`;
  return `${describeDatabaseTarget(url)} (${mode})`;
}

export function createBetterAuthInstance(pool?: pg.Pool) {
  const isProd = isProductionMode();
  const baseURL = resolveBetterAuthBaseUrl();
  const trustedOrigins = resolveTrustedOrigins();

  return betterAuth({
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL,
    basePath: '/api/auth',
    trustedOrigins,
    database: pool ?? getAuthPool(),
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 6,
      maxPasswordLength: 128,
    },
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: false,
          defaultValue: 'orang_tua',
          input: true,
        },
        firebaseUid: {
          type: 'string',
          required: false,
          input: false,
        },
        sip: {
          type: 'string',
          required: false,
          input: true,
        },
        province: {
          type: 'string',
          required: false,
          input: true,
        },
        regency: {
          type: 'string',
          required: false,
          input: true,
        },
        district: {
          type: 'string',
          required: false,
          input: true,
        },
        village: {
          type: 'string',
          required: false,
          input: true,
        },
        provinceCode: {
          type: 'string',
          required: false,
          input: true,
        },
        regencyCode: {
          type: 'string',
          required: false,
          input: true,
        },
        districtCode: {
          type: 'string',
          required: false,
          input: true,
        },
        villageCode: {
          type: 'string',
          required: false,
          input: true,
        },
        isVerified: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
        status: {
          type: 'string',
          required: false,
          defaultValue: 'active',
          input: false,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            // Prevent public self-registration from elevating to admin or pre-verified nakes
            const requestedRole = (user as Record<string, unknown>).role;
            const safeRole = requestedRole === 'nakes' ? 'nakes' : 'orang_tua';
            return {
              data: {
                ...user,
                role: safeRole,
                isVerified: false,
                status: 'active',
              },
            };
          },
        },
      },
    },
    advanced: {
      useSecureCookies: isProd && baseURL.startsWith('https://'),
      ipAddress: {
        ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'],
      },
    },
  });
}

export function getAuthInstance() {
  if (!authInstance) {
    authInstance = createBetterAuthInstance();
  }
  return authInstance;
}

export function getEffectiveUid(user: { id: string; firebaseUid?: string | null }): string {
  return user.firebaseUid?.trim() || user.id;
}

export const auth = isBetterAuthConfigured() ? getAuthInstance() : (null as unknown as ReturnType<typeof createBetterAuthInstance>);

export default auth;
