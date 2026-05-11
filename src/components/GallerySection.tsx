"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { MotionH2 } from "@/components/motion/MotionH2";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { galleryImages } from "@/lib/content";

export function GallerySection() {
  // Duplicate for seamless marquee loop
  const looped = [...galleryImages, ...galleryImages, ...galleryImages, ...galleryImages];

  return (
    <section
      data-framer-name="Section - Gallery"
      className="relative z-[2] flex w-full flex-col gap-[30px] overflow-hidden bg-cream md:gap-[60px] lg:gap-[100px]"
    >
      <header className="flex w-full flex-col items-center gap-[14px] px-[14px] md:gap-[20px] md:px-[50px]">
        <div className="flex flex-col items-center">
          <MotionH2>Experience Bellevoire</MotionH2>
          <MotionH2 italic delay={0.12}>in Pictures</MotionH2>
        </div>
        <motion.p
          className="w-full max-w-full text-center font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:w-[500px] lg:text-[16px] lg:leading-[22.4px]"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.9, delay: 0.24, ease: [0.16, 1, 0.3, 1] as const }}
        >
          Step inside the world of Bellevoire through our gallery—where timeless interiors, elegant details, and enchanting Parisian scenes come together to tell the story of your next unforgettable escape.
        </motion.p>
        <motion.div
          className="leading-[16px]"
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.7, delay: 0.36, ease: [0.16, 1, 0.3, 1] as const }}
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
