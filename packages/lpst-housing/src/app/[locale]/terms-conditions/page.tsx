import { getTranslations, setRequestLocale } from 'next-intl/server';

import { Footer } from '@/components/footer';
import { LegalPage } from '@/components/legal-page';
import type { LegalSection } from '@/components/legal-page';
import { Nav } from '@/components/nav';
import { pageMetadata } from '@/lib/seo';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'legalPageTerms' });

  return pageMetadata({
    description: t('metaDescription'),
    locale,
    path: '/terms-conditions',
    title: t('metaTitle'),
  });
};

const CGVPage = async ({ params }: { params: Promise<{ locale: string }> }) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('legalPageTerms');
  // SAFETY: the committed fr/en sections in this namespace contain titles and LegalBlock arrays (p, ul, or link), matching LegalPage's owner contract.
  const sections = t.raw('sections') as LegalSection[];

  return (
    <>
      <Nav />
      <LegalPage
        title={t('title')}
        lastUpdate={t('lastUpdateDate')}
        intro={t('intro')}
        sections={sections}
      />
      <Footer />
    </>
  );
};

export default CGVPage;
