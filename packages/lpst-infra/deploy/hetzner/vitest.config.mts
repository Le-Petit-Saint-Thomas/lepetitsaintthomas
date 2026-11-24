import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  cacheDir: path.join(tmpdir(), 'lpst-vitest-hetzner'),
  root: fileURLToPath(new URL('../../../../', import.meta.url)),
  test: {
    environment: 'node',
    fileParallelism: false,
    hookTimeout: 60_000,
    include: [
      'packages/lpst-infra/deploy/hetzner/**/*.test.mjs',
      '.github/workflows/**/*.test.mjs',
    ],
    testTimeout: 60_000,
  },
});
