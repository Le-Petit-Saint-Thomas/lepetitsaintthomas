import { defineConfig } from 'oxlint';
import antiSlop from 'ultracite/oxlint/anti-slop';
import core from 'ultracite/oxlint/core';
import next from 'ultracite/oxlint/next';
import react from 'ultracite/oxlint/react';
import vitest from 'ultracite/oxlint/vitest';

export default defineConfig({
  env: { browser: true, node: true },
  extends: [core, react, next, antiSlop],
  ignorePatterns: [
    ...core.ignorePatterns,
    '**/next-env.d.ts',
    '.superpowers/**',
    '.graft/**',
    'graft/**',
    'packages/lpst-server/data/**',
  ],
  overrides: [
    {
      files: ['**/*.test.{ts,mjs}'],
      plugins: ['vitest'],
      rules: {
        'vitest/no-focused-tests': 'error',
        'vitest/no-import-node-test': 'error',
        'vitest/valid-expect': 'error',
      },
    },
    ...vitest.overrides.map((override) => ({
      ...override,
      files: ['packages/lpst-server/src/**/*.test.ts'],
      // Integration tests verify the complete effect of a single HTTP/mail action.
      rules: {
        ...override.rules,
        'vitest/max-expects': 'off',
        // Exact boolean assertions distinguish true/false from truthy values.
        'vitest/prefer-to-be-falsy': 'off',
        'vitest/prefer-to-be-truthy': 'off',
      },
    })),
    {
      // Backend TypeScript emits CommonJS for its Node 20 runtime and assets.
      files: ['packages/lpst-server/src/**/*.ts'],
      rules: { 'unicorn/prefer-module': 'off' },
    },
    {
      // TS 4.9 has no toSorted declaration; these callers sort explicit copies.
      files: [
        'packages/lpst-server/src/application/blockedDate/commandHandlers/block-dates.ts',
        'packages/lpst-server/src/presentation/http/middlewares/public-email-limit.ts',
      ],
      rules: { 'unicorn/no-array-sort': 'off' },
    },
    {
      // Pulumi resource constructors register resources through side effects.
      files: [
        'packages/lpst-infra/src/cloudflare.ts',
        'packages/lpst-infra/src/monitoring-runtime.ts',
      ],
      rules: { 'no-new': 'off' },
    },
    {
      // Polling and stateful fixture operations must run in order.
      files: [
        'packages/lpst-infra/**/*.test.{ts,mjs}',
        'packages/lpst-infra/deploy/**/*.test.mjs',
        'packages/lpst-infra/deploy/**/test-support/**',
        'packages/lpst-infra/deploy/monitoring/scripts/configure.mjs',
        'packages/lpst-server/src/presentation/http/middlewares/public-email-limit.test.ts',
      ],
      rules: { 'no-await-in-loop': 'off' },
    },
    {
      // Shell interpolation is literal fixture input.
      files: [
        'packages/lpst-infra/deploy/**/*.test.mjs',
        'packages/lpst-infra/deploy/**/test-support/**',
        '.github/**/*.test.mjs',
      ],
      rules: { 'no-template-curly-in-string': 'off' },
    },
    {
      // These checks exercise POSIX permission/lock flags and archive corruption.
      files: [
        'packages/lpst-infra/deploy/monitoring/scripts/configure.mjs',
        'packages/lpst-infra/deploy/monitoring/production/install.linux.test.mjs',
        'packages/lpst-infra/deploy/monitoring/scripts/import-managed.linux.test.mjs',
        'packages/lpst-infra/deploy/monitoring/scripts/backup.integration.test.mjs',
        'packages/lpst-infra/deploy/hetzner/scripts/backup-db.test.mjs',
      ],
      rules: { 'no-bitwise': 'off' },
    },
    {
      // Guard asset-only imports and spy on the real immutable ESM mail export.
      files: [
        'packages/lpst-server/src/presentation/assets-app.test.ts',
        'packages/lpst-server/src/infrastructure/mail/index.test.ts',
      ],
      rules: { 'anti-slop/no-module-mocking': 'off' },
    },
    {
      // CORS, passport sessions and Multer require Node-style callback contracts.
      files: [
        'packages/lpst-server/src/presentation/app.ts',
        'packages/lpst-server/src/presentation/http/routes/auth.ts',
        'packages/lpst-server/src/presentation/http/routes/menu.ts',
      ],
      rules: { 'promise/prefer-await-to-callbacks': 'off' },
    },
    {
      // Socket.IO, process and server events must be bridged to promises.
      files: [
        'packages/lpst-infra/deploy/monitoring/scripts/configure.mjs',
        'packages/lpst-infra/deploy/monitoring/scripts/configure.integration.test.mjs',
        'packages/lpst-infra/deploy/monitoring/test-support/protocol-fixture.mjs',
        'packages/lpst-infra/deploy/monitoring/caddyfile.linux.test.mjs',
        'packages/lpst-infra/deploy/hetzner/test-support/runtime-fixture.mjs',
        'packages/lpst-infra/deploy/hetzner/caddyfile.test.mjs',
        'packages/lpst-infra/deploy/hetzner/scripts/rewrite-menu-urls.test.mjs',
        'packages/lpst-infra/deploy/hetzner/caddyfile.rehearsal.test.mjs',
      ],
      rules: {
        'promise/avoid-new': 'off',
        'promise/prefer-await-to-callbacks': 'off',
      },
    },
    {
      // These raw JSON parsers are JavaScript and have no TS predicate syntax.
      files: [
        'packages/lpst-infra/deploy/monitoring/scripts/configure.mjs',
        'packages/lpst-infra/deploy/hetzner/caddyfile.test.mjs',
        'packages/lpst-infra/deploy/hetzner/caddyfile.rehearsal.test.mjs',
      ],
      rules: { 'anti-slop/no-runtime-typeof': 'off' },
    },
    {
      // Catch concurrent Socket.IO rejections before awaiting the login response.
      files: ['packages/lpst-infra/deploy/monitoring/scripts/configure.mjs'],
      rules: { 'promise/prefer-await-to-then': 'off' },
    },
    {
      // The fixed cross-origin Google Maps embed needs its own origin and scripts.
      files: ['packages/lpst-housing/src/app/*/contact/page.tsx'],
      rules: { 'react/iframe-missing-sandbox': 'off' },
    },
    {
      // JSON-LD requires serialized script text; announcements are admin-authored HTML.
      files: [
        'packages/lpst-restaurant/src/components/json-ld.tsx',
        'packages/lpst-housing/src/components/structured-data.tsx',
        'packages/lpst-restaurant/src/components/announcement-modal.tsx',
        'packages/lpst-admin/src/app/announcement/page.tsx',
      ],
      rules: { 'react/no-danger': 'off' },
    },
  ],
});
