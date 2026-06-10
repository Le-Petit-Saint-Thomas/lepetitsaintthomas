import { localeAlternates } from "@/lib/seo";
import { getTranslations } from "next-intl/server";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { ReserveCTA } from "@/components/ReserveCTA";
import { GalleryGrid } from "@/components/GalleryGrid";
import { GalleryNav } from "@/components/GalleryNav";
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

  // Group rooms by their main axis (Villa Arty / Atelier d'Artistes / Le Clos),
  // preserving the content order — drives both the desktop and mobile anchor nav.
  const navGroups: { axis: string; rooms: { label: string; anchor: string }[] }[] = [];
  for (const room of content.galleryByHousing) {
    let group = navGroups.find((g) => g.axis === room.axis);
    if (!group) {
      group = { axis: room.axis, rooms: [] };
      navGroups.push(group);
    }
    group.rooms.push({ label: room.label, anchor: room.anchor });
  }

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

          {/* Anchors grouped by housing — vertical stack, visible on mobile only. At md+ they render INSIDE GalleryGrid as a sticky left column. */}
          <AnimatedFadeUp
            as="nav"
            aria-label={t("filterAria")}
            className="relative z-[1] flex w-full flex-col gap-[20px] md:hidden"
          >
            {navGroups.map((group) => (
              <div key={group.axis} className="flex flex-col gap-[10px]">
                <span className="font-serif text-[18px] font-normal leading-[1] text-ink">{group.axis}</span>
                {group.rooms.map((room) => (
                  <a
                    key={room.anchor}
                    href={`#${room.anchor}`}
                    className="inline-block w-fit font-sans text-[12px] font-semibold leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]"
                  >
                    <MxpSlideUnderline>{room.label}</MxpSlideUnderline>
                  </a>
                ))}
              </div>
            ))}
          </AnimatedFadeUp>
        </section>

        {/* Rooms grouped by housing — persistent sticky menu + reveal on scroll */}
        <div className="relative z-[2] bg-cream pb-[60px] md:mt-[120px] md:flex md:gap-x-[50px] md:px-[50px] md:pb-[120px] lg:mt-[200px] lg:gap-x-[100px] lg:pb-[206px]">
          <GalleryNav groups={navGroups} />
          <div className="flex min-w-0 flex-1 flex-col gap-[14px] px-[14px] md:gap-[20px] md:px-0 lg:gap-[50px]">
            {content.galleryByHousing.map((room) => (
              <GalleryGrid
                key={room.slug}
                anchor={room.anchor}
                label={room.label}
                images={room.images}
              />
            ))}
          </div>
        </div>

        <ReserveCTA />
      </main>
      <Footer />
    </>
  );
}
