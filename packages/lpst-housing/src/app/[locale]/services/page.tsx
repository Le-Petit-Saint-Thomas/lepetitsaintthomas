import { getTranslations, setRequestLocale } from 'next-intl/server';

import { FAQSection } from '@/components/faq-section';
import { Footer } from '@/components/footer';
import { InnerPageHero } from '@/components/inner-page-hero';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { AnimatedImageReveal } from '@/components/motion/animated-image-reveal';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { Nav } from '@/components/nav';
import { ReserveCTA } from '@/components/reserve-cta';
import { ServicesHorizontalScroller } from '@/components/services-horizontal-scroller';
import { ServicesMenuCatalog } from '@/components/services-menu-catalog';
import { StructuredData } from '@/components/structured-data';
import { getContent } from '@/content';
import { pageMetadata } from '@/lib/seo';
import { servicesCatalogJsonLd } from '@/lib/structured-data';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'servicesPage' });

  return pageMetadata({
    description: t('metaDescription'),
    locale,
    path: '/services',
    title: t('metaTitle'),
  });
};

const ServicesPage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('servicesPage');
  const content = getContent(locale);

  return (
    <>
      <StructuredData data={servicesCatalogJsonLd(locale)} />
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          titleLine1={t('line1')}
          titleLine2={t('line2')}
          italicLine={2}
          titleVariant="stacked-center"
          taglineWidth={470}
          taglineWidthTablet={350}
          tagline={t('tagline')}
          imageSrc="/photos/gallery/optimized/services-banner-sarah-moinard.webp"
          imageAlt="Le Clos du Petit Saint Thomas"
        />

        <div className="bg-cream relative z-[2] flex w-full flex-col gap-[70px] pt-[70px] md:gap-[120px] md:pt-[120px] lg:gap-[200px] lg:pt-[200px]">
          {/* Where Elegance Meets Ease — heading + asymmetric 2-col image grid */}
          <section className="bg-cream relative z-[2] flex w-full flex-col gap-[40px] px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            <div className="flex w-full flex-col items-center gap-[14px] text-center md:gap-[20px]">
              <div className="flex flex-col items-center">
                <MotionH2 align="center">{t('sectionLine1')}</MotionH2>
                <MotionH2 align="center" italic delay={0.2}>
                  {t('sectionLine2')}
                </MotionH2>
              </div>
              <AnimatedFadeUp
                as="p"
                delay={0.24}
                className="text-ink w-[300px] max-w-full text-center font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] md:w-[350px] lg:text-[16px] lg:leading-[22.4px]"
              >
                {t('sectionTagline')}
              </AnimatedFadeUp>
            </div>
            <div className="mx-auto flex w-full max-w-[1340px] flex-col items-start gap-[10px] md:flex-row">
              <AnimatedImageReveal className="relative h-[266px] w-full overflow-hidden md:aspect-[665/488] md:h-auto md:flex-1 md:basis-0 lg:aspect-auto lg:h-[488px] lg:w-[665px] lg:flex-none">
                <ParallaxImage
                  src="/photos/gallery/optimized/galerie7.webp"
                  alt="Le Clos du Petit Saint Thomas"
                  fill
                  sizes="(min-width: 1200px) 665px, (min-width: 810px) 50vw, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>
              <AnimatedImageReveal
                className="relative h-[399px] w-full overflow-hidden md:aspect-[665/732] md:h-auto md:flex-1 md:basis-0 lg:aspect-auto lg:h-[732px] lg:w-[665px] lg:flex-none"
                delay={0.15}
              >
                <ParallaxImage
                  src="/photos/gallery/optimized/galerie12.webp"
                  alt="Le Clos du Petit Saint Thomas"
                  fill
                  sizes="(min-width: 1200px) 665px, (min-width: 810px) 50vw, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>
            </div>
          </section>

          {/* Every Detail, Personally Curated — bundle's horizontal sticky scroller */}
          <ServicesHorizontalScroller
            services={content.allServices.map((s) => ({
              ...s,
              resolvedImage: s.image,
            }))}
            headingLine1={t('scrollerLine1')}
            headingLine2={t('scrollerLine2')}
          />

          <ServicesMenuCatalog locale={locale} />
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
};

export default ServicesPage;
