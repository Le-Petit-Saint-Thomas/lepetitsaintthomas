"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, type Variants } from "framer-motion";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

const EASE = [0.16, 1, 0.3, 1] as const;

const headingVariants: Variants = {
  hidden: { opacity: 0, y: 40 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.9, delay: i * 0.12, ease: EASE },
  }),
};

export function AboutSection() {
  return (
    <section
      data-framer-name="Section - About"
      className="relative z-[2] flex w-full flex-col items-start justify-center gap-[40px] overflow-hidden bg-cream md:gap-[60px] lg:gap-[100px]"
    >
      <motion.div
        className="mx-auto flex w-full max-w-full flex-col items-center px-[14px] md:w-[600px] md:px-0 lg:w-[800px]"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.3 }}
      >
        <div className="flex w-full flex-col">
          <motion.h2 custom={0} variants={headingVariants} className="block w-full text-left font-serif text-[40px] font-normal leading-[36px] text-ink md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
            Welcome to Bellevoire
          </motion.h2>
          <motion.h2 custom={1} variants={headingVariants} className="block w-full text-center font-serif text-[40px] font-normal leading-[36px] text-ink md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
            Your Elegant Retreat
          </motion.h2>
          <motion.h2 custom={2} variants={headingVariants} className="block w-full text-right font-serif text-[40px] font-normal italic leading-[36px] text-ink md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
            in the Heart of Paris
          </motion.h2>
        </div>

        <motion.p
          custom={3}
          variants={headingVariants}
          className="mt-[14px] w-full max-w-full text-center font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:mt-[30px] md:w-[600px] lg:mt-[50px] lg:text-[16px] lg:leading-[22.4px]"
        >
          We provide an experience of refined comfort, timeless elegance, and
          heartfelt hospitality. Nestled in the romantic city of Paris, France,
          our collection of three distinguished hotels invites travelers from
          around the world to immerse themselves in the charm and culture of
          the City of Light.
        </motion.p>

        <motion.div custom={4} variants={headingVariants} className="mt-[14px] leading-[16px] md:mt-[30px] md:leading-[12px] lg:mt-[10px] lg:leading-[16px]">
          <Link
            href="/about"
            className="inline-block font-sans text-[12px] font-semibold uppercase tracking-[-0.01em] leading-[12px] text-ink lg:text-[16px] lg:leading-[16px]"
          >
            <MxpSlideUnderline>More About us</MxpSlideUnderline>
          </Link>
        </motion.div>
      </motion.div>

      <div className="relative mx-auto h-[200px] w-full max-w-full overflow-hidden md:h-auto md:w-full md:aspect-[20/9] lg:aspect-auto lg:h-[648px] lg:w-[1152px]">
        <Image
          src="/images/about-main.jpeg"
          alt="Bellevoire interior"
          fill
          sizes="(min-width: 1152px) 1152px, 100vw"
          className="object-cover"
        />
      </div>
    </section>
  );
}
