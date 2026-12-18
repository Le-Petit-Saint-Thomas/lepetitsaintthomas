import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import type { AstroUserConfig } from 'astro';
import {
  defineConfig,
  fontProviders,
  passthroughImageService,
} from 'astro/config';

// `@alchemy.run/cloudflare` (`Cloudflare.Website.Astro`) sets
// `ALCHEMY_ASTRO_BUILD=1` in the build/dev env and injects its own wrangler-free
// Cloudflare adapter; local `astro` commands use `@astrojs/cloudflare`.
const includeAdapter = process.env['ALCHEMY_ASTRO_BUILD'] !== '1';

const baseConfig: AstroUserConfig = {
  fonts: [
    {
      cssVariable: '--font-instrument-serif',
      display: 'swap',
      fallbacks: ['Times New Roman', 'serif'],
      name: 'Instrument Serif',
      provider: fontProviders.google(),
      styles: ['normal', 'italic'],
      subsets: ['latin'],
      weights: [400],
    },
  ],
  image: {
    service: passthroughImageService(),
  },
  integrations: [react()],
  output: 'server',
  session: false,
  site: 'https://leclosdupetitsaintthomas.com',
  vite: {
    plugins: [tailwindcss()],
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
