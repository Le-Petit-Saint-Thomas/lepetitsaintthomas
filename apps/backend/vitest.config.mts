import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@application': fileURLToPath(new URL('src/application', import.meta.url)),
      '@domain': fileURLToPath(new URL('src/domain', import.meta.url)),
      '@infrastructure': fileURLToPath(new URL('src/infrastructure', import.meta.url)),
      '@presentation': fileURLToPath(new URL('src/presentation', import.meta.url)),
    },
  },
  // oxlint-disable-next-line unicorn/prefer-import-meta-properties -- This configuration retains backend Node 18 typings.
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: {
    coverage: {
      exclude: ['src/**/*.test.ts', 'src/**/test-support/**'],
      include: ['src/**/*.ts'],
      provider: 'v8',
    },
    environment: 'node',
    globals: false,
    hookTimeout: 20_000,
    include: ['src/**/*.test.ts'],
    maxWorkers: 2,
    testTimeout: 15_000,
  },
});
