// Enforces zero inline lint or TypeScript suppression directives across source
// files. Accepts explicit file paths (e.g. from `hk` pre-commit) or scans the
// entire repository when invoked with no arguments.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface SuppressionHit {
  readonly file: string;
  readonly line: number;
  readonly text: string;
}

const DIRECTIVE =
  '(?:oxlint-disable(?:-next-line|-line|-file)?|eslint-disable(?:-next-line|-line|-file)?|@ts-(?:ignore|expect-error|nocheck)|@effect-diagnostics(?:-next-line)?)';

const LINE_SUPPRESSION_COMMENT = new RegExp(`//+[\t ]*${DIRECTIVE}\\b`, 'u');
const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//gu;
const BLOCK_SUPPRESSION_LINE = new RegExp(`(?:^|[\\s*!])${DIRECTIVE}\\b`, 'u');

const EXCLUDED_PREFIXES = [
  '.astro/',
  '.cloudflare/',
  '.git/',
  '.nx/',
  'dist/',
  'node_modules/',
  'packages/lpst-infra/deploy/monitoring/vendor/',
  'packages/lpst-server/data/',
];

const EXCLUDED_FILES = new Set([
  'packages/lpst-server/src/auth/schema.generated.ts',
]);

const SOURCE_EXTENSIONS = new Set([
  '.astro',
  '.cjs',
  '.js',
  '.jsx',
  '.mjs',
  '.ts',
  '.tsx',
]);

const normalizePath = (filePath: string, repoRoot: string): string => {
  const absolute = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(repoRoot, filePath);

  return path.relative(repoRoot, absolute).replaceAll('\\', '/');
};

export const shouldScanFile = (relativePath: string): boolean => {
  if (EXCLUDED_FILES.has(relativePath)) {
    return false;
  }

  if (
    EXCLUDED_PREFIXES.some(
      (prefix) =>
        relativePath.startsWith(prefix) || relativePath.includes(`/${prefix}`)
    )
  ) {
    return false;
  }

  return SOURCE_EXTENSIONS.has(path.extname(relativePath));
};

export const findSuppressions = (
  file: string,
  source: string
): readonly SuppressionHit[] => {
  const lines = source.split('\n');
  const seenLines = new Set<number>();
  const hits: SuppressionHit[] = [];

  const recordHit = (lineNumber: number): void => {
    if (seenLines.has(lineNumber)) {
      return;
    }

    seenLines.add(lineNumber);
    hits.push({
      file,
      line: lineNumber,
      text: (lines[lineNumber - 1] ?? '').trim(),
    });
  };

  for (const [index, line] of lines.entries()) {
    if (LINE_SUPPRESSION_COMMENT.test(line)) {
      recordHit(index + 1);
    }
  }

  for (const match of source.matchAll(BLOCK_COMMENT)) {
    const startLine = source.slice(0, match.index).split('\n').length;
    const commentLines = match[0].slice(2, -2).split('\n');

    for (const [offset, commentLine] of commentLines.entries()) {
      if (BLOCK_SUPPRESSION_LINE.test(commentLine)) {
        recordHit(startLine + offset);
      }
    }
  }

  return hits.toSorted((left, right) => left.line - right.line);
};

const discoverSourceFiles = (repoRoot: string): string[] => {
  const glob = new Bun.Glob('**/*.{ts,tsx,js,jsx,mjs,cjs,astro}');
  const files: string[] = [];

  for (const entry of glob.scanSync({ cwd: repoRoot })) {
    const normalized = entry.replaceAll('\\', '/');

    if (shouldScanFile(normalized)) {
      files.push(normalized);
    }
  }

  return files.toSorted();
};

if (import.meta.main) {
  const repoRoot = path.join(import.meta.dirname, '..');
  const cliArgs = process.argv.slice(2);

  const candidates =
    cliArgs.length > 0
      ? cliArgs
          .map((arg) => normalizePath(arg, repoRoot))
          .filter(shouldScanFile)
      : discoverSourceFiles(repoRoot);

  const violations: SuppressionHit[] = [];

  for (const relativePath of candidates) {
    const absolutePath = path.join(repoRoot, relativePath);

    if (!existsSync(absolutePath)) {
      continue;
    }

    const content = readFileSync(absolutePath, 'utf-8');

    violations.push(...findSuppressions(relativePath, content));
  }

  if (violations.length > 0) {
    process.stderr.write(
      `Found ${violations.length} forbidden inline lint/type suppression(s):\n`
    );

    for (const violation of violations) {
      process.stderr.write(
        `  ${violation.file}:${violation.line}  ${violation.text}\n`
      );
    }

    process.exit(1);
  }

  process.stdout.write(
    `Verified 0 inline lint/type suppressions across ${candidates.length} source files.\n`
  );
}
