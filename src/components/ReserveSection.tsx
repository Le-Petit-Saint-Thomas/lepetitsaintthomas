"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { StarMarkIcon } from "@/components/icons";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

/**
 * Bundle's Reserve card is SCROLL-LINKED (with an eased lag): it sits tilted at
 * -15° + y=300 while the section is well below the viewport, then unrotates
 * linearly to 0° / y=0, fully settling once the section top reaches the viewport
 * top (and staying upright thereafter).
 *
 * Measured at rest (fresh scroll-down, settled) at 1440px (section_h=960, vp=900
 * → useScroll range 1860px). clipTopVp → (rotate°, translateY px):
 *   300 → (-12, 240)   150 → (-8.3, 165)   0 → (-4.5, 90)   -150 → (-0.8, 15)   -180 → (0, 0)
 * i.e. linear rotate = -0.025·clipTopVp - 4.5 (so the card still rests ~-4.5° when
 * centred), y = -20·rotate, clamped to [-15,0]/[300,0]. In scrollYProgress terms
 * (progress = (900-clipTopVp)/1860): -15 at 0.258, 0 at 0.5806.
 */
export function ReserveSection() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });

  const rotate = useTransform(scrollYProgress, [0.258, 0.5806], [-15, 0]);
  const y = useTransform(scrollYProgress, [0.258, 0.5806], [300, 0]);

  return (
    <section
      ref={ref}
      data-framer-name="Section - Reserve"
      className="relative z-[2] flex h-[500px] w-full items-center justify-center overflow-hidden bg-cream md:aspect-[1.5/1] md:h-auto"
    >
      {/* Bundle bg is a parallax layer: 1008px in the 960 clip (48px overflow,
          top-aligned), translateY -100 -> +107 across the traversal (slope 0.111). */}
      <ParallaxImage
        src="/images/reserve-bedroom.jpeg"
        alt="Bellevoire bedroom with curtains and canyon view"
        fill
        sizes="100vw"
        className="object-cover"
        containerStyle={{ filter: "brightness(0.8)" }}
      />

      <motion.div
        className="relative z-[1] flex w-[calc(100%-28px)] max-w-[600px] flex-col items-center justify-center gap-[20px] bg-cream px-[20px] py-[40px] text-center text-ink md:gap-[30px] md:p-[50px] lg:h-[600px] lg:max-w-[800px] lg:p-[50px]"
        style={{ transformOrigin: "50% 50%", rotate, y }}
      >
        <StarMarkIcon className="h-[28px] w-[35px] text-ink md:h-[40px] md:w-[50px]" />

        {/* Bundle groups the heading + paragraph in one flex-col (gap 10), then the
            card's gap (30) separates [icon] / [heading+para] / [CTA]. */}
        <div className="flex flex-col items-center gap-[10px]">
          <h2 className="font-serif text-[40px] font-normal italic leading-[36px] text-ink md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
            Reserve Your Stay
          </h2>

          <p className="w-full font-sans text-[14px] font-normal leading-[20px] tracking-[-0.04em] text-ink md:w-[450px] md:text-[16px] md:leading-[22.4px]">
            Booking with Bellevoire means more than just selecting dates — it&rsquo;s about tailoring every detail to suit your stay. Whether you&rsquo;d like to include curated add-on services or keep things minimal, you have full control over your experience.
          </p>
        </div>

        <div className="flex leading-none">
          <Link
            href="/book"
            className="inline-block font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
          >
            <MxpSlideUnderline>BOOK NOW</MxpSlideUnderline>
          </Link>
        </div>
      </motion.div>
    </section>
  );
}
