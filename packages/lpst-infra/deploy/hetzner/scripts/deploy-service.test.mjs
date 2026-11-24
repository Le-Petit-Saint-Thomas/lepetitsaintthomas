import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  symlink,
  chmod,
  chown,
  stat,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { test } from 'vitest';

import {
  runtime,
  image,
  previous,
  refsText,
  fixture,
  stage,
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

test('an admin rollout changes exactly its image and never recreates PostgreSQL', async (t) => {
  const f = await fixture(t);
  const candidate = image('admin', 'a');

  const result = await f.run('deploy-service.sh', ['admin', candidate], {
    ADMIN_IMAGE: image('admin', 'f'),
  });

  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(await f.refs(), { ...previous, ADMIN_IMAGE: candidate });
  const calls = await f.calls();
  assert.equal(upCalls(calls).length, 1);
  assert.equal(
    upCalls(calls)[0].image,
    candidate,
    'inherited environment cannot override saved image state'
  );
  assertTargeted(calls, 'admin');
  assert.equal(
    await readFile(`${f.root}/data/postgres/sentinel`, 'utf-8'),
    'database must survive'
  );
});

test('successful rollout prunes older images only from its app after health checks and preserves stopped-container images', async (t) => {
  const f = await fixture(t);
  const candidate = image('admin', 'a');
  const stopped = image('admin', '5');
  const obsolete = image('admin', '6');
  const unrelated = image('housing', '7');
  await seedImages(f, [stopped, obsolete, unrelated]);

  const result = await f.run('deploy-service.sh', ['admin', candidate], {
    FAKE_EXTRA_CONTAINER_IMAGES: JSON.stringify([stopped.split('@')[1]]),
  });

  assert.equal(result.code, 0, result.stderr);
  const images = await readImages(f);
  assert.equal(
    images['lepetitsaintthomas/web-admin:lpst-rollback'],
    previous.ADMIN_IMAGE.split('@')[1]
  );

  for (const ref of [candidate, previous.ADMIN_IMAGE, stopped, unrelated]) {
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
      (call) => !call.args.includes('prune') && !call.args.includes('--force')
    )
  );
});

test('next rollout rotates the rollback image and same-digest redeployment preserves it', async (t) => {
  const f = await fixture(t);
  const first = image('admin', 'a');
  const second = image('admin', 'b');

  for (const candidate of [first, second]) {
    const result = await f.run('deploy-service.sh', ['admin', candidate]);
    assert.equal(result.code, 0, result.stderr);
  }

  const stale = image('admin', 'c');
  await seedImages(f, [stale]);
  const result = await f.run('deploy-service.sh', ['admin', second]);
  assert.equal(result.code, 0, result.stderr);
  const images = await readImages(f);
  assert.equal(
    images['lepetitsaintthomas/web-admin:lpst-rollback'],
    first.split('@')[1]
  );
  assert.ok(images[first]);
  assert.ok(images[second]);
  assert.equal(images[previous.ADMIN_IMAGE], undefined);
  assert.equal(images[stale], undefined);
});

test('failed candidate leaves rollback tags and older images intact', async (t) => {
  const f = await fixture(t);
  const older = image('admin', '5');
  await seedImages(f, [older]);
  const candidate = image('admin', 'a');

  const result = await f.run('deploy-service.sh', ['admin', candidate], {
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
  const candidate = image('admin', 'a');
  const older = image('admin', '5');
  await seedImages(f, [older]);

  const result = await f.run('deploy-service.sh', ['admin', candidate], {
    FAKE_IMAGE_RM_FAILURE: older,
  });

  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), { ...previous, ADMIN_IMAGE: candidate });
  assert.equal(upCalls(await f.calls()).length, 1);
  assert.match(result.stderr, /cleanup.*failed/iu);
});

