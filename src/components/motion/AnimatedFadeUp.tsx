"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

type AnimatedFadeUpProps = {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "article" | "header" | "aside" | "nav" | "h1" | "h2" | "h3" | "h4" | "p" | "li" | "ul";
  amount?: number; // viewport amount visible to trigger (0..1)
  yFrom?: number; // px
  /** Optional horizontal slide-in offset. When set, replaces the Y motion
   *  with an X translation. Bundle uses xFrom={-20} for left-slide reveals
   *  (e.g. About "From One Dream..." text and Hotel detail "Rooms" details). */
  xFrom?: number;
  duration?: number;
};

export function AnimatedFadeUp({
  children,
  delay = 0,
  className,
  as = "div",
  amount = 0.3,
  yFrom = 32,
  xFrom,
  duration = 0.9,
}: AnimatedFadeUpProps) {
  const reduce = useReducedMotion();
  const Comp = motion[as] as typeof motion.div;
  const useX = typeof xFrom === "number";
  return (
    <Comp
      className={className}
      initial={reduce ? false : useX ? { opacity: 0, x: xFrom } : { opacity: 0, y: yFrom }}
      whileInView={useX ? { opacity: 1, x: 0 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ duration, delay, ease: [0.16, 1, 0.3, 1] as const }}
    >
      {children}
    </Comp>
  );
}
