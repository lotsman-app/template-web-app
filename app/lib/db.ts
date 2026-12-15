// The database port of the app's server code. A real app replaces `connect` with its client
// (for example supabase-js or a Postgres driver); the example runs without one and answers 503.
export type Db = {
  query<Row>(sql: string, params?: unknown[]): Promise<{ rows: Row[] }>;
};

let current: Db | null = null;

// Scenarios call this with an in-process database; production code never does.
export function useDb(db: Db | null): void {
  current = db;
}

export function getDb(): Db | null {
  return current;
}
