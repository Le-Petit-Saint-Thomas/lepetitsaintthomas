/* eslint-disable @typescript-eslint/no-var-requires */
const fs = require('fs');
const path = require('path');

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
};

module.exports = nextConfig;
