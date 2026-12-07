import 'dotenv/config';
import pg from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

if (!process.env.DATABASE_MIGRATION_URL) throw new Error('Set DATABASE_MIGRATION_URL for migrations.');

const migrationsDir = fileURLToPath(new URL('../db/migrations', import.meta.url));
const migrationFiles = (await readdir(migrationsDir))
  .filter((file) => file.endsWith('.sql'))
  .sort((a, b) => a.localeCompare(b));

const client = new pg.Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
try {
  await client.connect();
  await client.query('BEGIN');
  for (const file of migrationFiles) {
    const sql = await readFile(path.join(migrationsDir, file), 'utf8');
    await client.query(sql);
  }
  await client.query('COMMIT');
  console.log(`Database schema migrated (${migrationFiles.join(', ')}).`);
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  await client.end();
}
