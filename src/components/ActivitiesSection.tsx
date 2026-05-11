"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MotionH2 } from "@/components/motion/MotionH2";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { activities } from "@/lib/content";

export function ActivitiesSection() {
  const [activeIdx, setActiveIdx] = useState(0);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length === 0) return;
        const top = visible.reduce((acc, e) =>
          e.boundingClientRect.top < acc.boundingClientRect.top ? e : acc,
        );
        const idx = Number((top.target as HTMLElement).dataset.idx);
        if (!Number.isNaN(idx)) setActiveIdx(idx);
      },
      { rootMargin: "-40% 0px -40% 0px", threshold: 0 },
    );
    itemRefs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <section
      data-framer-name="Section - Activities"
      className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]"
    >
      <header className="mx-auto flex w-full flex-col md:w-[600px]">
        <MotionH2>Where Every Day is</MotionH2>
        <MotionH2 italic delay={0.12}>Designed for You</MotionH2>
      </header>

      <div className="flex w-full flex-col gap-[40px] md:flex-row md:gap-[30px] lg:gap-[50px]">
        {/* Left: image (sticky 516×630 on desktop, 348×464 on tablet) */}
        <div className="hidden w-full md:block md:w-[348px] md:shrink-0 lg:w-[516px]">
          <div className="md:sticky md:top-[120px]">
            <div className="relative h-[280px] w-full overflow-hidden md:h-[464px] md:w-[348px] lg:h-[630px] lg:w-[516px]">
              {activities.map((a, i) => (
                <Image
                  key={a.slug}
                  src={a.image}
                  alt={a.title}
                  fill
                  sizes="(min-width: 1200px) 516px, (min-width: 810px) 348px, 100vw"
                  className={`object-cover transition-opacity duration-700 ${i === activeIdx ? "opacity-100" : "opacity-0"}`}
                  priority={i === 0}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right: list */}
        <div className="flex-1">
          <ul className="flex w-full flex-col">
            {activities.map((a, i) => {
              const isActive = i === activeIdx;
              return (
                <li
                  key={a.slug}
                  ref={(el) => { itemRefs.current[i] = el; }}
                  data-idx={i}
                  aria-current={isActive ? "true" : undefined}
                  className="border-t border-ink/15 last:border-b"
                >
                  <div className="flex items-center justify-between gap-6 pt-[20px] pb-[20px] md:pt-[39px] md:pb-[40px]">
                    <h3
                      className={`flex-1 font-serif text-[32px] font-normal leading-[32px] tracking-[-0.04em] transition-colors duration-500 md:text-[48px] md:leading-[48px] lg:text-[60px] lg:leading-[60px] ${
                        isActive ? "text-ink" : "text-[#c7c7c7]"
                      }`}
                    >
                      {a.title}
                    </h3>
                    <span
                      className={`hidden font-sans text-[14px] tracking-[-0.04em] transition-colors duration-500 md:inline ${
                        isActive ? "text-ink/60" : "text-[#c7c7c7]"
                      }`}
                    >
                      0{i + 1}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-[30px] flex flex-col items-start gap-[20px] md:mt-[60px] md:gap-[30px] md:-translate-x-[20px] lg:mt-[100px]">
            <p className="w-full font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:w-[350px] lg:text-[16px] lg:leading-[22.4px]">
              Bellevoire presents a curated collection of experiences, from serene riverside strolls to immersive art and culture tours.
            </p>
            <Link
              href="/activities"
              className="inline-block font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
            >
              <MxpSlideUnderline>View All Activities</MxpSlideUnderline>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
