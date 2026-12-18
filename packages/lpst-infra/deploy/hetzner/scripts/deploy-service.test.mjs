import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { writeFile, readFile, chmod, chown, stat } from 'node:fs/promises';

import { test } from 'vitest';

import {
  image,
  previous,
  refsText,
  fixture,
} from '../test-support/runtime-fixture.mjs';

const upCalls = (calls) =>
  calls.filter((call) => call.command === 'docker' && call.args.includes('up'));

const imageCommands = (calls, operation) =>
  calls.filter(
    (call) =>
      call.command === 'docker' &&
      call.args[0] === 'image' &&
      call.args[1] === operation
  );

const seedImages = async (f, refs) => {
  const filename = `${f.root}/docker-images.json`;
  const images = JSON.parse(await readFile(filename, 'utf-8'));

  for (const ref of refs) {
    const [, id] = ref.split('@');
    images[ref] = id;
  }

  await writeFile(filename, JSON.stringify(images));
};

const readImages = async (f) =>
  JSON.parse(await readFile(`${f.root}/docker-images.json`, 'utf-8'));

const assertTargeted = (calls, service) => {
  assert.ok(
    calls
      .filter((call) => call.command === 'docker')
      .every(
        (call) =>
          !call.args.includes('down') &&
          !call.args.includes('--renew-anon-volumes')
      )
  );
  assert.ok(
    upCalls(calls).every(
      (call) => call.args.includes('--no-deps') && call.args.at(-1) === service
    )
  );
};

test('a backend rollout changes exactly its image and never recreates PostgreSQL', async (t) => {
  const f = await fixture(t);
  const candidate = image('backend', 'a');

  const result = await f.run('deploy-service.sh', ['backend', candidate], {
    BACKEND_IMAGE: image('backend', 'f'),
  });

  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(await f.refs(), { ...previous, BACKEND_IMAGE: candidate });
  const calls = await f.calls();
  assert.equal(upCalls(calls).length, 1);
  assert.equal(
    upCalls(calls)[0].image,
    candidate,
    'inherited environment cannot override saved image state'
  );
  assertTargeted(calls, 'backend');
  assert.equal(
    await readFile(`${f.root}/data/postgres/sentinel`, 'utf-8'),
    'database must survive'
  );
});

test('successful rollout prunes older images only from its app after health checks and preserves stopped-container images', async (t) => {
  const f = await fixture(t);
  const candidate = image('backend', 'a');
  const stopped = image('backend', '5');
  const obsolete = image('backend', '6');
  const unrelated = `lepetitsaintthomas/other@sha256:${'7'.repeat(64)}`;
  await seedImages(f, [stopped, obsolete, unrelated]);

  const result = await f.run('deploy-service.sh', ['backend', candidate], {
    FAKE_EXTRA_CONTAINER_IMAGES: JSON.stringify([stopped.split('@')[1]]),
  });

  assert.equal(result.code, 0, result.stderr);
  const images = await readImages(f);
  assert.equal(
    images['lepetitsaintthomas/backend:lpst-rollback'],
    previous.BACKEND_IMAGE.split('@')[1]
  );

  for (const ref of [candidate, previous.BACKEND_IMAGE, stopped, unrelated]) {
    assert.ok(images[ref], ref);
  }

  assert.equal(images[obsolete], undefined);
  const calls = await f.calls();
  assert.deepEqual(
    imageCommands(calls, 'rm').map((call) => call.args.at(-1)),
    [obsolete]
  );
  const healthIndex = calls.findIndex((call) => call.command === 'curl');

  const cleanupIndex = calls.findIndex(
    (call) => call.command === 'docker' && call.args[0] === 'image'
  );

  assert.ok(healthIndex < cleanupIndex);
  assert.ok(
    calls.every(
      (call) => !call.args?.includes('prune') && !call.args?.includes('--force')
    )
  );
});

