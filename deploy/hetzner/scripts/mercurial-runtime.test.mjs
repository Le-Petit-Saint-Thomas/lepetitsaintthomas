import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import {
  chmod,
  chown,
  copyFile,
  mkdtemp,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { test } from 'vitest';

import {
  fixture,
  image,
  previous,
  refsText,
  runtime,
  stage,
} from '../test-support/runtime-fixture.mjs';

const environment = `${[
  'DATABASE_URL=postgresql://fixture:secret@fixture.neon.tech/mercurial?sslmode=require',
  'MERCURIAL_URL=https://mercurial.lepetitsaintthomas.com',
  `BETTER_AUTH_SECRET=COOKIE_SENTINEL_${'a'.repeat(40)}`,
  `R2_ACCOUNT_ID=${'a'.repeat(32)}`,
  'R2_ACCESS_KEY_ID=R2_KEY_SENTINEL',
  'R2_SECRET_ACCESS_KEY=R2_SECRET_SENTINEL',
  'R2_BUCKET=mercurial-private-fixture',
  `R2_ENDPOINT=https://${'a'.repeat(32)}.eu.r2.cloudflarestorage.com`,
].join('\n')}\n`;
const prepare = async (f, content = environment) => {
  await writeFile(`${f.root}/env/mercurial.env`, content, { mode: 0o600 });
  await chmod(`${f.root}/env/mercurial.env`, 0o600);
};
const checkEnvironment = async (t, lines = []) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'lpst-mercurial-env-'));
  t.onTestFinished(() => rm(directory, { force: true, recursive: true }));
  const filename = path.join(directory, 'mercurial.env');
  await writeFile(filename, `${environment}${lines.join('\n')}\n`, {
    mode: 0o600,
  });
  const result = spawnSync(
    'python3',
    [`${runtime}/scripts/check-mercurial-env.py`, filename],
    { encoding: 'utf-8' }
  );
  assert.doesNotMatch(
    result.stdout + result.stderr,
    /COOKIE_SENTINEL|R2_SECRET_SENTINEL|OPENAI_KEY_SENTINEL/u
  );
  return result;
};

test('OpenAI invoice runtime requires its own valid API key', async (t) => {
  const variants = [
    [],
    ['OPENCODE_GO_API_KEY=OPENAI_KEY_SENTINEL_fallback'],
    ['DEEPSEEK_API_KEY=OPENAI_KEY_SENTINEL_fallback'],
    ['OPENAI_API_KEY='],
    [`OPENAI_API_KEY=${'a'.repeat(31)}`],
    [`OPENAI_API_KEY=${'a'.repeat(4097)}`],
    ['OPENAI_API_KEY=OPENAI_KEY_SENTINEL_with-invalid.dot'],
    ['OPENAI_API_KEY=OPENAI_KEY_SENTINEL_with invalid space'],
    ['OPENAI_API_KEY=OPENAI_KEY_SENTINEL_with\ttab'],
    ['OPENAI_API_KEY=OPENAI_KEY_SENTINEL_with_nonascii_é'],
    ['OPENAI_API_KEY="OPENAI_KEY_SENTINEL_quoted_value"'],
  ];
  for (const lines of variants) {
    const result = await checkEnvironment(t, [
      'INVOICE_AI_PROVIDER=openai',
      ...lines,
    ]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /OPENAI_API_KEY/u);
  }
});

test('OpenAI invoice runtime accepts key boundaries independently of Go model settings', async (t) => {
  for (const length of [32, 4096]) {
    const result = await checkEnvironment(t, [
      'INVOICE_AI_PROVIDER=openai',
      `OPENAI_API_KEY=${'a'.repeat(length)}`,
      'OPENCODE_GO_MODEL=unsupported-for-go',
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, '');
  }
});

test('invoice runtime rejects empty and unknown provider selections', async (t) => {
  for (const provider of [
    '',
    'go',
    'OpenAI',
    'unknown',
    ' openai',
    'openai ',
  ]) {
    const result = await checkEnvironment(t, [
      `INVOICE_AI_PROVIDER=${provider}`,
      `OPENAI_API_KEY=${'a'.repeat(32)}`,
    ]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /INVOICE_AI_PROVIDER/u);
  }
});

test('Codex subscription validates its fixed profile while retaining unused legacy recovery settings', async (t) => {
  const result = await checkEnvironment(t, [
    'INVOICE_AI_PROVIDER=codex-subscription',
    'INVOICE_AI_REASONING_EFFORT=max',
    'OPENAI_API_KEY=retained-unused.key',
    'MERCURIAL_SCREENING_PROVIDER=retained-unused-provider',
    'MERCURIAL_CLEF_URL=retained-unused-url',
    'MERCURIAL_CLEF_KEY=retained-unused-key',
  ]);
  assert.equal(result.status, 0, result.stderr);
  for (const setting of [
    'INVOICE_AI_REASONING_EFFORT=high',
    'INVOICE_AI_NATIVE_SOURCE_VERSION=native-source-v3',
  ]) {
    const failed = await checkEnvironment(t, [
      'INVOICE_AI_PROVIDER=codex-subscription',
      setting,
    ]);
    assert.equal(failed.status, 2);
  }
});

test('Mercurial deployment stops daily work before waiting on the import lock, then changes only its image', async (t) => {
  const f = await fixture(t);
  await prepare(f);
  const protectedRoot = await mkdtemp('/opt/lpst-codex-rollout-');
  await chmod(protectedRoot, 0o755);
  await mkdir(`${protectedRoot}/control`, { mode: 0o700 });
  await mkdir(`${protectedRoot}/runtime`, { mode: 0o755 });
  await copyFile(
    `${runtime}/scripts/verify-mercurial-codex-idle.sh`,
    `${protectedRoot}/runtime/verify-mercurial-codex-idle.sh`
  );
  await chmod(`${protectedRoot}/runtime/verify-mercurial-codex-idle.sh`, 0o755);
  t.onTestFinished(() => rm(protectedRoot, { force: true, recursive: true }));
  const holder = spawn(
    'bash',
    ['-c', 'exec 8>"$LOCK"; /usr/bin/flock -x 8; printf "locked\\n"; read -r'],
    { env: { ...process.env, LOCK: `${protectedRoot}/control/import.lock` } }
  );
  await once(holder.stdout, 'data');
  const rollout = f.start(
    'deploy-service.sh',
    ['mercurial', image('mercurial', 'a')],
    { FAKE_CODEX_STOP: 'true', LPST_CODEX_ROOT: protectedRoot }
  );
  try {
    let calls = [];
    for (let attempt = 0; attempt < 200; attempt += 1) {
      calls = await f.calls();
      if (
        calls.some((call) => call.command === 'systemctl') ||
        calls.some((call) => call.args.includes('pull'))
      ) {
        break;
      }
      await delay(10);
    }
    assert.ok(
      calls.some(
        (call) =>
          call.command === 'systemctl' &&
          call.args.join(' ') === 'stop lpst-mercurial-mailboxes.service'
      ),
      JSON.stringify(calls)
    );
    assert.ok(calls.every((call) => !call.args.includes('pull')));
  } finally {
    holder.stdin.end('\n');
  }
  const result = await rollout.result;
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(await f.refs(), {
    ...previous,
    MERCURIAL_IMAGE: image('mercurial', 'a'),
  });
});

test('a failed daily drain aborts a Mercurial rollout before Docker, image or environment changes', async (t) => {
  const f = await fixture(t);
  await prepare(f);
  const protectedRoot = await mkdtemp('/opt/lpst-codex-drain-');
  await chmod(protectedRoot, 0o755);
  await mkdir(`${protectedRoot}/control`, { mode: 0o700 });
  t.onTestFinished(() => rm(protectedRoot, { force: true, recursive: true }));
  const result = await f.run(
    'deploy-service.sh',
    ['mercurial', image('mercurial', 'a')],
    { FAKE_CODEX_STOP: 'fail', LPST_CODEX_ROOT: protectedRoot }
  );
  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), previous);
  const calls = await f.calls();
  assert.ok(calls.every((call) => call.command !== 'docker'));
});
test('a retained uncertain-worker fence blocks rollout despite a successful systemd stop', async (t) => {
  const f = await fixture(t);
  await prepare(f);
  const protectedRoot = await mkdtemp('/opt/lpst-codex-uncertain-');
  await chmod(protectedRoot, 0o755);
  await mkdir(`${protectedRoot}/control`, { mode: 0o700 });
  await writeFile(`${protectedRoot}/control/drain-required`, 'active\n', {
    mode: 0o600,
  });
  t.onTestFinished(() => rm(protectedRoot, { force: true, recursive: true }));
  const result = await f.run(
    'deploy-service.sh',
    ['mercurial', image('mercurial', 'a')],
    { FAKE_CODEX_STOP: 'true', LPST_CODEX_ROOT: protectedRoot }
  );
  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), previous);
  const calls = await f.calls();
  assert.ok(calls.every((call) => call.command !== 'docker'));
});

test('invoice runtime preserves each provider reasoning default and supported efforts', async (t) => {
  const variants = [
    [],
    ['INVOICE_AI_PROVIDER=opencode-go'],
    ['INVOICE_AI_PROVIDER=opencode-go', 'INVOICE_AI_REASONING_EFFORT=max'],
    ['INVOICE_AI_PROVIDER=deepseek'],
    ['INVOICE_AI_PROVIDER=deepseek', 'INVOICE_AI_REASONING_EFFORT=high'],
    ['INVOICE_AI_PROVIDER=deepseek', 'INVOICE_AI_REASONING_EFFORT=low'],
    ['INVOICE_AI_PROVIDER=deepseek', 'INVOICE_AI_REASONING_EFFORT=max'],
    ['INVOICE_AI_PROVIDER=openai'],
    ['INVOICE_AI_PROVIDER=openai', 'INVOICE_AI_REASONING_EFFORT=max'],
    ['INVOICE_AI_PROVIDER=openai', 'INVOICE_AI_REASONING_EFFORT=none'],
    ['INVOICE_AI_PROVIDER=openai', 'INVOICE_AI_REASONING_EFFORT=low'],
    ['INVOICE_AI_PROVIDER=openai', 'INVOICE_AI_REASONING_EFFORT=medium'],
    ['INVOICE_AI_PROVIDER=openai', 'INVOICE_AI_REASONING_EFFORT=high'],
    ['INVOICE_AI_PROVIDER=openai', 'INVOICE_AI_REASONING_EFFORT=xhigh'],
  ];
  for (const lines of variants) {
    const result = await checkEnvironment(t, [
      ...lines,
      `OPENAI_API_KEY=${'a'.repeat(32)}`,
    ]);
    assert.equal(result.status, 0, result.stderr);
  }
});

test('invoice runtime rejects unsupported and nonexact reasoning efforts', async (t) => {
  const variants = [
    ['INVOICE_AI_REASONING_EFFORT=high'],
    ['INVOICE_AI_PROVIDER=opencode-go', 'INVOICE_AI_REASONING_EFFORT=high'],
    ['INVOICE_AI_PROVIDER=openai', 'INVOICE_AI_REASONING_EFFORT=minimal'],
    ['INVOICE_AI_PROVIDER=openai', 'INVOICE_AI_REASONING_EFFORT=HIGH'],
    ['INVOICE_AI_PROVIDER=openai', 'INVOICE_AI_REASONING_EFFORT=high '],
    ['INVOICE_AI_PROVIDER=deepseek', 'INVOICE_AI_REASONING_EFFORT='],
    ['INVOICE_AI_PROVIDER=deepseek', 'INVOICE_AI_REASONING_EFFORT=medium'],
    ['INVOICE_AI_PROVIDER=deepseek', 'INVOICE_AI_REASONING_EFFORT=MAX'],
    ['INVOICE_AI_PROVIDER=deepseek', 'INVOICE_AI_REASONING_EFFORT= max'],
    ['INVOICE_AI_PROVIDER=deepseek', 'INVOICE_AI_REASONING_EFFORT=max '],
  ];
  for (const lines of variants) {
    const result = await checkEnvironment(t, [
      ...lines,
      `OPENAI_API_KEY=${'a'.repeat(32)}`,
    ]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /INVOICE_AI_REASONING_EFFORT/u);
  }
});

test('Decisions screening runtime requires the same explicit valid OpenAI key', async (t) => {
  const variants = [
    [],
    ['OPENCODE_GO_API_KEY=OPENAI_KEY_SENTINEL_fallback'],
    ['DEEPSEEK_API_KEY=OPENAI_KEY_SENTINEL_fallback'],
    ['OPENAI_API_KEY='],
    [`OPENAI_API_KEY=${'a'.repeat(31)}`],
    [`OPENAI_API_KEY=${'a'.repeat(4097)}`],
    ['OPENAI_API_KEY=OPENAI_KEY_SENTINEL_with-invalid.dot'],
  ];
  for (const lines of variants) {
    const result = await checkEnvironment(t, [
      'MERCURIAL_SCREENING_PROVIDER=openai-decisions',
      ...lines,
    ]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /OPENAI_API_KEY/u);
  }
});

test('Decisions screening runtime can use OpenAI with independent financial provider selection', async (t) => {
  for (const provider of ['opencode-go', 'deepseek', 'openai']) {
    const result = await checkEnvironment(t, [
      `INVOICE_AI_PROVIDER=${provider}`,
      'MERCURIAL_SCREENING_PROVIDER=openai-decisions',
      `OPENAI_API_KEY=${'a'.repeat(32)}`,
    ]);
    assert.equal(result.status, 0, result.stderr);
  }
});

test('screening runtime rejects empty and unsupported explicit provider selections', async (t) => {
  for (const provider of [
    '',
    'clef',
    'openai',
    'OpenAI-Decisions',
    ' openai-decisions',
    'openai-decisions ',
  ]) {
    const result = await checkEnvironment(t, [
      `MERCURIAL_SCREENING_PROVIDER=${provider}`,
      `OPENAI_API_KEY=${'a'.repeat(32)}`,
    ]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /MERCURIAL_SCREENING_PROVIDER/u);
  }
});

test('Decisions screening runtime rejects any simultaneous Clef setting', async (t) => {
  const variants = [
    [
      'MERCURIAL_CLEF_URL=https://lpst-mercurial-invoice-screening.fixture.workers.dev/screen',
      `MERCURIAL_CLEF_KEY=${'s'.repeat(40)}`,
    ],
    ['MERCURIAL_CLEF_URL='],
    ['MERCURIAL_CLEF_KEY='],
    [
      'MERCURIAL_CLEF_URL=https://lpst-mercurial-invoice-screening.fixture.workers.dev/screen',
    ],
    [`MERCURIAL_CLEF_KEY=${'s'.repeat(40)}`],
  ];
  for (const lines of variants) {
    const result = await checkEnvironment(t, [
      'MERCURIAL_SCREENING_PROVIDER=openai-decisions',
      `OPENAI_API_KEY=${'a'.repeat(32)}`,
      ...lines,
    ]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /MERCURIAL_SCREENING_PROVIDER/u);
  }
});

test('OpenAI runtime accepts absent or exact supported regions for either selected service', async (t) => {
  for (const selection of [
    'INVOICE_AI_PROVIDER=openai',
    'MERCURIAL_SCREENING_PROVIDER=openai-decisions',
  ]) {
    for (const region of [undefined, 'global', 'eu']) {
      const result = await checkEnvironment(t, [
        selection,
        `OPENAI_API_KEY=${'a'.repeat(32)}`,
        ...(region === undefined ? [] : [`OPENAI_API_REGION=${region}`]),
      ]);
      assert.equal(result.status, 0, result.stderr);
    }
  }
});

test('OpenAI runtime rejects empty and nonexact regions for either selected service', async (t) => {
  for (const selection of [
    'INVOICE_AI_PROVIDER=openai',
    'MERCURIAL_SCREENING_PROVIDER=openai-decisions',
  ]) {
    for (const region of ['', 'EU', 'europe', ' global', 'global ', 'eu\t']) {
      const result = await checkEnvironment(t, [
        selection,
        `OPENAI_API_KEY=${'a'.repeat(32)}`,
        `OPENAI_API_REGION=${region}`,
      ]);
      assert.equal(result.status, 2);
      assert.match(result.stderr, /OPENAI_API_REGION/u);
    }
  }
});

test('legacy runtime does not activate OpenAI through unused keys or region settings', async (t) => {
  for (const lines of [
    [],
    ['INVOICE_AI_PROVIDER=deepseek'],
    [
      'MERCURIAL_CLEF_URL=https://lpst-mercurial-invoice-screening.fixture.workers.dev/screen',
      `MERCURIAL_CLEF_KEY=${'s'.repeat(40)}`,
    ],
  ]) {
    const result = await checkEnvironment(t, [
      ...lines,
      'OPENAI_API_KEY=OPENAI_KEY_SENTINEL_unused-invalid.key',
      'OPENAI_API_REGION=unused-invalid-region',
    ]);
    assert.equal(result.status, 0, result.stderr);
  }
});
const dockerCalls = (calls) =>
  calls.filter((call) => call.command === 'docker');
const startCalls = (calls) =>
  dockerCalls(calls).filter((call) => call.args.includes('up'));

test('first Mercurial rollout adds only its immutable digest and verifies authentication boundaries', async (t) => {
  const f = await fixture(t);
  await prepare(f);
  const candidate = image('mercurial', 'a');
  const result = await f.run('deploy-service.sh', ['mercurial', candidate], {
    MERCURIAL_IMAGE: image('mercurial', 'f'),
  });
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(await f.refs(), { ...previous, MERCURIAL_IMAGE: candidate });
  const calls = await f.calls();
  assert.deepEqual(
    startCalls(calls).map((call) => call.image),
    [candidate]
  );
  assert.deepEqual(
    calls
      .filter((call) => call.command === 'curl')
      .map((call) => call.args.at(-1)),
    [
      'http://127.0.0.1:3003/api/auth/ok',
      'http://127.0.0.1:3003/api/mercurial/inventories',
    ]
  );
  assert.ok(
    dockerCalls(calls).every(
      (call) => !call.args.includes('down') && !call.args.includes('exec')
    )
  );
  assert.equal(
    await readFile(`${f.root}/data/postgres/sentinel`, 'utf-8'),
    'database must survive'
  );
});

test('failed first Mercurial startup restores four refs and removes only the failed container', async (t) => {
  for (const failure of ['FAKE_UP_FAILURE', 'FAKE_UNHEALTHY_IMAGE']) {
    const f = await fixture(t);
    await prepare(f);
    const candidate = image('mercurial', 'b');
    const result = await f.run('deploy-service.sh', ['mercurial', candidate], {
      [failure]: candidate,
    });
    assert.notEqual(result.code, 0);
    assert.deepEqual(await f.refs(), previous);
    assert.equal(existsSync(`${f.root}/state/active-mercurial`), false);
    const calls = dockerCalls(await f.calls());
    assert.deepEqual(
      startCalls(calls).map((call) => call.image),
      [candidate]
    );
    assert.equal(calls.filter((call) => call.args.includes('rm')).length, 1);
    assert.ok(
      calls
        .filter((call) => call.args.includes('up') || call.args.includes('rm'))
        .every((call) => call.args.at(-1) === 'mercurial')
    );
    assert.ok(
      calls.every(
        (call) =>
          !call.args.includes('down') && !call.args.includes('--volumes')
      )
    );
  }
});

test('first Mercurial registry failure preserves four refs and starts or removes no container', async (t) => {
  const f = await fixture(t);
  await prepare(f);
  const candidate = image('mercurial', 'a');
  const result = await f.run('deploy-service.sh', ['mercurial', candidate], {
    FAKE_PULL_FAILURE: candidate,
  });
  assert.notEqual(result.code, 0);
  assert.deepEqual(await f.refs(), previous);
  assert.ok(
    dockerCalls(await f.calls()).every(
      (call) => !call.args.includes('up') && !call.args.includes('rm')
    )
  );
});

test('real Compose accepts four refs without Mercurial env, then binds the configured service only to loopback', async (t) => {
  const f = await fixture(t);
  const args = [
    'compose',
    '-p',
    'lpst',
    '-f',
    `${runtime}/compose.yaml`,
    '--project-directory',
    f.root,
    '--env-file',
    `${f.root}/image-refs.env`,
  ];
  const options = {
    encoding: 'utf-8',
    env: { ...process.env, LPST_ROOT: f.root },
  };
  const four = spawnSync('docker', [...args, 'config', '--quiet'], options);
  assert.equal(four.status, 0, four.stderr);
  await prepare(f);
  const candidate = image('mercurial', 'a');
  await writeFile(
    `${f.root}/image-refs.env`,
    refsText({ ...previous, MERCURIAL_IMAGE: candidate })
  );
  const five = spawnSync(
    'docker',
    [...args, '--profile', 'mercurial', 'config', '--format', 'json'],
    options
  );
  assert.equal(five.status, 0, five.stderr);
  const { mercurial } = JSON.parse(five.stdout).services;
  assert.equal(mercurial.image, candidate);
  assert.equal(Number(mercurial.mem_limit), 2_147_483_648);
  assert.equal(mercurial.user, 'node');
  assert.deepEqual(mercurial.profiles, ['mercurial']);
  assert.equal(mercurial.volumes, undefined);
  assert.equal(mercurial.depends_on, undefined);
  assert.deepEqual(
    mercurial.ports.map(({ host_ip: hostIp, published, target }) => [
      hostIp,
      published,
      target,
    ]),
    [['127.0.0.1', '3003', 3000]]
  );
});

test('Mercurial auth redirect or anonymous inventory access fails the rollout and restores its previous digest', async (t) => {
  for (const overrides of [
    { FAKE_AUTH_HTTP_STATUS: '307' },
    { FAKE_INVENTORY_STATUS: '200' },
  ]) {
    const f = await fixture(t);
    await prepare(f);
    const saved = { ...previous, MERCURIAL_IMAGE: image('mercurial', '5') };
    await writeFile(`${f.root}/image-refs.env`, refsText(saved));
    const result = await f.run(
      'deploy-service.sh',
      ['mercurial', image('mercurial', 'a')],
      overrides
    );
    assert.notEqual(result.code, 0);
    assert.deepEqual(await f.refs(), saved);
    assert.deepEqual(
      startCalls(await f.calls()).map((call) => call.image),
      [image('mercurial', 'a'), saved.MERCURIAL_IMAGE]
    );
    assert.equal(
      dockerCalls(await f.calls()).some((call) => call.args.includes('rm')),
      false
    );
  }
});

test('ordinary deployments and configuration preserve an installed Mercurial digest', async (t) => {
  const f = await fixture(t);
  const saved = { ...previous, MERCURIAL_IMAGE: image('mercurial', '5') };
  await writeFile(`${f.root}/image-refs.env`, refsText(saved));
  const configured = await f.run('apply-config.sh', [await stage(f)]);
  assert.equal(configured.code, 0, configured.stderr);
  const deployed = await f.run('deploy-service.sh', [
    'admin',
    image('admin', 'a'),
  ]);
  assert.equal(deployed.code, 0, deployed.stderr);
  assert.deepEqual(await f.refs(), {
    ...saved,
    ADMIN_IMAGE: image('admin', 'a'),
  });
  assert.ok(
    startCalls(await f.calls()).every((call) => call.args.at(-1) === 'admin')
  );
});

test('Mercurial fails before Docker for missing/private-invalid env, insufficient memory or incomplete original refs', async (t) => {
  const variants = [
    () => null,
    (f) =>
      prepare(f, environment.replace('sslmode=require', 'sslmode=disable')),
    (f) =>
      prepare(
        f,
        environment.replace('BETTER_AUTH_SECRET=', 'MISSING_COOKIE_SECRET=')
      ),
    (f) =>
      prepare(
        f,
        `${environment}\nNEON_AUTH_BASE_URL=https://retired.example.test\n`
      ),
    (f) =>
      prepare(
        f,
        `${environment}\nNEON_AUTH_COOKIE_SECRET=COOKIE_SENTINEL_RETIRED\n`
      ),
    (f) =>
      prepare(
        f,
        environment.replace(
          'MERCURIAL_URL=https://mercurial.lepetitsaintthomas.com',
          'MERCURIAL_URL=https://other.example.test'
        )
      ),
    (f) =>
      prepare(f, `${environment}\nAUTH_ALLOWED_DOMAIN=other.example.test\n`),
    async (f) => {
      await prepare(f);
      await chmod(`${f.root}/env/mercurial.env`, 0o644);
    },
    async (f) => {
      await prepare(f);
      await writeFile(`${f.root}/meminfo`, 'MemAvailable: 2097152 kB\n');
    },
    async (f) => {
      await prepare(f);
      const refs = { ...previous, MERCURIAL_IMAGE: image('mercurial', '5') };
      delete refs.ADMIN_IMAGE;
      await writeFile(`${f.root}/image-refs.env`, refsText(refs));
    },
  ];
  for (const variant of variants) {
    const f = await fixture(t);
    await variant(f);
    const before = await readFile(`${f.root}/image-refs.env`, 'utf-8');
    const result = await f.run('deploy-service.sh', [
      'mercurial',
      image('mercurial', 'a'),
    ]);
    assert.notEqual(result.code, 0);
    assert.equal(await readFile(`${f.root}/image-refs.env`, 'utf-8'), before);
    assert.deepEqual(await f.calls(), []);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /COOKIE_SENTINEL|R2_SECRET_SENTINEL/u
    );
  }
});

