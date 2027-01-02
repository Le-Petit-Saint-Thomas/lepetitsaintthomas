import { useEffect, useState } from 'react';

import { PdfDocument } from '@/components/pdf-document';
import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';
import type {
  PublicMenu as Menu,
  PublicMenuType as MenuType,
} from '@/server/public-api';

const MENU_DISPLAY_ORDER: readonly MenuType[] = [
  'valentine_day',
  'christmas',
  'new_year_eve',
  'menu',
];

const isMenuRecord = (value: unknown): value is Menu =>
  typeof value === 'object' &&
  value !== null &&
  'type' in value &&
  typeof value.type === 'string' &&
  'pdfUrl' in value &&
  (value.pdfUrl === null || typeof value.pdfUrl === 'string');

const StatusBand = ({ children }: { readonly children: React.ReactNode }) => (
  <div className="bg-primary font-barlow flex min-h-[68svh] items-center justify-center px-6 py-16 text-center text-white">
    {children}
  </div>
);

export const MenuViewer = ({ locale }: { readonly locale: Locale }) => {
  const t = getTranslations(locale, 'menu');
  const [menus, setMenus] = useState<readonly Menu[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch('/api/menus');

        if (!res.ok) {
          if (!cancelled) {
            setState('error');
          }

          return;
        }

        const data: unknown = await res.json();

        if (!cancelled) {
          if (Array.isArray(data)) {
            setMenus(data.filter(isMenuRecord));
            setState('ready');
          } else {
            setState('error');
          }
        }
      } catch {
        if (!cancelled) {
          setState('error');
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  if (state === 'loading') {
    return <StatusBand>{t('viewer.loading')}</StatusBand>;
  }

  if (state === 'error') {
    return <StatusBand>{t('viewer.error')}</StatusBand>;
  }

  const sortedMenus = MENU_DISPLAY_ORDER.flatMap((type) => {
    const menu = menus.find((m) => m.type === type);

    return menu?.pdfUrl ? [{ ...menu, pdfUrl: menu.pdfUrl }] : [];
  });

  if (sortedMenus.length === 0) {
    return <StatusBand>{t('viewer.empty')}</StatusBand>;
  }

  return (
    <div className="min-h-[68svh]">
      {sortedMenus.map((menu, index) => (
        <PdfDocument
          key={menu.type}
          deferUntilVisible={index > 0}
          pdf={menu.pdfUrl}
          errorMessage={t('viewer.error')}
          loadingLabel={t('viewer.loading')}
        />
      ))}
    </div>
  );
};
