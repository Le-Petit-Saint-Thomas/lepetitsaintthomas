'use client';

import { useReducedMotion } from 'framer-motion';
import type { MotionProps } from 'framer-motion';
import * as m from 'framer-motion/m';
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
const ELEMENTS = {
  article: m.article,
  aside: m.aside,
  div: m.div,
  h1: m.h1,
  h2: m.h2,
  h3: m.h3,
  h4: m.h4,
  header: m.header,
  li: m.li,
  nav: m.nav,
  p: m.p,
  section: m.section,
  ul: m.ul,
};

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
  const Comp = ELEMENTS[as];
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
