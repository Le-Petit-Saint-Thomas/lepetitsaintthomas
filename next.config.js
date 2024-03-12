/* eslint-disable @typescript-eslint/no-var-requires */
const fs = require('fs');
const path = require('path');
const { PHASE_DEVELOPMENT_SERVER } = require('next/constants')

function getAllPackageNames() {
  const nodeModulesPath = path.join(process.cwd(), 'node_modules');
  const files = fs.readdirSync(nodeModulesPath, { withFileTypes: true });

  const packageNames = files
    .filter((dirent) => dirent.isDirectory() && dirent.name !== 'pdfjs-dist')
    .map((dirent) => dirent.name)

  return packageNames;
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  sassOptions: {
    includePaths: [path.join(__dirname, 'styles')],
  },
  // Transpile all packages except pdfjs-dist (which is already transpiled)
  transpilePackages: getAllPackageNames(),
  publicRuntimeConfig: {
    apiUrl: PHASE_DEVELOPMENT_SERVER ? 'http://localhost:4000/' : 'https://ec2-18-171-248-165.eu-west-2.compute.amazonaws.com:4000/',
  },
};

module.exports = nextConfig;
