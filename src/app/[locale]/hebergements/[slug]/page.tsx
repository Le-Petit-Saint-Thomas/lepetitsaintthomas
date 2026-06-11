import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { MotionH2 } from "@/components/motion/MotionH2";
import { AnimatedFadeUp } from "@/components/motion/AnimatedFadeUp";
import { AnimatedImageReveal } from "@/components/motion/AnimatedImageReveal";
import { ParallaxImage } from "@/components/motion/ParallaxImage";
import { KenBurnsImage } from "@/components/motion/KenBurnsImage";
import { ProgressiveBlur } from "@/components/ProgressiveBlur";
import { BlurWordReveal } from "@/components/InnerPageHero";
import { MxpSlideUnderline } from "@/components/SlideUnderline";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getContent } from "@/content";
import type { Locale } from "@/i18n/routing";
import { StructuredData } from "@/components/StructuredData";
import { housingJsonLd } from "@/lib/structured-data";
import { pageMetadata } from "@/lib/seo";

type Params = { locale: string; slug: string };

const heroImageOverrides: Record<string, string> = {
  "la-villa-arty": "/photos/gallery/optimized/galerie9.webp",
  "l-atelier-d-artistes": "/photos/gallery/optimized/galerie2.webp",
  "le-clos-du-petit-saint-thomas": "/photos/housing/patio.jpg",
};

// Per-slug Ken-Burns entrance zoom. Le Clos uses a portrait photo in the wide
// hero, so a gentler initial scale keeps the load less zoomed-in (default 1.2).
const heroZoomOverrides: Record<string, number> = {
  "le-clos-du-petit-saint-thomas": 1.08,
};

const staggeredGalleryOverrides: Record<string, { src: string; alt: string }[]> = {
  "la-villa-arty": [
    { src: "/photos/housing/arty-gallery1.jpg", alt: "La Villa Arty" },
    { src: "/photos/housing/arty-gallery2.jpg", alt: "La Villa Arty" },
    { src: "/photos/housing/arty-gallery3.jpg", alt: "La Villa Arty" },
  ],
  "l-atelier-d-artistes": [
    { src: "/photos/housing/artiste-gallery1.jpg", alt: "L'Atelier d'Artistes" },
    { src: "/photos/housing/artiste-gallery2.jpg", alt: "L'Atelier d'Artistes" },
    { src: "/photos/housing/artiste-gallery3.jpg", alt: "L'Atelier d'Artistes" },
  ],
  "le-clos-du-petit-saint-thomas": [
    { src: "/photos/gallery/optimized/clos-about-1.webp", alt: "Le salon" },
    { src: "/photos/gallery/optimized/clos-about-3.webp", alt: "Le salon" },
    { src: "/photos/gallery/optimized/clos-about-2.webp", alt: "L'entrée" },
  ],
};

const roomsImageOverrides: Record<string, string> = {
  "la-villa-arty": "/photos/gallery/optimized/arty-spaces.webp",
  "l-atelier-d-artistes": "/photos/gallery/optimized/atelier-spaces.webp",
  "le-clos-du-petit-saint-thomas": "/photos/gallery/optimized/galerie9.webp",
};

const designToneOverrides: Record<string, string> = {
  "la-villa-arty": "/photos/gallery/optimized/arty-design-tone.webp",
  "l-atelier-d-artistes": "/photos/gallery/optimized/atelier-design-tone.webp",
  "le-clos-du-petit-saint-thomas": "/photos/housing/patio-gallery6.jpg",
};

export function generateStaticParams(): { slug: string }[] {
  return Object.keys(getContent("en" as Locale).housingDetails).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { locale, slug } = await params;
  const content = getContent(locale as Locale);
  const hotel = content.housingDetails[slug];
  if (!hotel) return { title: "Hébergement introuvable — Le Clos du Petit Saint Thomas" };
  // The whole-property housing shares the site name — don't double the brand.
  const title = hotel.name.includes("Le Clos du Petit Saint Thomas")
    ? hotel.name
    : `${hotel.name} — Le Clos du Petit Saint Thomas`;
  return pageMetadata({
    locale,
    path: `/hebergements/${slug}`,
    title,
    description: hotel.description,
    image: heroImageOverrides[slug] ?? hotel.mainImage,
  });
}

