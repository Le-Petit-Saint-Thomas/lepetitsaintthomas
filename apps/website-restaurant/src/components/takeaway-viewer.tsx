'use client';

import { usePublicMenu } from '@lpst/api-hooks/menu';
import { useTranslations } from 'next-intl';

import { PdfDocument } from '@/components/pdf-document';

export const TakeawayViewer = () => {
  const t = useTranslations('takeaway');
  const { menu, isLoading, isError } = usePublicMenu('takeaway');

  if (isLoading) {
    return (
      <div className="bg-primary font-barlow px-6 py-16 text-center text-white">
        {t('viewer.loading')}
      </div>
    );
  }

  if (isError || !menu || !menu.pdfUrl) {
    return (
      <div className="bg-primary font-barlow px-6 py-16 text-center text-white">
        {t('viewer.unavailable')}
      </div>
    );
  }

  return <PdfDocument pdf={menu.pdfUrl} />;
};
