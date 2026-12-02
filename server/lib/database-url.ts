import pg from 'pg';

export type AppDatabaseMode = 'development' | 'production';
export type DatabaseUrlPurpose = 'runtime' | 'migration';

export function isProductionMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production';
}

export function normalizeUrl(value?: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/\/+$/, '');
}

/**
 * Resolves the PostgreSQL connection URL from environment variables for both
 * development (local Docker) and production (Neon Cloud / Cloud Run) modes.
 */
export function resolveDatabaseUrl(options?: {
  mode?: AppDatabaseMode;
  purpose?: DatabaseUrlPurpose;
  env?: NodeJS.ProcessEnv;
}): string | undefined {
  const env = options?.env ?? process.env;
  const isProd = options?.mode ? options.mode === 'production' : isProductionMode(env);
  const purpose = options?.purpose ?? 'runtime';

  if (purpose === 'migration') {
    const candidates = isProd
      ? [
          env.DATABASE_MIGRATION_URL_PROD,
          env.DATABASE_MIGRATION_URL,
          env.DATABASE_URL_PROD,
          env.DATABASE_URL,
        ]
      : [
          env.DATABASE_MIGRATION_URL_DEV,
          env.DATABASE_MIGRATION_URL,
          env.DATABASE_URL_DEV,
          env.DATABASE_URL,
        ];
    return candidates.map((v) => v?.trim()).find(Boolean);
  }

  const candidates = isProd
    ? [
        env.BETTER_AUTH_DATABASE_URL_PROD,
        env.DATABASE_URL_PROD,
        env.BETTER_AUTH_DATABASE_URL,
        env.DATABASE_URL,
        env.DATABASE_MIGRATION_URL_PROD,
        env.DATABASE_MIGRATION_URL,
      ]
    : [
        env.BETTER_AUTH_DATABASE_URL_DEV,
        env.DATABASE_URL_DEV,
        env.BETTER_AUTH_DATABASE_URL,
        env.DATABASE_URL,
        env.DATABASE_MIGRATION_URL_DEV,
        env.DATABASE_MIGRATION_URL,
      ];

  return candidates.map((v) => v?.trim()).find(Boolean);
}

/**
 * Resolves the Better Auth base URL according to NODE_ENV (dev vs production).
 */
export function resolveBetterAuthBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const isProd = isProductionMode(env);
  const port = env.PORT?.trim() || '3000';
  if (isProd) {
    return (
      normalizeUrl(env.BETTER_AUTH_URL_PROD) ||
      normalizeUrl(env.BETTER_AUTH_URL) ||
      normalizeUrl(env.APP_URL) ||
      'https://kindo.fun'
    );
  }
  return (
    normalizeUrl(env.BETTER_AUTH_URL_DEV) ||
    normalizeUrl(env.BETTER_AUTH_URL) ||
    `http://localhost:${port}`
  );
}

/**
 * Resolves trusted origins for Better Auth CSRF/origin validation across dev and production.
 */
export function resolveTrustedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const port = env.PORT?.trim() || '3000';
  const rawOrigins = [
    env.BETTER_AUTH_URL,
    env.BETTER_AUTH_URL_DEV,
    env.BETTER_AUTH_URL_PROD,
    env.APP_URL,
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://kindo.fun',
    'https://www.kindo.fun',
  ];

  const origins = new Set<string>();
  for (const item of rawOrigins) {
    const cleaned = normalizeUrl(item);
    if (!cleaned) continue;
    try {
      origins.add(new URL(cleaned).origin);
    } catch {
      // Ignore malformed placeholder URLs (e.g. MY_APP_URL)
    }
  }
  return Array.from(origins);
}

/**
 * Creates a PostgreSQL connection pool compatible with both local Docker Postgres
 * and Neon pooled/direct endpoints.
 */
export function createPostgresPool(connectionString: string, max = 5): pg.Pool {
  const isPooledEndpoint = /-pooler\./i.test(connectionString);
  return new pg.Pool({
    connectionString,
    max,
    connectionTimeoutMillis: 8000,
    query_timeout: 8000,
    ...(isPooledEndpoint ? {} : { statement_timeout: 8000 }),
    idleTimeoutMillis: 15000,
  });
}

export function describeDatabaseTarget(connectionString?: string): string {
  if (!connectionString) return 'not configured';
  try {
    const url = new URL(connectionString);
    return `${url.hostname}${url.port ? `:${url.port}` : ''}${url.pathname}`;
  } catch {
    return 'configured';
  }
}
