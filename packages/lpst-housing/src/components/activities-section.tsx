'use client';

import { useLocale, useTranslations } from 'next-intl';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

import { MotionH2 } from '@/components/motion/motion-h-2';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { getContent } from '@/content';
import { Link } from '@/i18n/navigation';

// Bundle behaviour (measured): a list heading is ink (#170f0b) while its TOP is
// above ~47.8% of the viewport height, else gray (#c7c7c7) — position-based, it
// reverts to gray when scrolled back down. The sticky image shows the deepest
// activity currently past that line (images stack with opacity, latest on top);
// before any heading reaches the line, the first image (Swimming) is shown.
const TRIGGER_RATIO = 430 / 900;

export const ActivitiesSection = () => {
  const content = getContent(useLocale());
  const t = useTranslations('activitiesSection');
  const tc = useTranslations('common');
  const [revealed, setRevealed] = useState(-1);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const onScroll = () => {
      const line = window.innerHeight * TRIGGER_RATIO;
      let idx = -1;

      for (const [i, el] of itemRefs.current.entries()) {
        if (el && el.getBoundingClientRect().top < line) {
          idx = i;
        }
      }

      setRevealed(idx);
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const shown = Math.max(0, revealed);

  return (
    <section
      data-framer-name="Section - Activities"
      className="bg-cream relative z-[2] flex w-full flex-col gap-[40px] px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]"
    >
      <header className="mx-auto flex w-full flex-col md:w-[600px]">
        <MotionH2>{t('line1')}</MotionH2>
        <MotionH2 italic delay={0.2}>
          {t('line2')}
        </MotionH2>
      </header>

      <div className="flex w-full flex-col gap-[40px] md:flex-row md:gap-[30px] lg:gap-[50px]">
        {/* Left: sticky image stack (516×630 desktop, 348×464 tablet — bundle .75 ratio, live-measured) */}
        <div className="hidden w-full md:block md:w-[348px] md:shrink-0 lg:w-[516px]">
          <div className="md:sticky md:top-[100px]">
            <div className="relative h-[280px] w-full overflow-hidden md:h-[464px] md:w-[348px] lg:h-[630px] lg:w-[516px]">
              {content.activities.map((a, i) => (
                <Image
                  key={a.slug}
                  src={a.image}
                  alt={a.title}
                  fill
                  sizes="(min-width: 1200px) 516px, (min-width: 810px) 348px, 100vw"
                  className="object-cover transition-opacity duration-500 ease-out"
                  style={{
                    objectPosition: a.imagePosition,
                    opacity: i <= shown ? 1 : 0,
                  }}
                  priority={i === 0}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right: list + paragraph + CTA */}
        <div className="flex-1">
          <ul className="flex w-full flex-col">
            {content.activities.map((a, i) => (
              <li
                key={a.slug}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                aria-current={i <= revealed ? 'true' : undefined}
              >
                <div className="flex items-center pt-[20px] pb-[20px] md:pt-[40px] md:pb-[40px]">
                  <h3
                    className={`font-serif text-[32px] leading-[32px] font-normal tracking-[-0.04em] transition-colors duration-500 md:text-[48px] md:leading-[48px] lg:text-[60px] lg:leading-[60px] ${
                      i <= revealed ? 'text-ink' : 'text-[#c7c7c7]'
                    }`}
                  >
                    {a.title}
                  </h3>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-[40px] flex flex-col items-start gap-[30px] md:mt-[60px] lg:mt-[100px]">
            <p className="text-ink w-full max-w-[300px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] md:w-[350px] md:max-w-none lg:text-[16px] lg:leading-[22.4px]">
              {t('paragraph')}
            </p>
            <Link
              href="/activities"
              className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
            >
              <MxpSlideUnderline>{tc('viewAllActivities')}</MxpSlideUnderline>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};
