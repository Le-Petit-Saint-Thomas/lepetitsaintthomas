'use client';

import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import { Fragment } from 'react';

interface Props {
  children: ReactNode;
  className?: string;
  delay?: number;
  align?: 'left' | 'center' | 'right';
  /** When true (default), strings split into per-word blur-reveal spans. Pass
   *  false when children contain nested JSX (e.g. a <br/>). */
  staggerWords?: boolean;
}

// Words reveal with opacity 0->1 AND filter blur(10px)->blur(0px), 1.2s ease-out,
// no translate. Words stagger 80ms.
const EASE = [0.16, 1, 0.3, 1] as const;
const WORD_STAGGER = 0.08;
const WORD_DURATION = 1.2;

const wordVariants = {
  hidden: { filter: 'blur(10px)', opacity: 0 },
  visible: { filter: 'blur(0px)', opacity: 1 },
};

const isText = (value: ReactNode): value is string => typeof value === 'string';

const isNumber = (value: ReactNode): value is number =>
  typeof value === 'number';

const childrenToText = (node: ReactNode): string | null => {
  if (isText(node)) {
    return node;
  }

  if (isNumber(node)) {
    return String(node);
  }

  if (Array.isArray(node)) {
    const parts = node.map(childrenToText);

    if (parts.some((p) => p === null)) {
      return null;
    }

    return parts.join(' ');
  }

  return null;
};

export const MotionH2 = ({
  children,
  className,
  delay = 0,
  align = 'center',
  staggerWords = true,
}: Props) => {
  const reduce = useReducedMotion();

  const alignment = {
    center: 'text-center',
    left: 'text-left',
    right: 'text-right',
  };

  const alignClass = alignment[align];
  // Goudy display serif (italic-only) — the restaurant's editorial heading style.
  const headingClass = `block w-full font-serif italic font-normal text-foreground text-[34px] leading-[1.05] md:text-[52px] lg:text-[64px] ${alignClass} ${className ?? ''}`;

  const text = childrenToText(children);

  if (!staggerWords || text === null || reduce) {
    return (
      <motion.h2
        className={headingClass}
        initial={reduce ? false : { filter: 'blur(10px)', opacity: 0 }}
        whileInView={{ filter: 'blur(0px)', opacity: 1 }}
        viewport={{ amount: 0.4, once: true }}
        transition={{ delay, duration: WORD_DURATION, ease: EASE }}
      >
        {children}
      </motion.h2>
    );
  }

  const words = text.split(/\s+/u).filter(Boolean);

  return (
    <motion.h2
      className={headingClass}
      initial="hidden"
      whileInView="visible"
      viewport={{ amount: 0.4, once: true }}
      transition={{ delayChildren: delay, staggerChildren: WORD_STAGGER }}
    >
      {words.map((word, i) => (
        <Fragment key={`${word}-${i}`}>
          <motion.span
            className="inline-block"
            variants={wordVariants}
            transition={{ duration: WORD_DURATION, ease: EASE }}
          >
            {word}
          </motion.span>
          {i < words.length - 1 ? ' ' : ''}
        </Fragment>
      ))}
    </motion.h2>
  );
};
