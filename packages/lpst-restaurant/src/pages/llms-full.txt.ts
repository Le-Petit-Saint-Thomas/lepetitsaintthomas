import type { APIRoute } from 'astro';

import { renderLlmsFullTxt } from '@/lib/llms';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(renderLlmsFullTxt(), {
    headers: {
      'Cache-Control':
        'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
      'Content-Type': 'text/plain; charset=utf-8',
    },
    status: 200,
  });
