import { defineConfig } from 'oxlint';
import antiSlop from 'ultracite/oxlint/anti-slop';
import core from 'ultracite/oxlint/core';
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
    {
      files: ['packages/lpst-server/test/**/*.ts'],
      // Integration tests verify the complete effect of a single HTTP action.
      rules: {
        'anti-slop/no-unknown-parameters': 'off',
        'anti-slop/no-unsafe-dictionary-type': 'off',
        // A JSON answer is read as the shape the assertion then checks.
        'anti-slop/require-safety-comment-for-type-assertion': 'off',
        'no-shadow': 'off',
        // Requests run in order on one database.
        'no-await-in-loop': 'off',
        'unicorn/no-await-expression-member': 'off',
        'promise/avoid-new': 'off',
        'unicorn/consistent-function-scoping': 'off',
      },
    },
    {
      // The server reads request bodies by hand at its HTTP boundary
      // (src/shared/fields.ts): JSON arrives as unknown values in a record,
      // and each field is narrowed where it is read.
      files: ['packages/lpst-server/src/**/*.ts'],
      rules: {
        'anti-slop/no-runtime-typeof': 'off',
        'anti-slop/no-unknown-parameters': 'off',
        'anti-slop/no-unsafe-dictionary-type': 'off',
        // Effect idioms the React and browser rules misread: generators
        // named after their binding, data-first combinators that take a
        // function second, a service class beside its error class, and
        // optional keys left out under exactOptionalPropertyTypes.
        'anti-slop/no-conditional-empty-object-spread': 'off',
        'anti-slop/no-known-value-widening': 'off',
        'anti-slop/require-safety-comment-for-type-assertion': 'off',
        complexity: 'off',
        'max-classes-per-file': 'off',
        'no-shadow': 'off',
        'promise/prefer-await-to-callbacks': 'off',
        'react-hooks/rules-of-hooks': 'off',
        'unicorn/consistent-function-scoping': 'off',
        'unicorn/no-array-method-this-argument': 'off',
      },
    },
    {
      // Effect services sit beside the tagged errors they fail with, as in
      // the server.
      files: ['packages/lpst-automation/make/**/*.ts'],
      rules: { 'max-classes-per-file': 'off' },
    },
    {
      // Make's blueprints are JSON trees, walked whole (the diff, stripping
      // samples, the fixture's placeholders): a value's kind is its typeof.
      files: ['packages/lpst-automation/make/json.ts'],
      rules: { 'anti-slop/no-runtime-typeof': 'off' },
    },
    {
      // Stack configuration is untyped YAML, narrowed field by field where
      // it is read; optional keys are left out rather than set undefined.
      files: [
        'packages/lpst-infra/src/config.ts',
        'packages/lpst-infra/src/edge.ts',
      ],
      rules: {
        'anti-slop/no-conditional-empty-object-spread': 'off',
        'anti-slop/no-known-value-widening': 'off',
        'anti-slop/no-runtime-typeof': 'off',
        'anti-slop/no-unsafe-dictionary-type': 'off',
        'anti-slop/require-safety-comment-for-type-assertion': 'off',
        complexity: 'off',
        'unicorn/consistent-function-scoping': 'off',
      },
    },
    {
      // Pulumi resource constructors register resources through side effects.
      files: [
        'packages/lpst-infra/src/cloudflare.ts',
        'packages/lpst-infra/src/edge.ts',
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
      ],
      rules: { 'no-await-in-loop': 'off' },
    },
    {
      // A helper beside the one test that uses it reads better than above it.
      files: ['packages/lpst-infra/src/edge.test.ts'],
      rules: { 'unicorn/consistent-function-scoping': 'off' },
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
      // Socket.IO, process and server events must be bridged to promises.
      files: [
        'packages/lpst-infra/deploy/monitoring/scripts/configure.mjs',
        'packages/lpst-infra/deploy/monitoring/scripts/configure.integration.test.mjs',
        'packages/lpst-infra/deploy/monitoring/test-support/protocol-fixture.mjs',
        'packages/lpst-infra/deploy/monitoring/caddyfile.linux.test.mjs',
        'packages/lpst-infra/deploy/hetzner/test-support/runtime-fixture.mjs',
        'packages/lpst-infra/deploy/hetzner/caddyfile.test.mjs',
        'packages/lpst-infra/deploy/hetzner/scripts/rewrite-menu-urls.test.mjs',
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
