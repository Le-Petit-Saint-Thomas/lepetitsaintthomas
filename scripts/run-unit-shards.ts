// Runs the fast workspace unit test suite sharded with --timings balancing,
// records per-file timings for future runs, and proves that the shards together
// executed 100% of expected test files.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { verifyShardCoverage } from './verify-shards.ts';

type TimingsMap = Record<string, number>;

interface TimingsDocument {
  readonly files: TimingsMap;
  readonly version: 1;
}

const UNIT_ROOTS = [
  'packages/lpst-admin/src',
  'packages/lpst-automation/make',
  'packages/lpst-emails/src',
  'packages/lpst-housing/src',
  'packages/lpst-restaurant/src',
  'packages/lpst-web-server/src',
  'scripts',
] as const;

const discoverTestFiles = (roots: readonly string[]): string[] => {
  const glob = new Bun.Glob('**/*.test.{ts,tsx,js,mjs}');
  const found: string[] = [];

  for (const root of roots) {
    for (const match of glob.scanSync({ cwd: root })) {
      found.push(`${root}/${match}`);
    }
  }

  return found.toSorted();
};

const isNumber = (value: unknown): value is number => typeof value === 'number';

const isString = (value: unknown): value is string => typeof value === 'string';

const isTimingsMap = (value: unknown): value is TimingsMap =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(isNumber);

const isTimingsDocument = (value: unknown): value is Partial<TimingsDocument> =>
  typeof value === 'object' &&
  value !== null &&
  (!('files' in value) || isTimingsMap(value.files));

const readTimings = async (filePath: string): Promise<TimingsMap> => {
  const file = Bun.file(filePath);

  if (!(await file.exists())) {
    return {};
  }

  try {
    const parsed: unknown = await file.json();

    return isTimingsDocument(parsed) ? (parsed.files ?? {}) : {};
  } catch {
    return {};
  }
};

const args = process.argv.slice(2);
const shardArg = args.find((arg) => arg.startsWith('--shards='));

const shardCount =
  shardArg === undefined ? 2 : Number(shardArg.slice('--shards='.length));

if (!Number.isInteger(shardCount) || shardCount < 1) {
  process.stderr.write(
    `Invalid --shards value "${shardArg ?? ''}": expected a positive integer.\n`
  );
  process.exit(2);
}

const timingsArg = args.find((arg) => arg.startsWith('--timings='));

const timingsPath =
  timingsArg === undefined
    ? '.bun-test-timings.json'
    : timingsArg.slice('--timings='.length);

const updateTimings = args.includes('--update-timings');
const changedArg = args.find((arg) => arg.startsWith('--changed'));
const extraFlags = changedArg === undefined ? [] : [changedArg];
const rootsArg = args.find((arg) => arg.startsWith('--roots-json='));

const parseStringArray = (raw: string): string[] => {
  const parsed: unknown = JSON.parse(raw);

  return Array.isArray(parsed) ? parsed.filter(isString) : [];
};

const selectedRoots: readonly string[] =
  rootsArg === undefined
    ? UNIT_ROOTS
    : parseStringArray(rootsArg.slice('--roots-json='.length));

if (selectedRoots.length === 0) {
  process.stdout.write('No unit test roots affected by this PR diff.\n');
  process.exit(0);
}

const expectedFiles = discoverTestFiles(selectedRoots);

if (expectedFiles.length === 0) {
  process.stdout.write('No unit test files in selected roots.\n');
  process.exit(0);
}

const workdir = mkdtempSync(path.join(tmpdir(), 'lpst-shards-'));

try {
  const seedTimings = await readTimings(timingsPath);

  // Non-Paris default timezone keeps restaurant booking timezone tests meaningful.
  const env = {
    ...process.env,
    TZ: 'America/New_York',
  };

  const fileArgs = expectedFiles.map((file) => `./${file}`);

  if (changedArg !== undefined || rootsArg !== undefined) {
    // PR selection mode: run only tests reachable from the diff.
    const proc = Bun.spawnSync(
      [
        process.execPath,
        'test',
        '--isolate',
        '--randomize',
        '--parallel',
        '--pass-with-no-tests',
        ...extraFlags,
        ...fileArgs,
      ],
      { env, stderr: 'inherit', stdout: 'inherit' }
    );

    process.exit(proc.exitCode ?? 1);
  }

  const shardTimingPaths: string[] = [];

  for (let index = 1; index <= shardCount; index += 1) {
    const shardFile = path.join(workdir, `shard-${index}.json`);

    writeFileSync(
      shardFile,
      JSON.stringify({ files: seedTimings, version: 1 })
    );
    shardTimingPaths.push(shardFile);

    const proc = Bun.spawnSync(
      [
        process.execPath,
        'test',
        '--isolate',
        '--randomize',
        '--parallel',
        `--shard=${index}/${shardCount}`,
        `--timings=${shardFile}`,
        '--update-timings',
        ...fileArgs,
      ],
      { env, stderr: 'inherit', stdout: 'inherit' }
    );

    if (proc.exitCode !== 0) {
      process.exit(proc.exitCode ?? 1);
    }
  }

  const shardMaps = await Promise.all(shardTimingPaths.map(readTimings));
  const coverage = verifyShardCoverage(expectedFiles, shardMaps);

  if (!coverage.ok) {
    if (coverage.missing.length > 0) {
      process.stderr.write(
        `Shards missed test files:\n${coverage.missing.join('\n')}\n`
      );
    }

    if (coverage.duplicates.length > 0) {
      process.stderr.write(
        `Shards duplicated test files:\n${coverage.duplicates.join('\n')}\n`
      );
    }

    process.exit(1);
  }

  process.stdout.write(
    `Verified ${coverage.ranCount}/${coverage.expectedCount} unit test files across ${shardCount} balanced shards.\n`
  );

  if (updateTimings) {
    const merged: TimingsMap = {};

    for (const map of shardMaps) {
      Object.assign(merged, map);
    }

    await Bun.write(
      timingsPath,
      `${JSON.stringify({ files: merged, version: 1 }, null, 2)}\n`
    );
  }
} finally {
  rmSync(workdir, { force: true, recursive: true });
}
