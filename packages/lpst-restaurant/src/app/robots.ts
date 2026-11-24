import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/config/site';

// Generated robots.txt — keeps the host and sitemap URL in sync with SITE_URL
// across environments. The admin backoffice lives at
// admin.lepetitsaintthomas.com (packages/lpst-admin); /admin here is only a
// permanent redirect (see next.config.js), so nothing needs crawl-blocking.
const robots = (): MetadataRoute.Robots => ({
  host: SITE_URL,
  rules: {
    allow: '/',
    userAgent: '*',
  },
  sitemap: `${SITE_URL}/sitemap.xml`,
});

export default robots;
