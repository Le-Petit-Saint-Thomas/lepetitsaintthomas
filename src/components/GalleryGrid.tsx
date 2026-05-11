"use client";

import Image from "next/image";
import { motion, useScroll, useTransform, useReducedMotion } from "framer-motion";
import { useRef } from "react";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import type { GalleryImage } from "@/types/content";

type GalleryGridProps = {
  anchor: string;
  label: string;
  images: GalleryImage[];
  /** When set, render the filter labels INSIDE the left column at md+ (usually only on the FIRST hotel section). */
  filterLabels?: { label: string; anchor: string }[];
};

/**
 * Editorial mason layout used per hotel on /gallery. The bundle's reference
 * grid is a 12-column scheme where each image lives at a specific column-span
 * and column-start with a varied aspect ratio, producing the asymmetric
 * "scrapbook" feel. Layouts repeat in a 10-slot pattern; if a hotel has fewer
 * images (Saint-Germain has 9) the trailing slots are simply unused.
 *
 * At md+ we use a 2-column layout: filter labels (sticky) on the left,
 * masonry image grid on the right (matching the bundle layout at tablet).
 *
 * On mobile (< md) the grid collapses to a single column with each image at
 * its natural ratio (filters render in the page-level nav above).
 */
const SLOTS: { col: string; aspect: string }[] = [
  // Slot 0 — full-width hero
  { col: "md:col-span-12", aspect: "aspect-[3/2]" },
  // Slot 1 — half (left)
  { col: "md:col-span-6", aspect: "aspect-[9/8]" },
  // Slot 2 — half (right)
  { col: "md:col-span-6", aspect: "aspect-[9/12]" },
  // Slot 3 — wide landscape, slight indent
  { col: "md:col-span-10 md:col-start-1", aspect: "aspect-[16/11]" },
  // Slot 4 — small portrait offset right (col-start-4)
  { col: "md:col-start-5 md:col-span-5", aspect: "aspect-[3/4]" },
  // Slot 5 — pair: small left
  { col: "md:col-span-5", aspect: "aspect-[5/4]" },
  // Slot 6 — pair: bigger right
  { col: "md:col-span-7", aspect: "aspect-[1/1]" },
  // Slot 7 — wide landscape offset right (col-start-3)
  { col: "md:col-start-3 md:col-span-10", aspect: "aspect-[16/11]" },
  // Slot 8 — small portrait, left
  { col: "md:col-span-7", aspect: "aspect-[1/1]" },
  // Slot 9 — small landscape, offset right
  { col: "md:col-start-9 md:col-span-4", aspect: "aspect-[5/4]" },
];

export function GalleryGrid({ anchor, label, images, filterLabels }: GalleryGridProps) {
  return (
    <section
      id={anchor}
      className="flex w-full flex-col gap-[60px] scroll-mt-[120px] md:flex-row md:gap-x-[50px] md:gap-y-0 md:px-[50px] lg:gap-x-[100px]"
    >
      {/* Left column — sticky filter labels, only on the first hotel section, only at md+ */}
      {filterLabels ? (
        <aside className="hidden md:block md:w-[183px] md:shrink-0 lg:w-[243px]">
          <div className="sticky top-[120px] flex flex-col gap-[20px]">
            {filterLabels.map((f) => (
              <a
                key={f.anchor}
                href={`#${f.anchor}`}
                className="inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{f.label}</MxpSlideUnderline>
              </a>
            ))}
          </div>
        </aside>
      ) : (
        <div className="hidden md:block md:w-[183px] md:shrink-0 lg:w-[243px]" />
      )}

      <div className="flex w-full flex-col gap-[20px]">
        {/* Section heading retained for accessibility but visually hidden — bundle does not show one */}
        <h2 className="sr-only">{label}</h2>

        <div className="grid w-full grid-cols-1 gap-y-[12px] px-[14px] md:grid-cols-12 md:gap-x-[10px] md:gap-y-[22px] md:px-0 lg:gap-y-[43px]">
          {images.map((img, i) => {
            const slot = SLOTS[i % SLOTS.length]!;
            return (
              <div
                key={`${anchor}-${i}`}
                className={`relative w-full overflow-hidden ${slot.col} ${slot.aspect}`}
              >
                <ParallaxImage src={img.src} alt={img.alt} />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/**
 * Per-image scroll-driven Y parallax. Mirrors the bundle pattern where each
 * gallery image is rendered with `top: 0%; height: 105%` and a translateY
 * that scales with scroll progress — so as the image moves down the
 * viewport the inner image slides up, revealing the bottom edge.
 *
 * Bundle-measured range: ±90px (top:-90 when image is at top of viewport,
 * +90 when at bottom). The image overflow uses height:105% so the parallax
 * never reveals the cropped edges.
 */
function ParallaxImage({ src, alt }: { src: string; alt: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [-90, 90]);

  if (reduce) {
    return (
      <div ref={ref} className="absolute inset-0">
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(min-width: 768px) 50vw, 100vw"
          className="object-cover"
        />
      </div>
    );
  }

  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden">
      <motion.div
        className="absolute left-0 right-0"
        style={{ top: 0, height: "110%", y, willChange: "transform" }}
      >
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(min-width: 768px) 50vw, 100vw"
          className="object-cover"
        />
      </motion.div>
    </div>
  );
}
