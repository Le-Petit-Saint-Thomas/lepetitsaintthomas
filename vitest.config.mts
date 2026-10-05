import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    hookTimeout: 60_000,
    include: ['scripts/**/*.test.mjs', '.github/**/*.test.mjs'],
    maxWorkers: 2,
    testTimeout: 60_000,
  },
});
