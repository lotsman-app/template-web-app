import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';

import { useDb } from '../../app/lib/db.ts';

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url).pathname;

// An in-process Postgres with every migration of the app applied in file order.
// No browser, no network, no Docker.
export async function migratedDatabase(): Promise<PGlite> {
  const db = new PGlite();
  for (const file of readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  }
  return db;
}

// Puts the database behind the app's server code, as the route handlers see it.
export async function scenarioWorld(): Promise<{ db: PGlite; close: () => Promise<void> }> {
  const db = await migratedDatabase();
  useDb({
    query: async (sql, params) => ({ rows: (await db.query(sql, params)).rows as never[] }),
  });
  return {
    db,
    close: async () => {
      useDb(null);
      await db.close();
    },
  };
}