test('literal Mercurial env never executes shell expressions and malformed Clef pairs fail without disclosing credentials', async (t) => {
  const f = await fixture(t);
  const marker = `${f.root}/executed`;
  await prepare(f, `${environment}EXTRA=$(touch ${marker})\n`);
  const check = () => {
    const result = spawnSync(
      'python3',
      [
        `${runtime}/scripts/check-mercurial-env.py`,
        `${f.root}/env/mercurial.env`,
      ],
      { encoding: 'utf-8' }
    );
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /COOKIE_SENTINEL|R2_SECRET_SENTINEL/u
    );
    return result;
  };
  assert.equal(check().status, 0);
  assert.equal(existsSync(marker), false);
  await prepare(f, `${environment}MERCURIAL_CLEF_KEY=${'s'.repeat(40)}\n`);
  assert.notEqual(check().status, 0);
  await prepare(
    f,
    `${environment}MERCURIAL_CLEF_URL=https://lpst-mercurial-invoice-screening.fixture.workers.dev/screen\nMERCURIAL_CLEF_KEY=${'s'.repeat(40)}\n`
  );
  assert.equal(check().status, 0);
  await prepare(
    f,
    `${environment}MERCURIAL_CLEF_URL=https://lpst-mercurial-invoice-screening.fixture.workers.dev/screen?key=PRIVATE_SENTINEL\nMERCURIAL_CLEF_KEY=${'s'.repeat(40)}\n`
  );
  assert.notEqual(check().status, 0);
});

