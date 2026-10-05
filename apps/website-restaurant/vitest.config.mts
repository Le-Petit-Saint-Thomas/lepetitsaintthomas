import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: { TZ: 'America/New_York' },
    environment: 'node',
    globals: false,
    include: ['src/**/*.test.{ts,mjs}'],
    maxWorkers: 2,
    pool: 'forks',
  },
});
