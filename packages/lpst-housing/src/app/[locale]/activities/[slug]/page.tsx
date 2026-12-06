import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { HousingIntentGuidePage } from '@/components/intent-guide-page';
import { ITINERARY_SLUGS, getItineraryPage } from '@/content/itinerary-guides';
import type { ItinerarySlug } from '@/content/itinerary-guides';
import { pageMetadata } from '@/lib/seo';

interface Params {
  locale: string;
  slug: string;
}

const isItinerarySlug = (value: string): value is ItinerarySlug =>
  ITINERARY_SLUGS.some((slug) => slug === value);

export const generateStaticParams = (): { slug: string }[] =>
  ITINERARY_SLUGS.map((slug) => ({ slug }));

export const generateMetadata = async ({
  params,
}: {
  params: Promise<Params>;
}) => {
  const { locale, slug } = await params;

  if (!isItinerarySlug(slug)) {
    return { title: 'Guide introuvable — Le Clos du Petit Saint Thomas' };
  }

  const page = getItineraryPage(locale, slug);

  return pageMetadata({
    description: page.metaDescription,
    image: page.heroImage,
    locale,
    path: page.path,
    title: page.metaTitle,
  });
};

const ItineraryDetailPage = async ({ params }: { params: Promise<Params> }) => {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  if (!isItinerarySlug(slug)) {
    notFound();
  }

  const page = getItineraryPage(locale, slug);

  return <HousingIntentGuidePage locale={locale} page={page} />;
};

export default ItineraryDetailPage;
