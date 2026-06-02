"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { motion, useAnimationFrame, useReducedMotion } from "framer-motion";
import { MotionH2 } from "@/components/motion/MotionH2";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { useLocale } from "next-intl";
import { getContent } from "@/content";
import type { Locale } from "@/i18n/routing";

const EASE = [0.16, 1, 0.3, 1] as const;

export function GallerySection() {
  const content = getContent(useLocale() as Locale);
  // Duplicate for a seamless marquee loop (CSS translates the track -50%).
  const looped = [...content.galleryImages, ...content.galleryImages, ...content.galleryImages, ...content.galleryImages];
  const reduce = useReducedMotion();
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Bundle effect: each slide scales from 0.9 (off-centre) up to 1.0 as its
  // centre passes the viewport centre, so the focused image (576×476) grows out
  // of the row of smaller ones (518×429). The scale is visual-only (transform),
  // so the layout pitch stays fixed and neighbours never reflow.
  useAnimationFrame(() => {
    if (reduce) return;
    const center = window.innerWidth / 2;
    for (const el of itemRefs.current) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const dist = Math.abs(r.left + r.width / 2 - center);
      const pitch = el.offsetWidth + 10;
      const s = 0.9 + 0.1 * Math.max(0, 1 - dist / pitch);
      el.style.transform = `scale(${s.toFixed(4)})`;
    }
  });

  return (
    <section
      data-framer-name="Section - Gallery"
      className="relative z-[2] flex w-full flex-col gap-[30px] overflow-hidden bg-cream md:gap-[60px] lg:gap-[100px]"
    >
      <header className="flex w-full flex-col items-center gap-[14px] px-[14px] md:gap-[20px] md:px-[50px]">
        <div className="flex flex-col items-center">
          <MotionH2>Experience Bellevoire</MotionH2>
          <MotionH2 italic delay={0.2}>in Pictures</MotionH2>
        </div>
        <motion.p
          className="w-full max-w-full text-center font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:w-[500px] lg:text-[16px] lg:leading-[22.4px]"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 1.5, delay: 0.24, ease: EASE }}
        >
          Step inside the world of Bellevoire through our gallery—where timeless interiors, elegant details, and enchanting Parisian scenes come together to tell the story of your next unforgettable escape.
        </motion.p>
        <motion.div
          className="flex leading-none"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 1.5, delay: 0.36, ease: EASE }}
        >
          <Link
            href="/gallery"
            className="inline-block font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
          >
            <MxpSlideUnderline>View Gallery</MxpSlideUnderline>
          </Link>
        </motion.div>
      </header>

      <div className="w-full overflow-hidden">
        <div className="flex w-max animate-marquee gap-[10px]">
          {looped.map((img, i) => (
            <div
              key={`${img.src}-${i}`}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              className="relative h-[290px] w-[351px] shrink-0 overflow-hidden md:h-[33vw] md:w-[40vw] lg:h-[476px] lg:w-[576px]"
            >
              <Image
                src={img.src}
                alt={img.alt}
                fill
                sizes="(min-width: 810px) 576px, 290px"
                className="object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
