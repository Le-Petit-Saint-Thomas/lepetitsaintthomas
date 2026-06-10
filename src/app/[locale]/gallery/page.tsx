import { localeAlternates } from "@/lib/seo";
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
        {/* Hero strip — cream, no photo. */}
        <section className="relative z-[2] flex w-full flex-col gap-[36px] overflow-hidden bg-cream px-[14px] pb-[70px] md:gap-[48px] md:px-[50px] md:pb-0">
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

          {/* Section anchors — vertical stack, visible on mobile only. At md+ they render INSIDE GalleryGrid as a sticky left column. */}
          <AnimatedFadeUp
            as="nav"
            aria-label={t("filterAria")}
            className="relative z-[1] flex w-full flex-col gap-[14px] md:hidden"
          >
            {content.galleryByHousing.map((room) => (
              <a
                key={room.slug}
                href={`#${room.anchor}`}
                className="inline-block w-fit font-sans text-[12px] font-semibold leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{room.label}</MxpSlideUnderline>
              </a>
            ))}
          </AnimatedFadeUp>
        </section>

        {/* Room-grouped grids — reveal on scroll */}
        <div className="relative z-[2] flex w-full flex-col gap-[14px] bg-cream pb-[60px] md:mt-[120px] md:gap-[20px] md:pb-[120px] lg:mt-[200px] lg:gap-[50px] lg:pb-[206px]">
          {content.galleryByHousing.map((room, ri) => (
            <GalleryGrid
              key={room.slug}
              anchor={room.anchor}
              label={room.label}
              images={room.images}
              filterLabels={ri === 0 ? content.galleryByHousing.map((r) => ({ label: r.label, anchor: r.anchor })) : undefined}
            />
          ))}
        </div>

        <ReserveCTA />
      </main>
      <Footer />
    </>
  );
}
