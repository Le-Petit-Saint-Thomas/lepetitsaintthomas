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

export default function Home() {
  return (
    <>
      <Nav />
      <main className="relative w-full">
        <HeroSection />
        <div className="relative z-[2] flex w-full flex-col gap-[70px] bg-cream pt-[73px] md:gap-[120px] md:pt-[120px] lg:gap-[200px] lg:pt-[200px]">
          <AboutSection />
          <HotelsSection />
          <ServicesSection />
          <BannerSection
            imageSrc="/images/banner-seaside.jpeg"
            imageAlt="Seaside view"
            bigWords={["More", "than", "stay"]}
            italicWord={2}
            spacedHeading="At Bellevoire, every detail is designed to make you feel at home — with the elegance of Paris just beyond your door"
          />
          <ActivitiesSection />
          <BannerSection
            imageSrc="/images/banner-yacht.jpg"
            imageAlt="Yacht in the middle of sea"
            bigWords={["Planned", "for", "You"]}
            italicWord={1}
            spacedHeading="Every moment curated, every experience unforgettable — leave the planning to us."
            subtitleWidth={450}
            subtitleTopLg={683}
            ctaLabel="Book now"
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
