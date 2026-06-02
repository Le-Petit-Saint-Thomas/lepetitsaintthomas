"use client";

import Image from "next/image";
import { motion } from "framer-motion";

const EASE = [0.16, 1, 0.3, 1] as const;

export function HeroSection() {
  return (
    <header
      className="sticky top-0 z-[1] flex h-screen min-h-[640px] w-full items-end justify-center bg-ink"
    >
      {/* Bundle hero bg: scale(1.2) -> 1, 2s, 200ms delay, ease-out (Ken-Burns). */}
      <motion.div
        className="absolute inset-0 overflow-hidden"
        initial={{ scale: 1.2 }}
        animate={{ scale: 1 }}
        transition={{ duration: 2, delay: 0.2, ease: EASE }}
      >
        <Image
          src="/images/hero-bg.jpg"
          alt="Bellevoire hotel facade"
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
      </motion.div>

      {/* Content sits at the very bottom; the bundle lets the wordmark's box
          extend ~20px below the fold (empty all-caps descender space). */}
      <div className="relative z-[1] flex w-full flex-col items-center gap-[14px] px-[14px] pb-[70px] md:gap-0 md:px-[50px] md:pb-0 md:translate-y-[20px]">
        {/* Bundle tagline: opacity 0 -> 1, 2s, 400ms delay (block fade). */}
        <motion.p
          className="w-[200px] text-center font-sans text-[16px] font-normal leading-[19.2px] tracking-[-0.48px] text-cream md:mb-[30px] md:w-[250px] md:text-[18px] md:leading-[21.6px] md:tracking-[-0.54px] lg:mb-[30px] lg:text-[22px] lg:leading-[26.4px] lg:tracking-[-0.66px]"
          initial={{ opacity: 0.001 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 2, delay: 0.4, ease: EASE }}
        >
          Where Dreams Meet the Beauty of France
        </motion.p>
        {/* Bundle giant wordmark: Framer fit-text SVG (viewBox 70x14) so the text
            scales to exactly fill the content width. translateY(50px)->0 + opacity,
            1.5s, 800ms delay, ease-out. */}
        <motion.div
          className="w-full"
          initial={{ opacity: 0.001, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.5, delay: 0.8, ease: EASE }}
        >
          <svg
            viewBox="0 0 70 14"
            className="block w-full"
            style={{ overflow: "visible" }}
            role="img"
            aria-label="Bellevoire"
          >
            <foreignObject width="100%" height="100%" style={{ overflow: "visible" }}>
              <h1
                style={{
                  margin: 0,
                  fontFamily: "var(--font-instrument-serif), serif",
                  fontSize: "16px",
                  lineHeight: "0.9em",
                  textAlign: "center",
                  textTransform: "uppercase",
                  color: "var(--color-cream)",
                  whiteSpace: "nowrap",
                }}
              >
                Bellevoire
              </h1>
            </foreignObject>
          </svg>
        </motion.div>
      </div>
    </header>
  );
}
