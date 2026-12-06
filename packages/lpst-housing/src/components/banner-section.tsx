'use client';

import { motion } from 'framer-motion';

import { ParallaxImage } from '@/components/motion/parallax-image';
import { ProgressiveBlur } from '@/components/progressive-blur';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { Link } from '@/i18n/navigation';

interface BannerProps {
  imageSrc: string;
  imageAlt: string;
  bigWords: string[];
  italicWord?: number;
  spacedHeading: string;
  /** Desktop subtitle width in px (Banner1=600, Banner2=450) */
  subtitleWidth?: number;
  ctaLabel?: string;
  ctaHref?: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;

// Bundle banner image wrapper mask: fades the image to 50% alpha at the BOTTOM,
// revealing the dark section background (#170f0b) — a bottom vignette behind the
// subtitle. CSS `0deg` points up, so `to top` here: 0.5 alpha at bottom -> 1 at top.
const BANNER_MASK =
  'linear-gradient(to top, rgba(0,0,0,0.5) 0%, rgba(0,0,0,1) 100%)';

// Bundle banner big words: opacity 0->1 + filter blur(10px)->blur(0px), 1.2s,
// ease-out, NO translate. Stacked/column words stagger 200ms (each is a line).
const blurWord = {
  hidden: { filter: 'blur(10px)', opacity: 0 },
  visible: { filter: 'blur(0px)', opacity: 1 },
};

const wordAlignment = (index: number, count: number): string => {
  if (index === 0) {
    return 'text-left';
  }

  if (index === count - 1) {
    return 'text-right';
  }

  return 'text-center';
};

export const BannerSection = ({
  imageSrc,
  imageAlt,
  bigWords,
  italicWord = 1,
  spacedHeading,
  subtitleWidth = 600,
  ctaLabel,
  ctaHref,
}: BannerProps) => {
  const nonItalic = bigWords.slice(0, italicWord);
  const italics = bigWords.slice(italicWord);
  const useTwoCol = nonItalic.length === 1 && italics.length >= 2;

  // Bundle subtitle width ladder differs per banner: Banner 1 (600) → 500 tablet → 390
  // phone; Banner 2 (450) stays 450 at every breakpoint. Derive from the desktop width.
  const subMd = subtitleWidth >= 600 ? 500 : subtitleWidth;
  const subPhone = subtitleWidth >= 600 ? 390 : subtitleWidth;

  // Mobile size is a clamp (not a fixed 64px) so long French words never clip on
  // narrow/zoomed phones (≤375px / iOS Display Zoom). Caps at 64px so normal phones
  // are unchanged; only shrinks below ~376px. leading-[0.9] tracks the scaled size
  // (= the old 57.6/64). md:/lg: keep the fixed bundle sizes (ample width there).
  const wordClass =
    'inline-block font-serif text-[clamp(44px,17vw,64px)] font-normal leading-[0.9] text-cream md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]';

  const word = (
    text: string,
    delay: number,
    italic = false,
    extra = '',
    keyId?: string | number
  ) => (
    <motion.span
      key={keyId}
      className={`${wordClass} ${italic ? 'italic' : ''} ${extra}`}
      initial="hidden"
      whileInView="visible"
      viewport={{ amount: 0.4, once: true }}
      variants={blurWord}
      transition={{ delay, duration: 1.2, ease: EASE }}
    >
      {text}
    </motion.span>
  );

  const subtitleStyle: React.CSSProperties & {
    '--sub-w': string;
    '--sub-w-md': string;
    '--sub-w-phone': string;
  } = {
    '--sub-w': `${subtitleWidth}px`,
    '--sub-w-md': `${subMd}px`,
    '--sub-w-phone': `${subPhone}px`,
  };

  return (
    <section
      data-framer-name="Section - Banner"
      className="relative z-[2] flex aspect-[1.6/1] min-h-[450px] w-full items-center justify-center overflow-hidden bg-[#170f0b]"
    >
      <ParallaxImage
        src={imageSrc}
        alt={imageAlt}
        fill
        priority
        sizes="100vw"
        className="object-cover"
        containerStyle={{
          WebkitMaskImage: BANNER_MASK,
          filter: 'brightness(0.9)',
          maskImage: BANNER_MASK,
        }}
      />

      <ProgressiveBlur />

      <div className="absolute inset-x-0 top-1/2 z-[2] flex -translate-y-1/2 justify-center px-[14px] md:px-[50px] lg:px-0">
        <div
          className={`flex w-full max-w-[1340px] flex-col items-center md:flex-row ${useTwoCol ? 'md:justify-between' : ''}`}
        >
          {useTwoCol ? (
            <>
              <div className="w-full text-left md:flex-1">
                {word(nonItalic[0], 0)}
              </div>
              <div className="w-full text-right md:flex-1">
                {italics.map((w, i) =>
                  word(
                    w,
                    0.2 + i * 0.08,
                    true,
                    i > 0 ? 'ml-[20px]' : '',
                    `it-${i}`
                  )
                )}
              </div>
            </>
          ) : (
            bigWords.map((w, i) => {
              const align = wordAlignment(i, bigWords.length);

              return (
                <div key={i} className={`w-full md:flex-1 ${align}`}>
                  {word(w, i * 0.2, i >= italicWord)}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Subtitle + optional CTA: a bottom-anchored centered column (50px from the
          banner bottom). Banner 1 has no CTA, so the subtitle alone sits at bottom-50;
          Banner 2's CTA sits at bottom-50 and pushes the subtitle up by the 30px gap. */}
      <div className="absolute inset-x-0 bottom-[20px] z-[1] flex flex-col items-center gap-[20px] px-[14px] md:bottom-[50px] md:gap-[30px] md:px-0">
        <motion.p
          className="text-cream w-full max-w-[var(--sub-w-phone)] text-center font-serif text-[24px] leading-[26px] font-normal md:w-[var(--sub-w-md)] md:max-w-none md:text-[32px] md:leading-[32px] lg:w-[var(--sub-w)] lg:text-[40px] lg:leading-[40px]"
          style={subtitleStyle}
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ amount: 0.4, once: true }}
          transition={{ delay: 0.2, duration: 1.5, ease: EASE }}
        >
          {spacedHeading}
        </motion.p>

        {ctaLabel && ctaHref ? (
          <motion.div
            className="flex leading-none"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ amount: 0.4, once: true }}
            transition={{ delay: 0.6, duration: 1.5, ease: EASE }}
          >
            <Link
              href={ctaHref}
              className="text-cream inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px] lg:tracking-[-0.16px]"
            >
              <MxpSlideUnderline>{ctaLabel}</MxpSlideUnderline>
            </Link>
          </motion.div>
        ) : null}
      </div>
    </section>
  );
};
