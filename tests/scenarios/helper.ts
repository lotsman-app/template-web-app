import { useDb } from '../../app/lib/db.ts';
import { testDatabase } from '../helpers/db.ts';

// Puts the database of this test file behind the app's server code, as the route handlers see it.
// The database is a clone of the migrated schema, so the scenario sees what production gets. Each
// world starts with every table of `public` empty, so a test never sees the rows of an earlier one.
// No browser, no network.
export async function scenarioWorld(): Promise<{
  db: { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> };
  close: () => Promise<void>;
}> {
  const { client } = await testDatabase();
  const tables = await client.query<{ name: string }>(
    `select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname = 'public'`,
  );
  if (tables.rows.length > 0) {
    await client.query(
      `truncate ${tables.rows.map((table) => table.name).join(', ')} restart identity cascade`,
    );
  }
  useDb({
    query: async (sql, params) => ({ rows: (await client.query(sql, params)).rows as never[] }),
  });
  return {
    db: client,
    close: async () => {
      useDb(null);
    },
  };
}
