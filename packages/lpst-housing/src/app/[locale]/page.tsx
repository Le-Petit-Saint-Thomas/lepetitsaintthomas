import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { AboutSection } from '@/components/about-section';
import { ActivitiesSection } from '@/components/activities-section';
import { BannerSection } from '@/components/banner-section';
import { Footer } from '@/components/footer';
import { GallerySection } from '@/components/gallery-section';
import { HeroSection } from '@/components/hero-section';
import { HotelsSection } from '@/components/hotels-section';
import { Nav } from '@/components/nav';
import { ReserveSection } from '@/components/reserve-section';
import { ServicesSection } from '@/components/services-section';
import { StructuredData } from '@/components/structured-data';
import { pageMetadata } from '@/lib/seo';
import { faqJsonLd } from '@/lib/structured-data';

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'homePage' });

  return pageMetadata({
    description: t('metaDescription'),
    locale,
    path: '',
    title: t('metaTitle'),
  });
};

const Home = async ({ params }: { params: Promise<{ locale: string }> }) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('homePage');
  const tc = await getTranslations('common');

  return (
    <>
      <StructuredData data={faqJsonLd(locale)} />
      <Nav />
      <main className="relative w-full">
        <HeroSection />
        <div className="bg-cream relative z-[2] flex w-full flex-col gap-[70px] pt-[73px] md:gap-[120px] md:pt-[120px] lg:gap-[200px] lg:pt-[200px]">
          <AboutSection />
          <HotelsSection />
          <ServicesSection />
          <BannerSection
            imageSrc="/photos/gallery/optimized/6- EXT-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp"
            imageAlt={t('banner1alt')}
            bigWords={[t('banner1w1'), t('banner1w2'), t('banner1w3')]}
            italicWord={2}
            spacedHeading={t('banner1heading')}
          />
          <ActivitiesSection />
          <BannerSection
            imageSrc="/photos/gallery/optimized/12-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp"
            imageAlt={t('banner2alt')}
            bigWords={[t('banner2w1'), t('banner2w2'), t('banner2w3')]}
            italicWord={1}
            spacedHeading={t('banner2heading')}
            subtitleWidth={450}
            ctaLabel={tc('bookNow')}
            ctaHref="/book"
          />
          <GallerySection />
          <ReserveSection />
        </div>
        <Footer />
      </main>
    </>
  );
};

export default Home;
