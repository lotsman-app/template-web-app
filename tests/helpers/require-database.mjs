// Run by `npm test` before any test starts: the tests need a shared Postgres, and failing here gives
// one clear message instead of a stack trace from every test file.
if (!process.env.LOTSMAN_TEST_DATABASE_URL) {
  console.error(
    [
      'npm test needs a Postgres: LOTSMAN_TEST_DATABASE_URL is not set.',
      '',
      'In a Lotsman sandbox set `sandbox.image.postgres: true` in lotsman.yaml; the sandbox then has a',
      'Postgres and exports the URL.',
      '',
      'On a laptop, start a Postgres with Docker and export the URL:',
      '  docker run --rm -d --name app-test-db -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:17',
      '  export LOTSMAN_TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres',
    ].join('\n'),
  );
  process.exit(1);
}
