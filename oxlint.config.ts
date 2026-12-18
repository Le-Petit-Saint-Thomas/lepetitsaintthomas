import cloudflare from '@cloudflare/oxlint-config';
import { strict } from '@effect/tsgo/oxlint-presets';
import type { DummyRuleMap } from 'oxlint';
import { defineConfig } from 'oxlint';
import antiSlop from 'ultracite/oxlint/anti-slop';
import core from 'ultracite/oxlint/core';
import react from 'ultracite/oxlint/react';

// Single unified strict Oxlint config, run via
// `effect-tsgo --tsrs-lint oxlint --deny-warnings`:
// - `@effect/tsgo/oxlint-presets` `strict` + opt-in `effecttsgo/*` rules on all Effect code
// - `@cloudflare/oxlint-config` Workers & strict type-aware TypeScript safety rules repo-wide
// - `ultracite/oxlint/anti-slop` + `Reflect` ban across the monorepo
// - `devinjameson/effect-traits` (`effect/*` + `effect-ui/*`) on Effect / Effect UI code
// - Effect-first & Alchemy import boundaries (zero inline lint suppressions)

const effectPackages = [
  'packages/lpst-web-server/src/**',
  'packages/lpst-admin/src/**',
  'packages/lpst-housing/src/server/**',
  'packages/lpst-housing/src/pages/api/**',
  'packages/lpst-housing/src/middleware.ts',
  'packages/lpst-restaurant/src/server/**',
  'packages/lpst-restaurant/src/pages/api/**',
  'packages/lpst-restaurant/src/middleware.ts',
  'packages/lpst-infra/src/workers.stack.ts',
  'packages/lpst-infra/src/restaurant.stack.ts',
  'packages/lpst-infra/src/housing.stack.ts',
  'packages/lpst-infra/src/admin.stack.ts',
  'packages/lpst-infra/src/workers.stack.test.ts',
  'packages/lpst-infra/src/worker-rollback.ts',
  'packages/lpst-infra/src/worker-rollback.test.ts',
  'packages/lpst-server/src/**',
  'packages/lpst-automation/make/**',
];

const effectUiPackages = ['packages/lpst-admin/src/**'];

const effectStacks = [
  'packages/lpst-infra/src/workers.stack.ts',
  'packages/lpst-infra/src/restaurant.stack.ts',
  'packages/lpst-infra/src/housing.stack.ts',
  'packages/lpst-infra/src/admin.stack.ts',
];

const effectTests = [
  'packages/lpst-web-server/src/**/*.test.ts',
  'packages/lpst-admin/src/**/*.test.ts',
  'packages/lpst-housing/src/server/**/*.test.ts',
  'packages/lpst-restaurant/src/server/**/*.test.ts',
  'packages/lpst-infra/src/workers.stack.test.ts',
  'packages/lpst-infra/src/worker-rollback.test.ts',
  'packages/lpst-automation/make/**/*.test.ts',
  'packages/lpst-automation/make/test-support.ts',
];

// Include `@cloudflare/oxlint-config`'s `no-only-tests` and `@nkzw` JS plugins.
// Its `quality/*` plugin is superseded by `ultracite/oxlint/anti-slop`.
const cloudflareJsPlugins = (cloudflare.jsPlugins ?? []).filter((plugin) => {
  const serialized = JSON.stringify(plugin);

  return serialized.includes('no-only-tests') || serialized.includes('@nkzw');
});

// Derive Cloudflare Workers & strict TS safety rules directly from
// `@cloudflare/oxlint-config`, dropping only rules superseded by `anti-slop`,
// React rules (scoped separately to React files), and rules incompatible with
// Effect/Ultracite conventions (`import-x/no-namespace`, `array-type: generic`).
const cloudflareExcludedPrefixes = ['quality/', 'react/', 'jsx-a11y/'];
const cloudflareExcludedRules = new Set([
  '@nkzw/no-instanceof',
  '@nkzw/require-use-effect-arguments',
  '@typescript-eslint/array-type',
  'import-x/no-namespace',
  'no-undef',
  'require-yield',
  'unicorn/prefer-top-level-await',
  'unicorn/text-encoding-identifier-case',
]);

