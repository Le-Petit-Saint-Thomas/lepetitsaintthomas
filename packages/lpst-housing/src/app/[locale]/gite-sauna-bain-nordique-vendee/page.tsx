import { setRequestLocale } from 'next-intl/server';

import { HousingIntentGuidePage } from '@/components/intent-guide-page';
import { getHousingIntentPage } from '@/content/intent-pages';
import { pageMetadata } from '@/lib/seo';

const SLUG = 'gite-sauna-bain-nordique-vendee';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const page = getHousingIntentPage(locale, SLUG);

  return pageMetadata({
    description: page.metaDescription,
    image: page.heroImage,
    locale,
    path: page.path,
    title: page.metaTitle,
  });
};

const Page = async ({ params }: { params: Promise<{ locale: string }> }) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const page = getHousingIntentPage(locale, SLUG);

  return <HousingIntentGuidePage locale={locale} page={page} />;
};

export default Page;
