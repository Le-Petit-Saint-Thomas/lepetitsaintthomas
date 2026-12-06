'use client';

import { useTranslations } from 'next-intl';

import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { Link } from '@/i18n/navigation';

/**
 * Left-aligned main image, a fixed 16:9 box (90% phone / 80% tablet+desktop) with the
 * bundle's per-breakpoint scroll parallax (via the shared ParallaxImage: factor 0.27
 * phone / 1.1 tablet / 1.0 desktop).
 */
const AboutImage = ({ alt }: { alt: string }) => (
  <div className="relative aspect-[16/9] w-[90%] max-w-full overflow-hidden md:w-[80%] lg:w-[80%]">
    <ParallaxImage
      src="/photos/home/owners.jpg"
      alt={alt}
      fill
      sizes="(min-width: 1152px) 1152px, 100vw"
      className="object-cover object-[center_22%]"
    />
  </div>
);

export const AboutSection = () => {
  const t = useTranslations('aboutSection');
  const tc = useTranslations('common');

  return (
    <section
      data-framer-name="Section - About"
      className="bg-cream relative z-[2] flex w-full flex-col items-start justify-center gap-[40px] overflow-hidden md:gap-[60px] lg:gap-[100px]"
    >
      <div className="mx-auto flex w-full max-w-full flex-col items-center px-[14px] md:w-[600px] md:px-0 lg:w-[800px]">
        <div className="flex w-full flex-col">
          <MotionH2 align="left" phoneAlign="center">
            {t('line1')}
          </MotionH2>
          <MotionH2 align="center" phoneAlign="center" delay={0.2}>
            {t('line2')}
          </MotionH2>
          <MotionH2 align="right" phoneAlign="center" italic delay={0.4}>
            {t('line3')}
          </MotionH2>
        </div>

        <AnimatedFadeUp
          as="p"
          delay={0.2}
          className="text-ink mt-[14px] w-full max-w-full text-center font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] md:mt-[30px] md:w-[600px] lg:mt-[50px] lg:text-[16px] lg:leading-[22.4px]"
        >
          {t('body')}
        </AnimatedFadeUp>

        <AnimatedFadeUp
          delay={0.3}
          className="mt-[14px] leading-[16px] md:mt-[30px] md:leading-[12px] lg:mt-[10px] lg:leading-[16px]"
        >
          <Link
            href="/about"
            className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
          >
            <MxpSlideUnderline>{tc('moreAboutUs')}</MxpSlideUnderline>
          </Link>
        </AnimatedFadeUp>
      </div>

      <AboutImage alt={t('imageAlt')} />
    </section>
  );
};
