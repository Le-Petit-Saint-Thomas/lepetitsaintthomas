import { defineConfig } from 'vitest/config';

// No test reaches Make: the client is a stubbed layer (make/test-support.ts).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['make/**/*.test.ts'],
  },
});
