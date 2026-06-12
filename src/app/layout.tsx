import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import "./globals.css";
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_TITLE,
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
} from "@/config/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: `%s — ${SITE_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [{ url: DEFAULT_OG_IMAGE }],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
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
    <html lang={locale}>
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
