'use client';

import { useScroll, useTransform, useReducedMotion } from 'framer-motion';
import * as m from 'framer-motion/m';
import Image from 'next/image';
import type { ImageProps } from 'next/image';
import { useEffect, useRef, useState } from 'react';

type Props = Omit<ImageProps, 'ref'> & {
  /** Parallax slope = |translateY| per px of viewport travel. */
  slope?: number;
  tabletFactor?: number;
  mobileFactor?: number;
  align?: 'top' | 'center';
  containerClassName?: string;
  containerStyle?: React.CSSProperties;
};

/**
 * Vertical-parallax image. The image layer is 5% taller than its clip and
 * translates as the clip scrolls through the viewport. A single `slope`
 * reproduces the correct offset at every scroll position and breakpoint
 * (clip + viewport heights are measured at runtime). Respects reduced-motion.
 */
export const ParallaxImage = ({
  slope = 0.111,
  tabletFactor = 1.1,
  mobileFactor = 0.4,
  align = 'center',
  containerClassName,
  containerStyle,
  className,
  alt,
  ...imgProps
}: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [clipH, setClipH] = useState(0);
  const [vpH, setVpH] = useState(900);
  const [vpW, setVpW] = useState(1440);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const ro = new ResizeObserver(() => setClipH(el.clientHeight));
    ro.observe(el);
    setClipH(el.clientHeight);
    const onResize = () => {
      setVpH(window.innerHeight);
      setVpW(window.innerWidth);
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const { scrollYProgress } = useScroll({
    offset: ['start end', 'end start'],
    target: ref,
  });
  const overflow = Math.round(0.05 * clipH);
  let bpFactor = mobileFactor;
  if (vpW >= 1200) {
    bpFactor = 1;
  } else if (vpW >= 810) {
    bpFactor = tabletFactor;
  }
  const eff = slope * bpFactor;
  const y = useTransform(scrollYProgress, [0, 1], [-(eff * vpH), eff * clipH]);

  if (reduce) {
    return (
      <div
        ref={ref}
        className={containerClassName ?? 'absolute inset-0'}
        style={containerStyle}
      >
        <Image alt={alt} className={className} {...imgProps} />
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className={containerClassName ?? 'absolute inset-0'}
      style={containerStyle}
    >
      <m.div
        className="absolute inset-0 will-change-transform"
        style={{
          bottom: align === 'center' ? -overflow / 2 : -overflow,
          top: align === 'center' ? -overflow / 2 : 0,
          y,
        }}
      >
        <Image alt={alt} className={className} {...imgProps} />
      </m.div>
    </div>
  );
};
