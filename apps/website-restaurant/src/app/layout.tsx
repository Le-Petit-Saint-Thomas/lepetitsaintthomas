import type { Metadata, Viewport } from 'next';
import { getLocale } from 'next-intl/server';

import { DEFAULT_OG_IMAGE_META } from '@/config/seo';

import './globals.css';
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_TITLE,
  DEFAULT_DESCRIPTION,
} from '@/config/site';

import { goudy, barlow, barlowWeights, barlowBold } from './fonts';

export const metadata: Metadata = {
  applicationName: SITE_NAME,
  description: DEFAULT_DESCRIPTION,
  formatDetection: { address: true, telephone: true },
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon.ico',
  },
  manifest: '/manifest.webmanifest',
  metadataBase: new URL(SITE_URL),
  openGraph: {
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE_META],
    locale: 'fr_FR',
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    type: 'website',
  },
  title: {
    default: DEFAULT_TITLE,
    template: `%s — ${SITE_NAME}`,
  },
  twitter: {
    card: 'summary_large_image',
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE_META],
    title: DEFAULT_TITLE,
  },
  verification: {
    // Google Search Console site verification (meta-tag method).
    google: 'tMoMoIv-9Yo1sw2thaLfsx2xDTpiB5sT8v0CavN6l_8',
  },
};

export const viewport: Viewport = {
  colorScheme: 'light',
  // Brand rust (matches the PWA manifest theme_color and the brand charter).
  themeColor: '#c25e1c',
};

// Root layout: just the document shell. `lang` follows the active locale (set
// by the next-intl middleware). The public marketing chrome lives in
// app/[locale]/(site)/layout.tsx; the admin backoffice moved to
// apps/website-admin (admin.lepetitsaintthomas.com).
const RootLayout = async ({ children }: { children: React.ReactNode }) => {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${goudy.variable} ${barlow.variable} ${barlowWeights.variable} ${barlowBold.variable}`}
    >
      {/* Kill the translucent blue tap-highlight mobile browsers paint on tap.
          Set inline + inherited so it covers every button/link; doing it in CSS
          fails because Lightning CSS strips the non-standard property. */}
      <body
        className="app-shell"
        style={{ WebkitTapHighlightColor: 'transparent' }}
      >
        {children}
      </body>
    </html>
  );
};
export default RootLayout;
