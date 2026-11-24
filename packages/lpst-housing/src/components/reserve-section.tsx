'use client';

import { motion, useScroll, useTransform } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';

import { StarMarkIcon } from '@/components/icons';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { Link } from '@/i18n/navigation';

/**
 * Bundle's Reserve card is SCROLL-LINKED (with an eased lag): it sits tilted at
 * -15° + y=300 while the section is well below the viewport, then unrotates
 * linearly to 0° / y=0, fully settling once the section top reaches the viewport
 * top (and staying upright thereafter).
 *
 * Measured at rest (fresh scroll-down, settled) at 1440px (section_h=960, vp=900
 * → useScroll range 1860px). clipTopVp → (rotate°, translateY px):
 *   300 → (-12, 240)   150 → (-8.3, 165)   0 → (-4.5, 90)   -150 → (-0.8, 15)   -180 → (0, 0)
 * i.e. linear rotate = -0.025·clipTopVp - 4.5 (so the card still rests ~-4.5° when
 * centred), y = -20·rotate, clamped to [-15,0]/[300,0]. In scrollYProgress terms
 * (progress = (900-clipTopVp)/1860): -15 at 0.258, 0 at 0.5806.
 */
export const ReserveSection = () => {
  const t = useTranslations('reserveSection');
  const tc = useTranslations('common');
  const ref = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    offset: ['start end', 'end start'],
    target: ref,
  });

  const rotate = useTransform(scrollYProgress, [0.258, 0.5806], [-15, 0]);
  const y = useTransform(scrollYProgress, [0.258, 0.5806], [300, 0]);

  return (
    <section
      ref={ref}
      data-framer-name="Section - Reserve"
      className="bg-cream relative z-[2] flex h-[500px] w-full items-center justify-center overflow-hidden md:aspect-[1.5/1] md:h-auto"
    >
      {/* Bundle bg is a parallax layer: 1008px in the 960 clip (48px overflow,
          top-aligned), translateY -100 -> +107 across the traversal (slope 0.111). */}
      <ParallaxImage
        src="/photos/gallery/optimized/galerie14.webp"
        alt="Le Clos du Petit Saint Thomas"
        fill
        sizes="100vw"
        className="object-cover"
        containerStyle={{ filter: 'brightness(0.8)' }}
      />

      <motion.div
        className="bg-cream text-ink relative z-[1] flex w-[calc(100%-28px)] max-w-[600px] flex-col items-center justify-center gap-[20px] px-[20px] py-[40px] text-center md:gap-[30px] md:p-[50px] lg:h-[600px] lg:max-w-[800px] lg:p-[50px]"
        style={{ rotate, transformOrigin: '50% 50%', y }}
      >
        <StarMarkIcon className="text-ink h-[28px] w-[35px] md:h-[40px] md:w-[50px]" />

        {/* Bundle groups the heading + paragraph in one flex-col (gap 10), then the
            card's gap (30) separates [icon] / [heading+para] / [CTA]. */}
        <div className="flex flex-col items-center gap-[10px]">
          <h2 className="text-ink font-serif text-[40px] leading-[36px] font-normal italic md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
            {t('heading')}
          </h2>

          <p className="text-ink w-full font-sans text-[14px] leading-[20px] font-normal tracking-[-0.04em] md:w-[450px] md:text-[16px] md:leading-[22.4px]">
            {t('paragraph')}
          </p>
        </div>

        <div className="flex leading-none">
          <Link
            href="/book"
            className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
          >
            <MxpSlideUnderline>{tc('bookNow')}</MxpSlideUnderline>
          </Link>
        </div>
      </motion.div>
    </section>
  );
};
