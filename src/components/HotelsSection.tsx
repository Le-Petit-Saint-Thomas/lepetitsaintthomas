"use client";

import { Link } from "@/i18n/navigation";
import { motion } from "framer-motion";
import { MotionH2 } from "@/components/motion/MotionH2";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { useLocale, useTranslations } from "next-intl";
import { getContent } from "@/content";
import type { Locale } from "@/i18n/routing";

export function HotelsSection() {
  const content = getContent(useLocale() as Locale);
  const t = useTranslations("hotelsSection");
  const tc = useTranslations("common");
  return (
    <section
      data-framer-name="Section - Hotels"
      className="relative z-[2] flex w-full flex-col gap-[40px] overflow-hidden bg-cream px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]"
    >
      <header className="flex w-full flex-col">
        <MotionH2>{t("line1")}</MotionH2>
        <MotionH2 italic delay={0.2}>{t("line2")}</MotionH2>
      </header>

      <div className="flex w-full flex-col gap-[60px] md:gap-[80px] lg:gap-[100px]">
        {content.housings.map((hotel) => (
          <motion.article
            key={hotel.slug}
            className="flex w-full flex-col gap-[20px] md:gap-[22px] lg:flex-row lg:gap-[20px]"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 1.5, delay: 0, ease: [0.16, 1, 0.3, 1] as const }}
          >
            {/* Left wrapper: details + thumb (528 wide on desktop, full on mobile/tablet) */}
            <div className="flex w-full flex-col lg:w-[528px] lg:shrink-0">
              <div className="flex flex-col gap-[14px] md:gap-[20px]">
                <div className="w-full md:w-[250px]">
                  <h4 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                    {hotel.name}
                  </h4>
                </div>
                <p className="w-full max-w-[350px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:w-[350px] md:max-w-none lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.description}
                </p>
                <Link
                  href={hotel.href}
                  className="inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
                >
                  <MxpSlideUnderline>{tc("learnMore")}</MxpSlideUnderline>
                </Link>
              </div>
              {/* Secondary thumb (desktop only). Bundle clip is 370×300 (the 315 was the
                  105%-tall img layer, not the clip) and parallaxes gently: slope ~0.028
                  (K≈40 at 1440), distinct from the 0.083 showcase image. */}
              <div className="relative mt-[20px] hidden h-[200px] w-full overflow-hidden lg:ml-auto lg:mt-auto lg:block lg:h-[300px] lg:w-[370px]">
                <ParallaxImage
                  src={hotel.thumbImage}
                  alt={hotel.name}
                  fill
                  sizes="(min-width: 1200px) 370px, 100vw"
                  className="object-cover"
                  slope={0.028}
                />
              </div>
            </div>

            {/* Right: showcase image (792×672 desktop, full-width tablet/mobile).
                Bundle parallax (sampled): hotel slope ~0.083, 105%-tall layer
                (top-aligned); derived from the measured clip at every breakpoint. */}
            <div className="relative h-[307px] w-full overflow-hidden md:aspect-[1000/849] md:h-auto lg:aspect-auto lg:h-[672px] lg:w-[792px] lg:shrink-0">
              <ParallaxImage
                src={hotel.mainImage}
                alt={hotel.name}
                fill
                sizes="(min-width: 1200px) 792px, 100vw"
                className="object-cover"
                slope={0.083}
              />
            </div>
          </motion.article>
        ))}
      </div>
    </section>
  );
}
