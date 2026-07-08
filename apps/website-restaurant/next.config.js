/* eslint-disable @typescript-eslint/no-require-imports */

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Allow dev resources (HMR, etc.) to be requested from any host on the
  // local 192.168.1.0/24 subnet (e.g. phones/other devices on the LAN).
  allowedDevOrigins: ['192.168.1.*'],
  // Workspace libs ship raw TypeScript; Next transpiles them into the build.
  transpilePackages: ['@lpst/api-hooks', '@lpst/shared-ui'],
  images: {
    // Serve modern formats first; AVIF is ~30% smaller than WebP and both
    // fall back to the source for unsupported browsers.
    formats: ['image/avif', 'image/webp'],
    // None of our slots render wider than ~2048px, so drop the 3840 variant
    // the optimizer would otherwise generate and reference in srcset.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
  },
  // The admin backoffice moved to apps/website-admin, served on its own
  // subdomain. Redirects run before the next-intl middleware (proxy.ts), so
  // /admin never gets locale-prefixed. Query strings are preserved, which the
  // backend's OAuth callback redirect (…/admin?error=…) relies on.
  async redirects() {
    return [
      {
        source: '/admin',
        destination: 'https://admin.lepetitsaintthomas.com/',
        permanent: true,
      },
      {
        source: '/admin/:path*',
        destination: 'https://admin.lepetitsaintthomas.com/:path*',
        permanent: true,
      },
    ];
  },
};

// Wrap with the bundle analyzer (already a devDependency). Run `npm run analyze`
// (ANALYZE=true) to open the treemap of client/server bundles.
const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE === 'true',
});

// next-intl: points at the request config that assembles per-locale messages.
const withNextIntl = require('next-intl/plugin')('./src/i18n/request.ts');

module.exports = withNextIntl(withBundleAnalyzer(nextConfig));
