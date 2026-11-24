'use client';

import { motion, useScroll, useTransform } from 'framer-motion';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

import { ServiceMenuTrigger } from '@/components/service-menu-popup';
import type { Service } from '@/types/content';

type ServiceWithImage = Service & { resolvedImage: string };

interface Props {
  services: ServiceWithImage[];
  headingLine1: string;
  headingLine2: string;
}

const ServicesVerticalStack = ({
  services,
  headingLine1,
  headingLine2,
}: Props) => {
  const t = useTranslations('common');

  return (
    <section
      data-framer-name="Services row"
      className="relative w-full bg-[#a8c5d6]"
    >
      <div className="flex w-full flex-col gap-[40px] px-[14px] pt-[70px] pb-[70px] md:gap-[60px] md:px-[50px] md:pt-[120px] md:pb-[120px]">
        <header className="flex w-full flex-col">
          <h2 className="text-ink font-serif text-[40px] leading-[36px] font-normal md:text-[60px] md:leading-[54px]">
            {headingLine1}
          </h2>
          <h2 className="text-ink font-serif text-[40px] leading-[36px] font-normal italic md:text-[60px] md:leading-[54px]">
            {headingLine2}
          </h2>
        </header>
        <div className="grid w-full grid-cols-1 gap-[30px] md:grid-cols-2 md:gap-x-[20px] md:gap-y-[50px]">
          {services.map((service) => (
            <article
              key={service.number}
              className="flex w-full flex-col gap-[30px]"
            >
              <div className="relative h-[317px] w-full overflow-hidden md:aspect-[345/302] md:h-auto">
                <Image
                  src={service.resolvedImage}
                  alt={service.title}
                  fill
                  sizes="(min-width: 810px) 345px, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="flex flex-col gap-[10px]">
                <h4 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px]">
                  {service.title}
                </h4>
                <p className="text-ink/70 font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                  {service.description}
                </p>
                {service.detailImages && service.detailImages.length > 0 ? (
                  <ServiceMenuTrigger
                    images={service.detailImages}
                    title={service.title}
                    label={t('viewMore')}
                    closeLabel={t('close')}
                    className="text-ink mt-[6px] inline-block w-fit font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase"
                  />
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

const ServicesHorizontalScrollerDesktop = ({
  services,
  headingLine1,
  headingLine2,
}: Props) => {
  const t = useTranslations('common');
  const ref = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    offset: ['start start', 'end end'],
    target: ref,
  });

  // Bundle behavior captured at 1440x900 (linear scroll mapping with spring lag):
  //   p=0.10 → tx≈-2138
  //   p=0.50 → tx≈-4419
  //   p=0.80 → tx≈-5941
  //   p≈0.92 → tx=-6000      (clamped after late-stage spring decay)
  // Bundle linear slope (settled): ~-5510 per unit progress. Active range starts
  // at tx=-1544 (heading + first card visible) and ends at tx=-6000 (last card resting).
  // Linear range covers ~80% of total scroll: p∈[0, 0.81] → tx∈[-1544, -6000].
  //
  // The scroller has pl-[1500px], so at rest the heading's left edge sits at
  // (1500 + tx). Starting at -1450px lands it ~50px from the viewport edge
  // (matching the site's desktop gutter) instead of clipping it off-screen.
  const x = useTransform(
    scrollYProgress,
    [0, 0.81, 1],
    ['-1450px', '-6000px', '-6000px']
  );

  return (
    <section
      ref={ref}
      data-framer-name="Services row"
      className="relative w-full bg-[#a8c5d6]"
      style={{ height: '4460px' }}
    >
      <div className="sticky top-0 flex h-screen w-full items-center overflow-hidden">
        <motion.div
          data-framer-name="scroller"
          className="flex flex-row items-center gap-[100px] pl-[1500px]"
          style={{ perspective: '1200px', willChange: 'transform', x }}
        >
          {/* Leading heading inside the horizontal scroller, matches bundle's "heading" slot */}
          <div className="flex w-[550px] shrink-0 flex-col">
            <h2 className="text-ink font-serif text-[40px] leading-[36px] font-normal md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
              {headingLine1}
            </h2>
            <h2 className="text-ink font-serif text-[40px] leading-[36px] font-normal italic md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
              {headingLine2}
            </h2>
          </div>
          {/* Cards row with 50px gap between cards */}
          <div className="flex flex-row gap-[50px]">
            {services.map((service) => (
              <article
                key={service.number}
                className="flex h-[585px] w-[500px] shrink-0 flex-col gap-[30px]"
              >
                <div className="relative h-[438px] w-[500px] overflow-hidden">
                  <Image
                    src={service.resolvedImage}
                    alt={service.title}
                    fill
                    sizes="500px"
                    className="object-cover"
                  />
                </div>
                <div className="flex flex-row gap-[20px]">
                  <span className="text-ink block w-[24px] shrink-0 font-sans text-[20px] leading-[24px] font-medium tracking-[-0.03em]">
                    {service.number}
                  </span>
                  <div className="flex flex-1 flex-col gap-[10px]">
                    <h4 className="text-ink font-serif text-[40px] leading-[40px] font-normal">
                      {service.title}
                    </h4>
                    <p className="text-ink/70 font-sans text-[16px] leading-[22.4px] font-normal tracking-[-0.04em]">
                      {service.description}
                    </p>
                    {service.detailImages && service.detailImages.length > 0 ? (
                      <ServiceMenuTrigger
                        images={service.detailImages}
                        title={service.title}
                        label={t('viewMore')}
                        closeLabel={t('close')}
                        className="text-ink mt-[6px] inline-block w-fit font-sans text-[14px] leading-[14px] font-semibold tracking-[-0.01em] uppercase"
                      />
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
};

/**
 * Horizontal scroller that pins a viewport-height container while the user
 * scrolls vertically, translating a row of service cards horizontally.
 * Mirrors the bundle's "Services row" pattern: 3500h outer + 810h sticky
 * container + horizontal cards (500w each, 100px gap).
 *
 * On mobile (< 810px), the horizontal scroll pattern is disabled and replaced
 * with a vertical stack of cards, since horizontal scroll-jacking is broken on
 * narrow viewports and harder to interact with on touch devices.
 */
export const ServicesHorizontalScroller = ({
  services,
  headingLine1,
  headingLine2,
}: Props) => {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const mq = window.matchMedia('(min-width: 1200px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);

    return () => mq.removeEventListener('change', update);
  }, []);

  if (!isDesktop) {
    return (
      <ServicesVerticalStack
        services={services}
        headingLine1={headingLine1}
        headingLine2={headingLine2}
      />
    );
  }

  return (
    <ServicesHorizontalScrollerDesktop
      services={services}
      headingLine1={headingLine1}
      headingLine2={headingLine2}
    />
  );
};
