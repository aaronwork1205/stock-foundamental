import pg from 'pg';
import { readFile } from 'node:fs/promises';

export const db = new pg.Pool({connectionString: process.env.DATABASE_URL});
export async function transaction(operation) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
export async function migrate() {
  await transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock(211849)');
    await client.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  });
}
