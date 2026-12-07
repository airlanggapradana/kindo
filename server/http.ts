import type { RequestHandler } from 'express';
import { getAdminAuth, getAdminDb } from './admin/auth.ts';
import { getPool } from './rusdi/database.ts';

export function createRequireUser(
  verifyToken: (token: string) => Promise<{ uid: string; auth_time: number; firebase: { sign_in_provider: string } }> =
    token => getAdminAuth().verifyIdToken(token, true),
  canUseApp = async (uid: string, authenticatedAt: number) => {
    const profile = await getAdminDb().collection('users').doc(uid).get();
    const cutoff = profile.get('sessionsRevokedAt') ?? 0;
    return profile.exists && (profile.get('status') ?? 'active') === 'active'
      && (cutoff === 0 || authenticatedAt > cutoff);
  },
): RequestHandler {
  return async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer ([^\s]+)$/)?.[1];
    if (!token) {
      res.status(401).json({ error: 'Silakan masuk kembali untuk menggunakan fitur ini.' });
      return;
    }

    let uid: string;
    let authenticatedAt: number;
    try {
      const decoded = await verifyToken(token);
      const provider = decoded.firebase.sign_in_provider;
      if (provider !== 'password' && provider !== 'google.com') {
        res.status(401).json({ error: 'Silakan masuk dengan email dan kata sandi atau Google.' });
        return;
      }
      uid = decoded.uid;
      authenticatedAt = decoded.auth_time;
    } catch {
      res.status(401).json({ error: 'Sesi tidak valid atau kedaluwarsa. Silakan masuk kembali.' });
      return;
    }

    try {
      if (!await canUseApp(uid, authenticatedAt)) {
        res.status(403).json({ error: 'Akun Anda belum dapat menggunakan fitur ini.' });
        return;
      }
    } catch {
      res.status(503).json({ error: 'Status akun belum dapat diverifikasi.' });
      return;
    }

    res.locals.uid = uid;
    next();
  };
}

export const requireUser = createRequireUser();

export interface RateLimitConsumeRequest {
  scope: string;
  keys: Array<{ key: string; maxPerMinute: number; maxPerDay: number }>;
  nowMs: number;
}

export interface RateLimitStore {
  readonly mode: 'postgres' | 'memory';
  consume(input: RateLimitConsumeRequest): Promise<{ allowed: boolean }>;
}

export function createMemoryRateLimitStore(): RateLimitStore {
  const entries = new Map<string, { minute: number; day: number; minuteCount: number; dayCount: number }>();

  return {
    mode: 'memory',
    async consume({ scope, keys, nowMs }) {
      const minute = Math.floor(nowMs / 60000);
      const day = Math.floor(nowMs / 86400000);

      if (entries.size > 10000) {
        for (const [k, entry] of entries) {
          if (entry.day !== day) entries.delete(k);
        }
      }

      const scopedKeys = keys.map((item) => ({ ...item, fullKey: `${scope}:${item.key}` }));
      for (const item of scopedKeys) {
        const entry = entries.get(item.fullKey) ?? { minute, day, minuteCount: 0, dayCount: 0 };
        if (entry.minute !== minute) {
          entry.minute = minute;
          entry.minuteCount = 0;
        }
        if (entry.day !== day) {
          entry.day = day;
          entry.dayCount = 0;
        }
        if (
          entry.minuteCount >= item.maxPerMinute ||
          entry.dayCount >= item.maxPerDay ||
          (entries.size >= 20000 && !entries.has(item.fullKey))
        ) {
          return { allowed: false };
        }
        entries.set(item.fullKey, entry);
      }

      const seen = new Set<string>();
      for (const item of scopedKeys) {
        if (seen.has(item.fullKey)) continue;
        seen.add(item.fullKey);
        const entry = entries.get(item.fullKey)!;
        entry.minuteCount += 1;
        entry.dayCount += 1;
      }

      return { allowed: true };
    },
  };
}

