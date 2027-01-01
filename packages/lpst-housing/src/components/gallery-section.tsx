import { useAnimationFrame, useReducedMotion } from 'framer-motion';
import type { CSSProperties } from 'react';
import { Fragment, useEffect, useRef } from 'react';

import { ResponsivePicture } from '@/components/responsive-picture';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { getContent } from '@/content';
import { getTranslations } from '@/i18n/catalog';
import { localizedPath } from '@/i18n/routing';
import type { Locale } from '@/i18n/routing';

type MotionStyle = CSSProperties & {
  readonly '--blur-delay'?: string;
  readonly '--reveal-delay'?: string;
};

const renderBlurLine = (text: string, baseDelay: number) => {
  const words = text.split(/\s+/u).filter(Boolean);

  return words.map((word, index) => {
    const style: MotionStyle = {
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

const CTA_REVEAL_STYLE: MotionStyle = { '--reveal-delay': '0.36s' };

export const GallerySection = ({ locale }: { readonly locale: Locale }) => {
  const t = getTranslations(locale, 'gallerySection');
  const tc = getTranslations(locale, 'common');
  const content = getContent(locale);
  const baseCount = content.galleryImages.length;

  const looped = [
    ...content.galleryImages,
    ...content.galleryImages,
    ...content.galleryImages,
    ...content.galleryImages,
  ];

  const reduce = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const visibleRef = useRef(false);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const el = containerRef.current;

    if (!el || typeof IntersectionObserver === 'undefined') {
      visibleRef.current = true;

      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        visibleRef.current = entries.some((entry) => entry.isIntersecting);
      },
      { rootMargin: '200px 0px' }
    );

    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  useAnimationFrame(() => {
    if (reduce || !visibleRef.current) {
      return;
    }

    const center = window.innerWidth / 2;
    const updates: { el: HTMLDivElement; scale: string }[] = [];

    for (const el of itemRefs.current) {
      if (!el) {
        continue;
      }

      const r = el.getBoundingClientRect();
      const dist = Math.abs(r.left + r.width / 2 - center);
      const pitch = r.width + 10;
      const s = 0.9 + 0.1 * Math.max(0, 1 - dist / pitch);
      updates.push({ el, scale: `scale(${s.toFixed(4)})` });
    }

    for (const { el, scale } of updates) {
      el.style.transform = scale;
    }
  });

  return (
    <section
      data-framer-name="Section - Gallery"
      className="bg-cream relative z-[2] flex w-full flex-col gap-[30px] overflow-hidden md:gap-[60px] lg:gap-[100px]"
    >
      <header className="flex w-full flex-col items-center gap-[14px] px-[14px] md:gap-[20px] md:px-[50px]">
        <h2 className="flex flex-col items-center">
          <span
            data-reveal="blur-words"
            data-reveal-amount="0.4"
            className="text-ink block w-full text-center font-serif text-[40px] leading-[36px] font-normal md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]"
          >
            {renderBlurLine(t('headingLine1'), 0)}
          </span>{' '}
          <span
            data-reveal="blur-words"
            data-reveal-amount="0.4"
            className="text-ink block w-full text-center font-serif text-[40px] leading-[36px] font-normal italic md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]"
          >
            {renderBlurLine(t('headingLine2'), 0.2)}
          </span>
        </h2>
        <div
          data-reveal="fade"
          data-reveal-amount="0.5"
          style={CTA_REVEAL_STYLE}
          className="flex leading-none"
        >
          <a
            href={localizedPath(locale, '/gallery')}
            className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
          >
            <MxpSlideUnderline>{tc('viewGallery')}</MxpSlideUnderline>
          </a>
        </div>
      </header>

      <div ref={containerRef} className="w-full overflow-hidden">
        <div className="animate-marquee flex w-max gap-[10px]">
          {looped.map((img, i) => {
            const isClone = i >= baseCount;

            return (
              <div
                key={`${img.src}-${i}`}
                aria-hidden={isClone || undefined}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                className="relative h-[290px] w-[351px] shrink-0 overflow-hidden md:h-[33vw] md:w-[40vw] lg:h-[476px] lg:w-[576px]"
              >
                <ResponsivePicture
                  src={img.src}
                  alt={isClone ? '' : img.alt}
                  ariaHidden={isClone}
                  sizes="(min-width: 1024px) 576px, (min-width: 768px) 40vw, 351px"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
