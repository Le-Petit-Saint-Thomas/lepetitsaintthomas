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
    // Mercurial's imported snapshot is validated by its Node 22 CI suite.
    // Keep a separate style migration out of the production cutover.
    'apps/mercurial/**',
    'libs/mercurial/**',
    'docs/mercurial/**',
    'scripts/mercurial/**',
    'tools/mercurial/**',
    'services/mercurial/**',
  ],
  overrides: [
    { files: ['apps/backend/**', 'infra/**'], options: { printWidth: 100 } },
  ],
  singleQuote: true,
});
