"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";

/**
 * Bundle's hover-line easing — used by both single-line reveal (framer-1hevfp2)
 * and the two-line CTA sweep (framer-mxp8mt). 0.5s ease-in-out cubic.
 */
const SLIDE_TRANSITION = { duration: 0.5, ease: [0.65, 0, 0.35, 1] as const };

const slideVariants = {
  rest: { x: "-111.667%" },
  hover: { x: "0%" },
};

/**
 * Single-line reveal — emulates bundle's open-menu hover (framer-1hevfp2):
 * a 1px underline that's hidden off-screen LEFT at rest and slides IN to
 * fill the bottom on hover. There is NO line at rest (used in the side-menu
 * where items shouldn't appear pre-underlined). Driven by Framer Motion
 * variants since Tailwind v4 didn't reliably compile named-group hover.
 */
export function SlideUnderline({ children }: { children: ReactNode }) {
  return (
    <motion.span className="relative inline-block" initial="rest" animate="rest" whileHover="hover">
      {children}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 -bottom-px block h-px overflow-hidden">
        <motion.span
          className="block h-px w-full bg-current"
          variants={slideVariants}
          transition={SLIDE_TRANSITION}
        />
      </span>
    </motion.span>
  );
}

/**
 * Two-line CTA sweep — emulates bundle's framer-mxp8mt pattern: at rest a
 * static underline is visible at the bottom; on hover the default line slides
 * OFF to the right while a second line slides IN from the left, creating a
 * continuous wipe with a small visible gap (the 111.667% offsets are bigger
 * than 100% so the leading and trailing lines briefly co-exist with empty
 * space between them, exactly matching the bundle).
 *
 * Layout matches bundle CSS:
 *   wrapper: relative inline-flex flex-col (text + 2 line clippers stacked)
 *   defaultLine: at translateX(0%) at rest, slides to translateX(111.667%) on hover
 *   hoverLine:   at translateX(-111.667%) at rest, slides to translateX(0%) on hover
 */
const defaultLineVariants = {
  rest: { x: "0%" },
  hover: { x: "111.667%" },
};

const hoverLineVariants = {
  rest: { x: "-111.667%" },
  hover: { x: "0%" },
};

export function MxpSlideUnderline({ children }: { children: ReactNode }) {
  return (
    <motion.span
      className="relative inline-flex flex-col"
      initial="rest"
      animate="rest"
      whileHover="hover"
    >
      {children}
      {/* Default line: in flow, visible at rest, slides off right on hover. */}
      <span aria-hidden className="pointer-events-none block h-px w-full overflow-hidden">
        <motion.span
          className="block h-px w-full bg-current"
          variants={defaultLineVariants}
          transition={SLIDE_TRANSITION}
        />
      </span>
      {/* Hover line: absolute clipper anchored to the line row, off-screen left at rest. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 block h-px overflow-hidden"
      >
        <motion.span
          className="block h-px w-full bg-current"
          variants={hoverLineVariants}
          transition={SLIDE_TRANSITION}
        />
      </span>
    </motion.span>
  );
}
