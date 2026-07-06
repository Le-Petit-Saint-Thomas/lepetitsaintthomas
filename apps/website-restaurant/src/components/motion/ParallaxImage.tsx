"use client";

import Image, { type ImageProps } from "next/image";
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
} from "framer-motion";
import { useEffect, useRef, useState } from "react";

type Props = Omit<ImageProps, "ref"> & {
  /** Parallax slope = |translateY| per px of viewport travel. */
  slope?: number;
  tabletFactor?: number;
  mobileFactor?: number;
  align?: "top" | "center";
  containerClassName?: string;
  containerStyle?: React.CSSProperties;
};

/**
 * Vertical-parallax image. The image layer is 5% taller than its clip and
 * translates as the clip scrolls through the viewport. A single `slope`
 * reproduces the correct offset at every scroll position and breakpoint
 * (clip + viewport heights are measured at runtime). Respects reduced-motion.
 */
export function ParallaxImage({
  slope = 0.111,
  tabletFactor = 1.1,
  mobileFactor = 0.4,
  align = "center",
  containerClassName,
  containerStyle,
  className,
  alt,
  ...imgProps
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [clipH, setClipH] = useState(0);
  const [vpH, setVpH] = useState(900);
  const [vpW, setVpW] = useState(1440);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setClipH(el.clientHeight));
    ro.observe(el);
    setClipH(el.clientHeight);
    const onResize = () => {
      setVpH(window.innerHeight);
      setVpW(window.innerWidth);
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const overflow = Math.round(0.05 * clipH);
  const bpFactor = vpW >= 1200 ? 1 : vpW >= 810 ? tabletFactor : mobileFactor;
  const eff = slope * bpFactor;
  const y = useTransform(scrollYProgress, [0, 1], [-(eff * vpH), eff * clipH]);

  if (reduce) {
    return (
      <div
        ref={ref}
        className={containerClassName ?? "absolute inset-0"}
        style={containerStyle}
      >
        <Image alt={alt} className={className} {...imgProps} />
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className={containerClassName ?? "absolute inset-0"}
      style={containerStyle}
    >
      <motion.div
        className="absolute inset-0 will-change-transform"
        style={{
          y,
          top: align === "center" ? -overflow / 2 : 0,
          bottom: align === "center" ? -overflow / 2 : -overflow,
        }}
      >
        <Image alt={alt} className={className} {...imgProps} />
      </motion.div>
    </div>
  );
}
