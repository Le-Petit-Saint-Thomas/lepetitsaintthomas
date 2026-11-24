import { getTranslations } from 'next-intl/server';

import { Footer } from '@/components/footer';
import { Nav } from '@/components/nav';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { Link } from '@/i18n/navigation';

// Localized 404. Rendered within the [locale] layout, so the active locale is
// already set; getTranslations() reads it from the request config.
const NotFound = async () => {
  const t = await getTranslations('notFound');

  return (
    <>
      <Nav />
      <main className="bg-cream text-ink flex min-h-screen w-full flex-col items-center justify-center gap-[24px] px-[14px] text-center">
        <p className="font-serif text-[96px] leading-[88px] md:text-[160px] md:leading-[144px]">
          404
        </p>
        <h1 className="font-serif text-[32px] leading-[32px] md:text-[48px] md:leading-[48px]">
          {t('title')}
        </h1>
        <p className="max-w-[480px] font-sans text-[14px] leading-[19.6px] tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
          {t('body')}
        </p>
        <Link
          href="/"
          className="font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
        >
          <MxpSlideUnderline>{t('cta')}</MxpSlideUnderline>
        </Link>
      </main>
      <Footer />
    </>
  );
};

export default NotFound;
