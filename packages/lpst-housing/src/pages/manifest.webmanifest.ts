import type { APIRoute } from 'astro';

import { getTranslations } from '@/i18n/catalog';
import { SITE_NAME } from '@/lib/seo';

export const GET: APIRoute = () => {
  const metaT = getTranslations('fr', 'meta');

  return Response.json(
    {
      background_color: '#f5f3ee',
      description: metaT('description'),
      display: 'standalone',
      icons: [
        { sizes: '48x48', src: '/favicon.ico', type: 'image/x-icon' },
        { sizes: '512x512', src: '/icon.png', type: 'image/png' },
        { sizes: '180x180', src: '/apple-icon.png', type: 'image/png' },
      ],
      lang: 'fr',
      name: SITE_NAME,
      short_name: 'Le Clos',
      start_url: '/',
      theme_color: '#f5f3ee',
    },
    {
      headers: {
        'Cache-Control':
          'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400',
        'Content-Type': 'application/manifest+json; charset=utf-8',
      },
      status: 200,
    }
  );
};
