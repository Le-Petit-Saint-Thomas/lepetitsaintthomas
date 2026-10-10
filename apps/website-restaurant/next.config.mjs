import createNextIntlPlugin from 'next-intl/plugin';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow dev resources (HMR, etc.) to be requested from any host on the
  // local 192.168.1.0/24 subnet (e.g. phones/other devices on the LAN).
  allowedDevOrigins: ['192.168.1.*'],
  images: {
    // None of our slots render wider than ~2048px, so drop the 3840 variant
    // the optimizer would otherwise generate and reference in srcset.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    // Serve modern formats first; AVIF is ~30% smaller than WebP and both
    // fall back to the source for unsupported browsers.
    formats: ['image/avif', 'image/webp'],
  },
  reactStrictMode: true,
  // The admin backoffice moved to apps/website-admin, served on its own
  // subdomain. Redirects run before the next-intl middleware (proxy.ts), so
  // /admin never gets locale-prefixed. Query strings are preserved, which the
  // backend's OAuth callback redirect (…/admin?error=…) relies on.
  redirects() {
    return Promise.resolve([
      {
        destination: 'https://admin.lepetitsaintthomas.com/',
        permanent: true,
        source: '/admin',
      },
      {
        destination: 'https://admin.lepetitsaintthomas.com/:path*',
        permanent: true,
        source: '/admin/:path*',
      },
    ]);
  },
  // Workspace libs ship raw TypeScript; Next transpiles them into the build.
  transpilePackages: ['@lpst/api-hooks', '@lpst/shared-ui'],
};

// Wrap with the bundle analyzer (already a devDependency). Run `npm run analyze`
// (ANALYZE=true) to open the treemap of client/server bundles.
let withBundleAnalyzer = (config) => config;
if (process.env.ANALYZE === 'true') {
  const { default: bundleAnalyzer } = await import('@next/bundle-analyzer');
  withBundleAnalyzer = bundleAnalyzer({ enabled: true });
}

// next-intl: points at the request config that assembles per-locale messages.
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(withBundleAnalyzer(nextConfig));
