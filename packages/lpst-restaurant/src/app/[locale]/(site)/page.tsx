import type { Metadata } from 'next';
import { setRequestLocale, getTranslations } from 'next-intl/server';

import { FeatureCards } from '@/components/home/feature-cards';
import { FeatureRow } from '@/components/home/feature-row';
import type { FeatureRowProps } from '@/components/home/feature-row';
import { HomeHero } from '@/components/home/home-hero';
import { JsonLd } from '@/components/json-ld';
import { ReservationFormSection } from '@/components/reservation-form-section';
import { buildAlternates } from '@/config/seo';
import { restaurantSchema, websiteSchema } from '@/lib/structured-data';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });

  // `meta.title` already carries the brand ("… — Restaurant gastronomique …"),
  // so emit it as `absolute` to bypass the `%s — SITE_NAME` template the root
  // layout would otherwise append, which doubled the brand in the home <title>.
  return {
    alternates: buildAlternates(locale, '/'),
    title: { absolute: t('title') },
  };
};

const HomePage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  const tc = await getTranslations('common');

  const ROWS: FeatureRowProps[] = [
    {
      ctas: [
        {
          context: tc('learnMoreContext', {
            subject: t('rows.restaurant.title'),
          }),
          href: '/about',
          label: tc('learnMore'),
        },
        {
          href: '/booking?type=restaurant',
          label: t('rows.restaurant.book'),
          primary: true,
        },
      ],
      image: {
        alt: t('rows.restaurant.alt'),
        height: 467,
        src: '/photos/home/david-magali.jpg',
        width: 496,
      },
      paragraphs: [t('rows.restaurant.p1'), t('rows.restaurant.p2')],
      reverse: false,
      tinted: true,
      title: t('rows.restaurant.title'),
    },
    {
      ctas: [
        {
          context: tc('learnMoreContext', {
            subject: t('rows.catering.title'),
          }),
          href: '/catering',
          label: tc('learnMore'),
        },
      ],
      image: {
        alt: t('rows.catering.alt'),
        height: 466,
        src: '/photos/home/catering.jpg',
        width: 491,
      },
      paragraphs: [t('rows.catering.p1')],
      reverse: true,
      tinted: false,
      title: t('rows.catering.title'),
    },
  ];

  return (
    <>
      <JsonLd data={[restaurantSchema(locale), websiteSchema(locale)]} />
      <HomeHero />
      <FeatureCards />
      {ROWS.map((row) => (
        <FeatureRow key={row.title} {...row} />
      ))}
      <ReservationFormSection />
    </>
  );
};

export default HomePage;
