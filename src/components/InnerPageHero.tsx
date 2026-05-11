"use client";

import Image from "next/image";
import { motion, useScroll, useTransform, useReducedMotion } from "framer-motion";
import { useRef, Fragment } from "react";
import { AnimatedChars } from "@/components/motion/AnimatedChars";

type InnerPageHeroProps = {
  eyebrow?: string;
  titleLine1: string;
  titleLine2: string;
  italicLine?: 1 | 2;
  tagline?: string;
  imageSrc: string;
  imageAlt: string;
  size?: "default" | "large";
};

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Inner-page hero animation profile (matches bellevoire.framer.website):
 *  - Background image: scale(1.2) → scale(1) over ~2s.
 *  - Header itself: scroll-linked translateY(0 → -80px) for a slow parallax.
 *  - Image wrapper: scroll-fades opacity 1 → 0.4 across hero range.
 *  - Title h1 lines (per WORD): opacity 0.001 + filter:blur(10px) + translateY(20px)
 *    → opacity 1, filter:blur(0), translateY(0). Stagger between words.
 *  - Eyebrow + tagline (per CHARACTER): opacity 0.001 → 1 (no Y, no blur).
 */
export function InnerPageHero({
  eyebrow,
  titleLine1,
  titleLine2,
  italicLine = 2,
  tagline,
  imageSrc,
  imageAlt,
  size = "default",
}: InnerPageHeroProps) {
  const reduce = useReducedMotion();
  const headerRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: headerRef,
    offset: ["start start", "end start"],
  });
  // Bundle behavior at 1440x900: header translateY(0 → -80) over the hero scroll.
  // useScroll progress 0..1 spans the entire hero traversal, so map to 0..-80.
  const headerY = useTransform(scrollYProgress, [0, 1], [0, -80]);
  // Image wrapper opacity scroll-fade: 1 → 0.4 over hero range.
  const imgOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0.4]);

  const isLarge = size === "large";
  const titleClass = isLarge
    ? "font-serif text-[clamp(56px,12vw,200px)] font-normal leading-[0.92] text-cream"
    : "font-serif text-[64px] font-normal leading-[57.6px] text-cream md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]";

  return (
    <motion.header
      ref={headerRef}
      className="relative z-[1] flex h-[100vh] w-full flex-col items-center overflow-hidden bg-ink"
      style={reduce ? undefined : { y: headerY, willChange: "transform" }}
    >
      <motion.div
        className="absolute inset-0"
        initial={reduce ? false : { scale: 1.2 }}
        animate={reduce ? undefined : { scale: 1 }}
        transition={{ duration: 2, ease: EASE }}
        style={reduce ? undefined : { opacity: imgOpacity }}
      >
        <Image src={imageSrc} alt={imageAlt} fill priority sizes="100vw" className="object-cover" />
      </motion.div>

      <div className="absolute left-0 right-0 top-1/2 z-[1] flex w-full -translate-y-1/2 justify-center px-[14px] md:px-[50px]">
        <div className="flex w-full max-w-[1340px] flex-col items-center justify-center gap-x-[20px] gap-y-[6px] md:gap-y-0">
          <h1 className={`text-center ${titleClass}${italicLine === 1 ? " italic" : ""}`}>
            <BlurWordReveal text={titleLine1} delay={0.1} />
          </h1>
          <h1 className={`text-center ${titleClass}${italicLine === 2 ? " italic" : ""}`}>
            <BlurWordReveal text={titleLine2} delay={0.2} />
          </h1>
        </div>
      </div>

      {(eyebrow || tagline) ? (
        <div className="absolute bottom-[70px] left-0 right-0 z-[1] flex flex-col items-center gap-[14px] px-[14px] text-center md:bottom-[50px] md:gap-[20px] md:px-[50px]">
          {eyebrow ? (
            <p className="font-sans text-[12px] font-semibold uppercase leading-[16px] tracking-[-0.01em] text-cream lg:text-[16px]">
              <AnimatedChars
                text={eyebrow}
                staggerDelay={0.012}
                initialDelay={0.5}
                duration={0.6}
                opacityOnly
              />
            </p>
          ) : null}
          {tagline ? (
            <p className="max-w-[300px] font-serif text-[24px] font-normal leading-[24px] text-cream md:max-w-[470px] md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
              <AnimatedChars
                text={tagline}
                staggerDelay={0.012}
                initialDelay={0.7}
                duration={0.6}
                opacityOnly
              />
            </p>
          ) : null}
        </div>
      ) : null}
    </motion.header>
  );
}

/**
 * Per-word blur reveal — matches the bundle's title spans:
 *   `display:inline-block; opacity:0.001; filter:blur(10px); transform:translateY(20px)`
 *   → `opacity:1; filter:blur(0); transform:none`
 * Used for inner-page hero h1 lines and hotel detail hero titles.
 */
export function BlurWordReveal({
  text,
  delay = 0,
  whileInView = false,
}: {
  text: string;
  delay?: number;
  /** When true, triggers the reveal on viewport entry instead of mount. */
  whileInView?: boolean;
}) {
  const reduce = useReducedMotion();
  const words = text.split(/(\s+)/);
  const trigger = whileInView
    ? { whileInView: reduce ? undefined : "visible", viewport: { once: true, amount: 0.4 } }
    : { animate: reduce ? undefined : "visible" };
  return (
    <motion.span
      className="inline-block"
      initial={reduce ? false : "hidden"}
      transition={{ staggerChildren: 0.08, delayChildren: delay }}
      {...trigger}
    >
      {words.map((w, i) => {
        if (/^\s+$/.test(w)) return <Fragment key={`s-${i}`}>{w}</Fragment>;
        return (
          <motion.span
            key={`w-${i}`}
            className="inline-block whitespace-nowrap"
            variants={{
              hidden: { opacity: 0, y: 20, filter: "blur(10px)" },
              visible: { opacity: 1, y: 0, filter: "blur(0px)" },
            }}
            transition={{ duration: 0.9, ease: EASE }}
            style={{ willChange: "transform, opacity, filter" }}
          >
            {w}
          </motion.span>
        );
      })}
    </motion.span>
  );
}
