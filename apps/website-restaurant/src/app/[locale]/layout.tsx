import type { Metadata } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import {
  setRequestLocale,
  getTranslations,
  getMessages,
} from 'next-intl/server';
import { notFound } from 'next/navigation';

import { HtmlLangSync } from '@/components/html-lang-sync';
import { DEFAULT_OG_IMAGE_META } from '@/config/seo';
import { SITE_URL, SITE_NAME } from '@/config/site';
import { routing } from '@/i18n/routing';

// Server-only page and legal copy need not be serialized into every response.
// Keep this list aligned with the namespaces used by client components.
const CLIENT_NAMESPACES = [
  'common',
  'nav',
  'footer',
  'newsletter',
  'booking',
  'menu',
  'offer',
  'takeaway',
] as const;

export const generateStaticParams = () =>
  routing.locales.map((locale) => ({ locale }));

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return {
    description: t('description'),
    metadataBase: new URL(SITE_URL),
    openGraph: {
      alternateLocale: locale === 'fr' ? 'en_GB' : 'fr_FR',
      description: t('description'),
      images: [DEFAULT_OG_IMAGE_META],
      locale: locale === 'fr' ? 'fr_FR' : 'en_GB',
      siteName: SITE_NAME,
      title: t('title'),
      type: 'website',
    },
    title: {
      default: t('title'),
      template: `%s — ${SITE_NAME}`,
    },
    twitter: {
      card: 'summary_large_image',
      description: t('description'),
      images: [DEFAULT_OG_IMAGE_META],
      title: t('title'),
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
  const messages = await getMessages();
  const clientMessages = Object.fromEntries(
    CLIENT_NAMESPACES.map((namespace) => [namespace, messages[namespace]])
  );
  return (
    <NextIntlClientProvider messages={clientMessages}>
      <HtmlLangSync />
      {children}
    </NextIntlClientProvider>
  );
};
export default LocaleLayout;