const cloudflareSafetyRules: DummyRuleMap = Object.fromEntries(
  Object.entries(cloudflare.rules ?? {}).filter(
    ([rule]) =>
      !cloudflareExcludedRules.has(rule) &&
      !cloudflareExcludedPrefixes.some((prefix) => rule.startsWith(prefix))
  )
);

const antiSlopRules: DummyRuleMap = {
  ...antiSlop.rules,
  'anti-slop/no-runtime-typeof': ['error', { allowInTypeGuards: true }],
  // `ultracite@8.3.1`'s `require-readable-spacing` walker crashes in `oxlint@1.97.0` on `declare global` blocks.
  'anti-slop/require-readable-spacing': 'off',
};

const reflectBan = {
  message: 'Avoid Reflect; use explicit property access or typed helpers.',
  name: 'Reflect',
} as const;

const globalReplaced: readonly (readonly [
  modules: readonly string[],
  message: string,
])[] = [
  [
    ['axios', 'node-fetch', 'got', 'ky', 'undici', 'superagent', 'cross-fetch'],
    'Use HttpClient from effect/http.',
  ],
  [['zod', 'yup', 'joi', 'valibot', 'ajv'], 'Use Schema from effect/Schema.'],
  [
    ['cloudflare'],
    'Use @alchemy.run/cloudflare or @distilled.cloud/cloudflare instead of the raw cloudflare SDK.',
  ],
  [
    ['next', 'next-intl'],
    'Next.js has been replaced with Astro + Cloudflare Workers and Effect UI.',
  ],
  [
    ['swr'],
    'SWR has been removed; use Effect HttpClient or native fetch in Astro islands.',
  ],
];

const effectUiReplaced: readonly (readonly [
  modules: readonly string[],
  message: string,
])[] = [
  [
    [
      'class-variance-authority',
      'lucide-react',
      'react',
      'react-dom',
      'react-day-picker',
      'recharts',
      'sonner',
      'tw-animate-css',
    ],
    'Use Effect-native primitives from effect/ui and effect/ui/kit.',
  ],
];

const toRestrictedPaths = (
  entries: readonly (readonly [modules: readonly string[], message: string])[]
) =>
  entries.flatMap(([modules, message]) =>
    modules.map((name) => ({ message, name }))
  );

const globalReplacedPaths = toRestrictedPaths(globalReplaced);
const effectReplacedPaths = toRestrictedPaths([
  ...globalReplaced,
  ...effectUiReplaced,
]);

const globalReplacedPatterns = [
  {
    group: ['next/*', 'next-intl/*'],
    message:
      'Next.js has been replaced with Astro + Cloudflare Workers and Effect UI.',
  },
  { group: ['zod/*'], message: 'Use Schema from effect/Schema.' },
  {
    group: ['cloudflare/*'],
    message:
      'Use @alchemy.run/cloudflare or @distilled.cloud/cloudflare instead of the raw cloudflare SDK.',
  },
  {
    group: ['swr/*'],
    message:
      'SWR has been removed; use Effect HttpClient or native fetch in Astro islands.',
  },
];

const effectReplacedPatterns = [
  ...globalReplacedPatterns,
  {
    group: ['@radix-ui/*', '@tiptap/*'],
    message: 'Use Effect-native primitives from effect/ui and effect/ui/kit.',
  },
];

// Top-level plugins must declare `effecttsgo` so scoped overrides can toggle individual rules.
const allEffectStrictOff = Object.fromEntries(
  Object.keys(strict.rules ?? {}).map((rule) => [rule, 'off' as const])
);

