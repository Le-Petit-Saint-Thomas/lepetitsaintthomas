import type { Metadata } from 'next';
import { setRequestLocale, getTranslations } from 'next-intl/server';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { PageHeader } from '@/components/page-header';
import { TakeawayViewer } from '@/components/takeaway-viewer';
import { buildAlternates } from '@/config/seo';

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
      <Breadcrumbs
        locale={locale}
        items={[{ name: t('meta.title'), path: '/takeaway' }]}
      />
      <PageHeader title={t('header.title')}>{t('header.intro')}</PageHeader>
      <TakeawayViewer />
    </>
  );
};

export default TakeawayPage;
