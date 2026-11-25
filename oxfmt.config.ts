import { defineConfig } from 'oxfmt';
import ultracite from 'ultracite/oxfmt';

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...ultracite.ignorePatterns,
    '**/next-env.d.ts',
    '**/*.hbs',
    '.superpowers/**',
    '.graft/**',
    'graft/**',
    'packages/lpst-server/data/**',
    // Make's own JSON, exactly as Make holds it: the round-trip test
    // compares it with Make byte for byte.
    'packages/lpst-automation/make/scenarios/**/*.json',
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