test('next rollout rotates the rollback image and same-digest redeployment preserves it', async (t) => {
  const f = await fixture(t);
  const first = image('backend', 'a');
  const second = image('backend', 'b');

  for (const candidate of [first, second]) {
    const result = await f.run('deploy-service.sh', ['backend', candidate]);
    assert.equal(result.code, 0, result.stderr);
  }

  const stale = image('backend', 'c');
  await seedImages(f, [stale]);
  const result = await f.run('deploy-service.sh', ['backend', second]);
  assert.equal(result.code, 0, result.stderr);
  const images = await readImages(f);
  assert.equal(
    images['lepetitsaintthomas/backend:lpst-rollback'],
    first.split('@')[1]
  );
  assert.ok(images[first]);
  assert.ok(images[second]);
  assert.equal(images[previous.BACKEND_IMAGE], undefined);
  assert.equal(images[stale], undefined);
});

test('failed candidate leaves rollback tags and older images intact', async (t) => {
  const f = await fixture(t);
  const older = image('backend', '5');
  await seedImages(f, [older]);
  const candidate = image('backend', 'a');

  const result = await f.run('deploy-service.sh', ['backend', candidate], {
    FAKE_UNHEALTHY_IMAGE: candidate,
  });

  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), previous);
  const images = await readImages(f);
  assert.ok(images[older]);
  assert.deepEqual(imageCommands(await f.calls(), 'tag'), []);
  assert.deepEqual(imageCommands(await f.calls(), 'rm'), []);
});

test('cleanup failure reports an error without rolling back the healthy candidate', async (t) => {
  const f = await fixture(t);
  const candidate = image('backend', 'a');
  const older = image('backend', '5');
  await seedImages(f, [older]);

  const result = await f.run('deploy-service.sh', ['backend', candidate], {
    FAKE_IMAGE_RM_FAILURE: older,
  });

  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), { ...previous, BACKEND_IMAGE: candidate });
  assert.equal(upCalls(await f.calls()).length, 1);
  assert.match(result.stderr, /cleanup.*failed/iu);
});

test('retry after rollback tag failure retains the actual previous successful deployment', async (t) => {
  const f = await fixture(t);
  const first = image('backend', 'a');
  const second = image('backend', 'b');
  const initial = await f.run('deploy-service.sh', ['backend', first]);
  assert.equal(initial.code, 0, initial.stderr);

  const failed = await f.run('deploy-service.sh', ['backend', second], {
    FAKE_IMAGE_TAG_FAILURE: '1',
  });

  assert.notEqual(failed.code, 0);
  assert.deepEqual(await f.refs(), { ...previous, BACKEND_IMAGE: second });
  const retried = await f.run('deploy-service.sh', ['backend', second]);
  assert.equal(retried.code, 0, retried.stderr);
  const images = await readImages(f);
  assert.equal(
    images['lepetitsaintthomas/backend:lpst-rollback'],
    first.split('@')[1]
  );
  assert.ok(images[first]);
  assert.ok(images[second]);
});

test('interruption before retention recording defers deletion when the current digest has no matching record', async (t) => {
  const f = await fixture(t);
  const first = image('backend', 'a');
  const second = image('backend', 'b');
  const initial = await f.run('deploy-service.sh', ['backend', first]);
  assert.equal(initial.code, 0, initial.stderr);
  // Model a crash after committing the new refs, before recording its rollback.
  await seedImages(f, [second]);
  await writeFile(
    `${f.root}/image-refs.env`,
    refsText({ ...previous, BACKEND_IMAGE: second })
  );
  await writeFile(`${f.root}/state/active-backend`, second);
  const callsBefore = await f.calls();
  const result = await f.run('deploy-service.sh', ['backend', second]);
  assert.equal(result.code, 0, result.stderr);
  const images = await readImages(f);
  assert.ok(images[first]);
  assert.ok(images[second]);
  const callsAfter = await f.calls();
  assert.deepEqual(
    imageCommands(callsAfter.slice(callsBefore.length), 'rm'),
    []
  );
  assert.match(result.stderr, /rollback.*(?:missing|recorded)/iu);
});

