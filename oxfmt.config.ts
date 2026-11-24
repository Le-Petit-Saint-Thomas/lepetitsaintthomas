import { defineConfig } from 'oxfmt';
import ultracite from 'ultracite/oxfmt';

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...ultracite.ignorePatterns,
    '**/next-env.d.ts',
    '**/*.hbs',
    'pnpm-lock.yaml',
    '.superpowers/**',
    '.graft/**',
    'graft/**',
    'packages/lpst-server/data/**',
  ],
  overrides: [
    {
      files: [
        'packages/lpst-server/**',
        'packages/lpst-infra/*',
        'packages/lpst-infra/src/**',
        'packages/lpst-infra/test-support/**',
      ],
      options: { printWidth: 100 },
    },
  ],
  singleQuote: true,
});
