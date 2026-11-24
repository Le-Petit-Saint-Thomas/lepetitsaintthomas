'use client';

import { motion, useScroll, useTransform } from 'framer-motion';
import { useRef } from 'react';
import type { ReactNode } from 'react';

/**
 * Scroll-linked rotate + translateY card reveal. Mirrors the bundle's
 * "Our History" wrapper pattern where the card sits at:
 *   transform: translateY(300px) rotate(-15deg)
 * before entering the viewport, and progressively unrotates / translates
 * back to identity as the user scrolls past the section.
 *
 * Bundle behavior (measured at rest, fresh scroll-down, 1440x900): the card rests
 * at -4.5deg / y=90 when its section top is at the viewport top, settling to 0/0
 * once scrolled past — identical to the Reserve card curve (rotate = -0.025·clipTopVp
 * - 4.5). Scroll is measured on a NON-transformed wrapper (the card's layout box,
 * 600px tall → useScroll range 1500) to avoid a measurement feedback loop; the card
 * box top sits at viewport ~180 when centred, so progress maps -15 at 0.2, 0 at 0.6.
 */
interface Props {
  children: ReactNode;
  className?: string;
  rotateFrom?: number;
  yFrom?: number;
}

export const ScrollRotateCard = ({
  children,
  className,
  rotateFrom = -15,
  yFrom = 300,
}: Props) => {
  const ref = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    offset: ['start end', 'end start'],
    target: ref,
  });

  const rotate = useTransform(scrollYProgress, [0.2, 0.6], [rotateFrom, 0]);
  const y = useTransform(scrollYProgress, [0.2, 0.6], [yFrom, 0]);

  return (
    <div ref={ref} className="flex w-full justify-center">
      <motion.div
        className={className}
        style={{
          rotate,
          transformOrigin: '50% 50%',
          willChange: 'transform',
          y,
        }}
      >
        {children}
      </motion.div>
    </div>
  );
};
