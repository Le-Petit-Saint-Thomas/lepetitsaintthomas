import type { CSSProperties } from 'react';
import { Fragment, useEffect, useRef, useState } from 'react';

import { ResponsivePicture } from '@/components/responsive-picture';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { getContent } from '@/content';
import { getTranslations } from '@/i18n/catalog';
import { localizedPath } from '@/i18n/routing';
import type { Locale } from '@/i18n/routing';

const TRIGGER_RATIO = 430 / 900;

type BlurWordStyle = CSSProperties & { readonly '--blur-delay'?: string };

const renderBlurLine = (text: string, baseDelay: number) => {
  const words = text.split(/\s+/u).filter(Boolean);

  return words.map((word, index) => {
    const style: BlurWordStyle = {
      '--blur-delay': `${Number((baseDelay + index * 0.08).toFixed(3))}s`,
    };

    return (
      <Fragment key={`${word}-${index}`}>
        <span data-blur-word className="inline-block" style={style}>
          {word}
        </span>
        {index < words.length - 1 ? ' ' : ''}
      </Fragment>
    );
  });
};

export const ActivitiesSection = ({ locale }: { readonly locale: Locale }) => {
  const content = getContent(locale);
  const t = getTranslations(locale, 'activitiesSection');
  const tc = getTranslations(locale, 'common');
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
        <h2 className="flex w-full flex-col">
          <span
            data-reveal="blur-words"
            data-reveal-amount="0.4"
            className="text-ink block w-full text-center font-serif text-[40px] leading-[36px] font-normal md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]"
          >
            {renderBlurLine(t('line1'), 0)}
          </span>{' '}
          <span
            data-reveal="blur-words"
            data-reveal-amount="0.4"
            className="text-ink block w-full text-center font-serif text-[40px] leading-[36px] font-normal italic md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]"
          >
            {renderBlurLine(t('line2'), 0.2)}
          </span>
        </h2>
      </header>

      <div className="flex w-full flex-col gap-[40px] md:flex-row md:gap-[30px] lg:gap-[50px]">
        <div className="hidden w-full md:block md:w-[348px] md:shrink-0 lg:w-[516px]">
          <div className="md:sticky md:top-[100px]">
            <div className="relative h-[280px] w-full overflow-hidden md:h-[464px] md:w-[348px] lg:h-[630px] lg:w-[516px]">
              {content.activities.map((a, i) => (
                <ResponsivePicture
                  key={a.slug}
                  src={a.image}
                  alt={a.title}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  sizes="(min-width: 1024px) 516px, 348px"
                  className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ease-out"
                  style={{
                    objectPosition: a.imagePosition,
                    opacity: i <= shown ? 1 : 0,
                  }}
                />
              ))}
            </div>
          </div>
        </div>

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
            <a
              href={localizedPath(locale, '/activities')}
              className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
            >
              <MxpSlideUnderline>{tc('viewAllActivities')}</MxpSlideUnderline>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
