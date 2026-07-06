"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { motion, useReducedMotion } from "framer-motion";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Full-bleed hero: a muted, looping video teaser (a 3:42–4:30 excerpt of the
 * Vimeo film) behind a dark bottom scrim, with the restaurant name as the
 * (visible) H1 in Goudy and the two primary CTAs ("Réserver une table" /
 * "Offrir une expérience"). Mirrors the video-background technique used by
 * {@link VideoHero} on /about: plain HTML5 video (autoPlay/loop/muted/
 * playsInline), so it costs no client JS beyond the entrance animation. MP4 is
 * the Safari/iOS fallback for the VP9 WebM; the browser downloads only one.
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
    <section className="relative flex min-h-svh min-h-dvh w-full items-end overflow-hidden bg-black">
      <video
        className="absolute inset-0 h-full w-full object-cover object-center"
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        poster="/videos/pst-home-poster.jpg"
        aria-hidden="true"
      >
        <source src="/videos/pst-home.webm" type="video/webm" />
        <source src="/videos/pst-home.mp4" type="video/mp4" />
      </video>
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
