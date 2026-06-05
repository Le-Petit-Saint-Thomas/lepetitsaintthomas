import { localeAlternates } from "@/lib/seo";
import { getTranslations } from "next-intl/server";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { InnerPageHero } from "@/components/InnerPageHero";
import { ReserveCTA } from "@/components/ReserveCTA";
import { ServicesHorizontalScroller } from "@/components/ServicesHorizontalScroller";
import { PrivatisationSection } from "@/components/PrivatisationSection";
import { FAQSection } from "@/components/FAQSection";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { AnimatedImageReveal } from "@/components/motion/AnimatedImageReveal";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { getContent } from "@/content";
import type { Locale } from "@/i18n/routing";
import type { Service } from "@/types/content";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "servicesPage" });
  return { title: t("metaTitle"), description: t("metaDescription"), alternates: localeAlternates(locale, "/services") };
}

// Override images for the services that don't yet have proper bundle assets
// referenced in lib/content. These map titles → bundle-synced asset paths.
const serviceImageOverrides: Record<string, string> = {
  Concierge: "/images/services/concierge.jpeg",
  "Spa & Wellness": "/images/services/spa-wellness.jpeg",
  "Petite Café": "/images/services/petite-cafe.jpeg",
  "Photography Styling": "/images/services/photography-styling.jpeg",
  "Event Hosting": "/images/services/event-hosting.jpeg",
};

const imgFor = (s: Service): string => serviceImageOverrides[s.title] ?? s.image;

export default async function ServicesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("servicesPage");
  const content = getContent(locale as Locale);
  return (
    <>
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          titleLine1={t("line1")}
          titleLine2={t("line2")}
          italicLine={2}
          titleVariant="stacked-center"
          taglineWidth={470}
          taglineWidthTablet={350}
          tagline={t("tagline")}
          imageSrc="/photos/gallery/optimized/galerie9.webp"
          imageAlt="Le Clos du Petit Saint Thomas"
        />

        <div className="relative z-[2] flex w-full flex-col gap-[70px] bg-cream pt-[70px] md:gap-[120px] md:pt-[120px] lg:gap-[200px] lg:pt-[200px]">
          {/* Where Elegance Meets Ease — heading + asymmetric 2-col image grid */}
          <section className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] lg:gap-[100px] md:px-[50px]">
            <div className="flex w-full flex-col items-center gap-[14px] text-center md:gap-[20px]">
              <div className="flex flex-col items-center">
                <MotionH2 align="center">{t("sectionLine1")}</MotionH2>
                <MotionH2 align="center" italic delay={0.2}>{t("sectionLine2")}</MotionH2>
              </div>
              <AnimatedFadeUp as="p" delay={0.24} className="w-[300px] max-w-full text-center font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:w-[350px] lg:text-[16px] lg:leading-[22.4px]">
                {t("sectionTagline")}
              </AnimatedFadeUp>
            </div>
            <div className="mx-auto flex w-full max-w-[1340px] flex-col items-start gap-[10px] md:flex-row">
              <AnimatedImageReveal className="relative h-[266px] w-full overflow-hidden md:h-auto md:flex-1 md:basis-0 md:aspect-[665/488] lg:aspect-auto lg:h-[488px] lg:w-[665px] lg:flex-none">
                <ParallaxImage src="/photos/gallery/optimized/galerie7.webp" alt="Le Clos du Petit Saint Thomas" fill sizes="(min-width: 1200px) 665px, (min-width: 810px) 50vw, 100vw" className="object-cover" />
              </AnimatedImageReveal>
              <AnimatedImageReveal className="relative h-[399px] w-full overflow-hidden md:h-auto md:flex-1 md:basis-0 md:aspect-[665/732] lg:aspect-auto lg:h-[732px] lg:w-[665px] lg:flex-none" delay={0.15}>
                <ParallaxImage src="/photos/gallery/optimized/galerie12.webp" alt="Le Clos du Petit Saint Thomas" fill sizes="(min-width: 1200px) 665px, (min-width: 810px) 50vw, 100vw" className="object-cover" />
              </AnimatedImageReveal>
            </div>
          </section>

          {/* Every Detail, Personally Curated — bundle's horizontal sticky scroller */}
          <ServicesHorizontalScroller
            services={content.allServices.map((s) => ({ ...s, resolvedImage: imgFor(s) }))}
          />

          {/* Private hire — merged in from the former /privatisation page */}
          <PrivatisationSection />
        </div>

        <ReserveCTA />

        {/* Need-to-Know Elegance — FAQ accordion, comes after Reserve in bundle */}
        <div className="bg-cream pt-[70px] pb-[70px] md:pt-[120px] md:pb-[120px] lg:pt-[200px] lg:pb-[200px]">
          <FAQSection />
        </div>
      </main>
      <Footer />
    </>
  );
}
