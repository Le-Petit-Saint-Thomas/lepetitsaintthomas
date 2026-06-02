"use client";

import Link from "next/link";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

export function AboutSection() {
  return (
    <section
      data-framer-name="Section - About"
      className="relative z-[2] flex w-full flex-col items-start justify-center gap-[40px] overflow-hidden bg-cream md:gap-[60px] lg:gap-[100px]"
    >
      <div className="mx-auto flex w-full max-w-full flex-col items-center px-[14px] md:w-[600px] md:px-0 lg:w-[800px]">
        <div className="flex w-full flex-col">
          <MotionH2 align="left" phoneAlign="center">Welcome to Bellevoire</MotionH2>
          <MotionH2 align="center" phoneAlign="center" delay={0.2}>Your Elegant Retreat</MotionH2>
          <MotionH2 align="right" phoneAlign="center" italic delay={0.4}>in the Heart of Paris</MotionH2>
        </div>

        <AnimatedFadeUp
          as="p"
          delay={0.2}
          className="mt-[14px] w-full max-w-full text-center font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:mt-[30px] md:w-[600px] lg:mt-[50px] lg:text-[16px] lg:leading-[22.4px]"
        >
          We provide an experience of refined comfort, timeless elegance, and
          heartfelt hospitality. Nestled in the romantic city of Paris, France,
          our collection of three distinguished hotels invites travelers from
          around the world to immerse themselves in the charm and culture of
          the City of Light.
        </AnimatedFadeUp>

        <AnimatedFadeUp delay={0.3} className="mt-[14px] leading-[16px] md:mt-[30px] md:leading-[12px] lg:mt-[10px] lg:leading-[16px]">
          <Link
            href="/about"
            className="inline-block font-sans text-[12px] font-semibold uppercase tracking-[-0.01em] leading-[12px] text-ink lg:text-[16px] lg:leading-[16px]"
          >
            <MxpSlideUnderline>More About us</MxpSlideUnderline>
          </Link>
        </AnimatedFadeUp>
      </div>

      <AboutImage />
    </section>
  );
}

/**
 * Left-aligned main image, a fixed 16:9 box (90% phone / 80% tablet+desktop) with the
 * bundle's per-breakpoint scroll parallax (via the shared ParallaxImage: factor 0.27
 * phone / 1.1 tablet / 1.0 desktop).
 */
function AboutImage() {
  return (
    <div className="relative aspect-[16/9] w-[90%] max-w-full overflow-hidden md:w-[80%] lg:w-[80%]">
      <ParallaxImage
        src="/images/about-main.jpeg"
        alt="Bellevoire interior"
        fill
        sizes="(min-width: 1152px) 1152px, 100vw"
        className="object-cover"
      />
    </div>
  );
}
