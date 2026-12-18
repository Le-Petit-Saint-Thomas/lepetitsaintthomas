import { defineMiddleware } from 'astro:middleware';
import { runWebMiddleware } from 'lpst-web-server';

import { resolveHousingMarkdown } from '@/lib/markdown';
import { HOUSING_REDIRECTS } from '@/server/redirects';
import { HOUSING_DEFAULTS } from '@/server/runtime';

export const HOUSING_CANONICAL = {
  aliasHosts: ['www.leclosdupetitsaintthomas.com'],
  origin: HOUSING_DEFAULTS.siteUrl,
} as const;

export const HOUSING_MARKDOWN = {
  llmsTxtUrl: `${HOUSING_DEFAULTS.siteUrl}/llms.txt`,
  resolve: resolveHousingMarkdown,
} as const;

export const onRequest = defineMiddleware((context, next) => {
  if (context.isPrerendered) {
    return next();
  }

  return runWebMiddleware({
    appName: HOUSING_DEFAULTS.appName,
    canonical: HOUSING_CANONICAL,
    markdown: HOUSING_MARKDOWN,
    next,
    redirects: HOUSING_REDIRECTS,
    request: context.request,
  });
});