test('retry after rollback tag failure retains the actual previous successful deployment', async (t) => {
  const f = await fixture(t);
  const first = image('admin', 'a');
  const second = image('admin', 'b');
  const initial = await f.run('deploy-service.sh', ['admin', first]);
  assert.equal(initial.code, 0, initial.stderr);

  const failed = await f.run('deploy-service.sh', ['admin', second], {
    FAKE_IMAGE_TAG_FAILURE: '1',
  });

  assert.notEqual(failed.code, 0);
  assert.deepEqual(await f.refs(), { ...previous, ADMIN_IMAGE: second });
  const retried = await f.run('deploy-service.sh', ['admin', second]);
  assert.equal(retried.code, 0, retried.stderr);
  const images = await readImages(f);
  assert.equal(
    images['lepetitsaintthomas/web-admin:lpst-rollback'],
    first.split('@')[1]
  );
  assert.ok(images[first]);
  assert.ok(images[second]);
});

test('interruption before retention recording defers deletion when the current digest has no matching record', async (t) => {
  const f = await fixture(t);
  const first = image('admin', 'a');
  const second = image('admin', 'b');
  const initial = await f.run('deploy-service.sh', ['admin', first]);
  assert.equal(initial.code, 0, initial.stderr);
  // Model a crash after committing the new refs, before recording its rollback.
  await seedImages(f, [second]);
  await writeFile(
    `${f.root}/image-refs.env`,
    refsText({ ...previous, ADMIN_IMAGE: second })
  );
  await writeFile(`${f.root}/state/active-admin`, second);
  const callsBefore = await f.calls();
  const result = await f.run('deploy-service.sh', ['admin', second]);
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
  const candidate = image('admin', 'a');
  const initial = await f.run('deploy-service.sh', ['admin', candidate]);
  assert.equal(initial.code, 0, initial.stderr);
  const record = `${f.root}/state/image-retention-admin.env`;
  const sentinel = `${f.root}/retention-executed`;

  for (const content of [
    `CURRENT_IMAGE=${candidate}\nROLLBACK_IMAGE=${image('housing', '5')}\n`,
    `CURRENT_IMAGE=${candidate}\nCURRENT_IMAGE=${candidate}\nROLLBACK_IMAGE=${previous.ADMIN_IMAGE}\n`,
    `CURRENT_IMAGE=${candidate}\nROLLBACK_IMAGE=${previous.ADMIN_IMAGE}\nEXTRA=$(touch ${sentinel})\n`,
  ]) {
    await writeFile(record, content);
    const before = await f.calls();
    const result = await f.run('deploy-service.sh', ['admin', candidate]);
    assert.notEqual(result.code, 0);
    const after = await f.calls();
    assert.deepEqual(imageCommands(after.slice(before.length), 'rm'), []);
    assert.deepEqual(imageCommands(after.slice(before.length), 'tag'), []);
  }

  assert.equal(existsSync(sentinel), false);
});

test('a different deployment after an interrupted candidate retains the last proven healthy image', async (t) => {
  const f = await fixture(t);
  const healthy = image('admin', 'a');
  const interrupted = image('admin', 'b');
  const next = image('admin', 'c');
  const initial = await f.run('deploy-service.sh', ['admin', healthy]);
  assert.equal(initial.code, 0, initial.stderr);
  await seedImages(f, [interrupted]);
  await writeFile(
    `${f.root}/image-refs.env`,
    refsText({ ...previous, ADMIN_IMAGE: interrupted })
  );
  await writeFile(`${f.root}/state/active-admin`, interrupted);
  const result = await f.run('deploy-service.sh', ['admin', next]);
  assert.equal(result.code, 0, result.stderr);
  const images = await readImages(f);
  assert.ok(images[healthy]);
  assert.ok(images[next]);
  assert.equal(images[interrupted], undefined);
  assert.equal(
    images['lepetitsaintthomas/web-admin:lpst-rollback'],
    healthy.split('@')[1]
  );
  assert.equal(
    await readFile(`${f.root}/state/image-retention-admin.env`, 'utf-8'),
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
    await seedImages(f, [image('admin', '5')]);
    const candidate = image('admin', 'a');

    const result = await f.run('deploy-service.sh', ['admin', candidate], {
      [failure]: '1',
    });

    assert.notEqual(result.code, 0, failure);
    assert.deepEqual(await f.refs(), { ...previous, ADMIN_IMAGE: candidate });
    assert.equal(upCalls(await f.calls()).length, 1);
    assert.deepEqual(imageCommands(await f.calls(), 'rm'), []);
  }
});

