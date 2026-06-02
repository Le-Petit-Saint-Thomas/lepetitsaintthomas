"use client";

import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { useRef } from "react";
import { motion, useScroll, useTransform, useReducedMotion, type MotionValue } from "framer-motion";
import { MotionH2 } from "@/components/motion/MotionH2";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import type { Service } from "@/types/content";
import { useLocale, useTranslations } from "next-intl";
import { getContent } from "@/content";
import type { Locale } from "@/i18n/routing";

const EASE = [0.16, 1, 0.3, 1] as const;

export function ServicesSection({
  source = "services",
  ns = "servicesSection",
  ctaHref = "/services",
  ctaLabelKey = "viewAllServices",
}: {
  source?: "services" | "onsiteExperiences";
  ns?: string;
  ctaHref?: string;
  ctaLabelKey?: string;
} = {}) {
  const content = getContent(useLocale() as Locale);
  const data = content[source];
  const t = useTranslations(ns);
  const tc = useTranslations("common");
  return (
    <section
      data-framer-name="Section - Services"
      className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]"
    >
      <header className="flex w-full flex-col">
        <MotionH2>{t("line1")}</MotionH2>
        <MotionH2 italic delay={0.2}>{t("line2")}</MotionH2>
      </header>

      <div className="flex w-full flex-col gap-[20px]">
        {data.map((service) => (
          <ServiceRow key={service.number} service={service} />
        ))}
      </div>

      <footer className="flex w-full flex-col items-center justify-center gap-[20px] text-center md:gap-[30px]">
        <motion.p
          className="w-full max-w-full text-center font-serif text-[24px] leading-[24px] text-ink md:w-[550px] md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 1.5, ease: EASE }}
        >
          {t("intro")}
        </motion.p>
        <Link
          href={ctaHref}
          className="inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
        >
          <MxpSlideUnderline>{tc(ctaLabelKey)}</MxpSlideUnderline>
        </Link>
      </footer>
    </section>
  );
}

/**
 * Service row reveal (bundle, scroll-linked): the whole row content lags upward
 * (~translateY -90 -> 0) and the image scales in (~1.08 -> 1.0) as the row scrolls
 * up from the viewport bottom, both settling by ~60% of the viewport (progress 0.31).
 * Scroll is measured on a non-transformed wrapper to avoid a measurement feedback loop.
 */
function ServiceRow({ service }: { service: Service }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 0.31], [-95, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.31], [1.08, 1]);

  return (
    <div ref={ref} className="w-full">
      <motion.article
        className="flex w-full flex-col items-start gap-[14px] border-t border-ink/15 pt-[20px] md:gap-[30px] md:pt-[19px] lg:flex-row lg:gap-[50px]"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 1.5, ease: EASE }}
        style={reduce ? undefined : { y }}
      >
        {/* Top row: number + title side-by-side */}
        <div className="flex w-full flex-row items-baseline gap-[14px] md:gap-[30px] lg:contents">
          <span className="block w-[24px] shrink-0 font-sans text-[14px] font-medium leading-[16.8px] tracking-[-0.03em] text-ink md:text-[18px] md:leading-[21.6px] lg:text-[20px] lg:leading-[24px]">
            {service.number}
          </span>
          <h3 className="block w-full font-serif text-[32px] font-normal leading-[32px] tracking-[-0.04em] text-ink md:text-[48px] md:leading-[48px] lg:w-[410px] lg:shrink-0 lg:text-[60px] lg:leading-[60px]">
            {service.title}
          </h3>
        </div>
        {/* Bottom row at tablet: description on left, image on right */}
        <div className="flex w-full flex-col gap-[14px] md:flex-row md:gap-[60px] lg:contents">
          <p className="block w-full font-sans text-[14px] font-normal leading-[16.8px] tracking-[-0.03em] text-ink md:flex-[405] md:text-[18px] md:leading-[21.6px] md:tracking-[-0.04em] lg:w-[378px] lg:flex-initial lg:text-[20px] lg:font-medium lg:leading-[24px] lg:tracking-[-0.03em]">
            {service.description}
          </p>
          <ServiceImage src={service.image} alt={service.title} scale={reduce ? undefined : scale} />
        </div>
      </motion.article>
    </div>
  );
}

function ServiceImage({ src, alt, scale }: { src: string; alt: string; scale?: MotionValue<number> }) {
  return (
    <div className="relative h-[234px] w-full overflow-hidden md:h-auto md:flex-[435] md:aspect-[1.548] lg:aspect-auto lg:h-[244px] lg:w-[378px] lg:flex-initial">
      <motion.div className="absolute inset-0 will-change-transform" style={scale ? { scale } : undefined}>
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(min-width: 1200px) 378px, (min-width: 810px) 50vw, 100vw"
          className="object-cover"
        />
      </motion.div>
    </div>
  );
}
