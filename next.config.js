/* eslint-disable @typescript-eslint/no-var-requires */
const path = require('path');
const { PHASE_DEVELOPMENT_SERVER } = require('next/constants')

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  sassOptions: {
    includePaths: [path.join(__dirname, 'styles')],
  },
  publicRuntimeConfig: {
    apiUrl: PHASE_DEVELOPMENT_SERVER ? 'http://localhost:4000/' : 'https://api.example.com',
  },
};

module.exports = nextConfig;
