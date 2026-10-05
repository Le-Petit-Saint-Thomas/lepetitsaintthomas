import { defineConfig } from 'oxlint';
import antiSlop from 'ultracite/oxlint/anti-slop';
import core from 'ultracite/oxlint/core';
import jest from 'ultracite/oxlint/jest';
import next from 'ultracite/oxlint/next';
import react from 'ultracite/oxlint/react';

export default defineConfig({
  env: { browser: true, node: true },
  extends: [core, react, next, antiSlop],
  ignorePatterns: [
    ...core.ignorePatterns,
    '**/next-env.d.ts',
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
    ...jest.overrides.map((override) => ({
      ...override,
      files: ['apps/backend/tests/**/*.test.ts'],
      // Integration tests verify the complete effect of a single HTTP/mail action.
      rules: { ...override.rules, 'jest/max-expects': 'off' },
    })),
    {
      // Backend TypeScript emits CommonJS for its Node 20 runtime and assets.
      files: [
        'apps/backend/src/**/*.ts',
        'apps/backend/tests/infrastructure/braces-security.test.ts',
      ],
      rules: { 'unicorn/prefer-module': 'off' },
    },
    {
      // TS 4.9 has no toSorted declaration; these callers sort explicit copies.
      files: [
        'apps/backend/src/application/blockedDate/commandHandlers/block-dates.ts',
        'apps/backend/src/presentation/http/middlewares/public-email-limit.ts',
      ],
      rules: { 'unicorn/no-array-sort': 'off' },
    },
    {
      // Pulumi resource constructors register resources through side effects.
      files: ['infra/src/cloudflare.ts', 'infra/src/monitoring-runtime.ts'],
      rules: { 'no-new': 'off' },
    },
    {
      // Polling and stateful fixture operations must run in order.
      files: [
        'infra/tests/**',
        'deploy/**/tests/**',
        'deploy/monitoring/scripts/configure.mjs',
        'apps/backend/tests/presentation/public-email-limit.test.ts',
      ],
      rules: { 'no-await-in-loop': 'off' },
    },
    {
      // Shell interpolation is literal fixture input.
      files: ['deploy/**/tests/**'],
      rules: { 'no-template-curly-in-string': 'off' },
    },
    {
      // These checks exercise POSIX permission/lock flags and archive corruption.
      files: [
        'deploy/monitoring/scripts/configure.mjs',
        'deploy/monitoring/tests/installer.linux.test.mjs',
        'deploy/monitoring/tests/manifest-import.linux.test.mjs',
        'deploy/monitoring/tests/recovery.integration.test.mjs',
        'deploy/hetzner/tests/backup.test.mjs',
      ],
      rules: { 'no-bitwise': 'off' },
    },
    {
      // The isolation test deliberately rejects application/SMTP/OAuth imports.
      files: ['apps/backend/tests/presentation/assets-app.test.ts'],
      rules: { 'anti-slop/no-module-mocking': 'off' },
    },
    {
      // CORS, passport sessions and Multer require Node-style callback contracts.
      files: [
        'apps/backend/src/presentation/app.ts',
        'apps/backend/src/presentation/http/routes/auth.ts',
        'apps/backend/src/presentation/http/routes/menu.ts',
      ],
      rules: { 'promise/prefer-await-to-callbacks': 'off' },
    },
    {
      // Socket.IO, process and server events must be bridged to promises.
      files: [
        'deploy/monitoring/scripts/configure.mjs',
        'deploy/monitoring/tests/configuration.integration.test.mjs',
        'deploy/monitoring/tests/protocol-fixture.mjs',
        'deploy/monitoring/tests/proxy-secrecy.linux.test.mjs',
        'deploy/hetzner/tests/runtime-fixture.mjs',
        'deploy/hetzner/tests/assets.test.mjs',
        'deploy/hetzner/tests/migration.test.mjs',
        'deploy/hetzner/tests/rehearsal.test.mjs',
      ],
      rules: {
        'promise/avoid-new': 'off',
        'promise/prefer-await-to-callbacks': 'off',
      },
    },
    {
      // These raw JSON parsers are JavaScript and have no TS predicate syntax.
      files: [
        'deploy/monitoring/scripts/configure.mjs',
        'deploy/hetzner/tests/assets.test.mjs',
        'deploy/hetzner/tests/rehearsal.test.mjs',
      ],
      rules: { 'anti-slop/no-runtime-typeof': 'off' },
    },
    {
      // Catch concurrent Socket.IO rejections before awaiting the login response.
      files: ['deploy/monitoring/scripts/configure.mjs'],
      rules: { 'promise/prefer-await-to-then': 'off' },
    },
    {
      // The fixed cross-origin Google Maps embed needs its own origin and scripts.
      files: ['apps/website-housing/src/app/*/contact/page.tsx'],
      rules: { 'react/iframe-missing-sandbox': 'off' },
    },
    {
      // JSON-LD requires serialized script text; announcements are admin-authored HTML.
      files: [
        'apps/website-restaurant/src/components/json-ld.tsx',
        'apps/website-housing/src/components/structured-data.tsx',
        'apps/website-restaurant/src/components/announcement-modal.tsx',
        'apps/website-admin/src/app/announcement/page.tsx',
      ],
      rules: { 'react/no-danger': 'off' },
    },
  ],
});
