import { tmpdir } from 'node:os';
import nodePath from 'node:path';

import { defineConfig } from 'vitest/config';

const { join } = nodePath;

export default defineConfig({
  cacheDir: join(tmpdir(), 'lpst-vitest-infra'),
  root: import.meta.dirname,
  test: {
    environment: 'node',
    hookTimeout: 30_000,
    include: ['*.test.ts', 'src/**/*.test.ts'],
    maxWorkers: 2,
    testTimeout: 120_000,
  },
});
