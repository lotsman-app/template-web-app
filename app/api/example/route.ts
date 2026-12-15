// Example route: stores a note in `example_notes` and lists the notes. Delete it when you build
// your own routes; keep tests/scenarios/ as the pattern for testing them.
import { getDb } from '../../lib/db.ts';

export const dynamic = 'force-dynamic';

type Note = { id: number; body: string };

export async function GET(): Promise<Response> {
  const db = getDb();
  if (!db) return Response.json({ error: 'database not configured' }, { status: 503 });
  const { rows } = await db.query<Note>('select id, body from example_notes order by id');
  return Response.json({ notes: rows });
}

export async function POST(request: Request): Promise<Response> {
  const db = getDb();
  if (!db) return Response.json({ error: 'database not configured' }, { status: 503 });
  const input = (await request.json().catch(() => null)) as { body?: unknown } | null;
  if (typeof input?.body !== 'string' || input.body.trim() === '') {
    return Response.json({ error: 'body is required' }, { status: 400 });
  }
  const { rows } = await db.query<Note>(
    'insert into example_notes (body) values ($1) returning id, body',
    [input.body.trim()],
  );
  return Response.json({ note: rows[0] }, { status: 201 });
}
