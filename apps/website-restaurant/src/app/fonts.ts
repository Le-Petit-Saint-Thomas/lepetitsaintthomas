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
  subsets: ['latin'],
  variable: '--font-goudy-loaded',
  weight: '400',
});

// Light body text renders the announcement, which can be the mobile LCP.
// The visible control/announcement weights are also preloaded below, avoiding
// a CSS → font waterfall and swaps after the first paint. Bold stays on demand.
export const barlow = Barlow({
  display: 'swap',
  preload: true,
  subsets: ['latin'],
  variable: '--font-barlow-loaded',
  weight: '300',
});

export const barlowWeights = Barlow({
  display: 'swap',
  preload: true,
  subsets: ['latin'],
  variable: '--font-barlow-weights-loaded',
  weight: ['400', '500', '600'],
});

export const barlowBold = Barlow({
  display: 'swap',
  preload: false,
  subsets: ['latin'],
  variable: '--font-barlow-bold-loaded',
  weight: '700',
});
