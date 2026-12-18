import { defineMiddleware } from 'astro:middleware';
import { runWebMiddleware } from 'lpst-web-server';

import { resolveRestaurantMarkdown } from '@/lib/markdown';
import { RESTAURANT_REDIRECTS } from '@/server/redirects';
import { RESTAURANT_DEFAULTS } from '@/server/runtime';

export const RESTAURANT_CANONICAL = {
  aliasHosts: [
    'www.lepetitsaintthomas.com',
    'restaurant-petit-st-thomas.com',
    'www.restaurant-petit-st-thomas.com',
  ],
  origin: RESTAURANT_DEFAULTS.siteUrl,
} as const;

export const RESTAURANT_MARKDOWN = {
  llmsTxtUrl: `${RESTAURANT_DEFAULTS.siteUrl}/llms.txt`,
  resolve: resolveRestaurantMarkdown,
} as const;

export const onRequest = defineMiddleware((context, next) => {
  if (context.isPrerendered) {
    return next();
  }

  return runWebMiddleware({
    appName: RESTAURANT_DEFAULTS.appName,
    canonical: RESTAURANT_CANONICAL,
    markdown: RESTAURANT_MARKDOWN,
    next,
    redirects: RESTAURANT_REDIRECTS,
    request: context.request,
  });
});