test('retention records reject foreign digests, duplicate keys and shell content before image deletion', async (t) => {
  const f = await fixture(t);
  const candidate = image('backend', 'a');
  const initial = await f.run('deploy-service.sh', ['backend', candidate]);
  assert.equal(initial.code, 0, initial.stderr);
  const record = `${f.root}/state/image-retention-backend.env`;
  const sentinel = `${f.root}/retention-executed`;

  for (const content of [
    `CURRENT_IMAGE=${candidate}\nROLLBACK_IMAGE=${image('housing', '5')}\n`,
    `CURRENT_IMAGE=${candidate}\nCURRENT_IMAGE=${candidate}\nROLLBACK_IMAGE=${previous.BACKEND_IMAGE}\n`,
    `CURRENT_IMAGE=${candidate}\nROLLBACK_IMAGE=${previous.BACKEND_IMAGE}\nEXTRA=$(touch ${sentinel})\n`,
  ]) {
    await writeFile(record, content);
    const before = await f.calls();
    const result = await f.run('deploy-service.sh', ['backend', candidate]);
    assert.notEqual(result.code, 0);
    const after = await f.calls();
    assert.deepEqual(imageCommands(after.slice(before.length), 'rm'), []);
    assert.deepEqual(imageCommands(after.slice(before.length), 'tag'), []);
  }

  assert.equal(existsSync(sentinel), false);
});

test('a different deployment after an interrupted candidate retains the last proven healthy image', async (t) => {
  const f = await fixture(t);
  const healthy = image('backend', 'a');
  const interrupted = image('backend', 'b');
  const next = image('backend', 'c');
  const initial = await f.run('deploy-service.sh', ['backend', healthy]);
  assert.equal(initial.code, 0, initial.stderr);
  await seedImages(f, [interrupted]);
  await writeFile(
    `${f.root}/image-refs.env`,
    refsText({ ...previous, BACKEND_IMAGE: interrupted })
  );
  await writeFile(`${f.root}/state/active-backend`, interrupted);
  const result = await f.run('deploy-service.sh', ['backend', next]);
  assert.equal(result.code, 0, result.stderr);
  const images = await readImages(f);
  assert.ok(images[healthy]);
  assert.ok(images[next]);
  assert.equal(images[interrupted], undefined);
  assert.equal(
    images['lepetitsaintthomas/backend:lpst-rollback'],
    healthy.split('@')[1]
  );
  assert.equal(
    await readFile(`${f.root}/state/image-retention-backend.env`, 'utf-8'),
    `CURRENT_IMAGE=${next}\nROLLBACK_IMAGE=${healthy}\n`
  );
});

test('unsafe Docker inventory failures prevent image deletion after a healthy rollout', async (t) => {
  for (const failure of [
    'FAKE_IMAGE_TAG_FAILURE',
    'FAKE_IMAGE_LIST_FAILURE',
    'FAKE_CONTAINER_LIST_FAILURE',
    'FAKE_CONTAINER_INSPECT_FAILURE',
  ]) {
    const f = await fixture(t);
    await seedImages(f, [image('backend', '5')]);
    const candidate = image('backend', 'a');

    const result = await f.run('deploy-service.sh', ['backend', candidate], {
      [failure]: '1',
    });

    assert.notEqual(result.code, 0, failure);
    assert.deepEqual(await f.refs(), { ...previous, BACKEND_IMAGE: candidate });
    assert.equal(upCalls(await f.calls()).length, 1);
    assert.deepEqual(imageCommands(await f.calls(), 'rm'), []);
  }
});

test('a same-digest deployment without a recorded rollback preserves legacy images', async (t) => {
  const f = await fixture(t);
  const older = image('backend', '5');
  await seedImages(f, [older]);

  const result = await f.run('deploy-service.sh', [
    'backend',
    previous.BACKEND_IMAGE,
  ]);

  assert.equal(result.code, 0, result.stderr);
  const images = await readImages(f);
  assert.ok(images[older]);
  assert.deepEqual(imageCommands(await f.calls(), 'rm'), []);
  assert.match(result.stderr, /rollback.*(?:missing|recorded)/iu);
});

