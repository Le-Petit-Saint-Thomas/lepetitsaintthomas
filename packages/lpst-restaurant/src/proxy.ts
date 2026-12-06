import createMiddleware from 'next-intl/middleware';

import { routing } from './i18n/routing';

export default createMiddleware(routing);

export const config = {
  // Run on every path EXCEPT API routes, Next internals and any file with an
  // extension (images, fonts, etc.). /admin needs no exclusion anymore: the
  // permanent redirect to admin.lepetitsaintthomas.com in next.config.mjs is
  // applied before this middleware runs.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
