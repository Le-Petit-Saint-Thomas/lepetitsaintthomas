'use client';

import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import { Fragment } from 'react';

interface Props {
  children: ReactNode;
  className?: string;
  delay?: number;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  /** Phone (<md) text alignment. "inherit" (default) keeps the desktop `align` at
   *  every breakpoint — this is Framer's default (no @media text-align override),
   *  e.g. the About-page "Welcome to / Bellevoire" header stays left/right-staggered
   *  on phone. "center" centers a left/right heading on phone — used only where the
   *  bundle actually has a phone center override (e.g. the homepage About heading). */
  phoneAlign?: 'inherit' | 'center';
  /** When true (default), splits string children into per-word motion spans
   *  matching the bundle's word-by-word blur reveal. Pass `false` to blur-fade
   *  the whole heading as one unit (use this when children include nested JSX). */
  staggerWords?: boolean;
}

// Captured from the bundle's Framer runtime: heading words reveal with
// opacity 0->1 AND filter blur(10px)->blur(0px), 1.2s, ease-out, NO translate.
// Words stagger 80ms; each heading line is delayed by its line index * 200ms
// (passed in by callers via `delay`).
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

  // ReactElement, fragment, etc — bail out to keep nested JSX intact.
  return null;
};

export const MotionH2 = ({
  children,
  className,
  delay = 0,
  italic,
  align = 'center',
  phoneAlign = 'inherit',
  staggerWords = true,
}: Props) => {
  const reduce = useReducedMotion();
  const phoneCenter = phoneAlign === 'center';

  const alignment = {
    center: 'text-center',
    left: 'text-left',
    right: 'text-right',
  };

  const phoneAlignment = {
    center: 'text-center',
    left: 'text-center md:text-left',
    right: 'text-center md:text-right',
  };

  const alignClass = phoneCenter ? phoneAlignment[align] : alignment[align];

  const headingClass = `block w-full font-serif text-[40px] font-normal leading-[36px] text-ink md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px] ${
    italic ? 'italic' : ''
  } ${alignClass} ${className ?? ''}`;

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

  // Per-word blur reveal — each word fades + de-blurs, staggered 80ms.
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
