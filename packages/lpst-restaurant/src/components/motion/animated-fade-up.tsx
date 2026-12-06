'use client';

import { motion, useReducedMotion } from 'framer-motion';
import type { MotionProps } from 'framer-motion';
import type { ReactNode } from 'react';

interface AnimatedFadeUpProps {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?:
    | 'div'
    | 'section'
    | 'article'
    | 'header'
    | 'aside'
    | 'nav'
    | 'h1'
    | 'h2'
    | 'h3'
    | 'h4'
    | 'p'
    | 'li'
    | 'ul';
  amount?: number;
  margin?: string;
  duration?: number;
}

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Scroll-reveal: opacity fade with a small upward translate, ~0.9s ease-out.
 * Mirrors the housing site's reveal feel. Respects prefers-reduced-motion.
 */
export const AnimatedFadeUp = (props: AnimatedFadeUpProps) => {
  const {
    children,
    delay = 0,
    className,
    as = 'div',
    amount = 0.3,
    duration = 0.9,
    margin,
  } = props;

  const reduce = useReducedMotion();
  const Comp = motion[as];
  const viewport: NonNullable<MotionProps['viewport']> = { amount, once: true };

  if (margin) {
    viewport.margin = margin;
  }

  return (
    <Comp
      className={className}
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={viewport}
      transition={{ delay, duration, ease: EASE }}
    >
      {children}
    </Comp>
  );
};
