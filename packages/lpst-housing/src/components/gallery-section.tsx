'use client';

import { motion, useAnimationFrame, useReducedMotion } from 'framer-motion';
import { useLocale, useTranslations } from 'next-intl';
import Image from 'next/image';
import { useRef } from 'react';

import { MotionH2 } from '@/components/motion/motion-h-2';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { getContent } from '@/content';
import { Link } from '@/i18n/navigation';

const EASE = [0.16, 1, 0.3, 1] as const;

export const GallerySection = () => {
  const t = useTranslations('gallerySection');
  const tc = useTranslations('common');
  const content = getContent(useLocale());

  // Duplicate for a seamless marquee loop (CSS translates the track -50%).
  const looped = [
    ...content.galleryImages,
    ...content.galleryImages,
    ...content.galleryImages,
    ...content.galleryImages,
  ];

  const reduce = useReducedMotion();
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Bundle effect: each slide scales from 0.9 (off-centre) up to 1.0 as its
  // centre passes the viewport centre, so the focused image (576×476) grows out
  // of the row of smaller ones (518×429). The scale is visual-only (transform),
  // so the layout pitch stays fixed and neighbours never reflow.
  useAnimationFrame(() => {
    if (reduce) {
      return;
    }

    const center = window.innerWidth / 2;

    for (const el of itemRefs.current) {
      if (!el) {
        continue;
      }

      const r = el.getBoundingClientRect();
      const dist = Math.abs(r.left + r.width / 2 - center);
      const pitch = el.offsetWidth + 10;
      const s = 0.9 + 0.1 * Math.max(0, 1 - dist / pitch);
      el.style.transform = `scale(${s.toFixed(4)})`;
    }
  });

  return (
    <section
      data-framer-name="Section - Gallery"
      className="bg-cream relative z-[2] flex w-full flex-col gap-[30px] overflow-hidden md:gap-[60px] lg:gap-[100px]"
    >
      <header className="flex w-full flex-col items-center gap-[14px] px-[14px] md:gap-[20px] md:px-[50px]">
        <div className="flex flex-col items-center">
          <MotionH2>{t('headingLine1')}</MotionH2>
          <MotionH2 italic delay={0.2}>
            {t('headingLine2')}
          </MotionH2>
        </div>
        <motion.div
          className="flex leading-none"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ amount: 0.5, once: true }}
          transition={{ delay: 0.36, duration: 1.5, ease: EASE }}
        >
          <Link
            href="/gallery"
            className="text-ink inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
          >
            <MxpSlideUnderline>{tc('viewGallery')}</MxpSlideUnderline>
          </Link>
        </motion.div>
      </header>

      <div className="w-full overflow-hidden">
        <div className="animate-marquee flex w-max gap-[10px]">
          {looped.map((img, i) => (
            <div
              key={`${img.src}-${i}`}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              className="relative h-[290px] w-[351px] shrink-0 overflow-hidden md:h-[33vw] md:w-[40vw] lg:h-[476px] lg:w-[576px]"
            >
              <Image
                src={img.src}
                alt={img.alt}
                fill
                sizes="(min-width: 810px) 576px, 290px"
                className="object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
