import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { test } from 'vitest';

const { join, resolve } = nodePath;
const root = resolve(import.meta.dirname, '..');
const installer = join(root, 'scripts/prepare-husky.mjs');
const environment = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) =>
      !name.startsWith('GIT_') && !['CI', 'HUSKY', 'NODE_ENV'].includes(name)
  )
);

const run = (directory, command, args, env = {}) =>
  spawnSync(command, args, {
    cwd: directory,
    encoding: 'utf-8',
    env: { ...environment, ...env },
    timeout: 60_000,
  });

const succeed = (directory, command, args, env = {}) => {
  const result = run(directory, command, args, env);
  assert.equal(
    result.status,
    0,
    `${result.error ?? ''}\n${result.stdout}\n${result.stderr}`
  );
  return result.stdout;
};

const directory = (t) => {
  const path = mkdtempSync(join(tmpdir(), 'lpst-tooling-'));
  t.onTestFinished(() => rmSync(path, { force: true, recursive: true }));
  return path;
};

const checkout = (t) => {
  const path = directory(t);
  mkdirSync(join(path, '.husky'));
  mkdirSync(join(path, 'scripts'));
  symlinkSync(join(root, 'node_modules'), join(path, 'node_modules'), 'dir');
  for (const file of [
    'oxlint.config.ts',
    'oxfmt.config.ts',
    '.lintstagedrc.json',
    '.husky/pre-commit',
    'scripts/prepare-husky.mjs',
  ]) {
    copyFileSync(join(root, file), join(path, file));
  }
  writeFileSync(
    join(path, 'package.json'),
    '{"private":true,"type":"module"}\n'
  );
  writeFileSync(join(path, '.gitignore'), 'node_modules/\n**/.next/\n');
  succeed(path, 'git', ['init', '--quiet']);
  succeed(path, 'git', ['config', 'user.name', 'Tooling fixture']);
  succeed(path, 'git', ['config', 'user.email', 'fixture@example.invalid']);
  succeed(path, 'node', [installer]);
  assert.equal(
    succeed(path, 'git', ['config', '--get', 'core.hooksPath']).trim(),
    '.husky/_'
  );
  succeed(path, 'git', ['add', '.']);
  succeed(
    path,
    'git',
    ['commit', '--quiet', '-m', 'test: initialize fixture'],
    { HUSKY: '0' }
  );
  return path;
};

test('prepare succeeds without Git or installed development dependencies', (t) => {
  const path = directory(t);
  assert.equal(succeed(path, 'node', [installer]), '');
  mkdirSync(join(path, '.git'));
  for (const env of [
    { CI: 'true' },
    { CI: '1' },
    { NODE_ENV: 'production' },
    { HUSKY: '0' },
  ]) {
    succeed(path, 'node', [installer], env);
  }
});

test('pre-commit formats staged content and preserves unstaged edits', (t) => {
  const path = checkout(t);
  const file = join(path, 'draft.json');
  const base = {
    draft: 0,
    paddingA: 0,
    paddingB: 0,
    paddingC: 0,
    paddingD: 0,
    paddingE: 0,
    paddingF: 0,
    paddingG: 0,
    staged: 0,
  };
  const initial = `${JSON.stringify(base, null, 2)}\n`;
  writeFileSync(file, initial);
  succeed(path, 'git', ['add', 'draft.json']);
  succeed(path, 'git', ['commit', '--quiet', '-m', 'test: base content'], {
    HUSKY: '0',
  });
  const staged = initial.replace('"staged": 0', '"staged":1');
  writeFileSync(file, staged);
  succeed(path, 'git', ['add', 'draft.json']);
  writeFileSync(file, staged.replace('"draft": 0', '"draft": 2'));

  succeed(path, 'git', ['commit', '--quiet', '-m', 'test: staged content']);

  const committed = succeed(path, 'git', ['show', 'HEAD:draft.json']);
  assert.deepEqual(JSON.parse(committed), { ...base, staged: 1 });
  assert.ok(committed.endsWith('\n'), 'Oxfmt must format the staged content');
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf-8')), {
    ...base,
    draft: 2,
    staged: 1,
  });
  succeed(path, 'git', ['diff', '--cached', '--exit-code']);
});

test('anti-slop blocks an invalid commit and restores its staged file', (t) => {
  const path = checkout(t);
  const head = succeed(path, 'git', ['rev-parse', 'HEAD']);
  const content = 'export const inspect = (value: unknown) => value;\n';
  writeFileSync(join(path, 'invalid.ts'), content);
  succeed(path, 'git', ['add', 'invalid.ts']);

  const result = run(path, 'git', [
    'commit',
    '--quiet',
    '-m',
    'test: invalid code',
  ]);

  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stdout}\n${result.stderr}`,
    /anti-slop\(no-unknown-parameters\)|anti-slop\/no-unknown-parameters/u
  );
  assert.equal(succeed(path, 'git', ['rev-parse', 'HEAD']), head);
  assert.equal(succeed(path, 'git', ['show', ':invalid.ts']), content);
  assert.equal(readFileSync(join(path, 'invalid.ts'), 'utf-8'), content);
});

test('package commands discover the root presets and skip generated output', (t) => {
  const path = checkout(t);
  const app = join(path, 'apps/example');
  mkdirSync(join(app, '.next'), { recursive: true });
  writeFileSync(join(app, 'package.json'), '{ "private": true }\n');
  writeFileSync(
    join(app, 'invalid.ts'),
    'export const inspect = (value: unknown) => value;\n'
  );
  writeFileSync(join(app, '.next/broken.js'), 'invalid syntax }}}');

  const result = run(app, 'pnpm', ['exec', 'ultracite', 'check', 'invalid.ts']);
  assert.notEqual(result.status, 0);
  assert.match(`${result.stdout}\n${result.stderr}`, /no-unknown-parameters/u);
  writeFileSync(
    join(app, 'invalid.ts'),
    'export const inspect = (value: string) => value;\n'
  );
  succeed(app, 'pnpm', ['exec', 'oxfmt', '.']);
  succeed(app, 'pnpm', ['exec', 'ultracite', 'check', '.']);
  assert.equal(
    readFileSync(join(app, '.next/broken.js'), 'utf-8'),
    'invalid syntax }}}'
  );
});

test('shared config changes select every lintable Nx project', () => {
  const env = { NX_DAEMON: 'false' };
  const expected = JSON.parse(
    succeed(
      root,
      'pnpm',
      ['exec', 'nx', 'show', 'projects', '--withTarget=lint', '--json'],
      env
    )
  ).toSorted();
  for (const config of ['oxlint.config.ts', 'oxfmt.config.ts']) {
    const affected = JSON.parse(
      succeed(
        root,
        'pnpm',
        [
          'exec',
          'nx',
          'show',
          'projects',
          '--withTarget=lint',
          '--affected',
          `--files=${config}`,
          '--json',
        ],
        env
      )
    ).toSorted();
    assert.deepEqual(
      affected,
      expected,
      `${config} must invalidate every lint target`
    );
  }
});
