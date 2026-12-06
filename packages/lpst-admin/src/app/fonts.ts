// Self-hosted Google Fonts via next/font: build-time download (no runtime
// request to Google), automatic unicode-range subsetting, <link rel="preload">
// for the display font, and size-adjust fallback metrics to cut CLS. Replaces
// the hand-maintained @font-face block that used to live in fonts.css.
//
// Each family is exposed as its own CSS variable (--font-goudy-loaded /
// --font-barlow-loaded) which the Tailwind tokens in globals.css reference. The
// distinct name avoids a same-element collision with the @theme --font-goudy /
// --font-barlow keys. Weights are limited to the ones actually used
// (Barlow 300/400/500/600/700; Goudy italic 400 only).
import { Barlow, Sorts_Mill_Goudy } from 'next/font/google';

// Editorial display face — the hero wordmark and all headings. Ships italic-400
// only, matching the legacy site. Preloaded (it's above the fold).
export const goudy = Sorts_Mill_Goudy({
  display: 'swap',
  style: 'italic',
  subsets: ['latin', 'latin-ext'],
  variable: '--font-goudy-loaded',
  weight: '400',
});

// Body face. preload:false avoids emitting a preload link per weight; swap +
// fallback metrics keep it smooth without competing with the LCP for bandwidth.
export const barlow = Barlow({
  display: 'swap',
  preload: false,
  subsets: ['latin', 'latin-ext'],
  variable: '--font-barlow-loaded',
  weight: ['300', '400', '500', '600', '700'],
});