const payloadFiles = [
  'compose.yaml',
  'Caddyfile',
  'scripts/deploy-service.sh',
  'scripts/apply-config.sh',
  'scripts/check-service.sh',
  'scripts/backup-db.sh',
  'scripts/restore-db.sh',
  'scripts/check-mercurial-env.py',
];
const installFixture = async (f, { sourceDirectory = runtime } = {}) => {
  const payload = `${f.root}/payload`;
  await mkdir(`${payload}/scripts`, { recursive: true });
  for (const name of payloadFiles) {
    await copyFile(`${sourceDirectory}/${name}`, `${payload}/${name}`);
    // Match the verified SSH payload writer, regardless of checkout ownership.
    await chown(`${payload}/${name}`, 0, 0);
    await chmod(`${payload}/${name}`, 0o600);
  }
  await chmod(`${f.root}/scripts/apply-config.sh`, 0o755);
  await writeFile(`${f.root}/candidate.env`, environment, { mode: 0o600 });
  const overrides = { LPST_CONFIG_HELPER: `${f.root}/scripts/apply-config.sh` };
  return { overrides, payload };
};

test('runner-owned checkout files install through root-owned disposable fixtures without changing the source', async (t) => {
  const source = await fixture(t);
  const checkout = `${source.root}/runner-checkout`;
  await mkdir(`${checkout}/scripts`, { recursive: true });
  const files = [...payloadFiles, 'scripts/install-mercurial-runtime.sh'];
  for (const name of files) {
    await copyFile(`${runtime}/${name}`, `${checkout}/${name}`);
    await chown(`${checkout}/${name}`, 1001, 1001);
    await chmod(`${checkout}/${name}`, 0o664);
  }
  const f = await fixture(t, { sourceDirectory: checkout });
  const { overrides, payload } = await installFixture(f, {
    sourceDirectory: checkout,
  });
  const helperStat = await stat(overrides.LPST_CONFIG_HELPER);
  assert.equal(helperStat.uid, 0);
  assert.equal(helperStat.gid, 0);
  assert.equal(helperStat.mode % 0o1000, 0o755);
  for (const name of payloadFiles) {
    const stagedStat = await stat(`${payload}/${name}`);
    assert.equal(stagedStat.uid, 0);
    assert.equal(stagedStat.gid, 0);
    assert.equal(stagedStat.mode % 0o1000, 0o600);
  }
  const result = await f.run(
    'install-mercurial-runtime.sh',
    [payload, `${f.root}/candidate.env`],
    overrides
  );
  assert.equal(result.code, 0, result.stderr);
  assert.equal(
    await readFile(`${f.root}/env/mercurial.env`, 'utf-8'),
    environment
  );
  assert.deepEqual(await f.refs(), previous);
  assert.equal(startCalls(await f.calls()).length, 0);
  for (const name of files) {
    const sourceStat = await stat(`${checkout}/${name}`);
    assert.equal(sourceStat.uid, 1001);
    assert.equal(sourceStat.gid, 1001);
    assert.equal(sourceStat.mode % 0o1000, 0o664);
    assert.deepEqual(
      await readFile(`${checkout}/${name}`),
      await readFile(`${runtime}/${name}`)
    );
  }
});

