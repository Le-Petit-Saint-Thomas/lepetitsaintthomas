"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { AnimatedChars } from "@/components/motion/AnimatedChars";

export function HeroSection() {
  return (
    <header
      className="sticky top-0 z-[1] flex h-screen min-h-[640px] w-full items-end justify-center bg-ink"
    >
      <motion.div
        className="absolute inset-0 overflow-hidden"
        initial={{ scale: 1.2 }}
        animate={{ scale: 1 }}
        transition={{ duration: 2, ease: [0.27, 0, 0.51, 1] as const }}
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

      <div className="relative z-[1] flex w-full flex-col items-center gap-[14px] px-[14px] pb-[70px] md:gap-0 md:px-[50px] md:pb-0">
        <p className="w-[200px] text-center font-sans text-[16px] font-normal leading-[19.2px] tracking-[-0.48px] text-cream md:mb-[30px] md:w-[250px] md:text-[18px] md:leading-[21.6px] md:tracking-[-0.54px] lg:mb-[30px] lg:text-[22px] lg:leading-[26.4px] lg:tracking-[-0.66px]">
          <AnimatedChars text="Where Dreams Meet the Beauty of France" staggerDelay={0.018} initialDelay={0.3} duration={0.6} />
        </p>
        <motion.h1
          aria-label="Bellevoire"
          className="text-bellevoire-hero w-full text-center text-cream uppercase"
          initial={{ opacity: 0.001, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", duration: 1.5, bounce: 0, delay: 0.4 }}
        >
          Bellevoire
        </motion.h1>
      </div>
    </header>
  );
}
