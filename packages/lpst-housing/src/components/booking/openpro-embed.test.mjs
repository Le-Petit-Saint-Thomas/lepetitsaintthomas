import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import { transformSync } from 'esbuild';
import { test } from 'vitest';

const require = createRequire(import.meta.url);

const componentPath = fileURLToPath(
  new URL('openpro-embed.tsx', import.meta.url)
);

// Execute the production component and its effects. Only React's hook plumbing
// and the external vendor DOM/timer boundaries are controlled by the harness.
const loadPollingEffect = (element, vendorApi) => {
  const states = [];
  const effects = [];
  const intervals = new Map();
  const moduleCache = new Map();
  let intervalId = 0;

  const loadModule = (modulePath) => {
    if (moduleCache.has(modulePath)) {
      return moduleCache.get(modulePath);
    }

    const compiled = transformSync(readFileSync(modulePath, 'utf-8'), {
      format: 'cjs',
      jsx: 'automatic',
      loader: modulePath.endsWith('.tsx') ? 'tsx' : 'ts',
      target: 'es2022',
    }).code;

    const loaded = { exports: {} };
    runInNewContext(compiled, {
      clearInterval: (id) => intervals.delete(id),
      document: { querySelector: () => element },
      exports: loaded.exports,
      module: loaded,
      queueMicrotask,
      require: (name) => {
        if (name === 'react') {
          return {
            useEffect: (effect) => effects.push(effect),
            useState: () => ['loading', (status) => states.push(status)],
          };
        }

        if (name === 'next-intl') {
          return { useTranslations: () => () => '' };
        }

        if (name.startsWith('./')) {
          return loadModule(
            path.resolve(path.dirname(modulePath), `${name}.ts`)
          );
        }

        return require(name);
      },
      setInterval: (pollTick) => {
        intervalId += 1;
        intervals.set(intervalId, pollTick);

        return intervalId;
      },
      window: { AllianceReseaux: vendorApi },
    });

    moduleCache.set(modulePath, loaded.exports);

    return loaded.exports;
  };

  loadModule(componentPath).OpenProEmbed({ ui: 'OSMB-131925-1' });

  return { effects, intervals, states };
};

test('an already populated OpenPro widget stays ready after initialization microtasks', async () => {
  const { effects, intervals, states } = loadPollingEffect({
    childNodes: [{}],
  });

  const cleanup = effects[0]();
  await Promise.resolve();
  assert.equal(states.at(-1), 'ready');
  assert.equal(intervals.size, 0);
  cleanup();
});

test('OpenPro effect replay preserves synchronous vendor content without restarting it', async () => {
  const element = { childNodes: [], dataset: {} };
  let initializations = 0;

  const vendorApi = {
    Widget: {
      Instance: () => ({
        Initialise: () => {
          initializations += 1;
          element.childNodes.push({});
        },
        PreApp: () => {
          // The popup target does not affect synchronous widget content.
        },
      }),
    },
  };

  const { effects, intervals, states } = loadPollingEffect(element, vendorApi);
  const firstCleanup = effects[0]();
  await Promise.resolve();
  firstCleanup();
  const secondCleanup = effects[0]();
  await Promise.resolve();
  assert.equal(states.at(-1), 'ready');
  assert.equal(intervals.size, 0);
  assert.equal(initializations, 1);
  secondCleanup();
});

test('cleanup before OpenPro initialization cancels queued state changes and polling', async () => {
  const { effects, intervals, states } = loadPollingEffect({
    childNodes: [],
    dataset: {},
  });

  const cleanup = effects[0]();
  cleanup();
  await Promise.resolve();
  assert.deepEqual(states, []);
  assert.equal(intervals.size, 0);
});

test('OpenPro polling stops when the vendor renders after initialization', async () => {
  const element = { childNodes: [], dataset: {} };
  const { effects, intervals, states } = loadPollingEffect(element);
  const cleanup = effects[0]();
  await Promise.resolve();
  assert.equal(states.at(-1), 'loading');
  assert.equal(intervals.size, 1);
  element.childNodes.push({});
  intervals.values().next().value();
  assert.equal(states.at(-1), 'ready');
  assert.equal(intervals.size, 0);
  cleanup();
});