test('runtime installer rejects foreign-owned privileged helpers and payload artifacts before mutation', async (t) => {
  for (const foreignOwned of ['helper', 'payload']) {
    const f = await fixture(t);
    const { overrides, payload } = await installFixture(f);
    const untrusted =
      foreignOwned === 'helper'
        ? overrides.LPST_CONFIG_HELPER
        : `${payload}/compose.yaml`;
    await chown(untrusted, 1001, 1001);
    const result = await f.run(
      'install-mercurial-runtime.sh',
      [payload, `${f.root}/candidate.env`],
      overrides
    );
    assert.notEqual(result.code, 0);
    assert.match(
      result.stderr,
      foreignOwned === 'helper'
        ? /Configuration helper must be root-owned/u
        : /Unsafe Mercurial runtime artifact/u
    );
    assert.equal(existsSync(`${f.root}/env/mercurial.env`), false);
    assert.equal(
      await readFile(`${f.root}/compose.yaml`, 'utf-8'),
      'old compose\n'
    );
    assert.deepEqual(await f.refs(), previous);
    assert.deepEqual(await f.calls(), []);
  }
});

test('trusted runtime installer is idempotent, keeps the shared lock and never replaces its privileged helper or starts a container', async (t) => {
  const f = await fixture(t);
  const { overrides, payload } = await installFixture(f);
  const helperBefore = await readFile(overrides.LPST_CONFIG_HELPER, 'utf-8');
  const first = await f.run(
    'install-mercurial-runtime.sh',
    [payload, `${f.root}/candidate.env`],
    overrides
  );
  assert.equal(first.code, 0, first.stderr);
  assert.equal(
    await readFile(`${f.root}/env/mercurial.env`, 'utf-8'),
    environment
  );
  const environmentStat = await stat(`${f.root}/env/mercurial.env`);
  assert.equal(environmentStat.mode % 0o1000, 0o600);
  assert.equal(
    await readFile(overrides.LPST_CONFIG_HELPER, 'utf-8'),
    helperBefore
  );
  assert.deepEqual(await f.refs(), previous);
  assert.equal(startCalls(await f.calls()).length, 0);
  const second = await f.run(
    'install-mercurial-runtime.sh',
    [payload, `${f.root}/candidate.env`],
    overrides
  );
  assert.equal(second.code, 0, second.stderr);
  const calls = await f.calls();
  assert.equal(calls.filter((call) => call.command === 'systemctl').length, 1);
  const reconcile = f.start(
    'install-mercurial-runtime.sh',
    [payload, `${f.root}/candidate.env`],
    { ...overrides, FAKE_CADDY_DELAY: '300' }
  );
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const duringInstall = await f.calls();
    if (duringInstall.filter((call) => call.command === 'caddy').length >= 5) {
      break;
    }
    await delay(10);
  }
  const deployed = f.start('deploy-service.sh', ['admin', image('admin', 'a')]);
  const results = await Promise.all([reconcile.result, deployed.result]);
  assert.ok(
    results.every((result) => result.code === 0),
    JSON.stringify(results)
  );
});

