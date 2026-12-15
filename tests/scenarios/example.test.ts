import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GET, POST } from '../../app/api/example/route.ts';
import { scenarioWorld } from './helper.ts';

test('a note posted to /api/example is stored and listed', async () => {
  const world = await scenarioWorld();
  try {
    const created = await POST(
      new Request('http://localhost/api/example', {
        method: 'POST',
        body: JSON.stringify({ body: '  first note ' }),
      }),
    );
    assert.equal(created.status, 201);

    const listed = await (await GET()).json();
    assert.deepEqual(listed, { notes: [{ id: 1, body: 'first note' }] });

    const stored = await world.db.query('select body from example_notes');
    assert.deepEqual(stored.rows, [{ body: 'first note' }]);
  } finally {
    await world.close();
  }
});

test('an empty note is refused and nothing is stored', async () => {
  const world = await scenarioWorld();
  try {
    const refused = await POST(
      new Request('http://localhost/api/example', {
        method: 'POST',
        body: JSON.stringify({ body: ' ' }),
      }),
    );
    assert.equal(refused.status, 400);
    assert.deepEqual((await world.db.query('select 1 from example_notes')).rows, []);
  } finally {
    await world.close();
  }
});
