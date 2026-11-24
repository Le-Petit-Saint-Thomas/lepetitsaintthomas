import type { Metadata } from 'next';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { BookingSection } from '@/components/booking-section';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { buildAlternates } from '@/config/seo';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'booking' });

  return {
    alternates: buildAlternates(locale, '/booking'),
    description: t('meta.description'),
    title: t('meta.title'),
  };
};

const BookingPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('booking');

  return (
    <>
      <Breadcrumbs
        locale={locale}
        items={[{ name: t('meta.title'), path: '/booking' }]}
      />
      <Suspense>
        <BookingSection />
      </Suspense>
    </>
  );
};

export default BookingPage;
