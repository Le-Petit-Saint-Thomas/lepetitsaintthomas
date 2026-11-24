import type { MetadataRoute } from 'next';

import { SITE_NAME, DEFAULT_DESCRIPTION } from '@/config/site';

// Web app manifest (served at /manifest.webmanifest, linked from the root
// layout). Uses the existing favicon + brand logo so no new raster assets are
// needed; SVG icons cover any size on modern browsers.
const manifest = (): MetadataRoute.Manifest => ({
  background_color: '#ffffff',
  description: DEFAULT_DESCRIPTION,
  display: 'standalone',
  icons: [
    {
      sizes: '48x48',
      src: '/favicon.ico',
      type: 'image/x-icon',
    },
    {
      purpose: 'any',
      sizes: 'any',
      src: '/logos/logo-orange.svg',
      type: 'image/svg+xml',
    },
  ],
  lang: 'fr',
  name: SITE_NAME,
  short_name: 'Petit St Thomas',
  start_url: '/',
  theme_color: '#c25e1c',
});

export default manifest;
