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
    'apps/backend/data/**',
  ],
  overrides: [
    { files: ['apps/backend/**', 'infra/**'], options: { printWidth: 100 } },
  ],
  singleQuote: true,
});
