'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { MxpSlideUnderline } from '@/components/slide-underline';
import { Link } from '@/i18n/navigation';

// Route-segment error boundary (must be a Client Component).
const Error = ({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) => {
  const t = useTranslations('error');

  useEffect(() => {
    // Surface to the console / monitoring; digest links to the server log.
    console.error(error);
  }, [error]);

  return (
    <main className="bg-cream text-ink flex min-h-screen w-full flex-col items-center justify-center gap-[24px] px-[14px] text-center">
      <h1 className="font-serif text-[32px] leading-[32px] md:text-[48px] md:leading-[48px]">
        {t('title')}
      </h1>
      <p className="max-w-[480px] font-sans text-[14px] leading-[19.6px] tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
        {t('body')}
      </p>
      <div className="flex items-center gap-[24px]">
        <button
          type="button"
          onClick={() => reset()}
          className="cursor-pointer font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
        >
          <MxpSlideUnderline>{t('retry')}</MxpSlideUnderline>
        </button>
        <Link
          href="/"
          className="font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
        >
          <MxpSlideUnderline>{t('home')}</MxpSlideUnderline>
        </Link>
      </div>
    </main>
  );
};

export default Error;
