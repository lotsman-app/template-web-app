// Test database: a Postgres database per test file, cloned from a template database that holds the
// Supabase stand-ins and every file of supabase/migrations/ applied in name order.
// It needs LOTSMAN_TEST_DATABASE_URL, a superuser connection to a Postgres server
// (for example postgres://postgres:postgres@127.0.0.1:5432/postgres); `npm test` checks it first.
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { after } from 'node:test';

import pg from 'pg';

// The app reads identity columns as numbers, as its routes type them; pg returns bigint as text.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number(value));

const migrationsDir = new URL('../../supabase/migrations/', import.meta.url);

// What a fresh Supabase project has before the migrations run: the API roles and a minimal auth
// schema (the users table and auth.uid()).
const supabaseStandIns = `
do $$
declare
  wanted text;
begin
  -- Roles belong to the whole server, not to one database. Test files that start together all get
  -- here at once, so each role is created in its own block and a role another session created
  -- first (duplicate_object, or unique_violation when two creates overlap) is fine.
  foreach wanted in array array['anon nologin', 'authenticated nologin', 'service_role nologin bypassrls'] loop
    begin
      if not exists (select 1 from pg_roles where rolname = split_part(wanted, ' ', 1)) then
        execute 'create role ' || wanted;
      end if;
    exception when duplicate_object or unique_violation then
      null;
    end;
  end loop;
end $$;
create schema if not exists extensions;

create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
`;

// Serialises the creation of the template and every clone across test files that run in parallel.
const LOCK_KEY = 7_426_031;

function migrationFiles(): string[] {
  return readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort();
}

function serverUrl(): string {
  const url = process.env.LOTSMAN_TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'LOTSMAN_TEST_DATABASE_URL is not set: tests need a Postgres (see README.md, section Tests)',
    );
  }
  return url;
}

function urlOf(database: string): string {
  const url = new URL(serverUrl());
  url.pathname = `/${database}`;
  return url.toString();
}

// The template is named after what it holds, so one run builds it and every file of the run (and of
// later runs with the same migrations) reuses it.
function templateName(): string {
  const hash = createHash('sha256').update(supabaseStandIns);
  for (const file of migrationFiles())
    hash.update(file).update(readFileSync(new URL(file, migrationsDir)));
  return `app_test_template_${hash.digest('hex').slice(0, 16)}`;
}

async function applyAll(database: string): Promise<void> {
  const client = new pg.Client({ connectionString: urlOf(database) });
  await client.connect();
  try {
    await client.query(supabaseStandIns);
    for (const file of migrationFiles()) {
      try {
        await client.query(readFileSync(new URL(file, migrationsDir), 'utf8'));
      } catch (error) {
        throw new Error(`migration ${file} failed: ${(error as Error).message}`, { cause: error });
      }
    }
  } finally {
    await client.end();
  }
}

export interface TestDatabase {
  url: string;
  client: pg.Client;
}

let current: Promise<TestDatabase & { name: string }> | undefined;

async function cloneTemplate(): Promise<TestDatabase & { name: string }> {
  const admin = new pg.Client({ connectionString: serverUrl() });
  await admin.connect();
  const name = `app_test_${randomUUID().replaceAll('-', '')}`;
  try {
    await admin.query('select pg_advisory_lock($1)', [LOCK_KEY]);
    const template = templateName();
    const exists = await admin.query('select 1 from pg_database where datname = $1', [template]);
    if (exists.rowCount === 0) {
      await admin.query(`create database ${template}`);
      try {
        await applyAll(template);
      } catch (error) {
        await admin.query(`drop database if exists ${template} with (force)`);
        throw error;
      }
    }
    await admin.query(`create database ${name} template ${template}`);
  } finally {
    await admin.end();
  }
  const client = new pg.Client({ connectionString: urlOf(name) });
  await client.connect();
  return { name, url: urlOf(name), client };
}

// The database of this test file: cloned from the migrated template on first use, dropped when the
// file ends. Every test file runs in its own process, so no two files share it.
export function testDatabase(): Promise<TestDatabase> {
  current ??= cloneTemplate();
  return current;
}

after(async () => {
  if (!current) return;
  const database = await current.catch(() => undefined);
  current = undefined;
  if (!database) return;
  await database.client.end().catch(() => undefined);
  const admin = new pg.Client({ connectionString: serverUrl() });
  await admin.connect();
  try {
    await admin.query(`drop database if exists ${database.name} with (force)`);
  } finally {
    await admin.end();
  }
});
