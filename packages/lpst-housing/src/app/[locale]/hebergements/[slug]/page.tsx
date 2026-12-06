import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Image from 'next/image';
import { notFound } from 'next/navigation';

import { BookingRatesSummary } from '@/components/booking-rates-summary';
import { Footer } from '@/components/footer';
import { BlurWordReveal } from '@/components/inner-page-hero';
import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';
import { AnimatedImageReveal } from '@/components/motion/animated-image-reveal';
import { KenBurnsImage } from '@/components/motion/ken-burns-image';
import { MotionH2 } from '@/components/motion/motion-h-2';
import { ParallaxImage } from '@/components/motion/parallax-image';
import { Nav } from '@/components/nav';
import { ProgressiveBlur } from '@/components/progressive-blur';
import { MxpSlideUnderline } from '@/components/slide-underline';
import { StructuredData } from '@/components/structured-data';
import { getContent } from '@/content';
import type { HousingDetail } from '@/content/types';
import { Link } from '@/i18n/navigation';
import { pageMetadata } from '@/lib/seo';
import { housingJsonLd } from '@/lib/structured-data';

interface Params {
  locale: string;
  slug: string;
}

const heroImageOverrides = new Map<string, string>([
  ['l-atelier-d-artistes', '/photos/gallery/optimized/galerie2.webp'],
  ['la-villa-arty', '/photos/gallery/optimized/galerie9.webp'],
  ['le-clos-du-petit-saint-thomas', '/photos/housing/patio.jpg'],
]);

// Per-slug Ken-Burns entrance zoom. Le Clos uses a portrait photo in the wide
// hero, so a gentler initial scale keeps the load less zoomed-in (default 1.2).
const heroZoomOverrides = new Map<string, number>([
  ['le-clos-du-petit-saint-thomas', 1.08],
]);

const staggeredGalleryOverrides = new Map<
  string,
  { src: string; alt: string }[]
>([
  [
    'l-atelier-d-artistes',
    [
      {
        alt: "L'Atelier d'Artistes",
        src: '/photos/housing/artiste-gallery1.jpg',
      },
      {
        alt: "L'Atelier d'Artistes",
        src: '/photos/housing/artiste-gallery2.jpg',
      },
      {
        alt: "L'Atelier d'Artistes",
        src: '/photos/housing/artiste-gallery3.jpg',
      },
    ],
  ],
  [
    'la-villa-arty',
    [
      { alt: 'La Villa Arty', src: '/photos/housing/arty-gallery1.jpg' },
      { alt: 'La Villa Arty', src: '/photos/housing/arty-gallery2.jpg' },
      { alt: 'La Villa Arty', src: '/photos/housing/arty-gallery3.jpg' },
    ],
  ],
  [
    'le-clos-du-petit-saint-thomas',
    [
      { alt: 'Le salon', src: '/photos/gallery/optimized/clos-about-1.webp' },
      { alt: 'Le salon', src: '/photos/gallery/optimized/clos-about-3.webp' },
      { alt: "L'entrée", src: '/photos/gallery/optimized/clos-about-2.webp' },
    ],
  ],
]);

const roomsImageOverrides = new Map<string, string>([
  ['l-atelier-d-artistes', '/photos/gallery/optimized/atelier-spaces.webp'],
  ['la-villa-arty', '/photos/gallery/optimized/arty-spaces.webp'],
  ['le-clos-du-petit-saint-thomas', '/photos/gallery/optimized/galerie9.webp'],
]);

const designToneOverrides = new Map<string, string>([
  [
    'l-atelier-d-artistes',
    '/photos/gallery/optimized/atelier-design-tone.webp',
  ],
  ['la-villa-arty', '/photos/gallery/optimized/arty-design-tone.webp'],
  ['le-clos-du-petit-saint-thomas', '/photos/housing/patio-gallery6.jpg'],
]);

export const generateStaticParams = (): { slug: string }[] =>
  Object.keys(getContent('en').housingDetails).map((slug) => ({
    slug,
  }));

