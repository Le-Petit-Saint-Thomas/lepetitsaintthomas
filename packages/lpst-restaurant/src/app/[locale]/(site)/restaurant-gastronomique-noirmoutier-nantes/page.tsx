import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';

import { IntentGuidePage } from '@/components/intent-guide-page';
import { buildAlternates } from '@/config/seo';
import { getRestaurantIntentPage } from '@/content/intent-pages';

const SLUG = 'restaurant-gastronomique-noirmoutier-nantes';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const page = getRestaurantIntentPage(locale, SLUG);

  return {
    alternates: buildAlternates(locale, page.path),
    description: page.metaDescription,
    title: page.metaTitle,
  };
};

const Page = async ({ params }: { params: Promise<{ locale: string }> }) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const page = getRestaurantIntentPage(locale, SLUG);

  return <IntentGuidePage locale={locale} page={page} />;
};

export default Page;
