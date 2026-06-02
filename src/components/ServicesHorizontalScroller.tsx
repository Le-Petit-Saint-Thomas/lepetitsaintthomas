"use client";

import Image from "next/image";
import { motion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { Service } from "@/types/content";

type ServiceWithImage = Service & { resolvedImage: string };

type Props = {
  services: ServiceWithImage[];
};

/**
 * Horizontal scroller that pins a viewport-height container while the user
 * scrolls vertically, translating a row of service cards horizontally.
 * Mirrors the bundle's "Services row" pattern: 3500h outer + 810h sticky
 * container + horizontal cards (500w each, 100px gap).
 *
 * On mobile (< 810px), the horizontal scroll pattern is disabled and replaced
 * with a vertical stack of cards, since horizontal scroll-jacking is broken on
 * narrow viewports and harder to interact with on touch devices.
 */
export function ServicesHorizontalScroller({ services }: Props) {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1200px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  if (!isDesktop) {
    return <ServicesVerticalStack services={services} />;
  }
  return <ServicesHorizontalScrollerDesktop services={services} />;
}

function ServicesVerticalStack({ services }: Props) {
  return (
    <section
      data-framer-name="Services row"
      className="relative w-full bg-ink"
    >
      <div className="flex w-full flex-col gap-[40px] px-[14px] pt-[70px] pb-[70px] md:gap-[60px] md:px-[50px] md:pt-[120px] md:pb-[120px]">
        <header className="flex w-full flex-col">
          <h2 className="font-serif text-[40px] font-normal leading-[36px] text-cream md:text-[60px] md:leading-[54px]">
            Every Detail,
          </h2>
          <h2 className="font-serif text-[40px] font-normal italic leading-[36px] text-cream md:text-[60px] md:leading-[54px]">
            Personally Curated
          </h2>
        </header>
        <div className="grid w-full grid-cols-1 gap-[30px] md:grid-cols-2 md:gap-x-[20px] md:gap-y-[50px]">
          {services.map((service) => (
            <article
              key={service.number}
              className="flex w-full flex-col gap-[30px]"
            >
              <div className="relative h-[317px] w-full overflow-hidden md:h-auto md:aspect-[345/302]">
                <Image
                  src={service.resolvedImage}
                  alt={service.title}
                  fill
                  sizes="(min-width: 810px) 345px, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="flex flex-col gap-[10px]">
                <h4 className="font-serif text-[24px] font-normal leading-[24px] text-cream md:text-[32px] md:leading-[32px]">
                  {service.title}
                </h4>
                <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-[#c7c7c7] lg:text-[16px] lg:leading-[22.4px]">
                  {service.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function ServicesHorizontalScrollerDesktop({ services }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });

  // Bundle behavior captured at 1440x900 (linear scroll mapping with spring lag):
  //   p=0.10 → tx≈-2138
  //   p=0.50 → tx≈-4419
  //   p=0.80 → tx≈-5941
  //   p≈0.92 → tx=-6000      (clamped after late-stage spring decay)
  // Bundle linear slope (settled): ~-5510 per unit progress. Active range starts
  // at tx=-1544 (heading + first card visible) and ends at tx=-6000 (last card resting).
  // Linear range covers ~80% of total scroll: p∈[0, 0.81] → tx∈[-1544, -6000].
  const x = useTransform(
    scrollYProgress,
    [0, 0.81, 1],
    ["-1600px", "-6000px", "-6000px"],
  );

  return (
    <section
      ref={ref}
      data-framer-name="Services row"
      className="relative w-full bg-ink"
      style={{ height: "4460px" }}
    >
      <div className="sticky top-0 flex h-screen w-full items-center overflow-hidden">
        <motion.div
          data-framer-name="scroller"
          className="flex flex-row items-center gap-[100px] pl-[1500px]"
          style={{ x, perspective: "1200px", willChange: "transform" }}
        >
          {/* Leading heading inside the horizontal scroller, matches bundle's "heading" slot */}
          <div className="flex w-[550px] shrink-0 flex-col">
            <h2 className="font-serif text-[40px] font-normal leading-[36px] text-cream md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
              Every Detail,
            </h2>
            <h2 className="font-serif text-[40px] font-normal italic leading-[36px] text-cream md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
              Personally Curated
            </h2>
          </div>
          {/* Cards row with 50px gap between cards */}
          <div className="flex flex-row gap-[50px]">
            {services.map((service) => (
              <article
                key={service.number}
                className="flex h-[585px] w-[500px] shrink-0 flex-col gap-[30px]"
              >
                <div className="relative h-[438px] w-[500px] overflow-hidden">
                  <Image
                    src={service.resolvedImage}
                    alt={service.title}
                    fill
                    sizes="500px"
                    className="object-cover"
                  />
                </div>
                <div className="flex flex-row gap-[20px]">
                  <span className="block w-[24px] shrink-0 font-sans text-[20px] font-medium leading-[24px] tracking-[-0.03em] text-cream">
                    {service.number}
                  </span>
                  <div className="flex flex-1 flex-col gap-[10px]">
                    <h4 className="font-serif text-[40px] font-normal leading-[40px] text-cream">
                      {service.title}
                    </h4>
                    <p className="font-sans text-[16px] font-normal leading-[22.4px] tracking-[-0.04em] text-[#c7c7c7]">
                      {service.description}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
