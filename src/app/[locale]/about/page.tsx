import Image from "next/image";
import { localeAlternates } from "@/lib/seo";
import { Link } from "@/i18n/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { InnerPageHero } from "@/components/InnerPageHero";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { AnimatedImageReveal } from "@/components/motion/AnimatedImageReveal";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { ScrollRotateCard } from "@/components/motion/ScrollRotateCard";
import { GalleryMarquee } from "@/components/GalleryMarquee";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { StarMarkIcon } from "@/components/icons";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "aboutPage" });
  return { title: t("metaTitle"), description: t("metaDescription"), alternates: localeAlternates(locale, "/about") };
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("aboutPage");
  const tc = await getTranslations("common");
  return (
    <>
      <Nav />
      <main className="relative w-full">
        <InnerPageHero
          eyebrow={t("eyebrow")}
          titleLine1={t("line1")}
          titleLine2={t("line2")}
          italicLine={2}
          tagline={t("tagline")}
          taglineWidthPhone={200}
          imageSrc="/photos/gallery/optimized/galerie.webp"
          imageAlt={t("brand")}
        />

        <div className="relative z-[2] flex w-full flex-col gap-[70px] bg-cream pt-[70px] pb-[74px] md:gap-[120px] md:pt-[120px] md:pb-[120px] lg:gap-[200px] lg:pt-[200px] lg:pb-[205px]">
          {/* Welcome to Bellevoire section */}
          <section className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream md:gap-[60px] lg:gap-[100px]">
            <div className="flex w-full flex-col items-center gap-[14px] px-[14px] md:gap-[20px] md:px-0">
              {/* Same three-line lockup as the homepage AboutSection heading
                  (left / center / right-italic, centered on phone). These lines are
                  shorter than the homepage ones, so the block is wider (700/950 vs
                  600/800) to keep the line starts stepping left → right; at 600/800
                  the centered line 2 and right-aligned line 3 start at the same x. */}
              <div className="flex w-full max-w-full flex-col md:w-[700px] lg:w-[950px]">
                <MotionH2 align="left" phoneAlign="center">{t("welcomeLine1")}</MotionH2>
                <MotionH2 align="center" phoneAlign="center" delay={0.2}>{t("welcomeLine2")}</MotionH2>
                <MotionH2 align="right" phoneAlign="center" italic delay={0.4}>{t("welcomeLine3")}</MotionH2>
              </div>
            </div>

            {/* Image is full-bleed (flush-left) on phone; only the text column is padded. */}
            {/* Tablet: bundle uses a FLEX row (image `flex:1.2 0 0` with
                aspect-ratio 0.857, text `flex:1 0 0`) — the aspect+flex interaction
                resolves the image to ~50.18vw (not a clean 50vw grid track), which
                also sets the text column's x. Phone stays 1-col, desktop the 731px grid. */}
            <div className="grid w-full grid-cols-1 items-start gap-[30px] md:flex md:flex-row md:gap-0 lg:grid lg:grid-cols-[731px_1fr]">
              <AnimatedImageReveal className="relative aspect-[0.857] w-full max-w-full overflow-hidden md:w-auto md:flex-[1.2_0_0%] lg:aspect-auto lg:h-[853px] lg:w-[731px] lg:flex-none">
                {/* Bundle parallax (slope 0.111), 105%-tall layer — derived from the
                    measured clip + viewport so it tracks every breakpoint. */}
                <ParallaxImage
                  src="/photos/home/owners.jpg"
                  alt={t("ownersHeading")}
                  fill
                  sizes="(min-width: 1200px) 731px, (min-width: 810px) 398px, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>
              <AnimatedFadeUp className="flex flex-col gap-[14px] px-[14px] md:flex-[1_0_0%] md:gap-[30px] md:px-0 md:pl-[30px] md:pr-[50px] lg:pl-[50px] lg:pr-[50px]" delay={0.1} xFrom={-20}>
                <h3 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  {t("ownersHeading")}
                </h3>
                <p className="font-serif text-[18px] font-normal leading-[19.8px] tracking-[-0.01em] text-ink md:text-[22px] md:leading-[24.2px] lg:text-[28px] lg:leading-[30.8px]">
                  {t("bodyP1")}
                </p>
                <div className="flex flex-col gap-[14px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
                  <p>{t("bodyP2")}</p>
                  <p>{t("bodyP3")}</p>
                </div>
              </AnimatedFadeUp>
            </div>
          </section>

          {/* In the Spotlight — label + real partner-listing logos in their own brand
              colours (Madame Figaro wordmark, En Vendée two-tone, Go Challans full-colour).
              Each logo links to our listing on that site. */}
          <AnimatedFadeUp as="section" className="relative z-[2] flex w-full flex-col items-center gap-[20px] bg-cream px-[14px] md:gap-[30px] md:px-[50px]">
            <p className="text-center font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">{t("spotlight")}</p>
            <div className="flex w-full max-w-[1340px] flex-wrap items-center justify-center gap-x-[50px] gap-y-[24px]">
              {[
                {
                  // Links to the ELLE print feature (PDF) rather than an external listing.
                  src: "/images/about/spotlight/elle.svg",
                  width: 3000,
                  height: 1228,
                  label: "ELLE",
                  href: "/docs/parution-elle.pdf",
                },
                {
                  src: "/images/about/spotlight/madame-figaro.svg",
                  width: 200,
                  height: 51,
                  label: "Madame Figaro",
                  href: "https://adresses-incontournables.madame.lefigaro.fr/besoin-evasion/clos-du-petit-saint-thomas/",
                },
                {
                  src: "/images/about/spotlight/en-vendee.png",
                  width: 790,
                  height: 545,
                  label: "En Vendée",
                  href: "https://www.vendee-tourisme.com/locations-et-gites-en-vendee/le-clos-du-petit-saint-thomas-latelier-dartistes/la-garnache/hlopdl085v51ywk2",
                },
                {
                  src: "/images/about/spotlight/go-challans-gois.svg",
                  width: 106,
                  height: 64,
                  label: "Go Challans Gois",
                  href: "https://www.gochallansgois.fr/hebergements-locatifs/le-clos-du-petit-saint-thomas-la-villa-arty/",
                },
              ].map((logo) => (
                <a
                  key={logo.src}
                  href={logo.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={logo.label}
                  className="block transition-opacity hover:opacity-70"
                >
                  <Image
                    src={logo.src}
                    alt={logo.label}
                    width={logo.width}
                    height={logo.height}
                    unoptimized
                    className="h-[52px] w-auto md:h-[60px]"
                  />
                </a>
              ))}
            </div>
          </AnimatedFadeUp>

          {/* Our History section — full-bleed bg with centered card */}
          <section className="relative z-[2] flex h-[800px] w-full items-center justify-center overflow-hidden px-[14px] md:aspect-[1.157/1] md:h-auto md:px-[50px] lg:aspect-auto lg:h-[960px]">
            <div className="absolute inset-0 z-0">
              {/* Bundle parallax bg (slope 0.111), 105%-tall layer — same as Reserve. */}
              <ParallaxImage
                src="/photos/home/banner.jpg"
                alt={t("brand")}
                fill
                sizes="100vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-ink/30" />
            </div>
            <ScrollRotateCard className="relative z-[1] flex w-full max-w-full flex-col justify-center gap-[14px] bg-cream p-[30px] text-ink md:h-[737px] md:gap-[30px] md:p-[50px] lg:w-[950px] lg:h-[600px]">
              <StarMarkIcon className="h-[32px] w-[40px] text-ink md:h-[40px] md:w-[50px]" />
              <h2 className="font-serif text-[40px] font-normal italic leading-[36px] text-ink md:text-[60px] md:leading-[54px] lg:text-[80px] lg:leading-[72px]">
                {t("historyHeading")}
              </h2>
              <div className="flex flex-col gap-[10px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:flex-row md:gap-[50px] lg:text-[16px] lg:leading-[22.4px]">
                <p className="flex-1">
                  {t.rich("historyP1", {
                    a: (chunks) => (
                      <a
                        href="https://lepetitsaintthomas.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2 transition-opacity hover:opacity-70"
                      >
                        {chunks}
                      </a>
                    ),
                  })}
                </p>
                <p className="flex-1">{t("historyP2")}</p>
              </div>
              <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:w-[400px] lg:text-[16px] lg:leading-[22.4px]">
                {t("historyP3")}
              </p>
            </ScrollRotateCard>
          </section>

          {/* Step Into section */}
          <section className="relative z-[2] flex w-full flex-col gap-[60px] overflow-hidden bg-cream md:gap-[60px] lg:gap-[100px]">
            <header className="flex w-full flex-col items-center gap-[14px] px-[14px] md:gap-[20px] md:px-[50px]">
              <MotionH2 staggerWords={false}>
                {t("stepIntoLead")} <span className="italic">{t("brand")}</span>
              </MotionH2>
              <AnimatedFadeUp className="text-center font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]" as="p" delay={0.2}>
                {t("stepIntoTagline")}
              </AnimatedFadeUp>
              <AnimatedFadeUp delay={0.3} className="text-[12px] leading-[12px] md:text-[12px] md:leading-[12px] lg:text-[16px] lg:leading-[16px]">
                <Link href="/gallery" className="font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-ink lg:text-[16px] lg:leading-[16px]">
                  <MxpSlideUnderline>{tc("viewGallery")}</MxpSlideUnderline>
                </Link>
              </AnimatedFadeUp>
            </header>
            <GalleryMarquee
              images={[
                { src: "/photos/housing/arty-gallery1.jpg", alt: t("brand") },
                { src: "/photos/housing/artiste-gallery1.jpg", alt: t("brand") },
                { src: "/photos/housing/patio.jpg", alt: t("brand") },
                { src: "/photos/home/banner.jpg", alt: t("brand") },
                { src: "/photos/home/owners.jpg", alt: t("ownersHeading") },
              ]}
            />
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
