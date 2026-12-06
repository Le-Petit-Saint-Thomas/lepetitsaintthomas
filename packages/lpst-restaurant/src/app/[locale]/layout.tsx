import type { Metadata } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { HtmlLangSync } from '@/components/html-lang-sync';
import { DEFAULT_OG_IMAGE_META } from '@/config/seo';
import { SITE_URL, SITE_NAME } from '@/config/site';
import { routing } from '@/i18n/routing';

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

  return (
    <NextIntlClientProvider>
      <HtmlLangSync />
      {children}
    </NextIntlClientProvider>
  );
};

export default LocaleLayout;
