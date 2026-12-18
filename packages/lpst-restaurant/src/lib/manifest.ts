import { DEFAULT_DESCRIPTION, SITE_NAME } from '@/config/site';

export const getWebManifest = () => ({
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
