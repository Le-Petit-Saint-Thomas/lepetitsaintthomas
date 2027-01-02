// Proves that a set of test shards together executed every expected test file
// (0 missed files, 0 duplicate executions across shards).
//
// Usage:
//   bun scripts/verify-shards.ts --expected <manifest.json> <shard-timings-1.json> [shard-timings-2.json ...]
import path from 'node:path';

type TimingsMap = Record<string, number>;

export interface ShardCoverageResult {
  readonly duplicates: readonly string[];
  readonly expectedCount: number;
  readonly missing: readonly string[];
  readonly ok: boolean;
  readonly ranCount: number;
}

const normalize = (file: string): string =>
  file.replaceAll('\\', '/').replace(/^\.\//u, '');

export const verifyShardCoverage = (
  expectedFiles: readonly string[],
  shardMaps: readonly TimingsMap[]
): ShardCoverageResult => {
  const expected = new Set(expectedFiles.map(normalize));
  const seen = new Map<string, number>();

  for (const map of shardMaps) {
    for (const file of Object.keys(map)) {
      const normalized = normalize(file);

      seen.set(normalized, (seen.get(normalized) ?? 0) + 1);
    }
  }

  const missing = [...expected].filter((file) => !seen.has(file)).toSorted();

  const duplicates = seen
    .entries()
    .filter(([, count]) => count > 1)
    .map(([file]) => file)
    .toArray()
    .toSorted();

  return {
    duplicates,
    expectedCount: expected.size,
    missing,
    ok: missing.length === 0 && duplicates.length === 0,
    ranCount: seen.size,
  };
};

const isNumber = (value: unknown): value is number => typeof value === 'number';

const isString = (value: unknown): value is string => typeof value === 'string';

const isTimingsMap = (value: unknown): value is TimingsMap =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(isNumber);

interface TimingsDocument {
  readonly files: TimingsMap;
}

const isTimingsDocument = (value: unknown): value is TimingsDocument =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  'files' in value &&
  isTimingsMap(value.files);

export const parseShardTimingsJson = (raw: string): TimingsMap => {
  const parsed: unknown = JSON.parse(raw);

  if (isTimingsMap(parsed)) {
    return parsed;
  }

  return isTimingsDocument(parsed) ? parsed.files : {};
};

if (import.meta.main) {
  const args = process.argv.slice(2);
  const expectedIndex = args.indexOf('--expected');

  if (expectedIndex === -1 || expectedIndex + 1 >= args.length) {
    process.stderr.write(
      'Usage: bun scripts/verify-shards.ts --expected <manifest.json> <shard-timings.json...>\n'
    );
    process.exit(2);
  }

  const expectedPath = args[expectedIndex + 1] ?? '';

  const shardPaths = args.filter(
    (_, index) => index !== expectedIndex && index !== expectedIndex + 1
  );

  if (shardPaths.length === 0) {
    process.stderr.write('At least one shard timings JSON file is required.\n');
    process.exit(2);
  }

  const rawExpected: unknown = await Bun.file(expectedPath).json();
  const expectedFiles = Array.isArray(rawExpected)
    ? rawExpected.filter(isString)
    : [];

  const readShard = async (shardPath: string): Promise<TimingsMap> =>
    parseShardTimingsJson(await Bun.file(shardPath).text());

  const shardMaps = await Promise.all(shardPaths.map(readShard));

  const result = verifyShardCoverage(expectedFiles, shardMaps);

  if (!result.ok) {
    if (result.missing.length > 0) {
      process.stderr.write(`Missing test files (${result.missing.length}):\n`);

      for (const file of result.missing) {
        process.stderr.write(`  - ${file}\n`);
      }
    }

    if (result.duplicates.length > 0) {
      process.stderr.write(
        `Duplicate test files across shards (${result.duplicates.length}):\n`
      );

      for (const file of result.duplicates) {
        process.stderr.write(`  - ${file}\n`);
      }
    }

    process.exit(1);
  }

  process.stdout.write(
    `Verified ${result.ranCount}/${result.expectedCount} test files across ${shardPaths.length} shard(s) (${path.basename(expectedPath)}).\n`
  );
}
