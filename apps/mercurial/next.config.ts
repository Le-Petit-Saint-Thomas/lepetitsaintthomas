import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import { findMonorepoRoot } from "./lib/find-monorepo-root";

function nextConfigDirectory(): string {
  if (typeof __dirname === "string") {
    return __dirname;
  }
  return path.dirname(fileURLToPath(import.meta.url));
}

const monorepoRoot = findMonorepoRoot(nextConfigDirectory());

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
  output: "standalone",
  outputFileTracingRoot: monorepoRoot,
  transpilePackages: ["@lpst/mercurial-auth", "@lpst/mercurial-database", "@lpst/mercurial-design-system"],
  serverExternalPackages: ["@aws-sdk/client-s3", "unpdf", "pdfjs-dist", "@napi-rs/canvas"],
  // The PDF child resolves these at runtime. Native canvas packages are direct
  // optional dependencies so their traced application paths remain resolvable
  // after deployment, without relying on pnpm's private store layout.
  outputFileTracingIncludes: {
    "/api/**": [
      "./node_modules/unpdf/**/*",
      "./node_modules/pdfjs-dist/**/*",
      "./node_modules/@napi-rs/canvas/**/*",
      "./node_modules/@napi-rs/canvas-*/**/*",
    ],
  },
  turbopack: {
    root: monorepoRoot,
  },
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/icon" }];
  },
};

export default nextConfig;
