"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

type AnimatedImageRevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
};

/**
 * Subtle scale-down reveal for images. The image is ALWAYS visible (opacity 1
 * from the start) so it never appears blank if framer-motion's IntersectionObserver
 * fails to fire. Only the scale animates.
 */
export function AnimatedImageReveal({ children, className, delay = 0 }: AnimatedImageRevealProps) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { scale: 1.04 }}
      whileInView={{ scale: 1 }}
      viewport={{ once: true, amount: 0, margin: "0px 0px -10px 0px" }}
      transition={{ duration: 1, delay, ease: [0.16, 1, 0.3, 1] as const }}
    >
      {children}
    </motion.div>
  );
}
