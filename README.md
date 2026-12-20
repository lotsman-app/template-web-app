# Web app template

The starting point of a new Lotsman project: a small web app that builds, deploys and answers its
health check without any environment variable, so the first pull request of an agent has a green
pipeline to build on.

## Stack

- Next.js (App Router) and TypeScript, Node 22
- Supabase for the database (connected by the owner when the project needs one)
- Vercel for hosting; functions run in the `fra1` region (`vercel.json`)

## What is in it

- `app/` — the pages and the health route `app/api/health/route.ts`, which answers `GET /api/health`
  with `{"status":"ok"}`.
- `tests/` — the smoke test of the health route and the scenarios of the example route (`npm test`,
  on a shared Postgres, see Tests below).
- `lotsman.yaml` — the project contract: the install and verify commands, the deploy provider and
  the health path.
- `lotsman.policy.json` — the policy of the project; it holds the migration rules: a destructive migration asks the owner, an additive one only notifies.
- `supabase/migrations/` — the database migrations, applied to production by
  `.github/workflows/supabase-migrations.yml`.
- `CLAUDE.md` — the rules for agents that work in the project.
- `.github/workflows/ci.yml` — install, typecheck, build and test (with a Postgres service) on every pull request.

`lotsman.yaml` and `lotsman.policy.json` point to the schemas that Lotsman publishes, so an editor
checks them as you type. No copy of a schema lives here.

## Checks

- **Typecheck and lint** (`npm run typecheck`, `npm run lint`): find type errors and mistakes in the code.
- **Tests** (`npm test`): the smoke test and the scenarios, on a real Postgres.
- **Secret scan**: gitleaks looks for keys and tokens in the commits you push, with the rules of `.gitleaks.toml`. The pre-push hook `.githooks/pre-push` runs it before every push, then typecheck and lint, and blocks the push when any of them fails. The `secret-scan` job of `.github/workflows/ci.yml` runs it again on every pull request and on `main`. It needs no secret.
- **Dependabot security updates** (`.github/dependabot.yml`): pull requests for dependencies with a known security fix.

`npm ci` turns the hook on (it sets `core.hooksPath` to `.githooks` when this folder is the top of its own git repository) and installs the pinned, checksum-verified gitleaks into `node_modules/.gitleaks/`. If the download fails, `npm ci` still succeeds; run `node scripts/install-gitleaks.mjs` or put gitleaks on your PATH, because the hook blocks the push while gitleaks is missing.

These checks must not be disabled, loosened or bypassed, by people or by agents: no `git push --no-verify`, no edits to the hook, `.gitleaks.toml` or the workflow to silence a finding.

## Checks that must not block a merge

Lotsman merges in batches and judges the batch commit on `lotsman/batch-**` by every check CI
reports there, unless `lotsman.yaml` lists the checks that count in `merge_train.checks`. A check that
must not block a merge, for example an advisory scan, is kept non-red in CI itself: do not run it on
`lotsman/batch-**`, or set `continue-on-error: true` on its step so a failure there leaves the job
green. A red check that is neither listed nor kept non-red blocks the batch.

## Database migrations

Migrations live in `supabase/migrations/`. A push to `main` that changes that folder runs the
`supabase-migrations.yml` workflow, which applies the pending ones with `supabase db push` against
the `SUPABASE_DB_URL` Actions secret. A migration whose leading comment lines carry
`-- lotsman: after-deploy` waits, with every migration after it, until the workflow is run by hand
with `after_deploy` set.

## Tests

Tests run on a shared Postgres server. Each test file gets its own database, cloned from a template
database that has every migration of `supabase/migrations/` applied, and drops it when the file ends.
The server is given by `LOTSMAN_TEST_DATABASE_URL`, a superuser connection URL.

- In a Lotsman sandbox, `sandbox.image.postgres: true` in `lotsman.yaml` gives the sandbox a Postgres
  and sets the variable.
- On a laptop, start one with Docker and export the URL:

  ```
  docker run --rm -d --name app-test-db -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:17
  export LOTSMAN_TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres
  ```

- CI starts a Postgres service and sets the variable for `npm test`.

Without the variable `npm test` stops at once, before any test runs, and prints these steps.

## Commands

```
npm ci
npm run dev        # local server
npm run typecheck
npm run build
npm test           # needs LOTSMAN_TEST_DATABASE_URL, see Tests
```
