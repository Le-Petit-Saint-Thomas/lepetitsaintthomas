"use client";

import { motion, useReducedMotion } from "framer-motion";

type AnimatedCharsProps = {
  text: string;
  className?: string;
  charClassName?: string;
  staggerDelay?: number;
  initialDelay?: number;
  duration?: number;
  once?: boolean;
  viewportAmount?: number;
  /** When true, characters animate opacity-only (no Y translation). Bundle's
   *  taglines/eyebrows on inner pages match this — `transform: none` from
   *  `opacity: 0.001` to `opacity: 1`. Default false to preserve existing
   *  HeroSection / BannerSection / ServicesSection animations. */
  opacityOnly?: boolean;
};

export function AnimatedChars({
  text,
  className,
  charClassName,
  staggerDelay = 0.025,
  initialDelay = 0,
  duration = 0.7,
  once = true,
  viewportAmount = 0.4,
  opacityOnly = false,
}: AnimatedCharsProps) {
  const reduce = useReducedMotion();
  // Split into words to keep word-level wrapping; each char is its own span
  const words = text.split(/(\s+)/);
  let charIndex = 0;
  return (
    <motion.span
      className={className}
      initial={reduce ? false : "hidden"}
      whileInView={reduce ? undefined : "visible"}
      viewport={reduce ? undefined : { once, amount: viewportAmount }}
    >
      {words.map((word, wi) => {
        if (/^\s+$/.test(word)) {
          return (
            <span key={`s-${wi}`} aria-hidden>
              {word}
            </span>
          );
        }
        return (
          <span key={`w-${wi}`} className="inline-block whitespace-nowrap">
            {Array.from(word).map((ch) => {
              const idx = charIndex++;
              return (
                <motion.span
                  key={`${ch}-${idx}`}
                  className={`inline-block ${charClassName ?? ""}`}
                  variants={{
                    hidden: opacityOnly ? { opacity: 0 } : { opacity: 0, y: "0.4em" },
                    visible: {
                      opacity: 1,
                      ...(opacityOnly ? {} : { y: 0 }),
                      transition: { duration, delay: initialDelay + idx * staggerDelay, ease: [0.16, 1, 0.3, 1] as const },
                    },
                  }}
                  style={{ willChange: "transform, opacity" }}
                >
                  {ch}
                </motion.span>
              );
            })}
          </span>
        );
      })}
    </motion.span>
  );
}
