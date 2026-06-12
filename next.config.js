/* eslint-disable @typescript-eslint/no-require-imports */
const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Allow dev resources (HMR, etc.) to be requested from any host on the
  // local 192.168.1.0/24 subnet (e.g. phones/other devices on the LAN).
  allowedDevOrigins: ['192.168.1.*'],
  sassOptions: {
    includePaths: [path.join(__dirname, 'styles')],
  },
  /**
   * @see {@link https://github.com/vercel/next.js/issues/62472}
   */
  transpilePackages: [
    'antd',
    '@ant-design',
    'rc-util',
    'rc-pagination',
    'rc-picker',
    'rc-notification',
    'rc-tooltip',
    'rc-tree',
    'rc-table',
  ],
};

// Wrap with the bundle analyzer (already a devDependency). Run `npm run analyze`
// (ANALYZE=true) to open the treemap of client/server bundles.
const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE === 'true',
});

module.exports = withBundleAnalyzer(nextConfig);
