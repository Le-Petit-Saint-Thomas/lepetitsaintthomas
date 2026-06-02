import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Instrument_Serif } from "next/font/google";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";
import { StructuredData } from "@/components/StructuredData";
import { siteLodgingJsonLd, websiteJsonLd } from "@/lib/structured-data";
import { routing, type Locale } from "@/i18n/routing";
import "../globals.css";

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  display: "swap",
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    metadataBase: new URL("https://leclosdupetitsaintthomas.com"),
    title: t("title"),
    description: t("description"),
    openGraph: {
      type: "website",
      siteName: "Le Clos du Petit Saint Thomas",
      locale: locale === "fr" ? "fr_FR" : "en_GB",
      url: locale === "fr" ? "/" : "/en",
      title: t("title"),
      description: t("description"),
      images: [{ url: "/photos/home/banner.jpg", alt: "Le Clos du Petit Saint Thomas" }],
    },
    twitter: {
      card: "summary_large_image",
      title: t("title"),
      description: t("description"),
      images: ["/photos/home/banner.jpg"],
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "meta" });

  return (
    <html lang={locale} className={`${instrumentSerif.variable} antialiased`}>
      <body className="bg-cream text-ink font-sans">
        <StructuredData
          data={[
            siteLodgingJsonLd(locale as Locale, t("description")),
            websiteJsonLd(locale as Locale),
          ]}
        />
        <NextIntlClientProvider>
          <SmoothScrollProvider>{children}</SmoothScrollProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