test('a same-digest deployment without a recorded rollback preserves legacy images', async (t) => {
  const f = await fixture(t);
  const older = image('admin', '5');
  await seedImages(f, [older]);

  const result = await f.run('deploy-service.sh', [
    'admin',
    previous.ADMIN_IMAGE,
  ]);

  assert.equal(result.code, 0, result.stderr);
  const images = await readImages(f);
  assert.ok(images[older]);
  assert.deepEqual(imageCommands(await f.calls(), 'rm'), []);
  assert.match(result.stderr, /rollback.*(?:missing|recorded)/iu);
});

test('root-run rollouts preserve the runtime owner and private image-ref permissions on success and rollback', async (t) => {
  for (const overrides of [{}, { FAKE_UNHEALTHY_IMAGE: image('admin', 'a') }]) {
    const f = await fixture(t);
    await chown(f.root, 1001, 1001);
    await chown(`${f.root}/image-refs.env`, 1001, 1001);
    await chmod(`${f.root}/image-refs.env`, 0o600);
    const candidate = image('admin', 'a');

    const result = await f.run(
      'deploy-service.sh',
      ['admin', candidate],
      overrides
    );

    if (overrides.FAKE_UNHEALTHY_IMAGE) {
      assert.notEqual(result.code, 0);
      assert.deepEqual(await f.refs(), previous);
      assert.equal(upCalls(await f.calls()).length, 2);
    } else {
      assert.equal(result.code, 0, result.stderr);
      assert.deepEqual(await f.refs(), { ...previous, ADMIN_IMAGE: candidate });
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
    ['admin', image('housing', 'a')],
    ['admin', 'lepetitsaintthomas/web-admin:latest'],
    ['admin', image('admin', 'A')],
    ['admin', `${image('admin', 'a')};touch /tmp/unwanted`],
    ['admin'],
    ['admin', image('admin', 'a'), 'extra'],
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
    `${refsText(previous)}ADMIN_IMAGE=${image('admin', 'a')}\n`,
    refsText({ ...previous, BACKEND_IMAGE: image('admin', 'a') }),
  ]) {
    await writeFile(`${f.root}/image-refs.env`, malformed);

    const runResult2 = await f.run('deploy-service.sh', [
      'admin',
      image('admin', 'a'),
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

test('two concurrent service deployments preserve both references and serialize the whole rollout', async (t) => {
  const f = await fixture(t);

  const results = await Promise.all([
    f.run('deploy-service.sh', ['admin', image('admin', 'a')], {
      FAKE_PULL_DELAY: '250',
    }),
    f.run('deploy-service.sh', ['housing', image('housing', 'b')], {
      FAKE_PULL_DELAY: '250',
    }),
  ]);

  assert.ok(
    results.every((result) => result.code === 0),
    JSON.stringify(results)
  );
  assert.deepEqual(await f.refs(), {
    ...previous,
    ADMIN_IMAGE: image('admin', 'a'),
    HOUSING_IMAGE: image('housing', 'b'),
  });
  const recordedCalls1 = await f.calls();

  const operations = recordedCalls1.filter(
    (call) =>
      call.command === 'docker' &&
      (call.args.includes('pull') || call.args.includes('up'))
  );

  assert.equal(operations.length, 4);
  assert.equal(operations[0].args.at(-1), operations[1].args.at(-1));
  assert.equal(operations[2].args.at(-1), operations[3].args.at(-1));
  assert.notEqual(operations[0].args.at(-1), operations[2].args.at(-1));
});

test('failed housing rollout restores its previous image and preserves other refs while reporting failure', async (t) => {
  const f = await fixture(t);
  const candidate = image('housing', 'b');

  const result = await f.run('deploy-service.sh', ['housing', candidate], {
    FAKE_UNHEALTHY_IMAGE: candidate,
  });

  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), previous);
  const calls = await f.calls();
  assert.deepEqual(
    upCalls(calls).map((call) => call.image),
    [candidate, previous.HOUSING_IMAGE]
  );
  assertTargeted(calls, 'housing');
  assert.equal(
    await readFile(`${f.root}/state/active-housing`, 'utf-8'),
    previous.HOUSING_IMAGE
  );
});

test('Compose startup failure also restores the old image; pull failure changes no running service', async (t) => {
  const f = await fixture(t);
  const candidate = image('restaurant', 'a');

  const runResult3 = await f.run(
    'deploy-service.sh',
    ['restaurant', candidate],
    {
      FAKE_PULL_FAILURE: candidate,
    }
  );

  assert.notEqual(runResult3.code, 0);
  assert.deepEqual(await f.refs(), previous);
  assert.equal(upCalls(await f.calls()).length, 0);

  const runResult4 = await f.run(
    'deploy-service.sh',
    ['restaurant', candidate],
    {
      FAKE_UP_FAILURE: candidate,
    }
  );

  assert.notEqual(runResult4.code, 0);
  assert.deepEqual(await f.refs(), previous);
  assert.deepEqual(
    upCalls(await f.calls()).map((call) => call.image),
    [candidate, previous.RESTAURANT_IMAGE]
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

test('all website deployments work without backup credentials and never dump PostgreSQL', async (t) => {
  const f = await fixture(t);
  await rm(`${f.root}/env/backup.env`);

  for (const service of ['admin', 'restaurant', 'housing']) {
    const result = await f.run('deploy-service.sh', [
      service,
      image(service, 'a'),
    ]);

    assert.equal(result.code, 0, result.stderr);
  }

  const recordedCalls2 = await f.calls();
  assert.ok(
    recordedCalls2.every(
      (call) => call.command !== 'aws' && call.operation !== 'pg_dump'
    )
  );
});

test('loopback health checks use the four correct URLs and accept redirects without following them', async (t) => {
  const f = await fixture(t);

  for (const service of ['backend', 'restaurant', 'admin', 'housing']) {
    const runResult5 = await f.run('check-service.sh', [service], {
      FAKE_HTTP_STATUS: '307',
    });

    assert.equal(runResult5.code, 0);
  }

  const calls = await f.calls();
  assert.deepEqual(
    calls.map((call) => call.args.at(-1)),
    [
      'http://127.0.0.1:4000/health',
      'http://127.0.0.1:3000/',
      'http://127.0.0.1:3001/',
      'http://127.0.0.1:3002/',
    ]
  );
  assert.ok(
    calls.every(
      (call) => !call.args.includes('-L') && !call.args.includes('--location')
    )
  );
  const before = performance.now();

  const runResult6 = await f.run('check-service.sh', ['admin'], {
    FAKE_ALL_UNHEALTHY: '1',
    LPST_HEALTH_TIMEOUT_SECONDS: '1',
  });

  assert.notEqual(runResult6.code, 0);
  assert.ok(
    performance.now() - before < 3000,
    'one-second timeout must bound an unhealthy check'
  );

  const runResult7 = await f.run('check-service.sh', ['admin'], {
    LPST_HEALTH_TIMEOUT_SECONDS: '121',
  });

  assert.notEqual(runResult7.code, 0);
});

test('Caddy or Compose validation failure preserves all installed config and database files', async (t) => {
  const f = await fixture(t);

  for (const options of [
    { caddy: 'INVALID_CADDY\n' },
    { compose: 'INVALID_COMPOSE\n' },
  ]) {
    const runResult8 = await f.run('apply-config.sh', [
      await stage(f, options),
    ]);

    assert.notEqual(runResult8.code, 0);
    assert.equal(
      await readFile(`${f.root}/compose.yaml`, 'utf-8'),
      'old compose\n'
    );
    assert.equal(await readFile(`${f.root}/Caddyfile`, 'utf-8'), 'old Caddy\n');
    assert.equal(
      await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
      'old Caddy\n'
    );
    assert.deepEqual(await f.refs(), previous);
    assert.equal(
      await readFile(`${f.root}/data/postgres/sentinel`, 'utf-8'),
      'database must survive'
    );
  }

  assert.equal(upCalls(await f.calls()).length, 0);
  const recordedCalls3 = await f.calls();
  assert.ok(recordedCalls3.every((call) => call.command !== 'systemctl'));
});

test('config installation preserves live image refs, reloads Caddy and never starts containers', async (t) => {
  const f = await fixture(t);
  const directory = await stage(f);
  const result = await f.run('apply-config.sh', [directory]);
  assert.equal(result.code, 0, result.stderr);
  assert.equal(
    await readFile(`${f.root}/compose.yaml`, 'utf-8'),
    'new compose\n'
  );
  assert.equal(
    await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
    'new Caddy\n'
  );
  assert.deepEqual(await f.refs(), previous);
  assert.equal(upCalls(await f.calls()).length, 0);
  const recordedCalls4 = await f.calls();
  assert.equal(
    recordedCalls4.filter((call) => call.command === 'systemctl').length,
    1
  );
  const runResult9 = await f.run('apply-config.sh', [directory]);
  assert.equal(runResult9.code, 0);
  const recordedCalls5 = await f.calls();
  assert.equal(
    recordedCalls5.filter((call) => call.command === 'systemctl').length,
    1,
    'unchanged Caddy config needs no reload'
  );
});

test('Caddy reload failure restores previous files and reloads the previous Caddy config', async (t) => {
  const f = await fixture(t);

  const result = await f.run('apply-config.sh', [await stage(f)], {
    FAKE_RELOAD_FAILURE: '1',
  });

  assert.notEqual(result.code, 0);
  assert.equal(
    await readFile(`${f.root}/compose.yaml`, 'utf-8'),
    'old compose\n'
  );
  assert.equal(
    await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
    'old Caddy\n'
  );
  const recordedCalls6 = await f.calls();
  assert.equal(
    recordedCalls6.filter((call) => call.command === 'systemctl').length,
    2
  );
  assert.deepEqual(await f.refs(), previous);
});

test('failed rollback copying cannot replace a complete config with a partial file', async (t) => {
  const f = await fixture(t);

  const result = await f.run('apply-config.sh', [await stage(f)], {
    FAKE_RELOAD_FAILURE: '1',
    FAKE_ROLLBACK_COPY_FAILURE: '1',
  });

  assert.notEqual(result.code, 0);
  assert.equal(
    await readFile(`${f.root}/compose.yaml`, 'utf-8'),
    'new compose\n',
    'keep the complete installed file when recovery copying fails'
  );
  assert.match(result.stderr, /Configuration rollback failed/iu);
});

test('real Caddy validation cannot write to a protected file before the installer transaction', async (t) => {
  const f = await fixture(t);
  assert.ok(
    existsSync('/usr/bin/caddy'),
    'real Caddy is required; run test-deploy.sh'
  );
  await writeFile(
    `${f.root}/bin/caddy`,
    '#!/bin/bash\nexec /usr/bin/caddy "$@"\n',
    {
      mode: 0o755,
    }
  );
  await mkdir(`${f.root}/protected`, { mode: 0o700 });
  const sentinel = `${f.root}/protected/live`;
  await writeFile(sentinel, 'protected configuration\n', { mode: 0o600 });
  const caddy = `{\n log default {\n  output file ${sentinel}\n }\n}\nhttp://localhost {\n respond "ok"\n}\n`;
  const result = await f.run('apply-config.sh', [await stage(f, { caddy })]);
  assert.notEqual(
    result.code,
    0,
    'filesystem logging must be rejected before provisioning'
  );
  assert.equal(await readFile(sentinel, 'utf-8'), 'protected configuration\n');
  assert.equal(
    await readFile(`${f.root}/compose.yaml`, 'utf-8'),
    'old compose\n'
  );
  assert.equal(
    await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
    'old Caddy\n'
  );
});

test('configuration validation rejects external Caddy imports', async (t) => {
  const f = await fixture(t);
  await writeFile(
    `${f.root}/bin/caddy`,
    '#!/bin/bash\nexec /usr/bin/caddy "$@"\n',
    {
      mode: 0o755,
    }
  );
  await writeFile(`${f.root}/external-snippet`, 'respond "external"\n');
  const caddy = `http://localhost {\n import ${f.root}/external-snippet\n}\n`;

  const runResult10 = await f.run('apply-config.sh', [
    await stage(f, { caddy }),
  ]);

  assert.notEqual(runResult10.code, 0);
  assert.equal(
    await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
    'old Caddy\n'
  );
});

test('real shared Caddy configuration validates and installs with restricted privileges', async (t) => {
  const f = await fixture(t);
  const uids = `${f.root}/validation-uids`;
  await chmod(f.root, 0o755);
  await writeFile(uids, '', { mode: 0o666 });
  await chmod(uids, 0o666);
  await writeFile(
    `${f.root}/bin/caddy`,
    '#!/bin/bash\nid -u >> "$FAKE_CADDY_UIDS"\nexec /usr/bin/caddy "$@"\n',
    { mode: 0o755 }
  );

  const directory = await stage(f, {
    caddy: await readFile(`${runtime}/Caddyfile`, 'utf-8'),
  });

  const result = await f.run('apply-config.sh', [directory], {
    FAKE_CADDY_UIDS: uids,
  });

  assert.equal(result.code, 0, result.stderr);
  assert.equal(
    await readFile(`${f.root}/host-Caddyfile`, 'utf-8'),
    await readFile(`${runtime}/Caddyfile`, 'utf-8')
  );
  const fileContents1 = await readFile(uids, 'utf-8');
  const recorded = fileContents1.trim().split('\n');
  assert.ok(
    recorded.length > 0 && recorded.every((uid) => uid !== '0'),
    'Caddy configuration must never be provisioned as root'
  );
});

test('first installation accepts bootstrap refs and leaves PostgreSQL-only startup to the operator', async (t) => {
  const f = await fixture(t);

  for (const filename of ['compose.yaml', 'Caddyfile', 'image-refs.env']) {
    await rm(`${f.root}/${filename}`);
  }

  const result = await f.run('apply-config.sh', [
    await stage(f, { refs: true }),
  ]);

  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(await f.refs(), previous);
  assert.equal(
    upCalls(await f.calls()).length,
    0,
    'no backend before data restore'
  );
});

test('rejects unsafe staging paths, symlinked content, unknown files and bootstrap refs on an existing stack', async (t) => {
  const f = await fixture(t);
  const outside = await mkdtemp(path.join(tmpdir(), 'lpst-outside-'));
  t.onTestFinished(() => rm(outside, { force: true, recursive: true }));
  const runResult11 = await f.run('apply-config.sh', [outside]);
  assert.notEqual(runResult11.code, 0);
  const linked = `${f.root}/staging/config.linked`;
  await symlink(await stage(f), linked);
  const runResult12 = await f.run('apply-config.sh', [linked]);
  assert.notEqual(runResult12.code, 0);
  const linkedFile = await stage(f);
  await rm(`${linkedFile}/Caddyfile`);
  await symlink(`${f.root}/host-Caddyfile`, `${linkedFile}/Caddyfile`);
  const runResult13 = await f.run('apply-config.sh', [linkedFile]);
  assert.notEqual(runResult13.code, 0);
  const unexpected = await stage(f);
  await writeFile(
    `${unexpected}/scripts/run-as-root.sh`,
    '#!/bin/bash\ntouch /tmp/unwanted\n'
  );
  const runResult14 = await f.run('apply-config.sh', [unexpected]);
  assert.notEqual(runResult14.code, 0);

  const runResult15 = await f.run('apply-config.sh', [
    await stage(f, { refs: true }),
  ]);

  assert.notEqual(runResult15.code, 0);
  assert.deepEqual(await f.calls(), []);
  assert.deepEqual(await f.refs(), previous);
});

test('configuration installation and service deployment share one lock', async (t) => {
  const f = await fixture(t);
  const directory = await stage(f);

  const apply = f.start('apply-config.sh', [directory], {
    FAKE_CADDY_DELAY: '300',
  });

  // Begin the rollout while configuration validation holds the lock.
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const calls = await f.calls();

    if (calls.some((call) => call.command === 'caddy')) {
      break;
    }

    await delay(10);
  }

  const deploy = f.start('deploy-service.sh', ['admin', image('admin', 'a')]);
  const results = await Promise.all([apply.result, deploy.result]);
  assert.ok(
    results.every((result) => result.code === 0),
    JSON.stringify(results)
  );
  const calls = await f.calls();
  assert.ok(
    calls.findIndex((call) => call.command === 'systemctl') <
      calls.findIndex(
        (call) => call.command === 'docker' && call.args.includes('pull')
      )
  );
  assert.deepEqual(await f.refs(), {
    ...previous,
    ADMIN_IMAGE: image('admin', 'a'),
  });
});