export default async function HotelDetailPage({ params }: { params: Promise<Params> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const content = getContent(locale as Locale);
  const hotel = content.housingDetails[slug];
  if (!hotel) notFound();

  const t = await getTranslations("housingDetail");
  const tc = await getTranslations("common");

  const heroImage = heroImageOverrides[slug] ?? hotel.mainImage;
  const staggeredGallery =
    staggeredGalleryOverrides[slug] ?? hotel.galleryImages.slice(0, 3);
  const roomsImage =
    roomsImageOverrides[slug] ?? hotel.galleryImages[0]?.src ?? hotel.mainImage;
  const designToneImage = designToneOverrides[slug];
  const heroInitialScale = heroZoomOverrides[slug] ?? 1.2;

  return (
    <>
      <StructuredData data={housingJsonLd(locale as Locale, slug) ?? {}} />
      <Nav />
      <main className="relative w-full">
        {/* HERO — full-viewport, dark photo, text BOTTOM-LEFT, BOOK NOW bottom-left below title */}
        {/* h-[100svh] not 100vh: a 100vh box sits behind the mobile browser toolbar, hiding
            the bottom-anchored name/CTA. svh = toolbar-visible height, so it always fits. */}
        <header className="relative z-[1] flex h-[100svh] w-full flex-col items-start overflow-hidden bg-ink">
          {/* Bundle hero: scale(1.2)->1 Ken-Burns + bottom-fade mask vignette. */}
          <KenBurnsImage
            src={heroImage}
            alt={hotel.name}
            initialScale={heroInitialScale}
            fill
            priority
            sizes="100vw"
            className="object-cover"
            maskImage="linear-gradient(0deg, rgba(0,0,0,0.2) 0%, rgb(0,0,0) 73%)"
          />
          <div className="relative z-[1] flex h-full w-full flex-col items-start justify-end px-[14px] pb-[70px] md:px-[50px] md:pb-[50px]">
            <div className="flex w-full flex-col items-start md:flex-row md:items-end md:justify-between">
              {/* Fixed 700px column (bundle flex:0 0 auto) so the hotel name wraps to
                  two lines (Bellevoire / location), matching the bundle. */}
              <div className="flex flex-col items-start lg:w-[700px]">
                <AnimatedFadeUp
                  as="p"
                  delay={0.4}
                  className="block font-sans text-[16px] font-normal leading-[19.2px] tracking-[-0.48px] text-cream md:text-[18px] md:leading-[21.6px] md:tracking-[-0.54px] lg:text-[22px] lg:leading-[26.4px] lg:tracking-[-0.66px]"
                >
                  {hotel.heroWelcome ?? t("welcomeTo")}
                </AnimatedFadeUp>
                <h1 className="mt-[14px] font-serif text-[clamp(44px,17vw,64px)] font-normal leading-[0.9] text-cream md:mt-[20px] md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]">
                  <BlurWordReveal text={hotel.heroName ?? hotel.name} delay={0.1} />
                </h1>
              </div>
              <Link
                href="/book"
                className="mt-[20px] inline-block font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream md:mt-0 lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{tc("bookNow")}</MxpSlideUnderline>
              </Link>
            </div>
          </div>
        </header>

        <div className="relative z-[2] flex w-full flex-col gap-[70px] bg-cream pt-[70px] md:gap-[120px] md:pt-[120px] md:pb-0 lg:gap-[200px] lg:pt-[200px] lg:pb-0">
          {/* SECTION - ABOUT — centered tagline + intro, then 3 top-aligned images of varying heights */}
          <section className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            <div className="mx-auto flex w-full max-w-[400px] flex-col items-center gap-[14px] text-center md:max-w-[400px] md:gap-[20px] lg:max-w-[640px]">
              {/* Tagline H2 has its own phone cap (250px) — narrower than the description
                  (380px) — matching the bundle's separate per-element max-widths. */}
              <div className="w-full max-w-[250px] md:max-w-[400px] lg:max-w-none">
                <MotionH2 align="center">{hotel.tagline}</MotionH2>
              </div>
              <AnimatedFadeUp
                as="p"
                delay={0.2}
                className="max-w-[380px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:max-w-[420px] lg:text-[16px] lg:leading-[22.4px]"
              >
                {hotel.description}
              </AnimatedFadeUp>
            </div>

            {/* Three images, all top-aligned, gap 10px on desktop, varying heights */}
            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-start gap-[10px] md:grid-cols-3">
              {/* Bundle: all 3 are 105% top-aligned parallax layers (slope 0.111). */}
              <AnimatedImageReveal className="relative aspect-[440/424] w-full overflow-hidden">
                <ParallaxImage
                  src={staggeredGallery[0]?.src ?? hotel.mainImage}
                  alt={staggeredGallery[0]?.alt ?? hotel.name}
                  fill
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>
              <AnimatedImageReveal
                className="relative aspect-[440/550] w-full overflow-hidden"
                delay={0.1}
              >
                <ParallaxImage
                  src={staggeredGallery[1]?.src ?? hotel.mainImage}
                  alt={staggeredGallery[1]?.alt ?? hotel.name}
                  fill
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>
              <AnimatedImageReveal
                className="relative aspect-[440/306] w-full overflow-hidden"
                delay={0.2}
              >
                <ParallaxImage
                  src={staggeredGallery[2]?.src ?? hotel.mainImage}
                  alt={staggeredGallery[2]?.alt ?? hotel.name}
                  fill
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>
            </div>
          </section>

          {/* SECTION - ROOMS — heading + intro at top; 2-col layout: image left, room types right; below image stacked details */}
          <section className="relative z-[2] flex w-full flex-col gap-[40px] bg-cream px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            {/* Heading + intro grouped on the LEFT (gap 20), stacked directly under the
                heading — the bundle places the intro here, NOT in the right column with
                the room blocks (verified x50/left at BOTH tablet & desktop). The grid
                below is then image-LEFT | rooms-RIGHT, both starting at the grid top. */}
            <div className="mx-auto flex w-full max-w-[1340px] flex-col items-start gap-[20px] text-left">
              <MotionH2 align="left">{t("spaces")}</MotionH2>
              <AnimatedFadeUp>
                <p className="max-w-[400px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:max-w-[480px] lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.intro}
                </p>
              </AnimatedFadeUp>
            </div>

            <div className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-start gap-x-[30px] gap-y-[30px] md:grid-cols-2 lg:gap-x-[50px]">
              {/* Left column: image (top-aligned) */}
              <AnimatedImageReveal className="relative aspect-[7/8] w-full overflow-hidden md:col-span-1 md:aspect-[645/737]">
                {/* Bundle: 105% top-aligned parallax (645x737 clip, slope 0.111). */}
                <ParallaxImage
                  src={roomsImage}
                  alt={`${hotel.name} — rooms overview`}
                  fill
                  sizes="(min-width: 768px) 50vw, 100vw"
                  className="object-cover"
                />
              </AnimatedImageReveal>

              {/* Right column: room blocks. The bundle starts the room list ~74px BELOW
                  the image top at desktop (the image's top extends above the list); at
                  tablet they're top-aligned. lg-only top padding replicates that offset. */}
              <AnimatedFadeUp className="flex flex-col gap-[20px] md:gap-[30px] lg:pt-[74px]">
                {hotel.rooms.map((room) => (
                  <div
                    key={room.name}
                    className="flex flex-col gap-[10px] pb-[20px] text-left md:pb-[30px]"
                  >
                    <h4 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                      {room.count}&nbsp;{room.name}
                    </h4>
                    <p className="max-w-[520px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink md:max-w-[400px] lg:text-[16px] lg:leading-[22.4px]">
                      {room.description}
                    </p>
                  </div>
                ))}
              </AnimatedFadeUp>
            </div>

            {/* Below image: stacked details on the LEFT half (matches bundle's Rooms - Details container) */}
            <div className="mx-auto flex w-full max-w-[1340px] flex-col gap-[40px]">
              <AnimatedFadeUp className="flex max-w-[700px] flex-col gap-5 text-left">
                <h4 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  {hotel.roomFeaturesTitle}
                </h4>
                <ul className="flex flex-col pt-[12px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.roomFeatures.map((feat) => (
                    <li key={feat} className="pl-[30px]">
                      {feat}
                    </li>
                  ))}
                </ul>
              </AnimatedFadeUp>

              <AnimatedFadeUp className="flex max-w-[700px] flex-col gap-5 text-left" delay={0.05}>
                <h4 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  {t("amenities")}
                </h4>
                <p className="font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.amenitiesSubtitle}
                </p>
                <ul className="flex flex-col pt-[12px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.amenities.map((a) => (
                    <li key={a.title} className="pl-[30px]">
                      {a.title}: {a.description}
                    </li>
                  ))}
                </ul>
              </AnimatedFadeUp>

              <AnimatedFadeUp className="flex max-w-[700px] flex-col gap-5 text-left" delay={0.1}>
                <h4 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  {hotel.locationHeading}
                </h4>
                <p className="max-w-[700px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.locationBody}
                </p>
              </AnimatedFadeUp>

              <AnimatedFadeUp className="flex max-w-[700px] flex-col gap-5 text-left" delay={0.15}>
                <h4 className="font-serif text-[24px] font-normal leading-[24px] text-ink md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  {hotel.storyHeading}
                </h4>
                <p className="max-w-[700px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.storyBody}
                </p>
              </AnimatedFadeUp>
            </div>
          </section>

          {/* GLIMPSE OF... GALLERY — bundle uses a horizontal marquee at 576x476 */}
          <section className="relative z-[2] flex w-full flex-col gap-[40px] overflow-hidden bg-cream md:gap-[60px] lg:gap-[100px]">
            <header className="flex w-full flex-col gap-[14px] px-[14px] md:gap-[20px] md:px-[50px]">
              <MotionH2 align="left" className="max-w-[650px]">{hotel.galleryHeading}</MotionH2>
              <AnimatedFadeUp
                as="p"
                delay={0.2}
                className="max-w-[500px] font-sans text-[14px] font-normal leading-[19.6px] tracking-[-0.04em] text-ink lg:text-[16px] lg:leading-[22.4px]"
              >
                {hotel.galleryBlurb}
              </AnimatedFadeUp>
            </header>
            <div className="w-full overflow-hidden">
              <div className="flex w-max animate-marquee gap-[10px]">
                {[...hotel.galleryImages, ...hotel.galleryImages, ...hotel.galleryImages, ...hotel.galleryImages].map((img, i) => (
                  <div
                    key={`${img.src}-${i}`}
                    className="relative h-[290px] w-[351px] shrink-0 overflow-hidden md:h-[298px] md:w-[360px] lg:h-[476px] lg:w-[576px]"
                  >
                    <Image
                      src={img.src}
                      alt={img.alt}
                      fill
                      sizes="(min-width: 810px) 576px, 351px"
                      className="object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>

        </div>

        {/* DESIGN & TONE — full-bleed background image with overlay heading + paragraph + Book Now */}
        <section className="relative z-[2] mt-[70px] flex h-[550px] w-full flex-col items-center justify-end overflow-hidden bg-ink md:mt-[152px] md:aspect-[81/55] md:h-auto lg:mt-[200px] lg:aspect-auto lg:h-[900px]">
          {designToneImage ? (
            <>
              {/* Bundle: 105% top-aligned parallax + brightness(0.8) + progressive blur. */}
              <ParallaxImage
                src={designToneImage}
                alt={`${hotel.name} — design & tone`}
                fill
                sizes="100vw"
                className="object-cover"
                containerStyle={{ filter: "brightness(0.8)" }}
              />
              <ProgressiveBlur />
            </>
          ) : null}
          {/* Bundle: full-width row, padding 0 50px, justify-between (Design left edge, Tone right edge). */}
          <div className="absolute inset-x-0 top-1/2 z-[2] flex -translate-y-1/2 flex-col items-stretch px-[14px] md:flex-row md:justify-between md:px-[50px]">
            <span className="self-start font-serif text-[64px] font-normal leading-[57.6px] text-cream md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]">{t("design")}</span>
            <span className="self-center font-serif text-[64px] font-normal leading-[57.6px] text-cream md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]">{t("and")}</span>
            <span className="self-end font-serif text-[64px] font-normal italic leading-[57.6px] text-cream md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]">{t("tone")}</span>
          </div>
          <div className="absolute inset-x-0 bottom-[30px] z-[2] flex flex-col items-center gap-[20px] px-[14px] text-center md:bottom-[50px] md:gap-[30px] md:px-[50px]">
            <AnimatedFadeUp
              as="p"
              className="max-w-[700px] font-serif text-[24px] font-normal leading-[24px] text-cream md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]"
            >
              {hotel.designToneSubtitle}
            </AnimatedFadeUp>
            <AnimatedFadeUp delay={0.15}>
              <Link
                href="/book"
                className="inline-block font-sans text-[12px] font-semibold uppercase leading-[12px] tracking-[-0.01em] text-cream lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{tc("bookNow")}</MxpSlideUnderline>
              </Link>
            </AnimatedFadeUp>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
