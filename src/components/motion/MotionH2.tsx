"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { Children, Fragment } from "react";

type Props = {
  children: ReactNode;
  className?: string;
  delay?: number;
  italic?: boolean;
  align?: "left" | "center" | "right";
  /** When true (default), splits string children into per-word motion spans
   *  matching the bundle's word-by-word reveal. Pass `false` to fade the whole
   *  heading as one unit (use this when children include nested JSX). */
  staggerWords?: boolean;
};

const EASE = [0.16, 1, 0.3, 1] as const;
const WORD_STAGGER = 0.05;
const WORD_DURATION = 0.9;
const WORD_Y = 20;

export function MotionH2({
  children,
  className,
  delay = 0,
  italic,
  align = "center",
  staggerWords = true,
}: Props) {
  const reduce = useReducedMotion();
  const headingClass = `block w-full font-serif text-[40px] font-normal leading-[36px] text-ink md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px] ${
    italic ? "italic" : ""
  } ${
    align === "left" ? "text-left" : align === "right" ? "text-right" : "text-center"
  } ${className ?? ""}`;

  const text = childrenToText(children);

  if (!staggerWords || text === null || reduce) {
    return (
      <motion.h2
        className={headingClass}
        initial={reduce ? false : { opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ duration: 0.9, delay, ease: EASE }}
      >
        {children}
      </motion.h2>
    );
  }

  // Per-word stagger matches the bundle: each word starts at y:20 opacity:0 and
  // animates to y:0 opacity:1 with a staggered delay between words. Using
  // mr-[0.25em] for inter-word spacing avoids inline-block whitespace doubling.
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <motion.h2
      className={headingClass}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.4 }}
      transition={{ staggerChildren: WORD_STAGGER, delayChildren: delay }}
    >
      {words.map((word, i) => (
        <Fragment key={`${word}-${i}`}>
          <motion.span
            className="inline-block"
            variants={{
              hidden: { opacity: 0, y: WORD_Y },
              visible: { opacity: 1, y: 0 },
            }}
            transition={{ duration: WORD_DURATION, ease: EASE }}
          >
            {word}
          </motion.span>
          {i < words.length - 1 ? " " : ""}
        </Fragment>
      ))}
    </motion.h2>
  );
}

function childrenToText(node: ReactNode): string | null {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) {
    const parts = node.map(childrenToText);
    if (parts.some((p) => p === null)) return null;
    return parts.join(" ");
  }
  // ReactElement, fragment, etc — bail out to keep nested JSX intact.
  if (node && typeof node === "object" && Children.count(node) > 0) {
    return null;
  }
  return null;
}
