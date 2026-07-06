import type { Metadata, Viewport } from "next";
import { getLocale } from "next-intl/server";
import { goudy, barlow } from "./fonts";
import "./globals.css";
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_TITLE,
  DEFAULT_DESCRIPTION,
} from "@/config/site";
import { DEFAULT_OG_IMAGE_META } from "@/config/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: `%s — ${SITE_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  verification: {
    // Google Search Console site verification (meta-tag method).
    google: "tMoMoIv-9Yo1sw2thaLfsx2xDTpiB5sT8v0CavN6l_8",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
  },
  formatDetection: { telephone: true, address: true },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE_META],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE_META],
  },
};

export const viewport: Viewport = {
  // Brand rust (matches the PWA manifest theme_color and the brand charter).
  themeColor: "#c25e1c",
  colorScheme: "light",
};

// Root layout: just the document shell. `lang` follows the active locale (set by
// the next-intl middleware; falls back to the default locale for /admin). The
// public marketing chrome lives in app/[locale]/(site)/layout.tsx; the admin
// shell in app/admin/layout.tsx.
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${goudy.variable} ${barlow.variable}`}>
      {/* Kill the translucent blue tap-highlight mobile browsers paint on tap.
          Set inline + inherited so it covers every button/link; doing it in CSS
          fails because Lightning CSS strips the non-standard property. */}
      <body
        className="app-shell"
        style={{ WebkitTapHighlightColor: "transparent" }}
      >
        {children}
      </body>
    </html>
  );
}
