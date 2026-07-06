"use client";

import Image, { type ImageProps } from "next/image";
import { motion, useReducedMotion } from "framer-motion";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Full-bleed hero background with the bundle's hero treatment: a `scale(1.2) -> 1`
 * Ken-Burns entrance (2s ease-out) plus an optional bottom-fade mask vignette
 * (e.g. the hotel-detail hero's `linear-gradient(0deg, rgba(0,0,0,.2) 0%, #000 73%)`).
 */
export function KenBurnsImage({
  maskImage,
  alt,
  initialScale = 1.2,
  ...imgProps
}: Omit<ImageProps, "ref"> & { maskImage?: string; initialScale?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="absolute inset-0"
      initial={reduce ? false : { scale: initialScale }}
      animate={reduce ? undefined : { scale: 1 }}
      transition={{ duration: 2, ease: EASE }}
      style={maskImage ? { maskImage, WebkitMaskImage: maskImage } : undefined}
    >
      <Image alt={alt} {...imgProps} />
    </motion.div>
  );
}
