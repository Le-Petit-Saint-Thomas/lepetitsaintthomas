'use client';

import { useReducedMotion } from 'framer-motion';
import * as m from 'framer-motion/m';
import Image from 'next/image';
import type { ImageProps } from 'next/image';

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Full-bleed hero background with a `scale(1.2) -> 1` Ken-Burns entrance
 * (2s ease-out) plus an optional mask vignette. Respects reduced-motion.
 */
export const KenBurnsImage = ({
  maskImage,
  alt,
  initialScale = 1.2,
  ...imgProps
}: Omit<ImageProps, 'ref'> & { maskImage?: string; initialScale?: number }) => {
  const reduce = useReducedMotion();
  return (
    <m.div
      className="absolute inset-0"
      initial={reduce ? false : { scale: initialScale }}
      animate={reduce ? undefined : { scale: 1 }}
      transition={{ duration: 2, ease: EASE }}
      style={maskImage ? { WebkitMaskImage: maskImage, maskImage } : undefined}
    >
      <Image alt={alt} {...imgProps} />
    </m.div>
  );
};