test('root-run rollouts preserve the runtime owner and private image-ref permissions on success and rollback', async (t) => {
  for (const overrides of [
    {},
    { FAKE_UNHEALTHY_IMAGE: image('backend', 'a') },
  ]) {
    const f = await fixture(t);
    await chown(f.root, 1001, 1001);
    await chown(`${f.root}/image-refs.env`, 1001, 1001);
    await chmod(`${f.root}/image-refs.env`, 0o600);
    const candidate = image('backend', 'a');

    const result = await f.run(
      'deploy-service.sh',
      ['backend', candidate],
      overrides
    );

    if (overrides.FAKE_UNHEALTHY_IMAGE) {
      assert.notEqual(result.code, 0);
      assert.deepEqual(await f.refs(), previous);
      assert.equal(upCalls(await f.calls()).length, 2);
    } else {
      assert.equal(result.code, 0, result.stderr);
      assert.deepEqual(await f.refs(), {
        ...previous,
        BACKEND_IMAGE: candidate,
      });
      assert.equal(upCalls(await f.calls()).length, 1);
    }

    const metadata = await stat(`${f.root}/image-refs.env`);
    assert.equal(metadata.uid, 1001);
    assert.equal(metadata.gid, 1001);
    assert.equal(metadata.mode % 0o1000, 0o600);
  }
});

test('rejects unsupported services, foreign repositories, tags and malformed digests before touching Docker or refs', async (t) => {
  const f = await fixture(t);

  for (const args of [
    ['postgres', image('backend', 'a')],
    ['restaurant', image('restaurant', 'a')],
    ['admin', image('admin', 'a')],
    ['housing', image('housing', 'a')],
    ['backend', image('housing', 'a')],
    ['backend', 'lepetitsaintthomas/backend:latest'],
    ['backend', image('backend', 'A')],
    ['backend', `${image('backend', 'a')};touch /tmp/unwanted`],
    ['backend'],
    ['backend', image('backend', 'a'), 'extra'],
  ]) {
    const runResult1 = await f.run('deploy-service.sh', args);
    assert.notEqual(runResult1.code, 0, args.join(' '));
  }

  assert.deepEqual(await f.refs(), previous);
  assert.deepEqual(await f.calls(), []);
});

test('image state is validated as data and never sourced as shell code', async (t) => {
  const f = await fixture(t);
  const sentinel = `${f.root}/executed`;

  for (const malformed of [
    `${refsText(previous)}EXTRA=$(touch ${sentinel})\n`,
    `${refsText(previous)}BACKEND_IMAGE=${image('backend', 'a')}\n`,
    refsText({ BACKEND_IMAGE: image('admin', 'a') }),
  ]) {
    await writeFile(`${f.root}/image-refs.env`, malformed);

    const runResult2 = await f.run('deploy-service.sh', [
      'backend',
      image('backend', 'a'),
    ]);

    assert.notEqual(runResult2.code, 0);
    assert.equal(
      await readFile(`${f.root}/image-refs.env`, 'utf-8'),
      malformed
    );
  }

  assert.equal(existsSync(sentinel), false);
  assert.deepEqual(await f.calls(), []);
});

