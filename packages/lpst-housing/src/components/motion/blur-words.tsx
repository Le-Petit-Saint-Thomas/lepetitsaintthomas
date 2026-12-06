'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Fragment } from 'react';

const EASE = [0.16, 1, 0.3, 1] as const;

interface Props {
  text: string;
  className?: string;
  wordClassName?: string;
  /** base delay before the first word (s) */
  delay?: number;
  /** per-word stagger (s) — bundle uses 0.08 within a line */
  stagger?: number;
  /** per-word duration (s) — bundle uses 1.2 */
  duration?: number;
  amount?: number;
  as?: 'span' | 'h1' | 'h2' | 'h3' | 'h4' | 'p';
  /** Words at index >= italicFrom render italic (e.g. "Book Your *Stay*"). */
  italicFrom?: number;
}

/**
 * Bundle display-heading reveal: each word fades in (opacity 0->1) while
 * de-blurring (filter blur(10px)->blur(0px)). 1.2s per word, ease-out, words
 * staggered 80ms. No translate. Captured from the Framer runtime.
 */
export const BlurWords = ({
  text,
  className,
  wordClassName,
  delay = 0,
  stagger = 0.08,
  duration = 1.2,
  amount = 0.4,
  as = 'span',
  italicFrom = Infinity,
}: Props) => {
  const reduce = useReducedMotion();
  const Comp = motion[as];
  const words = text.split(/\s+/u).filter(Boolean);

  if (reduce) {
    return <Comp className={className}>{text}</Comp>;
  }

  return (
    <Comp
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ amount, once: true }}
      transition={{ delayChildren: delay, staggerChildren: stagger }}
    >
      {words.map((word, i) => (
        <Fragment key={`${word}-${i}`}>
          <motion.span
            className={`inline-block ${i >= italicFrom ? 'italic' : ''} ${wordClassName ?? ''}`}
            variants={{
              hidden: { filter: 'blur(10px)', opacity: 0 },
              visible: { filter: 'blur(0px)', opacity: 1 },
            }}
            transition={{ duration, ease: EASE }}
          >
            {word}
          </motion.span>
          {i < words.length - 1 ? ' ' : ''}
        </Fragment>
      ))}
    </Comp>
  );
};
