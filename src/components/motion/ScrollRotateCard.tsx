"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import type { ReactNode } from "react";

/**
 * Scroll-linked rotate + translateY card reveal. Mirrors the bundle's
 * "Our History" wrapper pattern where the card sits at:
 *   transform: translateY(300px) rotate(-15deg)
 * before entering the viewport, and progressively unrotates / translates
 * back to identity as the user scrolls past the section.
 *
 * Bundle behavior at 1440x900 (sampled):
 *   scrollOffset ≈ -100 → rotate(-15deg) translateY(300px)
 *   scrollOffset ≈ +200 → rotate(-13deg) translateY(265px)
 *   scrollOffset ≈ section_height/2 → rotate(0) translateY(0)
 *
 * Active range maps useScroll progress 0.27..0.6 (matches Reserve pattern).
 */
type Props = {
  children: ReactNode;
  className?: string;
  rotateFrom?: number;
  yFrom?: number;
};

export function ScrollRotateCard({
  children,
  className,
  rotateFrom = -15,
  yFrom = 300,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const rotate = useTransform(scrollYProgress, [0.27, 0.6], [rotateFrom, 0]);
  const y = useTransform(scrollYProgress, [0.27, 0.6], [yFrom, 0]);

  return (
    <motion.div
      ref={ref}
      className={className}
      style={{
        rotate,
        y,
        transformOrigin: "50% 50%",
        willChange: "transform",
      }}
    >
      {children}
    </motion.div>
  );
}
