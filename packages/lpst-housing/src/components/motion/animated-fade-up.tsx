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
  // viewport amount visible to trigger (0..1)
  amount?: number;
  /** IntersectionObserver root margin. Default reveals when the element scrolls into
   *  view; pass a positive bottom margin (e.g. "0px 0px 300px 0px") for sections the
   *  bundle reveals EAGERLY (pre-trigger before entering) — but only where measured,
   *  since the bundle's reveal threshold varies per element. */
  margin?: string;
  /** @deprecated bundle reveals are opacity-only — kept for caller compat, ignored. */
  yFrom?: number;
  /** @deprecated bundle reveals are opacity-only — kept for caller compat, ignored. */
  xFrom?: number;
  duration?: number;
}

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Bundle reveal: a plain opacity fade (NO translate), ~1.5s, ease-out
 * cubic-bezier(0.16,1,0.3,1). Captured from the Framer runtime — every
 * non-hero reveal on the site animates `opacity: 0 -> 1` only (no slide).
 */
export const AnimatedFadeUp = (props: AnimatedFadeUpProps) => {
  const {
    children,
    delay = 0,
    className,
    as = 'div',
    amount = 0.3,
    duration = 1.5,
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
      initial={reduce ? false : { opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={viewport}
      transition={{ delay, duration, ease: EASE }}
    >
      {children}
    </Comp>
  );
};
