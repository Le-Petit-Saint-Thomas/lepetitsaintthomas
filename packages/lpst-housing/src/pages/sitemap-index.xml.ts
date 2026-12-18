import type { APIRoute } from 'astro';

import { renderSitemapIndexXml } from '@/lib/sitemap';

export const GET: APIRoute = () =>
  new Response(renderSitemapIndexXml(), {
    headers: {
      'Cache-Control':
        'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
      'Content-Type': 'application/xml; charset=utf-8',
    },
    status: 200,
  });
