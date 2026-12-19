# Testing

How tests are written in this Next.js + Supabase app. The short form is in `CLAUDE.md`.

## Principle

Fake only what we do not own. The database, the route handlers and the server code are ours, so a
test runs them for real. An outside API (a payment provider, an email service, a model API) is not
ours, so a test replaces it at its client, the one place the app talks to it.

Parts that must agree are proven by a scenario of their real code. A route and the schema it reads
agree only when a test runs the route against the migrated schema. A test that stubs the database
proves the stub, not the app.

Never copy another part's logic into a test; import it. A test that rebuilds a price, a status or a
SQL filter by hand passes while the real code is wrong. Import the function, or call the route.

## Which test for what

- **Unit test**: a pure function (parsing, formatting, a calculation). No database, no fakes.
  Lives in `tests/*.test.ts`.
- **Adapter test**: code that talks to something outside, tested at that outside boundary. Fake the
  outside service with a small server or a recorded response at the client, and check what the
  adapter sends and how it reads the answer.
- **Scenario**: a user-visible flow through real code. It calls the route handler from
  `app/api/` with a `Request` and checks the `Response` and the rows in the database. Lives in
  `tests/scenarios/`.

A bug fix adds a scenario that fails without the fix and passes with it.

## Scenarios

`tests/helpers/db.ts` gives each test file its own Postgres database. It builds a template database
once (the Supabase roles and an `auth` schema with `auth.users` and `auth.uid()`, then every file of
`supabase/migrations/` in order) and clones it for the file; the clone is dropped when the file ends.
A scenario sees the schema production gets, and a new migration is picked up without any change to
the helper. Two test files never see each other's rows. There is no browser and no network.

`tests/scenarios/helper.ts` puts that database behind the port in `app/lib/db.ts` and empties every
table of `public` first, so each test starts from an empty database.

`tests/scenarios/example.test.ts` is the pattern: build the world, call the handler, check the
response and the database, close the world. Copy it for a new route.

Server code reaches the database through the port in `app/lib/db.ts`. In production, connect your
client there; in a scenario the helper puts the cloned database behind the same port.

`pg` is a devDependency only. It never ships with the app.

## A Postgres for the tests

Tests run on a shared Postgres server, given by `LOTSMAN_TEST_DATABASE_URL` (a superuser connection
URL).

- In a Lotsman sandbox, `sandbox.image.postgres: true` in `lotsman.yaml` gives the sandbox a
  Postgres and sets the variable.
- On a laptop, run a Postgres with Docker and export the URL:

  ```
  docker run --rm -d --name app-test-db -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:17
  export LOTSMAN_TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres
  ```

- CI starts a Postgres service and sets the variable for the `npm test` step.

Without the variable `npm test` stops at once, before any test runs, with a message that says this.

## Running

`npm test` runs `tests/*.test.ts` and `tests/scenarios/*.test.ts` with `node --test`. CI runs the
same command.

## Rules

- Do not test through a browser unless the task is about the browser.
- Do not assert on the text of source files or docs.
- Do not weaken or skip a test to make a change pass; fix the code.