export default defineConfig({
  categories: { correctness: 'off' },
  env: {
    browser: true,
    node: true,
  },
  ignorePatterns: [
    ...(core.ignorePatterns ?? []),
    '**/.cloudflare',
    '**/.cloudflare/**',
    '**/env.d.ts',
    'oxlint/**',
    '.superpowers/**',
    '.graft/**',
    'graft/**',
    'packages/lpst-server/data/**',
    'packages/lpst-infra/deploy/monitoring/vendor/**',
    '**/*.astro',
  ],
  jsPlugins: [
    ...(antiSlop.jsPlugins ?? []),
    ...cloudflareJsPlugins,
    decodeURIComponent(new URL('oxlint/effect.ts', import.meta.url).pathname),
    decodeURIComponent(
      new URL('oxlint/effect-ui.ts', import.meta.url).pathname
    ),
  ],
  options: {
    reportUnusedDisableDirectives: 'error',
    typeAware: true,
    typeCheck: false,
  },
  overrides: [
    // =========================================================================
    // 1. Non-Effect packages (Astro React islands, lpst-ui, emails, infra, scripts)
    // =========================================================================
    {
      excludeFiles: effectPackages,
      files: ['**/*'],
      rules: {
        ...core.rules,
        ...react.rules,
        ...cloudflareSafetyRules,
        ...antiSlopRules,
        '@nkzw/require-use-effect-arguments': 'error',
        'no-restricted-globals': ['error', reflectBan],
        'no-restricted-imports': [
          'error',
          {
            paths: globalReplacedPaths,
            patterns: globalReplacedPatterns,
          },
        ],
        'typescript/consistent-return': 'off',
        'typescript/dot-notation': 'off',
        'typescript/no-confusing-void-expression': 'off',
        'typescript/prefer-nullish-coalescing': 'off',
        'typescript/promise-function-async': 'off',
        'typescript/strict-boolean-expressions': 'off',
        'typescript/strict-void-return': 'off',
      },
    },
    ...(core.overrides ?? []).map((override) => ({
      ...override,
      excludeFiles: effectPackages,
    })),

    // =========================================================================
    // 2. Effect + Effect UI packages (`effectPackages`)
    // =========================================================================
    {
      files: effectPackages,
      rules: {
        ...strict.rules,
        ...cloudflareSafetyRules,
        ...antiSlopRules,

        // `devinjameson/effect-traits` rules
        'effect/dispatch-unions-exhaustively': 'error',
        'effect/keep-effect-import-names': 'error',
        'effect/separate-yields-from-the-return': 'error',
        'effect/use-named-combinators': 'error',

        // Effect opt-in rules (no raw fetch, Date, Math.random, process.env,
        // new Promise, node:* builtins, console, or non-Schema errors/models)
        'effecttsgo/any-unknown-in-error-context': 'error',
        'effecttsgo/crypto-random-uuid': 'error',
        'effecttsgo/crypto-random-uuid-in-effect': 'error',
        'effecttsgo/effect-do-notation': 'error',
        'effecttsgo/effect-try-without-catch': 'error',
        'effecttsgo/extends-native-error': 'error',
        'effecttsgo/for-loop-push-to-for-each': 'error',
        'effecttsgo/global-console': 'error',
        'effecttsgo/global-console-in-effect': 'error',
        'effecttsgo/global-date': 'error',
        'effecttsgo/global-date-in-effect': 'error',
        'effecttsgo/global-fetch': 'error',
        'effecttsgo/global-fetch-in-effect': 'error',
        'effecttsgo/global-json': 'error',
        'effecttsgo/global-json-in-effect': 'error',
        'effecttsgo/global-random': 'error',
        'effecttsgo/global-random-in-effect': 'error',
        'effecttsgo/global-timers': 'error',
        'effecttsgo/global-timers-in-effect': 'error',
        'effecttsgo/instance-of-schema': 'error',
        'effecttsgo/map-map-error-to-map-both': 'error',
        'effecttsgo/missing-concurrency-option': 'error',
        'effecttsgo/missing-effect-service-dependency': 'error',
        'effecttsgo/nested-effect-gen-yield': 'error',
        'effecttsgo/new-promise': 'error',
        'effecttsgo/node-builtin-import': 'error',
        'effecttsgo/prefer-schema-tagged-error': 'error',
        'effecttsgo/prefer-schema-type-property': 'error',
        'effecttsgo/process-env': 'error',
        'effecttsgo/process-env-in-effect': 'error',
        'effecttsgo/promise-all-in-effect': 'error',
        'effecttsgo/promise-race-in-effect': 'error',
        'effecttsgo/provide-merge-all-to-array': 'error',
        'effecttsgo/schema-sync': 'error',
        'effecttsgo/schema-union-of-literals': 'error',
        'effecttsgo/service-not-as-class': 'error',
        'effecttsgo/sql-tagged-row-type-to-sql-schema': 'error',
        'effecttsgo/type-union-to-schema-union': 'error',
        'effecttsgo/unnecessary-arrow-block': 'error',
        'effecttsgo/unsafe-effect-type-assertion': 'error',
        'effecttsgo/yield-in-call-argument': 'error',

        // Plugs the randomness gap `@effect/tsgo` does not cover.
        'eslint/no-nested-ternary': 'error',
        'eslint/no-restricted-properties': [
          'error',
          {
            message:
              'Use SecureRandom from effect/crypto/SecureRandom instead of crypto.getRandomValues.',
            object: 'crypto',
            property: 'getRandomValues',
          },
          {
            message:
              'Use SecureRandom from effect/crypto/SecureRandom instead of crypto.randomBytes.',
            object: 'crypto',
            property: 'randomBytes',
          },
        ],

        'anti-slop/no-runtime-typeof': ['error', { allowInTypeGuards: true }],

        // Core correctness & type-aware safety
        'no-irregular-whitespace': 'off',
        'no-restricted-globals': ['error', reflectBan],
        'no-restricted-imports': [
          'error',
          {
            paths: effectReplacedPaths,
            patterns: effectReplacedPatterns,
          },
        ],
        'no-unused-vars': [
          'error',
          {
            argsIgnorePattern: '^_',
            caughtErrorsIgnorePattern: '^_',
            varsIgnorePattern: '^_',
          },
        ],
        'no-useless-escape': 'error',
        'oxc/no-accumulating-spread': 'error',
        'require-yield': 'off',
        'typescript/consistent-type-exports': 'error',
        'typescript/no-misused-new': 'off',
        'typescript/no-unnecessary-boolean-literal-compare': 'error',
        'typescript/no-unnecessary-template-expression': 'error',
        'typescript/no-unnecessary-type-conversion': 'error',
        'typescript/no-unnecessary-type-parameters': 'error',
        'typescript/prefer-nullish-coalescing': 'error',
        'typescript/prefer-promise-reject-errors': 'error',
        'typescript/prefer-regexp-exec': 'error',
        'typescript/restrict-template-expressions': 'error',
        'typescript/strict-boolean-expressions': 'error',
        'typescript/strict-void-return': 'error',
        'unicorn/no-new-array': 'error',
        'unicorn/no-useless-fallback-in-spread': 'error',
        'unicorn/no-useless-length-check': 'error',
        'unicorn/prefer-string-starts-ends-with': 'error',
        'unicorn/throw-new-error': 'off',
      },
    },

    // =========================================================================
    // 3. `@cloudflare/oxlint-config` TS/JS/test file overrides
    // =========================================================================
    ...(cloudflare.overrides ?? []),

    // =========================================================================
    // 4. Effect UI rules (`packages/lpst-admin`) — strictly enforced
    // =========================================================================
    {
      files: effectUiPackages,
      rules: {
        'effect-ui/name-test-harnesses-by-kind': 'error',
        'effect-ui/render-optional-children-with-and': 'error',
        'effect-ui/separate-update-handlers': 'error',
        'effect-ui/use-null-for-a-model-without-state': 'error',
      },
    },

    // =========================================================================
    // 5. Scoped overrides (tests, build configs, Pulumi/shell fixtures, Effect stacks)
    // =========================================================================
    {
      files: ['**/*.test.{ts,mjs}'],
      plugins: ['vitest'],
      rules: {
        // `@types/bun` types `expect(p).resolves.toBe(...)` as `void`, triggering false positives.
        'typescript/await-thenable': 'off',
        'vitest/no-focused-tests': 'error',
        'vitest/no-import-node-test': 'error',
        'vitest/valid-expect': 'error',
      },
    },
    {
      files: ['**/*.{js,jsx,mjs,cjs}'],
      rules: {
        // Plain JS files cannot declare TypeScript type-guard signatures (`value is ...`).
        'anti-slop/no-runtime-typeof': 'off',
        'typescript/no-unsafe-type-assertion': 'off',
        'typescript/no-unsafe-unary-minus': 'off',
        'typescript/unbound-method': 'off',
      },
    },
    {
      // Root & build config files import untyped third-party presets.
      files: [
        'oxlint.config.ts',
        'packages/lpst-admin/vite.config.ts',
        'packages/lpst-housing/astro.config.ts',
        'packages/lpst-restaurant/astro.config.ts',
      ],
      rules: {
        'typescript/no-unsafe-argument': 'off',
        'typescript/no-unsafe-assignment': 'off',
        'typescript/no-unsafe-member-access': 'off',
      },
    },
    {
      files: effectStacks,
      rules: {
        'effecttsgo/lazy-effect': 'off',
      },
    },
    {
      files: effectTests,
      rules: {
        'effecttsgo/any-unknown-in-error-context': 'off',
        'effecttsgo/global-date': 'off',
        'effecttsgo/global-date-in-effect': 'off',
        'effecttsgo/global-json': 'off',
        'effecttsgo/node-builtin-import': 'off',
        'effecttsgo/schema-sync': 'off',
        'effecttsgo/schema-sync-in-effect': 'off',
      },
    },
    {
      files: ['packages/lpst-server/test/**/*.ts'],
      rules: {
        'no-await-in-loop': 'off',
        'promise/avoid-new': 'off',
        'unicorn/no-await-expression-member': 'off',
      },
    },
    {
      files: [
        'packages/lpst-infra/src/cloudflare.ts',
        'packages/lpst-infra/src/edge.ts',
        'packages/lpst-infra/src/monitoring-runtime.ts',
      ],
      rules: {
        'no-new': 'off',
      },
    },
    {
      files: [
        'packages/lpst-infra/**/*.test.{ts,mjs}',
        'packages/lpst-infra/deploy/**/*.test.mjs',
        'packages/lpst-infra/deploy/**/test-support/**',
        'packages/lpst-infra/deploy/monitoring/scripts/configure.mjs',
      ],
      rules: {
        'no-await-in-loop': 'off',
      },
    },
    {
      files: [
        'packages/lpst-infra/deploy/**/*.test.mjs',
        'packages/lpst-infra/deploy/**/test-support/**',
        '.github/**/*.test.mjs',
      ],
      rules: {
        'no-template-curly-in-string': 'off',
      },
    },
    {
      files: [
        'packages/lpst-infra/deploy/monitoring/scripts/configure.mjs',
        'packages/lpst-infra/deploy/monitoring/production/install.linux.test.mjs',
        'packages/lpst-infra/deploy/monitoring/scripts/import-managed.linux.test.mjs',
        'packages/lpst-infra/deploy/monitoring/scripts/backup.integration.test.mjs',
        'packages/lpst-infra/deploy/hetzner/scripts/backup-db.test.mjs',
      ],
      rules: {
        'no-bitwise': 'off',
      },
    },
    {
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
      files: ['packages/lpst-infra/deploy/monitoring/scripts/configure.mjs'],
      rules: {
        'promise/prefer-await-to-then': 'off',
      },
    },
    {
      files: ['packages/lpst-restaurant/src/components/announcement-modal.tsx'],
      rules: {
        'react/no-danger': 'off',
      },
    },
  ],
  plugins: [
    'eslint',
    'typescript',
    'unicorn',
    'oxc',
    'import',
    'jsdoc',
    'node',
    'promise',
    'react',
    'react-perf',
    'jsx-a11y',
    'effecttsgo',
  ],
  rules: {
    ...allEffectStrictOff,
  },
});
