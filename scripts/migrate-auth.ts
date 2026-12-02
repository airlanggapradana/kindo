import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import pg from 'pg';
import { readFile } from 'node:fs/promises';
import {
  describeDatabaseTarget,
  resolveDatabaseUrl,
  type AppDatabaseMode,
} from '../server/lib/database-url.ts';

async function migrateTarget(mode: AppDatabaseMode, sql: string) {
  const connectionString = resolveDatabaseUrl({ mode, purpose: 'migration' });
  if (!connectionString) {
    throw new Error(
      `Migration URL untuk mode "${mode}" belum dikonfigurasi. Periksa DATABASE_MIGRATION_URL_${mode === 'production' ? 'PROD' : 'DEV'} / DATABASE_MIGRATION_URL di .env.`,
    );
  }

  const label = `${mode.toUpperCase()} (${describeDatabaseTarget(connectionString)})`;
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10000 });
  try {
    await client.connect();
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log(`[AUTH-MIGRATE] Berhasil migrasi Better Auth schema ke ${label}.`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw new Error(
      `[AUTH-MIGRATE] Gagal migrasi ke ${label}: ${error instanceof Error ? error.message : String(error)}`,
    );
  } finally {
    await client.end().catch(() => {});
  }
}

const arg = (process.argv[2] || '').toLowerCase();
const sql = await readFile(new URL('../db/migrations/002_better_auth.sql', import.meta.url), 'utf8');

if (arg === 'all') {
  const targets: AppDatabaseMode[] = ['development', 'production'];
  let hadFailure = false;
  for (const mode of targets) {
    try {
      await migrateTarget(mode, sql);
    } catch (error) {
      hadFailure = true;
      console.error(error instanceof Error ? error.message : String(error));
    }
  }
  if (hadFailure) process.exit(1);
} else if (arg === 'prod' || arg === 'production') {
  await migrateTarget('production', sql);
} else if (arg === 'dev' || arg === 'development') {
  await migrateTarget('development', sql);
} else {
  const inferredMode: AppDatabaseMode =
    process.env.NODE_ENV === 'production' ? 'production' : 'development';
  await migrateTarget(inferredMode, sql);
}
