import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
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
const bookingWidgetPath = fileURLToPath(
  new URL('booking-widget.tsx', import.meta.url)
);
const srcRoot = fileURLToPath(new URL('../..', import.meta.url));

const resolveLocalTsPath = (baseDir, specifier) => {
  const basePath = path.resolve(baseDir, specifier);

  for (const candidate of [`${basePath}.ts`, `${basePath}.tsx`, basePath]) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return `${basePath}.ts`;
};

const findElementByType = (node, targetType) => {
  if (!node || typeof node !== 'object') {
    return null;
  }

  if (Array.isArray(node)) {
    for (const child of node) {
      const match = findElementByType(child, targetType);

      if (match) {
        return match;
      }
    }

    return null;
  }

  if (node.type === targetType) {
    return node;
  }

  return node.props && 'children' in node.props
    ? findElementByType(node.props.children, targetType)
    : null;
};

// Execute the production component and its effects. Only React's hook plumbing
// and the external vendor DOM/timer boundaries are controlled by the harness.
const createHarness = (element, vendorApi, windowOverrides = {}) => {
  const states = [];
  const effects = [];
  const intervals = new Map();
  const moduleCache = new Map();
  let intervalId = 0;
  const mockWindow = { AllianceReseaux: vendorApi, ...windowOverrides };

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
            useId: () => ':booking-test:',
            useRef: (initial) => ({ current: initial }),
            useState: (initial) => [initial, (next) => states.push(next)],
          };
        }

        if (name.startsWith('./')) {
          return loadModule(resolveLocalTsPath(path.dirname(modulePath), name));
        }

        if (name.startsWith('@/')) {
          return require(resolveLocalTsPath(srcRoot, name.slice(2)));
        }

        return require(name);
      },
      setInterval: (pollTick) => {
        intervalId += 1;
        intervals.set(intervalId, pollTick);

        return intervalId;
      },
      window: mockWindow,
    });

    moduleCache.set(modulePath, loaded.exports);

    return loaded.exports;
  };

  return { effects, intervals, loadModule, mockWindow, states };
};

