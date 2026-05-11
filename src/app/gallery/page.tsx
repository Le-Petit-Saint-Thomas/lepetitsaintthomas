import type { Metadata } from "next";
import Image from "next/image";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { ReserveCTA } from "@/components/ReserveCTA";
import { GalleryGrid } from "@/components/GalleryGrid";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { AnimatedChars } from "@/components/motion/AnimatedChars";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { galleryByHotel } from "@/lib/content";

export const metadata: Metadata = {
  title: "Gallery — Bellevoire",
  description:
    "A visual journey through the elegance, charm, and timeless beauty of our spaces and experiences.",
};

export default function GalleryPage() {
  return (
    <>
      <Nav />
      <main className="relative w-full bg-cream pt-[120px] md:pt-[200px]">
        {/* Hero strip — cream, no photo. Decorative leaf-branch parallax on the right at lg+. */}
        <section className="relative z-[2] flex w-full flex-col gap-[36px] overflow-hidden bg-cream px-[14px] pb-[60px] md:gap-[48px] md:px-[50px] md:pb-0">
          {/* Decorative leaf-branch — only renders at lg+, low-opacity, anchored top-right */}
          <div
            aria-hidden
            className="pointer-events-none absolute right-[-120px] top-[-40px] hidden h-[640px] w-[640px] opacity-[0.55] lg:block"
          >
            <Image
              src="/images/decor/leaf-branch.png"
              alt=""
              fill
              priority={false}
              sizes="640px"
              className="object-contain object-right-top"
            />
          </div>

          <header className="relative z-[1] flex w-full max-w-[1340px] flex-col gap-[20px] md:gap-[28px]">
            <h1 className="font-serif text-[64px] font-normal leading-[57.6px] text-ink md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]">
              Our <span className="italic">gallery</span>
            </h1>
            <p className="max-w-[700px] font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
              <AnimatedChars
                text="A visual journey through the elegance, charm, and timeless beauty of our spaces and experiences."
                staggerDelay={0.012}
                initialDelay={0.2}
                duration={0.6}
              />
            </p>
          </header>

          {/* Filter tabs — vertical stack, visible on mobile only. At md+ the filters render INSIDE GalleryGrid as a sticky left column. */}
          <AnimatedFadeUp
            as="nav"
            aria-label="Gallery filter"
            className="relative z-[1] flex w-full flex-col gap-3 md:hidden"
          >
            {galleryByHotel.map((hotel) => (
              <a
                key={hotel.slug}
                href={`#${hotel.anchor}`}
                className="inline-block w-fit font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{hotel.label}</MxpSlideUnderline>
              </a>
            ))}
          </AnimatedFadeUp>
        </section>

        {/* Three hotel-grouped grids */}
        <div className="relative z-[2] flex w-full flex-col gap-[12px] bg-cream pb-[60px] md:mt-[120px] md:gap-[20px] md:pb-[120px] lg:mt-[200px] lg:gap-[50px] lg:pb-[206px]">
          {galleryByHotel.map((hotel, hi) => (
            <GalleryGrid
              key={hotel.slug}
              anchor={hotel.anchor}
              label={hotel.label}
              images={hotel.images}
              filterLabels={hi === 0 ? galleryByHotel.map(h => ({ label: h.label, anchor: h.anchor })) : undefined}
            />
          ))}
        </div>

        <ReserveCTA />
      </main>
      <Footer />
    </>
  );
}
