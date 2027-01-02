import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

import { ResponsivePicture } from '@/components/responsive-picture';
import { ServiceMenuTrigger } from '@/components/service-menu-popup';
import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';
import type { Service } from '@/types/content';

type ServiceWithImage = Service & { readonly resolvedImage: string };

interface Props {
  readonly locale: Locale;
  readonly services: readonly ServiceWithImage[];
  readonly headingLine1: string;
  readonly headingLine2: string;
}

const DESKTOP_PADDING_LEFT = 1500;
const DESKTOP_HEADING_WIDTH = 550;
const DESKTOP_HEADING_GAP = 100;
const DESKTOP_CARD_WIDTH = 500;
const DESKTOP_CARD_GAP = 50;
const DESKTOP_GUTTER = 50;
const DESKTOP_START_X = -(DESKTOP_PADDING_LEFT - DESKTOP_GUTTER);

const ServicesVerticalStack = ({
  locale,
  services,
  headingLine1,
  headingLine2,
}: Props) => {
  const t = getTranslations(locale, 'common');

  return (
    <section
      data-framer-name="Services row"
      className="relative w-full bg-[#a8c5d6]"
    >
      <div className="flex w-full flex-col gap-[40px] px-[14px] pt-[70px] pb-[70px] md:gap-[60px] md:px-[50px] md:pt-[120px] md:pb-[120px]">
        <header className="flex w-full flex-col">
          <h2 className="flex w-full flex-col">
            <span className="text-ink font-serif text-[40px] leading-[36px] font-normal md:text-[60px] md:leading-[54px]">
              {headingLine1}
            </span>{' '}
            <span className="text-ink font-serif text-[40px] leading-[36px] font-normal italic md:text-[60px] md:leading-[54px]">
              {headingLine2}
            </span>
          </h2>
        </header>
        <div className="grid w-full grid-cols-1 gap-[30px] md:grid-cols-2 md:gap-x-[20px] md:gap-y-[50px]">
          {services.map((service) => (
            <article
              key={service.number}
              className="flex w-full flex-col gap-[30px]"
            >
              <div className="relative h-[317px] w-full overflow-hidden md:aspect-[345/302] md:h-auto">
                <ResponsivePicture
                  src={service.resolvedImage}
                  alt={service.title}
                  sizes="(min-width: 768px) 50vw, 100vw"
                  className="absolute inset-0 h-full w-full object-cover"
                  style={
                    service.imagePosition
                      ? { objectPosition: service.imagePosition }
                      : undefined
                  }
                />
              </div>
              <div className="flex flex-col gap-[10px]">
                <h3 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px]">
                  {service.title}
                </h3>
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
  locale,
  services,
  headingLine1,
  headingLine2,
}: Props) => {
  const t = getTranslations(locale, 'common');
  const ref = useRef<HTMLDivElement>(null);

  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === 'undefined' ? 1440 : window.innerWidth
  );

  useEffect(() => {
    const update = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', update);

    return () => window.removeEventListener('resize', update);
  }, []);

  const { scrollYProgress } = useScroll({
    offset: ['start start', 'end end'],
    target: ref,
  });

  const trackEnd =
    DESKTOP_PADDING_LEFT +
    DESKTOP_HEADING_WIDTH +
    DESKTOP_HEADING_GAP +
    services.length * DESKTOP_CARD_WIDTH +
    Math.max(0, services.length - 1) * DESKTOP_CARD_GAP;

  const endX = Math.min(
    DESKTOP_START_X,
    -(trackEnd + DESKTOP_GUTTER - viewportWidth)
  );

  const travel = Math.abs(endX - DESKTOP_START_X);
  const sectionHeight = Math.max(4460, Math.round(travel * 0.95));

  const x = useTransform(
    scrollYProgress,
    [0, 0.85, 1],
    [`${DESKTOP_START_X}px`, `${endX}px`, `${endX}px`]
  );

  return (
    <section
      ref={ref}
      data-framer-name="Services row"
      className="relative w-full bg-[#a8c5d6]"
      style={{ height: `${sectionHeight}px` }}
    >
      <div className="sticky top-0 flex h-screen w-full items-center overflow-hidden">
        <motion.div
          data-framer-name="scroller"
          className="flex flex-row items-center gap-[100px] pl-[1500px]"
          style={{ perspective: '1200px', willChange: 'transform', x }}
        >
          <h2 className="flex w-[550px] shrink-0 flex-col">
            <span className="text-ink font-serif text-[40px] leading-[36px] font-normal md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
              {headingLine1}
            </span>{' '}
            <span className="text-ink font-serif text-[40px] leading-[36px] font-normal italic md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
              {headingLine2}
            </span>
          </h2>
          <div className="flex flex-row gap-[50px]">
            {services.map((service) => (
              <article
                key={service.number}
                className="flex h-[585px] w-[500px] shrink-0 flex-col gap-[30px]"
              >
                <div className="relative h-[438px] w-[500px] overflow-hidden">
                  <ResponsivePicture
                    src={service.resolvedImage}
                    alt={service.title}
                    sizes="500px"
                    className="absolute inset-0 h-full w-full object-cover"
                    style={
                      service.imagePosition
                        ? { objectPosition: service.imagePosition }
                        : undefined
                    }
                  />
                </div>
                <div className="flex flex-row gap-[20px]">
                  <span className="text-ink block w-[24px] shrink-0 font-sans text-[20px] leading-[24px] font-medium tracking-[-0.03em]">
                    {service.number}
                  </span>
                  <div className="flex flex-1 flex-col gap-[10px]">
                    <h3 className="text-ink font-serif text-[40px] leading-[40px] font-normal">
                      {service.title}
                    </h3>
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

export const ServicesHorizontalScroller = ({
  locale,
  services,
  headingLine1,
  headingLine2,
}: Props) => {
  const reduce = useReducedMotion() === true;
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

  if (!isDesktop || reduce) {
    return (
      <ServicesVerticalStack
        locale={locale}
        services={services}
        headingLine1={headingLine1}
        headingLine2={headingLine2}
      />
    );
  }

  return (
    <ServicesHorizontalScrollerDesktop
      locale={locale}
      services={services}
      headingLine1={headingLine1}
      headingLine2={headingLine2}
    />
  );
};