test('outdated privileged helper fails before mutation; failed configuration restores the prior private environment', async (t) => {
  const f = await fixture(t);
  const { overrides, payload } = await installFixture(f);
  await prepare(f, `${environment}EXISTING_MARKER=retained\n`);
  const saved = await readFile(`${f.root}/env/mercurial.env`, 'utf-8');
  const helper = await readFile(overrides.LPST_CONFIG_HELPER, 'utf-8');
  await writeFile(
    overrides.LPST_CONFIG_HELPER,
    `${helper}\n# older trusted helper\n`,
    { mode: 0o755 }
  );
  const stale = await f.run(
    'install-mercurial-runtime.sh',
    [payload, `${f.root}/candidate.env`],
    overrides
  );
  assert.notEqual(stale.code, 0);
  assert.match(stale.stderr, /outdated/u);
  assert.equal(await readFile(`${f.root}/env/mercurial.env`, 'utf-8'), saved);
  assert.deepEqual(await f.calls(), []);
  await writeFile(overrides.LPST_CONFIG_HELPER, helper, { mode: 0o755 });
  const failed = await f.run(
    'install-mercurial-runtime.sh',
    [payload, `${f.root}/candidate.env`],
    { ...overrides, FAKE_RELOAD_FAILURE: '1' }
  );
  assert.notEqual(failed.code, 0);
  assert.equal(await readFile(`${f.root}/env/mercurial.env`, 'utf-8'), saved);
  assert.equal(
    await readFile(`${f.root}/compose.yaml`, 'utf-8'),
    'old compose\n'
  );
  assert.deepEqual(await f.refs(), previous);
});

test('failed first runtime configuration removes only its new environment; reconciliation repairs private modes', async (t) => {
  const f = await fixture(t);
  const { overrides, payload } = await installFixture(f);
  const failed = await f.run(
    'install-mercurial-runtime.sh',
    [payload, `${f.root}/candidate.env`],
    { ...overrides, FAKE_RELOAD_FAILURE: '1' }
  );
  assert.notEqual(failed.code, 0);
  assert.equal(existsSync(`${f.root}/env/mercurial.env`), false);
  assert.equal(
    await readFile(`${f.root}/compose.yaml`, 'utf-8'),
    'old compose\n'
  );
  await prepare(f);
  await chmod(`${f.root}/env/mercurial.env`, 0o644);
  const repaired = await f.run(
    'install-mercurial-runtime.sh',
    [payload, `${f.root}/candidate.env`],
    overrides
  );
  assert.equal(repaired.code, 0, repaired.stderr);
  const environmentStat = await stat(`${f.root}/env/mercurial.env`);
  assert.equal(environmentStat.mode % 0o1000, 0o600);
  assert.deepEqual(await f.refs(), previous);
});
