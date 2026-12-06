import type { MetadataRoute } from 'next';

const robots = (): MetadataRoute.Robots => ({
  rules: { allow: '/', userAgent: '*' },
  sitemap: 'https://leclosdupetitsaintthomas.com/sitemap.xml',
});

export default robots;
