'use client';

import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

interface AnimatedImageRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Bundle image reveal: a plain opacity fade (1.5s, ease-out). The Framer
 * runtime fades every non-hero image in with `opacity: 0 -> 1` and no scale
 * (only the hero background does the scale(1.2)->1 Ken-Burns zoom).
 */
export const AnimatedImageReveal = ({
  children,
  className,
  delay = 0,
}: AnimatedImageRevealProps) => {
  const reduce = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ amount: 0, margin: '0px 0px -10% 0px', once: true }}
      transition={{ delay, duration: 1.5, ease: EASE }}
    >
      {children}
    </motion.div>
  );
};
