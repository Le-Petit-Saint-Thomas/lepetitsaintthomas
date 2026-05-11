"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { MotionH2 } from "@/components/motion/MotionH2";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { hotels } from "@/lib/content";

export function HotelsSection() {
  return (
    <section
      data-framer-name="Section - Hotels"
      className="relative z-[2] flex w-full flex-col gap-[40px] overflow-hidden bg-cream px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]"
    >
      <header className="flex w-full flex-col">
        <MotionH2>Paris Awaits at</MotionH2>
        <MotionH2 italic delay={0.12}>Your Bellevoire Retreat</MotionH2>
      </header>

      <div className="flex w-full flex-col gap-[60px] md:gap-[80px] lg:gap-[100px]">
        {hotels.map((hotel) => (
          <motion.article
            key={hotel.slug}
            className="flex w-full flex-col gap-[20px] md:gap-[22px] lg:flex-row"
            initial={{ opacity: 0, y: 60 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 1, delay: 0, ease: [0.16, 1, 0.3, 1] as const }}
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
                  <MxpSlideUnderline>Learn more</MxpSlideUnderline>
                </Link>
              </div>
              <div className="relative mt-[20px] hidden h-[200px] w-full overflow-hidden lg:ml-auto lg:mt-auto lg:block lg:h-[315px] lg:w-[370px]">
                <Image
                  src={hotel.thumbImage}
                  alt={hotel.name}
                  fill
                  sizes="(min-width: 1200px) 370px, 100vw"
                  className="object-cover"
                />
              </div>
            </div>

            {/* Right: showcase image (792×672 desktop, full-width tablet/mobile)
                Bundle parallax: image translates ~±150px vertically as section
                scrolls through viewport. */}
            <motion.div
              className="relative h-[307px] w-full overflow-hidden md:aspect-[1000/849] md:h-auto lg:aspect-auto lg:h-[672px] lg:w-[792px] lg:shrink-0"
              initial={{ scale: 1.04 }}
              whileInView={{ scale: 1 }}
              viewport={{ once: true, amount: 0, margin: "0px 0px -10px 0px" }}
              transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] as const }}
            >
              <ParallaxImage
                src={hotel.mainImage}
                alt={hotel.name}
                fill
                sizes="(min-width: 1200px) 792px, 100vw"
                className="object-cover"
                distance={-150}
              />
            </motion.div>
          </motion.article>
        ))}
      </div>
    </section>
  );
}
