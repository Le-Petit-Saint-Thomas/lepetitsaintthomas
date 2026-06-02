import { localeAlternates } from "@/lib/seo";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { ReserveCTA } from "@/components/ReserveCTA";
import { GalleryGrid } from "@/components/GalleryGrid";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { BlurWords } from "@/components/motion/BlurWords";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { getContent } from "@/content";
import type { Locale } from "@/i18n/routing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "galleryPage" });
  return { title: t("metaTitle"), description: t("metaDescription"), alternates: localeAlternates(locale, "/gallery") };
}

export default async function GalleryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = getContent(locale as Locale);
  const t = await getTranslations("galleryPage");
  return (
    <>
      <Nav />
      <main className="relative w-full bg-cream pt-[120px] md:pt-[200px]">
        {/* Hero strip — cream, no photo. Decorative leaf-branch parallax on the right. */}
        <section className="relative z-[2] flex w-full flex-col gap-[36px] overflow-hidden bg-cream px-[14px] pb-[70px] md:gap-[48px] md:px-[50px] md:pb-0">
          {/* Decorative leaf-branch — low-opacity, anchored top-right. The bundle keeps it
              visible at every breakpoint, only repositioned: phone right:-150/top:0,
              tablet left:96%/top:25%, desktop right:-120/top:-40. */}
          <div
            aria-hidden
            className="pointer-events-none absolute right-[-150px] top-0 h-[640px] w-[640px] opacity-[0.4] [mask-image:linear-gradient(270deg,rgba(0,0,0,0)_0%,#000_100%)] [-webkit-mask-image:linear-gradient(270deg,rgba(0,0,0,0)_0%,#000_100%)] md:left-[96%] md:right-auto md:top-[25%] lg:left-auto lg:right-[-120px] lg:top-[-40px]"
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

          <header className="relative z-[1] flex w-full max-w-[1340px] flex-col gap-[14px] md:gap-[30px]">
            <BlurWords
              as="h1"
              text={`${t("line1")} ${t("line2")}`}
              italicFrom={2}
              delay={0.2}
              className="font-serif text-[64px] font-normal leading-[57.6px] text-ink md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]"
            />
            <AnimatedFadeUp
              as="p"
              delay={0.3}
              className="max-w-[700px] font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]"
            >
              {t("tagline")}
            </AnimatedFadeUp>
          </header>

          {/* Filter tabs — vertical stack, visible on mobile only. At md+ the filters render INSIDE GalleryGrid as a sticky left column. */}
          <AnimatedFadeUp
            as="nav"
            aria-label={t("filterAria")}
            className="relative z-[1] flex w-full flex-col gap-[14px] md:hidden"
          >
            {content.galleryByHousing.map((hotel) => (
              <a
                key={hotel.slug}
                href={`#${hotel.anchor}`}
                className="inline-block w-fit font-sans text-[12px] font-semibold leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{hotel.label}</MxpSlideUnderline>
              </a>
            ))}
          </AnimatedFadeUp>
        </section>

        {/* Three hotel-grouped grids */}
        <div className="relative z-[2] flex w-full flex-col gap-[14px] bg-cream pb-[60px] md:mt-[120px] md:gap-[20px] md:pb-[120px] lg:mt-[200px] lg:gap-[50px] lg:pb-[206px]">
          {content.galleryByHousing.map((hotel, hi) => (
            <GalleryGrid
              key={hotel.slug}
              anchor={hotel.anchor}
              label={hotel.label}
              images={hotel.images}
              filterLabels={hi === 0 ? content.galleryByHousing.map(h => ({ label: h.label, anchor: h.anchor })) : undefined}
            />
          ))}
        </div>

        <ReserveCTA />
      </main>
      <Footer />
    </>
  );
}
