import { useEffect, useState } from 'react';

import { PdfDocument } from '@/components/pdf-document';
import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';
import type { PublicMenu as Menu } from '@/server/public-api';

const isMenuRecord = (value: unknown): value is Menu =>
  typeof value === 'object' &&
  value !== null &&
  'type' in value &&
  typeof value.type === 'string' &&
  'pdfUrl' in value &&
  (value.pdfUrl === null || typeof value.pdfUrl === 'string');

export const TakeawayViewer = ({ locale }: { readonly locale: Locale }) => {
  const t = getTranslations(locale, 'takeaway');
  const [menu, setMenu] = useState<Menu | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch('/api/menus?type=takeaway');

        if (!res.ok) {
          if (!cancelled) {
            setState('error');
          }

          return;
        }

        const data: unknown = await res.json();

        if (!cancelled) {
          setMenu(isMenuRecord(data) ? data : null);
          setState('ready');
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
    return (
      <div className="bg-primary font-barlow flex min-h-[68svh] items-center justify-center px-6 py-16 text-center text-white">
        {t('viewer.loading')}
      </div>
    );
  }

  if (state === 'error' || !menu || !menu.pdfUrl) {
    return (
      <div className="bg-primary font-barlow flex min-h-[68svh] items-center justify-center px-6 py-16 text-center text-white">
        {t('viewer.unavailable')}
      </div>
    );
  }

  return (
    <div className="min-h-[68svh]">
      <PdfDocument
        pdf={menu.pdfUrl}
        errorMessage={t('viewer.unavailable')}
        loadingLabel={t('viewer.loading')}
      />
    </div>
  );
};
