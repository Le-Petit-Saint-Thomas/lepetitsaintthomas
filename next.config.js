/* eslint-disable @typescript-eslint/no-require-imports */
const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Allow dev resources (HMR, etc.) to be requested from any host on the
  // local 192.168.1.0/24 subnet (e.g. phones/other devices on the LAN).
  allowedDevOrigins: ['192.168.1.*'],
  sassOptions: {
    includePaths: [path.join(__dirname, 'src/styles')],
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