const loadPollingEffect = (
  element,
  vendorApi,
  props = {},
  windowOverrides = {}
) => {
  const harness = createHarness(element, vendorApi, windowOverrides);

  harness.loadModule(componentPath).OpenProEmbed({
    ui: 'OSMB-131925-1',
    ...props,
  });

  return {
    effects: harness.effects,
    intervals: harness.intervals,
    mockWindow: harness.mockWindow,
    states: harness.states,
  };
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

const assertBookingWidgetLangue = async (locale, expectedLangue) => {
  const element = { childNodes: [], dataset: {} };
  const instanceCalls = [];
  const vendorApi = {
    Widget: {
      Instance: (kind, opts) => {
        instanceCalls.push({ kind, opts });

        return {
          Initialise: () => {
            element.childNodes.push({});
          },
          PreApp: () => {
            // Target popup config is unrelated to locale selection.
          },
        };
      },
    },
  };

  const harness = createHarness(element, vendorApi);
  const { OpenProEmbed } = harness.loadModule(componentPath);
  const { BookingWidget } = harness.loadModule(bookingWidgetPath);
  const tree = BookingWidget({ locale });
  const embedEl = findElementByType(tree, OpenProEmbed);

  assert.ok(embedEl, `BookingWidget(${locale}) should render OpenProEmbed`);
  assert.equal(embedEl.props.langue, expectedLangue);

  harness.effects.length = 0;
  OpenProEmbed(embedEl.props);

  const cleanup = harness.effects[0]();
  await Promise.resolve();

  assert.equal(instanceCalls.length, 1);
  assert.equal(instanceCalls[0].kind, 'Produit');
  assert.equal(instanceCalls[0].opts.langue, expectedLangue);
  assert.equal(instanceCalls[0].opts.ui, 'OSMB-131925-1');
  cleanup();
};

test('BookingWidget initializes OpenPro with langue "uk" for EN and "fr" for FR', async () => {
  await assertBookingWidgetLangue('en', 'uk');
  await assertBookingWidgetLangue('fr', 'fr');
});

test('openpro.css collapses OpenPro 600px preload pop-in out of mobile layout', () => {
  const openproCss = readFileSync(
    path.join(srcRoot, 'styles/openpro.css'),
    'utf-8'
  );

  assert.match(
    openproCss,
    /\.OsPanierPopIn\.PopInAvant15\.Prechargement\s*\{[^}]*display:\s*none\s*!important/u
  );
  assert.match(
    openproCss,
    /\.OsPanierPopIn\.PopInAvant15:not\(\.os-overlay\)\s*\{[^}]*max-width:\s*100vw\s*!important/u
  );
});

test('openpro.css covers modern supplements DOM, hides .Masque nodes, and avoids duplicate empty-day operators', () => {
  const openproCss = readFileSync(
    path.join(srcRoot, 'styles/openpro.css'),
    'utf-8'
  );

  assert.match(openproCss, /\.LigneSupplement\s*\{/u);
  assert.match(
    openproCss,
    /\.BlocSupplement\s+\.Masque[\s\S]*?display:\s*none\s*!important/u
  );
  assert.match(
    openproCss,
    /\.OperateurJours:has\(\+\s*\.NbJours:empty\)[\s\S]*?display:\s*none\s*!important/u
  );
  assert.match(
    openproCss,
    /body\s+\.OsPanierPopIn\.PopInAvant15\.Lock\s+\.close\s*\{/u
  );
});

test('openpro.css localizes generated supplement labels for both FR and EN', () => {
  const openproCss = readFileSync(
    path.join(srcRoot, 'styles/openpro.css'),
    'utf-8'
  );

  for (const label of [
    "'Obligatoire'",
    "'En option'",
    "'Sous-total suppléments'",
    "'Total du séjour'",
    "'Mandatory'",
    "'Optional'",
    "'Supplements subtotal'",
    "'Stay total'",
  ]) {
    assert.ok(
      openproCss.includes(label),
      `openpro.css should define localized label ${label}`
    );
  }

  assert.match(openproCss, /html\[lang='en'\]\s+\.OsPanierPopIn/u);
  assert.match(openproCss, /\.OsPanierPopIn\.oslangue-uk/u);
});

test('openpro.css neutralizes .Attente select GIF leaks, disables both prev/next etat0 arrows, and aligns mobile breakpoint with globals.css', () => {
  const openproCss = readFileSync(
    path.join(srcRoot, 'styles/openpro.css'),
    'utf-8'
  );
  const globalsCss = readFileSync(
    path.join(srcRoot, 'styles/globals.css'),
    'utf-8'
  );

  assert.match(globalsCss, /--breakpoint-md:\s*810px;/u);
  assert.match(openproCss, /@media\s*\(max-width:\s*809px\)/u);
  assert.doesNotMatch(openproCss, /@media\s*\(max-width:\s*767px\)/u);

  assert.match(
    openproCss,
    /\.OsWrapSelect\.attente[\s\S]*?background-image:\s*none\s*!important/u
  );
  assert.match(
    openproCss,
    /\.OsWrapSelect\.attente\s+select[\s\S]*?visibility:\s*visible\s*!important/u
  );
  assert.match(openproCss, /\.PlanningMoisPrec\.etat0/u);
  assert.match(openproCss, /\.PlanningMoisSuiv\.etat0/u);
  assert.match(
    openproCss,
    /\.BtnReserver\.BtnReserverExemple\s*\{[^}]*pointer-events:\s*none\s*!important/u
  );
});

const createFakeLinkNode = (href) => ({
  getAttribute: (name) => (name === 'href' ? href : null),
  nodeType: 1,
  tagName: 'LINK',
});

const createFakeDomNodeCtor = (appended, inserted) => ({
  prototype: {
    appendChild(node) {
      appended.push(node);

      return node;
    },
    insertBefore(node) {
      inserted.push(node);

      return node;
    },
  },
});

test('BaseLayout vendor CSS guard blocks OpenPro theme links while allowing app stylesheets', () => {
  const layoutSource = readFileSync(
    path.join(srcRoot, 'layouts/BaseLayout.astro'),
    'utf-8'
  );
  const guardPattern =
    /const openProVendorCssGuardScript = `(?<script>[\s\S]*?)`;/u;
  const match = guardPattern.exec(layoutSource);
  assert.ok(
    match?.groups?.script,
    'BaseLayout.astro should define openProVendorCssGuardScript'
  );

  const appended = [];
  const inserted = [];
  const fakeDomNode = createFakeDomNodeCtor(appended, inserted);

  const sandbox = {
    Node: fakeDomNode,
    URL,
    window: { location: { href: 'https://leclosdupetitsaintthomas.com/book' } },
  };
  const guardCode = match.groups.script.replaceAll(String.raw`\\`, '\\');
  runInNewContext(guardCode, sandbox);

  const target = {};
  const vendorThemeLink = createFakeLinkNode(
    'https://gadget.open-system.fr/widgets/themes/mbp-v2/api.min.css'
  );
  const loopbackWidgetLink = createFakeLinkNode(
    'http://127.0.0.1:8080/widgets/custom.css'
  );
  const appLink = createFakeLinkNode('/_astro/BaseLayout.ByTc9cbB.css');

  const callAppend = fakeDomNode.prototype['appendChild'];
  const callInsert = fakeDomNode.prototype['insertBefore'];

  callAppend.call(target, vendorThemeLink);
  callInsert.call(target, loopbackWidgetLink, null);
  callAppend.call(target, appLink);
  callInsert.call(target, appLink, null);

  assert.equal(appended.length, 1);
  assert.equal(appended[0], appLink);
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0], appLink);
});

test('openpro.css pins explicit overlay z-indices and mobile scrollbar clearance', () => {
  const openproCss = readFileSync(
    path.join(srcRoot, 'styles/openpro.css'),
    'utf-8'
  );

  assert.match(
    openproCss,
    /\.os-overlay-mask\s*\{[^}]*z-index:\s*9998\s*!important/u
  );
  assert.match(
    openproCss,
    /\.OsPanierPopIn\.os-overlay:not\(\.OverlayPlusInfo\)[\s\S]*?z-index:\s*9999\s*!important/u
  );
  assert.match(
    openproCss,
    /\.OsPanierPopIn\.OverlayPlusInfo[\s\S]*?z-index:\s*10001\s*!important/u
  );
  assert.match(
    openproCss,
    /&\s*\.BlocSupplement\s*\{[^}]*scrollbar-gutter:\s*stable\s*!important[^}]*padding:\s*4px\s+12px\s+4px\s+0\s*!important/u
  );
  assert.match(
    openproCss,
    /@media\s*\(max-width:\s*809px\)[\s\S]*?\.OsPanierPopIn\s+\.BlocSupplement\s*\{[^}]*padding:\s*4px\s+14px\s+4px\s+0\s*!important/u
  );
  assert.match(
    openproCss,
    /html\[lang='en'\]\s+\.OsPanierPopIn:not\(\.oslangue-fr\)/u
  );
});

