import type { RedirectRule } from 'lpst-web-server';

export const RESTAURANT_REDIRECTS: readonly RedirectRule[] = [
  {
    destination: 'https://admin.lepetitsaintthomas.com/',
    kind: 'exact',
    preserveQuery: true,
    source: '/admin',
    status: 308,
  },
  {
    destinationPrefix: 'https://admin.lepetitsaintthomas.com/',
    kind: 'prefix',
    preserveQuery: true,
    sourcePrefix: '/admin',
    status: 308,
  },
  {
    destination: 'https://leclosdupetitsaintthomas.com/',
    kind: 'exact',
    preserveQuery: true,
    source: '/housing',
    status: 301,
  },
  {
    destination: 'https://leclosdupetitsaintthomas.com/en',
    kind: 'exact',
    preserveQuery: true,
    source: '/en/housing',
    status: 301,
  },
  {
    destination: '/',
    kind: 'exact',
    preserveQuery: true,
    source: '/fr',
    status: 308,
  },
  {
    destinationPrefix: '/',
    kind: 'prefix',
    preserveQuery: true,
    sourcePrefix: '/fr',
    status: 308,
  },
];
