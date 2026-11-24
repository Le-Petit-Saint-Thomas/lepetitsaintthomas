import type { MetadataRoute } from 'next';

// The backoffice must never be crawled (every page is also noindex'd via the
// root layout metadata).
const robots = (): MetadataRoute.Robots => ({
  rules: {
    disallow: '/',
    userAgent: '*',
  },
});

export default robots;
