"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { AnimatedChars } from "@/components/motion/AnimatedChars";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

type BannerProps = {
  imageSrc: string;
  imageAlt: string;
  bigWords: string[];
  italicWord?: number;
  spacedHeading: string;
  /** Desktop subtitle width in px (Banner1=600, Banner2=450) */
  subtitleWidth?: number;
  /** Desktop subtitle top offset in px (deprecated — subtitle is now bottom-anchored to match bundle). */
  subtitleTopLg?: number;
  ctaLabel?: string;
  ctaHref?: string;
};

export function BannerSection({
  imageSrc,
  imageAlt,
  bigWords,
  italicWord = 1,
  spacedHeading,
  subtitleWidth = 600,
  ctaLabel,
  ctaHref,
}: BannerProps) {
  // Layout rule:
  //   - 3 separate columns (no italic grouping) when ALL words are non-italic OR each group has ≤1 word
  //   - 2 columns grouped by italic state when one group has >1 word
  // Simpler heuristic: if italicWord === 1 (single non-italic prefix, italic suffix of >=2 words) → 2 columns.
  // Otherwise render 3 separate columns spread evenly with text-align left/center/right.
  const nonItalic = bigWords.slice(0, italicWord);
  const italics = bigWords.slice(italicWord);
  const useTwoCol = nonItalic.length === 1 && italics.length >= 2;

  const wordClass =
    "inline-block font-serif text-[64px] font-normal leading-[57.6px] text-cream md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]";

  return (
    <section
      data-framer-name="Section - Banner"
      className="relative z-[2] flex aspect-[1.6/1] min-h-[450px] w-full items-center justify-center overflow-hidden"
    >
      <ParallaxImage
        src={imageSrc}
        alt={imageAlt}
        fill
        priority
        sizes="100vw"
        className="object-cover"
        distance={180}
      />

      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-center px-[14px] md:px-[50px] lg:px-0">
        <div className={`flex w-full max-w-[1340px] flex-row items-center ${useTwoCol ? "justify-between" : ""}`}>
          {useTwoCol ? (
            <>
              <div className="flex-1 text-left">
                <motion.span
                  className={wordClass}
                  initial={{ opacity: 0, y: 60 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.4 }}
                  transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] as const }}
                >
                  {nonItalic[0]}
                </motion.span>
              </div>
              <div className="flex-1 text-right">
                {italics.map((word, i) => (
                  <motion.span
                    key={i}
                    className={`${wordClass} italic ${i > 0 ? "ml-[20px]" : ""}`}
                    initial={{ opacity: 0, y: 60 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 1, delay: 0.12 + i * 0.12, ease: [0.16, 1, 0.3, 1] as const }}
                  >
                    {word}
                  </motion.span>
                ))}
              </div>
            </>
          ) : (
            // 3 separate columns, text-align left / center / right by index
            bigWords.map((word, i) => {
              const align = i === 0 ? "text-left" : i === bigWords.length - 1 ? "text-right" : "text-center";
              return (
                <div key={i} className={`flex-1 ${align}`}>
                  <motion.span
                    className={`${wordClass} ${i >= italicWord ? "italic" : ""}`}
                    initial={{ opacity: 0, y: 60 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 1, delay: i * 0.12, ease: [0.16, 1, 0.3, 1] as const }}
                  >
                    {word}
                  </motion.span>
                </div>
              );
            })
          )}
        </div>
      </div>

      <p
        className="absolute inset-x-0 bottom-[20px] mx-auto w-full max-w-full px-[14px] text-center font-serif text-[24px] font-normal leading-[26px] text-cream md:bottom-[50px] md:w-[500px] md:px-0 md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px] lg:[width:var(--sub-w)]"
        style={
          {
            "--sub-w": `${subtitleWidth}px`,
          } as React.CSSProperties
        }
      >
        <AnimatedChars text={spacedHeading} staggerDelay={0.012} initialDelay={0.2} duration={0.6} viewportAmount={0.4} />
      </p>

      {ctaLabel && ctaHref ? (
        <motion.div
          className="absolute bottom-[40px] md:bottom-[60px] lg:bottom-[67px]"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.8, delay: 0.8, ease: [0.16, 1, 0.3, 1] as const }}
        >
          <Link
            href={ctaHref}
            className="inline-block font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream lg:text-[16px] lg:leading-[16px] lg:tracking-[-0.16px]"
          >
            <MxpSlideUnderline>{ctaLabel}</MxpSlideUnderline>
          </Link>
        </motion.div>
      ) : null}
    </section>
  );
}
