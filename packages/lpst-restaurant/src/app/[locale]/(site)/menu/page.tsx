import type { Metadata } from 'next';
import { setRequestLocale, getTranslations } from 'next-intl/server';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { JsonLd } from '@/components/json-ld';
import { MenuCatalog } from '@/components/menu-catalog';
import { MenuSection } from '@/components/menu-section';
import { buildAlternates } from '@/config/seo';
import { menuSchema } from '@/lib/structured-data';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'menu' });

  return {
    alternates: buildAlternates(locale, '/menu'),
    description: t('meta.description'),
    title: t('meta.title'),
  };
};

const MenuPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('menu');

  return (
    <>
      <JsonLd data={menuSchema(locale)} />
      <Breadcrumbs
        locale={locale}
        items={[{ name: t('meta.title'), path: '/menu' }]}
      />
      <MenuSection />
      <MenuCatalog locale={locale} />
    </>
  );
};

export default MenuPage;
