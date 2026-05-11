"use client";

import Link from "next/link";
import Image from "next/image";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { StarMarkIcon } from "@/components/icons";
import { MxpSlideUnderline } from "@/components/SlideUnderline";

/**
 * Bundle's Reserve card animation is SCROLL-LINKED, not a one-shot entrance.
 * The card stays tilted at -15° + y=300 while the section is below the viewport
 * and through most of its visible range, then progressively unrotates to 0°
 * and translates back to y=0 as the user scrolls past.
 *
 * Captured from bellevoire.framer.website at 1440px:
 *   scrollOffset ≈ -400 → rotate(-15deg) translateY(300px)
 *   scrollOffset ≈ 0    → rotate(-5.8deg) translateY(116px)
 *   scrollOffset ≈ +200 → rotate(-1deg)   translateY(20.9px)
 *
 * `useScroll` with default `start end` / `end start` offsets gives 0..1
 * progress over the entire viewport-traversal of the section. The transform
 * keyframes [-15..0] over [0..0.7] make the bulk of the rotation happen in
 * the first ~70% of the scroll range, matching bundle's ease-out curve.
 */
export function ReserveSection() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });

  // Bundle's active rotation range maps to scrollYProgress ~0.27 to ~0.6
  // (derived from measurements at 1440px where section_h=960 and vp_h=900,
  // total useScroll range = 1860px). Outside this range the values clamp.
  const rotate = useTransform(scrollYProgress, [0.27, 0.6], [-15, 0]);
  const y = useTransform(scrollYProgress, [0.27, 0.6], [300, 0]);

  return (
    <section
      ref={ref}
      data-framer-name="Section - Reserve"
      className="relative z-[2] flex h-[500px] w-full items-center justify-center overflow-hidden bg-cream md:aspect-[1.5/1] md:h-auto"
    >
      <Image
        src="/images/reserve-bedroom.jpeg"
        alt="Bellevoire bedroom with curtains and canyon view"
        fill
        sizes="100vw"
        className="object-cover"
        priority={false}
      />

      <motion.div
        className="relative z-[1] flex w-[calc(100%-28px)] max-w-[800px] flex-col items-center justify-center gap-[20px] bg-cream px-[20px] py-[40px] text-center text-ink md:gap-[30px] md:px-[40px] md:py-[60px] lg:h-[600px] lg:p-[50px]"
        style={{ transformOrigin: "50% 50%", rotate, y }}
      >
        <StarMarkIcon className="h-[20px] w-[24px] text-ink md:h-[24px] md:w-[30px]" />

        <h2 className="font-serif text-[40px] font-normal italic leading-[36px] text-ink md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
          Reserve Your Stay
        </h2>

        <p className="w-full max-w-[640px] font-sans text-[14px] font-normal leading-[20px] tracking-[-0.04em] text-ink md:text-[16px] md:leading-[22.4px]">
          Booking with Bellevoire means more than just selecting dates — it&rsquo;s about tailoring every detail to suit your stay. Whether you&rsquo;d like to include curated add-on services or keep things minimal, you have full control over your experience.
        </p>

        <div className="mt-[10px]">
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
