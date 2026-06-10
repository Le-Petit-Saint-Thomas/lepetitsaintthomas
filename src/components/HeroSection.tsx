"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";

const EASE = [0.16, 1, 0.3, 1] as const;

export function HeroSection() {
  const t = useTranslations("heroSection");
  // h-[100svh] not h-screen(100vh): a full-vh box sits behind the mobile browser toolbar,
  // hiding the bottom-anchored (items-end pb-[70px]) wordmark + tagline. svh = the
  // toolbar-visible height, so the bottom content always clears the toolbar.
  return (
    <header
      className="sticky top-0 z-[1] flex h-[100svh] min-h-[640px] w-full items-end justify-center bg-ink"
    >
      {/* Bundle hero bg: scale(1.2) -> 1, 2s, 200ms delay, ease-out (Ken-Burns). */}
      <motion.div
        className="absolute inset-0 overflow-hidden"
        initial={{ scale: 1.2 }}
        animate={{ scale: 1 }}
        transition={{ duration: 2, delay: 0.2, ease: EASE }}
      >
        <Image
          src="/photos/gallery/optimized/12-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp"
          alt={t("bgAlt")}
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        {/* Subtle bottom scrim so the white logo + tagline stay legible. */}
        <div className="absolute inset-0 bg-gradient-to-t from-ink/60 via-ink/10 to-transparent" />
      </motion.div>

      {/* Content sits at the very bottom; the wordmark box may extend slightly below the fold. */}
      <div className="relative z-[1] flex w-full flex-col items-center gap-[14px] px-[14px] pb-[70px] md:gap-[30px] md:px-[50px] md:pb-[60px]">
        {/* Bundle tagline: opacity 0 -> 1, 2s, 400ms delay (block fade). */}
        <motion.p
          className="w-[240px] text-center font-sans text-[16px] font-normal leading-[19.2px] tracking-[-0.48px] text-cream md:w-[300px] md:text-[18px] md:leading-[21.6px] md:tracking-[-0.54px] lg:text-[22px] lg:leading-[26.4px] lg:tracking-[-0.66px]"
          initial={{ opacity: 0.001 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 2, delay: 0.4, ease: EASE }}
        >
          {t("tagline")}
        </motion.p>
        {/* Giant wordmark → the real Le Clos logo, width-constrained so it fills the
            hero without overpowering it. translateY(50px)->0 + opacity, 1.5s, 800ms delay. */}
        <motion.div
          className="w-full max-w-[1000px]"
          initial={{ opacity: 0.001, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.5, delay: 0.8, ease: EASE }}
        >
          <h1 className="sr-only">{t("wordmarkAlt")}</h1>
          <Image
            src="/logos/logo-white.svg"
            alt=""
            aria-hidden
            width={1000}
            height={337}
            priority
            className="block h-auto w-full"
          />
        </motion.div>
      </div>
    </header>
  );
}