const createMemoryStorage = () => {
  const store = new Map();

  return {
    getItem: (key) => store.get(key) ?? null,
    removeItem: (key) => store.delete(key),
    setItem: (key, value) => store.set(key, String(value)),
  };
};

test('OpenProEmbed reloads once on stale View Transition return or locale change without looping', async () => {
  const storage = createMemoryStorage();
  let reloads = 0;

  const staleRun = loadPollingEffect(
    { childNodes: [], dataset: {} },
    undefined,
    { langue: 'fr' },
    {
      __lpstOpenProStale: true,
      location: {
        href: 'https://leclosdupetitsaintthomas.com/book',
        reload: () => {
          reloads += 1;
        },
      },
      sessionStorage: storage,
    }
  );

  staleRun.effects[0]();
  await Promise.resolve();
  assert.equal(reloads, 1);

  // Guard blocks an immediate second reload for the same URL.
  staleRun.effects[0]();
  await Promise.resolve();
  assert.equal(reloads, 1);

  // Locale change (/book -> /en/book) triggers a clean reload on the new URL.
  const localeSwitchRun = loadPollingEffect(
    { childNodes: [], dataset: {} },
    undefined,
    { langue: 'uk' },
    {
      __lpstOpenProLangue: 'fr',
      location: {
        href: 'https://leclosdupetitsaintthomas.com/en/book',
        reload: () => {
          reloads += 1;
        },
      },
      sessionStorage: storage,
    }
  );

  localeSwitchRun.effects[0]();
  await Promise.resolve();
  assert.equal(reloads, 2);

  // Same-page tab switch (same locale, not stale) must NOT reload.
  const tabSwitchRun = loadPollingEffect(
    { childNodes: [], dataset: {} },
    undefined,
    { langue: 'fr', ui: 'OSMB-131925-2' },
    {
      __lpstOpenProLangue: 'fr',
      location: {
        href: 'https://leclosdupetitsaintthomas.com/book',
        reload: () => {
          reloads += 1;
        },
      },
      sessionStorage: storage,
    }
  );

  const cleanup = tabSwitchRun.effects[0]();
  await Promise.resolve();
  assert.equal(reloads, 2);
  cleanup();
});

test('BaseLayout progressive reveal arming clears pending state if motion runtime fails to load', () => {
  const layoutSource = readFileSync(
    path.join(srcRoot, 'layouts/BaseLayout.astro'),
    'utf-8'
  );
  const globalsCss = readFileSync(
    path.join(srcRoot, 'styles/globals.css'),
    'utf-8'
  );

  assert.match(
    globalsCss,
    /html\[data-motion-reveal\]\s+\[data-reveal='fade'\]/u
  );

  const match = /const motionRevealArmScript = `(?<script>[\s\S]*?)`;/u.exec(
    layoutSource
  );
  assert.ok(
    match?.groups?.script,
    'BaseLayout.astro should define motionRevealArmScript'
  );

  const timers = [];
  const root = { dataset: {} };
  const sandbox = {
    clearTimeout: () => {
      // No-op in unit sandbox.
    },
    document: { documentElement: root },
    setTimeout: (fn, delay) => {
      timers.push({ delay, fn });

      return timers.length;
    },
    window: {
      matchMedia: () => ({ matches: false }),
    },
  };

  runInNewContext(match.groups.script, sandbox);
  assert.equal(root.dataset.motionReveal, 'pending');
  assert.equal(timers.length, 1);
  assert.equal(timers[0].delay, 1500);

  // If the external motion JS fails to load, the fail-safe timer clears the gate.
  timers[0].fn();
  assert.equal(root.dataset.motionReveal, undefined);
});
