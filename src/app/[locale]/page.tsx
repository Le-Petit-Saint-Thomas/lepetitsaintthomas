import { getTranslations, setRequestLocale } from "next-intl/server";
import { Nav } from "@/components/Nav";
import { HeroSection } from "@/components/HeroSection";
import { AboutSection } from "@/components/AboutSection";
import { HotelsSection } from "@/components/HotelsSection";
import { ServicesSection } from "@/components/ServicesSection";
import { BannerSection } from "@/components/BannerSection";
import { ActivitiesSection } from "@/components/ActivitiesSection";
import { GallerySection } from "@/components/GallerySection";
import { ReserveSection } from "@/components/ReserveSection";
import { Footer } from "@/components/Footer";
import { StructuredData } from "@/components/StructuredData";
import { faqJsonLd } from "@/lib/structured-data";
import { localeAlternates } from "@/lib/seo";
import type { Locale } from "@/i18n/routing";
import type { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "homePage" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: localeAlternates(locale, ""),
  };
}

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("homePage");
  const tc = await getTranslations("common");

  return (
    <>
      <StructuredData data={faqJsonLd(locale as Locale)} />
      <Nav />
      <main className="relative w-full">
        <HeroSection />
        <div className="relative z-[2] flex w-full flex-col gap-[70px] bg-cream pt-[73px] md:gap-[120px] md:pt-[120px] lg:gap-[200px] lg:pt-[200px]">
          <AboutSection />
          <HotelsSection />
          <ServicesSection />
          {/* On-site experiences (sauna, patio, art, privatisation) — same layout as Services */}
          <ServicesSection
            source="onsiteExperiences"
            ns="onsiteSection"
            ctaHref="/privatisation"
            ctaLabelKey="viewMore"
          />
          <BannerSection
            imageSrc="/photos/gallery/optimized/galerie8.webp"
            imageAlt={t("banner1alt")}
            bigWords={[t("banner1w1"), t("banner1w2"), t("banner1w3")]}
            italicWord={2}
            spacedHeading={t("banner1heading")}
          />
          <ActivitiesSection />
          <BannerSection
            imageSrc="/photos/gallery/optimized/galerie10.webp"
            imageAlt={t("banner2alt")}
            bigWords={[t("banner2w1"), t("banner2w2"), t("banner2w3")]}
            italicWord={1}
            spacedHeading={t("banner2heading")}
            subtitleWidth={450}
            ctaLabel={tc("bookNow")}
            ctaHref="/book"
          />
          <GallerySection />
          <ReserveSection />
        </div>
        <Footer />
      </main>
    </>
  );
}
