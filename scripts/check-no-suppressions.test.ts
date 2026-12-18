import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

import { findSuppressions, shouldScanFile } from './check-no-suppressions.ts';

const repoRoot = path.join(import.meta.dirname, '..');

const directive = (prefix: string, suffix: string): string =>
  `${prefix}-${suffix}`;

describe('check-no-suppressions', () => {
  test('detects line, JSDoc, multiline, compact, and Effect-diagnostics suppression comments', () => {
    const sample = [
      'const clean = 1;',
      `// ${directive('oxlint', 'disable-next-line')} no-console`,
      `const x = 1; // ${directive('eslint', 'disable-line')}`,
      `/* ${directive('oxlint', 'disable')} */`,
      `// ${directive('@ts', 'expect-error')} legacy`,
      `// ${directive('@ts', 'ignore')}`,
      `// ${directive('@ts', 'nocheck')}`,
      `// ${directive('@effect', 'diagnostics')} floatingEffect:off`,
      `// ${directive('@effect', 'diagnostics-next-line')} globalDate:off`,
      `/** ${directive('@ts', 'ignore')} */`,
      `/** ${directive('oxlint', 'disable')} */`,
      `/// ${directive('@ts', 'nocheck')}`,
      `const y = 2;// ${directive('oxlint', 'disable-line')}`,
      `/*\n * ${directive('oxlint', 'disable-file')}\n */`,
      `/* ${directive('@effect', 'diagnostics')} anyUnknownInErrorContext:off */`,
    ].join('\n');

    const hits = findSuppressions('example.ts', sample);

    expect(hits.map((hit) => hit.line)).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 17,
    ]);
  });

  test('ignores normal prose, code, and non-comment text', () => {
    const sample = [
      'const doc = "never add inline disables";',
      '// Regular explanation mentioning configuration options.',
      'export const enabled = true;',
    ].join('\n');

    expect(findSuppressions('example.ts', sample)).toEqual([]);
  });

  test('excludes generated and vendor files while scanning source files', () => {
    expect(shouldScanFile('packages/lpst-admin/src/App.ts')).toBe(true);
    expect(
      shouldScanFile('packages/lpst-housing/src/views/HomeView.astro')
    ).toBe(true);
    expect(
      shouldScanFile('packages/lpst-server/src/auth/schema.generated.ts')
    ).toBe(false);
    expect(
      shouldScanFile(
        'packages/lpst-infra/deploy/monitoring/vendor/uptime-kuma.js'
      )
    ).toBe(false);
    expect(shouldScanFile('packages/lpst-housing/dist/index.mjs')).toBe(false);
    expect(shouldScanFile('README.md')).toBe(false);
  });

  test('enforces strict lint guardrails in root config, scripts, and hooks', () => {
    const oxlintConfig = readFileSync(
      path.join(repoRoot, 'oxlint.config.ts'),
      'utf-8'
    );
    const rootPkg = readFileSync(path.join(repoRoot, 'package.json'), 'utf-8');
    const hkConfig = readFileSync(path.join(repoRoot, 'hk.pkl'), 'utf-8');

    expect(oxlintConfig).toContain("reportUnusedDisableDirectives: 'error'");
    expect(rootPkg).toContain(
      '"lint": "effect-tsgo --tsrs-lint oxlint --deny-warnings"'
    );
    expect(hkConfig).toContain('bun run lint -- {{ files }}');
    expect(hkConfig).toContain(
      'bun scripts/check-no-suppressions.ts {{ files }}'
    );
  });
});
