import { tmpdir } from 'node:os';
import nodePath from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const { join } = nodePath;

export default defineConfig({
  cacheDir: join(tmpdir(), 'lpst-vitest-monitoring'),
  root: fileURLToPath(new URL('../../../../', import.meta.url)),
  test: {
    environment: 'node',
    // Linux suites exercise the same private host paths in one isolated container.
    fileParallelism: false,
    hookTimeout: 120_000,
    include: [
      'packages/lpst-infra/deploy/monitoring/**/*.test.mjs',
      'packages/lpst-infra/monitoring-cloud-init.linux.test.mjs',
    ],
    maxWorkers: 1,
    testTimeout: 300_000,
  },
});