export const generateMetadata = async ({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> => {
  const { locale, slug } = await params;
  const content = getContent(locale);
  const hotel = content.housingDetails[slug];

  if (!hotel) {
    return { title: 'Hébergement introuvable — Le Clos du Petit Saint Thomas' };
  }

  // The whole-property housing shares the site name — don't double the brand.
  const title = hotel.name.includes('Le Clos du Petit Saint Thomas')
    ? hotel.name
    : `${hotel.name} — Le Clos du Petit Saint Thomas`;

  return pageMetadata({
    description: hotel.description,
    image: heroImageOverrides.get(slug) ?? hotel.mainImage,
    locale,
    path: `/hebergements/${slug}`,
    title,
  });
};

const getHotelImages = (slug: string, hotel: HousingDetail) => {
  const heroImage = heroImageOverrides.get(slug) ?? hotel.mainImage;

  const staggeredGallery =
    staggeredGalleryOverrides.get(slug) ?? hotel.galleryImages.slice(0, 3);

  const roomsImage =
    roomsImageOverrides.get(slug) ??
    hotel.galleryImages[0]?.src ??
    hotel.mainImage;

  const designToneImage = designToneOverrides.get(slug);
  const heroInitialScale = heroZoomOverrides.get(slug) ?? 1.2;

  return {
    designToneImage,
    heroImage,
    heroInitialScale,
    roomsImage,
    staggeredGallery,
  };
};

const HotelDetailPage = async ({ params }: { params: Promise<Params> }) => {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const content = getContent(locale);
  const hotel = content.housingDetails[slug];

  if (!hotel) {
    notFound();
  }

  const t = await getTranslations('housingDetail');
  const tc = await getTranslations('common');

  const {
    heroImage,
    staggeredGallery,
    roomsImage,
    designToneImage,
    heroInitialScale,
  } = getHotelImages(slug, hotel);

  return (
    <>
      <StructuredData data={housingJsonLd(locale, slug) ?? {}} />
      <Nav />
      <main className="relative w-full">
        {/* HERO — full-viewport, dark photo, text BOTTOM-LEFT, BOOK NOW bottom-left below title */}
        {/* h-[100svh] not 100vh: a 100vh box sits behind the mobile browser toolbar, hiding
            the bottom-anchored name/CTA. svh = toolbar-visible height, so it always fits. */}
        <header className="bg-ink relative z-[1] flex h-[100svh] w-full flex-col items-start overflow-hidden">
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
                  className="text-cream block font-sans text-[16px] leading-[19.2px] font-normal tracking-[-0.48px] md:text-[18px] md:leading-[21.6px] md:tracking-[-0.54px] lg:text-[22px] lg:leading-[26.4px] lg:tracking-[-0.66px]"
                >
                  {hotel.heroWelcome ?? t('welcomeTo')}
                </AnimatedFadeUp>
                <h1 className="text-cream mt-[14px] font-serif text-[clamp(44px,17vw,64px)] leading-[0.9] font-normal md:mt-[20px] md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]">
                  <BlurWordReveal
                    text={hotel.heroName ?? hotel.name}
                    delay={0.1}
                  />
                </h1>
              </div>
              <Link
                href="/book"
                className="text-cream mt-[20px] inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase md:mt-0 lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{tc('bookNow')}</MxpSlideUnderline>
              </Link>
            </div>
          </div>
        </header>

        <div className="bg-cream relative z-[2] flex w-full flex-col gap-[70px] pt-[70px] md:gap-[120px] md:pt-[120px] md:pb-0 lg:gap-[200px] lg:pt-[200px] lg:pb-0">
          {/* SECTION - ABOUT — centered tagline + intro, then 3 top-aligned images of varying heights */}
          <section className="bg-cream relative z-[2] flex w-full flex-col gap-[40px] px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            <div className="mx-auto flex w-full max-w-[400px] flex-col items-center gap-[14px] text-center md:max-w-[400px] md:gap-[20px] lg:max-w-[640px]">
              {/* Tagline H2 has its own phone cap (250px) — narrower than the description
                  (380px) — matching the bundle's separate per-element max-widths. */}
              <div className="w-full max-w-[250px] md:max-w-[400px] lg:max-w-none">
                <MotionH2 align="center">{hotel.tagline}</MotionH2>
              </div>
              <AnimatedFadeUp
                as="p"
                delay={0.2}
                className="text-ink max-w-[380px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:max-w-[420px] lg:text-[16px] lg:leading-[22.4px]"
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
          <section className="bg-cream relative z-[2] flex w-full flex-col gap-[40px] px-[14px] md:gap-[60px] md:px-[50px] lg:gap-[100px]">
            {/* Heading + intro grouped on the LEFT (gap 20), stacked directly under the
                heading — the bundle places the intro here, NOT in the right column with
                the room blocks (verified x50/left at BOTH tablet & desktop). The grid
                below is then image-LEFT | rooms-RIGHT, both starting at the grid top. */}
            <div className="mx-auto flex w-full max-w-[1340px] flex-col items-start gap-[20px] text-left">
              <MotionH2 align="left">{t('spaces')}</MotionH2>
              <AnimatedFadeUp>
                <p className="text-ink max-w-[400px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:max-w-[480px] lg:text-[16px] lg:leading-[22.4px]">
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
                    <h4 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                      {room.count}&nbsp;{room.name}
                    </h4>
                    <p className="text-ink max-w-[520px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] md:max-w-[400px] lg:text-[16px] lg:leading-[22.4px]">
                      {room.description}
                    </p>
                  </div>
                ))}
              </AnimatedFadeUp>
            </div>

            {/* Below image: stacked details on the LEFT half (matches bundle's Rooms - Details container) */}
            <div className="mx-auto flex w-full max-w-[1340px] flex-col gap-[40px]">
              <AnimatedFadeUp className="flex max-w-[700px] flex-col gap-5 text-left">
                <h4 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  {hotel.roomFeaturesTitle}
                </h4>
                <ul className="text-ink flex flex-col pt-[12px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.roomFeatures.map((feat) => (
                    <li key={feat} className="pl-[30px]">
                      {feat}
                    </li>
                  ))}
                </ul>
              </AnimatedFadeUp>

              <AnimatedFadeUp
                className="flex max-w-[700px] flex-col gap-5 text-left"
                delay={0.05}
              >
                <h4 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  {t('amenities')}
                </h4>
                <p className="text-ink font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.amenitiesSubtitle}
                </p>
                <ul className="text-ink flex flex-col pt-[12px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.amenities.map((a) => (
                    <li key={a.title} className="pl-[30px]">
                      {a.title}: {a.description}
                    </li>
                  ))}
                </ul>
              </AnimatedFadeUp>

              <AnimatedFadeUp
                className="flex max-w-[700px] flex-col gap-5 text-left"
                delay={0.1}
              >
                <h4 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  {hotel.locationHeading}
                </h4>
                <p className="text-ink max-w-[700px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.locationBody}
                </p>
              </AnimatedFadeUp>

              <AnimatedFadeUp
                className="flex max-w-[700px] flex-col gap-5 text-left"
                delay={0.15}
              >
                <h4 className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]">
                  {hotel.storyHeading}
                </h4>
                <p className="text-ink max-w-[700px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]">
                  {hotel.storyBody}
                </p>
              </AnimatedFadeUp>
            </div>
          </section>

          <BookingRatesSummary locale={locale} slug={slug} />

          {/* GLIMPSE OF... GALLERY — bundle uses a horizontal marquee at 576x476 */}
          <section className="bg-cream relative z-[2] flex w-full flex-col gap-[40px] overflow-hidden md:gap-[60px] lg:gap-[100px]">
            <header className="flex w-full flex-col gap-[14px] px-[14px] md:gap-[20px] md:px-[50px]">
              <MotionH2 align="left" className="max-w-[650px]">
                {hotel.galleryHeading}
              </MotionH2>
              <AnimatedFadeUp
                as="p"
                delay={0.2}
                className="text-ink max-w-[500px] font-sans text-[14px] leading-[19.6px] font-normal tracking-[-0.04em] lg:text-[16px] lg:leading-[22.4px]"
              >
                {hotel.galleryBlurb}
              </AnimatedFadeUp>
            </header>
            <div className="w-full overflow-hidden">
              <div className="animate-marquee flex w-max gap-[10px]">
                {[
                  ...hotel.galleryImages,
                  ...hotel.galleryImages,
                  ...hotel.galleryImages,
                  ...hotel.galleryImages,
                ].map((img, i) => (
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
        <section className="bg-ink relative z-[2] mt-[70px] flex h-[550px] w-full flex-col items-center justify-end overflow-hidden md:mt-[152px] md:aspect-[81/55] md:h-auto lg:mt-[200px] lg:aspect-auto lg:h-[900px]">
          {designToneImage ? (
            <>
              {/* Bundle: 105% top-aligned parallax + brightness(0.8) + progressive blur. */}
              <ParallaxImage
                src={designToneImage}
                alt={`${hotel.name} — design & tone`}
                fill
                sizes="100vw"
                className="object-cover"
                containerStyle={{ filter: 'brightness(0.8)' }}
              />
              <ProgressiveBlur />
            </>
          ) : null}
          {/* Bundle: full-width row, padding 0 50px, justify-between (Design left edge, Tone right edge). */}
          <div className="absolute inset-x-0 top-1/2 z-[2] flex -translate-y-1/2 flex-col items-stretch px-[14px] md:flex-row md:justify-between md:px-[50px]">
            <span className="text-cream self-start font-serif text-[64px] leading-[57.6px] font-normal md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]">
              {t('design')}
            </span>
            <span className="text-cream self-center font-serif text-[64px] leading-[57.6px] font-normal md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]">
              {t('and')}
            </span>
            <span className="text-cream self-end font-serif text-[64px] leading-[57.6px] font-normal italic md:text-[90px] md:leading-[81px] lg:text-[120px] lg:leading-[108px]">
              {t('tone')}
            </span>
          </div>
          <div className="absolute inset-x-0 bottom-[30px] z-[2] flex flex-col items-center gap-[20px] px-[14px] text-center md:bottom-[50px] md:gap-[30px] md:px-[50px]">
            <AnimatedFadeUp
              as="p"
              className="text-cream max-w-[700px] font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]"
            >
              {hotel.designToneSubtitle}
            </AnimatedFadeUp>
            <AnimatedFadeUp delay={0.15}>
              <Link
                href="/book"
                className="text-cream inline-block font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
              >
                <MxpSlideUnderline>{tc('bookNow')}</MxpSlideUnderline>
              </Link>
            </AnimatedFadeUp>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
};

export default HotelDetailPage;
