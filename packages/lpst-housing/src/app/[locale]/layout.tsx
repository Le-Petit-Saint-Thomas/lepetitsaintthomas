import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { Instrument_Serif } from 'next/font/google';
import { notFound } from 'next/navigation';
import Script from 'next/script';

import { CookieConsentBanner } from '@/components/cookie-consent';
import { SmoothScrollProvider } from '@/components/smooth-scroll-provider';
import { StructuredData } from '@/components/structured-data';
import { routing } from '@/i18n/routing';
import { siteLodgingJsonLd, websiteJsonLd } from '@/lib/structured-data';

import '../globals.css';

const instrumentSerif = Instrument_Serif({
  display: 'swap',
  style: ['normal', 'italic'],
  subsets: ['latin'],
  variable: '--font-instrument-serif',
  weight: ['400'],
});

export const generateStaticParams = () =>
  routing.locales.map((locale) => ({ locale }));

/**
 * viewport-fit=cover is REQUIRED for env(safe-area-inset-*) to resolve — without
 * it env() is silently 0 and the OpenPro popup close (×) slides under the iOS
 * Dynamic Island in minimal-UI. The full-screen modal spans 100vw, so it reaches
 * a landscape side-notch regardless of cover; openpro.css pairs every env() with
 * a hard floor (e.g. max(env(...) + 14px, 54px)) because env() also reads 0 on
 * the iOS Simulator.
 */
export const viewport: Viewport = {
  initialScale: 1,
  viewportFit: 'cover',
  width: 'device-width',
};

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });

  return {
    description: t('description'),
    metadataBase: new URL('https://leclosdupetitsaintthomas.com'),
    openGraph: {
      description: t('description'),
      images: [
        {
          alt: 'Le Clos du Petit Saint Thomas',
          url: '/photos/home/banner.jpg',
        },
      ],
      locale: locale === 'fr' ? 'fr_FR' : 'en_GB',
      siteName: 'Le Clos du Petit Saint Thomas',
      title: t('title'),
      type: 'website',
      url: locale === 'fr' ? '/' : '/en',
    },
    title: t('title'),
    twitter: {
      card: 'summary_large_image',
      description: t('description'),
      images: ['/photos/home/banner.jpg'],
      title: t('title'),
    },
    verification: {
      // Google Search Console site verification (meta-tag method).
      google: 'chja_ulQW4iDmxVRxYnEyBgqVLm9RvdACEkaCK7bBJM',
    },
  };
};

const LocaleLayout = async ({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'meta' });

  return (
    <html lang={locale} className={`${instrumentSerif.variable} antialiased`}>
      <body className="bg-cream text-ink font-sans">
        {/* OpenPro's noyau.js (ChargeCss) injects two mbp-v2 THEME stylesheets.
            Their base URL depends on the page origin: on localhost it degrades
            to http://localhost/widgets/themes/... (dead, console errors → the
            Next dev badge parks over the popup close ×); on any REAL origin
            (LAN IP, production domain) it resolves to the gadget CDN and the
            theme LOADS — and its all-!important rules (e.g. `.OsPanierPopIn
            .close { width:100%; transform:translate(0,-100%); text-indent:
            -2000em }`) leak into every property openpro.css doesn't declare.
            The widget is fully re-skinned by openpro.css and verified working
            with the theme absent, so drop those theme links on EVERY host.
            A MutationObserver is too late (the fetch starts on insertion), so
            patch the insertion methods BEFORE noyau runs. Scoped tight:
            stylesheet path under /widgets/themes/ (any host), plus any
            loopback /widgets/ asset — our own assets have no /widgets/ route. */}
        <Script id="openpro-vendor-css-guard" strategy="beforeInteractive">
          {`(function () {
  function isVendorThemeCss(node) {
    try {
      if (!node || node.nodeType !== 1 || node.tagName !== "LINK") return false;
      var href = node.getAttribute("href");
      if (!href) return false;
      var url = new URL(href, window.location.href);
      var loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1";
      if (loopback && url.pathname.indexOf("/widgets/") !== -1) return true;
      return url.pathname.indexOf("/widgets/themes/") !== -1 && /\\.css$/.test(url.pathname);
    } catch (e) {
      return false;
    }
  }
  var origAppendChild = Node.prototype.appendChild;
  Node.prototype.appendChild = function (node) {
    if (isVendorThemeCss(node)) return node;
    return origAppendChild.call(this, node);
  };
  var origInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function (node, ref) {
    if (isVendorThemeCss(node)) return node;
    return origInsertBefore.call(this, node, ref);
  };
})();`}
        </Script>
        {/* Google Consent Mode v2 — set BEFORE gtag can run. Everything defaults
            to "denied"; the cookie banner flips analytics_storage to "granted"
            and only then loads the GA4 gtag.js script (see lib/analytics.ts).
            Rendered only when a measurement id is configured (NEXT_PUBLIC_GA_ID). */}
        {process.env.NEXT_PUBLIC_GA_ID ? (
          <Script id="ga-consent-default" strategy="beforeInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',functionality_storage:'granted',security_storage:'granted',wait_for_update:500});gtag('set','ads_data_redaction',true);gtag('set','url_passthrough',true);`}
          </Script>
        ) : null}
        <StructuredData
          data={[
            siteLodgingJsonLd(locale, t('description')),
            websiteJsonLd(locale),
          ]}
        />
        <NextIntlClientProvider>
          <SmoothScrollProvider>{children}</SmoothScrollProvider>
          <CookieConsentBanner />
        </NextIntlClientProvider>
      </body>
    </html>
  );
};

export default LocaleLayout;
