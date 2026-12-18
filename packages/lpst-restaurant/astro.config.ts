import { randomUUID } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import type { AstroUserConfig } from 'astro';
import {
  defineConfig,
  fontProviders,
  passthroughImageService,
} from 'astro/config';
import { Option, Schema } from 'effect';

const require = createRequire(import.meta.url);

const decodePackageVersion = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ version: Schema.String }))
);

const readPdfJsVersion = (packageJsonPath: string): string =>
  Option.match(decodePackageVersion(readFileSync(packageJsonPath, 'utf-8')), {
    onNone: () => 'unknown',
    onSome: ({ version }) => version,
  });

export const syncPdfJsViewerAssets = (packageRoot: string): void => {
  const pdfjsPackagePath = require.resolve('pdfjs-dist/package.json');
  const pdfjsVersion = readPdfJsVersion(pdfjsPackagePath);
  const pdfjsDistDir = path.dirname(pdfjsPackagePath);
  const publicDir = path.join(packageRoot, 'public');

  for (const assetDir of ['cmaps', 'standard_fonts']) {
    const sourceDir = path.join(pdfjsDistDir, assetDir);
    const destination = path.join(publicDir, assetDir);
    const stampFile = path.join(destination, '.pdfjs-version');

    if (
      existsSync(stampFile) &&
      readFileSync(stampFile, 'utf-8') === pdfjsVersion
    ) {
      continue;
    }

    mkdirSync(destination, { recursive: true });

    const suffix = `${String(process.pid)}-${randomUUID()}`;

    for (const entry of readdirSync(sourceDir)) {
      const target = path.join(destination, entry);
      const tmp = `${target}.${suffix}.tmp`;

      copyFileSync(path.join(sourceDir, entry), tmp);
      renameSync(tmp, target);
    }

    const stampTmp = `${stampFile}.${suffix}.tmp`;

    writeFileSync(stampTmp, pdfjsVersion);
    renameSync(stampTmp, stampFile);
  }
};

// Keep pdfjs-dist's cmaps and standard fonts in public/ so the viewer's
// /cmaps/ and /standard_fonts/ requests never 404 in dev or Worker builds.
syncPdfJsViewerAssets(import.meta.dirname);

export const PDFJS_LEGACY_ALIASES = {
  'pdfjs-dist': 'pdfjs-dist/legacy/build/pdf.mjs',
  'pdfjs-dist/web/pdf_viewer.mjs': 'pdfjs-dist/legacy/web/pdf_viewer.mjs',
} as const satisfies Readonly<Record<string, string>>;

// `@alchemy.run/cloudflare` (`Cloudflare.Website.Astro`) sets
// `ALCHEMY_ASTRO_BUILD=1` in the build/dev env and injects its own wrangler-free
// Cloudflare adapter; local `astro` commands use `@astrojs/cloudflare`.
const includeAdapter = process.env['ALCHEMY_ASTRO_BUILD'] !== '1';

const baseConfig: AstroUserConfig = {
  fonts: [
    {
      cssVariable: '--font-goudy-loaded',
      display: 'swap',
      fallbacks: ['Georgia', 'serif'],
      name: 'Sorts Mill Goudy',
      provider: fontProviders.google(),
      styles: ['italic'],
      subsets: ['latin', 'latin-ext'],
      weights: [400],
    },
    {
      cssVariable: '--font-barlow-loaded',
      display: 'swap',
      fallbacks: ['ui-sans-serif', 'system-ui', 'sans-serif'],
      name: 'Barlow',
      provider: fontProviders.google(),
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      weights: [300, 400, 500, 600, 700],
    },
  ],
  image: {
    service: passthroughImageService(),
  },
  integrations: [react()],
  output: 'server',
  session: false,
  site: 'https://lepetitsaintthomas.com',
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: [
        {
          find: /^pdfjs-dist$/u,
          replacement: PDFJS_LEGACY_ALIASES['pdfjs-dist'],
        },
        {
          find: /^pdfjs-dist\/web\/pdf_viewer\.mjs$/u,
          replacement: PDFJS_LEGACY_ALIASES['pdfjs-dist/web/pdf_viewer.mjs'],
        },
      ],
    },
  },
};

export default defineConfig(
  includeAdapter
    ? {
        ...baseConfig,
        adapter: cloudflare({
          imageService: 'passthrough',
          // Prerender static text routes (/llms.txt, /llms-full.txt) in-process so
          // `bun --bun astro build` runs without spawning miniflare/workerd (which
          // hangs under Bun's runtime) and without depending on ambient `node`.
          prerenderEnvironment: 'node',
        }),
      }
    : baseConfig
);
