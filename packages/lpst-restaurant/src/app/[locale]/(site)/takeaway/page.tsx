import type { Metadata } from 'next';
import { setRequestLocale, getTranslations } from 'next-intl/server';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { JsonLd } from '@/components/json-ld';
import { PageHeader } from '@/components/page-header';
import { TakeawayCatalog } from '@/components/takeaway-catalog';
import { TakeawayViewer } from '@/components/takeaway-viewer';
import { buildAlternates } from '@/config/seo';
import { takeawayMenuSchema } from '@/lib/structured-data';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'takeaway' });

  return {
    alternates: buildAlternates(locale, '/takeaway'),
    description: t('meta.description'),
    title: t('meta.title'),
  };
};

const TakeawayPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('takeaway');

  return (
    <>
      <JsonLd data={takeawayMenuSchema(locale)} />
      <Breadcrumbs
        locale={locale}
        items={[{ name: t('meta.title'), path: '/takeaway' }]}
      />
      <PageHeader title={t('header.title')}>{t('header.intro')}</PageHeader>
      <TakeawayViewer />
      <TakeawayCatalog locale={locale} />
    </>
  );
};

export default TakeawayPage;
