import { getTranslations } from 'next-intl/server';

import { HeroVideo } from '@/components/home/hero-video';
import { Link } from '@/i18n/navigation';

/**
 * Full-bleed hero: a muted, looping video teaser (a 3:42–4:30 excerpt of the
 * Vimeo film) behind a dark scrim. Text and CTAs are visible in the initial
 * HTML; the decorative video starts after the page's critical assets load.
 */
export const HomeHero = async () => {
  const [t, tc] = await Promise.all([
    getTranslations('home'),
    getTranslations('common'),
  ]);

  return (
    <section className="relative flex min-h-dvh min-h-svh w-full items-end overflow-hidden bg-black">
      <HeroVideo />
      {/* Scrim for legibility */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/25" />

      <div className="relative z-10 mx-auto w-full max-w-screen-2xl px-5 pb-16 md:px-10 md:pb-24">
        <p className="text-label text-white/85">{t('hero.eyebrow')}</p>
        <h1 className="text-hero mt-4 max-w-[14ch] text-white">
          Le Petit Saint Thomas
        </h1>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href={{ pathname: '/booking', query: { type: 'restaurant' } }}
            className="border-primary bg-primary font-barlow border px-7 py-3.5 text-center text-xs font-semibold tracking-[0.18em] text-white uppercase transition-colors duration-300 hover:bg-transparent hover:text-white"
          >
            {tc('bookTable')}
          </Link>
          <Link
            href="/offer"
            className="font-barlow hover:text-foreground border border-white/80 px-7 py-3.5 text-center text-xs font-semibold tracking-[0.18em] text-white uppercase transition-colors duration-300 hover:bg-white"
          >
            {tc('offerExperience')}
          </Link>
        </div>
      </div>
    </section>
  );
};