test('two concurrent backend deployments serialize the whole rollout without losing state', async (t) => {
  const f = await fixture(t);
  const first = image('backend', 'a');
  const second = image('backend', 'b');

  const results = await Promise.all([
    f.run('deploy-service.sh', ['backend', first], {
      FAKE_PULL_DELAY: '250',
    }),
    f.run('deploy-service.sh', ['backend', second], {
      FAKE_PULL_DELAY: '250',
    }),
  ]);

  assert.ok(
    results.every((result) => result.code === 0),
    JSON.stringify(results)
  );
  const finalRefs = await f.refs();
  assert.ok(
    finalRefs.BACKEND_IMAGE === first || finalRefs.BACKEND_IMAGE === second
  );
  const recordedCalls1 = await f.calls();

  const operations = recordedCalls1.filter(
    (call) =>
      call.command === 'docker' &&
      (call.args.includes('pull') || call.args.includes('up'))
  );

  assert.equal(operations.length, 4);
  assert.equal(operations[0].image, operations[1].image);
  assert.equal(operations[2].image, operations[3].image);
  assert.notEqual(operations[0].image, operations[2].image);
});

test('failed backend rollout restores its previous image while reporting failure', async (t) => {
  const f = await fixture(t);
  const candidate = image('backend', 'b');

  const result = await f.run('deploy-service.sh', ['backend', candidate], {
    FAKE_UNHEALTHY_IMAGE: candidate,
  });

  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), previous);
  const calls = await f.calls();
  assert.deepEqual(
    upCalls(calls).map((call) => call.image),
    [candidate, previous.BACKEND_IMAGE]
  );
  assertTargeted(calls, 'backend');
  assert.equal(
    await readFile(`${f.root}/state/active-backend`, 'utf-8'),
    previous.BACKEND_IMAGE
  );
});

test('Compose startup failure also restores the old image; pull failure changes no running service', async (t) => {
  const f = await fixture(t);
  const candidate = image('backend', 'a');

  const runResult3 = await f.run('deploy-service.sh', ['backend', candidate], {
    FAKE_PULL_FAILURE: candidate,
  });

  assert.notEqual(runResult3.code, 0);
  assert.deepEqual(await f.refs(), previous);
  assert.equal(upCalls(await f.calls()).length, 0);

  const runResult4 = await f.run('deploy-service.sh', ['backend', candidate], {
    FAKE_UP_FAILURE: candidate,
  });

  assert.notEqual(runResult4.code, 0);
  assert.deepEqual(await f.refs(), previous);
  assert.deepEqual(
    upCalls(await f.calls()).map((call) => call.image),
    [candidate, previous.BACKEND_IMAGE]
  );
});

test('rollback health failure preserves old refs and reports that recovery needs attention', async (t) => {
  const f = await fixture(t);

  const result = await f.run(
    'deploy-service.sh',
    ['backend', image('backend', 'a')],
    {
      FAKE_ALL_UNHEALTHY: '1',
    }
  );

  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), previous);
  assert.match(result.stderr, /rollback.*(?:failed|unhealthy|attention)/iu);
});

test('backend rollout aborts before any image mutation when its fresh backup fails', async (t) => {
  const f = await fixture(t);
  await writeFile(`${f.root}/state/last-backup-success`, '1700000000\n');

  const result = await f.run(
    'deploy-service.sh',
    ['backend', image('backend', 'a')],
    {
      FAKE_UPLOAD_FAILURE: '1',
    }
  );

  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), previous);
  assert.equal(upCalls(await f.calls()).length, 0);
  assert.equal(
    await readFile(`${f.root}/state/last-backup-success`, 'utf-8'),
    '1700000000\n'
  );
});

test(
  'backend rollout backs up inside its existing lock before starting the candidate',
  { timeout: 10_000 },
  async (t) => {
    const f = await fixture(t);

    const result = await f.run('deploy-service.sh', [
      'backend',
      image('backend', 'a'),
    ]);

    assert.equal(result.code, 0, result.stderr);
    const calls = await f.calls();
    assert.equal(
      calls.filter((call) => call.operation === 'pg_dump').length,
      1
    );
    assert.ok(
      calls.findIndex((call) => call.command === 'upload-complete') <
        calls.findIndex(
          (call) => call.command === 'docker' && call.args.includes('up')
        )
    );
    assert.match(
      await readFile(`${f.root}/state/last-backup-success`, 'utf-8'),
      /^\d+\n$/u
    );
    assertTargeted(calls, 'backend');
  }
);
