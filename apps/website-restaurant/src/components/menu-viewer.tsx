'use client';

import { usePublicMenus } from '@lpst/api-hooks/menu';
import type { MenuType } from '@lpst/api-hooks/types';
import { useTranslations } from 'next-intl';

import { PdfDocument } from '@/components/pdf-document';

// Special menus first, then the regular menu. Takeaway has its own page.
const MENU_DISPLAY_ORDER: MenuType[] = [
  'valentine_day',
  'christmas',
  'new_year_eve',
  'menu',
];

const StatusBand = ({ children }: { children: React.ReactNode }) => (
  <div className="bg-primary font-barlow px-6 py-16 text-center text-white">
    {children}
  </div>
);

export const MenuViewer = () => {
  const t = useTranslations('menu');
  const { menus, isLoading, isError } = usePublicMenus();

  if (isLoading) {
    return <StatusBand>{t('viewer.loading')}</StatusBand>;
  }
  if (isError) {
    return <StatusBand>{t('viewer.error')}</StatusBand>;
  }

  const sortedMenus = MENU_DISPLAY_ORDER.map((type) =>
    menus.find((m) => m.type === type)
  ).filter(
    (menu): menu is NonNullable<typeof menu> & { pdfUrl: string } =>
      !!menu?.pdfUrl
  );

  if (sortedMenus.length === 0) {
    return <StatusBand>{t('viewer.empty')}</StatusBand>;
  }

  return (
    <>
      {sortedMenus.map((menu) => (
        <PdfDocument key={menu.type} pdf={menu.pdfUrl} />
      ))}
    </>
  );
};
