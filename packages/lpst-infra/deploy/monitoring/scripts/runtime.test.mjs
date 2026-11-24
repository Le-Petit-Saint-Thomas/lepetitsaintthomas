import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { test } from 'vitest';

const root = new URL('../', import.meta.url);

test('runtime scripts reject unknown invocation before mutation', () => {
  for (const name of ['deploy', 'backup', 'check']) {
    const r = spawnSync(
      'bash',
      [new URL(`scripts/${name}.sh`, root).pathname, '--invalid'],
      {
        encoding: 'utf-8',
      }
    );

    assert.notEqual(r.status, 0);
    assert.doesNotMatch(r.stderr, /PRIVATE KEY|PASSWORD_SENTINEL/u);
    assert.equal(
      spawnSync('bash', ['-n', new URL(`scripts/${name}.sh`, root).pathname])
        .status,
      0
    );
  }
});
