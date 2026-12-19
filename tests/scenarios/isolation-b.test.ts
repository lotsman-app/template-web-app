import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

import { POST, GET } from '../../app/api/example/route.ts';
import { scenarioWorld } from './helper.ts';

// isolation-a.test.ts and isolation-b.test.ts run side by side, each on its own cloned database:
// each writes a note, gives the other file time to write its own, and sees only its own.
test('test file b sees only its own rows', async () => {
  const world = await scenarioWorld();
  try {
    const created = await POST(
      new Request('http://localhost/api/example', {
        method: 'POST',
        body: JSON.stringify({ body: 'note of file b' }),
      }),
    );
    assert.equal(created.status, 201);
    await sleep(500);

    const listed = await (await GET()).json();
    assert.deepEqual(listed, { notes: [{ id: 1, body: 'note of file b' }] });
  } finally {
    await world.close();
  }
});
