import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The production image runs the traced standalone server.
  output: 'standalone',
  // Allow dev resources (HMR, etc.) to be requested from any host on the
  // local 192.168.1.0/24 subnet (e.g. phones/other devices on the LAN).
  allowedDevOrigins: ['192.168.1.*'],
  images: {
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        hostname: 'lh3.googleusercontent.com',
        protocol: 'https',
      },
    ],
  },
  reactStrictMode: true,
  sassOptions: {
    includePaths: [fileURLToPath(new URL('src/styles', import.meta.url))],
  },
  // Workspace libs ship raw TypeScript; Next transpiles them into the build.
  transpilePackages: ['lpst-api-hooks', 'lpst-ui'],
};

export default nextConfig;
