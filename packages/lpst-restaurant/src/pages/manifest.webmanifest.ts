import type { APIRoute } from 'astro';

import { getWebManifest } from '@/lib/manifest';

export const GET: APIRoute = () =>
  new Response(JSON.stringify(getWebManifest(), null, 2), {
    headers: {
      'Cache-Control':
        'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400',
      'Content-Type': 'application/manifest+json; charset=utf-8',
    },
    status: 200,
  });
