import { cpSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import bundleAnalyzer from '@next/bundle-analyzer';
import createNextIntlPlugin from 'next-intl/plugin';

// Keep pdfjs-dist's cmaps and standard fonts in public/ so the viewer's
// /cmaps/ and /standard_fonts/ requests never 404 in dev or Docker builds.
const require = createRequire(import.meta.url);
const pdfjsDistDir = path.dirname(require.resolve('pdfjs-dist/package.json'));
const publicDir = path.join(import.meta.dirname, 'public');

for (const assetDir of ['cmaps', 'standard_fonts']) {
  const destination = path.join(publicDir, assetDir);
  mkdirSync(destination, { recursive: true });
  cpSync(path.join(pdfjsDistDir, assetDir), destination, {
    force: true,
    recursive: true,
  });
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The production image runs the traced standalone server.
  output: 'standalone',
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
  // The admin backoffice moved to packages/lpst-admin, served on its own
  // subdomain. Redirects run before the next-intl middleware (proxy.ts), so
  // /admin never gets locale-prefixed. Query strings are preserved, which the
  // backend's OAuth callback redirect (…/admin?error=…) relies on.
  // Accommodation moved to the dedicated sister domain leclosdupetitsaintthomas.com;
  // /housing and /en/housing return HTTP 301 so legacy backlinks transfer equity.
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
      {
        destination: 'https://leclosdupetitsaintthomas.com/',
        source: '/housing',
        statusCode: 301,
      },
      {
        destination: 'https://leclosdupetitsaintthomas.com/en',
        source: '/en/housing',
        statusCode: 301,
      },
    ]);
  },
  // Workspace libs ship raw TypeScript; Next transpiles them into the build.
  transpilePackages: ['lpst-api-hooks', 'lpst-ui'],
  // Route react-pdf's pdfjs-dist imports through the legacy (polyfilled) build
  // so browsers without ES2026 Math.sumPrecise / Map.prototype.getOrInsertComputed
  // (Chrome/Edge < 147, Safari < 26.2, Firefox < 144) render embedded fonts and
  // load PDFs cleanly.
  turbopack: {
    resolveAlias: {
      'pdfjs-dist': 'pdfjs-dist/legacy/build/pdf.mjs',
      'pdfjs-dist/web/pdf_viewer.mjs': 'pdfjs-dist/legacy/web/pdf_viewer.mjs',
    },
  },
  webpack(config) {
    config.resolve ??= {};
    config.resolve.alias = {
      ...config.resolve.alias,
      'pdfjs-dist$': 'pdfjs-dist/legacy/build/pdf.mjs',
      'pdfjs-dist/web/pdf_viewer.mjs$': 'pdfjs-dist/legacy/web/pdf_viewer.mjs',
    };

    return config;
  },
};

// Wrap with the bundle analyzer (already a devDependency). Run `npm run analyze`
// (ANALYZE=true) to open the treemap of client/server bundles.
const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

// next-intl: points at the request config that assembles per-locale messages.
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(withBundleAnalyzer(nextConfig));
