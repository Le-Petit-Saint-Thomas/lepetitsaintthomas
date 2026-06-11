"use client";

import Image from "next/image";
import { motion, useScroll, useTransform, useReducedMotion } from "framer-motion";
import { useRef, Fragment, type CSSProperties } from "react";

type InnerPageHeroProps = {
  eyebrow?: string;
  titleLine1: string;
  titleLine2: string;
  italicLine?: 1 | 2;
  tagline?: string;
  imageSrc: string;
  imageAlt: string;
  size?: "default" | "large";
  /** Title layout: "inline-center" (e.g. About — both words on one centered line)
   *  or "stacked-center" (e.g. Services — two centered lines stacked vertically). */
  titleVariant?: "inline-center" | "stacked-center";
  /** Desktop tagline width in px — chosen per page so the tagline wraps to 2 lines
   *  (About 300, Services 470). */
  taglineWidth?: number;
  /** Phone (<810px) tagline width in px. Framer narrows the tagline per page:
   *  About 200, Activities 250, Services/Contact 300. Defaults to 300. */
  taglineWidthPhone?: number;
  /** Tablet (810–1199px) tagline width in px. Defaults to the desktop `taglineWidth`
   *  (correct for About 300 / Contact 450); Services & Activities override to 350. */
  taglineWidthTablet?: number;
  /** Brightness filter on the hero image (some bundle heroes darken a bright photo
   *  for text legibility, e.g. Contact = 0.8; default 1 = none). */
  imageBrightness?: number;
  /** object-position for the hero image (e.g. "center 70%" to reveal more of the lower
   *  frame). Defaults to centered. */
  imageObjectPosition?: string;
};

const EASE = [0.16, 1, 0.3, 1] as const;
// Bundle inner-hero image wrapper mask: fades the image to 20% alpha at the very
// bottom (revealing the dark #170f0b header bg) up to full opacity by 73% height —
// a bottom vignette for eyebrow/tagline legibility. CSS 0deg = `to top`.
const HERO_MASK = "linear-gradient(to top, rgba(0,0,0,0.2) 0%, rgba(0,0,0,1) 73%)";

/**
 * Inner-page hero animation profile (matches bellevoire.framer.website):
 *  - Background image: scale(1.2) → scale(1) over ~2s.
 *  - Header itself: scroll-linked translateY(0 → -80px) for a slow parallax.
 *  - Image wrapper: scroll-fades opacity 1 → 0.4 across hero range.
 *  - Title h1 lines (per WORD): opacity 0.001 + filter:blur(10px) + translateY(20px)
 *    → opacity 1, filter:blur(0), translateY(0). Stagger between words.
 *  - Eyebrow + tagline (per CHARACTER): opacity 0.001 → 1 (no Y, no blur).
 */
