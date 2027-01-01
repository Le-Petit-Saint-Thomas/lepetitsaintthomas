import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import {
  disableAnalytics,
  enableAnalytics,
  trackPageView,
} from '@/lib/analytics';

interface ScriptStub {
  async: boolean;
  src: string;
}

interface GlobalWindowLike {
  readonly dataLayer?: unknown[];
  readonly document?: {
    readonly head: { readonly append: (node: ScriptStub) => void };
    readonly title: string;
    readonly createElement: (tag: string) => ScriptStub;
  };
  readonly gtag?: (...args: unknown[]) => void;
  readonly location?: {
    readonly hostname: string;
    readonly href: string;
    readonly pathname: string;
    readonly search: string;
  };
  readonly __gaLoaded?: boolean;
  readonly __LPST_PUBLIC_CONFIG__?: {
    readonly gaId?: string;
  };
}

describe('analytics consent & View Transition page_view tracking', () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  let calls: unknown[][] = [];

  beforeEach(() => {
    calls = [];

    const doc = {
      cookie: '',
      createElement: () => ({ async: false, src: '' }),
      head: {
        append: () => {
          // No-op stub for gtag script injection.
        },
      },
      title: 'Book — Le Clos du Petit Saint Thomas',
    };

    const win: GlobalWindowLike = {
      __LPST_PUBLIC_CONFIG__: { gaId: 'G-TEST1234' },
      dataLayer: [],
      gtag: (...args: unknown[]) => {
        calls.push(args);
      },
      location: {
        hostname: 'leclosdupetitsaintthomas.com',
        href: 'https://leclosdupetitsaintthomas.com/en/book?ref=nav',
        pathname: '/en/book',
        search: '?ref=nav',
      },
    };

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: win,
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: doc,
    });
  });

  afterEach(() => {
    disableAnalytics();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: originalWindow,
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: originalDocument,
    });
  });

  test('does not fire page_view before consent, fires when consented, and stops after revocation', () => {
    trackPageView();
    expect(calls).toEqual([]);

    enableAnalytics();
    calls = [];

    trackPageView();
    expect(calls).toEqual([
      [
        'event',
        'page_view',
        {
          page_location: 'https://leclosdupetitsaintthomas.com/en/book?ref=nav',
          page_path: '/en/book?ref=nav',
          page_title: 'Book — Le Clos du Petit Saint Thomas',
        },
      ],
    ]);

    disableAnalytics();
    calls = [];

    trackPageView();
    expect(calls).toEqual([]);
  });
});
