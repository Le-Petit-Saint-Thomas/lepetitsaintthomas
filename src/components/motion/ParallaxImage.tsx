"use client";

import Image, { type ImageProps } from "next/image";
import { motion, useScroll, useTransform, useReducedMotion } from "framer-motion";
import { useRef } from "react";

type Props = Omit<ImageProps, "ref"> & {
  /** Vertical parallax distance in pixels. Bundle uses ~150–200px range. */
  distance?: number;
  /** Container className (the `relative` parent that crops the image). */
  containerClassName?: string;
};

/**
 * Vertical-parallax background image. Mirrors the bundle's banner/reserve
 * behavior where the inner image translates upward as the section scrolls
 * past — the image starts off below center and finishes above center.
 *
 * Use as the inner image of a `relative overflow-hidden` parent.
 */
export function ParallaxImage({
  distance = 160,
  containerClassName,
  className,
  alt,
  ...imgProps
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  // As the section enters viewport (progress 0) the image sits at +distance,
  // crossing 0 at center, and ending at -distance once fully scrolled past.
  const y = useTransform(scrollYProgress, [0, 1], [distance, -distance]);

  if (reduce) {
    return (
      <div ref={ref} className={containerClassName ?? "absolute inset-0"}>
        <Image alt={alt} className={className} {...imgProps} />
      </div>
    );
  }

  return (
    <div ref={ref} className={containerClassName ?? "absolute inset-0"}>
      <motion.div className="absolute inset-0 will-change-transform" style={{ y }}>
        <Image alt={alt} className={className} {...imgProps} />
      </motion.div>
    </div>
  );
}