export function InnerPageHero({
  eyebrow,
  titleLine1,
  titleLine2,
  italicLine = 2,
  tagline,
  imageSrc,
  imageAlt,
  size = "default",
  titleVariant = "inline-center",
  taglineWidth = 300,
  taglineWidthPhone = 300,
  taglineWidthTablet,
  imageBrightness = 1,
  imageObjectPosition,
}: InnerPageHeroProps) {
  const tagTablet = taglineWidthTablet ?? taglineWidth;
  const stacked = titleVariant === "stacked-center";
  const reduce = useReducedMotion();
  const headerRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: headerRef,
    offset: ["start start", "end start"],
  });
  // Bundle inner-hero content barely moves with scroll (measured: title drifts up only
  // ~25px over 250px = 0.1×). A relative header scrolls away at -1×; to net -0.1× the
  // parallax must COUNTERACT most of the scroll → translate DOWN +0.9·scrollY (≈ +810 over
  // the 900px hero range), so the hero looks near-locked while the cream content (z-[2])
  // scrolls up over it. (The old -90 was the wrong sign+size → a -1.1× run-away of 275px.)
  // Kept on a RELATIVE header (not sticky) so useScroll still drives the image opacity fade.
  // "90%" = 90% of the hero's OWN height = +0.9·vpH = exactly +0.9× the per-hero
  // scroll at EVERY breakpoint (desktop 810 / tablet 738 / mobile per-vh) without measuring.
  const headerY = useTransform(scrollYProgress, [0, 1], ["0%", "90%"]);
  const imgOpacity = useTransform(scrollYProgress, [0, 0.9], [1, 0]);

  const isLarge = size === "large";
  const titleClass = isLarge
    ? "font-serif text-[clamp(56px,12vw,200px)] font-normal leading-[0.92] text-cream"
    : // Mobile size clamps (not a fixed 64px) so long French titles never clip on
      // narrow/zoomed phones; caps at 64px so normal phones are unchanged. leading-[0.9]
      // tracks the scaled size (= old 57.6/64). md:/lg: keep the fixed bundle sizes.
      "font-serif text-[clamp(44px,17vw,64px)] font-normal leading-[0.9] text-cream md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]";

  // h-[100svh] (small viewport height), NOT 100vh: iOS/Android browser toolbars overlay a
  // 100vh box, hiding the bottom-[70px] tagline behind the toolbar. svh = the toolbar-VISIBLE
  // height, so the whole hero (incl. the bottom tagline) always fits within the viewport.
  return (
    <motion.header
      ref={headerRef}
      className="relative z-[1] flex h-[100svh] w-full flex-col items-center overflow-hidden bg-ink"
      style={reduce ? undefined : { y: headerY, willChange: "transform" }}
    >
      <motion.div
        className="absolute inset-0"
        initial={reduce ? false : { scale: 1.2 }}
        animate={reduce ? undefined : { scale: 1 }}
        transition={{ duration: 2, ease: EASE }}
        style={{
          WebkitMaskImage: HERO_MASK,
          maskImage: HERO_MASK,
          ...(imageBrightness !== 1 ? { filter: `brightness(${imageBrightness})` } : {}),
          ...(reduce ? {} : { opacity: imgOpacity }),
        }}
      >
        <Image src={imageSrc} alt={imageAlt} fill priority sizes="100vw" className="object-cover" style={imageObjectPosition ? { objectPosition: imageObjectPosition } : undefined} />
      </motion.div>

      <div className="absolute left-0 right-0 top-1/2 z-[1] flex w-full -translate-y-1/2 justify-center px-[14px] md:px-[50px]">
        <div
          className={
            stacked
              ? "flex w-full max-w-[1340px] flex-col items-center"
              : "flex w-full max-w-[1340px] flex-row flex-wrap items-end justify-center gap-x-[20px]"
          }
        >
          {/* One semantic <h1> (display:contents) so its two lines remain
              separate flex items without producing two H1s on the page. */}
          <h1 className="contents">
            <span className={`block text-center ${stacked ? "w-full" : ""} ${titleClass}${italicLine === 1 ? " italic" : ""}`}>
              <BlurWordReveal text={titleLine1} delay={0.2} />
            </span>
            {titleLine2 ? (
              <span className={`block text-center ${stacked ? "w-full" : ""} ${titleClass}${italicLine === 2 ? " italic" : ""}`}>
                <BlurWordReveal text={titleLine2} delay={0.3} />
              </span>
            ) : null}
          </h1>
        </div>
      </div>

      {(eyebrow || tagline) ? (
        <div className="absolute bottom-[70px] left-0 right-0 z-[1] flex flex-col items-center gap-[14px] px-[14px] text-center md:bottom-[50px] md:gap-[20px] md:px-[50px]">
          {eyebrow ? (
            <motion.p
              className="font-sans text-[12px] font-semibold uppercase leading-[16px] tracking-[-0.01em] text-cream lg:text-[16px]"
              initial={reduce ? false : { opacity: 0.001 }}
              animate={reduce ? undefined : { opacity: 1 }}
              transition={{ duration: 1.5, delay: 0.5, ease: EASE }}
            >
              {eyebrow}
            </motion.p>
          ) : null}
          {tagline ? (
            <motion.p
              className="w-[var(--tag-w-phone)] max-w-full font-serif text-[24px] font-normal leading-[24px] text-cream md:w-[var(--tag-w-md)] md:text-[32px] md:leading-[32px] lg:w-[var(--tag-w)] lg:text-[40px] lg:leading-[40px]"
              style={{ "--tag-w": `${taglineWidth}px`, "--tag-w-md": `${tagTablet}px`, "--tag-w-phone": `${taglineWidthPhone}px` } as CSSProperties}
              initial={reduce ? false : { opacity: 0.001 }}
              animate={reduce ? undefined : { opacity: 1 }}
              transition={{ duration: 1.5, delay: 0.7, ease: EASE }}
            >
              {tagline}
            </motion.p>
          ) : null}
        </div>
      ) : null}
    </motion.header>
  );
}

/**
 * Per-word blur reveal — matches the bundle's title spans:
 *   `display:inline-block; opacity:0.001; filter:blur(10px); transform:translateY(20px)`
 *   → `opacity:1; filter:blur(0); transform:none`
 * Used for inner-page hero h1 lines and hotel detail hero titles.
 */
export function BlurWordReveal({
  text,
  delay = 0,
  whileInView = false,
}: {
  text: string;
  delay?: number;
  /** When true, triggers the reveal on viewport entry instead of mount. */
  whileInView?: boolean;
}) {
  const reduce = useReducedMotion();
  const words = text.split(/(\s+)/);
  const trigger = whileInView
    ? { whileInView: reduce ? undefined : "visible", viewport: { once: true, amount: 0.4 } }
    : { animate: reduce ? undefined : "visible" };
  return (
    <motion.span
      className="inline-block"
      initial={reduce ? false : "hidden"}
      transition={{ staggerChildren: 0.08, delayChildren: delay }}
      {...trigger}
    >
      {words.map((w, i) => {
        if (/^\s+$/.test(w)) return <Fragment key={`s-${i}`}>{w}</Fragment>;
        return (
          <motion.span
            key={`w-${i}`}
            className="inline-block whitespace-nowrap"
            variants={{
              hidden: { opacity: 0, filter: "blur(10px)" },
              visible: { opacity: 1, filter: "blur(0px)" },
            }}
            transition={{ duration: 1.2, ease: EASE }}
            style={{ willChange: "opacity, filter" }}
          >
            {w}
          </motion.span>
        );
      })}
    </motion.span>
  );
}
