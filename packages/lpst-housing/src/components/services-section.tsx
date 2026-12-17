'use client';

import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
} from 'framer-motion';
import type { MotionValue } from 'framer-motion';
import { useLocale, useTranslations } from 'next-intl';
import Image from 'next/image';
import { useRef } from 'react';

import { MotionH2 } from '@/components/motion/motion-h-2';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { getContent } from '@/content';
import { Link } from '@/i18n/navigation';
import type { Service } from '@/types/content';

const EASE = [0.16, 1, 0.3, 1] as const;

const ServiceImage = ({
  src,
  alt,
  imagePosition,
  scale,
}: {
  src: string;
  alt: string;
  imagePosition?: string;
  scale?: MotionValue<number>;
}) => (
  <div className="relative h-[234px] w-full overflow-hidden md:aspect-[1.548] md:h-auto md:flex-[435] lg:aspect-auto lg:h-[244px] lg:w-[378px] lg:flex-initial">
    <motion.div
      className="absolute inset-0 will-change-transform"
      style={scale ? { scale } : undefined}
    >
      <Image
        src={src}
        alt={alt}
        fill
        sizes="(min-width: 1200px) 378px, (min-width: 810px) 50vw, 100vw"
        className="object-cover"
        style={imagePosition ? { objectPosition: imagePosition } : undefined}
      />
    </motion.div>
  </div>
);

/**
 * Service row reveal (bundle, scroll-linked): the whole row content lags upward
 * (~translateY -90 -> 0) and the image scales in (~1.08 -> 1.0) as the row scrolls
 * up from the viewport bottom, both settling by ~60% of the viewport (progress 0.31).
 * Scroll is measured on a non-transformed wrapper to avoid a measurement feedback loop.
 */
const ServiceRow = ({ service }: { service: Service }) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  const { scrollYProgress } = useScroll({
    offset: ['start end', 'end start'],
    target: ref,
  });

  const y = useTransform(scrollYProgress, [0, 0.31], [-95, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.31], [1.08, 1]);

  return (
    <div ref={ref} className="w-full">
      <motion.article
        className="border-ink/15 flex w-full flex-col items-start gap-[14px] border-t pt-[20px] md:gap-[30px] md:pt-[19px] lg:flex-row lg:gap-[50px]"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ amount: 0.2, once: true }}
        transition={{ duration: 1.5, ease: EASE }}
        style={reduce ? undefined : { y }}
      >
        {/* Top row: number + title side-by-side */}
        <div className="flex w-full flex-row items-baseline gap-[14px] md:gap-[30px] lg:contents">
          <span className="text-ink block w-[24px] shrink-0 font-sans text-[14px] leading-[16.8px] font-medium tracking-[-0.03em] md:text-[18px] md:leading-[21.6px] lg:text-[20px] lg:leading-[24px]">
            {service.number}
          </span>
          <h3 className="text-ink block w-full font-serif text-[32px] leading-[32px] font-normal tracking-[-0.04em] md:text-[48px] md:leading-[48px] lg:w-[410px] lg:shrink-0 lg:text-[60px] lg:leading-[60px]">
            {service.title}
          </h3>
        </div>
        {/* Bottom row at tablet: description on left, image on right */}
        <div className="flex w-full flex-col gap-[14px] md:flex-row md:gap-[60px] lg:contents">
          <p className="text-ink block w-full font-sans text-[14px] leading-[16.8px] font-normal tracking-[-0.03em] md:flex-[405] md:text-[18px] md:leading-[21.6px] md:tracking-[-0.04em] lg:w-[378px] lg:flex-initial lg:text-[20px] lg:leading-[24px] lg:font-medium lg:tracking-[-0.03em]">
            {service.description}
          </p>
          <ServiceImage
            src={service.image}
            alt={service.title}
            imagePosition={service.imagePosition}
            scale={reduce ? undefined : scale}
          />
        </div>
      </motion.article>
    </div>
  );
};

export const ServicesSection = () => {
  const content = getContent(useLocale());
  const data = content.services;
  const t = useTranslations('servicesSection');
  const tc = useTranslations('common');

  return (
    <section
      data-framer-name="Section - Services"
      className="bg-cream relative z-[2] flex w-full flex-col gap-[40px] px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]"
    >
      <header className="flex w-full flex-col">
        <MotionH2>{t('line1')}</MotionH2>
        <MotionH2 italic delay={0.2}>
          {t('line2')}
        </MotionH2>
      </header>

      <div className="flex w-full flex-col gap-[20px]">
        {data.map((service) => (
          <ServiceRow key={service.number} service={service} />
        ))}
      </div>

      <footer className="flex w-full flex-col items-center justify-center gap-[20px] text-center md:gap-[30px]">
        <motion.p
          className="text-ink w-full max-w-full text-center font-serif text-[24px] leading-[24px] md:w-[550px] md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ amount: 0.4, once: true }}
          transition={{ duration: 1.5, ease: EASE }}
        >
          {t('intro')}
        </motion.p>
        <Link
          href="/services"
          className="text-ink inline-block w-fit font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
        >
          <MxpSlideUnderline>{tc('viewAllServices')}</MxpSlideUnderline>
        </Link>
      </footer>
    </section>
  );
};
