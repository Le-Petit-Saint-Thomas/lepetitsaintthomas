"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { KenBurnsImage } from "@/components/motion/KenBurnsImage";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Full-bleed hero: Ken-Burns banner, dark bottom scrim, the restaurant name as
 * the (now visible) H1 in Goudy, and the two primary CTAs. Same destinations as
 * the legacy hero buttons ("Réserver une table" / "Offrir une expérience").
 */
export function HomeHero() {
  const t = useTranslations("home");
  const tc = useTranslations("common");
  const reduce = useReducedMotion();
  const rise = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 24 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 1, delay, ease: EASE },
        };

  return (
    <section className="relative flex min-h-svh min-h-dvh w-full items-end overflow-hidden">
      <KenBurnsImage
        src="/photos/home/banner.jpg"
        alt={t("hero.bannerAlt")}
        fill
        priority
        sizes="100vw"
        className="object-cover"
      />
      {/* Scrim for legibility */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/25" />

      <div className="relative z-10 mx-auto w-full max-w-screen-2xl px-5 pb-16 md:px-10 md:pb-24">
        <motion.p
          {...rise(0.1)}
          className="text-label text-white/85"
        >
          {t("hero.eyebrow")}
        </motion.p>
        <motion.h1
          {...rise(0.22)}
          className="text-hero mt-4 max-w-[14ch] text-white"
        >
          Le Petit Saint Thomas
        </motion.h1>
        <motion.div
          {...rise(0.4)}
          className="mt-8 flex flex-col gap-3 sm:flex-row"
        >
          <Link
            href={{ pathname: "/booking", query: { type: "restaurant" } }}
            className="border border-primary bg-primary px-7 py-3.5 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-white"
          >
            {tc("bookTable")}
          </Link>
          <Link
            href="/offer"
            className="border border-white/80 px-7 py-3.5 text-center font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-white hover:text-foreground"
          >
            {tc("offerExperience")}
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
