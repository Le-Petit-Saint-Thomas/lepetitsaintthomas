import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  // Allow any host on the local network to load dev resources (e.g. phone testing over Wi-Fi)
  allowedDevOrigins: ['192.168.1.*'],
  // Hide the dev indicator overlay (also avoids a devtools pointer-capture bug)
  devIndicators: false,
  output: 'standalone',
};

export default withNextIntl(nextConfig);
