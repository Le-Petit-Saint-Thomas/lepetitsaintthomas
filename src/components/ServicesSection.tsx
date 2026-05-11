"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedChars } from "@/components/motion/AnimatedChars";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { services } from "@/lib/content";

export function ServicesSection() {
  return (
    <section
      data-framer-name="Section - Services"
      className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]"
    >
      <header className="flex w-full flex-col">
        <MotionH2>Personalized</MotionH2>
        <MotionH2 italic delay={0.12}>Services</MotionH2>
      </header>

      <div className="flex w-full flex-col gap-[20px]">
        {services.map((service) => (
          <motion.article
            key={service.number}
            className="flex w-full flex-col items-start gap-[14px] border-t border-ink/15 pt-[20px] md:gap-[20px] md:pt-[19px] lg:flex-row lg:gap-[50px]"
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] as const }}
          >
            {/* Top row: number + title side-by-side */}
            <div className="flex w-full flex-row items-baseline gap-[14px] md:gap-[36px] lg:contents">
              <span className="block w-[24px] shrink-0 font-sans text-[14px] font-medium leading-[16.8px] tracking-[-0.03em] text-ink md:text-[18px] md:leading-[21.6px] lg:text-[20px] lg:leading-[24px]">
                {service.number}
              </span>
              <h3 className="block w-full font-serif text-[32px] font-normal leading-[32px] tracking-[-0.04em] text-ink md:text-[48px] md:leading-[48px] lg:w-[410px] lg:shrink-0 lg:text-[60px] lg:leading-[60px]">
                {service.title}
              </h3>
            </div>
            {/* Bottom row at tablet: description on left, image on right */}
            <div className="flex w-full flex-col gap-[14px] md:flex-row md:gap-[50px] lg:contents">
              <p className="block w-full font-sans text-[14px] font-normal leading-[16.8px] tracking-[-0.03em] text-ink md:flex-1 md:text-[18px] md:leading-[21.6px] md:tracking-[-0.04em] lg:w-[378px] lg:flex-initial lg:text-[20px] lg:font-medium lg:leading-[24px] lg:tracking-[-0.03em]">
                {service.description}
              </p>
              <div className="relative h-[234px] w-full overflow-hidden md:h-auto md:flex-1 md:aspect-[340/219] lg:aspect-auto lg:h-[244px] lg:w-[378px] lg:flex-initial">
                <Image
                  src={service.image}
                  alt={service.title}
                  fill
                  sizes="(min-width: 1200px) 378px, (min-width: 810px) 50vw, 100vw"
                  className="object-cover"
                />
              </div>
            </div>
          </motion.article>
        ))}
      </div>

      <footer className="flex w-full flex-col items-center justify-center gap-[20px] text-center md:gap-[30px]">
        <p className="w-full max-w-full text-center font-serif text-[24px] leading-[24px] text-ink md:w-[550px] md:text-[40px] md:leading-[40px]">
          <AnimatedChars text="Your comfort and desires shape every detail of your stay. Whether you're eager to immerse yourself in handpicked Parisian experiences." staggerDelay={0.012} duration={0.6} />
        </p>
        <Link
          href="/services"
          className="inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
        >
          <MxpSlideUnderline>View All services</MxpSlideUnderline>
        </Link>
      </footer>
    </section>
  );
}