export function createPostgresRateLimitStore(
  poolProvider: () => { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> } = getPool,
): RateLimitStore {
  let lastPruneMs = 0;

  return {
    mode: 'postgres',
    async consume({ scope, keys, nowMs }) {
      const minute = Math.floor(nowMs / 60000);
      const day = Math.floor(nowMs / 86400000);
      const pool = poolProvider();

      const uniqueKeys = new Map<string, { fullKey: string; maxPerMinute: number; maxPerDay: number }>();
      for (const item of keys) {
        const fullKey = `${scope}:${item.key}`;
        if (!uniqueKeys.has(fullKey)) {
          uniqueKeys.set(fullKey, {
            fullKey,
            maxPerMinute: item.maxPerMinute,
            maxPerDay: item.maxPerDay,
          });
        }
      }

      const bucketKeys: string[] = [];
      const windowKinds: string[] = [];
      const windowIds: number[] = [];

      for (const item of uniqueKeys.values()) {
        bucketKeys.push(item.fullKey, item.fullKey);
        windowKinds.push('minute', 'day');
        windowIds.push(minute, day);
      }

      const result = await pool.query(
        `INSERT INTO api_rate_limits (bucket_key, window_kind, window_id, hit_count, updated_at)
         SELECT k, w, wid, 1, now()
         FROM UNNEST($1::text[], $2::text[], $3::bigint[]) AS t(k, w, wid)
         ON CONFLICT (bucket_key, window_kind, window_id)
         DO UPDATE SET hit_count = api_rate_limits.hit_count + 1, updated_at = now()
         RETURNING bucket_key, window_kind, hit_count`,
        [bucketKeys, windowKinds, windowIds],
      );

      if (nowMs - lastPruneMs > 3600_000) {
        lastPruneMs = nowMs;
        void pool
          .query(`DELETE FROM api_rate_limits WHERE updated_at < now() - interval '2 days'`)
          .catch(() => {});
      }

      for (const row of result.rows) {
        const spec = uniqueKeys.get(String(row.bucket_key));
        if (!spec) continue;
        const count = Number(row.hit_count);
        if (row.window_kind === 'minute' && count > spec.maxPerMinute) {
          return { allowed: false };
        }
        if (row.window_kind === 'day' && count > spec.maxPerDay) {
          return { allowed: false };
        }
      }

      return { allowed: true };
    },
  };
}

let activeRateLimitMode: 'postgres' | 'memory' = 'memory';
let pgBackoffUntilMs = 0;
const defaultMemoryStore = createMemoryRateLimitStore();
const defaultPostgresStore = createPostgresRateLimitStore();

export function getRateLimitStoreMode(): 'postgres' | 'memory' {
  return activeRateLimitMode;
}

export interface RateLimitOptions {
  scope?: string;
  store?: RateLimitStore;
  fallbackStore?: RateLimitStore;
}

let nextScopeSeq = 0;

/**
 * Shared PostgreSQL-backed rate limiter with automatic circuit-breaker fallback
 * to bounded in-memory storage when DATABASE_URL is absent or unreachable.
 */
export function rateLimit(perMinute = 10, perDay = 100, options: RateLimitOptions = {}): RequestHandler {
  const scope = options.scope || `rl_${++nextScopeSeq}`;
  const customStore = options.store;
  const fallbackStore = options.fallbackStore ?? defaultMemoryStore;

  return async (req, res, next) => {
    const nowMs = Date.now();
    const uidKey = `uid:${res.locals.uid || req.ip}`;
    const ipKey = `ip:${req.ip}`;
    const keys = [
      { key: uidKey, maxPerMinute: perMinute, maxPerDay: perDay },
      { key: ipKey, maxPerMinute: perMinute * 5, maxPerDay: perDay * 5 },
    ];

    const input: RateLimitConsumeRequest = { scope, keys, nowMs };

    let outcome: { allowed: boolean };
    if (customStore) {
      try {
        outcome = await customStore.consume(input);
      } catch {
        outcome = await fallbackStore.consume(input);
      }
    } else if (process.env.DATABASE_URL && nowMs >= pgBackoffUntilMs) {
      try {
        outcome = await defaultPostgresStore.consume(input);
        activeRateLimitMode = 'postgres';
      } catch {
        // Back off PostgreSQL retries for 30s to avoid per-request latency spikes
        pgBackoffUntilMs = nowMs + 30_000;
        activeRateLimitMode = 'memory';
        outcome = await fallbackStore.consume(input);
      }
    } else {
      activeRateLimitMode = 'memory';
      outcome = await fallbackStore.consume(input);
    }

    if (!outcome.allowed) {
      res.set('Retry-After', '60').status(429).json({ error: 'Batas penggunaan tercapai. Silakan coba lagi nanti.' });
      return;
    }

    next();
  };
}
