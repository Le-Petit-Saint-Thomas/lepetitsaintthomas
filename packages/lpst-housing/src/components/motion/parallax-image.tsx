'use client';

import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
} from 'framer-motion';
import Image from 'next/image';
import type { ImageProps } from 'next/image';
import { useEffect, useRef, useState } from 'react';

type Props = Omit<ImageProps, 'ref'> & {
  /** Parallax slope = |translateY| per px of clip-top viewport travel. The bundle's
   *  sampled slopes: 0.111 (most full-bleed/grid images & banners) and 0.083 (the
   *  homepage hotel cards). Everything else is derived from this + the MEASURED clip
   *  height, so the parallax is correct at every breakpoint (mobile/tablet/desktop). */
  slope?: number;
  /** Per-breakpoint slope multipliers (the bundle configures these PER IMAGE, not
   *  uniformly): tablet (810-1199) defaults ×1.1, phone (<810) defaults ×0.27 — the
   *  values measured for the gallery/full-bleed images. Smaller grid cards run gentler
   *  (e.g. the activity cards measure ×0.55 at tablet), so override per call. */
  tabletFactor?: number;
  mobileFactor?: number;
  /** How the 105%-tall image layer is anchored in the clip: "top" (matches the
   *  bundle's `top:0; height:105%`) or "center" (full-bleed). */
  align?: 'top' | 'center';
  /** Container className (the `relative overflow-hidden` parent that crops the image). */
  containerClassName?: string;
  /** Inline style merged onto the (fixed, non-parallaxing) container — e.g. the
   *  banner's brightness filter + bottom fade mask, anchored to the clip. */
  containerStyle?: React.CSSProperties;
  /** Legacy fixed overrides (desktop-px). Prefer `slope`; only set these to pin an
   *  exact non-proportional excursion. When omitted, all three derive from clip+vp. */
  fromY?: number;
  toY?: number;
  overflowPx?: number;
};

/**
 * Vertical-parallax image mirroring the Framer runtime. The bundle gives each image
 * layer `top:0; height:105%` and translates it `translateY = -slope · clipTopVp` in a
 * rAF handler. Expressed over framer-motion's scrollYProgress (0 = clip entering from
 * the viewport bottom, 1 = clip exited the top): translateY runs from
 * `fromY = -slope · viewportHeight` to `toY = +slope · clipHeight`, with the layer 5%
 * taller than the clip (`overflow = 0.05 · clipHeight`). Both the clip height and the
 * viewport height are measured at runtime, so a single `slope` reproduces the exact
 * offset at every scroll position AND every breakpoint — no per-viewport px tuning.
 */
export const ParallaxImage = ({
  slope = 0.111,
  tabletFactor = 1.1,
  mobileFactor = 0.27,
  align = 'top',
  containerClassName,
  containerStyle,
  fromY: fromYProp,
  toY: toYProp,
  overflowPx: overflowProp,
  className,
  alt,
  // The Framer bundle serves every parallax image FULL-RES (no srcset) and lets the
  // browser downscale via object-cover. Next's optimizer instead resizes to a small
  // srcset bucket (e.g. 500w) + re-encodes — a DIFFERENT downscale ratio/algorithm
  // that diverges on high-frequency photos (grass, foliage) and was the dominant
  // "edge-AA" residual. Defaulting to unoptimized makes the browser downscale the same
  // full-res asset the same way as the bundle → matching rasterization.
  unoptimized = true,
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

  const overflow = overflowProp ?? Math.round(0.05 * clipH);
  // Bundle parallax offset = -S·clipTopVp, run at EVERY breakpoint and UNCLAMPED
  // (large excursions sit off-screen; tiny edge gaps are tolerated as in the export).
  // Settled live measurement gives a per-breakpoint slope factor (constant across
  // images): desktop ×1.0 (S=slope=0.111/0.083), tablet ×1.1 (S≈0.122), phone ×0.27
  // (S≈0.03). With precise-aligned capture this reproduces the bundle's crop at the
  // photo-resampling floor (~0.4%). (Earlier "static is better" was a frame-
  // misalignment artifact of stale-scroll capture, not a real parallax mismatch.)
  let bpFactor = mobileFactor;

  if (vpW >= 1200) {
    bpFactor = 1;
  } else if (vpW >= 810) {
    bpFactor = tabletFactor;
  }

  const eff = slope * bpFactor;
  const fromY = fromYProp ?? -(eff * vpH);
  const toY = toYProp ?? eff * clipH;
  const y = useTransform(scrollYProgress, [0, 1], [fromY, toY]);
  const parallax = !reduce;

  if (reduce) {
    return (
      <div
        ref={ref}
        className={containerClassName ?? 'absolute inset-0'}
        style={containerStyle}
      >
        <Image
          alt={alt}
          className={className}
          unoptimized={unoptimized}
          {...imgProps}
        />
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className={containerClassName ?? 'absolute inset-0'}
      style={containerStyle}
    >
      <motion.div
        className="absolute inset-0 will-change-transform"
        style={
          parallax
            ? {
                bottom: align === 'center' ? -overflow / 2 : -overflow,
                top: align === 'center' ? -overflow / 2 : 0,
                y,
              }
            : { bottom: -overflow, top: 0 }
        }
      >
        <Image
          alt={alt}
          className={className}
          unoptimized={unoptimized}
          {...imgProps}
        />
      </motion.div>
    </div>
  );
};
